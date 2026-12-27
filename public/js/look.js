// The photo treatment, run on the GPU. Targets were measured on the album covers and on five concert prints:
// blacks sit near 16-25/255, whites near 232-243, one grain for all three colours, strongest at mid grey and nearly gone in black and white.
// Grain is laid out per picture, not per pixel: fine at full size, and it averages out as it would on a scan.
const VS = `#version 300 es
in vec2 p; out vec2 v0; void main(){ v0 = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 v0; out vec4 o;
uniform sampler2D img, grn; uniform vec4 src, tile; uniform float asp, lo, hi; uniform vec3 ramp[5];
uniform float bw, ev, con, fade, grain, gsize, warm, vig, lvl, amt, map, paper, border, bsize, swatch;
// one layer of crystals: cells per picture width, turned so the texture's own rows never line up with the pixels
float g(vec2 q, float n, float a){ float c = cos(a), s = sin(a); return (texture(grn, mat2(c, s, -s, c) * q * n / 1024. + a, -.6).r - .5) * 6.375; }
float film(vec2 q){ return g(q, 3300., .5) * .8 + g(q, 1900., 1.9) * .5 + g(q, 1050., 4.1) * .14; }
// printing paper: long soft fibres, more of them upright than lying, over a faint mottle
float fibre(vec2 q){ return g(q * vec2(1., .11), 900., .03) * .5 + g(q * vec2(.14, 1.), 800., -.04) * .26 + g(q, 420., 2.6) * .24 + film(q) * .95; }
vec3 tint(float l){ // this filter's colour at each brightness
  vec3 c = mix(ramp[0], ramp[1], smoothstep(0., .2, l)); c = mix(c, ramp[2], smoothstep(.2, .45, l));
  c = mix(c, ramp[3], smoothstep(.45, .7, l)); return mix(c, ramp[4], smoothstep(.7, 1., l));
}
void main(){
  vec2 v = tile.xy + v0 * tile.zw;
  vec3 c = texture(img, src.xy + v*src.zw).rgb, raw = c;
  c = mix(c, (c - lo) / max(hi - lo, .2), lvl);
  c = max(c, 0.) * exp2(ev);
  c = mix(c, vec3(dot(c, vec3(.36,.52,.12))), bw);
  vec3 s = clamp(c, 0., 1.);
  s = s*s*(3.-2.*s);
  c = con >= 0. ? mix(clamp(c,0.,1.), s, con) : mix(c, vec3(.5), -con*.6);
  float l = dot(c, vec3(.3,.59,.11));
  c = mix(c, vec3(l*1.32+.01, l*.66, l*.2) * .55 + c * vec3(.62,.4,.22), warm);
  vec2 d = (v - .5) * vec2(1., 1./max(asp,.01)) ;
  c *= 1. - vig * .75 * smoothstep(.25, .95, length(d) / length(vec2(.5,.5/asp)));
  c = clamp(c, 0., 1.) * (1. - fade*.2) + fade*.108;
  c += vec3(-.004,-.003,.006) * bw * (1. - map);
  c = mix(c, tint(clamp(dot(c, vec3(.3,.59,.11)), 0., 1.)), map);
  c = mix(raw, c, amt);
  if (swatch > .5) c = vec3(mix(.72, .2, v0.y));
  vec2 pos = v * vec2(1., 1./asp), q = pos / gsize;
  l = clamp(dot(c, vec3(.3,.59,.11)), 0., 1.);
  float n = paper > 0. ? mix(film(q), fibre(q), paper) : film(q);
  c += n * grain * .115 * (.03 + .97 * pow(4. * l * (1. - l), 1.5));
  c = clamp(c, 0., 1.);
  if (border > .5) { // 1: white paper with a torn black edge, 2: the black edge alone, 3: white paper alone
    float u = min(1., 1./asp) * bsize; vec2 e = min(pos, vec2(1., 1./asp) - pos) / u; float m = min(e.x, e.y), w = max(fwidth(e.x), fwidth(e.y)) * .75;
    float torn = g(pos / u, 520., 1.1) * .00035 + g(pos / u, 210., .3) * .0006 + g(pos / u, 80., 2.) * .0009 + g(pos / u, 26., 4.) * .0006;
    float white = border < 1.5 ? .0213 : border < 2.5 ? -1. : .03, black = border < 1.5 ? .0307 : border < 2.5 ? .0135 : -1.;
    c = mix(c, vec3(.044,.044,.046), 1. - smoothstep(-w, w, m - black - torn));
    c = mix(c, vec3(.996), 1. - smoothstep(-w, w, m - white - torn * (border > 2.5 ? .5 : .05)));
  }
  o = vec4(c, 1.);
}`;

