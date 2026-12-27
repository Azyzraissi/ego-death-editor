// Procedural doodles. Each returns a list of strokes in a 0..1 box; every seed draws a new hand.
import { rng, stroke, makeBuf, toCanvas, smooth } from './chalk.js';

const TAU = Math.PI * 2;
const j = (r, a) => (r() - .5) * 2 * a;
const arc = (cx, cy, rx, ry, a0, a1, r, wob = .012, rot = 0) => {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / .32)), c = Math.cos(rot), s = Math.sin(rot);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (a1 - a0) * i / n, x = rx * Math.cos(a) + j(r, wob), y = ry * Math.sin(a) + j(r, wob);
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
};
const S = (pts, w, o = {}) => ({ pts, w, ...o });
const straight = { curved: false };

function star(r, cx = .5, cy = .5, R = .42, w = .072) {
  const rot = -Math.PI / 2 + j(r, .3), p = [];
  for (let i = 0; i < 5; i++) { const a = rot + i * TAU / 5, q = R * (1 + j(r, .16)); p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
  const o = [0, 2, 4, 1, 3, 0].map(i => p[i]), out = [];
  for (let i = 0; i < 5; i++) {
    const a = o[i], b = o[i + 1];
    out.push(S([[a[0] + j(r, .02), a[1] + j(r, .02)], [(a[0] + b[0]) / 2 + j(r, .012), (a[1] + b[1]) / 2 + j(r, .012)], [b[0] + j(r, .02), b[1] + j(r, .02)]], w * (1 + j(r, .2)), { tone: .35 + r() * .5 }));
  }
  if (r() > .4) { const a = o[0], b = o[1]; out.push(S([[a[0] + .02, a[1] + .02], [b[0] + .02, b[1]]], w * .8, { tone: .95 })); }
  return out;
}
const dot = (r, cx, cy, R) => {
  const p = []; for (let i = 0; i < 16; i++) { const a = i * .95, q = R * .62 * (1 - i / 20); p.push([cx + q * Math.cos(a) + j(r, R * .1), cy + q * Math.sin(a) + j(r, R * .1)]); }
  return S(p, R * .9, { taper: 0, dry: .1, tone: .35 + r() * .6 });
};
function heartPts(r, cx, cy, k) {
  const tilt = j(r, .22), sk = 1 + j(r, .12), p = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26 * TAU, x = 16 * Math.sin(t) ** 3 / 17 * sk, y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17;
    p.push([cx + k * (x * Math.cos(tilt) - y * Math.sin(tilt)) + j(r, .006), cy + k * (x * Math.sin(tilt) + y * Math.cos(tilt)) + j(r, .006)]);
  }
  return p;
}
// chalk hatching inside a polygon, the way the cross and small hearts are filled
function hatch(r, poly, ang, gap, w, cover = 1) {
  const c = Math.cos(-ang), s = Math.sin(-ang), q = poly.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  const ys = q.map(p => p[1]), out = []; let run = [], flip = false;
  const back = (x, y) => [x * c + y * s, -x * s + y * c];
  for (let y = Math.min(...ys) + gap * .6; y < Math.max(...ys); y += gap * (.7 + r() * .6)) {
    const xs = [];
    q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      let a = xs[i] + w * .4, b = xs[i + 1] - w * .4; if (b <= a) continue;
      if (r() > cover) a += (b - a) * r() * .6;
      const seg = [back(a, y + j(r, gap * .3)), back(b, y + j(r, gap * .3))]; if (flip) seg.reverse();
      if (xs.length > 2) out.push(S(seg, w, { ...straight, tone: .3 + r() * .6 })); else run.push(...seg);
      flip = !flip;
    }
    if (run.length > 6) { out.push(S(run, w, { ...straight, tone: .3 + r() * .6 })); run = [run[run.length - 1]]; }
  }
  if (run.length > 1) out.push(S(run, w, { ...straight, tone: .3 + r() * .6 }));
  return out;
}
const zig = (r, x0, y0, x1, y1, n, amp) => {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), p = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = (i % 2 ? 1 : -1) * amp * (.6 + r() * .7); p.push([x0 + dx * t - dy / L * a, y0 + dy * t + dx / L * a]); }
  return p;
};
function barb(r, x, y, k, a) {
  const out = [];
  for (const q of [a + .75, a - .75]) { const l = k * (.85 + r() * .4), c = Math.cos(q), s = Math.sin(q); out.push(S([[x - c * l, y - s * l], [x + c * l, y + s * l]], k * .2, { tone: .5, dry: .15 })); }
  const p = []; for (let i = 0; i < 9; i++) p.push([x + j(r, k * .42), y + j(r, k * .42)]);
  out.push(S(p, k * .26, { tone: .85, dry: .05 }));
  return out;
}

// ---- helpers for doodles whose structure, not only the hand, comes from the seed
const pick = (r, ...a) => a[r() * a.length | 0];
const upto = (r, a, b) => a + (r() * (b - a + 1) | 0); // whole number, both ends included
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const turn = (pts, a, flip = 1) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => { const X = (x - .5) * flip, Y = y - .5; return [.5 + X * c - Y * s, .5 + X * s + Y * c]; }); };
const shake = (r, pts, a) => pts.map(([x, y]) => [x + j(r, a), y + j(r, a)]);
const edge = (r, a, b, w, o) => S([[a[0] + j(r, .008), a[1] + j(r, .008)], [(a[0] + b[0]) / 2 + j(r, .008), (a[1] + b[1]) / 2 + j(r, .008)], [b[0] + j(r, .008), b[1] + j(r, .008)]], w, { tone: .3 + r() * .6, dry: .2, ...o });
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// bring strokes that wander out of the box back inside it, centred
function fit(list, m = .06) {
  const all = list.flatMap(q => q.pts), xs = all.map(p => p[0]), ys = all.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys), k = Math.min(1, (1 - 2 * m) / Math.max(b - a, d - c));
  return list.map(q => ({ ...q, pts: q.pts.map(([x, y]) => [.5 + (x - (a + b) / 2) * k, .5 + (y - (c + d) / 2) * k]) }));
}

// ---- helpers for the stage and party doodles
const path = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const bend = (a, c, b, n = 7) => path(n, t => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]]);
const hand = r => ({ tone: .3 + r() * .6, dry: .2 });
const lean = (list, a, f = 1) => list.map(q => ({ ...q, pts: turn(q.pts, a, f) }));
// short rays standing around an oval, from angle a0 to a1; `tips` adds a dot past each end
function rays(r, cx, cy, rx, ry, a0, a1, n, l, w, tips) {
  const out = [], shut = a1 - a0 > TAU - .1;
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i + j(r, .22)) / (shut ? n : n - 1), c = Math.cos(a), s = Math.sin(a), k = l * (.7 + r() * .6), at = d => [cx + c * (rx + d), cy + s * (ry + d)], m = at(k * .5), b = j(r, k * .1);
    out.push(S([at(0), [m[0] - s * b, m[1] + c * b], at(k)], w * (.85 + r() * .3), { ...hand(r), taper: .5 }));
    if (tips) out.push(dot(r, ...at(k + w * 2.4), w * .62));
  }
  return out;
}
function twinkle(r, cx, cy, R, w) { // four points with hollow sides, the upright one longer
  const wide = .58 + r() * .28, k = .1 + r() * .1, t = j(r, .2), tips = [[0, -1], [wide, 0], [0, .92 + r() * .16], [-wide, 0]].map(([x, y]) => [x * R + j(r, R * .06), y * R + j(r, R * .06)]);
  const put = ([x, y]) => [cx + x * Math.cos(t) - y * Math.sin(t), cy + x * Math.sin(t) + y * Math.cos(t)];
  return tips.map((p, i) => { const q = tips[(i + 1) % 4], c = [(p[0] + q[0]) * k, (p[1] + q[1]) * k]; return S(bend(p, c, q).map(put), w * (.9 + r() * .2), { ...hand(r), taper: .25 }); });
}
function balloon(r, cx, cy, k, w, end) { // `end`: where the string goes when several are held together
  const rx = k * (.72 + r() * .2), ry = k, t = j(r, .16), c = Math.cos(t), s = Math.sin(t), put = ([x, y]) => [cx + x * c - y * s, cy + x * s + y * c], out = [];
  out.push(S(path(24, u => { const a = -.2 + u * (TAU + .3), low = Math.max(0, -Math.cos(a)); return put([rx * Math.sin(a) * (1 - .24 * low ** 2) + j(r, k * .015), -ry * Math.cos(a) + j(r, k * .015)]); }), w, hand(r)));
  const z = ry * 1.02, h = k * .15;
  out.push(S([[0, z], [-h, z + h * 1.3], [h, z + h * 1.2], [0, z]].map(put), w * .8, { ...straight, ...hand(r) }));
  out.push(S(path(6, u => { const a = 3.5 + u * (.8 + r() * .1); return put([rx * .66 * Math.cos(a), ry * .7 * Math.sin(a)]); }), w * .75, { tone: .9, dry: .35 }));
  if (r() > .5) out.push(dot(r, ...put([-rx * .67, -ry * .02]), w * .7));
  const from = put([0, z + h * 1.3]);
  if (end) { const m = mix(from, end, .5); out.push(S(bend(from, [m[0] + j(r, .05), m[1]], end), w * .7, { ...hand(r), dry: .4 })); return out; }
  const L = k * (1.3 + r() * .7), curly = r() > .5, at = .35 + r() * .25, p = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12, x = from[0] + Math.sin(u * 8) * k * .13 * (curly ? .6 : 1), y = from[1] + u * L; p.push([x, y]);
    if (curly && u <= at && u + 1 / 12 > at) for (let q = 1; q <= 9; q++) { const a = q / 9 * TAU, R = k * .15; p.push([x - R * (1 - Math.cos(a)), y + R * Math.sin(a) + q * L * .006]); }
  }
  out.push(S(p, w * .7, { ...hand(r), dry: .35 }));
  return out;
}
function candle(r, x, top, foot, k, w, glow) { // k: half its thickness
  const a = j(r, .12), c = Math.cos(a), s = Math.sin(a), y0 = (top + foot) / 2, put = ([X, Y]) => [x + X * c - (Y - y0) * s, y0 + X * s + (Y - y0) * c], P = [[-k, top], [k, top], [k, foot], [-k, foot]], out = [], way = pick(r, 1, -1), kind = pick(r, 'stripes', 'stripes', 'drip', 'plain');
  P.forEach((p, i) => out.push(edge(r, put(p), put(P[(i + 1) % 4]), w)));
  if (kind === 'stripes') for (let y = top + k * 1.4; y < foot - k * .4; y += k * (1.05 + r() * .3)) out.push(edge(r, put([-k * .8, y + way * k * .4]), put([k * .8, y - way * k * .4]), w * .9));
  if (kind === 'drip') out.push(S([[-k, top + k * .5], [-k * .55, top + k * (1.6 + r())], [-k * .1, top + k * .6], [k * .35, top + k * (2 + r())], [k * .8, top + k * .5]].map(put), w * .85, hand(r)));
  const f = k * (1.5 + r() * .5), b = top - k * .75, h = j(r, k * .5);
  out.push(S([put([0, top]), put([0, b])], w * .8, { ...straight, tone: .4 }));
  out.push(S([[h, b - f * 1.7], [-f * .28, b - f * .85], [-f * .46, b - f * .32], [0, b], [f * .46, b - f * .32], [f * .3, b - f * .85], [h, b - f * 1.7]].map(put), w * .9, { tone: .85, dry: .1 }));
  if (glow) out.push(...rays(r, ...put([0, b - f * .7]), f * .95, f * 1.25, -Math.PI - .25, .25, upto(r, 5, 7), k * .8, w * .8));
  return out;
}

