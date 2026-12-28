// End-to-end checks against a running build. Independent scenarios run side by side.
// usage: node tests/e2e/run.mjs [name-filter …]   (URL=http://… to test another address)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { devices } from 'playwright';
import { launch } from '../../scripts/chrome.mjs';

const URL_ = process.env.URL ?? 'http://localhost:4173/', FIX = process.env.FIXTURES ?? '.tooling/fixtures/';
const DESK = { viewport: { width: 1360, height: 820 }, locale: 'ko-KR', acceptDownloads: true }, PHONE = { ...devices['Pixel 7'], locale: 'ko-KR' }, LAND = { ...devices['Pixel 7 landscape'], locale: 'ko-KR' }, TAB = { ...devices['iPad (gen 7)'], defaultBrowserType: undefined, locale: 'ko-KR' };
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Starts a game from a bundled picture through the real screens. */
async function begin(p, { art = 'balloons', n = 9, rot = '없음', options = {} } = {}) {
  await p.goto(URL_); await p.evaluate((o) => { const k = 'pbp:settings', s = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...s, ...o })); }, options.settings ?? {});
  await p.reload(); await p.goto(`${URL_}#/setup?art=${art}`); await setup(p, n, rot);
}
async function setup(p, n, rot) {
  await p.evaluate(() => { window.__play = undefined; }); // so that ready() waits for the new game, not the last one
  await p.getByLabel('직접').fill(String(n)); await p.getByRole('radio', { name: rot, exact: true }).click(); await p.getByRole('button', { name: '퍼즐 시작' }).click(); await ready(p);
}
async function ready(p) { await p.waitForFunction(() => window.__play && !document.querySelector('.veil')); await p.waitForFunction(() => { const s = __play.game.state(); return s.groups.length === 1 || s.groups.some((g) => g.x || g.y || g.tray); }); await p.waitForTimeout(1700); }

/** Next useful drag in screen pixels, computed from the live board. */
const plan = (p) => p.evaluate(() => {
  const P = window.__play, g = P.game, pz = g.pz, S = (w) => [w[0] * P.cam.zoom + P.cam.x, w[1] * P.cam.zoom + P.cam.y];
  const area = P.area(), inside = ([x, y]) => x > area.x + 8 && y > area.y + 8 && x < area.x + area.w - 8 && y < area.y + area.h - 8;
  if (g.groups.size === 1) return null;
  const list = [];
  for (const a of g.groups.values()) if (!a.locked && a.pieces.length === 1) {
    const id = a.pieces[0], q = pz.pieces[id];
    const n = q.loop.map((s) => pz.edges[Math.abs(s) - 1]).filter((e) => e.b >= 0).map((e) => (e.a === id ? e.b : e.a)).map((o) => g.group(o)).find((k) => k.locked || k.pieces.length > 1);
    const to = n ? g.map(n, q.cx, q.cy) : [q.cx, q.cy];
    let from; if (a.tray) { const i = P.trayItems().indexOf(id); from = P.slot(i); } else from = S(g.map(a, q.cx, q.cy));
    list.push({ id, from, to: S(to), r: a.r, want: n ? n.r : 0, tray: a.tray, ok: (a.tray ? from[0] < innerWidth - 12 && P.trayHit(...from) === id : inside(from) && P.hit(...from) === id) && inside(S(to)) });
  }
  return list.find((x) => x.ok) ?? { stuck: list.length };
});
const left = (p) => p.evaluate(() => __play.game.groups.size);

