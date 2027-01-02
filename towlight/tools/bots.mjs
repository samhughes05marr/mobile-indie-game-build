// node tools/bots.mjs [ids] : proves each level and plays it with imperfect, human-speed players
import { Sim, RANGE, DT } from '../js/sim.js'; import { LEVELS } from '../js/levels.js'; import fs from 'node:fs';
export const rng = s => () => (s = (s + 0x6d2b79f5) | 0, ((t) => { t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; })(s));
// ---- solver: explore by (lantern, hold time) / (glide time) choices, remembering the quickest way to each place
export function solve(L, all, ms, seed = 1) {
  const R = rng(seed), seen = new Map(), cells = [], end = Date.now() + ms; let best = null; const phase = L.tide || L.wheels[0] && Math.abs(L.wheels[0].secs) || 0;
  const key = s => { const b = s.boat; return [b.x / 40 | 0, b.y / 40 | 0, b.vy / 130 | 0, all ? s.lit.join('') : '', s.gates.map(g => g.on).join(''), phase ? (s.t / phase * 4 | 0) % 4 : 0].join(); };
  const add = (s, acts) => { const k = key(s), o = seen.get(k); if (o && o.s.t <= s.t) return; const c = { s, acts, n: 0 }; if (o) Object.assign(o, c); else { seen.set(k, c); cells.push(c); } };
  add(new Sim(L), null);
  const score = c => (c.s.boat.y / L.len + (all ? c.s.lit.reduce((a, b) => a + b, 0) / c.s.lit.length * 1.5 : 0)) * 1 - c.n * 0.05 - c.s.t * 0.004;
  while (Date.now() < end) {
    let c = cells[R() * cells.length | 0]; for (let i = 0; i < 9; i++) { const d = cells[R() * cells.length | 0]; if (score(d) > score(c)) c = d; } c.n++;
    const s = c.s.clone(), near = s.lamps.map((_, i) => i).filter(i => i !== s.hold && s.reach(i) <= RANGE), go = R() < 0.85 && near.length ? near[R() * near.length | 0] : -1, n = 4 + (R() * R() * 90 | 0);
    if (go >= 0) s.hook(go); else s.release(); let k = 0; for (; k < n && s.state === 'play'; k++) s.step();
    if (s.state === 'play' && go >= 0 && R() < 0.8) s.release(); const acts = { p: c.acts, go, n: k, rel: go >= 0 && s.hold < 0 };
    if (s.state === 'lost') continue; if (s.state === 'won') { if (all && s.lit.includes(0)) continue; if (!best || s.t < best.t) best = { t: s.t, acts }; continue; } if (best && s.t > best.t) continue; add(s, acts);
  }
  if (!best) return null; const list = []; for (let a = best.acts; a; a = a.p) list.unshift([a.go, a.n, a.rel ? 1 : 0]); return { t: +best.t.toFixed(2), acts: list };
}
export function replay(L, acts, each) { const s = new Sim(L); for (const [go, n, rel] of acts) { if (go >= 0) s.hook(go); else s.release(); for (let k = 0; k < n && s.state === 'play'; k++) { s.step(); each && each(s); } if (rel) s.release(); } return s; }
// ---- players. react: seconds of delay, jit: timing error, each with no lookahead beyond what a person sees
export const PLAYERS = {
  'holds everything': { moor: 1, react: 0.35, jit: 0.1 },             // safe beginner: hauls in, stops, looks, tags the next
  'flings at random': { moor: 0, react: 0.25, jit: 0.1, blind: 1 },   // hammers whatever is furthest ahead
  'casual': { moor: 0, react: 0.24, jit: 0.07, look: 1, fuzz: 90, slip: 0.12 },             // glances one glide ahead, sloppy timing
  'practised': { moor: 0, react: 0.15, jit: 0.03, look: 1, fuzz: 30, slip: 0.02 } };
