// Fails if build-data.mjs's copy of the site's rules disagrees with the site's live code
// (the maintainer may change them). Run before publishing data/trmnl.json.
// It compares: whether a pinned message is shown, the milestones (scoring.js), LADDER_SHARE and LAB_MIN_TESTERS, and which builds count (modeCounts in lab-engine.js).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const get = async (path) => {
  const res = await fetch(`https://portwatch-vi.xyz/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.text();
};
const community = JSON.parse(await get('data/community.json'));
const tracker = JSON.parse(await get('data/tracker.json'));
const pinned = JSON.parse(await get('data/pinned.json'));
// ponytail: lab-engine.js imports its sibling modules (lab-hardware.js, which imports lab-hardware-catalog.js, and scoring.js), so they all go to a temp dir (as ES modules) and are imported from there.
const dir = mkdtempSync(join(tmpdir(), 'portwatch-'));
writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['lab-engine', 'lab-hardware', 'lab-hardware-catalog', 'scoring']) writeFileSync(join(dir, `${f}.js`), await get(`assets/js/${f}.js`));
const engine = await import(pathToFileURL(join(dir, 'lab-engine.js')));
const scoring = await import(pathToFileURL(join(dir, 'scoring.js')));
const ours = JSON.parse(readFileSync(new URL('../data/trmnl.json', import.meta.url)));
assert.equal(engine.LADDER_SHARE, 30, 'LADDER_SHARE');
assert.equal(engine.LAB_MIN_TESTERS, 25, 'LAB_MIN_TESTERS');
const scale = engine.LADDER_SHARE / 50;
assert.deepEqual(
  ours.milestones.map((m) => [m.label, m.at]),
  scoring.MILESTONES.filter((m) => m.key !== 'groundwork').map((m) => [m.label, m.key === 'complete' ? 100 : Math.round(m.at * scale * 10) / 10]),
  'milestones',
);
// The site's ranking: each open build in its best mode that counts, like labViews in app.js.
const nuked = new Set(tracker.nukedBuilds.map((n) => n.lab));
const scores = Object.entries(community.builds)
  .filter(([id, b]) => (b.status ?? 'testing') === 'testing' && !nuked.has(id))
  .map(([, b]) => ['on', 'off'].filter((m) => engine.modeCounts(b, m)).map((m) => (b.rt === m ? b.lab?.score : b.modes?.[m]?.lab?.score ?? b.modes?.[m]?.score)))
  .filter((s) => s.length)
  .map((s) => Math.max(...s))
  .sort((a, b) => b - a);
assert.equal(ours.builds, scores.length, 'builds ranked');
assert.equal(ours.score, scores[0], 'score');
assert.deepEqual(ours.markers.map((m) => m.score).sort((a, b) => a - b), scores.slice(0, 6).sort((a, b) => a - b), 'top 6');
assert.equal(ours.pinned?.name ?? null, pinned.show !== false && String(pinned.text ?? '').trim() ? String(pinned.name || '4lwayz').slice(0, 40) : null, 'pinned message shown or hidden');
console.log(`OK: ${ours.leader} ${ours.score}% matches the site's rules`);
