import { Sim, DT, GAP } from './sim.js';
import { LANDS, LEVELS } from './levels.js';
import { SOLUTIONS } from './solutions.js';
import { Renderer } from './render.js';
import { INKS } from './palettes.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), cv = $('cv');
const show = (id, on = true) => { $(id).hidden = !on; };

// --- progress, kept on this phone only ------------------------------------------
const KEY = 'lowmoon.v2';
let S = { done: {}, mute: false, last: null, resume: null, froze: false, moved: false };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const isDone = l => !!S.done[l.id];
const cleared = () => LEVELS.filter(isDone).length;
const isOpen = l => isDone(l) || l.index <= cleared() + 2;           // always three new voyages to choose from
const nextLevel = () => LEVELS.find(l => !isDone(l)) || LEVELS[0];
const pack = o => o && JSON.parse(JSON.stringify(o, (k, v) => ArrayBuffer.isView(v) ? Array.from(v, n => Math.round(n * 1e4) / 1e4) : v));

const R = new Renderer(cv), snd = new Sound(S.mute);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// --- state ----------------------------------------------------------------------------
const TITLE = { id: '0-0', name: '', w: 390, sea: 150, ground: [[0, 60], [390, 60]], boat: [110], goal: [-900, 0], stars: [], land: 'shallows' };
let mode = 'title', level = TITLE, sim = new Sim(TITLE), paused = false;
let falls = 0, spent = 0, sinceTouch = 0, deadT = 0, wonT = 0, hint = null, acc = 0;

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
  level = l; sim = new Sim(l); falls = 0; spent = 0; hint = null; deadT = wonT = 0; acc = 0;
  if (resume) { try { sim.load(resume.now); falls = resume.falls || 0; spent = resume.spent || 0; } catch { sim = new Sim(l); } }
  ink(l.land); R.setLevel(l, l.land); snd.setLand(l.land); $('bHint').classList.remove('call');
}
function play(l, resume) {
  load(l, resume); go('play'); S.last = l.id; drawSlots();
  const b = $('banner'); clearTimeout(play.t);
  b.innerHTML = `<b>${l.name}</b>${l.tip ? `<span>${l.tip}</span>` : ''}`; b.classList.add('show');
  if (!l.tip) play.t = setTimeout(() => b.classList.remove('show'), 2200);          // guidance stays; bare names fade
  if (!resume) { S.resume = null; persist(); }
}
function title() {
  load(TITLE); go('title'); sim.setMoon(250, 330); $('banner').classList.remove('show');
  const r = S.resume && LEVELS.find(l => l.id === S.resume.id);
  $('bPlay').textContent = r ? `Return to ${r.name}` : cleared() ? (cleared() === LEVELS.length ? 'Sail again' : 'Sail on') : 'Set sail';
  show('bMap', cleared() > 0 || !!r);
}

// levels are one screen long, so a wreck simply starts the scene again, at once
function restore() { sim = new Sim(level); deadT = 0; hint = null; R.parts.length = 0; drawSlots(); }
function restart() { load(level); go('play'); drawSlots(); }

// --- stars -------------------------------------------------------------------------------
const starSvg = c => `<svg class="star ${c}" viewBox="0 0 24 24"><path d="m12 2.6 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.500l6.600-.9Z"/></svg>`;
function drawSlots(pop = -1) {
  const old = S.done[level.id]?.star ? 1 : 0;
  $('slots').innerHTML = (level.stars || []).map((_, i) => starSvg((sim.stars[i] ? 'on' : old >> i & 1 ? 'old' : '') + (i === pop ? ' pop' : ''))).join('');
}
function win() {
  const d = S.done[level.id] || { star: false }, had = d.star, got = !!sim.stars[0], first = !S.done[level.id];
  d.star ||= got; delete d.skipped; S.done[level.id] = d; S.resume = null; persist(); $('banner').classList.remove('show');
  $('wName').textContent = 'Lamp lit';
  $('wStars').innerHTML = level.star ? starSvg(got ? 'on pop' : had ? 'on' : '') : ''; $('wStars').hidden = !level.star;
  const end = cleared() === LEVELS.length && first;
  $('wLine').textContent = end ? 'Every lamp on the coast is lit.' : !level.star ? '' : got ? 'And you brought the star home.' : had ? 'You already have this star.' : 'The star is still out there, if you want it.';
  const nx = LEVELS[level.index + 1];
  $('bNext').textContent = !nx ? 'See the coast' : nx.landIndex !== level.landIndex ? `On to ${LANDS[nx.landIndex].name}` : 'Next';
  show('win');
}

