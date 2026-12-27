import { rng, newSeed, stroke, makeBuf, weather } from './chalk.js';
import { SHAPES, COLLECTIONS, render, draw, lettering } from './shapes.js';
import { Look, BASE, PRESETS, GRAINS, BORDERS, withFilter, withGrain } from './look.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Photos keep their own size up to what the browser can hold: Safari on iPhone and iPad stops at 16.7 million pixels per canvas.
const MAX_AREA = matchMedia('(pointer: coarse)').matches ? 4096 * 4096 : 50e6, MAX_EDGE = 8192, TILE = 2048;

let look, cuts = [];
let photo = null, photoBlob = null;
let items = [], sel = null, tab = 'doodles', shelf = 'fresh', open_ = true, knob = 'ev', page = 'filter';
const shown = { fresh: 'new', covers: 'sky' }; // the open collection on each tab
let lk = { ...PRESETS.cover }, crop = { r: 0, z: 1, x: .5, y: .5 };
let brush = { w: .022, ink: .6, tone: .5 };
let past = [], future = [];
// a = angle. The view only changes how you look at the picture; saving ignores it.
const view = { z: 1, x: 0, y: 0, a: 0 };
// wide = docked desktop layout: tool strip, photo, inspector
const wide = matchMedia('(min-width: 760px)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');

/* ---------- document: frame units, where 1 = the picture's width ---------- */
const aspect = () => crop.r || photo.width / photo.height;
function srcRect() {
  const A = aspect(), P = photo.width / photo.height;
  let w = P > A ? A / P : 1, h = P > A ? 1 : P / A;
  w /= crop.z; h /= crop.z;
  crop.x = clamp(crop.x, w / 2, 1 - w / 2); crop.y = clamp(crop.y, h / 2, 1 - h / 2);
  return [crop.x - w / 2, crop.y - h / 2, w, h];
}
const snap = () => ({ items: items.map(i => ({ ...i })), lk: { ...lk }, crop: { ...crop } });
function mark() { past.push(snap()); if (past.length > 60) past.shift(); future = []; }
function restore(s) { items = s.items; lk = s.lk; crop = s.crop; sel = null; baseDirty = true; refresh(); }
function undo() { if (past.length) { future.push(snap()); restore(past.pop()); } }
function redo() { if (future.length) { past.push(snap()); restore(future.pop()); } }
function refresh() { panel(); paint(); touched(); }
function touched() { $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; persist(); }

/* ---------- doodles ---------- */
const speck = k => clamp(1 / (1600 * k), 1 / 1400, 1 / 380);
const strokesOf = it => it.type === 'proc' ? SHAPES[it.kind].make(rng(it.seed)) : it.type === 'text' ? lettering(it.text, rng(it.seed)) : it.strokes;
const images = new Map();
function cutImage(id) {
  if (!images.has(id)) images.set(id, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `doodles/${id}.webp`; }));
  return images.get(id);
}
// k = size of the doodle's whole box; s = width of the inked part. Both in frame units.
async function bake(it, px, most = 2000) {
  if (it.type === 'erase') return it;
  if (it.type === 'cut') { it.cv = weather(await cutImage(it.id), it); return it; }
  const size = Math.round(clamp(px * it.k, 260, most));
  const { canvas, frac } = render(strokesOf(it), { seed: it.seed, size, dry: it.dry, tone: it.tone, thick: it.thick, g: it.g });
  it.cv = canvas; it.s = it.k * frac; it.baked = size;
  return it;
}
const screenPx = () => geo().S * dpr * 1.15;
async function add(it, { select = true, quiet } = {}) {
  if (!quiet) mark();
  Object.assign(it, { ...spot(it), rot: it.rot ?? 0, seed: it.seed ?? newSeed(), tone: it.tone ?? 0, dry: it.dry ?? (it.type === 'cut' ? 0 : .3) });
  await bake(it, screenPx());
  items.push(it);
  if (select) sel = it;
  return it;
}
function spot(it) { // new doodles land in the middle of what is on screen
  if (it.x != null) return { x: it.x, y: it.y };
  const m = geo(), [x, y] = toFrame(m.bx, m.by); return { x: clamp(x, .05, .95), y: clamp(y, .05 / m.A, .95 / m.A) };
}
const newProc = (kind, seed, scale = 1) => { const k = SHAPES[kind].size * scale; return { type: 'proc', kind, seed, k, g: speck(k), thick: 1 }; };

/* ---------- view ---------- */
const cv = $('#view'), ctx = cv.getContext('2d');
const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
const base = document.createElement('canvas'), bctx = base.getContext('2d');
let moving = false; // the view is being zoomed or panned: draw fast, sharpen when it stops
let dpr = 1, cw = 0, ch = 0, baseDirty = true, queued = false, live = null;