// a filter's colours at brightness 0, .2, .45, .7 and 1, read from the concert prints
const RAMPS = {
  silver: [18, 18, 19, 47, 51, 58, 107, 117, 128, 173, 180, 187, 246, 246, 247],
  moon: [15, 15, 17, 49, 51, 55, 104, 118, 123, 175, 181, 176, 246, 240, 229],
  ember: [13, 18, 20, 98, 33, 25, 188, 76, 36, 220, 172, 104, 252, 232, 188],
  dusk: [15, 15, 19, 61, 45, 65, 132, 108, 98, 188, 180, 146, 250, 236, 206],
  haze: [13, 12, 15, 57, 48, 48, 133, 109, 93, 186, 180, 139, 240, 243, 228],
};
const NO_RAMP = new Array(15).fill(0);
const NUMBERS = ['bw', 'ev', 'con', 'fade', 'grain', 'gsize', 'warm', 'vig', 'lvl', 'amt', 'map', 'paper', 'border', 'bsize', 'swatch'];
// what a setting is when an edit does not say, so edits saved by older versions still open
export const BASE = { bw: 0, ev: 0, con: 0, fade: 0, grain: 0, gsize: 1, warm: 0, vig: 0, lvl: 0, amt: 1, map: 0, paper: 0, border: 0, bsize: 1, swatch: 0, ramp: '' };
// `film` names the grain a filter comes with; the owner's own choice of grain wins over it
const filter = o => ({ ...BASE, ...o });
export const PRESETS = {
  cover: filter({ label: 'Cover', bw: 1, con: .35, fade: .8, vig: .1, lvl: .7, film: 'film' }),
  silver: filter({ label: 'Silver', bw: 1, con: .75, fade: .25, vig: .12, lvl: .85, map: 1, ramp: 'silver', film: 'heavy' }),
  moon: filter({ label: 'Moon', bw: 1, ev: -.35, con: 1, fade: .2, vig: .3, lvl: .9, map: 1, ramp: 'moon', film: 'film' }),
  hard: filter({ label: 'Flash', bw: 1, ev: .1, con: .85, fade: .55, vig: .2, lvl: .85, film: 'heavy' }),
  soft: filter({ label: 'Soft', bw: 1, ev: .05, con: .05, fade: 1, lvl: .5, film: 'fine' }),
  ember: filter({ label: 'Ember', ev: -.3, con: .55, fade: .35, vig: .25, lvl: .7, map: .85, ramp: 'ember', film: 'film' }),
  dusk: filter({ label: 'Dusk', ev: -.3, con: .4, fade: .5, vig: .2, lvl: .5, map: .6, ramp: 'dusk', film: 'fine' }),
  haze: filter({ label: 'Haze', ev: -.05, con: .5, fade: .35, vig: .15, lvl: .7, map: .65, ramp: 'haze', film: 'paper' }),
  stage: filter({ label: 'Stage', ev: -.1, con: .5, fade: .2, warm: .7, vig: .45, lvl: .4, film: 'fine' }),
  none: filter({ label: 'As shot', film: 'none' }),
};
export const GRAINS = {
  none: { label: 'None', grain: 0, gsize: 1, paper: 0 },
  fine: { label: 'Fine', grain: .25, gsize: .8, paper: 0 },
  film: { label: 'Film', grain: .45, gsize: 1, paper: 0 },
  heavy: { label: 'Heavy', grain: .95, gsize: 1.1, paper: 0 },
  paper: { label: 'Paper', grain: .5, gsize: 1, paper: 1 },
};
export const BORDERS = ['None', 'Print', 'Torn', 'White'];
const grainOf = id => { const { label, ...k } = GRAINS[id]; return { ...k, film: id }; };
for (const [id, p] of Object.entries(PRESETS)) Object.assign(p, grainOf(p.film), { id });
// picking a filter keeps the border, and the grain if it was chosen by hand
export const withFilter = (lk, id) => ({ ...PRESETS[id], border: lk.border, ...(lk.own ? { own: true, film: lk.film, grain: lk.grain, gsize: lk.gsize, paper: lk.paper } : {}) });
export const withGrain = (lk, id) => ({ ...lk, ...grainOf(id), own: true });

export class Look {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    this.canvas.addEventListener('webglcontextrestored', () => { this.init(); if (this.photo) this.setPhoto(this.photo); this.onrestore?.(); });
    this.init();
  }
  init() {
    const gl = this.gl = this.canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error('This browser has no WebGL 2');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = n => gl.getUniformLocation(p, n);
    const N = 1024, M = N - 1, raw = new Float32Array(N * N), px = new Uint8Array(N * N);
    for (let i = 0; i < raw.length; i++) raw[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const q = (i, j) => raw[((y + j) & M) * N + ((x + i) & M)]; // slightly soft, so crystals are round and not square
      px[y * N + x] = Math.max(0, Math.min(255, 127.5 + 40 * (q(0, 0) + .5 * (q(1, 0) + q(-1, 0) + q(0, 1) + q(0, -1)) + .25 * (q(1, 1) + q(-1, -1) + q(-1, 1) + q(1, -1))) / 1.5));
    }
    this.grn = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.grn);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.u('img'), 0); gl.uniform1i(this.u('grn'), 1);
  }
  setPhoto(cv) {
    const gl = this.gl; this.photo = cv;
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // tonal range of this photo, so dark and washed-out shots both land on the cover look
    const s = document.createElement('canvas'); s.width = s.height = 64;
    const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data, L = [];
    for (let i = 0; i < d.length; i += 4) L.push((d[i] * .36 + d[i + 1] * .52 + d[i + 2] * .12) / 255);
    L.sort((a, b) => a - b);
    this.lo = L[40]; this.hi = L[L.length - 41];
    if (this.hi - this.lo < .08) { this.lo = 0; this.hi = 1; }
  }
  // tile = [x, y, w, h] as fractions: a big picture is rendered in pieces, w and h being the size of the piece
  render(w, h, src, k, tile = [0, 0, 1, 1]) {
    const gl = this.gl, c = this.canvas;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform4f(this.u('src'), ...src); gl.uniform4f(this.u('tile'), ...tile); gl.uniform1f(this.u('asp'), w / tile[2] / (h / tile[3]));
    gl.uniform1f(this.u('lo'), this.lo); gl.uniform1f(this.u('hi'), this.hi);
    for (const n of NUMBERS) gl.uniform1f(this.u(n), k[n] ?? BASE[n]);
    gl.uniform3fv(this.u('ramp'), (RAMPS[k.ramp] ?? NO_RAMP).map(x => x / 255));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c;
  }
}
