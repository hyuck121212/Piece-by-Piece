import type { Puzzle } from '../core/puzzle.ts';
import { compareImages, type ImageDiff } from '../core/metrics.ts';
import { Fx } from './fx.ts';
import { buildMesh, STRIDE, type Mesh } from './mesh.ts';

export interface Camera { x: number; y: number; zoom: number }
export interface TrayBox { x: number; y: number; w: number; h: number; radius: number }
/** What the table is covered with; the numbers are used in the shader. */
export const CLOTHS = ['plain', 'wood', 'picnic', 'sea', 'marble', 'night'] as const;
export interface Look {
  cloth: number;
  table: [number, number, number];
  dark: boolean;
  accent: [number, number, number];
  /** Opacity of the ghost picture on the board. */
  guide: number;
  /** 1 = relief and cut lines visible, 0 = plain picture. */
  relief: number;
  /** 1 = cream backing behind see-through pictures, 0 = none. */
  backing: number;
  shadows: boolean;
  board: number;
}
export interface Audit extends ImageDiff { width: number; height: number; missing: number; twice: number }

/** Something drawn as one body: a group, or a loose piece. */
/** A slice of an index buffer: shadows from `a`, faces from `b`, rims from `c`, ending at `d`. */
interface Seg { base: boolean; a: number; b: number; c: number; d: number }
interface Unit { key: number; pieces: number[]; segs: Seg[]; cx: number; cy: number; rad: number }

