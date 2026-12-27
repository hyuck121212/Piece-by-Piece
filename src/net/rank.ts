import { challengeDay, cleanName, isDay, isLevel, merge, type Entry, type Level, type Slip } from '../core/challenge.ts';

/** Address of the ranking server. Empty: rankings stay on this device and travel by link only. */
export const RANK_URL: string = (import.meta.env.VITE_RANK_URL ?? '').replace(/\/$/, '');
export interface Player { /** Secret; only its hash is stored by the server. */ key: string; id: string; name: string; /** Agreed to publish name and times. */ online: boolean }
export interface Board { list: (Entry & { me: boolean })[]; rank: number; players: number; online: boolean }

const PKEY = 'pbp:player', BKEY = 'pbp:boards';
const load = <T,>(k: string, or: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? or; } catch { return or; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* keep in memory */ } };
const KO = navigator.language.startsWith('ko'), A = KO ? ['느긋한', '용감한', '졸린', '반짝이는', '씩씩한', '수줍은', '배고픈', '재빠른'] : ['Calm', 'Brave', 'Sleepy', 'Shiny', 'Merry', 'Shy', 'Hungry', 'Swift'], B = KO ? ['고양이', '수달', '부엉이', '두더지', '펭귄', '다람쥐', '거북이', '병아리'] : ['Cat', 'Otter', 'Owl', 'Mole', 'Finch', 'Frog', 'Koala', 'Chick'];
const some = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
let me: Player | null = null;
export function player(): Player {
  if (me) return me;
  const p = load<Partial<Player>>(PKEY, {}), hex = () => crypto.randomUUID().replaceAll('-', '');
  me = { key: /^[0-9a-f]{32}$/.test(p.key ?? '') ? p.key! : hex(), id: /^[a-z0-9]{8}$/.test(p.id ?? '') ? p.id! : hex().slice(0, 8), name: cleanName(p.name) || `${some(A)} ${some(B)}`, online: p.online === true };
  keep(PKEY, me); return me;
}
export function setPlayer(p: Partial<Player>) { me = { ...player(), ...p }; me.name = cleanName(me.name) || player().name; keep(PKEY, me); return me; }

type Boards = Record<string, Entry[]>;
export const localBoard = (day: string, level: Level): Entry[] => load<Boards>(BKEY, {})[`${day}/${level}`] ?? [];
export function addLocal(s: Slip) {
  const all = load<Boards>(BKEY, {}), k = `${s.day}/${s.level}`; all[k] = merge(all[k] ?? [], s.list);
  const keys = Object.keys(all).filter((x) => { const [d, l] = x.split('/'); return isDay(d) && isLevel(l); }).sort().slice(-60);
  keep(BKEY, Object.fromEntries(keys.map((x) => [x, all[x]])));
  return all[k];
}
export const mine = (day: string, level: Level) => localBoard(day, level).find((e) => e.id === player().id);
export function wipeRank() { try { localStorage.removeItem(PKEY); localStorage.removeItem(BKEY); } catch { /* nothing stored */ } me = null; }

async function call<T>(path: string, body?: unknown): Promise<T | null> {
  if (!RANK_URL) return null;
  const stop = new AbortController(), id = setTimeout(() => stop.abort(), 7000);
  try {
    const r = await fetch(RANK_URL + path, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; } finally { clearTimeout(id); }
}
/** The server notes when a challenge begins, so that a finish time cannot simply be made up. */
export async function begin(day: string, level: Level): Promise<string | undefined> {
  const p = player();
  return p.online && day === challengeDay() ? (await call<{ ticket: string }>('/start', { day, level, key: p.key }))?.ticket : undefined;
}
export async function submit(ticket: string | undefined, ms: number, moves: number): Promise<{ rank: number; players: number } | null> {
  const p = player();
  return ticket && p.online ? call('/finish', { ticket, key: p.key, name: p.name, ms: Math.round(ms), moves }) : null;
}
export const forget = async () => !RANK_URL || (await call<{ ok: boolean }>('/forget', { key: player().key }))?.ok === true;
export async function board(day: string, level: Level): Promise<Board> {
  const p = player(), local = localBoard(day, level).map((e) => ({ ...e, me: e.id === p.id }));
  const r = RANK_URL ? await call<{ list: { name: string; ms: number; moves: number; me: boolean }[]; rank: number; players: number }>('/board', { day, level, key: p.online ? p.key : undefined }) : null;
  if (!r) return { list: local, rank: local.findIndex((e) => e.me) + 1, players: local.length, online: false };
  return { list: r.list.slice(0, 50).map((e, i) => ({ id: String(i), name: cleanName(e.name), ms: Number(e.ms), moves: Number(e.moves), me: e.me === true })), rank: r.rank, players: r.players, online: true };
}
