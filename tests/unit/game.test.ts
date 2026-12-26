import { describe, expect, it } from 'vitest';
import { angleDiff, Game, randomTurn, type RotationMode } from '../../src/core/game.ts';
import { generatePuzzle } from '../../src/core/puzzle.ts';
import { freshRng, shuffle, textRng } from '../../src/core/rng.ts';

const make = (n: number, aspect = 1.5) => new Game(generatePuzzle(n, aspect, 'classic', 2, freshRng()));
const opt = (g: Game, boardSnap = false) => ({ tol: g.pz.cell * 0.15, angTol: 6, boardSnap });

/** Puts group a next to group b as if they were joined, off by (dx,dy). */
function align(g: Game, a: number, b: number, dx = 0, dy = 0, dr = 0) {
  const A = g.group(a), B = g.group(b);
  A.r = (B.r + dr + 360) % 360;
  const p = g.pz.pieces[a];
  const [wx, wy] = g.map(B, p.cx, p.cy);
  g.place(A, p.cx, p.cy, wx + dx, wy + dy);
}
const neighbours = (g: Game) => g.pz.edges.filter((e) => e.b >= 0);

describe('joining', () => {
  it('never joins pieces that are not neighbours, wherever they lie', () => {
    const g = make(25); const adj = new Set(neighbours(g).map((e) => `${Math.min(e.a, e.b)}-${Math.max(e.a, e.b)}`));
    for (let a = 0; a < 25; a++) for (let b = 0; b < 25; b++) {
      if (a === b || adj.has(`${Math.min(a, b)}-${Math.max(a, b)}`)) continue;
      const t = new Game(g.pz); t.scatter(freshRng(), 1.6, 'none');
      // exactly on top of, and exactly in the right relative place to, a non-neighbour
      const A = t.group(a), B = t.group(b);
      align(t, a, b);
      for (const o of t.groups.values()) if (o !== A && o !== B) o.x += 1e5;
      expect(t.settle(A, opt(t)).joined).toEqual([]);
      t.place(A, t.pz.pieces[a].cx, t.pz.pieces[a].cy, ...t.map(B, t.pz.pieces[b].cx, t.pz.pieces[b].cy));
      expect(t.settle(A, opt(t)).joined).toEqual([]);
    }
  });
  it('needs the right place and the right angle', () => {
    const g = make(9); g.scatter(freshRng(), 1.6, 'quarter');
    const e = neighbours(g)[0], c = g.pz.cell;
    for (const o of g.groups.values()) if (o.pieces[0] !== e.a && o.pieces[0] !== e.b) o.x += 1e5;
    align(g, e.a, e.b, c * 0.3, 0); expect(g.settle(g.group(e.a), opt(g)).joined).toEqual([]);
    for (const dr of [90, 180, 270, 45, 8]) { align(g, e.a, e.b, 0, 0, dr); expect(g.settle(g.group(e.a), opt(g)).joined).toEqual([]); }
    // 0.05·√2 + the shift a 4° turn gives the cut line (< 0.06) stays inside 0.15 whichever way they add up
    const near = g.state();
    for (const r of [0, 90, 180, 270]) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      g.load(near); g.group(e.b).r = r; align(g, e.a, e.b, sx * c * 0.05, sy * c * 0.05, 4);
      const res = g.settle(g.group(e.a), opt(g));
      expect(res.joined.length).toBe(1);
      expect(g.groups.size).toBe(8);
      // the second attempt has nothing left to join
      expect(g.settle(res.group, opt(g)).joined).toEqual([]);
    }
  });
  it('joined pieces share one exact transform, also after 5000 moves and turns', () => {
    const g = make(9); const e = neighbours(g)[0];
    for (const o of g.groups.values()) if (o.pieces[0] !== e.a && o.pieces[0] !== e.b) o.x += 1e5;
    align(g, e.a, e.b, 3, 2);
    const G = g.settle(g.group(e.a), opt(g)).group;
    const before = g.map(G, ...g.pivot(G));
    for (let i = 0; i < 5000; i++) { g.moveBy(G, 7.3, -2.1); g.rotate(G, 45); g.moveBy(G, -7.3, 2.1); }
    expect(g.group(e.a)).toBe(g.group(e.b));
    const after = g.map(G, ...g.pivot(G));
    expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(1e-6);
  });
  it('locks onto the board only with board snapping, and locked pieces stay', () => {
    const g = make(9); const A = g.group(4); g.scatter(freshRng(), 1.6, 'none'); A.x = 5; A.y = -4; A.r = 0;
    expect(g.settle(A, opt(g)).locked).toBe(false);
    expect(g.settle(A, opt(g, true)).locked).toBe(true);
    g.moveBy(A, 50, 50); g.rotate(A, 90);
    expect([A.x, A.y, A.r]).toEqual([0, 0, 0]);
  });
});

