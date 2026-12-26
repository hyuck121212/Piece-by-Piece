import { describe, expect, it } from 'vitest';
import { generatePuzzle, type Puzzle } from '../../src/core/puzzle.ts';
import { freshRng, textRng } from '../../src/core/rng.ts';

describe('randomness', () => {
  const sig = (p: Puzzle) => p.edges.map((e) => Array.from(e.pts).join()).join('|');
  const dirs = (p: Puzzle) => p.edges.filter((e) => e.b >= 0).map((e) => {
    const [x0, y0] = e.pts, m = e.pts.length >> 2, dx = e.pts[e.pts.length - 2] - x0, dy = e.pts[e.pts.length - 1] - y0;
    return Math.sign(dx * (e.pts[m * 2 + 1] - y0) - dy * (e.pts[m * 2] - x0));
  });
  it('200 new games from the same settings are all cut differently', () => {
    const seen = new Set<string>(), dirSeen = new Set<string>();
    for (let i = 0; i < 200; i++) { const p = generatePuzzle(64, 1.5, 'classic', 2, freshRng()); seen.add(sig(p)); dirSeen.add(dirs(p).join()); }
    expect(seen.size).toBe(200);
    expect(dirSeen.size).toBe(200);
  });
  it('the daily puzzle is the same for everyone', () => {
    const g = () => sig(generatePuzzle(64, 1.5, 'classic', 2, textRng('2026-12-27')));
    expect(g()).toBe(g());
  });
});
