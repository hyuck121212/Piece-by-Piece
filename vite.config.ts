import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** Writes sw.js with the exact list of built files. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline', apply: 'build', configResolved(c) { out = c.build.outDir; },
    closeBundle() {
      const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
      const files = walk(out).filter((f) => !/sw\.js$|\.txt$|og\.jpg$/.test(f)).sort(), hash = createHash('sha256');
      for (const f of files) hash.update(readFileSync(f));
      const url = (f: string) => './' + relative(out, f).replaceAll('\\', '/'), lazy = (f: string) => /art[\\/][a-z]+\.webp$|heic/.test(f);
      const core = ['./', ...files.filter((f) => !lazy(f) && !f.endsWith('index.html')).map(url)], extra = files.filter((f) => lazy(f) && f.endsWith('.webp')).map(url);
      writeFileSync(join(out, 'sw.js'), readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__CORE__', JSON.stringify(core)).replace('__EXTRA__', JSON.stringify(extra)));
    },
  };
}

/** The page may only talk to itself; a ranking server is added by name when one is configured. */
function csp(): Plugin {
  let rank = '';
  return { name: 'csp', configResolved(c) { rank = c.env.VITE_RANK_URL ? new URL(c.env.VITE_RANK_URL).origin : ''; }, transformIndexHtml: (h) => (rank ? h.replace("connect-src 'self'", `connect-src 'self' ${rank}`) : h) };
}

export default defineConfig({
  base: './',
  plugins: [react(), csp(), offline()],
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 60000 },
});
