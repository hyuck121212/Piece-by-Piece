import { edgeMid, type Puzzle } from './puzzle.ts';
import { shuffle, type Rng } from './rng.ts';

export type RotationMode = 'none' | 'quarter' | 'eighth' | 'free';

/**
 * Rigid body of joined pieces. A point p of the picture is shown at
 * R(r)·p + (x, y). Joined pieces share this one transform, so they cannot
 * drift apart no matter how often the group is moved.
 */
export interface Group {
  id: number;
  x: number;
  y: number;
  /** Degrees in [0, 360). */
  r: number;
  z: number;
  locked: boolean;
  tray: boolean;
  pieces: number[];
}

export interface GroupState { id: number; x: number; y: number; r: number; z: number; locked: boolean; tray: boolean; pieces: number[] }
export interface BoardState { groups: GroupState[]; tray: number[] }

export interface SnapOptions { tol: number; angTol: number; boardSnap: boolean }
export interface SnapResult {
  /** Pieces that jumped into place, with the transform they had before. */
  moved: { pieces: number[]; from: { x: number; y: number; r: number } }[];
  /** Cut lines that are now closed. */
  joined: number[];
  group: Group;
  locked: boolean;
  complete: boolean;
}

export const norm = (deg: number) => { const d = deg % 360; return d < 0 ? d + 360 : d; };
export const angleDiff = (a: number, b: number) => { const d = norm(a - b); return d > 180 ? d - 360 : d; };

/** cos/sin that are exact for quarter turns, so 90° games stay pixel-aligned. */
export function cosSin(deg: number): [number, number] {
  const d = norm(deg);
  if (d === 0) return [1, 0];
  if (d === 90) return [0, 1];
  if (d === 180) return [-1, 0];
  if (d === 270) return [0, -1];
  return [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)];
}

export const STEP: Record<RotationMode, number> = { none: 0, quarter: 90, eighth: 45, free: 0 };

export class Game {
  readonly pz: Puzzle;
  readonly groups = new Map<number, Group>();
  readonly groupOf: Int32Array;
  /** Order of the pieces waiting in the tray. */
  tray: number[] = [];
  private top = 1;
  private past: string[] = [];
  private future: string[] = [];

  constructor(pz: Puzzle) {
    this.pz = pz;
    this.groupOf = new Int32Array(pz.pieces.length);
    for (const p of pz.pieces) {
      this.groups.set(p.id, { id: p.id, x: 0, y: 0, r: 0, z: 0, locked: false, tray: false, pieces: [p.id] });
      this.groupOf[p.id] = p.id;
    }
  }

