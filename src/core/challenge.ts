import type { RotationMode } from './game.ts';

/** Three puzzles a day. Picture, cut, turns and scatter follow from the date, so everybody solves the same ones. */
export type Level = 'easy' | 'normal' | 'hard';
export const CHALLENGES: { id: Level; count: number; rotation: RotationMode; first: number }[] = [
  { id: 'easy', count: 24, rotation: 'none', first: 20 }, { id: 'normal', count: 60, rotation: 'none', first: 50 }, { id: 'hard', count: 120, rotation: 'quarter', first: 120 },
];
/** Fixed for good: changing this list would change the puzzles of past days. Only append with a start date. */
export const CHALLENGE_ART = ['wave', 'cypresses', 'balloons', 'harvesters', 'chrysanthemums', 'harbour', 'lion', 'unicorn', 'irises', 'pitcher', 'andes'] as const;
export const DAY = 864e5, KST = 9 * 36e5;
/** The day changes at midnight in Korea for everybody. */
export const challengeDay = (now = Date.now()) => new Date(now + KST).toISOString().slice(0, 10);
export const untilNext = (now = Date.now()) => DAY - ((now + KST) % DAY);
export const isDay = (d: unknown): d is string => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
export const isLevel = (l: unknown): l is Level => CHALLENGES.some((c) => c.id === l);
export function challengeArt(day: string, level: Level): string {
  const n = Date.parse(`${day}T00:00:00Z`) / DAY, i = CHALLENGES.findIndex((c) => c.id === level);
  return CHALLENGE_ART[(n * 4 + i * 5) % CHALLENGE_ART.length];
}

export interface Entry { /** Short public id, only to merge lists. */ id: string; name: string; ms: number; moves: number }
export const byTime = (a: Entry, b: Entry) => a.ms - b.ms || a.moves - b.moves || (a.id < b.id ? -1 : 1);
/** Keeps every player's best time, fastest first. */
export function merge(...lists: Entry[][]): Entry[] {
  const m = new Map<string, Entry>();
  for (const e of lists.flat()) { const o = m.get(e.id); if (!o || byTime(e, o) < 0) m.set(e.id, e); }
  return [...m.values()].sort(byTime).slice(0, 100);
}
/** Names are shown to other people: no control or direction characters, no line breaks, 12 characters. */
export const cleanName = (s: unknown) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('');
/** Nobody presses pieces home faster than this. */
export const plausible = (count: number, ms: number, moves: number) => Number.isFinite(ms) && Number.isFinite(moves) && ms >= count * 600 && ms <= 7 * DAY && moves >= count * 0.4 && moves < 1e6;

export interface Slip { day: string; level: Level; list: Entry[] }
const enc = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const dec = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)));
/** A ranking that travels inside a link: every receiver adds a time and passes it on. */
export const packSlip = (s: Slip) => enc(JSON.stringify([1, s.day, s.level, s.list.slice(0, 20).map((e) => [e.id, e.name, Math.round(e.ms), e.moves])]));
export function unpackSlip(code: string): Slip | null {
  try {
    if (code.length > 4000) return null;
    const [v, day, level, list] = JSON.parse(dec(code)), c = CHALLENGES.find((x) => x.id === level);
    if (v !== 1 || !isDay(day) || !c || !Array.isArray(list)) return null;
    const ok = list.slice(0, 20).map((r): Entry => ({ id: String(r?.[0]), name: cleanName(r?.[1]) || '?', ms: Number(r?.[2]), moves: Number(r?.[3]) })).filter((e) => /^[a-z0-9]{8}$/.test(e.id) && plausible(c.count, e.ms, e.moves));
    return { day, level, list: merge(ok) };
  } catch { return null; }
}
