import { useEffect, useState } from 'react';
import { achievements, best, LEVELS } from '../core/records.ts';
import { usage, type Finished, type SavedGame } from '../storage/db.ts';
import type { Picture } from '../image/picture.ts';
import { audio } from '../audio/audio.ts';
import { artUrl } from './art.ts';
import { Ask, Btn, bytes, clock, Icon, Seg, Slider, Toggle, useUrl } from './bits.tsx';
import { GameCard } from './Home.tsx';
import { t, type Key, type Lang } from './i18n.ts';
import * as session from './session.ts';
import { buzz, setSettings, useSettings } from './store.ts';
import { wipeRank } from '../net/rank.ts';
import { Critter } from './Critter.tsx';
import { FRIENDS, useWallet, wipeWallet } from './wallet.ts';

function Frame({ f, onOpen, onDelete }: { f: Finished; onOpen: () => void; onDelete: () => void }) {
  const [pic, setPic] = useState<Picture>(), art = f.pictureId.startsWith('art:') ? artUrl(f.pictureId.slice(4), true) : undefined;
  useEffect(() => { if (!art) void session.loadPicture(f.pictureId).then(setPic); }, [f, art]);
  const url = useUrl(art ? null : pic?.thumb ?? pic?.blob);
  return <figure><button type="button" onClick={onOpen}>{art || url ? <img src={art ?? url} alt="" loading="lazy" /> : <Icon n="photo" s={40} />}</button><figcaption><span><b>{f.name}</b><small>{t('pieces', { n: f.count })} · {clock(f.stats.ms)} · {new Date(f.at).toLocaleDateString()}</small></span><Btn icon="trash" kind="ghost" label={t('remove')} onClick={onDelete} /></figcaption></figure>;
}
export function Library({ onResume, onAgain }: { onResume: (id: string) => void; onAgain: (pictureId: string) => void }) {
  const [g, setG] = useState<SavedGame[] | null>(null), [f, setF] = useState<Finished[] | null>(null), [ask, setAsk] = useState<['games' | 'finished', string] | null>(null);
  const load = () => { void session.games().then(setG); void session.finished().then(setF); };
  useEffect(load, []);
  return <main className="page"><h1>{t('inProgress')}</h1>
    {g && (g.length ? <div className="cards">{g.map((x) => <GameCard key={x.id} g={x} onOpen={() => onResume(x.id)} onDelete={() => setAsk(['games', x.id])} />)}</div> : <p className="empty">{t('noGames')}</p>)}
    <h1>{t('gallery')}</h1>{f && (f.length ? <div className="frames">{f.map((x) => <Frame key={x.id} f={x} onOpen={() => onAgain(x.pictureId)} onDelete={() => setAsk(['finished', x.id])} />)}</div> : <p className="empty">{t('noFinished')}</p>)}
    {ask && <Ask text={t('deleteAsk')} yes={t('remove')} onNo={() => setAsk(null)} onYes={async () => { await session.drop(...ask); setAsk(null); load(); }} />}</main>;
}

export function Records() {
  const [f, setF] = useState<Finished[]>([]), w = useWallet(), met = FRIENDS.filter((k) => w.friends[k]).length;
  useEffect(() => { void session.finished().then(setF); }, []);
  const names: Record<number, Key> = { 9: 'd9', 25: 'd25', 64: 'd64', 100: 'd100', 256: 'd256', 500: 'd500' }, ms = f.reduce((s, x) => s + x.stats.ms, 0), list = achievements(f);
  return <main className="page records"><h1>{t('totals')}</h1>
    <div className="totals"><p><b>{f.length}</b>{t('totalSolved')}</p><p><b>{f.reduce((s, x) => s + x.count, 0).toLocaleString()}</b>{t('totalPieces')}</p><p><b>{clock(ms)}</b>{t('totalTime')}</p></div>
    <h1>{t('bests')}</h1><table><thead><tr><th>{t('setupTitle')}</th><th>{t('noRot')}</th><th>{t('withRot')}</th></tr></thead><tbody>{LEVELS.map((n) => <tr key={n}><th>{t(names[n])}<small>{t('pieces', { n })}</small></th>{[false, true].map((r) => { const b = best(f, n, r); return <td key={String(r)}>{b ? <b>{clock(b.stats.ms)}</b> : <i>–</i>}</td>; })}</tr>)}</tbody></table>
    <h1>{t('friends')} <small>{met} / {FRIENDS.length}</small></h1><p className="note">{t(met === FRIENDS.length ? 'friendsAll' : 'friendsNote')}</p>
    <ul className="friends">{FRIENDS.map((k) => { const n = w.friends[k] ?? 0; return <li key={k} className={n ? 'got' : ''}><Critter k={k} s={76} known={n > 0} /><b>{n ? t(`f_${k}` as Key) : '???'}</b><small>{n ? t('metN', { n }) : t(`f_${k}H` as Key)}</small></li>; })}</ul>
    <h1>{t('achievements')} <small>{list.filter((a) => a.got).length} / {list.length}</small></h1>
    <ul className="medals">{list.map((a) => <li key={a.id} className={a.got ? 'got' : ''}><span className="medal">{a.got ? <Icon n="check" /> : <em>{a.need > 1 ? `${a.have}/${a.need}` : ''}</em>}</span><span><b>{a.secret && !a.got ? '???' : t(`a_${a.id}` as Key)}</b><small>{a.secret && !a.got ? t('secretNote') : t(`a_${a.id}D` as Key)}</small></span></li>)}</ul></main>;
}

