// Solver: explores the real simulation (Go-Explore style) until it finds a way to finish.
//   node tools/solve.mjs                 solve everything, write js/solutions.js
//   node tools/solve.mjs 3-2 --stars     one level
import { Sim, MOON_LOW, MOON_HIGH, VIEW_W } from '../js/sim.js';

const FRAMES = 18;                                   // one decision every 0.3 s - human pace
const LOWS = [MOON_HIGH, 470, 415, MOON_LOW];
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function act(sim, a) {                        // a = [mx, my, freeze]
  if (a[2]) sim.freeze();
  sim.setMoon(a[0], a[1]);
  for (let f = 0; f < FRAMES && sim.state === 'play'; f++) sim.step();
}
export function cellKey(sim) {
  const b = sim.boat;
  let k = (b.x / 13 | 0) + ',' + (b.y / 22 | 0) + ',' + sim.stars.join('') + ',' + (b.vx > 60 ? 1 : b.vx < -60 ? 2 : 0);
  if (sim.gates.length) k += 'g' + sim.gates.map(g => g.o > 0.9 ? 1 : 0).join('');
  if (sim.lava.length) { let c = 0; for (let i = 0; i < sim.n; i++) if (sim.lavaIdx[i] >= 0 && sim.heat[i] <= 0) c++; k += 'l' + (c / 3 | 0); }
  if (sim.L.frost) k += sim.ice > 0 ? 'i' : '';
  if (sim.L.pools || sim.L.watch) for (const x of sim.L.watch || []) k += 'p' + (sim.surf(x) / 26 | 0);
  if (sim.moon2) k += 'm' + ((sim.t / sim.L.moon2.period * 8 | 0) % 8);
  return k;
}
// long levels: solve buoy to buoy, picking up the stars that lie on the way, then fall back to one big search
export function solve(level, o = {}) {
  const buoys = level.buoys || [], t0 = Date.now(), ms = o.ms || 12000;
  if (buoys.length > 1) {
    const stops = [...buoys.keys(), -1]; let start = null, acts = [], ok = true;
    for (let i = 0; i < stops.length; i++) {
      const lim = stops[i] < 0 ? 1e9 : buoys[stops[i]];
      const need = o.stars ? (level.stars || []).map(s => s[0] < lim ? 1 : 0) : [0, 0, 0];
      const r = explore(level, { ...o, ms: ms * 0.7 / stops.length, start, until: stops[i], need });
      if (!r.ok) { ok = false; break; }
      acts = acts.concat(r.acts); start = r.end;
    }
    if (ok) return { ok: true, acts, t: start.t, stars: start.st.reduce((a, b) => a + b, 0), cells: 0 };
  }
  return explore(level, { ...o, ms: Math.max(2000, ms - (Date.now() - t0)) });
}
export function explore(level, { stars = 0, ms = 20000, seed = 1, maxT = 170, start = null, until = -1, need = null } = {}) {
  const R = rng(seed), sim = new Sim(level); sim.quiet = true; if (start) sim.load(start);
  const arch = new Map(), list = [];
  const sw = stars ? 6 : 0;
  const add = (key, node) => { const o = arch.get(key); if (!o) { node.key = key; node.n = 0; arch.set(key, node); list.push(node); return true; } if (node.t < o.t - 0.25) { o.s = node.s; o.p = node.p; o.a = node.a; o.t = node.t; o.n *= 0.5; return true; } return false; };
  add(cellKey(sim), { s: sim.save(), p: null, a: null, t: sim.t, stC: sim.starCount() });
  const t0 = Date.now(); let best = null, it = 0, foundAt = 0;
  while (Date.now() - t0 < ms) {
    if (best && Date.now() - foundAt > ms * 0.35) break;
    it++;
    // favour cells tried least; tournament
    let node = list[R() * list.length | 0];
    for (let k = 0; k < 5; k++) { const c = list[R() * list.length | 0]; if (c.n - c.stC * sw - c.s.cp * 9 < node.n - node.stC * sw - node.s.cp * 9) node = c; }
    if (R() < 0.35) { for (let k = 0; k < 4; k++) { const c = list[list.length - 1 - (R() * Math.min(60, list.length) | 0)]; if (c.n < node.n) node = c; } }
    node.n++;
    if (best && node.t > best.t) continue;
    sim.load(node.s);
    let a = null; const len = 3 + (R() * 9 | 0);
    let cur = { p: node.p, a: node.a, t: node.t, s: node.s };
    for (let j = 0; j < len; j++) {
      if (!a || R() < 0.45) {
        const rel = [-165, -120, -90, -65, -40, -15, 0, 15, 40, 65, 90, 120, 165][R() * 13 | 0];
        const bx = sim.boat.x - sim.cam;
        const mx = R() < 0.75 ? bx + rel : R() * VIEW_W;
        a = [Math.round(Math.max(6, Math.min(VIEW_W - 6, mx))), LOWS[R() < 0.15 ? 0 : 1 + (R() * 3 | 0)], 0];
      }
      const aa = [a[0], a[1], sim.L.frost && (sim.ice > 0 ? R() < 0.12 : R() < 0.15) ? 1 : 0];
      act(sim, aa);
      cur = { p: cur, a: aa, t: sim.t, s: null };
      if (sim.state === 'lost' || sim.t > maxT) break;
      if (sim.state === 'won' && until >= 0) break;
      if (until >= 0 ? sim.cp >= until && need.every((v, i) => !v || sim.stars[i]) : sim.state === 'won') {
        if ((until >= 0 || sim.starCount() >= stars) && (!best || sim.t < best.t)) { best = { t: sim.t, node: cur, stars: sim.starCount(), end: sim.save() }; if (!foundAt) foundAt = Date.now(); }
        break;
      }
      const s = sim.save(); cur.s = s; cur.stC = sim.starCount();
      const key = cellKey(sim);
      if (add(key, cur)) { cur = { p: cur.p, a: cur.a, t: cur.t, s, stC: cur.stC }; }
    }
  }
  if (!best) { let far = 0, st = 0; for (const c of list) { far = Math.max(far, c.s.b.x); st = Math.max(st, c.stC || 0); } return { ok: false, cells: list.length, it, far, st, list }; }
  const acts = []; for (let c = best.node; c && c.a; c = c.p) acts.push(c.a);
  acts.reverse();
  return { ok: true, end: best.end, t: best.t, stars: best.stars, acts, cells: list.length, it, list };
}
// replay a list of actions from the start: the proof
export function replay(level, acts) {
  const s = new Sim(level); s.quiet = true; const path = [];
  for (const a of acts) { path.push([a[0], a[1], a[2], Math.round(s.boat.x), Math.round(s.boat.y), s.gates.reduce((m, g, i) => m | (g.o > 0.5 ? 1 << i : 0), 0), s.stars.reduce((m, v, i) => m | (v ? 1 << i : 0), 0)]); act(s, a); if (s.state !== 'play') break; }
  return { state: s.state, t: s.t, stars: s.starCount(), path };
}

