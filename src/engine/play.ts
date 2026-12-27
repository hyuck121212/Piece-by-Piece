import { cosSin, Game, STEP, type BoardState, type Group, type RotationMode } from '../core/game.ts';
import { insideOutline, type Puzzle } from '../core/puzzle.ts';
import { freshRng, type Rng } from '../core/rng.ts';
import type { JoinFx, TrailFx } from '../render/fx.ts';
import { Renderer, type Camera, type Look, type TrayBox } from '../render/renderer.ts';

export type Tolerance = 'strict' | 'normal' | 'loose';
export interface PlayOptions {
  rotation: RotationMode;
  tolerance: Tolerance;
  /** Pieces also lock onto their place on the board. */
  boardSnap: boolean;
  guide: number;
  table: [number, number, number];
  dark: boolean;
  /** Index in CLOTHS; 0 is the plain table. */
  cloth: number;
  /** 'high' uses the full device resolution, 'low' caps it and drops shadows. */
  quality: 'high' | 'low';
  calm: boolean;
  touchAid: boolean;
  joinFx: JoinFx;
  trailFx: TrailFx;
}
export type PlayEvent =
  | { type: 'pick' | 'drop' | 'rotate' | 'tray' | 'hint' | 'scatter' | 'reveal' }
  | { type: 'join'; joined: number; combo: number; size: number; progress: number; locked: boolean }
  | { type: 'stray'; count: number }
  | { type: 'lucky' | 'friend'; x: number; y: number }
  | { type: 'complete' };
export interface Stats { moves: number; turns: number; joins: number; hints: number; ms: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Handle { x: number; y: number; r: number; angle: number }

const TOL: Record<Tolerance, [number, number]> = { strict: [0.1, 4], normal: [0.2, 9], loose: [0.3, 15] };
const ACCENT: [number, number, number] = [0.976, 0.68, 0.18];
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const TAP = 6;

interface Ptr { x: number; y: number; sx: number; sy: number; t: number; touch: boolean }

export class Play {
  readonly game: Game;
  readonly view: Renderer;
  readonly stats: Stats;
  opt: PlayOptions;
  cam: Camera = { x: 0, y: 0, zoom: 1 };
  selected: number | null = null;
  rimOnly = false;
  trayOpen = true;
  finished = false;
  /** A golden piece, and a piece somebody hides under; -1 for none. */
  lucky = -1;
  /** While the picture is still being cut there is nothing to take or to hint at. */
  private cutting = false;
  hider = -1;
  private combo = 0;
  private comboAt = 0;
  private shakeAt = 0;
  private shaken = new Set<number>();
  /** Called on every drawn frame; must stay cheap. */
  onFrame: (h: Handle | null) => void = () => {};
  onEvent: (e: PlayEvent) => void = () => {};
  /** The board changed in a way worth saving. */
  onChange: () => void = () => {};
  frames: number[] = [];

  private pz: Puzzle;
  private rng: Rng;
  private W = 1;
  private H = 1;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private raf = 0;
  private last = 0;
  private busyUntil = 0;
  private ptrs = new Map<number, Ptr>();
  private mode: 'idle' | 'drag' | 'pan' | 'pinch' | 'tray' | 'trayScroll' = 'idle';
  private held: { g: Group; id: number; px: number; py: number; x: number; y: number; r: number; fromTray: number; moved: boolean; lift: number; scale: number; inside: boolean } | null = null;
  private twist: { id: number; a: number; r: number } | null = null;
  private pinch: { d: number; zoom: number; wx: number; wy: number } | null = null;
  private trayPress = -1;
  private lastTap = { t: 0, piece: -1 };
  private fling = { x: 0, y: 0 };
  private trayFling = 0;
  private trayScroll = 0;
  private wheelTurn = 0;
  private camTween: { from: Camera; to: Camera; t0: number; dur: number } | null = null;
  private relief = 1;
  private reliefTween: { from: number; to: number; t0: number; dur: number } | null = null;
  private backing = 1;
  private hintPair: { a: number; b: number; until: number } | null = null;
  private edgeAnim = new Map<number, number>();
  private clockAt = 0;
  private disposed = false;
  // Per piece: where it is drawn now, and where the current animation started.
  private vis: Float64Array;
  private an: Float64Array;
  private lift: Float32Array;
  private flash: Float32Array;
  private flashAt: Float64Array;
  private glow: Float32Array;

  constructor(canvas: HTMLCanvasElement, pz: Puzzle, img: ImageBitmap, opt: PlayOptions, saved?: { board: BoardState; stats: Stats; cam?: Camera }, rng: Rng = freshRng()) {
    this.pz = pz; this.opt = opt; this.rng = rng;
    this.game = new Game(pz);
    this.stats = saved ? { ...saved.stats } : { moves: 0, turns: 0, joins: 0, hints: 0, ms: 0 };
    if (saved) this.game.load(saved.board);
    this.view = new Renderer(canvas);
    this.view.load(pz, img);
    this.view.onRestore = () => { this.view.compact(this.order()); this.wake(); };
    const n = pz.pieces.length;
    this.vis = new Float64Array(n * 5); this.an = new Float64Array(n * 9);
    this.lift = new Float32Array(n); this.flash = new Float32Array(n); this.glow = new Float32Array(n);
    this.flashAt = new Float64Array(n);
    pz.edges.forEach((_, i) => this.view.setEdge(i, this.game.closed(i) ? 1 : 0));
    this.view.compact(this.order());
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.cancel);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    canvas.addEventListener('contextmenu', this.menu);
    canvas.addEventListener('touchstart', this.block, { passive: false });
    if (saved?.cam) this.cam = { ...saved.cam };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    const c = this.view.canvas;
    c.removeEventListener('pointerdown', this.down); c.removeEventListener('pointermove', this.move);
    c.removeEventListener('pointerup', this.up); c.removeEventListener('pointercancel', this.cancel);
    c.removeEventListener('wheel', this.wheel); c.removeEventListener('contextmenu', this.menu); c.removeEventListener('touchstart', this.block);
    this.view.dispose();
  }

  // ---- clock --------------------------------------------------------------

  /** Time only runs while the player can actually play. */
  setRunning(on: boolean) {
    const now = performance.now();
    if (this.clockAt) this.stats.ms += now - this.clockAt;
    this.clockAt = on && !this.finished ? now : 0;
  }
  elapsed(): number { return this.stats.ms + (this.clockAt ? performance.now() - this.clockAt : 0); }

  // ---- layout -------------------------------------------------------------

  resize(w: number, h: number, insets: Insets) {
    const first = this.W === 1;
    const old = this.area();
    this.insets = insets; this.W = w; this.H = h;
    const cap = this.opt.quality === 'low' ? 1.25 : 2.5;
    this.view.resize(w, h, Math.min(devicePixelRatio || 1, cap));
    if (!first) {
      // keep the same board point in the middle
      const now = this.area();
      this.cam.x += now.x + now.w / 2 - (old.x + old.w / 2);
      this.cam.y += now.y + now.h / 2 - (old.y + old.h / 2);
      this.clampCam();
    }
    this.wake();
  }
  setOptions(o: Partial<PlayOptions>) { this.opt = { ...this.opt, ...o }; this.wake(); }

