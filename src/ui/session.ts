import { generatePuzzle } from '../core/puzzle.ts';
import { Game } from '../core/game.ts';
import { freshRng, textRng } from '../core/rng.ts';
import { packPuzzle, unpackPuzzle } from '../core/serialize.ts';
import { decode, thumbnail, type Picture } from '../image/picture.ts';
import * as db from '../storage/db.ts';
import { cleanOptions, type PbpContent } from '../storage/pbpfile.ts';
import type { Level } from '../core/challenge.ts';
import { ART, artTitle, artUrl } from './art.ts';
import { getLang } from './i18n.ts';

/** Keeps the game playable even when the browser refuses to store anything. */
const memGames = new Map<string, db.SavedGame>(), memPics = new Map<string, Picture>(), memDone = new Map<string, db.Finished>();
export let storeError: db.StoreError | null = null;

export async function artPicture(id: string): Promise<Picture> {
  const a = ART.find((x) => x.id === id);
  if (!a) throw new Error('unknown picture');
  const res = await fetch(artUrl(id)).catch(() => null);
  if (!res?.ok) throw new Error('offline');
  return { id: `art:${id}`, name: artTitle(a, getLang()), blob: await res.blob(), w: a.w, h: a.h, source: 'builtin' };
}

export async function loadPicture(id: string): Promise<Picture | undefined> {
  if (id.startsWith('art:')) return artPicture(id.slice(4));
  return memPics.get(id) ?? (await db.getPicture(id).catch(() => undefined));
}
async function keepPicture(p: Picture) {
  if (p.source === 'builtin') return;
  memPics.set(p.id, p);
  if (!p.thumb) { const b = await decode(p.blob); p.thumb = await thumbnail(b); b.close(); }
  await db.putPicture(p);
}

export async function saveGame(g: db.SavedGame): Promise<db.StoreError | null> {
  memGames.set(g.id, g);
  try { await db.putGame(g); storeError = null; } catch (e) {
    storeError = db.errorKind(e);
    // Private windows of Safari store no pictures at all: keep the progress without its thumbnail.
    if (g.snap) try { await db.putGame({ ...g, snap: undefined }); storeError = null; } catch (x) { storeError = db.errorKind(x); }
  }
  return storeError;
}
export async function loadGame(id: string) { return memGames.get(id) ?? (await db.getGame(id).catch(() => undefined)); }
export async function games() {
  const l = await db.listGames().catch(() => [] as db.SavedGame[]);
  // what this page knows is never older than what was stored
  for (const g of memGames.values()) { const i = l.findIndex((x) => x.id === g.id); if (i < 0) l.push(g); else if (g.rev >= l[i].rev) l[i] = g; }
  l.sort((a, b) => b.updatedAt - a.updatedAt);
  return l;
}
export async function finished() {
  const l = await db.listFinished().catch(() => [] as db.Finished[]);
  for (const g of memDone.values()) if (!l.some((x) => x.id === g.id)) l.push(g);
  return l;
}
export async function drop(store: 'games' | 'finished', id: string) { (store === 'games' ? memGames : memDone).delete(id); await db.remove(store, id).catch(() => {}); }
export async function complete(g: db.SavedGame, f: db.Finished) {
  memDone.set(f.id, f); memGames.delete(g.id);
  try { await db.putFinished(f); await db.remove('games', g.id); } catch (e) { storeError = db.errorKind(e); }
}
export async function wipeAll() { memGames.clear(); memPics.clear(); memDone.clear(); await db.wipe().catch(() => {}); }

/** Every call cuts the picture anew. Only the puzzle of the day uses a fixed cut. */
export interface Extra { daily?: string; level?: Level; ticket?: string }
export async function newGame(pic: Picture, options: db.GameOptions, x: Extra = {}): Promise<db.SavedGame> {
  const pz = generatePuzzle(options.count, pic.w / pic.h, options.shape, options.complexity, x.daily ? textRng(`daily ${x.daily} ${x.level}`) : freshRng());
  return store(pic, { name: pic.name, options, puzzle: packPuzzle(pz), board: new Game(pz).state(), stats: { moves: 0, turns: 0, joins: 0, hints: 0, ms: 0 }, ...x, progress: 0 });
}
async function store(pic: Picture, g: Pick<db.SavedGame, 'name' | 'options' | 'puzzle' | 'board' | 'stats' | 'daily' | 'level' | 'ticket' | 'progress'>) {
  const now = Date.now(), rec: db.SavedGame = { ...g, id: crypto.randomUUID(), pictureId: pic.id, createdAt: now, updatedAt: now, rev: 1, trayOpen: g.options.start === 'tray' };
  try { await keepPicture(pic); } catch (e) { storeError = db.errorKind(e); }
  await saveGame(rec);
  void db.persist();
  return rec;
}
/** Opens a received file. The cut and the board are fully checked before use. */
export async function importGame(c: PbpContent, pic: Picture): Promise<db.SavedGame> {
  if (!c.puzzle) return newGame(pic, c.options);
  const pz = unpackPuzzle(c.puzzle);
  if (Math.abs(pz.w / pz.h - pic.w / pic.h) > 0.002) throw new Error('picture does not fit the cut');
  const game = new Game(pz), options = cleanOptions({ ...c.options, count: pz.pieces.length });
  if (c.board) game.load(c.board);
  return store(pic, { name: c.name || pic.name, options, puzzle: c.puzzle, board: game.state(), stats: c.stats ?? { moves: 0, turns: 0, joins: 0, hints: 0, ms: 0 }, progress: game.progress() });
}
/** True until the pieces have been scattered once. */
export const untouched = (g: db.SavedGame) => g.board.groups.every((x) => x.x === 0 && x.y === 0 && x.r === 0 && !x.tray && !x.locked && x.pieces.length === 1);