// command line ------------------------------------------------------------------
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
if (!isMainThread && workerData?.solve) {
  const { LEVELS } = await import('../js/levels.js');
  parentPort.on('message', j => {
    if (!j) return process.exit(0);
    let L = LEVELS.find(l => l.id === j.id);
    if (j.patch) L = { ...L, ...j.patch };
    const r = solve(L, { stars: j.stars, ms: j.ms, seed: j.seed });
    delete r.list; delete r.end; parentPort.postMessage({ j, r });
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { LEVELS } = await import('../js/levels.js');
  const args = process.argv.slice(2), ids = args.filter(a => /^\d/.test(a) && !a.startsWith('--'));
  const opt = k => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
  const ms = +(opt('ms') || 12000), want = LEVELS.filter(l => !ids.length || ids.some(i => l.id === i || i === l.id[0]));
  const out = fileURLToPath(new URL('../js/solutions.js', import.meta.url));
  let sol = {}; try { sol = (await import('../js/solutions.js')).SOLUTIONS; } catch {}
  const jobs = []; for (const l of want) for (const stars of args.includes('--plain') ? [0] : args.includes('--stars') ? [3] : [0, 3]) for (let k = 0; k < +(opt('race') || 1); k++) jobs.push({ id: l.id, stars, ms, seed: +(opt('seed') || 1) + k * 31 });
  const res = {};
  await new Promise(done => {
    let live = 0; const n = Math.min(4, jobs.length);
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL(import.meta.url), { workerData: { solve: true } }); live++;
      const next = () => { const j = jobs.shift(); if (!j) { w.postMessage(null); if (!--live) done(); return; } w.postMessage(j); };
      w.on('message', ({ j, r }) => { const o = (res[j.id] ||= {}), was = o[j.stars]; if (!was || (r.ok && (!was.ok || r.t < was.t))) o[j.stars] = r; next(); }); next();
    }
  });
  let bad = 0;
  for (const l of want) {
    const a = res[l.id][0], b = res[l.id][3]; let line = l.id + ' ' + l.name.padEnd(16);
    for (const [n, r] of [['finish', a], ['3 stars', b]]) {
      if (!r) continue;
      if (r.ok) { const p = replay(l, r.acts); if (p.state !== 'won') { bad++; line += ' REPLAY MISMATCH'; } else line += `  ${n} ${p.t.toFixed(1)}s (${p.stars}*)`;
        if (n === 'finish') (sol[l.id] ||= {}).any = { t: +p.t.toFixed(2), path: p.path }; else (sol[l.id] ||= {}).all = { t: +p.t.toFixed(2), path: p.path }; }
      else { bad++; line += `  ${n}: NOT FOUND (cells ${r.cells}, furthest x ${r.far | 0}, best stars ${r.st})`; }
    }
    console.log(line);
  }
  fs.writeFileSync(out, '// Generated by tools/solve.mjs - recorded proofs, also used for hints.\n// Each step (0.3 s): [moon x, moon y, tap, boat x, boat y, open gates, stars held]\nexport const SOLUTIONS = ' + JSON.stringify(sol).replace(/\},"(\d-\d)"/g, '},\n"$1"') + ';\n');
  console.log(bad ? `${bad} problem(s)` : 'all proven'); process.exit(bad ? 1 : 0);
}
