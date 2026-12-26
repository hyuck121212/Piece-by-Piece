// Draws the two original pictures of the game as SVG and rasterises them with Chrome.
import { launch } from './chrome.mjs';
import { writeFile } from 'node:fs/promises';
let s = 7; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647), R = (a, b) => a + (b - a) * r();
const pick = (l) => l[Math.floor(r() * l.length)];
const ridge = (y, amp, step, W, H, col, extra = '') => { let d = `M0 ${H} L0 ${y}`, a = R(0, 9), b = R(0, 9); for (let x = 0; x <= W; x += step) d += ` L${x} ${(y + Math.sin(x / 210 + a) * amp + Math.sin(x / 83 + b) * amp * 0.45 + R(-1, 1) * amp * 0.06).toFixed(1)}`; return `<path d="${d} L${W} ${H}Z" fill="${col}" ${extra}/>`; };
function balloons() {
  const W = 2000, H = 2000; let o = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f4a78"/><stop offset=".34" stop-color="#8b86b4"/><stop offset=".55" stop-color="#f3a98c"/><stop offset=".7" stop-color="#ffd9a0"/></linearGradient><radialGradient id="sun"><stop offset="0" stop-color="#fff6d8"/><stop offset=".25" stop-color="#ffe5a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffc98a" stop-opacity="0"/></radialGradient><radialGradient id="sh" cx=".34" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1b1433" stop-opacity=".45"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  for (let i = 0; i < 90; i++) o += `<circle cx="${R(0, W)}" cy="${R(0, 520)}" r="${R(1, 3.4)}" fill="#fff" opacity="${R(0.2, 0.8)}"/>`;
  o += `<circle cx="1320" cy="1180" r="620" fill="url(#sun)"/><circle cx="1320" cy="1180" r="92" fill="#fff4cf"/>`;
  for (let i = 0; i < 26; i++) { const x = R(-100, W), y = R(220, 1080), w = R(160, 520), c = pick(['#ffd8c4', '#f7b7a3', '#c9a7c4', '#ffe9cf']); for (let k = 0; k < 6; k++) o += `<ellipse cx="${x + R(0, w)}" cy="${y + R(-9, 9)}" rx="${R(60, 170)}" ry="${R(7, 20)}" fill="${c}" opacity="${R(0.18, 0.42)}"/>`; }
  [['#b79bb8', 1120, 52], ['#94809f', 1200, 46], ['#6d6f92', 1290, 50], ['#4f6684', 1390, 44]].forEach(([c, y, a]) => { o += ridge(y, a, 18, W, H, c); });
  o += `<path d="M0 1560 C500 1490 700 1640 1040 1560 S1640 1500 2000 1580 V2000 H0Z" fill="#3f6b69"/><path d="M880 1545 C1010 1600 830 1660 1000 1720 S1330 1800 1190 2000 H1560 C1600 1820 1180 1730 1110 1668 S1060 1590 940 1545Z" fill="#ffd3a2" opacity=".9"/>`;
  const fields = ['#5c8a63', '#86a65d', '#c4b45b', '#d98f55', '#4b7a62', '#a7b867', '#b56a5b', '#e3c56f'];
  for (let y = 1600; y < 1990; y += 52) for (let x = -60; x < W; x += R(120, 210)) { const cx = x + 80; if (cx > 820 + (y - 1600) * 0.7 && cx < 1180 + (y - 1600) * 1.1) continue; const w = R(110, 200), c = pick(fields); o += `<g transform="translate(${x} ${y}) skewX(-22)"><rect width="${w}" height="50" rx="7" fill="${c}"/>`; for (let k = 8; k < w; k += 13) o += `<path d="M${k} 3V47" stroke="#1d3b38" stroke-opacity=".2" stroke-width="3"/>`; o += '</g>'; }
  for (let i = 0; i < 130; i++) { const x = R(0, W), y = R(1590, 1995), h = R(26, 60) * (y / 1750); if (x > 860 && x < 1540) continue; o += `<path d="M${x} ${y}l${-h * 0.32} 0 ${h * 0.32} ${-h} ${h * 0.32} ${h}z" fill="${pick(['#1f4a48', '#2b5d50', '#173b40', '#356b55'])}"/>`; }
  for (let i = 0; i < 22; i++) { const x = R(40, 800) + (r() < 0.5 ? 0 : 1130), y = R(1640, 1930), k = R(0.8, 1.5); o += `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-17" y="-20" width="34" height="22" fill="#fff1dc"/><path d="M-22 -20L0 -42L22 -20Z" fill="${pick(['#c5533f', '#8a3f4a', '#e0813f'])}"/><rect x="-5" y="-12" width="9" height="14" fill="#5b4038"/><rect x="7" y="-14" width="6" height="7" fill="#ffd772"/></g>`; }
  const pal = [['#d8483a', '#fff0d2', '#f0a63a'], ['#205e78', '#f6d9a8', '#4fa3a5'], ['#f2b134', '#7c2f50', '#fff4dc'], ['#5a3d7a', '#f08a6c', '#ffe3b0'], ['#2f7d66', '#f8e9c6', '#e2603f'], ['#c43d62', '#ffd2b5', '#5b2a55'], ['#ee7a34', '#fdf0cd', '#34677d']];
  const spots = [[520, 560, 1.7], [1390, 420, 1.25], [1690, 860, 1.05], [960, 900, 0.95], [220, 1040, 0.85], [1130, 200, 0.6], [1840, 300, 0.62], [720, 1190, 0.55], [1500, 1150, 0.5], [170, 330, 0.6], [1010, 520, 0.42], [1250, 780, 0.4]];
  spots.forEach(([x, y, k], i) => {
    const [a, b, c] = pal[i % pal.length], n = 9; let g = '';
    const env = 'M0 -190 C120 -190 178 -100 172 -14 C166 70 78 130 46 196 L-46 196 C-78 130 -166 70 -172 -14 C-178 -100 -120 -190 0 -190Z';
    for (let q = 0; q < n; q++) { const u = -1 + (2 * q) / n, v = -1 + (2 * (q + 1)) / n, f = (t) => Math.sin((t * Math.PI) / 2); g += `<path d="M0 -190 C${f(u) * 125} -188 ${f(u) * 178} -100 ${f(u) * 172} -14 C${f(u) * 166} 70 ${f(u) * 78} 130 ${f(u) * 46} 196 L${f(v) * 46} 196 C${f(v) * 78} 130 ${f(v) * 166} 70 ${f(v) * 172} -14 C${f(v) * 178} -100 ${f(v) * 125} -188 0 -190Z" fill="${q % 2 ? a : b}"/>`; }
    if (i % 3 === 0) for (let q = -4; q < 5; q++) g += `<path d="M${q * 40 - 20} -40 L${q * 40} -78 L${q * 40 + 20} -40 L${q * 40} -2Z" fill="${c}"/>`;
    else if (i % 3 === 1) g += `<path d="M-180 -52 Q0 -8 180 -52 V6 Q0 52 -180 6Z" fill="${c}"/>`; else for (let q = -3; q < 4; q++) g += `<circle cx="${q * 48}" cy="${-24 - Math.abs(q) * 5}" r="17" fill="${c}"/>`;
    o += `<g transform="translate(${x} ${y}) scale(${k}) rotate(${R(-4, 4)})"><clipPath id="c${i}"><path d="${env}"/></clipPath><g clip-path="url(#c${i})">${g}<path d="${env}" fill="url(#sh)"/></g><path d="M-44 196L-24 252M44 196L24 252M-16 198L-10 252M16 198L10 252" stroke="#3a2b2b" stroke-width="3"/><rect x="-28" y="250" width="56" height="42" rx="7" fill="#8a5a35"/><path d="M-28 262H28M-28 274H28" stroke="#5e3a22" stroke-width="3"/><circle cx="-9" cy="244" r="8" fill="#2d2030"/><circle cx="10" cy="243" r="8" fill="#7a3b2e"/></g>`;
  });
  for (let i = 0; i < 16; i++) { const x = R(600, 1500), y = R(620, 1080), k = R(9, 20); o += `<path d="M${x - k} ${y - k * 0.4}Q${x - k * 0.4} ${y - k * 0.7} ${x} ${y}Q${x + k * 0.4} ${y - k * 0.7} ${x + k} ${y - k * 0.4}" fill="none" stroke="#3a3554" stroke-width="3.4" stroke-linecap="round"/>`; }
  return [W, H, o];
}
function harbour() {
  const W = 2048, H = 1366, base = 900; let o = `<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e1b3c"/><stop offset=".6" stop-color="#28406f"/><stop offset="1" stop-color="#5a6a99"/></linearGradient><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a4674"/><stop offset="1" stop-color="#0c1c3a"/></linearGradient><radialGradient id="gl"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb65c" stop-opacity="0"/></radialGradient><radialGradient id="mg"><stop offset="0" stop-color="#fdf3cf" stop-opacity=".55"/><stop offset="1" stop-color="#fdf3cf" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#n)"/>`;
  for (let i = 0; i < 260; i++) o += `<circle cx="${R(0, W)}" cy="${R(0, 640)}" r="${R(0.8, 3)}" fill="${pick(['#fff', '#ffe9b8', '#bcd3ff'])}" opacity="${R(0.3, 1)}"/>`;
  o += `<circle cx="1610" cy="230" r="260" fill="url(#mg)"/><circle cx="1610" cy="230" r="94" fill="#fbf0cb"/><circle cx="1580" cy="205" r="17" fill="#e6d7a6"/><circle cx="1640" cy="258" r="24" fill="#e6d7a6"/><circle cx="1625" cy="190" r="10" fill="#e6d7a6"/>`;
  o += ridge(610, 60, 16, W, base, '#2c3d6a') + ridge(700, 46, 16, W, base, '#22335c');
  const walls = ['#e2735a', '#f0b45a', '#5f9ea0', '#d9cdb4', '#b45a6c', '#7a86c0', '#e9a28c', '#4f7f8c', '#c98b4b', '#8fb08c'], roofs = ['#6b2f3a', '#3a3354', '#8a4a35', '#2c4a5a', '#54304a'];
  const refl = [];
  for (const [row, y0, k] of [[0, 760, 0.72], [1, 835, 0.86], [2, base, 1]]) for (let x = -40 + row * 23; x < W;) {
    const w = R(88, 158) * k, fl = Math.floor(R(2, 5)), h = (fl * 62 + 34) * k, c = pick(walls), y = y0 - h, rf = R(38, 74) * k; let g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/><rect x="${x + w * 0.8}" y="${y}" width="${w * 0.2}" height="${h}" fill="#10183a" opacity=".22"/>`;
    g += r() < 0.75 ? `<path d="M${x - 9 * k} ${y}L${x + w / 2} ${y - rf}L${x + w + 9 * k} ${y}Z" fill="${pick(roofs)}"/>` : `<rect x="${x - 6 * k}" y="${y - 13 * k}" width="${w + 12 * k}" height="${15 * k}" fill="${pick(roofs)}"/>`;
    if (r() < 0.5) g += `<rect x="${x + w * 0.66}" y="${y - rf * 0.95}" width="${15 * k}" height="${rf * 0.8}" fill="#5a3b40"/>`;
    const n = Math.max(2, Math.floor(w / (38 * k))), ww = 17 * k;
    for (let f = 0; f < fl; f++) for (let q = 0; q < n; q++) { const lit = r() < 0.62, wx = x + (w * (q + 0.5)) / n - ww / 2, wy = y + 16 * k + f * 62 * k, col = lit ? pick(['#ffd772', '#ffe7a6', '#ffbf5e']) : '#26345c'; g += `<rect x="${wx - 3 * k}" y="${wy - 3 * k}" width="${ww + 6 * k}" height="${33 * k}" rx="${2 * k}" fill="#fff" opacity=".55"/><rect x="${wx}" y="${wy}" width="${ww}" height="${27 * k}" fill="${col}"/><path d="M${wx + ww / 2} ${wy}v${27 * k}M${wx} ${wy + 12 * k}h${ww}" stroke="#4a3a46" stroke-width="${2 * k}"/>`; if (lit && r() < 0.35) g += `<circle cx="${wx + ww / 2}" cy="${wy + 13 * k}" r="${40 * k}" fill="url(#gl)"/>`; if (lit && row === 2) refl.push([wx + ww / 2, col]); if (r() < 0.25) g += `<path d="M${wx - 4 * k} ${wy + 32 * k}h${ww + 8 * k}v${7 * k}h${-(ww + 8 * k)}z" fill="#7c3f3a"/><circle cx="${wx + 4 * k}" cy="${wy + 29 * k}" r="${5 * k}" fill="#e9536a"/><circle cx="${wx + 13 * k}" cy="${wy + 29 * k}" r="${5 * k}" fill="#6cab6a"/>`; }
    o += g; x += w + (r() < 0.2 ? R(10, 26) * k : 0);
  }
  o += `<rect y="${base}" width="${W}" height="34" fill="#7d7488"/>`; for (let x = 0; x < W; x += 46) o += `<rect x="${x + R(0, 4)}" y="${base + 6}" width="40" height="22" rx="4" fill="${pick(['#8d8397', '#6d6579', '#9a90a0'])}"/>`;
  o += `<rect y="${base + 34}" width="${W}" height="${H - base}" fill="url(#sea)"/>`;
  for (const [x, c] of refl) for (let k = 0; k < 7; k++) { const y = base + 46 + k * R(18, 34); o += `<ellipse cx="${x + R(-7, 7)}" cy="${y}" rx="${R(7, 22)}" ry="${R(2, 4)}" fill="${c}" opacity="${0.62 - k * 0.07}"/>`; }
  for (let k = 0; k < 22; k++) o += `<ellipse cx="${1610 + R(-42, 42)}" cy="${base + 60 + k * 19}" rx="${R(26, 92)}" ry="${R(2.5, 5)}" fill="#fbf0cb" opacity="${R(0.25, 0.6)}"/>`;
  for (let i = 0; i < 210; i++) o += `<path d="M${R(0, W)} ${R(base + 50, H)}q${R(12, 34)} ${R(-7, -3)} ${R(30, 80)} 0" stroke="${pick(['#6f8fc4', '#3b5a92', '#90aedb'])}" stroke-width="${R(1.6, 3.4)}" fill="none" opacity="${R(0.25, 0.65)}"/>`;
  for (const [x, y, k, hull, sail, s2] of [[330, 1160, 1.35, '#c6503f', '#f7ead0', '#f0b45a'], [900, 1080, 0.9, '#f0e6d2', '#e9785a', '#fbe6c6'], [1290, 1235, 1.6, '#2f7f83', '#fff3da', '#d8594d'], [1870, 1120, 1.05, '#7a4a78', '#ffd992', '#fff1d6']]) o += `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-3 -150V0" stroke="#4d3a34" stroke-width="6"/><path d="M4 -146Q78 -84 80 -20H4Z" fill="${sail}"/><path d="M-8 -132Q-58 -72 -62 -20H-8Z" fill="${s2}"/><path d="M6 -110L56 -68M6 -74L74 -42" stroke="#0002" stroke-width="3"/><path d="M-92 -8H94Q80 36 48 38H-52Q-82 34 -92 -8Z" fill="${hull}"/><path d="M-88 4H90" stroke="#fff" stroke-width="5" opacity=".7"/><circle cx="-60" cy="-20" r="6" fill="#ffe08a"/><circle cx="-60" cy="-20" r="34" fill="url(#gl)"/><path d="M-3 -150l26 9 -26 9z" fill="#ffd05a"/><ellipse cx="0" cy="52" rx="104" ry="8" fill="#0a1630" opacity=".5"/></g>`;
  for (let x = 120; x < W; x += 330) o += `<path d="M${x} ${base}V${base - 118}" stroke="#1c2442" stroke-width="7"/><circle cx="${x}" cy="${base - 126}" r="64" fill="url(#gl)"/><circle cx="${x}" cy="${base - 126}" r="12" fill="#fff0bd"/>`;
  return [W, H, o];
}
const b = await launch({ headless: true }), p = await b.newPage();
for (const [name, [W, H, body]] of [['balloons', balloons()], ['harbour', harbour()]]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
  await p.setContent('<canvas>');
  for (const [suffix, k, q] of [['', 1, 0.9], ['-s', 560 / Math.max(W, H), 0.82]]) {
    const url = await p.evaluate(async ([svg, w, h, q]) => { const i = new Image(); i.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); return c.toDataURL('image/webp', q); }, [svg, Math.round(W * k), Math.round(H * k), q]);
    const buf = Buffer.from(url.split(',')[1], 'base64'); await writeFile(`public/art/${name}${suffix}.webp`, buf); console.log(name + suffix, buf.length >> 10, 'KB');
  }
}
await b.close();
