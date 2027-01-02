// node tools/where.mjs [ids] : where do practised players stall or sink? (each * is one attempt's highest point)
import { Sim } from '../js/sim.js'; import { LEVELS } from '../js/levels.js'; import { play, PLAYERS } from './bots.mjs';
const st = Sim.prototype.step, cl = Sim.prototype.clone; Sim.prototype.clone = function () { const c = cl.call(this); c.q = 1; return c; }; let cur, log;
Sim.prototype.step = function () { if (!this.q && cur !== this) { if (cur) log.push(cur); cur = this; this.top = 0; } const was = this.state; st.call(this); if (!this.q && this.boat.y > this.top) this.top = this.boat.y; if (!this.q && was === 'play' && this.state === 'lost') this.at = [this.boat.x | 0, this.boat.y | 0]; };
for (const id of process.argv.slice(2).map(Number)) { const L = LEVELS[id - 1]; log = []; cur = null; for (let i = 0; i < 6; i++) play(L, PLAYERS.practised, i * 31 + 2, 45); log.push(cur);
  console.log(id, L.name, L.len, log.map(s => s.state === 'won' ? 'WON ' + s.t.toFixed(0) + 's' : s.at ? 'sank ' + s.at : 'stuck below ' + (s.top | 0)).join(' | ')); }
