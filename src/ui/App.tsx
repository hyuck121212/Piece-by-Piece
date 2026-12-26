import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../audio/audio.ts';
import { openPicture, PictureError, type Picture } from '../image/picture.ts';
import { native } from '../storage/share.ts';
import type { GameOptions, SavedGame } from '../storage/db.ts';
import { cleanOptions, readPbp } from '../storage/pbpfile.ts';
import { ART, dailyArt, localDay } from './art.ts';
import { Btn, Icon, Logo, type IconName } from './bits.tsx';
import { Home } from './Home.tsx';
import { Library, Records, Settings } from './Pages.tsx';
import { PlayScreen } from './PlayScreen.tsx';
import { Edit, Setup } from './Prepare.tsx';
import { t, type Key } from './i18n.ts';
import * as session from './session.ts';
import { getSettings, setSettings, useSettings } from './store.ts';

type Tab = 'home' | 'library' | 'records' | 'settings';
type View = { v: Tab } | { v: 'edit' } | { v: 'setup' } | { v: 'play'; id: string };
const parse = (): View => {
  const h = location.hash.slice(2).split('?')[0], [a, b] = h.split('/');
  if (a === 'play' && b) return { v: 'play', id: b };
  if (a === 'edit' || a === 'setup' || a === 'library' || a === 'records' || a === 'settings') return { v: a };
  return { v: 'home' };
};
const go = (path: string, replace = false) => { const u = `#/${path}`; if (replace) { history.replaceState(null, '', u); dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = u; };
interface InstallEvent extends Event { prompt(): Promise<void> }

export function App() {
  useSettings();
  const [view, setView] = useState<View>(parse), [draft, setDraft] = useState<{ pic: Picture; bmp: ImageBitmap | null } | null>(null), [setup, setSetup] = useState<Picture | null>(null);
  const [playing, setPlaying] = useState<{ game: SavedGame; pic: Picture } | null>(null), [load, setLoad] = useState<{ f: number; s: Key } | null>(null), [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null), [drag, setDrag] = useState(false), [busy, setBusy] = useState(false), [install, setInstall] = useState<InstallEvent | null>(null);
  const noteTimer = useRef(0);
  const say = useCallback((text: string, bad = false) => { setNote({ text, bad }); clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(null), bad ? 7000 : 2600); }, []);
  const failed = useCallback((e: unknown) => {
    console.error(e); setLoad(null);
    const k = e instanceof PictureError ? ({ type: 'errType', broken: 'errBroken', huge: 'errHuge', empty: 'errEmpty', small: 'errSmall' } as const)[e.code] : e instanceof Error && e.message === 'offline' ? 'errNet' : 'errFile';
    say(t(k), true);
  }, [say]);

  const openArt = useCallback(async (id: string) => { try { setSetup(await session.artPicture(id)); go(`setup?art=${id}`); } catch (e) { failed(e); } }, [failed]);
  const openGame = useCallback(async (g: SavedGame | undefined) => {
    const pic = g && (await session.loadPicture(g.pictureId).catch(() => undefined));
    if (!g || !pic) { say(t('errMissing'), true); go('', true); return; }
    setPlaying({ game: g, pic }); if (parse().v !== 'play' || location.hash !== `#/play/${g.id}`) go(`play/${g.id}`, parse().v !== 'home' && parse().v !== 'library');
  }, [say]);
  const openPbp = useCallback(async (f: Blob) => { setLoad({ f: 0.3, s: 'loading' }); try { const c = await readPbp(f), { pic, bmp } = await openPicture(c.picture, c.name || 'Puzzle'); bmp.close(); await openGame(await session.importGame(c, pic)); setLoad(null); } catch (e) { failed(e instanceof PictureError ? e : new Error(String(e))); } }, [failed, openGame]);
  const openFile = useCallback(async (f: File) => {
    if (/\.pbp$/i.test(f.name)) return openPbp(f);
    audio.unlock(); setLoad({ f: 0.05, s: 'loading' });
    try { const r = await openPicture(f, f.name, (x, s) => setLoad({ f: x, s: s === 'convert' ? 'converting' : 'loading' })); setDraft((d) => { d?.bmp?.close(); return r; }); setLoad(null); go('edit'); } catch (e) { failed(e); }
  }, [failed, openPbp]);

  useEffect(() => {
    const f = () => {
      const h = location.hash;
      if (h.startsWith('#/new?')) {
        // shared settings for a built-in picture
        const q = Object.fromEntries(new URLSearchParams(h.slice(6))), id = q.art;
        if (ART.some((a) => a.id === id)) { const o = cleanOptions({ ...getSettings().options, ...q, count: +q.count || 64, complexity: +q.complexity || 2, limit: +q.limit || 20 }); setSettings({ options: o }); void session.artPicture(id).then((p) => { setSetup(p); go(`setup?art=${id}`, true); }, failed); } else go('', true);
        return;
      }
      setView(parse()); scrollTo(0, 0);
    };
    f(); addEventListener('hashchange', f);
    const inst = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    addEventListener('beforeinstallprompt', inst);
    const wake = () => audio.unlock(); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    const vis = () => audio.suspend(document.hidden); document.addEventListener('visibilitychange', vis);
    if (native) void import('@capacitor/app').then(({ App: A }) => A.addListener('backButton', () => { const d = document.querySelector('dialog[open]'); if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); else if (parse().v === 'play') dispatchEvent(new Event('pbp:leave')); else if (parse().v === 'home') void A.exitApp(); else history.back(); }));
    return () => { removeEventListener('hashchange', f); removeEventListener('beforeinstallprompt', inst); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); document.removeEventListener('visibilitychange', vis); };
  }, []);

  // A page reload or bookmark lands here with only the address.
  useEffect(() => {
    if (view.v === 'play' && playing?.game.id !== view.id) void session.loadGame(view.id).then(openGame);
    if (view.v !== 'play' && playing) setPlaying(null);
    const art = view.v === 'setup' ? new URLSearchParams(location.hash.split('?')[1]).get('art') : null;
    if (art && ART.some((a) => a.id === art)) { if (setup?.id !== `art:${art}`) void session.artPicture(art).then(setSetup, (e) => { failed(e); go('', true); }); }
    else if ((view.v === 'edit' && !draft) || (view.v === 'setup' && !setup)) go('', true);
  }, [view]);

  useEffect(() => {
    const can = () => view.v !== 'play' && view.v !== 'edit';
    const over = (e: DragEvent) => { if (can() && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setDrag(true); } }, out = (e: DragEvent) => { if (!e.relatedTarget) setDrag(false); };
    const put = (e: DragEvent) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer?.files[0]; if (f && can()) void openFile(f); };
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f && can()) void openFile(f); };
    addEventListener('dragover', over); addEventListener('dragleave', out); addEventListener('drop', put); addEventListener('paste', paste);
    return () => { removeEventListener('dragover', over); removeEventListener('dragleave', out); removeEventListener('drop', put); removeEventListener('paste', paste); };
  }, [view, openFile]);

  const start = async (pic: Picture, o: GameOptions, daily?: string) => { setBusy(true); audio.play('screen'); await new Promise((r) => setTimeout(r, 30)); try { const g = await session.newGame(pic, o, daily); setPlaying({ game: g, pic }); go(`play/${g.id}`, parse().v !== 'home'); } catch (e) { failed(e); } finally { setBusy(false); } };
  const daily = async () => {
    const day = localDay(), open = (await session.games()).find((g) => g.daily === day);
    if (open) return openGame(open);
    try { await start(await session.artPicture(dailyArt(day).id), { ...cleanOptions({}), count: 64, start: getSettings().options.start }, day); } catch (e) { failed(e); }
  };
  const again = async (g: SavedGame) => { const pic = await session.loadPicture(g.pictureId) ?? playing?.pic; if (pic) await start(pic, g.options); };

  if (view.v === 'play') return <>{playing && playing.game.id === view.id && <PlayScreen key={playing.game.id} {...playing} toast={say} onLeave={() => go('', true)} onAgain={(g) => void again(g)} />}{note && <div className={`toast ${note.bad ? 'bad' : ''}`} role="status">{note.text}</div>}</>;
  const tabs: [Tab, IconName][] = [['home', 'home'], ['library', 'box'], ['records', 'cup'], ['settings', 'gear']], inner = view.v === 'edit' || view.v === 'setup';
  return <div className={`app ${inner ? 'inner' : ''}`}>
    <header className="top">{inner && <Btn icon="back" kind="ghost" label={t('back')} onClick={() => history.back()} />}<a href="#/" aria-label="Piece by Piece"><Logo /></a>
      <nav className="tabs">{tabs.map(([k, i]) => <a key={k} href={`#/${k === 'home' ? '' : k}`} className={view.v === k ? 'on' : ''} aria-current={view.v === k ? 'page' : undefined} onClick={() => { audio.unlock(); audio.play('tap'); }}><Icon n={i} /><span>{t(k)}</span></a>)}</nav></header>
    {view.v === 'home' && <Home onFile={openFile} onArt={openArt} onDaily={daily} onResume={(id) => void session.loadGame(id).then(openGame)} onOpenFile={openPbp} />}
    {view.v === 'edit' && draft?.bmp && <Edit pic={draft.pic} bmp={draft.bmp} onError={failed} onOther={() => go('', true)} onNext={(p) => { setSetup(p); go('setup'); }} />}
    {view.v === 'setup' && setup && <Setup key={setup.id} pic={setup} busy={busy} onStart={(o) => void start(setup, o)} />}
    {view.v === 'library' && <Library onResume={(id) => void session.loadGame(id).then(openGame)} onAgain={async (id) => { const p = await session.loadPicture(id); if (p) { setSetup(p); go('setup'); } else say(t('errMissing'), true); }} />}
    {view.v === 'records' && <Records />}{view.v === 'settings' && <Settings install={install ? () => void install.prompt() : null} />}
    {drag && <div className="drop"><p><Icon n="photo" s={44} />{t('dropHere')}</p></div>}
    {load && <div className="veil"><p>{t(load.s)}</p><span className="bar"><i style={{ width: `${load.f * 100}%` }} /></span></div>}
    {note && <div className={`toast ${note.bad ? 'bad' : ''}`} role={note.bad ? 'alert' : 'status'}>{note.text}</div>}
  </div>;
}
