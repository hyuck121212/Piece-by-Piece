export interface ImageDiff { mae: number; max: number; differing: number; ssim: number }

/** Compares two RGBA buffers of the same size. SSIM uses 8×8 luma windows. */
export function compareImages(a: ArrayLike<number>, b: ArrayLike<number>, W: number, H: number): ImageDiff {
  if (a.length !== b.length || a.length !== W * H * 4) throw new Error('image sizes differ');
  let sum = 0, max = 0, differing = 0;
  for (let i = 0; i < a.length; i += 4) {
    let any = 0;
    for (let k = 0; k < 4; k++) { const d = Math.abs(a[i + k] - b[i + k]); sum += d; if (d > any) any = d; }
    if (any) differing++;
    if (any > max) max = any;
  }
  const Y = (p: ArrayLike<number>, i: number) => 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
  const C1 = 6.5025, C2 = 58.5225;
  let total = 0, windows = 0;
  for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) {
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let j = y; j < Math.min(H, y + 8); j++) for (let i = x; i < Math.min(W, x + 8); i++) {
      const p = (j * W + i) * 4, va = Y(a, p), vb = Y(b, p);
      n++; sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb;
    }
    const ma = sa / n, mb = sb / n;
    const A = saa / n - ma * ma, B = sbb / n - mb * mb, AB = sab / n - ma * mb;
    total += ((2 * ma * mb + C1) * (2 * AB + C2)) / ((ma * ma + mb * mb + C1) * (A + B + C2));
    windows++;
  }
  return { mae: sum / a.length, max, differing, ssim: total / windows };
}
