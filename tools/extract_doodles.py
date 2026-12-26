#!/usr/bin/env python3
"""Cut the yellow chalk doodles out of the reference images in Refrences/.

For each doodle: work out how much ink covers every pixel (alpha), un-mix the
photo from the ink so the original amber/lemon shading survives, enlarge it,
then re-cut the chalk speckle at the new resolution so edges stay crisp.

Usage: python3 tools/extract_doodles.py   (needs pillow, numpy, scipy)
Writes public/doodles/*.webp and public/doodles/manifest.json
"""
import json, os
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF, OUT = os.path.join(ROOT, 'Refrences'), os.path.join(ROOT, 'public', 'doodles')
A = '1000x1000bb%s.jpg'
C13 = '958298695_2704752549962423_907198122826331562_n.jpeg'
C15 = '965988744_1723174392526803_3031857149125332127_n.jpeg'
C16 = '966321024_1208607478220212_164715297478749031_n.jpeg'
C17 = '966321621_1559287943932462_8407772221600383146_n.jpeg'
C18 = '970774352_2363932317688000_1087243870512949317_n.jpeg'

# id, label, file, box (x0,y0,x1,y1), photo is black & white?, long edge in the output, default size (fraction of photo width)
D = [
 ('cross','Cross',A%' (1)',(270,165,735,840),1,1300,.42),
 ('eye-a','Eye scribble',A%' (8)',(110,130,316,275),1,900,.24),
 ('eye-b','Eye scribble 2',A%' (8)',(415,125,622,255),1,900,.24),
 ('wire','Barbed wire',A%' (3)',(20,345,985,650),1,1500,.95),
 ('planet','Planet',A%' (4)',(182,106,442,250),1,1000,.27),
 ('star-a','Star',A%' (4)',(40,48,131,146),1,520,.13),
 ('star-b','Star 2',A%' (4)',(830,80,916,176),1,520,.13),
 ('star-c','Star 3',A%' (4)',(565,162,657,254),1,520,.13),
 ('star-d','Star 4',A%' (4)',(838,337,946,442),1,520,.13),
 ('star-e','Star 5',A%' (4)',(60,403,151,517),1,520,.13),
 ('dot-a','Dot',A%' (4)',(670,46,715,92),1,220,.04),
 ('dot-b','Dot 2',A%' (4)',(204,312,250,358),1,220,.04),
 ('cloud','Swirl cloud',A%' (5)',(45,225,960,695),1,1500,.8),
 ('drop-a','Drop',A%' (6)',(1000-875,17,169,122),1,460,.05),
 ('drop-b','Drop 2',A%' (6)',(604,184,651,327),1,560,.055),
 ('drop-c','Drop 3',A%' (6)',(236,428,288,618),1,640,.06),
 ('drop-d','Drop 4',A%' (6)',(918,348,960,487),1,560,.055),
 ('drop-e','Drop 5',A%' (6)',(88,202,126,364),1,560,.05),
 ('wing','Broken arrow',A%' (7)',(45,50,415,752),1,1300,.4),
 ('tangle','Tangled breath',A%' (10)',(95,440,405,775),1,1000,.33),
 ('waves','Three lines',A%' (11)',(0,165,1000,390),1,1500,1),
 ('cord','Cord',A%' (12)',(560,0,632,662),1,1300,.07),
 ('bug','Little scribble',A%' (9)',(435,705,530,805),1,520,.14),
 ('frame','Frame',A%'',(205,205,795,795),1,1300,.7),
 ('lashes','Lash strokes',A%' (2)',(715,510,880,668),1,800,.2),
 ('fringe','Hair strokes',A%' (2)',(0,407,250,800),1,1100,.3),
 ('spikes','Spikes',A%' (2)',(510,880,780,1000),1,900,.3),
 ('burst','Scream burst',C17,(60,140,612,830),1,1300,.45),
 ('shiver-a','Shiver lines',C17,(775,945,1118,1135),1,900,.3),
 ('shiver-b','Shiver lines 2',C17,(300,880,446,1236),1,900,.15),
 ('spark-a','Tiny burst',C17,(160,417,254,492),1,420,.09),
 ('spiral','Spiral sun',C18,(203,297,652,748),0,1300,.45),
 ('ray-a','Sun ray',C18,(333,4,716,284),0,1000,.35),
 ('ray-b','Sun ray 2',C18,(26,126,362,420),0,1000,.32),
 ('ray-c','Sun ray 3',C18,(20,648,412,1041),0,1000,.36),
 ('halo','Halo',C16,(761,469,993,577),0,1000,.28),
 ('saturn-a','Saturn',C16,(96,172,287,279),0,900,.22),
 ('saturn-b','Saturn 2',C13,(864,126,1045,231),0,900,.22),
 ('heart-a','Heart',C13,(150,559,286,711),0,800,.17),
 ('heart-b','Heart 2',C13,(244,1526,363,1666),0,800,.16),
 ('heart-c','Scribbled heart',C13,(1200,638,1291,731),0,620,.12),
 ('heart-d','Scribbled heart 2',C13,(76,987,164,1081),0,620,.12),
 ('puff-a','Line cloud',C13,(50,153,424,343),0,1300,.4),
 ('puff-b','Line cloud 2',C13,(898,414,1322,628),0,1300,.42),
 ('sparkle-a','Sparkle',C13,(753,84,812,161),0,460,.09),
 ('sparkle-b','Sparkle 2',C13,(1246,924,1317,1019),0,460,.09),
 ('line-star','Line star',C16,(589,269,679,356),0,520,.13),
]

