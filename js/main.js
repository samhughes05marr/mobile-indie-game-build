import { Sim, DT, VIEW_W, MOON_HIGH, MOON_LOW, pullOf } from './sim.js';
import { LANDS, LEVELS } from './levels.js';
import { SOLUTIONS } from './solutions.js';
import { Renderer } from './render.js';
import { INKS } from './palettes.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), cv = $('cv');
const show = (id, on = true) => { $(id).hidden = !on; };

// --- progress, kept on this phone only ------------------------------------------
const KEY = 'lowmoon.v1';
let S = { done: {}, mute: false, last: null, resume: null, froze: false, moved: false };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const isDone = l => !!S.done[l.id];
const cleared = () => LEVELS.filter(isDone).length;
const isOpen = l => isDone(l) || l.index <= cleared() + 1;           // always two new voyages to choose from
const nextLevel = () => LEVELS.find(l => !isDone(l)) || LEVELS[0];
const pack = o => o && JSON.parse(JSON.stringify(o, (k, v) => ArrayBuffer.isView(v) ? Array.from(v, n => Math.round(n * 1e4) / 1e4) : v));

const R = new Renderer(cv), snd = new Sound(S.mute);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// --- state ----------------------------------------------------------------------------
const TITLE = { id: '0-0', name: '', w: VIEW_W, sea: 196, ground: [[0, 60], [390, 60]], boat: [215], goal: [-900, 0], stars: [], land: 'shallows' };
let mode = 'title', level = TITLE, sim = new Sim(TITLE), paused = false;
let nagged = false, cand = null, candT = 0;                               // a buoy only counts once you have survived passing it
let cps = [], sinceRestore = 9, quick = 0, falls = 0, spent = 0, deadT = 0, wonT = 0, hint = null, acc = 0;

function size() {
  const r = stage.getBoundingClientRect(); if (!r.width) return;
  R.resize(r.width, r.height, window.devicePixelRatio); last = 0;
}
function ink(land) {
  const I = INKS[land], st = document.documentElement.style;
  st.setProperty('--ink', I.ink); st.setProperty('--paper', I.paper); st.setProperty('--sky', I.sky); st.setProperty('--accent', I.accent);
  stage.dataset.land = land; document.querySelector('meta[name=theme-color]').content = I.sky;
}
function go(m) { mode = m; show('title', m === 'title'); show('map', m === 'map'); show('hud', m === 'play'); show('pause', false); show('win', false); paused = false; }

function load(l, resume) {
  level = l; sim = new Sim(l); cps = []; cand = null; nagged = false; falls = 0; spent = 0; quick = 0; sinceRestore = 9; hint = null; deadT = wonT = 0; acc = 0;
  if (resume) { try { sim.load(resume.now); cps = resume.cps || []; falls = resume.falls || 0; spent = resume.spent || 0; } catch { sim = new Sim(l); } }
  ink(l.land); R.setLevel(l, l.land); snd.setLand(l.land); $('bHint').classList.remove('call');
}
function play(l, resume) {
  load(l, resume); go('play'); S.last = l.id; drawSlots();
  const b = $('banner'); const land = LANDS[l.landIndex];
  b.innerHTML = (l.index % 5 === 0 ? `<small>${land.name}</small>` : '') + l.name; b.classList.add('show'); clearTimeout(play.t); play.t = setTimeout(() => b.classList.remove('show'), 1900);
  if (!resume) { S.resume = null; persist(); }
}
function title() {
  load(TITLE); go('title'); sim.mx = sim.tx = 92; sim.moon.y = sim.ty = 415; $('banner').classList.remove('show');
  const r = S.resume && LEVELS.find(l => l.id === S.resume.id);
  $('bPlay').textContent = r ? `Return to ${r.name}` : cleared() ? (cleared() === LEVELS.length ? 'Sail again' : 'Sail on') : 'Set sail';
  show('bMap', cleared() > 0 || !!r);
}

