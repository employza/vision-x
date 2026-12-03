#!/usr/bin/env node
// This verifier is also shipped to the public, binary-only release repository.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const platforms = ['darwin-arm64', 'darwin-x64', 'linux-x64', 'linux-arm64', 'win32-x64', 'win32-arm64'];
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
export const NOTICE_FILE = 'THIRD_PARTY_NOTICES.txt';

export function validateThirdPartyNotices(bytes) {
  const text = bytes.toString('utf8');
  const count = /^External crates: ([1-9]\d*)$/m.exec(text)?.[1];
  const inventory = [...text.matchAll(/^Dependency: ([a-zA-Z0-9_-]+@[a-zA-Z0-9.+_-]+)$/gm)].map(m => m[1]);
  const sections = text.split('\n' + '='.repeat(78) + '\n').slice(1);
  if (bytes.length > 8 * 1024 * 1024 || text.includes('\0') || !text.startsWith('Vision X - Third-party notices\n')
    || !/^Cargo.lock SHA-256: [a-f0-9]{64}$/m.test(text) || !count || inventory.length !== Number(count)
    || sections.length !== inventory.length || new Set(inventory).size !== inventory.length
    || sections.some(section => !/^License expression: .+$/m.test(section)
      || !/^Source archive: https:\/\/static\.crates\.io\/crates\/[a-zA-Z0-9_/-]+[a-zA-Z0-9.+_-]*\.crate$/m.test(section)
      || !/^Archive SHA-256: [a-f0-9]{64}$/m.test(section) || !/\n--- .+ ---\n[\s\S]{100}/.test(section))) {
    throw new Error('Invalid or incomplete third-party notices');
  }
  return text;
}

// These are accidental-disclosure checks, not obfuscation or proof that a client is authentic.
// Never include the matched bytes in an error: a failure may contain a real credential.
export function verifyClientBinaryBoundary(bytes) {
  const text = bytes.toString('latin1');
  const forbidden = [
    /api\.(?:openai|anthropic)\.com|generativelanguage\.googleapis\.com/i,
    /\b(?:gpt-[0-9][a-zA-Z0-9._-]*|claude-(?:sonnet|opus|haiku)[a-zA-Z0-9._-]*|gemini-[0-9][a-zA-Z0-9._-]*)\b/i,
    /\b(?:sk-(?:proj-|ant-)?[a-zA-Z0-9_-]{24,}|AKIA[A-Z0-9]{16})\b/,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\r\n]+[a-zA-Z0-9+/=\r\n]{80,}/,
  ];
  if (forbidden.some(pattern => pattern.test(text))) {
    throw new Error('Client release boundary check failed; inspect privately before publishing');
  }
}

