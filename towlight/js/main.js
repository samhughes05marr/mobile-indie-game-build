// Towlight: screens, touch, saving and the frame loop.
import { Sim, DT, W, RANGE } from './sim.js'; import { LEVELS, LANDS } from './levels.js'; import { SOLUTIONS } from './solutions.js'; import { Render, INK } from './render.js'; import { Sound } from './audio.js';
const $ = id => document.getElementById(id), KEY = 'towlight.trial', HZ = 10;
let S = { done: {}, skip: {}, cur: 1, mute: false }; try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const R = new Render($('cv')), snd = new Sound(S.mute);
let mode = 'title', level = LEVELS[0], sim = new Sim(level), press = null, acc = 0, deadT = 0, wonT = 0, falls = 0, spent = 0, rec = [], hint = null, started = false, heldEver = false, demoT = 0;

const passed = id => S.done[id] || S.skip[id], open = l => l.id <= 1 || passed(l.id - 1) || passed(l.id) || l.id <= Object.keys({ ...S.done, ...S.skip }).length + 2;
function size() { const r = $('stage').getBoundingClientRect(); R.resize(r.width, r.height, window.devicePixelRatio); }
function ink(land) { const I = INK[land], r = document.documentElement.style; r.setProperty('--bg', I.bg); r.setProperty('--land', I.land[1]); document.querySelector('meta[name=theme-color]').content = I.water; }
function show(m) { mode = m; for (const id of ['title', 'map', 'pause', 'win']) $(id).hidden = id !== m; $('hud').hidden = m !== 'play'; $('banner').hidden = m !== 'play'; press = null; if (m !== 'play') sim.release?.(); }
const clock = t => t.toFixed(1) + 's';

function play(l) { level = l; S.cur = l.id; save(); falls = spent = 0; ink(l.land); R.setLevel(l); snd.setLand(l.land); fresh(); show('play'); $('bHint').classList.remove('call'); const b = $('banner'); b.innerHTML = `<b>${l.name}</b><span>${l.tip}</span>`; b.classList.add('show'); clearTimeout(play.t); play.t = setTimeout(() => b.classList.remove('show'), l.id < 3 ? 9000 : 5200); }
function fresh() { sim = new Sim(level); deadT = wonT = acc = 0; rec = []; hint = null; started = false; press = null; R.cam = null; R.trail = []; R.flow = []; tally(); }
function tally(pop) { const n = sim.lit.reduce((a, b) => a + b, 0), m = sim.lamps.length; $('count').textContent = `${n}/${m}`; $('count').parentElement.classList.toggle('full', n === m); if (pop) { const e = $('count').parentElement; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } }

function win() {
  const d = S.done[level.id] || {}, n = sim.lit.reduce((a, b) => a + b, 0), m = sim.lamps.length, t = sim.t, had = d.t, best = had == null || t < had; if (best) { d.t = t; d.g = rec; } d.lit = Math.max(d.lit || 0, n); S.done[level.id] = d; delete S.skip[level.id]; save();
  $('wTime').textContent = clock(t); $('wBest').textContent = had == null ? 'first time home' : best ? `new best, was ${clock(had)}` : `best ${clock(had)}`; $('wLit').textContent = `${n} of ${m}`; $('wAll').textContent = n === m ? 'every lantern lit' : 'lanterns lit'; $('wLitBox').classList.toggle('full', n === m);
  $('bNext').textContent = LEVELS[level.id] ? 'Next' : 'Back to the river'; $('wEnd').hidden = !!LEVELS[level.id]; show('win');
}
function map() {
  let h = ''; for (const k in LANDS) { const I = INK[k], ls = LEVELS.filter(l => l.land === k); h += `<section style="--w:${I.water};--l:${I.land[1]};--e:${I.edge}"><h3>${LANDS[k]}</h3><div>${ls.map(l => { const d = S.done[l.id], full = d && d.lit === new Sim(l).lamps.length; return `<button data-id="${l.id}" class="${d ? 'done' : ''} ${full ? 'full' : ''}" ${open(l) ? '' : 'disabled'} aria-label="${l.name}"><b>${l.id}</b><i>${d ? clock(d.t) : ''}</i></button>`; }).join('')}</div></section>`; }
  $('list').innerHTML = h; for (const b of $('list').querySelectorAll('button')) b.onclick = () => { snd.ui(); play(LEVELS[b.dataset.id - 1]); }; show('map');
}
function home() { ink('brook'); level = LEVELS[2]; sim = new Sim(level); demoT = 0; R.setLevel(level); snd.setLand('brook'); const n = Object.keys(S.done).length; $('bPlay').textContent = n ? 'Carry on' : 'Cast off'; show('title'); }

