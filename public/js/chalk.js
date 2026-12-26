// Chalk engine. Every mark is built from three things seen in the reference art:
//  - coverage: pressure along the stroke, bristle lanes across it, running dry towards the end
//  - paper grain: coverage only becomes ink where it beats a fixed speckle, which leaves the holes
//  - tone: each stroke sits somewhere between amber and lemon, drifting along its lanes

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const newSeed = () => (Math.random() * 4294967296) >>> 0;

// ---- paper grain: one tileable 512px speckle, reused everywhere
const GN = 512;
let grain;
function getGrain() {
  if (grain) return grain;
  const r = rng(77), raw = new Float32Array(GN * GN);
  for (let i = 0; i < raw.length; i++) raw[i] = r() + r() - 1;
  const out = new Float32Array(GN * GN), M = GN - 1;
  let mean = 0, sd = 0;
  for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
      s += raw[((y + j) & M) * GN + ((x + i) & M)] * (i && j ? .45 : i || j ? .75 : 1);
    out[y * GN + x] = s; mean += s;
  }
  mean /= out.length;
  for (const v of out) sd += (v - mean) ** 2;
  sd = Math.sqrt(sd / out.length);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mean) / sd;
  return (grain = out);
}

function noise1(r) { // smooth 1-D noise, roughly -1..1
  const n = 256, v = Float32Array.from({ length: n }, () => r() * 2 - 1);
  return x => {
    const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
    return v[i & 255] * (1 - t) + v[(i + 1) & 255] * t;
  };
}
function noise2(r) {
  const n = 64, v = Float32Array.from({ length: n * n }, () => r() * 2 - 1);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    const g = (a, b) => v[(b & 63) * 64 + (a & 63)];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - w) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * w;
  };
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// colours measured from the covers
const RAMP = [[221, 149, 10], [232, 164, 10], [244, 191, 12], [250, 212, 14], [255, 230, 22]];
function tone(t, o) {
  t = Math.min(.9999, Math.max(0, t)) * 4;
  const i = t | 0, f = t - i, a = RAMP[i], b = RAMP[i + 1];
  o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * f; o[2] = a[2] + (b[2] - a[2]) * f;
}

// Smooth a polyline (Catmull-Rom) and resample it evenly. Points are [x, y, pressure?].
export function smooth(pts, gap, curved = true) {
  if (pts.length === 1) return [[pts[0][0], pts[0][1], pts[0][2] ?? 1]];
  const P = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const dense = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    const L = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.ceil(L / gap));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = curved
        ? j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)
        : j => b[j] + (c[j] - b[j]) * t;
      dense.push([f(0), f(1), (b[2] ?? 1) * (1 - t) + (c[2] ?? 1) * t]);
    }
  }
  const e = pts[pts.length - 1];
  dense.push([e[0], e[1], e[2] ?? 1]);
  return dense;
}

/**
 * Lay one stroke onto an RGBA float-free buffer.
 * buf {data:Uint8ClampedArray,w,h}; pts in buffer pixels.
 * o: width, seed, tone 0..1 (amber..lemon), dry 0..1 (how far the chalk runs out),
 *    press 0..1, curved, taper, grain (speckle size in px),
 *    rot (angle of the view the stroke is drawn in),
 *    run (px of drawing before the chalk is used up; default is the stroke's own length)
 */
