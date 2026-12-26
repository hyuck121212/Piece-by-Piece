import { insideOutline, MAX_PIECES, MIN_PIECES, outline, SHAPES, type Puzzle, type Shape } from './puzzle.ts';

/** The cut itself is stored, not a seed: later generator changes cannot alter saved games. */
export interface PackedPuzzle {
  w: number; h: number; cell: number; rows: number[]; shape: Shape; complexity: number;
  /** a,b per edge */ ends: Int16Array;
  /** point count per edge */ lens: Uint16Array;
  pts: Float32Array;
  /** loop length per piece */ loopLens: Uint16Array;
  loops: Int16Array;
  centres: Float32Array;
}

export function packPuzzle(p: Puzzle): PackedPuzzle {
  const pts = new Float32Array(p.edges.reduce((s, e) => s + e.pts.length, 0));
  let k = 0;
  for (const e of p.edges) { pts.set(e.pts, k); k += e.pts.length; }
  return {
    w: p.w, h: p.h, cell: p.cell, rows: [...p.rows], shape: p.shape, complexity: p.complexity, pts,
    ends: Int16Array.from(p.edges.flatMap((e) => [e.a, e.b])), lens: Uint16Array.from(p.edges.map((e) => e.pts.length)),
    loopLens: Uint16Array.from(p.pieces.map((q) => q.loop.length)), loops: Int16Array.from(p.pieces.flatMap((q) => q.loop)),
    centres: Float32Array.from(p.pieces.flatMap((q) => [q.cx, q.cy])),
  };
}

const fail = (why: string): never => { throw new Error(`damaged puzzle: ${why}`); };

/** Rebuilds a puzzle and refuses anything that is not a complete, consistent cut. */
export function unpackPuzzle(s: PackedPuzzle): Puzzle {
  const n = s.loopLens.length;
  if (n < MIN_PIECES || n > MAX_PIECES) fail('piece count');
  if (!(s.w > 0 && s.h > 0 && s.cell > 0) || !SHAPES.includes(s.shape)) fail('header');
  if (s.ends.length !== s.lens.length * 2 || s.centres.length !== n * 2) fail('tables');
  if (!s.pts.every(Number.isFinite)) fail('points');
  const edges: Puzzle['edges'] = [];
  let k = 0;
  for (let i = 0; i < s.lens.length; i++) {
    const len = s.lens[i], a = s.ends[i * 2], b = s.ends[i * 2 + 1];
    if (len < 4 || len % 2 || a < 0 || a >= n || b < -1 || b >= n) fail('edge');
    edges.push({ a, b, pts: s.pts.slice(k, k + len) }); k += len;
  }
  if (k !== s.pts.length) fail('point total');
  const uses = new Int8Array(edges.length), pieces: Puzzle['pieces'] = [];
  k = 0;
  for (let id = 0; id < n; id++) {
    const loop = Array.from(s.loops.slice(k, k + s.loopLens[id])); k += s.loopLens[id];
    for (const v of loop) {
      const e = edges[Math.abs(v) - 1] ?? fail('loop');
      if ((v > 0 ? e.a : e.b) !== id) fail('owner');
      uses[Math.abs(v) - 1]++;
    }
    pieces.push({ id, loop, cx: s.centres[id * 2], cy: s.centres[id * 2 + 1], rim: loop.some((v) => edges[Math.abs(v) - 1].b < 0) });
  }
  edges.forEach((e, i) => { if (uses[i] !== (e.b < 0 ? 1 : 2)) fail('open edge'); });
  const p: Puzzle = { w: s.w, h: s.h, cell: s.cell, rows: [...s.rows], shape: s.shape, complexity: s.complexity, edges, pieces };
  for (const q of pieces) if (!insideOutline(outline(p, q.id), q.cx, q.cy)) fail('piece centre');
  return p;
}
