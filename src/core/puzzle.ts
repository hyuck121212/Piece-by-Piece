import { range, type Rng } from './rng.ts';

/**
 * Shared-boundary jigsaw generator.
 *
 * The board is split into rows, and every cut line between two pieces exists
 * exactly once as an Edge. A piece never owns its outline: it only lists the
 * edges around it, forwards or backwards. A tab on one side therefore *is* the
 * blank on the other side; there is no second copy that could disagree.
 */

export type Shape = 'classic' | 'organic' | 'angular';
export const SHAPES: Shape[] = ['classic', 'organic', 'angular'];
export const MIN_PIECES = 4;
export const MAX_PIECES = 2000;
/** Length of the longer side of every board, in board units. */
export const BOARD = 2000;

export interface Edge {
  /** Piece on the left-hand walk (outline follows the points forwards). */
  a: number;
  /** Piece on the other side, or -1 on the frame of the picture. */
  b: number;
  /** x0,y0,x1,y1… quantised to 1/1024 so Float32 storage is exact. */
  pts: Float32Array;
}

export interface Piece {
  id: number;
  /** Signed, 1-based edge references in clockwise order. Negative = walk backwards. */
  loop: number[];
  /** Centre of the cell in board units; also the rotation pivot of a single piece. */
  cx: number;
  cy: number;
  /** Touches the frame of the picture. */
  rim: boolean;
}

export interface Puzzle {
  w: number;
  h: number;
  /** Pieces per row. Rows differ by at most one piece. */
  rows: number[];
  /** Square root of the average piece area: the yardstick for tolerances. */
  cell: number;
  shape: Shape;
  complexity: number;
  edges: Edge[];
  pieces: Piece[];
}

const q = (v: number) => Math.round(v * 1024) / 1024;

/**
 * Chooses rows for exactly `n` pieces. Uses a plain grid when one gives
 * reasonably square pieces; otherwise some rows get one extra piece and are
 * made proportionally taller, so every piece still has the same area.
 */
export function planRows(n: number, aspect: number): number[] {
  let best: { rows: number; err: number } | null = null;
  for (let r = 1; r <= n; r++) {
    if (n % r) continue;
    const err = Math.abs(Math.log((aspect * r) / (n / r)));
    if (!best || err < best.err) best = { rows: r, err };
  }
  if (best && best.err <= Math.log(1.36)) return new Array(best.rows).fill(n / best.rows);

  const ideal = Math.sqrt(n / aspect);
  const rows = Math.min(n, Math.max(1, Math.round(ideal)));
  const base = Math.floor(n / rows);
  const extra = n - base * rows;
  // Spread the longer rows evenly instead of piling them up at one end.
  return Array.from({ length: rows }, (_, i) =>
    base + (Math.floor(((i + 1) * extra) / rows) - Math.floor((i * extra) / rows)));
}

interface Node { x: number; y: number }

type Knob = { dir: number; at: number; size: number; neck: number; headL: number; headR: number; tall: number; skew: number; bow1: number; bow2: number };

function rollKnob(r: Rng, shape: Shape, cx: number): Knob {
  const k = cx / 3;
  const organic = shape === 'organic' ? 1 : 0;
  const head = range(r, 0.128, 0.128 + 0.022 * k);
  return {
    dir: r() < 0.5 ? -1 : 1,
    at: 0.5 + range(r, -1, 1) * (0.02 + 0.09 * k + 0.03 * organic),
    size: range(r, 1 - 0.16 * k, 1 + 0.06 * k),
    neck: range(r, 0.074, 0.092),
    headL: head * (1 + range(r, -0.05, 0.05) * (1 + 3 * organic)),
    headR: head * (1 + range(r, -0.05, 0.05) * (1 + 3 * organic)),
    tall: range(r, 0.225, 0.245 + 0.025 * k),
    skew: range(r, -1, 1) * (0.008 + 0.02 * k + 0.03 * organic),
    bow1: range(r, -1, 1) * (0.015 + 0.04 * k + 0.05 * organic),
    bow2: range(r, -1, 1) * (0.015 + 0.04 * k + 0.05 * organic),
  };
}