// The collections in the tray, in order. Every doodle has one home; `new` lists the latest again so they are easy to find.
// `album` holds the cut-outs from the covers, sorted the same way.
export const COLLECTIONS = [
  { id: 'new', label: 'New', kinds: ['twinkle', 'openstar', 'hearts', 'wing', 'horns', 'balloon', 'partyhat', 'candle', 'gift', 'padlock', 'ribbon', 'contour', 'jag', 'shout', 'raycrown', 'glowhalo', 'tail', 'streamer'] },
  { id: 'sky', label: 'Sky', kinds: ['star', 'openstar', 'twinkle', 'sparkle', 'moon', 'sun', 'planet', 'cloud', 'drop', 'dot'],
    album: ['star-a', 'star-b', 'star-c', 'star-d', 'star-e', 'line-star', 'sparkle-a', 'sparkle-b', 'dot-a', 'dot-b', 'planet', 'saturn-a', 'saturn-b', 'cloud', 'puff-a', 'puff-b', 'spiral', 'ray-a', 'ray-b', 'ray-c', 'drop-a', 'drop-b', 'drop-c', 'drop-d', 'drop-e'] },
  { id: 'charms', label: 'Charms', kinds: ['heart', 'fullheart', 'hearts', 'padlock', 'flower', 'rosette', 'cross', 'crystal', 'bolt', 'flame'], album: ['heart-a', 'heart-b', 'heart-c', 'heart-d', 'cross'] },
  { id: 'party', label: 'Party', kinds: ['balloon', 'partyhat', 'gift', 'candle', 'streamer'] },
  { id: 'wear', label: 'Wear', kinds: ['crown', 'halo', 'glowhalo', 'raycrown', 'horns', 'wing', 'tail', 'ribbon', 'burst'], album: ['halo', 'eye-a', 'eye-b', 'lashes', 'fringe', 'spikes'] },
  { id: 'lines', label: 'Lines', kinds: ['contour', 'jag', 'waves', 'zigzag', 'loops', 'stitch', 'wire', 'underline', 'shiver', 'speed'], album: ['wire', 'waves', 'cord', 'shiver-a', 'shiver-b'] },
  { id: 'marks', label: 'Marks', kinds: ['arrow', 'curl', 'circle', 'crossout', 'frame', 'arcs', 'shout', 'ticks', 'scribble', 'tangle'], album: ['burst', 'spark-a', 'tangle', 'bug', 'wing', 'frame'] },
];

