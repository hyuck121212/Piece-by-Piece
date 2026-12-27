import { describe, expect, it } from 'vitest';
import { basePay, hintPay, PAY, reward } from '../../src/core/economy.ts';

describe('coins', () => {
  it('pays more for every larger puzzle, and hits the listed amounts', () => {
    for (let n = 5; n <= 2000; n++) expect(basePay(n)).toBeGreaterThanOrEqual(basePay(n - 1));
    for (const [n, c] of PAY) expect(basePay(n)).toBe(c);
    for (const n of [25, 64, 100, 256, 500, 1000]) expect(basePay(n) / n).toBeGreaterThan(basePay(9) / 9 - 0.01);
  });
  it('pays less with every further step of hints, never nothing', () => {
    for (const n of [9, 64, 500]) { let last = Infinity; for (let h = 0; h <= n; h++) { const p = hintPay(h, n); expect(p).toBeLessThanOrEqual(last); last = p; } expect(last).toBe(0.6); expect(hintPay(0, n)).toBe(1.5); expect(hintPay(1, n)).toBe(1.2); }
  });
  it('rotation and harder modes raise the total', () => {
    const p = { count: 64, rotation: 'none', mode: 'free', hints: 0 } as const, t = (o: object) => reward({ ...p, ...o }).total;
    expect(t({ rotation: 'quarter' })).toBeGreaterThan(t({})); expect(t({ rotation: 'free' })).toBeGreaterThan(t({ rotation: 'eighth' })); expect(t({ mode: 'challenge' })).toBeGreaterThan(t({})); expect(t({ hints: 30 })).toBeLessThan(t({ hints: 1 }));
    expect(reward(p, 50).total).toBe(t({}) + 50);
  });
});
