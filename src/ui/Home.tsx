import { useEffect, useMemo, useRef, useState } from 'react';
import { isDailyChain } from '../core/records.ts';
import type { Finished, SavedGame } from '../storage/db.ts';
import { ART, artTitle, artUrl, dailyArt, localDay } from './art.ts';
import { Btn, CutView, Icon, useUrl } from './bits.tsx';
import { getLang, t } from './i18n.ts';
import * as session from './session.ts';

export function GameCard({ g, onOpen, onDelete }: { g: SavedGame; onOpen: () => void; onDelete?: () => void }) {
  const [thumb, setThumb] = useState<Blob>(), url = useUrl((g.progress > 0 && g.snap) || thumb), art = g.pictureId.startsWith('art:') ? artUrl(g.pictureId.slice(4), true) : undefined;
  const pct = Math.round(g.progress * 100);
  // a game that was closed abruptly has no snapshot of the board yet: show its picture
  useEffect(() => { let on = true; if (!g.pictureId.startsWith('art:')) void session.loadPicture(g.pictureId).then((p) => { if (on) setThumb(p?.thumb); }); return () => { on = false; }; }, [g.pictureId]);
  return <div className="card game">
    <button type="button" className="shot" onClick={onOpen} aria-label={`${g.name} ${pct}%`}>{url || art ? <img src={(!g.progress && art) || url || art} alt="" /> : <Icon n="photo" s={40} />}<span className="bar"><i style={{ width: `${pct}%` }} /></span></button>
    <div className="meta"><b>{g.name}</b><small>{t('pieces', { n: g.options.count })} · {pct}%</small></div>
    {onDelete && <Btn icon="trash" kind="ghost" label={t('remove')} onClick={onDelete} />}
  </div>;
}

export function Home({ onFile, onArt, onDaily, onResume, onOpenFile }: { onFile: (f: File) => void; onArt: (id: string) => void; onDaily: () => void; onResume: (id: string) => void; onOpenFile: (f: File) => void }) {
  const file = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null), pbp = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState<SavedGame[]>([]), [done, setDone] = useState<Finished[]>([]);
  useEffect(() => { void session.games().then(setSaved); void session.finished().then(setDone); }, []);
  const day = localDay(), today = dailyArt(day), solvedToday = done.some((f) => f.daily === day), chain = isDailyChain(new Set(done.flatMap((f) => (f.daily ? [f.daily] : []))), day);
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []), lang = getLang();
  const hero = useMemo(() => ART[Math.floor(Math.random() * 6)], []);
  const take = (e: React.ChangeEvent<HTMLInputElement>, go: (f: File) => void) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) go(f); };
  return <main className="home">
    <section className="hero">
      <div className="hero-art"><CutView src={artUrl(hero.id)} w={hero.w} h={hero.h} count={24} shape="classic" complexity={2} apart={4} max={1000} /></div>
      <div className="hero-text">
        <h1>{t('heroTitle')}</h1><p>{t('heroSub')}</p>
        <div className="hero-go"><Btn kind="main" icon="photo" className="big" onClick={() => file.current?.click()}>{t('pickPhoto')}</Btn>
          {touch && <Btn icon="camera" onClick={() => cam.current?.click()}>{t('camera')}</Btn>}
          <Btn icon="dice" onClick={() => onArt(ART[Math.floor(Math.random() * ART.length)].id)}>{t('random')}</Btn></div>
      </div>
      <input ref={file} data-testid="file" type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif" onChange={(e) => take(e, onFile)} />
      <input ref={cam} type="file" hidden accept="image/*" capture="environment" onChange={(e) => take(e, onFile)} />
      <input ref={pbp} data-testid="pbp" type="file" hidden accept=".pbp,application/octet-stream" onChange={(e) => take(e, onOpenFile)} />
    </section>
    {saved.length > 0 && <section><h2>{t('resume')}</h2><div className="shelf">{saved.slice(0, 8).map((g) => <GameCard key={g.id} g={g} onOpen={() => onResume(g.id)} />)}</div></section>}
    <section><button type="button" className="daily" onClick={onDaily}><img src={artUrl(today.id, true)} alt="" /><span><small>{t('today')}{chain > 1 && ` · ${t('streak', { n: chain })}`}</small><b>{artTitle(today, lang)}</b><em>{solvedToday ? t('todayDone') : t('todayNote')}</em></span><i className="btn main">{solvedToday ? <Icon n="check" /> : t('play')}</i></button></section>
    <section><h2>{t('pictures')}</h2><div className="wall">{ART.map((a) => <button type="button" key={a.id} onClick={() => onArt(a.id)} data-art={a.id}><img src={artUrl(a.id, true)} alt="" width={a.w} height={a.h} loading="lazy" /><span><b>{artTitle(a, lang)}</b><small>{a.by[lang === 'ko' ? 0 : 1]}</small></span></button>)}</div></section>
    <footer><Btn icon="file" kind="ghost" onClick={() => pbp.current?.click()}>{t('openFile')}</Btn></footer>
  </main>;
}
