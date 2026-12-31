// Honest simulated players: none of them can look into the future.
//   first-timer  no plan: heads for the lighthouse, lifting or lowering for whatever is directly ahead
//   sloppy       knows the idea (the recorded route) but moves slowly with errors of 12 / 25 / 40 units
//   lazy         one straight swipe at a fixed height. If this wins past the first landscape, the level is empty.
//   needs        takes away ice / the second moon / the bells' help and asks the solver to win anyway (--needs)
import { Sim, GAP } from '../js/sim.js';
import { LEVELS } from '../js/levels.js';
import { SOLUTIONS } from '../js/solutions.js';
import { rng, explore } from './solve.mjs';
const gates = s => s.gates.reduce((m, g, i) => m | (g.o > 0.5 ? 1 << i : 0), 0);
const make = l => { const s = new Sim(l); s.quiet = true; return s; };

export function firstTimer(l, seed = 1, limit = 40) {
  const R = rng(seed); let s = make(l), falls = 0, t = 0; const goal = l.goal, dir = Math.sign(goal[0] - l.boat[0]);
  while (t < limit) {
    const x = s.boat.x; let h = l.sea;
    if (Math.abs(goal[0] - x) < 60) h = goal[1] + 4;
    for (let d = 0; d <= 60; d += 5) { const g = s.z[s.cell(x + dir * d)]; if (g + 20 > h) h = g + 20; }
    for (const a of l.arches || []) if (x + dir * 62 > a[0] - 6 && x - 24 < a[1] && h + 34 > a[2] && h < a[3]) h = a[2] - 38;
    for (const u of s.urch) if (Math.abs(u.x - x - dir * 25) < 45) h = u.y > h + 14 ? Math.min(h, u.y - 42) : Math.max(h, u.y + 26);
    const lead = Math.min(45, Math.abs(goal[0] - x));
    s.setMoon(x + dir * lead + (R() - 0.5) * 12, h + GAP + (R() - 0.5) * 12);
    for (let f = 0; f < 12; f++) s.step(); t += 0.2;
    if (s.state === 'won') return { ok: 1, t, falls }; if (s.state === 'lost') { falls++; s = make(l); }
  }
  return { ok: 0, t, falls };
}
export function sloppy(l, slop, seed, key = 'any', limit = 90) {
  const R = rng(seed), g = () => (R() + R() + R() - 1.5) * 1.2, path = SOLUTIONS[l.id][key].path; let s = make(l), i = 0, wait = 0, t = 0, falls = 0;
  let nx = g() * slop, ny = g() * slop;
  while (t < limit) {
    const p = path[Math.min(i, path.length - 1)], q = path[Math.min(i + 1, path.length - 1)];
    if (R() < 0.25) { nx = g() * slop; ny = g() * slop; }                       // a thumb drifts, it doesn't jitter
    s.setMoon(p[0] + nx, p[1] + ny); for (let f = 0; f < 9; f++) s.step(); t += 0.15; wait += 0.15;
    if (s.state === 'won') return { ok: 1, t, falls };
    if (s.state === 'lost') { falls++; s = make(l); i = 0; wait = 0; continue; }
    const near = Math.hypot(q[3] - s.boat.x, q[4] - s.boat.y) < 26 && gates(s) === q[5];
    if ((near && wait > 0.28) || wait > 2.4) { if (wait > 2.4 && !near && R() < 0.35) { s = make(l); i = 0; wait = 0; continue; } i = Math.min(i + 1, path.length); wait = 0; if (path[i]?.[2]) s.freeze(); if (i >= path.length) { i = path.length - 1; if (R() < 0.1) { s = make(l); i = 0; } } }
  }
  return { ok: 0, t, falls };
}
export function lazy(l) {
  for (let h = 100; h <= 340; h += 20) { const s = make(l); s.setMoon(s.tx, h + GAP); for (let f = 0; f < 60; f++) s.step(); s.setMoon(l.goal[0], h + GAP); for (let f = 0; f < 360 && s.state === 'play'; f++) s.step(); if (s.state === 'won') return h; }
  return 0;
}
const args = process.argv.slice(2), ids = args.filter(a => /^\d/.test(a)), want = LEVELS.filter(l => !ids.length || ids.some(i => l.id === i || l.id[0] === i));
if (process.argv[1].endsWith('playtest.mjs')) {
  const N = 12, med = a => a.sort((x, y) => x - y)[a.length >> 1];
  console.log('level'.padEnd(23) + 'first-timer   sloppy 12     sloppy 25     sloppy 40     lazy swipe' + (args.includes('--needs') ? '   without its trick' : ''));
  for (const l of want) {
    const col = f => { const r = [...Array(N)].map((_, k) => f(k * 71 + 3)); const w = r.filter(x => x.ok); return `${Math.round(w.length / N * 100)}% ${w.length ? med(w.map(x => x.t)).toFixed(0) + 's' : '-'} ${(r.reduce((a, x) => a + x.falls, 0) / N).toFixed(1)}x`.padEnd(14); };
    let line = (l.id + ' ' + l.name).padEnd(23) + col(k => firstTimer(l, k)) + [12, 25, 40].map(q => col(k => sloppy(l, q, k))).join('') + (lazy(l) ? 'WINS' : 'fails').padEnd(12);
    if (args.includes('--needs')) for (const [n, on, patch] of [['ice', l.frost, { frost: false }], ['red moon', l.moon2, { moon2: null }]]) if (on) line += ` ${n}: ${explore({ ...l, ...patch }, { ms: 3000, seed: 4 }).ok ? 'not needed' : 'needed'}`;
    console.log(line);
  }
}