// what a person sees: "if I take that one, then that one, where do I end up?"
function run(c, i, rel, n) { c.hook(i); for (let k = 0; k < n && c.state === 'play'; k++) { c.step(); if (c.hold >= 0 && c.reach(c.hold) < rel && c.haul > 0.08) { c.release(); n = Math.min(n, k + 16); } } return c; }
const worth = (c, L) => c.state === 'lost' ? -1e4 : c.state === 'won' ? 1e5 : c.boat.y + Math.min(150, c.boat.vy * 0.5) + (c.hold >= 0 && c.reach(c.hold) < 40 ? 40 : 0);
function plan(s, L, R, g, fuzz, last, stall) {
  let best = { v: -1e9 }; const opts = (c) => c.lamps.map((_, i) => i).filter(i => c.reach(i) <= RANGE - 4);
  const then = (c, i) => { if (c.state !== 'play') return worth(c, L); let u = worth(c, L) - 120; for (const k of opts(c)) if (k !== i) for (const r2 of [45, 14]) u = Math.max(u, worth(run(c.clone(), k, r2, 75), L)); return u; };
  const see = (v, o) => { v += g() * fuzz; if (v > best.v) best = { v, ...o }; };
  for (const i of opts(s)) { if (i === s.hold) continue; for (const rel of [45, 14]) {
    const c = run(s.clone(), i, rel, 100); let v = then(c, i); const w = s.lamps[i].winch;
    if (w != null && !s.gates[w].on && s.gates[w].y > s.boat.y && c.state !== 'lost') v += 1e3; if (i === last && stall < 1.5) v -= 260; see(v, { i, rel });
  } }
  const c = s.clone(); c.release(); for (const n of [12, 14, 16]) { for (let k = 0; k < n && c.state === 'play'; k++) c.step(); see(then(c.clone(), -1) - 15, { i: -1, n: 12 }); }      // or just glide a little longer
  return best;
}
export function play(L, P, seed, max = 75) {
  const R = rng(seed), g = () => (R() + R() + R() - 1.5) * 1.4; let sinks = 0, t = 0;
  while (t < max) {
    const s = new Sim(L); let wait = P.react + Math.abs(g()) * P.jit, rel = null, top = 0, stall = 0, sling = 0, last = -1;
    while (s.state === 'play' && t < max) {
      t += DT; s.step(); const b = s.boat; if (b.y > top + 5) { top = b.y; stall = 0; } else stall += DT;
      if (wait > 0) { wait -= DT; continue; }
      if (s.hold >= 0) {                                                                 // on a rope: when to let go?
        const l = s.lamps[s.hold], d = s.reach(s.hold), wheel = l.wheel != null, needed = l.winch != null && !s.gates[l.winch].on;
        if (needed) continue;
        if (rel != null && d < rel && !(wheel && b.vy < 30 && s.haul < 7) && !(L.tide && !P.blind && Math.sin(2 * Math.PI * s.t / L.tide) < -0.2 && d < 30 && b.vy < 60)) { s.release(); wait = P.react * 0.5 + Math.abs(g()) * P.jit; continue; }
        if (d > 26 || s.haul < 0.5) continue;
      }
      const ready = s.gates.find(g => !g.on && g.open < 0.5 && g.y > b.y), winch = ready && s.lamps.findIndex(l => l.winch === s.gates.indexOf(ready));
      let open = s.lamps.map((l, i) => i).filter(i => i !== s.hold && s.reach(i) <= RANGE - 4 && (s.lamps[i].y > b.y + 25 || b.vy < 15 || P.look));
      if (s.hold >= 0 && !(P.look && open.length) && !open.some(i => s.lamps[i].y > s.lamps[s.hold].y + 30)) {       // nothing further on is in reach: drop back and sling through
        if (wouldBe(L, s) ) continue; s.release(); sling = 0.55 + R() * 0.5; wait = sling; continue;
      }
      if (!open.length) continue; let i;
      if (winch != null && winch >= 0 && open.includes(winch) && !P.blind) i = winch;
      else if (P.look && R() > P.slip) {
        const q = plan(s, L, R, g, P.fuzz * (stall > 4 ? 3 : 1), last, stall); if (q.v < -5e3 && s.hold >= 0) { wait = 0.2; continue; }
        if (q.i < 0) { if (s.hold >= 0) s.release(); wait = 0.15; continue; }
        i = last = q.i; s.hook(i); rel = q.rel + g() * 400 * P.jit; if (q.rel < 20) rel = Math.max(8, Math.min(30, rel)); wait = 0.1; continue;
      }
      else if (stall > 5) i = open[R() * open.length | 0]; else i = open.reduce((a, c) => s.lamps[c].y > s.lamps[a].y ? c : a);
      s.hook(i); rel = P.moor && !sling ? null : 42 + g() * 400 * P.jit; sling = 0; wait = 0.1;
    }
    if (s.state === 'won') return { t: s.t, total: t, sinks, lit: s.lit.reduce((a, b) => a + b, 0) / s.lit.length, chain: s.best }; if (s.state === 'lost') sinks++;
  }
  return null;
}
const wouldBe = (L, s) => L.tide && Math.sin(2 * Math.PI * s.t / L.tide) < 0;             // wait on the rope until the tide turns
if (process.argv[1]?.endsWith('bots.mjs')) {
  const N = +(process.argv.find(a => a.startsWith('--n='))?.slice(4) || 10), ids = process.argv.slice(2).filter(a => !a.startsWith('--')).map(Number), ms = +(process.argv.find(a => a.startsWith('--ms='))?.slice(5) || 2500), sol = {};
  for (const L of LEVELS) {
    if (ids.length && !ids.includes(L.id)) continue; const a = solve(L, false, ms), b = solve(L, true, ms); sol[L.id] = { fast: a, all: b };
    let o = `${String(L.id).padStart(2)} ${L.name.padEnd(17)} best ${a ? a.t.toFixed(1) : 'NONE'}s  all lit ${b ? b.t.toFixed(1) + 's' : 'NONE'}  |`;
    for (const k in PLAYERS) { const r = [...Array(N)].map((_, i) => play(L, PLAYERS[k], i * 77 + 5)), w = r.filter(Boolean), m = f => w.length ? w.map(f).sort((a, b) => a - b)[w.length >> 1] : 0; o += ` ${k}: ${w.length * 100 / N | 0}% ${m(x => x.total).toFixed(0)}s ${m(x => x.sinks)}x lit${m(x => x.lit * 100) | 0} |`; }
    console.log(o);
  }
  if (process.argv.includes('--save')) { const f = new URL('../.sol-' + ids.join('_') + '.json', import.meta.url); fs.writeFileSync(f, JSON.stringify(sol)); }
}