// room taken by the rail, top bar and option card; eased so the photo glides when a card opens
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let pad = null;
function wantPad() {
  const right = $('#editor').classList.contains('right'), card = $('#card').offsetHeight;
  if (wide.matches) { const a = $('#rail').offsetWidth + 24, b = $('#card').offsetWidth + 24, y = $('header').offsetHeight + 24; return { l: right ? b : a, r: right ? a : b, t: y, b: 24 }; }
  const top = $('header').offsetHeight + 8, bot = card ? ch - $('#card').offsetTop + 10 : 14;
  return { l: right ? 8 : 62, r: right ? 62 : 8, t: top, b: bot };
}
function easePad() {
  const w = wantPad(); if (!pad || calm.matches) { pad = w; return false; }
  let moving = false;
  for (const k in w) { const d = w[k] - pad[k]; if (Math.abs(d) > .5) { pad[k] += d * .3; moving = true; } else pad[k] = w[k]; }
  return moving;
}
function geo() {
  const A = aspect(), q = pad ?? wantPad(), W = Math.max(60, cw - q.l - q.r), H = Math.max(60, ch - q.t - q.b);
  const F = Math.min(W, H * A), S = F * view.z, bx = q.l + W / 2, by = q.t + H / 2;
  return { S, F, A, a: view.a, bx, by, cx: bx + view.x, cy: by + view.y, c: Math.cos(view.a), s: Math.sin(view.a) };
}
const toFrame = (x, y) => { const g = geo(), dx = x - g.cx, dy = y - g.cy; return [(dx * g.c + dy * g.s) / g.S + .5, (dy * g.c - dx * g.s) / g.S + .5 / g.A]; };
const toScreen = (fx, fy) => { const g = geo(), x = (fx - .5) * g.S, y = (fy - .5 / g.A) * g.S; return [g.cx + x * g.c - y * g.s, g.cy + x * g.s + y * g.c]; };
const turnBack = (dx, dy) => { const g = geo(); return [dx * g.c + dy * g.s, dy * g.c - dx * g.s]; }; // a screen movement, in picture directions
function resize() {
  const r = $('#stage').getBoundingClientRect();
  if (!r.width || !photo) return;
  dpr = Math.min(2, devicePixelRatio || 1); cw = r.width; ch = r.height; pad = null;
  for (const c of [cv, layer]) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
  live = null; baseDirty = true; paint();
}
function drawItem(c, it, S, ox, oy) {
  if (it.type === 'erase') {
    c.save(); c.globalCompositeOperation = 'destination-out'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = it.w * S;
    c.beginPath(); it.pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](ox + p[0] * S, oy + p[1] * S));
    if (it.pts.length === 1) c.lineTo(ox + it.pts[0][0] * S + .01, oy + it.pts[0][1] * S);
    c.stroke(); c.restore(); return;
  }
  if (!it.cv) return;
  const w = it.s * S, h = w * it.cv.height / it.cv.width;
  c.save(); c.translate(ox + it.x * S, oy + it.y * S); c.rotate(it.rot); c.scale(it.flip ? -1 : 1, 1);
  c.imageSmoothingQuality = moving && (c === ctx || c === lctx) ? 'low' : 'high'; c.drawImage(it.cv, -w / 2, -h / 2, w, h); c.restore();
}
function paint() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paintNow(); }); } }
function paintNow() {
  if (!photo || !cw) return;
  if (easePad()) paint();
  const m = geo(), { S, A, F } = m, H = S / A;
  if (baseDirty) {
    const w = Math.round(Math.min(F * dpr * clamp(view.z, 1, wide.matches ? 3 : 2) * 1.15, wide.matches ? 2800 : 2000)), h = Math.round(w / A);
    base.width = w; base.height = h; bctx.drawImage(look.render(w, h, srcRect(), g?.kind === 'peek' ? PRESETS.none : lk), 0, 0); baseDirty = false;
  }
  const place = c => { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.translate(m.cx, m.cy); c.rotate(m.a); c.translate(-S / 2, -H / 2); };
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save(); place(ctx);
  ctx.beginPath(); ctx.rect(0, 0, S, H); ctx.clip();
  ctx.imageSmoothingQuality = moving ? 'low' : 'high'; ctx.drawImage(base, 0, 0, S, H);
  const shown = g?.kind === 'peek' ? [] : items;
  if (shown.some(i => i.type === 'erase')) { // rubbing out needs the chalk on its own layer
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height); place(lctx);
    for (const it of shown) drawItem(lctx, it, S, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0);
  } else for (const it of shown) drawItem(ctx, it, S, 0, 0);
  if (live?.box) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(live.cv, 0, 0); }
  place(ctx);
  if (tab === 'crop') {
    ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 1; ctx.beginPath();
    for (const t of [1 / 3, 2 / 3]) { ctx.moveTo(S * t, 0); ctx.lineTo(S * t, H); ctx.moveTo(0, H * t); ctx.lineTo(S, H * t); }
    ctx.stroke();
  }
  ctx.restore();
  if (sel?.cv && tab === 'doodles') {
    const b = boxOf(sel), w = b.w * S, h = b.h * S;
    ctx.save(); place(ctx); ctx.translate(sel.x * S, sel.y * S); ctx.rotate(sel.rot);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.25; ctx.setLineDash([5, 5]); ctx.strokeRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
    ctx.setLineDash([]); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w / 2 + 6, h / 2 + 6, 10, 0, 7); ctx.fill();
    ctx.strokeStyle = '#19191b'; ctx.lineWidth = 1.75; ctx.beginPath(); ctx.arc(w / 2 + 6, h / 2 + 6, 4.5, -.4, 4.2); ctx.stroke();
    ctx.restore();
  }
  const turned = Math.abs(view.a) > .001 || Math.abs(view.z - 1) > .01 || Math.hypot(view.x, view.y) > 2, L = $('#level');
  L.hidden = !turned; $('#zfit').textContent = Math.round(view.z * 100) + '%' + (Math.abs(view.a) > .008 ? '  ' + Math.round(view.a * 180 / Math.PI) + '°' : '');
  sizeRing();
  if (turned) { const d = Math.round(view.a * 180 / Math.PI); $('span', L).textContent = d ? d + '°' : Math.round(view.z * 100) + '%'; $('i', L).style.transform = `rotate(${view.a}rad)`; }
}
function clampView() { const lim = Math.max(cw, ch) * .5 + geo().S * .5; view.x = clamp(view.x, -lim, lim); view.y = clamp(view.y, -lim, lim); }
let restT, glide = null;
function stir() { moving = true; clearTimeout(restT); restT = setTimeout(() => { moving = false; baseDirty = true; paint(); }, 160); paint(); }
// zoom (and turn) around a point on the screen, so what is under the pointer stays there
function zoomAt(x, y, k, t = 0) {
  const m = geo(), z = clamp(view.z * k, .3, 12), q = z / view.z, c = Math.cos(t), s = Math.sin(t), X = m.cx - x, Y = m.cy - y;
  view.z = z; view.a = wrap(view.a + t); view.x = x + (X * c - Y * s) * q - m.bx; view.y = y + (X * s + Y * c) * q - m.by; clampView(); stir();
}
// notched steps (mouse wheel, buttons, keys) are spread over a few frames
function glideZoom(x, y, l) {
  if (calm.matches) return zoomAt(x, y, Math.exp(l));
  if (glide) { glide.x = x; glide.y = y; glide.l = clamp(glide.l + l, -2, 2); return; }
  const me = glide = { x, y, l, t: performance.now() };
  requestAnimationFrame(function go(t) {
    if (glide !== me) return;
    const d = Math.abs(me.l) < .002 ? me.l : me.l * (1 - Math.exp(-Math.max(1, t - me.t) / 55)); me.t = t; me.l -= d;
    zoomAt(me.x, me.y, Math.exp(d)); if (me.l) requestAnimationFrame(go); else glide = null;
  });
}
const step = l => { const m = geo(); glideZoom(m.bx, m.by, l); };
function level() {
  glide = null;
  const o = { ...view }, t0 = performance.now(), n = calm.matches ? 1 : 200;
  (function go(t) { const k = clamp((t - t0) / n, 0, 1), q = 1 - (1 - k) ** 3; view.z = o.z + (1 - o.z) * q; view.x = o.x * (1 - q); view.y = o.y * (1 - q); view.a = o.a * (1 - q); if (k === 1) baseDirty = true; else requestAnimationFrame(go); paint(); })(t0 + (calm.matches ? 1 : 0));
}
const boxOf = it => ({ w: it.s, h: it.s * it.cv.height / it.cv.width });
function local(it, fx, fy) { const dx = fx - it.x, dy = fy - it.y, c = Math.cos(-it.rot), s = Math.sin(-it.rot); return [dx * c - dy * s, dx * s + dy * c]; }
function hit(fx, fy) {
  const tol = 14 / geo().S;
  const inside = (it, t) => { const [x, y] = local(it, fx, fy), b = boxOf(it); return Math.abs(x) < b.w / 2 + t && Math.abs(y) < b.h / 2 + t; };
  // small doodles win over big ones they sit inside
  const over = items.filter(i => i.cv && inside(i, tol));
  if (sel && over.includes(sel)) return sel;
  return over.sort((a, b) => boxOf(a).w * boxOf(a).h - boxOf(b).w * boxOf(b).h)[0] || null;
}

