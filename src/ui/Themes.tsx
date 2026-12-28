import { useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/audio.ts';
import type { Finished } from '../storage/db.ts';
import { ART, artTitle, artUrl, THEMES, type Art, type Theme } from './art.ts';
import { Icon, useNarrow } from './bits.tsx';
import { getLang, t, type Key } from './i18n.ts';
import { Pieces } from './Pieces.tsx';
import * as session from './session.ts';

export const inTheme = (th: Theme | 'all') => (th === 'all' ? ART : ART.filter((a) => a.themes.includes(th)));
/** A picture to try next: from the wanted theme, and not solved yet if there is one left. */
export function suggest(th: Theme | 'all', solved: Set<string>, not?: string): Art {
  const l = inTheme(th).filter((a) => a.id !== not), fresh = l.filter((a) => !solved.has(a.id)), from = fresh.length ? fresh : l;
  return from[Math.floor(Math.random() * from.length)];
}
export const solvedArt = (f: Finished[]) => new Set(f.flatMap((x) => (x.pictureId.startsWith('art:') ? [x.pictureId.slice(4)] : [])));
const themeName = (th: Theme) => t(`th_${th}` as Key);
/** The picture on each theme's piece. */
const COVER: Record<Theme, string> = { nature: 'tatra', animals: 'kitten', flowers: 'sunflowers', sea: 'turtle', space: 'crab', food: 'macarons', city: 'prague', painting: 'wave' };

/** Without a photo of one's own: first a theme, then a few pictures from it. */
export function Pick({ theme, onArt }: { theme: Theme | null; onArt: (id: string) => void }) {
  const [solved, setSolved] = useState<Set<string> | null>(null), narrow = useNarrow();
  useEffect(() => { void session.finished().then((f) => setSolved(solvedArt(f)), () => setSolved(new Set())); }, []);
  if (theme) return solved && <Few key={theme} theme={theme} solved={solved} onArt={onArt} />;
  return <main className="pick-theme"><h1>{t('whichTheme')}</h1>
    <Pieces cols={narrow ? 2 : 4} className="themes" cells={THEMES.map((th) => ({ key: th, img: artUrl(cover(th), true), attr: { 'data-theme-id': th }, onClick: () => { location.hash = `#/pick/${th}`; }, body: <b className="tag">{themeName(th)}</b> }))} />
    <button type="button" className="link" onClick={() => { audio.unlock(); audio.play('tray'); onArt(suggest('all', solved ?? new Set()).id); }}>{t('random')}</button></main>;
}
const cover = (th: Theme) => (inTheme(th).some((a) => a.id === COVER[th]) ? COVER[th] : inTheme(th)[0].id);

/** What was on offer, so that coming back from a picture shows the same three. */
const offered = new Map<Theme, { order: Art[]; at: number; solved: number }>();
/** Three pictures at a time; the ones not solved yet come first. */
function Few({ theme, solved, onArt }: { theme: Theme; solved: Set<string>; onArt: (id: string) => void }) {
  const order = useMemo(() => { const o = offered.get(theme); if (o?.solved === solved.size) return o.order; const mix = inTheme(theme).map((a) => [a, Math.random() + (solved.has(a.id) ? 1 : 0)] as const).sort((a, b) => a[1] - b[1]); const order = mix.map((x) => x[0]); offered.set(theme, { order, at: 0, solved: solved.size }); return order; }, [theme]), [at, setAt] = useState(() => offered.get(theme)!.at), lang = getLang();
  const few = Array.from({ length: Math.min(3, order.length) }, (_, i) => order[(at + i) % order.length]);
  return <main className="few"><h1>{themeName(theme)}</h1>
    <div className="prints">{few.map((a) => <button type="button" key={a.id} data-art={a.id} style={{ flexGrow: a.w / a.h, ['--ar' as string]: a.w / a.h }} onClick={() => { audio.unlock(); audio.play('pick'); onArt(a.id); }}><img src={artUrl(a.id, true)} alt="" width={a.w} height={a.h} /><span><b>{artTitle(a, lang)}</b><small>{a.by[lang === 'ko' ? 0 : 1]}{solved.has(a.id) && <em><Icon n="check" s={15} />{t('solvedOnce')}</em>}</small></span></button>)}</div>
    {order.length > 3 && <button type="button" className="btn soft" onClick={() => { audio.unlock(); audio.play('tray'); const n = (at + 3) % order.length; offered.get(theme)!.at = n; setAt(n); }}><span>{t('others')}</span></button>}
    <nav className="switch" aria-label={t('themes')}>{THEMES.map((th) => <a key={th} href={`#/pick/${th}`} data-theme-id={th} className={th === theme ? 'on' : ''} aria-current={th === theme ? 'page' : undefined} onClick={(e) => { e.preventDefault(); audio.unlock(); audio.play('tap'); history.replaceState(null, '', `#/pick/${th}`); dispatchEvent(new HashChangeEvent('hashchange')); }}>{themeName(th)}</a>)}</nav></main>;
}