/** Builds one cut line from p to q. `steps` = line segments per Bézier curve. */
function cutLine(p: Node, e: Node, knob: Knob | null, shape: Shape, cell: number, steps: number): Float32Array {
  const dx = e.x - p.x, dy = e.y - p.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const out: number[] = [p.x, p.y];
  if (knob) {
    const s = Math.min(len * 0.98, cell) * knob.size;
    const mid = len * knob.at;
    const D = knob.dir;
    // (along, across) in board units -> board coordinates
    const put = (u: number, v: number) => { out.push(q(p.x + ux * u - uy * v * D), q(p.y + uy * u + ux * v * D)); };
    const K = (u: number, v: number): [number, number] => [mid + u * s, v * s];
    if (shape === 'angular') {
      const { neck: n, headL: hl, headR: hr, tall: t, skew: w } = knob;
      const c = 0.028;
      for (const [u, v] of [
        [-n - c, 0], [-n - 0.004, c * 0.6],
        [-hl + w - 0.006, t - c * 1.3], [-hl + w + c * 0.8, t],
        [hr + w - c * 0.8, t], [hr + w + 0.006, t - c * 1.3],
        [n + 0.004, c * 0.6], [n + c, 0],
      ] as const) put(...K(u, v));
    } else {
      const { neck: n, headL: hl, headR: hr, tall: t, skew: w } = knob;
      const nv = 0.05, hv = t * 0.62;
      const N1 = K(-n, nv), H1 = K(-hl + w, hv), T = K(w, t), H2 = K(hr + w, hv), N2 = K(n, nv);
      const curves: [number, number][][] = [
        [[0, 0], [N1[0] * 0.42, knob.bow1 * s], K(-n + 0.045, nv - 0.105), N1],
        [N1, K(-n - 0.024, nv + 0.055), K(-hl + w, hv - 0.05), H1],
        [H1, K(-hl + w, hv + 0.06), K(w - hl * 0.6, t), T],
        [T, K(w + hr * 0.6, t), K(hr + w, hv + 0.06), H2],
        [H2, K(hr + w, hv - 0.05), K(n + 0.024, nv + 0.055), N2],
        [N2, K(n - 0.045, nv - 0.105), [len - (len - N2[0]) * 0.42, knob.bow2 * s], [len, 0]],
      ];
      curves.forEach(([a, b, c, d], ci) => {
        for (let i = 1; i <= steps; i++) {
          if (ci === 5 && i === steps) break; // the end node is added exactly, below
          const m = i / steps, o = 1 - m;
          const f0 = o * o * o, f1 = 3 * o * o * m, f2 = 3 * o * m * m, f3 = m * m * m;
          put(a[0] * f0 + b[0] * f1 + c[0] * f2 + d[0] * f3, a[1] * f0 + b[1] * f1 + c[1] * f2 + d[1] * f3);
        }
      });
    }
  }
  out.push(e.x, e.y);
  return new Float32Array(out);
}

function box(p: Float32Array) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
    if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
  }
  return [x0, y0, x1, y1];
}

function distSeg2(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
  const ex = ax + t * vx - px, ey = ay + t * vy - py;
  return ex * ex + ey * ey;
}

/** True when two cut lines come closer than `gap` anywhere except around a node they share. */
function tooClose(p: Float32Array, o: Float32Array, gap: number): boolean {
  const A = box(p), B = box(o);
  if (A[0] > B[2] + gap || B[0] > A[2] + gap || A[1] > B[3] + gap || B[1] > A[3] + gap) return false;
  const shared: number[] = [];
  const pe = [0, p.length - 2], oe = [0, o.length - 2];
  for (const i of pe) for (const j of oe) if (p[i] === o[j] && p[i + 1] === o[j + 1]) shared.push(p[i], p[i + 1]);
  const g2 = gap * gap, near2 = (gap * 3.2) ** 2;
  const scan = (m: Float32Array, k: Float32Array) => {
    for (let i = 0; i < m.length; i += 2) {
      let skip = false;
      for (let s = 0; s < shared.length; s += 2)
        if ((m[i] - shared[s]) ** 2 + (m[i + 1] - shared[s + 1]) ** 2 < near2) skip = true;
      if (skip) continue;
      for (let j = 0; j + 3 < k.length; j += 2)
        if (distSeg2(m[i], m[i + 1], k[j], k[j + 1], k[j + 2], k[j + 3]) < g2) return true;
    }
    return false;
  };
  return scan(p, o) || scan(o, p);
}