/* ---------- touch ---------- */
const touches = new Map();
let g = null; // the gesture in progress
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const pair = () => { const [a, b] = [...touches.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let tap = null; // two-finger tap undoes, three-finger tap redoes
cv.addEventListener('pointerdown', e => {
  if (e.button === 2) return;
  e.preventDefault(); document.activeElement?.blur?.(); try { cv.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } touches.set(e.pointerId, at(e));
  const p = at(e), f = toFrame(...p);
  if (touches.size === 1) tap = { t: e.timeStamp, n: 1, moved: false }; else if (tap) tap.n = Math.max(tap.n, touches.size);
  if (touches.size === 2) {
    if (g?.kind === 'draw') cancelStroke();
    if (g?.kind === 'peek') baseDirty = true;
    const q = pair(), start = snap();
    if (tab === 'doodles' && sel) g = { kind: 'xform', q, o: { ...sel }, start };
    else if (tab === 'crop') g = { kind: 'crop2', q, o: { ...crop }, start };
    else { const m = geo(); g = { kind: 'view', q, o: { ...view }, cx: m.cx, cy: m.cy, bx: m.bx, by: m.by, twist: null }; }
    paint(); return;
  }
  if (touches.size > 2) { if (g) g.dead = true; return; }
  if (e.button === 1 || space) { g = { kind: 'pan', p, o: { ...view } }; cursor(e); return; }
  if (tab === 'draw' || tab === 'rub') return beginStroke(e, f);
  if (tab === 'crop') { g = { kind: 'crop1', p, o: { ...crop }, start: snap() }; return; }
  if (tab === 'look') { g = { kind: 'peek' }; baseDirty = true; paint(); return; }
  if (onHandle(f)) { // the corner handle turns and scales with one finger
    g = { kind: 'handle', o: { ...sel }, d: Math.hypot(f[0] - sel.x, f[1] - sel.y), a: Math.atan2(f[1] - sel.y, f[0] - sel.x), start: snap() }; return;
  }
  const h = hit(...f);
  if (h !== sel) { sel = h; if (!h) open_ = false; panel(); paint(); } else if (!h && open_) { open_ = false; panel(); paint(); }
  g = h ? { kind: 'move', p, o: { ...h }, start: snap() } : e.pointerType === 'mouse' ? { kind: 'pan', p, o: { ...view } } : null;
});
cv.addEventListener('pointermove', e => {
  cursor(e);
  if (!touches.has(e.pointerId)) return;
  const p = at(e), was = touches.get(e.pointerId); if (tap && Math.hypot(p[0] - was[0], p[1] - was[1]) > 3) tap.moved = true; touches.set(e.pointerId, p);
  if (!g || g.dead) return;
  const f = toFrame(...p);
  if (g.kind === 'draw') { const all = e.getCoalescedEvents?.() ?? []; for (const c of all.length ? all : [e]) extendStroke(c, toFrame(...at(c))); return; }
  if (g.kind === 'peek') return;
  if (g.kind === 'pan') { glide = null; view.x = g.o.x + p[0] - g.p[0]; view.y = g.o.y + p[1] - g.p[1]; clampView(); stir(); return; }
  g.moved = true; const S = geo().S;
  if (g.kind === 'move') { const [dx, dy] = turnBack(p[0] - g.p[0], p[1] - g.p[1]); sel.x = g.o.x + dx / S; sel.y = g.o.y + dy / S; }
  if (g.kind === 'handle') { resizeSel(g.o, Math.hypot(f[0] - sel.x, f[1] - sel.y) / g.d); sel.rot = g.o.rot + Math.atan2(f[1] - sel.y, f[0] - sel.x) - g.a; }
  if (touches.size >= 2 && g.q) {
    const q = pair(), r = q.d / g.q.d, da = wrap(q.a - g.q.a), [dx, dy] = turnBack(q.x - g.q.x, q.y - g.q.y);
    if (g.kind === 'xform') { resizeSel(g.o, r); sel.rot = g.o.rot + da; sel.x = g.o.x + dx / S; sel.y = g.o.y + dy / S; }
    if (g.kind === 'view') {
      // a small dead zone, so a plain zoom does not tilt the picture
      if (g.twist == null && Math.abs(da) > .09) g.twist = Math.sign(da) * .09;
      const t = g.twist == null ? 0 : wrap(da - g.twist), z = clamp(g.o.z * r, .4, 8), k = z / g.o.z, c = Math.cos(t), s = Math.sin(t), X = g.cx - g.q.x, Y = g.cy - g.q.y;
      view.z = z; view.a = wrap(g.o.a + t);
      const lim = Math.max(cw, ch) * .5 + geo().S * .5;
      view.x = clamp(q.x + (X * c - Y * s) * k - g.bx, -lim, lim); view.y = clamp(q.y + (X * s + Y * c) * k - g.by, -lim, lim);
    }
    if (g.kind === 'crop2') { crop.z = clamp(g.o.z * r, 1, 6); panCrop(q.x - g.q.x, q.y - g.q.y); }
  }
  if (g.kind === 'crop1') panCrop(p[0] - g.p[0], p[1] - g.p[1]);
  paint();
});
function panCrop(x, y) { const [dx, dy] = turnBack(x, y), s = srcRect(), m = geo(); crop.x = g.o.x - dx / m.S * s[2]; crop.y = g.o.y - dy / (m.S / m.A) * s[3]; srcRect(); baseDirty = true; }
function resizeSel(o, r) { const q = clamp(o.s * r, .015, 4) / o.s; sel.s = o.s * q; if (o.k) sel.k = o.k * q; }
const up = async e => {
  if (!touches.delete(e.pointerId)) return;
  if (!touches.size && tap && tap.n > 1 && !tap.moved && e.type === 'pointerup' && e.timeStamp - tap.t < 320) {
    const n = tap.n; g = tap = null;
    if (n === 2 && past.length) { undo(); hint('Undo', 700); } else if (n === 3 && future.length) { redo(); hint('Redo', 700); }
    return;
  }
  if (!g) return;
  if (g.kind === 'draw') { if (!touches.size) await endStroke(); return; }
  if (touches.size && tap && !tap.moved) return; // still waiting to see whether this is a tap
  const done = g; g = null; cursor(e);
  if (done.kind === 'pan') return;
  if (done.kind === 'peek') { baseDirty = true; paint(); return; }
  if (done.kind === 'view') {
    const q = Math.round(view.a / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(view.a - q) < .06) view.a = q;
    baseDirty = true; paint(); return;
  }
  if (!done.moved || !done.start) return;
  commit(done.start);
  const it = sel; if (it?.baked && screenPx() * it.k > it.baked * 1.4 && it.baked < 2000) { await bake(it, screenPx()); paint(); }
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
/* ---------- mouse and trackpad ---------- */
let space = false, last = null, wheel = { t: 0 }, cropFrom = null, cropT;
// Chrome and Firefox report a notched wheel differently from a trackpad; one answer is kept per scroll
function notched(e) {
  if (e.timeStamp - wheel.t > 250) wheel.mouse = e.deltaMode === 1 || (!e.deltaX && !!e.wheelDeltaY && e.wheelDeltaY % 120 === 0 && Math.abs(e.wheelDeltaY) !== Math.abs(e.deltaY) * 3);
  wheel.t = e.timeStamp; return wheel.mouse;
}
cv.addEventListener('wheel', e => {
  e.preventDefault(); if (g && g.kind !== 'pan') return;
  const u = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * u, dy = e.deltaY * u, m = notched(e), pinch = e.ctrlKey || e.metaKey, p = at(e);
  // a real wheel sends big or accelerated steps; keep every notch gentle
  const l = m ? -Math.sign(dy) * clamp(Math.abs(e.wheelDeltaY || 120) / 120, 1, 3) * .16 : -clamp(dy, -60, 60) * (e.metaKey ? .004 : .01);
  if (tab === 'crop') {
    cropFrom ??= snap(); if (m || pinch) { crop.z = clamp(crop.z * Math.exp(l), 1, 6); baseDirty = true; } else { g = { o: { ...crop } }; panCrop(-dx, -dy); g = null; }
    clearTimeout(cropT); cropT = setTimeout(() => { commit(cropFrom); cropFrom = null; }, 250); paint(); return;
  }
  if (e.altKey) zoomAt(...p, 1, clamp(dy || dx, -60, 60) / 400);
  else if (m) glideZoom(...p, l);
  else if (pinch) { glide = null; zoomAt(...p, Math.exp(l)); }
  else { glide = null; view.x -= dx; view.y -= dy; clampView(); stir(); }
  cursor(e);
}, { passive: false });
$('#editor').addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false }); // never zoom the page itself
// Safari on a Mac sends trackpad pinch and twist as gesture events. On iPhone the pointer code above does it.
let pinchFrom = null;
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => {
  e.preventDefault(); if (touches.size || !mouse.matches || e.target !== cv) return;
  if (t === 'gesturestart') { glide = null; pinchFrom = { s: 1, a: 0, free: false, o: tab === 'crop' ? snap() : null }; return; }
  const f = pinchFrom; if (!f) return;
  if (t === 'gestureend') { if (f.o) commit(f.o); else if (Math.abs(view.a) < .06) view.a = 0; pinchFrom = null; paint(); return; }
  const k = e.scale / f.s; f.s = e.scale;
  if (f.o) { crop.z = clamp(crop.z * k, 1, 6); baseDirty = true; paint(); return; }
  if (!f.free && Math.abs(e.rotation) > 7) { f.free = true; f.a = e.rotation; }
  const d = f.free ? (e.rotation - f.a) * Math.PI / 180 : 0; if (f.free) f.a = e.rotation;
  zoomAt(...at(e), k, d);
});
const onHandle = f => { if (!sel?.cv) return false; const [x, y] = local(sel, ...f), b = boxOf(sel), S = geo().S; return Math.hypot(x - b.w / 2 - 6 / S, y - b.h / 2 - 6 / S) * S < 26; };
function sizeRing() { const w = brush.w * geo().S * (tab === 'rub' ? 1.8 : 1), R = $('#ring'); R.style.width = R.style.height = Math.max(4, w) + 'px'; }
function cursor(e) {
  const R = $('#ring'); if (e && e.pointerType !== 'mouse' && e.type !== 'wheel') { R.hidden = true; last = null; return; }
  if (e) last = at(e); if (!last) return;
  const pan = g?.kind === 'pan', brushy = !pan && !space && (tab === 'draw' || tab === 'rub'), f = toFrame(...last);
  R.hidden = !brushy; R.style.left = last[0] + 'px'; R.style.top = last[1] + 'px';
  cv.style.cursor = pan ? 'grabbing' : space ? 'grab' : brushy ? 'crosshair' : tab === 'crop' ? 'move' : tab === 'look' ? 'default' : g?.kind === 'handle' || (!g && onHandle(f)) ? 'nwse-resize' : g?.kind === 'move' || hit(...f) ? 'move' : 'default';
}
cv.addEventListener('pointerleave', () => { if (!g) { $('#ring').hidden = true; last = null; } });
function commit(s) { past.push(s); if (past.length > 60) past.shift(); future = []; touched(); }

