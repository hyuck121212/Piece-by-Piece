// Renders the app icons from the one logo drawing.
import { launch } from './chrome.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const CUT = 'V25.500C31 28.500 33.500 28.800 35.500 27A8.600 8.600 0 1 1 35.500 37C33.500 35.200 31 35.500 31 38.500V56';
export const mark = (b = '#24443c') => `<path fill="#f4ab2b" d="M14 8H31${CUT}H14a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Z"/><g transform="translate(4 -3) rotate(7 40 32)"><path fill="${b}" d="M33 56H50a6 6 0 0 0 6-6V14a6 6 0 0 0-6-6H33V24C33 25 34 25 34.600 24.500A11 11 0 1 1 34.600 39.500C34 39 33 39 33 40Z"/></g>`;
const BG = '#dce5df';
const tile = (r, k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${r}" fill="${BG}"/><g transform="translate(32 32) scale(${k}) translate(-34 -31)">${mark()}</g></svg>`;
const fg = (k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g transform="translate(32 32) scale(${k}) translate(-34 -31)">${mark()}</g></svg>`;
if (import.meta.main) {
await writeFile('public/icon.svg', tile(14, 0.86));
const b = await launch({ headless: true }), p = await b.newPage();
async function png(svg, size, file) {
  const url = await p.evaluate(async ([svg, s]) => { const i = new Image(); i.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${s}" height="${s}" `)); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = s; c.getContext('2d').drawImage(i, 0, 0, s, s); return c.toDataURL('image/png'); }, [svg, size]);
  await mkdir(file.replace(/[^/]+$/, ''), { recursive: true }); await writeFile(file, Buffer.from(url.split(',')[1], 'base64'));
}
const jobs = [[tile(14, 0.86), 192, 'public/icon-192.png'], [tile(14, 0.86), 512, 'public/icon-512.png'], [tile(0, 0.62), 512, 'public/icon-maskable.png'], [tile(0, 0.78), 180, 'public/icon-180.png'], [tile(14, 0.86), 1024, 'docs/media/icon.png']];
if (process.argv.includes('--android')) for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  const dir = `android/app/src/main/res/mipmap-${d}/`;
  jobs.push([tile(14, 0.86), s, dir + 'ic_launcher.png'], [tile(32, 0.7), s, dir + 'ic_launcher_round.png'], [fg(0.5), Math.round(s * 2.25), dir + 'ic_launcher_foreground.png']);
}
if (process.argv.includes('--ios')) {
  const dir = 'ios/App/App/Assets.xcassets/';
  jobs.push([tile(0, 0.78), 1024, dir + 'AppIcon.appiconset/AppIcon-512@2x.png'], ...['', '-1', '-2'].map((n) => [tile(0, 0.2), 1366, `${dir}Splash.imageset/splash-2732x2732${n}.png`]));
}
for (const j of jobs) await png(...j);
await b.close(); console.log(jobs.length, 'icons');
}
