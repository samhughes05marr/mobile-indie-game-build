// Fast proof: replays every recorded solution against the current game. Exit 1 if any level is not completable.
import { LEVELS } from '../js/levels.js'; import { SOLUTIONS } from '../js/solutions.js'; import { replay } from './solve.mjs';
let bad = 0;
for (const l of LEVELS) { const s = SOLUTIONS[l.id] || {}; const r = ['any', 'all'].map(k => s[k] ? replay(l, s[k].path) : { state: 'missing' });
  const ok = r[0].state === 'won' && (!l.star || (r[1].state === 'won' && r[1].stars === 1)); if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${l.id} ${l.name.padEnd(16)} finish ${r[0].state} ${r[0].t?.toFixed(1)}s   ${l.star ? `with star ${r[1].state} ${r[1].t?.toFixed(1)}s` : 'no star'}`); }
console.log(bad ? `${bad} level(s) unproven` : `all ${LEVELS.length} levels completable, and every star can be reached`); process.exit(bad ? 1 : 0);