export function generatePuzzle(count: number, aspect: number, shape: Shape, complexity: number, r: Rng): Puzzle {
  if (!Number.isInteger(count) || count < MIN_PIECES || count > MAX_PIECES)
    throw new RangeError(`piece count must be an integer from ${MIN_PIECES} to ${MAX_PIECES}`);
  const w = aspect >= 1 ? BOARD : q(BOARD * aspect);
  const h = aspect >= 1 ? q(BOARD / aspect) : BOARD;
  const rows = planRows(count, w / h);
  const cell = Math.sqrt((w * h) / count);
  const steps = shape === 'angular' ? 1 : count <= 120 ? 8 : count <= 400 ? 6 : 4;
  const wobble = 0.012 + 0.022 * complexity;

  // Horizontal lines and the junction nodes on them.
  const R = rows.length;
  const yLine = [0];
  for (const k of rows) yLine.push(yLine[yLine.length - 1] + (h * k) / count);
  yLine[R] = h;
  const line: Node[][] = [];
  /** topIdx[r][i]: index on line r of the i-th corner of row r. botIdx likewise on line r+1. */
  const topIdx: number[][] = [], botIdx: number[][] = [];
  for (let l = 0; l <= R; l++) {
    const above = l > 0 ? rows[l - 1] : 0, below = l < R ? rows[l] : 0;
    type B = { x: number; up: number; dn: number };
    let marks: B[] = [];
    for (let i = 0; i <= above; i++) if (above) marks.push({ x: i / above, up: i, dn: -1 });
    for (let i = 0; i <= below; i++) if (below) marks.push({ x: i / below, up: -1, dn: i });
    marks.sort((m, n) => m.x - n.x);
    // Corners that nearly coincide become one four-way junction.
    const merged: B[] = [];
    const minGap = 0.22 / Math.max(above, below);
    for (const m of marks) {
      const last = merged[merged.length - 1];
      if (last && m.x - last.x < minGap && (last.up < 0 || m.up < 0) && (last.dn < 0 || m.dn < 0)) {
        last.x = last.x === 0 ? 0 : m.x === 1 ? 1 : (last.x + m.x) / 2;
        if (m.up >= 0) last.up = m.up;
        if (m.dn >= 0) last.dn = m.dn;
      } else merged.push({ ...m });
    }
    marks = merged;
    const hAbove = l > 0 ? yLine[l] - yLine[l - 1] : Infinity, hBelow = l < R ? yLine[l + 1] - yLine[l] : Infinity;
    line.push(marks.map((m, i) => {
      const end = i === 0 || i === marks.length - 1;
      const gap = end ? 0 : Math.min(m.x - marks[i - 1].x, marks[i + 1].x - m.x) * w;
      const jx = end ? 0 : range(r, -1, 1) * Math.min(gap * 0.2, cell * wobble);
      const jy = l === 0 || l === R ? 0 : range(r, -1, 1) * Math.min(hAbove, hBelow) * wobble;
      return { x: i === 0 ? 0 : end ? w : q(m.x * w + jx), y: l === 0 ? 0 : l === R ? h : q(yLine[l] + jy) };
    }));
    if (l > 0) { const a: number[] = []; marks.forEach((m, i) => { if (m.up >= 0) a[m.up] = i; }); botIdx[l - 1] = a; }
    if (l < R) { const a: number[] = []; marks.forEach((m, i) => { if (m.dn >= 0) a[m.dn] = i; }); topIdx[l] = a; }
  }

  // Cut lines: forward walk keeps piece `a` clockwise.
  const first = [0];
  for (const k of rows) first.push(first[first.length - 1] + k);
  interface Draft { a: number; b: number; p: Node; e: Node }
  const drafts: Draft[] = [];
  /** hEdge[l][i]: edge from node i to i+1 on line l. vEdge[r][i]: i-th vertical of row r. */
  const hEdge: number[][] = [], vEdge: number[][] = [];
  const owner = (idx: number[] | undefined, base: number, i: number) => {
    if (!idx) return -1;
    let k = 0;
    while (k + 1 < idx.length - 1 && idx[k + 1] <= i) k++;
    return base + k;
  };
  for (let l = 0; l <= R; l++) {
    hEdge[l] = [];
    for (let i = 0; i + 1 < line[l].length; i++) {
      const dn = l < R ? owner(topIdx[l], first[l], i) : -1;
      const up = l > 0 ? owner(botIdx[l - 1], first[l - 1], i) : -1;
      hEdge[l].push(drafts.length);
      // left-to-right is clockwise for the piece below; the bottom frame runs right-to-left
      if (dn >= 0) drafts.push({ a: dn, b: up, p: line[l][i], e: line[l][i + 1] });
      else drafts.push({ a: up, b: -1, p: line[l][i + 1], e: line[l][i] });
    }
  }
  for (let y = 0; y < R; y++) {
    vEdge[y] = [];
    for (let i = 0; i <= rows[y]; i++) {
      const t = line[y][topIdx[y][i]], b = line[y + 1][botIdx[y][i]];
      vEdge[y].push(drafts.length);
      if (i === 0) drafts.push({ a: first[y], b: -1, p: b, e: t });
      else drafts.push({ a: first[y] + i - 1, b: i < rows[y] ? first[y] + i : -1, p: t, e: b });
    }
  }

  const pieces: Piece[] = [];
  for (let y = 0; y < R; y++) for (let i = 0; i < rows[y]; i++) {
    const id = first[y] + i, loop: number[] = [];
    const sgn = (e: number) => loop.push(drafts[e].a === id ? e + 1 : -(e + 1));
    for (let k = topIdx[y][i]; k < topIdx[y][i + 1]; k++) sgn(hEdge[y][k]);
    sgn(vEdge[y][i + 1]);
    for (let k = botIdx[y][i + 1] - 1; k >= botIdx[y][i]; k--) sgn(hEdge[y + 1][k]);
    sgn(vEdge[y][i]);
    const c = [line[y][topIdx[y][i]], line[y][topIdx[y][i + 1]], line[y + 1][botIdx[y][i]], line[y + 1][botIdx[y][i + 1]]];
    pieces.push({
      id, loop,
      cx: q((c[0].x + c[1].x + c[2].x + c[3].x) / 4), cy: q((c[0].y + c[1].y + c[2].y + c[3].y) / 4),
      rim: loop.some((s) => drafts[Math.abs(s) - 1].b < 0),
    });
  }

  // Draw the knobs, re-rolling any line that comes too close to a neighbour.
  const edges: Edge[] = drafts.map((d) => ({ a: d.a, b: d.b, pts: cutLine(d.p, d.e, null, shape, cell, steps) }));
  const gap = cell * 0.035;
  drafts.forEach((d, i) => {
    if (d.b < 0) return;
    const len = Math.hypot(d.e.x - d.p.x, d.e.y - d.p.y);
    if (len < cell * 0.3) return; // too short to carry a tab
    const around = new Set<number>();
    for (const id of [d.a, d.b]) for (const s of pieces[id].loop) around.add(Math.abs(s) - 1);
    around.delete(i);
    for (let attempt = 0; attempt < 14; attempt++) {
      const knob = rollKnob(r, shape, complexity);
      if (attempt > 6) { knob.size *= 0.8; knob.at = 0.5; }
      const pts = cutLine(d.p, d.e, knob, shape, cell, steps);
      let ok = true;
      for (const o of around) if (tooClose(pts, edges[o].pts, gap)) { ok = false; break; }
      if (ok) { edges[i].pts = pts; return; }
    }
  });

  return { w, h, rows, cell, shape, complexity, edges, pieces };
}

/** Clockwise outline of a piece as x,y pairs, without repeating the first point. */
export function outline(pz: Puzzle, id: number): number[] {
  const out: number[] = [];
  for (const s of pz.pieces[id].loop) {
    const p = pz.edges[Math.abs(s) - 1].pts;
    if (s > 0) for (let i = 0; i + 2 < p.length; i += 2) out.push(p[i], p[i + 1]);
    else for (let i = p.length - 2; i >= 2; i -= 2) out.push(p[i], p[i + 1]);
  }
  return out;
}

export function edgeMid(e: Edge): [number, number] {
  const n = e.pts.length;
  return [(e.pts[0] + e.pts[n - 2]) / 2, (e.pts[1] + e.pts[n - 1]) / 2];
}

export function insideOutline(o: ArrayLike<number>, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2)
    if (o[i + 1] > y !== o[j + 1] > y && x < ((o[j] - o[i]) * (y - o[i + 1])) / (o[j + 1] - o[i + 1]) + o[i]) inside = !inside;
  return inside;
}
