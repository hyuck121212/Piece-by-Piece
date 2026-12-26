// Collects the licences of everything that ships inside the game into public/licenses.txt.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
let o = 'Piece by Piece - third-party notices\n\nPaintings: The Metropolitan Museum of Art, Open Access (CC0 1.0). See docs/CREDITS.md in the repository.\n';
for (const d of ['react', 'react-dom', 'scheduler', 'earcut', 'idb', 'heic-to', '@capacitor/core', '@capacitor/app', '@capacitor/share', '@capacitor/filesystem']) {
  const dir = `node_modules/${d}/`; if (!existsSync(dir)) continue;
  const p = JSON.parse(readFileSync(dir + 'package.json')), f = readdirSync(dir).find((x) => /^licen[cs]e/i.test(x));
  o += `\n${'='.repeat(72)}\n${p.name} ${p.version} - ${p.license}\n${typeof p.repository === 'string' ? p.repository : p.repository?.url ?? ''}\n\n${f ? readFileSync(dir + f, 'utf8').trim() : '(licence text: see repository)'}\n`;
}
o += `\n${'='.repeat(72)}\nheic-to contains libheif and libde265 (LGPL-3.0), loaded as a separate file only when a HEIC picture is opened.\nThe unmodified sources are at the repositories of heic-to and https://github.com/strukturag/libheif\n`;
for (const f of ['OFL-Jua.txt', 'OFL-Pretendard.txt']) o += `\n${'='.repeat(72)}\nFont ${f.slice(4, -4)} (subset)\n\n${readFileSync('public/fonts/' + f, 'utf8').trim()}\n`;
writeFileSync('public/licenses.txt', o); console.log(o.length, 'characters');
