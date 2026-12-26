import type { Puzzle } from './puzzle.ts';

/**
 * Assigns every pixel of a W×H image to pieces by scan conversion at pixel
 * centres. Each cut line is evaluated once, so both neighbours see the very
 * same crossing. `cover` counts owners: a correct cut gives 1 everywhere.
 */
export function rasterize(pz: Puzzle, W: number, H: number): { label: Int32Array; cover: Uint8Array } {
  const label = new Int32Array(W * H).fill(-1);
  const cover = new Uint8Array(W * H);
  const sx = W / pz.w, sy = H / pz.h;
  // crossings[edge] = flat list of (row, x)
  const crossings = pz.edges.map((e) => {
    const out: number[] = [];
    for (let i = 0; i + 3 < e.pts.length; i += 2) {
      const x0 = e.pts[i] * sx, y0 = e.pts[i + 1] * sy, x1 = e.pts[i + 2] * sx, y1 = e.pts[i + 3] * sy;
      if (y0 === y1) continue;
      const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
      for (let r = Math.max(0, Math.ceil(lo - 0.5)); r < H && r + 0.5 < hi; r++)
        out.push(r, x0 + ((r + 0.5 - y0) * (x1 - x0)) / (y1 - y0));
    }
    return out;
  });
  for (const piece of pz.pieces) {
    const byRow = new Map<number, number[]>();
    for (const s of piece.loop) {
      const c = crossings[Math.abs(s) - 1];
      for (let i = 0; i < c.length; i += 2) {
        const l = byRow.get(c[i]);
        if (l) l.push(c[i + 1]); else byRow.set(c[i], [c[i + 1]]);
      }
    }
    for (const [row, xs] of byRow) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil(xs[i] - 0.5)), to = Math.min(W, Math.ceil(xs[i + 1] - 0.5));
        for (let x = from; x < to; x++) { label[row * W + x] = piece.id; cover[row * W + x]++; }
      }
    }
  }
  return { label, cover };
}
