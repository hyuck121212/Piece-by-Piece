/**
 * Ranking server for the daily challenges (Cloudflare Worker + D1).
 * Stores: day, level, nickname, time, moves and a hash of the player's random key. No pictures, no accounts, no addresses.
 */
const LEVELS = { easy: 24, normal: 60, hard: 120 }, DAY = 864e5, KST = 9 * 36e5;
const today = (now) => new Date(now + KST).toISOString().slice(0, 10);
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const sign = async (secret, s) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(s)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export const cleanName = (s) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('');
const rude = /시발|씨발|ㅅㅂ|병신|ㅂㅅ|개새|좆|보지|섹스|fuck|shit|cunt|nigg|nazi/i;
const isKey = (k) => typeof k === 'string' && /^[0-9a-f]{32}$/.test(k);

class Refused extends Error { constructor(status, why) { super(why); this.status = status; } }

async function start(env, b, now) {
  if (!LEVELS[b.level] || b.day !== today(now) || !isKey(b.key)) throw new Refused(400, 'bad request');
  const who = await sha(b.key), since = now - DAY;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM starts WHERE who = ? AND at > ?').bind(who, since).first('n');
  if (n >= 60) throw new Refused(429, 'too many starts');
  const nonce = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO starts (nonce, who, at) VALUES (?, ?, ?)').bind(nonce, who, now).run();
  const s = [b.day, b.level, now, nonce].join('.');
  return { ticket: `${s}.${await sign(env.SECRET, `${s}.${who}`)}` };
}

async function finish(env, b, now) {
  if (!isKey(b.key) || typeof b.ticket !== 'string' || b.ticket.length > 300) throw new Refused(400, 'bad request');
  const [day, level, at, nonce, mac] = b.ticket.split('.'), who = await sha(b.key);
  if (!mac || !same(mac, await sign(env.SECRET, `${[day, level, at, nonce].join('.')}.${who}`))) throw new Refused(403, 'bad ticket');
  const count = LEVELS[level], ms = Math.round(Number(b.ms)), moves = Math.round(Number(b.moves)), took = now - Number(at);
  // A puzzle begun before midnight may still be finished a little later.
  if (day !== today(now) && day !== today(now - DAY / 4)) throw new Refused(410, 'day is over');
  if (!(ms >= count * 600) || !(ms <= took + 3000) || !(moves >= count * 0.4) || moves > 1e6) throw new Refused(422, 'impossible result');
  const used = await env.DB.prepare('DELETE FROM starts WHERE nonce = ? AND who = ?').bind(nonce, who).run();
  if (!used.meta.changes) throw new Refused(409, 'ticket already used');
  let name = cleanName(b.name); if (!name || rude.test(name.replace(/\s/g, ''))) name = '이름 없는 조각';
  await env.DB.prepare(`INSERT INTO scores (day, level, who, name, ms, moves, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    ON CONFLICT (day, level, who) DO UPDATE SET name = ?4, at = CASE WHEN ?5 < ms OR (?5 = ms AND ?6 < moves) THEN ?7 ELSE at END,
    moves = CASE WHEN ?5 < ms THEN ?6 WHEN ?5 = ms THEN MIN(moves, ?6) ELSE moves END, ms = MIN(ms, ?5)`).bind(day, level, who, name, ms, moves, now).run();
  return place(env, day, level, who);
}

async function place(env, day, level, who) {
  const me = who ? await env.DB.prepare('SELECT ms, moves, at FROM scores WHERE day = ? AND level = ? AND who = ?').bind(day, level, who).first() : null;
  const players = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE day = ? AND level = ?').bind(day, level).first('n');
  const rank = me ? 1 + await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE day = ?1 AND level = ?2 AND (ms < ?3 OR (ms = ?3 AND (moves < ?4 OR (moves = ?4 AND at < ?5))))').bind(day, level, me.ms, me.moves, me.at).first('n') : 0;
  return { rank, players };
}

async function board(env, b) {
  if (!LEVELS[b.level] || !/^20\d\d-\d\d-\d\d$/.test(b.day)) throw new Refused(400, 'bad request');
  const who = isKey(b.key) ? await sha(b.key) : null;
  const { results } = await env.DB.prepare('SELECT name, ms, moves, who FROM scores WHERE day = ? AND level = ? ORDER BY ms, moves, at LIMIT 50').bind(b.day, b.level).all();
  return { list: results.map((r) => ({ name: r.name, ms: r.ms, moves: r.moves, me: r.who === who })), ...(await place(env, b.day, b.level, who)) };
}

async function forget(env, b) {
  if (!isKey(b.key)) throw new Refused(400, 'bad request');
  const who = await sha(b.key);
  await env.DB.batch([env.DB.prepare('DELETE FROM scores WHERE who = ?').bind(who), env.DB.prepare('DELETE FROM starts WHERE who = ?').bind(who)]);
  return { ok: true };
}

const ROUTES = { '/start': start, '/finish': finish, '/board': board, '/forget': forget };
export async function handle(req, env, now = Date.now()) {
  const origin = req.headers.get('origin') ?? '', allowed = (env.ORIGINS ?? '').split(',').map((s) => s.trim()).includes(origin);
  const head = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin', ...(allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400' } : {}) };
  const say = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: head });
  if (req.method === 'OPTIONS') return say(204, null);
  const run = ROUTES[new URL(req.url).pathname];
  if (!run || req.method !== 'POST') return say(404, { error: 'not found' });
  if (!allowed) return say(403, { error: 'origin' });
  try {
    const text = await req.text(); if (text.length > 2000) throw new Refused(413, 'too large');
    let b; try { b = JSON.parse(text); } catch { throw new Refused(400, 'bad request'); }
    if (!b || typeof b !== 'object') throw new Refused(400, 'bad request');
    return say(200, await run(env, b, now));
  } catch (e) { return e instanceof Refused ? say(e.status, { error: e.message }) : (console.error(e), say(500, { error: 'server' })); }
}
/** Once a day: results older than 60 days are deleted. */
export async function clean(env, now = Date.now()) {
  await env.DB.batch([env.DB.prepare('DELETE FROM scores WHERE at < ?').bind(now - 60 * DAY), env.DB.prepare('DELETE FROM starts WHERE at < ?').bind(now - 2 * DAY)]);
}
export default { fetch: (req, env) => handle(req, env), scheduled: (_, env) => clean(env) };