// back to the last buoy, at once. If a buoy itself has become a trap, fall back further.
function restore() {
  if (sinceRestore < 3.5) quick++; else quick = 0;
  if (quick >= 3 && cps.length) { cps.pop(); quick = 0; }
  const s = cps[cps.length - 1];
  if (s) sim.load(s); else sim = new Sim(level);
  sinceRestore = 0; deadT = 0; hint = null; R.parts.length = 0; drawSlots();
}
function restart() { load(level); go('play'); drawSlots(); }

// --- stars -------------------------------------------------------------------------------
const starSvg = c => `<svg class="star ${c}" viewBox="0 0 24 24"><path d="m12 2.6 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.500l6.600-.9Z"/></svg>`;
function drawSlots(pop = -1) {
  const old = S.done[level.id]?.stars || 0;
  $('slots').innerHTML = (level.stars || []).map((_, i) => starSvg((sim.stars[i] ? 'on' : old >> i & 1 ? 'old' : '') + (i === pop ? ' pop' : ''))).join('');
}
function win() {
  const mask = sim.stars.reduce((m, s, i) => m | (s ? 1 << i : 0), 0), d = S.done[level.id] || { stars: 0, best: 0, full: false };
  const t = spent; const first = !S.done[level.id];
  const better = d.best && t < d.best;
  d.stars |= mask; d.full ||= mask === 7; d.best = d.best ? Math.min(d.best, t) : t; S.done[level.id] = d; S.resume = null; persist();
  $('wName').textContent = level.name;
  $('wStars').innerHTML = level.stars.map((_, i) => starSvg(sim.stars[i] ? 'on pop' : d.stars >> i & 1 ? 'old' : '')).join('');
  const tm = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const end = cleared() === LEVELS.length && first;
  $('wLine').textContent = end ? 'Every lamp on the coast is lit.' : mask === 7 ? `Full moon, all three in one voyage. ${tm}` : better ? `${tm}, your fastest yet` : tm;
  const nx = LEVELS[level.index + 1];
  $('bNext').textContent = !nx ? 'See the coast' : nx.landIndex !== level.landIndex ? `On to ${LANDS[nx.landIndex].name}` : 'Next';
  show('win');
}

// --- hint: the moon dreams the way from wherever you are ----------------------------------
function dream() {
  const sol = SOLUTIONS[level.id]; if (!sol || sim.state !== 'play') return;
  const path = (sol.any || sol.all).path, g = sim.gates.reduce((m, q, i) => m | (q.o > 0.5 ? 1 << i : 0), 0);
  const held = sim.stars.reduce((m, v, i) => m | (v ? 1 << i : 0), 0);
  let best = 0, bd = 1e9;
  path.forEach((p, i) => { const d = Math.hypot(p[3] - sim.boat.x, (p[4] - sim.boat.y) * 0.6) + (p[5] !== g ? 170 : 0) + (p[6] & ~held ? 220 : 0) - i * 0.4; if (d < bd) { bd = d; best = i; } });
  // while the moon is too high to pull, its position means nothing: show where it is about to matter instead
  const seen = path.map(p => p.slice()); for (let i = seen.length - 2; i >= 0; i--) if (seen[i][1] > 530) { seen[i][0] = seen[i + 1][0]; if (i <= best + 1) seen[i][1] = seen[i + 1][1]; }
  hint = { path: seen, i0: Math.max(0, best - 1), n: 20, t: 0, loops: 0 }; $('bHint').classList.remove('call');
}
function ghost(dt) {
  if (!hint) { R.ghost = null; return; }
  hint.t += dt; const F = 0.3, len = Math.min(hint.n, hint.path.length - hint.i0), f = hint.t / F;
  if (f >= len + 1.5) { hint.t = 0; if (++hint.loops >= 2) { hint = null; R.ghost = null; return; } return; }
  const at = i => hint.path[Math.min(hint.path.length - 1, hint.i0 + Math.max(0, Math.min(len - 1, i)))];
  const i = Math.floor(f), a = at(i), b = at(i + 1), k = Math.min(1, (f - i) * 1.6);
  const trail = []; for (let j = i; j < Math.min(len, i + 5); j++) trail.push([at(j)[0] + sim.cam, at(j)[1]]);
  const tap = hint.path.slice(hint.i0, hint.i0 + i + 1).reduce((v, p, j) => p[2] ? Math.max(v, 1 - (f - j) / 2.5) : v, 0);
  R.ghost = { x: a[0] + (b[0] - a[0]) * k + sim.cam, y: a[1] + (b[1] - a[1]) * k, trail, tap };
}

