#!/usr/bin/env node
// Recover partial releases only when registry bytes match the reviewed archive.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {verifyRelease} from './verify-release.mjs';

const platforms = ['darwin-arm64', 'darwin-x64', 'linux-x64', 'linux-arm64', 'win32-x64', 'win32-arm64'];

export async function inspectRegistryArchive(name, version, file, fetchImpl = fetch) {
  const expected = `sha512-${createHash('sha512').update(fs.readFileSync(file)).digest('base64')}`;
  const response = await fetchImpl(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`, {
    redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: {Accept: 'application/json', 'Cache-Control': 'no-cache'},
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

export async function awaitRegistryArchive(item, version, {
  inspect = inspectRegistryArchive, sleep = delay, attempts = 41, interval = 30_000,
} = {}) {
  // npm accepts a publish before its malware scan makes the version available.
  // Poll visibility only; never republish, weaken integrity checks or ignore an
  // outage/mismatched archive while waiting for the accepted version.
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (await inspect(item.name, version, item.file)) return;
    if (attempt + 1 < attempts) await sleep(interval);
  }
  throw new Error(`Registry scan/availability has not confirmed ${item.name}; inspect before retrying publication`);
}

export async function publishReviewedPlan(plan, version, publish, wait = awaitRegistryArchive) {
  if (plan.length !== 7 || plan.at(-1).name !== '@employza/vision-x') {
    throw new Error('Expected six platform packages followed by the launcher');
  }
  const platforms = plan.slice(0, -1);
  for (const item of platforms) if (!item.exists) await publish(item);
  // Scans can run together, but the launcher is withheld until every platform's
  // reviewed archive is available with the exact expected SHA-512 integrity.
  await Promise.all(platforms.filter(item => !item.exists).map(item => wait(item, version)));
  const launcher = plan.at(-1);
  if (!launcher.exists) {
    await publish(launcher);
    await wait(launcher, version);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [directory, version, mode = 'check'] = process.argv.slice(2);
  if (!directory || !/^\d+\.\d+\.\d+$/.test(version || '') || !['check', 'publish', 'bootstrap'].includes(mode)) {
    throw new Error('Usage: publish-release.mjs <reviewed-directory> <version> [check|publish|bootstrap]');
  }
  const plan = await publicationPlan(path.resolve(directory), version);
  for (const item of plan) console.log(`${item.name}@${version}: ${item.exists
    ? 'existing registry bytes verified; no overwrite' : 'ready for first publication'}`);
  if (mode === 'check') process.exit(0);
  await publishReviewedPlan(plan, version, async item => {
    const result = spawnSync('npm', ['publish', item.file, '--access', 'public', '--ignore-scripts',
      '--registry=https://registry.npmjs.org/', mode === 'bootstrap' ? '--provenance=false' : '--provenance'], {
      stdio: 'inherit', shell: false,
    });
    if (result.error || result.status !== 0) throw new Error(`Publication stopped at ${item.name}; inspect before retrying`);
    console.log(`${item.name}@${version}: accepted by npm; awaiting scan and integrity confirmation`);
  });
}
