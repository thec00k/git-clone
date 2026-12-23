"""Pictures for Neon City's room dressing (art/cyberpunk/dressing.py). Deterministic; no third-party artwork.

    python3 art/cyberpunk/generate-textures.py        (needs numpy and Pillow)

  rug-color.jpg     the floor rug: indigo wool with a few large arcs and bars in pink, amber, cyan and bone
  prints-color.jpg  one sheet: three posters, the sign face, an equipment panel, labels and magazine covers
  prints-glow.jpg   what glows on that sheet (the sign's glyphs, the panel's readout and lights), same layout
  prints-sheet.json where each picture sits on the sheet

Every word is a made-up glyph: strokes walked on a small lattice, with the ones that resembled real letters
or digits left out by hand (GLYPHS). SHEET names each picture's place on the sheet; dressing.py reads it
from prints-sheet.json.
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).with_name('textures')
OUT.mkdir(exist_ok=True)
INDIGO, NIGHT, PINK, AMBER, CYAN, BONE, INK = '#2b2f6c', '#171332', '#e2457f', '#f2a23a', '#43c9cf', '#e6dcc6', '#12101f'


def rgb(h, k=1.0):
    return tuple(min(255, round(int(h[i:i + 2], 16) * k)) for i in (1, 3, 5))


def field(n, m, seed, sx=1.0, sy=1.0, power=1.6):
    """Tileable noise, n rows by m columns; a small sx gives long streaks along x."""
    r = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(m), indexing='ij')
    f = np.fft.ifft2(np.fft.fft2(r.normal(0, 1, (n, m))) / (np.sqrt((fx * sx * m) ** 2 + (fy * sy * n) ** 2) + 1) ** power).real
    return (f - f.mean()) / f.std()


# --- Made-up glyphs ------------------------------------------------------------------------------
GLYPHS = [0, 1, 3, 4, 5, 6, 8, 9, 10, 11, 12, 14, 15, 17, 19, 20, 21, 23, 26, 27, 28, 31, 35, 37, 38, 39, 40, 41, 42,
          46, 50, 51, 52, 56, 58, 59, 61, 62, 63, 64, 66, 67, 68, 70, 72, 74, 76, 77, 79, 80, 82, 84, 85, 86, 89, 90, 92, 94, 95]
BIG = [5, 14, 38, 72, 19, 42, 56, 82, 64, 9, 28, 86]  # the ones that hold up at a metre tall


def strokes(seed):
    r = np.random.default_rng(seed)
    nodes = [(x, y) for x in range(3) for y in range(4)]
    p = nodes[r.integers(len(nodes))]; segs = []; prev = None
    for _ in range(r.integers(3, 6)):
        opts = [(p[0] + dx, p[1] + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx or dy)]
        opts = [q for q in opts if 0 <= q[0] < 3 and 0 <= q[1] < 4 and q != prev and (p, q) not in segs and (q, p) not in segs]
        if not opts:
            break
        w = np.array([1.0 if (q[0] == p[0] or q[1] == p[1]) else .55 for q in opts])
        q = opts[r.choice(len(opts), p=w / w.sum())]
        segs.append((p, q)); prev, p = p, q
    used = {n for s in segs for n in s}
    free = [n for n in nodes if n not in used]
    return segs, (free[r.integers(len(free))] if free else None)


def glyph(d, seed, x, y, s, fill, weight=.17):
    """One glyph in a cell s wide and 1.5 s tall, top-left at (x, y)."""
    segs, dot = strokes(seed); w = max(1, round(s * weight))
    P = lambda n: (x + w / 2 + n[0] * (s - w) / 2, y + w / 2 + n[1] * (1.5 * s - w) / 3)
    for a, b in segs:
        d.line([P(a), P(b)], fill=fill, width=w)
        for q in (a, b):
            c = P(q); d.rectangle([c[0] - w / 2, c[1] - w / 2, c[0] + w / 2 - 1, c[1] + w / 2 - 1], fill=fill)
    if dot:
        c = P(dot); d.rectangle([c[0] - w * .7, c[1] - w * .7, c[0] + w * .7 - 1, c[1] + w * .7 - 1], fill=fill)


def line(d, start, x, y, s, n, fill, gap=.42, weight=.17, down=False, big=False):
    for k in range(n):
        seed = BIG[(start + k) % len(BIG)] if big else GLYPHS[(start + k) % len(GLYPHS)]
        glyph(d, seed, x + (0 if down else k * s * (1 + gap)), y + (k * s * 1.5 * (1 + gap * .5) if down else 0), s, fill, weight)


def text_rows(d, seed, x, y, w, rows, s, fill, lead=2.3):
    """Ragged rows of small glyphs: body text on a poster or a screen."""
    r = np.random.default_rng(seed)
    for k in range(rows):
        n = int(r.integers(max(2, int(w / (s * 1.42) * .45)), int(w / (s * 1.42)) + 1))
        line(d, int(r.integers(0, 50)), x, y + k * s * lead, s, n, fill)


# --- 1. Rug: 2.64 x 2.16 m, picture x along the room's x, picture top toward the window ------------
def rug():
    W, H, S = 1024, 832, 2
    img = Image.new('RGB', (W * S, H * S), rgb(NIGHT)); d = ImageDraw.Draw(img)
    u = 8 * S; m = 5 * u  # the plain binding, then the field
    d.rectangle([2.2 * u, 2.2 * u, W * S - 2.2 * u, H * S - 2.2 * u], outline=rgb(BONE, .9), width=round(.9 * u))
    d.rectangle([m, m, W * S - m, H * S - m], fill=rgb(INDIGO))
    fld = Image.new('RGB', img.size, rgb(INDIGO)); f = ImageDraw.Draw(fld); mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rectangle([m, m, W * S - m, H * S - m], fill=255)
    def ring(cx, cy, r, w, fill):
        f.ellipse([cx - r, cy - r, cx + r, cy + r], outline=fill, width=round(w))
    h = H * S; w = W * S
    # Door-side left corner: three wide arcs, like ripples. Window-side right corner: an amber quarter sun in a cyan arc.
    cx, cy = m + .02 * w, h - m - .02 * h
    ring(cx, cy, .80 * h, .085 * h, rgb(PINK, .92)); ring(cx, cy, .62 * h, .03 * h, rgb(BONE, .95)); ring(cx, cy, .50 * h, .14 * h, rgb(BONE, .95))
    f.ellipse([cx - .2 * h, cy - .2 * h, cx + .2 * h, cy + .2 * h], fill=rgb(PINK, .92))
    cx, cy = w - m - .03 * w, m + .03 * h
    f.ellipse([cx - .36 * h, cy - .36 * h, cx + .36 * h, cy + .36 * h], fill=rgb(AMBER, .95))
    ring(cx, cy, .50 * h, .035 * h, rgb(CYAN, .9)); ring(cx, cy, .58 * h, .035 * h, rgb(CYAN, .9))
    # Three bone bars step down along the window side; a cyan pair runs up the door-side right.
    for k, length in enumerate([.36, .27, .18]):
        f.rectangle([m + .05 * w, m + (.07 + k * .075) * h, m + (.05 + length) * w, m + (.07 + k * .075 + .042) * h], fill=rgb(BONE, .95))
    for k in range(2):
        f.rectangle([w - m - (.11 + k * .06) * w, .55 * h, w - m - (.11 + k * .06) * w + .03 * w, h - m - .07 * h], fill=rgb(CYAN, .9))
    f.rectangle([w - m - .32 * w, h - m - .16 * h, w - m - .2 * w, h - m - .07 * h], fill=rgb(AMBER, .95))
    img.paste(fld, (0, 0), mask)
    a = np.asarray(img.resize((W, H), Image.LANCZOS), dtype=float)
    a = (a.mean(axis=2, keepdims=True) * .18 + a * .82) * .74  # dyed wool, not paint: duller and darker than the swatches
    # Wool: dye lots in bands along the weft, a fine weave, foot-worn patches where people walk.
    yy, xx = np.mgrid[0:H, 0:W]
    abrash = field(H, W, 11, sx=.02, sy=6, power=1.2)
    weave = .5 * np.sin(xx * np.pi) * np.sin(yy * np.pi / 2) + .5 * np.sin(yy * np.pi)
    wear = np.clip(field(H, W, 12, 1.2, 1.2, 2.4) - .4, 0, None)
    a = a * (1 + .028 * abrash + .04 * weave)[..., None]
    a = a + (np.array(rgb('#8d8aa6')) - a) * np.clip(wear * .16, 0, .3)[..., None]
    Image.fromarray(np.uint8(np.clip(a, 0, 255))).save(OUT / 'rug-color.jpg', quality=88)


# --- 2. The print sheet and its glow --------------------------------------------------------------
# name: (x, y, w, h) in pixels of the 1024 x 640 sheet, y down.
SHEET = {
    'poster_sun': (0, 0, 400, 568), 'poster_glyph': (400, 0, 300, 400), 'flyer': (700, 0, 196, 276), 'sign': (900, 0, 124, 496),
    'panel': (400, 404, 296, 60), 'label_bone': (400, 468, 148, 92), 'label_stencil': (552, 468, 144, 92),
    'magazine_a': (700, 280, 196, 140), 'magazine_b': (700, 424, 196, 140), 'tape': (4, 600, 24, 24),
    'lamp_cyan': (40, 600, 24, 24), 'lamp_amber': (72, 600, 24, 24), 'lamp_pink': (104, 600, 24, 24),
}
SHEET_SIZE = (1024, 640)


def paper_wear(a, seed, fold=None, stain=.5):
    """Printed paper that has hung on a wall: creases, sun-fade, damp stains."""
    h, w = a.shape[:2]
    a = a * (1 + .04 * field(h, w, seed, 2, 2, 2.0))[..., None]
    a = a + (np.array(rgb('#b9b09a')) - a) * (.1 * np.clip(field(h, w, seed + 1, 3, 3, 1.6) - .3, 0, 1))[..., None]
    a = a * (1 - stain * .1 * np.clip(field(h, w, seed + 2, 1.5, 1.5, 2.4) - .5, 0, 1))[..., None]
    yy, xx = np.mgrid[0:h, 0:w]
    for fx, fy in fold or []:
        if fx:
            a = a * (1 - .16 * np.exp(-((xx - fx * w) / 1.6) ** 2))[..., None] + 12 * np.exp(-((xx - fx * w - 3) / 1.5) ** 2)[..., None]
        if fy:
            a = a * (1 - .16 * np.exp(-((yy - fy * h) / 1.6) ** 2))[..., None] + 12 * np.exp(-((yy - fy * h - 3) / 1.5) ** 2)[..., None]
    return a


def sheet():
    S = 2
    color = Image.new('RGB', (SHEET_SIZE[0] * S, SHEET_SIZE[1] * S), rgb(INK)); glow = Image.new('RGB', color.size, (0, 0, 0))
    def area(name, fill):
        x, y, w, h = SHEET[name]; t = Image.new('RGB', (w * S, h * S), fill)
        return t, ImageDraw.Draw(t), w * S, h * S
    def put(name, tile, to=color, wear=None, **kw):
        if wear:
            tile = Image.fromarray(np.uint8(np.clip(paper_wear(np.asarray(tile, dtype=float), wear, **kw), 0, 255)))
        to.paste(tile, (SHEET[name][0] * S, SHEET[name][1] * S))

    # Poster: a banded sun going down behind stepped towers. Bone margin, glyph title.
    t, d, w, h = area('poster_sun', rgb(BONE))
    x0, y0, x1, y1 = w * .06, h * .045, w * .94, h * .87
    for k in range(60):
        c = np.array(rgb('#1a1648')) + (np.array(rgb('#5a2468')) - np.array(rgb('#1a1648'))) * (k / 59) ** 1.6
        d.rectangle([x0, y0 + (y1 - y0) * k / 60, x1, y0 + (y1 - y0) * (k + 1) / 60], fill=tuple(int(v) for v in c))
    cx, cy, r = w * .47, h * .43, w * .33
    sun = Image.new('RGB', t.size); sd = ImageDraw.Draw(sun)
    for k in range(80):
        c = np.array(rgb(AMBER, 1.04)) + (np.array(rgb(PINK)) - np.array(rgb(AMBER, 1.04))) * (k / 79) ** 1.3
        sd.rectangle([0, cy - r + 2 * r * k / 80, w, cy - r + 2 * r * (k + 1) / 80], fill=tuple(int(v) for v in c))
    sm = Image.new('L', t.size, 0); md = ImageDraw.Draw(sm); md.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    for k in range(6):
        y = cy + r * (.02 + k * .17); md.rectangle([0, y, w, y + r * (.03 + k * .022)], fill=0)
    t.paste(sun, (0, 0), sm)
    for k, (c, hw, top) in enumerate([(.3, .2, .62), (.72, .16, .56), (.5, .5, .78), (.2, .1, .5), (.8, .07, .47), (.58, .09, .68)]):
        d.rectangle([max(x0, w * (c - hw)), h * top, min(x1, w * (c + hw)), y1], fill=rgb(NIGHT, .7 + .12 * (k % 2)))
        for j in range(int(hw * 46)):
            for i in range(int((.87 - top) * 30)):
                if (j * 7 + i * 5 + k * 3) % 6 < 2:
                    x = w * (c - hw) + 12 + j * 21; y = h * top + 14 + i * 34
                    if x0 + 6 < x < min(x1, w * (c + hw)) - 12:
                        d.rectangle([x, y, x + 7, y + 11], fill=rgb(CYAN if (i + j) % 4 == 0 else BONE, .95))
    line(d, 0, w * .1, h * .075, w * .075, 5, rgb(BONE), weight=.2, big=True)
    line(d, 6, w * .86, h * .1, w * .034, 6, rgb(BONE, .9), down=True)
    line(d, 20, w * .06, h * .9, w * .05, 7, rgb(NIGHT, 1.3), weight=.2)
    d.rectangle([w * .7, h * .905, w * .94, h * .955], fill=rgb(PINK))
    put('poster_sun', t, wear=21, fold=[(.5, 0), (0, .5)])
    # Poster: one great glyph in a cyan ring on bone paper.
    t, d, w, h = area('poster_glyph', rgb(BONE, .97))
    cx, cy, r = w * .5, h * .4, w * .36
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rgb('#1fa3b0'))
    d.ellipse([cx - r * .8, cy - r * .8, cx + r * .8, cy + r * .8], fill=rgb(NIGHT, 1.2))
    glyph(d, BIG[3], cx - r * .34, cy - r * .5, r * .68, rgb(BONE), .2)
    d.rectangle([w * .1, h * .74, w * .9, h * .77], fill=rgb(PINK))
    line(d, 3, w * .1, h * .8, w * .085, 5, rgb(NIGHT, 1.3), weight=.2, big=True)
    text_rows(d, 5, w * .1, h * .93, w * .8, 1, w * .024, rgb(NIGHT, 2.2))
    put('poster_glyph', t, wear=31, fold=[(0, .5)], stain=.8)
    # Flyer: amber, hazard stripes along the foot.
    t, d, w, h = area('flyer', rgb(AMBER, .97))
    for k in range(-6, 14):
        d.polygon([(k * w * .16, h), (k * w * .16 + w * .08, h), (k * w * .16 + w * .08 + h * .3, h * .7), (k * w * .16 + h * .3, h * .7)], fill=rgb(INK, 1.2))
    d.rectangle([0, 0, w, h * .7], fill=rgb(AMBER, .97))
    line(d, 8, w * .1, h * .08, w * .17, 3, rgb(INK, 1.2), weight=.22, big=True)
    text_rows(d, 2, w * .1, h * .42, w * .8, 3, w * .045, rgb(INK, 1.6))
    put('flyer', t, wear=71)
    # The sign: enamel face, four glyphs, a thin pink keyline. The glyphs and the keyline glow.
    t, d, w, h = area('sign', rgb('#17142e'))
    g, gd, _, _ = area('sign', (0, 0, 0))
    d.rectangle([w * .09, w * .09, w - w * .09, h - w * .09], outline=rgb(PINK, .8), width=2 * S)
    gd.rectangle([w * .09, w * .09, w - w * .09, h - w * .09], outline=rgb(PINK, .34), width=2 * S)
    for k in range(4):
        for dd, fill in ((d, rgb('#ffc874')), (gd, rgb('#ff9e2e'))):
            glyph(dd, BIG[[0, 3, 7, 1][k]], w * .27, h * (.075 + k * .225), w * .46, fill, .2)
    put('sign', t)
    halo = np.asarray(g.filter(ImageFilter.GaussianBlur(S * 1.2)), dtype=float) + .45 * np.asarray(g.filter(ImageFilter.GaussianBlur(S * 7)), dtype=float)
    put('sign', Image.fromarray(np.uint8(np.clip(halo, 0, 255))), to=glow)
    # Equipment panel: a readout, six status lights, two knobs.
    t, d, w, h = area('panel', rgb('#1b1d2b'))
    g, gd, _, _ = area('panel', (0, 0, 0))
    d.rectangle([0, 0, w - 1, h - 1], outline=rgb('#4a4d63'), width=S)
    d.rectangle([w * .04, h * .2, w * .4, h * .8], fill=rgb('#071416'))
    for dd, k in ((d, .9), (gd, .8)):
        line(dd, 15, w * .055, h * .3, h * .26, 7, rgb(CYAN, k))
    for k, c in enumerate([AMBER, AMBER, CYAN, None, None, PINK]):
        box = [w * (.46 + k * .055), h * .36, w * (.46 + k * .055) + w * .034, h * .64]
        d.rectangle(box, fill=rgb(c, .9) if c else rgb('#30323f'))
        if c:
            gd.rectangle(box, fill=rgb(c, .85))
    for cx in (.86, .94):
        d.ellipse([w * cx - h * .22, h * .28, w * cx + h * .22, h * .72], fill=rgb('#b9bcc8'), outline=rgb(INK), width=S)
        d.line([(w * cx, h * .5), (w * cx + h * .12, h * .34)], fill=rgb(INK), width=2 * S)
    put('panel', t)
    put('panel', g.filter(ImageFilter.GaussianBlur(S * .8)), to=glow)
    # Labels for the storage boxes and cases.
    t, d, w, h = area('label_bone', rgb('#d9d2bd'))
    d.rectangle([0, 0, w * .2, h], fill=rgb(PINK, .95)); glyph(d, BIG[4], w * .05, h * .2, w * .1, rgb(BONE), .22)
    line(d, 5, w * .27, h * .14, w * .13, 3, rgb(INK, 1.6), weight=.2, big=True)
    text_rows(d, 6, w * .27, h * .66, w * .68, 2, w * .034, rgb(INK, 2.4), lead=2.2)
    put('label_bone', t, wear=81, stain=.7)
    t, d, w, h = area('label_stencil', rgb('#2a3350'))
    line(d, 9, w * .1, h * .18, w * .16, 3, rgb(AMBER), weight=.2, big=True)
    d.rectangle([w * .1, h * .8, w * .62, h * .87], fill=rgb(AMBER))
    put('label_stencil', t, wear=91, stain=1.0)
    for name, a, b, g0 in [('magazine_a', '#1fa3b0', BONE, 2), ('magazine_b', PINK, NIGHT, 7)]:
        t, d, w, h = area(name, rgb(a))
        d.rectangle([w * .08, h * .5, w * .92, h * .9], fill=rgb(b, 1.2 if b == NIGHT else 1))
        line(d, g0, w * .08, h * .1, w * .09, 4, rgb(BONE), weight=.22, big=True)
        put(name, t, wear=101 + g0, stain=.3)
    t, d, w, h = area('tape', rgb('#cfc8ae'))
    put('tape', t)
    for name, c in [('lamp_cyan', CYAN), ('lamp_amber', AMBER), ('lamp_pink', PINK)]:
        t, d, w, h = area(name, rgb(c)); put(name, t); t, d, w, h = area(name, rgb(c, .8)); put(name, t, to=glow)
    color.resize(SHEET_SIZE, Image.LANCZOS).save(OUT / 'prints-color.jpg', quality=90)
    glow.resize((SHEET_SIZE[0] // 2, SHEET_SIZE[1] // 2), Image.LANCZOS).save(OUT / 'prints-glow.jpg', quality=88)
    (OUT / 'prints-sheet.json').write_text(json.dumps({'size': SHEET_SIZE, 'pictures': SHEET}, indent=1) + '\n')


if __name__ == '__main__':
    rug(); sheet()
    print('Saved the rug, the print sheet and its glow to', OUT)
