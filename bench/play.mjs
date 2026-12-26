// Measures the real game (production build). usage: node bench/play.mjs fps|phone|solve|memory
// "phone" is a desktop GPU with a 4x slower CPU and a phone screen: an approximation, not a phone.
import { launch } from '../scripts/chrome.mjs';
const kind = process.argv[2] ?? 'fps', URL_ = process.env.URL ?? 'http://localhost:4173/', headless = kind !== 'fps' && kind !== 'phone';
const b = await launch({ headless, args: headless ? ['--enable-gpu', '--use-angle=d3d11', '--js-flags=--expose-gc'] : [] });
const phone = kind === 'phone';
const c = await b.newContext(phone ? { viewport: { width: 400, height: 780 }, deviceScaleFactor: 2.5, hasTouch: true, locale: 'ko-KR' } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, locale: 'ko-KR' });
const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); const cdp = await c.newCDPSession(p);
await p.goto(URL_); await p.evaluate(() => localStorage.setItem('pbp:settings', JSON.stringify({ options: { start: 'table' } })));

async function start(n, art = 'wave') {
  await p.evaluate(() => { location.hash = ''; }); await p.goto(URL_ + '?' + Math.random()); await p.click(`[data-art=${art}]`); await p.getByLabel('직접').fill(String(n)); await p.getByRole('radio', { name: '없음', exact: true }).click();
  const ms = await p.evaluate(() => new Promise((ok) => { window.__play = undefined; const t = performance.now(); [...document.querySelectorAll('button')].find((x) => x.textContent.includes('퍼즐 시작')).click(); const f = () => (window.__play && !document.querySelector('.veil') ? ok(performance.now() - t) : setTimeout(f, 4)); f(); }));
  await p.waitForFunction(() => __play.game.state().groups.some((g) => g.x || g.y)); await p.waitForTimeout(1700); return ms;
}
/** Runs one gesture for two seconds and records the time between frames. */
const gesture = (what) => p.evaluate((what) => new Promise((ok) => {
  const P = __play, cv = P.view.canvas, r = cv.getBoundingClientRect(), W = r.width, H = r.height, ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, clientX: r.left + x, clientY: r.top + y, bubbles: true }));
  P.fit('all', 0); let from = [W / 2, H / 2];
  if (what === 'drag') { const g = [...P.game.groups.values()].find((g) => { const q = P.pz.pieces[g.pieces[0]], [x, y] = P.game.map(g, q.cx, q.cy); from = [x * P.cam.zoom + P.cam.x, y * P.cam.zoom + P.cam.y]; return P.hit(...from) === g.pieces[0]; }); if (!g) return ok(null); ev('pointerdown', ...from); }
  const t = []; let last = 0, t0 = 0;
  const f = (now) => {
    if (last) t.push(now - last); else t0 = now; last = now; const k = (now - t0) / 1000;
    if (what === 'drag') ev('pointermove', W / 2 + Math.cos(k * 4) * W * 0.3, H / 2 + Math.sin(k * 5) * H * 0.25); else P.zoomBy(1 + 0.012 * Math.sin(k * 4), W / 2, H / 2), P.wake();
    if (k < 2) return requestAnimationFrame(f);
    if (what === 'drag') { ev('pointerup', W / 2, H / 2); P.undo(); }
    t.sort((a, b) => a - b); ok({ fps: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), max: +t.at(-1).toFixed(1) });
  }; requestAnimationFrame(f);
}), what);
const solve = () => p.evaluate(async () => {
  const P = __play, g = P.game, n = P.pz.pieces.length, t = performance.now(); let worst = 0;
  for (let i = 0; i < n && g.groups.size > 1; i++) { const G = g.group(i); if (G.locked && g.groups.size > 1 && i) continue; const q = P.pz.pieces[i]; const s = performance.now(); g.place(G, q.cx, q.cy, q.cx + 1.5, q.cy - 1.5); P.settle(G, G.pieces); worst = Math.max(worst, performance.now() - s); if (i % 25 === 0) await new Promise(requestAnimationFrame); }
  return { left: g.groups.size, ms: Math.round(performance.now() - t), worstJoin: +worst.toFixed(1) };
});
if (kind === 'fps' || phone) {
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  console.log(await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }));
  for (const n of [9, 100, 500, 1000, 2000]) { const ms = await start(n); console.log(n, 'create', Math.round(ms), 'ms  drag', JSON.stringify(await gesture('drag')), ' zoom', JSON.stringify(await gesture('zoom'))); }
} else if (kind === 'solve') {
  for (const n of (process.argv[3] ?? '9,25,64,100,256,500,1000,2000').split(',').map(Number)) {
    await start(n, 'harvesters'); const count = await p.evaluate(() => __play.pz.pieces.length), r = await solve(); await p.waitForSelector('.result', { timeout: 15000 });
    await p.getByRole('button', { name: '원본과 비교' }).click(); await p.waitForFunction(() => /차이: \d/.test(document.querySelector('[data-testid=audit]')?.textContent ?? '')); console.log(n, 'made', count, JSON.stringify(r), (await p.locator('[data-testid=audit]').innerText()).replace(/\s+/g, ' '));
  }
} else {
  const mem = () => p.evaluate(() => { gc(); gc(); return +(performance.memory.usedJSHeapSize / 1048576).toFixed(1); }), out = [];
  for (let i = 0; i < 16; i++) { // stay on one page load: leave to the start screen and make another puzzle
    // no element handles here: they would keep old screens alive
    if (!i) await start(100); else { await p.evaluate(() => { location.hash = '#/'; }); await p.click('[data-art=wave]'); await p.getByLabel('직접').fill('100'); await p.evaluate(() => { window.__play = undefined; }); await p.getByRole('button', { name: '퍼즐 시작' }).click(); await p.waitForFunction(() => window.__play && !document.querySelector('.veil')); await p.waitForTimeout(1500); }
    await solve(); await p.waitForFunction(() => !!document.querySelector('.result')); await p.waitForTimeout(300); const m = await cdp.send('Memory.getDOMCounters'); out.push([await mem(), m.nodes, m.jsEventListeners].join('/'));
  } console.log('JS heap MB / DOM nodes / listeners after each finished game:', out.join('  '));
}
await b.close();
