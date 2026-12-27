import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../audio/audio.ts';
import { unpackPuzzle } from '../core/serialize.ts';
import { achievements } from '../core/records.ts';
import { Play, type PlayEvent, type PlayOptions } from '../engine/play.ts';
import { extOf, forTexture, type Picture } from '../image/picture.ts';
import type { Audit } from '../render/renderer.ts';
import { rescue, type Finished, type SavedGame } from '../storage/db.ts';
import { FILE_EXT, writePbp, type FileKind } from '../storage/pbpfile.ts';
import { deliver, native } from '../storage/share.ts';
import { CHALLENGES, type Level } from '../core/challenge.ts';
import { reward, type Reward } from '../core/economy.ts';
import { textRng } from '../core/rng.ts';
import { addLocal, player, submit } from '../net/rank.ts';
import { artTitle, artUrl, ART, type Art } from './art.ts';
import { Ask, Btn, clock, Coins, Icon, Seg, Sheet, Slider, useUrl } from './bits.tsx';
import { levelName, Ranking, shareRank } from './Challenge.tsx';
import { Critter } from './Critter.tsx';
import { Finale } from './Finale.tsx';
import { SoundFields } from './Pages.tsx';
import { solvedArt, suggest } from './Themes.tsx';
import { click, cloth, earn, finaleFx, FRIEND_PAY, FRIENDS, hidden, ITEMS, joinFx, LUCKY_PAY, MEDAL_PAY, meet, owns, takeLucky, trailFx, used, useWallet, wear, type Friend } from './wallet.ts';
import { getLang, t, type Key } from './i18n.ts';
import * as session from './session.ts';
import { buzz, isDark, setSettings, tableLook, TABLES, useSettings, getSettings, type Settings } from './store.ts';

const optionsOf = (g: SavedGame, s: Settings): PlayOptions => ({
  rotation: g.options.rotation, tolerance: g.options.tolerance, boardSnap: g.options.boardSnap, guide: g.options.guide,
  ...tableLook(cloth(), s.table), joinFx: joinFx(), trailFx: trailFx(), quality: s.quality, calm: s.calm, touchAid: s.touchAid,
});

export function shareLink(g: Pick<SavedGame, 'pictureId' | 'options'>): string {
  const o = g.options, base = native ? 'https://hyuck121212.github.io/Piece-by-Piece/' : location.href.split('#')[0];
  return `${base}#/new?${new URLSearchParams({ art: g.pictureId.slice(4), count: String(o.count), rotation: o.rotation, shape: o.shape, complexity: String(o.complexity), mode: o.mode, limit: String(o.limit) })}`;
}

function Reference({ url, onClose }: { url: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0 }), [big, setBig] = useState(false);
  const down = (e: React.PointerEvent) => {
    const el = ref.current!, sx = e.clientX - at.current.x, sy = e.clientY - at.current.y, x0 = e.clientX, y0 = e.clientY; let moved = false;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => { if (Math.hypot(m.clientX - x0, m.clientY - y0) > 5) moved = true; at.current = { x: m.clientX - sx, y: m.clientY - sy }; el.style.translate = `${at.current.x}px ${at.current.y}px`; };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); if (!moved) setBig((b) => !b); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  };
  return <div ref={ref} className={`reference ${big ? 'big' : ''}`} onPointerDown={down}><img src={url} alt={t('original')} draggable={false} /><button type="button" aria-label={t('close')} onPointerDown={(e) => e.stopPropagation()} onClick={onClose}><Icon n="x" s={16} /></button></div>;
}

