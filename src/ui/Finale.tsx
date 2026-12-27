import { useEffect, useRef } from 'react';
import { audio } from '../audio/audio.ts';
import { Fx, type FinaleFx } from '../render/fx.ts';
import { getSettings } from './store.ts';

/** The show after the last piece, on a canvas of its own above the finished picture. */
export function Finale({ kind, seconds = 8, hole, onEnd }: { kind: FinaleFx; seconds?: number; hole?: () => { x: number; y: number; w: number; h: number } | null; onEnd?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, low = getSettings().quality === 'low', d = Math.min(low ? 1 : 1.5, devicePixelRatio), W = c.clientWidth, H = c.clientHeight;
    c.width = Math.round(W * d); c.height = Math.round(H * d);
    const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) { onEnd?.(); return; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0);
    const fx = new Fx(gl, low ? 1400 : 2600);
    fx.finale(kind, W, H, seconds, low ? 0.55 : 1, (inMs, big) => audio.play('boom', { inMs, gain: big ? 0.9 : 0.5 }));
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      fx.step(Math.min(50, now - last)); last = now; fx.hole = hole?.() ?? null;
      gl.clear(gl.COLOR_BUFFER_BIT); if (fx.alive) { fx.draw({ x: 0, y: 0, zoom: 1 }, W, H); raf = requestAnimationFrame(step); } else onEnd?.();
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); setTimeout(() => { if (!c.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); }, 50); };
  }, []);
  return <canvas ref={ref} className="finale" aria-hidden="true" />;
}