export const SHAPES = {
  twinkle: { label: 'Twinkle', size: .18, make: r => {
    if (r() > .45) return fit(twinkle(r, .5, .5, .43, .058));
    const f = pick(r, 1, -1), out = [...twinkle(r, .5 - f * .13, .56, .36, .055), ...twinkle(r, .5 + f * .26, .22 + r() * .06, .15 + r() * .04, .05)]; // a big one and its little ones
    if (r() > .4) out.push(...twinkle(r, .5 + f * .3, .78, .11 + r() * .03, .045));
    return fit(out);
  } },
  openstar: { label: 'Open star', size: .17, make: r => {
    const rot = -Math.PI / 2 + j(r, .3), k = .4 + r() * .16, p = path(9, u => { const i = Math.round(u * 9), a = rot + i * TAU / 10, q = .43 * (i % 2 ? k : 1) * (1 + j(r, .1)); return [.5 + q * Math.cos(a), .5 + q * Math.sin(a)]; });
    const out = [S([...p, p[0], mix(p[0], p[1], .5)], .056, { ...straight, tone: .35 + r() * .4, dry: .2, taper: .15 })];
    if (r() > .55) { const i = r() * 5 | 0; out.push(S(shake(r, p.slice(i, i + 5), .012), .04, { ...straight, tone: .95, dry: .45 })); }
    return fit(out);
  } },
  hearts: { label: 'Heart in a heart', size: .22, make: r => {
    if (r() > .7) return fit([[.4, .58, .3], [.76, .26, .16], [.2, .2, .12]].map(([x, y, k]) => S(turn(heartPts(r, x, y, k * (.9 + r() * .2)), 0), .045, hand(r))));
    const P = heartPts(r, .5, .47, .42), n = pick(r, 2, 2, 3), out = [];
    for (let i = 0; i < n; i++) { const k = 1 - i * (n > 2 ? .32 : .46), dy = i * .012; out.push(S(shake(r, P.map(([x, y]) => [.5 + (x - .5) * k, .45 + dy + (y - .45) * k]), .004), .046 - i * .004, { tone: .35 + i * .25, dry: .2 })); }
    return fit(out);
  } },
  wing: { label: 'Wing', size: .36, make: r => {
    const n = upto(r, 4, 6), w = .03, f = pick(r, 1, -1), rise = .06 + r() * .12, out = [], curl = r() > .5, root = [.84, .5 + j(r, .03)], V = t => [.36 + .4 * t, .4 + .3 * t + j(r, .01)], T = t => [.06 + .5 * t ** 1.15, .27 + .56 * t];
    // the arm of the wing, then feathers hanging from it, shorter and shorter
    const tip = T(0), arm = [[tip[0] + .02, tip[1] - .03], [.26, .16 + j(r, .02)], [.52, rise + .06], [.78, .16 + rise * .6], [.93, .36]];
    if (curl) arm.push(...path(12, u => { const a = -.2 + u * 5.6, q = .15 * (1 - u * .72); return [.79 + q * Math.cos(a), .42 + q * Math.sin(a)]; })); else arm.push([.93, .5], root);
    out.push(S(arm, w * 1.1, { tone: .5, dry: .15 }));
    let v = null;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = T(t), b = V(t), q = v ?? [arm[0][0], arm[0][1]], h = .5 / n * .5;
      out.push(S(v ? [q, [(q[0] + a[0]) / 2, (q[1] + a[1]) / 2 - .01], [a[0] + .015, a[1] - h * .5], [a[0] + .012, a[1] + h * .55], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + h * .8], b] : [q, [a[0] + .005, a[1] + h * .7], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + h * .8], b], w, hand(r)));
      v = b;
    }
    out.push(S([v, mix(v, [.9, .6], .6), curl ? [.9, .56] : root], w, hand(r)));
    if (r() > .4) for (let i = 0; i < n - 1; i++) { const p = V((i + .3) / (n - 1)); out.push(S([[p[0] + .02, p[1] - .07], [p[0] + .09, p[1] - .055], [p[0] + .15, p[1] - .02]], w * .7, { tone: .9, dry: .4 })); }
    return fit(lean(out, j(r, .12), f));
  } },
  horns: { label: 'Horns', size: .42, make: r => {
    const h = .42 + r() * .28, out_ = (r() - .35) * .2, b = .18 + r() * .06, fill = pick(r, 'hatch', 'hatch', 'rings', 'none'), out = [], w = .028;
    for (const d of [-1, 1]) {
      const y = .8 + j(r, .015), x = .5 + d * .28, A = [x + d * b / 2, y], B = [x - d * b / 2, y + .015], T = [x + d * (out_ + j(r, .02)), y - h * (1 + j(r, .06))], o = bend(A, [x + d * (b * .5 + .1), y - h * .55], T), i = bend(B, [x - d * (b * .1 - .05), y - h * .42], T);
      if (fill === 'hatch') out.push(...hatch(r, [...o, ...i.slice().reverse()], -.9 * d + j(r, .15), .032, .016, .6));
      if (fill === 'rings') for (let k = 1; k < 5; k++) { const p = o[k], q = i[k]; out.push(S(bend(p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + .025], q, 3), w * .75, hand(r))); }
      out.push(S(o, w, hand(r)), S(i, w, hand(r)));
      if (r() > .5) out.push(S(bend(A, [x, y + .045], B, 4), w * .8, hand(r)));
    }
    return fit(out);
  } },
  balloon: { label: 'Balloon', size: .36, make: r => {
    const n = pick(r, 1, 1, 2, 3); if (n === 1) return fit(balloon(r, .5, .32, .26, .03));
    const end = [.5 + j(r, .05), .96], f = pick(r, 1, -1), at = n === 2 ? [[-.17, .3, .2], [.2, .4, .17]] : [[-.29, .36, .165], [.3, .4, .155], [.01, .2, .165]];
    return fit(at.flatMap(([x, y, k]) => balloon(r, .5 + f * x, y, k, .025, end)));
  } },
  partyhat: { label: 'Party hat', size: .32, make: r => {
    const T = [.5 + j(r, .03), .2], L = [.2, .84], R = [.8, .84], sag = .1 + r() * .05, w = .034, out = [], kind = pick(r, 'dots', 'dots', 'stripes', 'zig'), side = (t, u) => { const p = mix(T, L, t), q = mix(T, R, t); return [p[0] + (q[0] - p[0]) * u, p[1] + 4 * u * (1 - u) * sag * t]; };
    if (kind === 'dots') { for (const [t, u] of [[.34, .5], [.58, .24], [.62, .74], [.88, .5], [.86, .13], [.87, .87]]) out.push(dot(r, ...side(t + j(r, .03), u + j(r, .04)), .035 + r() * .014)); }
    if (kind === 'stripes') for (let t = .28; t < .95; t += .15 + r() * .05) out.push(S(path(6, u => side(t + (r() - .5) * .012 - .1 * u + .05, .05 + u * .9)), w * 1.1, hand(r)));
    if (kind === 'zig') for (const t of [.45, .78]) out.push(S(path(t > .6 ? 8 : 5, u => side(t + (Math.round(u * (t > .6 ? 8 : 5)) % 2 ? .07 : -.07), .06 + u * .88)), w * .9, { ...straight, ...hand(r) }));
    out.push(edge(r, T, L, w), edge(r, R, T, w), S(path(8, u => side(1, u)), w * 1.05, { tone: .7, dry: .15 }));
    if (r() > .35) for (let i = 0, n = upto(r, 8, 11), a0 = r() * 6; i < n; i++) { const a = a0 + i / n * TAU, l = .1 + r() * .04; out.push(S([T, [T[0] + l * Math.cos(a), T[1] + l * Math.sin(a)]], w * .9, { ...hand(r), taper: .2 })); }
    else out.push(dot(r, T[0], T[1] - .03, .075));
    return fit(lean(out, j(r, .3)));
  } },
  candle: { label: 'Candle', size: .28, make: r => {
    const n = pick(r, 1, 1, 2, 3); if (n === 1) return fit(candle(r, .5, .42, .95, .085, .036, r() > .2));
    return fit(path(n - 1, u => u).flatMap(u => candle(r, n === 2 ? .3 + u * .4 : .18 + u * .64, .42 + j(r, .07), .92 + j(r, .03), .062, .031, true)));
  } },
  gift: { label: 'Gift', size: .26, make: r => {
    const w = .038, out = [], x = .16 + r() * .05, X = 1 - x, y = .46, Y = .94, lid = r() > .3, c = .5 + j(r, .04), g = .055 + r() * .02, top = lid ? y - .13 : y, box = P => P.forEach((p, i) => out.push(edge(r, p, P[(i + 1) % 4], w)));
    box([[x, y], [X, y], [X, Y], [x, Y]]); if (lid) out.push(edge(r, [x - .05, y], [x - .05, top], w), edge(r, [x - .05, top], [X + .05, top], w), edge(r, [X + .05, top], [X + .05, y], w), edge(r, [x - .05, y], [x, y], w), edge(r, [X, y], [X + .05, y], w));
    out.push(edge(r, [c - g, top], [c - g, Y], w * .85), edge(r, [c + g, top], [c + g, Y], w * .85));
    if (!lid || r() > .6) { const m = (y + Y) / 2; out.push(edge(r, [x, m - g * .8], [X, m - g * .8], w * .85), edge(r, [x, m + g * .8], [X, m + g * .8], w * .85)); }
    for (const d of [-1, 1]) { const l = .17 + r() * .06, h = .16 + r() * .05; out.push(S([[c, top], [c + d * l * .55, top - h], [c + d * l * 1.1, top - h * .8], [c + d * l * .95, top - h * .2], [c, top]], w, { ...hand(r), taper: .1 })); }
    if (r() > .4) for (const d of [-1, 1]) for (let i = 0; i < 3; i++) out.push(dot(r, c + d * (.33 + r() * .1), top - .06 - i * .09 + j(r, .02), .018 + r() * .012));
    return fit(lean(out, j(r, .16)));
  } },
  padlock: { label: 'Heart padlock', size: .28, make: r => {
    const chain = r() > .45, k = chain ? .27 : .34, cy = chain ? .64 : .62, w = chain ? .032 : .04, P = heartPts(r, .5, cy, k), top = cy - k * .62, out = [], a = k * (.4 + r() * .08);
    out.push(S(P, w * 1.1, { tone: .5, dry: .15 }));
    for (const q of [a, a - w * 1.5]) out.push(S([[.5 - q, top], ...path(6, u => [.5 - q * Math.cos(u * Math.PI), top - k * .3 - q * .95 * Math.sin(u * Math.PI)]), [.5 + q, top]], w * .8, hand(r)));
    out.push(dot(r, .5, cy - k * .12, k * .15), S([[.5, cy - k * .08], [.5 + j(r, .008), cy + k * .34]], w * 1.2, { tone: .8, dry: .05, taper: .1 }));
    if (chain) for (const d of [-1, 1]) for (let i = 0, n = 4; i < n; i++) { const u = (i + .5) / n, x = .5 + d * (a + u * (.47 - a)), y = top - k * .62 - u * u * .16; out.push(i % 2 ? S([[x - .05, y + d * .022], [x + .05, y - d * .022]], w * 1.15, { ...hand(r), taper: .1 }) : S(arc(x, y, .056, .034, r(), 6.6 + r(), r, .003, -d * .4), w * .7, hand(r))); }
    return fit(out);
  } },
  ribbon: { label: 'Ribbon', size: .62, make: r => {
    // a line wound around someone standing in the middle: each pass is a long S, left out where it goes behind them
    const n = pick(r, 1, 2, 2, 3, 3, 4), kind = pick(r, 'smooth', 'smooth', 'bumpy', 'spiky'), R = [.1, .075, .052, .04][n - 1], fall = [.16, .1, .07, .05][n - 1] * (.4 + r() * .9), A = .27 + r() * .11, body = .5 + r() * .22, step = fall + 4 * R + .02 + r() * .03, p1 = r() * 6, w = .019, out = [];
    const wide = y => A * (1 + .16 * Math.sin(y * 4.5 + p1)) + j(r, .012), put = pts => {
      const p = kind === 'smooth' ? pts : smooth(pts, kind === 'bumpy' ? .034 : .042).map(([x, y], i, l) => { const [X, Y] = l[Math.min(l.length - 1, i + 1)], [U, V] = l[Math.max(0, i - 1)], d = Math.hypot(X - U, Y - V) || 1, k = (i % 2 ? 1 : -1) * (kind === 'bumpy' ? .008 : .019) * (.5 + r()); return [x - (Y - V) / d * k, y + (X - U) / d * k]; });
      out.push(S(p, w, { ...(kind === 'spiky' ? straight : {}), tone: .35 + r() * .5, dry: .25, taper: .55 }));
    };
    const hook = (y, d) => { const a = wide(y); return [[.5 + d * a * body, y - d * R], [.5 + d * a * .86, y - d * R * .72], [.5 + d * a, y], [.5 + d * a * .84, y + d * R * .78]]; }; // out past the side and back in front
    for (let i = 0; i < n; i++) { const y = i * step, c = y + R * 2 + fall / 2; put([...hook(y + R, 1), [.5 + A * .3, c - fall * .22 + j(r, .008)], [.5 - A * .3, c + fall * .22 + j(r, .008)], ...hook(y + R * 3 + fall, -1).reverse()]); }
    if (r() > .45) put(hook(n * step + R, 1).slice(0, 3)); if (r() > .45) put(hook(-R * 1.2, -1).slice(0, 3));
    return fit(lean(out, j(r, .22), pick(r, 1, -1)));
  } },
  contour: { label: 'Contour lines', size: .62, make: r => {
    const n = upto(r, 4, 8), w = .017, out = [], q = [r() * 6, r() * 6, r() * 6];
    if (r() > .7) { // a hill seen from above
      const sq = .65 + r() * .3; for (let i = 0; i < n; i++) { const k = .44 * (1 - i / (n + .4)), a0 = r() * 6; out.push(S(path(30, u => { const a = a0 + u * (TAU + .12), R = k * (1 + .13 * Math.sin(2 * a + q[0] + i * .12) + .07 * Math.sin(3 * a + q[1] + i * .2)); return [.5 + R * Math.cos(a), .5 + R * sq * Math.sin(a)]; }), w, { ...hand(r), dry: .3, taper: .15 })); }
      return fit(lean(out, j(r, .6)));
    }
    // lines that run side by side round a bend, always spread on its outer side so they never cross
    const bow = 1.3 + r() * 1.5, at = .3 + r() * .3, gap = .05 + r() * .02, len = 1 + r() * .3; let x = 0, y = 0; const mid = [];
    for (let i = 0; i <= 40; i++) { const u = i / 40, h = 1 / (1 + Math.exp(-(u - at) * 13)), a = bow * h + .32 * Math.sin(u * 7 + q[0]) * (1 - .5 * h); mid.push([x, y, a, u]); x += Math.cos(a) * len / 40; y += Math.sin(a) * len / 40; }
    for (let k = 0; k < n; k++) out.push(S(mid.filter((_, i) => i % 2 === 0).map(([X, Y, a, u]) => { const d = k * gap * (.85 + .28 * Math.sin(u * 4 + q[1])) + .007 * Math.sin(u * 11 + k * 1.3 + q[2]); return [X + Math.sin(a) * d, Y - Math.cos(a) * d]; }).slice(upto(r, 0, 2), 21 - upto(r, 0, 2)), w, { ...hand(r), dry: .3 }));
    const all = out.flatMap(z => z.pts), X = all.map(p => p[0]), Y = all.map(p => p[1]), k = .88 / Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y));
    return fit(lean(fit(out.map(z => ({ ...z, pts: z.pts.map(p => [p[0] * k, p[1] * k]) }))), r() * TAU, pick(r, 1, -1)));
  } },
  jag: { label: 'Jagged line', size: .42, make: r => {
    const n = upto(r, 4, 10), loose = r() > .7, amp = (.07 + r() * .08) * (n > 7 ? .7 : 1), drift = j(r, .12), p = path(n, u => { const i = Math.round(u * n); return [.05 + .9 * (u + (i && i < n ? j(r, .32 / n) : 0)), .5 + (i % 2 ? 1 : -1) * amp * (.45 + r() * .85) + drift * Math.sin(u * 3.1)]; });
    const out = [S(p, .027, { curved: loose, tone: .4 + r() * .4, dry: .25 })], more = r();
    if (more > .75) out.push(S(p.map(([x, y]) => [x + .02 + j(r, .01), y + .12 + j(r, .012)]), .024, { curved: loose, ...hand(r) })); else if (more > .5) out.push(S(shake(r, p.slice(1, -1), .01), .018, { curved: loose, tone: .95, dry: .5 }));
    return fit(lean(out, j(r, .5)));
  } },
  shout: { label: 'Shout lines', size: .34, make: r => {
    const n = upto(r, 3, 5), jagged = r() > .5, fan = .5 + r() * .5, w = .034, out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - .5) * 2 * fan + j(r, .06), l = .42 + r() * .28, k = upto(r, 4, 6) + (jagged ? 0 : 1), c = Math.cos(a), s = Math.sin(a), d0 = .24 + r() * .05, flip = pick(r, 1, -1);
      out.push(S(path(k, u => { const d = d0 + l * u, e = (Math.round(u * k) % 2 ? 1 : -1) * flip * (jagged ? .034 : .026) * (.7 + r() * .6); return [c * d - s * e, .5 + s * d + c * e]; }), w, { curved: !jagged, ...hand(r) }));
    }
    return fit(lean(out, 0, pick(r, 1, -1)));
  } },
  raycrown: { label: 'Ray ring', size: .62, make: r => {
    const open = r() > .4 ? .7 + r() * .5 : 0, l = .08 + r() * .08, tips = r() > .65, R = .44 - l * 1.3 - (tips ? .06 : 0), sq = .85 + r() * .15, n = Math.round((TAU - open * 2) * R * sq / (.075 + r() * .035));
    return fit(rays(r, .5, .5, R * sq, R, Math.PI / 2 + open, Math.PI / 2 + TAU - open, n, l, .027 + r() * .009, tips));
  } },
  glowhalo: { label: 'Glowing halo', size: .46, make: r => {
    const n = upto(r, 2, 4), a0 = r() * 6, rx = .33, ry = .075 + r() * .035, d1 = r() * 6, out = [];
    out.push(S(path(n * 14, u => { const a = a0 + u * TAU * n, k = 1 + .05 * Math.sin(a * .37 + d1) - u * .05; return [.5 + rx * k * Math.cos(a) + .012 * Math.sin(a * .6), .56 + ry * k * Math.sin(a) + .014 * Math.sin(a * .45 + d1)]; }), .021, { tone: .45, dry: .35 }));
    if (r() > .5) out.push(S(path(12, u => { const a = a0 + 2 + u * 4; return [.5 + rx * .98 * Math.cos(a), .56 + ry * Math.sin(a)]; }), .016, { tone: .95, dry: .5 }));
    out.push(...rays(r, .5, .56, rx + .06, ry + .07, Math.PI * .97, Math.PI * 2.03, upto(r, 6, 9), .1, .021));
    return fit(lean(out, j(r, .2)));
  } },
  tail: { label: 'Devil tail', size: .42, make: r => {
    const amp = .1 + r() * .1, m = pick(r, 1, 1.5), p = path(12, u => [.05 + .72 * u, .62 - .22 * u + amp * Math.sin(u * TAU * m * .75 + 2.6)]), e = p.at(-1), z = p.at(-2), a = Math.atan2(e[1] - z[1], e[0] - z[0]), c = Math.cos(a), s = Math.sin(a), put = (x, y) => [e[0] + x * c - y * s, e[1] + x * s + y * c], w = .026, l = .2 + r() * .06, b = .085 + r() * .035, out = [S(p, w * 1.1, { tone: .5, dry: .2, taper: .2 })];
    const T = put(l, 0), A = put(-.055, b), B = put(-.055, -b), C = put(.015, 0), up = bend(B, put(l * .5, -b * 1.05), T), low = bend(T, put(l * .5, b * 1.05), A), kind = pick(r, 'hatch', 'hatch', 'full', 'none');
    if (kind !== 'none') out.push(...hatch(r, [...up, ...low, C], a + 1.1, kind === 'full' ? .024 : .034, kind === 'full' ? .024 : .015, .8));
    out.push(S(up, w, hand(r)), S(low, w, hand(r)), S(bend(A, put(.03, b * .3), C, 3), w, hand(r)), S(bend(C, put(.03, -b * .3), B, 3), w, hand(r)));
    return fit(lean(out, j(r, .4), pick(r, 1, -1)));
  } },
  streamer: { label: 'Streamer', size: .32, make: r => {
    const kind = pick(r, 'curl', 'wave', 'band', 'band'), t = j(r, .7), w = .036, q = r() * 6;
    if (kind === 'wave') { const m = 1.2 + r() * 1.3; return fit(lean([S(path(20, u => [.06 + .88 * u, .5 + (.06 + .1 * u) * Math.sin(u * TAU * m + q)]), w * 1.15, { tone: .4 + r() * .4, dry: .25 })], t)); }
    if (kind === 'curl') { const n = upto(r, 2, 4), R = .19 - n * .02; return fit(lean([S(path(n * 14, u => { const a = u * TAU * n + 2; return [.12 + .76 * u - R * .8 * Math.cos(a) * (1 - .4 * u), .5 + R * Math.sin(a) * (1 - .4 * u) + .08 * Math.sin(u * 4 + q)]; }), w, { tone: .4 + r() * .4, dry: .25 })], t)); }
    // a paper band: both edges, shut at the ends, shaded where it turns away
    const m = 1 + r() * .7, h = .13 + r() * .05, amp = .1 + r() * .05, Y = u => .43 + amp * Math.sin(u * TAU * m + q), X = u => .08 + .84 * u, up = path(18, u => [X(u), Y(u)]), low = path(18, u => [X(u) + .035, Y(u) + h]), out = [];
    out.push(S(up, w, hand(r)), S(low, w, hand(r)), edge(r, up[0], low[0], w), edge(r, up.at(-1), low.at(-1), w));
    for (let i = 1; i < 18; i++) if (Y(i / 18 + .02) < Y(i / 18 - .02)) out.push(edge(r, mix(up[i], low[i], .12), mix(up[i], low[i], .55 + r() * .3), w * .6));
    return fit(lean(out, t));
  } },
  star: { label: 'Star', size: .16, make: r => star(r) },
  heart: { label: 'Heart', size: .2, make: r => {
    const a = heartPts(r, .5, .47, .41), out = [S(a, .05, { tone: .4 + r() * .3 })];
    if (r() > .45) out.push(S(heartPts(r, .5, .47, .39).slice(2, 16), .035, { tone: .95 }));
    return out;
  } },
  moon: { label: 'Moon', size: .24, make: r => {
    const R = .4, h = .45 + r() * .55, P = -R + .15 + r() * .27, cx = (R * R - P * P) / (2 * (R * Math.cos(h) - P)), t = Math.atan2(R * Math.sin(h), R * Math.cos(h) - cx);
    const a = j(r, .6), f = r() > .5 ? 1 : -1, put = p => turn(p, a, f), w = .046 + r() * .014;
    const back = put(arc(.5, .5, R, R, h, TAU - h, r, .006)), front = put(arc(.5 + cx, .5, P < cx ? cx - P : P - cx, P < cx ? cx - P : P - cx, t, TAU - t, r, .006)), out = [];
    if (r() > .45) { // each horn is hatched on its own, so no line crosses the hollow
      const u = back.length >> 1, v = front.length >> 1, z = pick(r, -.9, .8, .2) + j(r, .2);
      out.push(...hatch(r, [...back.slice(0, u + 1), ...front.slice(0, v + 1).reverse()], z, .07, .05, .7), ...hatch(r, [...back.slice(u), ...front.slice(v).reverse()], z, .07, .05, .7));
    }
    out.push(S(back, w, { tone: .55, dry: .2 }), S(front, w * .85, { tone: .35 + r() * .4, dry: .25 }));
    if (r() > .5) { const [q] = put([[.5 + R * .62, .5 + j(r, .08)]]); out.push(...star(r, q[0], q[1], .1, .03)); }
    return out;
  } },
  fullheart: { label: 'Filled heart', size: .14, make: r => { const a = heartPts(r, .5, .47, .4); return [...hatch(r, a, -.9 + j(r, .3), .075, .062), S(a, .055, { tone: .7 })]; } },
  bolt: { label: 'Bolt', size: .24, make: r => {
    const n = upto(r, 1, 3), lean = .1 + r() * .16, f = r() > .5 ? 1 : -1, c = [];
    // the middle line drops, jumps back at every kink, and drops again
    for (let i = 0; i <= n; i++) { const y0 = i / (n + 1), y1 = (i + 1) / (n + 1), k = .1 + r() * .07; c.push([.5 + lean * (1 - 2 * y0) + (i ? k : 0), .05 + .9 * y0 - (i ? .05 : 0)], [.5 + lean * (1 - 2 * y1) - (i < n ? k : 0), .05 + .9 * y1 + (i < n ? .03 : 0)]); }
    if (r() > .55) { // one heavy stroke, gone over again
      const p = turn(shake(r, c, .02), 0, f), w = .1 + r() * .03; return fit([S(p, w, { ...straight, tone: .4 + r() * .2, dry: .3 }), S(shake(r, p, .015), w * .45, { ...straight, tone: .95, dry: .5 })], .08);
    }
    const m = c.length - 1, wd = i => .125 * (1 - i / m) ** .7 + .012, P = turn(shake(r, [...c.slice(0, m).map(([x, y], i) => [x - wd(i), y]), c[m], ...c.slice(0, m).map(([x, y], i) => [x + wd(i), y - .02]).reverse()], .012), 0, f), out = [];
    if (r() > .4) out.push(...hatch(r, P, pick(r, -.7, .5) + j(r, .2), .06, .045, .7));
    P.forEach((p, i) => out.push(edge(r, p, P[(i + 1) % P.length], .046)));
    return fit(out);
  } },
  sun: { label: 'Spiral sun', size: .7, make: r => {
    const out = [], a0 = r() * TAU, d = r() > .5 ? 1 : -1;
    for (let k = 0; k < 2; k++) {
      const p = []; for (let i = 0; i <= 64; i++) { const t = i / 64, a = a0 + d * t * TAU * 3.6, q = .015 + .215 * t ** .85 + k * .012; p.push([.5 + q * Math.cos(a) + j(r, .004), .5 + q * Math.sin(a) + j(r, .004)]); }
      out.push(S(p, k ? .022 : .046, { tone: k ? 1 : .55, dry: .12 }));
    }
    const n = 8 + (r() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU, h = TAU / n * .42, pt = (ang, q) => [.5 + q * Math.cos(ang), .5 + q * Math.sin(ang)];
      out.push(S([pt(a - h, .285 + r() * .02), pt(a - h * .3, .4 + r() * .08), pt(a - h * .1 + j(r, .05), .31 + r() * .02), pt(a + h * .45, .37 + r() * .05), pt(a + h, .29 + r() * .02)], .017, { ...straight, tone: .4 + r() * .5, dry: .4 }));
    }
    return out;
  } },
  flower: { label: 'Flower', size: .26, make: r => {
    const stem = r() > .5, kind = pick(r, 'round', 'point', 'daisy'), n = kind === 'daisy' ? upto(r, 9, 13) : upto(r, 4, 7), R = stem ? .27 : .43, cx = .5 + (stem ? j(r, .06) : 0), cy = stem ? .31 : .5, a0 = r() * TAU, w = (stem ? .036 : .046), core = R * (.17 + r() * .1), out = [];
    const pt = (a, q) => [cx + q * Math.cos(a) + j(r, R * .025), cy + q * Math.sin(a) + j(r, R * .025)];
    if (stem) {
      const b = j(r, .13), foot = [.5 + b, .97], mid = [.5 - b * .5, .72]; out.push(S([[cx, cy + R * .8], mid, foot], w, { tone: .4 }));
      for (const d of r() > .4 ? [1, -1] : [pick(r, 1, -1)]) { const y = .76 + r() * .1, x = .5 + b * (y - .72) * 3 - b * .4, l = .15 + r() * .08; out.push(S([[x, y], [x + d * l * .45, y - .1], [x + d * l, y - .1 - r() * .04], [x + d * l * .7, y - .01], [x, y]], w * .8, { tone: .3 + r() * .5 })); }
    }
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + j(r, .07), q = R * (.9 + r() * .16), hw = Math.PI / n * (.82 + r() * .16), o = { tone: .3 + r() * .6, dry: .25 };
      if (kind === 'daisy') out.push(S([pt(a, core * 1.25), pt(a + j(r, .06), q * .65), pt(a, q)], w * 2.1, { ...o, taper: .1 }));
      else if (kind === 'point') { const tip = pt(a, q); out.push(S([pt(a - .1, core), pt(a - hw * .95, q * .55), tip], w, o), S([tip, pt(a + hw * .95, q * .55), pt(a + .1, core)], w * .9, o)); }
      else out.push(S([pt(a - hw * .5, core), pt(a - hw, q * .66), pt(a - hw * .55, q * .97), pt(a + hw * .55, q * .97), pt(a + hw, q * .66), pt(a + hw * .5, core)], w, o));
    }
    const c = pick(r, 'dot', 'spiral', 'ring');
    if (c === 'dot') out.push(dot(r, cx, cy, core * 1.1));
    else if (c === 'ring') out.push(S(arc(cx, cy, core, core, a0, a0 + 6.8, r, .004), w * .8, { tone: .9 }));
    else { const p = []; for (let i = 0; i <= 20; i++) { const t = i / 20; p.push([cx + core * 1.25 * t * Math.cos(a0 + t * 12), cy + core * 1.25 * t * Math.sin(a0 + t * 12)]); } out.push(S(p, w * .7, { tone: .9 })); }
    return out;
  } },
  planet: { label: 'Planet', size: .26, make: r => {
    const t = -.22 + j(r, .3), R = .21, out = [];
    out.push(S(arc(.5, .5, R, R, 2.9 + t, 6.4 + t, r, .006), .06, { tone: .62 }), S(arc(.5, .5, R - .012, R - .012, 3 + t, 5.2 + t, r, .005), .03, { tone: 1, dry: .5 }), S(arc(.5, .5, R, R * .98, .35 + t, 2.7 + t, r, .006), .042, { tone: .25 }));
    out.push(S(arc(.5, .5, .43, .1, -.5, 3.7, r, .006, t), .05, { tone: .8 }), S(arc(.5, .5, .41, .085, 3.4, .2, r, .006, t).slice(0, 7), .024, { tone: .3 }), S(arc(.5, .505, .44, .125, .1, 2.9, r, .005, t), .036, { tone: .3 }));
    return out;
  } },
  crystal: { label: 'Crystal', size: .26, make: r => {
    const out = [], w = .04 + r() * .008, face = (P, on) => { if (on) out.push(...hatch(r, P, pick(r, -.9, .7, 1.3) + j(r, .2), .062, .042, .7)); }, ring = P => P.forEach((p, i) => out.push(edge(r, p, P[(i + 1) % P.length], w)));
    if (r() > .5) { // a cut stone seen from above
      const n = upto(r, 5, 8), a0 = r() * TAU, sq = .75 + r() * .25, c = [.5 + j(r, .05), .5 + j(r, .05)], k = .42 + r() * .16, lit = r() * n | 0, P = [], Q = [];
      for (let i = 0; i < n; i++) { const a = a0 + (i + j(r, .22)) / n * TAU, q = .43 * (.88 + r() * .14); P.push([.5 + q * Math.cos(a), .5 + q * sq * Math.sin(a)]); }
      for (const p of P) Q.push(mix(c, p, k + j(r, .05)));
      P.forEach((p, i) => { const b = (i + 1) % n; face([p, P[b], Q[b], Q[i]], i === lit || i === (lit + 1) % n && r() > .5); }); ring(P); ring(Q); P.forEach((p, i) => out.push(edge(r, p, Q[i], w * .8)));
      return out;
    }
    // or a cluster of standing points
    const n = upto(r, 1, 3), order = [0, -1, 1].slice(0, n).reverse();
    for (const s of order) {
      const h = s ? .42 + r() * .2 : .84, b = (s ? .085 : .125) + r() * .035, a = s * (.38 + r() * .16) + j(r, .06), c = Math.cos(a), q = Math.sin(a), x0 = .5 + s * .13, y0 = .93, put = (x, y) => [x0 + x * c + y * q, y0 + x * q - y * c];
      const m = j(r, b * .5), sh = h * (.68 + r() * .1), L = put(-b * .75, 0), M = put(m, -.03), Z = put(b * .75, 0), l = put(-b, sh), k = put(m, sh - .06), z = put(b, sh + j(r, .03)), T = put(j(r, b * .5), h);
      face(r() > .5 ? [L, M, k, l] : [M, Z, z, k], true); for (const [u, v] of [[L, l], [l, T], [T, z], [z, Z], [Z, M], [M, L], [M, k], [k, T], [l, k], [k, z]]) out.push(edge(r, u, v, w));
    }
    return fit(out);
  } },
  halo: { label: 'Halo', size: .34, make: r => { const t = .15 + j(r, .2); return [0, 1, 2].map(i => S(arc(.5 + j(r, .008), .5 + j(r, .008), .43 - i * .012, .13 - i * .012, r() * 6, r() * .5 + 12.4 - (i ? 5 : 0), r, .004, t), .024, { tone: .3 + i * .3, dry: .3 })); } },
  rosette: { label: 'Rosette', size: .3, make: r => {
    const m = upto(r, 3, 9), p = pick(r, 1, 2, 3), s = p < m / 2 && gcd(m, p) === 1 ? p : 1, d = .3 + r() * .34, a0 = r() * TAU, n = m * s * 12, q = [];
    // one line that never lifts: two turning arms, m lobes, closing on itself
    for (let i = 0; i <= n + 3; i++) { const t = i / n * TAU; q.push([.5 + .43 * ((1 - d) * Math.cos(s * t + a0) + d * Math.cos((s - m) * t + a0)) + j(r, .005), .5 + .43 * ((1 - d) * Math.sin(s * t + a0) + d * Math.sin((s - m) * t + a0)) + j(r, .005)]); }
    const w = m * s > 9 ? .026 : .036, out = [S(q, w, { tone: .55, dry: .2 })];
    if (r() > .55) out.push(dot(r, .5, .5, .035 + r() * .03));
    return out;
  } },
  cross: { label: 'Cross', size: .42, make: r => {
    const a = .4 + j(r, .01), b = .6 + j(r, .01), t = .03, h = .57 + j(r, .02), k = .74 + j(r, .02), P = [[a, t], [b, t], [b, h], [.86, h], [.86, k], [b, k], [b, .97], [a, .97], [a, k], [.14, k], [.14, h], [a, h]];
    const out = []; P.forEach((p, i) => { const q = P[(i + 1) % 12]; out.push(S([[p[0] + j(r, .008), p[1] + j(r, .008)], [q[0] + j(r, .008), q[1] + j(r, .008)]], .021, { ...straight, tone: .2 + r() * .6, dry: .15 })); });
    return [...hatch(r, [[a, t], [b, t], [b, .97], [a, .97]], .85, .046, .035, .35), ...hatch(r, [[b, h], [.86, h], [.86, k], [b, k]], .85, .042, .032, .5), ...hatch(r, [[.14, h], [a, h], [a, k], [.14, k]], .85, .042, .032, .5), ...out];
  } },
  cloud: { label: 'Cloud', size: .5, make: r => {
    const w = .021, u = () => j(r, .015), out = [], q = .165 + r() * .03, cx = .46 + u();
    out.push(S([...arc(cx, .4, q, q, .35, -4.2, r, .003)], w, { tone: .7 }));
    out.push(S(arc(cx + .23, .42 + u(), .1, .09, 3.6, 7.3, r, .003), w, { tone: .5 }), S(arc(cx - .25, .47 + u(), .09, .085, -.4, -4.4, r, .003), w, { tone: .45 }));
    const curl = (x, y, k, d, a) => { const p = []; for (let i = 0; i <= 16; i++) { const t = i / 16, z = a + d * t * 5.4, m = k * (1 - t * .8); p.push([x + m * Math.cos(z), y + m * Math.sin(z)]); } return S(p, w, { tone: .75 }); };
    out.push(curl(cx + .06, .5, .055, 1, 3), curl(cx + .24, .56, .045, -1, 0), curl(cx - .2, .55, .04, 1, 3.4));
    out.push(S([[cx + .31, .48], [cx + .37, .53], [.97, .5 + u()], [.89, .6], [cx + .33, .61], [cx + .25, .63]], w, { tone: .5 }));
    out.push(S([[cx - .31, .54], [cx - .36, .58], [.03, .57 + u()], [.12, .66], [cx - .24, .64], [cx - .17, .65]], w, { tone: .6 }));
    out.push(S(arc(cx - .08, .62, .1, .075, 2.8, .4, r, .003), w, { tone: .4 }), S(arc(cx + .12, .64, .12, .08, 2.8, .2, r, .003), w, { tone: .6 }));
    for (let i = 0; i < 6; i++) out.push(dot(r, cx + j(r, .3), .46 + j(r, .08), .009));
    return out;
  } },
  flame: { label: 'Flame', size: .24, make: r => {
    // a tall tongue whose tip hooks over, with a lick splitting off either side, both or neither
    const f = r() > .5 ? 1 : -1, w = .044 + r() * .01, hook = .05 + r() * .13, W = .25 + r() * .06, licks = pick(r, [1, 0], [0, 1], [1, 1], [1, 1], [0, 0]), top = [.5 + hook, .05], out = [], q = () => ({ tone: .3 + r() * .55, dry: .2 });
    const side = (d, on) => { // from the tip down one side to the foot
      const inner = d < 0 ? [[.5 - .1 + hook * .1, .27], [.5 - W * .62, .45]] : [[.5 + hook * .35 + .03, .2], [.5 + .1 + hook * .3, .34], [.5 + W * .55, .47]];
      const foot = [[.5 + d * W * 1.02, .7], [.5 + d * W * .74, .88], [.5, .945]];
      if (!on) return [S(shake(r, [top, ...inner, ...foot], .008), w, q())];
      const v = [.5 + d * W * (.5 + r() * .12), .5 + r() * .05], tip = [.5 + d * W * (1.05 + r() * .2), .22 + r() * .16];
      return [S(shake(r, [top, ...inner.slice(0, -1), v], .008), w, q()), S([v, [v[0] + d * W * .33, v[1] - .06], tip], w * .95, q()), S([tip, [.5 + d * W * 1.13, .5], ...foot], w, q())];
    };
    out.push(...side(-1, licks[0]), ...side(1, licks[1]));
    const k = .09 + r() * .04, y = .55 + r() * .08, x = .5 + hook * .5;
    out.push(S([[x, y], [.5 - k * .45, y + .1], [.5 - k, .77], [.5 - k * .5, .86], [.5 + k * .5, .86], [.5 + k, .77], [.5 + k * .6, y + .1], [x, y]], w * .8, { tone: .9, dry: .3 }));
    if (r() > .6) out.push(dot(r, .5, .79, .035));
    return fit(out.map(z => ({ ...z, pts: turn(z.pts, 0, f) })));
  } },
  drop: { label: 'Drop', size: .13, make: r => {
    const out = [], c = .5 + j(r, .02), b = .82, k = .085 + r() * .025;
    out.push(S([[c, .36 + r() * .1], [c - k * .3, .62], [c - k, b - .02], [c - k * .5, b + .075], [c + k * .5, b + .075], [c + k, b - .02], [c + k * .3, .62], [c + .004, .38]], .034, { tone: .3 }));
    const p = []; for (let i = 0; i < 9; i++) p.push([c + j(r, k * .55), b + .01 + j(r, .05)]); out.push(S(p, .036, { tone: .85, dry: .1 }));
    if (r() > .3) out.push(S([[c, .17 + r() * .04], [c + j(r, .006), .27]], .026, { tone: .2 }));
    out.push(dot(r, c, .08, .021)); return out;
  } },
  dot: { label: 'Dot', size: .06, make: r => [dot(r, .5, .5, .36)] },
  sparkle: { label: 'Sparkle', size: .12, make: r => {
    const n = r() > .5 ? 4 : 3, rot = j(r, .12), out = [];
    for (let i = 0; i < n; i++) { const a = rot + Math.PI / 2 + i * Math.PI / n, l = i ? .3 + r() * .07 : .44; out.push(S([[.5 - l * Math.cos(a), .5 - l * Math.sin(a)], [.5 + l * Math.cos(a), .5 + l * Math.sin(a)]], .055, { tone: .3 + r() * .6, taper: .7 })); }
    return out;
  } },
  burst: { label: 'Burst', size: .6, make: r => {
    const out = [], n = 17 + (r() * 8 | 0), a0 = r() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + j(r, .07), p = .15 + r() * .06, q = .27 + r() * .21; out.push(S([[.5 + p * Math.cos(a), .5 + p * Math.sin(a)], [.5 + q * Math.cos(a + j(r, .02)), .5 + q * Math.sin(a)]], .012 + r() * .013, { tone: .2 + r() * .7, dry: .75, taper: .8 })); }
    return out;
  } },
  underline: { label: 'Underline', size: .5, make: r => {
    const kind = pick(r, 'plain', 'wave', 'hook'), n = upto(r, 1, 3), t = j(r, .07), w = .036 + r() * .012, bow = j(r, .05), out = [];
    if (kind === 'hook') { // one line that turns back on itself
      const p = []; for (let i = 0; i <= n; i++) { const y = .42 + i * .075, l = .43 - i * (.06 + r() * .04), d = i % 2 ? -1 : 1; p.push([.5 - d * l, y + d * .015], [.5, y + bow * .5 - .012], [.5 + d * l, y - d * .01]); }
      return [S(turn(p, t), w * .9, { tone: .5, dry: .35 })];
    }
    const f = r() * 6, k = 14 + r() * 16;
    for (let i = 0; i < n; i++) {
      const y = .5 + (i - (n - 1) / 2) * .085, a = .05 + i * r() * .1, b = .95 - i * r() * .16, p = [];
      for (let q = 0; q <= 24; q++) { const u = q / 24, x = a + (b - a) * u; p.push([x, y + bow * Math.sin(u * Math.PI) + (kind === 'wave' ? .02 * Math.sin(x * k + f) : 0) + j(r, .002)]); }
      out.push(S(turn(p, t), w * (i ? .75 : 1), { tone: .3 + r() * .6, dry: .35 + r() * .2 }));
    }
    return out;
  } },
  scribble: { label: 'Scribble', size: .26, make: r => {
    const t = .42 + j(r, .2), c = Math.cos(t), s = Math.sin(t), n = 5 + (r() * 3 | 0), out = [];
    for (let i = 0; i < n; i++) { const y = (i / (n - 1) - .5) * .42, l = .37 * (1 - Math.abs(i / (n - 1) - .45) * .5) * (.8 + r() * .35), m = j(r, .06), f = r() > .5 ? 1 : -1; out.push(S([[-l * f + m, y + j(r, .02)], [m, y + j(r, .02)], [l * f + m, y + j(r, .02)]].map(([x, z]) => [.5 + x * c - z * s, .5 + x * s + z * c]), .085 + r() * .035, { tone: .2 + r() * .75, dry: .45 })); }
    return out;
  } },
  loops: { label: 'Loops', size: .55, make: r => {
    const n = upto(r, 3, 8), pitch = .8 / n, h = Math.min(.24, pitch * (.65 + r() * .75)), fat = pitch * (.62 + r() * .3), sl = j(r, .45), grow = j(r, .5), t = j(r, .1), p = [], N = n * 14, dir = r() > .5 ? 1 : -1;
    for (let i = 0; i <= N; i++) { const u = i / N, a = u * n * TAU, k = 1 + grow * (u - .5) * 1.4 + j(r, .03), y = -dir * h * k * Math.cos(a); p.push([.08 + .84 * u - fat * k * Math.sin(a) - y * sl, .5 - y]); }
    return fit([S(turn(p, t), .026 + r() * .01, { tone: .5, dry: .3 })]);
  } },
  tangle: { label: 'Tangle', size: .34, make: r => {
    // a wandering square-cornered line that fills a rough disc
    const p = [[.74, .03], [.66, .17], [.7, .23], [.64, .27]]; let a = 2.6, x = .62, y = .34;
    for (let i = 0; i < 44; i++) {
      let best = null;
      for (let t = 0; t < 9; t++) {
        const b = a + (r() > .5 ? 1 : -1) * (.8 + r() * 1.1), l = .06 + r() * .1, X = x + l * Math.cos(b), Y = y + l * Math.sin(b);
        const near = Math.min(...p.slice(0, -1).map(q => Math.hypot(q[0] - X, q[1] - Y))), out = Math.max(0, Math.hypot(X - .47, Y - .58) - .36);
        const v = near - out * 6; if (!best || v > best.v) best = { v, b, X, Y };
      }
      a = best.b; x = best.X; y = best.Y; p.push([x, y]);
    }
    return [S(p, .023, { ...straight, tone: .7, dry: .15 })];
  } },
  wire: { label: 'Barbed wire', size: .9, make: r => {
    const f = r() * 6, amp = .05 + r() * .05, Y = x => .5 + amp * Math.sin(x * 6 + f) + amp * .5 * Math.sin(x * 11 + f * 2), out = [];
    for (const k of [0, 1]) { const p = []; for (let i = 0; i <= 60; i++) { const x = .02 + .96 * i / 60; p.push([x, Y(x) + .013 * Math.sin(x * 34 + k * Math.PI)]); } out.push(S(p, .0125, { tone: k ? .95 : .35, dry: .15 })); }
    const n = 3 + (r() * 2 | 0); for (let i = 0; i < n; i++) { const x = .1 + .8 * (i + .1 + r() * .5) / n; out.push(...barb(r, x, Y(x), .042, j(r, .3))); }
    return out;
  } },
  ticks: { label: 'Ticks', size: .22, make: r => {
    const n = upto(r, 3, 6), sp = .42 + r() * .5 + n * .04, a0 = j(r, .5), long = r() > .5, w = .082 - n * .005, out = [];
    for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, a = a0 - Math.PI / 2 + u * sp + j(r, .06), q = .34 + r() * .05, l = (long ? .5 - .2 * Math.abs(u) : .26 + .16 * Math.abs(u)) * (.85 + r() * .3), c = Math.cos(a), s = Math.sin(a); out.push(S([[.5 + q * c, .88 + q * s], [.5 + (q + l * .5) * c + j(r, .008), .88 + (q + l * .5) * s + j(r, .008)], [.5 + (q + l) * c, .88 + (q + l) * s]], w * (.85 + r() * .3), { tone: .3 + r() * .6, dry: .35, taper: .55 })); }
    return fit(out);
  } },
  waves: { label: 'Three lines', size: .9, make: r => { const f = r() * 6, b = .3 + r() * .4; return [0, 1, 2].map(k => { const p = []; for (let i = 0; i <= 44; i++) { const x = i / 44, t = Math.max(0, (x - b) / (1 - b)); p.push([.02 + x * .96, .45 + k * .035 + .1 * Math.min(1, t * 2.2) + .022 * Math.min(1, t * 3) * Math.sin(x * 34 + f) + j(r, .0012)]); } return S(p, .0095, { tone: .35 + r() * .5, dry: .3 }); }); } },
  speed: { label: 'Speed lines', size: .5, make: r => {
    const n = upto(r, 4, 9), gap = .06 + r() * .025, t = pick(r, 0, -.5, .5) + j(r, .15), fan = r() > .6 ? .5 : 0, f = r() > .5 ? 1 : -1, out = [];
    for (let i = 0; i < n; i++) { const v = i - (n - 1) / 2, y = .5 + v * gap + j(r, .012), a = .06 + r() * .3, b = .94 - r() * r() * .35, Y = x => y + v * gap * fan * (x - .5); out.push(S(turn([[a, Y(a)], [(a + b) / 2, Y((a + b) / 2) + j(r, .005)], [b, Y(b)]], t, f), .02 + r() * .018, { tone: .2 + r() * .7, dry: .55, taper: .7 })); }
    return fit(out);
  } },
  shiver: { label: 'Shiver', size: .3, make: r => [0, 1, 2].slice(0, 2 + (r() * 2 | 0)).map(k => { const p = [], f = r() * 6, l = .6 + r() * .35; for (let i = 0; i <= 20; i++) { const t = i / 20; p.push([.5 - l / 2 + l * t, .4 + k * .09 + .022 * Math.sin(t * 20 + f)]); } return S(p, .024, { tone: .3 + r() * .5, dry: .6 }); }) },
  arcs: { label: 'Echo arcs', size: .3, make: r => {
    const n = upto(r, 2, 5), a = pick(r, 0, 1, 2, 3) * Math.PI / 2 + j(r, .5), h = .5 + r() * .75, q0 = .22 + r() * .12, gap = (.78 - q0) / Math.max(2, n - 1) * (.75 + r() * .25), sq = .85 + r() * .15, ox = .5 - Math.cos(a) * .42, oy = .5 - Math.sin(a) * .42, out = [];
    for (let i = 0; i < n; i++) { const q = q0 + i * gap, d = h * (1 + j(r, .16)); out.push(S(arc(ox, oy, q, q * sq, a - d + j(r, .08), a + d, r, .005), .052 - n * .003 + j(r, .005), { tone: .3 + r() * .6, dry: .35, taper: .5 })); }
    return fit(out);
  } },
  zigzag: { label: 'Zigzag', size: .5, make: r => [S(zig(r, .06, .56, .94, .44, 13 + (r() * 6 | 0), .055), .026, { ...straight, tone: .45, dry: .5 }), S(zig(r, .1, .56, .7, .47, 9, .045), .016, { ...straight, tone: .95, dry: .6 })] },
  stitch: { label: 'Stitches', size: .5, make: r => {
    const n = upto(r, 6, 11), kind = pick(r, 'dash', 'cross', 'rail'), way = pick(r, 'bow', 'wave', 'ring'), b = (r() > .5 ? 1 : -1) * (.05 + r() * .15), t = j(r, .3), sq = .7 + r() * .3, l = (way === 'ring' ? 2.2 : .88) / n, w = .028 + r() * .008, out = [];
    const at = u => way === 'ring' ? [.5 + .36 * Math.cos(u * TAU), .5 + .36 * sq * Math.sin(u * TAU)] : [.06 + .88 * u, .5 + b * (way === 'bow' ? Math.sin(u * Math.PI) - .5 : .6 * Math.sin(u * TAU))];
    for (let i = 0; i < n; i++) {
      const u = (i + .5 + j(r, .08)) / n, [x, y] = at(u), [X, Y] = at(u + .01), a = Math.atan2(Y - y, X - x), o = { tone: .3 + r() * .6, dry: .25, taper: .3 }, bar = (d, k) => S(turn([[x - Math.cos(a + d) * k, y - Math.sin(a + d) * k], [x + Math.cos(a + d) * k, y + Math.sin(a + d) * k]], t), w, o);
      if (kind === 'cross') out.push(bar(.8 + j(r, .15), Math.min(l * .42, .05)), bar(-.8 + j(r, .15), Math.min(l * .42, .05))); else if (kind === 'dash') out.push(bar(j(r, .12), l * .3)); else out.push(bar(Math.PI / 2 + j(r, .2), .05 + r() * .015));
    }
    if (kind === 'rail') { const p = []; for (let i = 0; i <= 30; i++) p.push(at(i / 30)); out.unshift(S(turn(p, t), w * .8, { tone: .4, dry: .3 })); }
    return out;
  } },
  arrow: { label: 'Arrow', size: .34, make: r => { const b = j(r, .16), y = .5 + j(r, .06); return [S([[.08, y + b], [.36, y - b * .4], [.64, y - b * .3], [.9, y]], .038, { tone: .5, dry: .3 }), S([[.72, y - .15], [.92, y]], .036, { tone: .8 }), S([[.71, y + .13], [.92, y]], .036, { tone: .6 })]; } },
  curl: { label: 'Curly arrow', size: .44, make: r => {
    const n = upto(r, 0, 2), b = (r() > .5 ? 1 : -1) * (.08 + r() * .12) * (n ? .7 : 1.4), w = .034 + r() * .008, Y = x => .52 + b * Math.sin((x - .06) / .82 * Math.PI * (n ? 1.5 : 1)), p = [], up = r() > .5 ? 1 : -1;
    const at = n === 1 ? [.35 + r() * .2] : [.3 + r() * .05, .58 + r() * .05], q = n === 1 ? .1 + r() * .06 : .075 + r() * .025; let k = 0;
    for (let x = .06; x < .9; x += .07) {
      p.push([x, Y(x)]);
      if (k < n && x + .07 > at[k]) { const X = at[k++], y = Y(X); for (let i = 1; i <= 12; i++) { const a = i / 12 * TAU; p.push([X + q * Math.sin(a) + .02 * i / 12, y - up * q * (1 - Math.cos(a))]); } x = X + q * .4; }
    }
    p.push([.93, Y(.93)]);
    const e = p.at(-1), z = p.at(-2), a = Math.atan2(e[1] - z[1], e[0] - z[0]), l = .13 + r() * .05, s = .5 + r() * .25, wing = d => [e[0] - l * Math.cos(a + d), e[1] - l * Math.sin(a + d)], A = wing(s), B = wing(-s * (.85 + r() * .3)), out = [S(p, w, { tone: .5, dry: .3 })], head = pick(r, 'open', 'open', 'shut');
    out.push(edge(r, A, e, w), edge(r, B, e, w)); if (head === 'shut') out.push(edge(r, A, B, w), ...hatch(r, [A, e, B], a + .8, .035, .028));
    return fit(out);
  } },
  crown: { label: 'Crown', size: .28, make: r => { const p = [[.12, .72], [.1, .34], [.32, .55], [.5, .22], [.67, .55], [.9, .32], [.88, .72]].map(([x, y]) => [x + j(r, .025), y + j(r, .025)]); return [S(p, .042, { ...straight, tone: .55 }), S([[.12, .73], [.5, .75], [.88, .72]], .046, { tone: .8 }), S([[.15, .8], [.86, .79]], .03, { tone: .35, dry: .6 })]; } },
  circle: { label: 'Loop', size: .4, make: r => { const a = r() * 6; return [S(arc(.5, .5, .42, .37 + r() * .05, a, a + 6.9, r, .008, j(r, .4)), .03, { tone: .5, dry: .35 }), S(arc(.5, .5, .4, .38, a + 1, a + 5 + r(), r, .009), .018, { tone: .9, dry: .6 })]; } },
  crossout: { label: 'Cross-out', size: .28, make: r => {
    const kind = pick(r, 'x', 'strike', 'scratch'), t = j(r, .25), out = [], w = .06 + r() * .02;
    if (kind === 'x') { for (let k = upto(r, 1, 2); k--;) for (const d of [1, -1]) { const l = .38 + r() * .06, b = j(r, .03); out.push(S(turn(shake(r, [[.5 - l * d, .5 - l], [.5 + b, .5 + b], [.5 + l * d, .5 + l]], .035), t), w * (k ? .7 : 1), { tone: k ? .95 : .3 + r() * .4, dry: .35 })); } return fit(out); }
    if (kind === 'strike') { for (let i = 0, n = upto(r, 2, 3); i < n; i++) { const y = .5 + (i - (n - 1) / 2) * .16, s = j(r, .05); out.push(S(turn([[.05 + r() * .06, y + s], [.5, y + j(r, .015)], [.95 - r() * .06, y - s]], t), w, { tone: .3 + r() * .6, dry: .4 })); } return out; }
    out.push(S(turn(zig(r, .08, .5 + j(r, .05), .92, .5 + j(r, .05), upto(r, 9, 16), .2), t), w * .62, { ...straight, tone: .5, dry: .4 }));
    if (r() > .4) out.push(S(turn(zig(r, .16, .5, .84, .5, upto(r, 6, 9), .14), t + .15), w * .5, { ...straight, tone: .95, dry: .5 }));
    return out;
  } },
  frame: { label: 'Frame', size: .72, make: r => { const q = () => j(r, .008), a = .06, b = .94, P = [[a, a], [b, a], [b, b], [a, b]]; return P.map((p, i) => { const n = P[(i + 1) % 4], e = .008; return S([[p[0] + q() - (i % 2 ? 0 : (i ? -e : e)), p[1] + q()], [(p[0] + n[0]) / 2 + q() * .5, (p[1] + n[1]) / 2 + q() * .5], [n[0] + q(), n[1] + q()]], .016, { tone: .35 + r() * .4, dry: .2 }); }); } },
};