/* ---------- freehand chalk ---------- */
const runOf = b => b.w * (8 + 150 * b.ink ** 1.7); // how far one stick of chalk goes
const dryOf = b => .12 + .88 * (1 - b.ink * .75);
function beginStroke(e, f) {
  $('#editor').classList.add('drawing');
  if (tab === 'rub') { mark(); const it = { type: 'erase', pts: [f], w: brush.w * 1.8 }; items.push(it); g = { kind: 'draw', it }; paint(); return; }
  g = { kind: 'draw', pts: [[...f, .9]], seed: newSeed(), last: e.timeStamp };
  liveStroke();
}
function extendStroke(e, f) {
  if (g.it) { g.it.pts.push(f); paint(); return; }
  const l = g.pts[g.pts.length - 1], d = Math.hypot(f[0] - l[0], f[1] - l[1]);
  if (d < 2.2 / geo().S) return;
  const v = d / Math.max(1, e.timeStamp - g.last); g.last = e.timeStamp;
  const pr = e.pointerType === 'pen' && e.pressure ? .4 + e.pressure * .7 : clamp(1.05 - v * 90, .55, 1);
  g.pts.push([...f, l[2] * .75 + pr * .25]);
  if (!g.raf) g.raf = requestAnimationFrame(() => { if (g) { g.raf = 0; liveStroke(); } });
}
function liveStroke() {
  if (!g?.pts) return;
  const k = geo().S * dpr;
  if (!live) { live = { cv: document.createElement('canvas'), buf: makeBuf(cv.width, cv.height) }; live.cv.width = cv.width; live.cv.height = cv.height; live.x = live.cv.getContext('2d'); live.im = new ImageData(live.buf.data, cv.width, cv.height); }
  wipeLive();
  live.box = stroke(live.buf, g.pts.map(p => { const q = toScreen(p[0], p[1]); return [q[0] * dpr, q[1] * dpr, p[2]]; }), { width: brush.w * k, seed: g.seed, tone: brush.tone, dry: dryOf(brush), run: runOf(brush) * k, press: .82, grain: Math.max(.75, k / 1600), rot: view.a });
  if (live.box) { const b = live.box; live.x.putImageData(live.im, 0, 0, b[0], b[1], b[2] - b[0], b[3] - b[1]); }
  paint();
}
function wipeLive() {
  const b = live?.box; if (!b) return;
  for (let y = b[1]; y < b[3]; y++) live.buf.data.fill(0, (y * live.buf.w + b[0]) * 4, (y * live.buf.w + b[2]) * 4);
  live.x.clearRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); live.box = null;
}
function cancelStroke() { $('#editor').classList.remove('drawing'); if (g.it) { items = items.filter(i => i !== g.it); past.pop(); } wipeLive(); g = null; paint(); }
async function endStroke() {
  $('#editor').classList.remove('drawing');
  const d = g; g = null;
  if (d.it) { touched(); paint(); return; }
  const pad = brush.w * .75, xs = d.pts.map(p => p[0]), ys = d.pts.map(p => p[1]);
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, L = Math.max(Math.max(...xs) + pad - x0, Math.max(...ys) + pad - y0);
  const it = {
    type: 'stroke', k: L, g: 1 / 1600 / L, x: 0, y: 0, rot: 0, seed: d.seed, tone: 0, dry: .3, thick: 1,
    strokes: [{ pts: d.pts.map(p => [(p[0] - x0) / L, (p[1] - y0) / L, p[2]]), w: brush.w / L, seed: d.seed, tone: brush.tone, dry: dryOf(brush), run: runOf(brush) / L, press: .82 }],
  };
  mark(); await bake(it, geo().S * dpr);
  const b = inkCentre(it); it.x = x0 + b[0] * L; it.y = y0 + b[1] * L;
  items.push(it); wipeLive(); paintNow(); touched();
}
// where the trimmed ink sits inside its box, so a finished stroke lands exactly where it was drawn
function inkCentre(it) {
  const n = it.baked, buf = makeBuf(n, n), s = it.strokes[0];
  const b = stroke(buf, s.pts.map(p => [p[0] * n, p[1] * n, p[2]]), { width: Math.max(2, s.w * n), seed: s.seed, tone: s.tone, dry: Math.min(1, s.dry), run: s.run * n, press: s.press, grain: Math.max(.75, n * it.g) });
  return b ? [(b[0] + b[2]) / 2 / n, (b[1] + b[3]) / 2 / n] : [.5, .5];
}

