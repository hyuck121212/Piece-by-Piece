import type { Finished } from '../storage/db.ts';

export interface Achievement { id: string; got: boolean; have: number; need: number; /** Shown as ??? until earned. */ secret?: boolean }
export const isDailyChain = (days: Set<string>, today: string): number => {
  let n = 0;
  for (let t = Date.parse(`${today}T00:00:00Z`); ; t -= 864e5) {
    if (days.has(new Date(t).toISOString().slice(0, 10))) n++;
    else if (n > 0 || t < Date.parse(`${today}T00:00:00Z`)) return n; // today may still be open
  }
};
export const longestChain = (days: Set<string>) => {
  let best = 0;
  for (const d of days) {
    const t = Date.parse(`${d}T00:00:00Z`), at = (k: number) => new Date(t + k * 864e5).toISOString().slice(0, 10);
    if (days.has(at(-1))) continue;
    let n = 1; while (days.has(at(n))) n++;
    best = Math.max(best, n);
  }
  return best;
};

/** Derived from the finished puzzles alone, so records cannot get out of step. */
export function achievements(f: Finished[]): Achievement[] {
  const most = Math.max(0, ...f.map((x) => x.count)), days = new Set(f.flatMap((x) => (x.daily ? [x.daily] : [])));
  const hour = (x: Finished) => new Date(x.at).getHours(), n = (t: (x: Finished) => boolean) => f.filter(t).length;
  const list: [string, number, number, boolean?][] = [
    ['first', f.length, 1], ['five', f.length, 5], ['many', f.length, 25], ['own', f.filter((x) => !x.pictureId.startsWith('art:')).length, 1],
    ['turn', f.filter((x) => x.rotation !== 'none').length, 1], ['quick', f.filter((x) => x.count === 25 && x.stats.ms <= 180000).length, 1],
    ['pure', f.filter((x) => x.count >= 64 && !x.stats.hints).length, 1], ['free', f.filter((x) => x.count >= 64 && x.rotation === 'free').length, 1],
    ['daily', days.size, 1], ['week', longestChain(days), 7], ['museum', new Set(f.filter((x) => x.pictureId.startsWith('art:')).map((x) => x.pictureId)).size, 6],
    ['100', most, 100], ['256', most, 256], ['500', most, 500], ['1000', most, 1000], ['hours', Math.floor(f.reduce((s, x) => s + x.stats.ms, 0) / 36e5), 10],
    ['podium', new Set(f.flatMap((x) => (x.level && x.daily ? [`${x.daily}/${x.level}`] : []))).size, 10], ['trio', Math.max(0, ...[...days].map((d) => new Set(f.filter((x) => x.daily === d && x.level).map((x) => x.level)).size)), 3],
    ['moon', n((x) => hour(x) < 4), 1, true], ['seven', n((x) => x.count === 77 || x.count === 777), 1, true], ['neat', n((x) => x.count >= 25 && x.stats.moves <= x.count), 1, true], ['blink', n((x) => x.count >= 9 && x.stats.ms < 20000), 1, true],
  ];
  return list.map(([id, have, need, secret]) => ({ id, have: Math.min(have, need), need, got: have >= need, secret }));
}
export const LEVELS = [9, 25, 64, 100, 256, 500] as const;
export function best(f: Finished[], count: number, rotated: boolean): Finished | undefined {
  return f.filter((x) => x.count === count && (x.rotation !== 'none') === rotated).sort((a, b) => a.stats.ms - b.stats.ms)[0];
}
