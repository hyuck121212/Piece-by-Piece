import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/audio.ts';
import type { Sound } from '../audio/synth.ts';
import { generatePuzzle, type Puzzle } from '../core/puzzle.ts';
import { textRng } from '../core/rng.ts';
import { Play } from '../engine/play.ts';
import { Fx, type FinaleFx, type JoinFx, type TrailFx } from '../render/fx.ts';
import { Renderer } from '../render/renderer.ts';
import { artUrl } from './art.ts';
import { Btn, Coins, Icon, Seg } from './bits.tsx';
import { Finale } from './Finale.tsx';
import { t, type Key } from './i18n.ts';
import { tableLook, useSettings } from './store.ts';
import { allFriends, buy, ITEMS, owns, SLOTS, useWallet, wear, type Cloth, type Item, type Slot } from './wallet.ts';

export const itemName = (i: Item) => t(`i_${i.slot}_${i.kind}` as Key);
const W = 220, H = 140;
const shots: Record<string, string> = {}, breathe = () => new Promise((r) => setTimeout(r));
/** A still of every effect, drawn by the effect itself. One at a time, so that the page stays usable on slow devices. */
async function draw(img: ImageBitmap, pz: Puzzle, alive: () => boolean, show: () => void) {
  const missing = ITEMS.filter((i) => i.kind !== 'none' && i.slot !== 'click' && !shots[i.id]); if (!missing.length) return;
  const c = document.createElement('canvas'), gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return;
  c.width = W * 2; c.height = H * 2; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, W * 2, H * 2); gl.clearColor(0, 0, 0, 0);
  const seam: [number, number][] = Array.from({ length: 21 }, (_, i) => [W / 2 + (i > 6 && i < 14 ? Math.sin(((i - 6) / 8) * Math.PI) * 14 : 0), H / 2 - 34 + i * 3.4]);
  const fx = new Fx(gl, 2600);
  for (const i of missing) {
    if (i.slot === 'cloth') continue;
    await breathe(); if (!alive()) break;
    fx.clear(); gl.clear(gl.COLOR_BUFFER_BIT); let zoom = 1;
    if (i.slot === 'join') { fx.burst(i.kind as JoinFx, { seams: [seam], x: W / 2, y: H / 2, u: 0.8, power: 1.2, delay: 0 }); const ms = i.kind === 'bolt' ? 200 : i.kind === 'spark' ? 210 : i.kind === 'paw' ? 700 : 420; for (let n = 0; n < ms; n += 16) fx.step(16); }
    else if (i.slot === 'trail') for (let n = 0; n < 44; n++) { fx.trail(i.kind as TrailFx, 18 + n * 4.3, H / 2 + Math.sin(n / 6.5) * 32, 1, 9); fx.step(13); }
    else { zoom = 0.4; fx.finale(i.kind as FinaleFx, W / zoom, H / zoom, 8, 1); const ms = i.kind === 'lantern' ? 4300 : 2350; for (let n = 0; n < ms; n += 16) fx.step(16); }
    fx.draw({ x: 0, y: 0, zoom }, W, H); shots[i.id] = c.toDataURL('image/webp', 0.85); show();
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext(); if (!alive()) return;
  const v = document.createElement('canvas'), r = new Renderer(v); r.load(pz, img); r.resize(W, H, 2);
  for (const i of missing) if (i.slot === 'cloth') { await breathe(); if (!alive()) break; r.render({ x: 40, y: 18, zoom: 0.36 }, { ...tableLook(i.kind as Cloth, 0), accent: [1, 1, 1], guide: 0, relief: 1, backing: 1, shadows: true, board: 0 }, null, null, null); shots[i.id] = v.toDataURL('image/webp', 0.85); show(); }
  r.gl.getExtension('WEBGL_lose_context')?.loseContext();
}