/* ---------- scatter: fill the quiet parts of the photo ---------- */
const SETS = {
  'Night sky': r => [['planet', 1], ['star', 7], ['dot', 11]],
  Rain: r => [['drop', 11], ['dot', 14]],
  Love: r => [['heart', 5], ['fullheart', 4], ['sparkle', 5], ['dot', 8]],
  Daydream: r => [['cloud', 2], ['planet', 1], ['star', 4], ['sparkle', 4], ['dot', 7]],
  Party: r => [['balloon', 3], ['gift', 1], ['candle', 1], ['streamer', 4], ['twinkle', 3], ['dot', 10]],
  'On stage': r => [['twinkle', 5], ['openstar', 4], ['hearts', 2], ['jag', 3], ['dot', 6]],
};
function busyMap() {
  const n = 28, m = Math.round(n / aspect()), c = document.createElement('canvas'); c.width = n * 4; c.height = m * 4;
  const x = c.getContext('2d', { willReadFrequently: true }), s = srcRect();
  x.drawImage(photo, s[0] * photo.width, s[1] * photo.height, s[2] * photo.width, s[3] * photo.height, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data, L = (i, j) => { const q = (j * c.width + i) * 4; return d[q] * .3 + d[q + 1] * .6 + d[q + 2] * .1; };
  const o = new Float32Array(n * m);
  for (let j = 0; j < c.height - 1; j++) for (let i = 0; i < c.width - 1; i++) o[(j >> 2) * n + (i >> 2)] += (Math.abs(L(i, j) - L(i + 1, j)) + Math.abs(L(i, j) - L(i, j + 1))) / 16;
  return (fx, fy) => o[clamp(fy / (1 / aspect()) * m | 0, 0, m - 1) * n + clamp(fx * n | 0, 0, n - 1)];
}
async function scatter(name) {
  mark(); const busy = busyMap(), Hh = 1 / aspect();
  const placed = items.filter(i => i.cv).map(i => ({ x: i.x, y: i.y, rad: Math.max(boxOf(i).w, boxOf(i).h) * .45 }));
  for (const [kind, n] of SETS[name]()) for (let i = 0; i < n; i++) {
    const k = SHAPES[kind].size * (kind === 'dot' ? .3 + Math.random() * .5 : kind === 'cloud' ? .8 : .7 + Math.random() * .35), rad = k * .5;
    let best = null;
    for (let t = 0; t < 40; t++) {
      const x = .03 + Math.random() * .94, y = (.03 + Math.random() * .94) * Hh;
      const gap = Math.min(.25, ...placed.map(p => Math.hypot(p.x - x, p.y - y) - p.rad - rad));
      const centre = Math.exp(-(((x - .5) / .24) ** 2 + ((y / Hh - .58) / .36) ** 2)); // people usually stand here
      const v = Math.min(gap, .1) * 9 - busy(x, y) * .05 - centre * 1.3 - Math.max(0, rad * .9 - Math.min(x, 1 - x, y, Hh - y)) * 14;
      if (!best || v > best.v) best = { v, x, y };
    }
    placed.push({ ...best, rad });
    await add({ ...newProc(kind, newSeed(), k / SHAPES[kind].size), x: best.x, y: best.y, rot: kind === 'drop' ? 0 : (Math.random() - .5) * .3, dry: .15 + Math.random() * .5, tone: (Math.random() - .5) * .3 }, { select: false, quiet: true });
  }
  sel = null; refresh();
}

/* ---------- glass: a pill that slides to the chosen button, and light under the finger ---------- */
const pills = {}, spring = 'cubic-bezier(.3, 1.35, .5, 1)';
// the card is rebuilt on every change, so each pill element is kept and moved on from where it was
function pill(box, key) {
  const on = $('[aria-pressed=true]', box); if (!on) return;
  const p = pills[key] ??= el('i', { className: 'pill' }), to = [on.offsetLeft, on.offsetTop, on.offsetWidth, on.offsetHeight], was = p.at;
  box.prepend(p); p.at = to; ['left', 'top', 'width', 'height'].forEach((k, i) => p.style[k] = to[i] + 'px');
  if (!was || calm.matches || Date.now() - p.seen > 60e3 || (was[0] === to[0] && was[1] === to[1])) { p.seen = Date.now(); return; }
  p.seen = Date.now(); const dx = was[0] - to[0], dy = was[1] - to[1], far = Math.abs(dx) > Math.abs(dy) ? '1.12 .92' : '.92 1.12';
  p.animate([{ translate: `${dx}px ${dy}px`, easing: spring }, { translate: '0 0' }], 420);
  p.animate([{ scale: 1 }, { scale: far, offset: .3 }, { scale: 1 }], 420);
}
const slidePills = () => { pill($('#tools'), 'tools'); for (const b of document.querySelectorAll('#card .seg, #card .row, #card .chips, #card .ratios')) pill(b, b.className + tab); };
let held = null;
const letGo = () => { held?.classList.remove('held'); held = null; };
const shine = e => { const r = held.getBoundingClientRect(); held.style.setProperty('--px', e.clientX - r.left + 'px'); held.style.setProperty('--py', e.clientY - r.top + 'px'); };
document.addEventListener('pointerdown', e => { letGo(); held = e.target.closest?.('button:not(:disabled), .cta, .vs, input[type=range]') ?? null; if (held) { shine(e); held.classList.add('held'); } }, true);
document.addEventListener('pointermove', e => { if (held) shine(e); }, true);
for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur']) addEventListener(t, letGo, true);

/* ---------- the rail and its option card ---------- */
const ib = (ic, label, fn, on) => { const b = el('button', { className: 'ib' + (on ? ' on' : ''), innerHTML: icon(ic), title: label, onclick: fn }); b.setAttribute('aria-label', label); if (on != null) b.setAttribute('aria-pressed', on); return b; };
const tb = (ic, text, label, fn) => { const b = el('button', { className: 'tb', innerHTML: icon(ic), title: label, onclick: fn }, el('span', {}, text)); b.setAttribute('aria-label', label); return b; };
const TOOLS = [['doodles', 'Doodles'], ['draw', 'Draw with chalk'], ['rub', 'Rub out'], ['look', 'Photo look'], ['crop', 'Crop']];
function range(label, min, max, val, on, cls = '', undoable = true) {
  const i = el('input', { type: 'range', min, max, step: (max - min) / 200, value: val, className: cls }); let start = null;
  // the filled part of the track runs from zero to the thumb, on whichever side of zero it is
  const fill = () => { const q = v => (clamp(v, min, max) - min) / (max - min), v = q(+i.value), z = q(0); i.style.setProperty('--a', Math.min(v, z)); i.style.setProperty('--b', Math.max(v, z)); i.classList.toggle('below', v < z); i.classList.toggle('full', z === 0); };
  i.setAttribute('aria-label', label); fill();
  i.addEventListener('input', () => { if (undoable) start ??= snap(); fill(); on(+i.value); });
  i.addEventListener('change', () => { if (start) commit(start); start = null; });
  return i;
}
// tall slider in the rail. get/set work in 0..1; peek returns a brush size in px, or a text
function tall(ic, label, get, set, peek, undoable) {
  const n = el('div', { className: 'vs', tabIndex: 0, innerHTML: `<b></b>${icon(ic)}` }), bar = n.firstChild; let start = null, tick;
  n.setAttribute('role', 'slider'); n.setAttribute('aria-label', label); n.setAttribute('aria-orientation', 'vertical'); n.setAttribute('aria-valuemin', 0); n.setAttribute('aria-valuemax', 100);
  const show = () => { const v = Math.round(get() * 100); n.style.setProperty('--v', v); n.setAttribute('aria-valuenow', v); };
  const bubble = () => {
    const B = $('#bubble'), r = n.getBoundingClientRect(), v = peek(); B.hidden = false; B.style.top = r.top + r.height * (1 - get()) + 'px';
    B.innerHTML = typeof v === 'number' ? '<i></i>' : ''; if (B.firstChild) B.firstChild.style.width = B.firstChild.style.height = Math.max(2, v) + 'px'; else B.textContent = v;
  };
  const move = e => { const r = bar.getBoundingClientRect(); set(clamp(1 - (e.clientY - r.top) / r.height, 0, 1)); show(); bubble(); };
  n.addEventListener('pointerdown', e => { e.preventDefault(); try { n.setPointerCapture(e.pointerId); } catch { /* gone */ } start = undoable ? snap() : true; move(e); });
  n.addEventListener('pointermove', e => { if (start) move(e); });
  const end = () => { if (start && undoable) commit(start); start = null; $('#bubble').hidden = true; };
  n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
  n.addEventListener('keydown', e => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05 }[e.key]; if (!d) return; e.preventDefault(); if (undoable) mark(); set(clamp(get() + d, 0, 1)); show(); clearTimeout(tick); tick = setTimeout(() => touched(), 200); });
  show(); return n;
}
// labelled slider for the desktop inspector
function field(label, min, max, val, on, fmt, cls, undoable) {
  const o = el('output'), say = v => o.textContent = fmt ? fmt(v) : ''; say(val);
  return el('label', { className: 'field' }, el('span', {}, label), o, range(label, min, max, val, v => { on(v); say(v); }, cls, undoable));
}
const pct = v => Math.round(v * 100) + '%';
async function rebake(it) {
  if (it.busy) { it.again = true; return; }
  it.busy = true;
  do { it.again = false; await bake(it, screenPx()); paint(); await new Promise(requestAnimationFrame); } while (it.again);
  delete it.busy; delete it.again;
}
function rail() {
  $('#tools').replaceChildren(...TOOLS.map(([t, n]) => { const b = ib(t, n, () => pick(t), tab === t); if (mouse.matches) b.title = `${n} (${Object.keys(KEYS).find(k => KEYS[k] === t).toUpperCase()})`; return b; }));
  $('#sliders').replaceChildren(...(wide.matches ? [] : knobs().map(k => tall(...k))));
}
// what the current tool or selected doodle can be adjusted by: tall sliders on a phone, labelled ones in the inspector
function knobs() {
  const out = [], it = tab === 'doodles' ? sel : null, W0 = .004, W1 = .1;
  if (tab === 'draw' || tab === 'rub') out.push(['size', 'Brush size', () => Math.sqrt((brush.w - W0) / (W1 - W0)), v => { brush.w = W0 + (W1 - W0) * v * v; sizeRing(); }, () => brush.w * geo().S * (tab === 'rub' ? 1.8 : 1), false]);
  if (tab === 'draw') out.push(['drop', 'Chalk left', () => brush.ink, v => brush.ink = v, () => pct(brush.ink), false]);
  if (it) {
    if (it.type !== 'cut') out.push(['size', 'Line thickness', () => (it.thick - .45) / 1.95, v => { it.thick = .45 + v * 1.95; rebake(it); }, () => pct(it.thick), true]);
    out.push(['drop', 'Chalk left', () => 1 - it.dry, v => { it.dry = 1 - v; rebake(it); }, () => pct(1 - it.dry), true]);
  }
  return out;
}
const fields = () => wide.matches ? knobs().map(([, n, get, set, peek, u]) => field(n, 0, 1, get(), set, () => { const v = peek(); return typeof v === 'number' ? Math.round(v) + ' px' : v; }, '', u)) : [];
function pick(t) {
  if (wide.matches) open_ = true; else if (tab === t && !(t === 'doodles' && sel)) open_ = !open_; else open_ = true;
  sel = null; if (tab !== t) $('#hint').classList.remove('show');
  if (tab !== t && t === 'draw') hint(mouse.matches ? 'Hold Space and drag to move the picture' : 'Two fingers turn and zoom the picture'); if (tab !== t && t === 'rub') hint('Rub chalk away so it passes behind someone'); if (tab !== t && t === 'look') hint('Hold the photo to see the original');
  tab = t; panel(); paint();
}
let trayseeds = {}, words = '';
function panel() {
  const C = $('#card'), now = tab + shelf + shown[shelf] + page + !!sel, keep = C.dataset.of === now && $('.tray', C)?.scrollLeft, chips = $('.chips', C)?.scrollLeft, focus = C.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
  C.replaceChildren(); rail(); if (wide.matches) { open_ = true; C.append(el('h2', {}, tab === 'doodles' && sel ? 'Doodle' : TOOLS.find(q => q[0] === tab)[1])); }
  if (tab === 'doodles' && sel) selCard(C);
  else if (open_) ({ doodles: trayCard, draw: drawCard, rub: C => C.append(...fields()), look: lookCard, crop: cropCard })[tab](C);
  if (keep) { const t = $('.tray', C); if (t) t.scrollLeft = keep; }
  const row = $('.chips', C), on = row && $('[aria-pressed=true]', row);
  if (on) { row.scrollLeft = chips || 0; const over = on.offsetLeft + on.offsetWidth + 44 - row.scrollLeft - row.clientWidth, under = row.scrollLeft - on.offsetLeft + 44; if (over > 0) row.scrollLeft += over; else if (under > 0) row.scrollLeft -= under; }
  if (focus) [...C.querySelectorAll('[aria-label]')].find(n => n.getAttribute('aria-label') === focus)?.focus({ preventScroll: true });
  C.dataset.of = now; slidePills(); cursor(); paint();
}
const tone = (val, a, b, on, u) => wide.matches ? field('Colour', a, b, val, on, null, 'tone', u) : el('div', { className: 'hs plain' }, range('Chalk colour, amber to lemon', a, b, val, on, 'tone', u));
function drawCard(C) { C.append(...fields(), tone(brush.tone, .05, 1, v => brush.tone = v, false)); }
async function duplicate(it) { const c = { ...it, x: it.x + .06, y: it.y + .06 }; if (it.type === 'proc') c.seed = newSeed(); await add(c); refresh(); }
function selCard(C) {
  const it = sel, edit = f => () => { mark(); f(); refresh(); };
  C.append(el('div', { className: 'row even' },
    ...(it.type === 'stroke' ? [] : [tb('redraw', it.type === 'cut' ? 'Wear' : 'Redraw', it.type === 'cut' ? 'Wear this doodle down differently' : 'Draw a new version of this doodle', async () => { mark(); it.seed = newSeed(); if (it.type === 'cut' && !it.dry) it.dry = .45; await rebake(it); refresh(); })]),
    ib('copy', 'Duplicate', () => duplicate(it)),
    ib('flip', 'Flip', edit(() => it.flip = !it.flip)),
    // one button for the order: on top goes behind, anything else comes to the top
    items.at(-1) === it ? ib('rear', 'Send to back', edit(() => items = [it, ...items.filter(i => i !== it)])) : ib('front', 'Bring to front', edit(() => items = [...items.filter(i => i !== it), it])),
    ib('trash', 'Delete', edit(() => { items = items.filter(i => i !== it); sel = null; }))),
    ...fields(), tone(it.tone, -.5, .5, v => { it.tone = v; rebake(it); }));
}
const thumb = (kind, t) => t.cv ??= draw(kind, { seed: t.seed, size: 170, g: 1 / 150, thick: ['wire', 'waves', 'cloud', 'burst', 'sun', 'frame', 'rosette', 'loops', 'speed', 'stitch'].includes(kind) ? 1.5 : 1 }).canvas;
// missing thumbnails are drawn a few per frame, so the tray never freezes
async function drawLate(list) {
  let t0 = performance.now();
  for (const [b, kind, t] of list) {
    if (performance.now() - t0 > 12) { await new Promise(requestAnimationFrame); t0 = performance.now(); }
    if (!b.isConnected) return;
    b.append(thumb(kind, t));
  }
}
// a row of tabs; `now` is the open one
const tabs = (cls, list, now, open) => el('div', { className: cls }, ...list.map(([k, n, label]) => { const b = el('button', { title: label ?? n, onclick: () => { open(k); panel(); } }, n); b.setAttribute('aria-label', label ? `${n}: ${label}` : n); b.setAttribute('aria-pressed', k === now); return b; }));
function trayCard(C) {
  C.append(tabs('seg', [['fresh', 'Chalk', 'Chalk doodles, drawn new each time'], ['covers', 'Album', 'Doodles from the album artwork'], ['scatter', 'Scenes', 'Scatter a whole set'], ['words', 'Text', 'Write in chalk']].filter(q => q[0] !== 'covers' || cuts.length), shelf, k => shelf = k));
  if (shelf === 'words') {
    const t = el('textarea', { placeholder: 'Write something', maxLength: 60, value: words, autocapitalize: 'characters', oninput: () => words = t.value }); t.setAttribute('aria-label', 'Words to write in chalk');
    const b = ib('check', 'Write it in chalk', async () => { if (!words.trim()) return t.focus(); t.blur(); await add({ type: 'text', text: words.trim(), k: .7, g: speck(.55), thick: 1 }); refresh(); }); b.classList.add('go');
    C.append(el('div', { className: 'write' }, t, b)); return;
  }
  const tray = el('div', { className: 'tray' }), late = [], group = COLLECTIONS.find(q => q.id === shown[shelf]);
  if (group) C.append(tabs('chips', COLLECTIONS.filter(q => shelf === 'fresh' || q.album).map(q => [q.id, q.label]), group.id, k => shown[shelf] = k));
  if (shelf === 'scatter') {
    tray.classList.add('sets');
    for (const [n, kind] of [['Night sky', 'planet'], ['Rain', 'drop'], ['Love', 'fullheart'], ['Daydream', 'cloud'], ['Party', 'balloon'], ['On stage', 'twinkle']]) { const b = el('button', { title: n, onclick: () => scatter(n) }, thumb(kind, { seed: 11 }), el('span', {}, n)); b.setAttribute('aria-label', 'Scatter: ' + n); tray.append(b); }
  } else if (shelf === 'covers') for (const m of group.album.map(id => cuts.find(q => q.id === id)).filter(Boolean)) tray.append(el('button', { title: m.label, onclick: async () => { await add({ type: 'cut', id: m.id, s: m.size, g: 1 / 420 }); refresh(); } }, el('img', { src: `doodles/${m.id}.t.webp`, alt: m.label, loading: 'lazy' })));
  else for (const kind of group.kinds) {
    const t = trayseeds[kind] ??= { seed: newSeed() };
    const b = el('button', { title: SHAPES[kind].label, onclick: async () => { const it = newProc(kind, t.seed); delete trayseeds[kind]; await add(it); refresh(); } }); if (t.cv) b.append(t.cv); else late.push([b, kind, t]); b.setAttribute('aria-label', SHAPES[kind].label); tray.append(b);
  }
  if (tray.children.length > 10) tray.classList.add('many'); // ten fit without scrolling; more show half of the next one
  C.append(tray); drawLate(late);
  if (shelf === 'fresh') C.append(el('div', { className: 'foot' }, tb('redraw', 'Draw new doodles', 'Draw new versions of all the doodles', () => { trayseeds = {}; panel(); hint('New doodles drawn', 1200); $('.foot .tb')?.focus({ preventScroll: true }); })));
}
const KNOBS = { ev: ['Light', -1.5, 1.5], con: ['Contrast', -.6, 1], bw: ['Black & white', 0, 1], fade: ['Fade', 0, 1.3], vig: ['Vignette', 0, 1], warm: ['Warmth', 0, 1] };
const redraw = () => { baseDirty = true; paint(); };
// a grid of small pictures with a name under each. `list`: [name, spoken name, chosen?, settings, tile, what a tap does]
function swatches(list, cls = '') {
  const s = srcRect(), A = aspect(), sq = A > 1 ? [s[0] + s[2] * (1 - 1 / A) / 2, s[1], s[2] / A, s[3]] : [s[0], s[1] + s[3] * (1 - A) / 2, s[2], s[3] * A];
  return el('div', { className: 'looks ' + cls }, ...list.map(([n, say, on, k, tile, fn]) => {
    const c = el('canvas', { width: 120, height: 120 }); c.getContext('2d').drawImage(look.render(120, 120, sq, { ...BASE, ...k }, tile), 0, 0);
    const b = el('button', { title: say, onclick: () => { mark(); lk = fn(); baseDirty = true; refresh(); } }, c, el('span', {}, n)); b.setAttribute('aria-label', say); b.setAttribute('aria-pressed', on); return b;
  }));
}
// one slider under a grid
function amount(label, val, on, off) {
  const i = wide.matches ? field(label, 0, 1, val, on, pct) : el('div', { className: 'hs' }, range(label, 0, 1, val, on), el('span', {}, label));
  if (off) { i.classList.add('off'); $('input', i).disabled = true; } return i;
}
// edits saved before filters had names are matched by their settings
const filterNow = () => lk.id ?? Object.keys(PRESETS).find(id => ['bw', 'ev', 'con', 'fade', 'warm', 'vig', 'lvl'].every(k => Math.abs(PRESETS[id][k] - lk[k]) < .001));
const PAGES = {
  filter: ['Filter', C => {
    const now = filterNow();
    C.append(swatches(Object.entries(PRESETS).map(([id, p]) => [p.label, 'Filter: ' + p.label, id === now, { ...p, grain: p.grain * .5, gsize: 5 }, , () => withFilter(lk, id)])),
      amount('Strength', lk.amt, v => { lk.amt = v; redraw(); }, now === 'none'));
  }],
  grain: ['Grain', C => {
    const now = lk.film ?? (lk.grain ? 'film' : 'none');
    // the grain itself, magnified on a plain grey
    C.append(swatches(Object.entries(GRAINS).map(([id, q]) => [q.label, 'Grain: ' + q.label, id === now, { ...q, swatch: 1 }, [.4, 0, .07, 1], () => withGrain(lk, id)])),
      amount('Amount', lk.grain, v => { lk.grain = v; lk.own = true; redraw(); }, now === 'none'));
  }],
  border: ['Border', C => C.append(swatches(BORDERS.map((n, i) => [n, 'Border: ' + n, i === (lk.border ?? 0), { ...lk, grain: 0, border: i, bsize: 3 }, , () => ({ ...lk, border: i })])))],
  adjust: ['Adjust', C => {
    const set = (k, v) => { lk[k] = v; redraw(); };
    if (wide.matches) { C.append(...Object.entries(KNOBS).map(([k, [n, a, b]]) => field(n, a, b, lk[k], v => set(k, v), v => Math.round(v / Math.max(b, -a) * 100)))); return; }
    C.append(el('div', { className: 'row even' }, ...Object.entries(KNOBS).map(([k, [n]]) => ib(k, n, () => { knob = k; panel(); }, knob === k))));
    const [n, a, b] = KNOBS[knob]; C.append(el('div', { className: 'hs' }, range(n, a, b, lk[knob], v => set(knob, v)), el('span', {}, n)));
  }],
};
function lookCard(C) {
  C.append(tabs('seg', Object.entries(PAGES).map(([k, [n]]) => [k, n]), page, k => page = k));
  PAGES[page][1](C);
}
function cropCard(C) {
  const own = photo.width / photo.height;
  C.append(el('div', { className: 'ratios' }, ...[['Full', 0], ['1:1', 1], ['4:5', .8], ['3:4', .75], ['9:16', 9 / 16], ['16:9', 16 / 9]].map(([n, r]) => {
    const R = r || own, i = el('i'); i.style.width = 22 * Math.min(1, R) + 'px'; i.style.height = 22 * Math.min(1, 1 / R) + 'px'; if (!r) i.style.borderStyle = 'dashed';
    const b = el('button', { onclick: () => {
      mark(); const old = 1 / aspect(); crop = { ...crop, r, z: 1 }; const d = (1 / aspect() - old) / 2;
      items.forEach(q => { if (q.pts) q.pts = q.pts.map(p => [p[0], p[1] + d]); else q.y += d; }); baseDirty = true; refresh();
    } }, i, n); b.setAttribute('aria-pressed', crop.r === r); b.setAttribute('aria-label', r ? 'Crop to ' + n : 'Whole photo'); return b;
  })));
}
let hintT;
function hint(t, ms = 2400) { const h = $('#hint'); h.textContent = t; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), ms); }