  private vertical() { return this.W > this.H * 1.1; }
  private item() { return Math.min(this.W, this.H) < 560 ? 70 : 88; }
  private lanes() { return this.vertical() && this.W >= 1100 ? 2 : 1; }
  trayVisible() { return !this.finished && this.trayOpen; }
  trayBox(): TrayBox {
    const i = this.insets, t = this.item() * this.lanes() + 14;
    return this.vertical()
      ? { x: this.W - i.right - t - 8, y: i.top + 4, w: t, h: this.H - i.top - i.bottom - 12, radius: 20 }
      : { x: 8 + i.left, y: this.H - i.bottom - t - 8, w: this.W - 16 - i.left - i.right, h: t, radius: 20 };
  }
  /** Part of the screen that belongs to the table. */
  private area() {
    const i = this.insets, b = { x: i.left, y: i.top, w: this.W - i.left - i.right, h: this.H - i.top - i.bottom };
    if (this.trayVisible()) { const t = this.trayBox(); if (this.vertical()) b.w -= t.w + 12; else b.h -= t.h + 12; }
    return b;
  }
  viewAspect() { const a = this.area(); return Math.max(0.35, Math.min(2.8, a.w / Math.max(1, a.h))); }

  /** Items shown in the tray, honouring the edge-piece filter. */
  trayItems() { return this.rimOnly ? this.game.tray.filter((p) => this.pz.pieces[p].rim) : this.game.tray; }
  private slot(i: number): [number, number] {
    const b = this.trayBox(), s = this.item(), n = this.lanes();
    const along = Math.floor(i / n) * s + s / 2 + 7 - this.trayScroll, across = (i % n) * s + s / 2 + 7;
    return this.vertical() ? [b.x + across, b.y + along] : [b.x + along, b.y + across];
  }
  private trayMax() {
    const b = this.trayBox();
    return Math.max(0, Math.ceil(this.trayItems().length / this.lanes()) * this.item() + 14 - (this.vertical() ? b.h : b.w));
  }
  private trayScale() { return this.item() / (this.pz.cell * 1.62); }

  // ---- camera -------------------------------------------------------------