export function SendSheet({ g, pic, onClose, toast }: { g: SavedGame; pic: Picture; onClose: () => void; toast: (s: string) => void }) {
  const send = async (kind: FileKind) => { const r = await deliver(writePbp(kind, g, pic), g.name, FILE_EXT, true, t('tagline')); if (r === 'saved') toast(t('exported')); if (r !== 'cancelled') onClose(); };
  const link = async () => { const u = shareLink(g); try { await navigator.clipboard.writeText(u); toast(t('copied')); } catch { prompt(t('sendLink'), u); } onClose(); };
  const Item = ({ a, b, go, icon }: { a: Key; b: Key; go: () => void; icon: 'send' | 'photo' | 'file' | 'link' }) => <button type="button" className="item" onClick={go}><Icon n={icon} /><span><b>{t(a)}</b><small>{t(b)}</small></span></button>;
  return <Sheet title={t('sendTitle')} onClose={onClose}><p className="note">{t('sendNote')}</p><div className="items"><Item a="sendCut" b="sendCutNote" icon="send" go={() => void send('cut')} /><Item a="sendPic" b="sendPicNote" icon="photo" go={() => void send('picture')} /><Item a="sendProgress" b="sendProgressNote" icon="file" go={() => void send('progress')} />{pic.source === 'builtin' && <Item a="sendLink" b="sendLinkNote" icon="link" go={() => void link()} />}</div></Sheet>;
}

