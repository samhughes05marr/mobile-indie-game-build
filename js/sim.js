// Low Moon — the simulated sea. No drawing, no DOM: the game and the solver both run this file.
// Units: world is y-UP, 390 units wide on screen. One step = 1/60 s.

export const DX = 6;
export const DT = 1 / 60;
export const VIEW_W = 390;
export const MOON_LOW = 372, MOON_HIGH = 560;       // moon altitude range
export const PULL = 135;                             // how high a fully lowered moon can lift the sea
export const SWELL_W = 82;                           // half-width of the swell
const G_WATER = 1500, SUB = 3;                    // quick sea: a swell stands up in about a fifth of a second
const G = 620;                                       // gravity for things that float
const SURF = 740;                                    // how eagerly a slope pushes a hull
export const FREEZE_T = 4, FREEZE_COOL = 1.0;
export const LAVA_COOL = 0.45;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function lineAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const a = pts[i - 1], b = pts[i];
      return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
  }
  return pts[pts.length - 1][1];
}

// long flat runs get a gentle natural wobble, so level data can stay simple
export function groundOf(level) {
  if (level._ground) return level._ground;
  const out = [], g = level.ground, calm = x => (level.lava || []).some(l => x > l.x[0] - 20 && x < l.x[1] + 20) || (level.gates || []).some(q => Math.abs(q.x - x) < 16);
  for (let i = 0; i < g.length; i++) {
    out.push(g[i]);
    const a = g[i], b = g[i + 1]; if (!b) break;
    const w = b[0] - a[0], sl = Math.abs(b[1] - a[1]) / (w || 1);
    if (w < 50 || sl > 0.15) continue;
    const n = Math.round(w / 14);
    for (let j = 1; j < n; j++) {
      const f = j / n, x = a[0] + w * f, fade = Math.min(1, f * 5, (1 - f) * 5);
      const k = calm(x) ? 0 : fade * (Math.sin(x * 0.037 + (level.id || "0-0").charCodeAt(2)) * 3.6 + Math.sin(x * 0.101) * 2.2);
      out.push([x, a[1] + (b[1] - a[1]) * f + k]);
    }
  }
  Object.defineProperty(level, '_ground', { value: out, enumerable: false });
  return out;
}

// flat-topped swell: you can balance on the crest, or be pushed off its shoulder
export function swell(d) {
  const q = (d / SWELL_W) * (d / SWELL_W);
  return 1 / (1 + q * q);
}
export function pullOf(my) {
  const t = clamp((MOON_HIGH - my) / (MOON_HIGH - MOON_LOW), 0, 1);
  return t * (0.55 + 0.45 * t);
}

