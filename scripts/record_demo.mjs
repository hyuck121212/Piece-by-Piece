// Plays the real game with mouse or touch input and records tab picture and tab sound together.
// usage: FFMPEG=path node scripts/record_demo.mjs web|phone      (needs a preview server on :4173)
// The pointer, the captions and the frame around the phone screen are added; everything else is the running game.
import { launch } from './chrome.mjs';
import { challengeDay, packSlip } from '../src/core/challenge.ts';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const kind = process.argv[2] ?? 'web', phone = kind === 'phone', FF = process.env.FFMPEG ?? 'ffmpeg', URL_ = process.env.URL ?? 'http://localhost:4173/', TMP = `.tooling/demo-${kind}/`, OUT = 'docs/media/';
mkdirSync(TMP, { recursive: true }); mkdirSync(OUT, { recursive: true });
const V = phone ? { w: 400, h: 800, k: 1.75 } : { w: 1280, h: 660, k: 1.5 };
const b = await launch({ headless: true, ignoreDefaultArgs: ['--mute-audio'], args: ['--enable-gpu', '--use-angle=d3d11', `--force-device-scale-factor=${V.k}`, '--screen-info={2600x2600}', '--auto-select-tab-capture-source-by-title=Piece by Piece'] });
const ctx = await b.newContext({ viewport: { width: V.w, height: V.h }, locale: 'ko-KR', ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: V.k } : {}) });
await ctx.addInitScript((phone) => {
  const show = () => {
    if (document.getElementById('demo-pointer')) return;
    const mk = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;' + (phone ? 'width:44px;height:44px;margin:-22px;border-radius:50%;background:rgba(255,255,255,.42);box-shadow:0 0 0 2px rgba(20,40,34,.35),0 3px 10px rgba(0,0,0,.25);opacity:0;transition:opacity .12s' : 'width:24px;height:30px'); document.documentElement.append(d); return d; };
    const a = mk(); a.id = 'demo-pointer';
    if (!phone) { a.innerHTML = '<svg width="24" height="30" viewBox="0 0 24 30"><path d="M2 2v21l5.4-4.8 3.6 8.6 4-1.7-3.6-8.4H19Z" fill="#fff" stroke="#17302a" stroke-width="1.8" stroke-linejoin="round"/></svg>'; const p = JSON.parse((location.protocol === 'about:' ? null : sessionStorage.demo) ?? '[640,560]'); a.style.translate = `${p[0]}px ${p[1]}px`; addEventListener('pointermove', (e) => { a.style.translate = `${e.clientX}px ${e.clientY}px`; if (location.protocol !== 'about:') sessionStorage.demo = JSON.stringify([e.clientX, e.clientY]); }, true); return; }
    const c = [a, mk()], put = (e) => c.forEach((d, i) => { const t = e.touches[i]; d.style.opacity = t ? 1 : 0; if (t) d.style.translate = `${t.clientX}px ${t.clientY}px`; });
    for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(n, put, { capture: true, passive: true });
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', show) : show();
}, phone);
const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await p.goto(URL_); const cdp = await ctx.newCDPSession(p);
// recorder tab
const wait0 = (ms) => p.waitForTimeout(ms);
const r = await (await b.newContext({ viewport: { width: 400, height: 300 } })).newPage(); await r.goto(URL_ + 'manifest.webmanifest'); await r.setContent('<button id="a">rec</button>');
await r.evaluate(([w, h]) => { document.querySelector('#a').onclick = async () => { const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60, width: { ideal: w }, height: { ideal: h } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }), ch = []; window.m = new MediaRecorder(s, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 24e6, audioBitsPerSecond: 256000 }); m.ondataavailable = (e) => ch.push(e.data); m.onstop = () => { const f = new FileReader(); f.onload = () => { window.out = f.result.split(',')[1]; }; f.readAsDataURL(new Blob(ch)); }; m.onstart = () => { window.t0 = Date.now(); }; m.start(1000); }; }, [Math.round(V.w * V.k), Math.round(V.h * V.k)]);
await p.bringToFront(); await p.waitForTimeout(700); await r.click('#a'); await r.waitForFunction(() => window.t0); const caps = [];
// A flash and a beep at the same moment show how far picture and sound are apart in the recording. Both are cut off later.
await wait0(900); const t0 = await p.evaluate(async () => { const c = new AudioContext(); await c.resume(); const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#f0f;z-index:2147483647'; const o = c.createOscillator(); o.frequency.value = 1000; o.connect(c.destination); await new Promise((f) => setTimeout(f, 300)); await new Promise(requestAnimationFrame); document.documentElement.append(d); const t = Date.now(); o.start(); o.stop(c.currentTime + 0.12); setTimeout(() => { d.remove(); c.close(); }, 150); return t; }); await wait0(900);

const say = (ko) => { const t = (Date.now() - t0) / 1000; if (caps.length) caps.at(-1).to = t; caps.push({ ko, from: t, to: 0 }); }, wait = (ms) => p.waitForTimeout(ms);

// ---- hands ---------------------------------------------------------------
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10); let at = [640, 560], down = null;
const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
/** Moves along a slightly curved path in the given time, the way a hand does. */
async function go(to, ms, touch = false) {
  const a = [...at], n = [-(to[1] - a[1]), to[0] - a[0]], bow = 0.06 * (Math.random() - 0.5) * 2, s = Date.now();
  for (let t = 0; t < 1;) { t = Math.min(1, (Date.now() - s) / ms); const k = ease(t), c = Math.sin(Math.PI * k) * bow; at = [a[0] + (to[0] - a[0]) * k + n[0] * c, a[1] + (to[1] - a[1]) * k + n[1] * c]; if (touch) await send('touchMove', [at]); else await p.mouse.move(...at); await new Promise((f) => setTimeout(f, 7)); }
}
async function tap(l, o = {}) {
  l = typeof l === 'string' ? p.locator(l).first() : l.first(); await l.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); if (!h || !(e.contains(h) || h.contains(e))) { e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); return new Promise((f) => setTimeout(f, 520)); } }); const q = await l.boundingBox(), c = [q.x + q.width / 2, q.y + q.height / 2];
  if (phone) { at = c; await send('touchStart', [c]); await wait(70); await send('touchEnd', []); await wait(120); } else { await go(c, o.ms ?? 480); await wait(60); await p.mouse.down(); await wait(50); await p.mouse.up(); }
}
const level = (n) => p.locator('.levels button').filter({ hasText: new RegExp(`^${n}(?!\\d)`) });
const btn = (name) => p.getByRole('button', { name, exact: true }), radio = (name) => p.getByRole('radio', { name, exact: true });
/** The next piece that fits onto the finished part, with positions on the screen. */
const next = (skip = []) => p.evaluate((skip) => {
  const P = __play, g = P.game, z = P.pz, S = (w) => [w[0] * P.cam.zoom + P.cam.x, w[1] * P.cam.zoom + P.cam.y], A = P.area(), inside = ([x, y]) => x > A.x + 6 && y > A.y + 6 && x < A.x + A.w - 6 && y < A.y + A.h - 6, list = [];
  if (g.groups.size === 1) return null;
  for (const a of g.groups.values()) if (!a.locked) { const id = a.pieces[0]; if (skip.includes(id)) continue; const q = z.pieces[id], n = a.pieces.flatMap((i) => z.pieces[i].loop.map((s) => z.edges[Math.abs(s) - 1]).filter((e) => e.b >= 0).map((e) => (e.a === i ? e.b : e.a))).filter((i) => g.group(i).locked).length; const to = S([q.cx, q.cy]); const from = a.tray ? P.slot(P.trayItems().indexOf(id)) : S(g.map(a, q.cx, q.cy)); const ok = a.tray ? from[0] > 20 && from[0] < innerWidth - 20 && P.trayHit(...from) === id : inside(from) && P.hit(...from) === id; list.push({ id, from, to, r: a.r, n, tray: a.tray, size: a.pieces.length, ok: ok && inside(to), d: Math.hypot(from[0] - to[0], from[1] - to[1]) }); }
  const any = [...g.groups.values()].some((k) => k.locked), good = list.filter((x) => x.ok && (x.n || !any)); return good.sort((a, b) => b.n - a.n || a.d - b.d)[0] ?? list.find((x) => x.ok) ?? { stuck: true };
}, skip);
const turns = (d) => { d = ((d % 360) + 360) % 360; return d > 180 ? [(360 - d) / 90, 'e'] : [d / 90, 'q']; }; // e = +90, q = -90
let tn = 10;
async function place(s, pace = 1) {
  if (phone) {
    if (s.r) { at = s.from; if (s.tray) { /* turned after it is on the table */ } }
    at = s.from; await send('touchStart', [at]); const lift = [s.from[0], s.from[1] - (s.tray ? 60 : 12)]; await go(lift, 160 * pace, true); await wait(170);
    const [n, key] = turns(s.r);
    if (n) { // the second finger turns the piece around the first
      const R = at[0] > 260 ? -95 : 95, dir = key === 'e' ? 1 : -1, full = (Math.PI / 2) * n * dir, a0 = at; await send('touchStart', [a0, [a0[0] + R, a0[1] - 30]]); const s0 = Date.now(), T = 420 * n * pace; for (let t = 0; t < 1;) { t = Math.min(1, (Date.now() - s0) / T); const a = Math.atan2(-30, R) + full * 1.06 * ease(t), q = Math.hypot(R, 30); await send('touchMove', [a0, [a0[0] + Math.cos(a) * q, a0[1] + Math.sin(a) * q]]); await new Promise((f) => setTimeout(f, 8)); } await send('touchMove', [a0]); await wait(130); // one finger stays
    }
    const gapNow = () => p.evaluate(() => { const h = __play.held; return h ? __play.touchGap(__play.ptrs.get(h.id)) : 0; }), gap = await gapNow(); await go([s.to[0] + 2, s.to[1] + gap + 2], 560 * pace, true); const g2 = await gapNow(); await go([s.to[0] + 1, s.to[1] + g2 + 1], 90 * pace, true); await wait(60 * pace); await send('touchEnd', []);
  } else {
    await go(s.from, 330 * pace); await p.mouse.down(); await wait(60 * pace); const [n, key] = turns(s.r), mid = [(s.from[0] * 2 + s.to[0]) / 3, (s.from[1] * 2 + s.to[1]) / 3];
    if (n) { await go(mid, 200 * pace); for (let i = 0; i < n; i++) { await p.keyboard.press(key); await wait(190 * pace); } } await go([s.to[0] + 3, s.to[1] - 2], 470 * pace); await wait(60 * pace); await p.mouse.up();
  } await wait(170 * pace);
  if (process.env.TRACE) await p.screenshot({ path: `${TMP}t${tn++}.png` });
  if (process.env.TRACE) console.log(s.id, 'turn', s.r, 'groups', await left(), 'fixed', await p.evaluate(() => [...__play.game.groups.values()].filter((g) => g.locked).flatMap((g) => g.pieces).join()), 'mode', await p.evaluate(() => [__play.mode, __play.ptrs.size].join()), 'zoom', await p.evaluate(() => +__play.cam.zoom.toFixed(3)));
}
async function play(n, pace) { for (let i = 0; i < n; i++) { const f = p.locator('.friend'); if (await f.count()) { const was = caps.at(-1).ko; say('조각 밑에 숨어 있던 친구를 잡으면 보너스 코인'); await wait(250); await tap(f); console.log('a friend was caught'); await wait(1500); say(was); } const s = await next(); if (!s) return; if (s.stuck) { if (phone) { const y = await p.evaluate(() => __play.slot(0)[1]); at = [320, y]; await send('touchStart', [at]); await go([120, y], 260, true); await send('touchEnd', []); await wait(350); continue; } throw new Error('stuck'); } await place(s, pace); } }
const left = () => p.evaluate(() => __play.game.groups.size);

