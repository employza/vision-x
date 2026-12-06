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
  const releasesEndpoint = 'repos/employza/vision-x/releases';
  // Listing distinguishes absence from permission/network failures without
  // treating every failed `release view` as permission to create a release.
  const findRelease = () => JSON.parse(run(['api', releasesEndpoint, '--paginate', '--slurp']))
    .flat().find(item => item.tag_name === tag);
  let release = findRelease();
  if (!release) {
    // Verify the existing tag before creating anything. The release list can
    // lag creation, so retain the numeric ID returned by the create operation.
    run(['api', 'repos/employza/vision-x/git/ref/tags/' + tag]);
    release = JSON.parse(run(['api', '--method', 'POST', releasesEndpoint,
      '-f', `tag_name=${tag}`, '-F', 'draft=true', '-f', `name=Vision X ${version}`,
      '-f', 'body=Proprietary Vision X binary distribution. Source code remains private.']));
  }
  if (!release || release.tag_name !== tag || !Number.isSafeInteger(release.id) || release.id <= 0) {
    throw new Error('Created release is unavailable; publication remains blocked');
  }
  // Draft releases are discoverable in the authorized list, but may return 404
  // through the tag endpoint. Keep the stable numeric ID throughout publication.
  const endpoint = `${releasesEndpoint}/${release.id}`;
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
    // Draft tag lookups can return 404 even for an authorized publisher. Use
    // the same numeric release ID for uploads and publication as for reads.
    const asset = JSON.parse(run(['api', '--method', 'POST',
      `https://uploads.github.com/${endpoint}/assets?name=${encodeURIComponent(name)}`,
      '-H', 'Content-Type: application/octet-stream', '--input', path.join(directory, name)]));
    verifyAsset(asset);
  }
  release = JSON.parse(run(['api', endpoint]));
  if (release.assets.length !== expected.size) throw new Error('Release asset set is incomplete');
  for (const asset of release.assets) verifyAsset(asset);
  if (release.draft) run(['api', '--method', 'PATCH', endpoint, '-F', 'draft=false']);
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