export class Sim {
  constructor(level) {
    this.L = level;
    const w = this.w = level.w || VIEW_W;
    const n = this.n = Math.ceil(w / DX);
    this.z = new Float64Array(n);       // ground (moves: gates, cooled lava)
    this.base = new Float64Array(n);    // ground as authored
    this.h = new Float64Array(n);       // water depth
    this.u = new Float64Array(n + 1);   // water speed on cell faces
    this.phi = new Float64Array(n);     // moon potential
    this.heat = new Float64Array(n);    // >0: molten
    this.lavaT = new Float64Array(n);   // time since cooled
    this.eta0 = new Float64Array(n);    // previous surface
    this.fr = new Float64Array(n + 1);
    const gr = groundOf(level);
    for (let i = 0; i < n; i++) this.base[i] = lineAt(gr, (i + 0.5) * DX);
    this.lava = (level.lava || []);
    this.lavaIdx = new Int16Array(n).fill(-1);
    this.lava.forEach((l, k) => {
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * DX;
        if (x > l.x[0] && x < l.x[1]) { this.lavaIdx[i] = k; this.heat[i] = 1; }
      }
    });
    this.gates = (level.gates || []).map(g => ({ o: g.open0 ? 1 : 0, d: g }));
    this.bells = (level.bells || []).map(b => ({ on: 0, d: b }));
    this.arches = level.arches || [];
    this.open = level.open || '';
    this.z.set(this.base);
    this.applyGates();
    // water: sea level everywhere below it, unless a pool overrides a stretch
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * DX;
      let s = level.sea;
      for (const p of level.pools || []) if (x >= p[0] && x <= p[1]) s = p[2];
      this.h[i] = Math.max(0, s - this.z[i]);
      this.eta0[i] = this.z[i] + this.h[i];
    }
    this.boat = { x: level.boat[0], y: 0, vx: 0, vy: 0, a: 0, wet: 0, air: 0 };
    this.boat.y = level.boat[1] != null ? level.boat[1] : this.surf(level.boat[0]) - 4;
    this.urch = (level.urchins || []).map(o => ({ x: o[0], y: o[1], vx: 0, vy: 0, a: 0, wet: 0, air: 0, fl: o[2] === 'float' }));
    this.moon = { x: 0, y: MOON_HIGH };
    this.cam = clamp(this.boat.x - VIEW_W * 0.45, 0, w - VIEW_W);
    this.mx = this.tx = (level.moon ? level.moon[0] : VIEW_W / 2);
    this.moon.y = this.ty = MOON_HIGH;
    this.moon.x = this.cam + this.mx;
    this.stars = (level.stars || []).map(() => 0);
    this.t = 0; this.ice = 0; this.cool = 0;
    this.state = 'play';                 // play | won | lost
    this.cause = '';
    this.cp = -1; this.asked = -9;
    this.ev = [];                        // events for sound and particles
    this.quiet = false;
    this.moon2 = level.moon2 ? { x: 0, y: 0, p: 0 } : null;
    this.stepMoon2();
  }

  // --- save / restore (checkpoints, resume, solver) ---
  save() {
    const b = this.boat;
    return {
      z: this.z.slice(), h: this.h.slice(), u: this.u.slice(), e: this.eta0.slice(),
      heat: this.lava.length ? this.heat.slice() : null, lt: this.lava.length ? this.lavaT.slice() : null,
      b: { ...b }, ur: this.urch.map(o => ({ ...o })), g: this.gates.map(g => g.o), bl: this.bells.map(b => b.on),
      m: [this.moon.x, this.moon.y, this.mx, this.tx, this.ty, this.cam], st: this.stars.slice(),
      t: this.t, ice: this.ice, cool: this.cool, cp: this.cp, s: this.state,
    };
  }
  load(o) {
    this.z.set(o.z); this.h.set(o.h); this.u.set(o.u); this.eta0.set(o.e);
    if (o.heat) { this.heat.set(o.heat); this.lavaT.set(o.lt); }
    Object.assign(this.boat, o.b);
    for (let i = 0; i < this.urch.length; i++) Object.assign(this.urch[i], o.ur[i]);
    for (let i = 0; i < this.gates.length; i++) this.gates[i].o = o.g[i];
    for (let i = 0; i < this.bells.length; i++) this.bells[i].on = o.bl[i];
    [this.moon.x, this.moon.y, this.mx, this.tx, this.ty, this.cam] = o.m;
    for (let i = 0; i < this.stars.length; i++) this.stars[i] = o.st[i];
    this.t = o.t; this.ice = o.ice; this.cool = o.cool; this.cp = o.cp; this.state = o.s;
    this.ev.length = 0;
    this.stepMoon2();
  }

  emit(type, x, y, v) { if (!this.quiet) this.ev.push({ type, x, y, v }); }

  // --- queries ---
  cell(x) { return clamp((x / DX) | 0, 0, this.n - 1); }
  lerp(arr, x) {
    const f = clamp(x / DX - 0.5, 0, this.n - 1.001), i = f | 0, k = f - i;
    return arr[i] * (1 - k) + arr[i + 1] * k;
  }
  // surface height; a dry neighbour never drags the surface down
  surf(x) {
    const f = clamp(x / DX - 0.5, 0, this.n - 1.001), i = f | 0, k = f - i;
    const a = this.z[i] + this.h[i], b = this.z[i + 1] + this.h[i + 1];
    if (this.h[i] < 0.6 && b < a) return b; if (this.h[i + 1] < 0.6 && a < b) return a;
    return a * (1 - k) + b * k;
  }
  depth(x) { return this.h[this.cell(x)]; }
  // ground height the hull rests on; steep walls are handled separately
  ground(x) { return this.lerp(this.z, x); }

  applyGates() {
    for (const g of this.gates) {
      const i0 = this.cell(g.d.x - (g.d.w || 12) / 2), i1 = this.cell(g.d.x + (g.d.w || 12) / 2 - 0.01);
      for (let i = i0; i <= i1; i++) this.z[i] = this.base[i] + (g.d.top - this.base[i]) * (1 - g.o);
    }
  }

  setMoon(tx, ty) { this.tx = clamp(tx, 6, VIEW_W - 6); this.ty = clamp(ty, MOON_LOW, MOON_HIGH); }
  canFreeze() { return !!this.L.frost && this.ice <= 0 && this.cool <= 0 && this.state === 'play'; }
  freeze() {
    if (!this.L.frost || this.state !== 'play') return false;
    if (this.ice > 0) { this.thaw(); return true; }        // tap again to let go early
    if (this.cool > 0) return false;
    this.ice = FREEZE_T; this.u.fill(0); this.emit('freeze', this.boat.x, this.boat.y);
    return true;
  }
  thaw() { this.ice = 0; this.cool = FREEZE_COOL; this.emit('thaw', this.boat.x, this.boat.y); }

  stepMoon2() {
    const m = this.moon2; if (!m) return;
    const d = this.L.moon2;                               // {x:[a,b], period, phase, pull}
    const s = Math.sin((this.t / d.period + (d.phase || 0)) * Math.PI * 2);
    const c = Math.cos((this.t / d.period + (d.phase || 0)) * Math.PI * 2);
    m.x = (d.x[0] + d.x[1]) / 2 + s * (d.x[1] - d.x[0]) / 2;
    m.y = 500 + 26 * c; m.p = d.pull;
  }

  step() {                                               // the sea keeps moving after a win or a wreck
    const { n, z, h, u, phi, eta0, fr } = this;
    this.t += DT;
    // moon eases to the finger, with a top speed so it always reads as heavy
    let dx = (this.tx - this.mx) * 0.34, dy = (this.ty - this.moon.y) * 0.34;
    const sp = Math.sqrt(dx * dx + dy * dy), cap = 20;
    if (sp > cap) { dx *= cap / sp; dy *= cap / sp; }
    this.mx += dx; this.moon.y += dy;
    // camera follows the boat; the moon travels with the view, as moons do
    const want = clamp(this.boat.x - VIEW_W * 0.45, 0, this.w - VIEW_W);
    this.cam += (want - this.cam) * 0.07;
    this.moon.x = this.cam + this.mx;
    this.stepMoon2();

    if (this.cool > 0) this.cool -= DT;
    if (this.ice > 0) { this.ice -= DT; if (this.ice <= 0) this.thaw(); }
    const frozen = this.ice > 0;

    if (!frozen) {
      for (let i = 0; i < n; i++) eta0[i] = z[i] + h[i];
      const A = PULL * pullOf(this.moon.y), mx = this.moon.x;
      for (let i = 0; i < n; i++) phi[i] = A * swell((i + 0.5) * DX - mx);
      if (this.moon2) {
        const B = PULL * this.moon2.p, m2 = this.moon2.x;
        for (let i = 0; i < n; i++) phi[i] += B * swell((i + 0.5) * DX - m2);
      }
      const dt = DT / SUB, k = G_WATER * dt / DX, damp = 1 - 3.2 * dt;
      for (let s = 0; s < SUB; s++) {
        // speeds on faces
        for (let i = 1; i < n; i++) {
          const el = z[i - 1] + h[i - 1], er = z[i] + h[i];
          const zmax = z[i - 1] > z[i] ? z[i - 1] : z[i];
          const top = el > er ? el : er;
          if (top - zmax <= 0.05) { u[i] = 0; fr[i] = 0; continue; }
          let v = (u[i] - k * ((er - phi[i]) - (el - phi[i - 1]))) * damp;
          v = v > 420 ? 420 : v < -420 ? -420 : v;
          // water may only leave a wet cell, and only the part standing above the sill
          let d = v > 0 ? el - zmax : er - zmax;
          const src = v > 0 ? h[i - 1] : h[i];
          if (d > src) d = src;
          if (d <= 0) { v = 0; d = 0; }
          u[i] = v; fr[i] = v * d;
        }
        // never take more than a cell holds
        for (let i = 1; i < n; i++) if (fr[i] !== 0) {      // a little stickiness keeps steep faces smooth
          const m = (u[i - 1] + u[i + 1]) * 0.5; u[i] += (m - u[i]) * 0.16;
        }
        const q = dt / DX;
        for (let i = 0; i < n; i++) {
          const out = (fr[i + 1] > 0 ? fr[i + 1] : 0) - (fr[i] < 0 ? fr[i] : 0);
          const vol = out * q;
          if (vol > h[i] && vol > 0) {
            const f = h[i] / vol;
            if (fr[i + 1] > 0) fr[i + 1] *= f;
            if (fr[i] < 0) fr[i] *= f;
          }
        }
        for (let i = 0; i < n; i++) { h[i] += (fr[i] - fr[i + 1]) * q; if (h[i] < 0) h[i] = 0; }
        if (this.open.includes('L')) h[0] = Math.max(0, this.L.sea + phi[0] - z[0]);
        if (this.open.includes('R')) h[n - 1] = Math.max(0, this.L.sea + phi[n - 1] - z[n - 1]);
      }
      // leaks: cracks that slowly pass water from one place to another
      for (const lk of this.L.leaks || []) {
        const a0 = this.cell(lk.x), a1 = this.cell(lk.x + (lk.w || 0)), b = this.cell(lk.to);
        for (let a = a0; a <= a1; a++) { const q = Math.min(h[a], lk.rate * DT); h[a] -= q; h[b] += q; }
      }
      this.stepLava();
    }

    // bells and gates
    for (const b of this.bells) {
      const up = this.surf(b.d.x) >= b.d.y && this.depth(b.d.x) > 1;
      if (up && !b.on) { b.on = 1; this.emit('bell', b.d.x, b.d.y, 1); }
      else if (!up && b.on && !b.d.latch) { b.on = 0; this.emit('bell', b.d.x, b.d.y, 0); }
    }
    for (const g of this.gates) {
      const on = this.bells[g.d.bell].on;
      let tgt = on ? 1 : 0; if (g.d.invert) tgt = 1 - tgt;
      if (g.o !== tgt) {
        const was = g.o;
        g.o = clamp(g.o + (tgt > g.o ? 1 : -1) * DT * (tgt > g.o ? 2 : 3), 0, 1);
        if ((was === 0 || was === 1)) this.emit('gate', g.d.x, g.d.top, tgt);
        this.gatesMoving = true;
      }
    }
    if (this.gates.length) this.applyGates();

    for (const o of this.urch) if (o.fl) this.body(o, frozen, 9, 18, 0.8);
    if (this.state === 'won') { const b = this.boat; b.vx = (this.L.goal[0] - b.x) * 2; }
    if (this.state !== 'lost') this.body(this.boat, frozen, 12, 30, 1);
    if (this.state === 'play') this.rules();
  }

  stepLava() {
    if (!this.lava.length) return;
    const { n, z, h, heat, lavaT, lavaIdx } = this;
    for (let i = 0; i < n; i++) {
      const k = lavaIdx[i]; if (k < 0) continue;
      const d = this.lava[k];
      if (heat[i] > 0) {
        if (h[i] > 1.5) {
          heat[i] -= DT / LAVA_COOL;
          h[i] -= Math.min(h[i], (d.boil || 10) * DT);
          if (this.t * 60 % 6 < 1) this.emit('steam', (i + 0.5) * DX, z[i] + h[i]);
          if (heat[i] <= 0) {
            heat[i] = 0; lavaT[i] = 0;
            this.emit('stone', (i + 0.5) * DX, z[i]);
          }
        } else heat[i] = Math.min(1, heat[i] + DT * 0.4);
      } else if (d.remelt) {
        lavaT[i] = h[i] > 1.5 ? 0 : lavaT[i] + DT;
        if (lavaT[i] > d.remelt) { heat[i] = 0.25; }
      }
      if (d.swell) {                                       // cooled lava puffs up into a new bar
        const goal = this.base[i] + (heat[i] <= 0 ? d.swell : 0);
        const dz = clamp(goal - z[i], -40 * DT, 40 * DT); z[i] += dz;
      }
    }
  }

  // one floating body: boats and drifting urchins obey the same sea
  body(b, frozen, half, tall, mass) {
    const n = this.n;
    const e = this.surf(b.x), eL = this.surf(b.x - 9), eR = this.surf(b.x + 9);
    let slope = clamp((eR - eL) / 18, -1.6, 1.6);
    const gnd = this.ground(b.x);
    const draft = 4;
    const inWater = this.depth(b.x) > 2 && b.y < e - 0.5;
    let grounded = false;
    b.vy -= G * DT;
    if (frozen && this.depth(b.x) > 2) {
      // ice: a frictionless slide on whatever shape the sea had
      const top = e - draft;
      if (b.y <= top + 0.5) {
        const nx = -slope / Math.sqrt(1 + slope * slope);
        const want = b.vx * slope;
        if (b.vy < want) b.vy = want;
        b.vx += G * nx * 0.78 * DT; b.vx *= 1 - 0.05 * DT;
        if (b.y < top) b.y = Math.min(top, b.y + 260 * DT);
        grounded = true; b.wet = 1; b.ice = 1;
      }
    } else {
      b.ice = 0;
      if (inWater) {
        const i = this.cell(b.x);
        const deta = (e - this.lerp(this.eta0, b.x)) / DT;
        const sub = clamp((e - b.y) / draft, 0, 4.2);
        b.vy += G * sub * DT;
        const vs = clamp(deta, -260, 150) + b.vx * slope;
        b.vy += (vs - b.vy) * Math.min(1, 9 * DT);
        const uw = (this.u[i] + this.u[Math.min(n, i + 1)]) / 2;
        // mostly the real slope, partly the moon's own pull, so the hull answers the thumb at once
        const lift = clamp((this.lerp(this.phi, b.x + 9) - this.lerp(this.phi, b.x - 9)) / 18, -1.6, 1.6);
        const push = slope * 0.65 + lift * 0.45;
        b.vx += -SURF * push / (1 + push * push) * DT;
        b.vx += (uw * 0.12 - b.vx) * 1.25 * DT;
        if (b.wet === 0 && b.air > 0.12) this.emit('splash', b.x, e, Math.abs(b.vy) + b.air * 100);
        b.wet = 1;
      } else b.wet = 0;
    }
    // ground contact
    if (b.y <= gnd + 0.5) {
      const gs = clamp((this.ground(b.x + 7) - this.ground(b.x - 7)) / 14, -2, 2);
      if (b.y < gnd) b.y = Math.min(gnd, b.y + 420 * DT);
      if (b.vy < 0) { if (b.vy < -170 && !grounded) this.emit('thud', b.x, b.y, -b.vy); b.vy = 0; }
      if (!grounded) {
        if (Math.abs(gs) > 0.25) b.vx += -G * 0.55 * gs / (1 + gs * gs) * DT;
        b.vx *= 1 - (inWater ? 1.2 : 3.2) * DT;
      }
      grounded = true;
    }
    b.air = grounded || inWater ? 0 : b.air + DT;
    b.vx = clamp(b.vx, -330, 330); b.vy = clamp(b.vy, -520, 520);
    // sideways, stopping at walls steeper than the hull can ride over
    let nx = b.x + b.vx * DT; const ny = b.y + b.vy * DT;
    const dir = b.vx > 0 ? 1 : -1;
    const nose = this.z[this.cell(nx + dir * half)];
    if (nose > ny + 9) {
      if (Math.abs(b.vx) > 90) this.emit('bump', b.x + dir * half, b.y + 6, Math.abs(b.vx));
      b.vx *= -0.22; nx = b.x;
      // ease out if a rising gate or a wall overlaps the hull
      if (this.z[this.cell(b.x + dir * (half - 5))] > ny + 9) nx -= dir * 0.8;
    }
    // stone arches
    b.pin = 0;
    for (const a of this.arches) {
      const [x0, x1, y0, y1] = a;
      if (nx + half <= x0 || nx - half >= x1 || ny + tall <= y0 || ny >= y1) continue;
      const pl = nx + half - x0, pr = x1 - (nx - half), pb = ny + tall - y0, pt = y1 - ny;
      const m = Math.min(pl, pr, pb, pt);
      if (m === pt && b.vy <= 60) { b.y = y1; b.vy = 0; this._ny = y1; b.vx *= 1 - 1.5 * DT; b.pin = 2; }
      else if (m === pb) { b.pin = 1; if (b.vy > 0) b.vy = 0; this._ny = Math.max(gnd, y0 - tall); b.vx *= 1 - 5 * DT; }
      else if (m === pl) { if (b.vx > 90) this.emit('bump', x0, b.y + 12, b.vx); nx = x0 - half; if (b.vx > 0) b.vx *= -0.22; }
      else if (m === pr) { if (b.vx < -90) this.emit('bump', x1, b.y + 12, -b.vx); nx = x1 + half; if (b.vx < 0) b.vx *= -0.22; }
    }
    b.y = b.pin ? this._ny : ny;
    b.x = clamp(nx, half + 1, this.w - half - 1);
    if (b.x !== nx) b.vx *= -0.2;
    const ta = grounded && !inWater && !frozen
      ? Math.atan(clamp((this.ground(b.x + 7) - this.ground(b.x - 7)) / 14, -0.7, 0.7))
      : b.air > 0.05 ? clamp(b.vy / 500, -0.5, 0.5) * dir : Math.atan(slope) * 0.8;
    b.a += (ta - b.a) * 0.2;
  }

  rules() {
    const b = this.boat, cx = b.x, cy = b.y + 11;
    const st = this.L.stars || [];
    for (let i = 0; i < st.length; i++) {
      if (this.stars[i]) continue;
      const dx = st[i][0] - cx, dy = st[i][1] - cy;
      if (dx * dx + dy * dy < 24 * 24) { this.stars[i] = 1; this.emit('star', st[i][0], st[i][1], i); }
    }
    for (const o of this.urch) {
      const dx = o.x - cx, dy = (o.fl ? o.y + 9 : o.y) - cy;
      if (dx * dx + dy * dy < 19 * 19) return this.lose('urchin');
    }
    if (this.lava.length && b.y < this.ground(b.x) + 2.5) {
      const i = this.cell(b.x); if (this.heat[i] > 0.35) return this.lose('lava');
    }
    const cps = this.L.buoys || [];
    for (let i = this.cp + 1; i < cps.length; i++) {
      if (Math.abs(b.x - cps[i]) < 14) { this.cp = i; this.emit('buoy', cps[i], b.y, i); break; }
    }
    const g = this.L.goal;
    if (Math.abs(b.x - g[0]) < 16 && Math.abs(b.y - g[1]) < 36) {
      if (this.starCount() >= (this.L.need ?? 1)) { this.state = 'won'; this.emit('won', g[0], g[1]); }
      else if (!(this.t - this.asked < 1.5)) { this.asked = this.t; this.emit('need', g[0], g[1]); }   // a lamp needs a star to burn
    }
  }
  lose(why) { this.state = 'lost'; this.cause = why; this.emit('lost', this.boat.x, this.boat.y, why); }

  starCount() { let c = 0; for (const s of this.stars) c += s; return c; }
}
