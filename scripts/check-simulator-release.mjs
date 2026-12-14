#!/usr/bin/env node
// Compares the firmware tag the simulator is built from (simulator/source.json) with the latest
// GaggiMate release and prints {current, latest, updateAvailable}. Only full releases count: not
// drafts or prereleases, and only tags like v1.2.3 (never nightlies or -rc tags). updateAvailable is
// true only when latest is a newer version than current. With --write, that newer tag is written to
// source.json. Uses GITHUB_TOKEN if set. Always exits 0: a failed lookup prints {"error": ...}.
//
//   node scripts/check-simulator-release.mjs [--write]
import fs from 'node:fs';

const SOURCE = new URL('../simulator/source.json', import.meta.url);
const RELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const write = process.argv.includes('--write');

const source = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const repo = source.firmware.repo;
const current = source.firmware.tag;

/** True if tag a is a newer release than tag b (both vX.Y.Z; an unparsable b counts as older). */
function isNewer(a, b) {
  const x = a.match(RELEASE_TAG).slice(1).map(Number);
  const m = b.match(RELEASE_TAG);
  if (!m) return true;
  const y = m.slice(1).map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

async function latestRelease() {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'gaggimate-docs-simulator-check' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  // /releases/latest already skips drafts and prereleases.
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${res.statusText}`);
  const release = await res.json();
  if (release.draft || release.prerelease) throw new Error(`unexpected draft/prerelease ${release.tag_name}`);
  if (!RELEASE_TAG.test(release.tag_name)) throw new Error(`latest release tag ${release.tag_name} is not vX.Y.Z`);
  return release.tag_name;
}

try {
  const latest = await latestRelease();
  const updateAvailable = isNewer(latest, current);
  if (write && updateAvailable) {
    source.firmware.tag = latest;
    fs.writeFileSync(SOURCE, JSON.stringify(source, null, 2) + '\n');
  }
  console.log(JSON.stringify({ current, latest, updateAvailable }));
} catch (e) {
  console.log(JSON.stringify({ current, latest: null, updateAvailable: false, error: String(e.message ?? e) }));
}