  private limits(): [number, number] {
    const a = this.area(), { w, h, cell } = this.pz;
    const fit = Math.min(a.w / w, a.h / h);
    return [fit * 0.22, Math.max(fit * 2, (Math.min(this.W, this.H) * 0.62) / cell)];
  }
  private clampCam() {
    const [lo, hi] = this.limits();
    this.cam.zoom = Math.max(lo, Math.min(hi, this.cam.zoom));
    // never lose the board completely
    const m = 60, { w, h } = this.pz, z = this.cam.zoom, k = 1.6;
    this.cam.x = Math.max(m - w * z * k - (this.W * 0.2), Math.min(this.W * 1.2 - m + w * z * (k - 1), this.cam.x));
    this.cam.y = Math.max(m - h * z * k - (this.H * 0.2), Math.min(this.H * 1.2 - m + h * z * (k - 1), this.cam.y));
  }
  private boxCam(x0: number, y0: number, x1: number, y1: number, pad = 0.94): Camera {
    const a = this.area();
    const zoom = Math.min(a.w / (x1 - x0), a.h / (y1 - y0)) * pad;
    return { zoom, x: a.x + a.w / 2 - ((x0 + x1) / 2) * zoom, y: a.y + a.h / 2 - ((y0 + y1) / 2) * zoom };
  }
  /** Shows the board, or everything that lies on the table. */
  fit(what: 'board' | 'all', ms = 380) {
    let [x0, y0, x1, y1] = [0, 0, this.pz.w, this.pz.h];
    if (what === 'all') for (const g of this.game.groups.values()) {
      if (g.tray) continue;
      for (const id of g.pieces) {
        const p = this.pz.pieces[id], [x, y] = this.game.map(g, p.cx, p.cy), m = this.pz.cell * 0.75;
        x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m);
      }
    }
    this.flyTo(this.boxCam(x0, y0, x1, y1), ms);
  }
  private flyTo(to: Camera, ms: number) {
    if (this.opt.calm) ms = Math.min(ms, 1);
    this.fling = { x: 0, y: 0 };
    if (ms <= 1) { this.cam = to; this.camTween = null; } else this.camTween = { from: { ...this.cam }, to, t0: performance.now(), dur: ms };
    this.wake();
  }
  zoomBy(f: number, x = this.area().x + this.area().w / 2, y = this.area().y + this.area().h / 2, ms = 0) {
    const [lo, hi] = this.limits();
    const base = this.camTween?.to ?? this.cam;
    const z = Math.max(lo, Math.min(hi, base.zoom * f)), k = z / base.zoom;
    const to = { zoom: z, x: x - (x - base.x) * k, y: y - (y - base.y) * k };
    if (ms) this.flyTo(to, ms); else { this.cam = to; this.camTween = null; this.clampCam(); this.wake(); }
  }
  panBy(dx: number, dy: number) { this.camTween = null; this.cam.x += dx; this.cam.y += dy; this.clampCam(); this.wake(); }
  toWorld(x: number, y: number): [number, number] { return [(x - this.cam.x) / this.cam.zoom, (y - this.cam.y) / this.cam.zoom]; }

  // ---- animation ----------------------------------------------------------

  /** Remembers where pieces are drawn, so that a later change can be animated. */
  private capture(pieces: number[], q?: [number, number]) {
    this.place(performance.now());
    return pieces.map((id) => {
      const o = id * 5, a = this.vis[o], b = this.vis[o + 1], p = q ?? [this.pz.pieces[id].cx, this.pz.pieces[id].cy];
      return { id, qx: p[0], qy: p[1], x: a * p[0] - b * p[1] + this.vis[o + 2], y: b * p[0] + a * p[1] + this.vis[o + 3], r: Math.atan2(b, a), s: Math.hypot(a, b), screen: this.vis[o + 4] };
    });
  }
  private animate(pre: ReturnType<Play['capture']>, dur: number, delay: (i: number) => number = () => 0) {
    if (this.opt.calm) dur = Math.min(dur, 60);
    const now = performance.now();
    pre.forEach((f, i) => {
      const tray = this.game.group(f.id).tray ? 1 : 0, z = this.cam.zoom;
      let { x, y, s } = f;
      if (f.screen && !tray) { x = (x - this.cam.x) / z; y = (y - this.cam.y) / z; s /= z; }
      if (!f.screen && tray) { x = x * z + this.cam.x; y = y * z + this.cam.y; s *= z; }
      const d = this.opt.calm ? 0 : delay(i);
      this.an.set([now + d, dur, f.qx, f.qy, x, y, f.r, s, 1], f.id * 9);
      this.busyUntil = Math.max(this.busyUntil, now + d + dur);
    });
    this.wake();
  }

  /** Computes the drawn transform of every piece. */
  private place(now: number) {
    const { game, pz, vis, an, view } = this;
    const items = this.trayVisible() ? this.trayItems() : [];
    const at = new Map<number, number>();
    if (this.game.tray.length) items.forEach((p, i) => at.set(p, i));
    const ts = this.trayScale(), tb = this.trayBox();
    const heldId = this.held?.g.id ?? -1;
    const selId = this.selected !== null ? this.game.groupOf[this.selected] : -1;
    const st = (now - this.shakeAt) / 560, shake = st > 0 && st < 1 ? (Math.sin(st * 30) * (1 - st) * 7) / this.cam.zoom : 0;
    const pulse = 0.55 + 0.45 * Math.sin(now / 170);
    for (const g of game.groups.values()) {
      const [c, s] = cosSin(g.r);
      const slot = g.tray ? at.get(g.pieces[0]) : undefined;
      for (const id of g.pieces) {
        const p = pz.pieces[id], o = id * 5, k = id * 9;
        let a = c, b = s, tx = g.x, ty = g.y, screen = 0, alpha = 1;
        if (g.tray) {
          screen = 1; a = c * ts; b = s * ts;
          if (slot === undefined) { alpha = 0; tx = tb.x + tb.w / 2; ty = tb.y + tb.h / 2; }
          else {
            const [sx, sy] = this.slot(slot);
            tx = sx - (a * p.cx - b * p.cy); ty = sy - (b * p.cx + a * p.cy);
          }
        } else if (this.rimOnly && !p.rim && g.pieces.length === 1 && g.id !== heldId) alpha = 0.1;
        if (an[k + 8]) {
          const t = (now - an[k]) / an[k + 1];
          if (t >= 1) an[k + 8] = 0;
          else {
            const e = easeOut(Math.max(0, t)), qx = an[k + 2], qy = an[k + 3];
            const wx = a * qx - b * qy + tx, wy = b * qx + a * qy + ty;
            const r1 = Math.atan2(b, a), s1 = Math.hypot(a, b);
            let dr = r1 - an[k + 6];
            dr -= Math.round(dr / (2 * Math.PI)) * 2 * Math.PI;
            const r = an[k + 6] + dr * e, sc = an[k + 7] + (s1 - an[k + 7]) * e;
            const x = an[k + 4] + (wx - an[k + 4]) * e, y = an[k + 5] + (wy - an[k + 5]) * e;
            a = Math.cos(r) * sc; b = Math.sin(r) * sc;
            tx = x - (a * qx - b * qy); ty = y - (b * qx + a * qy);
          }
        }
        if (shake && this.shaken.has(g.id)) tx += shake;
        vis[o] = a; vis[o + 1] = b; vis[o + 2] = tx; vis[o + 3] = ty; vis[o + 4] = screen;
        const hint = (shake && this.shaken.has(g.id)) || this.hintPair && now < this.hintPair.until && (id === this.hintPair.a || id === this.hintPair.b);
        this.glow[id] = hint ? pulse : g.id === selId && g.id !== heldId ? 0.8 : 0;
        const fl = this.flashAt[id] ? 1 - (now - this.flashAt[id]) / 420 : 0;
        this.flash[id] = fl > 0 && fl <= 1 ? fl * fl : 0;
        if (this.flashAt[id] && now > this.flashAt[id] + 420) this.flashAt[id] = 0;
        view.setPiece(id, a, b, tx, ty, this.lift[id], this.glow[id], this.flash[id], alpha, screen === 1);
      }
    }
  }

  wake() {
    if (this.raf || this.disposed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }
  private tick = () => {
    this.raf = 0;
    const now = performance.now(), dt = Math.min(50, now - this.last);
    this.frames.push(now - this.last); if (this.frames.length > 240) this.frames.shift();
    this.last = now;
    let busy = now < this.busyUntil || !!this.hintPair;
    if (this.hintPair && now > this.hintPair.until) this.hintPair = null;

    if (this.camTween) {
      const { from, to, t0, dur } = this.camTween, t = Math.min(1, (now - t0) / dur), e = easeInOut(t);
      // zoom geometrically around the fixed point of the move, so it feels like one motion
      const zoom = from.zoom * (to.zoom / from.zoom) ** e;
      const k = Math.abs(to.zoom - from.zoom) < 1e-9 ? e : (zoom - from.zoom) / (to.zoom - from.zoom);
      this.cam = { zoom, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      if (t >= 1) { this.cam = { ...to }; this.camTween = null; }
      busy = true;
    }
    if (this.mode === 'idle' && Math.hypot(this.fling.x, this.fling.y) > 0.02) {
      this.cam.x += this.fling.x * dt; this.cam.y += this.fling.y * dt; this.clampCam();
      const f = Math.exp(-dt / 170); this.fling.x *= f; this.fling.y *= f; busy = true;
    }
    if (this.mode !== 'trayScroll') {
      const max = this.trayMax();
      if (Math.abs(this.trayFling) > 0.02) { this.trayScroll += this.trayFling * dt; this.trayFling *= Math.exp(-dt / 220); busy = true; }
      const goal = Math.max(0, Math.min(max, this.trayScroll));
      if (Math.abs(goal - this.trayScroll) > 0.3) { this.trayScroll += (goal - this.trayScroll) * (1 - Math.exp(-dt / 70)); busy = true; } else this.trayScroll = goal;
    }
    if (this.held) busy = this.edgeScroll(dt) || busy;
    for (let id = 0; id < this.lift.length; id++) {
      const goal = this.held && this.game.groupOf[id] === this.held.g.id && this.held.moved ? 1 : this.held && this.game.groupOf[id] === this.held.g.id ? 0.55 : 0;
      const d = goal - this.lift[id];
      if (Math.abs(d) > 0.01) { this.lift[id] += d * (1 - Math.exp(-dt / 55)); busy = true; } else this.lift[id] = goal;
      if (this.flashAt[id]) busy = true;
    }
    if (this.held && Math.abs((this.held.moved ? 1 : 0) - this.held.lift) > 0.01) {
      this.held.lift += ((this.held.moved ? 1 : 0) - this.held.lift) * (1 - Math.exp(-dt / 60)); busy = true; this.follow();
    }
    for (const [i, t0] of this.edgeAnim) {
      const t = Math.min(1, (now - t0) / 260);
      if (t < 0) { busy = true; continue; }
      this.view.setEdge(i, t); busy = true;
      if (t >= 1) this.edgeAnim.delete(i);
    }
    if (this.reliefTween) {
      const { from, to, t0, dur } = this.reliefTween, t = Math.min(1, Math.max(0, (now - t0) / dur));
      this.relief = from + (to - from) * easeInOut(t); busy = true;
      if (t >= 1) this.reliefTween = null;
    }
    if (this.view.fx.alive) { this.view.fx.step(dt); busy = true; }
    this.place(now);
    this.view.render(this.cam, this.look(), this.trayDraw(), this.held?.g.id ?? null, this.loupe());
    this.onFrame(this.handle());
    if (busy) this.raf = requestAnimationFrame(this.tick);
    else if (!this.ptrs.size && this.view.loose > 60) this.view.compact(this.order());
  };

  private look(): Look {
    return { cloth: this.opt.cloth, table: this.opt.table, dark: this.opt.dark, accent: ACCENT, guide: this.opt.guide * this.relief, relief: this.relief, backing: this.finished ? this.backing * this.relief : 1, shadows: this.opt.quality === 'high', board: this.relief };
  }
  private trayDraw() {
    if (!this.trayVisible()) return null;
    const b = this.trayBox(), items = this.trayItems(), s = this.item();
    const len = this.vertical() ? b.h : b.w;
    const from = Math.max(0, Math.floor((this.trayScroll - s) / s) * this.lanes()), to = Math.ceil((this.trayScroll + len + s) / s) * this.lanes();
    const heldPiece = this.held?.g.tray ? this.held.g.pieces[0] : -1;
    return { box: b, pieces: items.slice(from, to).filter((p) => p !== heldPiece) };
  }
  private loupe() {
    const h = this.held;
    const p = h && this.ptrs.get(h.id);
    if (!h || !p || !this.opt.touchAid || !p.touch || !h.moved || this.overTray(p.x, p.y)) return null;
    if (this.pz.cell * this.cam.zoom > 74) return null; // the piece is large enough to see around the finger
    const size = Math.min(150, this.W * 0.36);
    const left = p.x > this.W / 2;
    const box = { x: left ? this.insets.left + 10 : this.W - this.insets.right - size - 10, y: this.insets.top + 8, w: size, h: size, radius: 18 };
    const [px, py] = this.game.pivot(h.g);
    const near = h.g.pieces.length > 1 ? this.toWorld(p.x, p.y - this.touchGap(p)) : this.game.map(h.g, px, py);
    const zoom = 78 / this.pz.cell;
    return { box, cam: { zoom, x: size / 2 - near[0] * zoom, y: size / 2 - near[1] * zoom } };
  }
  loupeBox() { return this.loupe()?.box ?? null; }
  /** Screen position of the selected body, for the turn handle. */
  private handle(): Handle | null {
    if (this.selected === null || this.opt.rotation === 'none' || this.held) return null;
    const g = this.game.group(this.selected);
    if (g.tray || g.locked) return null;
    const [px, py] = this.game.pivot(g), o = g.pieces[0] * 5, v = this.vis;
    const x = (v[o] * px - v[o + 1] * py + v[o + 2]) * this.cam.zoom + this.cam.x, y = (v[o + 1] * px + v[o] * py + v[o + 3]) * this.cam.zoom + this.cam.y;
    let ext = 0;
    for (const id of g.pieces) ext = Math.max(ext, Math.hypot(this.pz.pieces[id].cx - px, this.pz.pieces[id].cy - py));
    return { x, y, r: Math.min(Math.min(this.W, this.H) * 0.34, Math.max(46, (ext + this.pz.cell * 0.85) * this.cam.zoom + 16)), angle: g.r };
  }

  /** Back to front: locked, joined bodies, then loose pieces on top. */
  private order(): Group[] {
    const rank = (g: Group) => (g.locked ? 0 : g.pieces.length > 1 ? 1 : 2);
    return [...this.game.groups.values()].filter((g) => !g.tray).sort((a, b) => rank(a) - rank(b) || a.z - b.z);
  }

  // ---- picking ------------------------------------------------------------

  private hit(x: number, y: number): number {
    const [wx, wy] = this.toWorld(x, y), list = this.order(), reach = this.pz.cell * 1.05;
    for (let i = list.length - 1; i >= 0; i--) {
      const g = list[i], [lx, ly] = this.game.unmap(g, wx, wy);
      for (const id of g.pieces) {
        const p = this.pz.pieces[id];
        if (this.rimOnly && !p.rim && g.pieces.length === 1) continue;
        if (Math.abs(p.cx - lx) < reach && Math.abs(p.cy - ly) < reach && insideOutline(this.view.mesh.outlines[id], lx, ly)) return id;
      }
    }
    return -1;
  }
  private pickAt(x: number, y: number, touch: boolean): number {
    const free = (id: number) => id >= 0 && !this.game.group(id).locked;
    const id = this.hit(x, y);
    if (free(id) || !touch) return free(id) ? id : -1;
    for (const d of [9, 17]) for (let k = 0; k < 8; k++) {
      const n = this.hit(x + Math.cos((k * Math.PI) / 4) * d, y + Math.sin((k * Math.PI) / 4) * d);
      if (free(n)) return n;
    }
    return -1;
  }
  private overTray(x: number, y: number) {
    if (!this.trayVisible()) return false;
    const b = this.trayBox();
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }
  private trayHit(x: number, y: number): number {
    const items = this.trayItems(), s = this.item() / 2;
    for (let i = 0; i < items.length; i++) { const [sx, sy] = this.slot(i); if (Math.abs(sx - x) < s && Math.abs(sy - y) < s) return items[i]; }
    return -1;
  }

  // ---- pointer input ------------------------------------------------------

  private block = (e: Event) => { if (e.cancelable) e.preventDefault(); };
  private local(e: PointerEvent | WheelEvent): [number, number] { const r = this.view.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  private down = (e: PointerEvent) => {
    if (this.finished || this.cutting || (e.pointerType === 'mouse' && e.button === 2)) return;
    const [x, y] = this.local(e), touch = e.pointerType !== 'mouse';
    try { this.view.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    this.ptrs.set(e.pointerId, { x, y, sx: x, sy: y, t: performance.now(), touch });
    this.fling = { x: 0, y: 0 }; this.trayFling = 0; this.camTween = null;
    if (this.ptrs.size === 1) {
      if (this.overTray(x, y)) { this.mode = 'tray'; this.trayPress = this.trayHit(x, y); }
      else {
        const id = e.button === 1 ? -1 : this.pickAt(x, y, touch);
        if (id >= 0) this.grab(id, e.pointerId, x, y); else this.mode = 'pan';
      }
    } else if (this.ptrs.size === 2) {
      const h = this.held;
      const quick = h && !h.moved && performance.now() - (this.ptrs.get(h.id)?.t ?? 0) < 220;
      if (h && this.opt.rotation !== 'none' && !quick) {
        const p = this.ptrs.get(h.id)!;
        this.twist = { id: e.pointerId, a: Math.atan2(y - p.y, x - p.x), r: h.g.r };
      } else if (!h || quick) { if (h) this.letGo(); this.startPinch(); }
    }
    this.wake();
  };

  private grab(piece: number, pointer: number, x: number, y: number) {
    const g = this.game.group(piece), [wx, wy] = this.toWorld(x, y), [px, py] = this.game.unmap(g, wx, wy);
    this.held = { g, id: pointer, px, py, x: g.x, y: g.y, r: g.r, fromTray: -1, moved: false, lift: 0, scale: 1, inside: false };
    this.game.mark();
    this.game.raise(g);
    this.view.bringUp(g.id, g.pieces);
    this.mode = 'drag';
    this.onEvent({ type: 'pick' });
  }
  private takeFromTray(piece: number, pointer: number, x: number, y: number) {
    const pre = this.capture([piece]), all = this.captureTray(piece);
    this.game.mark();
    const at = this.game.tray.indexOf(piece), g = this.game.group(piece), p = this.pz.pieces[piece];
    this.game.fromTray(piece);
    this.game.raise(g);
    this.held = { g, id: pointer, px: p.cx, py: p.cy, x: g.x, y: g.y, r: g.r, fromTray: at, moved: true, lift: 0, scale: 1, inside: false };
    this.view.bringUp(g.id, g.pieces);
    this.mode = 'drag';
    const ptr = this.ptrs.get(pointer); if (ptr) { ptr.x = x; ptr.y = y; }
    this.follow();
    this.animate(pre, 130); this.animate(all, 180);
    this.selected = null;
    this.onEvent({ type: 'pick' });
  }
  private captureTray(except = -1) { return this.capture(this.trayItems().filter((p) => p !== except)); }

  /** With a finger, small pieces float a little above it so they stay visible. */
  private touchGap(p: Ptr) {
    if (!p.touch || !this.opt.touchAid || !this.held) return 0;
    const size = this.held.g.pieces.length > 3 ? 200 : this.pz.cell * this.cam.zoom;
    return Math.max(0, Math.min(46, 92 - size * 0.62)) * this.held.lift;
  }
  private trailAt: [number, number] = [0, 0];
  private follow() {
    const h = this.held, p = h && this.ptrs.get(h.id);
    if (!h || !p) return;
    const [wx, wy] = this.toWorld(p.x, p.y - this.touchGap(p));
    if (this.opt.trailFx !== 'none' && !this.opt.calm && h.moved) { const d = Math.hypot(p.x - this.trailAt[0], p.y - this.trailAt[1]); this.view.fx.trail(this.opt.trailFx, wx, wy, 1 / this.cam.zoom, Math.min(120, d) * (this.opt.quality === 'low' ? 0.5 : 1)); }
    this.trailAt = [p.x, p.y];
    this.game.place(h.g, h.px, h.py, wx, wy);
  }

  private move = (e: PointerEvent) => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    // use every sample the device recorded since the last event for the fling speed
    const [x, y] = this.local(e), dx = x - p.x, dy = y - p.y, now = performance.now();
    p.x = x; p.y = y;
    const far = Math.hypot(x - p.sx, y - p.sy) > TAP;
    if (this.mode === 'drag' && this.held) {
      if (this.twist && e.pointerId === this.twist.id) {
        const o = this.ptrs.get(this.held.id)!;
        this.turnTo(this.twist.r + ((Math.atan2(y - o.y, x - o.x) - this.twist.a) * 180) / Math.PI);
      } else if (e.pointerId === this.held.id) {
        if (!this.held.moved && far) { this.held.moved = true; this.selected = null; if (this.held.fromTray < 0) this.peek(this.held.g.pieces, p.sx, p.sy); }
        if (this.held.moved) this.follow();
      }
    } else if (this.mode === 'pan') {
      this.cam.x += dx; this.cam.y += dy; this.clampCam();
      const dt = Math.max(1, now - p.t); p.t = now;
      this.fling.x = this.fling.x * 0.6 + (dx / dt) * 0.4; this.fling.y = this.fling.y * 0.6 + (dy / dt) * 0.4;
    } else if (this.mode === 'pinch' && this.pinch && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.cam.zoom = this.pinch.zoom * (d / this.pinch.d);
      const [lo, hi] = this.limits(); this.cam.zoom = Math.max(lo, Math.min(hi, this.cam.zoom));
      this.cam.x = mx - this.pinch.wx * this.cam.zoom; this.cam.y = my - this.pinch.wy * this.cam.zoom;
      this.clampCam();
    } else if (this.mode === 'tray') {
      const v = this.vertical(), along = Math.abs(v ? y - p.sy : x - p.sx), across = Math.abs(v ? x - p.sx : y - p.sy);
      const canScroll = this.trayMax() > 0;
      if (this.trayPress >= 0 && ((across > 9 && across > along * 0.7) || (far && (!canScroll || !p.touch)))) this.takeFromTray(this.trayPress, e.pointerId, x, y);
      else if (along > 9) { this.mode = 'trayScroll'; p.t = now; }
    }
    if (this.mode === 'trayScroll') {
      const d = this.vertical() ? dy : dx, max = this.trayMax();
      this.trayScroll -= this.trayScroll < 0 || this.trayScroll > max ? d * 0.4 : d;
      const dt = Math.max(1, now - p.t); p.t = now;
      this.trayFling = this.trayFling * 0.6 - (d / dt) * 0.4;
      if (!this.overTray(x, y) && this.trayPress >= 0) this.takeFromTray(this.trayPress, e.pointerId, x, y);
    }
    this.wake();
  };

  private up = (e: PointerEvent) => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    this.ptrs.delete(e.pointerId);
    if (this.twist && e.pointerId === this.twist.id) { this.twist = null; return; }
    const now = performance.now();
    if (this.mode === 'drag' && this.held && e.pointerId === this.held.id) {
      this.twist = null;
      if (this.held.moved) this.drop(p);
      else {
        const piece = this.held.g.pieces.length === 1 ? this.held.g.pieces[0] : this.hit(p.x, p.y);
        this.letGo();
        this.tap(piece < 0 ? null : piece, now);
      }
      this.mode = 'idle';
    } else if (this.mode === 'pan') {
      if (Math.hypot(p.x - p.sx, p.y - p.sy) < TAP) { this.selected = null; this.fling = { x: 0, y: 0 }; }
      if (now - p.t > 60 || this.opt.calm) this.fling = { x: 0, y: 0 };
      this.mode = 'idle';
    } else if (this.mode === 'pinch') {
      if (this.ptrs.size === 1) { this.mode = 'pan'; const o = [...this.ptrs.values()][0]; o.sx = o.x + 99; o.t = now; } else if (!this.ptrs.size) this.mode = 'idle';
      this.fling = { x: 0, y: 0 };
    } else if (this.mode === 'tray') { this.tap(this.trayPress < 0 ? null : this.trayPress, now); this.mode = 'idle'; }
    else if (this.mode === 'trayScroll') { if (now - p.t > 60) this.trayFling = 0; this.mode = 'idle'; }
    if (!this.ptrs.size) this.mode = 'idle';
    this.wake();
  };
  private cancel = (e: PointerEvent) => {
    this.ptrs.delete(e.pointerId);
    if (this.held && this.held.id === e.pointerId) this.letGo();
    this.twist = null;
    if (!this.ptrs.size) this.mode = 'idle';
    this.wake();
  };
  private menu = (e: MouseEvent) => {
    e.preventDefault();
    if (this.held) { this.turn(1); return; }
    const r = this.view.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const id = this.overTray(x, y) ? this.trayHit(x, y) : this.pickAt(x, y, false);
    if (id >= 0 && this.opt.rotation !== 'none' && !this.finished) { this.selected = id; this.turn(1); }
  };
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    const [x, y] = this.local(e), unit = e.deltaMode === 1 ? 30 : 1;
    if (this.held && this.opt.rotation !== 'none') {
      this.wheelTurn += e.deltaY * unit;
      if (Math.abs(this.wheelTurn) >= 60) { this.turn(this.wheelTurn > 0 ? 1 : -1, this.opt.rotation === 'free' ? 7.5 : undefined); this.wheelTurn = 0; }
    } else if (this.overTray(x, y)) {
      this.trayScroll = Math.max(0, Math.min(this.trayMax(), this.trayScroll + (e.deltaY + e.deltaX) * unit)); this.wake();
    } else this.zoomBy(Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0016)), x, y);
  };

  private startPinch() {
    const [a, b] = [...this.ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [wx, wy] = this.toWorld(mx, my);
    this.pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), zoom: this.cam.zoom, wx, wy };
    this.mode = 'pinch';
  }
  private edgeScroll(dt: number): boolean {
    const h = this.held, p = h && this.ptrs.get(h.id);
    if (!h?.moved || !p || this.overTray(p.x, p.y)) return false;
    const a = this.area(), m = 44, v = (d: number) => Math.min(1, Math.max(0, 1 - d / m)) ** 1.5;
    // only when the pointer is really being pushed against the edge, not right after grabbing near it
    let vx = v(p.x - a.x) - v(a.x + a.w - p.x), vy = v(p.y - a.y) - v(a.y + a.h - p.y);
    // A piece picked up at the rim or from the tray must come inside first; nothing moves while a second finger turns it.
    if (!vx && !vy) this.held!.inside = true;
    if (!this.held!.inside || this.twist) vx = vy = 0;
    if (!vx && !vy) return false;
    this.cam.x += vx * dt * 0.75; this.cam.y += vy * dt * 0.75; this.clampCam(); this.follow();
    return true;
  }

  get holding() { return !!this.held?.moved; }

  // ---- actions ------------------------------------------------------------

  /** Puts the held body back where it was; nothing happened. */
  private letGo() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    if (h.fromTray >= 0) { const pre = this.capture(h.g.pieces); this.view.remove(h.g.id); this.game.toTray(h.g.pieces[0], h.fromTray); this.animate(pre, 200); }
    else { const pre = this.capture(h.g.pieces, this.game.pivot(h.g)); h.g.x = h.x; h.g.y = h.y; h.g.r = h.r; if (h.moved) this.animate(pre, 160); }
    this.game.unmark();
    this.wake();
  }
  private tap(piece: number | null, now: number) {
    if (piece !== null && this.opt.rotation !== 'none' && this.lastTap.piece === piece && now - this.lastTap.t < 330) {
      this.selected = piece; this.turn(1); this.lastTap = { t: now, piece };
      return;
    }
    this.lastTap = { t: now, piece: piece ?? -1 };
    this.selected = piece !== null && this.selected === piece ? null : piece;
    if (piece === null) this.selected = null;
  }
  private drop(p: Ptr) {
    const h = this.held!;
    if (this.overTray(p.x, p.y) && h.g.pieces.length === 1) {
      const id = h.g.pieces[0], pre = this.capture([id]), all = this.captureTray();
      this.held = null;
      this.view.remove(h.g.id);
      this.game.toTray(id, this.trayIndexAt(p.x, p.y));
      this.animate(pre, 170); this.animate(all, 180);
      if (h.fromTray >= 0) this.game.unmark();
      this.onEvent({ type: 'tray' }); this.onChange();
      return;
    }
    this.stats.moves++;
    this.held = null;
    if (!this.settle(h.g, h.g.pieces)) {
      this.onEvent({ type: 'drop' });
      // joined bodies go under loose pieces so they never hide them
      if (h.g.pieces.length > 1) this.view.reorder(this.order());
      this.checkStrays();
    }
    if (h.fromTray >= 0) this.peek(h.g.pieces, p.x, p.y);
    this.onChange();
  }
  /** Someone was hiding under this piece. */
  private peek(pieces: number[], x: number, y: number) {
    if (this.hider < 0 || !pieces.includes(this.hider)) return;
    this.hider = -1; const [wx, wy] = this.toWorld(x, y); this.onEvent({ type: 'friend', x: wx, y: wy });
  }
  private trayIndexAt(x: number, y: number) {
    const items = this.trayItems();
    let best = this.game.tray.length, d = Infinity;
    items.forEach((p, i) => { const [sx, sy] = this.slot(i), k = Math.hypot(sx - x, sy - y); if (k < d) { d = k; best = this.game.tray.indexOf(p); } });
    return d < this.item() * 1.5 ? best : this.game.tray.length;
  }

  private settle(g: Group, active: number[]): boolean {
    const [t, a] = TOL[this.opt.tolerance], cell = this.pz.cell;
    // On a zoomed-out phone a few pixels must be enough, whatever that means in board units.
    const tol = Math.min(cell * 0.3, Math.max(cell * t, 9 / this.cam.zoom));
    this.place(performance.now());
    const before = new Map<number, ReturnType<Play['capture']>[0]>();
    const res = this.game.settle(g, { tol, angTol: this.opt.rotation === 'free' ? a : 1, boardSnap: this.opt.boardSnap });
    if (!res.joined.length && !res.locked) return false;
    // `vis` still holds the old picture: animate every body that jumped, rigidly.
    for (const m of res.moved) {
      const q: [number, number] = this.pivotOf(m.pieces);
      for (const id of m.pieces) if (!before.has(id)) {
        const o = id * 5, A = this.vis[o], B = this.vis[o + 1];
        before.set(id, { id, qx: q[0], qy: q[1], x: A * q[0] - B * q[1] + this.vis[o + 2], y: B * q[0] + A * q[1] + this.vis[o + 3], r: Math.atan2(B, A), s: Math.hypot(A, B), screen: 0 });
      }
    }
    this.animate([...before.values()], 85);
    this.celebrate(res, active);
    const now = performance.now(), contact = this.opt.calm ? 0 : 60;
    for (const i of res.joined) this.edgeAnim.set(i, now + contact);
    if (!this.opt.calm) {
      for (const id of active) this.flashAt[id] = now + contact;
      for (const i of res.joined) { const e = this.pz.edges[i]; this.flashAt[e.a] = this.flashAt[e.b] = now + contact; }
    }
    this.view.reorder(this.order());
    this.stats.joins += Math.max(1, res.moved.length - (res.locked ? 1 : 0));
    this.selected = null; this.hintPair = null;
    this.onEvent({ type: 'join', joined: res.moved.length, combo: this.combo, size: res.group.pieces.length, progress: this.game.progress(), locked: res.locked });
    if (res.complete) this.finish();
    this.wake();
    return true;
  }
  /** Effects along the cut lines that just closed. Quick successive joins make them bigger. */
  private celebrate(res: ReturnType<Game['settle']>, active: number[]) {
    const now = performance.now(), g = res.group, u = 1 / this.cam.zoom;
    this.combo = now - this.comboAt < 5000 ? this.combo + 1 : 1; this.comboAt = now;
    if (this.opt.calm) return;
    const seams: [number, number][][] = [];
    const line = (p: ArrayLike<number>) => { const l: [number, number][] = [], k = Math.max(2, Math.ceil(p.length / 28) * 2); for (let i = 0; i < p.length; i += k) l.push(this.game.map(g, p[i], p[i + 1])); return l; };
    const step = Math.max(1, Math.ceil(res.joined.length / 24));
    for (let i = 0; i < res.joined.length; i += step) seams.push(line(this.pz.edges[res.joined[i]].pts));
    if (!seams.length) for (const id of active.slice(0, 12)) seams.push(line(this.view.mesh.outlines[id]));
    const all = seams.flat(), x = all.reduce((s, p) => s + p[0], 0) / all.length, y = all.reduce((s, p) => s + p[1], 0) / all.length;
    const power = (this.opt.quality === 'low' ? 0.55 : 1) * Math.min(2.2, 0.85 + 0.13 * Math.min(7, this.combo) + (res.moved.length > 1 ? 0.25 : 0));
    this.view.fx.burst(this.opt.joinFx, { seams, x, y, u, power, delay: 0.06 });
    if (this.lucky >= 0 && res.joined.some((i) => this.pz.edges[i].a === this.lucky || this.pz.edges[i].b === this.lucky)) { const p = this.pz.pieces[this.lucky], [lx, ly] = this.game.map(g, p.cx, p.cy); this.lucky = -1; this.view.fx.coins(lx, ly, u); this.onEvent({ type: 'lucky', x: lx, y: ly }); }
  }
  /** Everything lies on the board but something is not joined: it must be in the wrong place, so say so. */
  private checkStrays() {
    const loose = [...this.game.groups.values()].filter((g) => !g.locked && g.pieces.length < this.pz.pieces.length / 2);
    if (this.game.tray.length || !loose.length || loose.length === this.game.groups.size || loose.length > 24) return;
    for (const g of loose) { const [px, py] = this.game.pivot(g), [x, y] = this.game.map(g, px, py); if (x < 0 || y < 0 || x > this.pz.w || y > this.pz.h) return; }
    this.shaken = new Set(loose.map((g) => g.id)); this.shakeAt = performance.now() + 160; this.busyUntil = Math.max(this.busyUntil, this.shakeAt + 620); this.wake();
    this.onEvent({ type: 'stray', count: loose.length });
  }
  toScreen(x: number, y: number): [number, number] { return [x * this.cam.zoom + this.cam.x, y * this.cam.zoom + this.cam.y]; }
  private pivotOf(pieces: number[]): [number, number] {
    let x = 0, y = 0;
    for (const id of pieces) { x += this.pz.pieces[id].cx; y += this.pz.pieces[id].cy; }
    return [x / pieces.length, y / pieces.length];
  }

  /** Turns the held or selected body by one step. */
  turn(dir: 1 | -1, step = STEP[this.opt.rotation] || 15) {
    if (this.opt.rotation === 'none' || this.finished) return;
    const g = this.held?.g ?? (this.selected !== null ? this.game.group(this.selected) : null);
    if (!g || g.locked) return;
    const q: [number, number] = this.held ? [this.held.px, this.held.py] : this.game.pivot(g);
    const pre = this.capture(g.pieces, q);
    if (!this.held) this.game.mark();
    this.game.rotate(g, dir * step, q);
    this.animate(pre, 150);
    this.stats.turns++;
    this.onEvent({ type: 'rotate' });
    if (!this.held) {
      if (!g.tray) { this.view.bringUp(g.id, g.pieces); this.settle(g, g.pieces); }
      this.onChange();
    }
  }
  private turnTo(deg: number) {
    const g = this.held!.g, step = STEP[this.opt.rotation];
    const goal = step ? this.twist!.r + Math.round((deg - this.twist!.r) / step) * step : deg;
    const d = ((goal - g.r) % 360 + 540) % 360 - 180;
    if (Math.abs(d) < 0.01) return;
    if (step) { this.turn(d > 0 ? 1 : -1, Math.abs(d)); return; }
    this.game.rotate(g, d, [this.held!.px, this.held!.py]);
    this.wake();
  }
  /** Dragging the round handle next to a selected piece. */
  handleStart() { if (this.selected !== null) { this.game.mark(); this.handleFrom = this.game.group(this.selected).r; } }
  private handleFrom = 0;
  handleTurn(delta: number) {
    if (this.selected === null) return;
    const g = this.game.group(this.selected), step = STEP[this.opt.rotation];
    const goal = this.handleFrom + (step ? Math.round(delta / step) * step : delta);
    const d = ((goal - g.r) % 360 + 540) % 360 - 180;
    if (Math.abs(d) < 0.01) return;
    if (step) { const q = this.game.pivot(g), pre = this.capture(g.pieces, q); this.game.rotate(g, d); this.animate(pre, 120); this.onEvent({ type: 'rotate' }); } else this.game.rotate(g, d);
    this.wake();
  }
  handleEnd() {
    if (this.selected === null) return;
    const g = this.game.group(this.selected);
    if (Math.abs(g.r - this.handleFrom) < 0.01) { this.game.unmark(); return; }
    this.stats.turns++;
    if (!g.tray) this.settle(g, g.pieces);
    this.onChange();
  }

  hint(): boolean {
    if (this.finished || this.held || this.cutting) return false;
    const h = this.game.hint(this.selected, this.rng);
    if (!h) return false;
    this.stats.hints++;
    if (this.rimOnly && !(this.pz.pieces[h.a].rim && this.pz.pieces[h.b].rim)) this.rimOnly = false;
    this.hintPair = { ...h, until: performance.now() + 4200 };
    this.guideHint(h.a, h.b);
    this.selected = null;
    const pts: [number, number][] = [];
    for (const id of [h.a, h.b]) {
      const g = this.game.group(id), p = this.pz.pieces[id];
      if (g.tray) { this.trayOpen = true; const i = this.trayItems().indexOf(id); this.trayScroll = Math.max(0, Math.min(this.trayMax(), (Math.floor(i / this.lanes()) - 1) * this.item())); }
      else pts.push(this.game.map(g, p.cx, p.cy));
    }
    // measured from where the view is heading, so a hint never cuts a movement short
    const a = this.area(), cam = this.camTween?.to ?? this.cam, m = this.pz.cell * 1.2;
    const off = pts.some(([x, y]) => { const sx = x * cam.zoom + cam.x, sy = y * cam.zoom + cam.y; return sx < a.x + 20 || sy < a.y + 20 || sx > a.x + a.w - 20 || sy > a.y + a.h - 20; });
    if (off) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m, x1 = Math.max(...xs) + m, y1 = Math.max(...ys) + m;
      // never closer than now, and no further than it takes to bring both pieces in
      const zoom = Math.min(cam.zoom, this.boxCam(x0, y0, x1, y1, 1).zoom), k = zoom / cam.zoom, mx = a.x + a.w / 2, my = a.y + a.h / 2;
      const into = (at: number, lo: number, hi: number, from: number, to: number) => at + Math.max(0, from - (lo * zoom + at)) - Math.max(0, hi * zoom + at - to);
      this.flyTo({ zoom, x: into(mx - (mx - cam.x) * k, x0, x1, a.x, a.x + a.w), y: into(my - (my - cam.y) * k, y0, y1, a.y, a.y + a.h) }, 420);
    }
    this.onEvent({ type: 'hint' }); this.onChange(); this.wake();
    return true;
  }

  /** Dots run from the loose piece to the place where it belongs. */
  private guideHint(a: number, b: number) {
    const A = this.game.group(a), B = this.game.group(b);
    if (this.opt.calm || A.tray || B.tray) return;
    const [go, stay, id] = B.locked || B.pieces.length > A.pieces.length ? [A, B, a] : [B, A, b], p = this.pz.pieces[id];
    const [x0, y0] = this.game.map(go, p.cx, p.cy), [x1, y1] = this.game.map(stay, p.cx, p.cy);
    this.view.fx.guide(x0, y0, x1, y1, 1 / this.cam.zoom);
  }

  undo() { this.travel(() => this.game.undo()); }
  redo() { this.travel(() => this.game.redo()); }
  private travel(go: () => boolean) {
    if (this.finished || this.held) return;
    const pre = this.capture(this.pz.pieces.map((p) => p.id));
    if (!go()) return;
    this.sync(pre, 220);
    this.onEvent({ type: 'drop' });
  }
  /** Redraws everything after a bulk change. */
  private sync(pre: ReturnType<Play['capture']>, ms: number, delay?: (i: number) => number) {
    this.edgeAnim.clear();
    this.pz.edges.forEach((_, i) => this.view.setEdge(i, this.game.closed(i) ? 1 : 0));
    this.selected = null; this.hintPair = null;
    this.view.compact(this.order());
    this.animate(pre, ms, delay);
    this.onChange();
  }
  /** Re-arranges loose pieces: mixed, or edge pieces nearest to the board. */
  arrange(kind: 'shuffle' | 'tidy') {
    if (this.finished || this.held) return;
    const pre = this.capture(this.pz.pieces.map((p) => p.id));
    this.game.mark();
    if (kind === 'shuffle') this.game.scatter(this.rng, this.viewAspect(), null);
    else {
      const loose = [...this.game.groups.values()].filter((g) => !g.locked && !g.tray && g.pieces.length === 1)
        .sort((a, b) => Number(this.pz.pieces[b.pieces[0]].rim) - Number(this.pz.pieces[a.pieces[0]].rim));
      this.game.slots(loose.length, this.viewAspect()).forEach(([x, y], i) => { const p = this.pz.pieces[loose[i].pieces[0]]; this.game.place(loose[i], p.cx, p.cy, x, y); });
    }
    this.sync(pre, 420, () => this.rng() * 160);
    this.fit('all');
    this.onEvent({ type: 'scatter' });
  }
  /** Puts all loose pieces into the tray, or takes them all out. */
  stow(into: boolean) {
    if (this.finished || this.held) return;
    const pre = this.capture(this.pz.pieces.map((p) => p.id));
    this.game.mark();
    if (into) { for (const g of [...this.game.groups.values()]) if (g.pieces.length === 1 && !g.locked) this.game.toTray(g.pieces[0]); this.trayOpen = true; }
    else {
      const out = new Set(this.game.tray);
      for (const p of [...this.game.tray]) this.game.fromTray(p);
      this.game.scatter(this.rng, this.viewAspect(), null, (p) => out.has(p));
    }
    this.sync(pre, 380, () => this.rng() * 200);
    this.fit(into ? 'board' : 'all');
    this.onEvent({ type: 'scatter' });
  }
  toggleTray(open = !this.trayOpen) { const old = this.area(); this.trayOpen = open; const a = this.area(); this.flyTo({ ...this.cam, x: this.cam.x + (a.x + a.w / 2 - old.x - old.w / 2), y: this.cam.y + (a.y + a.h / 2 - old.y - old.h / 2) }, 220); }
  toggleRim(on = !this.rimOnly) { this.rimOnly = on; this.trayScroll = 0; this.selected = null; this.wake(); }

  /** Shop preview: one piece flies in with its trail and snaps into the finished rest. */
  async demo(piece: number): Promise<boolean> {
    const g = this.game.group(piece), p = this.pz.pieces[piece], u = 1 / this.cam.zoom, run = ++this.demoRun;
    const from = [p.cx + this.pz.cell * 1.15, p.cy + this.pz.cell * 0.95], D = 760; let last: [number, number] | null = null;
    this.view.fx.clear();
    const mine = this.pz.edges.flatMap((e, i) => (e.b >= 0 ? [i] : [])), near = mine.filter((i) => this.pz.edges[i].a === piece || this.pz.edges[i].b === piece);
    for (const i of mine) this.view.setEdge(i, near.includes(i) ? 0 : 1);
    await new Promise<void>((done) => {
      const t0 = performance.now();
      const step = () => {
        if (this.disposed || run !== this.demoRun) return done();
        const t = Math.min(1, (performance.now() - t0) / D), e = easeInOut(t), x = from[0] + (p.cx - from[0]) * e, y = from[1] + (p.cy - from[1]) * e - Math.sin(e * Math.PI) * this.pz.cell * 0.55;
        this.game.place(g, p.cx, p.cy, x, y, 0);
        if (last && this.opt.trailFx !== 'none') this.view.fx.trail(this.opt.trailFx, x, y, u, Math.hypot(x - last[0], y - last[1]) / u);
        last = [x, y]; this.wake();
        if (t < 1) requestAnimationFrame(step); else done();
      };
      step();
    });
    if (this.disposed || run !== this.demoRun) return false;
    for (const i of near) this.view.setEdge(i, 1);
    this.view.fx.burst(this.opt.joinFx, { seams: near.map((i) => { const l: [number, number][] = [], q = this.pz.edges[i].pts; for (let k = 0; k < q.length; k += 6) l.push([q[k], q[k + 1]]); return l; }), x: p.cx, y: p.cy, u, power: 1.25, delay: 0 });
    this.wake();
    return true;
  }
  private demoRun = 0;

  // ---- opening and ending -------------------------------------------------

  /** The picture gets cut, then the pieces fly to the table or into the tray. */
  async intro(toTray: boolean) {
    const calm = this.opt.calm, wait = (ms: number) => new Promise((r) => setTimeout(r, calm ? Math.min(ms, 80) : ms));
    this.trayOpen = toTray; this.cutting = true;
    this.fit('board', 0);
    this.relief = 0;
    this.wake();
    await wait(450);
    if (this.disposed) return;
    this.reliefTween = { from: 0, to: 1, t0: performance.now(), dur: calm ? 60 : 620 };
    this.onEvent({ type: 'reveal' });
    this.wake();
    await wait(820);
    if (this.disposed) return;
    const all = this.pz.pieces.map((p) => p.id), pre = this.capture(all);
    this.game.scatter(this.rng, this.viewAspect(), this.opt.rotation); this.cutting = false;
    if (toTray) {
      const mix = all.slice().sort(() => this.rng() - 0.5);
      for (const p of mix) this.game.toTray(p);
    }
    this.view.compact(this.order());
    const spread = Math.min(700, 160 + all.length * 6);
    const lag = all.map(() => this.rng() * spread);
    this.animate(pre, 620, (i) => lag[i]);
    this.onEvent({ type: 'scatter' });
    this.fit(toTray ? 'board' : 'all', 900);
    await wait(spread + 640);
    this.onChange();
  }

  private finish() {
    this.setRunning(false);
    this.finished = true;
    const now = performance.now(), g = [...this.game.groups.values()][0];
    const last = this.pivotOf([g.pieces[g.pieces.length - 1]]), far = Math.hypot(this.pz.w, this.pz.h);
    const wave = this.opt.calm ? 0 : 700;
    window.setTimeout(() => {
      if (this.disposed) return;
      const pre = this.capture(g.pieces, [this.pz.w / 2, this.pz.h / 2]);
      g.x = g.y = g.r = 0; g.locked = true;
      this.animate(pre, 620);
      this.flyTo(this.boxCam(0, 0, this.pz.w, this.pz.h, 0.9), 700);
      const t = performance.now();
      if (wave) for (const p of this.pz.pieces) this.flashAt[p.id] = t + 420 + (Math.hypot(p.cx - last[0], p.cy - last[1]) / far) * wave;
      this.reliefTween = { from: 1, to: 0, t0: t + 520, dur: this.opt.calm ? 200 : 1100 };
      this.busyUntil = Math.max(this.busyUntil, t + 1700);
      this.wake();
    }, Math.max(0, 260 - (performance.now() - now)));
    this.onEvent({ type: 'complete' });
  }
  /** Shows or hides relief and cut lines on the finished picture. */
  setRelief(v: number) { this.reliefTween = { from: this.relief, to: v, t0: performance.now(), dur: this.opt.calm ? 40 : 300 }; this.wake(); }
  /** Where the finished picture is on screen, so the original can fade in exactly there. */
  boardRect() { return { x: this.cam.x, y: this.cam.y, w: this.pz.w * this.cam.zoom, h: this.pz.h * this.cam.zoom }; }

  /** A small picture of the current table for the list of saved games. */
  snapshot(): Promise<Blob | null> {
    const keep = this.cam;
    const sel = this.selected; this.selected = null;
    const pad = this.trayOpen; this.trayOpen = false;
    this.cam = this.boxCam(0, 0, this.pz.w, this.pz.h, 0.98);
    this.place(performance.now());
    this.view.render(this.cam, this.look(), null, null, null);
    const r = this.boardRect(), d = this.view.dpr, k = Math.min(1, 560 / Math.max(r.w, r.h) / d);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(r.w * d * k)); c.height = Math.max(1, Math.round(r.h * d * k));
    c.getContext('2d')!.drawImage(this.view.canvas, r.x * d, r.y * d, r.w * d, r.h * d, 0, 0, c.width, c.height);
    this.cam = keep; this.trayOpen = pad; this.selected = sel;
    this.wake();
    return new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
  }
}
