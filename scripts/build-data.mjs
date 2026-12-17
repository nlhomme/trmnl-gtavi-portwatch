// Builds data/trmnl.json from PortWatch VI's public data (run by .github/workflows/build-data.yml):
//   https://portwatch-vi.xyz/data/community.json  the PortWatch Lab's scores (what the site's headline shows)
//   https://portwatch-vi.xyz/data/tracker.json    only its `nukedBuilds` list (builds taken off GitHub leave the bar at once)
//   https://portwatch-vi.xyz/data/pinned.json     the owner's pinned message (shown on Full and Half vertical, and on the X's Half horizontal)
// TRMNL polls the small output instead of those files, which can go over TRMNL's polling size limit.
import { writeFileSync } from 'node:fs';

// Ranks Lab builds the way the site's homepage does (renderOverall/labViews in assets/js/app.js, modeCounts in
// assets/js/lab-engine.js). Scores are already computed in community.json (`lab.score`), so nothing is re-scored here:
// only which builds and ray-tracing modes count. scripts/check-drift.mjs compares the result with the site's own code.
const LADDER_SHARE = 30; // lab-engine.js: Playable sits at 30%
const LAB_MIN_TESTERS = 25; // lab-engine.js: testers a mode needs before it counts
// scoring.js MILESTONES without Groundwork (the Lab starts at "Exe runs"), at x LADDER_SHARE / 50 like the site's labAt.
const MILESTONES = [
  ['loads', 'Exe runs', 10], ['boots', 'First frame', 20], ['menu', 'Main menu', 30], ['world', 'In the world', 40],
  ['playable', 'Playable', 50], ['complete', 'Complete', 100],
].map(([key, label, at]) => ({ key, label, at: key === 'complete' ? 100 : Math.round((at * LADDER_SHARE) / 5) / 10 }));

// One ray-tracing mode of a build, or null when it does not count: the site's modeCounts.
// Since 2026-12-16 RT is always on; 'off' returns null (rtMode('off') = null in lab-engine.js).
// A burst-mode build (too many new-account reports) waits off the bar (modeUnderReview).
function modeOf(b, mode) {
  if (mode === 'off') return null; // RT off was removed on 2026-12-16
  if (b.burst) return null; // burst-flagged builds wait off the bar until established accounts outnumber them
  const m = b.modes?.[mode];
  const main = b.rt === mode; // the main entry is the build's better-scoring mode
  if (!main && !(m?.testers > 0)) return null;
  const full = m?.lab ? m : main && b.lab ? b : null; // the mode in full; older runs only have score, fps and fidelity
  const score = main ? b.lab?.score : m.lab ? m.lab.score : m.score;
  if (!Number.isFinite(score)) return null;
  const testers = (main ? m?.testers ?? b.testers : m.testers) || 0;
  const playable = full ? full.lab.playable : m.score >= LADDER_SHARE;
  const gta = full ? full.gta : { fps: m.fps, render: m.render };
  const has = (v) => v != null && v !== '' && Number.isFinite(+v);
  const parts = { perf: ['fps'], render: ['render'], memory: ['vramGb', 'ramGb'] }; // every part of a Playable score must be measured
  const missing = playable && Object.keys(parts).some((k) => !(parts[k].some((f) => has(gta?.[f])) || full?.need?.[k] === 0));
  if (testers < LAB_MIN_TESTERS || missing) return null;
  return { name: b.name, score, testers, reached: (full ? full.lab.reached : playable ? 'playable' : null) || 'loads' };
}

