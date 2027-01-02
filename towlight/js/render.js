// Everything you see is drawn here in code: a cut-paper river at night, lit by the lanterns you have tagged.
import { W, RANGE, CLEAN, bankAt, flowAt, tideAt } from './sim.js';
const TAU = Math.PI * 2, CH = 480;                       // the banks are painted once, in slabs, then reused
export const INK = {
  brook: { water: '#124350', deep: '#0d3644', line: '#7fd0c4', edge: '#f2c98a', land: ['#3a7d63', '#2c6655', '#215048', '#183d3b'], thing: '#102c2e', thing2: '#4f9a72', bg: '#102c2e' },
  reeds: { water: '#2b2550', deep: '#221c42', line: '#a99be0', edge: '#e59ab0', land: ['#7a4478', '#613566', '#4a2855', '#361d43'], thing: '#241231', thing2: '#9a5a8c', bg: '#241231' },
  estuary: { water: '#1b5670', deep: '#15475f', line: '#a8e0e0', edge: '#fff0cf', land: ['#d6a868', '#b6855a', '#8c6450', '#644a48'], thing: '#3b2c34', thing2: '#e8c288', bg: '#3b2c34' },
  mill: { water: '#1a3f5c', deep: '#14334c', line: '#8fc1dd', edge: '#f3b27a', land: ['#a8523f', '#853f38', '#623134', '#45262d'], thing: '#2b171f', thing2: '#c96a4c', bg: '#2b171f' },
  locks: { water: '#1c4a42', deep: '#153b36', line: '#9fd6b4', edge: '#e6e2c4', land: ['#8b967c', '#6a7766', '#4d5b51', '#38463f'], thing: '#212d29', thing2: '#a9b394', bg: '#212d29' },
};
const PAPER = '#fff0d2', LAMP = '#ffd65c', RED = '#f0503c';
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export class Render {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d'); this.time = 0; this.cam = null; this.parts = []; this.pops = []; this.trail = []; this.flow = []; this.shake = 0;
    this.glow = this.sprite('255,196,92'); this.glowW = this.sprite('255,240,210');
  }
  sprite(rgb) { const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, `rgba(${rgb},.85)`); g.addColorStop(0.22, `rgba(${rgb},.36)`); g.addColorStop(0.55, `rgba(${rgb},.11)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return k; }
  resize(w, h, dpr) { this.dpr = Math.min(dpr || 1, 2.5); this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr); this.s = w / W; this.H = h / this.s; this.slabs = new Map(); this.cam = null; }
  setLevel(L) { this.L = L; this.I = INK[L.land]; this.slabs = new Map(); this.cam = null; this.parts = []; this.pops = []; this.trail = []; this.flow = []; this.lampBanks = null; }
  Y(y) { return this.cam - y; }

  // ---- the banks
  slab(n) {
    let k = this.slabs.get(n); if (k) return k; if (this.slabs.size > 9) this.slabs.delete(this.slabs.keys().next().value);
    const L = this.L, I = this.I, q = this.s * this.dpr, y0 = n * CH; k = document.createElement('canvas'); k.width = Math.ceil(W * q); k.height = Math.ceil(CH * q) + 2; const c = k.getContext('2d'); c.scale(q, q);
    const Y = y => CH - (y - y0), wob = (y, j, s) => Math.sin(y * 0.021 + j * 1.9 + s * 2) * 7 + Math.sin(y * 0.053 + j * 4 + s) * 3.5;
    // deep channel down the middle, so fast water looks fast
    c.fillStyle = I.water; c.fillRect(0, 0, W, CH + 2); c.fillStyle = I.deep;
    c.beginPath(); for (let y = y0 - 10; y <= y0 + CH + 10; y += 10) { const [l, r] = bankAt(L, y), m = (r - l) * 0.2; c.lineTo(l + m + wob(y, 9, 1), Y(y)); } for (let y = y0 + CH + 10; y >= y0 - 10; y -= 10) { const [l, r] = bankAt(L, y), m = (r - l) * 0.2; c.lineTo(r - m + wob(y, 7, 3), Y(y)); } c.fill();
    for (const side of [0, 1]) {
      const X = (y, j) => { const e = bankAt(L, y)[side], d = j ? j * 19 - 4 + wob(y, j, side) : 0; return side ? e + d : e - d; }, far = side ? W + 30 : -30;
      const band = (j, col, off = 0) => { c.fillStyle = col; c.beginPath(); c.moveTo(far, Y(y0 - 12)); for (let y = y0 - 12; y <= y0 + CH + 12; y += 8) c.lineTo(X(y, j) + (side ? off : -off), Y(y)); c.lineTo(far, Y(y0 + CH + 12)); c.fill(); };
      band(0, 'rgba(0,0,0,.28)', -7); band(0, I.edge, -1.5); I.land.forEach((col, j) => { if (j) band(j, 'rgba(0,0,0,.22)', -4); band(j, col, j ? 0 : 2.5); });
    }
    // things living on the banks. Seeded by place, and drawn from neighbouring slabs too so nothing is cut in half
    for (let m = n - 1; m <= n + 1; m++) { const R = rnd(m * 977 + L.id * 131 + 5077); for (let i = 0; i < 26; i++) { const y = (m + R()) * CH, side = R() < 0.5 ? 0 : 1, e = bankAt(L, y)[side], room = side ? W - e : e, d = 20 + R() * Math.max(1, room - 10), a = R(), b = R(); if (d < room + 14) this.thing(c, side ? e + d : e - d, Y(y), a, b, side); } }
    this.slabs.set(n, k); return k;
  }
  thing(c, x, y, a, b, side) {
    const I = this.I, r = 8 + a * 9; c.lineCap = 'round';
    if (this.L.land === 'reeds') { c.strokeStyle = I.thing2; c.lineWidth = 2; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + i * 2, y - r * 0.8, x + i * 5, y - r * (1.5 - Math.abs(i) * 0.25)); c.stroke(); } return; }
    if (this.L.land === 'estuary') { if (a < 0.72) { c.strokeStyle = 'rgba(60,35,30,.32)'; c.lineWidth = 1.6; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x, y + i * 6, 11 + b * 6, 3.6, 5.8); c.stroke(); } } else { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x - 8, y - 7, 20, 20); c.fillStyle = b < 0.5 ? RED : PAPER; c.fillRect(x - 10, y - 10, 10, 20); c.fillStyle = b < 0.5 ? PAPER : '#2f8087'; c.fillRect(x, y - 10, 10, 20); } return; }
    if (this.L.land === 'mill' && a > 0.35) { const w = 18 + b * 12, h = 15 + a * 9; c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x - w / 2 + 4, y - h / 2 + 5, w, h); c.fillStyle = I.thing2; c.fillRect(x - w / 2, y - h / 2, w, h / 2); c.fillStyle = '#8f4338'; c.fillRect(x - w / 2, y, w, h / 2); c.fillStyle = b > 0.45 ? LAMP : I.thing; c.fillRect(x - 3, y + 2, 5, 5); return; }
    if (this.L.land === 'locks' && a > 0.5) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x - r + 3, y - 6 + 4, r * 2, 13); c.fillStyle = I.thing2; c.fillRect(x - r, y - 6, r * 2, 13); c.strokeStyle = I.land[2]; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x, y + 7); c.stroke(); return; }
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(x + 3, y + 5, r, 0, TAU); c.fill(); c.fillStyle = I.thing; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.strokeStyle = I.thing2; c.lineWidth = 1.8; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x, y, r * (0.8 - i * 0.26), 3.3, 5.1); c.stroke(); }
  }

  // ---- one frame. o: {ghost, hint, title, press, aim, over}
  draw(sim, dt, o = {}) {
    const c = this.c, L = this.L, I = this.I, b = sim.boat, T = this.time += dt, H = this.H, q = this.s * this.dpr;
    const want = Math.max(H - 70, Math.min(b.y + H * (o.title ? 0.42 : 0.64) + Math.max(-60, Math.min(70, b.vy * 0.2)), L.len + H * 0.62)); this.cam = this.cam == null ? want : this.cam + (want - this.cam) * Math.min(1, dt * 5.5);
    const sh = this.shake > 0 ? (this.shake -= dt, Math.sin(T * 90) * this.shake * 14) : 0; c.setTransform(q, 0, 0, q, sh * q, 0); c.fillStyle = I.bg; c.fillRect(-20, 0, W + 40, H);
    const top = this.cam, bot = top - H, Y = y => top - y;
    for (let n = Math.floor(bot / CH); n <= Math.floor(top / CH); n++) { const k = this.slab(n); c.drawImage(k, 0, Y((n + 1) * CH), W, k.height / q); }
    for (let n = 0; n <= Math.ceil((L.len + H) / CH) && n < 9; n++) if (!this.slabs.has(n)) { this.slab(n); break; }          // paint the rest of the river ahead of time, one piece a frame
    this.water(c, sim, dt, Y, bot, top);
    // light pooled on the water and the banks
    c.globalCompositeOperation = 'lighter';
    sim.lamps.forEach((l, i) => { if (l.y < bot - 160 || l.y > top + 160) return; const on = sim.lit[i], r = on ? 150 + Math.sin(T * 3 + i) * 5 : 46; c.globalAlpha = on ? 0.62 : 0.3; c.drawImage(on ? this.glow : this.glowW, l.x - r, Y(l.y) - r, r * 2, r * 2); });
    c.globalAlpha = 0.5; c.drawImage(this.glow, b.x - 62, Y(b.y) - 62, 124, 124); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (bot < 20) this.jetty(c, Y(0));
    for (let j = 0; j < 5; j++) for (const k of L.rocks) if (k[1] > bot - 80 && k[1] < top + 80) this.rock(c, k[0], Y(k[1]), k[2], j);      // layer by layer, so touching rocks join into one island
    for (const w of L.wheels) if (w.y > bot - 130 && w.y < top + 130) this.wheel(c, sim, w, Y);
    for (const k of L.thorns) this.reed(c, k[0], Y(k[1]), k[2], k[0]);
    for (const k of L.beds) if (Math.max(k[1], k[3]) > bot - 40 && Math.min(k[1], k[3]) < top + 40) this.bed(c, k, Y);
    sim.gates.forEach((g, i) => { if (g.y > bot - 60 && g.y < top + 60) this.gate(c, g, Y, sim.lamps.find(l => l.winch === i)); });
    this.wake(c, sim, Y, dt);
    if (o.ghost) this.ghost(c, o.ghost, Y, '#cfe6f2', 0.38); if (o.hint) this.ghost(c, o.hint, Y, LAMP, 0.95, sim);
    if (o.aim) { c.fillStyle = PAPER; o.aim.forEach((p, i) => { c.globalAlpha = 0.75 * (1 - i / o.aim.length); c.beginPath(); c.arc(p[0], Y(p[1]), 2.3, 0, TAU); c.fill(); }); c.globalAlpha = 1; }
    if (L.len < top + 90) this.bridge(c, Y(L.len + 34), sim.state === 'won');
    if (sim.hold >= 0) this.rope(c, sim, Y); else if (o.press) this.short(c, sim, o.press, Y);
    if (sim.state !== 'lost') this.boat(c, b.x, Y(b.y), b.a, 1, T);
    sim.lamps.forEach((l, i) => { if (l.y > bot - 50 && l.y < top + 50) this.lantern(c, sim, l, i, Y, o); });
    this.fx(c, dt, Y); if (o.over) o.over(c, Y); c.globalAlpha = 1;
  }
  water(c, sim, dt, Y, bot, top) {
    const L = this.L, tide = tideAt(L, sim.t), n = 80; c.lineCap = 'round'; c.strokeStyle = this.I.line;
    while (this.flow.length < n) { const y = bot + Math.random() * (top - bot), [l, r] = bankAt(L, y); this.flow.push({ x: l + 8 + Math.random() * (r - l - 16), y, a: Math.random() * 2, k: 0.6 + Math.random() * 0.8 }); }
    for (const p of this.flow) {
      const [vx, vy] = flowAt(L, p.x, p.y, sim.t); p.x += vx * dt * 1.25; p.y += vy * dt * 1.25; p.a += dt; const [l, r] = bankAt(L, p.y);
      if (p.a > 2.2 || p.y < bot - 20 || p.y > top + 20 || p.x < l + 4 || p.x > r - 4) { p.y = bot + Math.random() * (top - bot); const e = bankAt(L, p.y); p.x = e[0] + 8 + Math.random() * (e[1] - e[0] - 16); p.a = 0; continue; }
      const v = Math.hypot(vx, vy), len = 3 + v * 0.2 * p.k; c.globalAlpha = Math.min(1, p.a * 2, (2.2 - p.a) * 2) * (0.16 + Math.min(0.4, v / 260)); c.lineWidth = 1.3 + p.k * 0.6; c.beginPath(); c.moveTo(p.x, Y(p.y)); c.lineTo(p.x - vx / (v || 1) * len, Y(p.y - vy / (v || 1) * len)); c.stroke();
    }
    if (L.tide) {                                              // big soft chevrons say which way the whole river is going
      c.strokeStyle = tide > 0 ? LAMP : this.I.line; c.lineWidth = 3; const g = 150, off = ((sim.t * 60 * (tide > 0 ? 1 : -1)) % g + g) % g;
      for (let y = Math.floor(bot / g) * g + off; y < top + g; y += g) { const [l, r] = bankAt(L, y), m = (l + r) / 2, d = tide > 0 ? 9 : -9; c.globalAlpha = 0.28 * Math.abs(tide); c.beginPath(); c.moveTo(m - 20, Y(y - d)); c.lineTo(m, Y(y + d)); c.lineTo(m + 20, Y(y - d)); c.stroke(); }
    }
    c.globalAlpha = 1;
  }
  jetty(c, y) { c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, y + 5, W, 90); c.fillStyle = '#6a4636'; c.fillRect(0, y, W, 90); c.fillStyle = '#8a5d44'; for (let i = 0; i < 20; i++) c.fillRect(i * 20 + 1, y, 17, 90); c.fillStyle = PAPER; c.globalAlpha = 0.6; c.fillRect(0, y - 2, W, 2); c.globalAlpha = 1; }
  rock(c, x, y, r, j) {
    const pts = k => { c.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, q = r * k * (0.95 + 0.09 * Math.sin(i * 2.7 + x)); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); };
if (j === 4 && r < 30) return; c.fillStyle = ['rgba(0,0,0,.2)', this.I.edge, this.I.land[0], this.I.land[1], this.I.land[2]][j]; c.save(); if (!j) c.translate(3, 6); pts([1.05, 1.07, 0.97, 0.7, 0.4][j]); c.fill(); c.restore();
  }
  reed(c, x, y, r, seed) { const R = rnd((seed * 37 | 0) + 11); c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + 2, y + 4, r, r * 0.8, 0, 0, TAU); c.fill(); for (let i = 0; i < r * 0.7; i++) this.blade(c, x + (R() - 0.5) * r * 1.5, y + (R() - 0.3) * r * 1.1, R, i); }
  blade(c, x, y, R, i) { const a = (R() - 0.5) * 1.3 + Math.sin(this.time * 1.6 + x * 0.05) * 0.12, h = 15 + R() * 12, tx = x + Math.sin(a) * h, ty = y - Math.cos(a) * h; c.fillStyle = i % 4 === 0 ? '#ff8a6a' : i % 2 ? RED : '#b8303c'; c.beginPath(); c.moveTo(x - 3.2, y); c.quadraticCurveTo(x - 2, y - h * 0.6, tx, ty); c.quadraticCurveTo(x + 3, y - h * 0.5, x + 3.2, y); c.fill(); }
  bed(c, k, Y) {
    const dx = k[2] - k[0], dy = k[3] - k[1], d = Math.hypot(dx, dy), n = Math.ceil(d / 5.2), R = rnd((k[0] * 31 + k[1] * 7 | 0) + 3);
    c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 27; c.beginPath(); c.moveTo(k[0], Y(k[1]) + 3); c.lineTo(k[2], Y(k[3]) + 3); c.stroke(); c.strokeStyle = '#5c1f38'; c.lineWidth = 21; c.beginPath(); c.moveTo(k[0], Y(k[1])); c.lineTo(k[2], Y(k[3])); c.stroke();
    for (const row of [-3, 8]) for (let i = 0; i <= n; i++) this.blade(c, k[0] + dx * i / n + (R() - 0.5) * 5, Y(k[1] + dy * i / n) + row + R() * 3, R, i);
  }
  wheel(c, sim, w, Y) {
    const y = Y(w.y), a0 = (w.a0 || 0) + sim.t / w.secs * TAU, dir = Math.sign(w.secs); c.strokeStyle = PAPER; c.globalAlpha = 0.35; c.lineWidth = 2; c.setLineDash([2, 9]); c.lineCap = 'round'; c.lineDashOffset = sim.t * 30 * dir; c.beginPath(); c.arc(w.x, y, w.r, 0, TAU); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    for (let k = 0; k < w.n; k++) { const a = a0 + k / w.n * TAU, ex = w.x + Math.cos(a) * w.r, ey = y - Math.sin(a) * w.r; c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 8; c.beginPath(); c.moveTo(w.x + 3, y + 5); c.lineTo(ex + 3, ey + 5); c.stroke(); c.strokeStyle = '#7b4a38'; c.lineWidth = 7; c.beginPath(); c.moveTo(w.x, y); c.lineTo(ex, ey); c.stroke(); c.strokeStyle = '#c07a50'; c.lineWidth = 2; c.stroke();
      const p = a + dir * 0.42; for (const q of [p, p + dir * 0.1]) { const px = w.x + Math.cos(q) * w.r, py = y - Math.sin(q) * w.r, t = q + dir * Math.PI / 2; c.strokeStyle = LAMP; c.globalAlpha = 0.8; c.lineWidth = 2.6; c.beginPath(); c.moveTo(px - Math.cos(t - 0.7) * 8, py + Math.sin(t - 0.7) * 8); c.lineTo(px, py); c.lineTo(px - Math.cos(t + 0.7) * 8, py + Math.sin(t + 0.7) * 8); c.stroke(); c.globalAlpha = 1; } }
  }
  gate(c, g, Y, lamp) {
    const [l, r] = bankAt(this.L, g.y), y = Y(g.y), m = (l + r) / 2, half = (r - l) / 2 * (1 - g.open * 0.86);
    if (lamp) { c.strokeStyle = '#ffb84d'; c.globalAlpha = g.on ? 0.9 : 0.55; c.lineWidth = 2; c.setLineDash([3, 6]); const sx = lamp.x < m ? l - 8 : r + 8; c.beginPath(); c.moveTo(lamp.x, Y(lamp.y)); c.lineTo(sx, Y(lamp.y)); c.lineTo(sx, y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    for (const s of [-1, 1]) { const e = s < 0 ? l : r, x = s < 0 ? l : r - half; c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x, y - 3, half, 17); c.fillStyle = '#7b4a38'; c.fillRect(x, y - 8, half, 16); c.fillStyle = '#b06f4a'; for (let i = 3; i < half - 3; i += 11) c.fillRect(s < 0 ? x + i : x + half - i - 7, y - 6, 7, 12); c.fillStyle = this.I.thing2; c.fillRect(e - 11, y - 17, 22, 34); c.fillStyle = g.on ? LAMP : RED; c.beginPath(); c.arc(e, y, 5, 0, TAU); c.fill(); }
    if (g.shut && g.on && g.left != null) { c.strokeStyle = LAMP; c.lineWidth = 4; for (const e of [l, r]) { c.beginPath(); c.arc(e, y, 11, -Math.PI / 2, -Math.PI / 2 + TAU * g.left / g.shut); c.stroke(); } }
  }
  bridge(c, y, won) {
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, y - 20, W, 62); c.fillStyle = this.I.thing2; c.fillRect(0, y - 27, W, 56); c.fillStyle = PAPER; c.fillRect(0, y - 27, W, 5); c.fillRect(0, y + 24, W, 5);
    c.strokeStyle = this.I.land[2]; c.lineWidth = 2; for (let x = 0; x < W; x += 26) { c.beginPath(); c.moveTo(x, y - 20); c.lineTo(x, y + 23); c.stroke(); }
    for (let i = 0; i < 7; i++) { if (i === 3) continue; const x = 30 + i * 55, on = won || Math.sin(this.time * 2 - i * 0.7) > 0.2; c.globalCompositeOperation = 'lighter'; c.globalAlpha = on ? 0.8 : 0.25; c.drawImage(this.glow, x - 46, y - 46, 92, 92); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = on ? LAMP : PAPER; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); c.strokeStyle = '#3a2420'; c.lineWidth = 2; c.stroke(); }
  }
  lantern(c, sim, l, i, Y, o) {
    const y = Y(l.y), on = sim.lit[i], T = this.time, held = sim.hold === i, near = sim.state === 'play' && !o.title && sim.reach(i) <= RANGE, k = (held ? 1.18 : 1) * (l.home ? 1.35 : 1), brass = l.winch != null;
    if (l.wheel == null && !l.home) {                                     // strung from bank to bank
      const [a, r] = bankAt(this.L, l.y), pull = held ? 7 : 3 + Math.sin(T * 1.3 + i) * 1.5; c.strokeStyle = PAPER; c.globalAlpha = 0.42; c.lineWidth = 1.5; c.beginPath(); c.moveTo(a - 6, y - 16); c.quadraticCurveTo((a + l.x) / 2, y - 12 + pull * 2, l.x, y - 13); c.quadraticCurveTo((r + l.x) / 2, y - 12 + pull * 2, r + 6, y - 16); c.stroke(); c.globalAlpha = 1;
      c.fillStyle = PAPER; for (const e of [a - 6, r + 6]) { c.beginPath(); c.arc(e, y - 16, 2.6, 0, TAU); c.fill(); }
    }
    const v = Math.hypot(sim.boat.vx, sim.boat.vy);
    if (held && sim.reach(i) < CLEAN && v > 170) { c.strokeStyle = LAMP; c.lineWidth = 4; c.beginPath(); c.arc(l.x, y, 30, 0, TAU); c.stroke(); }          // gold ring: now is the moment to let go
    else if (near && !held) { c.strokeStyle = PAPER; c.globalAlpha = 0.45 + 0.3 * Math.sin(T * 5); c.lineWidth = 2; c.beginPath(); c.arc(l.x, y, 25, 0, TAU); c.stroke(); c.globalAlpha = 1; }
    c.save(); c.translate(l.x, y); c.rotate(Math.sin(T * 1.7 + i * 2) * 0.06 + (held ? Math.max(-0.3, Math.min(0.3, (sim.boat.x - l.x) * 0.003)) : 0)); c.scale(k, k);
    if (brass) { c.lineCap = 'butt'; for (const [w, col, d] of [[9, '#2a1a1e', 7], [5, '#ffb84d', 5.4]]) { c.strokeStyle = col; c.lineWidth = w; c.setLineDash([d, 14.4 - d]); c.lineDashOffset = -held * sim.haul * 40 + d / 2; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.stroke(); } c.setLineDash([]); c.strokeStyle = '#ffb84d'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 18.5, 0, TAU); c.stroke(); }          // a cog: this one works the gate
    c.fillStyle = '#2a1a1e'; c.beginPath(); c.ellipse(0, 0, 14.5, 16, 0, 0, TAU); c.fill(); c.fillStyle = on ? LAMP : brass ? '#c9893c' : '#cfc4ae'; c.beginPath(); c.ellipse(0, 0, 12, 13.5, 0, 0, TAU); c.fill();
    if (on) { c.fillStyle = '#fff6d8'; c.beginPath(); c.ellipse(0, 1, 6, 7.5, 0, 0, TAU); c.fill(); }
    c.strokeStyle = on ? '#d9822b' : 'rgba(42,26,30,.55)'; c.lineWidth = 1.3; for (const d of [-6, 0, 6]) { const w = 12 * Math.sqrt(1 - (d / 13.5) ** 2); c.beginPath(); c.moveTo(-w, d); c.quadraticCurveTo(0, d + 2.4, w, d); c.stroke(); }
    c.fillStyle = brass ? '#ffb84d' : RED; c.fillRect(-6, -17, 12, 5); c.fillRect(-5, 12.5, 10, 4);
    if (brass && !on) { c.strokeStyle = '#2a1a1e'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.stroke(); }
    c.restore();
  }
  rope(c, sim, Y) { const l = sim.lamps[sim.hold], b = sim.boat, k = Math.min(1, sim.haul / 0.07), x = b.x + (l.x - b.x) * k, y = b.y + (l.y - b.y) * k; c.lineCap = 'round'; c.strokeStyle = '#2a1a1e'; c.lineWidth = 5.5; c.beginPath(); c.moveTo(b.x, Y(b.y)); c.lineTo(x, Y(y)); c.stroke(); c.strokeStyle = PAPER; c.lineWidth = 2.8; c.stroke(); c.strokeStyle = RED; c.setLineDash([5, 7]); c.lineDashOffset = -sim.haul * 260; c.stroke(); c.setLineDash([]); }
  short(c, sim, l, Y) { const b = sim.boat, d = Math.hypot(l.x - b.x, l.y - b.y); if (d <= RANGE) return; const k = (RANGE - 20 + Math.sin(this.time * 9) * 6) / d, x = b.x + (l.x - b.x) * k, y = Y(b.y + (l.y - b.y) * k); c.strokeStyle = PAPER; c.globalAlpha = 0.6; c.lineWidth = 2; c.setLineDash([3, 7]); c.beginPath(); c.moveTo(b.x, Y(b.y)); c.lineTo(x, y); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(x, y, 5, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  boat(c, x, y, a, alpha, T, tint) {
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(Math.PI / 2 - a + Math.sin(T * 2.2) * 0.03); c.scale(1.12, 1.12);
    const hull = (k) => { c.beginPath(); c.moveTo(0, -21 * k); c.bezierCurveTo(11 * k, -11 * k, 11.5 * k, 6 * k, 7.5 * k, 16 * k); c.lineTo(-7.5 * k, 16 * k); c.bezierCurveTo(-11.5 * k, 6 * k, -11 * k, -11 * k, 0, -21 * k); };
    if (tint) { c.fillStyle = tint; hull(1); c.fill(); c.restore(); c.globalAlpha = 1; return; }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.save(); c.translate(2, 5); hull(1.08); c.fill(); c.restore(); c.fillStyle = PAPER; hull(1.14); c.fill(); c.fillStyle = RED; hull(1); c.fill(); c.fillStyle = '#7d2530'; hull(0.68); c.fill(); c.fillStyle = '#e0a262'; c.fillRect(-7, -5, 14, 3.5); c.fillRect(-6.5, 8, 13, 3.5);
    c.fillStyle = '#1e2a3a'; c.beginPath(); c.ellipse(0, 3, 7, 5.4, 0, 0, TAU); c.fill(); c.fillStyle = LAMP; c.beginPath(); c.arc(0, 1, 5.6, 0, TAU); c.fill(); c.fillStyle = '#d9822b'; c.beginPath(); c.arc(0, 1, 2.6, 0, TAU); c.fill();     // the keeper, under a big straw hat
    c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(0, -13, 2.8, 0, TAU); c.fill(); c.restore(); c.globalAlpha = 1;
  }
  ghost(c, g, Y, col, alpha, sim) { if (g.h >= 0 && sim) { const l = sim.lamps[g.h]; if (l) { c.strokeStyle = col; c.globalAlpha = 0.8; c.lineWidth = 2.5; c.beginPath(); c.moveTo(g.x, Y(g.y)); c.lineTo(l.x, Y(l.y)); c.stroke(); c.beginPath(); c.arc(l.x, Y(l.y), 24, 0, TAU); c.stroke(); c.globalAlpha = 1; } } this.boat(c, g.x, Y(g.y), g.a, alpha, this.time, col); }
  wake(c, sim, Y, dt) {
    const b = sim.boat, tr = this.trail, v = Math.hypot(b.vx, b.vy), last = tr[tr.length - 1]; if (v > 60 && (!last || Math.hypot(b.x - last.x, b.y - last.y) > 9)) tr.push({ x: b.x, y: b.y, nx: -b.vy / v, ny: b.vx / v, t: 0, v }); for (const p of tr) p.t += dt; while (tr.length && tr[0].t > 1) tr.shift();
    c.strokeStyle = PAPER; c.lineCap = 'round'; for (const s of [-1, 1]) for (let i = 1; i < tr.length; i++) { const p = tr[i - 1], q = tr[i], a = 5 + p.t * 20, e = 5 + q.t * 20; if (Math.hypot(p.x - q.x, p.y - q.y) > 40) continue; c.globalAlpha = (1 - q.t) * Math.min(0.6, q.v / 420); c.lineWidth = 2.4 * (1 - q.t * 0.6); c.beginPath(); c.moveTo(p.x + p.nx * a * s, Y(p.y + p.ny * a * s)); c.lineTo(q.x + q.nx * e * s, Y(q.y + q.ny * e * s)); c.stroke(); } c.globalAlpha = 1;
  }
  burst(x, y, n, col, sp = 120) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.3 + Math.random()); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, l: 0.4 + Math.random() * 0.5, c: col, r: 1.5 + Math.random() * 2.5 }); } }
  pop(x, y, text) { this.pops.push({ x, y, text, t: 0 }); }
  fx(c, dt, Y) {
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; if (p.t < p.l) { c.globalAlpha = 1 - p.t / p.l; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, Y(p.y), p.r, 0, TAU); c.fill(); } } this.parts = this.parts.filter(p => p.t < p.l);
    c.textAlign = 'center'; c.lineJoin = 'round'; for (const p of this.pops) { p.t += dt; const k = Math.min(1, p.t * 7), x = Math.max(40, Math.min(W - 40, p.x)); c.globalAlpha = Math.min(1, (0.95 - p.t) * 4); c.font = `700 ${Math.round(30 * (0.6 + 0.4 * k))}px Gotisch, serif`; c.strokeStyle = '#2a1a1e'; c.lineWidth = 6; c.strokeText(p.text, x, Y(p.y) - 30 - p.t * 30); c.fillStyle = LAMP; c.fillText(p.text, x, Y(p.y) - 30 - p.t * 30); } this.pops = this.pops.filter(p => p.t < 0.95); c.globalAlpha = 1;
  }
  hand(c, x, y, down) { c.save(); c.translate(x, y); if (down) { c.strokeStyle = PAPER; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.stroke(); } c.translate(0, down ? 2 : 9); c.fillStyle = PAPER; c.strokeStyle = '#2a1a1e'; c.lineWidth = 2.5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-5, 4); c.arc(0, 2, 5, Math.PI, 0); c.lineTo(5, 20); c.lineTo(18, 24); c.quadraticCurveTo(23, 26, 21, 33); c.lineTo(17, 48); c.lineTo(-5, 48); c.lineTo(-15, 32); c.quadraticCurveTo(-17, 25, -10, 27); c.lineTo(-5, 31); c.closePath(); c.fill(); c.stroke(); c.restore(); }
}
