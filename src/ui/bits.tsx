import { useEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '../audio/audio.ts';
import { generatePuzzle, type Puzzle, type Shape } from '../core/puzzle.ts';
import { freshRng } from '../core/rng.ts';
import { t } from './i18n.ts';

const ICONS = {
  back: 'M15 5l-7 7 7 7', eye: 'M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', bulb: 'M9 17.500h6M10 21h4M8.500 14.500C6.800 13.300 6 11.600 6 9.700a6 6 0 0 1 12 0c0 1.900-.8 3.600-2.500 4.800-.4.300-.5.800-.5 1.500H9c0-.7-.1-1.200-.5-1.500Z',
  menu: 'M5 7h14M5 12h14M5 17h14', undo: 'M8 5L4 9l4 4M4.500 9H14a5.500 5.500 0 0 1 0 11h-3', redo: 'M16 5l4 4-4 4M19.500 9H10a5.500 5.500 0 0 0 0 11h3', rotL: 'M4 5v5h5M4.600 10A8 8 0 1 1 4 14', rotR: 'M20 5v5h-5M19.400 10A8 8 0 1 0 20 14',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4', tray: 'M4 13v5a1.500 1.500 0 0 0 1.500 1.500h13A1.500 1.500 0 0 0 20 18v-5M4 13h4.500l1.200 2.500h4.600L15.500 13H20M4 13l2.200-7.500h11.600L20 13', rim: 'M4.500 4.500h15v15h-15zM9 9h6v6H9z',
  home: 'M4 11l8-7 8 7v8.500h-5.500V14h-5v5.500H4z', box: 'M4 8h16v11.500H4zM3 4.500h18V8H3zM9.500 12h5', cup: 'M7.500 4h9v5.500a4.500 4.500 0 0 1-9 0zM7.500 6H4c0 3 1.200 4.700 3.800 5M16.500 6H20c0 3-1.200 4.700-3.800 5M12 14v3.500M8.500 20h7M10 17.500h4', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400',
  photo: 'M4 5.500h16v13H4zM4.500 16l4.500-4.500 3.500 3.500 2.500-2.500 4.500 4.500M15.500 8.800v.1', camera: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', dice: 'M5 5h14v14H5zM9 9v.1M15 9v.1M12 12v.1M9 15v.1M15 15v.1', file: 'M7 3.500h7l4 4V20.500H7zM14 3.500v4h4', x: 'M6 6l12 12M18 6L6 18', down: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 19.500h14', send: 'M20 4L3.500 11l6 2.500L12 20z M9.500 13.500L20 4', mix: 'M4 7h3.500c4 0 5 10 9 10H20M4 17h3.500c1.500 0 2.500-1.300 3.400-3M13.500 9.500c.8-1.500 1.700-2.500 3-2.500H20M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500',
  grid: 'M5 5h5.500v5.500H5zM13.500 5H19v5.500h-5.500zM5 13.500h5.500V19H5zM13.500 13.500H19V19h-5.500z', sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11', mute: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', trash: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7', again: 'M19.500 12a7.500 7.500 0 1 1-2.200-5.300M19.500 4v4h-4', check: 'M5 12.500l4.500 4.500L19 7.500', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v4.500l3 1.800', play: 'M8 5.500v13l10.500-6.500z', flag: 'M6 21V4.500c4-2 8 2 12.500 0v9c-4.500 2-8.500-2-12.500 0', shop: 'M4 9.500L5.500 4.500h13L20 9.500M4 9.500a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0 2.700 2.700 0 0 0 5.300 0M5.500 12.500V19.500h13v-7M10 19.500v-4h4v4', link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1', compare: 'M12 4v16M5 7h4v10H5zM15 7h4v10h-4z',
} as const;
export type IconName = keyof typeof ICONS;
export const Icon = ({ n, s = 22 }: { n: IconName; s?: number }) => <svg className="ic" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[n]} /></svg>;