// The pinned message (assets/js/pinned.js: up to 500 characters, **bold**, links, line breaks, optional GIF and call-out) as one
// short plain-text line for the e-ink screen: no markup, links reduced to their host, cut at a word to PINNED_CHARS. null = nothing to show.
const PINNED_CHARS = 200;
function pinnedLine(p) {
  if (!p || typeof p !== 'object') throw new Error('pinned.json format changed?');
  const text = String(p.text ?? '').replaceAll('**', '').replace(/https:\/\/(?:www\.)?([^\s/<>"']+)[^\s<>"']*/g, '$1').replace(/\s+/g, ' ').trim();
  if (p.show === false || !text) return null;
  const cut = text.length > PINNED_CHARS ? `${text.slice(0, PINNED_CHARS).replace(/\s+\S*$/, '')}…` : text;
  return { name: String(p.name || '4lwayz').slice(0, 40), text: cut, updated: p.updated ?? null };
}
export function transform(community, tracker, pinned) {
  if (!community?.builds || !Array.isArray(tracker?.nukedBuilds)) throw new Error('community.json or tracker.json format changed?');
  const nuked = new Set(tracker.nukedBuilds.map((n) => n.lab).filter(Boolean));
  const ranked = Object.entries(community.builds)
    .filter(([id, b]) => (b.status ?? 'testing') === 'testing' && !nuked.has(id))
    .map(([, b]) => ['on'].map((m) => modeOf(b, m)).filter(Boolean).sort((a, c) => c.score - a.score || c.testers - a.testers)[0])
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || b.testers - a.testers);
  const leader = ranked[0];
  const idx = (k) => MILESTONES.findIndex((m) => m.key === k);
  const furthest = ranked.reduce((b, r) => Math.max(b, idx(r.reached)), 0);
  const top3 = ranked.slice(0, 3);
  const round1 = (v) => Math.round(v * 10) / 10;

  // Top 6 on the bar. Like the site, spread the markers so they never overlap (min gap in % of bar width).
  const GAP = 6;
  const markers = ranked.slice(0, 6).map((r) => ({
    name: r.name, initials: r.name.slice(0, 2).toUpperCase(), score: r.score, x: r.score, leader: r === leader,
  })).sort((a, b) => a.x - b.x);
  markers.forEach((m, i) => { m.a = i ? Math.max(m.x, markers[i - 1].a + GAP) : m.x; });
  const shift = markers.reduce((s, m) => s + (m.x - m.a), 0) / Math.max(1, markers.length);
  // Markers are drawn in 12%-wide boxes centred on `a`, so keep a within [6, 90] (the leader's name label then stays on screen in portrait); `left` = box start (integer, for w--[Ncqw]).
  markers.forEach((m, i) => { m.a = Math.max(6, i ? Math.max(m.a + shift, markers[i - 1].a + GAP) : m.a + shift); });
  const over = markers.length ? markers[markers.length - 1].a - 90 : 0;
  markers.forEach((m) => { if (over > 0) m.a -= over; m.a = Math.round(m.a); m.left = m.a - 6; });

  return {
    updated: community.updated, // when the site's Lab scoring run last wrote community.json (ISO, UTC)
    score: leader ? leader.score : 0,
    leader: leader ? leader.name : null,
    leader_reached_label: leader ? MILESTONES[idx(leader.reached)].label : null,
    furthest_label: MILESTONES[furthest].label,
    top3: top3.length ? round1(top3.reduce((a, r) => a + r.score, 0) / top3.length) : 0,
    testers: community.totals?.testers ?? 0,
    builds: ranked.length,
    milestones: MILESTONES.map((m, i) => ({
      label: m.label, at: m.at, left: Math.max(0, Math.round(m.at - 7)), // label box is 14% wide, centred on the tick
      state: i <= furthest ? 'reached' : i === furthest + 1 ? 'next' : 'todo',
    })),
    markers,
    pinned: pinnedLine(pinned), // the owner's pinned message, or null
  };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const get = async (path) => {
    const res = await fetch(`https://portwatch-vi.xyz/${path}`);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  };
  writeFileSync(new URL('../data/trmnl.json', import.meta.url), JSON.stringify(transform(await get('data/community.json'), await get('data/tracker.json'), await get('data/pinned.json')), null, 1) + '\n');
}
