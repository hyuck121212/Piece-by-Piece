import { describe, expect, it } from 'vitest';
import { CHALLENGE_ART, CHALLENGES, challengeArt, challengeDay, cleanName, merge, packSlip, unpackSlip, untilNext } from '../../src/core/challenge.ts';
// @ts-expect-error plain JavaScript
import { clean, handle } from '../../server/worker.js';
// @ts-expect-error plain JavaScript
import { memoryDb } from '../../server/local.mjs';

const T0 = Date.parse('2026-12-28T03:00:00Z'), day = '2026-12-28', O = 'https://hyuck121212.github.io', K = (n: number) => n.toString(16).padStart(32, '0');
describe('daily challenge', () => {
  it('three different pictures each day, and all of them get their turn', () => {
    const seen = CHALLENGES.map(() => new Set<string>());
    for (let i = 0; i < 40; i++) { const d = new Date(T0 + i * 864e5).toISOString().slice(0, 10), a = CHALLENGES.map((c) => challengeArt(d, c.id)); expect(new Set(a).size).toBe(3); a.forEach((x, k) => seen[k].add(x)); }
    for (const s of seen) expect(s.size).toBe(CHALLENGE_ART.length);
  });
  it('changes at midnight in Korea', () => { expect(challengeDay(Date.parse('2026-12-28T14:59:59Z'))).toBe('2026-12-28'); expect(challengeDay(Date.parse('2026-12-28T15:00:00Z'))).toBe('2026-12-29'); expect(untilNext(Date.parse('2026-12-28T14:59:59Z'))).toBe(1000); });
  it('a link carries the ranking; forged entries are dropped', () => {
    const list = [{ id: 'aaaaaaaa', name: '수달 😀', ms: 90000, moves: 30 }, { id: 'bbbbbbbb', name: '고양이', ms: 60000, moves: 24 }];
    expect(unpackSlip(packSlip({ day, level: 'easy', list }))!.list.map((e) => e.name)).toEqual(['고양이', '수달 😀']);
    expect(unpackSlip(packSlip({ day, level: 'easy', list: [{ ...list[0], ms: 5 }, { ...list[0], id: '<b>' }] }))!.list).toEqual([]);
    for (const bad of ['', '%%%', 'bnVsbA', packSlip({ day: '2026-02-31', level: 'easy', list }), packSlip({ day, level: 'x' as 'easy', list })]) expect(unpackSlip(bad)).toBeNull();
    expect(merge(list, [{ ...list[0], ms: 50000 }]).map((e) => [e.id[0], e.ms])).toEqual([['a', 50000], ['b', 60000]]);
    expect(cleanName('  a\u202E<b>  c ')).toBe('ab c');
  });
});
describe('ranking server', () => {
  const make = () => { const env = { DB: memoryDb(), SECRET: 's', ORIGINS: O }; const call = async (path: string, body: unknown, at: number, origin = O) => { const r = await handle(new Request('https://x' + path, { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), env, at); return { status: r.status, ...(await r.json()) }; }; return { env, call }; };
  const play = async (call: ReturnType<typeof make>['call'], n: number, ms: number, moves = 30, name = `p${n}`) => { const { ticket } = await call('/start', { day, level: 'easy', key: K(n) }, T0); return { ticket, res: await call('/finish', { ticket, key: K(n), name, ms, moves }, T0 + ms + 500) }; };
  it('ranks by time, keeps the best, never shows keys', async () => {
    const { call } = make(); await play(call, 1, 90000); await play(call, 2, 60000); expect((await play(call, 3, 75000)).res).toMatchObject({ rank: 2, players: 3 });
    await play(call, 1, 50000); await play(call, 2, 99000);
    const b = await call('/board', { day, level: 'easy', key: K(2) }, T0);
    expect(b.list.map((e: { name: string; ms: number; me: boolean }) => [e.name, e.ms, e.me])).toEqual([['p1', 50000, false], ['p2', 60000, true], ['p3', 75000, false]]); expect(b).toMatchObject({ rank: 2, players: 3 }); expect(JSON.stringify(b)).not.toMatch(/who|[0-9a-f]{32}/);
  });
  it('refuses made-up results', async () => {
    const { call } = make(), a = await play(call, 1, 60000); expect((await call('/finish', { ticket: a.ticket, key: K(1), name: 'x', ms: 20000, moves: 30 }, T0 + 61000)).status).toBe(409);
    const { ticket } = await call('/start', { day, level: 'hard', key: K(1) }, T0), fin = (o: object, at = T0 + 200000) => call('/finish', { ticket, key: K(1), name: 'x', ms: 100000, moves: 100, ...o }, at);
    expect((await fin({ ms: 5000 })).status).toBe(422); expect((await fin({ ms: 199000 }, T0 + 100000)).status).toBe(422); expect((await fin({ moves: 3 })).status).toBe(422); expect((await fin({ ms: 'x' })).status).toBe(422);
    expect((await fin({ key: K(2) })).status).toBe(403); expect((await fin({ ticket: ticket.replace('hard', 'easy') })).status).toBe(403); expect((await fin({}, T0 + 2 * 864e5)).status).toBe(410);
    expect((await call('/start', { day: '2026-12-27', level: 'easy', key: K(1) }, T0)).status).toBe(400); expect((await call('/start', { day, level: 'easy', key: K(1) }, T0, 'https://evil.example')).status).toBe(403); expect((await fin({})).status).toBe(200);
  });
  it('hides rude names, limits starts, forgets on request and after 60 days', async () => {
    const { call, env } = make(); await play(call, 1, 60000, 30, 'f u c k'); await play(call, 2, 61000, 30, '\u202E'); const names = async (at = T0) => (await call('/board', { day, level: 'easy' }, at)).list.map((e: { name: string }) => e.name);
    expect(await names()).toEqual(['이름 없는 조각', '이름 없는 조각']); await call('/forget', { key: K(1) }, T0); expect(await names()).toHaveLength(1); await clean(env, T0 + 61 * 864e5); expect(await names()).toEqual([]);
    let last = 200; for (let i = 0; i < 61; i++) last = (await call('/start', { day, level: 'easy', key: K(9) }, T0)).status; expect(last).toBe(429);
  });
});