// --- touch: drag anywhere, the moon moves by the same amount ------------------------------
const GAIN = 1.2; let lead = null;
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); snd.wake();
  if (mode === 'play' && sim.state === 'lost' && deadT > 0.25) { restore(); }
  if (lead) { if (mode === 'play') tapFreeze(); return; }                 // a second thumb freezes at once
  lead = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), far: 0 };
  try { cv.setPointerCapture(e.pointerId); } catch {}
});
cv.addEventListener('pointermove', e => {
  if (!lead || e.pointerId !== lead.id) return; e.preventDefault();
  const dx = (e.clientX - lead.x) / R.s * GAIN, dy = (e.clientY - lead.y) / R.s * GAIN;
  lead.x = e.clientX; lead.y = e.clientY; lead.far = Math.max(lead.far, Math.hypot(e.clientX - lead.sx, e.clientY - lead.sy));
  if (!paused) sim.setMoon(sim.tx + dx, sim.ty - dy);
  if (lead.far > 70 && mode === 'play' && !S.moved) { S.moved = true; persist(); }
});
const lift = e => {
  if (!lead || e.pointerId !== lead.id) return;
  if (e.type === 'pointerup' && mode === 'play' && lead.far < 10 && performance.now() - lead.t < 260) tapFreeze();
  lead = null;
};
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
function tapFreeze() { if (level.frost && sim.state === 'play' && !paused && sim.freeze() && !S.froze) { S.froze = true; persist(); } }
for (const t of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (!e.target.closest || !e.target.closest('#pages')) e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (e.code === 'Space' && mode === 'play' && e.target === document.body) tapFreeze(); });