// --- hint: the moon dreams the way from wherever you are ----------------------------------
function dream() {
  const sol = SOLUTIONS[level.id]; if (!sol || sim.state !== 'play') return;
  const path = (sol.any || sol.all).path, g = sim.gates.reduce((m, q, i) => m | (q.o > 0.5 ? 1 << i : 0), 0);
  let best = 0, bd = 1e9;
  path.forEach((p, i) => { const d = Math.hypot(p[3] - sim.boat.x, (p[4] - sim.boat.y) * 0.6) + (p[5] !== g ? 170 : 0) - i * 0.4; if (d < bd) { bd = d; best = i; } });
  hint = { path, i0: Math.max(0, best - 1), n: 14, t: 0, loops: 0 }; $('bHint').classList.remove('call');
}
function ghost(dt) {
  if (!hint) { R.ghost = null; return; }
  hint.t += dt; const F = 0.3, len = Math.min(hint.n, hint.path.length - hint.i0), f = hint.t / F;
  if (f >= len + 1.5) { hint.t = 0; if (++hint.loops >= 2) { hint = null; R.ghost = null; return; } return; }
  const at = i => hint.path[Math.min(hint.path.length - 1, hint.i0 + Math.max(0, Math.min(len - 1, i)))];
  const i = Math.floor(f), a = at(i), b = at(i + 1), k = Math.min(1, (f - i) * 1.6);
  const trail = []; for (let j = i; j < Math.min(len, i + 5); j++) trail.push([at(j)[0], at(j)[1]]);
  const tap = hint.path.slice(hint.i0, hint.i0 + i + 1).reduce((v, p, j) => p[2] ? Math.max(v, 1 - (f - j) / 2.5) : v, 0);
  R.ghost = { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, trail, tap };
}