  group(piece: number): Group { return this.groups.get(this.groupOf[piece])!; }
  map(g: { x: number; y: number; r: number }, px: number, py: number): [number, number] {
    const [c, s] = cosSin(g.r);
    return [c * px - s * py + g.x, s * px + c * py + g.y];
  }
  unmap(g: { x: number; y: number; r: number }, wx: number, wy: number): [number, number] {
    const [c, s] = cosSin(g.r), dx = wx - g.x, dy = wy - g.y;
    return [c * dx + s * dy, -s * dx + c * dy];
  }
  /** Centre of a group in picture coordinates: the pivot it turns around. */
  pivot(g: Group): [number, number] {
    if (g.pieces.length === 1) { const p = this.pz.pieces[g.pieces[0]]; return [p.cx, p.cy]; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of g.pieces) {
      const p = this.pz.pieces[id];
      x0 = Math.min(x0, p.cx); x1 = Math.max(x1, p.cx); y0 = Math.min(y0, p.cy); y1 = Math.max(y1, p.cy);
    }
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  /** Places a group so that picture point (px,py) lands on world point (wx,wy). */
  place(g: Group, px: number, py: number, wx: number, wy: number, r = g.r) {
    if (g.locked) return;
    g.r = norm(r);
    const [c, s] = cosSin(g.r);
    g.x = wx - (c * px - s * py);
    g.y = wy - (s * px + c * py);
  }
  moveBy(g: Group, dx: number, dy: number) { if (!g.locked) { g.x += dx; g.y += dy; } }
  rotate(g: Group, delta: number, pivot?: [number, number]) {
    if (g.locked) return;
    const [px, py] = pivot ?? this.pivot(g);
    const [wx, wy] = this.map(g, px, py);
    this.place(g, px, py, wx, wy, g.r + delta);
  }
  raise(g: Group) { g.z = ++this.top; }

  toTray(piece: number, at = this.tray.length) {
    const g = this.group(piece);
    if (g.locked || g.pieces.length > 1 || g.tray) return false;
    g.tray = true;
    this.tray.splice(at, 0, piece);
    return true;
  }
  fromTray(piece: number) {
    const i = this.tray.indexOf(piece);
    if (i < 0) return;
    this.tray.splice(i, 1);
    this.group(piece).tray = false;
  }

  /**
   * Tries to join `g` with its true neighbours. Being close on screen is not
   * enough: the other piece must share a cut line, have the same angle, and
   * put that cut line in the same place.
   */
  settle(g: Group, o: SnapOptions): SnapResult {
    const out: SnapResult = { moved: [], joined: [], group: g, locked: false, complete: false };
    if (g.tray) return out;
    let cur = g;
    for (let again = true; again;) {
      again = false;
      if (o.boardSnap && !cur.locked) {
        const [px, py] = this.pivot(cur);
        const [wx, wy] = this.map(cur, px, py);
        if (Math.abs(angleDiff(cur.r, 0)) <= o.angTol && Math.hypot(wx - px, wy - py) < o.tol) {
          out.moved.push({ pieces: [...cur.pieces], from: { x: cur.x, y: cur.y, r: cur.r } });
          cur.x = cur.y = cur.r = 0;
          cur.locked = out.locked = true;
        }
      }
      search: for (const pid of cur.pieces) {
        for (const s of this.pz.pieces[pid].loop) {
          const e = this.pz.edges[Math.abs(s) - 1];
          const other = e.a === pid ? e.b : e.a;
          if (other < 0 || this.groupOf[other] === cur.id) continue;
          const n = this.group(other);
          if (n.tray || Math.abs(angleDiff(cur.r, n.r)) > o.angTol) continue;
          const [mx, my] = edgeMid(e);
          const p = this.map(cur, mx, my), q = this.map(n, mx, my);
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= o.tol) continue;
          cur = this.merge(cur, n, out);
          again = true;
          break search;
        }
      }
    }
    out.group = cur;
    out.complete = this.groups.size === 1;
    return out;
  }

  private merge(active: Group, still: Group, out: SnapResult): Group {
    // Locked beats loose, then the bigger one stays put.
    const keepActive = active.locked !== still.locked ? active.locked : active.pieces.length > still.pieces.length;
    const keep = keepActive ? active : still, go = keepActive ? still : active;
    out.moved.push({ pieces: [...go.pieces], from: { x: go.x, y: go.y, r: go.r } });
    for (const pid of go.pieces)
      for (const s of this.pz.pieces[pid].loop) {
        const i = Math.abs(s) - 1, e = this.pz.edges[i];
        const other = e.a === pid ? e.b : e.a;
        if (other >= 0 && this.groupOf[other] === keep.id) out.joined.push(i);
      }
    for (const pid of go.pieces) { this.groupOf[pid] = keep.id; keep.pieces.push(pid); }
    keep.z = Math.max(keep.z, go.z);
    this.groups.delete(go.id);
    return keep;
  }

  /** Cut line i has both its pieces in one group. */
  closed(i: number): boolean {
    const e = this.pz.edges[i];
    return e.b >= 0 && this.groupOf[e.a] === this.groupOf[e.b];
  }
  /** 0…1, counted in joins: n pieces need n − 1 of them. */
  progress(): number { return (this.pz.pieces.length - this.groups.size) / (this.pz.pieces.length - 1); }

  /** A pair of true neighbours that are not joined yet. */
  hint(prefer: number | null, r: Rng): { a: number; b: number } | null {
    const from = prefer != null ? this.group(prefer).pieces : null;
    const open = this.pz.edges.filter((e) => e.b >= 0 && this.groupOf[e.a] !== this.groupOf[e.b]);
    const near = from ? open.filter((e) => from.includes(e.a) || from.includes(e.b)) : [];
    // Growing the largest group is the most useful suggestion.
    const size = (e: { a: number; b: number }) => Math.max(this.group(e.a).pieces.length, this.group(e.b).pieces.length);
    const big = open.reduce((m, e) => Math.max(m, size(e)), 0);
    const pool = near.length ? near : open.filter((e) => size(e) === big);
    if (!pool.length) return null;
    const e = pool[Math.floor(r() * pool.length)];
    return from && from.includes(e.b) ? { a: e.b, b: e.a } : { a: e.a, b: e.b };
  }