/* ---------- saving ---------- */
async function exportJpeg() {
  const s = srcRect(), A = aspect(), nat = Math.max(s[2] * photo.width, s[3] * photo.height), edge = Math.max(nat, 1600); // small photos are enlarged so the chalk stays crisp
  const W = Math.round(A >= 1 ? edge : edge * A), H = Math.round(W / A), most = MAX_AREA > 2e7 ? 4096 : 3000;
  const out = document.createElement('canvas'); out.width = W; out.height = H; const o = out.getContext('2d');
  for (let y = 0; y < H; y += TILE) for (let x = 0; x < W; x += TILE) { const w = Math.min(TILE, W - x), h = Math.min(TILE, H - y); o.drawImage(look.render(w, h, s, lk, [x / W, y / H, w / W, h / H]), x, y); }
  baseDirty = true;
  // chalk goes straight onto the picture; only rubbing out needs a layer of its own
  const l = items.some(i => i.type === 'erase') ? document.createElement('canvas') : null; if (l) { l.width = W; l.height = H; }
  const x = l ? l.getContext('2d') : o;
  for (const it of items) {
    if (it.type === 'erase' || it.type === 'cut') { drawItem(x, it, W, 0, 0); continue; }
    const big = await bake({ ...it }, W, most); drawItem(x, { ...big, s: it.s }, W, 0, 0); big.cv.width = 0;
  }
  if (l) { o.drawImage(l, 0, 0); l.width = 0; }
  const b = await new Promise(r => out.toBlob(r, 'image/jpeg', .95)); out.width = 0; paint();
  if (!b) throw new Error('empty export');
  return { blob: b, W, H };
}
let file = null;
const canShare = () => !mouse.matches && !!navigator.canShare?.({ files: [file] }); // a computer just downloads it
async function save() {
  const b = $('#save'); b.disabled = true; b.classList.add('busy');
  await new Promise(r => setTimeout(r, 30));
  try {
    const { blob, W, H } = await exportJpeg(); file = new File([blob], `ego-death-${Date.now().toString(36)}.jpg`, { type: 'image/jpeg' });
    const can = canShare(), d = $('#out'), im = $('img', d);
    if (im.src) URL.revokeObjectURL(im.src);
    im.src = URL.createObjectURL(blob); $('#share').textContent = can ? 'Save or share' : 'Download';
    $('#outmsg').textContent = `${W} × ${H} pixels. ` + (can ? 'Choose “Save Image” to put it in Photos.' : 'Ready to download.');
    d.showModal();
  } catch (e) { console.error(e); hint('Could not make the picture. Try again.'); }
  b.disabled = false; b.classList.remove('busy');
}
$('#share').onclick = async () => {
  if (canShare()) { try { await navigator.share({ files: [file] }); $('#out').close(); } catch (e) { if (e.name !== 'AbortError') $('#outmsg').textContent = 'Sharing was blocked. Press and hold the picture to save it.'; } return; }
  el('a', { href: $('#out img').src, download: file.name }).click();
};
$('#outclose').onclick = () => $('#out').close();

