import type { Rng } from '../core/rng.ts';

/**
 * Every sound in the game is computed here from decaying sine modes (how small
 * wooden and cardboard bodies ring) and shaped noise (how their surfaces rub).
 * No recordings are used.
 */
export type Sound = 'pick' | 'drop' | 'rotate' | 'join' | 'reward' | 'hint' | 'complete' | 'tap' | 'screen' | 'scatter' | 'reveal' | 'tray' | 'glass' | 'water' | 'arcade' | 'bell' | 'coin' | 'pop' | 'boom';
export const SOUNDS: Sound[] = ['pick', 'drop', 'rotate', 'join', 'reward', 'hint', 'complete', 'tap', 'screen', 'scatter', 'reveal', 'tray', 'glass', 'water', 'arcade', 'bell', 'coin', 'pop', 'boom'];
export const VARIANTS: Record<Sound, number> = { pick: 5, drop: 5, rotate: 4, join: 7, reward: 4, hint: 2, complete: 1, tap: 3, screen: 2, scatter: 2, reveal: 1, tray: 4, glass: 7, water: 7, arcade: 7, bell: 7, coin: 4, pop: 2, boom: 4 };

const TAU = Math.PI * 2;

class Tape {
  readonly d: Float32Array;
  constructor(readonly sr: number, seconds: number, readonly r: Rng) { this.d = new Float32Array(Math.ceil(sr * seconds)); }
  /** One ringing mode: fast rounded attack, exponential decay. */
  mode(at: number, hz: number, decay: number, amp: number, attack = 0.0012) {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.min(d.length - s, Math.ceil(decay * 7 * sr)), w = (TAU * hz) / sr, ph = this.r() * 0.6;
    for (let i = 0; i < n; i++) { const t = i / sr; d[s + i] += amp * Math.sin(w * i + ph) * Math.exp(-t / decay) * (1 - Math.exp(-t / attack)); }
  }
  /** Band-passed noise with a rounded envelope; centre glides from hz0 to hz1. */
  noise(at: number, len: number, hz0: number, hz1: number, q: number, amp: number, peak = 0.15) {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.min(d.length - s, Math.floor(len * sr));
    let lo = 0, bp = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n, f = 2 * Math.sin((Math.PI * Math.min(hz0 + (hz1 - hz0) * u, sr / 7)) / sr);
      const hp = this.r() * 2 - 1 - lo - q * bp; bp += f * hp; lo += f * bp;
      const env = u < peak ? Math.sin((u / peak) * Math.PI * 0.5) ** 2 : Math.cos(((u - peak) / (1 - peak)) * Math.PI * 0.5) ** 2;
      d[s + i] += bp * amp * env;
    }
  }
  /** A tone whose pitch glides, as in a water drop or an old game console. */
  glide(at: number, hz0: number, hz1: number, len: number, amp: number, shape: 'sine' | 'square' = 'sine') {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.min(d.length - s, Math.floor(len * sr)); let ph = 0;
    for (let i = 0; i < n; i++) { const u = i / n; ph += (TAU * hz0 * (hz1 / hz0) ** u) / sr; const w = Math.sin(ph); d[s + i] += amp * (shape === 'sine' ? w : Math.tanh(w * 5) * 0.6) * Math.min(1, i / (sr * 0.003)) * (1 - u) ** 1.5; }
  }
  /** Softly struck wooden bar, like a kalimba or a felt-covered marimba. */
  bar(at: number, hz: number, amp: number, decay = 0.42) {
    this.mode(at, hz, decay, amp, 0.004); this.mode(at, hz * 2.003, decay * 0.42, amp * 0.2, 0.003);
    this.mode(at, hz * 3.93, decay * 0.16, amp * 0.13, 0.002); this.noise(at, 0.012, 1600, 700, 0.9, amp * 0.18);
  }
  /** Two flat pieces of thick cardboard or thin wood meeting. */
  knock(at: number, pitch: number, amp: number, bright = 1) {
    const j = () => 1 + (this.r() - 0.5) * 0.05;
    this.mode(at, 212 * pitch * j(), 0.034, amp * 0.75); this.mode(at, 468 * pitch * j(), 0.022, amp * 0.5);
    this.mode(at, 1130 * pitch * j(), 0.011, amp * 0.3 * bright); this.noise(at, 0.014, 2300 * pitch, 900, 0.8, amp * 0.34 * bright, 0.08);
  }
  done(level: number, fade = 0.012) {
    const { d, sr } = this; let m = 1e-9;
    for (const v of d) m = Math.max(m, Math.abs(v));
    const f = Math.floor(fade * sr);
    for (let i = 0; i < d.length; i++) d[i] *= (level / m) * Math.min(1, (d.length - i) / f);
    return d;
  }
}

