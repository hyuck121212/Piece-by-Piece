import type { RotationMode } from './game.ts';

/** Coins for a finished puzzle. The base grows with the piece count, then rotation, few hints and the mode multiply it. */
export interface Reward { base: number; rotation: number; hints: number; mode: number; first: number; total: number }
export interface Played { count: number; rotation: RotationMode; mode: 'free' | 'challenge' | 'timed'; hints: number }

/** [pieces, coins]: longer puzzles pay more per piece, because the last hundred take the longest. */
export const PAY: readonly [number, number][] = [[4, 4], [9, 10], [25, 32], [64, 95], [100, 165], [256, 480], [500, 1050], [1000, 2400], [2000, 5400]];
export function basePay(count: number): number {
  const n = Math.min(2000, Math.max(4, count));
  for (let i = 1; i < PAY.length; i++) {
    const [a, x] = PAY[i - 1], [b, y] = PAY[i];
    if (n <= b) return Math.round(Math.exp(Math.log(x) + (Math.log(y / x) * Math.log(n / a)) / Math.log(b / a)));
  }
  return PAY[PAY.length - 1][1];
}
export const ROTATION_PAY: Record<RotationMode, number> = { none: 1, quarter: 1.25, eighth: 1.4, free: 1.6 };
/** None: +50 %, a few: +20 %, some: nothing, many: less, but never below 60 %. */
export function hintPay(hints: number, count: number): number {
  if (hints <= 0) return 1.5;
  if (hints <= Math.max(1, Math.round(count * 0.03))) return 1.2;
  if (hints <= Math.max(3, Math.round(count * 0.1))) return 1;
  return hints <= Math.max(6, Math.round(count * 0.25)) ? 0.8 : 0.6;
}
export function reward(p: Played, first = 0): Reward {
  const base = basePay(p.count), rotation = ROTATION_PAY[p.rotation], hints = hintPay(p.hints, p.count), mode = p.mode === 'challenge' ? 1.25 : p.mode === 'timed' ? 1.15 : 1;
  return { base, rotation, hints, mode, first, total: Math.round(base * rotation * hints * mode) + first };
}