export function verifyRelease(directory, expectedVersion) {
  const root = path.resolve(directory);
  const rootStat = fs.lstatSync(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Release must be a regular directory');
  const actual = fs.readdirSync(root).sort();
  const launchers = actual.filter(name => /^employza-vision-x-\d+\.\d+\.\d+\.tgz$/.test(name));
  if (launchers.length !== 1) throw new Error('Expected exactly one versioned launcher package');
  const version = /^employza-vision-x-(\d+\.\d+\.\d+)\.tgz$/.exec(launchers[0])[1];
  if (expectedVersion !== undefined && version !== expectedVersion) throw new Error('Release version mismatch');
  const nativeName = platform => `vision-x-${platform}${platform.startsWith('win32-') ? '.exe' : ''}`;
  const archives = [...platforms.map(p => `employza-vision-x-${p}-${version}.tgz`), launchers[0]];
  const files = [...platforms.map(nativeName), ...archives, 'vision-x.rb', NOTICE_FILE, 'SHA256SUMS.txt'].sort();
  if (JSON.stringify(actual) !== JSON.stringify(files)) throw new Error('Release contains missing or unapproved files');
  const read = (name, max = 128 * 1024 * 1024) => {
    const file = path.join(root, name);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size < 1 || stat.size > max) {
      throw new Error(`Invalid release file: ${name}`);
    }
    return fs.readFileSync(file);
  };
  const manifest = read('SHA256SUMS.txt', 16 * 1024).toString('utf8');
  const sums = new Map();
  for (const line of manifest.trimEnd().split('\n')) {
    const match = /^([a-f0-9]{64})  ([a-zA-Z0-9._-]+)$/.exec(line);
    if (!match || sums.has(match[2]) || !files.includes(match[2]) || match[2] === 'SHA256SUMS.txt') {
      throw new Error('Invalid release checksum manifest');
    }
    sums.set(match[2], match[1]);
  }
  if (sums.size !== files.length - 1) throw new Error('Incomplete release checksums');
  for (const [name, digest] of sums) {
    if (sha256(read(name)) !== digest) throw new Error(`Release checksum mismatch: ${name}`);
  }
  const notices = read(NOTICE_FILE, 8 * 1024 * 1024);
  validateThirdPartyNotices(notices);
  const tar = (archive, args, maxBuffer = 1024 * 1024) => execFileSync('tar', args.concat(path.join(root, archive)), {maxBuffer, stdio: ['ignore', 'pipe', 'pipe']});
  const extract = (archive, member, maxBuffer = 1024 * 1024) => execFileSync('tar', ['-xOzf', path.join(root, archive), member], {maxBuffer, stdio: ['ignore', 'pipe', 'pipe']});
  let pinned;
  for (const archive of archives) {
    const main = archive === launchers[0];
    const platform = main ? undefined : platforms.find(p => archive === `employza-vision-x-${p}-${version}.tgz`);
    const exe = platform?.startsWith('win32-') ? 'vision-x.exe' : 'vision-x';
    const expected = (main
      ? ['package/package.json', 'package/README.md', 'package/bin/vision-x.js', 'package/bin/checksums.json', `package/${NOTICE_FILE}`]
      : ['package/package.json', `package/bin/${exe}`, `package/${NOTICE_FILE}`]).sort();
    const entries = tar(archive, ['-tzf']).toString('utf8').trimEnd().split('\n').sort();
    const types = tar(archive, ['-tvzf']).toString('utf8').trimEnd().split('\n');
    if (JSON.stringify(entries) !== JSON.stringify(expected) || types.some(line => !line.startsWith('-'))) {
      throw new Error(`Unexpected content or links in npm archive: ${archive}`);
    }
    if (!extract(archive, `package/${NOTICE_FILE}`, 8 * 1024 * 1024).equals(notices)) {
      throw new Error(`Third-party notices differ in npm archive: ${archive}`);
    }
    const pkg = JSON.parse(extract(archive, 'package/package.json').toString('utf8'));
    if (pkg.license !== 'UNLICENSED' || pkg.version !== version || pkg.name !== `@employza/vision-x${main ? '' : `-${platform}`}` || pkg.scripts || pkg.dependencies || pkg.private === true || pkg.repository?.url !== 'git+https://github.com/employza/vision-x.git') {
      throw new Error(`Invalid proprietary package metadata: ${archive}`);
    }
    const optional = Object.entries(pkg.optionalDependencies || {}).sort(([a], [b]) => a.localeCompare(b));
    const expectedOptional = (main ? platforms.map(p => [`@employza/vision-x-${p}`, version]) : []).sort(([a], [b]) => a.localeCompare(b));
    if (JSON.stringify(optional) !== JSON.stringify(expectedOptional) || (main && pkg.bin?.['vision-x'] !== 'bin/vision-x.js')) throw new Error(`Invalid launcher dependencies or entry point: ${archive}`);
    if (main) pinned = JSON.parse(extract(archive, 'package/bin/checksums.json').toString('utf8'));
    else if (sha256(extract(archive, `package/bin/${exe}`, 128 * 1024 * 1024)) !== sums.get(nativeName(platform))) {
      throw new Error(`Native download and npm binary differ: ${platform}`);
    }
  }
  if (!pinned || JSON.stringify(Object.keys(pinned).sort()) !== JSON.stringify([...platforms].sort())) throw new Error('Incomplete launcher checksums');
  for (const platform of platforms) {
    const bytes = read(nativeName(platform));
    verifyClientBinaryBoundary(bytes);
    if (pinned[platform]?.sha256 !== sha256(bytes) || pinned[platform]?.size !== bytes.length) throw new Error(`Launcher checksum mismatch: ${platform}`);
  }
  const formula = read('vision-x.rb', 64 * 1024).toString('utf8');
  if (!formula.includes('license :cannot_represent') || /license\s+['"]MIT['"]/.test(formula)) throw new Error('Invalid proprietary Homebrew metadata');
  if (!formula.includes(`https://github.com/employza/vision-x/releases/download/vision-x-v${version}/${NOTICE_FILE}`)
    || !formula.includes(sha256(notices)) || !formula.includes(`pkgshare.install "${NOTICE_FILE}"`)) {
    throw new Error('Homebrew third-party notices are missing or inconsistent');
  }
  for (const platform of platforms.filter(p => !p.startsWith('win32'))) {
    if (!formula.includes(`https://github.com/employza/vision-x/releases/download/vision-x-v${version}/${nativeName(platform)}`) || !formula.includes(sums.get(nativeName(platform)))) throw new Error(`Homebrew release mismatch: ${platform}`);
  }
  return {version, files};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Specify the reviewed release directory');
  const result = verifyRelease(process.argv[2], process.argv[3]);
  console.log(`Verified proprietary binary-only release ${result.version}: ${result.files.length} files`);
}
