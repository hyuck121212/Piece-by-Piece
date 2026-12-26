import { describe, expect, it } from 'vitest';
import { generatePuzzle } from '../../src/core/puzzle.ts';
import { freshRng } from '../../src/core/rng.ts';
import { rasterize } from '../../src/core/raster.ts';
import { compareImages } from '../../src/core/metrics.ts';

describe('reassembly', () => {
  // Images: detail, gradients, low contrast, transparency.
  const paint = (W: number, H: number, kind: string) => {
    const d = new Uint8ClampedArray(W * H * 4); const r = freshRng();
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = (i / W) | 0;
      const v = kind === 'noise' ? [r() * 255, r() * 255, r() * 255, 255]
        : kind === 'low' ? [126 + (x + y) % 5, 128, 127 + (x * y) % 3, 255]
        : kind === 'alpha' ? [x % 256, y % 256, 90, (x + y) % 256]
        : [(x / W) * 255, (y / H) * 255, ((x ^ y) & 255), 255];
      d.set(v, i * 4);
    }
    return d;
  };
  it.each([[900, 600, 'gradient', 9], [600, 900, 'noise', 25], [700, 700, 'alpha', 64], [901, 601, 'low', 100],
    [1200, 800, 'noise', 256], [1601, 900, 'gradient', 500], [1500, 1000, 'alpha', 1000], [1333, 777, 'noise', 2000]] as const)(
    '%ix%i %s in %i pieces is identical to the source', (W, H, kind, n) => {
      const src = paint(W, H, kind);
      const pz = generatePuzzle(n, W / H, 'classic', 3, freshRng());
      const { label, cover } = rasterize(pz, W, H);
      const missing = cover.filter((c) => c === 0).length, twice = cover.filter((c) => c > 1).length;
      expect({ missing, twice }).toEqual({ missing: 0, twice: 0 });
      expect(new Set(label).size).toBe(n);
      // Cut each piece out on its own, then lay them back together.
      const out = new Uint8ClampedArray(src.length);
      const byPiece: number[][] = Array.from({ length: n }, () => []);
      label.forEach((p, i) => byPiece[p].push(i));
      for (const px of byPiece) for (const i of px) for (let k = 0; k < 4; k++) out[i * 4 + k] = src[i * 4 + k];
      expect(compareImages(src, out, W, H)).toEqual({ mae: 0, max: 0, differing: 0, ssim: expect.closeTo(1, 12) });
    });
});

