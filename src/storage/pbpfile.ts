import type { PackedPuzzle } from '../core/serialize.ts';
import type { Picture } from '../image/picture.ts';
import type { GameOptions, SavedGame } from './db.ts';

/**
 * .pbp file: "PBP1", header length, JSON header, then the raw parts back to back.
 * It carries the untouched picture, so a friend gets the same quality.
 */
const TABLES = ['ends', 'lens', 'pts', 'loopLens', 'loops', 'centres'] as const;
const KIND = { ends: Int16Array, lens: Uint16Array, pts: Float32Array, loopLens: Uint16Array, loops: Int16Array, centres: Float32Array } as const;
export type FileKind = 'picture' | 'cut' | 'progress';
export interface PbpContent { kind: FileKind; name: string; picture: Blob; options: GameOptions; puzzle?: PackedPuzzle; board?: SavedGame['board']; stats?: SavedGame['stats'] }
export const FILE_EXT = 'pbp';
const MAX_FILE = 200 * 1024 * 1024;

export function writePbp(kind: FileKind, g: Pick<SavedGame, 'name' | 'options' | 'puzzle' | 'board' | 'stats'>, pic: Picture): Blob {
  const parts: BlobPart[] = [], head: Record<string, unknown> = { v: 1, kind, name: g.name, options: g.options, picture: { type: pic.blob.type, size: pic.blob.size } };
  if (kind !== 'picture') {
    const { ends, lens, pts, loopLens, loops, centres, ...plain } = g.puzzle;
    head.puzzle = { ...plain, tables: TABLES.map((k) => g.puzzle[k].byteLength) };
    for (const t of [ends, lens, pts, loopLens, loops, centres]) parts.push(t.slice().buffer as ArrayBuffer);
  }
  if (kind === 'progress') { head.board = g.board; head.stats = g.stats; }
  const json = new TextEncoder().encode(JSON.stringify(head)), pre = new DataView(new ArrayBuffer(8));
  pre.setUint32(0, 0x50425031); pre.setUint32(4, json.length);
  return new Blob([pre.buffer, json, ...parts, pic.blob], { type: 'application/octet-stream' });
}

export async function readPbp(b: Blob): Promise<PbpContent> {
  const bad = () => new Error('not a puzzle file');
  if (b.size < 12 || b.size > MAX_FILE) throw bad();
  const pre = new DataView(await b.slice(0, 8).arrayBuffer()), len = pre.getUint32(4);
  if (pre.getUint32(0) !== 0x50425031 || len > 20e6 || len + 8 > b.size) throw bad();
  const h = JSON.parse(await b.slice(8, 8 + len).text());
  if (h.v !== 1 || !['picture', 'cut', 'progress'].includes(h.kind) || typeof h.picture?.size !== 'number') throw bad();
  let at = 8 + len;
  const out: PbpContent = { kind: h.kind, name: String(h.name ?? '').slice(0, 80), options: cleanOptions(h.options), picture: new Blob() };
  if (h.kind !== 'picture') {
    const { tables, ...plain } = h.puzzle ?? {};
    if (!Array.isArray(tables) || tables.length !== TABLES.length) throw bad();
    const p: Record<string, unknown> = { ...plain };
    for (let i = 0; i < TABLES.length; i++) {
      const T = KIND[TABLES[i]], n = tables[i];
      if (!Number.isInteger(n) || n < 0 || n % T.BYTES_PER_ELEMENT || at + n > b.size) throw bad();
      p[TABLES[i]] = new T(await b.slice(at, at + n).arrayBuffer()); at += n;
    }
    out.puzzle = p as unknown as PackedPuzzle;
  }
  if (h.kind === 'progress') { out.board = h.board; out.stats = cleanStats(h.stats); }
  if (at + h.picture.size !== b.size) throw bad();
  out.picture = b.slice(at, at + h.picture.size, String(h.picture.type));
  return out;
}

const pick = <T,>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
export function cleanStats(s: Record<string, unknown> | undefined) {
  return { moves: num(s?.moves, 0, 1e9, 0), turns: num(s?.turns, 0, 1e9, 0), joins: num(s?.joins, 0, 1e9, 0), hints: num(s?.hints, 0, 1e9, 0), ms: num(s?.ms, 0, 1e12, 0) };
}
/** Options from a file or link are never trusted as they are. */
export function cleanOptions(o: Partial<Record<keyof GameOptions, unknown>> | undefined): GameOptions {
  return {
    count: Math.round(num(o?.count, 4, 2000, 64)), rotation: pick(o?.rotation, ['none', 'quarter', 'eighth', 'free'], 'none'),
    shape: pick(o?.shape, ['classic', 'organic', 'angular'], 'classic'), complexity: Math.round(num(o?.complexity, 1, 3, 2)),
    tolerance: pick(o?.tolerance, ['strict', 'normal', 'loose'], 'normal'), boardSnap: o?.boardSnap !== false, guide: num(o?.guide, 0, 0.6, 0),
    hints: o?.hints !== false, preview: o?.preview !== false, clock: o?.clock !== false, mode: pick(o?.mode, ['free', 'challenge', 'timed'], 'free'),
    limit: Math.round(num(o?.limit, 1, 600, 20)), start: pick(o?.start, ['table', 'tray'], 'table'),
  };
}
