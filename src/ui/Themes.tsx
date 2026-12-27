import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/audio.ts';
import type { Finished } from '../storage/db.ts';
import { ART, artTitle, artUrl, THEMES, type Art, type Theme } from './art.ts';
import { Btn, Icon, Sheet } from './bits.tsx';
import { getLang, t, type Key } from './i18n.ts';
import * as session from './session.ts';

export const inTheme = (th: Theme | 'all') => (th === 'all' ? ART : ART.filter((a) => a.themes.includes(th)));
/** A picture to try next: from the wanted theme, and not solved yet if there is one left. */
export function suggest(th: Theme | 'all', solved: Set<string>, not?: string): Art {
  const l = inTheme(th).filter((a) => a.id !== not), fresh = l.filter((a) => !solved.has(a.id)), from = fresh.length ? fresh : l;
  return from[Math.floor(Math.random() * from.length)];
}
export const solvedArt = (f: Finished[]) => new Set(f.flatMap((x) => (x.pictureId.startsWith('art:') ? [x.pictureId.slice(4)] : [])));

export function Chips({ value, onChange }: { value: Theme | 'all'; onChange: (v: Theme | 'all') => void }) {
  return <div className="chips" role="radiogroup" aria-label={t('themes')}>{(['all', ...THEMES] as const).map((k) => <button type="button" key={k} role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} data-theme-id={k} onClick={() => { audio.unlock(); audio.play('tap'); onChange(k); }}>{t(`th_${k}` as Key)}</button>)}</div>;
}
export function Wall({ theme, solved, onArt }: { theme: Theme | 'all'; solved: Set<string>; onArt: (id: string) => void }) {
  const lang = getLang();
  return <div className="wall">{inTheme(theme).map((a) => <button type="button" key={a.id} onClick={() => onArt(a.id)} data-art={a.id}><img src={artUrl(a.id, true)} alt="" width={a.w} height={a.h} loading="lazy" />{solved.has(a.id) && <i className="stamp"><Icon n="check" s={18} /></i>}<span><b>{artTitle(a, lang)}</b><small>{a.by[lang === 'ko' ? 0 : 1]}</small></span></button>)}</div>;
}

/** The window behind "choose a picture": own photos first, ready-made ones right below. */
export function PhotoSheet({ onClose, onFile, onCamera, onArt }: { onClose: () => void; onFile: () => void; onCamera: () => void; onArt: (id: string) => void }) {
  const [th, setTh] = useState<Theme | 'all'>('all'), [solved, setSolved] = useState<Set<string>>(new Set()), [pick, setPick] = useState<Art>(() => suggest('all', new Set())), lang = getLang(), touched = useRef(false);
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  useEffect(() => { void session.finished().then((f) => { const s = solvedArt(f); setSolved(s); if (!touched.current) setPick((p) => (s.has(p.id) ? suggest('all', s) : p)); }); }, []);
  const theme = (v: Theme | 'all') => { touched.current = true; setTh(v); setPick(suggest(v, solved)); };
  return <Sheet title={t('photoTitle')} wide onClose={onClose}>
    <div className="own"><button type="button" className="well" onClick={onFile}><Icon n="photo" s={34} /><b>{t('fromDevice')}</b><small>{t(touch ? 'fromDeviceTouch' : 'fromDeviceNote')}</small></button>{touch && <Btn icon="camera" onClick={onCamera}>{t('camera')}</Btn>}</div>
    <p className="or">{t('orOurs')}</p>
    <Chips value={th} onChange={theme} />
    <div className="tryit" data-testid="suggest"><button type="button" className="tryit-pic" onClick={() => onArt(pick.id)} aria-label={artTitle(pick, lang)}><img key={pick.id} src={artUrl(pick.id, true)} alt="" /></button><div><small>{t('tryThis')}</small><b>{artTitle(pick, lang)}</b><span className="row"><Btn kind="main" onClick={() => onArt(pick.id)}>{t('useThis')}</Btn><Btn icon="dice" label={t('another')} silent onClick={() => { audio.play('tray'); touched.current = true; setPick(suggest(th, solved, pick.id)); }} /></span></div></div>
    <Wall theme={th} solved={solved} onArt={onArt} /></Sheet>;
}
