/**
 * Particle effects: one instanced quad per particle, every shape drawn by formula
 * in the fragment shader. Used on the board, for the finale and for shop previews.
 */
export const JOIN_FX = ['none', 'spark', 'petal', 'bubble', 'ink', 'pixel', 'bolt', 'flame', 'frost', 'galaxy', 'paw'] as const;
export const TRAIL_FX = ['none', 'star', 'soap', 'ember', 'rainbow'] as const;
export const FINALE_FX = ['confetti', 'storm', 'fireworks', 'gold', 'lantern', 'aurora', 'cosmos'] as const;
export type JoinFx = (typeof JOIN_FX)[number];
export type TrailFx = (typeof TRAIL_FX)[number];
export type FinaleFx = (typeof FINALE_FX)[number];

type RGB = readonly [number, number, number];
type Pt = readonly [number, number];
const enum S { Glow, Spark, Petal, Bubble, Square, Flake, Paper, Coin, Streak, Flame, Ink, Paw, Ring, Lantern, Line }

interface P {
  x: number; y: number; vx: number; vy: number; g: number; drag: number; t: number; life: number;
  s0: number; s1: number; rot: number; spin: number; wob: number; wf: number; ph: number; shape: S; c: RGB; a: number; add: number; st: number;
  /** Particles that circle a centre. */ orb?: { x: number; y: number; ang: number; rad: number; va: number; vr: number };
  /** Lands and bounces here. */ floor?: number; step?: number; hold?: boolean; end?: (p: P) => void; tick?: (p: P, dt: number) => void;
}
interface Bolt { pts: Pt[]; from: number; until: number; next: number; shape: Pt[]; w: number }

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as RGB;
const pal = (...h: string[]) => h.map(hex);
const GOLD = pal('#ffb300', '#ff8f00', '#ffd54a', '#fff3c4'), PINK = pal('#ff9ebb', '#ffc2d4', '#f7779b', '#ffe3ea'), NEON = pal('#ff2e88', '#00c2ff', '#7cf03a', '#ffd400', '#8c4bff'), ICE = pal('#7fd0ff', '#b8ecff', '#4aa8f0', '#e6f9ff'), NIGHT = pal('#8a5cff', '#ff5cc8', '#37b6ff', '#fff2b0', '#5cf0e0');
const INKS = [pal('#e4573d', '#f6a623', '#f7d35e'), pal('#2f6fd0', '#38b6c9', '#8fd3b6'), pal('#8d4fc4', '#e0559a', '#f7a8b8'), pal('#1f8f6b', '#8cc152', '#f0d058')];
const RAINBOW = pal('#ff4d4d', '#ff9f1c', '#ffd93d', '#3ecf6e', '#3aa0ff', '#9b5cff');
const PAPER = pal('#f4ab2b', '#e4674a', '#3c8f7c', '#fff6df', '#5c9ead', '#f285a5');

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 a_p; layout(location=1) in vec4 a_c; layout(location=2) in vec4 a_e;
uniform vec4 u_cam; uniform vec2 u_res; out vec2 v_p; out vec4 v_c; out vec4 v_e;
void main(){
  vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; v_p=q; v_c=a_c; v_e=a_e;
  float s=a_p.z*u_cam.z; vec2 k=q*vec2(s*a_e.z,s); float c=cos(a_p.w),d=sin(a_p.w);
  vec2 w=a_p.xy*u_cam.z+u_cam.xy+vec2(c*k.x-d*k.y,d*k.x+c*k.y);
  gl_Position=vec4(w.x/u_res.x*2.-1.,1.-w.y/u_res.y*2.,0.,1.);
}`;
const FS = `#version 300 es
precision highp float; in vec2 v_p; in vec4 v_c; in vec4 v_e; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
void main(){
  vec2 p=v_p; vec3 c=v_c.rgb; float a=0.,add=v_e.y,ph=v_e.w,d=length(p); int k=int(v_e.x+.5);
  float aa=fwidth(d)+1e-4;
  if(k==0){ a=exp(-d*d*4.5)*smoothstep(1.,.7,d); }
  else if(k==1){ float r=.014/(abs(p.x*p.y)+.014)*smoothstep(1.,.05,d); a=min(1.,r*1.2+exp(-d*d*26.)); c=mix(c,vec3(1.),exp(-d*d*14.)*.85); }
  else if(k==2){ vec2 q=p; q.x*=1.45-.42*q.y; float e=length(q)+.30*exp(-q.x*q.x*42.)*smoothstep(-.35,-1.,q.y); a=smoothstep(.93,.93-aa*2.5,e); c=mix(c*.80,mix(c,vec3(1.),.3),smoothstep(.9,-.7,p.y)); c-=.07*exp(-p.x*p.x*160.); }
  else if(k==3){ float ang=atan(p.y,p.x); vec3 ir=.5+.5*cos(6.283*(ang/6.283+d*.7+ph*.3+vec3(0.,.33,.67))); float ring=smoothstep(.74,.93,d)*smoothstep(1.,.955,d); float hl=smoothstep(.17,.04,length((p-vec2(-.4,-.46))*vec2(1.,1.4)))+.55*smoothstep(.1,.02,length(p-vec2(.46,.44))); a=clamp(ring*.85+.13*smoothstep(1.,.96,d)+hl,0.,1.); c=mix(mix(c,ir,.6),vec3(1.),clamp(hl,0.,1.)); }
  else if(k==4){ vec2 q=abs(p); a=step(max(q.x,q.y),.82); c=mix(c,vec3(1.),step(p.x+p.y,-.75)*.5); c*=1.-.28*step(.62,max(p.x,p.y)); }
  else if(k==5){ float g=atan(p.y,p.x),s=1.0472; g=abs(mod(g+s*.5,s)-s*.5); vec2 q=d*vec2(cos(g),sin(g)); float e=seg(q,vec2(0.),vec2(.94,0.)); e=min(e,seg(q,vec2(.36,0.),vec2(.53,.21))); e=min(e,seg(q,vec2(.60,0.),vec2(.74,.17))); e=min(e,abs(d-.2)); a=smoothstep(.055,.055-aa*1.4,e)+.16*exp(-e*14.)*smoothstep(1.,.7,d); c=mix(c,vec3(1.),smoothstep(.05,.0,e)*.45); }
  else if(k==6){ float f=cos(ph); vec2 q=p; q.y/=max(.12,abs(f)); a=smoothstep(.9,.9-aa*2.,max(abs(q.x)*1.5,abs(q.y))); a=max(a,smoothstep(.34,.34-aa*2.,length(q-vec2(.72,0.)))); c*=f>0.?1.08:.78; }
  else if(k==7){ float f=cos(ph); vec2 q=p; q.x/=max(.1,abs(f)); float r=length(q); a=smoothstep(.95,.95-aa*2.5,r); c=mix(vec3(.80,.48,.03),vec3(1.,.80,.22),smoothstep(-.9,.9,-p.y+p.x*.3)); c=mix(c,vec3(.72,.42,.02),smoothstep(.10,.05,abs(r-.70))); c+=vec3(1.,.9,.6)*exp(-pow((p.x+p.y)*2.6-f*3.,2.))*.6; if(abs(f)<.1) c=vec3(.75,.45,.05); }
  else if(k==8){ float u=p.x*.5+.5; float w=mix(.06,1.,u); a=exp(-pow(p.y/w,2.)*5.)*u*smoothstep(1.,.9,u); c=mix(c,vec3(1.),smoothstep(.8,1.,u)*exp(-p.y*p.y*14.)*.6); }
  else if(k==9){ vec2 q=p; float w=n(q*2.2+vec2(ph*9.,ph*5.+v_e.w)); q.x+=(w-.5)*.55*(1.-q.y*.5); float e=length(q*vec2(1.25+.45*(-q.y),.95)); a=smoothstep(.92,.25,e+w*.25); float hot=clamp(1.25-e*1.5-ph*.9,0.,1.); c=mix(mix(vec3(.86,.12,.03),vec3(1.,.50,.05),smoothstep(0.,.45,hot)),vec3(1.,.93,.55),smoothstep(.45,1.,hot)); }
  else if(k==10){ float g=atan(p.y,p.x); float r=.68+.16*n(vec2(cos(g),sin(g))*1.7+ph*17.)+.10*n(vec2(cos(g),sin(g))*4.6+ph*31.); float e=d/r; a=smoothstep(1.,.88-aa,e)*(.55+.45*smoothstep(.62,.95,e))*(.72+.42*n(p*3.4+ph*9.)); }
  else if(k==11){ float e=length((p-vec2(0.,.34))*vec2(1.,1.18))-.40; e=min(e,length((p-vec2(-.60,-.12))*vec2(1.2,.9))-.19); e=min(e,length((p-vec2(-.23,-.55))*vec2(1.25,.9))-.22); e=min(e,length((p-vec2(.23,-.55))*vec2(1.25,.9))-.22); e=min(e,length((p-vec2(.60,-.12))*vec2(1.2,.9))-.19); a=smoothstep(aa,-aa,e); }
  else if(k==12){ float w=.03+.13*(1.-ph); float z=(d-.88)/w; a=exp(-z*z*(z>0.?6.:1.6))*smoothstep(1.,.95,d); c=mix(c,vec3(1.),exp(-z*z*9.)*.45); }
  else if(k==14){ a=smoothstep(1.,.25,abs(p.y)); }
  else { vec2 q=p; float w=.56+.13*cos(q.y*2.1); float e=max(abs(q.x)-w,abs(q.y+.05)-.74); a=smoothstep(.02,-.02,e); float fl=.92+.08*sin(ph*7.); c=mix(vec3(.93,.28,.10),vec3(1.,.86,.45),exp(-dot(q-vec2(0.,.35),q-vec2(0.,.35))*2.2)*fl); c*=1.-.16*smoothstep(.05,.0,abs(fract(q.x*2.4+.5)-.5)-.02); float cap=smoothstep(.02,-.02,max(abs(q.x)-.44,abs(abs(q.y+.05)-.76)-.05)); c=mix(c,vec3(.35,.13,.06),cap); a=max(a,cap); }
  a*=v_c.a; o=vec4(c*a,a*(1.-add));
}`;
const SCENE_VS = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const SCENE_FS = `#version 300 es
precision highp float; uniform vec2 u_res; uniform float u_time,u_fade; uniform vec4 u_hole; uniform int u_kind; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
float fb(vec2 p){ return n(p)*.55+n(p*2.1+7.)*.28+n(p*4.3+3.)*.17; }
float stars(vec2 p,float s){ vec2 g=floor(p*s),f=fract(p*s)-.5; float r=h(g); vec2 q=(vec2(h(g+3.),h(g+9.))-.5)*.6; float tw=.55+.45*sin(u_time*(1.5+r*4.)+r*40.); return step(.86,r)*smoothstep(.09*r,.0,length(f-q))*tw; }
void main(){
  vec2 uv=gl_FragCoord.xy/u_res, p=(gl_FragCoord.xy-.5*u_res)/min(u_res.x,u_res.y); vec3 c=vec3(0.); float a=0.;
  if(u_kind==1){ a=.74; c=vec3(.02,.03,.09)*a; }
  else if(u_kind==2){
    a=.78; c=mix(vec3(.02,.05,.10),vec3(.02,.02,.07),uv.y)*a; c+=stars(p,16.)*vec3(.9,.95,1.)*uv.y;
    for(int i=0;i<4;i++){ float f=float(i); float x=p.x*1.25+f*3.1; float w=(fb(vec2(x*1.1+u_time*.10,f*5.+u_time*.07))-.5)*.75; float base=-.12+f*.10+w; float y=p.y-base; float ray=.45+.55*n(vec2((x+w)*15.+u_time*.5,f*9.)); float v=step(0.,y)*exp(-y*3.4)*smoothstep(0.,.05,y)*ray; vec3 k=mix(vec3(.12,1.,.55),mix(vec3(.25,.55,1.),vec3(.85,.25,1.),f/3.),clamp(y*1.9+f*.10,0.,1.)); c+=k*v*(.74-.10*f); }
  } else {
    a=.78; float r=length(p),t=u_time*.32; float g=atan(p.y,p.x); float arm=cos(g*2.-log(r+.04)*4.2+t*3.2); float dust=fb(vec2(cos(g+t-r*2.),sin(g+t-r*2.))*r*6.+2.); float v=pow(max(0.,arm*.5+.5),1.7)*exp(-r*2.5)*(.35+1.3*dust);
    c=vec3(.02,.01,.06)*a; c+=mix(vec3(1.,.42,.80),vec3(.28,.45,1.),smoothstep(.04,.62,r))*v*1.35; c+=vec3(1.,.87,.62)*exp(-r*r*62.)*1.25; mat2 m=mat2(cos(t*.4),-sin(t*.4),sin(t*.4),cos(t*.4)); c+=stars(m*p,15.)*vec3(.9,.93,1.)+stars(m*p+5.,29.)*vec3(1.,.85,.75)*.8;
  }
  // the finished picture stays lit: the sky only fills the space around it
  vec2 e=abs(gl_FragCoord.xy-u_hole.xy)-u_hole.zw; float lit=u_hole.z>0.?1.-.9*smoothstep(7.,-7.,max(e.x,e.y)):1.;
  if(u_hole.z>0.) c+=vec3(1.,.93,.8)*.30*exp(-max(0.,length(max(e,0.)))/26.)*step(0.,max(e.x,e.y));
  o=vec4(c*lit*u_fade,a*lit*u_fade);
}`;

export interface Burst { /** Joined cut lines in world units. */ seams: Pt[][]; x: number; y: number; /** World units per css pixel. */ u: number; power: number; delay: number }

const FLOATS = 12;
export class Fx {
  private parts: P[] = [];
  private bolts: Bolt[] = [];
  private jobs: { at: number; until: number; every: number; next: number; run: () => void }[] = [];
  private ribbon: { x: number; y: number; t: number }[] = [];
  private ribbonU = 1;
  private now = 0;
  private gl!: WebGL2RenderingContext;
  private prog!: WebGLProgram; private vao!: WebGLVertexArrayObject; private buf!: WebGLBuffer; private loc!: Record<'u_cam' | 'u_res', WebGLUniformLocation | null>;
  private scene: { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> } | null = null;
  private data: Float32Array;
  /** Picture area in css px that a night sky leaves free. */
  hole: { x: number; y: number; w: number; h: number } | null = null;
  private back = { kind: 0, fade: 0, until: 0 };
  private rnd = Math.random;

  constructor(gl: WebGL2RenderingContext, private max = 1400) { this.data = new Float32Array(max * FLOATS); this.init(gl); }
  private link(vs: string, fs: string) {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'fx shader'); gl.attachShader(p, s); }
    gl.linkProgram(p); return p;
  }
  /** Also called again after the browser took the graphics context away. */
  init(gl: WebGL2RenderingContext) {
    this.gl = gl; this.scene = null; this.prog = this.link(VS, FS);
    this.loc = { u_cam: gl.getUniformLocation(this.prog, 'u_cam'), u_res: gl.getUniformLocation(this.prog, 'u_res') };
    this.vao = gl.createVertexArray()!; this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
  }
  get alive() { return this.parts.length > 0 || this.bolts.length > 0 || this.jobs.length > 0 || this.ribbon.length > 0 || this.back.fade > 0 || this.now < this.back.until; }
  get count() { return this.parts.length; }
  clear() { this.parts = []; this.bolts = []; this.jobs = []; this.ribbon = []; this.back = { kind: 0, fade: 0, until: 0 }; }

  // ---- making particles ---------------------------------------------------
  private r(a: number, b: number) { return a + this.rnd() * (b - a); }
  private any<T>(l: readonly T[]): T { return l[Math.floor(this.rnd() * l.length)]; }
  private add(p: Partial<P> & { x: number; y: number; shape: S; c: RGB }, delay = 0) {
    if (this.parts.length >= this.max - 40) return;
    this.parts.push({ vx: 0, vy: 0, g: 0, drag: 0, t: -delay, life: 1, s0: 4, s1: 4, rot: 0, spin: 0, wob: 0, wf: 1, ph: this.rnd() * 6.283, a: 1, add: 0, st: 1, ...p });
  }
  private later(at: number, len: number, every: number, run: () => void) { this.jobs.push({ at: this.now + at, until: this.now + at + len, every, next: this.now + at, run }); }
  private onSeam(b: Burst): [number, number, number, number] {
    const s = this.any(b.seams), i = Math.floor(this.rnd() * (s.length - 1)), k = this.rnd(), [ax, ay] = s[i], [bx, by] = s[i + 1] ?? s[i], L = Math.hypot(bx - ax, by - ay) || 1, side = this.rnd() < 0.5 ? 1 : -1;
    return [ax + (bx - ax) * k, ay + (by - ay) * k, (-(by - ay) / L) * side, ((bx - ax) / L) * side];
  }

  /** The moment pieces lock together. Each kind moves, not only looks, differently. */
  burst(kind: JoinFx, b: Burst) {
    if (kind === 'none' || !b.seams.length) return;
    const { u, delay: d } = b, r = (a: number, z: number) => this.r(a, z), many = Math.min(2.4, b.power), n = (k: number) => Math.round(k * many);
    const ring = (c: RGB, to: number, life = 0.5, add = 0.3, a = 0.75) => this.add({ x: b.x, y: b.y, shape: S.Ring, c, s0: 8 * u, s1: to * u, life, a, add }, d);
    switch (kind) {
      case 'spark': {
        ring(GOLD[1], 96 + 26 * many, 0.55, 0.1);
        for (let i = 0; i < n(44); i++) { const [x, y, nx, ny] = this.onSeam(b), v = r(110, 560) * u; this.add({ x, y, vx: nx * v + r(-60, 60) * u, vy: ny * v + r(-90, 40) * u, g: 130 * u, drag: 4.2, shape: S.Spark, c: this.any(GOLD), s0: r(10, 27) * u, s1: 0, life: r(0.55, 1.3), spin: r(-3, 3), add: 0.12 }, d); }
        for (let i = 0; i < n(14); i++) { const q = (i / n(14)) * 6.283 + r(-0.1, 0.1), v = r(420, 700) * u; this.add({ x: b.x, y: b.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, drag: 5.5, shape: S.Streak, st: 4.5, rot: q, c: GOLD[i % 2], s0: 5 * u, s1: 1 * u, life: 0.5, add: 0.1 }, d); }
        for (let i = 0; i < n(7); i++) { const [x, y] = this.onSeam(b); this.add({ x, y, shape: S.Glow, c: GOLD[0], s0: r(10, 22) * u, s1: r(24, 38) * u, life: r(0.25, 0.4), a: 0.42, add: 0.3 }, d); }
        break;
      }
      case 'petal':
        for (let i = 0; i < n(40); i++) { const [x, y, nx] = this.onSeam(b); this.add({ x, y, vx: (nx * r(40, 270) + r(-70, 70)) * u, vy: r(-380, -60) * u, g: 190 * u, drag: 2.1, shape: S.Petal, c: this.any(PINK), s0: r(7, 16) * u, s1: r(7, 13) * u, life: r(1.6, 3), spin: r(-2.6, 2.6), rot: r(0, 6.28), wob: r(20, 62) * u, wf: r(1.6, 3.2), a: 0.96 }, d + r(0, 0.12)); }
        break;
      case 'bubble':
        for (let i = 0; i < n(26); i++) { const [x, y, nx] = this.onSeam(b), s = r(6, 27) * u; this.add({ x, y, vx: (nx * r(10, 130) + r(-20, 20)) * u, vy: r(-120, -24) * u, g: -40 * u, drag: 1.1, shape: S.Bubble, c: [0.75, 0.93, 1], s0: s * 0.25, s1: s, life: r(1.0, 2.3), wob: r(8, 24) * u, wf: r(2, 5), hold: true, end: (p) => { this.add({ x: p.x, y: p.y, shape: S.Ring, c: [0.45, 0.76, 0.95], s0: s, s1: s * 1.7, life: 0.2, a: 0.8, add: 0.2 }); for (let k = 0; k < 5; k++) { const q = r(0, 6.28); this.add({ x: p.x + Math.cos(q) * s, y: p.y + Math.sin(q) * s, vx: Math.cos(q) * 60 * u, vy: Math.sin(q) * 60 * u, g: 240 * u, shape: S.Glow, c: [0.4, 0.74, 0.96], s0: 3.6 * u, s1: 0.5 * u, life: 0.32 }); } } }, d + r(0, 0.4)); }
        break;
      case 'ink': {
        const set = this.any(INKS);
        for (let i = 0; i < n(9); i++) { const [x, y] = this.onSeam(b); this.add({ x: x + r(-9, 9) * u, y: y + r(-9, 9) * u, shape: S.Ink, c: this.any(set), s0: 4 * u, s1: r(30, 86) * u, life: r(1.5, 2.5), a: 0.52, rot: r(0, 6), ph: r(0, 1) }, d + i * 0.028); }
        for (let i = 0; i < n(20); i++) { const [x, y, nx, ny] = this.onSeam(b), v = r(60, 420) * u; this.add({ x, y, vx: nx * v, vy: ny * v, drag: 6.5, shape: S.Ink, c: this.any(set), s0: r(3, 8) * u, s1: r(4, 10) * u, life: r(1, 1.9), a: 0.72, ph: r(0, 1) }, d); }
        break;
      }
      case 'pixel': {
        const s = 5 * u;
        for (let i = 0; i < n(48); i++) { const [x, y, nx] = this.onSeam(b); this.add({ x, y, vx: (nx * r(40, 250) + r(-30, 30)) * u, vy: r(-440, -90) * u, g: 760 * u, shape: S.Square, c: this.any(NEON), s0: this.any([4, 5, 8]) * u, s1: 3 * u, life: r(0.7, 1.4), floor: b.y + r(34, 74) * u, step: s, hold: true }, d); }
        for (let q = 0; q < 16; q++) { const g = (q / 16) * 6.283, v = 210 * u; this.add({ x: b.x, y: b.y, vx: Math.cos(g) * v, vy: Math.sin(g) * v, drag: 1.4, shape: S.Square, c: NEON[q % 5], s0: 4.5 * u, s1: 4.5 * u, life: 0.42, step: s, hold: true }, d); }
        break;
      }
      case 'bolt': {
        ring([0.35, 0.6, 1], 85, 0.32, 0.4);
        for (const pts of b.seams.slice(0, 4)) this.bolts.push({ pts: [...pts], from: this.now + d, until: this.now + d + 0.55, next: 0, shape: [], w: u * 1.15 });
        for (let i = 0; i < Math.min(11, n(6)); i++) { const [x, y] = this.onSeam(b), q = r(0, 6.28), L = r(80, 190) * u; this.bolts.push({ pts: [[x, y], [x + Math.cos(q) * L, y + Math.sin(q) * L]], from: this.now + d + r(0, 0.28), until: this.now + d + r(0.3, 0.6), next: 0, shape: [], w: u * 0.8 }); }
        for (let i = 0; i < n(34); i++) { const [x, y, nx, ny] = this.onSeam(b), v = r(160, 640) * u, vx = nx * v + r(-90, 90) * u, vy = ny * v - r(0, 160) * u; this.add({ x, y, vx, vy, g: 620 * u, drag: 2.2, shape: S.Streak, st: 3.2, c: this.any(pal('#3f7bff', '#7fd4ff', '#b48cff')), s0: 4.4 * u, s1: 1.2 * u, life: r(0.45, 0.95), add: 0.1, tick: (p) => { p.rot = Math.atan2(p.vy, p.vx); } }, d); }
        break;
      }
      case 'flame':
        this.later(d, 0.75, 0.016, () => { for (let i = 0; i < Math.ceil(2 * many); i++) { const [x, y] = this.onSeam(b); this.add({ x, y, vx: r(-14, 14) * u, vy: r(-175, -60) * u, g: -90 * u, shape: S.Flame, c: [1, 0.6, 0.1], s0: r(11, 24) * u, s1: r(1, 4) * u, life: r(0.4, 0.85), a: 0.92, add: 0.15, ph: r(0, 1), wob: 8 * u, wf: 9 }); } });
        this.later(d, 0.8, 0.02, () => { const [x, y] = this.onSeam(b); this.add({ x, y, vx: r(-50, 50) * u, vy: r(-290, -100) * u, g: -20 * u, drag: 0.8, shape: S.Glow, c: this.any(pal('#ff7a1a', '#ffb52e', '#ff4d1a')), s0: r(3, 5) * u, s1: 1 * u, life: r(0.8, 1.6), wob: 26 * u, wf: 6, add: 0.2 }); });
        break;
      case 'frost':
        ring(ICE[2], 120, 0.7, 0.05);
        for (let i = 0; i < n(14); i++) { const [x, y, nx, ny] = this.onSeam(b), s = r(13, 38) * u, o = r(0, 62) * u; this.add({ x: x + nx * o, y: y + ny * o, shape: S.Flake, c: this.any(pal('#3f9be8', '#66bdf5', '#8ed6ff')), s0: s * 0.05, s1: s, life: r(1, 1.7), rot: r(0, 6), spin: r(-0.5, 0.5), a: 0.98, hold: true, tick: (p) => { if (p.t > p.life * 0.72) p.vy += 26 * u * 0.05; } }, d + i * 0.022); }
        for (let i = 0; i < n(34); i++) { const [x, y, nx, ny] = this.onSeam(b), v = r(60, 330) * u; this.add({ x, y, vx: nx * v, vy: ny * v, g: 36 * u, drag: 2, shape: this.rnd() < 0.5 ? S.Flake : S.Spark, c: this.any(ICE), s0: r(5, 9) * u, s1: r(2, 5) * u, life: r(1, 2.1), spin: r(-2, 2), wob: 15 * u, wf: 2 }, d); }
        break;
      case 'galaxy':
        this.add({ x: b.x, y: b.y, shape: S.Glow, c: [0.52, 0.30, 1], s0: 20 * u, s1: 165 * u, life: 1.4, a: 0.55, add: 0.1 }, d); this.add({ x: b.x, y: b.y, shape: S.Spark, c: [1, 0.72, 0.95], s0: 60 * u, s1: 6 * u, life: 0.9, spin: 1.6, add: 0.5 }, d);
        for (let i = 0; i < n(110); i++) { const arm = i % 3, rad = r(0.08, 1) ** 0.8; this.add({ x: b.x, y: b.y, shape: this.rnd() < 0.3 ? S.Spark : S.Glow, c: this.any(NIGHT), s0: r(4, 11) * u, s1: r(1, 3) * u, life: r(1.1, 2.1), add: 0.05, orb: { x: b.x, y: b.y, ang: arm * 2.094 + rad * 3.4 + r(-0.24, 0.24), rad: 6 * u, va: r(3.2, 4.2) / (0.5 + rad), vr: rad * 215 * u * (0.7 + 0.2 * many) } }, d); }
        break;
      case 'paw': {
        const dir = r(0, 6.28), c = this.any(pal('#c46a3a', '#6a4a3c', '#e08a52'));
        for (let i = 0; i < 9; i++) { const L = (18 + i * 21) * u, side = (i % 2 ? 1 : -1) * 8 * u, a = dir + Math.sin(i * 0.5) * 0.25; this.add({ x: b.x + Math.cos(a) * L - Math.sin(a) * side, y: b.y + Math.sin(a) * L + Math.cos(a) * side, shape: S.Paw, c, s0: 12 * u, s1: 10 * u, rot: a + Math.PI / 2, life: 1.7, a: 0.9 }, d + i * 0.09); }
        break;
      }
    }
  }
  /** A lucky piece: a fountain of coins. */
  coins(x: number, y: number, u: number, n = 22, delay = 0.06) {
    for (let i = 0; i < n; i++) this.add({ x, y, vx: this.r(-170, 170) * u, vy: this.r(-460, -200) * u, g: 900 * u, shape: S.Coin, c: GOLD[0], s0: this.r(8, 12) * u, s1: 9 * u, life: this.r(0.9, 1.3), hold: true, tick: (p, dt) => { p.ph += dt * 13; } }, delay + this.r(0, 0.1));
    for (let i = 0; i < n; i++) this.add({ x, y, vx: this.r(-220, 220) * u, vy: this.r(-280, 120) * u, drag: 3, shape: S.Spark, c: this.any(GOLD), s0: this.r(8, 18) * u, s1: 0, life: this.r(0.5, 1), add: 0.35 }, delay);
  }
  /** Points the way from one piece to where it belongs. */
  guide(ax: number, ay: number, bx: number, by: number, u: number) {
    const L = Math.hypot(bx - ax, by - ay) / u, n = Math.min(34, Math.max(5, Math.round(L / 17)));
    for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) { const t = i / n, h = Math.sin(t * Math.PI) * Math.min(46, L * 0.13) * u; this.add({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t - h, shape: S.Glow, c: hex('#f08a00'), s0: 7.5 * u, s1: 2 * u, life: 0.75 }, 0.12 + k * 0.95 + t * 0.55); }
  }

  /** Emits behind a dragged piece. `dist` is how far it moved, in css px. */
  trail(kind: TrailFx, x: number, y: number, u: number, dist: number) {
    if (kind === 'none') return;
    const r = (a: number, z: number) => this.r(a, z);
    if (kind === 'rainbow') { this.ribbonU = u; const l = this.ribbon[this.ribbon.length - 1]; if (!l || Math.hypot(l.x - x, l.y - y) > 3 * u) this.ribbon.push({ x, y, t: this.now }); if (this.ribbon.length > 60) this.ribbon.shift(); return; }
    this.owed = Math.min(8, this.owed + dist / (kind === 'soap' ? 26 : kind === 'ember' ? 7 : 12));
    for (; this.owed >= 1; this.owed--) {
      const px = x + r(-15, 15) * u, py = y + r(-15, 15) * u;
      if (kind === 'star') this.add({ x: px, y: py, vx: r(-18, 18) * u, vy: r(-10, 36) * u, g: 46 * u, shape: S.Spark, c: GOLD[this.rnd() < 0.5 ? 0 : 1], s0: r(8, 19) * u, s1: 0, life: r(0.5, 1.15), spin: r(-3, 3), add: 0.05 });
      else if (kind === 'soap') { const s = r(4, 12) * u; this.add({ x: px, y: py, vx: r(-16, 16) * u, vy: r(-58, -14) * u, shape: S.Bubble, c: [0.8, 0.94, 1], s0: s * 0.4, s1: s, life: r(0.8, 1.7), wob: 14 * u, wf: 4, hold: true }); }
      else { this.add({ x: px, y: py, vx: r(-20, 20) * u, vy: r(-82, -16) * u, shape: S.Flame, c: [1, 0.6, 0.1], s0: r(6, 13) * u, s1: 1 * u, life: r(0.3, 0.6), add: 0.35, ph: r(0, 1) }); if (this.rnd() < 0.4) this.add({ x: px, y: py, vx: r(-40, 40) * u, vy: r(-130, -40) * u, shape: S.Glow, c: hex('#ff7a1a'), s0: 3 * u, s1: 1 * u, life: r(0.5, 1.1), wob: 18 * u, wf: 6 }); }
    }
  }
  private owed = 0;
  private cssW = 1;

  // ---- the finale ---------------------------------------------------------
  /** Fills a w×h area in css px. `sound` is told when something goes bang. */
  finale(kind: FinaleFx, w: number, h: number, seconds = 7, dense = 1, sound: (inMs: number, big: boolean) => void = () => {}) {
    const r = (a: number, z: number) => this.r(a, z), T = seconds, area = Math.min(1.7, Math.max(0.5, (w * h) / 900000)) * dense, night = (k: number) => { this.back = { kind: k, fade: this.back.fade, until: this.now + T }; };
    switch (kind) {
      case 'confetti':
        for (const side of [0, 1]) for (let i = 0; i < 130 * area; i++) this.add({ x: side ? w + 8 : -8, y: h * 0.78, vx: (side ? -1 : 1) * r(0.2, 1.15) * w * 1.05, vy: -r(0.7, 1.65) * h, g: h * 0.95, drag: 1.5, shape: S.Paper, c: this.any(PAPER), s0: r(6, 15), s1: r(6, 13), life: r(2.6, 4.4), rot: r(0, 6), spin: r(-4, 4), wob: r(10, 40), wf: r(1, 3), hold: true, tick: (p, dt) => { p.ph += dt * 7; } }, r(0, 0.25));
        this.later(0.6, T - 3.2, 0.022 / area, () => this.add({ x: r(0, w), y: -14, vy: r(70, 170), shape: S.Paper, c: this.any(PAPER), s0: r(5, 11), s1: r(5, 11), life: r(3.4, 5), rot: r(0, 6), spin: r(-3, 3), wob: r(16, 46), wf: r(1, 2.6), hold: true, tick: (p, dt) => { p.ph += dt * 6; } }));
        break;
      case 'storm':
        this.later(0, T - 2.4, 0.0075 / area, () => { const z = r(0.35, 1.6), gust = 0.75 + 0.5 * Math.sin(this.now * 1.5); this.add({ x: r(-0.45, 0.9) * w, y: -20, vx: (110 + 190 * gust) * z, vy: r(110, 215) * z, shape: S.Petal, c: this.any(PINK), s0: 10 * z, s1: 10 * z, life: r(2.6, 4.6), rot: r(0, 6), spin: r(-3.4, 3.4), wob: r(26, 90), wf: r(0.9, 2.3), a: z > 1.3 ? 0.8 : 1, hold: true }); });
        this.later(0.9, 0.5, 0.006 / area, () => { const q = r(0, 6.28), v = r(0.2, 1) * Math.min(w, h); this.add({ x: w / 2, y: h * 0.5, vx: Math.cos(q) * v, vy: Math.sin(q) * v, drag: 1.7, g: 46, shape: S.Petal, c: this.any(PINK), s0: r(6, 15), s1: r(6, 13), life: r(1.7, 3.3), rot: r(0, 6), spin: r(-6, 6), wob: 40, wf: 2, hold: true }); });
        break;
      case 'fireworks': {
        night(1);
        const shell = (at: number, x: number, y: number, size: number, style: number) => {
          const up = 0.72, y0 = h + 10; sound((at + up) * 1000, size > 1.05);
          this.add({ x, y: y0, vy: (-2 * (y0 - y)) / up, g: (2 * (y0 - y)) / up / up, shape: S.Streak, st: 5, rot: -Math.PI / 2, c: hex('#ffd9a0'), s0: 4, s1: 2, life: up, add: 0.85, hold: true, tick: (p) => { if (this.rnd() < 0.6) this.add({ x: p.x + r(-2, 2), y: p.y, vy: 36, shape: S.Glow, c: hex('#ffb35c'), s0: 2.6, s1: 0.5, life: 0.4, add: 0.9 }); }, end: (p) => {
            const c = this.any(NEON.concat(GOLD.slice(1, 3), ICE.slice(0, 1))), c2 = this.any(NEON), R = Math.min(w, h) * 0.95 * size, k = Math.round(120 * Math.min(1.2, area));
            this.add({ x: p.x, y: p.y, shape: S.Glow, c, s0: R * 0.12, s1: R * 0.75, life: 0.6, a: 0.34, add: 1 });
            for (let i = 0; i < k; i++) {
              const q = style === 1 || style === 2 ? (i / k) * 6.283 : r(0, 6.283), ringed = style === 1 ? 1 : Math.sqrt(this.rnd()), heart = style === 2, hx = (16 * Math.sin(q) ** 3) / 17, hy = -(13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) / 17;
              this.add({ x: p.x, y: p.y, vx: (heart ? hx : Math.cos(q) * ringed) * R, vy: (heart ? hy : Math.sin(q) * ringed) * R, g: 64, drag: 1.9, shape: S.Streak, st: 9, c: i % 3 ? c : c2, s0: 3.4, s1: 1.8, life: r(1.3, 2.3), add: 0.9, tick: (s, dt) => { s.rot = Math.atan2(s.vy, s.vx); s.st = 2.5 + Math.hypot(s.vx, s.vy) / 34; if (style === 3 && s.t > 0.55 && this.rnd() < dt * 5) this.add({ x: s.x, y: s.y, vx: r(-26, 26), vy: r(-26, 26), g: 40, shape: S.Spark, c: hex('#ffe9a8'), s0: r(5, 10), s1: 0, life: 0.42, add: 1 }); } });
            }
          } }, at);
        };
        const n = Math.max(5, Math.round((T - 2) * 2.3)); for (let i = 0; i < n; i++) shell(0.1 + i * 0.4 + r(0, 0.22), r(0.12, 0.88) * w, r(0.14, 0.46) * h, r(0.62, 1.05), i % 4);
        for (let i = 0; i < 4; i++) shell(0.1 + n * 0.4 + i * 0.09, w * (0.2 + i * 0.2), h * r(0.18, 0.36), 1.12, i === 1 ? 3 : 0);
        break;
      }
      case 'gold':
        this.later(0, T - 2.2, 0.03 / area, () => { const z = r(0.6, 1.5); this.add({ x: r(0, w), y: -20, vy: r(150, 330), g: 620, shape: S.Coin, c: GOLD[0], s0: 13 * z, s1: 13 * z, life: r(2, 3.2), spin: r(-1, 1), floor: h - r(6, 34), hold: true, tick: (p, dt) => { p.ph += dt * (9 + z * 3); } }); });
        this.later(0, T - 1.6, 0.028 / area, () => this.add({ x: r(0, w), y: r(0, h), shape: S.Spark, c: this.any(GOLD), s0: 0, s1: r(9, 27), life: r(0.35, 0.8), spin: r(-1.4, 1.4), add: 0.45 }));
        for (let i = 0; i < 26 * area; i++) this.add({ x: w / 2, y: h * 0.55, vx: r(-0.7, 0.7) * w, vy: -r(0.8, 1.7) * h, g: h * 2, shape: S.Coin, c: GOLD[0], s0: r(10, 20), s1: 14, life: 2.1, hold: true, tick: (p, dt) => { p.ph += dt * 12; } }, r(0, 0.2));
        break;
      case 'lantern':
        night(1);
        this.later(0, T - 3.2, 0.13 / area, () => { const z = r(0.3, 1.25), x = r(-0.05, 1.05) * w, y = h + 50, life = r(5, 7), base = { x, y, vx: r(5, 20) * z, vy: -r(0.13, 0.24) * h * (0.5 + z * 0.6), wob: 16 * z, wf: r(0.6, 1.1), ph: r(0, 6), life, hold: true }; this.add({ ...base, shape: S.Glow, c: hex('#ff8a2b'), s0: 72 * z, s1: 72 * z, a: 0.5, add: 1 }); this.add({ ...base, shape: S.Lantern, c: hex('#ffb35c'), s0: 25 * z, s1: 23 * z, a: 0.45 + 0.55 * Math.min(1, z) }); });
        this.later(0, T - 1.6, 0.07, () => this.add({ x: r(0, w), y: h + 5, vx: r(-10, 20), vy: r(-150, -60), shape: S.Glow, c: hex('#ffb35c'), s0: r(1.5, 3.5), s1: 1, life: r(2, 4), wob: 30, wf: 1.6, add: 1 }));
        break;
      case 'aurora':
        night(2);
        this.later(0.4, T - 1.6, 0.05 / area, () => this.add({ x: r(0, w), y: r(0, h * 0.85), vy: -r(6, 26), shape: S.Spark, c: this.any(pal('#8dffd0', '#9fc4ff', '#e3a8ff')), s0: 0, s1: r(6, 18), life: r(0.7, 1.6), add: 1 }));
        break;
      case 'cosmos':
        night(3);
        this.later(0.2, T - 1.4, 0.014 / area, () => { const q = r(0, 6.28), v = r(0.16, 0.6) * Math.max(w, h); this.add({ x: w / 2 + Math.cos(q) * 24, y: h / 2 + Math.sin(q) * 24, vx: Math.cos(q) * v * 0.3, vy: Math.sin(q) * v * 0.3, drag: -1.5, shape: S.Streak, st: 5, rot: q, c: this.any(NIGHT), s0: 0.6, s1: 3.6, life: r(1, 1.7), add: 1 }); });
        this.later(0.7, T - 2.4, 1.1, () => { const x = r(0.1, 0.9) * w, y = r(0, 0.4) * h, q = r(0.35, 0.75); this.add({ x, y, vx: Math.cos(q) * w * 0.85, vy: Math.sin(q) * w * 0.85, shape: S.Streak, st: 20, rot: q, c: [0.85, 0.93, 1], s0: 5, s1: 2, life: 0.75, add: 1 }); });
        break;
    }
  }

  // ---- time ---------------------------------------------------------------
  step(ms: number) {
    const dt = Math.min(50, ms) / 1000; this.now += dt;
    for (const j of this.jobs) { let guard = 0; while (this.now >= j.next && j.next < j.until && guard++ < 24) { j.run(); j.next += j.every; } }
    this.jobs = this.jobs.filter((j) => this.now < j.until);
    const list = this.parts, keep: P[] = [];
    this.parts = keep;
    for (const p of list) {
      p.t += dt;
      if (p.t < 0) { keep.push(p); continue; }
      if (p.t >= p.life) { p.end?.(p); continue; }
      if (p.orb) { const o = p.orb; o.ang += o.va * dt; o.rad += o.vr * dt * Math.max(0, 1 - p.t / p.life); p.x = o.x + Math.cos(o.ang) * o.rad; p.y = o.y + Math.sin(o.ang) * o.rad * 0.72; }
      else {
        const f = Math.exp(-p.drag * dt); p.vy += p.g * dt; p.vx *= f; p.vy *= f;
        p.x += p.vx * dt + (p.wob ? Math.cos(p.t * p.wf + p.ph) * p.wob * dt * p.wf * 0.6 : 0); p.y += p.vy * dt;
        if (p.floor !== undefined && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.45; p.vx *= 0.7; }
      }
      p.rot += p.spin * dt; p.tick?.(p, dt); keep.push(p);
    }
    for (const b of this.bolts) if (this.now >= b.from && this.now >= b.next) { b.next = this.now + 0.045; b.shape = jag(b.pts, b.w * 17, this.rnd); }
    this.bolts = this.bolts.filter((b) => this.now < b.until);
    while (this.ribbon.length && this.now - this.ribbon[0].t > 0.5) this.ribbon.shift();
    const goal = this.now < this.back.until - 1.2 ? 1 : 0; this.back.fade = Math.max(0, Math.min(1, this.back.fade + (goal ? dt / 0.6 : -dt / 1.2))); if (!goal && this.back.fade <= 0) this.back.until = 0;
  }

  draw(cam: { x: number; y: number; zoom: number }, w: number, h: number) {
    const gl = this.gl, d = this.data; let n = 0; this.cssW = w;
    const put = (x: number, y: number, s: number, rot: number, c: RGB, a: number, shape: S, add: number, st: number, ph: number) => { if (n >= this.max) return; const o = n++ * FLOATS; d[o] = x; d[o + 1] = y; d[o + 2] = s; d[o + 3] = rot; d[o + 4] = c[0]; d[o + 5] = c[1]; d[o + 6] = c[2]; d[o + 7] = a; d[o + 8] = shape; d[o + 9] = add; d[o + 10] = st; d[o + 11] = ph; };
    const line = (ax: number, ay: number, bx: number, by: number, wd: number, c: RGB, a: number, add: number) => { const L = Math.hypot(bx - ax, by - ay); if (L > 0) put((ax + bx) / 2, (ay + by) / 2, wd, Math.atan2(by - ay, bx - ax), c, a, S.Line, add, (L * 0.5 + wd * 0.35) / wd, 0); };
    if (this.back.fade > 0) this.drawScene();
    if (this.ribbon.length > 1) for (let i = 1; i < this.ribbon.length; i++) {
      const a = this.ribbon[i - 1], b = this.ribbon[i], k = 1 - (this.now - b.t) / 0.5, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, W = 5 * this.ribbonU * (0.35 + 0.65 * k);
      RAINBOW.forEach((c, j) => { const o = (j - 2.5) * W; line(a.x + nx * o, a.y + ny * o, b.x + nx * o, b.y + ny * o, W * 0.62, c, k * 0.9, 0.05); });
    }
    for (const p of this.parts) {
      if (p.t < 0) continue;
      const k = p.t / p.life, e = p.s1 > p.s0 ? 1 - (1 - k) ** 3 : k, s = p.s0 + (p.s1 - p.s0) * e, a = p.a * (p.hold ? Math.min(1, (1 - k) * 6) : Math.min(1, (1 - k) * 1.7)) * Math.min(1, p.t * 24 + 0.2);
      const q = p.step; // the pixel effect moves on a coarse grid
      put(q ? Math.round(p.x / q) * q : p.x, q ? Math.round(p.y / q) * q : p.y, s, q ? 0 : p.rot, p.c, a, p.shape, p.add, p.st * (p.shape === S.Petal ? 0.45 + 0.55 * Math.abs(Math.cos(p.t * 3 + p.ph)) : 1), p.shape === S.Ring || p.shape === S.Flame ? k : p.shape === S.Lantern ? p.t : p.ph);
    }
    for (const b of this.bolts) if (this.now >= b.from) for (let i = 1; i < b.shape.length; i++) { const [ax, ay] = b.shape[i - 1], [bx, by] = b.shape[i], f = 0.5 + 0.5 * this.rnd(); line(ax, ay, bx, by, 6.5 * b.w, [0.25, 0.45, 1], 0.28 * f, 0.2); line(ax, ay, bx, by, 3 * b.w, [0.35, 0.68, 1], 0.85 * f, 0.1); line(ax, ay, bx, by, 1.3 * b.w, [1, 1, 1], 1, 0); }
    if (!n) return;
    gl.useProgram(this.prog); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * FLOATS);
    gl.uniform4f(this.loc.u_cam, cam.x, cam.y, cam.zoom, 0); gl.uniform2f(this.loc.u_res, w, h);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(null);
  }
  private drawScene() {
    const gl = this.gl;
    if (!this.scene) { const p = this.link(SCENE_VS, SCENE_FS), u: Record<string, WebGLUniformLocation | null> = {}; for (const k of ['u_res', 'u_time', 'u_fade', 'u_kind', 'u_hole']) u[k] = gl.getUniformLocation(p, k); this.scene = { p, u }; }
    const { p, u } = this.scene; gl.useProgram(p); gl.bindVertexArray(null);
    gl.uniform2f(u.u_res, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.uniform1f(u.u_time, this.now); gl.uniform1f(u.u_fade, this.back.fade); gl.uniform1i(u.u_kind, this.back.kind);
    const o = this.hole, k = gl.drawingBufferWidth / this.cssW; gl.uniform4f(u.u_hole, o ? (o.x + o.w / 2) * k : 0, o ? gl.drawingBufferHeight - (o.y + o.h / 2) * k : 0, o ? (o.w / 2) * k : 0, o ? (o.h / 2) * k : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** A lightning path: every stretch is split and pushed aside at random. */
export function jag(pts: readonly Pt[], amount: number, rnd: () => number): Pt[] {
  let l: Pt[] = pts.length > 9 ? pts.filter((_, i) => i % Math.ceil(pts.length / 9) === 0 || i === pts.length - 1) : [...pts];
  for (let k = 0, a = amount; k < 3; k++, a /= 1.9) l = l.flatMap((p, i) => { const q = l[i + 1]; if (!q) return [p]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = (rnd() - 0.5) * 2 * Math.min(a, L * 0.4); return [p, [(p[0] + q[0]) / 2 - ((q[1] - p[1]) / L) * m, (p[1] + q[1]) / 2 + ((q[0] - p[0]) / L) * m] as Pt]; });
  return l;
}
