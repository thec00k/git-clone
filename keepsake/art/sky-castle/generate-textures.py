"""The two pictures of the Sky Castle room dressing, drawn in code (no third-party artwork):

    python3 art/sky-castle/generate-textures.py

textures/celestial-rug.jpg     the round carpet: a star chart in gold thread on midnight blue
textures/celestial-cloth.jpg   one sheet: the painted ceiling medallion, the tapestry, the banner and a
                               patch of plain pale weave (dressing.py tints it for the drape and the cushions)

Everything is drawn at twice the size and scaled down, so lines are smooth. Needs Pillow and numpy
(the system Python; Blender's own Python has no Pillow). dressing.py loads the results.
"""
import math, os, sys
from pathlib import Path
sys.path = [p for p in sys.path if os.path.abspath(p) != os.path.dirname(os.path.abspath(__file__))]  # inspect.py here shadows the standard module
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).with_name('textures')
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(1223)
S = 2  # supersampling
NIGHT, DEEP, ROYAL = (22, 31, 74), (14, 20, 52), (36, 54, 120)
GOLD, PALE, BRONZE = (212, 170, 86), (240, 219, 160), (150, 112, 48)
PEARL = (236, 240, 247)
TAU = math.tau


class Art:
    """A drawing surface in units of final pixels."""

    def __init__(self, w, h, fill=NIGHT):
        self.w, self.h = w, h
        self.im = Image.new('RGB', (w * S, h * S), fill)
        self.d = ImageDraw.Draw(self.im)

    def line(self, pts, width=1.5, fill=GOLD, closed=False):
        pts = [(x * S, y * S) for x, y in pts]
        if closed:
            pts.append(pts[0])
        self.d.line(pts, fill=fill, width=max(1, round(width * S)), joint='curve')

    def disc(self, x, y, r, fill=GOLD):
        self.d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=fill)

    def ring(self, x, y, r, width=1.5, fill=GOLD):
        w = max(1, round(width * S))
        self.d.ellipse([(x - r) * S - w / 2, (y - r) * S - w / 2, (x + r) * S + w / 2, (y + r) * S + w / 2], outline=fill, width=w)

    def poly(self, pts, fill=GOLD):
        self.d.polygon([(x * S, y * S) for x, y in pts], fill=fill)

    def ellipse(self, x, y, a, b, turn, width=1.2, fill=GOLD, dash=None):
        """Outline of a turned ellipse; `dash` = (on, off) in steps of 1/240 turn."""
        pts = [(x + a * math.cos(t) * math.cos(turn) - b * math.sin(t) * math.sin(turn), y + a * math.cos(t) * math.sin(turn) + b * math.sin(t) * math.cos(turn)) for t in [k * TAU / 240 for k in range(241)]]
        if not dash:
            return self.line(pts, width, fill)
        for k in range(0, 240, dash[0] + dash[1]):
            self.line(pts[k:k + dash[0] + 1], width, fill)

    def star(self, x, y, r, points=4, waist=.22, turn=0, fill=GOLD):
        """A sparkle: long thin points with a narrow waist."""
        pts = []
        for k in range(points * 2):
            rr = r if k % 2 == 0 else r * waist
            a = turn + k * math.pi / points - math.pi / 2
            pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
        self.poly(pts, fill)

    def sun(self, x, y, r, rays=16, reach=2.5, fill=GOLD, turn=0, ground=NIGHT):
        """A disc ringed by alternating long and short tapered rays, with a fine halo line."""
        for k in range(rays * 2):
            a = turn + k * math.pi / rays
            long = k % 2 == 0
            r0, r1 = r * 1.16, r * (reach if long else 1 + (reach - 1) * .52)
            half = (.5 if long else .3) * math.pi / rays
            self.poly([(x + r0 * math.cos(a - half), y + r0 * math.sin(a - half)), (x + r1 * math.cos(a), y + r1 * math.sin(a)), (x + r0 * math.cos(a + half), y + r0 * math.sin(a + half))], fill)
        self.disc(x, y, r, fill)
        self.ring(x, y, r * .78, max(1, r * .035), ground)
        self.ring(x, y, r * .5, max(1, r * .03), ground)

    def crescent(self, x, y, r, bite=.78, toward=0, fill=PEARL, ground=NIGHT):
        """A moon with a round bite taken from the side facing `toward`."""
        self.disc(x, y, r, fill)
        self.disc(x + r * (1 - bite) * 1.55 * math.cos(toward), y + r * (1 - bite) * 1.55 * math.sin(toward), r * bite * 1.08, ground)

    def phase(self, x, y, r, f, fill=PEARL, ground=NIGHT):
        """Moon phase f in 0..1 (0 new, .5 full), lit limb first on the right."""
        self.disc(x, y, r, ground)
        self.ring(x, y, r, 1.2, GOLD)
        lit = (1 - math.cos(f * TAU)) / 2
        if lit < .02:
            return
        right = f <= .5
        pts = [(x + (1 if right else -1) * r * .9 * math.cos(t), y + r * .9 * math.sin(t)) for t in [-math.pi / 2 + k * math.pi / 40 for k in range(41)]]
        k = 1 - 2 * lit  # the terminator's half-width, negative once past half
        pts += [(x + (1 if right else -1) * k * r * .9 * math.cos(t), y + r * .9 * math.sin(t)) for t in [math.pi / 2 - j * math.pi / 40 for j in range(41)]]
        self.poly(pts, fill)

    def ticks(self, x, y, r0, r1, n, width=1.2, fill=GOLD, every=5, extra=.45):
        for k in range(n):
            a = k * TAU / n
            rr = r0 - (r1 - r0) * extra if k % every == 0 else r0
            self.line([(x + rr * math.cos(a), y + rr * math.sin(a)), (x + r1 * math.cos(a), y + r1 * math.sin(a))], width, fill)

    def constellation(self, pts, links, size=3.2, fill=GOLD, line=PALE):
        for a, b in links:
            self.line([pts[a], pts[b]], .9, line)
        for i, (px, py) in enumerate(pts):
            self.star(px, py, size * (1.7 if i == 0 else 1 + .35 * ((i * 7) % 3)), 4, .26, fill=fill)

    def scatter(self, n, inside, lo=1.2, hi=3.0, fill=PALE):
        """Small stars at random where `inside(x, y)` allows; mostly dots, a few sparkles."""
        k = 0
        while k < n:
            x, y = rng.uniform(0, self.w), rng.uniform(0, self.h)
            if not inside(x, y):
                continue
            r = rng.uniform(lo, hi)
            if rng.random() < .3:
                self.star(x, y, r * 2.2, 4, .2, fill=fill)
            else:
                self.disc(x, y, r * .55, fill)
            k += 1

    def result(self, weave=.05, grain=.035, soften=.5):
        """Scaled down, with the faint cross-grain of woven or painted cloth."""
        im = self.im.resize((self.w, self.h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(soften))
        a = np.asarray(im, dtype=np.float32)
        y, x = np.mgrid[:self.h, :self.w]
        thread = 1 + weave * (np.cos(x * math.pi) * .5 + np.cos(y * math.pi) * .5) + weave * .6 * np.sin(y * TAU / 3.1) * np.sin(x * TAU / 2.9)
        cloud = np.asarray(Image.fromarray(np.uint8(rng.uniform(0, 255, (self.h // 24 + 2, self.w // 24 + 2)))).resize((self.w, self.h), Image.BICUBIC), dtype=np.float32) / 255 - .5
        a *= (thread * (1 + grain * 2 * cloud) * (1 + grain * rng.normal(0, 1, (self.h, self.w))))[..., None]
        return Image.fromarray(np.uint8(np.clip(a, 0, 255)))


def glow(art, x, y, r, colour=ROYAL, power=1.6):
    """Lighten the ground toward (x, y): a soft radial wash drawn before any line work."""
    a = np.asarray(art.im, dtype=np.float32)
    yy, xx = np.mgrid[:art.h * S, :art.w * S]
    t = np.clip(1 - np.hypot(xx - x * S, yy - y * S) / (r * S), 0, 1) ** power
    a += (np.array(colour, dtype=np.float32) - a) * t[..., None]
    art.im = Image.fromarray(np.uint8(np.clip(a, 0, 255)))
    art.d = ImageDraw.Draw(art.im)


# --- The carpet: 2.7 m across in the room, a chart of the heavens ---------------------------------------------
def rug(n=1536):
    a = Art(n, n, DEEP)
    c = R = n / 2
    a.disc(c, c, R * .995, NIGHT)
    glow(a, c - R * .10, c + R * .06, R * .74, ROYAL, 1.5)
    # Binding and the outer rings.
    a.ring(c, c, R * .975, R * .034, GOLD)
    for k in range(180):  # stitches across the binding
        t = k * TAU / 180
        a.line([(c + R * .96 * math.cos(t), c + R * .96 * math.sin(t)), (c + R * .992 * math.cos(t + .012), c + R * .992 * math.sin(t + .012))], 1.1, BRONZE)
    a.ring(c, c, R * .925, 2.2)
    a.ring(c, c, R * .905, 1.2, PALE)
    # The moon's month around the border, with a small star between each pair.
    for k in range(16):
        t = -math.pi / 2 + k * TAU / 16
        a.phase(c + R * .835 * math.cos(t), c + R * .835 * math.sin(t), R * .047, k / 16)
        t += TAU / 32
        a.star(c + R * .835 * math.cos(t), c + R * .835 * math.sin(t), R * (.03 if k % 2 else .02), 4, .2, turn=t, fill=GOLD)
    a.ring(c, c, R * .765, 2.2)
    a.ticks(c, c, R * .735, R * .765, 144, 1.2, GOLD, every=6)
    a.ring(c, c, R * .70, 1.2, PALE)
    # The sun, off centre, with three turned orbits and their wanderers.
    sx, sy = c - R * .10, c + R * .06
    for aa, bb, turn, dash in [(.30, .22, .5, None), (.44, .33, -.35, (3, 3)), (.575, .50, 1.1, None)]:
        a.ellipse(sx + R * .03, sy - R * .02, R * aa, R * bb, turn, 1.3, GOLD if dash is None else PALE, dash)
    a.sun(sx, sy, R * .088, 16, 2.35, GOLD, .1, NIGHT)
    for aa, bb, turn, t, r, fill in [(.30, .22, .5, 2.2, .017, PALE), (.44, .33, -.35, 5.1, .026, GOLD), (.575, .50, 1.1, .7, .021, PEARL), (.575, .50, 1.1, 3.6, .013, GOLD)]:
        px = sx + R * .03 + R * (aa * math.cos(t) * math.cos(turn) - bb * math.sin(t) * math.sin(turn))
        py = sy - R * .02 + R * (aa * math.cos(t) * math.sin(turn) + bb * math.sin(t) * math.cos(turn))
        a.disc(px, py, R * r * 1.7, NIGHT); a.ring(px, py, R * r * 1.7, 1, PALE); a.disc(px, py, R * r, fill)
    a.crescent(c + R * .40, c - R * .34, R * .085, .8, -.6, PEARL, NIGHT)
    # Constellations and loose stars in the open ground.
    for ox, oy, turn, pts, links in [
        (-.42, -.38, .3, [(0, 0), (.09, -.04), (.17, .01), (.22, .09), (.13, .13), (.05, .10)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 0)]),
        (.18, .46, -.2, [(0, 0), (.08, .03), (.15, -.01), (.21, .04), (.29, .02)], [(0, 1), (1, 2), (2, 3), (3, 4)]),
        (-.50, .30, 1.1, [(0, 0), (.07, -.05), (.07, .06), (.15, .0), (.23, -.03)], [(0, 1), (0, 2), (1, 3), (2, 3), (3, 4)]),
        (.42, .12, .9, [(0, 0), (.06, .07), (.13, .05), (.10, -.05)], [(0, 1), (1, 2), (2, 3), (3, 0)]),
    ]:
        p = [(c + R * (ox + x * math.cos(turn) - y * math.sin(turn)), c + R * (oy + x * math.sin(turn) + y * math.cos(turn))) for x, y in pts]
        a.constellation(p, links, R * .0085)
    a.scatter(150, lambda x, y: math.hypot(x - c, y - c) < R * .68 and math.hypot(x - sx, y - sy) > R * .24, 1.4, 3.2)
    a.result(.06, .04, .6).save(OUT / 'celestial-rug.jpg', quality=88)


# --- The sheet: ceiling medallion (1024 square), tapestry (800 x 984), banner (224 x 736) ----------
def medallion(n=1024):
    a = Art(n, n, DEEP)
    c = R = n / 2
    glow(a, c, c, R * .95, NIGHT, .9)
    glow(a, c + R * .1, c - R * .05, R * .55, ROYAL, 2.2)
    # A band of faint star dust across the sky.
    for k in range(900):
        t = rng.uniform(-1, 1)
        x = c + R * (.92 * t) + rng.normal(0, R * .07)
        y = c + R * (.35 * t + .18 * math.sin(t * 2.4)) + rng.normal(0, R * .07)
        if math.hypot(x - c, y - c) < R * .88:
            a.disc(x, y, rng.uniform(.5, 1.3), (96, 118, 176))
    a.ring(c, c, R * .972, R * .03, GOLD)
    a.ring(c, c, R * .93, 1.6)
    a.ticks(c, c, R * .90, R * .93, 180, 1.1, GOLD, every=5, extra=.6)
    a.ring(c, c, R * .62, 1.1, BRONZE)
    a.ellipse(c + R * .12, c - R * .05, R * .66, R * .66, 0, 1.1, PALE, (4, 3))  # the sun's path
    for k in range(12):
        t = k * TAU / 12 + .13
        a.line([(c + R * .36 * math.cos(t), c + R * .36 * math.sin(t)), (c + R * .90 * math.cos(t), c + R * .90 * math.sin(t))], .9, BRONZE)
    # The compass sun around the lamp.
    a.ring(c, c, R * .335, 1.6)
    for k in range(32):
        t = k * TAU / 32
        r1 = R * (.30 if k % 4 == 0 else .25 if k % 2 == 0 else .2)
        half = .05 if k % 4 == 0 else .035
        a.poly([(c + R * .1 * math.cos(t - half * 2), c + R * .1 * math.sin(t - half * 2)), (c + r1 * math.cos(t), c + r1 * math.sin(t)), (c + R * .1 * math.cos(t + half * 2), c + R * .1 * math.sin(t + half * 2))], GOLD if k % 2 == 0 else BRONZE)
    a.disc(c, c, R * .105, GOLD); a.ring(c, c, R * .08, 1.4, NIGHT)
    for ox, oy, turn, scale, pts, links in [
        (.50, -.52, .2, 1.0, [(0, 0), (.10, .03), (.19, -.02), (.25, .06), (.21, .15), (.11, .13)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 1)]),
        (-.66, -.36, -.5, 1.0, [(0, 0), (.08, .05), (.17, .04), (.25, .09), (.33, .07), (.17, -.07)], [(0, 1), (1, 2), (2, 3), (3, 4), (2, 5)]),
        (-.58, .40, .9, 1.0, [(0, 0), (.09, -.03), (.16, .04), (.09, .11), (.0, .12)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 0)]),
        (.38, .50, 2.3, 1.0, [(0, 0), (.07, .06), (.15, .05), (.22, .11), (.29, .09), (.36, .14)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5)]),
        (.02, -.70, 0, 1.0, [(0, 0), (.08, .06), (.16, .0), (.08, -.07)], [(0, 1), (1, 2), (2, 3), (3, 0)]),
        (.62, .05, 1.2, 1.0, [(0, 0), (.07, .02), (.13, .09), (.20, .08)], [(0, 1), (1, 2), (2, 3)]),
        (-.22, .64, .1, 1.0, [(0, 0), (.09, .03), (.18, .0), (.27, .04)], [(0, 1), (1, 2), (2, 3)]),
    ]:
        p = [(c + R * (ox + scale * (x * math.cos(turn) - y * math.sin(turn))), c + R * (oy + scale * (x * math.sin(turn) + y * math.cos(turn)))) for x, y in pts]
        a.constellation(p, links, R * .011)
    a.scatter(260, lambda x, y: R * .37 < math.hypot(x - c, y - c) < R * .88, 1.2, 2.8)
    a.crescent(c - R * .30, c - R * .62, R * .06, .8, 2.6, PEARL, NIGHT)
    return a.result(.0, .03, .5)


def border(a, inset, corner):
    """Two gold lines round the cloth and a quarter sun in each corner."""
    w, h = a.w, a.h
    a.line([(inset, inset), (w - inset, inset), (w - inset, h - inset), (inset, h - inset)], 3, GOLD, closed=True)
    i2 = inset + 9
    a.line([(i2, i2), (w - i2, i2), (w - i2, h - i2), (i2, h - i2)], 1.2, PALE, closed=True)
    for cx, cy, t0 in [(i2, i2, 0), (w - i2, i2, math.pi / 2), (w - i2, h - i2, math.pi), (i2, h - i2, -math.pi / 2)]:
        for k in range(7):
            t = t0 + k * math.pi / 12
            r1 = corner * (1 if k % 2 == 0 else .68)
            a.poly([(cx + corner * .34 * math.cos(t - .08), cy + corner * .34 * math.sin(t - .08)), (cx + r1 * math.cos(t), cy + r1 * math.sin(t)), (cx + corner * .34 * math.cos(t + .08), cy + corner * .34 * math.sin(t + .08))], GOLD)
        a.d.pieslice([(cx - corner * .3) * S, (cy - corner * .3) * S, (cx + corner * .3) * S, (cy + corner * .3) * S], math.degrees(t0), math.degrees(t0) + 90, fill=GOLD)


def tapestry(w=800, h=984):
    """The castle's spires under the sun held by the moon."""
    a = Art(w, h, NIGHT)
    cx, cy = w * .47, h * .37
    glow(a, cx, cy, w * .62, ROYAL, 1.7)
    glow(a, w * .5, h * 1.02, w * .7, (58, 70, 132), 2.4)  # mist rising behind the spires
    # Spires: a few tall, narrow, unequal points with a fine second line, tallest left of centre.
    base = h * .915
    for x, top, half, fill in [(.24, .66, .028, BRONZE), (.335, .56, .034, GOLD), (.415, .47, .042, PALE), (.50, .60, .034, GOLD), (.585, .53, .04, PALE), (.675, .68, .03, GOLD), (.755, .74, .024, BRONZE), (.455, .70, .022, BRONZE), (.63, .76, .02, BRONZE)]:
        px, py = w * x, h * top
        a.poly([(px - w * half, base), (px, py), (px + w * half, base)], tuple(int(v * .42 + n * .58) for v, n in zip(fill, NIGHT)))
        a.line([(px - w * half, base), (px, py), (px + w * half, base)], 1.6, fill)
        a.line([(px, py + h * .03), (px, base)], .9, fill)
        a.star(px, py - h * .012, w * .012, 4, .22, fill=PALE)
    # Banks of cloud: long shallow arcs, engraved rather than puffed.
    for k, (y0, amp, shift) in enumerate([(.905, .012, 0), (.925, .016, 1.3), (.945, .012, 2.2)]):
        pts = [(x, h * y0 - h * amp * abs(math.sin(x / w * 7.5 + shift)) ** .7) for x in np.linspace(w * .09, w * .91, 160)]
        a.poly(pts + [(w * .91, h * .955), (w * .09, h * .955)], NIGHT)
        a.line(pts, 1.5 if k == 0 else 1.1, PALE if k == 0 else GOLD)
    # The sun in the moon's arms, ringed by two orbits.
    a.ellipse(cx, cy, w * .40, w * .40, 0, 1.2, PALE, (3, 3))
    a.ring(cx, cy, w * .325, 1.4, GOLD)
    a.ticks(cx, cy, w * .325, w * .345, 72, 1.1, GOLD, every=6, extra=-.9)
    a.crescent(cx - w * .02, cy + w * .015, w * .245, .80, -.55, PEARL, (28, 40, 92))
    a.sun(cx + w * .035, cy - w * .028, w * .088, 12, 2.05, GOLD, .26, (28, 40, 92))
    for t, r, fill in [(2.5, .016, PALE), (4.0, .011, GOLD), (5.6, .02, GOLD), (.9, .012, PEARL)]:
        px, py = cx + w * .40 * math.cos(t), cy + w * .40 * math.sin(t)
        a.disc(px, py, w * r * 1.8, NIGHT); a.ring(px, py, w * r * 1.8, 1, PALE); a.disc(px, py, w * r, fill)
    a.scatter(70, lambda x, y: 60 < x < w - 60 and 60 < y < h * .62 and abs(math.hypot(x - cx, y - cy) - w * .2) > w * .17, 1.2, 3.0)
    for px, py, r in [(.16, .12, .03), (.84, .17, .022), (.80, .50, .018), (.14, .52, .02)]:
        a.star(w * px, h * py, w * r, 4, .18, fill=GOLD)
    border(a, 22, 58)
    return a.result(.07, .04, .55)


def banner(w=224, h=736):
    """Tall and narrow: a sun above the moon's phases, coming down to a single star."""
    a = Art(w, h, NIGHT)
    glow(a, w / 2, h * .2, w * 1.1, ROYAL, 1.6)
    a.line([(12, 12), (w - 12, 12), (w - 12, h - 12), (12, h - 12)], 3, GOLD, closed=True)
    a.line([(20, 20), (w - 20, 20), (w - 20, h - 20), (20, h - 20)], 1.1, PALE, closed=True)
    a.sun(w / 2, h * .17, w * .15, 12, 2.2, GOLD, 0, NIGHT)
    a.line([(w / 2, h * .32), (w / 2, h * .80)], 1, BRONZE)
    for k, f in enumerate([.12, .25, .5, .75, .88]):
        y = h * (.36 + .095 * k)
        a.phase(w / 2, y, w * (.085 + .03 * (2 - abs(k - 2)) / 2), f)
    a.star(w / 2, h * .84, w * .11, 4, .2, fill=GOLD)
    for px, py, r in [(.24, .31, .035), (.78, .40, .028), (.22, .60, .03), (.80, .68, .035), (.3, .9, .02), (.7, .93, .02)]:
        a.star(w * px, h * py, w * r, 4, .2, fill=PALE)
    return a.result(.07, .04, .5)


rug()
sheet = Image.new('RGB', (2048, 1024), DEEP)
sheet.paste(medallion(), (0, 0))
sheet.paste(tapestry(), (1024, 0))
sheet.paste(banner(), (1824, 0))
sheet.paste(Art(224, 288, (238, 238, 238)).result(.1, .05, .3), (1824, 736))
sheet.save(OUT / 'celestial-cloth.jpg', quality=88)
print('Saved', sorted(p.name for p in OUT.iterdir()))