export function Shop() {
  const w = useWallet(), s = useSettings(), cv = useRef<HTMLCanvasElement>(null), play = useRef<Play | null>(null), box = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<Slot>('join'), [pick, setPick] = useState<Item>(() => ITEMS.find((i) => i.slot === 'join' && i.kind === w.on.join) ?? ITEMS[1]), [pics, setPics] = useState(() => ({ ...shots })), [show, setShow] = useState<{ kind: FinaleFx; n: number } | null>(null), count = useRef(0);
  const cloth = (pick.slot === 'cloth' ? pick.kind : w.on.cloth) as Cloth;

  const preview = (i: Item) => {
    const p = play.current; audio.unlock();
    if (i.slot === 'finale') { if (!s.calm) setShow({ kind: i.kind as FinaleFx, n: ++count.current }); return; }
    if (!p) return;
    p.setOptions({ ...tableLook(i.slot === 'cloth' ? (i.kind as Cloth) : (w.on.cloth as Cloth), s.table), joinFx: (i.slot === 'join' ? i.kind : i.slot === 'trail' ? 'none' : w.on.join) as JoinFx, trailFx: (i.slot === 'trail' ? i.kind : 'none') as TrailFx });
    if (i.slot === 'cloth') return;
    const n = count.current++; void p.demo(5).then((shown) => shown && audio.play((i.slot === 'click' ? (i.kind === 'wood' ? 'join' : i.kind) : w.on.click === 'wood' ? 'join' : w.on.click) as Sound, { tone: n % 5 }));
  };
  useEffect(() => {
    let dead = false, p: Play | null = null, ro: ResizeObserver | null = null;
    void (async () => {
      const im = new Image(); im.src = artUrl('balloons', true); await im.decode(); const img = await createImageBitmap(im), pz = generatePuzzle(12, im.width / im.height, 'classic', 2, textRng('shop'));
      if (dead) return;
      p = new Play(cv.current!, pz, img, { rotation: 'none', tolerance: 'normal', boardSnap: false, guide: 0, ...tableLook(cloth, s.table), quality: s.quality, calm: false, touchAid: false, joinFx: 'none', trailFx: 'none' });
      p.trayOpen = false; play.current = p;
      const fit = () => { const b = box.current!; p!.resize(b.clientWidth, b.clientHeight, { top: 14, right: 14, bottom: 14, left: 14 }); p!.fit('board', 0); };
      ro = new ResizeObserver(fit); ro.observe(box.current!); fit(); setTimeout(() => { if (!dead) preview(pick); }, 350);
      setTimeout(() => { if (!dead) void createImageBitmap(im).then((b) => draw(b, generatePuzzle(6, im.width / im.height, 'classic', 2, textRng('shop')), () => !dead, () => setPics({ ...shots }))).catch((e) => console.error(e)); }, 120);
    })().catch((e) => console.error(e));
    return () => { dead = true; ro?.disconnect(); p?.dispose(); play.current = null; };
  }, []);

  const list = ITEMS.filter((i) => i.slot === slot && (!i.secret || allFriends())), has = owns(pick), on = w.on[pick.slot] === pick.kind && has;
  const get = () => { if (has) { wear(pick); audio.play('join'); } else if (buy(pick)) { audio.play('coin'); setTimeout(() => audio.play('reward'), 160); preview(pick); } };
  return <main className="page shop"><div className="shop-head"><div className="shop-top"><div className="try" ref={box}><canvas ref={cv} /></div>
    <div className="pick"><h1>{itemName(pick)}</h1><p className="note">{t(`s_${pick.slot}` as Key)}</p>
      <div className="row"><Btn kind="main" className="big" disabled={on || (!has && w.coins < pick.price)} silent onClick={get}>{on ? t('wearing') : has ? t('wear') : <><Coins n={pick.price} /> {t('buy')}</>}</Btn><Btn icon="play" onClick={() => preview(pick)}>{t('preview2')}</Btn></div>
      {!has && w.coins < pick.price && <p className="note">{t('needMore', { n: (pick.price - w.coins).toLocaleString() })}</p>}{s.calm && pick.slot !== 'click' && pick.slot !== 'cloth' && <p className="note">{t('calmNote')}</p>}</div></div>
    <Seg<Slot> label={t('shop')} value={slot} list={SLOTS.map((k) => [k, t(`slot_${k}` as Key)])} onChange={(k) => { setSlot(k); const i = ITEMS.find((x) => x.slot === k && x.kind === w.on[k])!; setPick(i); preview(i); }} /></div>
    <div className="goods">{list.map((i) => { const o = owns(i), worn = o && w.on[i.slot] === i.kind; return <button type="button" key={i.id} data-item={i.id} className={`${pick.id === i.id ? 'sel' : ''} ${worn ? 'worn' : ''}`} aria-pressed={pick.id === i.id} onClick={() => { setPick(i); preview(i); }}>
      <span className="shot2">{pics[i.id] ? <img src={pics[i.id]} alt="" /> : i.slot === 'click' ? <Icon n="sound" s={40} /> : i.kind === 'none' ? <Icon n="x" s={34} /> : null}</span><b>{itemName(i)}</b><small>{worn ? t('wearing') : o ? t('owned') : <Coins n={i.price} />}</small></button>; })}</div>
    <p className="note">{t('earnNote')}</p>
    {show && <Finale key={show.n} kind={show.kind} seconds={5} onEnd={() => setShow(null)} />}</main>;
}
