import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../audio/audio.ts';
import { openPicture, PictureError, type Picture } from '../image/picture.ts';
import { native } from '../storage/share.ts';
import type { GameOptions, SavedGame } from '../storage/db.ts';
import { cleanOptions, readPbp } from '../storage/pbpfile.ts';
import { challengeArt, CHALLENGES, unpackSlip, type Level } from '../core/challenge.ts';
import { addLocal, begin } from '../net/rank.ts';
import { ART, THEMES, type Theme } from './art.ts';
import { Btn, Coins, Icon, Logo, type IconName } from './bits.tsx';
import { Challenge } from './Challenge.tsx';
import { Finale } from './Finale.tsx';
import { Home } from './Home.tsx';
import { Library, Records, Settings } from './Pages.tsx';
import { PlayScreen } from './PlayScreen.tsx';
import { Edit, Setup } from './Prepare.tsx';
import { Shop } from './Shop.tsx';
import { Pick } from './Themes.tsx';
import { t, type Key } from './i18n.ts';
import * as session from './session.ts';
import { getSettings, setSettings, useSettings } from './store.ts';
import { egg, EGG_PAY, useWallet, welcome } from './wallet.ts';

type Tab = 'home' | 'challenge' | 'shop' | 'library' | 'records' | 'settings';
const TABS: readonly string[] = ['challenge', 'shop', 'library', 'records', 'settings'];
type View = { v: Tab } | { v: 'pick'; theme: Theme | null } | { v: 'edit' } | { v: 'setup' } | { v: 'play'; id: string };
const parse = (): View => {
  const h = location.hash.slice(2).split('?')[0], [a, b] = h.split('/');
  if (a === 'play' && b) return { v: 'play', id: b };
  if (a === 'edit' || a === 'setup') return { v: a };
  if (a === 'pick') return { v: 'pick', theme: THEMES.find((x) => x === b) ?? null };
  if (TABS.includes(a)) return { v: a as Tab };
  return { v: 'home' };
};
const go = (path: string, replace = false) => { const u = `#/${path}`; if (replace) { history.replaceState(null, '', u); dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = u; };
interface InstallEvent extends Event { prompt(): Promise<void> }

export function App() {
  useSettings();
  const [view, setView] = useState<View>(parse), [draft, setDraft] = useState<{ pic: Picture; bmp: ImageBitmap | null } | null>(null), [setup, setSetup] = useState<Picture | null>(null);
  const [playing, setPlaying] = useState<{ game: SavedGame; pic: Picture } | null>(null), [load, setLoad] = useState<{ f: number; s: Key } | null>(null), [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null), [drag, setDrag] = useState(false), [busy, setBusy] = useState(false), [install, setInstall] = useState<InstallEvent | null>(null);
  const [focus, setFocus] = useState<{ day: string; level: Level } | null>(null), [party, setParty] = useState(0), knocks = useRef<number[]>([]), w = useWallet();
  const noteTimer = useRef(0);
  const say = useCallback((text: string, bad = false) => { setNote({ text, bad }); clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(null), bad ? 7000 : 2600); }, []);
  const failed = useCallback((e: unknown) => {
    console.error(e); setLoad(null);
    const k = e instanceof PictureError ? ({ type: 'errType', broken: 'errBroken', huge: 'errHuge', empty: 'errEmpty', small: 'errSmall' } as const)[e.code] : e instanceof Error && e.message === 'offline' ? 'errNet' : 'errFile';
    say(t(k), true);
  }, [say]);

  const openArt = useCallback(async (id: string, replace = false) => { try { setSetup(await session.artPicture(id)); go(`setup?art=${id}`, replace); } catch (e) { failed(e); } }, [failed]);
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
      if (h.startsWith('#/rank?')) {
        // a ranking sent by a friend: merge it with the one on this device
        const s = unpackSlip(new URLSearchParams(h.slice(7)).get('d') ?? '');
        if (s) { addLocal(s); setFocus({ day: s.day, level: s.level }); say(t('rankMerged', { n: s.list.length })); go('challenge', true); } else { say(t('errLink'), true); go('', true); }
        return;
      }
      if (!h.startsWith('#/challenge') && !h.startsWith('#/play')) setFocus(null);
      setView(parse()); scrollTo(0, 0);
    };
    addEventListener('hashchange', f); f(); // listen first: a shared link moves on to another address at once
    void session.finished().then((d) => { const n = welcome(d); if (n) say(t('welcomeCoins', { n: n.toLocaleString() })); });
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

  const start = async (pic: Picture, o: GameOptions, x: session.Extra = {}) => { setBusy(true); audio.play('screen'); await new Promise((r) => setTimeout(r, 30)); try { const g = await session.newGame(pic, o, x); setPlaying({ game: g, pic }); go(`play/${g.id}`, parse().v !== 'home'); } catch (e) { failed(e); } finally { setBusy(false); } };
  /** Everybody gets the same picture, cut, turns and rules on the same day. */
  const challenge = async (day: string, level: Level, fresh = false) => {
    const c = CHALLENGES.find((x) => x.id === level)!, open = (await session.games()).find((g) => g.daily === day && g.level === level);
    if (open && !fresh) return openGame(open);
    try { const pic = await session.artPicture(challengeArt(day, level)), ticket = await begin(day, level); await start(pic, { ...cleanOptions({}), count: c.count, rotation: c.rotation, mode: 'challenge', hints: false, preview: true, start: getSettings().options.start }, { daily: day, level, ticket }); } catch (e) { failed(e); }
  };
  const again = async (g: SavedGame) => { if (g.level && g.daily) return challenge(g.daily, g.level, true); const pic = await session.loadPicture(g.pictureId) ?? playing?.pic; if (pic) await start(pic, g.options); };

  const knock = () => {
    const now = Date.now(); knocks.current = [...knocks.current.filter((x) => now - x < 2600), now];
    if (knocks.current.length < 7) return;
    knocks.current = []; audio.play('complete'); if (!getSettings().calm) setParty((n) => n + 1);
    say(egg('logo') ? t('eggLogo', { n: EGG_PAY }) : t('eggAgain'));
  };

  if (view.v === 'play') return <>{playing && playing.game.id === view.id && <PlayScreen key={playing.game.id} {...playing} toast={say} onLeave={() => go('', true)} onAgain={(g) => void again(g)} onArt={(id) => void openArt(id, true)} onChallenge={(day, level) => void challenge(day, level)} onRanking={(day, level) => { setFocus({ day, level }); go('challenge', true); }} />}{note && <div className={`toast ${note.bad ? 'bad' : ''}`} role="status">{note.text}</div>}</>;
  const tabs: [Tab, IconName][] = [['home', 'home'], ['challenge', 'flag'], ['shop', 'shop'], ['library', 'box'], ['records', 'cup']], inner = view.v === 'edit' || view.v === 'setup', tap = () => { audio.unlock(); audio.play('tap'); };
  return <div className={`app ${inner ? 'inner' : ''}`}>
    <header className="top">{(inner || view.v === 'pick') && <Btn icon="back" kind="ghost" label={t('back')} onClick={() => history.back()} />}<a href="#/" aria-label="Piece by Piece" onClick={() => { audio.unlock(); knock(); }}><Logo /></a>
      <nav className="tabs">{tabs.map(([k, i]) => <a key={k} href={`#/${k === 'home' ? '' : k}`} className={view.v === k || (k === 'home' && view.v === 'pick') ? 'on' : ''} aria-current={view.v === k ? 'page' : undefined} onClick={() => { tap(); if (k === 'challenge') setFocus(null); }}><Icon n={i} /><span>{t(k)}</span></a>)}</nav>
      <div className="corner"><a href="#/shop" className="purse" aria-label={t('coinsN', { n: w.coins })} onClick={tap}><Coins n={w.coins} /></a><a href="#/settings" className={`gear ${view.v === 'settings' ? 'on' : ''}`} aria-label={t('settings')} title={t('settings')} onClick={tap}><Icon n="gear" /></a></div></header>
    {view.v === 'home' && <Home onFile={openFile} onResume={(id) => void session.loadGame(id).then(openGame)} onOpenFile={openPbp} />}
    {view.v === 'pick' && <Pick theme={view.theme} onArt={(id) => void openArt(id)} />}
    {view.v === 'challenge' && <Challenge key={focus ? focus.day + focus.level : ''} focus={focus} busy={busy} toast={say} onToday={() => setFocus(null)} onStart={(d, l) => void challenge(d, l)} />}{view.v === 'shop' && <Shop />}
    {view.v === 'edit' && draft?.bmp && <Edit pic={draft.pic} bmp={draft.bmp} onError={failed} onOther={() => go('', true)} onNext={(p) => { setSetup(p); go('setup'); }} />}
    {view.v === 'setup' && setup && <Setup key={setup.id} pic={setup} busy={busy} onStart={(o) => void start(setup, o)} />}
    {view.v === 'library' && <Library onResume={(id) => void session.loadGame(id).then(openGame)} onAgain={async (id) => { const p = await session.loadPicture(id); if (p) { setSetup(p); go('setup'); } else say(t('errMissing'), true); }} />}
    {view.v === 'records' && <Records />}{view.v === 'settings' && <Settings install={install ? () => void install.prompt() : null} />}
    {party > 0 && <Finale key={party} kind={party % 2 ? 'fireworks' : 'cosmos'} seconds={6} onEnd={() => setParty(0)} />}
    {drag && <div className="drop"><p><Icon n="photo" s={44} />{t('dropHere')}</p></div>}
    {load && <div className="veil"><p>{t(load.s)}</p><span className="bar"><i style={{ width: `${load.f * 100}%` }} /></span></div>}
    {note && <div className={`toast ${note.bad ? 'bad' : ''}`} role={note.bad ? 'alert' : 'status'}>{note.text}</div>}
  </div>;
}
