// Simulated players. They see the level, plan about a second and a half ahead by trying a few ideas,
// then act late and imprecisely, like a thumb. They know roughly where to go (the recorded route) but never the inputs.
//   node tools/playtest.mjs [ids] [--runs=6]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { Sim, VIEW_W, MOON_LOW, MOON_HIGH } from '../js/sim.js';
import { LEVELS } from '../js/levels.js';
import { SOLUTIONS } from '../js/solutions.js';
import { rng } from './solve.mjs';
const PLAYERS = { novice: { ideas: 7, slop: 24, late: 14 }, regular: { ideas: 16, slop: 14, late: 10 }, sharp: { ideas: 36, slop: 7, late: 7 } };
const T_MAX = 150;
const sig = s => s.gates.reduce((m, g, i) => m | (g.o > 0.5 ? 1 << i : 0), 0);
function run(level, P, seed) {
  const R = rng(seed), route = SOLUTIONS[level.id].any.path, s = new Sim(level), look = new Sim(level); s.quiet = look.quiet = true;
  let cp = s.save(), cpAt = 0, at = 0, spent = 0, falls = 0, best = 0, stuck = 0, plan = null, cand = null, wall = Date.now();
  const gauss = () => (R() + R() + R() - 1.5) * 1.4;
  const progress = (q, from) => { let b = -1, g = sig(q), mask = q.stars.reduce((m, v, i) => m | (v ? 1 << i : 0), 0); for (let i = Math.max(0, Math.floor(from) - 2); i < Math.min(route.length, from + 14); i++) { const p = route[i]; if (p[5] !== g || (p[6] & ~mask)) continue; const d = Math.hypot(p[3] - q.boat.x, (p[4] - q.boat.y) * 0.8); if (d < 30) b = Math.max(b, i - d / 30); } return b; };
  while (spent < T_MAX && Date.now() - wall < 9000) {
    const snap = s.save(); let top = -1e9, pick = null;
    for (let k = 0; k < P.ideas; k++) {
      look.load(snap); const pl = k === 0 && plan ? plan : [];
      if (!pl.length) { let a = null; for (let j = 0; j < 5; j++) { if (!a || R() < 0.4) a = [snap.b.x - snap.m[5] + (R() - 0.5) * 330, MOON_LOW + R() * (R() < 0.3 ? MOON_HIGH - MOON_LOW : 70)]; pl.push([a[0], a[1], level.frost && R() < 0.12]); } }
      let v = 0, nearest = 1e9;
      for (let j = 0; j < pl.length && look.state === 'play'; j++) { if (pl[j][2]) look.freeze(); look.setMoon(pl[j][0], pl[j][1]); for (let f = 0; f < 18 && look.state === 'play'; f++) look.step(); const pr = progress(look, at); if (pr > v) v = pr; const nx = route[Math.min(route.length - 1, Math.floor(at) + 4)]; nearest = Math.min(nearest, Math.hypot(nx[3] - look.boat.x, nx[4] - look.boat.y)); }
      v = v * 10 - nearest * 0.12 + (look.state === 'won' ? 500 : look.state === 'lost' ? -200 : 0);
      if (v > top) { top = v; pick = pl; }
    }
    const a = pick[0]; plan = pick.slice(1); if (plan.length < 2) plan = null;
    for (let f = 0; f < 18 && s.state === 'play'; f++) { if (f === P.late) { if (a[2]) s.freeze(); s.setMoon(a[0] + gauss() * P.slop, a[1] + gauss() * P.slop); } s.step(); }
    spent += 0.3;
    if (s.state === 'won') return { ok: 1, t: spent, falls };
    if (s.state === 'lost') { falls++; cand = null; s.load(cp); at = cpAt; plan = null; continue; }
    if (s.cp > (cand ? cand.s.cp : cp.cp)) { cand = { s: s.save(), at: Math.max(at, progress(s, at)), t: spent }; cand.s.ice = 0; }
    if (cand && spent - cand.t > 1.2) { cp = cand.s; cpAt = cand.at; cand = null; }
    const p = progress(s, at); if (p > at) { at = p; stuck = 0; } else if ((stuck += 0.3) > 9) { at = Math.max(0, at - 6); stuck = 0; }
  }
  return { ok: 0, t: spent, falls };
}
if (!isMainThread && workerData?.play) {
  parentPort.on('message', j => { if (!j) process.exit(0); parentPort.postMessage({ j, r: run(LEVELS.find(l => l.id === j.id), PLAYERS[j.who], j.seed) }); });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), ids = args.filter(a => /^\d/.test(a)), runs = +((args.find(a => a.startsWith('--runs=')) || '').slice(7) || 4);
  const want = LEVELS.filter(l => SOLUTIONS[l.id]?.any && (!ids.length || ids.some(i => l.id === i || l.id[0] === i)));
  const jobs = [], out = {}; for (let s = 0; s < runs; s++) for (const l of want) for (const who in PLAYERS) jobs.push({ id: l.id, who, seed: s * 977 + 5 });
  const stop = Date.now() + 44000;                           // always answers within a minute
  await new Promise(done => { let live = 4; for (let i = 0; i < 4; i++) { const w = new Worker(new URL(import.meta.url), { workerData: { play: true } }); const nx = () => { const j = Date.now() < stop && jobs.shift(); if (!j) { w.terminate(); if (!--live) done(); return; } w.postMessage(j); }; w.on('message', ({ j, r }) => { ((out[j.id] ||= {})[j.who] ||= []).push(r); nx(); }); nx(); } });
  const med = a => a.sort((x, y) => x - y)[a.length >> 1];
  console.log('level'.padEnd(22) + Object.keys(PLAYERS).map(w => (w + ': finished, median s, wrecks').padEnd(38)).join(''));
  for (const l of want) console.log((l.id + ' ' + l.name).padEnd(22) + Object.keys(PLAYERS).map(w => { const r = out[l.id]?.[w] || []; return `${r.filter(x => x.ok).length}/${r.length}  ${r.length ? med(r.map(x => x.t)).toFixed(0) : '-'}s  ${(r.reduce((a, x) => a + x.falls, 0) / (r.length || 1)).toFixed(1)}`.padEnd(38); }).join(''));
  if (jobs.length) console.log(`(${jobs.length} runs not started: time limit)`);
  process.exit(0);
}