// --- touch: drag anywhere, the moon moves by the same amount ------------------------------
const GAIN = 1.15; let lead = null;
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); snd.wake();
  if (mode === 'play' && sim.state === 'lost' && deadT > 0.25) restore();
  sinceTouch = 0;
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
on('bRetry', () => { if (sim.state !== 'won') restore(); });
on('bRestart', restart); on('bAgain', restart); on('bHint', dream);
on('bNext', () => { const n = LEVELS[level.index + 1]; n ? play(n) : map(); });
on('bSkip', () => { S.done[level.id] ||= { star: false, skipped: true }; S.resume = null; persist(); const n = LEVELS[level.index + 1]; n ? play(n) : map(); });
function pause() { if (mode !== 'play' || sim.state === 'won') return; paused = true; hint = null; $('pName').textContent = level.name; show('bSkip', !isDone(level) && (falls >= 2 || spent > 40)); show('pause'); keep(); }
document.querySelectorAll('.mute').forEach(b => b.addEventListener('click', () => { S.mute = !S.mute; persist(); snd.wake(); snd.setMuted(S.mute); drawMute(); snd.ui(); }));
function drawMute() { document.querySelectorAll('.mute').forEach(b => { b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z"/>${S.mute ? '<path d="m16 9.500 5 5m0-5-5 5"/>' : '<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.700 7.700 0 0 1 0 11"/>'}</svg>`; b.setAttribute('aria-pressed', S.mute); b.setAttribute('aria-label', S.mute ? 'Sound off' : 'Sound on'); }); }

// --- map: one matchbox label per landscape ------------------------------------------------------
const arts = {};
function artFor(land, w, h) {
  const key = land.id + w + 'x' + h; if (arts[key]) return arts[key];
  const c = document.createElement('canvas'), r = new Renderer(c), l = land.levels[2], s = new Sim(l); s.quiet = true;
  r.pw = w; r.ph = h; r.rawDpr = window.devicePixelRatio; r.padFix = H => Math.min(-10, H / 2 - 215); r.setLevel(l, land.id);
  s.setMoon(s.boat.x < 200 ? 285 : 110, s.moon.y + 70); for (let i = 0; i < 90; i++) s.step(); r.draw(s, 0.6);
  return arts[key] = c;
}
function map() {
  const cur = level.landIndex ?? nextLevel().landIndex; go('map'); $('banner').classList.remove('show');
  const nx = nextLevel(), got = Object.values(S.done).filter(d => d.star).length;
  $('tally').innerHTML = `${cleared()} of ${LEVELS.length} lamps, ${got} star${got === 1 ? '' : 's'}`;
  $('pages').innerHTML = LANDS.map((la, i) => { const I = INKS[la.id], n = la.levels.filter(isDone).length, op = la.levels.some(isOpen);
    return `<div class="page"><div class="label" style="--p:${I.paper};--i:${I.ink};--s:${I.sky}"><div><div class="art" data-i="${i}"></div><h3>${la.name}</h3><p class="state">${!op ? 'Still dark' : n === 5 ? 'Every lamp lit' : `${n} of 5 lamps lit`}</p><div class="lamps">${la.levels.map((l, j) => {
      const d = S.done[l.id]; return `<button class="lamp ${d ? 'done' : ''} ${l === nx && !d ? 'next' : ''}" data-id="${l.id}" ${isOpen(l) ? '' : 'disabled'} aria-label="${l.name}"><b>${j + 1}</b><i>${l.star ? starSvg(d?.star ? 'on' : '') : ''}</i></button>`; }).join('')}</div></div></div></div>`; }).join('');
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
  if (sim.state === 'play') S.resume = { id: level.id, now: pack(sim.save()), falls, spent };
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
  if (mode !== 'play' || sim.state !== 'play') return; const T = R.time, H = R.H, m = sim.moon;
  if (level.index < 3 && sinceTouch > (S.moved ? 6 : 0.6) && !lead && !hint) {        // a hand on the moon, showing the very move this level needs
    const to = [[150, 0], [0, 95], [0, -62]][level.index], f = (T * 0.45) % 1, k = Math.min(1, f * 1.7), e = k * k * (3 - 2 * k), x = m.x + to[0] * e, y = Y(m.y) - to[1] * e;
    c.globalAlpha = f > 0.85 ? (1 - f) / 0.15 : Math.min(1, f * 8); c.strokeStyle = '#fff5df'; c.lineWidth = 3; c.setLineDash([2, 8]); c.lineCap = 'round'; c.beginPath(); c.moveTo(m.x, Y(m.y)); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
    hand(c, x, y + 6, 1); c.globalAlpha = 1;
  } else if (level.frost && !S.froze && sim.bells.some(b => b.on)) {
    const f = (T * 1.3) % 1; hand(c, R.vw * 0.7, H - R.pad - 20 + (f < 0.3 ? 0 : 6), f < 0.5 ? 1 - f * 2 : 0);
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
    if (mode === 'title' && !lead && (sinceTouch += dt) > 3) sim.setMoon(195 + Math.sin(R.time * 0.5) * 95, 330 + Math.sin(R.time * 0.83) * 60);   // the title plays by itself until touched
    if (mode === 'play') {
      if (sim.state === 'play') {
        spent += dt; if (!lead) sinceTouch += dt;
        const late = level.landIndex === 0 ? 14 : 32;                        // stuck? the lamp glows; in the first landscape it simply shows you
        if (!hint && (spent % late) < dt && spent > late - 1) { if (level.landIndex === 0) dream(); else $('bHint').classList.add('call'); }
      }
      if (sim.state === 'lost' && (deadT += dt) > 0.85) restore();
      if (sim.state === 'won' && wonT >= 0 && (wonT += dt) > 1.15) { wonT = -1; win(); }
      if ((keepT += dt) > 6) { keepT = 0; keep(); }
    }
  }
  if (calm.matches) R.shake = 0;
  ghost(paused ? 0 : dt);
  let m = 0; const i0 = 0, i1 = sim.n; for (let i = i0; i < i1; i += 3) m += Math.abs(sim.u[i]); activity = Math.min(1, m / ((i1 - i0) / 3) / 130);
  snd.tick(sim.ice > 0 || paused ? 0 : activity, Math.max(0, Math.min(1, sim.lift / 200)), mode === 'play' && !paused);
  R.draw(sim, paused ? 0 : dt, { over: prompts });
}
function onEvent(e) {
  if (mode !== 'play') return;
  if (e.type === 'star') drawSlots(e.v);
  else if (e.type === 'lost') { falls++; hint = null; if (falls % 2 === 0) $('bHint').classList.add('call'); }
}

addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250));
drawMute(); size(); title(); size(); requestAnimationFrame(frame);
if (document.fonts) document.fonts.load('700 40px Gotisch');
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__lm = { get sim() { return sim; }, get mode() { return mode; }, S, play: id => play(LEVELS.find(l => l.id === id)), map, R, get level() { return level; } };   // for automated tests