// --- buttons ---------------------------------------------------------------------------------
const on = (id, f) => $(id).addEventListener('click', () => { snd.wake(); snd.ui(); f(); });
on('bPlay', () => { const r = S.resume, l = r && LEVELS.find(q => q.id === r.id); play(l || nextLevel(), l ? r : null); });
on('bMap', map); on('bHome', title); on('bPMap', () => { keep(); map(); }); on('bWMap', map);
on('bPause', pause); on('bResume', () => { show('pause', false); paused = false; });
on('bRetry', () => { if (sim.state === 'won') return; if (sinceRestore < 2.5) cps.pop(); sinceRestore = 9; restore(); });   // twice in a row: one buoy further back
on('bRestart', restart); on('bAgain', restart); on('bHint', dream);
on('bNext', () => { const n = LEVELS[level.index + 1]; n ? play(n) : map(); });
on('bSkip', () => { S.done[level.id] ||= { stars: 0, best: 0, full: false, skipped: true }; S.resume = null; persist(); const n = LEVELS[level.index + 1]; n ? play(n) : map(); });
function pause() { if (mode !== 'play' || sim.state === 'won') return; paused = true; hint = null; $('pName').textContent = level.name; show('bSkip', !isDone(level) && (falls >= 3 || spent > 90)); show('pause'); keep(); }
document.querySelectorAll('.mute').forEach(b => b.addEventListener('click', () => { S.mute = !S.mute; persist(); snd.wake(); snd.setMuted(S.mute); drawMute(); snd.ui(); }));
function drawMute() { document.querySelectorAll('.mute').forEach(b => { b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z"/>${S.mute ? '<path d="m16 9.500 5 5m0-5-5 5"/>' : '<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.700 7.700 0 0 1 0 11"/>'}</svg>`; b.setAttribute('aria-pressed', S.mute); b.setAttribute('aria-label', S.mute ? 'Sound off' : 'Sound on'); }); }

// --- map: one matchbox label per landscape ------------------------------------------------------
const arts = {};
function artFor(land, w, h) {
  const key = land.id + w + 'x' + h; if (arts[key]) return arts[key];
  const c = document.createElement('canvas'), r = new Renderer(c), l = land.levels[2], s = new Sim(l); s.quiet = true;
  r.resize(w, h, window.devicePixelRatio); r.pad = Math.min(-20, r.H / 2 - 270); r.setLevel(l, land.id);
  s.setMoon(s.boat.x - s.cam < 200 ? 285 : 110, 420); for (let i = 0; i < 90; i++) s.step(); r.draw(s, 0.6);
  return arts[key] = c;
}
function map() {
  const cur = level.landIndex ?? nextLevel().landIndex; go('map'); $('banner').classList.remove('show');
  const nx = nextLevel(), got = Object.values(S.done).reduce((a, d) => a + (d.stars & 1) + (d.stars >> 1 & 1) + (d.stars >> 2 & 1), 0);
  $('tally').innerHTML = `${got} of ${LEVELS.length * 3} stars`;
  $('pages').innerHTML = LANDS.map((la, i) => { const I = INKS[la.id], n = la.levels.filter(isDone).length, op = la.levels.some(isOpen);
    return `<div class="page"><div class="label" style="--p:${I.paper};--i:${I.ink};--s:${I.sky}"><div><div class="art" data-i="${i}"></div><h3>${la.name}</h3><p class="state">${!op ? 'Still dark' : n === 5 ? 'Every lamp lit' : `${n} of 5 lamps lit`}</p><div class="lamps">${la.levels.map((l, j) => {
      const d = S.done[l.id]; return `<button class="lamp ${d ? 'done' : ''} ${d?.full ? 'full' : ''} ${l === nx && !d ? 'next' : ''}" data-id="${l.id}" ${isOpen(l) ? '' : 'disabled'} aria-label="${l.name}"><b>${j + 1}</b><i>${[0, 1, 2].map(k => starSvg(d && d.stars >> k & 1 ? 'on' : '')).join('')}</i></button>`; }).join('')}</div></div></div></div>`; }).join('');
  $('dots').innerHTML = LANDS.map(() => '<i></i>').join('');
  const pg = $('pages'); pg.scrollLeft = cur * pg.clientWidth; mark(); fillArt(cur);
}
function fillArt(i) { for (const j of [i, i - 1, i + 1]) { const a = document.querySelector(`.art[data-i="${j}"]`); if (a && !a.firstChild) { const r = a.getBoundingClientRect(); a.append(artFor(LANDS[j], Math.round(r.width), Math.round(r.height))); } } }
function mark() { const pg = $('pages'), i = Math.max(0, Math.min(5, Math.round(pg.scrollLeft / pg.clientWidth))); if (mark.i !== i || !$('dots').querySelector('.on')) { mark.i = i; [...$('dots').children].forEach((d, j) => d.classList.toggle('on', j === i)); $('map').style.background = INKS[LANDS[i].id].far2; fillArt(i); } }
$('pages').addEventListener('scroll', mark, { passive: true });
$('pages').addEventListener('click', e => { const b = e.target.closest('.lamp'); if (!b || b.disabled) return; snd.wake(); snd.ui(); const r = S.resume; play(LEVELS.find(l => l.id === b.dataset.id), r && r.id === b.dataset.id ? r : null); });

// --- stop and resume at any moment ----------------------------------------------------------------
function keep() {
  if (mode !== 'play' || level === TITLE) return;
  if (sim.state === 'play') S.resume = { id: level.id, now: pack(sim.save()), cps: cps.map(pack), falls, spent };
  persist();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play') pause(); keep(); snd.sleep(); } else { last = 0; if (snd.ctx) snd.wake(); } });
addEventListener('pagehide', keep);

// --- gesture prompts, drawn on the sea: no words ----------------------------------------------------
function hand(c, x, y, press) {
  c.save(); c.translate(x, y); c.lineJoin = 'round'; c.lineCap = 'round';
  if (press > 0) { c.strokeStyle = '#fff5df'; c.lineWidth = 3; c.globalAlpha = press; c.beginPath(); c.arc(0, 0, 13 + 13 * (1 - press), 0, 7); c.stroke(); c.globalAlpha = 1; }
  c.beginPath(); c.moveTo(-6, 28); c.lineTo(-6, 3); c.arc(0, 0, 6, Math.PI, 0); c.lineTo(6, 18); c.quadraticCurveTo(24, 18, 24, 29); c.lineTo(22, 46); c.lineTo(-4, 46); c.lineTo(-17, 31); c.quadraticCurveTo(-16, 24, -6, 30); c.closePath();
  c.strokeStyle = R.I.ink; c.lineWidth = 6; c.stroke(); c.fillStyle = '#fff5df'; c.fill(); c.restore();
}
function prompts(c, Y) {
  if (mode !== 'play' || sim.state !== 'play') return; const T = R.time, H = R.H;
  if (level.index === 0 && !S.moved) {
    const f = (T * 0.42) % 1, k = Math.min(1, f * 1.7), e = k * k * (3 - 2 * k); c.globalAlpha = f > 0.85 ? (1 - f) / 0.15 : Math.min(1, f * 8);
    const x0 = 270, y0 = H - 210, x1 = 110, y1 = H - 105; c.strokeStyle = '#fff5df'; c.lineWidth = 3; c.setLineDash([2, 8]); c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e); c.stroke(); c.setLineDash([]);
    hand(c, x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, 1); c.globalAlpha = 1;
  } else if (level.frost && !S.froze && sim.bells.some(b => b.on)) {
    const f = (T * 1.3) % 1; hand(c, 285, H - 120 + (f < 0.3 ? 0 : 6), f < 0.5 ? 1 - f * 2 : 0);
  }
}

// --- loop -----------------------------------------------------------------------------------------------
let last = 0, activity = 0, keepT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = last ? (now - last) / 1000 : 1 / 60; last = now; if (dt > 0.1) dt = 0.1;
  if (Math.abs(dt - DT) < 0.004) dt = DT;                                // steady 60 without beat judder
  if (mode === 'map') { snd.tick(0.05, 0, false); return; }
  if (!paused) {
    acc += dt; let n = 0;
    while (acc >= DT * 0.98 && n < 5) {
      acc = Math.max(0, acc - DT); n++; sim.step();
      if (sim.ev.length) { for (const e of sim.ev) { R.event(e); snd.event(e); onEvent(e); } sim.ev.length = 0; }
    }
    if (n === 5) acc = 0;
    if (mode === 'title') { const b = sim.boat; if (b.x < 40) b.vx += 3; if (b.x > 350) b.vx -= 3; }
    if (mode === 'play') {
      if (cand && (candT += dt) > 1.2) { cps.push(cand); cand = null; }
      if (sim.state === 'play') { spent += dt; sinceRestore += dt; if ((falls >= 3 && falls % 3 === 0 && sinceRestore < 0.1) || (spent > 100 && !nagged)) { $('bHint').classList.add('call'); nagged = true; } }
      if (sim.state === 'lost' && (deadT += dt) > 0.85) restore();
      if (sim.state === 'won' && wonT >= 0 && (wonT += dt) > 1.15) { wonT = -1; win(); }
      if ((keepT += dt) > 6) { keepT = 0; keep(); }
    }
  }
  if (calm.matches) R.shake = 0;
  ghost(paused ? 0 : dt);
  let m = 0; const i0 = sim.cell(sim.cam), i1 = sim.cell(sim.cam + VIEW_W); for (let i = i0; i < i1; i += 3) m += Math.abs(sim.u[i]); activity = Math.min(1, m / ((i1 - i0) / 3) / 130);
  snd.tick(sim.ice > 0 || paused ? 0 : activity, pullOf(sim.moon.y), mode === 'play' && !paused);
  R.draw(sim, paused ? 0 : dt, { over: prompts });
}
function onEvent(e) {
  if (mode !== 'play') return;
  if (e.type === 'star') drawSlots(e.v);
  else if (e.type === 'buoy') { cand = sim.save(); cand.ice = 0; candT = 0; }
  else if (e.type === 'lost') { falls++; cand = null; hint = null; }
}

addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250));
drawMute(); size(); title(); size(); requestAnimationFrame(frame);
if (document.fonts) document.fonts.load('700 40px Gotisch');
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__lm = { get sim() { return sim; }, get mode() { return mode; }, S, play: id => play(LEVELS.find(l => l.id === id)), map, R, get level() { return level; } };   // for automated tests