// ---- one-line capitals for chalk lettering, on a 4 x 6 grid
const F = { A: '06 20 46|14 34', B: '00 06 36 45 33 03|33 42 41 30 00', C: '41 20 01 05 26 45', D: '00 06 26 44 42 20 00', E: '40 00 06 46|03 33', F: '40 00 06|03 33', G: '41 20 01 05 26 45 43 23', H: '00 06|40 46|03 43', I: '20 26', J: '30 35 16 05', K: '00 06|40 03 46', L: '00 06 46', M: '06 00 23 40 46', N: '06 00 46 40', O: '20 01 05 26 45 41 20', P: '06 00 30 41 42 33 03', Q: '20 01 05 26 45 41 20|34 47', R: '06 00 30 41 42 33 03 46', S: '41 20 01 02 44 45 26 05', T: '00 40|20 26', U: '00 05 26 45 40', V: '00 26 40', W: '00 16 22 36 40', X: '00 46|40 06', Y: '00 23 40|23 26', Z: '00 40 06 46', 0: '20 01 05 26 45 41 20', 1: '11 20 26', 2: '01 20 41 42 06 46', 3: '00 40 23 44 45 26 05', 4: '36 30 04 44', 5: '40 00 03 33 44 45 26 05', 6: '40 03 05 26 45 33 04', 7: '00 40 16', 8: '23 01 20 41 23 05 26 45 23', 9: '42 13 01 20 41 46', '!': '20 24|26 26', '?': '01 20 41 23 24|26 26', '.': '16 16', ',': '26 17', "'": '20 21', '-': '13 33', '&': '46 11 20 31 04 05 26 44', '+': '13 43|21 25', '/': '40 06', ':': '22 22|25 25', '#': '10 16|30 36|02 42|04 44' };
export function lettering(text, r) {
  const rows = text.toUpperCase().split('\n').map(t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')), n = Math.max(1, ...rows.map(t => t.length));
  const W = n * 5.4, Hh = rows.length * 8.4, k = 1 / Math.max(W, Hh, 8) * .94, out = [];
  rows.forEach((t, ri) => [...t].forEach((ch, i) => {
    if (!F[ch]) return;
    const ox = .5 + (i * 5.4 - t.length * 5.4 / 2 + .7) * k, oy = .5 + (ri * 8.4 - Hh / 2 + 1.2) * k + j(r, .35) * k, t0 = j(r, .07), sc = .92 + r() * .16;
    for (const q of F[ch].split('|')) {
      const p = q.split(' ').map(c => { const x = +c[0] * sc + j(r, .22), y = +c[1] * sc + j(r, .22); return [ox + (x - y * t0) * k, oy + (y + x * t0) * k]; });
      out.push(S(p, Math.min(.06, .95 * k), { curved: 'OCSGUQ0368'.includes(ch), tone: .3 + r() * .6, dry: .2, taper: .15 }));
    }
  }));
  return out;
}

/** Render a list of 0..1 strokes to a trimmed canvas. opts: {seed, size, dry, tone, thick, g: speckle size as a fraction of the box} */
export function render(strokes, { seed, size = 900, dry = .3, tone = 0, thick = 1, g = 1 / 620 }) {
  const buf = makeBuf(size, size), r = rng(seed ^ 0x9e3779b9);
  let b = null;
  for (const s of strokes) {
    const q = stroke(buf, s.pts.map(p => [p[0] * size, p[1] * size, p[2] ?? 1]), {
      width: Math.max(2, s.w * size * thick), seed: s.seed ?? (r() * 4294967296) >>> 0, run: s.run && s.run * size, curved: s.curved, taper: s.taper,
      tone: (s.tone ?? .5) + tone, dry: Math.min(1, (s.dry ?? .3) * (dry / .3)), press: s.press ?? .84 - r() * .12, grain: Math.max(.75, size * g),
    });
    if (q) b = b ? [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])] : q;
  }
  const full = toCanvas(buf);
  if (!b) return { canvas: full, frac: 1 };
  const c = document.createElement('canvas'); c.width = b[2] - b[0]; c.height = b[3] - b[1];
  c.getContext('2d').drawImage(full, -b[0], -b[1]);
  return { canvas: c, frac: c.width / size };
}
export const draw = (kind, o) => render(SHAPES[kind].make(rng(o.seed)), o);
