// End-to-end checks on dist/ in iPhone-sized browser pages, with real touch events.
const { chromium, devices } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const dist = path.resolve(__dirname, '../dist'), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0].replace(/^\/game/, ''); if (f === '/' || !f) f = '/index.html'; fs.readFile(dist + f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(8199);
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n, x); };
const URL_ = 'http://localhost:8199/game/';
async function open(b, dev, extra = {}) { const c = await b.newContext({ ...devices[dev], deviceScaleFactor: 1, ...extra }); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && p.errs.push(m.text())); await p.goto(URL_); await p.waitForTimeout(400); return [c, p]; }
const touch = async p => { const s = await p.context().newCDPSession(p); return (type, pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); };
const tests = {
  async touchPlay(b) {                                            // a crude thumb: keep the moon low and behind the boat
    const [c, p] = await open(b, 'iPhone 15'), t = await touch(p); await p.tap('#bPlay'); await p.waitForTimeout(300);
    let x = 200, y = 400; await t('touchStart', [[x, y]]); let won = false; const t0 = Date.now();
    for (let i = 0; i < 150 && !won; i++) {
      const s = await p.evaluate(() => { const s = __lm.sim; return [s.boat.x - s.cam, s.tx, s.ty, s.state, s.starCount()]; }); won = s[3] === 'won'; if (won) break;
      const want = Math.max(6, s[0] - 80), dx = Math.max(-40, Math.min(40, (want - s[1]) / 1.2)), dy = s[2] > 400 ? 30 : 0;
      if (x + dx < 5 || x + dx > 385 || y + dy > 640) { await t('touchEnd', []); x = 200; y = 400; await t('touchStart', [[x, y]]); }
      x += dx; y += dy; await t('touchMove', [[x, y]]); await p.waitForTimeout(40);
    }
    await t('touchEnd', []); ok('level 1 finished by dragging', won, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
    await p.waitForSelector('#win:not([hidden])', { timeout: 4000 }); await p.waitForTimeout(500);
    const saved = await p.evaluate(() => JSON.parse(localStorage['lowmoon.v1'])); ok('win saved on the phone', saved.done['1-1']);
    await p.tap('#bNext'); await p.waitForTimeout(500); ok('next level loads', await p.evaluate(() => __lm.level.id === '1-2'));
    ok('page never scrolls or zooms', await p.evaluate(() => scrollX === 0 && scrollY === 0 && visualViewport.scale === 1)); ok('no errors', !p.errs.length, p.errs.join()); await c.close();
  },
  async resume(b) {
    const [c, p] = await open(b, 'iPhone 15'); await p.evaluate(() => { __lm.play('3-2'); __lm.sim.setMoon(330, 372); }); await p.waitForTimeout(1500);
    await p.tap('#bPause'); const a = await p.evaluate(() => [__lm.sim.boat.x, __lm.sim.t, Array.from(__lm.sim.h).reduce((x, y) => x + y)]);
    await p.reload(); await p.waitForTimeout(400); const label = await p.textContent('#bPlay'); await p.tap('#bPlay'); const z = await p.evaluate(() => [__lm.sim.boat.x, __lm.sim.t, Array.from(__lm.sim.h).reduce((x, y) => x + y)]);
    ok('resumes mid-level after the app is closed', Math.abs(a[0] - z[0]) < 30 && z[1] >= a[1] && z[1] - a[1] < 0.6 && Math.abs(a[2] - z[2]) < 2, `"${label}"`);
    await p.tap('#bPause'); await p.tap('#pause .mute'); await p.reload(); await p.waitForTimeout(300); ok('mute is remembered', await p.evaluate(() => __lm.S.mute)); ok('no errors', !p.errs.length, p.errs.join()); await c.close();
  },
  async offline(b) {
    const [c, p] = await open(b, 'iPhone 15'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500); await c.setOffline(true); await p.reload(); await p.waitForTimeout(500); await p.tap('#bPlay'); await p.waitForTimeout(400);
    ok('works with no signal', await p.evaluate(() => __lm.mode === 'play' && document.fonts.check('700 20px Gotisch'))); ok('no errors offline', !p.errs.length, p.errs.join()); await c.close();
  },
  async rules(b) {
    const [c, p] = await open(b, 'iPhone 15'), t = await touch(p);
    await p.evaluate(() => __lm.play('4-1')); await p.waitForTimeout(200); await t('touchStart', [[200, 420]]); await t('touchEnd', []); await p.waitForTimeout(80); ok('a tap freezes the sea', await p.evaluate(() => __lm.sim.ice > 0));
    await p.evaluate(() => __lm.play('4-2')); await t('touchStart', [[200, 420]]); await t('touchMove', [[150, 460]]); await t('touchStart', [[150, 460], [320, 500]]); await p.waitForTimeout(80); ok('a second thumb freezes while dragging', await p.evaluate(() => __lm.sim.ice > 0)); await t('touchEnd', []);
    await p.evaluate(() => __lm.play('2-2')); const g = await p.evaluate(() => { const s = __lm.sim; s.boat.x = 330; s.boat.y = 190; return 1; }); await p.waitForTimeout(150); const lost = await p.evaluate(() => __lm.sim.state); const t0 = Date.now(); await p.waitForFunction(() => __lm.sim.state === 'play', null, { timeout: 3000 }); ok('wreck, then back in play within 1s', lost === 'lost' && Date.now() - t0 < 1100, `${Date.now() - t0}ms`);
    await p.evaluate(() => __lm.play('1-1')); await p.waitForTimeout(100); await p.evaluate(() => { __lm.sim.boat.x = 330; __lm.sim.boat.y = 150; }); await p.waitForTimeout(300); ok('lamp will not light without a star', await p.evaluate(() => __lm.sim.state === 'play'));
    await p.evaluate(() => __lm.play('3-1')); await p.tap('#bHint'); await p.waitForTimeout(500); ok('hint shows a ghost moon', await p.evaluate(() => !!__lm.R.ghost));
    ok('no errors', !p.errs.length, p.errs.join()); await c.close();
  },
  async layout(b) {
    for (const [n, vp] of [['iPhone SE full screen', { width: 375, height: 667 }], ['iPhone 13 mini', { width: 375, height: 812 }], ['iPhone 15 full screen', { width: 393, height: 852 }], ['iPhone 16 Pro Max', { width: 440, height: 956 }], ['iPhone 15 in Safari', { width: 393, height: 659 }]]) {
      const [c, p] = await open(b, 'iPhone 15', { viewport: vp, screen: vp }); const out = [];
      const check = async where => { const r = await p.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent && !e.closest('.page')).map(e => { const q = e.getBoundingClientRect(); return [e.id || e.className, q.left, q.top, q.right, q.bottom, Math.min(q.width, q.height)]; }).filter(q => q[1] < 0 || q[2] < 0 || q[3] > innerWidth + 1 || q[4] > innerHeight + 1 || q[5] < 43)); if (r.length) out.push(where + ':' + JSON.stringify(r)); };
      await check('title'); await p.evaluate(() => { __lm.S.done['1-1'] = { stars: 7, best: 9, full: true }; __lm.map(); }); await p.waitForTimeout(150); await check('map'); const fits = await p.evaluate(() => { const q = document.querySelector('.lamps').getBoundingClientRect(), d = document.querySelector('.label').getBoundingClientRect(); return q.bottom <= d.bottom && q.right <= d.right; }); if (!fits) out.push('lamps overflow');
      await p.evaluate(() => __lm.play('6-5')); await check('play'); await p.tap('#bPause'); await p.waitForTimeout(400); await check('pause'); const moonTop = await p.evaluate(() => (__lm.R.Y(560) - 31) * __lm.R.s); if (moonTop < 0) out.push('moon off top ' + moonTop); ok(n, !out.length && !p.errs.length, out.join(' ') + p.errs.join()); await c.close();
    }
  },
  async speed(b) {
    const [c, p] = await open(b, 'iPhone 15'); const r = await p.evaluate(async () => { const o = []; for (const id of ['1-2', '3-5', '5-5', '6-5']) { __lm.play(id); const s = __lm.sim; s.setMoon(150, 372); let a = performance.now(); for (let i = 0; i < 300; i++) s.step(); const st = (performance.now() - a) / 300; a = performance.now(); for (let i = 0; i < 120; i++) __lm.R.draw(s, 1 / 60); o.push([id, +st.toFixed(3), +((performance.now() - a) / 120).toFixed(2)]); } return o; });
    const w = Math.max(...r.map(q => q[1] + q[2])); ok('script time per frame under 6ms of the 16.7ms budget', w < 6, JSON.stringify(r) + ' [level, sim ms, draw ms]'); await c.close();
  },
};
(async () => { const b = await chromium.launch(), pick = process.argv.slice(2); for (const k of pick.length ? pick : Object.keys(tests)) { try { await tests[k](b); } catch (e) { ok(k, false, e.message.split('\n')[0]); } } await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0); })();
