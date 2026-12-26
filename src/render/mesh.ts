import earcut from 'earcut';
import { outline, type Puzzle } from '../core/puzzle.ts';

/** Vertex roles, decoded in the shader. */
const BODY = 0, RIM_OUT = 1, RIM_IN = 2, SHADE_IN = 3, SHADE_OUT = 4, SHADE_FILL = 5;
export const STRIDE = 16;

export interface Mesh {
  /** x,y float32 · nx,ny int8 · role uint8 · pad · piece uint16 · edge uint16 */
  verts: ArrayBuffer;
  index: Uint32Array;
  /** Per piece: start of shadow, body, rim, and the end, as offsets into `index`. */
  range: Uint32Array;
  outlines: Float32Array[];
}

/**
 * Turns the cut lines into triangles. Vertices stay in picture coordinates and
 * neighbours use identical numbers along their common line, so the GPU's fill
 * rule leaves neither gaps nor overlaps between joined pieces.
 */
export function buildMesh(pz: Puzzle): Mesh {
  const n = pz.pieces.length;
  const outlines = pz.pieces.map((p) => new Float32Array(outline(pz, p.id)));
  let points = 0;
  for (const o of outlines) points += o.length / 2;
  // body: 1 vertex per point; the two strips: at most 4 each
  const verts = new ArrayBuffer(points * 10 * STRIDE);
  const f = new Float32Array(verts), i8 = new Int8Array(verts), u8 = new Uint8Array(verts), u16 = new Uint16Array(verts);
  const idx: number[] = [];
  const index: Uint32Array[] = [];
  const range = new Uint32Array(n * 4);
  let v = 0, at = 0;
  const put = (x: number, y: number, nx: number, ny: number, role: number, piece: number, edge: number) => {
    const b = v * STRIDE;
    f[b >> 2] = x; f[(b >> 2) + 1] = y;
    i8[b + 8] = Math.round(nx * 63); i8[b + 9] = Math.round(ny * 63); // miters may be longer than 1
    u8[b + 10] = role;
    u16[(b >> 1) + 6] = piece; u16[(b >> 1) + 7] = edge;
    return v++;
  };
  for (const p of pz.pieces) {
    const o = outlines[p.id], m = o.length / 2;
    const nx = new Float32Array(m), ny = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const a = ((i + m - 1) % m) * 2, c = ((i + 1) % m) * 2, b = i * 2;
      let ax = o[b] - o[a], ay = o[b + 1] - o[a + 1], bx = o[c] - o[b], by = o[c + 1] - o[b + 1];
      const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
      ax /= la; ay /= la; bx /= lb; by /= lb;
      // outward normal of a clockwise outline in y-down space
      let mx = ay + by, my = -(ax + bx);
      const l = Math.hypot(mx, my) || 1;
      mx /= l; my /= l;
      const k = Math.min(1.8, 1 / Math.max(0.3, mx * ay - my * ax));
      nx[i] = mx * k; ny[i] = my * k;
    }
    // which edge each outline segment belongs to
    const seg: number[] = [];
    for (const s of p.loop) { const e = Math.abs(s) - 1; for (let i = pz.edges[e].pts.length / 2 - 1; i > 0; i--) seg.push(e); }

    idx.length = 0;
    const strip = (outer: number, inner: number) => {
      let prevE = -1, a = 0, b = 0;
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, e = seg[i];
        if (e !== prevE) {
          a = put(o[i * 2], o[i * 2 + 1], nx[i], ny[i], outer, p.id, e);
          b = put(o[i * 2], o[i * 2 + 1], nx[i], ny[i], inner, p.id, e);
          prevE = e;
        }
        const c = put(o[j * 2], o[j * 2 + 1], nx[j], ny[j], outer, p.id, e);
        const d = put(o[j * 2], o[j * 2 + 1], nx[j], ny[j], inner, p.id, e);
        idx.push(a, b, c, c, b, d);
        a = c; b = d;
      }
    };
    range[p.id * 4] = at;
    strip(SHADE_OUT, SHADE_IN);
    const cut = earcut(o as unknown as number[]), low = v;
    for (let i = 0; i < m; i++) put(o[i * 2], o[i * 2 + 1], 0, 0, SHADE_FILL, p.id, 0);
    for (const t of cut) idx.push(low + t);
    range[p.id * 4 + 1] = at + idx.length;
    const base = v;
    for (let i = 0; i < m; i++) put(o[i * 2], o[i * 2 + 1], 0, 0, BODY, p.id, 0);
    for (const t of cut) idx.push(base + t);
    range[p.id * 4 + 2] = at + idx.length;
    strip(RIM_OUT, RIM_IN);
    range[p.id * 4 + 3] = at + idx.length;
    index.push(new Uint32Array(idx));
    at += idx.length;
  }
  const all = new Uint32Array(at);
  let k = 0;
  for (const part of index) { all.set(part, k); k += part.length; }
  return { verts: verts.slice(0, v * STRIDE), index: all, range, outlines };
}
