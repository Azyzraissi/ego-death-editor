// The photo treatment, run on the GPU. Targets were measured on the album covers:
// blacks sit near 25/255, whites near 232, a slight cool cast, grain strongest in the midtones.
// Grain is laid out per picture, not per pixel: fine at full size, and it averages out as it would on a scan.
const VS = `#version 300 es
in vec2 p; out vec2 v0; void main(){ v0 = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 v0; out vec4 o;
uniform sampler2D img, grn; uniform vec4 src, tile; uniform float asp, lo, hi;
uniform float bw, ev, con, fade, grain, gsize, warm, vig, lvl;
// one layer of crystals: cells per picture width, turned so the texture's own rows never line up with the pixels
float g(vec2 q, float n, float a){ float c = cos(a), s = sin(a); return (texture(grn, mat2(c, s, -s, c) * q * n / 1024. + a).r - .5) * 6.375; }
float film(vec2 q, float k){ return g(q, 3300., .5 + k) * .86 + g(q, 1900., 1.9 + k) * .5 + g(q, 1050., 4.1 + k) * .16; }
void main(){
  vec2 v = tile.xy + v0 * tile.zw;
  vec3 c = texture(img, src.xy + v*src.zw).rgb;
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
  c += vec3(-.004,-.003,.006) * bw;
  vec2 q = v * vec2(1., 1./asp) / gsize;
  l = clamp(dot(c, vec3(.3,.59,.11)), 0., 1.);
  // colour film has a separate grain in each dye layer; black and white has one
  vec3 n = vec3(film(q, 0.));
  if (bw < .99) n = mix(n, vec3(film(q, 7.), n.g, film(q, 13.)), .45 * (1. - bw));
  // density: thin in the deepest shadows, fullest below the middle, fading in the highlights
  c += n * grain * .105 * (.3 + .9 * pow(l, .45) * pow(1. - l, .6) * 1.6);
  o = vec4(clamp(c,0.,1.), 1.);
}`;

export const PRESETS = {
  cover: { label: 'Cover', bw: 1, ev: 0, con: .35, fade: .8, grain: .5, gsize: 1, warm: 0, vig: .1, lvl: .7 },
  hard: { label: 'Hard flash', bw: 1, ev: .1, con: .85, fade: .55, grain: .72, gsize: 1.15, warm: 0, vig: .2, lvl: .85 },
  soft: { label: 'Soft', bw: 1, ev: .05, con: .05, fade: 1, grain: .34, gsize: 1, warm: 0, vig: 0, lvl: .5 },
  stage: { label: 'Stage light', bw: 0, ev: -.1, con: .5, fade: .2, grain: .3, gsize: 1, warm: .7, vig: .45, lvl: .4 },
  none: { label: 'As shot', bw: 0, ev: 0, con: 0, fade: 0, grain: 0, gsize: 1, warm: 0, vig: 0, lvl: 0 },
};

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
    for (const n of ['bw', 'ev', 'con', 'fade', 'grain', 'gsize', 'warm', 'vig', 'lvl']) gl.uniform1f(this.u(n), k[n]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c;
  }
}
