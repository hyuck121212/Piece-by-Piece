import { freshRng, range } from '../core/rng.ts';
import { render, SCALE, SOUNDS, VARIANTS, type Sound } from './synth.ts';

export interface Volumes { master: number; effects: number; music: number; muted: boolean }

/** Chords of the background music, as steps of G major pentatonic plus bass. */
const BARS: { bass: number; notes: number[] }[] = [
  { bass: 98, notes: [0, 2, 3, 5] }, { bass: 82.41, notes: [0, 2, 4, 5] }, { bass: 130.81, notes: [1, 3, 4, 6] }, { bass: 73.42, notes: [1, 2, 3, 6] },
  { bass: 98, notes: [2, 3, 5, 7] }, { bass: 123.47, notes: [2, 3, 6, 7] }, { bass: 130.81, notes: [0, 3, 4, 5] }, { bass: 73.42, notes: [1, 3, 4, 6] },
];

export class GameAudio {
  ctx: AudioContext | null = null;
  /** Everything the player hears, also tapped by the demo recorder. */
  out: DynamicsCompressorNode | null = null;
  log: { name: Sound; at: number }[] = [];
  private master!: GainNode;
  private fx!: GainNode;
  private music!: GainNode;
  private room!: ConvolverNode;
  private buf = new Map<Sound, AudioBuffer[]>();
  private lastVariant = new Map<Sound, number>();
  private vol: Volumes = { master: 0.8, effects: 0.9, music: 0.35, muted: false };
  private r = freshRng();
  private timer = 0;
  private bar = 0;
  private nextBar = 0;
  private musicOn = false;
  private dead = false;

  /** Browsers only allow sound after a touch or key press. */
  unlock = () => {
    // No sound device or no Web Audio must never stop the game.
    if (this.dead) return;
    try { if (!this.ctx) this.build(); } catch (e) { this.dead = true; this.ctx = null; console.warn('sound is off:', e); return; }
    if (this.ctx!.state !== 'running') void this.ctx!.resume().catch(() => {});
  };

  private build() {
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.out = c.createDynamicsCompressor();
    this.out.threshold.value = -14; this.out.ratio.value = 3; this.out.attack.value = 0.004; this.out.release.value = 0.16;
    this.out.connect(c.destination);
    this.master = c.createGain(); this.master.connect(this.out);
    this.fx = c.createGain(); this.fx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    // a small, dark room
    const len = Math.floor(c.sampleRate * 1.7), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < len; i++) { const t = i / len; y += ((this.r() * 2 - 1) - y) * (0.42 - 0.3 * t); d[i] = y * (1 - t) ** 3.2; } }
    this.room = c.createConvolver(); this.room.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.55; this.room.connect(wet); wet.connect(this.master);
    this.setVolumes(this.vol);
    // The frequent sounds are rendered at once, the rest shortly after.
    const make = (n: Sound) => { this.buf.set(n, Array.from({ length: VARIANTS[n] }, (_, i) => { const d = render(n, i, c.sampleRate, this.r); const b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); return b; })); };
    for (const n of ['tap', 'screen', 'pick', 'drop'] as Sound[]) make(n);
    const rest = SOUNDS.filter((n) => !this.buf.has(n));
    const step = () => { const n = rest.shift(); if (n) { if (!this.buf.has(n)) make(n); setTimeout(step, 12); } };
    setTimeout(step, 30);
    if (this.musicOn) this.startMusic();
  }

  setVolumes(v: Volumes) {
    this.vol = { ...v };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.muted ? 0 : v.master, t, 0.02);
    this.fx.gain.setTargetAtTime(v.effects, t, 0.02);
    this.music.gain.setTargetAtTime(v.music * 0.55, t, 0.15);
  }

  /** @param inMs when the matching contact happens on screen. */
  play(name: Sound, o: { inMs?: number; gain?: number; tone?: number } = {}) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.vol.muted) return;
    const set = this.buf.get(name);
    if (!set) return;
    let i = Math.floor(this.r() * set.length);
    if (set.length > 1 && i === this.lastVariant.get(name)) i = (i + 1) % set.length; // never the same twice in a row
    if (o.tone !== undefined) i = o.tone % set.length;
    this.lastVariant.set(name, i);
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = set[i];
    s.playbackRate.value = name === 'complete' ? 1 : range(this.r, 0.965, 1.035);
    g.gain.value = (o.gain ?? 1) * range(this.r, 0.86, 1);
    s.connect(g); g.connect(this.fx);
    if (name === 'join' || name === 'glass' || name === 'bell' || name === 'water' || name === 'boom' || name === 'pop' || name === 'reward' || name === 'complete' || name === 'hint') { const w = c.createGain(); w.gain.value = 0.22; g.connect(w); w.connect(this.room); }
    // Start early by the output delay, so the click is heard when the pieces meet.
    const lag = (c.baseLatency || 0) + ((c as { outputLatency?: number }).outputLatency || 0);
    const at = c.currentTime + Math.max(0, (o.inMs ?? 0) / 1000 - lag);
    s.start(at);
    if (this.log.length < 5000) this.log.push({ name, at });
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (!on) { clearInterval(this.timer); this.timer = 0; } else if (this.ctx && !this.timer) this.startMusic();
  }
  private startMusic() {
    this.nextBar = this.ctx!.currentTime + 0.4;
    this.timer = window.setInterval(() => this.schedule(), 700);
    this.schedule();
  }
  /** Slow broken chords with chance deciding which notes sound: calm, never the same loop. */
  private schedule() {
    const c = this.ctx!;
    if (c.state !== 'running' || this.vol.muted || this.vol.music === 0) { this.nextBar = c.currentTime + 0.5; return; }
    if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.1;
    while (this.nextBar < c.currentTime + 1.6) {
      const b = BARS[this.bar++ % BARS.length], t = this.nextBar, L = 5.4;
      this.note(t, b.bass, 0.17, 4.6, 0.09);
      this.note(t + 0.02, b.bass * 2, 0.06, 4.2, 0.25);
      b.notes.forEach((n, i) => { if (i === 0 || this.r() < 0.82) this.note(t + 0.35 + i * 0.62 + this.r() * 0.05, SCALE[n] / 2, 0.085 - i * 0.008, 3.2, 0.018); });
      if (this.r() < 0.55) this.note(t + 3.1 + this.r() * 0.4, SCALE[b.notes[1 + Math.floor(this.r() * 3)]], 0.034, 2.6, 0.03);
      this.nextBar += L;
    }
  }
  private note(at: number, hz: number, amp: number, len: number, attack: number) {
    const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(Math.min(2600, hz * 5), at); f.frequency.exponentialRampToValueAtTime(Math.max(180, hz * 1.4), at + len * 0.6);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    for (const [k, a, d] of [[1, 1, 0], [2, 0.22, 3], [3, 0.07, -4]] as const) { const o = c.createOscillator(), m = c.createGain(); o.frequency.value = hz * k; o.detune.value = d; m.gain.value = a; o.connect(m); m.connect(f); o.start(at); o.stop(at + len + 0.05); }
    f.connect(g); g.connect(this.music); g.connect(this.room);
  }
  suspend(hidden: boolean) { if (this.ctx) void (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
}
export const audio = new GameAudio();