// --- touch: press a lantern to throw a rope to it, let go to glide. Press early and the rope flies as soon as it is in reach.
const at = e => { const r = R.cv.getBoundingClientRect(); return [(e.clientX - r.left) / R.s, R.cam - (e.clientY - r.top) / R.s]; };
function grab(x, y) { const i = sim.pick(x, y); if (i < 0) return null; if (sim.reach(i) <= RANGE) sim.hook(i); return { i }; }
R.cv.addEventListener('pointerdown', e => {
  e.preventDefault(); snd.wake(); if (mode !== 'play' || press) return; if (sim.state === 'lost') { if (deadT > 0.2) fresh(); return; } if (sim.state !== 'play') return;
  const [x, y] = at(e), p = grab(x, y); started = true; press = { id: e.pointerId, i: p ? p.i : -1 }; try { R.cv.setPointerCapture(e.pointerId); } catch {}
});
const up = e => { if (press && (e.pointerId === press.id)) { press = null; sim.release(); } };
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) R.cv.addEventListener(t, up);
for (const t of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => { if (!e.target.closest?.('button, #list')) e.preventDefault(); }, { passive: false });

const on = (id, f) => $(id).onclick = () => { snd.wake(); snd.ui(); f(); };
on('bPlay', () => play(LEVELS.find(l => !passed(l.id)) || LEVELS[S.cur - 1] || LEVELS[0])); on('bMap', map); on('bHome', home); on('bRetry', fresh);
on('bPause', () => { $('pName').textContent = level.name; $('bSkip').hidden = passed(level.id) || !LEVELS[level.id] || (falls < 3 && spent < 45); show('pause'); });
on('bResume', () => show('play')); on('bPMap', map); on('bWMap', map); on('bAgain', () => play(level)); on('bNext', () => LEVELS[level.id] ? play(LEVELS[level.id]) : map());
on('bSkip', () => { S.skip[level.id] = 1; play(LEVELS[level.id]); });
on('bHint', () => { $('bHint').classList.remove('call'); const P = SOLUTIONS[level.id].path, b = sim.boat; let k = 0, d = 1e9; P.forEach((p, i) => { const q = Math.hypot(p[0] - b.x, (p[1] - b.y) * 1.4); if (q < d) { d = q; k = i; } }); hint = { k, t: 0 }; });
function mute() { snd.setMuted(S.mute); document.querySelectorAll('.mute').forEach(b => { b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z"/>${S.mute ? '<path d="m16 9.5 5 5m0-5-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'}</svg>`; b.setAttribute('aria-pressed', S.mute); }); }
document.querySelectorAll('.mute').forEach(b => b.onclick = () => { S.mute = !S.mute; save(); snd.wake(); mute(); });

// --- helpers for the picture
const along = (P, t) => { const k = Math.min(P.length - 1.001, t * HZ); if (k < 0) return null; const i = k | 0, f = k - i, p = P[i], q = P[i + 1] || p, dx = q[0] - p[0], dy = q[1] - p[1]; return { x: p[0] + dx * f, y: p[1] + dy * f, a: dx * dx + dy * dy > 4 ? Math.atan2(dy, dx) : Math.PI / 2, h: p[2] ?? -1 }; };
function aim() { if (sim.hold < 0 || level.id > 6) return null; const c = sim.clone(), out = []; let m = 1e9, k = 0; for (; k < 90; k++) { c.step(); const d = c.hold >= 0 ? c.reach(c.hold) : 0; if (d > m || d < 24) break; m = d; } if (Math.hypot(c.boat.vx, c.boat.vy) < 120) return null; c.release(); for (k = 0; k < 48 && c.state === 'play'; k++) { c.step(); if (k % 4 === 3) out.push([c.boat.x, c.boat.y]); } return out; }        // early on, dots show where letting go at the lantern would send you
function heading(dt) { const b = sim.boat; let want = b.a; if (sim.hold >= 0 && sim.reach(sim.hold) > 30) { const l = sim.lamps[sim.hold]; want = Math.atan2(l.y - b.y, l.x - b.x); } else if (Math.hypot(b.vx, b.vy) > 90) want = Math.atan2(b.vy, b.vx); else want = Math.PI / 2; let d = want - b.a; d = Math.atan2(Math.sin(d), Math.cos(d)); b.a += d * Math.min(1, dt * 9); }
function event(e) {
  snd.event(e); const b = sim.boat;
  if (e.type === 'hook') { heldEver = true; if (e.first) { const l = sim.lamps[e.i]; R.burst(l.x, l.y, 14, '#ffd65c', 90); tally(true); } }
  else if (e.type === 'cast' && e.clean) { R.burst(b.x, b.y, 8, '#fff0d2', 80); if (e.n > 1) R.pop(b.x, b.y, '×' + e.n); }
  else if (e.type === 'bump') { R.shake = Math.min(0.25, e.v / 900); R.burst(b.x, b.y, 5, '#fff0d2', 70); }
  else if (e.type === 'lost') { falls++; press = null; R.shake = 0.35; R.burst(b.x, b.y, 26, '#f0503c', 170); R.burst(b.x, b.y, 16, '#fff0d2', 130); if (falls === 3) $('bHint').classList.add('call'); }
  else if (e.type === 'won') { press = null; for (let i = 0; i < 6; i++) setTimeout(() => R.burst(50 + Math.random() * 290, level.len + 20 + Math.random() * 120, 18, i % 2 ? '#ffd65c' : '#f0503c', 150), i * 130); }
}
function over(c, Y) {                                            // the first level shows the one move there is
  if (mode !== 'play' || sim.state !== 'play') return;
  if (level.id === 1 && !heldEver) { const l = sim.lamps[0], f = (R.time * 0.7) % 1; R.hand(c, l.x + 8, Y(l.y) + 10, f > 0.3 && f < 0.85); }
  else if (level.id <= 2 && sim.hold >= 0 && sim.reach(sim.hold) < 30 && sim.haul > 0.9) { const o = sim.lamps.findIndex((l, i) => !sim.lit[i] && sim.reach(i) <= RANGE); const l = o >= 0 && sim.lamps[o]; if (l) { const f = (R.time * 0.7) % 1; R.hand(c, l.x + 8, Y(l.y) + 10, f > 0.3 && f < 0.85); } }
}
let last = 0; function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; const o = {};
  if (mode === 'title') {                                        // the title plays itself
    const P = SOLUTIONS[3].path; demoT += dt * 0.5; if (demoT * HZ > P.length + 6) { demoT = 0; sim = new Sim(level); R.trail = []; R.cam = null; } const g = along(P, demoT); sim.t += dt * 0.5; if (g) { Object.assign(sim.boat, { x: g.x, y: g.y, a: g.a, vx: 0, vy: 0 }); sim.hold = g.h; sim.haul += dt; if (g.h >= 0) sim.lit[g.h] = 1; } o.title = true;
  } else if (mode === 'play') {
    if (sim.state === 'play') {
      spent += dt; acc += dt; if (press && press.i >= 0 && sim.hold < 0 && !sim.hook(press.i)) o.press = sim.lamps[press.i];
      while (acc >= DT && sim.state === 'play') { acc -= DT; if (started) { if (Math.round(sim.t / DT) % (60 / HZ) === 0) rec.push([Math.round(sim.boat.x), Math.round(sim.boat.y), sim.hold]); } else { sim.t = 0; } sim.step(); if (!started) sim.boat.y = level.start[1]; }
      if (sim.boat.y > level.start[1] + 330 && level.id > 2) $('banner').classList.remove('show');
      if (spent > 50 && !passed(level.id)) $('bHint').classList.add('call');
    } else if (sim.state === 'lost') { if ((deadT += dt) > 0.6) fresh(); } else if ((wonT += dt) > 1.15) { win(); }
    if (sim.state === 'won') { sim.boat.y += sim.boat.vy * dt; sim.boat.vy = Math.max(90, sim.boat.vy * 0.985); }
    for (const e of sim.ev.splice(0)) event(e);
    heading(dt); o.aim = aim(); const g = S.done[level.id]?.g; if (g && started && sim.state === 'play') o.ghost = along(g, sim.t);
    if (hint) { hint.t += dt * 0.75; const P = SOLUTIONS[level.id].path, k = hint.k / HZ + hint.t; if (hint.t > 4 || k * HZ >= P.length - 1) { if (++hint.n >= 2) hint = null; else { hint.t = 0; hint.n = hint.n || 1; } } else o.hint = along(P, k); }
  }
  o.over = over; if (mode === 'map') return; const v = Math.hypot(sim.boat.vx, sim.boat.vy); R.draw(sim, mode === 'pause' ? 0 : dt, o); snd.tick(mode === 'play' ? Math.min(0.5, v / 800) : 0.08, sim.hold >= 0 ? Math.min(1, v / 375) : 0, mode === 'play');
}
addEventListener('resize', size); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play' && sim.state === 'play' && started) $('bPause').onclick(); snd.sleep(); } else snd.wake(); });
size(); mute(); home(); requestAnimationFrame(frame); window.__tl = { get sim() { return sim; }, get mode() { return mode; }, get level() { return level; }, R, S, play: i => play(LEVELS[i - 1]), LEVELS, SOLUTIONS, map, win };
