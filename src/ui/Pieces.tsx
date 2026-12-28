import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '../audio/audio.ts';

type Pt = [number, number];
/** One side of a piece: straight at the frame, otherwise with a tab that belongs to both neighbours. */
function side(a: Pt, b: Pt, tab: number, k: number, at: number): Pt[] {
  if (!tab) return [a, a, b, b];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, m = l * at;
  const p = (t: number, n: number): Pt => [a[0] + ux * (m + t * k) - uy * n * k * tab, a[1] + uy * (m + t * k) + ux * n * k * tab], q = (t: number, n: number): Pt => [a[0] + ux * t * l - uy * n * k * tab, a[1] + uy * t * l + ux * n * k * tab];
  return [a, q(at * 0.4, -0.22), p(-0.95, -0.2), p(-0.52, 0.12), p(-0.3, 0.3), p(-0.98, 0.5), p(-0.98, 1.15), p(-0.98, 1.72), p(-0.55, 2.02), p(0, 2.02), p(0.55, 2.02), p(0.98, 1.72), p(0.98, 1.15), p(0.98, 0.5), p(0.3, 0.3), p(0.52, 0.12), p(0.95, -0.2), q(1 - (1 - at) * 0.4, -0.22), b];
}
const curve = (l: Pt[]) => { let s = ''; for (let i = 1; i + 2 < l.length; i += 3) s += `C${l.slice(i, i + 3).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' ')}`; return s; };

export interface Cell { key: string; img?: string; onClick: () => void; body: ReactNode; extra?: ReactNode; attr?: Record<string, string> }
/** Buttons that are the interlocking pieces of one small jigsaw. */
export function Pieces({ cells, cols, className = '' }: { cells: Cell[]; cols: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null), id = useId(), [[W, H], setSize] = useState([0, 0]), [hot, setHot] = useState(-1), rows = Math.ceil(cells.length / cols);
  useLayoutEffect(() => { const e = box.current!, fit = () => setSize([e.clientWidth, e.clientHeight]), ro = new ResizeObserver(fit); fit(); ro.observe(e); // measured before the first paint, so that the pieces never appear late
    return () => ro.disconnect(); }, []);
  const w = W / cols, h = H / rows, k = Math.min(w, h) * 0.105, turn = (n: number) => (n % 2 ? 1 : -1), off = (n: number) => 0.5 + (((n * 37) % 11) - 5) * 0.012;
  const across = (c: number, r: number) => side([c * w, r * h], [(c + 1) * w, r * h], r > 0 && r < rows ? turn(c + r) : 0, k, off(c * 3 + r)); // left to right
  const down = (c: number, r: number) => side([c * w, r * h], [c * w, (r + 1) * h], c > 0 && c < cols ? turn(c + r + 1) : 0, k, off(c + r * 5 + 2)); // top to bottom
  const shape = (i: number) => { const c = i % cols, r = Math.floor(i / cols); return `M${c * w} ${r * h}${curve(across(c, r))}${curve(down(c + 1, r))}${curve(across(c, r + 1).reverse())}${curve(down(c, r).reverse())}Z`; };
  const piece = (x: Cell, i: number) => { const c = i % cols, r = Math.floor(i / cols), m = k * 2.2; return <>
    <path d={shape(i)} className="board-back" />
    {x.img && <image href={x.img} x={c * w - m} y={r * h - m} width={w + 2 * m} height={h + 2 * m} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}${i})`} />}
    <path d={shape(i)} className="cut-dark" /><path d={shape(i)} className="cut-light" clipPath={`url(#${id}${i})`} /></>; };
  return <div ref={box} className={`pieces ${className}`} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }} onPointerLeave={() => setHot(-1)}>
    {W > 0 && <svg width={W} height={H} aria-hidden="true">
      <defs>{cells.map((x, i) => <clipPath key={x.key} id={id + i}><path d={shape(i)} /></clipPath>)}</defs>
      {cells.map((x, i) => <g key={x.key}>{piece(x, i)}</g>)}
      {hot >= 0 && hot < cells.length && <g key={`hot${hot}`} className="lifted">{piece(cells[hot], hot)}</g>}
    </svg>}
    {cells.map((x, i) => <div key={x.key} className={`cell ${x.img ? 'pic' : 'blank'} ${hot === i ? 'hot' : ''}`} onPointerEnter={() => setHot(i)}>
      <button type="button" {...x.attr} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setHot(i); }} onBlur={() => setHot(-1)} onClick={() => { audio.unlock(); audio.play('pick'); x.onClick(); }}>{x.body}</button>{x.extra}</div>)}
  </div>;
}