async function solveMouse(p, turn) {
  for (let i = 0; i < 400; i++) {
    // a hidden friend that popped up is caught first, as it takes the press
    const pal = await p.evaluate(() => document.querySelector('.friend:not(.got)')?.getBoundingClientRect().toJSON()); if (pal) { await p.mouse.click(pal.x + pal.width / 2, pal.y + pal.height / 2); await p.waitForFunction(() => !document.querySelector('.friend:not(.got)')); }
    const s = await plan(p); if (!s) return; assert(!s.stuck, `no reachable piece, ${s.stuck} left`);
    const before = await left(p);
    await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move((s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2, { steps: 2 });
    if (turn) for (let d = ((s.want - s.r) % 360 + 360) % 360; d >= turn / 2 && 360 - d >= turn / 2; d -= turn) await p.keyboard.press('e');
    // step beside the grip point: rotation turned the piece around the pointer
    await p.mouse.move(s.to[0] + 2, s.to[1] - 2, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(110);
    // without neighbours in place yet, a piece snaps to its own spot instead of joining
    assert((await left(p)) < before || await p.evaluate((id) => __play.game.group(id).locked, s.id), `piece ${s.id} did not connect`);
  }
}
async function finger(p) {
  const c = await p.context().newCDPSession(p), send = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  return { down: (...q) => send('touchStart', q), move: (...q) => send('touchMove', q), up: (...q) => send('touchEnd', q) };
}

const T = {
  async 'mouse-solve-quarter-turns'(p) {
    await begin(p, { n: 12, rot: '90°', art: 'wave' });
    await solveMouse(p, 90);
    await p.waitForSelector('.result', { timeout: 8000 });
    assert.equal(await p.locator('.result h1').innerText(), '완성!');
    await p.getByRole('button', { name: '원본과 비교' }).click(); await p.waitForFunction(() => /차이: \d/.test(document.querySelector('[data-testid=audit]')?.textContent ?? ''));
    assert.match(await p.locator('[data-testid=audit]').innerText(), /차이: 0 · 빈틈 0 · 겹침 0/);
    await p.screenshot({ path: '.tooling/shots/e2e-compare.png' });
    const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: '그림 저장' }).click()]);
    assert.equal(sha(await readFile(await d.path())), sha(await readFile('public/art/wave.webp')), 'download is the original file');
    await p.getByRole('button', { name: '홈' }).click(); await p.goto(URL_ + '#/library'); await p.waitForSelector('.frames figure'); await p.goto(URL_ + '#/records'); await p.waitForSelector('.medals li.got');
  },
  async 'mouse-solve-64'(p) { await begin(p, { n: 64, art: 'harvesters' }); await solveMouse(p, 0); await p.waitForSelector('.result', { timeout: 8000 }); const s = await p.evaluate(() => __play.stats); assert(s.moves >= 40 && s.joins >= 63, JSON.stringify(s)); },
  async 'free-rotation'(p) {
    await begin(p, { n: 9, rot: '자유' });
    for (let i = 0; i < 40; i++) {
      const s = await plan(p); if (!s) break; assert(!s.stuck);
      await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(s.to[0] + 9, s.to[1] + 9, { steps: 3 });
      const d = ((s.want - s.r) % 360 + 540) % 360 - 180; for (let k = Math.round(Math.abs(d) / 7.5); k > 0; k--) await p.mouse.wheel(0, d > 0 ? 100 : -100);
      await p.mouse.move(...s.to, { steps: 2 }); await p.mouse.up(); await p.waitForTimeout(110);
    }
    assert.equal(await left(p), 1);
  },
  async 'turn-handle'(p) {
    await begin(p, { n: 9, rot: '45°' }); const s = await plan(p); await p.mouse.click(...s.from); await p.waitForTimeout(500);
    const h = await p.locator('.handle button').boundingBox(), r0 = await p.evaluate((i) => __play.game.group(i).r, s.id); assert(h, 'handle visible');
    const x = h.x + h.width / 2, y = h.y + h.height / 2, dx = x - s.from[0], dy = y - s.from[1]; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(s.from[0] - dy, s.from[1] + dx, { steps: 8 }); await p.mouse.up();
    const r1 = await p.evaluate((i) => __play.game.group(i).r, s.id); assert.equal((r1 - r0 + 360) % 360, 90);
    await p.mouse.dblclick(...s.from); assert.equal(((await p.evaluate((i) => __play.game.group(i).r, s.id)) - r1 + 360) % 360, 45, 'double click turns once');
  },
  async 'touch-solve-from-tray'(p) {
    await begin(p, { n: 9, options: { settings: { options: { start: 'tray' } } } }); const f = await finger(p);
    for (let i = 0; i < 40; i++) {
      const s = await plan(p); if (!s) break;
      if (s.stuck) { const y = await p.evaluate(() => __play.slot(0)[1]); await f.down([300, y]); for (let k = 1; k <= 8; k++) await f.move([300 - k * 25, y]); await f.up(); await p.waitForTimeout(500); continue; } // swipe the tray along
      await f.down(s.from); for (let k = 1; k <= 6; k++) await f.move([s.from[0] + ((s.to[0] - s.from[0]) * k) / 6, s.from[1] + ((s.to[1] - s.from[1]) * k) / 6]);
      await p.waitForTimeout(260); const gap = await p.evaluate(() => { const h = __play.held; return h ? __play.touchGap(__play.ptrs.get(h.id)) : 0; });
      await f.move([s.to[0], s.to[1] + gap]); await p.waitForTimeout(40); if (i === 3) await p.screenshot({ path: '.tooling/shots/e2e-touch.png' }); await f.up(); await p.waitForTimeout(150);
    }
    assert.equal(await left(p), 1); await p.waitForSelector('.result', { timeout: 8000 }); await p.waitForTimeout(700); await p.screenshot({ path: '.tooling/shots/e2e-touch-done.png' });
  },
  async 'touch-pinch-pan-twist'(p) {
    await begin(p, { n: 9, rot: '90°', options: { settings: { options: { start: 'table' } } } }); const f = await finger(p), cam = () => p.evaluate(() => ({ ...__play.cam }));
    const a = await cam(), mid = await p.evaluate(() => { const P = __play; return [P.pz.w / 2 * P.cam.zoom + P.cam.x, P.pz.h / 2 * P.cam.zoom + P.cam.y]; });
    await f.down([mid[0] - 20, mid[1]]); await f.down([mid[0] - 20, mid[1]], [mid[0] + 20, mid[1]]); for (let k = 1; k <= 5; k++) await f.move([mid[0] - 20 - k * 8, mid[1]], [mid[0] + 20 + k * 8, mid[1]]); await f.up();
    const b = await cam(); assert(Math.abs(b.zoom / a.zoom - 3) < 0.4 || b.zoom / a.zoom > 1.6, `zoom ${b.zoom / a.zoom}`); assert.equal(await p.evaluate(() => visualViewport.scale), 1, 'page itself did not zoom'); assert.equal(await p.evaluate(() => scrollY), 0);
    await p.evaluate(() => __play.fit('all', 0)); await p.waitForTimeout(200);
    const s = await plan(p), r0 = s.r; await f.down(s.from); for (let k = 1; k <= 4; k++) { await f.move([s.from[0] + k * 6, s.from[1]]); } await p.waitForTimeout(260);
    const o = [s.from[0] + 24, s.from[1]], R = o[0] > 300 ? -90 : 90; await f.down(o, [o[0] + R, o[1]]); for (let k = 1; k <= 9; k++) await f.move(o, [o[0] + R * Math.cos((k * Math.PI) / 18), o[1] + R * Math.sin((k * Math.PI) / 18)]);
    const r1 = await p.evaluate((i) => __play.game.group(i).r, s.id); assert.equal((r1 - r0 + 360) % 360, 90, `twist ${r0}->${r1}`); await f.up();
  },
  async 'tray-hold-stays-put'(p) {
    // resting a piece right above the tray must not scroll the board away; pushing into the edge later must
    await begin(p, { n: 16, options: { settings: { options: { start: 'tray' } } } }); const f = await finger(p), cam = () => p.evaluate(() => __play.cam.y), s = await plan(p), y0 = await cam(), a = await p.evaluate(() => __play.area());
    await f.down(s.from); for (let k = 1; k <= 6; k++) await f.move([s.from[0], s.from[1] - k * 9]); await p.waitForTimeout(900); assert.equal(await cam(), y0, 'board stays');
    await f.move([200, a.y + a.h / 2]); await p.waitForTimeout(80); await f.move([200, a.y + a.h - 3]); await p.waitForTimeout(500); assert.notEqual(await cam(), y0, 'pushing against the edge scrolls'); await f.up();
  },
  async 'wrong-neighbours-never-join'(p) {
    await begin(p, { n: 25 });
    const r = await p.evaluate(async () => {
      // through the real drop path: every pair of non-neighbours, laid edge to edge
      const P = __play, g = P.game, pz = g.pz, adj = new Set(pz.edges.filter((e) => e.b >= 0).flatMap((e) => [`${e.a},${e.b}`, `${e.b},${e.a}`])); let tried = 0, joined = 0; const start = JSON.stringify(g.state());
      for (let a = 0; a < 25; a++) for (let b = 0; b < 25; b++) if (a !== b && !adj.has(`${a},${b}`)) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        g.load(JSON.parse(start)); const B = g.group(b), q = pz.pieces[b], [x, y] = g.map(B, q.cx, q.cy), A = g.group(a); for (const o of g.groups.values()) if (o !== A && o !== B) o.x += 1e6;
        g.place(A, pz.pieces[a].cx, pz.pieces[a].cy, x + dx * (pz.w / 5), y + dy * (pz.h / 5)); tried++; if (P.settle(A, A.pieces)) joined++;
      } return { tried, joined };
    });
    assert(r.tried > 1000); assert.equal(r.joined, 0);
  },
  async 'group-move-undo-tray-hint'(p) {
    await begin(p, { n: 16, options: { settings: { options: { boardSnap: false, start: 'table' } } } });
    // build a pair away from the board, then drag it as one body
    const pair = await p.evaluate(() => { const P = __play, g = P.game, e = P.pz.edges.find((k) => k.b >= 0), S = (w) => [w[0] * P.cam.zoom + P.cam.x, w[1] * P.cam.zoom + P.cam.y]; for (const k of g.groups.values()) if (k.pieces[0] !== e.a && k.pieces[0] !== e.b) P.game.toTray(k.pieces[0]); P.view.compact(P.order()); P.wake(); const A = P.pz.pieces[e.a], B = P.pz.pieces[e.b]; return { a: e.a, b: e.b, from: S(g.map(g.group(e.a), A.cx, A.cy)), to: S(g.map(g.group(e.b), A.cx, A.cy)), b2: S(g.map(g.group(e.b), B.cx, B.cy)) }; });
    await p.mouse.move(...pair.from); await p.mouse.down(); await p.mouse.move(pair.to[0] + 3, pair.to[1] + 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150);
    assert.deepEqual(await p.evaluate(({ a, b }) => __play.game.group(a) === __play.game.group(b), pair), true, 'pair joined');
    const pos = () => p.evaluate(({ a, b }) => { const g = __play.game, q = __play.pz.pieces; return [a, b].map((i) => g.map(g.group(i), q[i].cx, q[i].cy)); }, pair), q0 = await pos();
    await p.mouse.move(...pair.b2); await p.mouse.down(); await p.mouse.move(pair.b2[0] + 90, pair.b2[1] + 60, { steps: 5 }); await p.mouse.up(); const q1 = await pos(), z = await p.evaluate(() => __play.cam.zoom);
    for (const i of [0, 1]) assert(Math.abs((q1[i][0] - q0[i][0]) * z - 90) < 1 && Math.abs((q1[i][1] - q0[i][1]) * z - 60) < 1, 'both moved together');
    await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); assert.equal(await left(p), 16); await p.keyboard.press('Control+y'); assert.equal(await left(p), 15);
    await p.keyboard.press('h'); assert.equal(await p.evaluate(() => __play.stats.hints), 1);
    await p.getByRole('button', { name: '메뉴' }).click(); await p.getByRole('button', { name: '트레이에 모두 담기' }).click(); await p.waitForTimeout(700); assert.equal(await p.evaluate(() => __play.game.tray.length), 14);
    await p.keyboard.press('b'); assert(await p.evaluate(() => __play.trayItems().every((i) => __play.pz.pieces[i].rim))); await p.keyboard.press('b');
    await p.screenshot({ path: '.tooling/shots/e2e-tray.png' });
    await p.getByRole('button', { name: '메뉴' }).click(); await p.getByRole('button', { name: '테이블에 모두 꺼내기' }).click(); await p.waitForTimeout(700); assert.equal(await p.evaluate(() => __play.game.tray.length), 0);
  },
  async 'save-restore-many'(p) {
    const ids = [], states = [];
    for (const [art, n, rot] of [['lion', 25, '자유'], ['wave', 9, '없음'], ['lion', 25, '자유']]) {
      await begin(p, { art, n, rot }); await p.evaluate(() => { const P = __play, g = P.game; for (const i of [1, 2]) { g.moveBy(g.group(i), 33.25, -20.5); } g.toTray(3); P.stats.moves = 7; P.onChange(); }); await p.waitForTimeout(800);
      ids.push(await p.evaluate(() => location.hash)); states.push(await p.evaluate(() => JSON.stringify([__play.game.state(), __play.pz.edges.map((e) => [...e.pts])])));
    }
    assert.notEqual(JSON.parse(states[0])[1].join(), JSON.parse(states[2])[1].join(), 'same picture, new cut');
    for (let i = 0; i < 3; i++) { await p.goto('about:blank'); await p.goto(URL_ + ids[i]); await ready(p); assert.equal(await p.evaluate(() => JSON.stringify([__play.game.state(), __play.pz.edges.map((e) => [...e.pts])])), states[i], `game ${i} restored exactly`); assert.equal(await p.evaluate(() => __play.stats.moves), 7); }
    // a change right before the page dies must survive as well
    await p.evaluate(() => { __play.game.moveBy(__play.game.group(5), 111, 0); dispatchEvent(new Event('pagehide')); }); const s = await p.evaluate(() => JSON.stringify(__play.game.state())); await p.reload(); await ready(p); assert.equal(await p.evaluate(() => JSON.stringify(__play.game.state())), s);
    await p.getByRole('button', { name: '저장하고 나가기' }).click(); await p.waitForSelector('.shelf .card'); assert.equal(await p.locator('.shelf .card').count(), 3); await p.waitForTimeout(400); await p.screenshot({ path: '.tooling/shots/e2e-shelf.png' });
  },
  async 'upload-formats'(p) {
    await p.goto(URL_);
    for (const [f, w, h] of [['landscape.jpg', 1800, 1200], ['portrait.webp', 1200, 1800], ['square.png', 1000, 1000], ['alpha.png', 900, 700], ['low.png', 1200, 900], ['exif6.jpg', 600, 400], ['photo.heic', 1000, 750]]) {
      await p.setInputFiles('[data-testid=file]', FIX + f); await p.waitForSelector('.edit .info', { timeout: 30000 }); assert.match(await p.locator('.info span').innerText(), new RegExp(`^${w} × ${h} `), f);
      if (f === 'exif6.jpg') { const c = await p.evaluate(() => { const c = document.querySelector('.crop-wrap canvas'), g = c.getContext('2d'), at = (x) => [...g.getImageData(c.width * x, c.height / 2, 1, 1).data]; return [at(0.25), at(0.75)]; }); assert(c[0][0] > 180 && c[1][2] > 180, 'upright: red left, blue right'); }
      await p.getByRole('button', { name: '다른 사진' }).click(); await p.waitForSelector('.home');
    }
    for (const [f, msg] of [['broken.jpg', '손상'], ['notes.jpg', '형식'], ['empty.png', '빈 파일']]) { await p.setInputFiles('[data-testid=file]', FIX + f); await p.waitForFunction((m) => document.querySelector('.toast.bad')?.textContent.includes(m), msg); }
  },
  async 'upload-huge-exact'(p) {
    await p.goto(URL_); await p.setInputFiles('[data-testid=file]', FIX + 'huge.jpg'); await p.waitForSelector('.edit .info', { timeout: 30000 }); assert.match(await p.locator('.info span').innerText(), /^8000 × 6000 /); await p.getByRole('button', { name: '다음', exact: true }).click(); await setup(p, 100, '없음');
    const a = await p.evaluate(() => __play.view.audit()); assert.deepEqual([a.width, a.missing, a.differing, a.mae], [4096, 0, 0, 0]); assert(a.twice <= 12, `${a.twice} pixels painted twice`); /* a graphics card may round a seam so that a pixel or two is painted by both sides, in the same colour */ assert(Math.abs(a.ssim - 1) < 1e-9);
  },
  async 'crop-and-transparent'(p) {
    await p.goto(URL_); await p.setInputFiles('[data-testid=file]', FIX + 'alpha.png'); await p.getByRole('radio', { name: '잘라서 쓰기' }).click(); await p.getByRole('radio', { name: '1:1' }).click(); await p.getByRole('button', { name: '오른쪽으로 돌리기' }).click(); await p.screenshot({ path: '.tooling/shots/e2e-crop.png' }); { const r = await p.evaluate(() => { const b = document.querySelector('.crop').getBoundingClientRect(); return b.width / b.height; }); assert(Math.abs(r - 1) < 0.01, `1:1 frame after turning is ${r}`); } await p.getByRole('radio', { name: '원본 그대로' }).click(); await p.getByRole('button', { name: '왼쪽으로 돌리기' }).click(); await p.getByRole('button', { name: '다음', exact: true }).click(); await setup(p, 25, '없음');
    const a = await p.evaluate(() => __play.view.audit()); assert.deepEqual([a.width, a.height, a.missing, a.twice, a.differing], [900, 700, 0, 0, 0]); await p.screenshot({ path: '.tooling/shots/e2e-alpha.png' });
  },
  async 'share-file-and-link'(p, c) {
    await begin(p, { n: 30, art: 'irises', rot: '45°' }); await p.evaluate(() => { __play.game.toTray(4); __play.onChange(); }); await p.waitForTimeout(700); const s = await p.evaluate(() => [JSON.stringify(__play.pz.edges.map((e) => [...e.pts])), JSON.stringify(__play.game.state())]);
    await p.evaluate(() => { navigator.canShare = undefined; }); const files = {};
    for (const [k, n] of [['cut', '이 조각 그대로'], ['progress', '진행 상황까지'], ['picture', '그림과 설정만']]) { await p.getByRole('button', { name: '메뉴' }).click(); await p.getByRole('button', { name: '친구에게 보내기' }).click(); const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: n }).click()]); files[k] = await readFile(await d.path()); await p.waitForTimeout(200); }
    // a friend's browser
    const c2 = await c.browser().newContext(DESK), q = await c2.newPage(); await q.goto(URL_);
    const open = async (buf) => { await q.goto(URL_); await q.waitForSelector('.home'); await q.setInputFiles('[data-testid=pbp]', { name: 'x.pbp', mimeType: 'application/octet-stream', buffer: buf }); }, get = () => q.evaluate(() => [JSON.stringify(__play.pz.edges.map((e) => [...e.pts])), JSON.stringify(__play.game.state())]);
    await open(files.progress); await ready(q); assert.deepEqual(await get(), s, 'progress file restores everything'); await open(files.cut); await q.waitForFunction(() => location.hash.startsWith('#/play')); await ready(q); assert.equal((await get())[0], s[0], 'same cut'); await open(files.picture); await q.waitForFunction(() => location.hash.startsWith('#/play')); await ready(q); assert.notEqual((await get())[0], s[0], 'new cut'); assert.equal(await q.evaluate(() => __play.pz.pieces.length), 30);
    const bad = Buffer.from(files.cut); bad.writeInt16LE(-3000, bad.length - (await stat('public/art/irises.webp')).size - 4000); await open(bad.subarray(0, bad.length - 10)); await q.waitForSelector('.toast.bad');
    await q.goto(URL_ + '#/new?art=lion&count=97&rotation=quarter&shape=angular&complexity=3&mode=free'); await q.reload(); await q.waitForSelector('.setup'); assert.equal(await q.getByLabel('직접').inputValue(), '97'); await q.getByRole('button', { name: '퍼즐 시작' }).click(); await ready(q); assert.deepEqual(await q.evaluate(() => [__play.pz.pieces.length, __play.pz.shape, __play.opt.rotation]), [97, 'angular', 'quarter']); await c2.close();
  },
  async 'modes'(p) {
    await p.goto(URL_ + '#/setup?art=andes'); await p.getByRole('radio', { name: '기록 도전' }).click(); await setup(p, 9, '없음'); assert.equal(await p.getByRole('button', { name: '힌트' }).count(), 0); assert.equal(await p.getByRole('button', { name: '원본 보기' }).count(), 0);
    await p.goto(URL_ + '#/setup?art=andes'); await p.getByRole('radio', { name: '시간 제한' }).click(); await setup(p, 9, '없음'); await p.evaluate(() => { __play.stats.ms = 20 * 60000 - 900; }); await p.waitForSelector('text=시간이 다 됐어요', { timeout: 4000 }); await p.getByRole('button', { name: '제한 없이 계속' }).click(); await p.waitForTimeout(500); assert.equal(await p.locator('dialog[open]').count(), 0);
    const t0 = await p.evaluate(() => __play.elapsed()); await p.getByRole('button', { name: '메뉴' }).click(); const t1 = await p.evaluate(() => __play.elapsed()); await p.waitForTimeout(600); assert.equal(await p.evaluate(() => __play.elapsed()), t1, 'clock stops in the menu'); assert(t1 >= t0);
  },
  async 'challenge-same-for-all'(p, c) {
    const turns = () => JSON.stringify([__play.pz.edges.map((e) => [...e.pts]), __play.pz.pieces.map((q) => __play.game.group(q.id).r)]);
    await p.goto(URL_); await p.click('.daily'); await p.click('[data-level=hard] .btn'); await ready(p); const cut = await p.evaluate(turns); assert.equal(await p.getByRole('button', { name: '힌트' }).count(), 0, 'no hints');
    const c2 = await c.browser().newContext({ ...PHONE, locale: 'en-US', colorScheme: 'dark' }), q = await c2.newPage(); await q.goto(URL_); assert.match(await q.locator('h1').innerText(), /Which picture/); await q.click('.daily'); await q.click('[data-level=hard] .btn'); await ready(q);
    assert.equal(await q.evaluate(turns), cut, 'everyone gets the same cut and the same turns'); await q.screenshot({ path: '.tooling/shots/e2e-dark.png' }); await c2.close();
    await p.getByRole('button', { name: '메뉴' }).click(); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.board')).filter), 'blur(22px)', 'no studying the board while the clock stands still'); await p.getByRole('button', { name: '닫기' }).click();
    // leaving and returning continues the same attempt
    await p.waitForTimeout(700); await p.getByRole('button', { name: '저장하고 나가기' }).click(); await p.waitForSelector('.home'); await p.goto(URL_ + '#/challenge'); await p.locator('[data-level=hard] .btn', { hasText: '이어 하기' }).click(); await ready(p); assert(await p.evaluate(() => __play.elapsed()) >= 600);
  },
  async 'browser-back-saves'(p) {
    await begin(p, { n: 16, art: 'wave' }); await p.evaluate(() => { __play.stats.ms += 60000; __play.hint(); history.back(); }); await p.waitForFunction(() => !document.querySelector('.play')); await p.goto(URL_); await p.locator('.card.game .shot').click(); await ready(p);
    assert.equal(await p.evaluate(() => __play.stats.hints), 1, 'the hint is remembered'); assert(await p.evaluate(() => __play.elapsed()) >= 60000, 'so is the time');
    // starting over must not bring the dropped game back
    await p.getByRole('button', { name: '메뉴' }).click(); await p.getByRole('button', { name: '새로 잘라 다시 시작' }).click(); await p.locator('dialog').last().getByRole('button', { name: '다시 시작' }).click(); await p.waitForFunction(() => window.__play?.stats.hints === 0 && !document.querySelector('.veil')); await p.goto(URL_ + '#/'); await p.waitForSelector('.card.game'); assert.equal(await p.locator('.card.game').count(), 1);
  },
  async 'ranking-by-link'(p, c) {
    await c.grantPermissions(['clipboard-read', 'clipboard-write']); await p.goto(URL_ + '#/challenge'); await p.getByLabel('순위에 보일 이름').fill('가나 수달'); await p.keyboard.press('Enter');
    await p.click('[data-level=easy] .btn'); await ready(p); await p.evaluate(() => { __play.stats.ms += 20000; }); await solveMouse(p, 0); await p.waitForSelector('.result .ranks .me', { timeout: 9000 });
    assert.match(await p.locator('.pay').innerText(), /챌린지 ×1.25/); await p.getByRole('button', { name: '순위 보내기' }).click(); await p.waitForSelector('text=링크를 복사했어요'); const link = (await p.evaluate(() => navigator.clipboard.readText())).split('\n').pop();
    const c2 = await c.browser().newContext(DESK), q = await c2.newPage(); await q.goto(link); await q.waitForSelector('text=1명의 기록을 순위에 더했어요'); assert.match(await q.locator('.ranks').innerText(), /가나 수달/); assert.equal(await q.locator('.ranks .me').count(), 0);
    await q.click('[data-level=easy] .btn'); await ready(q); await q.evaluate(() => { __play.stats.ms += 90000; }); await solveMouse(q, 0); await q.waitForSelector('.result .ranks .me', { timeout: 9000 }); assert.deepEqual(await q.locator('.result .ranks li').evaluateAll((l) => l.map((x) => x.classList.contains('me'))), [false, true], 'the slower time comes second');
    const old = link.split('d=')[0] + 'd=' + Buffer.from(JSON.stringify([1, '2026-12-20', 'easy', [['aaaaaaaa', '옛 친구', 90000, 30]]])).toString('base64url'); await q.goto(old); await q.waitForSelector('text=2026-12-20 챌린지'); await q.getByRole('button', { name: '오늘의 챌린지로' }).click(); await q.waitForSelector('text=다음 챌린지까지');
    await q.goto(URL_ + '#/rank?d=broken'); await q.waitForSelector('.toast.bad'); await c2.close();
  },
  async 'ranking-server'(p, c) {
    if (!process.env.RANK_APP) { console.log('      skipped: needs RANK_APP, a build with VITE_RANK_URL'); return; }
    const c2 = await c.browser().newContext(DESK), q = await c2.newPage();
    for (const [x, name, more] of [[p, '빠른 수달', 9000], [q, '느린 거북이', 13000]]) {
      await x.goto(process.env.RANK_APP + '#/challenge'); await x.getByLabel('순위에 보일 이름').fill(name); await x.keyboard.press('Enter'); assert.equal(await x.getByRole('switch').isChecked(), false, 'nothing is sent without consent'); await x.getByText('전체 순위에 참여').click();
      await x.click('[data-level=easy] .btn'); await ready(x); await x.waitForTimeout(more); /* at a human pace: faster results are refused */ await solveMouse(x, 0); await x.waitForSelector('text=/전체 \\d명 중 \\d위/', { timeout: 9000 });
    }
    await q.goto(process.env.RANK_APP + '#/challenge'); await q.waitForSelector('.ranks .me'); assert.deepEqual(await q.locator('.ranks li b').evaluateAll((l) => l.map((x) => x.firstChild.textContent)), ['빠른 수달', '느린 거북이']);
    await q.getByRole('button', { name: '내 기록 지우기' }).click(); await q.locator('dialog').getByRole('button', { name: '내 기록 지우기' }).click(); await q.waitForSelector('text=순위 서버에서 지웠어요'); await p.goto(process.env.RANK_APP + '#/challenge'); await p.reload(); await p.waitForSelector('.ranks .me'); assert.equal(await p.locator('.ranks li').count(), 1); await p.getByRole('button', { name: '내 기록 지우기' }).click(); await p.locator('dialog').getByRole('button', { name: '내 기록 지우기' }).click(); await p.waitForSelector('text=순위 서버에서 지웠어요'); await c2.close(); // leaves nothing behind for the next run
  },
  async 'photo-or-theme'(p) {
    await p.goto(URL_); await p.waitForSelector('.two svg image'); assert.equal(await p.locator('.two button').count(), 2, 'two ways to begin'); assert.equal(await p.locator('[data-art]').count(), 0, 'no wall of pictures on the first screen');
    assert(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'everything fits without scrolling');
    const size = p.viewportSize(); for (const [width, height] of [[844, 390], [390, 844], [320, 568]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(250); const r = await p.locator('.two button[data-testid]').evaluateAll((l) => l.map((x) => { const t = x.querySelector('b').getBoundingClientRect(), bar = document.querySelector('.tabs').getBoundingClientRect(); return t.top >= 0 && t.bottom <= bar.top && t.left >= 0 && t.right <= innerWidth; })); assert.deepEqual(r, [true, true], `both ways in are visible at ${width}x${height}`); } await p.setViewportSize(size);
    // no photo: a theme first, then three pictures of it at a time
    await p.getByTestId('none').click(); await p.waitForSelector('.themes [data-theme-id=space]'); assert.equal(await p.locator('.themes [data-theme-id]').count(), 8); assert.equal(await p.locator('[data-art]').count(), 0); await p.locator('.themes [data-theme-id=space]').click(); await p.waitForSelector('[data-art]');
    const ids = () => p.locator('[data-art]').evaluateAll((l) => l.map((x) => x.dataset.art));
    for (const th of ['nature', 'animals', 'flowers', 'sea', 'space', 'food', 'city', 'painting']) {
      await p.locator(`.switch [data-theme-id=${th}]`).click(); await p.waitForSelector(`.switch [data-theme-id=${th}].on`); await p.waitForSelector('[data-art]'); const a = await ids(); assert.equal(a.length, 3, `${th}: three at a time`);
      assert(await p.locator('.prints img').first().evaluate(async (i) => { await i.decode(); return i.naturalWidth > 200; })); await p.getByRole('button', { name: '다른 사진 보기' }).click(); assert((await ids()).some((x) => !a.includes(x)), `${th}: others are others`);
    }
    await p.getByRole('button', { name: '뒤로' }).click(); await p.waitForSelector('.themes'); await p.locator('.themes [data-theme-id=animals]').click(); await p.waitForSelector('[data-art]');
    await p.getByRole('button', { name: '다른 사진 보기' }).click(); const same = await ids(); await p.locator('[data-art]').nth(1).click(); await p.waitForSelector('.setup'); await p.goBack(); await p.waitForSelector('[data-art]'); assert.deepEqual(await ids(), same, 'the same three after coming back'); await p.locator('[data-art]').first().click(); await setup(p, 9, '없음'); assert.equal(await p.evaluate(() => __play.pz.pieces.length), 9);
    // solved pictures step back behind the new ones
    await p.goto(URL_ + '#/setup?art=fox'); await setup(p, 9, '없음'); await solveMouse(p, 0); await p.waitForSelector('.result'); await p.goto(URL_ + '#/pick/animals'); await p.waitForSelector('[data-art]'); assert(!(await ids()).includes('fox'));
    // an own photo: one press opens the file window
    await p.goto(URL_); const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.getByTestId('mine').click()]); await ch.setFiles('public/art/irises.webp'); await p.waitForSelector('.edit'); await p.getByRole('button', { name: '다른 사진' }).click(); await p.waitForSelector('.two');
  },
  async 'shop'(p) {
    await p.goto(URL_); await p.waitForFunction(() => JSON.parse(localStorage.getItem('pbp:wallet') ?? '{}').welcomed); await p.evaluate(() => localStorage.setItem('pbp:wallet', JSON.stringify({ coins: 500, welcomed: true }))); await p.goto(URL_ + '#/shop'); await p.reload(); await p.waitForFunction(() => document.querySelectorAll('.goods img').length > 5);
    await p.click('[data-item="join:petal"]'); await p.getByRole('button', { name: '사기' }).click(); await p.waitForSelector('[data-item="join:petal"].worn'); assert.match(await p.locator('.purse').innerText(), /420/); await p.click('[data-item="join:galaxy"]'); assert(await p.getByRole('button', { name: '사기' }).isDisabled()); await p.waitForSelector('text=480코인이 더 필요해요');
    await p.getByRole('radio', { name: '테이블보' }).click(); await p.click('[data-item="cloth:wood"]'); await p.getByRole('button', { name: '사기' }).click(); await p.reload(); assert.match(await p.locator('.purse').innerText(), /180/);
    await p.goto(URL_ + '#/setup?art=wave'); await setup(p, 9, '없음'); assert.deepEqual(await p.evaluate(() => [__play.opt.joinFx, __play.opt.cloth]), ['petal', 1]); const s = await plan(p); await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(...s.to, { steps: 4 }); await p.mouse.up(); await p.waitForFunction(() => __play.view.fx.count > 10);
    await p.goto(URL_ + '#/settings'); await p.getByRole('button', { name: '모두 지우기' }).click(); await p.locator('dialog').getByRole('button', { name: '모두 지우기' }).click(); await p.waitForFunction(() => /^0$/.test(document.querySelector('.purse').innerText.trim()));
  },
  async 'coins-for-solving'(p) {
    const pay = async (hints) => { await p.goto(URL_ + '#/setup?art=wave'); await setup(p, 16, '없음'); await p.evaluate(() => { __play.lucky = -1; __play.hider = -1; }); const zoom = await p.evaluate(() => __play.cam.zoom); for (let i = 0; i < hints; i++) { await p.getByRole('button', { name: '힌트' }).click(); await p.waitForTimeout(80); } await p.waitForTimeout(500); assert(await p.evaluate(() => __play.cam.zoom) <= zoom * 1.001, 'a hint never zooms in'); await solveMouse(p, 0); await p.waitForSelector('.pay', { timeout: 9000 }); await p.waitForTimeout(1100); return p.locator('.pay').innerText(); };
    const none = await pay(0), many = await pay(9), num = (t) => +t.match(/기본 (\d+)/)[1]; assert.match(none, /힌트 없이 ×1.5/); assert.match(many, /힌트 9번 ×0.6/); assert.equal(num(none), num(many));
    const w = await p.evaluate(() => JSON.parse(localStorage.getItem('pbp:wallet'))); assert.equal(w.coins, [none, many].reduce((s, t) => s + +t.match(/\+\s*(\d+)/)[1], 0), 'the purse holds what the results showed');
    await p.locator('.next').click(); await p.waitForSelector('.setup');
  },
  async 'hidden-friend'(p) {
    await begin(p, { n: 25, art: 'wave' }); const s = await plan(p), had = await p.evaluate((id) => { __play.hider = id; return JSON.parse(localStorage.getItem('pbp:wallet') ?? '{}').coins ?? 0; }, s.id);
    await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(s.from[0] + 60, s.from[1] + 30, { steps: 4 }); await p.mouse.up(); await p.waitForSelector('.friend'); await p.waitForTimeout(500); await p.screenshot({ path: '.tooling/shots/e2e-friend.png' }); await p.locator('.friend').click(); await p.waitForSelector('text=새 친구를 찾았어요');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('pbp:wallet')).coins), had + 25); await p.waitForTimeout(1300); await p.goto(URL_ + '#/records'); await p.waitForSelector('.friends li.got'); assert.equal(await p.locator('.friends li.got').count(), 1);
    await p.goto(URL_); await p.locator('.top .logo').click({ clickCount: 7 }); await p.waitForSelector('text=비밀을 찾았어요');
  },
  async 'hint-keeps-the-table-in-view'(p) {
    const seen = () => p.evaluate(() => { const P = __play, g = P.game, a = P.area(), q = P.hintPair ? [P.hintPair.a, P.hintPair.b] : [], on = (id) => { const c = g.pz.pieces[id], [x, y] = P.toScreen(...g.map(g.group(id), c.cx, c.cy)); return x > a.x && y > a.y && x < a.x + a.w && y < a.y + a.h; }; return { all: g.pz.pieces.every((c) => on(c.id)), pair: q.length === 2 && q.every(on), zoom: P.cam.zoom, x: P.cam.x }; });
    const hint = () => p.getByRole('button', { name: '힌트' }).click();
    // asked for while the view is still pulling back from the picture to the whole table
    for (let k = 0; k < 3; k++) {
      await p.goto(URL_ + '#/setup?art=wave'); await p.evaluate(() => { window.__play = undefined; }); await p.getByLabel('직접').fill('16'); await p.getByRole('radio', { name: '없음', exact: true }).click(); await p.getByRole('button', { name: '퍼즐 시작' }).click();
      await p.waitForFunction(() => window.__play && !document.querySelector('.veil')); if (await p.evaluate(() => [...__play.game.groups.values()].every((g) => !g.x && !g.y))) { await hint(); assert.equal(await p.evaluate(() => __play.cutting ? __play.stats.hints : 0), 0, 'nothing to hint at while the picture is being cut'); }
      await p.waitForFunction(() => window.__play && [...__play.game.groups.values()].some((g) => g.x || g.y)); await hint(); await hint(); await p.waitForTimeout(1500);
      const s = await seen(); assert(s.all && s.pair, `every piece still on screen, round ${k}`);
    }
    // asked for while looking somewhere else: the pair comes into view and nothing is magnified
    await p.evaluate(() => { __play.zoomBy(2.2); __play.panBy(-500, -260); }); await p.waitForTimeout(200);
    for (let k = 0; k < 6; k++) { const z = (await seen()).zoom; await hint(); await p.waitForTimeout(650); const s = await seen(); assert(s.pair, 'the hinted pair is on screen'); assert(s.zoom <= z * 1.001, 'a hint never zooms in'); }
  },
  async 'message-lets-pieces-through'(p) {
    await begin(p, { n: 25, art: 'wave' }); await p.evaluate(() => { __play.hider = -1; __play.lucky = -1; });
    for (let i = 0; i < 12 && !(await p.locator('.toast').count()); i++) { const s = await plan(p); await p.evaluate((id) => { __play.lucky = id; }, s.id); await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(...s.to, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(200); }
    await p.waitForTimeout(150);
    // put a loose piece right under the message and take it from there
    const t = await p.locator('.toast').boundingBox(), at = [t.x + t.width / 2, t.y + t.height / 2];
    const id = await p.evaluate(([x, y]) => { const P = __play, g = P.game, a = [...g.groups.values()].reverse().find((k) => !k.locked && k.pieces.length === 1), q = g.pz.pieces[a.pieces[0]], [wx, wy] = g.map(a, q.cx, q.cy); a.x += (x - P.cam.x) / P.cam.zoom - wx; a.y += (y - P.cam.y) / P.cam.zoom - wy; return a.pieces[0]; }, at);
    const pos = () => p.evaluate((i) => { const a = __play.game.group(i); return [a.x, a.y]; }, id), p0 = await pos();
    assert(await p.locator('.toast').isVisible()); await p.mouse.move(...at); await p.mouse.down(); await p.mouse.move(at[0] + 80, at[1] - 60, { steps: 4 }); await p.mouse.up(); assert.notDeepEqual(await pos(), p0, 'the piece under the message moved');
  },
  async 'strays-are-shown'(p) {
    await begin(p, { n: 9, art: 'balloons' });
    // swap the last two pieces, as a player would who mistakes one for the other
    await p.evaluate(() => { window.told = 0; const P = __play, o = P.onEvent; P.onEvent = (e) => { if (e.type === 'stray') told = e.count; o(e); }; });
    for (let i = 0; i < 7; i++) { const s = await plan(p); await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(...s.to, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(120); }
    const two = await p.evaluate(() => { const P = __play, l = [...P.game.groups.values()].filter((g) => g.pieces.length === 1 && !g.locked).map((g) => P.pz.pieces[g.pieces[0]]); const S = (x, y) => P.toScreen(x, y); return l.map((q, i) => { const g = P.game.group(q.id), o = l[1 - i]; return { from: S(...P.game.map(g, q.cx, q.cy)), to: S(o.cx, o.cy) }; }); }); assert.equal(two.length, 2);
    for (const s of two) { await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(...s.to, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(150); }
    await p.waitForFunction(() => window.told === 2, null, { timeout: 3000 }); await p.waitForSelector('text=흔들리는 조각은 자리가 달라요');
  },
  async 'offline'(p, c) {
    if (!(await p.goto(URL_).then(() => p.evaluate(() => 'serviceWorker' in navigator)))) return; await p.evaluate(() => navigator.serviceWorker.ready); await p.evaluate(() => navigator.serviceWorker.controller || new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r))); await p.evaluate(async () => { (await navigator.serviceWorker.ready).active.postMessage('warm'); }); await p.evaluate(async () => { for (let i = 0; i < 100 && !(await caches.match('./art/wave.webp')); i++) await new Promise((r) => setTimeout(r, 200)); });
    await c.setOffline(true); await p.reload(); await p.waitForSelector('.home'); await p.goto(URL_ + '#/setup?art=pitcher'); await setup(p, 9, '없음'); assert.equal(await p.evaluate(() => __play.pz.pieces.length), 9); await c.setOffline(false);
  },
  async 'sound-in-time'(p) {
    await begin(p, { n: 16, art: 'wave', rot: '90°', options: { settings: { options: { start: 'table' }, volumes: { master: 1, effects: 1, music: 1, muted: false } } } });
    await p.evaluate(() => { const A = __audio, an = A.ctx.createAnalyser(), d = new Float32Array(2048); A.out.connect(an); an.fftSize = 2048; window.peak = 0; window.bad = 0; setInterval(() => { an.getFloatTimeDomainData(d); for (const v of d) { peak = Math.max(peak, Math.abs(v)); if (!Number.isFinite(v)) bad++; } }, 20); });
    // when a joined piece visibly arrives, and when its click leaves the speaker
    await p.evaluate(() => { window.gaps = []; const P = __play, A = __audio, orig = P.onEvent; P.onEvent = (e) => {
      const n = A.log.length; orig(e); const s = A.log.slice(n).find((x) => x.name === 'join'); if (e.type !== 'join' || !s) return;
      const o = A.ctx.getOutputTimestamp(), heard = o.performanceTime + (s.at - o.contextTime) * 1000, ids = P.pz.pieces.map((q) => q.id), goal = ids.map((i) => { const g = P.game.group(i); return [g.x, g.y]; }), from = performance.now();
      const f = (now) => { const off = Math.max(...ids.map((i) => Math.hypot(P.vis[i * 5 + 2] - goal[i][0], P.vis[i * 5 + 3] - goal[i][1]) * P.cam.zoom)); if (off < 0.6 || now - from > 400) gaps.push(heard - now); else requestAnimationFrame(f); }; requestAnimationFrame(f); }; });
    await solveMouse(p, 90); await p.waitForFunction(() => !!document.querySelector('.result')); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ gaps, peak, bad, names: [...new Set(__audio.log.map((x) => x.name))], lag: [__audio.ctx.baseLatency, __audio.ctx.outputLatency] })), g = [...r.gaps].sort((a, b) => a - b);
    console.log(`      sound minus arrival on screen: median ${g[g.length >> 1].toFixed(0)} ms, range ${g[0].toFixed(0)}..${g.at(-1).toFixed(0)} ms over ${g.length} joins; loudest sample ${r.peak.toFixed(2)}; heard: ${r.names.join(' ')}; device delay ${r.lag.map((x) => (x * 1000).toFixed(0)).join('+')} ms`);
    assert(g.length >= 8 && Math.abs(g[g.length >> 1]) < 45, 'in time'); assert(r.peak > 0.05 && r.peak < 1 && !r.bad, 'level'); for (const n of ['pick', 'rotate', 'join', 'complete']) assert(r.names.includes(n), n);
  },
  async 'landscape-phone'(p) { await begin(p, { n: 25, art: 'lion', rot: '90°', options: { settings: { options: { start: 'tray' } } } }); await p.screenshot({ path: '.tooling/shots/e2e-land.png' }); assert.equal(await p.evaluate(() => { const r = document.querySelector('.tools').getBoundingClientRect(); return r.bottom <= innerHeight && r.left >= 0 && r.top >= 0; }), true); },
  async 'tablet'(p) { await begin(p, { n: 100, art: 'harvesters', options: { settings: { options: { start: 'tray' } } } }); await p.screenshot({ path: '.tooling/shots/e2e-tablet.png' }); await p.setViewportSize({ width: 1080, height: 810 }); await p.waitForTimeout(400); await p.screenshot({ path: '.tooling/shots/e2e-tablet-land.png' }); },
};
const DEVICE = { 'touch-solve-from-tray': PHONE, 'touch-pinch-pan-twist': PHONE, 'tray-hold-stays-put': PHONE, 'landscape-phone': LAND, tablet: TAB };

