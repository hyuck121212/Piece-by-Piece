import { describe, expect, it } from 'vitest';
import { planRows } from '../../src/core/puzzle.ts';

describe('layout', () => {
  it('delivers every count from 4 to 2000 exactly, with well-proportioned pieces', () => {
    const bad: string[] = [];
    for (const aspect of [1.5, 0.75, 1, 1.78]) for (let n = 4; n <= 2000; n++) {
      const rows = planRows(n, aspect);
      const ratios = rows.map((k) => (aspect * n) / (k * k));
      if (rows.reduce((a, b) => a + b, 0) !== n || Math.max(...rows) - Math.min(...rows) > 1
        || (n >= 12 && ratios.some((q) => q <= 0.5 || q >= 2))) bad.push(`${n} @ ${aspect}`);
    }
    expect(bad).toEqual([]);
  });
});

