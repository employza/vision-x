#!/usr/bin/env node
// Upload every reviewed asset to a draft before publishing an immutable release.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {verifyRelease} from './verify-release.mjs';

export function publishDownloads(directory, version, run = args => {
  const result = spawnSync('gh', args, {encoding: 'utf8', shell: false, timeout: 300_000});
  // Never relay raw authentication errors or URLs from subprocesses.
  if (result.error || result.status !== 0) throw new Error('GitHub release operation failed; publication remains blocked');
  return result.stdout;
}) {
  const bundle = verifyRelease(directory, version);
  const tag = `vision-x-v${version}`;
  const endpoint = `repos/employza/vision-x/releases/tags/${tag}`;
  // Listing distinguishes absence from permission/network failures without
  // treating every failed `release view` as permission to create a release.
  const releases = JSON.parse(run(['api', 'repos/employza/vision-x/releases', '--paginate', '--slurp'])).flat();
  let release = releases.find(item => item.tag_name === tag);
  if (!release) {
    run(['release', 'create', tag, '--repo', 'employza/vision-x', '--verify-tag', '--draft',
      '--title', `Vision X ${version}`, '--notes', 'Proprietary Vision X binary distribution. Source code remains private.']);
    release = JSON.parse(run(['api', endpoint]));
  }
  const expected = new Map(bundle.files.map(name => {
    const bytes = fs.readFileSync(path.join(directory, name));
    return [name, {size: bytes.length, digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}`}];
  }));
  const verifyAsset = asset => {
    const wanted = expected.get(asset.name);
    if (!wanted || asset.size !== wanted.size || asset.digest !== wanted.digest || asset.state !== 'uploaded') {
      throw new Error('Existing release assets differ from the reviewed bundle; replacement is forbidden');
    }
  };
  for (const asset of release.assets) verifyAsset(asset);
  for (const name of expected.keys()) {
    if (release.assets.some(asset => asset.name === name)) continue;
    if (!release.draft) throw new Error('Published release is incomplete; immutable assets cannot be replaced');
    run(['release', 'upload', tag, path.join(directory, name), '--repo', 'employza/vision-x']);
  }
  release = JSON.parse(run(['api', endpoint]));
  if (release.assets.length !== expected.size) throw new Error('Release asset set is incomplete');
  for (const asset of release.assets) verifyAsset(asset);
  if (release.draft) run(['release', 'edit', tag, '--repo', 'employza/vision-x', '--draft=false']);
  release = JSON.parse(run(['api', endpoint]));
  if (release.draft || !release.immutable) throw new Error('Published release is not immutable; verify repository release policy');
  if (release.assets.length !== expected.size) throw new Error('Published release asset set differs from the reviewed bundle');
  for (const asset of release.assets) verifyAsset(asset);
  console.log(`Verified immutable Vision X ${version} release with ${expected.size} reviewed assets`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [directory, version] = process.argv.slice(2);
  if (!directory || !version) throw new Error('Usage: publish-downloads.mjs <reviewed-directory> <version>');
  publishDownloads(path.resolve(directory), version);
}