// ---- the story -----------------------------------------------------------
process.on('uncaughtException', async (e) => { console.log(caps.at(-1)?.ko, e.message.split('\n')[0]); await p.screenshot({ path: TMP + 'fail.png' }).catch(() => {}); process.exit(1); });
// Starts with an empty purse like a new player. Only the two friends' times in the ranking link are made up for the demo.
const slip = packSlip({ day: challengeDay(), level: 'easy', list: [{ id: 'demofrda', name: '친구 A', ms: 41000, moves: 27 }, { id: 'demofrdb', name: '친구 B', ms: 68000, moves: 31 }] });
const begun = async () => { await p.waitForFunction(() => window.__play && !document.querySelector('.veil') && !document.querySelector('.result') && __play.game.groups.size > 1); await wait(3200); };
const finish = async () => { await p.waitForSelector('.result'); };
/** Goes through a theme until the wanted picture is among the three on offer. */
const findArt = async (id) => { for (let i = 0; i < 6 && !(await p.locator(`[data-art=${id}]`).count()); i++) { await tap(btn('다른 사진 보기')); await wait(900); } await tap(`[data-art=${id}]`); await p.waitForSelector('.setup'); };
if (!phone) {
  say('Piece by Piece — 내 사진으로 만드는 진짜 직소 퍼즐'); await wait(2300);
  say('내 사진을 올리거나, 사진이 없으면 테마를 고릅니다'); await wait(1200); await tap('[data-testid=none]'); await wait(1500); await tap('.themes [data-theme-id=animals]'); say('고른 테마에서 세 장씩 추천'); await wait(1300); await tap(btn('다른 사진 보기')); await wait(1100); await findArt('turtle'); await wait(700);
  say('조각 수와 회전 방식은 마음대로'); await tap(level(100)); await wait(600); await p.getByLabel('직접').fill('16'); await p.keyboard.press('Enter'); await wait(500); await tap(radio('90°')); await wait(700);
  await tap(btn('퍼즐 시작')); say('매번 새로운 곡선으로 잘리고, 섞입니다'); await begun();
  say('끌고, 돌리고(Q · E), 딱 맞추기'); await play(6, 0.95); say('이어서 맞추면 이펙트가 점점 커집니다'); await play(40, 0.62);
  say('힌트를 적게 쓸수록 코인을 더 받습니다'); await finish(); await wait(3600);
  say('코인으로 여는 이펙트 상점'); await tap(p.locator('.result').getByRole('button', { name: '홈', exact: true })); await p.waitForSelector('.home'); await wait(300); await tap(p.locator('.tabs a').filter({ hasText: '상점' })); await p.waitForFunction(() => document.querySelectorAll('.goods img').length > 5); await wait(1000);
  await tap('[data-item="join:flame"]'); await wait(1500); await tap('[data-item="join:bolt"]'); await wait(1500); await tap('[data-item="join:galaxy"]'); await wait(1900);
  say('완성 연출도 사기 전에 미리 보기'); await tap(radio('완성할 때')); await wait(700); await tap('[data-item="finale:fireworks"]'); await wait(4800);
  say('모은 코인으로 벚꽃잎을 샀습니다'); await tap(radio('맞출 때')); await wait(400); await tap('[data-item="join:petal"]'); await wait(1100); await tap(p.getByRole('button', { name: '사기' })); await p.waitForSelector('[data-item="join:petal"].worn', { timeout: 2000 }); await wait(1800);
  say('친구가 보낸 순위 링크를 열면 기록이 합쳐집니다'); await p.evaluate((d) => { location.hash = `#/rank?d=${d}`; }, slip); await p.waitForSelector('.ranks li'); await wait(1300); await p.evaluate(() => document.querySelector('.rank-head').scrollIntoView({ behavior: 'smooth', block: 'center' })); await wait(1900);
  say('오늘의 챌린지 — 모두 같은 그림, 같은 조각'); await tap('[data-level=easy] .btn'); await begun(); await play(60, 0.5);
  say('빠른 순서로 순위가 정해집니다'); await finish(); await wait(4600);
} else {
  say('휴대폰에서도 같은 게임을 그대로'); await wait(2100);
  say('사진이 없으면 테마를 고르세요'); await tap('[data-testid=none]'); await wait(1600); await tap('.themes [data-theme-id=animals]'); await wait(1300); await findArt('kitten'); await wait(800);
  say('조각 수와 회전 방식 고르기'); await p.getByLabel('직접').fill('12'); await p.keyboard.press('Enter'); await p.evaluate(() => document.activeElement?.blur()); await wait(600); await tap(radio('90°')); await wait(700);
  await tap(btn('퍼즐 시작')); say('새로운 모양으로 잘려 트레이에 담깁니다'); await begun();
  say('한 손가락으로 끌고, 두 번째 손가락으로 돌리기'); await play(5, 0.95); say('트레이에서 꺼내 곧바로 제자리로'); await play(40, 0.75);
  say('힌트를 적게 쓸수록 코인을 더 받습니다'); await finish(); await wait(3600);
  say('코인으로 여는 이펙트 상점'); await tap(p.locator('.result').getByRole('button', { name: '홈', exact: true })); await p.waitForSelector('.home'); await wait(400); await tap(p.locator('.tabs a').filter({ hasText: '상점' })); await p.waitForFunction(() => document.querySelectorAll('.goods img').length > 5); await wait(1000);
  await tap('[data-item="join:frost"]'); await wait(1800); await tap('[data-item="join:galaxy"]'); await wait(2000); await tap('[data-item="join:petal"]'); await wait(1300); await tap(p.getByRole('button', { name: '사기' })); await p.waitForSelector('[data-item="join:petal"].worn', { timeout: 2000 }); await wait(1700);
  say('오늘의 챌린지 — 모두 같은 그림, 같은 조각'); await p.evaluate((d) => { location.hash = `#/rank?d=${d}`; }, slip); await p.waitForSelector('.ranks li'); await wait(1600); await tap('[data-level=easy] .btn'); await begun(); await play(6, 0.8);
  say('친구들과 순위를 겨뤄 보세요'); await wait(1900);
}
caps.at(-1).to = (Date.now() - t0) / 1000; console.log('length', caps.at(-1).to.toFixed(1), 's, pieces left', await left());
await r.evaluate(() => m.stop()); await r.waitForFunction(() => window.out, undefined, { timeout: 30000 }); writeFileSync(TMP + 'raw.webm', Buffer.from(await r.evaluate(() => window.out), 'base64'));

