/** Picture loading. Everything stays on the device. */
export type PicType = 'jpeg' | 'png' | 'webp' | 'heic' | 'avif' | 'unknown';
export interface Picture {
  id: string;
  name: string;
  /** Exactly what the player chose; only cropping or turning creates a new (lossless) file. */
  blob: Blob;
  w: number;
  h: number;
  /** 'met' and 'own' come with the game. */
  source: 'user' | 'builtin';
  thumb?: Blob;
}
export class PictureError extends Error { constructor(readonly code: 'type' | 'broken' | 'huge' | 'empty' | 'small') { super(code); this.name = 'PictureError'; } }

export async function sniff(b: Blob): Promise<PicType> {
  const d = new Uint8Array(await b.slice(0, 32).arrayBuffer()), s = String.fromCharCode(...d);
  if (d[0] === 0xff && d[1] === 0xd8) return 'jpeg';
  if (s.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'webp';
  if (s.slice(4, 8) === 'ftyp') { const m = s.slice(8, 32); if (/avi[fs]/.test(m)) return 'avif'; if (/hei[cxms]|hev[cxm]|mif1|msf1/.test(m)) return 'heic'; }
  return 'unknown';
}

/** Reads the size from the file header, so absurdly large files are refused before decoding. */
export async function headerSize(b: Blob, type: PicType): Promise<{ w: number; h: number } | null> {
  const v = new DataView(await b.slice(0, 1 << 20).arrayBuffer()), n = v.byteLength;
  try {
    if (type === 'png') return { w: v.getUint32(16), h: v.getUint32(20) };
    if (type === 'webp') {
      const k = v.getUint32(12);
      if (k === 0x56503858) return { w: 1 + (v.getUint8(24) | (v.getUint8(25) << 8) | (v.getUint8(26) << 16)), h: 1 + (v.getUint8(27) | (v.getUint8(28) << 8) | (v.getUint8(29) << 16)) };
      if (k === 0x5650384c) { const x = v.getUint32(21, true); return { w: (x & 0x3fff) + 1, h: ((x >> 14) & 0x3fff) + 1 }; }
      if (k === 0x56503820) return { w: v.getUint16(26, true) & 0x3fff, h: v.getUint16(28, true) & 0x3fff };
    }
    if (type === 'jpeg') for (let i = 2; i + 9 < n;) {
      if (v.getUint8(i) !== 0xff) { i++; continue; }
      const m = v.getUint8(i + 1);
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: v.getUint16(i + 5), w: v.getUint16(i + 7) };
      i += m >= 0xd0 && m <= 0xd9 ? 2 : 2 + v.getUint16(i + 2);
    }
  } catch { /* truncated header */ }
  return null;
}

export const MAX_PIXELS = 120e6;
export type Step = (fraction: number, stage: 'read' | 'convert' | 'decode' | 'ready') => void;

export async function openPicture(file: Blob, name: string, step: Step = () => {}): Promise<{ pic: Picture; bmp: ImageBitmap }> {
  if (!file.size) throw new PictureError('empty');
  step(0.1, 'read');
  const type = await sniff(file);
  if (type === 'unknown') throw new PictureError('type');
  const size = await headerSize(file, type);
  if (size && size.w * size.h > MAX_PIXELS) throw new PictureError('huge');
  step(0.35, 'decode');
  let blob = file, bmp: ImageBitmap;
  // Own the bytes: a file picked from a phone gallery may vanish later.
  if (blob instanceof File) blob = new Blob([await blob.arrayBuffer()], { type: type === 'heic' ? 'image/heic' : `image/${type}` });
  try { bmp = await decode(blob); }
  catch {
    if (type !== 'heic') throw new PictureError('broken');
    step(0.5, 'convert');
    try {
      const { heicTo } = await import('heic-to/csp');
      blob = await heicTo({ blob, type: 'image/png', quality: 1 });
      bmp = await decode(blob);
    } catch { throw new PictureError('broken'); }
  }
  if (undecoded(bmp, type)) { bmp.close(); throw new PictureError('broken'); }
  if (Math.min(bmp.width, bmp.height) < 32) { bmp.close(); throw new PictureError('small'); }
  step(1, 'ready');
  return { pic: { id: crypto.randomUUID(), name: name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Photo', blob, w: bmp.width, h: bmp.height, source: 'user' }, bmp };
}

/** Safari hands out an empty picture for a file that breaks off, instead of refusing it. */
function undecoded(bmp: ImageBitmap, type: PicType): boolean {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(bmp, 0, 0, 16, 16);
  const a = g.getImageData(0, 0, 16, 16).data.filter((_, i) => i % 4 === 3);
  return type === 'jpeg' ? a.some((x) => x < 250) : a.every((x) => x === 0);
}

/** Applies the EXIF direction, and leaves every pixel as it is. */
export const decode = (b: Blob) => createImageBitmap(b, { imageOrientation: 'from-image', premultiplyAlpha: 'premultiply' });

/** The texture for playing: the picture itself, or a reduced copy when it exceeds the limit. */
export async function forTexture(b: Blob, max: number): Promise<ImageBitmap> {
  const bmp = await decode(b), k = max / Math.max(bmp.width, bmp.height);
  if (k >= 1) return bmp;
  const small = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high', premultiplyAlpha: 'premultiply' });
  bmp.close();
  return small;
}

export interface Edit { turns: number; crop: { x: number; y: number; w: number; h: number } | null }
/** Turns by quarter steps and crops, without resampling. Saved losslessly. */
export async function applyEdit(bmp: ImageBitmap, e: Edit): Promise<{ blob: Blob; w: number; h: number }> {
  const t = ((e.turns % 4) + 4) % 4, W = t % 2 ? bmp.height : bmp.width, H = t % 2 ? bmp.width : bmp.height;
  const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const x = Math.round(c.x * W), y = Math.round(c.y * H), w = Math.max(1, Math.min(W - x, Math.round(c.w * W))), h = Math.max(1, Math.min(H - y, Math.round(c.h * H)));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (!g) throw new PictureError('huge');
  g.imageSmoothingEnabled = false;
  g.translate(-x, -y);
  if (t === 1) g.translate(W, 0); else if (t === 2) g.translate(W, H); else if (t === 3) g.translate(0, H);
  g.rotate((t * Math.PI) / 2);
  g.drawImage(bmp, 0, 0);
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
  if (!blob) throw new PictureError('huge');
  return { blob, w, h };
}

export async function thumbnail(bmp: ImageBitmap, size = 480): Promise<Blob | undefined> {
  const k = Math.min(1, size / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
  const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, cv.width, cv.height);
  return (await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/webp', 0.82))) ?? undefined;
}
export const extOf = (b: Blob) => ({ 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/heic': 'heic' })[b.type] ?? 'png';
