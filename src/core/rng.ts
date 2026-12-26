/** Uniform random source in [0, 1). */
export type Rng = () => number;

/** xoshiro128** – small, fast, and good enough for shapes and shuffles. */
export function seededRng(seed: Uint32Array | number[]): Rng {
  let [a, b, c, d] = [seed[0] >>> 0, seed[1] >>> 0, seed[2] >>> 0, seed[3] >>> 0];
  if (!(a | b | c | d)) a = 1;
  const rotl = (x: number, k: number) => (x << k) | (x >>> (32 - k));
  return () => {
    const r = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0;
    const t = b << 9;
    c ^= a; d ^= b; b ^= c; a ^= d; c ^= t; d = rotl(d, 11);
    return r / 4294967296;
  };
}

/** A fresh generator from the platform's entropy: every new game is different. */
export function freshRng(): Rng {
  return seededRng(crypto.getRandomValues(new Uint32Array(4)));
}

/** Used only for the puzzle of the day, where everybody should get the same cut. */
export function textRng(text: string): Rng {
  const s = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0xdeadbeef];
  for (let i = 0; i < text.length; i++)
    for (let k = 0; k < 4; k++) s[k] = Math.imul(s[k] ^ (text.charCodeAt(i) + k * 97), 0x01000193 + k * 2) >>> 0;
  const r = seededRng(s);
  for (let i = 0; i < 16; i++) r();
  return r;
}

export const range = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * r();

export function shuffle<T>(list: T[], r: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
