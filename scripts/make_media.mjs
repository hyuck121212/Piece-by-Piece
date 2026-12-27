// Takes the screenshots, the link preview and the short clip for the README from the running game.
// usage: FFMPEG=path node scripts/make_media.mjs     (preview server on :4173, demo-web.mp4 recorded before)
import { launch } from './chrome.mjs';
import { mark } from './make_brand.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const URL_ = process.env.URL ?? 'http://localhost:4173/', OUT = 'docs/media/', b = await launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11'] });
const open = async (phone, settings = {}) => { const c = await b.newContext({ viewport: phone ? { width: 400, height: 844 } : { width: 1360, height: 820 }, deviceScaleFactor: phone ? 2 : 1.5, locale: 'ko-KR', ...(phone ? { isMobile: true, hasTouch: true } : {}) }), p = await c.newPage(); await p.goto(URL_); await p.evaluate((s) => localStorage.setItem('pbp:settings', JSON.stringify({ coached: true, ...s })), settings); await p.reload(); await p.waitForTimeout(900); return p; };
const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.jpg`, type: 'jpeg', quality: 88 });
const start = async (p, art, n, rot = '90°') => { await p.locator(`[data-art=${art}]`).click(); await p.getByLabel('직접').fill(String(n)); await p.getByRole('radio', { name: rot, exact: true }).click(); await p.waitForTimeout(700); };
const begin = async (p) => { await p.getByRole('button', { name: '퍼즐 시작' }).click(); await p.waitForFunction(() => window.__play && !document.querySelector('.veil')); await p.waitForTimeout(3200); };
/** Joins pieces along the normal rules until the given share is done. */
const solve = async (p, share) => { await p.evaluate((share) => { const P = __play, g = P.game, z = P.pz, want = z.pieces.map((q) => q.id).sort((a, b) => z.pieces[a].cx * 0.9 + z.pieces[a].cy * 0.5 - z.pieces[b].cx * 0.9 - z.pieces[b].cy * 0.5).slice(0, Math.ceil(z.pieces.length * share)); for (const id of want) { const G = g.group(id), q = z.pieces[id]; if (G.locked) continue; if (G.tray) g.fromTray(id); g.rotate(G, -G.r); g.place(G, q.cx, q.cy, q.cx + 1, q.cy - 1); P.view.bringUp(G.id, G.pieces); P.settle(G, G.pieces); } P.onChange(); }, share); await p.waitForTimeout(900); };
await Promise.all([
  (async () => { const p = await open(false); await shot(p, 'web-home'); await start(p, 'wave', 100); await shot(p, 'web-setup'); await begin(p); await solve(p, 0.55); await shot(p, 'web-play'); })(),
  (async () => { const p = await open(false, { theme: 'dark' }); await start(p, 'cypresses', 256, '없음'); await begin(p); await solve(p, 0.5); await shot(p, 'web-dark'); })(),
  (async () => { const p = await open(true); await shot(p, 'phone-home'); await start(p, 'pitcher', 48); await shot(p, 'phone-setup'); await begin(p); await solve(p, 0.6); await shot(p, 'phone-play'); })(),
]);
{ // the photo window, the shop and the challenge, one after another
  const p = await open(false); await p.getByRole('button', { name: '사진 고르기' }).click(); await p.locator('dialog [data-theme-id=animals]').click(); await p.waitForTimeout(900); await shot(p, 'web-photos');
  await p.goto(URL_ + '#/challenge'); await p.reload(); await p.waitForTimeout(900); await shot(p, 'web-challenge');
  await p.goto(URL_ + '#/shop'); await p.reload(); await p.waitForFunction(() => document.querySelectorAll('.goods img').length > 5); await p.waitForTimeout(1200); await p.click('[data-item="join:galaxy"]'); await p.waitForTimeout(1250); await shot(p, 'web-shop');
}
// logo and link preview
const font = readFileSync('public/fonts/jua.woff2').toString('base64'), face = `@font-face{font-family:J;src:url(data:font/woff2;base64,${font})}`;
const logo = (ink, dark) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 64" width="660" height="128"><style>${face}</style><g>${mark(dark)}</g><text x="72" y="45" font-family="J,'Jua',sans-serif" font-size="38" fill="${ink}">Piece by Piece</text></svg>`;
writeFileSync(OUT + 'logo.svg', logo('#1e3831', '#24443c')); writeFileSync(OUT + 'logo-dark.svg', logo('#f4f1e6', '#7fa99b'));
const q = await (await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })).newPage(), img = readFileSync(OUT + 'web-play.jpg').toString('base64');
await q.setContent(`<style>${face}*{margin:0}body{width:1200px;height:630px;background:#dce5df;overflow:hidden;font-family:J;color:#1e3831}img{position:absolute;left:470px;top:70px;width:900px;border-radius:22px;box-shadow:0 30px 70px #1e383155}svg{position:absolute;left:64px;top:92px;width:112px}h1{position:absolute;left:64px;top:226px;font-size:66px;line-height:1.12;font-weight:400}p{position:absolute;left:66px;top:398px;font-size:32px;line-height:1.45;color:#48655c;width:380px;word-break:keep-all}</style><svg viewBox="0 0 64 64">${mark()}</svg><h1>Piece by<br>Piece</h1><p>내 사진으로 만드는<br>진짜 직소 퍼즐</p><img src="data:image/jpeg;base64,${img}">`);
await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(200); await q.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 }); await b.close();
if (process.env.FFMPEG) { // six seconds of joining pieces, cut from the real recording
  const srt = readFileSync(OUT + 'demo-web.srt', 'utf8'), m = srt.match(/(\d\d):(\d\d):([\d,]+) --> [^\n]+\n끌고/), t = +m[2] * 60 + parseFloat(m[3].replace(',', '.'));
  execFileSync(process.env.FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(t + 1.2), '-t', '6.5', '-i', OUT + 'demo-web.mp4', '-filter_complex', 'fps=15,crop=1920:990:0:0,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', OUT + 'join.gif']);
}
