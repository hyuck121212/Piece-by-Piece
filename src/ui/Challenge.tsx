import { useCallback, useEffect, useState } from 'react';
import { audio } from '../audio/audio.ts';
import { CHALLENGES, challengeArt, challengeDay, packSlip, untilNext, type Level } from '../core/challenge.ts';
import { basePay } from '../core/economy.ts';
import { isDailyChain } from '../core/records.ts';
import { board, forget, localBoard, mine, player, RANK_URL, setPlayer, type Board } from '../net/rank.ts';
import type { Finished } from '../storage/db.ts';
import { native } from '../storage/share.ts';
import { ART, artTitle, artUrl } from './art.ts';
import { Ask, Btn, clock, Coins, Icon, Seg, Toggle } from './bits.tsx';
import { getLang, t, type Key } from './i18n.ts';
import * as session from './session.ts';

export const levelName = (l: Level) => t(`lv_${l}` as Key);
export const rankLink = (day: string, level: Level) => `${native ? 'https://hyuck121212.github.io/Piece-by-Piece/' : location.href.split('#')[0]}#/rank?d=${packSlip({ day, level, list: localBoard(day, level) })}`;
/** Sends the ranking with the player's own time in it; the receiver's game adds it to theirs. */
export async function shareRank(day: string, level: Level, toast: (s: string) => void) {
  const url = rankLink(day, level), m = mine(day, level), text = m ? t('rankText', { l: levelName(level), t: clock(m.ms) }) : t('rankText0');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Piece by Piece', text, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(t('copied')); } catch { prompt(t('sendLink'), url); }
}

export function Ranking({ day, level, short }: { day: string; level: Level; short?: boolean }) {
  const [b, setB] = useState<Board | null>(null);
  useEffect(() => { let on = true; setB(null); void board(day, level).then((x) => { if (on) setB(x); }); return () => { on = false; }; }, [day, level]);
  if (!b) return <p className="empty">{t('rankLoading')}</p>;
  if (!b.list.length) return <p className="empty">{t('rankEmpty')}</p>;
  const at = b.list.findIndex((e) => e.me), rows = b.list.map((e, i) => ({ ...e, n: i + 1 })), cut = short ? (at > 2 ? [...rows.slice(0, 2), rows[at]] : rows.slice(0, 3)) : rows;
  return <><ol className="ranks">{cut.map((e) => <li key={e.n} className={`${e.me ? 'me' : ''} n${e.n}`}><i>{e.n}</i><b>{e.name}{e.me && <small>{t('me')}</small>}</b><span>{clock(e.ms)}</span>{!short && <em>{t('movesN', { n: e.moves })}</em>}</li>)}</ol>
    {!short && at < 0 && b.rank > 0 && <p className="note">{t('rankMine', { r: b.rank, n: b.players })}</p>}{!short && RANK_URL && !b.online && <p className="note">{t('rankOffline')}</p>}</>;
}

export function Challenge({ onStart, toast, busy, focus, onToday }: { onToday: () => void; onStart: (day: string, l: Level) => void; toast: (s: string, bad?: boolean) => void; busy: boolean; focus: { day: string; level: Level } | null }) {
  const [now, setNow] = useState(Date.now()), today = challengeDay(now), day = focus?.day ?? today, [level, setLevel] = useState<Level>(focus?.level ?? 'easy'), [done, setDone] = useState<Finished[]>([]), [open, setOpen] = useState<Set<string>>(new Set()), [me, setMe] = useState(player()), [name, setName] = useState(me.name), [ask, setAsk] = useState(false), lang = getLang();
  useEffect(() => { void session.finished().then(setDone); void session.games().then((g) => setOpen(new Set(g.flatMap((x) => (x.level ? [`${x.daily}/${x.level}`] : []))))); const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const chain = isDailyChain(new Set(done.flatMap((f) => (f.daily ? [f.daily] : []))), today), left = untilNext(now);
  const rename = useCallback(() => { const p = setPlayer({ name }); setMe({ ...p }); setName(p.name); }, [name]);
  return <main className="page challenge"><h1>{day === today ? t('todayCh') : t('pastCh', { d: day })}<small>{day === today ? t('nextIn', { t: `${Math.floor(left / 36e5)}:${String(Math.floor(left / 6e4) % 60).padStart(2, '0')}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` }) : ''}{chain > 1 && ` · ${t('streak', { n: chain })}`}</small></h1>
    <p className="note">{t('chNote')}</p>{day !== today && <div className="row"><Btn icon="flag" onClick={onToday}>{t('toToday')}</Btn></div>}
    <div className="levels3">{CHALLENGES.map((c) => { const a = ART.find((x) => x.id === challengeArt(day, c.id))!, m = mine(day, c.id); return <div key={c.id} className={`card ch ${c.id}`} data-level={c.id}><div className="shot"><img src={artUrl(a.id, true)} alt="" />{m && <span className="stamp"><Icon n="check" /></span>}</div>
      <div className="ch-in"><p><b>{levelName(c.id)}</b><small>{t('pieces', { n: c.count })}{c.rotation !== 'none' && ` · ${t('rotation')}`}</small></p><p className="ch-art">{artTitle(a, lang)}</p><p className="ch-pay">{m ? <span>{t('myTime')} <b>{clock(m.ms)}</b></span> : <span><Coins n={Math.round(basePay(c.count) * (c.rotation === 'none' ? 1 : 1.25) * 1.5 * 1.25) + c.first} /></span>}</p>
        {day === today ? <Btn kind={m ? 'soft' : 'main'} disabled={busy} onClick={() => onStart(day, c.id)}>{open.has(`${day}/${c.id}`) ? t('resume') : m ? t('tryAgain') : t('tryIt2')}</Btn> : <Btn kind="soft" disabled={busy} onClick={() => onStart(day, c.id)}>{t('tryIt2')}</Btn>}</div></div>; })}</div>
    <div className="rank-head"><h2>{t('ranking')}</h2><Seg<Level> label={t('ranking')} value={level} list={CHALLENGES.map((c) => [c.id, levelName(c.id)])} onChange={setLevel} /></div>
    <Ranking key={me.name + me.online} day={day} level={level} />
    <div className="row"><Btn icon="send" kind="main" disabled={!mine(day, level)} onClick={() => void shareRank(day, level, toast)}>{t('sendRank')}</Btn></div><p className="note">{t(RANK_URL ? 'sendRankNote' : 'sendRankOnly')}</p>
    <div className="field name"><h3>{t('nick')}</h3><label><input value={name} maxLength={12} aria-label={t('nick')} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLElement).blur(); }} /></label></div>
    {RANK_URL && <><Toggle title={t('joinRank')} note={t('joinRankNote')} value={me.online} onChange={(v) => { audio.play('tap'); setMe({ ...setPlayer({ online: v }) }); }} />{me.online && <Btn kind="danger" icon="trash" onClick={() => setAsk(true)}>{t('forgetMe')}</Btn>}</>}
    {ask && <Ask text={t('forgetAsk')} yes={t('forgetMe')} onNo={() => setAsk(false)} onYes={async () => { setAsk(false); const ok = await forget(); if (ok) setMe({ ...setPlayer({ online: false }) }); toast(t(ok ? 'forgot' : 'forgetFail'), !ok); }} />}</main>;
}
