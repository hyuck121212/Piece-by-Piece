// The ranking server on this computer, with a throw-away SQLite database. For development and tests.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle } from './worker.js';

/** The part of the D1 interface that the worker uses. */
export function memoryDb() {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const prepare = (sql) => { let args = []; const st = db.prepare(sql), o = { bind: (...a) => { args = a; return o; }, first: async (c) => { const r = st.get(...args); return r === undefined ? null : c ? r[c] : r; }, all: async () => ({ results: st.all(...args) }), run: async () => ({ meta: { changes: Number(st.run(...args).changes) } }) }; return o; };
  return { prepare, batch: (l) => Promise.all(l.map((s) => s.run())) };
}
export function serve(port, origins) {
  const env = { DB: memoryDb(), SECRET: crypto.randomUUID(), ORIGINS: origins };
  return new Promise((ok) => { const s = createServer(async (q, r) => { const chunks = []; for await (const c of q) chunks.push(c); const res = await handle(new Request(`http://x${q.url}`, { method: q.method, headers: q.headers, body: q.method === 'POST' ? Buffer.concat(chunks) : undefined }), env); r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(await res.text()); }).listen(port, '127.0.0.1', () => ok(s)); });
}
if (import.meta.main) { await serve(+(process.argv[2] ?? 8787), process.argv[3] ?? 'http://localhost:4173,http://localhost:5199'); console.log('ranking server on', process.argv[2] ?? 8787); }