/** Major pentatonic on G: any two notes sound well together. */
export const SCALE = [392, 440, 493.88, 587.33, 659.25, 783.99, 880, 987.77];

export function render(name: Sound, variant: number, sr: number, r: Rng): Float32Array<ArrayBufferLike> {
  const v = variant, j = (a: number) => 1 + (r() - 0.5) * a;
  switch (name) {
    case 'pick': { const t = new Tape(sr, 0.11, r); t.noise(0, 0.05, 1500 * j(0.3), 2700, 0.7, 0.35, 0.3); t.mode(0.004, 560 * j(0.12), 0.016, 0.5); t.mode(0.004, 1240 * j(0.1), 0.008, 0.2); return t.done(0.2); }
    case 'drop': { const t = new Tape(sr, 0.2, r); t.knock(0, 0.82 * j(0.12), 1, 0.55); t.mode(0, 118 * j(0.08), 0.04, 0.7, 0.003); return t.done(0.34); }
    case 'tray': { const t = new Tape(sr, 0.17, r); t.noise(0, 0.05, 900, 1700, 0.8, 0.25, 0.5); t.knock(0.035, 1.15 * j(0.12), 0.8, 0.7); return t.done(0.24); }
    case 'rotate': { const t = new Tape(sr, 0.15, r); t.noise(0, 0.12, 800 * j(0.2), 2100 * j(0.2), 0.55, 0.5, 0.45); t.mode(0.105, 690 * j(0.1), 0.01, 0.25); return t.done(0.17); }
    case 'join': {
      // press-in, then the seat: the two-part click of a snug piece
      const t = new Tape(sr, 0.5, r);
      t.mode(0, 1720 * j(0.06), 0.007, 0.5, 0.0005); t.noise(0, 0.008, 3600, 2200, 0.7, 0.5, 0.05);
      const seat = 0.02 + r() * 0.006;
      t.knock(seat, 1.5 * j(0.08), 1.0, 1.1); t.mode(seat, 905 * j(0.04), 0.03, 0.45);
      t.bar(seat + 0.004, SCALE[v % 5], 0.3, 0.13);
      return t.done(0.5);
    }
    case 'reward': { const t = new Tape(sr, 1.3, r); t.knock(0, 1.45 * j(0.06), 0.8); const s = [[0, 2, 4], [1, 3, 5], [2, 4, 6], [0, 3, 5]][v % 4]; s.forEach((k, i) => t.bar(0.03 + i * 0.075, SCALE[k], 0.62 - i * 0.05, 0.3)); return t.done(0.46); }
    case 'hint': { const t = new Tape(sr, 1.4, r); for (const [at, k, a] of [[0, 4, 0.6], [0.14, 5 + v, 0.5]] as const) { t.mode(at, SCALE[k], 0.36, a, 0.02); t.mode(at, SCALE[k] * 2, 0.2, a * 0.16, 0.02); } return t.done(0.26); }
    case 'complete': {
      const t = new Tape(sr, 5.2, r), G = SCALE;
      [G[0] / 2, G[0], G[2], G[3], G[5], G[7], G[5] * 1.5].forEach((hz, i) => t.bar(i * 0.115, hz, 0.55, 0.7));
      for (const hz of [G[0] / 4, G[0] / 2, G[3] / 2, G[2], G[4]]) { t.mode(0.86, hz * 0.9985, 0.95, 0.24, 0.09); t.mode(0.86, hz * 1.0015, 0.95, 0.24, 0.09); }
      [G[7], G[5] * 1.5, G[5] * 2].forEach((hz, i) => t.bar(1.02 + i * 0.16, hz, 0.24, 0.6));
      return t.done(0.6, 0.6);
    }
    // Join sounds from the shop. The variant is the step of the scale, so quick joins climb upwards.
    case 'glass': { const t = new Tape(sr, 1.1, r), f = SCALE[v] * 2; t.knock(0, 1.7 * j(0.06), 0.22, 1.2); for (const [k, d, a] of [[1, 0.3, 0.6], [2.32, 0.2, 0.32], [4.25, 0.1, 0.18], [6.63, 0.05, 0.1]] as const) t.mode(0.016, f * k * j(0.004), d, a, 0.0008); return t.done(0.42, 0.08); }
    case 'water': { const t = new Tape(sr, 0.55, r), f = SCALE[v] * 0.95; t.glide(0, f * 0.82, f * 2.1, 0.09, 0.9); t.glide(0.105 + r() * 0.02, f * 1.2, f * 2.9, 0.06, 0.42); t.mode(0.01, f * 0.5, 0.05, 0.25, 0.004); t.noise(0, 0.05, 1400, 3200, 0.8, 0.12, 0.2); return t.done(0.5, 0.05); }
    case 'arcade': { const t = new Tape(sr, 0.42, r), f = SCALE[v]; t.glide(0, f, f, 0.07, 0.6, 'square'); t.glide(0.07, f * 1.5, f * 1.5, 0.08, 0.6, 'square'); t.glide(0.15, f * 2, f * 2, 0.2, 0.55, 'square'); return t.done(0.27, 0.04); }
    case 'bell': { const t = new Tape(sr, 1.7, r), f = SCALE[v]; t.noise(0, 0.01, 3000, 1500, 0.8, 0.2, 0.05); for (const [k, d, a] of [[0.5, 0.5, 0.25], [1, 0.45, 0.6], [1.19, 0.3, 0.16], [2, 0.3, 0.34], [2.98, 0.16, 0.2], [4.1, 0.08, 0.12]] as const) { t.mode(0.004, f * k, d, a, 0.0015); t.mode(0.004, f * k * 1.0035, d, a * 0.5, 0.0015); } return t.done(0.44, 0.15); }
    case 'coin': { const t = new Tape(sr, 0.7, r), f = [1568, 1760, 1975.53, 2093][v]; for (const [at, k] of [[0, 0.75], [0.07, 1]] as const) for (const [m, d, a] of [[1, 0.14, 0.5], [2.76, 0.07, 0.22], [5.4, 0.03, 0.12]] as const) t.mode(at, f * k * m * j(0.004), d, a, 0.0006); return t.done(0.24, 0.05); }
    case 'pop': { const t = new Tape(sr, 0.6, r); t.glide(0, 260, 900 + v * 120, 0.11, 0.8); t.glide(0.15, 700, 1250 + v * 90, 0.09, 0.5); t.glide(0.25, 900, 1500, 0.12, 0.4); return t.done(0.34, 0.05); }
    case 'boom': { const t = new Tape(sr, 1.9, r); t.glide(0, 105 * j(0.2), 38, 0.5, 1); t.noise(0, 0.5, 900 * j(0.3), 160, 0.9, 0.7, 0.02); if (v % 2) for (let i = 0; i < 30; i++) t.noise(0.35 + r() * 1.05, 0.012, 3200 + r() * 1800, 2400, 0.7, 0.10 * (1 - i / 45), 0.1); return t.done(0.34, 0.2); }
    case 'tap': { const t = new Tape(sr, 0.09, r); t.mode(0, 640 * j(0.08), 0.014, 0.6); t.mode(0, 1490 * j(0.06), 0.006, 0.25); return t.done(0.16); }
    case 'screen': { const t = new Tape(sr, 0.32, r); t.noise(0, 0.26, 700, 2400 + v * 300, 0.6, 0.4, 0.4); t.mode(0.18, 392, 0.05, 0.12, 0.01); return t.done(0.14, 0.05); }
    case 'scatter': { const t = new Tape(sr, 1.15, r); for (let i = 0; i < 24; i++) t.knock(0.03 + (r() ** 0.8) * 0.85, 0.75 + r() * 0.9, 0.25 + r() * 0.5, 0.6); t.noise(0, 0.7, 700, 1500, 0.8, 0.12, 0.3); return t.done(0.36, 0.06); }
    case 'reveal': { const t = new Tape(sr, 0.8, r); for (let i = 0; i < 26; i++) { const u = i / 26; t.noise(u * 0.62 + r() * 0.012, 0.012, 2600 + u * 1400, 1700, 0.8, 0.4 + r() * 0.3, 0.06); t.mode(u * 0.62, 820 + u * 500, 0.006, 0.2); } return t.done(0.2, 0.05); }
  }
}
