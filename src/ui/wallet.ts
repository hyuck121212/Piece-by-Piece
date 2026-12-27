import { useSyncExternalStore } from 'react';
import { reward } from '../core/economy.ts';
import type { FinaleFx, JoinFx, TrailFx } from '../render/fx.ts';
import type { Finished } from '../storage/db.ts';

export type Slot = 'join' | 'finale' | 'trail' | 'cloth' | 'click';
export type Cloth = 'plain' | 'wood' | 'picnic' | 'sea' | 'marble' | 'night';
export type Click = 'wood' | 'glass' | 'water' | 'arcade' | 'bell';
export interface Item { id: string; slot: Slot; kind: string; price: number; secret?: boolean }
const item = (slot: Slot, kind: string, price: number, secret = false): Item => ({ id: `${slot}:${kind}`, slot, kind, price, secret });
export const ITEMS: Item[] = [
  item('join', 'none', 0), item('join', 'spark', 0), item('join', 'petal', 120), item('join', 'bubble', 150), item('join', 'ink', 220), item('join', 'pixel', 280), item('join', 'flame', 420), item('join', 'frost', 480), item('join', 'bolt', 650), item('join', 'galaxy', 900), item('join', 'paw', 0, true),
  item('finale', 'confetti', 0), item('finale', 'storm', 260), item('finale', 'gold', 450), item('finale', 'lantern', 600), item('finale', 'fireworks', 750), item('finale', 'aurora', 1000), item('finale', 'cosmos', 1500),
  item('trail', 'none', 0), item('trail', 'star', 180), item('trail', 'soap', 240), item('trail', 'ember', 420), item('trail', 'rainbow', 700),
  item('cloth', 'plain', 0), item('cloth', 'picnic', 160), item('cloth', 'wood', 240), item('cloth', 'sea', 320), item('cloth', 'marble', 380), item('cloth', 'night', 550),
  item('click', 'wood', 0), item('click', 'glass', 150), item('click', 'water', 150), item('click', 'arcade', 200), item('click', 'bell', 260),
];
export const SLOTS: Slot[] = ['join', 'finale', 'trail', 'cloth', 'click'];
/** Creatures that hide under pieces. */
export const FRIENDS = ['cat', 'frog', 'mole', 'chick', 'octopus', 'owl', 'ghost', 'rabbit'] as const;
export type Friend = (typeof FRIENDS)[number];

interface Wallet { coins: number; earned: number; owned: string[]; on: Record<Slot, string>; friends: Partial<Record<Friend, number>>; lucky: string[]; eggs: string[]; welcomed: boolean }
const base: Wallet = { coins: 0, earned: 0, owned: [], on: { join: 'spark', finale: 'confetti', trail: 'none', cloth: 'plain', click: 'wood' }, friends: {}, lucky: [], eggs: [], welcomed: false };
const KEY = 'pbp:wallet';
let w: Wallet = base;
const read = () => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); w = { ...base, ...s, on: { ...base.on, ...s.on }, friends: { ...s.friends } }; if (!Number.isFinite(w.coins)) w.coins = 0; } catch { w = base; } };
read();
const subs = new Set<() => void>();
function set(p: Partial<Wallet>) { w = { ...w, ...p }; try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* keep in memory */ } subs.forEach((f) => f()); }
addEventListener('storage', (e) => { if (e.key === KEY) { read(); subs.forEach((f) => f()); } }); // another tab

export const wallet = () => w;
export const useWallet = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, wallet);
export const earn = (n: number) => set({ coins: w.coins + n, earned: w.earned + n });
export const allFriends = () => FRIENDS.every((f) => w.friends[f]);
export const owns = (i: Item) => i.price === 0 && !i.secret ? true : i.secret ? allFriends() : w.owned.includes(i.id);
export function buy(i: Item): boolean { if (owns(i) || i.secret || w.coins < i.price) return false; set({ coins: w.coins - i.price, owned: [...w.owned, i.id], on: { ...w.on, [i.slot]: i.kind } }); return true; }
export const wear = (i: Item) => { if (owns(i)) set({ on: { ...w.on, [i.slot]: i.kind } }); };
/** What is equipped; falls back when a stored name is no longer valid. */
const worn = (s: Slot) => { const i = ITEMS.find((x) => x.slot === s && x.kind === w.on[s]); return i && owns(i) ? i.kind : base.on[s]; };
export const joinFx = () => worn('join') as JoinFx, finaleFx = () => worn('finale') as FinaleFx, trailFx = () => worn('trail') as TrailFx, cloth = () => worn('cloth') as Cloth, click = () => worn('click') as Click;

export const FRIEND_PAY = 25, LUCKY_PAY = 15, EGG_PAY = 77, MEDAL_PAY = 30;

/** Did this already happen in that game? */
export const used = (what: string, game: string) => w.lucky.includes(what + game);
export function meet(f: Friend, game: string) { set({ friends: { ...w.friends, [f]: (w.friends[f] ?? 0) + 1 }, lucky: ['f' + game, ...w.lucky].slice(0, 200) }); earn(FRIEND_PAY); }
export function takeLucky(game: string): boolean { if (used('l', game)) return false; set({ lucky: ['l' + game, ...w.lucky].slice(0, 200) }); earn(LUCKY_PAY); return true; }
export function egg(id: string, pay = EGG_PAY): boolean { if (w.eggs.includes(id)) return false; set({ eggs: [...w.eggs, id] }); earn(pay); return true; }
/** Puzzles finished before the shop existed are paid once. */
export function welcome(done: Finished[]): number {
  if (w.welcomed) return 0;
  const n = done.reduce((s, f) => s + reward({ count: f.count, rotation: f.rotation, mode: f.mode, hints: f.stats.hints }).total, 0);
  set({ welcomed: true }); if (n) earn(n);
  return n;
}
export function wipeWallet() { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } w = { ...base, welcomed: true }; subs.forEach((f) => f()); }

/** Who hides in this game, decided by its id so that reloading changes nothing. */
export function hidden(id: string, count: number, pictureId: string, hour = new Date().getHours()): { friend: Friend; piece: number; lucky: number } | null {
  let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  if (count < 12) return null;
  const late = hour >= 21 || hour < 5, pool: Friend[] = ['cat', 'frog', 'mole', 'chick', ...(late ? (['owl', 'ghost'] as const) : []), ...(/wave|harbour|reef|coast|sea|puffin/.test(pictureId) ? (['octopus', 'octopus'] as const) : []), ...(count >= 100 ? (['rabbit', 'rabbit'] as const) : [])];
  // somebody not met yet comes more often
  const fresh = pool.filter((f) => !w.friends[f]), from = fresh.length && h % 4 ? fresh : pool;
  return { friend: from[(h >>> 3) % from.length], piece: (h >>> 7) % 10 < 7 ? (h >>> 11) % count : -1, lucky: (h >>> 5) % 3 === 0 ? (h >>> 13) % count : -1 };
}
