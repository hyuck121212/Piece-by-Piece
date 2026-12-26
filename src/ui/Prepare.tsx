import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_PIECES, MIN_PIECES, planRows, type Shape } from '../core/puzzle.ts';
import { LEVELS } from '../core/records.ts';
import type { GameOptions, Mode } from '../storage/db.ts';
import type { RotationMode } from '../core/game.ts';
import type { Tolerance } from '../engine/play.ts';
import { applyEdit, extOf, type Picture } from '../image/picture.ts';
import { Btn, bytes, CutView, Seg, Slider, Toggle, useUrl } from './bits.tsx';
import { t, type Key } from './i18n.ts';
import { setSettings, useSettings } from './store.ts';

type Box = { x: number; y: number; w: number; h: number };
const RATIOS: [string, number][] = [['free', 0], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16]];

export function Edit({ pic, bmp, onNext, onOther, onError }: { pic: Picture; bmp: ImageBitmap; onNext: (p: Picture) => void; onOther: () => void; onError: (e: unknown) => void }) {
  const [turns, setTurns] = useState(0), [crop, setCrop] = useState(false), [box, setBox] = useState<Box>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 }), [ratio, setRatio] = useState(0), [busy, setBusy] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null);
  const W = turns % 2 ? bmp.height : bmp.width, H = turns % 2 ? bmp.width : bmp.height;
  useEffect(() => {
    const c = cv.current!, k = Math.min(1, 1400 / Math.max(W, H)), g = c.getContext('2d')!;
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    g.imageSmoothingQuality = 'high'; g.translate(c.width / 2, c.height / 2); g.rotate((turns * Math.PI) / 2); g.drawImage(bmp, (-bmp.width * k) / 2, (-bmp.height * k) / 2, bmp.width * k, bmp.height * k);
  }, [bmp, turns, W, H]);
  const fitRatio = (r: number, w0 = W, h0 = H) => { setRatio(r); if (!r) return; const R = (r * h0) / w0, w = R >= 1 ? 0.9 : 0.9 * R, h = R >= 1 ? 0.9 / R : 0.9; setBox({ x: (1 - w) / 2, y: (1 - h) / 2, w, h }); };
  /** The crop frame turns with the picture; a fixed ratio keeps its shape. */
  const turn = (d: 1 | -1) => {
    setTurns((x) => (x + 4 + d) % 4);
    if (ratio) fitRatio(ratio, H, W); else setBox((b) => (d > 0 ? { x: 1 - b.y - b.h, y: b.x, w: b.h, h: b.w } : { x: b.y, y: 1 - b.x - b.w, w: b.h, h: b.w }));
  };
  const drag = (e: React.PointerEvent, how: string) => {
    e.preventDefault(); e.stopPropagation();
    const r = wrap.current!.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, b = box, el = e.currentTarget as HTMLElement, min = 0.08, R = (ratio * H) / W;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const dx = (m.clientX - sx) / r.width, dy = (m.clientY - sy) / r.height;
      if (how === 'move') { setBox({ ...b, x: Math.max(0, Math.min(1 - b.w, b.x + dx)), y: Math.max(0, Math.min(1 - b.h, b.y + dy)) }); return; }
      let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
      if (how.includes('w')) x0 = Math.max(0, Math.min(x1 - min, x0 + dx)); if (how.includes('e')) x1 = Math.min(1, Math.max(x0 + min, x1 + dx));
      if (how.includes('n')) y0 = Math.max(0, Math.min(y1 - min, y0 + dy)); if (how.includes('s')) y1 = Math.min(1, Math.max(y0 + min, y1 + dy));
      if (ratio) { let w = x1 - x0, h = w / R; const room = how.includes('n') ? y1 : 1 - y0; if (h > room) { h = room; w = h * R; } if (how.includes('w')) x0 = x1 - w; else x1 = x0 + w; if (how.includes('n')) y0 = y1 - h; else y1 = y0 + h; }
      setBox({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    };
    const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  const outW = crop ? Math.round(box.w * W) : W, outH = crop ? Math.round(box.h * H) : H;
  const go = async () => {
    if (!turns && !crop) { onNext(pic); return; } // untouched: keep the original file, byte for byte
    setBusy(true);
    try { const r = await applyEdit(bmp, { turns, crop: crop ? box : null }); onNext({ ...pic, id: crypto.randomUUID(), blob: r.blob, w: r.w, h: r.h, source: 'user' }); } catch (e) { onError(e); } finally { setBusy(false); }
  };
  return <main className="edit">
    <div className="stage"><div className="crop-wrap" ref={wrap} style={{ aspectRatio: `${W}/${H}`, ['--ar' as string]: W / H }}><canvas ref={cv} />
      {crop && <div className="crop" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} onPointerDown={(e) => drag(e, 'move')}>{['nw', 'ne', 'sw', 'se', ...(ratio ? [] : ['n', 's', 'e', 'w'])].map((h) => <i key={h} className={h} onPointerDown={(e) => drag(e, h)} />)}</div>}</div></div>
    <div className="panel"><h1>{t('editTitle')}</h1>
      <p className="info"><b>{pic.name}</b><span>{outW} × {outH} · {extOf(pic.blob).toUpperCase()} · {bytes(pic.blob.size)}</span></p>
      <Seg label={t('editTitle')} value={crop ? 1 : 0} list={[[0, t('whole')], [1, t('crop')]]} onChange={(v) => setCrop(v === 1)} />
      {crop && <Seg label={t('crop')} value={ratio} list={RATIOS.map(([n, r]) => [r, n === 'free' ? t('ratioFree') : n])} onChange={(r) => fitRatio(r)} />}
      <div className="row"><Btn icon="rotL" onClick={() => turn(-1)}>{t('turnL')}</Btn><Btn icon="rotR" onClick={() => turn(1)}>{t('turnR')}</Btn></div>
      <div className="row end sticky"><Btn icon="photo" onClick={onOther}>{t('otherPhoto')}</Btn><Btn kind="main" className="big" disabled={busy} onClick={go}>{t('next')}</Btn></div></div>
  </main>;
}