/* ---------- the last edit survives Safari closing the tab ---------- */
// the beta is served from /beta/ on the same site as the released version, so it keeps its last edit apart
const DB = /^\/beta(\/|$)/.test(location.pathname) ? 'ego-beta' : 'ego';
const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { ok(q.result); d.close(); }; t.onerror = () => no(t.error); }); };
let pt;
function persist(now) {
  clearTimeout(pt); const go = () => photo && kv('readwrite', s => s.put({ items: items.map(({ cv, busy, again, ...i }) => i), lk, crop }, 'doc')).catch(() => {});
  now ? go() : pt = setTimeout(go, 500);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && photo) persist(true); });

/* ---------- opening ---------- */
function shrink(img, w, h) {
  const k = Math.min(1, MAX_EDGE / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h))), c = document.createElement('canvas'); c.width = Math.floor(w * k); c.height = Math.floor(h * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c;
}
const decode = blob => new Promise((ok, no) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(shrink(i, i.naturalWidth, i.naturalHeight)); URL.revokeObjectURL(u); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('decode')); }; i.src = u; });
async function open(canvas, doc) {
  if (photo && photo !== canvas) photo.width = 0; // free the last photo before the next one
  photo = canvas; items = []; sel = null; past = []; future = []; tab = 'doodles'; open_ = true; Object.assign(view, { z: 1, x: 0, y: 0, a: 0 });
  lk = doc?.lk ? { ...BASE, ...doc.lk } : { ...PRESETS.cover }; crop = { r: 0, z: 1, x: .5, y: .5, ...doc?.crop };
  look ??= new Look(); look.onrestore = () => { baseDirty = true; paint(); }; look.setPhoto(photo);
  document.body.dataset.screen = 'edit'; $('#editor').hidden = false; resize(); panel(); touched();
  for (const it of doc?.items ?? []) { try { await bake(it, screenPx()); items.push(it); } catch { /* a doodle that no longer exists */ } }
  paint();
}
async function start(blob) {
  const c = await decode(blob); photoBlob = blob; await open(c);
  // keep the file itself, so continuing later loses no quality
  kv('readwrite', s => s.put(blob, 'photo')).catch(() => {});
  hint((mouse.matches ? 'Click' : 'Tap') + ' a doodle to put it on the photo', 3200);
}
$('#file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
async function openFile(f) {
  const editing = document.body.dataset.screen === 'edit';
  if (editing && items.length && !confirm('Open this photo? It replaces the picture you are editing.')) return;
  const s = $('#pick span'); s.textContent = 'Opening…';
  try { await start(f); } catch (x) { console.error(x); if (editing) hint('That file could not be opened as a photo.'); else $('#start p').textContent = x.message === 'decode' ? 'That file could not be opened as a photo. Try another one.' : 'The editor could not start here. Try again in Safari or Chrome.'; }
  s.textContent = 'Pick a photo';
}
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) openFile(f); });
addEventListener('paste', e => { const f = [...e.clipboardData?.files ?? []].find(q => q.type.startsWith('image/')); if (f) { e.preventDefault(); openFile(f); } });
$('#blank').onclick = () => { const c = document.createElement('canvas'); c.width = c.height = 1600; const x = c.getContext('2d'), q = x.createRadialGradient(800, 700, 100, 800, 800, 1200); q.addColorStop(0, '#3a3a3a'); q.addColorStop(1, '#080808'); x.fillStyle = q; x.fillRect(0, 0, 1600, 1600); c.toBlob(b => start(b), 'image/jpeg', .95); };
$('#resume').onclick = async () => { const [b, d] = [await kv('readonly', s => s.get('photo')), await kv('readonly', s => s.get('doc'))]; await open(await decode(b), d); };
const checkResume = () => kv('readonly', s => s.count('photo')).then(n => $('#resume').hidden = !n).catch(() => {});
$('#close').onclick = () => { persist(true); document.body.dataset.screen = 'start'; $('#editor').hidden = true; $('#resume').hidden = false; };
$('#undo').onclick = undo; $('#redo').onclick = redo; $('#save').onclick = save;
$('#level').onclick = $('#zfit').onclick = level; $('#zin').onclick = () => step(.35); $('#zout').onclick = () => step(-.35);
for (const [id, ic] of [['close', 'back'], ['swap', 'side'], ['save', 'save'], ['undo', 'undo'], ['redo', 'redo'], ['zin', 'plus'], ['zout', 'minus']]) $('#' + id).innerHTML = icon(ic);
const setSide = r => { $('#editor').classList.toggle('right', r); $('#swap svg').style.transform = r ? 'scaleX(-1)' : ''; try { localStorage.side = r ? 'right' : 'left'; } catch { /* private mode */ } };
$('#swap').onclick = () => { setSide(!$('#editor').classList.contains('right')); paint(); };
try { setSide(localStorage.side === 'right'); } catch { setSide(false); }
// keep the option card above the iPhone keyboard
visualViewport?.addEventListener('resize', () => { const v = visualViewport, k = innerHeight - v.height - v.offsetTop; document.documentElement.style.setProperty('--kb', (k > 80 ? k : 0) + 'px'); if (k <= 80) scrollTo(0, 0); });
const KEYS = { v: 'doodles', b: 'draw', e: 'rub', l: 'look', c: 'crop' };
addEventListener('keydown', e => {
  if (!photo || document.body.dataset.screen !== 'edit' || $('#out').open || /TEXTAREA/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey, slider = e.target.matches?.('input,[role=slider]'), done = () => e.preventDefault();
  if (k === ' ') { if (e.target.matches?.('button:focus-visible')) return; done(); if (!space) { space = true; cursor(); } return; }
  if (k === '=' || k === '+') { done(); return step(.35); }
  if (k === '-' || k === '_') { done(); return step(-.35); }
  if (k === '0') { done(); return level(); }
  if (g) return; // not in the middle of a drag
  if (cmd) {
    if (k === 'z') { done(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { done(); redo(); }
    else if (k === 's') { done(); if (!$('#save').disabled) save(); } else if (k === 'd' && sel) { done(); duplicate(sel); }
    return;
  }
  if (e.altKey) return;
  if (KEYS[k]) { if (tab !== KEYS[k] || sel) pick(KEYS[k]); }
  else if (k === '[' || k === ']') { brush.w = clamp(brush.w * (k === ']' ? 1.15 : 1 / 1.15), .004, .1); if (tab === 'draw' || tab === 'rub') panel(); }
  else if (sel && k === 'escape') { sel = null; panel(); }
  else if (sel && (k === 'backspace' || k === 'delete')) { done(); mark(); items = items.filter(i => i !== sel); sel = null; refresh(); }
  else if (sel && !slider && k.startsWith('arrow')) {
    done(); if (!e.repeat) mark(); const d = (e.shiftKey ? 10 : 1) / geo().S, [x, y] = turnBack(k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0);
    sel.x += x; sel.y += y; paint(); touched();
  }
});
addEventListener('keyup', e => { if (e.key === ' ') { space = false; cursor(); } });
addEventListener('blur', () => { space = false; });
wide.addEventListener('change', () => { if (photo) { panel(); resize(); } });
new ResizeObserver(() => { resize(); if (photo) slidePills(); }).observe($('#stage'));

/* ---------- start screen, drawn with the same chalk ---------- */
function put(c, src) { c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); }
function intro() {
  const seed = newSeed(), size = 900, all = SHAPES.sun.make(rng(seed)), sun = $('#sun'), x = sun.getContext('2d');
  sun.width = sun.height = size;
  const steps = all.map((s, i) => () => { const { canvas } = renderFull([s], seed + i, size); x.drawImage(canvas, 0, 0); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) steps.forEach(f => f()); else steps.forEach((f, i) => setTimeout(f, 80 + i * 70));
  put($('#word'), render(lettering('EGO DEATH\nSTYLE', rng(5)), { seed: 5, size: 760, g: 1 / 420 }).canvas);
}
function renderFull(strokes, seed, size) {
  const b = makeBuf(size, size), s = strokes[0];
  stroke(b, s.pts.map(p => [p[0] * size, p[1] * size]), { width: s.w * size, seed, tone: s.tone, dry: s.dry, curved: s.curved, grain: 1.8, press: .82 });
  const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').putImageData(new ImageData(b.data, size, size), 0, 0); return { canvas: c };
}
intro(); checkResume();
// cut-out doodles are optional: without them their tab is simply not shown
fetch('doodles/manifest.json').then(r => r.ok ? r.json() : []).catch(() => []).then(j => { cuts = j; if (photo && tab === 'doodles') panel(); });