export function stroke(buf, pts, o) {
  const { data, w: W, h: H } = buf, r = rng(o.seed), G = getGrain();
  const R = Math.max(.8, o.width / 2), line = smooth(pts, Math.max(.7, R * .22), o.curved !== false);
  const pad = R * 1.3 + 2;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of line) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad));
  x1 = Math.min(W, Math.ceil(x1 + pad)); y1 = Math.min(H, Math.ceil(y1 + pad));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return null;

  const wob = noise1(r), lanes = noise2(r), blot = noise2(r), press = noise1(r), lane2 = noise1(r);
  const cov = new Float32Array(w * h), ton = new Float32Array(w * h);
  const dry = o.dry ?? .35, P0 = o.press ?? .8, base = o.tone ?? .6, taper = o.taper ?? .35;
  let len = 0; const S = [0];
  for (let i = 1; i < line.length; i++) S.push(len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = Math.max(len, 1), unit = R * 2;

  for (let i = 0; i < line.length; i++) {
    const [cx, cy, pp] = line[i], s = S[i], u = s / total;
    const n = line[Math.min(line.length - 1, i + 1)], q = line[Math.max(0, i - 1)];
    let tx = n[0] - q[0], ty = n[1] - q[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const ends = line.length < 3 ? 1 : 1 - taper * (1 - step(0, 1.6, s / unit)) * .5 - taper * (1 - step(0, 2.6, (total - s) / unit));
    const rad = R * ends * (.93 + .11 * wob(s / unit * .9)) * (.55 + .45 * pp);
    // running out of chalk: slow fade, with small catches where it bites again
    const out = dry * 1.05 * step(.18, 1, o.run ? Math.min(1, s / o.run) : u) + dry * .28 * press(s / unit * .35);
    const p = P0 * (.86 + .14 * pp) + .1 * press(s / unit * .8 + 40) - out;
    const k = Math.ceil(rad + 1.5);
    const ax = Math.max(x0, Math.floor(cx - k)), bx = Math.min(x1 - 1, Math.ceil(cx + k));
    const ay = Math.max(y0, Math.floor(cy - k)), by = Math.min(y1 - 1, Math.ceil(cy + k));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) / rad;
      if (d > 1.12) continue;
      const v = (dx * -ty + dy * tx) / rad;
      const lane = lanes(v * 2.6 + 9, s / unit * .22) * .6 + lane2(v * 6 + 90) * .4;
      const c = (1 - step(.42, 1.14, d) * .92) * (p + lane * (.16 + dry * .4));
      const j = (y - y0) * w + (x - x0);
      if (c > cov[j]) { cov[j] = c; ton[j] = base + lane * .3 + (p - .62) * .3; }
    }
  }

  const gs = 1 / Math.max(.6, o.grain ?? 1), ox = ((r() * GN) | 0) + GN * 64, oy = ((r() * GN) | 0) + GN * 64, M = GN - 1, col = [0, 0, 0];
  // speckle is anchored to the start of the stroke, so it stays put at any resolution
  const [px, py] = line[0], bs = gs / 23, rc = Math.cos(o.rot || 0), rs = Math.sin(o.rot || 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x, c = cov[j];
    if (c < .06) continue;
    const X = x + x0, Y = y + y0;
    const qx = (X - px) * rc + (Y - py) * rs, qy = (Y - py) * rc - (X - px) * rs;
    const fx = qx * gs + ox, fy = qy * gs + oy, ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy;
    const g = (G[(iy & M) * GN + (ix & M)] * (1 - a) + G[(iy & M) * GN + ((ix + 1) & M)] * a) * (1 - b)
      + (G[((iy + 1) & M) * GN + (ix & M)] * (1 - a) + G[((iy + 1) & M) * GN + ((ix + 1) & M)] * a) * b;
    const m = blot(qx * bs + 640, qy * bs + 640);
    const al = step(-.24, .26, c - .33 - g * .2 - m * .07);
    if (al <= .01) continue;
    tone(ton[j] + g * .17 + m * .16, col);
    const lum = 1 + Math.max(-.13, Math.min(.06, g * .075)); // tiny shadows between the grains
    const i = (Y * W + X) * 4, A = data[i + 3] / 255, oa = al + A * (1 - al);
    for (let z = 0; z < 3; z++) data[i + z] = (col[z] * lum * al + data[i + z] * A * (1 - al)) / oa;
    data[i + 3] = oa * 255;
  }
  return [x0, y0, x1, y1];
}

export const makeBuf = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), w, h });
export function toCanvas(buf) {
  const c = document.createElement('canvas'); c.width = buf.w; c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  return c;
}

/** Give an existing cut-out less ink and/or another tone. dry 0..1, tone -.5...5 */
export function weather(img, { dry = 0, tone: t = 0, seed = 1, g = 1 / 200 }) {
  const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  if (!dry && !t) return c;
  const id = x.getImageData(0, 0, w, h), d = id.data, G = getGrain(), r = rng(seed), M = GN - 1;
  const n = noise2(r), a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), gs = 1 / Math.max(.8, Math.max(w, h) * g), L = Math.max(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let X = 0; X < w; X++, i += 4) {
    if (!d[i + 3]) continue;
    if (dry) {
      const u = ((X - w / 2) * ca + (y - h / 2) * sa) / L + .5;
      const cov = 1.25 - dry * (.55 + .75 * u) + n(X / L * 9 + 9, y / L * 9 + 9) * .3 * dry;
      d[i + 3] *= step(-.13, .15, cov - .34 - G[(((y * gs) | 0) & M) * GN + (((X * gs) | 0) & M)] * .17);
    }
    if (t) { d[i] = Math.min(255, d[i] * (1 + t * .1)); d[i + 1] = Math.min(238, d[i + 1] * (1 + t * .3)); }
  }
  x.putImageData(id, 0, 0);
  return c;
}