const CUT = 'V25.500C31 28.500 33.500 28.800 35.500 27A8.600 8.600 0 1 1 35.500 37C33.500 35.200 31 35.500 31 38.500V56';
export const Mark = ({ s = 40 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 64 64" aria-hidden="true">
    <path fill="#f4ab2b" d={`M14 8H31${CUT}H14a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Z`} />
    <g transform="translate(4 -3) rotate(7 40 32)"><path className="mark-b" d="M33 56H50a6 6 0 0 0 6-6V14a6 6 0 0 0-6-6H33V24C33 25 34 25 34.600 24.500A11 11 0 1 1 34.600 39.500C34 39 33 39 33 40Z" /></g>
  </svg>
);
/** The puzzle-piece coin with an amount. */
export const Coins = ({ n, s = 20 }: { n: number; s?: number }) => <span className="coins"><svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="10.500" fill="#b9770c" /><circle cx="12" cy="11.500" r="10.500" fill="#ffc83d" /><circle cx="12" cy="11.500" r="8" fill="#f4ab2b" /><path fill="#fff3cf" d="M8 8.500h3a1.700 1.700 0 1 1 2.600 0H16v2.600a1.700 1.700 0 1 0 0 2.600V16H8z" /></svg><b>{n.toLocaleString()}</b></span>;
export const Logo = () => <span className="logo"><Mark /><b>Piece by Piece</b></span>;

type BtnProps = { children?: ReactNode; icon?: IconName; onClick?: () => void; kind?: 'main' | 'soft' | 'ghost' | 'danger'; label?: string; disabled?: boolean; on?: boolean; className?: string; silent?: boolean };
export function Btn({ children, icon, onClick, kind = 'soft', label, disabled, on, className = '', silent }: BtnProps) {
  return <button type="button" className={`btn ${kind} ${children ? '' : 'round'} ${on ? 'on' : ''} ${className}`} aria-label={label} title={children ? undefined : label} aria-pressed={on} disabled={disabled}
    onClick={() => { audio.unlock(); if (!silent) audio.play('tap'); onClick?.(); }}>{icon && <Icon n={icon} />}{children && <span>{children}</span>}</button>;
}
export function Seg<V extends string | number>({ value, list, onChange, label }: { value: V; list: [V, string][]; onChange: (v: V) => void; label: string }) {
  return <div className="seg" role="radiogroup" aria-label={label}>{list.map(([v, n]) => <button type="button" key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => { audio.unlock(); audio.play('tap'); onChange(v); }}>{n}</button>)}</div>;
}
export function Toggle({ value, onChange, title, note, disabled }: { value: boolean; onChange: (v: boolean) => void; title: string; note?: string; disabled?: boolean }) {
  return <label className={`toggle ${disabled ? 'off' : ''}`}><span><b>{title}</b>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => { audio.unlock(); audio.play('tap'); onChange(e.target.checked); }} /><i /></label>;
}
export function Slider({ value, onChange, title, min = 0, max = 1, step = 0.01, show, onDone }: { value: number; onChange: (v: number) => void; title: string; min?: number; max?: number; step?: number; show?: string; onDone?: () => void }) {
  return <label className="slider"><span><b>{title}</b><em>{show ?? `${Math.round(value * 100)}%`}</em></span><input type="range" min={min} max={max} step={step} value={value} style={{ ['--v' as string]: `${((value - min) / (max - min)) * 100}%` }} onChange={(e) => onChange(+e.target.value)} onPointerUp={onDone} onKeyUp={onDone} /></label>;
}
export function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
    <div className="sheet-in"><header><h2>{title}</h2><Btn icon="x" kind="ghost" label={t('close')} onClick={onClose} /></header>{children}</div></dialog>;
}
export function Ask({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return <Sheet title={yes} onClose={onNo}><p className="ask">{text}</p><div className="row end"><Btn onClick={onNo}>{t('cancel')}</Btn><Btn kind="danger" onClick={onYes}>{yes}</Btn></div></Sheet>;
}

export function useNarrow(q = '(max-width: 640px)') {
  const [on, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}
/** Object URL that is released with the component. */
export function useUrl(b: Blob | undefined | null): string | undefined {
  const [u, set] = useState<string>();
  useEffect(() => { if (!b) { set(undefined); return; } const x = URL.createObjectURL(b); set(x); return () => URL.revokeObjectURL(x); }, [b]);
  return u;
}
export const clock = (ms: number) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
export const bytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

/** Draws a picture with a real cut over it; `apart` lifts some pieces out of place. */
export function CutView({ src, w, h, count, shape, complexity, apart = 0, max = 900, onPuzzle }: { src: CanvasImageSource | string; w: number; h: number; count: number; shape: Shape; complexity: number; apart?: number; max?: number; onPuzzle?: (p: Puzzle) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), room = apart ? 0.15 : 0;
  useEffect(() => {
    let dead = false;
    const paint = (img: CanvasImageSource) => {
      const c = ref.current;
      if (dead || !c) return;
      const pz = generatePuzzle(count, w / h, shape, complexity, freshRng());
      onPuzzle?.(pz);
      const k = max / Math.max(pz.w, pz.h), g = c.getContext('2d')!;
      c.width = Math.round(pz.w * k * (1 + 2 * room)); c.height = Math.round(pz.h * k * (1 + 2 * room));
      g.setTransform(k, 0, 0, k, pz.w * k * room, pz.h * k * room);
      const line = (p: Path2D, e: Float32Array, back: boolean, start: boolean) => { const n = e.length; for (let i = 0; i < n; i += 2) { const j = back ? n - 2 - i : i; if (i === 0 && start) p.moveTo(e[j], e[j + 1]); else p.lineTo(e[j], e[j + 1]); } };
      const out = new Map<number, [number, number, number]>();
      if (apart) {
        // corner and edge pieces, moved outwards so the picture stays readable
        const r = freshRng(), rim = pz.pieces.filter((p) => p.rim).sort(() => r() - 0.5).slice(0, apart);
        for (const p of rim) { const dx = p.cx - pz.w / 2, dy = p.cy - pz.h / 2, l = Math.hypot(dx, dy); out.set(p.id, [(dx / l) * pz.cell * 0.5, (dy / l) * pz.cell * 0.5, (r() - 0.5) * 0.7]); }
      }
      const shapeOf = (id: number) => { const p = new Path2D(); pz.pieces[id].loop.forEach((s, i) => line(p, pz.edges[Math.abs(s) - 1].pts, s < 0, i === 0)); p.closePath(); return p; };
      const rest = new Path2D(); for (const p of pz.pieces) if (!out.has(p.id)) rest.addPath(shapeOf(p.id));
      g.save(); g.shadowColor = 'rgba(20,34,30,.35)'; g.shadowBlur = apart ? 16 * (max / 900) : 0; g.shadowOffsetY = apart ? 7 : 0; g.fillStyle = '#f7f3ea'; if (apart) g.fill(rest); g.restore();
      g.save(); g.clip(rest); g.drawImage(img, 0, 0, pz.w, pz.h); g.restore();
      const cuts = new Path2D(); for (const e of pz.edges) if (e.b >= 0) line(cuts, e.pts, false, true);
      const lw = Math.max(1.1 / k, pz.cell * 0.007);
      g.save(); g.clip(rest); g.lineWidth = lw; g.strokeStyle = 'rgba(0,0,0,.42)'; g.stroke(cuts); g.translate(lw * 0.8, lw * 0.9); g.strokeStyle = 'rgba(255,255,255,.4)'; g.stroke(cuts); g.restore();
      for (const [id, [dx, dy, a]] of out) {
        const p = pz.pieces[id], path = shapeOf(id);
        g.save(); g.translate(p.cx + dx, p.cy + dy); g.rotate(a); g.translate(-p.cx, -p.cy);
        g.shadowColor = 'rgba(20,34,30,.45)'; g.shadowBlur = 20 * (max / 900); g.shadowOffsetY = 10; g.fillStyle = '#f7f3ea'; g.fill(path); g.shadowColor = 'transparent';
        g.clip(path); g.drawImage(img, 0, 0, pz.w, pz.h); g.lineWidth = lw * 2.4; g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(path); g.restore();
      }
    };
    if (typeof src !== 'string') { paint(src); return () => { dead = true; }; }
    const i = new Image(); i.src = src; i.decode().then(() => paint(i), () => {});
    return () => { dead = true; };
  }, [src, w, h, count, shape, complexity, apart, max]);
  return <canvas ref={ref} className="cutview" style={{ aspectRatio: `${w * (1 + 2 * room)} / ${h * (1 + 2 * room)}` }} />;
}
