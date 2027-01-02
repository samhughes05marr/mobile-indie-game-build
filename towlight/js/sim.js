// Towlight physics. Pure and deterministic: the game, the level checker and the test players all run this same code.
// The world is 390 wide; y grows upstream. One rule: hold a lantern and the rope hauls you to it; let go and you glide.
export const DT = 1 / 60, W = 390, RANGE = 250, CLEAN = 78, R = 11;
const PULL = 560, DRAG = 0.5, VMAX = 375;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function bankAt(L, y) {                       // smooth river edges from a few hand-placed points
  const b = L.banks; if (y <= b[0][0]) return [b[0][1], b[0][2]];
  for (let i = 1; i < b.length; i++) if (y <= b[i][0]) {
    const p = b[i - 1], q = b[i], t = (y - p[0]) / (q[0] - p[0]), e = t * t * (3 - 2 * t); return [p[1] + (q[1] - p[1]) * e, p[2] + (q[2] - p[2]) * e];
  }
  const q = b[b.length - 1]; return [q[1], q[2]];
}
// the tide: -1 running out (against you), +1 running in (with you)
export const tideAt = (L, t) => L.tide ? Math.tanh(-Math.cos(2 * Math.PI * (t / L.tide)) * 3.2) : -1;
// a river is slow in wide pools and at its edges, fast in narrows and mid-stream
export function flowAt(L, x, y, t) {
  const [l, r] = bankAt(L, y), w = Math.max(40, r - l), u = clamp((x - l) / w * 2 - 1, -1, 1);
  let vx = 0, vy = tideAt(L, t) * clamp(L.flow * 290 / w, 0, 190) * (1.25 - u * u);
  for (const e of L.eddies || []) { const q = 1 - Math.hypot((x - e.x) / e.rx, (y - e.y) / e.ry); if (q > 0) { const k = Math.min(1, q * 3); vx += ((e.vx || 0) - vx) * k; vy += (e.vy - vy) * k; } }
  return [vx, vy];
}
export function lampsOf(L) {                          // fixed lanterns first, then the ones riding on wheels
  const a = L.lamps.map(l => ({ x: l[0], y: l[1], x0: l[0], y0: l[1], ...(l[2] || {}) }));
  (L.wheels || []).forEach((w, i) => { for (let k = 0; k < w.n; k++) a.push({ wheel: i, k, x: 0, y: 0 }); });
  a.push({ x: 195, y: L.len + 34, x0: 195, y0: L.len + 34, home: 1 }); return a;                // and one on the bridge, so the last stretch always has something to hold
}
export class Sim {
  constructor(L) {
    this.L = L; this.t = 0; this.boat = { x: L.start[0], y: L.start[1], vx: 0, vy: 0, a: Math.PI / 2 };
    this.lamps = lampsOf(L); this.lit = this.lamps.map(() => 0); this.gates = (L.gates || []).map(g => ({ ...g, open: 0, on: 0 }));
    this.hold = -1; this.haul = 0; this.chain = 0; this.best = 0; this.state = 'play'; this.ev = []; this.place();
  }
  place() {
    for (const l of this.lamps) {
      const px = l.x, py = l.y;
      if (l.wheel != null) { const w = this.L.wheels[l.wheel], a = (w.a0 || 0) + this.t / w.secs * 2 * Math.PI + l.k / w.n * 2 * Math.PI; l.x = w.x + Math.cos(a) * w.r; l.y = w.y + Math.sin(a) * w.r; }
      else if (l.to) { const k = 0.5 - 0.5 * Math.cos(2 * Math.PI * (this.t / l.secs + (l.ph || 0))); l.x = l.x0 + (l.to[0] - l.x0) * k; l.y = l.y0 + (l.to[1] - l.y0) * k; }
      l.vx = this.t ? (l.x - px) / DT : 0; l.vy = this.t ? (l.y - py) / DT : 0;
    }
  }
  reach(i) { const l = this.lamps[i], b = this.boat; return Math.hypot(l.x - b.x, l.y - b.y); }
  hook(i) {
    if (this.state !== 'play' || i < 0 || i === this.hold || this.reach(i) > RANGE) return false;
    this.hold = i; this.haul = 0; const first = !this.lit[i]; this.lit[i] = 1; this.ev.push({ type: 'hook', i, first }); return true;
  }
  release() {
    if (this.hold < 0) return; const b = this.boat, v = Math.hypot(b.vx, b.vy), d = this.reach(this.hold), clean = d < CLEAN && v > 170;
    if (clean) { const k = Math.min(1.14, VMAX / v); b.vx *= k; b.vy *= k; this.chain++; this.best = Math.max(this.best, this.chain); } else this.chain = 0;
    this.ev.push({ type: 'cast', clean, n: this.chain, i: this.hold }); this.hold = -1;
  }
  step() {
    if (this.state !== 'play') return; const L = this.L, b = this.boat; this.t += DT; this.place();
    const [fx, fy] = flowAt(L, b.x, b.y, this.t); let ax = (fx - b.vx) * DRAG, ay = (fy - b.vy) * DRAG;
    if (this.hold >= 0) {
      const l = this.lamps[this.hold], dx = l.x - b.x, dy = l.y - b.y, d = Math.hypot(dx, dy) || 1, p = PULL * Math.min(1, d / 62); this.haul += DT;
      if (d > RANGE * 1.3) { this.hold = -1; this.chain = 0; this.ev.push({ type: 'snap' }); }
      else {
        ax += dx / d * p; ay += dy / d * p; if (d < 60) { const k = 4.2 * (1 - d / 90); ax += (l.vx - b.vx) * k; ay += (l.vy - b.vy) * k; }
        // the rope also steadies sideways swing, so hauling in is predictable rather than an orbit
        const sx = -dy / d, sy = dx / d, s = (b.vx - l.vx) * sx + (b.vy - l.vy) * sy; ax -= sx * s * 2.1; ay -= sy * s * 2.1;
        if (l.winch != null) { const g = this.gates[l.winch]; if (!g.on && this.haul > 0.35) { g.on = 1; this.ev.push({ type: 'winch', g: l.winch }); } }
        if (d < 22 && this.chain) this.chain = 0;
      }
    }
    b.vx += ax * DT; b.vy += ay * DT; const v = Math.hypot(b.vx, b.vy); if (v > VMAX) { b.vx *= VMAX / v; b.vy *= VMAX / v; }
    b.x += b.vx * DT; b.y += b.vy * DT;
    for (const g of this.gates) {
      if (g.on) { g.open = Math.min(1, g.open + DT / 0.7); if (g.shut && (g.left = (g.left ?? g.shut) - DT) <= 0) { g.on = 0; g.left = undefined; this.ev.push({ type: 'shut' }); } }
      else g.open = Math.max(0, g.open - DT / 0.7);
      if (g.open < 0.6 && Math.abs(b.y - g.y) < R + 6) { const s = b.y - b.vy * DT < g.y ? -1 : 1; b.y = g.y + s * (R + 6); if (b.vy * s < 0) { this.bump(-b.vy * s); b.vy *= -0.3; } }
    }
    const [l, r] = bankAt(L, b.y), e = 2, [l2, r2] = bankAt(L, b.y + e);
    if (b.x < l + R) this.wall(l + R, 1, (l2 - l) / e); else if (b.x > r - R) this.wall(r - R, -1, (r2 - r) / e);
    for (const k of L.rocks || []) { const dx = b.x - k[0], dy = b.y - k[1], d = Math.hypot(dx, dy) || 1, m = k[2] + R; if (d < m) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; b.x = k[0] + nx * m; b.y = k[1] + ny * m; if (vn < 0) { b.vx -= 1.35 * vn * nx; b.vy -= 1.35 * vn * ny; this.bump(-vn); } } }
    for (const k of L.thorns || []) if (Math.hypot(b.x - k[0], b.y - k[1]) < k[2] + R - 5) return this.sink();
    for (const q of L.beds || []) { const ux = q[2] - q[0], uy = q[3] - q[1], k = clamp(((b.x - q[0]) * ux + (b.y - q[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); if (Math.hypot(b.x - q[0] - ux * k, b.y - q[1] - uy * k) < 12 + R - 4) return this.sink(); }
    if (b.y < 14) { b.y = 14; if (b.vy < 0) b.vy = 0; }
    if (b.y > L.len) { this.state = 'won'; this.hold = -1; this.lit[this.lit.length - 1] = 1; this.ev.push({ type: 'won' }); }
  }
  wall(x, s, slope) { const b = this.boat, m = Math.hypot(1, slope), nx = s / m, ny = -s * slope / m, vn = b.vx * nx + b.vy * ny; b.x = x; if (vn < 0) { b.vx -= 1.3 * vn * nx; b.vy -= 1.3 * vn * ny; this.bump(-vn); } }
  bump(v) { if (v > 40) { this.ev.push({ type: 'bump', v }); if (v > 130) this.chain = 0; } }
  sink() { this.state = 'lost'; this.hold = -1; this.ev.push({ type: 'lost' }); }
  // which lantern does a press mean? the one under the finger, or failing that the best one ahead
  pick(x, y) {
    let best = -1, bd = 72; this.lamps.forEach((l, i) => { const d = Math.hypot(l.x - x, l.y - y); if (d < bd) { bd = d; best = i; } }); if (best >= 0) return best;
    let bs = -1e9; this.lamps.forEach((l, i) => { if (this.reach(i) > RANGE || l.y < this.boat.y - 20) return; const s = l.y - Math.abs(l.x - x) * 0.6; if (s > bs) { bs = s; best = i; } }); return best;
  }
  clone() { const s = Object.create(Sim.prototype); Object.assign(s, this, { boat: { ...this.boat }, lamps: this.lamps.map(l => ({ ...l })), lit: this.lit.slice(), gates: this.gates.map(g => ({ ...g })), ev: [] }); return s; }
}