/** The earned coins run up to their sum. */
function CountUp({ n }: { n: number }) {
  const [v, setV] = useState(getSettings().calm ? n : 0);
  useEffect(() => { if (getSettings().calm) return; const t0 = performance.now(); let raf = 0; const f = (now: number) => { const u = Math.min(1, (now - t0) / 900); setV(Math.round(n * (1 - (1 - u) ** 3))); if (u < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [n]);
  return <span className="sum">+<Coins n={v} s={30} /></span>;
}

type Panel = null | 'menu' | 'send' | 'restart' | 'time';

export function PlayScreen({ game, pic, onLeave, onAgain, onArt, onChallenge, onRanking, toast }: { game: SavedGame; pic: Picture; onLeave: () => void; onAgain: (g: SavedGame) => void; onArt: (id: string) => void; onChallenge: (day: string, l: Level) => void; onRanking: (day: string, l: Level) => void; toast: (s: string) => void }) {
  const s = useSettings(), canvas = useRef<HTMLCanvasElement>(null), root = useRef<HTMLDivElement>(null), safe = useRef<HTMLDivElement>(null);
  const play = useRef<Play | null>(null), rec = useRef<SavedGame>(game), saver = useRef(0), dropped = useRef(false);
  const [ready, setReady] = useState(false), [panel, setPanel] = useState<Panel>(null), [ref, setRef] = useState(false), [, bump] = useState(0), [pct, setPct] = useState(game.progress), [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ f: Finished; best: boolean; medals: string[]; pay: Reward; next: Art; sent?: { rank: number; players: number } | null } | null>(null), [showDone, setShowDone] = useState(false), [compare, setCompare] = useState(false), [split, setSplit] = useState(50), [audit, setAudit] = useState<Audit | null>(null);
  const handle = useRef<HTMLDivElement>(null), loupe = useRef<HTMLDivElement>(null), time = useRef<HTMLSpanElement>(null), orig = useRef<HTMLDivElement>(null), noLimit = useRef(false), hold = useRef(false);
  const w = useWallet(), [friend, setFriend] = useState<{ k: Friend; x: number; y: number; got?: boolean } | null>(null), [showing, setShowing] = useState(false), friendTimer = useRef(0), secret = useRef(game.level ? null : hidden(game.id, game.options.count, !!ART.find((a) => `art:${a.id}` === pic.id)?.themes.includes('sea')));
  const url = useUrl(pic.blob), o = game.options, turn = o.rotation !== 'none';

  const layout = useCallback(() => {
    const p = play.current, el = root.current;
    if (!p || !el) return;
    const W = el.clientWidth, H = el.clientHeight, c = getComputedStyle(safe.current!), px = (v: string) => parseFloat(v) || 0;
    const st = px(c.paddingTop), sr = px(c.paddingRight), sb = px(c.paddingBottom), sl = px(c.paddingLeft), low = H <= 480 && W >= H;
    if (p.finished) { const side = W >= 860 || low; p.resize(W, H, side ? { top: st + 16, right: sr + (low ? 300 : 392), bottom: sb + 16, left: sl + 16 } : { top: st + 16, right: 8, bottom: sb + Math.min(H * 0.56, 400), left: 8 }); }
    else p.resize(W, H, low ? { top: st + 50, right: sr, bottom: sb + 4, left: sl + 58 } : { top: st + 58, right: sr, bottom: sb + 66, left: sl });
  }, []);

  const save = useCallback((now = false) => {
    const write = () => {
      const p = play.current; saver.current = 0;
      if (!p || p.finished || !p.game) return;
      rec.current = { ...rec.current, rev: rec.current.rev + 1, updatedAt: Date.now(), board: p.game.state(), stats: { ...p.stats, ms: p.elapsed() }, cam: p.cam, trayOpen: p.trayOpen, progress: p.game.progress() };
      return rec.current;
    };
    clearTimeout(saver.current);
    if (now) { const g = write(); if (g) { rescue(g); void session.saveGame(g); } } else saver.current = window.setTimeout(() => { const g = write(); if (g) void session.saveGame(g).then((e) => setErr(e ? t(e === 'full' ? 'errFull' : 'errBlocked') : null)); }, 500);
  }, []);

  const onDone = useCallback(async () => {
    const p = play.current!, before = await session.finished();
    const f: Finished = { id: crypto.randomUUID(), pictureId: pic.id, name: game.name, at: Date.now(), count: o.count, rotation: o.rotation, shape: o.shape, mode: o.mode, stats: { ...p.stats }, daily: game.daily, level: game.level };
    const same = before.filter((x) => x.count === f.count && (x.rotation !== 'none') === (f.rotation !== 'none'));
    clearTimeout(saver.current);
    await session.complete(rec.current, f);
    const had = new Set(achievements(before).filter((a) => a.got).map((a) => a.id));
    const medals = achievements([...before, f]).filter((a) => a.got && !had.has(a.id)).map((a) => a.id), first = game.level && !before.some((x) => x.daily === game.daily && x.level === game.level) ? CHALLENGES.find((c) => c.id === game.level)!.first : 0;
    const pay = reward({ count: f.count, rotation: f.rotation, hints: f.stats.hints, mode: game.level ? 'challenge' : f.mode === 'timed' && noLimit.current ? 'free' : f.mode }, first + medals.length * MEDAL_PAY);
    const solved = solvedArt([...before, f]), here = ART.find((a) => `art:${a.id}` === pic.id); earn(pay.total);
    setDone({ f, best: same.length > 0 && same.every((x) => x.stats.ms > f.stats.ms), medals, pay, next: suggest(here && Math.random() < 0.6 ? here.themes[0] : 'all', solved, here?.id) });
    if (game.level && game.daily) {
      addLocal({ day: game.daily, level: game.level, list: [{ id: player().id, name: player().name, ms: Math.round(f.stats.ms), moves: f.stats.moves }] });
      void submit(rec.current.ticket, f.stats.ms, f.stats.moves).then((sent) => setDone((d) => d && { ...d, sent }));
    }
    const calm = getSettings().calm; if (!calm) setTimeout(() => setShowing(true), 1000);
    setTimeout(() => { setShowDone(true); audio.play('coin'); setTimeout(() => audio.play('coin'), 130); }, calm ? 700 : 2600);
  }, []);

  useEffect(() => {
    let dead = false, p: Play | null = null;
    const onEvent = (e: PlayEvent) => {
      if (e.type === 'join') {
        const big = e.joined > 1 && !(e.locked && e.joined === 2), snd = click(), tone = Math.min(6, e.combo - 1);
        if (snd === 'wood') audio.play(big ? 'reward' : 'join', { inMs: 60 }); else { audio.play('join', { inMs: 60, gain: 0.35 }); audio.play(snd, { inMs: 60, tone }); if (big) audio.play(snd, { inMs: 150, tone: Math.min(6, tone + 2) }); }
        buzz(e.joined > 1 ? [14, 36, 18] : 14); setPct(e.progress);
        if (!getSettings().coached) setSettings({ coached: true });
      } else if (e.type === 'complete') { audio.play('complete', { inMs: 620 }); buzz([20, 60, 20, 60, 40]); setPct(1); setRef(false); setPanel(null); layout(); void onDone(); }
      else if (e.type === 'stray') { audio.play('hint', { gain: 0.7 }); buzz([10, 60, 10]); toast(t('stray')); }
      else if (e.type === 'lucky') { if (takeLucky(game.id)) { audio.play('coin', { inMs: 90 }); setTimeout(() => audio.play('coin'), 180); toast(t('luckyFound', { n: LUCKY_PAY })); } }
      else if (e.type === 'friend') {
        const s = secret.current, [x, y] = p!.toScreen(e.x, e.y); if (!s || used('f', game.id)) return;
        audio.play('pop'); buzz(18); setFriend({ k: s.friend, x: Math.min(innerWidth - 60, Math.max(60, x)), y: Math.min(innerHeight - 110, Math.max(110, y)) });
        // whoever is not caught goes on hiding somewhere else
        clearTimeout(friendTimer.current); friendTimer.current = window.setTimeout(() => { setFriend(null); const l = [...(play.current?.game.groups.values() ?? [])].filter((g) => g.pieces.length === 1 && !g.locked); if (l.length > 3 && play.current) play.current.hider = l[Math.floor(Math.random() * l.length)].pieces[0]; }, 4600);
      }
      else { audio.play(e.type); if (e.type === 'rotate') buzz(6); if (e.type === 'drop') setPct(p!.game.progress()); }
      bump((n) => n + 1);
    };
    void (async () => {
      try {
        const st = getSettings(), gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) throw new Error('webgl2');
        const cap = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, st.quality === 'low' ? 2048 : 4096);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        const bmp = await forTexture(pic.blob, cap);
        if (dead) { bmp.close(); return; }
        const fresh = session.untouched(game);
        p = new Play(canvas.current!, unpackPuzzle(game.puzzle), bmp, optionsOf(game, st), { board: game.board, stats: game.stats, cam: undefined }, game.level ? textRng(`scatter ${game.daily} ${game.level}`) : undefined);
        if (secret.current) { if (!used('f', game.id)) p.hider = secret.current.piece; if (!used('l', game.id)) p.lucky = secret.current.lucky; }
        play.current = p; Object.assign(window, { __play: p, __audio: audio }); // for the tests and the demo recorder
        p.trayOpen = game.trayOpen; p.onEvent = onEvent; p.onChange = () => { save(); bump((n) => n + 1); };
        p.onFrame = (h) => {
          root.current?.classList.toggle('holding', p!.holding);
          const el = handle.current; if (el) { el.style.display = h ? 'block' : 'none'; if (h) { el.style.translate = `${h.x}px ${h.y}px`; el.style.setProperty('--r', `${h.r}px`); if (!hold.current) el.style.setProperty('--a', `${h.angle}deg`); } }
          const l = loupe.current, b = p!.loupeBox(); if (l) { l.style.display = b ? 'block' : 'none'; if (b) { l.style.translate = `${b.x}px ${b.y}px`; l.style.width = l.style.height = `${b.w}px`; } }
          const r = orig.current; if (r && p!.finished) { const q = p!.boardRect(); r.style.translate = `${q.x}px ${q.y}px`; r.style.width = `${q.w}px`; r.style.height = `${q.h}px`; }
        };
        layout(); setReady(true);
        if (p.game.groups.size === 1) return;
        if (fresh) { await p.intro(o.start === 'tray'); save(true); } else p.fit(p.game.tray.length > p.game.groups.size / 2 ? 'board' : 'all', 0);
        if (!dead) p.setRunning(!document.hidden);
      } catch (e) { console.error(e); if (!dead) setErr(t((e as Error).message === 'webgl2' ? 'errGl' : 'errBroken')); }
    })();
    const hide = () => { if (document.hidden) { play.current?.setRunning(false); save(true); } else if (play.current && !play.current.finished) play.current.setRunning(true); };
    const bye = () => save(true);
    const ro = new ResizeObserver(layout); ro.observe(root.current!);
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', bye);
    return () => { if (!dropped.current && play.current) save(true); /* left with the browser's own back button */ dead = true; ro.disconnect(); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', bye); clearTimeout(saver.current); clearTimeout(friendTimer.current); p?.dispose(); if (play.current === p) play.current = null; };
  }, []);

  useEffect(() => { const p = play.current; if (!p) return; p.setOptions({ ...optionsOf(rec.current, s), guide: rec.current.options.guide }); layout(); }, [s, ready, w.on]);
  useEffect(() => { const p = play.current; if (!p || !ready || p.finished) return; p.setRunning(!panel && !document.hidden); }, [panel]);
  useEffect(() => {
    const id = setInterval(() => {
      const p = play.current; if (!p) return;
      const ms = p.elapsed(), left = o.limit * 60000 - ms, timed = o.mode === 'timed' && !noLimit.current;
      if (time.current) { time.current.textContent = clock(timed ? Math.max(0, left + 999) : ms); time.current.classList.toggle('late', timed && left < 60000); }
      if (timed && left <= 0 && !p.finished) { noLimit.current = true; setPanel('time'); }
    }, 250);
    return () => clearInterval(id);
  }, []);

  const leave = async () => {
    const p = play.current;
    if (p && !p.finished) { p.setRunning(false); const snap = await p.snapshot(); save(false); clearTimeout(saver.current); rec.current = { ...rec.current, snap: snap ?? rec.current.snap, rev: rec.current.rev + 1, updatedAt: Date.now(), board: p.game.state(), stats: { ...p.stats, ms: p.elapsed() }, trayOpen: p.trayOpen, progress: p.game.progress() }; await session.saveGame(rec.current); }
    onLeave();
  };
  useEffect(() => { const f = () => void leave(); addEventListener('pbp:leave', f); return () => removeEventListener('pbp:leave', f); });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const p = play.current; if (!p || panel || p.finished || (e.target as HTMLElement).matches?.('input')) return;
      const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      const act: Record<string, () => void> = {
        q: () => p.turn(-1), '[': () => p.turn(-1), e: () => p.turn(1), ']': () => p.turn(1), r: () => p.turn(e.shiftKey ? -1 : 1), h: hint, f: () => p.fit('all'), t: () => { p.toggleTray(); bump((n) => n + 1); }, b: () => { p.toggleRim(); bump((n) => n + 1); },
        ' ': () => o.preview && setRef((v) => !v), '+': () => p.zoomBy(1.25, undefined, undefined, 160), '=': () => p.zoomBy(1.25, undefined, undefined, 160), '-': () => p.zoomBy(0.8, undefined, undefined, 160), arrowleft: () => p.panBy(60, 0), arrowright: () => p.panBy(-60, 0), arrowup: () => p.panBy(0, 60), arrowdown: () => p.panBy(0, -60),
      };
      if (ctrl) { if (k === 'z') { e.preventDefault(); if (e.shiftKey) p.redo(); else p.undo(); } if (k === 'y') { e.preventDefault(); p.redo(); } return; }
      if (act[k]) { e.preventDefault(); act[k](); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  });

  const hint = () => { if (o.hints) play.current?.hint(); };
  const knob = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const p = play.current!, el = handle.current!, b = el.getBoundingClientRect(), cx = b.left, cy = b.top, start = Math.atan2(e.clientY - cy, e.clientX - cx), k = e.currentTarget as HTMLElement, a0 = parseFloat(el.style.getPropertyValue('--a')) || 0;
    let sum = 0, last = start; k.setPointerCapture(e.pointerId); p.handleStart(); hold.current = true;
    const move = (m: PointerEvent) => { const a = Math.atan2(m.clientY - cy, m.clientX - cx); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; sum += d; last = a; const deg = (sum * 180) / Math.PI; el.style.setProperty('--a', `${a0 + deg}deg`); p.handleTurn(deg); };
    const up = () => { k.removeEventListener('pointermove', move); k.removeEventListener('pointerup', up); k.removeEventListener('pointercancel', up); hold.current = false; p.handleEnd(); };
    k.addEventListener('pointermove', move); k.addEventListener('pointerup', up); k.addEventListener('pointercancel', up);
  };
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); };
  const doCompare = () => { const on = !compare; setCompare(on); play.current?.setRelief(on ? 1 : 0); if (on && !audit) setTimeout(() => { const p = play.current; if (p && pic.w * pic.h) setAudit(p.view.audit()); p?.wake(); }, 420); };
  const caught = () => { if (!friend || friend.got || used('f', game.id)) return; clearTimeout(friendTimer.current); const first = !w.friends[friend.k]; meet(friend.k, game.id); audio.play('coin'); audio.play('reward', { inMs: 90 }); setFriend({ ...friend, got: true }); toast(t(first ? 'friendNew' : 'friendAgain', { f: t(`f_${friend.k}` as Key), n: FRIEND_PAY })); if (first && FRIENDS.every((k) => k === friend.k || w.friends[k])) setTimeout(() => toast(t('friendsAll')), 2700); friendTimer.current = window.setTimeout(() => setFriend(null), 900); };
  const cloths = ITEMS.filter((i) => i.slot === 'cloth' && i.kind !== 'plain' && owns(i)), dim = !!game.level && !!panel && !done, lang = getLang(), nextLevel = game.level && CHALLENGES[CHALLENGES.findIndex((c) => c.id === game.level) + 1];
  const p = play.current, act = (f: () => void) => () => { f(); setPanel(null); };

  return <div className={`play ${done ? 'finished' : ''} ${cloth() === 'night' ? 'night' : ''} ${dim ? 'dim' : ''}`} ref={root}>
    <div ref={safe} className="safe" /><canvas ref={canvas} className="board" tabIndex={0} aria-label={`${game.name} ${Math.round(pct * 100)}%`} />
    <div ref={orig} className={`orig ${showDone ? 'show' : ''}`} style={compare ? { clipPath: `inset(0 0 0 ${split}%)` } : undefined}>{done && url && <img src={url} alt={game.name} />}</div>
    <div ref={loupe} className="loupe" /><div ref={handle} className="handle"><i /><button type="button" aria-label={t('rotation')} onPointerDown={knob}><Icon n="rotR" s={20} /></button></div>
    {!done && <><header className="hud"><Btn icon="back" kind="ghost" label={t('leave')} onClick={() => void leave()} />
      <div className="prog" role="progressbar" aria-valuenow={Math.round(pct * 100)}><span><i style={{ width: `${pct * 100}%` }} /></span><b>{Math.floor(pct * 100)}%</b></div>
      {o.clock && <span className="time" ref={time}>0:00</span>}{o.preview && <Btn icon="eye" kind="ghost" label={t('preview')} on={ref} onClick={() => setRef(!ref)} />}<Btn icon="menu" kind="ghost" label={t('menu')} onClick={() => setPanel('menu')} /></header>
      <nav className="tools">
        <Btn icon="undo" kind="ghost" label={t('undo')} disabled={!p?.game.canUndo} silent onClick={() => { p?.undo(); bump((n) => n + 1); }} /><Btn icon="redo" kind="ghost" label={t('redo')} disabled={!p?.game.canRedo} silent onClick={() => { p?.redo(); bump((n) => n + 1); }} />
        {turn && <><hr /><Btn icon="rotL" kind="ghost" label={t('rotL')} silent onClick={() => p?.turn(-1)} /><Btn icon="rotR" kind="ghost" label={t('rotR')} silent onClick={() => p?.turn(1)} /></>}
        <hr />{o.hints && <Btn icon="bulb" kind="ghost" label={t('hint')} silent onClick={hint} />}<Btn icon="rim" kind="ghost" label={t('rimOnly')} on={p?.rimOnly} onClick={() => { p?.toggleRim(); bump((n) => n + 1); }} /><Btn icon="tray" kind="ghost" label={t('tray')} on={p?.trayOpen} onClick={() => { p?.toggleTray(); bump((n) => n + 1); }} />
        <hr className="xl" /><Btn icon="minus" kind="ghost" className="xl" label={t('zoomOut')} onClick={() => p?.zoomBy(0.75, undefined, undefined, 180)} /><Btn icon="plus" kind="ghost" className="xl" label={t('zoomIn')} onClick={() => p?.zoomBy(1.33, undefined, undefined, 180)} /><Btn icon="fit" kind="ghost" label={t('fit')} onClick={() => p?.fit('all')} /></nav>
      {ready && !s.coached && !panel && <p className="coach">{t('coachDrag')}{turn && <><br />{t('coachRotate')}</>}</p>}</>}
    {friend && <button type="button" className={`friend ${friend.got ? 'got' : ''}`} style={{ left: friend.x, top: friend.y }} aria-label={t('catchMe')} onPointerDown={(e) => { e.stopPropagation(); caught(); }} onClick={caught}><Critter k={friend.k} s={84} />{friend.got && <Coins n={FRIEND_PAY} />}</button>}
    {ref && url && <Reference url={url} onClose={() => setRef(false)} />}
    {!ready && !err && <div className="veil"><p>{t('cutting')}</p></div>}{err && <div className="warn" role="alert">{err}{!ready && <Btn onClick={onLeave}>{t('back')}</Btn>}</div>}
    {panel === 'menu' && p && <Sheet title={t('menu')} onClose={() => setPanel(null)}>
      <div className="items two"><button type="button" className="item" onClick={act(() => p.arrange('tidy'))}><Icon n="grid" /><b>{t('tidy')}</b></button><button type="button" className="item" onClick={act(() => p.arrange('shuffle'))}><Icon n="mix" /><b>{t('shuffle')}</b></button><button type="button" className="item" onClick={act(() => p.stow(true))}><Icon n="tray" /><b>{t('allIn')}</b></button><button type="button" className="item" onClick={act(() => p.stow(false))}><Icon n="fit" /><b>{t('allOut')}</b></button></div>
      {o.mode !== 'challenge' && <Slider title={t('guide')} max={0.6} value={rec.current.options.guide} onChange={(v) => { rec.current = { ...rec.current, options: { ...rec.current.options, guide: v } }; p.setOptions({ guide: v }); save(); bump((n) => n + 1); }} />}
      <div className="field"><h3>{t('table')}</h3><div className="swatches">{TABLES.map((c, i) => <button type="button" key={i} aria-label={`${t('table')} ${i + 1}`} aria-pressed={cloth() === 'plain' && s.table === i} style={{ background: c[isDark() ? 1 : 0] }} onClick={() => { wear(ITEMS.find((x) => x.id === 'cloth:plain')!); setSettings({ table: i }); }} />)}{cloths.map((i) => <button type="button" key={i.id} className={`cloth ${i.kind}`} aria-label={t(`i_cloth_${i.kind}` as Key)} title={t(`i_cloth_${i.kind}` as Key)} aria-pressed={cloth() === i.kind} onClick={() => wear(i)} />)}</div></div>
      {!game.level && <div className="field"><h3>{t('tolerance')}</h3><Seg label={t('tolerance')} value={rec.current.options.tolerance} list={[['strict', t('tStrict')], ['normal', t('tNormal')], ['loose', t('tLoose')]]} onChange={(v) => { rec.current = { ...rec.current, options: { ...rec.current.options, tolerance: v } }; p.setOptions({ tolerance: v }); save(); bump((n) => n + 1); }} /></div>}
      <SoundFields /><div className="items">{!native && document.fullscreenEnabled && <button type="button" className="item" onClick={act(full)}><Icon n="full" /><b>{t('fullscreen')}</b></button>}{!game.level && <button type="button" className="item" onClick={() => { save(true); setPanel('send'); }}><Icon n="send" /><b>{t('sharePuzzle')}</b></button>}<button type="button" className="item" onClick={() => setPanel('restart')}><Icon n="again" /><b>{t(game.level ? 'chRestart' : 'restart')}</b></button><button type="button" className="item" onClick={() => void leave()}><Icon n="home" /><b>{t('leave')}</b></button></div></Sheet>}
    {panel === 'send' && <SendSheet g={rec.current} pic={pic} toast={toast} onClose={() => setPanel(null)} />}
    {panel === 'restart' && <Ask text={t(game.level ? 'chRestartAsk' : 'restartAsk')} yes={t('restartYes')} onNo={() => setPanel(null)} onYes={async () => { dropped.current = true; if (!done) await session.drop('games', game.id).catch(() => {}); onAgain(rec.current); }} />}
    {panel === 'time' && <Sheet title={t('timeUp')} onClose={() => setPanel(null)}><p className="ask">{t('timeUpNote', { p: Math.floor(pct * 100) })}</p><div className="row end"><Btn onClick={() => setPanel('restart')}>{t('restartYes')}</Btn><Btn kind="main" onClick={() => setPanel(null)}>{t('keepGoing')}</Btn></div></Sheet>}
    {done && showing && !compare && <Finale kind={finaleFx()} seconds={8} hole={() => play.current?.boardRect() ?? null} onEnd={() => setShowing(false)} />}
    {done && showDone && <aside className="result"><h1>{t('solved')}</h1><p className="sub">{game.level ? `${t('challenge')} · ${levelName(game.level)}` : game.name} · {t('pieces', { n: o.count })}{done.best && <em>{t('newBest')}</em>}</p>
      <dl><div><dt>{t('time')}</dt><dd>{clock(done.f.stats.ms)}</dd></div><div><dt>{t('moves')}</dt><dd>{done.f.stats.moves}</dd></div><div><dt>{t('joins')}</dt><dd>{done.f.stats.joins}</dd></div><div><dt>{t('hintsUsed')}</dt><dd>{done.f.stats.hints}</dd></div></dl>
      <div className="pay" data-testid="pay"><CountUp n={done.pay.total} /><p>{t('payBase', { n: done.pay.base })}{done.pay.rotation !== 1 && <span>{t('payTurn')} ×{done.pay.rotation}</span>}<span className={done.pay.hints > 1 ? 'good' : ''}>{t(done.f.stats.hints ? 'payHints' : 'payNoHint', { n: done.f.stats.hints })} ×{done.pay.hints}</span>{done.pay.mode !== 1 && <span>{t(game.level ? 'challenge' : o.mode === 'timed' ? 'mTimed' : 'mChallenge')} ×{done.pay.mode}</span>}{done.pay.first > 0 && <span>{t('payBonus')} +{done.pay.first}</span>}</p></div>
      {game.level ? nextLevel && <Btn kind="main" className="big wide" icon="flag" onClick={() => onChallenge(game.daily!, nextLevel.id)}>{t('nextLevel', { l: levelName(nextLevel.id) })}</Btn>
        : <button type="button" className="next" onClick={() => onArt(done.next.id)}><img src={artUrl(done.next.id, true)} alt="" /><span><small>{t('nextUp')}</small><b>{artTitle(done.next, lang)}</b></span><i className="btn main">{t('play')}</i></button>}
      {done.medals.length > 0 && <p className="medal-line"><Icon n="cup" /><span><small>{t('unlocked')}</small><b>{done.medals.map((m) => t(`a_${m}` as Key)).join(', ')}</b></span></p>}
      {game.level && game.daily && <div className="rank-box"><Ranking key={String(!!done.sent)} day={game.daily} level={game.level} short />{done.sent && <p className="note">{t('rankMine', { r: done.sent.rank, n: done.sent.players })}</p>}<div className="row"><Btn icon="cup" onClick={() => onRanking(game.daily!, game.level!)}>{t('ranking')}</Btn><Btn icon="send" onClick={() => void shareRank(game.daily!, game.level!, toast)}>{t('sendRank')}</Btn></div></div>}
      {compare && <div className="cmp"><input type="range" aria-label={t('compare')} min={0} max={100} value={split} style={{ ['--v' as string]: `${split}%` }} onChange={(e) => setSplit(+e.target.value)} /><p><span>{t('assembled')}</span><span>{t('original')}</span></p><small data-testid="audit">{audit ? t('compareNote', { d: audit.differing, m: audit.missing, t: audit.twice }) : t('comparing')}</small></div>}
      <div className="acts"><Btn icon="again" onClick={() => onAgain(rec.current)}>{t(game.level ? 'tryAgain' : 'again')}</Btn><Btn icon="down" onClick={() => void deliver(pic.blob, game.name, extOf(pic.blob), false).then((r) => r === 'saved' && toast(t('exported')))}>{t('download')}</Btn><Btn icon="compare" on={compare} onClick={doCompare}>{t('compare')}</Btn>{!game.level && <Btn icon="send" onClick={() => setPanel('send')}>{t('sharePuzzle')}</Btn>}<Btn icon="home" className={game.level ? '' : 'wide2'} onClick={onLeave}>{t('home')}</Btn></div></aside>}
  </div>;
}
