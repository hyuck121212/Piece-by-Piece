import type { Level } from '../core/challenge.ts';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BoardState, RotationMode } from '../core/game.ts';
import type { Shape } from '../core/puzzle.ts';
import type { PackedPuzzle } from '../core/serialize.ts';
import type { Stats, Tolerance } from '../engine/play.ts';
import type { Camera } from '../render/renderer.ts';
import type { Picture } from '../image/picture.ts';

export type Mode = 'free' | 'challenge' | 'timed';
export interface GameOptions {
  count: number; rotation: RotationMode; shape: Shape; complexity: number; tolerance: Tolerance; boardSnap: boolean;
  guide: number; hints: boolean; preview: boolean; clock: boolean; mode: Mode;
  /** Minutes, only for timed games. */ limit: number; start: 'table' | 'tray';
}
export interface SavedGame {
  id: string; pictureId: string; name: string; createdAt: number; updatedAt: number; rev: number;
  options: GameOptions; puzzle: PackedPuzzle; board: BoardState; stats: Stats; cam?: Camera; trayOpen: boolean; progress: number; snap?: Blob; daily?: string;
  /** Set for the daily challenges, together with `daily`. */ level?: Level; ticket?: string;
}
export interface Finished {
  id: string; pictureId: string; name: string; at: number; count: number; rotation: RotationMode; shape: Shape; mode: Mode; stats: Stats; daily?: string; level?: Level;
}
interface Schema extends DBSchema {
  pictures: { key: string; value: Picture };
  games: { key: string; value: SavedGame };
  finished: { key: string; value: Finished };
}

export type StoreError = 'full' | 'blocked';
let conn: Promise<IDBPDatabase<Schema>> | null = null;
const db = () => (conn ??= openDB<Schema>('piece-by-piece', 1, {
  upgrade(d) { for (const s of ['pictures', 'games', 'finished'] as const) d.createObjectStore(s, { keyPath: 'id' }); },
  terminated() { conn = null; },
}).catch((e) => { conn = null; throw e; }));

export const errorKind = (e: unknown): StoreError => ((e as DOMException)?.name === 'QuotaExceededError' ? 'full' : 'blocked');

export const getPicture = async (id: string) => (await db()).get('pictures', id);
export const putPicture = async (p: Picture) => { await (await db()).put('pictures', p); };
export const listGames = async () => (await (await db()).getAll('games')).sort((a, b) => b.updatedAt - a.updatedAt);
export const getGame = async (id: string) => { const g = await (await db()).get('games', id); return g && applyRescue(g); };
export const listFinished = async () => (await (await db()).getAll('finished')).sort((a, b) => b.at - a.at);
export const putGame = async (g: SavedGame) => { await (await db()).put('games', g); clearRescue(g); };
export const putFinished = async (f: Finished) => { await (await db()).put('finished', f); };

/** Deletes a record, and its picture once nothing else needs it. */
export async function remove(store: 'games' | 'finished', id: string) {
  const tx = (await db()).transaction(['games', 'finished', 'pictures'], 'readwrite');
  const rec = await tx.objectStore(store).get(id);
  await tx.objectStore(store).delete(id);
  if (rec) {
    const used = [...(await tx.objectStore('games').getAll()), ...(await tx.objectStore('finished').getAll())].some((r) => r.pictureId === rec.pictureId);
    if (!used) await tx.objectStore('pictures').delete(rec.pictureId);
  }
  await tx.done;
}
export async function wipe() { const d = await db(); for (const s of ['games', 'finished', 'pictures'] as const) await d.clear(s); localStorage.removeItem(RESCUE); }

/** Asks the browser not to evict saved puzzles when space runs low. */
export const persist = () => navigator.storage?.persist?.().catch(() => false);
export const usage = async () => { const e = await navigator.storage?.estimate?.(); return e ? { used: e.usage ?? 0, quota: e.quota ?? 0 } : null; };

// A page may be killed before IndexedDB finishes. The board is small, so the
// last state is also written synchronously and merged on the next start.
const RESCUE = 'pbp:rescue';
export function rescue(g: SavedGame) {
  try { localStorage.setItem(RESCUE, JSON.stringify({ id: g.id, rev: g.rev, board: g.board, stats: g.stats, cam: g.cam, progress: g.progress })); } catch { /* full or blocked */ }
}
function clearRescue(g: SavedGame) {
  try { const r = JSON.parse(localStorage.getItem(RESCUE) ?? 'null'); if (r && (r.id !== g.id || r.rev <= g.rev)) localStorage.removeItem(RESCUE); } catch { /* ignore */ }
}
function applyRescue(g: SavedGame): SavedGame {
  try { const r = JSON.parse(localStorage.getItem(RESCUE) ?? 'null'); if (r?.id === g.id && r.rev > g.rev) return { ...g, ...r }; } catch { /* ignore */ }
  return g;
}