const NAMES: Record<number, Key> = { 9: 'd9', 25: 'd25', 64: 'd64', 100: 'd100', 256: 'd256', 500: 'd500' };
const LO = Math.log(MIN_PIECES), HI = Math.log(MAX_PIECES);

export function Setup({ pic, onStart, busy }: { pic: Picture; onStart: (o: GameOptions) => void; busy: boolean }) {
  const s = useSettings(), o = s.options, url = useUrl(pic.blob), [typed, setTyped] = useState(String(o.count)), [more, setMore] = useState(false);
  const set = (p: Partial<GameOptions>) => setSettings({ options: { ...s.options, ...p } });
  const setCount = (n: number) => { setTyped(String(n)); set({ count: n }); };
  const rows = useMemo(() => planRows(o.count, pic.w / pic.h), [o.count, pic]);
  const lo = Math.min(...rows), hi = Math.max(...rows), valid = /^\d+$/.test(typed) && +typed >= MIN_PIECES && +typed <= MAX_PIECES;
  const setMode = (m: Mode) => set(m === 'challenge' ? { mode: m, hints: false, preview: false, clock: true, guide: 0 } : m === 'timed' ? { mode: m, clock: true, hints: true, preview: true } : { mode: m, hints: true, preview: true });
  return <main className="setup">
    <div className="stage">{url && <CutView src={url} w={pic.w} h={pic.h} count={o.count} shape={o.shape} complexity={o.complexity} max={1300} />}</div>
    <div className="panel">
      <h1>{t('howMany')}</h1>
      <div className="levels" role="radiogroup" aria-label={t('setupTitle')}>{LEVELS.map((n) => <button type="button" key={n} role="radio" aria-checked={o.count === n} className={o.count === n ? 'on' : ''} onClick={() => setCount(n)}><b>{n}</b><small>{t(NAMES[n])}</small></button>)}</div>
      <div className="count"><input type="range" aria-label={t('piecesWord')} min={0} max={1000} value={Math.round(((Math.log(o.count) - LO) / (HI - LO)) * 1000)} style={{ ['--v' as string]: `${((Math.log(o.count) - LO) / (HI - LO)) * 100}%` }} onChange={(e) => setCount(Math.round(Math.exp(LO + (+e.target.value / 1000) * (HI - LO))))} />
        <label><input inputMode="numeric" aria-label={t('custom')} aria-invalid={!valid} value={typed} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setTyped(v); if (+v >= MIN_PIECES && +v <= MAX_PIECES) set({ count: +v }); }} onBlur={() => setCount(Math.min(MAX_PIECES, Math.max(MIN_PIECES, +typed || o.count)))} />{t('piecesWord')}</label></div>
      <p className="note">{t('rowsNote', { r: rows.length, c: lo === hi ? lo : `${lo}–${hi}` })}{(pic.w * pic.h) / o.count < 2300 && <><br />{t('tinyNote')}</>}</p>
      <div className="field"><h3>{t('rotation')}</h3><Seg<RotationMode> label={t('rotation')} value={o.rotation} list={[['none', t('rNone')], ['quarter', t('rQuarter')], ['eighth', t('rEighth')], ['free', t('rFree')]]} onChange={(v) => set({ rotation: v })} /></div>
      <div className="field"><h3>{t('mode')}</h3><Seg<Mode> label={t('mode')} value={o.mode} list={[['free', t('mFree')], ['challenge', t('mChallenge')], ['timed', t('mTimed')]]} onChange={setMode} />
        <p className="note">{t(o.mode === 'free' ? 'mFreeNote' : o.mode === 'challenge' ? 'mChallengeNote' : 'mTimedNote')}</p>
        {o.mode === 'timed' && <Slider title={t('mTimed')} min={1} max={120} step={1} value={o.limit} show={t('minutes', { n: o.limit })} onChange={(v) => set({ limit: v })} />}</div>
      <div className="field"><h3>{t('shape')}</h3><Seg<Shape> label={t('shape')} value={o.shape} list={[['classic', t('sClassic')], ['organic', t('sOrganic')], ['angular', t('sAngular')]]} onChange={(v) => set({ shape: v })} /></div>
      <button type="button" className="fold" aria-expanded={more} onClick={() => setMore(!more)}>{t('more')}</button>
      {more && <div className="more">
        <div className="field"><h3>{t('complexity')}</h3><Seg label={t('complexity')} value={o.complexity} list={[[1, t('cLow')], [2, t('cMid')], [3, t('cHigh')]]} onChange={(v) => set({ complexity: v })} /></div>
        <div className="field"><h3>{t('startAt')}</h3><Seg label={t('startAt')} value={o.start} list={[['table', t('onTable')], ['tray', t('inTray')]]} onChange={(v) => set({ start: v })} /></div>
        <div className="field"><h3>{t('tolerance')}</h3><Seg<Tolerance> label={t('tolerance')} value={o.tolerance} list={[['strict', t('tStrict')], ['normal', t('tNormal')], ['loose', t('tLoose')]]} onChange={(v) => set({ tolerance: v })} /></div>
        <Toggle title={t('boardSnap')} note={t('boardSnapNote')} value={o.boardSnap} onChange={(v) => set({ boardSnap: v })} />
        <Toggle title={t('useHints')} value={o.hints} disabled={o.mode === 'challenge'} onChange={(v) => set({ hints: v })} />
        <Toggle title={t('usePreview')} value={o.preview} disabled={o.mode === 'challenge'} onChange={(v) => set({ preview: v })} />
        <Toggle title={t('useClock')} value={o.clock} disabled={o.mode !== 'free'} onChange={(v) => set({ clock: v })} />
        <Slider title={t('guide')} max={0.6} value={o.mode === 'challenge' ? 0 : o.guide} onChange={(v) => o.mode !== 'challenge' && set({ guide: v })} /></div>}
      <div className="row end sticky"><Btn kind="main" className="big wide" disabled={busy || !valid} onClick={() => onStart({ ...o })}>{busy ? t('cutting') : t('start')}</Btn></div>
    </div>
  </main>;
}
