import { useEffect, useMemo, useRef, useState } from 'react';
import { challengeArt, challengeDay, CHALLENGES } from '../core/challenge.ts';
import { isDailyChain } from '../core/records.ts';
import type { Finished, SavedGame } from '../storage/db.ts';
import { ART, artUrl } from './art.ts';
import { Btn, Icon, useNarrow, useUrl } from './bits.tsx';
import { t } from './i18n.ts';
import { Pieces } from './Pieces.tsx';
import * as session from './session.ts';

export function GameCard({ g, onOpen, onDelete }: { g: SavedGame; onOpen: () => void; onDelete?: () => void }) {
  const [thumb, setThumb] = useState<Blob>(), url = useUrl((g.progress > 0 && g.snap) || thumb), art = g.pictureId.startsWith('art:') ? artUrl(g.pictureId.slice(4), true) : undefined;
  const pct = Math.round(g.progress * 100);
  // a game that was closed abruptly has no snapshot of the board yet: show its picture
  useEffect(() => { let on = true; if (!g.pictureId.startsWith('art:')) void session.loadPicture(g.pictureId).then((p) => { if (on) setThumb(p?.thumb); }); return () => { on = false; }; }, [g.pictureId]);
  return <div className="card game">
    <button type="button" className="shot" onClick={onOpen} aria-label={`${g.name} ${pct}%`}>{url || art ? <img src={(!g.progress && art) || url || art} alt="" /> : <Icon n="photo" s={40} />}<span className="bar"><i style={{ width: `${pct}%` }} /></span></button>
    <div className="meta"><b>{g.name}</b><small>{g.level ? `${t('challenge')} · ` : ''}{t('pieces', { n: g.options.count })} · {pct}%</small></div>
    {onDelete && <Btn icon="trash" kind="ghost" label={t('remove')} onClick={onDelete} />}
  </div>;
}

export function Home({ onFile, onResume, onOpenFile }: { onFile: (f: File) => void; onResume: (id: string) => void; onOpenFile: (f: File) => void }) {
  const file = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null), pbp = useRef<HTMLInputElement>(null), narrow = useNarrow();
  const [saved, setSaved] = useState<SavedGame[]>([]), [done, setDone] = useState<Finished[]>([]), touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  useEffect(() => { void session.games().then(setSaved); void session.finished().then(setDone); }, []);
  const day = challengeDay(), beat = new Set(done.filter((f) => f.daily === day && f.level).map((f) => f.level)), chain = isDailyChain(new Set(done.flatMap((f) => (f.daily ? [f.daily] : []))), day);
  const sample = useMemo(() => ART[Math.floor(Math.random() * 6)], []);
  const take = (e: React.ChangeEvent<HTMLInputElement>, go: (f: File) => void) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) go(f); };
  return <main className="home">
    <h1>{t('heroTitle')}</h1>
    <Pieces cols={narrow ? 1 : 2} className="two" cells={[
      { key: 'mine', attr: { 'data-testid': 'mine' }, onClick: () => file.current?.click(), body: <><b>{t('mine')}</b><small>{t(touch ? 'mineTouch' : 'mineNote')}</small></>, extra: touch && <button type="button" className="link" onClick={() => cam.current?.click()}>{t('camera')}</button> },
      { key: 'none', img: artUrl(sample.id), attr: { 'data-testid': 'none' }, onClick: () => { location.hash = '#/pick'; }, body: <span className="tag"><b>{t('noPhoto')}</b><small>{t('noPhotoNote')}</small></span> },
    ]} />
    <input ref={file} data-testid="file" type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif" onChange={(e) => take(e, onFile)} />
    <input ref={cam} type="file" hidden accept="image/*" capture="environment" onChange={(e) => take(e, onFile)} />
    <input ref={pbp} data-testid="pbp" type="file" hidden accept=".pbp,application/octet-stream" onChange={(e) => take(e, onOpenFile)} />
    {saved.length > 0 && <section><h2>{t('resume')}</h2><div className="shelf">{saved.slice(0, 8).map((g) => <GameCard key={g.id} g={g} onOpen={() => onResume(g.id)} />)}</div></section>}
    <a href="#/challenge" className="daily"><span className="trio">{CHALLENGES.map((c) => <img key={c.id} src={artUrl(challengeArt(day, c.id), true)} alt="" />)}</span><span className="daily-text"><b>{t('todayCh')}</b><small>{beat.size === 3 ? t('chAll') : beat.size ? t('chSome', { n: beat.size }) : t('chCardNote')}{chain > 1 && ` · ${t('streak', { n: chain })}`}</small></span><span className="link">{t(beat.size === 3 ? 'ranking' : 'play')}</span></a>
    <footer><p>{t('privacy')}</p><button type="button" className="link" onClick={() => pbp.current?.click()}>{t('openFile')}</button></footer>
  </main>;
}