export function SoundFields() {
  const s = useSettings(), v = s.volumes, set = (p: Partial<typeof v>) => setSettings({ volumes: { ...v, ...p } });
  return <><Slider title={t('volMaster')} value={v.master} onChange={(x) => set({ master: x, muted: false })} onDone={() => audio.play('join')} /><Slider title={t('volFx')} value={v.effects} onChange={(x) => set({ effects: x })} onDone={() => audio.play('join')} /><Slider title={t('volMusic')} value={v.music} onChange={(x) => set({ music: x })} />
    <Toggle title={t('mute')} value={v.muted} onChange={(x) => set({ muted: x })} />{'vibrate' in navigator && <Toggle title={t('haptics')} value={s.haptics} onChange={(x) => { setSettings({ haptics: x }); if (x) buzz(20); }} />}</>;
}
export function Settings({ install }: { install: (() => void) | null }) {
  const s = useSettings(), [u, setU] = useState<number | null>(null), [ask, setAsk] = useState(false);
  useEffect(() => { void usage().then((x) => setU(x?.used ?? null)); }, [ask]);
  return <main className="page settings">
    <section><h1>{t('sound')}</h1><SoundFields /></section>
    <section><h1>{t('display')}</h1>
      <div className="field"><h3>{t('language')}</h3><Seg<Lang> label={t('language')} value={s.lang} list={[['ko', '한국어'], ['en', 'English']]} onChange={(v) => setSettings({ lang: v })} /></div>
      <div className="field"><h3>{t('theme')}</h3><Seg label={t('theme')} value={s.theme} list={[['auto', t('thAuto')], ['light', t('thLight')], ['dark', t('thDark')]]} onChange={(v) => setSettings({ theme: v })} /></div>
      <div className="field"><h3>{t('quality')}</h3><Seg label={t('quality')} value={s.quality} list={[['high', t('qHigh')], ['low', t('qLow')]]} onChange={(v) => setSettings({ quality: v })} /><p className="note">{t('qualityNote')}</p></div>
      <Toggle title={t('calm')} value={s.calm} onChange={(v) => setSettings({ calm: v })} /><Toggle title={t('touchAid')} note={t('touchAidNote')} value={s.touchAid} onChange={(v) => setSettings({ touchAid: v })} />
      <div className="field"><h3>{t('keys')}</h3><p className="note">{t('keysNote')}</p></div></section>
    <section><h1>{t('data')}</h1><p className="note">{t('dataNote')}</p>{u !== null && <p className="note">{t('used', { u: bytes(u) })}</p>}<Btn icon="trash" kind="danger" onClick={() => setAsk(true)}>{t('wipe')}</Btn></section>
    {install && <section><Btn icon="down" kind="main" onClick={install}>{t('install')}</Btn></section>}
    <section><h1>{t('about')}</h1><p className="note">{t('aboutNote')}</p><p className="note"><a href="./licenses.txt" target="_blank" rel="noreferrer">{t('licenses')}</a></p></section>
    {ask && <Ask text={t('wipeAsk')} yes={t('wipe')} onNo={() => setAsk(false)} onYes={async () => { await session.wipeAll(); wipeWallet(); wipeRank(); setAsk(false); }} />}</main>;
}