function solve(n: number, mode: RotationMode, board: boolean) {
  const r = freshRng(); const g = make(n, 1.4); g.scatter(r, 1.6, mode);
  let joins = 0;
  for (const e of shuffle(neighbours(g), r)) {
    if (g.group(e.a) === g.group(e.b)) continue;
    expect(g.groups.size).toBeGreaterThan(1);
    const t = g.pz.cell * 0.09, a = g.group(e.a).locked ? e.b : e.a, b = a === e.a ? e.a === a ? e.b : e.a : e.a;
    align(g, a, b, (r() * 2 - 1) * t, (r() * 2 - 1) * t, mode === 'free' ? (r() * 2 - 1) * 3 : 0);
    const res = g.settle(g.group(a), opt(g, board));
    joins += res.moved.length;
    if (res.complete) break;
  }
  return { g, joins };
}

describe('whole puzzles', () => {
  it.each([[4, 'none'], [9, 'quarter'], [25, 'eighth'], [64, 'free'], [97, 'quarter'], [100, 'none'], [256, 'free'], [500, 'quarter'], [1000, 'eighth'], [2000, 'none']] as const)(
    '%i pieces, rotation %s: joining every neighbour completes the picture', (n, mode) => {
      const { g } = solve(n, mode, false);
      expect(g.groups.size).toBe(1);
      expect(g.progress()).toBe(1);
      g.pz.edges.forEach((e, i) => { if (e.b >= 0) expect(g.closed(i)).toBe(true); });
    });
  it('board snapping completes as well', () => { expect(solve(64, 'none', true).g.groups.size).toBe(1); });
});

describe('state', () => {
  it('undo and redo restore the exact board', () => {
    const g = make(25); const r = freshRng(); g.scatter(r, 1.6, 'quarter');
    const s0 = JSON.stringify(g.state());
    const e = neighbours(g)[3];
    g.mark(); align(g, e.a, e.b, 1, 1); g.settle(g.group(e.a), opt(g));
    const s1 = JSON.stringify(g.state());
    g.undo(); expect(JSON.stringify(g.state())).toBe(s0);
    g.redo(); expect(JSON.stringify(g.state())).toBe(s1);
    expect(g.canRedo).toBe(false);
  });
  it('save → JSON → load is lossless', () => {
    const { g } = solve(64, 'free', false); const h = make(64); h.scatter(freshRng(), 1, 'free');
    for (let i = 0; i < 10; i++) h.toTray(i);
    const t = new Game(h.pz); t.load(JSON.parse(JSON.stringify(h.state())));
    expect(t.state()).toEqual(h.state());
    expect(g.state().groups.length).toBe(1);
  });
  it('rejects damaged saves', () => {
    const g = make(9); const s = () => g.state();
    const bad = [() => { const x = s(); x.groups.pop(); return x; }, () => { const x = s(); x.groups[0].pieces = [99]; return x; },
      () => { const x = s(); x.groups[0].pieces = [1]; return x; }, () => { const x = s(); x.groups[0].x = NaN; return x; }, () => { const x = s(); x.tray = [3]; return x; }];
    for (const b of bad) expect(() => new Game(g.pz).load(b())).toThrow();
  });
  it('tray pieces cannot join until they are taken out', () => {
    const g = make(9); const e = neighbours(g)[0]; align(g, e.a, e.b); g.toTray(e.a);
    expect(g.settle(g.group(e.b), opt(g)).joined.length).toBeGreaterThanOrEqual(0);
    expect(g.group(e.a).pieces).toEqual([e.a]);
    g.fromTray(e.a); expect(g.tray).toEqual([]);
  });
});

describe('scatter', () => {
  it('leaves the board free, does not stack pieces, and differs every time', () => {
    const seen = new Set<string>();
    for (const n of [9, 100, 1000]) for (const view of [0.5, 1.8]) {
      const g = make(n); g.scatter(freshRng(), view, 'quarter');
      const c = [...g.groups.values()].map((k) => g.map(k, g.pz.pieces[k.pieces[0]].cx, g.pz.pieces[k.pieces[0]].cy));
      for (const [x, y] of c) expect(x < 0 || y < 0 || x > g.pz.w || y > g.pz.h).toBe(true);
      let near = Infinity;
      for (let i = 0; i < c.length; i++) for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]));
      expect(near).toBeGreaterThan(g.pz.cell);
      seen.add(c.join());
    }
    expect(seen.size).toBe(6);
  });
  it('turns follow the chosen mode', () => {
    const r = textRng('x'); const q = new Set<number>(), h = new Set<number>();
    for (let i = 0; i < 400; i++) { q.add(randomTurn('quarter', r)); h.add(randomTurn('eighth', r)); expect(randomTurn('none', r)).toBe(0); }
    expect([...q].sort((a, b) => a - b)).toEqual([0, 90, 180, 270]); expect(h.size).toBe(8);
    expect(angleDiff(350, 10)).toBe(-20);
  });
});
