import { describe, expect, it } from 'vitest';
import { generatePuzzle, insideOutline, outline, type Shape } from '../../src/core/puzzle.ts';
import { freshRng } from '../../src/core/rng.ts';

const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
/** Independent check that an outline never crosses itself. */
function selfCrossings(o: number[]): number {
  const n = o.length / 2; let c = 0;
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, ax = o[i * 2], ay = o[i * 2 + 1], bx = o[k * 2], by = o[k * 2 + 1];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const m = (j + 1) % n, cx = o[j * 2], cy = o[j * 2 + 1], dx = o[m * 2], dy = o[m * 2 + 1];
      if (cross(ax, ay, bx, by, cx, cy) * cross(ax, ay, bx, by, dx, dy) < 0 && cross(cx, cy, dx, dy, ax, ay) * cross(cx, cy, dx, dy, bx, by) < 0) c++;
    }
  }
  return c;
}
const area = (o: number[]) => { let s = 0; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) s += o[j] * o[i + 1] - o[i] * o[j + 1]; return s / 2; };

export function cutSuite(shape: Shape) {
  describe(`cut: ${shape}`, () => {
  const counts = [4, 7, 9, 25, 64, 97, 100, 256, 500, 997, 1000, 2000];
  it.each(counts)('%i pieces: exact count, shared cut lines, no crossings, full area', (n) => {
    for (const [aspect, cx] of [[1.49, 3], [0.7, 1]] as const) {
      const pz = generatePuzzle(n, aspect, shape, cx, freshRng());
      expect(pz.pieces.length).toBe(n);
      const uses = new Int32Array(pz.edges.length);
      let sum = 0, crossings = 0, flipped = 0, offCentre = 0;
      for (const p of pz.pieces) {
        for (const s of p.loop) uses[Math.abs(s) - 1] += Math.sign(s) * (s > 0 ? 1 : 100) ;
        const o = outline(pz, p.id);
        if (area(o) <= 0) flipped++;
        sum += area(o);
        crossings += selfCrossings(o);
        if (!insideOutline(o, p.cx, p.cy)) offCentre++;
      }
      // inner line: walked once forwards and once backwards; frame line: once forwards
      const misused = pz.edges.filter((e, i) => uses[i] !== (e.b < 0 ? 1 : 1 - 100)).length;
      expect({ crossings, flipped, offCentre, misused }).toEqual({ crossings: 0, flipped: 0, offCentre: 0, misused: 0 });
      expect(Math.abs(sum - pz.w * pz.h) / (pz.w * pz.h)).toBeLessThan(1e-9);
    }
  });

  it('gives almost every inner line a tab', () => {
    for (const n of [64, 97, 500]) {
      const pz = generatePuzzle(n, 1.5, shape, 3, freshRng());
      const inner = pz.edges.filter((e) => e.b >= 0);
      expect(inner.filter((e) => e.pts.length > 4).length / inner.length).toBeGreaterThan(0.85);
    }
  });
});
}