// ---- captions, frame, encoding -------------------------------------------
const font = readFileSync(process.env.CAPTION_FONT ?? 'public/fonts/jua.woff2').toString('base64'), S = phone ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 }, q = await (await b.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 1 })).newPage();
const shot = async (html, file, alpha = true) => { await q.setContent(`<style>@font-face{font-family:J;src:url(data:font/ttf;base64,${font})}*{margin:0;box-sizing:border-box}body{width:${S.w}px;height:${S.h}px;font-family:J,'Malgun Gothic';color:#1e3831;word-break:keep-all}</style>${html}`); await q.evaluate(() => document.fonts.ready); await q.screenshot({ path: TMP + file, omitBackground: alpha }); };
const X = phone ? 190 : 0, Y = phone ? 390 : 0, W = Math.round(V.w * V.k), H = Math.round(V.h * V.k);
await shot(phone ? `<div style="position:absolute;inset:0;background:#dce5df"></div><div style="position:absolute;left:${X - 22}px;top:${Y - 22}px;width:${W + 44}px;height:${H + 44}px;border-radius:74px;background:#1d2b27;box-shadow:0 40px 80px rgba(30,56,49,.28)"></div>` : '<div style="position:absolute;inset:0;background:#24443c"></div>', 'bg.png', false);
if (phone) await shot(`<svg width="${W}" height="${H}" style="position:absolute;left:0;top:0"><rect width="${W}" height="${H}" rx="54" fill="#fff"/></svg>`, 'mask.png');
for (const [i, k] of caps.entries()) await shot(phone ? `<div style="position:absolute;left:70px;right:70px;top:70px;height:270px;display:grid;place-items:center;text-align:center;font-size:66px;line-height:1.3">${k.ko}</div>` : `<div style="position:absolute;left:0;right:0;bottom:0;height:90px;display:grid;place-items:center;font-size:44px;color:#f7f4ea">${k.ko}</div>`, `c${i}.png`);
await b.close();
const probe = (a) => { const r = spawnSync(FF, ['-hide_banner', '-i', TMP + 'raw.webm', '-t', '8', ...a, '-f', 'null', '-'], { encoding: 'utf8' }); return r.stderr; };
const flash = [...probe(['-vf', 'scale=16:16,signalstats,metadata=print']).matchAll(/pts_time:([\d.]+)[\s\S]*?UAVG=([\d.]+)[\s\S]*?VAVG=([\d.]+)/g)].find((m) => +m[2] > 170 && +m[3] > 170), beep = probe(['-af', 'silencedetect=noise=-40dB:d=0.3']).match(/silence_end: ([\d.]+)/);
const tv = +flash[1], ta = +beep[1], cut = tv + (caps[0].from), len = caps.at(-1).to - caps[0].from; console.log(`flash at ${tv.toFixed(3)} s, beep at ${ta.toFixed(3)} s in the raw file: sound ${((ta - tv) * 1000).toFixed(0)} ms after picture`); { const o = caps[0].from; for (const k of caps) { k.from -= o; k.to -= o; } }
const inputs = ['-i', TMP + 'raw.webm', '-loop', '1', '-i', TMP + 'bg.png', ...(phone ? ['-loop', '1', '-i', TMP + 'mask.png'] : []), ...caps.flatMap((_, i) => ['-i', `${TMP}c${i}.png`])], base = phone ? 3 : 2;
let g = `[0:a]atrim=start=${(cut + ta - tv).toFixed(3)},asetpts=PTS-STARTPTS,volume=5dB,alimiter=limit=0.9[aud];[0:v]trim=start=${cut.toFixed(3)},setpts=PTS-STARTPTS,fps=30,scale=${W}:${H}:flags=lanczos,format=rgba[v];` + (phone ? `[2:v]crop=${W}:${H}:0:0,alphaextract[k];[v][k]alphamerge[v2];[1:v]fps=30[bg];[bg][v2]overlay=${X}:${Y}:shortest=1[o0];` : `[1:v]fps=30[bg];[bg][v]overlay=0:0:shortest=1[o0];`);
caps.forEach((k, i) => { g += `[o${i}][${base + i}:v]overlay=0:0:enable='between(t,${k.from.toFixed(2)},${(k.to - 0.02).toFixed(2)})'[o${i + 1}];`; }); g += `[o${caps.length}]format=yuv420p[out]`;
execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', g, '-map', '[out]', '-map', '[aud]', '-t', len.toFixed(2), '-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-map_metadata', '-1', `${OUT}demo-${kind}.mp4`], { stdio: 'inherit' });
const ts = (s) => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ','); writeFileSync(`${OUT}demo-${kind}.srt`, caps.map((k, i) => `${i + 1}\n${ts(k.from)} --> ${ts(k.to)}\n${k.ko}\n`).join('\n'));
