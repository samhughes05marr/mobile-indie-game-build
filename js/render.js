// Everything you see, drawn in code. Reads the simulation, never changes it.
import { DX, GAP, lineAt, groundOf } from './sim.js';
import { INKS, HULL, LAMP } from './palettes.js';

const TAU = Math.PI * 2;
const rand = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };

export class Renderer {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false });
    this.parts = []; this.rings = []; this.time = 0; this.shake = 0; this.beam = 0;
    this.blink = 0; this.level = null; this.ghost = null;
  }
  resize(w, h, dpr) {
    this.pw = w; this.ph = h; this.rawDpr = dpr;
    this.dpr = Math.min(dpr || 1, 2.5);
    this.vw = this.level ? this.level.w || 390 : 390;       // the whole level fits across the screen
    this.s = w / this.vw;                                  // css px per unit
    this.H = h / this.s;                                   // units tall
    this.pad = Math.max(30, (this.H - 625) * 0.5);         // deep ground below: room for a thumb and a line of guidance
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    this.k = this.s * this.dpr;
    if (this.level) this.paint();
  }
  Y(y) { return this.H - this.pad - y; }                   // world y-up -> screen units

  setLevel(level, landId) {
    this.level = level; this.landId = landId; this.I = INKS[landId];
    this.parts.length = 0; this.rings.length = 0; this.beam = 0; this.ghost = null;
    if (this.pw) this.resize(this.pw, this.ph, this.rawDpr);
  }
  paint() {
    const level = this.level; if (this.padFix != null) this.pad = this.padFix(this.H);
    this.terrain = this.paintTerrain(level);
    this.back = this.paintBack(level);
  }

  layer(w, h) {
    const cv = document.createElement('canvas');
    const k = Math.min(this.k, 4000 / w);
    cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k);
    const c = cv.getContext('2d'); c.scale(k, k);
    return [cv, c];
  }

  // --- static layers -------------------------------------------------------
  paintBack(level) {
    const I = this.I, w = this.vw + 160, h = this.H, R = rand(hash(level.id) ^ 99);
    const [cv, c] = this.layer(w, h);
    const base = this.Y(level.sea) + 6;
    const L = this.landId;
    c.fillStyle = I.moon; for (let i = 0; i < 46; i++) { const q = R(); c.globalAlpha = 0.25 + R() * 0.5; c.beginPath(); c.arc(R() * w, Math.pow(R(), 1.3) * base * 0.8, 0.6 + q * q * 1.5, 0, TAU); c.fill(); } c.globalAlpha = 1;   // night sky
    const band = (col, yy, amp, step, f) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += step) f(x, yy, amp);
      c.lineTo(w, h); c.closePath(); c.fill();
    };
    if (L === 'shallows') {
      for (const [col, yy, amp, p] of [[I.far, base - 70, 30, 1.3], [I.far2, base - 34, 22, 4.1]])
        band(col, yy, amp, 6, (x, y, a) => c.lineTo(x, y - a * Math.sin(x / 74 + p) - a * 0.5 * Math.sin(x / 31 + p * 2)));
    } else if (L === 'undercroft') {
      for (const [col, d] of [[I.far, 0], [I.far2, 40]]) {
        c.fillStyle = col;
        for (let x = -20 + d; x < w; x += 62 + R() * 40) {
          const ww = 26 + R() * 26, len = 90 + R() * 190 - d;
          c.beginPath(); c.moveTo(x - ww, 0); c.quadraticCurveTo(x - ww * 0.2, len * 0.6, x, len + 60); c.quadraticCurveTo(x + ww * 0.3, len * 0.5, x + ww, 0); c.fill();
          c.beginPath(); c.moveTo(x - ww * 1.2, h); c.quadraticCurveTo(x + 14, base - 20, x + 20, base - 40 - R() * 90 + d); c.quadraticCurveTo(x + 24, base, x + ww * 1.7, h); c.fill();
        }
      }
    } else if (L === 'stairs') {
      for (const [col, y0, sh] of [[I.far, 170, 0], [I.far2, 96, 46]]) {
        c.fillStyle = col;
        for (let x = -30 + sh; x < w; x += 118 + R() * 50) {
          const n = 4 + (R() * 3 | 0), bw = 62 + R() * 30;
          for (let i = 0; i < n; i++) c.fillRect(x + i * bw / n / 2.2, base - y0 * (i + 1) / n, bw - i * bw / n * 0.92, h);
          c.fillRect(x + bw / 2 - 4, base - y0 - 26, 6, 30);
        }
      }
    } else if (L === 'white') {
      for (const [col, a, st] of [[I.far, 170, 92], [I.far2, 88, 58]]) {
        for (let x = -20; x < w + 60; x += st + R() * 30) {
          const hh = a * (0.6 + R() * 0.55), ww = hh * 0.62;
          c.fillStyle = col; c.beginPath(); c.moveTo(x - ww, h); c.lineTo(x - ww, base + 10); c.lineTo(x, base - hh); c.lineTo(x + ww, base + 10); c.lineTo(x + ww, h); c.fill();
          c.fillStyle = I.halo[2]; c.beginPath(); c.moveTo(x, base - hh); c.lineTo(x - ww * 0.26, base - hh * 0.72); c.lineTo(x - ww * 0.06, base - hh * 0.78); c.lineTo(x + ww * 0.05, base - hh * 0.64); c.closePath(); c.fill();
        }
      }
    } else if (L === 'embers') {
      const cone = (x, hh, ww, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - ww, h); c.quadraticCurveTo(x - ww * 0.25, base - hh * 0.4, x - 16, base - hh); c.lineTo(x + 14, base - hh + 5); c.quadraticCurveTo(x + ww * 0.3, base - hh * 0.4, x + ww, h); c.fill(); };
      cone(130, 235, 190, I.far); cone(430, 180, 170, I.far); cone(290, 120, 150, I.far2); cone(20, 90, 140, I.far2); cone(540, 100, 120, I.far2);
      c.fillStyle = I.accent; c.beginPath(); c.moveTo(114, base - 235); c.lineTo(144, base - 230); c.lineTo(136, base - 214); c.lineTo(131, base - 176); c.lineTo(126, base - 212); c.fill();
    } else {
      for (const [col, a, st] of [[I.far, 190, 54], [I.far2, 104, 44]])
        for (let x = 0; x < w; x += st + R() * 46) {
          const hh = a * (0.45 + R() * 0.7), ww = 9 + R() * 12, le = (R() - 0.5) * 16; c.fillStyle = col;
          c.beginPath(); c.moveTo(x - ww, h); c.lineTo(x - ww + le, base - hh + 8); c.lineTo(x + ww * 0.5 + le, base - hh); c.lineTo(x + ww, h); c.fill();
        }
    }
    return { cv, w, h };
  }

  gouge(c, x, y, len, ang, w) {
    const dx = Math.cos(ang) * len / 2, dy = Math.sin(ang) * len / 2, nx = -Math.sin(ang) * w, ny = Math.cos(ang) * w;
    c.moveTo(x - dx, y - dy); c.quadraticCurveTo(x + nx, y + ny, x + dx, y + dy); c.quadraticCurveTo(x - nx, y - ny, x - dx, y - dy);
  }

  paintTerrain(level) {
    const I = this.I, w = level.w || 390, h = this.H, R = rand(hash(level.id)), Y = y => this.Y(y);
    const [cv, c] = this.layer(w, h);
    const g = groundOf(level);
    const busy = x => Math.abs(x - level.goal[0]) < 34 || (level.gates || []).some(o => Math.abs(o.x - x) < 26) || (level.bells || []).some(o => Math.abs(o.x - x) < 20) || (level.lava || []).some(o => x > o.x[0] - 14 && x < o.x[1] + 14);
    // furniture stands behind the ground edge
    for (let x = 14 + R() * 14; x < w - 10; x += 17 + R() * 30) {
      const y = lineAt(g, x), sl = Math.abs(lineAt(g, x + 8) - lineAt(g, x - 8)) / 16;
      if (sl > 0.5 || busy(x)) continue;
      this.prop(c, x, Y(y) + 2, R, y < level.sea - 24);
    }
    const trace = off => { c.beginPath(); c.moveTo(-4, h + 4); c.lineTo(-4, Y(g[0][1]) + off); for (const p of g) c.lineTo(p[0], Y(p[1]) + off); c.lineTo(w + 4, Y(g[g.length - 1][1]) + off); c.lineTo(w + 4, h + 4); c.closePath(); };
    c.lineJoin = 'round';
    c.fillStyle = I.edge; trace(0); c.fill();                 // the bright ink, showing at the lip
    c.save(); trace(0); c.clip();
    c.fillStyle = I.land; c.translate(0.8, 4.2); trace(0); c.fill(); c.translate(-0.8, -4.2);
    c.fillStyle = I.cut; c.beginPath();
    for (let x = 4; x < w; x += 9) {                          // cut marks thin out with depth
      const top = lineAt(g, x), sl = Math.atan((lineAt(g, x + 5) - lineAt(g, x - 5)) / 10);
      for (let d = 13; d < top + this.pad; d += 11 + d * 0.13) {
        if (R() > 0.92 - d / 260) continue;
        const a = -sl * Math.max(0.15, 1 - d / 90) + (R() - 0.5) * 0.25;
        this.gouge(c, x + (R() - 0.5) * 8, Y(top) + d, 9 + R() * 11, a, 0.9 + R() * 1.1);
      }
    }
    c.fill(); c.restore();
    for (const a of level.arches || []) this.slab(c, a, R);
    return { cv, w, h };
  }

  slab(c, [x0, x1, y0, y1], R) {
    const I = this.I, Y = y => this.Y(y), top = Y(y1), bot = Y(y0), n = Math.max(3, Math.round((x1 - x0) / 16));
    const path = () => {
      c.beginPath(); c.moveTo(x0, bot - 5); c.lineTo(x0 + 1, top + 5); c.lineTo(x0 + 6, top);
      c.lineTo(x1 - 6, top); c.lineTo(x1 - 1, top + 5); c.lineTo(x1, bot - 5);
      for (let i = n; i >= 0; i--) c.lineTo(x0 + (x1 - x0) * i / n, bot - (i % 2 ? 0 : 4));
      c.closePath();
    };
    c.fillStyle = I.edge; path(); c.fill();
    c.save(); path(); c.clip(); c.translate(0.8, 3.6); c.fillStyle = I.land; path(); c.fill();
    c.translate(-0.8, -3.6); c.fillStyle = I.cut; c.beginPath();
    for (let y = top + 13; y < bot - 4; y += 10) for (let x = x0 + 8 + R() * 8; x < x1 - 4; x += 17 + R() * 13) this.gouge(c, x, y + R() * 4, 9 + R() * 8, (R() - 0.5) * 0.3, 1.2);
    c.fill(); c.restore();
  }

  prop(c, x, y, R, wet) {
    const I = this.I, L = this.landId, r = R(); c.lineCap = 'round';
    c.strokeStyle = I.land; c.fillStyle = I.land;
    if (wet) {                                                // sea-bed: weed and fans
      c.strokeStyle = L === 'white' || L === 'stairs' ? I.ink : I.land; c.lineWidth = 2.4;
      const n = 2 + (r * 3 | 0);
      for (let i = 0; i < n; i++) { const hh = 9 + R() * 20, d = (i - n / 2) * 5; c.beginPath(); c.moveTo(x + d * 0.3, y); c.quadraticCurveTo(x + d * 1.6, y - hh * 0.5, x + d + (R() - 0.5) * 8, y - hh); c.stroke(); }
      return;
    }
    if (L === 'shallows') {
      if (r < 0.62) { c.lineWidth = 1.8; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i, y); c.quadraticCurveTo(x + i * 2, y - 9, x + i * 4.5 + 3, y - 13 - R() * 7); c.stroke(); } }
      else { c.fillRect(x - 8, y - 14, 16, 14); c.beginPath(); c.moveTo(x - 12, y - 13); c.lineTo(x, y - 25); c.lineTo(x + 12, y - 13); c.fill(); c.fillStyle = I.edge; c.fillRect(x - 2.5, y - 9, 5, 5); }
    } else if (L === 'undercroft') {
      if (r < 0.5) { c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 1, y - 15 - R() * 14); c.lineTo(x + 6, y); c.fill(); }
      else { const hh = 9 + R() * 9; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1, y - hh); c.stroke(); c.fillStyle = I.edge; c.beginPath(); c.arc(x + 1, y - hh, 6, Math.PI, 0); c.fill(); }
    } else if (L === 'stairs') {
      if (r < 0.5) { c.beginPath(); c.moveTo(x - 4, y); c.quadraticCurveTo(x - 6, y - 14, x, y - 32 - R() * 8); c.quadraticCurveTo(x + 6, y - 14, x + 4, y); c.fill(); }
      else { const hh = 15 + R() * 13; c.fillRect(x - 3.5, y - hh, 7, hh); c.fillRect(x - 6, y - hh - 3, 12, 4); c.fillRect(x - 6, y - 3, 12, 3); }
    } else if (L === 'white') {
      const hh = 20 + R() * 18; c.fillStyle = I.ink; for (let i = 0; i < 3; i++) { const yy = y - i * hh * 0.27, q = (3 - i) * hh * 0.11; c.beginPath(); c.moveTo(x - q, yy); c.lineTo(x, yy - hh * 0.46); c.lineTo(x + q, yy); c.fill(); }
      c.fillStyle = I.land; c.beginPath(); c.moveTo(x, y - hh); c.lineTo(x - hh * 0.09, y - hh * 0.8); c.lineTo(x + hh * 0.1, y - hh * 0.77); c.fill();
    } else if (L === 'embers') {
      if (r < 0.6) { const n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const hh = 7 + R() * 17; c.fillRect(x + i * 6 - n * 3, y - hh, 5.2, hh); } }
      else { c.lineWidth = 2.4; const hh = 17 + R() * 10; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2, y - hh); c.moveTo(x + 1, y - hh * 0.55); c.lineTo(x + 8, y - hh * 0.9); c.moveTo(x + 1, y - hh * 0.4); c.lineTo(x - 6, y - hh * 0.75); c.stroke(); }
    } else {
      const hh = 14 + R() * 20, le = (R() - 0.5) * 6; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x - 3 + le, y - hh); c.lineTo(x + 3 + le, y - hh - 4); c.lineTo(x + 5, y); c.fill();
      c.fillStyle = I.edge; c.beginPath(); c.arc(x + le * 0.6, y - hh * 0.6, 1.5, 0, TAU); c.fill();
    }
  }

  // --- particles ------------------------------------------------------------
  puff(x, y, n, o = {}) {
    for (let i = 0; i < n && this.parts.length < 160; i++) {
      const a = o.ang != null ? o.ang + (Math.random() - 0.5) * (o.spread || 1) : Math.random() * TAU, v = (o.v || 90) * (0.4 + Math.random() * 0.8);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (o.r || 2.6) * (0.6 + Math.random() * 0.8), t: 0, T: (o.T || 0.6) * (0.7 + Math.random() * 0.6), g: o.g != null ? o.g : 420, col: o.col || this.I.foam, grow: o.grow || 0 });
    }
  }
  ring(x, y, col, R1 = 60, T = 0.6) { this.rings.push({ x, y, col, R1, T, t: 0 }); }

  event(e) {
    const I = this.I;
    switch (e.type) {
      case 'splash': this.puff(e.x, e.y, Math.min(16, 4 + e.v / 28 | 0), { ang: Math.PI / 2, spread: 1.9, v: 70 + Math.min(150, e.v * 0.4) }); break;
      case 'thud': this.puff(e.x, e.y, 6, { ang: Math.PI / 2, spread: 2.6, v: 60, col: I.edge }); this.shake = Math.min(4, e.v / 90); break;
      case 'bump': this.puff(e.x, e.y, 4, { v: 60, col: I.edge }); break;
      case 'star': this.puff(e.x, e.y, 14, { v: 130, col: LAMP, g: 60, T: 0.8 }); this.ring(e.x, e.y, LAMP, 46); break;
      case 'bell': this.ring(e.x, e.y, e.v ? LAMP : I.edge, 54); break;
      case 'buoy': this.puff(e.x, e.y + 20, 10, { v: 80, col: LAMP, g: 0, T: 0.9 }); this.ring(e.x, e.y + 24, LAMP, 50); break;
      case 'gate': this.shake = 1.5; this.puff(e.x, this.simRef ? this.simRef.surf(e.x) : e.y, 5, { ang: Math.PI / 2, spread: 2 }); break;
      case 'steam': if (Math.random() < 0.5) this.puff(e.x, e.y, 1, { ang: Math.PI / 2, spread: 0.7, v: 46, g: -30, r: 4, T: 1, grow: 7, col: I.foam }); break;
      case 'freeze': this.ring(e.x, e.y + 8, '#ffffff', 330, 0.55); break;
      case 'thaw': this.puff(e.x, e.y + 8, 8, { v: 80, col: '#ffffff' }); break;
      case 'lost': this.puff(e.x, e.y + 10, 20, { v: 170, col: HULL }); this.puff(e.x, e.y + 10, 8, { v: 120, col: LAMP }); this.shake = 6; break;
      case 'won': this.beam = 0.001; break;
    }
  }

  // --- per frame --------------------------------------------------------------
  draw(sim, dt, o = {}) {
    const c = this.c, I = this.I, k = this.k, H = this.H; this.simRef = sim;
    this.time += dt; const T = this.time;
    const cam = 0, VW = this.vw;
    let sx = 0, sy = 0;
    if (this.shake > 0.05) { sx = (Math.random() - 0.5) * this.shake * 2; sy = (Math.random() - 0.5) * this.shake * 2; this.shake *= Math.pow(0.02, dt * 2); }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = I.sky; c.fillRect(0, 0, VW, H);
    const Y = y => H - this.pad - y;
    const mx = sim.moon.x - cam, my = Y(sim.moon.y), p = Math.max(0, Math.min(1, sim.lift / 200)), ice = sim.ice > 0;
    const strain = sim.gap > 0.25 && !ice ? sim.gap : 0, jx = strain ? Math.sin(T * 38) * 1.6 * strain : 0;

    const hr = [170, 112, 66];
    for (let i = 0; i < 3; i++) { c.fillStyle = I.halo[i]; c.beginPath(); c.arc(mx, my, hr[i] + Math.sin(T * 1.3 + i) * 2.5, 0, TAU); c.fill(); }
    if (sim.moon2) { c.strokeStyle = I.accent; c.lineWidth = 1.5; for (let i = 0; i < 3; i++) { c.globalAlpha = 0.5 - i * 0.14; c.beginPath(); c.arc(sim.moon2.x - cam, Y(sim.moon2.y), 40 + i * 22 + (T * 16 % 22), 0, TAU); c.stroke(); } c.globalAlpha = 1; }

    c.drawImage(this.back.cv, -80 - (mx - VW / 2) * 0.06, 0, this.back.w, this.back.h);

    c.setTransform(k, 0, 0, k, (sx - cam) * k, sy * k);
    this.goalTower(c, sim, Y, dt);
    if (o.under) o.under(c, Y);
    this.tether(c, sim, Y, mx, my, strain, ice);
    this.sea(c, sim, Y, cam, ice, mx + cam, p);
    this.drawBuoys(c, sim, Y);
    c.drawImage(this.terrain.cv, 0, 0, this.terrain.w, this.terrain.h);
    this.drawLava(c, sim, Y);
    this.mechanisms(c, sim, Y);
    this.drawStars(c, sim, Y);
    for (const u of sim.urch) {
      if (u.bob) { c.strokeStyle = I.foam; c.globalAlpha = 0.5; c.lineWidth = 1.6; c.setLineDash([1, 6]); c.lineCap = 'round'; c.beginPath(); c.moveTo(u.x, Y(u.y0 - u.bob)); c.lineTo(u.x, Y(u.y0 + u.bob)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
      this.urchin(c, u.x, Y(u.y), !!u.bob);
    }
    if (sim.state !== 'lost') this.boat(c, sim.boat.x, Y(sim.boat.y), -sim.boat.a, sim.boat.vx);
    // particles
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i]; q.t += dt; if (q.t > q.T) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; const f = 1 - q.t / q.T;
      c.fillStyle = q.col; c.beginPath(); c.arc(q.x, Y(q.y), Math.max(0.2, q.grow ? (q.r + q.grow * (1 - f)) * Math.min(1, f * 2.5) : q.r * f), 0, TAU); c.fill();
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i]; q.t += dt; if (q.t > q.T) { this.rings.splice(i, 1); continue; }
      const f = q.t / q.T; c.strokeStyle = q.col; c.lineWidth = 5 * (1 - f) + 0.3; c.beginPath(); c.arc(q.x, Y(q.y), q.R1 * (1 - (1 - f) * (1 - f)), 0, TAU); c.stroke();
    }
    if (sim.moon2) this.wanderer(c, sim.moon2.x, Y(sim.moon2.y));
    if (this.ghost) this.drawGhost(c, this.ghost, Y);
    this.moon(c, sim.moon.x + jx, my, sim, Y, dt, o, p, strain);
    c.setTransform(k, 0, 0, k, 0, 0);
    if (o.over) o.over(c, Y);
  }

  sea(c, sim, Y, cam, ice, mx, p) {
    const I = this.I, n = sim.n, z = sim.z, h = sim.h, T = this.time;
    const i0 = Math.max(0, (cam / DX | 0) - 2), i1 = Math.min(n - 1, ((cam + this.vw) / DX | 0) + 3);
    const bottom = this.H + 4;
    const segs = []; let cur = null;
    for (let i = i0; i <= i1; i++) {
      if (h[i] > 1) { if (!cur) segs.push(cur = [i, i]); cur[1] = i; } else cur = null;
    }
    const seaCol = ice ? '#dff0f4' : I.sea, lineCol = ice ? '#9cc4d6' : I.sea2;
    for (const [a, b] of segs) {
      const pts = [];
      const eA = z[a] + h[a], eB = z[b] + h[b];
      if (a > 0) pts.push([(a - 0.5) * DX, z[a - 1] > eA ? eA : Math.max(z[a - 1], eA - 6)]); else pts.push([-4, eA]);
      for (let i = a; i <= b; i++) {
        const e = z[i] + h[i], l = i > a ? z[i - 1] + h[i - 1] : e, r = i < b ? z[i + 1] + h[i + 1] : e;
        pts.push([(i + 0.5) * DX, Math.max(z[i], e * 0.4 + (l + r) * 0.3)]);
      }
      if (b < n - 1) pts.push([(b + 1.5) * DX, z[b + 1] > eB ? eB : Math.max(z[b + 1], eB - 6)]); else pts.push([n * DX + 4, eB]);
      // far swell: a paler print, slightly out of register
      c.fillStyle = lineCol; c.beginPath(); c.moveTo(pts[0][0], bottom);
      for (const q of pts) c.lineTo(q[0], Y(q[1]) - 5 - (ice ? 0 : 2.2 * Math.sin(q[0] / 21 + T * 1.7)));
      c.lineTo(pts[pts.length - 1][0], bottom); c.fill();
      c.fillStyle = seaCol; c.beginPath(); c.moveTo(pts[0][0], bottom);
      for (const q of pts) c.lineTo(q[0], Y(q[1]));
      c.lineTo(pts[pts.length - 1][0], bottom); c.fill();
      // engraved lines that echo the surface, calmer as they go down
      c.strokeStyle = lineCol; c.lineCap = 'round';
      let mean = 0; for (const q of pts) mean += q[1]; mean /= pts.length;
      for (let j = 1; j <= 7; j++) {
        const d = j * 9 + j * j * 1.7, flat = Math.min(0.9, j * 0.09);
        c.lineWidth = Math.max(0.7, 2.3 - j * 0.24); c.beginPath(); let pen = false;
        for (let i = 0; i < pts.length; i++) {
          const q = pts[i], cut = ((q[0] / DX | 0) * 7 + j * 13 + (ice ? 0 : (T * 3 | 0) * 0)) % (9 + j) < 2;
          const yy = (q[1] * (1 - flat) + mean * flat) - d;
          if (cut || yy > q[1] - 5) { pen = false; continue; }
          pen ? c.lineTo(q[0], Y(yy)) : c.moveTo(q[0], Y(yy)); pen = true;
        }
        c.stroke();
      }
      // moonlight on the water
      if (!ice) {
        c.strokeStyle = I.moon; c.lineWidth = 1.8; c.beginPath();
        for (let j = 0; j < 6; j++) {
          const x = mx + Math.sin(T * 2.1 + j * 1.9) * 7, w = (13 - j * 1.6) * (0.6 + p * 0.7), q = Math.floor(x / DX);
          if (q < a || q > b) continue; const e = z[q] + h[q] - 6 - j * 8; if (e < z[q] + 3) break;
          c.moveTo(x - w, Y(e)); c.lineTo(x + w, Y(e));
        }
        c.stroke();
      }
      // crest line
      c.strokeStyle = I.foam; c.lineWidth = ice ? 4 : 2.8; c.lineJoin = 'round'; c.beginPath();
      pts.forEach((q, i) => i ? c.lineTo(q[0], Y(q[1])) : c.moveTo(q[0], Y(q[1]))); c.stroke();
      if (ice) { c.strokeStyle = '#9cc4d6'; c.lineWidth = 1.2; c.beginPath(); for (let i = 2; i < pts.length - 2; i += 5) { const q = pts[i], hh = 10 + (i * 37 % 17); c.moveTo(q[0], Y(q[1]) + 3); c.lineTo(q[0] + 4, Y(q[1]) + hh * 0.6); c.lineTo(q[0] - 2, Y(q[1]) + hh); } c.stroke(); }
    }
  }

  drawLava(c, sim, Y) {
    if (!sim.lava.length) return;
    const I = this.I, T = this.time;
    for (let i = 0; i < sim.n; i++) {
      const k = sim.lavaIdx[i]; if (k < 0) continue;
      const x = i * DX, d = sim.lava[k], y = sim.z[i], hot = sim.heat[i];
      const deep = 26;
      if (hot > 0) {
        const wob = Math.sin(T * 2 + i * 0.7) * 1.6;
        c.fillStyle = '#ff6a24'; c.fillRect(x - 0.3, Y(y) + wob - 1, DX + 0.6, deep - wob);
        c.fillStyle = '#ffd34d'; c.fillRect(x - 0.3, Y(y) + wob - 1, DX + 0.6, 4 + 1.5 * Math.sin(T * 3 + i));
        if (hot < 0.99) { c.globalAlpha = 1 - hot; c.fillStyle = I.land; c.fillRect(x - 0.3, Y(y) + wob - 1, DX + 0.6, deep); c.globalAlpha = 1; }
      } else {
        const warn = d.remelt && sim.lavaT[i] > d.remelt - 2.2;
        c.fillStyle = I.edge; c.fillRect(x - 0.3, Y(y) - 1, DX + 0.6, 6);
        c.fillStyle = warn && Math.sin(T * 14) > 0 ? '#b5401b' : '#5b4540'; c.fillRect(x - 0.3, Y(y) + 2 + (i % 2), DX + 0.6, deep + (this.H - Y(y) > 0 ? sim.z[i] - sim.base[i] : 0));
        if (i % 3 === 0) { c.fillStyle = d.remelt ? '#ff6a24' : I.land; c.fillRect(x + 2, Y(y) + 7, 2, 9); }
      }
    }
  }

  mechanisms(c, sim, Y) {
    const I = this.I, T = this.time;
    const marks = ['#ffd34d', '#ff8f8a', '#8fe0c8'];
    // chains: which bell works which gate
    for (const g of sim.gates) {
      const b = sim.bells[g.d.bell], col = marks[g.d.bell % 3];
      c.strokeStyle = b.on ? col : I.edge; c.globalAlpha = b.on ? 1 : 0.9; c.lineWidth = 2.2; c.setLineDash([2, 6]); c.lineDashOffset = b.on ? -T * 30 : 0;
      const ty = Math.max(g.d.top, b.d.y) + 46;
      c.beginPath(); c.moveTo(b.d.x, Y(b.d.y + 20)); c.lineTo(b.d.x, Y(ty)); c.lineTo(g.d.x, Y(ty)); c.lineTo(g.d.x, Y(g.d.top)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    for (const g of sim.gates) {
      const w = g.d.w || 12, x = g.d.x - w / 2, i = sim.cell(g.d.x), top = sim.z[i], base = sim.base[i], col = marks[g.d.bell % 3];
      c.fillStyle = I.ink; c.fillRect(x - 3, Y(base) - 3, w + 6, 6);
      if (top - base < 2) continue;
      c.fillStyle = I.foam; c.fillRect(x - 1.5, Y(top) - 1.5, w + 3, top - base + 1.5);
      c.fillStyle = I.ink; c.fillRect(x, Y(top), w, top - base);
      c.fillStyle = col; for (let y = 7; y < top - base - 5; y += 14) { c.beginPath(); c.moveTo(x + 2, Y(top) + y + 6); c.lineTo(x + w / 2, Y(top) + y); c.lineTo(x + w - 2, Y(top) + y + 6); c.lineTo(x + w - 2, Y(top) + y + 9); c.lineTo(x + w / 2, Y(top) + y + 3); c.lineTo(x + 2, Y(top) + y + 9); c.fill(); }
    }
    sim.bells.forEach((b, i) => {
      const x = b.d.x, y = Y(b.d.y), on = b.on, col = marks[i % 3], sw = on ? Math.sin(T * 13) * 0.22 : 0;
      c.strokeStyle = I.foam; c.lineWidth = 1.4; c.setLineDash([4, 4]); c.globalAlpha = 0.9; c.beginPath(); c.moveTo(x - 17, y); c.lineTo(x + 17, y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      c.save(); c.translate(x, y - 19); c.rotate(sw);
      c.beginPath(); c.moveTo(-10, 17); c.quadraticCurveTo(-7, 13, -7, 6); c.arc(0, 5, 7, Math.PI, 0); c.quadraticCurveTo(7, 13, 10, 17); c.closePath();
      c.lineWidth = 4; c.strokeStyle = I.ink; c.stroke(); c.fillStyle = on ? col : I.foam; c.fill();
      c.fillStyle = I.ink; c.fillRect(-8, 11.5, 16, 1.8); c.beginPath(); c.arc(0, 19, 2.8, 0, TAU); c.fill();
      if (!on) { c.fillStyle = col; c.fillRect(-4, 3, 8, 4); }
      c.restore();
    });
    for (const l of this.level.leaks || []) if (l.w) {         // gratings: water falls straight through
      const y = Y(sim.z[sim.cell(l.x + l.w / 2)]); c.fillStyle = I.ink; c.fillRect(l.x - 2, y - 1, l.w + 10, 13);
      c.fillStyle = I.sea2; for (let x = l.x + 2; x < l.x + l.w + 5; x += 7) c.fillRect(x, y + 1, 3.4, 9);
      if (sim.depth(l.x) > 1 && !(sim.ice > 0)) { c.fillStyle = I.foam; for (let j = 0; j < 5; j++) { const f = (T * 1.8 + j / 5) % 1; c.fillRect(l.x + (j + 0.5) * l.w / 5, y - 10 + 18 * f, 2, 7 * (1 - f)); } }
    } else {                  // cracks: drips
      const y = Y(sim.z[sim.cell(l.x)]);
      c.strokeStyle = I.ink; c.lineWidth = 2.4; c.beginPath(); c.moveTo(l.x - 5, y); c.lineTo(l.x, y + 7); c.lineTo(l.x - 2, y + 12); c.lineTo(l.x + 4, y + 22); c.stroke();
      if (sim.depth(l.x) > 1 && !(sim.ice > 0)) { c.fillStyle = I.foam; for (let j = 0; j < 3; j++) { const f = (T * 1.4 + j / 3) % 1; c.beginPath(); c.arc(l.x, y - 14 * (1 - f), 1.8 * f + 0.6, 0, TAU); c.fill(); } }
    }
  }

  starShape(c, x, y, r, a) { c.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.46 : r, t = a + i * TAU / 10 - Math.PI / 2; c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } c.closePath(); }
  drawStars(c, sim, Y) {
    const st = this.level.stars || [], T = this.time;
    st.forEach((s, i) => {
      if (sim.stars[i]) return; const y = Y(s[1]) + Math.sin(T * 1.8 + i * 2) * 2.5, a = Math.sin(T * 0.9 + i) * 0.25;
      this.starShape(c, s[0], y, 11, a); c.lineJoin = 'round'; c.strokeStyle = this.I.ink; c.lineWidth = 5; c.stroke(); c.fillStyle = LAMP; c.fill();
      c.fillStyle = '#fff8dc'; c.beginPath(); c.arc(s[0] - 2, y - 2, 2, 0, TAU); c.fill();
    });
  }

  urchin(c, x, y, fl) {
    const I = this.I, T = this.time, n = 11; c.save(); c.translate(x, y); c.rotate(fl ? Math.sin(T * 1.2 + x) * 0.3 : 0.1);
    c.fillStyle = I.foam; this.spikes(c, n, 15.5, 8.5); c.fill(); c.fillStyle = '#c21f3a'; this.spikes(c, n, 13, 7.4); c.fill();
    c.fillStyle = I.ink; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
    c.fillStyle = I.foam; c.beginPath(); c.arc(-2.3, -1, 1.5, 0, TAU); c.arc(2.3, -1, 1.5, 0, TAU); c.fill();
    c.restore();
  }
  spikes(c, n, a, b) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a, t = i * TAU / n / 2; c.lineTo(Math.cos(t) * r, Math.sin(t) * r); } c.closePath(); }

  drawBuoys(c, sim, Y) {
    (this.level.buoys || []).forEach((x, i) => {
      const lit = sim.cp >= i, gy = sim.z[sim.cell(x)], e = Math.max(gy + 6, sim.surf(x)), I = this.I;
      c.strokeStyle = I.ink; c.lineWidth = 1.6; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(x, Y(gy)); c.lineTo(x, Y(e)); c.stroke(); c.setLineDash([]);
      c.save(); c.translate(x, Y(e)); c.rotate(Math.sin(this.time * 1.5 + x) * 0.08);
      c.fillStyle = I.foam; c.beginPath(); c.moveTo(-11, 5); c.lineTo(-7, -24); c.lineTo(7, -24); c.lineTo(11, 5); c.fill();
      c.fillStyle = I.ink; c.beginPath(); c.moveTo(-9, 3); c.lineTo(-7.6, -7); c.lineTo(7.6, -7); c.lineTo(9, 3); c.fill();
      if (lit) { c.fillStyle = LAMP; c.globalAlpha = 0.35; c.beginPath(); c.arc(0, -29, 15 + Math.sin(this.time * 4) * 1.5, 0, TAU); c.fill(); c.globalAlpha = 1; }
      c.fillStyle = I.ink; c.beginPath(); c.arc(0, -29, 7.5, 0, TAU); c.fill(); c.fillStyle = lit ? LAMP : I.sea2; c.beginPath(); c.arc(0, -29, 5, 0, TAU); c.fill();
      c.restore();
    });
  }

  goalTower(c, sim, Y, dt) {
    const I = this.I, g = this.level.goal, x = g[0], base = Y(lineAt(groundOf(this.level), x)), dock = Y(g[1]), top = Math.min(dock - 96, base - 100);
    const won = sim.state === 'won'; if (this.beam > 0) this.beam = Math.min(1, this.beam + dt * 1.6);
    if (won || this.beam) {
      const f = this.beam; c.fillStyle = LAMP; c.globalAlpha = 0.5 * f;
      for (const s of [-1, 1]) { const a = Math.sin(this.time * 0.7) * 0.25; c.beginPath(); c.moveTo(x, top + 4); c.lineTo(x + s * 420, top - 60 + a * 220); c.lineTo(x + s * 420, top + 70 + a * 220); c.fill(); }
      c.globalAlpha = 1;
    }
    c.fillStyle = I.foam; c.beginPath(); c.moveTo(x - 16, base + 5); c.lineTo(x - 11, top + 10); c.lineTo(x + 11, top + 10); c.lineTo(x + 16, base + 5); c.fill();
    c.fillStyle = HULL; const hgt = base - top - 10;
    for (let i = 0; i < 3; i++) { const a = (i * 2 + 0.6) / 6.2, b = a + 1 / 6.2, wa = 11 + 5 * a, wb = 11 + 5 * b, y0 = top + 10 + hgt * a, y1 = top + 10 + hgt * b; c.beginPath(); c.moveTo(x - wa, y0); c.lineTo(x + wa, y0); c.lineTo(x + wb, y1); c.lineTo(x - wb, y1); c.fill(); }
    c.fillStyle = I.ink; c.fillRect(x - 15, top + 7, 30, 5); c.fillRect(x - 9, top - 7, 18, 14); c.beginPath(); c.moveTo(x - 13, top - 6); c.lineTo(x, top - 19); c.lineTo(x + 13, top - 6); c.fill();
    c.fillStyle = won ? LAMP : I.sea2; c.fillRect(x - 6, top - 5, 12, 11);
    if (!won) {                                                 // where to moor
      const f = (this.time * 0.8) % 1; c.strokeStyle = LAMP; c.lineWidth = 2.6; c.globalAlpha = 1 - f; c.beginPath(); c.ellipse(x, dock - 6, 14 + 20 * f, 8 + 12 * f, 0, 0, TAU); c.stroke(); c.globalAlpha = 1;
      c.setLineDash([5, 5]); c.lineWidth = 2; c.beginPath(); c.ellipse(x, dock - 6, 19, 12, 0, 0, TAU); c.stroke(); c.setLineDash([]);
    }
  }

  boat(c, x, y, a, vx, scale = 1) {
    const T = this.time, I = this.I; c.save(); c.translate(x, y); c.rotate(a); c.scale(scale, scale);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = LAMP; c.globalAlpha = 0.28; c.beginPath(); c.arc(9, -21, 14 + Math.sin(T * 5) * 1.2, 0, TAU); c.fill(); c.globalAlpha = 1;
    const hull = () => { c.beginPath(); c.moveTo(-17, -11); c.quadraticCurveTo(-13, 1, -5, 1); c.lineTo(7, 1); c.quadraticCurveTo(15, 0, 19, -13); c.lineTo(10, -8.5); c.lineTo(-10, -8.5); c.closePath(); };
    // keeper in a pointed hood
    const keeper = () => { c.beginPath(); c.moveTo(-10, -8); c.lineTo(-6, -20); c.quadraticCurveTo(-4, -28, -9 - vx * 0.012, -31); c.quadraticCurveTo(3, -29, 2, -17); c.lineTo(4, -8); c.closePath(); };
    c.strokeStyle = '#fff5df'; c.lineWidth = 5; hull(); c.stroke(); keeper(); c.stroke(); c.lineWidth = 4.6; c.beginPath(); c.moveTo(9, -9); c.lineTo(9, -25); c.stroke();
    c.fillStyle = '#1a2a3a'; keeper(); c.fill(); c.fillStyle = '#ffd9b0'; c.beginPath(); c.arc(-1, -19.5, 3.4, 0, TAU); c.fill();
    c.fillStyle = '#1a2a3a'; c.beginPath(); c.arc(0.4, -19.8, 0.9, 0, TAU); c.fill();
    c.strokeStyle = '#1a2a3a'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(9, -9); c.lineTo(9, -26); c.stroke();
    c.fillStyle = '#1a2a3a'; c.fillRect(5.4, -26, 7.2, 9.5); c.fillStyle = LAMP; c.fillRect(6.9, -24.4, 4.2, 6.4);
    c.fillStyle = HULL; hull(); c.fill(); c.strokeStyle = '#fff5df'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-13, -4.6); c.quadraticCurveTo(0, -3.6, 14, -5); c.stroke();
    c.restore();
  }

  // the line between the moon and the sea: the one thing the player must see
  tether(c, sim, Y, x, y, strain, ice) {
    const I = this.I, T = this.time, want = Y(sim.moon.y - GAP), sea = Y(sim.surf(sim.moon.x)), end = ice ? want : sea;
    c.fillStyle = I.moon; c.globalAlpha = ice ? 0.1 : 0.2; c.beginPath(); c.moveTo(x - 17, y); c.lineTo(x + 17, y); c.lineTo(x + 40, end + 4); c.lineTo(x - 40, end + 4); c.fill();
    c.globalAlpha = ice ? 0.35 : 0.9; c.strokeStyle = I.moon; c.lineWidth = 2.4; c.lineCap = 'round'; c.setLineDash([1, 8]); c.lineDashOffset = T * 30;
    for (const d of [-1, 0, 1]) { c.beginPath(); c.moveTo(x + d * 14, y + 34 - Math.abs(d) * 5); c.lineTo(x + d * 32, end - 5); c.stroke(); }
    if (strain) {                                             // not enough water: show how high it is trying to reach
      c.globalAlpha = 0.9 * strain; c.strokeStyle = I.accent; c.lineWidth = 2.6; c.setLineDash([6, 6]); c.lineDashOffset = 0; c.beginPath(); c.moveTo(x - 40, want); c.lineTo(x + 40, want); c.stroke();
    }
    c.setLineDash([]); c.globalAlpha = 1;
  }

  moon(c, x, y, sim, Y, dt, o, p = 0, strain = 0) {
    const I = this.I, r = 31, T = this.time, b = sim.boat;
    const ice = sim.ice > 0;
    c.save(); c.translate(x, y);
    c.fillStyle = I.ink; c.beginPath(); c.arc(1.5, 2, r + 2.4, 0, TAU); c.fill();
    c.fillStyle = ice ? '#dff0f4' : I.moon; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
    c.fillStyle = I.moonInk; c.globalAlpha = 0.55; c.beginPath(); c.arc(0, 0, r + 1, -1.25, 1.95); c.arc(-15, -5, r + 3, 1.42, -0.72, true); c.fill();   // the unlit limb
    c.globalAlpha = 0.9; c.beginPath();
    for (let i = 0; i < 9; i++) this.gouge(c, 17 + i * 1.9 - (i % 2) * 2, 26 - i * 4.4, 17 - i, -0.85, 1.7);
    for (const [cx, cy, cr] of [[-17, 15, 5], [-6, 23, 3], [-21, -12, 4], [3, -23, 4.6], [-9, -19, 2.2], [17, 17, 3.4]]) { c.moveTo(cx + cr, cy); c.arc(cx, cy, cr, 0, TAU); c.moveTo(cx + cr * 0.6, cy + 1); }
    c.fill(); c.globalAlpha = 1; c.restore();
    // a sleepy face that watches the boat
    const dx = b.x - x, dy = Y(b.y + 12) - y, d = Math.hypot(dx, dy) || 1, ex = dx / d * 2.6, ey = dy / d * 2.4;
    this.blink -= dt; if (this.blink < -0.13) this.blink = 2 + Math.random() * 4;
    const lost = sim.state === 'lost', won = sim.state === 'won', shut = this.blink < 0 || lost, lid = 0.34 - p * 0.24;
    c.strokeStyle = I.ink; c.fillStyle = I.ink; c.lineWidth = 2; c.lineCap = 'round';
    for (const s of [-1, 1]) {
      const qx = s * 9 + ex * 0.8, qy = -3 + ey * 0.6;
      if (won) { c.beginPath(); c.arc(qx, qy + 2, 4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
      else if (shut) { c.beginPath(); c.moveTo(qx - 4, qy + (lost ? s * 1.5 : 0)); c.lineTo(qx + 4, qy - (lost ? s * 1.5 : 0)); c.stroke(); }
      else { c.beginPath(); c.arc(qx + ex * 0.5, qy + ey * 0.4, 3.4, 0, TAU); c.fill(); c.fillStyle = ice ? '#dff0f4' : I.moon; c.fillRect(qx - 6, qy - 6 + 0, 12, 6 * lid + 2.2); c.fillStyle = I.ink; c.beginPath(); c.moveTo(qx - 4.6, qy - 3.4 + 5 * lid); c.lineTo(qx + 4.6, qy - 3.4 + 5 * lid); c.stroke(); }
    }
    c.beginPath(); c.moveTo(0.5 + ex, 0 + ey); c.quadraticCurveTo(4 + ex, 5 + ey, 0 + ex, 5.5 + ey); c.stroke();
    c.beginPath(); if (won) c.arc(ex, 9 + ey, 5, 0.1 * Math.PI, 0.9 * Math.PI); else if (lost) c.arc(ex, 15 + ey, 4, 1.15 * Math.PI, 1.85 * Math.PI); else if (strain > 0.3) c.ellipse(ex, 12 + ey, 2.4, 2.9, 0, 0, TAU); else c.arc(ex, 8 + ey, 5, 0.25 * Math.PI, 0.75 * Math.PI); c.stroke();
    if (this.level.frost) { c.strokeStyle = I.ink; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, r + 8, 0, TAU); c.stroke(); c.strokeStyle = '#dff0f4'; c.lineWidth = ice ? 4 : 2; c.setLineDash(ice ? [] : [3, 7]); c.beginPath(); c.arc(0, 0, r + 8, 0, TAU); c.stroke(); c.setLineDash([]); }
    c.restore();
  }

  wanderer(c, x, y) {
    const I = this.I, r = 24; c.fillStyle = I.foam; c.beginPath(); c.arc(x, y, r + 2.4, 0, TAU); c.fill(); c.fillStyle = I.accent; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = I.ink; c.beginPath(); for (const [a, b, q] of [[-9, 8, 4.5], [8, -9, 3.5], [10, 9, 2.4], [-8, -10, 2.2]]) { c.moveTo(x + a + q, y + b); c.arc(x + a, y + b, q, 0, TAU); } c.fill();
    c.strokeStyle = I.ink; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 7, y - 2); c.lineTo(x - 2, y); c.moveTo(x + 7, y - 2); c.lineTo(x + 2, y); c.stroke();
  }

  drawGhost(c, g, Y) {                                          // hint: the moon dreaming the way
    const x = g.x, y = Y(g.y); c.globalAlpha = 0.85; c.setLineDash([4, 5]); c.lineWidth = 3; c.strokeStyle = this.I.foam; c.lineCap = 'butt';
    if (g.trail && g.trail.length > 1) { c.globalAlpha = 0.45; c.beginPath(); g.trail.forEach((q, i) => i ? c.lineTo(q[0], Y(q[1])) : c.moveTo(q[0], Y(q[1]))); c.stroke(); c.globalAlpha = 0.9; }
    c.beginPath(); c.arc(x, y, 31, 0, TAU); c.stroke(); c.setLineDash([]);
    c.globalAlpha = 0.22; c.fillStyle = this.I.foam; c.beginPath(); c.arc(x, y, 31, 0, TAU); c.fill(); c.globalAlpha = 1;
    if (g.tap > 0) { c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 36 + 26 * (1 - g.tap), 0, TAU); c.stroke(); }
  }
}
