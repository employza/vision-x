#!/usr/bin/env node
// Recover partial releases only when registry bytes match the reviewed archive.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {verifyRelease} from './verify-release.mjs';

const platforms = ['darwin-arm64', 'darwin-x64', 'linux-x64', 'linux-arm64', 'win32-x64', 'win32-arm64'];

export async function inspectRegistryArchive(name, version, file, fetchImpl = fetch) {
  const expected = `sha512-${createHash('sha512').update(fs.readFileSync(file)).digest('base64')}`;
  const response = await fetchImpl(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`, {
    redirect: 'error', signal: AbortSignal.timeout(15_000), headers: {Accept: 'application/json'},
  });
  if (response.status === 404) {
    await response.body?.cancel();
    return false;
  }
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new Error(`Registry verification failed for ${name}: HTTP ${response.status}`);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Registry metadata exceeded its size bound');
    chunks.push(chunk);
  }
  const metadata = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (metadata.name !== name || metadata.version !== version || metadata.dist?.integrity !== expected) {
    throw new Error(`Published bytes do not match the reviewed archive for ${name}; release blocked`);
  }
  return true;
}

export async function publicationPlan(directory, version, fetchImpl = fetch) {
  verifyRelease(directory, version);
  const plan = [];
  // Preflight every package before changing the registry. The launcher stays last.
  for (const suffix of [...platforms.map(platform => `-${platform}`), '']) {
    const name = `@employza/vision-x${suffix}`;
    const file = path.join(directory, `employza-vision-x${suffix}-${version}.tgz`);
    const exists = await inspectRegistryArchive(name, version, file, fetchImpl);
    plan.push({name, file, exists});
  }
  return plan;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [directory, version, mode = 'check'] = process.argv.slice(2);
  if (!directory || !/^\d+\.\d+\.\d+$/.test(version || '') || !['check', 'publish', 'bootstrap'].includes(mode)) {
    throw new Error('Usage: publish-release.mjs <reviewed-directory> <version> [check|publish|bootstrap]');
  }
  const plan = await publicationPlan(path.resolve(directory), version);
  for (const item of plan) {
    if (item.exists) {
      console.log(`${item.name}@${version}: existing registry bytes verified; no overwrite`);
      continue;
    }
    if (mode === 'check') {
      console.log(`${item.name}@${version}: ready for first publication`);
      continue;
    }
    const result = spawnSync('npm', ['publish', item.file, '--access', 'public', '--ignore-scripts',
      '--registry=https://registry.npmjs.org/', mode === 'bootstrap' ? '--provenance=false' : '--provenance'], {
      stdio: 'inherit', shell: false,
    });
    if (result.error || result.status !== 0) throw new Error(`Publication stopped at ${item.name}; inspect before retrying`);
    // Do not move to the launcher if any native package was not actually accepted.
    if (!await inspectRegistryArchive(item.name, version, item.file)) {
      throw new Error(`Registry has not confirmed ${item.name}; publication stopped`);
    }
  }
}