  state(): BoardState {
    return { groups: [...this.groups.values()].map((g) => ({ ...g, pieces: [...g.pieces] })), tray: [...this.tray] };
  }
  /** Restores a saved board after checking that it is consistent. */
  load(s: BoardState) {
    const seen = new Set<number>();
    for (const g of s.groups) {
      if (![g.x, g.y, g.r, g.z].every(Number.isFinite) || !g.pieces.length) throw new Error('broken group');
      for (const p of g.pieces) {
        if (!(p in this.pz.pieces) || seen.has(p)) throw new Error('broken piece list');
        seen.add(p);
      }
      if (g.tray && g.pieces.length > 1) throw new Error('joined pieces cannot be in the tray');
    }
    if (seen.size !== this.pz.pieces.length) throw new Error('pieces missing');
    const inTray = new Set(s.groups.filter((g) => g.tray).map((g) => g.pieces[0]));
    if (s.tray.length !== inTray.size || s.tray.some((p) => !inTray.delete(p))) throw new Error('broken tray');
    this.groups.clear();
    this.top = 1;
    for (const g of s.groups) {
      this.groups.set(g.id, { ...g, pieces: [...g.pieces] });
      for (const p of g.pieces) this.groupOf[p] = g.id;
      this.top = Math.max(this.top, g.z);
    }
    if (this.groups.size !== s.groups.length) throw new Error('duplicate group');
    this.tray = [...s.tray];
  }

  /** Call before a change that the player should be able to undo. */
  mark() {
    this.past.push(JSON.stringify(this.state()));
    if (this.past.length > 80) this.past.shift();
    this.future.length = 0;
  }
  /** Drops the last mark when nothing changed after all. */
  unmark() { this.past.pop(); }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  undo(): boolean { return this.step(this.past, this.future); }
  redo(): boolean { return this.step(this.future, this.past); }
  private step(from: string[], to: string[]): boolean {
    const s = from.pop();
    if (!s) return false;
    to.push(JSON.stringify(this.state()));
    this.load(JSON.parse(s));
    return true;
  }

  /** Free spots around the board, nearest first. `view` = width/height of the play area. */
  slots(n: number, view: number, spacing = 1.36): [number, number][] {
    const { w, h, cell } = this.pz;
    const step = cell * spacing;
    for (let k = 1.05; ; k *= 1.06) {
      // Grow a rectangle with the proportions of the screen until enough spots fit.
      let W = w + 2 * step, H = h + 2 * step;
      if (W / H < view) W = H * view; else H = W / view;
      W *= k; H *= k;
      const cols = Math.floor(W / step), rows = Math.floor(H / step);
      const list: [number, number][] = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = w / 2 + (i - (cols - 1) / 2) * step, y = h / 2 + (j - (rows - 1) / 2) * step;
        const m = cell * 0.78;
        if (x > -m && x < w + m && y > -m && y < h + m) continue;
        list.push([x, y]);
      }
      if (list.length < n) continue;
      const d = (p: [number, number]) => Math.max(Math.abs(p[0] - w / 2) / W, Math.abs(p[1] - h / 2) / H);
      return list.sort((a, b) => d(a) - d(b)).slice(0, n);
    }
  }

  /** Spreads loose single pieces around the board. */
  scatter(r: Rng, view: number, mode: RotationMode | null, only?: (piece: number) => boolean) {
    const loose = [...this.groups.values()].filter((g) => !g.locked && !g.tray && g.pieces.length === 1 && (!only || only(g.pieces[0])));
    const spots = shuffle(this.slots(loose.length, view), r);
    const j = this.pz.cell * 0.09;
    for (let i = 0; i < loose.length; i++) {
      const g = loose[i], p = this.pz.pieces[g.pieces[0]];
      const turn = mode === null ? g.r : randomTurn(mode, r);
      this.place(g, p.cx, p.cy, spots[i][0] + (r() * 2 - 1) * j, spots[i][1] + (r() * 2 - 1) * j, turn);
    }
    for (const g of shuffle(loose, r)) this.raise(g);
  }
}

export function randomTurn(mode: RotationMode, r: Rng): number {
  if (mode === 'quarter') return Math.floor(r() * 4) * 90;
  if (mode === 'eighth') return Math.floor(r() * 8) * 45;
  if (mode === 'free') return Math.floor(r() * 3600) / 10;
  return 0;
}