# neighbours to leave out: any mark touching these boxes is dropped
SKIP = {
 'shiver-a': [(990,1040,1125,1140)], 'shiver-b': [(296,1180,352,1240)], 'puff-b': [(890,426,934,465)],
 'fringe': [(240,400,275,825),(0,383,275,412),(0,794,275,825)],
}

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def load(f):
    return np.asarray(Image.open(os.path.join(REF, f)).convert('RGB')).astype(np.float32)

def cut(d):
    id_, label, f, (x0, y0, x1, y1), bw, size, w = d
    full = load(f); H, W = full.shape[:2]; pad = 24
    X0, Y0, X1, Y1 = max(0, x0-pad), max(0, y0-pad), min(W, x1+pad), min(H, y1+pad)
    p = full[Y0:Y1, X0:X1]; r, g, b = p[..., 0], p[..., 1], p[..., 2]
    raw = r - b if bw else g - b
    rough = raw > (45 if bw else 42)
    out = ~nd.binary_dilation(rough, iterations=3)
    # photo behind the ink, filled in from its surroundings
    ws = nd.gaussian_filter(out.astype(np.float32), 9) + 1e-4
    bg = np.stack([nd.gaussian_filter(p[..., c] * out, 9) / ws for c in range(3)], -1)
    base = (bg[..., 0] - bg[..., 2]) if bw else (bg[..., 1] - bg[..., 2])
    ink = np.percentile(raw[rough], 62)
    a = np.clip((raw - base) / np.maximum(ink - base, 40), 0, 1)
    a = ss(.10, .85, a)
    # colour in a JPEG is half resolution; brightness is not, so take the fine speckle from it
    Y = p @ np.array([.299, .587, .114], np.float32); Yg = bg @ np.array([.299, .587, .114], np.float32)
    core = nd.gaussian_filter(Y * (a > .6), 5) / (nd.gaussian_filter((a > .6).astype(np.float32), 5) + 1e-3)
    con = core - Yg
    aL = np.clip((Y - Yg) / np.where(np.abs(con) < 20, 20, con) * 1.12, 0, 1)
    k = ss(35, 100, con)
    a = a * ((1 - k) + k * aL)
    if f == C18:  # the sun: a circle separates the spiral from its rays
        yy, xx = np.mgrid[Y0:Y1, X0:X1]; inside = np.hypot(xx - 427, yy - 523) < 247
        a = a * (inside if id_ == 'spiral' else ~inside)
        if id_ == 'ray-b': a = a * ~((xx < 142) & (yy > 345))
    # only keep marks that belong to this doodle
    lab, n = nd.label(nd.binary_dilation(a > .35, iterations=2))
    keep = np.zeros(n + 1, bool)
    if n:
        idx = np.arange(1, n + 1); area = nd.sum(a > .35, lab, idx)
        for i, (cy, cx) in enumerate(nd.center_of_mass(np.ones_like(a), lab, idx)):
            keep[i+1] = area[i] >= 9 and x0 <= cx + X0 <= x1 and y0 <= cy + Y0 <= y1
    for (u0, v0, u1, v1) in SKIP.get(id_, []):
        keep[np.unique(lab[max(0, v0-Y0):max(0, v1-Y0), max(0, u0-X0):max(0, u1-X0)])] = False
    a = a * nd.gaussian_filter(nd.binary_dilation(keep[lab], iterations=1).astype(np.float32), .6)
    # un-mix, then hold the result inside the range the chalk really has
    aa = np.maximum(a, .25)[..., None]
    c = (p - (1 - aa) * bg) / aa
    conf = np.clip(a, 0, 1) ** 2 + 1e-4
    sm = np.stack([nd.gaussian_filter(c[..., i] * conf, 1.6) / nd.gaussian_filter(conf, 1.6) for i in range(3)], -1)
    c = c * np.clip(a, 0, 1)[..., None] + sm * (1 - np.clip(a, 0, 1))[..., None]
    # concert shots are graded greener and darker than the covers: bring them to cover yellow
    if not bw:
        lum = np.percentile((c.max(-1))[a > .7], 80); c = c * (248 / max(lum, 120))
    R = np.clip(c[..., 0], 172, 255); G = np.clip(c[..., 1], R * .64, R * .91); B = np.clip(c[..., 2], 6, 74)
    c = np.stack([R, G, B], -1)
    ys, xs = np.where(a > .3); m = 5
    ya, yb, xa, xb = max(0, ys.min()-m), ys.max()+m+1, max(0, xs.min()-m), xs.max()+m+1
    a, c = a[ya:yb, xa:xb], c[ya:yb, xa:xb]
    h, wd = a.shape; s = size / max(h, wd); nw, nh = round(wd * s), round(h * s)
    up = lambda z: np.asarray(Image.fromarray(z.astype(np.float32)).resize((nw, nh), Image.BICUBIC))
    au = np.clip(up(a), 0, 1); cu = np.stack([up(c[..., i]) for i in range(3)], -1)
    rng = np.random.default_rng(sum(map(ord, id_)))
    n1 = nd.gaussian_filter(rng.standard_normal((nh, nw)), max(.8, s * .28)); n1 /= n1.std()
    au = ss(-.20, .20, au - .47 - n1 * .13) * ss(.12, .3, au)
    cu = np.clip(cu + (n1 * 7)[..., None] * np.array([1, 1.1, .3]), 0, 255)
    im = Image.fromarray(np.dstack([cu, au * 255]).astype(np.uint8), 'RGBA')
    im.save(os.path.join(OUT, id_ + '.webp'), quality=82, alpha_quality=85, method=4)
    t = im.copy(); t.thumbnail((168, 168), Image.LANCZOS); t.save(os.path.join(OUT, id_ + '.t.webp'), quality=80, method=4)
    return dict(id=id_, label=label, w=nw, h=nh, size=w)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        man = list(ex.map(cut, D))
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), separators=(',', ':'))
    print(len(man), 'doodles')