// what Playwright's WebKit for Windows cannot do
const NOT_HERE = process.env.BROWSER !== 'webkit' ? {} : { 'touch-solve-from-tray': 'no scripted touch', 'touch-pinch-pan-twist': 'no scripted touch', 'tray-hold-stays-put': 'no scripted touch', 'ranking-by-link': 'no clipboard permission', 'sound-in-time': 'no Web Audio' };
const want = process.argv.slice(2), names = Object.keys(T).filter((n) => !want.length || want.some((w) => n.includes(w)));
const b = await launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11'] }), t0 = Date.now(); let bad = 0, skipped = 0;
const queue = [...names]; await mkdir('.tooling/shots', { recursive: true });
await Promise.all(Array.from({ length: Math.min(5, queue.length) }, async () => {
  for (let n; (n = queue.shift());) {
    if (NOT_HERE[n]) { console.log(`skip  ${n}: ${NOT_HERE[n]}`); skipped++; continue; }
    const c = await b.newContext(DEVICE[n] ?? DESK), p = await c.newPage(), errs = [], s = Date.now(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/interactive-widget|Loading was canceled|PictureError|puzzle file|ERR_INTERNET|Failed to load|not a puzzle/.test(m.text()) && errs.push(m.text()));
    try { await Promise.race([T[n](p, c), new Promise((_, no) => setTimeout(() => no(new Error('took longer than 80 s')), 80000))]); assert.deepEqual(errs, []); console.log(`ok    ${n} ${((Date.now() - s) / 1000).toFixed(1)}s`); } catch (e) { bad++; console.log(`FAIL  ${n} ${((Date.now() - s) / 1000).toFixed(1)}s: ${e.message.split('\n').slice(0, 7).join(' | ')} ${errs.slice(0, 2).join(' | ')}`); await p.screenshot({ path: `.tooling/shots/fail-${n}.png` }).catch(() => {}); }
    await c.close().catch(() => {});
  }
}));
await b.close(); console.log(`${names.length - bad - skipped}/${names.length - skipped} passed${skipped ? `, ${skipped} skipped` : ''} in ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(bad ? 1 : 0);