const PIECE_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec2 a_pos; layout(location=1) in vec2 a_n; layout(location=2) in float a_role; layout(location=3) in uvec2 a_id;
uniform sampler2D u_pieces; uniform sampler2D u_edges;
uniform vec4 u_view;   // world -> clip: scale.xy, offset.xy
uniform vec4 u_css;    // css px -> clip
uniform vec2 u_size;   // board size
uniform float u_cell, u_relief, u_shadow; uniform vec3 u_accent; uniform vec3 u_tap; uniform float u_px; // world units per css px
uniform vec4 u_vp;   // viewport in device px: origin, size
out vec4 v_col; flat out float v_tex; flat out float v_a; flat out vec4 v_map; flat out vec2 v_off;
void main(){
  int id=int(a_id.x);
  vec4 t=texelFetch(u_pieces,ivec2(0,id),0), s=texelFetch(u_pieces,ivec2(1,id),0), m=texelFetch(u_pieces,ivec2(2,id),0);
  if(s.w<=0.004){ gl_Position=vec4(3.,3.,3.,1.); return; }
  float lift=s.x, glow=s.y, flash=s.z, screen=m.x, scale=length(t.xy);
  float joined=texelFetch(u_edges,ivec2(int(a_id.y)&255,int(a_id.y)>>8),0).r;
  vec2 n=a_n*(127./63.), p=a_pos;
  float unit=screen>.5?u_cell:min(u_cell,150.*u_px); // effects stay modest on very large pieces
  float rim=min(u_cell*.034,3.2*u_px/ max(.35,screen>.5?scale*u_px*1.:1.));
  if(screen>.5) rim=u_cell*.034;
  vec2 rot=t.xy/max(scale,1e-9);
  int role=int(a_role+.5);
  if(role==2) p-=n*rim;
  if(role>2) n/=max(1.,length(n)); // no spikes at sharp corners
  if(role==4) p+=n*unit*(.05+glow*.05);
  vec2 w=vec2(t.x*p.x-t.y*p.y,t.y*p.x+t.x*p.y)+t.zw;
  vec2 raise=vec2(-.012,-.03)*lift*unit*scale;
  if(u_tap.z>0.) w+=(vec2(.03,.085)+u_tap.xy*.085)*lift*unit*scale;
  else if(role>=3) w+=vec2(.018,.03)*unit*scale*(1.-glow);
  else w+=raise;
  gl_Position=vec4(screen>.5? w*u_css.xy+u_css.zw : w*u_view.xy+u_view.zw,0.,1.);
  // Picture coordinates follow from the pixel position itself (inverse transform),
  // not from interpolation: thin triangles then cannot shift the picture.
  vec4 view=screen>.5?u_css:u_view;
  vec2 k=2./(u_vp.zw*view.xy), c0=(-2.*u_vp.xy/u_vp.zw-1.-view.zw)/view.xy-t.zw-raise;
  vec2 ia=t.xy/(scale*scale);
  v_map=vec4(ia.x*k.x,ia.y*k.y,-ia.y*k.x,ia.x*k.y)/u_size.xxyy;
  v_off=vec2(ia.x*c0.x+ia.y*c0.y,-ia.y*c0.x+ia.x*c0.y)/u_size;
  v_a=s.w; v_tex=0.; v_col=vec4(0.);
  if(u_tap.z>0.) v_col=vec4(0.,0.,0.,u_tap.z*u_shadow);
  else if(role==0){ v_tex=1.; v_col=vec4(vec3(flash*.22),0.); }
  else if(role<3){
    vec2 rn=vec2(rot.x*n.x-rot.y*n.y,rot.y*n.x+rot.x*n.y);
    float l=dot(normalize(rn+vec2(1e-6)),vec2(-.55,-.835));
    float k=u_relief*mix(1.,.34,joined);
    float e=role==1?1.:0.;
    vec4 hi=vec4(vec3(1.),1.)*max(l,0.)*.62, lo=vec4(0.,0.,0.,1.)*(max(-l,0.)*.5+.13);
    v_col=(hi+lo*(1.-hi.a))*k*e;
    v_col=mix(v_col,vec4(1.)*e,joined*flash*.75);
  } else {
    float a=role==4?0.:1.; if(role==5) joined=0.;
    float base=u_shadow*.40*u_relief*(1.-lift);
    v_col=mix(vec4(0.,0.,0.,base),vec4(u_accent,1.)*.95,glow)*a*(1.-joined);
  }
}`;
const PIECE_FS = `#version 300 es
precision highp float; precision highp sampler2D;
flat in vec4 v_map; flat in vec2 v_off; in vec4 v_col; flat in float v_tex; flat in float v_a;
uniform sampler2D u_img; uniform vec4 u_back; out vec4 o;
void main(){
  vec4 c=v_col;
  if(v_tex>.5){ vec2 g=gl_FragCoord.xy; vec4 t=texture(u_img,vec2(dot(v_map.xy,g),dot(v_map.zw,g))+v_off); t+=u_back*(1.-t.a); c=vec4(t.rgb+v_col.rgb*t.a*(1.-t.rgb),t.a); }
  o=c*v_a;
}`;
const QUAD_VS = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const TABLE_FS = `#version 300 es
precision highp float; uniform sampler2D u_img;
uniform vec2 u_res; uniform float u_dpr; uniform vec3 u_cam; uniform vec2 u_size; uniform vec3 u_table; uniform float u_dark,u_guide,u_board; uniform vec2 u_org; uniform int u_cloth;
out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return n(p)*.55+n(p*2.1+7.)*.28+n(p*4.3+19.)*.17; }
/** Covers lie on the table: they move and grow with the board. Contrast stays low so that pieces stand out. */
vec3 cover(vec2 w,vec3 t,float px){
  float k=u_dark>.5?1.35:1.; vec3 c=t;
  if(u_cloth==1){ // planks
    float r=floor(w.y/190.),s=h(vec2(r,3.)),x=w.x+s*900.; float id=floor(x/980.); vec2 q=vec2(x,w.y+r*37.+id*71.);
    float g=fbm(q*vec2(.0035,.045)+s*9.),rings=sin((q.y*.09+fbm(q*vec2(.0018,.012))*15.)*1.6);
    c*=.86+.22*h(vec2(r,id))+k*.16*(g-.5)+.035*rings; c+=.018*(n(q*vec2(.03,.7))-.5);
    float gap=min(min(mod(w.y,190.),190.-mod(w.y,190.)),min(mod(x,980.),980.-mod(x,980.))); c*=1.-.42*smoothstep(3.+px,1.,gap); c+=.03*smoothstep(3.,0.,abs(gap-5.));
  } else if(u_cloth==2){ // gingham
    vec2 m=smoothstep(vec2(-px),vec2(px),abs(fract(w/170.)-.5)*170.-42.5); vec3 red=u_dark>.5?vec3(.40,.15,.15):vec3(.86,.47,.43);
    c=mix(c,red,(m.x+m.y)*.5*.62); c*=.975+.05*step(.5,fract((w.x+w.y)/9.+m.x*.5))*smoothstep(3.,.8,px);
  } else if(u_cloth==3){ // shallow water
    vec2 q=w*.0042; float a=0.; for(int i=0;i<3;i++){ q+=vec2(sin(q.y*1.7+float(i)*2.1),cos(q.x*1.6+float(i)))*.55; a+=pow(1.-abs(sin(q.x*1.3+q.y*.9+float(i))),5.); }
    c*=.93+.10*fbm(w*.0016); c+=vec3(.75,.95,1.)*a*.075*(u_dark>.5?.55:1.);
  } else if(u_cloth==4){ // marble
    vec2 q=w*.0016; float f=fbm(q+fbm(q*1.7)*1.6); float v=pow(1.-abs(sin((q.x*.8+q.y*1.3+f*3.4)*2.2)),16.),z=pow(1.-abs(sin((q.x*1.9-q.y*.7+f*4.6)*1.9)),30.);
    c*=.95+.09*f; c=mix(c,u_dark>.5?vec3(.78,.66,.42):vec3(.55,.57,.60),v*.30+z*.22);
  } else if(u_cloth==5){ // night sky
    float f=fbm(w*.0011),b=smoothstep(.42,.75,fbm(w*vec2(.0009,.0017)+vec2(w.y*.0006,4.)));
    c+=vec3(.16,.10,.26)*b*.8+vec3(.02,.07,.13)*f;
    for(int i=0;i<2;i++){ float s=i==0?74.:151.; vec2 g=w/s,id=floor(g); float r=h(id+float(i)*17.); vec2 at=vec2(h(id+3.),h(id+8.))*.7+.15; float d=length(fract(g)-at)*s; c+=vec3(1.,.96,.88)*step(.45,r)*smoothstep(2.2+3.*r+px,.4,d)*(.25+.6*r*r); }
  }
  return c;
}
float box(vec2 p,vec2 c,vec2 b,float r){ vec2 d=abs(p-c)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
void main(){
  vec2 px=vec2(gl_FragCoord.x-u_org.x,u_org.y-gl_FragCoord.y)/u_dpr;
  vec2 w=(px-u_cam.xy)/u_cam.z;
  vec2 q=px/(u_res/u_dpr)-.5;
  vec3 c=(u_cloth==0?u_table:cover(w,u_table,1./u_cam.z))*(1.-dot(q,q)*(.16+.22*u_dark));
  // brushed felt: two scales of noise fixed to the screen, too faint to compete with the picture
  c+=(h(floor(px*1.5))-.5)*.014+(h(floor(px/vec2(9.,1.2)))-.5)*.008;
  float d=box(w,u_size*.5,u_size*.5,0.)*u_cam.z;
  vec3 mat=mix(c*(u_dark>.5?.72:.93),c,1.-u_board);
  float edge=smoothstep(.75,-.75,d);
  float inner=exp(min(d,0.)/9.)*.16*u_board;
  vec3 b=mat*(1.-inner);
  if(u_guide>0.&&d<1.){ vec4 g=texture(u_img,w/u_size); b=mix(b,g.rgb+b*(1.-g.a),u_guide); }
  c=mix(c+ (u_dark>.5?.05:.10)*u_board*smoothstep(2.2,.6,abs(d-1.2)),b,edge);
  o=vec4(c,1.);
}`;
const PANEL_FS = `#version 300 es
precision highp float; uniform vec2 u_org; uniform float u_dpr; uniform vec4 u_box; uniform float u_radius; uniform vec3 u_table; uniform float u_dark; out vec4 o;
void main(){
  vec2 p=vec2(gl_FragCoord.x-u_org.x,u_org.y-gl_FragCoord.y)/u_dpr; vec2 c=u_box.xy+u_box.zw*.5;
  vec2 k=abs(p-c)-u_box.zw*.5+u_radius; float d=length(max(k,0.))+min(max(k.x,k.y),0.)-u_radius;
  float a=smoothstep(.7,-.7,d);
  float s=(1.-a)*exp(-max(d,0.)/11.)*.22;
  vec3 col=mix(mix(u_table,vec3(1.),.55),u_table*.62,u_dark);
  col+=smoothstep(1.6,.4,abs(d+.6))*(u_dark>.5?.07:.12);
  o=vec4(col*a*.96,a*.96+s);
}`;
const AUDIT_FS = `#version 300 es
precision highp float; precision highp sampler2D; flat in vec4 v_map; flat in vec2 v_off; in vec4 v_col; flat in float v_tex; flat in float v_a; uniform sampler2D u_img; uniform float u_count; out vec4 o;
void main(){ if(v_tex<.5) discard; o=u_count>.5?vec4(1./255.):texture(u_img,vec2(dot(v_map.xy,gl_FragCoord.xy),dot(v_map.zw,gl_FragCoord.xy))+v_off); }`;

const FLOATS = 12;

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  mesh!: Mesh;
  /** Transform table: [a,b,tx,ty] [lift,glow,flash,alpha] [screen,-,-,-] per piece. */
  data!: Float32Array;
  edgeState!: Uint8Array;
  dpr = 1;
  width = 1;
  height = 1;
  drawn = { units: 0, calls: 0, skipped: 0 };
  onRestore: () => void = () => {};
  lost = false;
  fx!: Fx;
  private pz!: Puzzle;
  private img: ImageBitmap | null = null;
  private progs!: Record<'piece' | 'table' | 'panel' | 'audit', { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }>;
  private vao!: WebGLVertexArrayObject;
  private blank!: WebGLVertexArrayObject;
  private pieceIbo!: WebGLBuffer;
  private baseIbo!: WebGLBuffer;
  private vbo!: WebGLBuffer;
  private tex!: WebGLTexture;
  private dataTex!: WebGLTexture;
  private edgeTex!: WebGLTexture;
  /** Everything on the table, back to front. */
  private list: Unit[] = [];
  private live = new Map<number, Unit>();
  /** The slice that holds each piece. Joining and raising only regroup slices; no buffer is rebuilt. */
  private seg: (Seg | undefined)[] = [];
  private edgeDirty = true;

  constructor(canvas: HTMLCanvasElement, antialias = true) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onBack);
    this.init();
  }
  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; };
  private onBack = () => { this.lost = false; this.init(); this.upload(); this.onRestore(); };

  static maxTexture(): number {
    const gl = document.createElement('canvas').getContext('webgl2');
    const n = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 0;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return n;
  }

  private init() {
    const gl = this.gl;
    const make = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(t)!;
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      const u: Record<string, WebGLUniformLocation | null> = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!; u[a.name] = gl.getUniformLocation(p, a.name); }
      gl.useProgram(p);
      if (u.u_img) gl.uniform1i(u.u_img, 0);
      if (u.u_pieces) gl.uniform1i(u.u_pieces, 1);
      if (u.u_edges) gl.uniform1i(u.u_edges, 2);
      return { p, u };
    };
    this.progs = { piece: make(PIECE_VS, PIECE_FS), table: make(QUAD_VS, TABLE_FS), panel: make(QUAD_VS, PANEL_FS), audit: make(PIECE_VS, AUDIT_FS) };
    this.vao = gl.createVertexArray()!; this.blank = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!; this.pieceIbo = gl.createBuffer()!; this.baseIbo = gl.createBuffer()!;
    this.tex = gl.createTexture()!; this.dataTex = gl.createTexture()!; this.edgeTex = gl.createTexture()!;
    if (this.fx) this.fx.init(gl); else this.fx = new Fx(gl);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  load(pz: Puzzle, img: ImageBitmap) {
    this.pz = pz; this.img = img;
    this.mesh = buildMesh(pz);
    this.data = new Float32Array(pz.pieces.length * FLOATS);
    for (let i = 0; i < pz.pieces.length; i++) this.setPiece(i, 1, 0, 0, 0, 0, 0, 0, 1, false);
    this.edgeState = new Uint8Array(256 * Math.ceil(pz.edges.length / 256));
    this.upload();
  }

  private upload() {
    if (!this.img) return;
    const gl = this.gl, m = this.mesh;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, STRIDE, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.BYTE, true, STRIDE, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, STRIDE, 10);
    gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_SHORT, STRIDE, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.pieceIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.img);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(true);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    for (const [unit, t] of [[gl.TEXTURE1, this.dataTex], [gl.TEXTURE2, this.edgeTex]] as const) {
      gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    }
    this.edgeDirty = true;
    this.list = []; this.seg = []; this.live.clear();
  }
  private filter(smooth: boolean) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
  }

  setPiece(id: number, a: number, b: number, tx: number, ty: number, lift: number, glow: number, flash: number, alpha: number, screen: boolean) {
    const d = this.data, o = id * FLOATS;
    d[o] = a; d[o + 1] = b; d[o + 2] = tx; d[o + 3] = ty;
    d[o + 4] = lift; d[o + 5] = glow; d[o + 6] = flash; d[o + 7] = alpha; d[o + 8] = screen ? 1 : 0;
  }
  setEdge(i: number, v: number) { const k = Math.round(v * 255); if (this.edgeState[i] !== k) { this.edgeState[i] = k; this.edgeDirty = true; } }

  // ---- draw order ---------------------------------------------------------

  private unit(key: number, pieces: number[]): Unit {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const segs = new Set<Seg>(), r = this.mesh.range;
    for (const id of pieces) {
      const p = this.pz.pieces[id];
      x0 = Math.min(x0, p.cx); x1 = Math.max(x1, p.cx); y0 = Math.min(y0, p.cy); y1 = Math.max(y1, p.cy);
      segs.add(this.seg[id] ??= { base: false, a: r[id * 4], b: r[id * 4 + 1], c: r[id * 4 + 2], d: r[id * 4 + 3] });
    }
    return { key, pieces: [...pieces], segs: [...segs], cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rad: Math.hypot(x1 - x0, y1 - y0) / 2 + this.pz.cell * 1.3 };
  }
  /** Rewrites the shared index buffer in the given back-to-front order, one slice per body. Costly: not during play. */
  compact(order: { id: number; pieces: number[] }[]) {
    const gl = this.gl, { index, range } = this.mesh;
    let total = 0, k = 0;
    for (const g of order) for (const p of g.pieces) total += range[p * 4 + 3] - range[p * 4];
    const data = new Uint32Array(total);
    this.seg = [];
    for (const g of order) {
      // a whole body at a time: all its shadows, then all faces, then all rims
      const at = [k];
      for (let part = 0; part < 3; part++) {
        for (const p of g.pieces) { const s = range[p * 4 + part], e = range[p * 4 + part + 1]; data.set(index.subarray(s, e), k); k += e - s; }
        at.push(k);
      }
      const seg = { base: true, a: at[0], b: at[1], c: at[2], d: at[3] };
      for (const p of g.pieces) this.seg[p] = seg;
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.baseIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    this.reorder(order);
  }
  /** Applies a new order and new groups without touching any buffer. Groups may only have grown since `compact`. */
  reorder(order: { id: number; pieces: number[] }[]) {
    this.live.clear();
    this.list = order.map((g) => { const u = this.unit(g.id, g.pieces); this.live.set(u.key, u); return u; });
  }
  /** Moves one body to the front. */
  bringUp(key: number, pieces: number[]) {
    this.list = this.list.filter((u) => u.key !== key);
    const u = this.unit(key, pieces);
    this.list.push(u); this.live.set(key, u);
  }
  remove(key: number) {
    const u = this.live.get(key);
    if (!u) return;
    this.live.delete(key); this.list = this.list.filter((o) => o !== u);
    for (const p of u.pieces) this.seg[p] = undefined;
  }
  /** How many separate draws the current order needs beyond an ideal one. */
  get loose() {
    let n = 0, end = -1;
    for (const u of this.list) { if (u.segs.length > 1) { n += u.segs.length; end = -1; continue; } const s = u.segs[0]; if (!s.base || s.a !== end) n++; end = s.base ? s.d : -1; }
    return n;
  }

  // ---- frame --------------------------------------------------------------

  resize(cssW: number, cssH: number, dpr: number) {
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.width = cssW; this.height = cssH; this.dpr = dpr;
  }

  private sendTables() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.dataTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, this.pz.pieces.length, 0, gl.RGBA, gl.FLOAT, this.data);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.edgeTex);
    if (this.edgeDirty) {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, this.edgeState.length / 256, 0, gl.RED, gl.UNSIGNED_BYTE, this.edgeState);
      this.edgeDirty = false;
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
  }

  private pieceUniforms(cam: Camera, look: Look, w: number, h: number, vp: [number, number, number, number]) {
    const gl = this.gl, { p, u } = this.progs.piece;
    gl.useProgram(p);
    gl.uniform4f(u.u_view, (2 * cam.zoom) / w, (-2 * cam.zoom) / h, (2 * cam.x) / w - 1, 1 - (2 * cam.y) / h);
    gl.uniform4f(u.u_css, 2 / w, -2 / h, -1, 1);
    gl.uniform4f(u.u_vp, ...vp);
    gl.uniform2f(u.u_size, this.pz.w, this.pz.h);
    gl.uniform1f(u.u_cell, this.pz.cell);
    gl.uniform1f(u.u_relief, look.relief);
    gl.uniform1f(u.u_shadow, look.shadows ? (look.dark ? 1.35 : 1) : 0);
    gl.uniform1f(u.u_px, 1 / cam.zoom);
    gl.uniform3fv(u.u_accent, look.accent);
    const b = look.backing;
    gl.uniform4f(u.u_back, 0.97 * b, 0.95 * b, 0.91 * b, b);
  }

  private tableQuad(cam: Camera, look: Look, w: number, h: number, orgX: number, orgY: number) {
    const gl = this.gl, { p, u } = this.progs.table;
    gl.useProgram(p); gl.bindVertexArray(this.blank);
    gl.uniform2f(u.u_res, w * this.dpr, h * this.dpr); gl.uniform1f(u.u_dpr, this.dpr);
    gl.uniform2f(u.u_org, orgX, orgY);
    gl.uniform3f(u.u_cam, cam.x, cam.y, cam.zoom); gl.uniform2f(u.u_size, this.pz.w, this.pz.h);
    gl.uniform3fv(u.u_table, look.table); gl.uniform1f(u.u_dark, look.dark ? 1 : 0);
    gl.uniform1f(u.u_guide, look.guide); gl.uniform1f(u.u_board, look.board); gl.uniform1i(u.u_cloth, look.cloth);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Draws all bodies except `skip`, leaving out everything outside the view. */
  private bodies(cam: Camera, w: number, h: number, skip: number | null) {
    const gl = this.gl, d = this.data;
    const seen = (u: Unit) => {
      const o = u.pieces[0] * FLOATS;
      const x = (d[o] * u.cx - d[o + 1] * u.cy + d[o + 2]) * cam.zoom + cam.x, y = (d[o + 1] * u.cx + d[o] * u.cy + d[o + 3]) * cam.zoom + cam.y;
      const r = u.rad * cam.zoom;
      return x + r > 0 && y + r > 0 && x - r < w && y - r < h;
    };
    gl.bindVertexArray(this.vao);
    let from = -1, to = -1;
    const flush = () => { if (from >= 0) this.range(true, from, to); from = -1; };
    for (const u of this.list) {
      if (u.key === skip) { flush(); continue; }
      if (!seen(u)) { this.drawn.skipped++; flush(); continue; }
      const s = u.segs[0];
      if (u.segs.length > 1 || !s.base || this.lifted(u)) { flush(); this.body(u); continue; }
      if (from >= 0 && s.a !== to) flush();
      if (from < 0) from = s.a;
      to = s.d; this.drawn.units++;
    }
    flush();
  }
  private range(base: boolean, from: number, to: number) {
    const gl = this.gl;
    if (to <= from) return;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, base ? this.baseIbo : this.pieceIbo);
    gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, from * 4); this.drawn.calls++;
  }
  private lifted(u: Unit) { return this.data[u.pieces[0] * FLOATS + 4] > 0.02; }
  /** Soft shadow of a raised body: its silhouette stacked at points of a disc. */
  private taps(u: Unit) {
    const gl = this.gl, loc = this.progs.piece.u.u_tap, n = u.pieces.length > 120 ? 8 : 28;
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996;
      gl.uniform3f(loc, Math.cos(a) * r, Math.sin(a) * r, 0.42 / n);
      for (const s of u.segs) this.range(s.base, s.b, s.c);
    }
    gl.uniform3f(loc, 0, 0, 0);
  }
  private body(u: Unit) {
    if (this.lifted(u)) this.taps(u);
    if (u.segs.length === 1) this.range(u.segs[0].base, u.segs[0].a, u.segs[0].d);
    else {
      for (const s of u.segs) this.range(s.base, s.a, s.b);
      for (const s of u.segs) this.range(s.base, s.b, s.c);
      for (const s of u.segs) this.range(s.base, s.c, s.d);
    }
    this.drawn.units++;
  }

  render(cam: Camera, look: Look, tray: { box: TrayBox; pieces: number[] } | null, held: number | null, loupe: { box: TrayBox; cam: Camera } | null) {
    if (this.lost) return;
    const gl = this.gl, W = this.width, H = this.height, D = this.dpr;
    this.drawn = { units: 0, calls: 0, skipped: 0 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.sendTables();
    this.tableQuad(cam, look, W, H, 0, this.canvas.height);
    this.pieceUniforms(cam, look, W, H, [0, 0, this.canvas.width, this.canvas.height]);
    this.bodies(cam, W, H, held);
    if (tray) {
      const { p, u } = this.progs.panel;
      gl.useProgram(p); gl.bindVertexArray(this.blank);
      gl.uniform2f(u.u_org, 0, this.canvas.height); gl.uniform1f(u.u_dpr, D);
      gl.uniform4f(u.u_box, tray.box.x, tray.box.y, tray.box.w, tray.box.h); gl.uniform1f(u.u_radius, tray.box.radius);
      gl.uniform3fv(u.u_table, look.table); gl.uniform1f(u.u_dark, look.dark ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(this.progs.piece.p); gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.pieceIbo);
      const b = tray.box;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.round(b.x * D), Math.round((H - b.y - b.h) * D), Math.round(b.w * D), Math.round(b.h * D));
      const r = this.mesh.range;
      for (const id of tray.pieces) { gl.drawElements(gl.TRIANGLES, r[id * 4 + 3] - r[id * 4], gl.UNSIGNED_INT, r[id * 4] * 4); this.drawn.calls++; }
      gl.disable(gl.SCISSOR_TEST);
    }
    const h = held !== null ? this.live.get(held) : undefined;
    if (h) { gl.useProgram(this.progs.piece.p); gl.bindVertexArray(this.vao); this.body(h); }
    if (this.fx.alive) this.fx.draw(cam, W, H);
    if (loupe) {
      const b = loupe.box, x = Math.round(b.x * D), y = Math.round((H - b.y - b.h) * D), w = Math.round(b.w * D), hh = Math.round(b.h * D);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, hh); gl.viewport(x, y, w, hh);
      this.tableQuad(loupe.cam, look, b.w, b.h, x, y + hh);
      this.pieceUniforms(loupe.cam, look, b.w, b.h, [x, y, w, hh]);
      this.bodies(loupe.cam, b.w, b.h, held);
      if (h) this.body(h);
      gl.disable(gl.SCISSOR_TEST);
    }
  }

  /**
   * Draws the assembled puzzle off-screen at one texel per pixel and compares
   * it with the source texture. A second pass counts how many pieces cover
   * each pixel. This checks the real GPU path, not a model of it.
   */
  audit(): Audit {
    const gl = this.gl, W = this.img!.width, H = this.img!.height, n = this.pz.pieces.length;
    const keep = this.data.slice();
    for (let i = 0; i < n; i++) this.setPiece(i, 1, 0, 0, 0, 0, 0, 0, 1, false);
    this.sendTables();
    const fb = gl.createFramebuffer(), rt = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, rt);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0);
    gl.viewport(0, 0, W, H);
    const { p, u } = this.progs.audit;
    gl.useProgram(p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.pieceIbo);
    gl.uniform4f(u.u_view, 2 / this.pz.w, 2 / this.pz.h, -1, -1); gl.uniform4f(u.u_css, 1, 1, 0, 0); gl.uniform4f(u.u_vp, 0, 0, W, H);
    gl.uniform2f(u.u_size, this.pz.w, this.pz.h); gl.uniform1f(u.u_cell, this.pz.cell); gl.uniform1f(u.u_px, 1);
    this.filter(false);
    const read = (count: number) => {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (count) gl.blendFunc(gl.ONE, gl.ONE); else gl.disable(gl.BLEND);
      gl.uniform1f(u.u_count, count);
      gl.drawElements(gl.TRIANGLES, this.mesh.index.length, gl.UNSIGNED_INT, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const px = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    const cover = read(1), got = read(0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    const want = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, want);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb); gl.deleteTexture(rt);
    this.filter(true);
    this.data.set(keep);
    let missing = 0, twice = 0;
    for (let i = 0; i < cover.length; i += 4) { if (cover[i] === 0) missing++; else if (cover[i] > 1) twice++; }
    return { width: W, height: H, missing, twice, ...compareImages(want, got, W, H) };
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onBack);
    this.img?.close(); this.img = null;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
