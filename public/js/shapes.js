// Procedural doodles. Each returns a list of strokes in a 0..1 box; every seed draws a new hand.
import { rng, stroke, makeBuf, toCanvas } from './chalk.js';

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

export const SHAPES = {
  star: { label: 'Star', size: .16, make: r => star(r) },
  heart: { label: 'Heart', size: .2, make: r => {
    const a = heartPts(r, .5, .47, .41), out = [S(a, .05, { tone: .4 + r() * .3 })];
    if (r() > .45) out.push(S(heartPts(r, .5, .47, .39).slice(2, 16), .035, { tone: .95 }));
    return out;
  } },
  fullheart: { label: 'Filled heart', size: .14, make: r => { const a = heartPts(r, .5, .47, .4); return [...hatch(r, a, -.9 + j(r, .3), .075, .062), S(a, .055, { tone: .7 })]; } },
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
  planet: { label: 'Planet', size: .26, make: r => {
    const t = -.22 + j(r, .3), R = .21, out = [];
    out.push(S(arc(.5, .5, R, R, 2.9 + t, 6.4 + t, r, .006), .06, { tone: .62 }), S(arc(.5, .5, R - .012, R - .012, 3 + t, 5.2 + t, r, .005), .03, { tone: 1, dry: .5 }), S(arc(.5, .5, R, R * .98, .35 + t, 2.7 + t, r, .006), .042, { tone: .25 }));
    out.push(S(arc(.5, .5, .43, .1, -.5, 3.7, r, .006, t), .05, { tone: .8 }), S(arc(.5, .5, .41, .085, 3.4, .2, r, .006, t).slice(0, 7), .024, { tone: .3 }), S(arc(.5, .505, .44, .125, .1, 2.9, r, .005, t), .036, { tone: .3 }));
    return out;
  } },
  halo: { label: 'Halo', size: .34, make: r => { const t = .15 + j(r, .2); return [0, 1, 2].map(i => S(arc(.5 + j(r, .008), .5 + j(r, .008), .43 - i * .012, .13 - i * .012, r() * 6, r() * .5 + 12.4 - (i ? 5 : 0), r, .004, t), .024, { tone: .3 + i * .3, dry: .3 })); } },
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
  scribble: { label: 'Scribble', size: .26, make: r => {
    const t = .42 + j(r, .2), c = Math.cos(t), s = Math.sin(t), n = 5 + (r() * 3 | 0), out = [];
    for (let i = 0; i < n; i++) { const y = (i / (n - 1) - .5) * .42, l = .37 * (1 - Math.abs(i / (n - 1) - .45) * .5) * (.8 + r() * .35), m = j(r, .06), f = r() > .5 ? 1 : -1; out.push(S([[-l * f + m, y + j(r, .02)], [m, y + j(r, .02)], [l * f + m, y + j(r, .02)]].map(([x, z]) => [.5 + x * c - z * s, .5 + x * s + z * c]), .085 + r() * .035, { tone: .2 + r() * .75, dry: .45 })); }
    return out;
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
  waves: { label: 'Three lines', size: .9, make: r => { const f = r() * 6, b = .3 + r() * .4; return [0, 1, 2].map(k => { const p = []; for (let i = 0; i <= 44; i++) { const x = i / 44, t = Math.max(0, (x - b) / (1 - b)); p.push([.02 + x * .96, .45 + k * .035 + .1 * Math.min(1, t * 2.2) + .022 * Math.min(1, t * 3) * Math.sin(x * 34 + f) + j(r, .0012)]); } return S(p, .0095, { tone: .35 + r() * .5, dry: .3 }); }); } },
  shiver: { label: 'Shiver', size: .3, make: r => [0, 1, 2].slice(0, 2 + (r() * 2 | 0)).map(k => { const p = [], f = r() * 6, l = .6 + r() * .35; for (let i = 0; i <= 20; i++) { const t = i / 20; p.push([.5 - l / 2 + l * t, .4 + k * .09 + .022 * Math.sin(t * 20 + f)]); } return S(p, .024, { tone: .3 + r() * .5, dry: .6 }); }) },
  zigzag: { label: 'Zigzag', size: .5, make: r => [S(zig(r, .06, .56, .94, .44, 13 + (r() * 6 | 0), .055), .026, { ...straight, tone: .45, dry: .5 }), S(zig(r, .1, .56, .7, .47, 9, .045), .016, { ...straight, tone: .95, dry: .6 })] },
  arrow: { label: 'Arrow', size: .34, make: r => { const b = j(r, .16), y = .5 + j(r, .06); return [S([[.08, y + b], [.36, y - b * .4], [.64, y - b * .3], [.9, y]], .038, { tone: .5, dry: .3 }), S([[.72, y - .15], [.92, y]], .036, { tone: .8 }), S([[.71, y + .13], [.92, y]], .036, { tone: .6 })]; } },
  crown: { label: 'Crown', size: .28, make: r => { const p = [[.12, .72], [.1, .34], [.32, .55], [.5, .22], [.67, .55], [.9, .32], [.88, .72]].map(([x, y]) => [x + j(r, .025), y + j(r, .025)]); return [S(p, .042, { ...straight, tone: .55 }), S([[.12, .73], [.5, .75], [.88, .72]], .046, { tone: .8 }), S([[.15, .8], [.86, .79]], .03, { tone: .35, dry: .6 })]; } },
  circle: { label: 'Loop', size: .4, make: r => { const a = r() * 6; return [S(arc(.5, .5, .42, .37 + r() * .05, a, a + 6.9, r, .008, j(r, .4)), .03, { tone: .5, dry: .35 }), S(arc(.5, .5, .4, .38, a + 1, a + 5 + r(), r, .009), .018, { tone: .9, dry: .6 })]; } },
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
