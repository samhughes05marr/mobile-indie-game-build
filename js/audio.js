// All sound is synthesised: the sea, a slow generative score per landscape, and the effects.
const SCALES = {                         // semitones from root, root in Hz
  shallows: [146.83, [0, 2, 4, 7, 9]], undercroft: [123.47, [0, 2, 3, 7, 10]], stairs: [164.81, [0, 1, 4, 5, 7, 10]],
  white: [174.61, [0, 2, 4, 6, 7, 11]], embers: [110, [0, 3, 5, 6, 7, 10]], eclipse: [138.59, [0, 2, 3, 7, 8, 11]],
};
export class Sound {
  constructor(muted) { this.muted = muted; this.land = 'shallows'; this.next = 0; this.step = 0; }
  // must be called from a touch
  wake() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}     // respect the ring switch, don't stop podcasts
    const x = this.ctx = new AC();
    this.out = x.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
    const lim = x.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6;
    this.out.connect(lim); lim.connect(x.destination);
    // echo for the plucks
    this.echo = x.createDelay(1); this.echo.delayTime.value = 0.42; const fb = x.createGain(); fb.gain.value = 0.38; const lp = x.createBiquadFilter(); lp.frequency.value = 1700;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(this.out);
    // sea
    const n = x.sampleRate * 4, buf = x.createBuffer(1, n, x.sampleRate), d = buf.getChannelData(0); let b = 0;
    for (let i = 0; i < n; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 5; }
    for (let i = 0; i < 4000; i++) { const f = i / 4000; d[i] = d[i] * f + d[n - 4000 + i] * (1 - f); }
    this.noise = buf;
    const src = x.createBufferSource(); src.buffer = buf; src.loop = true; src.loopEnd = (n - 4000) / x.sampleRate;
    this.seaF = x.createBiquadFilter(); this.seaF.type = 'lowpass'; this.seaF.frequency.value = 340; this.seaG = x.createGain(); this.seaG.gain.value = 0.1;
    src.connect(this.seaF); this.seaF.connect(this.seaG); this.seaG.connect(this.out); src.start();
    // the moon's hum: rises as it comes down
    this.hum = x.createOscillator(); this.hum.type = 'sine'; this.hum.frequency.value = 73; this.humG = x.createGain(); this.humG.gain.value = 0; this.hum.connect(this.humG); this.humG.connect(this.out); this.hum.start();
    // pad
    this.pad = [0, 1, 2].map(i => { const o = x.createOscillator(), g = x.createGain(); o.type = 'triangle'; g.gain.value = 0.028 / (1 + i * 0.4); o.connect(g); g.connect(this.out); o.start(); return o; });
    this.setLand(this.land);
    if (x.state !== 'running') x.resume().catch(() => {});
  }
  setLand(id) {
    this.land = id; if (!this.ctx) return; const [r, sc] = SCALES[id], t = this.ctx.currentTime, five = sc.includes(7) ? 7 : sc[3];
    [r, r * 2 ** (five / 12), r * 2 * 1.003].forEach((f, i) => this.pad[i].frequency.setTargetAtTime(f, t, 0.8));
    this.hum.base = r / 2;
  }
  setMuted(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
  sleep() { if (this.ctx) this.ctx.suspend().catch(() => {}); }

  note(i) { const [r, sc] = SCALES[this.land], o = Math.floor(i / sc.length); return r * 2 ** (o + sc[((i % sc.length) + sc.length) % sc.length] / 12); }
  pluck(f, v = 0.2, when = 0, len = 1.4, wet = 0.5) {
    const x = this.ctx; if (!x || this.muted) return; const t = x.currentTime + when, o = x.createOscillator(), m = x.createOscillator(), mg = x.createGain(), g = x.createGain();
    o.frequency.value = f; m.frequency.value = f * 3.01; mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.18); m.connect(mg); mg.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g); g.connect(this.out); if (wet) { const w = x.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.echo); }
    o.start(t); m.start(t); o.stop(t + len); m.stop(t + len);
  }
  hiss(v, f, len, type = 'bandpass', f2 = f) {
    const x = this.ctx; if (!x || this.muted) return; const t = x.currentTime, s = x.createBufferSource(), q = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; q.type = type; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f2, t + len); q.Q.value = 0.8;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(q); q.connect(g); g.connect(this.out); s.start(t, Math.random() * 2); s.stop(t + len);
  }
  thump(v, f = 90) { const x = this.ctx; if (!x || this.muted) return; const t = x.currentTime, o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.24); }

  event(e) {
    if (!this.ctx || this.muted) return; const now = this.ctx.currentTime;
    switch (e.type) {
      case 'splash': this.hiss(Math.min(0.9, 0.15 + e.v / 500), 1400, 0.4, 'bandpass', 500); break;
      case 'thud': this.thump(Math.min(0.5, e.v / 700)); break;
      case 'bump': if (now - (this.lb || 0) > 0.15) { this.lb = now; this.thump(Math.min(0.4, e.v / 500), 150); } break;
      case 'star': for (let i = 0; i < 4; i++) this.pluck(this.note(10 + e.v * 2 + i * 2), 0.16, i * 0.07, 1.2); break;
      case 'bell': if (e.v) { this.pluck(this.note(9), 0.3, 0, 2.6); this.pluck(this.note(9) * 2.76, 0.09, 0, 1.4); } else this.pluck(this.note(5), 0.12, 0, 0.7); break;
      case 'gate': this.hiss(0.6, 180, 0.6, 'lowpass', 90); this.thump(0.3, 60); break;
      case 'buoy': this.pluck(this.note(5), 0.18); this.pluck(this.note(8), 0.18, 0.12); break;
      case 'steam': if (now - (this.ls || 0) > 0.12) { this.ls = now; this.hiss(0.22, 5200, 0.35, 'highpass', 3000); } break;
      case 'freeze': for (let i = 0; i < 6; i++) this.pluck(1500 + Math.random() * 2600, 0.05, i * 0.022, 0.35, 0.3); this.hiss(0.4, 6500, 0.35, 'highpass', 2500); break;
      case 'thaw': this.hiss(0.4, 700, 0.5, 'bandpass', 1500); break;
      case 'lost': this.hiss(0.8, 900, 0.5, 'lowpass', 120); this.thump(0.6, 120); this.pluck(this.note(2), 0.16, 0.05); this.pluck(this.note(0), 0.16, 0.2); break;
      case 'need': this.pluck(this.note(6), 0.16); this.pluck(this.note(4), 0.16, 0.16); break;
      case 'won': [0, 2, 4, 5, 7, 9].forEach((n, i) => this.pluck(this.note(n + 5), 0.2, i * 0.11, 2.2)); break;
    }
  }
  ui() { this.pluck(this.note(7), 0.12, 0, 0.5, 0.2); }

  // called every frame: activity 0..1 (how much the sea is moving), pull 0..1
  tick(activity, pull, playing) {
    const x = this.ctx; if (!x || x.state !== 'running') return; const t = x.currentTime;
    this.seaF.frequency.setTargetAtTime(260 + activity * 1500, t, 0.12); this.seaG.gain.setTargetAtTime(0.09 + activity * 0.45, t, 0.12);
    this.hum.frequency.setTargetAtTime((this.hum.base || 73) * (1 + pull * 0.5), t, 0.08); this.humG.gain.setTargetAtTime(playing ? pull * 0.09 : 0, t, 0.1);
    if (t > this.next) {                                        // sparse music box that wanders the scale
      this.step += [-2, -1, -1, 1, 1, 2, 3][Math.random() * 7 | 0]; if (this.step < 3 || this.step > 13) this.step = 7;
      this.pluck(this.note(this.step), 0.055 + pull * 0.03, 0, 2.2, 0.9); if (Math.random() < 0.3) this.pluck(this.note(this.step + 2), 0.04, 0.21, 2, 0.9);
      this.next = t + [0.84, 0.84, 1.26, 1.68, 2.52][Math.random() * 5 | 0];
    }
  }
}
