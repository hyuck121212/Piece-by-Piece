import { launch } from '../scripts/chrome.mjs';
const b = await launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5199/bench/spike.html');
await p.waitForFunction(() => window.run);
console.log(await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }));
const cdp = await p.context().newCDPSession(p);
for (const slow of [1, 4]) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  for (const n of [500, 1000]) for (const k of ['2d', 'gl']) console.log(`cpu/${slow}`, JSON.stringify(await p.evaluate(([k, n]) => window.run(k, n), [k, n])));
}
await b.close();
