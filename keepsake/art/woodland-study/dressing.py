"""Room dressing for the Woodland cabin (owner, 2026-12-23: "it feels like an empty box").
A few large moves that break up the honey wood (a woven rug, wool curtains, things on every wall),
then a small number of hero details. Runs after wall-mounts-and-rug.py. All coordinates are Three.js
metres (x, y up, z); everything is static and nothing here is interactive.

Four roots, so the runtime (WoodlandKeepsakes.tsx) can make room for other things:
  Dressing            always shown
  Dressing_Mantel     hidden on holidays (the holiday props stand on the mantel)
  Dressing_Woodpile   hidden at Christmas and Halloween (the tree and the big pumpkin take the corner)
  Dressing_Coats      hidden while a poster hangs beside the door
Parts are joined into one mesh per root and material to keep the draw count low.
"""
import bpy, bmesh, math, random
from pathlib import Path
from mathutils import Vector, Matrix

random.seed(1223)
TEX = Path(__file__).with_name('textures')
M = bpy.data.materials


def xyz(p):
    return (p[0], -p[2], p[1])


def lin(h):
    """'#rrggbb' swatch -> linear colour for the 'Tone' attribute."""
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


# --- Materials: the room's own families, plus five for the dressing -----------------------------
def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def toned(name, rough, tile=None):
    """Colour comes from each part's 'Tone' attribute (COLOR_0 in the GLB), so one material serves many things."""
    m = M.new('Woodland_Dressing_' + name); m.use_nodes = True
    n = m.node_tree.nodes; l = m.node_tree.links; p = principled(m)
    p.inputs['Roughness'].default_value = rough
    tone = n.new('ShaderNodeVertexColor'); tone.layer_name = 'Tone'
    if not tile:
        l.new(tone.outputs['Color'], p.inputs['Base Color'])
        return m
    tex = n.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(TEX / (tile + '-color.png')), check_existing=True); tex.image.pack()
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
    l.new(tex.outputs['Color'], mix.inputs['A']); l.new(tone.outputs['Color'], mix.inputs['B']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    bump = n.new('ShaderNodeTexImage'); bump.image = bpy.data.images.load(str(TEX / (tile + '-normal.png')), check_existing=True)
    bump.image.colorspace_settings.name = 'Non-Color'; bump.image.pack()
    nm = n.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = .4
    l.new(bump.outputs['Color'], nm.inputs['Color']); l.new(nm.outputs['Normal'], p.inputs['Normal'])
    return m


def pictured(name, image, rough):
    m = M.new('Woodland_Dressing_' + name); m.use_nodes = True; p = principled(m)
    p.inputs['Roughness'].default_value = rough
    tex = m.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(TEX / image)); tex.image.pack()
    m.node_tree.links.new(tex.outputs['Color'], p.inputs['Base Color'])
    return m


MAT = {
    'wool': toned('Wool', .96, 'linen'),          # curtains, coat, canvas, wicker, book cloth
    'glaze': toned('Glaze', .5),                  # stoneware, wax, enamel, painted bands
    'leaf': toned('Leaf', .82),                   # fern, dried herbs, rawhide
    'rug': pictured('Rug', 'rug-color.png', .97),
    'prints': pictured('Prints', 'prints-color.png', .9),
    'logs': M['Woodland_Cabin_Logs'], 'joinery': M['Woodland_Walnut_Joinery'], 'oak': M['Woodland_Oiled_Oak'],
    'iron': M['Woodland_Warm_Iron'], 'brass': M['Woodland_Aged_Brass'], 'paper': M['Woodland_Ivory_Paper'],
}
WHITE = (1, 1, 1)
TONED = ('wool', 'glaze', 'leaf', 'logs')
PLAIN = ('glaze', 'leaf', 'iron', 'brass')
parts = {}


# --- Geometry helpers. Every helper returns a bmesh in web coordinates. --------------------------
def part(root, mat, bm, tone=WHITE, uv=None, tile=None, angle=75):
    """File a finished bmesh under (root, material). `tone` and `uv` are constants or functions of the vertex position.
    Edges under `angle` shade smooth: six-sided rods and chamfers read as round, and their vertices are shared."""
    if tile is None:
        tile = (.24, .24) if mat in ('wool', 'paper') else (1.15, .65)
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]; hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    uvl = bm.loops.layers.uv.get('MaterialUV')
    if mat in PLAIN:  # no texture, so no UVs: neighbouring faces then share their vertices
        if uvl:
            bm.loops.layers.uv.remove(uvl)
        uv = 'keep'
    elif not uvl:
        uvl = bm.loops.layers.uv.new('MaterialUV')
    col = bm.loops.layers.float_color.new('Tone') if mat in TONED else None
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
        d = max(range(3), key=lambda i: abs(f.normal[i]))
        a, b = sorted([i for i in range(3) if i != d], key=lambda i: hi[i] - lo[i], reverse=True)
        for loop in f.loops:
            co = loop.vert.co
            if uv == 'keep':
                pass
            elif uv:
                loop[uvl].uv = uv(co)
            else:  # box projection, grain along the part's longer side
                loop[uvl].uv = (co[a] / tile[0], co[b] / tile[1])
            if col:
                loop[col] = (*(tone(co) if callable(tone) else tone), 1)
    for v in bm.verts:
        v.co = xyz(v.co)
    me = bpy.data.meshes.new('Dressing'); bm.to_mesh(me); bm.free()
    me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new('Dressing', me); bpy.context.collection.objects.link(o)
    me.materials.append(MAT[mat])
    parts.setdefault((root, mat), []).append(o)


def box(c, s, r=0, roty=0, seg=1, rotz=0, rotx=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    turn(bm, roty, rotz, rotx); bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def turn(bm, roty=0, rotz=0, rotx=0, about=(0, 0, 0)):
    rot = Matrix.Rotation(roty, 3, 'Y') @ Matrix.Rotation(rotz, 3, 'Z') @ Matrix.Rotation(rotx, 3, 'X')
    bmesh.ops.rotate(bm, cent=about, matrix=rot, verts=bm.verts)
    return bm


def move(bm, d):
    bmesh.ops.translate(bm, vec=d, verts=bm.verts)
    return bm


def lathe(profile, c=(0, 0, 0), seg=24, squash=1):
    """Turned shape about the y axis from (radius, height) pairs, bottom to top. A zero radius closes an end."""
    bm = bmesh.new(); rings = []
    for r, y in profile:
        if r <= 0:
            rings.append([bm.verts.new((c[0], c[1] + y, c[2]))])
        else:
            rings.append([bm.verts.new((c[0] + r * math.cos(k * math.tau / seg), c[1] + y, c[2] + squash * r * math.sin(k * math.tau / seg))) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            q = [a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]]
            q = [v for i, v in enumerate(q) if v not in q[:i]]
            if len(q) >= 3:
                bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def spline(pts, n=8):
    """Catmull-Rom through the points, n samples per span."""
    p = [Vector(pts[0])] + [Vector(q) for q in pts] + [Vector(pts[-1])]; out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            out.append(.5 * ((2 * p[i]) + (-p[i - 1] + p[i + 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (-p[i - 1] + 3 * p[i] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return out + [p[-2]]


def sweep(pts, r, seg=8, closed=False, flat=1.0, up=(0, 1, 0)):
    """Round (or flattened) rod along a path. `r` is a radius or one radius per point."""
    pts = [Vector(p) for p in pts]; n = len(pts); bm = bmesh.new(); rings = []
    side = None
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n if closed else min(i + 1, n - 1)] - pts[(i - 1) % n if closed else max(i - 1, 0)]).normalized()
        if side is None:
            side = t.cross(Vector(up))
            if side.length < 1e-4:
                side = t.cross(Vector((1, 0, 0)))
        side = (side - t * side.dot(t)).normalized(); other = t.cross(side)
        rr = r[i] if isinstance(r, (list, tuple)) else r
        rings.append([bm.verts.new(p + (side * math.cos(k * math.tau / seg) + other * flat * math.sin(k * math.tau / seg)) * rr) for k in range(seg)])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if not closed:
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def grid(nu, nv, fn):
    """Open surface fn(u, v) -> point, with u, v in 0..1 stored as UVs."""
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('MaterialUV')
    v = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            f = bm.faces.new((v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]))
            for loop, (a, b) in zip(f.loops, [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]):
                loop[uvl].uv = (a / nu, b / nv)
    return bm


def ball(c, r, squash=(1, 1, 1), sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=squash, verts=bm.verts); bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def sheet(px, py, w, h):
    """UV rectangle of a picture on the print sheet (pixels of 1024, y down), as four corners: bl, br, tr, tl."""
    u0, u1, v0, v1 = px / 1024, (px + w) / 1024, 1 - (py + h) / 1024, 1 - py / 1024
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def quad(corners, uvs):
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('MaterialUV')
    f = bm.faces.new([bm.verts.new(c) for c in corners])
    for loop, uv in zip(f.loops, uvs):
        loop[uvl].uv = uv
    return bm


# --- 1. Woven rug: anchors the desk, the chair and the middle of the room ------------------------
# 2.7 x 2.1 m under the chair; the beanbag sits on one corner. In winter the hide rug lies over its hearth end.
RUG = (-1.25, 1.45, -1.19, .91)  # x0, x1, z0, z1
def rug_point(u, v):
    x = RUG[0] + (RUG[1] - RUG[0]) * u; z = RUG[2] + (RUG[3] - RUG[2]) * v
    rim = min(u, 1 - u, v, 1 - v)
    return (x, .011 * min(1, rim / .012) ** .5 + .0012 * math.sin(x * 9.1 + z * 3.3) * math.sin(z * 7.7), z)
part('Dressing', 'rug', grid(16, 12, rug_point), uv='keep')
# Knotted warp ends on the two short sides, drawn in the rug's own cream.
bm = bmesh.new(); uvl = bm.loops.layers.uv.new('MaterialUV')
for x0, out in [(RUG[0], -1), (RUG[1], 1)]:
    z = RUG[2] + .012
    while z < RUG[3] - .012:
        length = random.uniform(.05, .068); skew = random.uniform(-.008, .008); w = .0045
        f = bm.faces.new([bm.verts.new(p) for p in [(x0, .004, z - w), (x0, .004, z + w), (x0 + out * length, .0015, z + skew + w * .5), (x0 + out * length, .0015, z + skew - w * .5)]])
        for loop in f.loops:
            loop[uvl].uv = (.5, .0215)  # the cream line near the rug's edge
        z += random.uniform(.013, .017)
part('Dressing', 'rug', bm, uv='keep')

# --- 2. Wool curtains on an iron rod, tied back clear of the glass -------------------------------
# The rod runs above the gable peak so nothing crosses the glass. Each panel gathers over the casing,
# is tied at mid-height and rests on the sill. Opening x -1.08..0.78; casing out to -1.27 and 0.97.
ROD_Y, ROD_Z = 3.745, -1.955
CURTAIN = lin('#587259')
def curtain(outer, top, tie, foot, tie_y, phase):
    """`outer` is the casing-side edge; `top`, `tie`, `foot` are the glass-side edge at the rod, the tie and the sill."""
    y0, y1, folds = 1.150, ROD_Y - .035, 5
    def inner(y):
        if y >= tie_y:
            return tie + (top - tie) * ((y - tie_y) / (y1 - tie_y)) ** 1.7
        return tie + (foot - tie) * (1 - ((y - y0) / (tie_y - y0)) ** 2)
    def point(u, v):
        y = y0 + (y1 - y0) * v; a = outer + (outer - inner(y)) * .04 * math.sin(v * 9); b = inner(y)
        pinch = math.exp(-((y - tie_y) / .10) ** 2)
        depth = .038 * (1 - .5 * pinch) * (1 + .25 * math.sin(v * 5 + phase))
        wave = math.sin(math.tau * folds * u + phase + .7 * math.sin(v * 4.3 + phase))
        return (a + (b - a) * u, y, ROD_Z + .004 + depth * wave + .012 * pinch)
    part('Dressing', 'wool', grid(34, 22, point), tone=lambda co: tuple(c * (.5 + .6 * min(1, max(0, (co[2] - ROD_Z + .034) / .076))) for c in CURTAIN),
         uv=lambda co: (co[0] / .24, co[1] / .24))
    # Rope tie-back to an iron hook on the casing.
    cx = (outer + tie) / 2; hw = abs(tie - outer) / 2 + .012; s = 1 if tie > outer else -1
    loop = [(cx + s * hw * math.cos(k * math.tau / 20), tie_y + .035 * math.cos(k * math.tau / 20) * -1, ROD_Z + .016 + .046 * math.sin(k * math.tau / 20)) for k in range(20)]
    part('Dressing', 'wool', sweep(loop, .0075, 6, closed=True), tone=lin('#a08552'), tile=(.03, .03))
    hook = spline([(outer - s * .012, tie_y + .05, -2.062), (outer - s * .012, tie_y + .05, ROD_Z - .03), (outer - s * .012, tie_y + .03, ROD_Z - .012), (outer - s * .012, tie_y + .045, ROD_Z + .0)], 4)
    part('Dressing', 'iron', sweep(hook, .004, 6))
    # A ring on the rod over each fold.
    for k in range(folds):
        u = (k + .25 - phase / math.tau) / folds % 1; x = outer + (top - outer) * u
        ring = [(x, ROD_Y - .008 + .02 * math.cos(a * math.tau / 8), ROD_Z + .02 * math.sin(a * math.tau / 8)) for a in range(8)]
        part('Dressing', 'iron', sweep(ring, .0028, 4, closed=True, up=(1, 0, 0)))
curtain(-1.265, -.86, -1.10, -.99, 2.06, .4)
curtain(.965, .56, .80, .69, 1.98, 2.1)
part('Dressing', 'iron', sweep([(-1.33, ROD_Y, ROD_Z), (1.03, ROD_Y, ROD_Z)], .011, 10))
for x, s in [(-1.33, -1), (1.03, 1)]:
    part('Dressing', 'iron', ball((x + s * .022, ROD_Y, ROD_Z), .021))
for x in [-1.285, -.15, .985]:
    part('Dressing', 'iron', sweep([(x, ROD_Y, -2.066), (x, ROD_Y, ROD_Z)], .007, 6))
    part('Dressing', 'iron', box((x, ROD_Y, -2.064), (.03, .07, .008), .003))


# --- Shared small things -------------------------------------------------------------------------
def book(root, c, size, roty, cloth):
    """Closed book lying flat: `c` is the centre of its underside, size (width, thickness, depth), spine on -x."""
    w, t, d = size; bms = [box((0, t / 2, 0), (w - .012, t - .007, d - .014), .001), box((-w / 2 + .003, t / 2, 0), (.006, t, d), .0025)]
    bms += [box((0, y, 0), (w, .0035, d), .0015) for y in (.00175, t - .00175)]
    for i, bm in enumerate(bms):
        move(turn(bm, roty), c); part(root, 'paper' if i == 0 else 'wool', bm, tone=WHITE if i == 0 else cloth)


def frame(root, at, w, h, art, heading=0, wood='joinery', bar=.028):
    """Framed print. Built facing +x with its back at x = 0, then turned by `heading` and moved to `at` (its centre on the wall)."""
    def place(bm):
        return move(turn(bm, roty=heading), at)
    for dy, dz, sy, sz in [(h / 2 + bar / 2, 0, bar, w + 2 * bar), (-h / 2 - bar / 2, 0, bar, w + 2 * bar), (0, w / 2 + bar / 2, h, bar), (0, -w / 2 - bar / 2, h, bar)]:
        part(root, wood, place(box((.011, dy, dz), (.022, sy, sz), .004)))
    part(root, 'prints', place(quad([(.008, -h / 2, w / 2), (.008, -h / 2, -w / 2), (.008, h / 2, -w / 2), (.008, h / 2, w / 2)], art)), uv='keep')


def lantern(root, c):
    """Unlit hurricane lantern, 30 cm: iron tank and hood, brass burner, smoked globe, two air tubes and a bail."""
    part(root, 'iron', lathe([(0, 0), (.058, 0), (.064, .006), (.064, .046), (.056, .062), (.03, .07), (.03, .082), (0, .082)], c, 14))
    part(root, 'brass', lathe([(.026, .082), (.034, .086), (.034, .098), (.026, .102)], c, 12))
    part(root, 'glaze', lathe([(.026, .10), (.042, .125), (.052, .16), (.05, .19), (.038, .22), (.03, .236)], c, 14), tone=lin('#6e5a3e'))
    part(root, 'iron', lathe([(.034, .232), (.038, .238), (.038, .25), (.022, .278), (.022, .288), (.044, .29), (.044, .297), (.012, .312), (0, .312)], c, 14))
    for s in (-1, 1):
        tube = spline([(0, .05, s * .058), (0, .075, s * .078), (0, .16, s * .082), (0, .235, s * .074), (0, .27, s * .04), (0, .282, s * .024)], 5)
        part(root, 'iron', move(sweep(tube, .0075, 6), c))
    bail = [(0, .262 + .105 * math.sin(a), .079 * math.cos(a)) for a in [k * math.pi / 14 for k in range(15)]]
    part(root, 'iron', move(turn(sweep(bail, .0025, 5, up=(1, 0, 0)), rotz=.35, about=(0, .262, 0)), c))


def crock(root, c, r, h, body='#b3a78e', band='#39465a', seg=22):
    """Salt-glazed stoneware crock with a cobalt band below the rim."""
    prof = [(0, 0), (r * .86, 0), (r * .9, h * .03), (r, h * .3), (r, h * .655), (r, h * .665), (r, h * .755), (r, h * .765), (r * .92, h * .9), (r * .96, h * .94), (r * .96, h), (r * .8, h), (r * .78, h * .9), (0, h * .88)]
    part(root, 'glaze', lathe(prof, c, seg), tone=lambda co: lin(band) if h * .66 < co[1] - c[1] < h * .76 else tuple(v * (.55 if co[1] - c[1] > h * .87 and math.hypot(co[0] - c[0], co[2] - c[2]) < r * .82 else 1) for v in lin(body)))


def stems(root, c, n, height, spread, colour, heads):
    """Dried stalks standing in a crock, each with a seed head."""
    for k in range(n):
        a = random.uniform(0, math.tau); lean = random.uniform(.15, 1) * spread; hgt = height * random.uniform(.72, 1)
        tip = Vector((c[0] + lean * math.cos(a), c[1] + hgt, c[2] + lean * math.sin(a)))
        mid = Vector(c).lerp(tip, .5) + Vector((0, .02, 0))
        path = spline([c, mid, tip], 3)
        part(root, 'leaf', sweep(path, .0016, 3), tone=colour)
        bm = ball(tip, .007, sub=1); bmesh.ops.scale(bm, vec=(1, heads, 1), verts=bm.verts, space=Matrix.Translation(-tip))
        part(root, 'leaf', bm, tone=tuple(v * .85 for v in colour))


# --- 3a. Left wall, window end: a walnut shelf with a lantern, books and a crock of dried grass ---
WALL_L = -2.448  # crowns of the left wall's logs
part('Dressing', 'joinery', box((WALL_L + .105, 1.585, -1.50), (.21, .034, .92), .006))
for z in (-1.83, -1.17):
    part('Dressing', 'iron', box((WALL_L + .004, 1.47, z), (.008, .2, .022), .002))
    part('Dressing', 'iron', box((WALL_L + .09, 1.564, z), (.18, .008, .022), .002))
    brace = [(WALL_L + .008 + .15 * (1 - math.cos(a)), 1.40 + .16 * math.sin(a), z) for a in [k * math.pi / 2 / 8 for k in range(9)]]
    part('Dressing', 'iron', sweep(brace, .006, 6, flat=.5, up=(0, 0, 1)))
lantern('Dressing', (WALL_L + .10, 1.603, -1.74))
for i, (w, t, d, cloth, roty) in enumerate([(.16, .034, .225, '#7a3b30', .06), (.15, .028, .21, '#3d4a5c', -.1), (.135, .024, .19, '#8b7a52', .22)]):
    book('Dressing', (WALL_L + .12, 1.603 + sum(b[1] for b in [(.16, .034), (.15, .028), (.135, .024)][:i]), -1.38), (w, t, d), roty + math.pi / 2, lin(cloth))
crock('Dressing', (WALL_L + .105, 1.603, -1.13), .058, .13)
stems('Dressing', (WALL_L + .105, 1.70, -1.13), 11, .30, .07, lin('#b89a58'), 2.6)

# --- 3b. Prints: three of different sizes off-centre on the left wall by the hearth, and a wide one
# on the window wall left of the window, below where the optional deer mount hangs (y 1.91 up). The wall
# right of the window is left for the photo clothesline (HungPhotos.tsx).
frame('Dressing', (WALL_L, 1.93, 1.36), .28, .56, sheet(768, 512, 256, 512))
frame('Dressing', (WALL_L, 2.06, 1.80), .2, .32, sheet(0, 512, 320, 512), wood='oak', bar=.02)
frame('Dressing', (WALL_L, 1.68, 1.78), .2, .2, sheet(320, 512, 256, 256), bar=.022)
frame('Dressing', (-1.92, 1.64, -2.07), .48, .36, sheet(512, 0, 512, 384), heading=-math.pi / 2)

# --- 3c. Right wall: a canoe paddle toward the door end, crossed snowshoes below it ---------------
# The grip points at the window; the back-right corner by the window is left clear for the photo clothesline.
WALL_R = 2.448
PX, PY = WALL_R - .036, 2.50
shaft = spline([(PX, PY, -.35), (PX, PY, -.31), (PX, PY, -.26), (PX, PY, -.18), (PX, PY, .67)], 4)
part('Dressing', 'oak', sweep(shaft, [.02 + .018 * math.exp(-((i - 3) / 2.5) ** 2) if i < 9 else .0155 for i in range(len(shaft))], 10, flat=.62, up=(1, 0, 0)))
blade = [(.67, .0155), (.74, .034), (.85, .068), (1.01, .092), (1.19, .096), (1.33, .082), (1.405, .052), (1.43, .014)]
def blade_bm(grow=1.0, span=(0, 1)):
    pts = spline([(PX, PY, z) for z, _ in blade], 5); n = len(pts) - 1
    half = spline([(w, 0, 0) for _, w in blade], 5)
    keep = [i for i in range(n + 1) if span[0] <= i / n <= span[1]]
    return sweep([pts[i] for i in keep], [half[i][0] * grow for i in keep], 12, flat=.2 if grow == 1 else .23, up=(1, 0, 0))
part('Dressing', 'oak', blade_bm())
part('Dressing', 'glaze', blade_bm(1.025, (.18, .27)), tone=lin('#742c26'))
part('Dressing', 'glaze', blade_bm(1.025, (.31, .38)), tone=lin('#27313f'))
for z in (-.03, .63):
    part('Dressing', 'iron', sweep(spline([(WALL_R, PY - .045, z), (WALL_R - .045, PY - .055, z), (WALL_R - .068, PY - .04, z), (WALL_R - .07, PY - .005, z)], 4), .005, 6))

def snowshoe(pivot, angle, out):
    """Ash frame, rawhide lacing. Built upright in (z across, y along), then turned about `pivot` and hung `out` from the wall."""
    side = [(.0, 0), (.014, .10), (.05, .25), (.105, .45), (.135, .63), (.125, .78), (.08, .89), (0, .935)]
    right = spline([(w, y, 0) for w, y in side], 5)
    outline = [(p[0], p[1]) for p in right] + [(-p[0], p[1]) for p in reversed(right[1:-1])]
    def place(bm):
        for v in bm.verts:
            v.co = (WALL_R - out - v.co[2], v.co[1], v.co[0])
        return move(turn(bm, rotx=angle, about=(0, .42, 0)), (0, pivot[0] - .42, pivot[1]))
    def inside(a, b, shrink=.012):
        hit = False
        for (x1, y1), (x2, y2) in zip(outline, outline[1:] + outline[:1]):
            if (y1 > b) != (y2 > b) and a < (x2 - x1) * (b - y1) / (y2 - y1) + x1:
                hit = not hit
        return hit and all(math.hypot(a - x, b - y) > shrink for x, y in outline[::2])
    part('Dressing', 'oak', place(sweep([(a, b, 0) for a, b in outline], .011, 8, closed=True, up=(0, 0, 1))))
    part('Dressing', 'oak', place(sweep([(0, .03, 0), (0, -.09, 0)], .014, 8, up=(0, 0, 1))))
    for y, w in [(.33, .078), (.66, .133)]:
        part('Dressing', 'oak', place(box((0, y, 0), (2 * w, .022, .012), .004)))
    lace = bmesh.new()
    for k, ang in enumerate([0, math.pi / 3, -math.pi / 3]):
        d = Vector((math.cos(ang), math.sin(ang))); nrm = Vector((-d.y, d.x)); off = -.9
        while off < .9:
            start = None; t = -1.0
            while t < 1.0:
                p = Vector((0, .47)) + nrm * off + d * t
                ok = inside(p.x, p.y) and not (abs(p.y - .33) < .014 or abs(p.y - .66) < .014) and math.hypot(p.x / .05, (p.y - .59) / .04) > 1
                if ok and start is None:
                    start = p
                if not ok and start is not None:
                    a, b = start, p - d * .006
                    if (b - a).length > .02:
                        lace.faces.new([lace.verts.new((q.x, q.y, .003 * (k - 1))) for q in (a - nrm * .0022, b - nrm * .0022, b + nrm * .0022, a + nrm * .0022)])
                    start = None
                t += .006
            off += .036 if k else .04
    part('Dressing', 'leaf', place(lace), tone=lin('#b39762'))
    part('Dressing', 'leaf', place(box((0, .52, .006), (.2, .034, .008), .003)), tone=lin('#4f3524'))
snowshoe((1.78, .70), .23, .016)
snowshoe((1.78, .95), -.2, .042)
part('Dressing', 'iron', sweep([(WALL_R, 2.02, .825), (WALL_R - .07, 2.03, .825)], .006, 6))

# On top of the bookshelf (y 1.862): a crock of dried grass, a stack of books and a wicker creel.
TOP = 1.863
crock('Dressing', (2.19, TOP, -.84), .085, .19)
stems('Dressing', (2.19, TOP + .15, -.84), 14, .36, .1, lin('#b89a58'), 3.2)
y = TOP
for w, t, d, cloth, roty in [(.17, .04, .24, '#34493a', .05), (.16, .03, .22, '#742c26', -.12), (.14, .026, .2, '#c9b78f', .3)]:
    book('Dressing', (2.19, y, -.36), (w, t, d), roty + math.pi / 2, lin(cloth)); y += t
WICKER = lin('#a5804a')
def wicker_uv(c):
    return lambda co: ((math.atan2(co[2] - c[2], co[0] - c[0]) * .2 + co[0] * .3) / 1.4, co[1] / 1.4)
creel = (2.19, TOP, .12)
part('Dressing', 'wool', lathe([(0, 0), (.10, 0), (.11, .01), (.125, .15), (.125, .16), (0, .16)], creel, 22, squash=1.45), tone=WICKER, uv=wicker_uv(creel))
part('Dressing', 'wool', lathe([(.128, .158), (.134, .165), (.13, .18), (.06, .192), (0, .194)], creel, 22, squash=1.45), tone=tuple(v * .88 for v in WICKER), uv=wicker_uv(creel))
part('Dressing', 'leaf', box((2.19 - .128, TOP + .13, .12), (.008, .1, .028), .002), tone=lin('#4f3524'))
part('Dressing', 'brass', ball((2.19 - .134, TOP + .1, .12), .008))

# --- 3d. Beside the door: hook rail with a wool coat, scarf and hat, and a canvas pack on the floor.
# RoomPoster.tsx hangs the optional poster on this stretch of wall, so this set yields to it.
WALL_B = 2.064
part('Dressing_Coats', 'joinery', box((1.13, 1.86, WALL_B - .012), (.66, .085, .026), .006))
for x in (.90, 1.05, 1.27, 1.40):
    part('Dressing_Coats', 'iron', sweep(spline([(x, 1.865, WALL_B - .024), (x, 1.84, 1.985), (x, 1.822, 1.955), (x, 1.836, 1.93), (x, 1.868, 1.924)], 4), .0055, 6))
    part('Dressing_Coats', 'iron', ball((x, 1.872, 1.923), .0095))
    part('Dressing_Coats', 'iron', box((x, 1.86, WALL_B - .027), (.026, .06, .005), .002))
COAT, CX = lin('#34435a'), 1.27
levels = [(1.83, .03, .028), (1.79, .075, .045), (1.74, .15, .058), (1.67, .2, .066), (1.58, .215, .068), (1.25, .212, .064), (.84, .238, .075)]
def coat_point(u, v):
    y = 1.83 - (1.83 - .84) * v ** 1.25
    i = max(k for k in range(len(levels) - 1) if levels[k][0] >= y); (y0, a0, b0), (y1, a1, b1) = levels[i], levels[i + 1]
    t = (y0 - y) / (y0 - y1); t = t * t * (3 - 2 * t); a = a0 + (a1 - a0) * t; b = b0 + (b1 - b0) * t
    th = u * math.tau; c, s = math.cos(th), math.sin(th)
    fold = 1 + (.035 + .06 * v) * v * math.sin(7 * th + 2 * v + 1) * (.4 + .6 * abs(s))
    sx = math.copysign(abs(c) ** .75, c); sz = math.copysign(abs(s) ** .75, s)
    return (CX + a * sx * fold, y, WALL_B - .006 - b + b * sz * fold - (.012 * v if s < -.9 else 0))
part('Dressing_Coats', 'wool', grid(32, 18, coat_point), tone=lambda co: tuple(c * (.8 + .2 * min(1, (WALL_B - co[2]) / .12)) for c in COAT), uv=lambda co: (co[0] / .24, co[1] / .24))
for s in (-1, 1):
    arm = spline([(CX + s * .175, 1.69, 2.0), (CX + s * .215, 1.56, 1.975), (CX + s * .235, 1.32, 1.965), (CX + s * .228, 1.06, 1.975)], 4)
    part('Dressing_Coats', 'wool', sweep(arm, [.05 + .008 * math.sin(i * .6) for i in range(len(arm) - 1)] + [.047], 10, flat=.62, up=(0, 0, 1)), tone=tuple(c * .92 for c in COAT), uv=lambda co: (co[0] / .24, co[1] / .24))
    part('Dressing_Coats', 'wool', sweep([(CX + s * .228, 1.075, 1.975), (CX + s * .227, 1.03, 1.976)], .052, 10, flat=.64, up=(0, 0, 1)), tone=tuple(c * .8 for c in COAT))
collar = [(CX + .098 * math.cos(k * math.tau / 18), 1.775 - .028 * math.sin(k * math.tau / 18) * -1, WALL_B - .058 + .05 * math.sin(k * math.tau / 18)) for k in range(18)]
part('Dressing_Coats', 'wool', sweep(collar, .024, 8, closed=True, flat=.55), tone=tuple(c * .9 for c in COAT), uv=lambda co: (co[0] / .24, co[1] / .24))
for y in (1.52, 1.34, 1.16):
    part('Dressing_Coats', 'brass', ball((CX + .022, y, WALL_B - .137 - .004 * (1.6 - y)), .011, (1, 1, .45)))
# Plaid scarf looped under the collar, two tails of different lengths down the front.
for s, drop, ph in [(-1, .52, 0), (1, .66, 1.7)]:
    def tail(u, v, s=s, drop=drop, ph=ph):
        y = 1.775 - drop * v; x = CX + s * (.045 + .028 * v + .012 * math.sin(v * 5 + ph)) + (u - .5) * .105
        bulge = .012 * math.sin(u * math.pi) + .006 * math.sin(v * 9 + ph + u * 4)
        return (x, y, WALL_B - .132 - .018 * v ** .5 - bulge)
    bm = grid(6, 14, tail); uvl = bm.loops.layers.uv['MaterialUV']
    for f in bm.faces:
        for loop in f.loops:
            loop[uvl].uv = (.02 + loop[uvl].uv.x * .1, .98 - loop[uvl].uv.y * drop / .2 * .125)
    part('Dressing_Coats', 'prints', bm, uv='keep')
# Felt hat on the first hook, crown to the room.
hat = lathe([(.15, 0), (.155, .004), (.148, .012), (.085, .02), (.074, .05), (.066, .1), (.045, .118), (0, .112)], (0, 0, 0), 26, squash=.9)
for v in hat.verts:
    v.co = (.90 + v.co[0], 1.80 + v.co[2] - .06 * v.co[1], 1.985 - v.co[1] - .1 * v.co[2])
part('Dressing_Coats', 'wool', hat, tone=lin('#5d4a36'), tile=(.09, .09))
band = lathe([(.0745, .05), (.079, .052), (.079, .068), (.0725, .07)], (0, 0, 0), 26, squash=.9)
for v in band.verts:
    v.co = (.90 + v.co[0], 1.80 + v.co[2] - .06 * v.co[1], 1.985 - v.co[1] - .1 * v.co[2])
part('Dressing_Coats', 'leaf', band, tone=lin('#2b2420'))
# Canvas pack leaning on the wall under the hat.
CANVAS, LEATHER = lin('#8f8259'), lin('#4f3524')
def pack(bm):
    return move(turn(bm, rotx=-.14), (.93, 0, 1.90))
part('Dressing_Coats', 'wool', pack(box((0, .20, 0), (.32, .40, .17), .055, seg=4)), tone=CANVAS)
part('Dressing_Coats', 'wool', pack(box((0, .31, -.083), (.335, .2, .03), .012, seg=3)), tone=tuple(c * .9 for c in CANVAS))
part('Dressing_Coats', 'wool', pack(box((0, .12, -.095), (.2, .14, .05), .02, seg=3)), tone=tuple(c * .94 for c in CANVAS))
for x in (-.075, .075):
    part('Dressing_Coats', 'leaf', pack(box((x, .27, -.1), (.024, .2, .006), .002)), tone=LEATHER)
    part('Dressing_Coats', 'brass', pack(box((x, .215, -.105), (.034, .028, .006), .002)))
part('Dressing_Coats', 'leaf', pack(sweep(spline([(-.05, .39, .02), (-.03, .47, .0), (.03, .47, .0), (.05, .39, .02)], 5), .009, 6, flat=.45)), tone=LEATHER)

# --- 4a. Mantel (top y 1.04; only 8 cm deep in front of the chimney, full depth at the two ends) --
MY = 1.041
def candlestick(c, h):
    part('Dressing_Mantel', 'brass', lathe([(0, 0), (.036, 0), (.038, .006), (.03, .014), (.012, .022), (.009, h * .45), (.016, h * .5), (.009, h * .55), (.008, h - .03), (.02, h - .018), (.022, h), (.012, h), (0, h - .004)], c, 18))
    part('Dressing_Mantel', 'glaze', lathe([(.0105, h - .004), (.0105, h + .13), (.006, h + .136), (0, h + .137)], c, 12), tone=lin('#e3d8bb'))
    part('Dressing_Mantel', 'iron', sweep([(c[0], c[1] + h + .135, c[2]), (c[0] + .002, c[1] + h + .15, c[2])], .0012, 4))
candlestick((-1.335, MY, 1.80), .2)
candlestick((-1.36, MY, 1.70), .13)
# Mantel clock: arched walnut case, brass bezel, face from the print sheet.
arch = bmesh.new()
ring = [arch.verts.new(p) for p in [(-.085, 0, 0), (.085, 0, 0), (.085, .1, 0)] + [(.085 * math.cos(a), .1 + .085 * math.sin(a), 0) for a in [k * math.pi / 14 for k in range(1, 14)]] + [(-.085, .1, 0)]]
face = arch.faces.new(ring); out = bmesh.ops.extrude_face_region(arch, geom=[face])
bmesh.ops.translate(arch, vec=(0, 0, .066), verts=[v for v in out['geom'] if isinstance(v, bmesh.types.BMVert)])
bmesh.ops.recalc_face_normals(arch, faces=arch.faces)
CLOCK = (-.80, MY, 1.659)
part('Dressing_Mantel', 'joinery', move(arch, CLOCK))
part('Dressing_Mantel', 'joinery', box((CLOCK[0], MY + .008, CLOCK[2] + .033), (.2, .016, .074), .004))
cy = MY + .104
part('Dressing_Mantel', 'prints', quad([(CLOCK[0] + .06, cy - .06, CLOCK[2] - .001), (CLOCK[0] - .06, cy - .06, CLOCK[2] - .001), (CLOCK[0] - .06, cy + .06, CLOCK[2] - .001), (CLOCK[0] + .06, cy + .06, CLOCK[2] - .001)], sheet(580, 516, 184, 184)), uv='keep')
part('Dressing_Mantel', 'brass', sweep([(CLOCK[0] + .061 * math.cos(k * math.tau / 28), cy + .061 * math.sin(k * math.tau / 28), CLOCK[2] - .002) for k in range(28)], .0045, 6, closed=True, up=(0, 0, 1)))
# A small print leaning on the stones, and a lidded jar at the far end.
def lean(bm):
    for v in bm.verts:
        v.co = (-1.07 + v.co[2], v.co[1], 1.726 - v.co[0])
    return turn(bm, rotx=.12, about=(0, MY, 1.726))
for dy, dz, sy, sz in [(.1855, 0, .017, .204), (.0085, 0, .017, .204), (.097, .0935, .16, .017), (.097, -.0935, .16, .017)]:
    part('Dressing_Mantel', 'oak', lean(box((.009, MY + dy, dz), (.018, sy, sz), .003)))
part('Dressing_Mantel', 'prints', lean(quad([(.007, MY + .017, .085), (.007, MY + .017, -.085), (.007, MY + .177, -.085), (.007, MY + .177, .085)], sheet(320, 512, 256, 256))), uv='keep')
crock('Dressing_Mantel', (-.475, MY, 1.80), .048, .1, band='#742c26', seg=18)
part('Dressing_Mantel', 'oak', lathe([(.04, .095), (.043, .1), (.04, .108), (.012, .112), (.012, .122), (0, .124)], (-.475, MY, 1.80), 18))

# --- 4b. Hearth corner: split firewood in an iron rack and a stand of fire irons ------------------
# Holiday tree and jack-o'-lantern stand here (HolidayDecor.tsx WOODLAND_CORNER), so this root yields to them.
RX0, RX1, RZ0, RZ1 = -2.30, -1.63, 1.74, 2.0
for z in (RZ0, RZ1):
    hoop = spline([(RX0, .56, z), (RX0, .30, z), (RX0, .07, z), (RX0 + .05, .03, z), (RX1 - .05, .03, z), (RX1, .07, z), (RX1, .30, z), (RX1, .56, z)], 4)
    part('Dressing_Woodpile', 'iron', sweep(hoop, .009, 6, up=(0, 0, 1)))
    for x in (RX0, RX1):
        part('Dressing_Woodpile', 'iron', ball((x, .57, z), .013))
for x, y in [(RX0 + .06, .03), (RX1 - .06, .03), (RX0, .3), (RX1, .3)]:
    part('Dressing_Woodpile', 'iron', sweep([(x, y, RZ0), (x, y, RZ1)], .007, 6))
BARK, SPLIT, END = (.30, .25, .22), (.9, .8, .66), (1, .92, .78)
def firewood(cx, cy, r, kind, spin, z0, z1):
    """One piece: a round, a half or a quarter. Bark on the round side, pale wood on the split faces and ends."""
    arc = {'round': math.tau, 'half': math.pi, 'quarter': math.pi / 2}[kind]; n = max(3, round(10 * arc / math.tau))
    pts = [(r * (1 + random.uniform(-.06, .06)) * math.cos(spin + arc * k / n), r * (1 + random.uniform(-.06, .06)) * math.sin(spin + arc * k / n)) for k in range(n + (kind != 'round'))]
    if kind == 'quarter':
        pts.append((0, 0))
    bark, wood = bmesh.new(), bmesh.new(); m = len(pts)
    for k in range(m):
        (a, b), (c, d) = pts[k], pts[(k + 1) % m]; is_bark = k < n
        bm = bark if is_bark else wood
        bm.faces.new([bm.verts.new(p) for p in [(cx + a, cy + b, z0), (cx + c, cy + d, z0), (cx + c, cy + d, z1), (cx + a, cy + b, z1)]])
    for z in (z0, z1):
        wood.faces.new([wood.verts.new((cx + a, cy + b, z)) for a, b in (pts if z == z0 else reversed(pts))])
    part('Dressing_Woodpile', 'logs', bark, tone=tuple(c * random.uniform(.8, 1.1) for c in BARK))
    part('Dressing_Woodpile', 'logs', wood, tone=lambda co: END if abs(co[2] - z0) < 1e-4 or abs(co[2] - z1) < 1e-4 else SPLIT, tile=(.5, .5))
row_y = .045
for row in range(5):
    x = RX0 + .03 + (.03 if row % 2 else 0); r = .056
    while x + 2 * r < RX1 - .015 - (.06 if row == 4 else 0):
        kind = random.choice(['round', 'half', 'half', 'quarter', 'quarter']); rr = r * random.uniform(.85, 1.05)
        if kind == 'round':
            firewood(x + rr, row_y + rr, rr, kind, random.uniform(0, 6), RZ0 - .03 + random.uniform(-.02, .02), RZ1 + .02)
        elif kind == 'half':
            firewood(x + rr, row_y + .004, rr * 1.15, kind, random.uniform(-.1, .1), RZ0 - .03 + random.uniform(-.02, .02), RZ1 + .02)
        else:
            firewood(x + .01, row_y + .004, rr * 1.75, kind, random.uniform(-.04, .04), RZ0 - .03 + random.uniform(-.02, .02), RZ1 + .02)
        x += 2 * rr + .008
    row_y += .1
# Fire irons: poker, shovel and brush on a stand by the hearth's left pier.
IX, IZ = -1.52, 1.60
part('Dressing_Woodpile', 'iron', lathe([(0, 0), (.085, 0), (.09, .008), (.07, .02), (.02, .03), (.009, .05), (.008, .69), (.014, .70), (.014, .715), (0, .72)], (IX, 0, IZ), 18))
part('Dressing_Woodpile', 'brass', ball((IX, .735, IZ), .02))
part('Dressing_Woodpile', 'iron', sweep([(IX - .085, .66, IZ), (IX + .085, .66, IZ)], .006, 6))
for k, (dx, tool) in enumerate([(-.075, 'poker'), (0, 'brush'), (.075, 'shovel')]):
    x, z = IX + dx, IZ - .028
    part('Dressing_Woodpile', 'iron', sweep([(x, .66, z), (x + dx * .12, .16, z - .012)], .0045, 6))
    part('Dressing_Woodpile', 'brass', lathe([(.006, 0), (.011, .01), (.011, .05), (.006, .06)], (x, .655, z), 10))
    bx, bz = x + dx * .12, z - .012
    if tool == 'poker':
        part('Dressing_Woodpile', 'iron', sweep(spline([(bx, .17, bz), (bx, .12, bz), (bx - .03, .10, bz), (bx - .035, .13, bz)], 4), .0045, 6))
    elif tool == 'brush':
        part('Dressing_Woodpile', 'leaf', lathe([(.012, .2), (.028, .15), (.034, .07), (.03, .06), (0, .058)], (bx, 0, bz), 12), tone=lin('#2a231d'))
    else:
        part('Dressing_Woodpile', 'iron', box((bx, .115, bz), (.085, .11, .012), .004))

# --- 4c. Wicker basket with a folded plaid blanket, in front of the hearth ------------------------
BK = (-.68, 0, 1.30)
part('Dressing', 'wool', lathe([(0, .012), (.165, .012), (.172, 0), (.18, .012), (.215, .29), (.222, .30), (.21, .31), (.2, .29), (.158, .03), (0, .03)], BK, 28), tone=WICKER, uv=wicker_uv(BK))
for s in (-1, 1):
    handle = [(BK[0] + .07 * math.cos(a), .30 + .06 * math.sin(a), BK[2] + s * (.215 + .012 * math.sin(a))) for a in [k * math.pi / 10 for k in range(11)]]
    part('Dressing', 'wool', sweep(handle, .009, 6), tone=tuple(c * .8 for c in WICKER), tile=(.05, .05))
def plaid_uv(co):
    return (.25 + (co[0] - BK[0]) / .14 * .12, .75 + (co[2] - BK[2]) / .14 * .12)
def blanket(u, v):
    a = u * math.tau; r = .2 * v ** .8
    x, z = r * math.cos(a), r * math.sin(a)
    return (BK[0] + x, .255 + .11 * (1 - v ** 2.2) + .018 * math.sin(x * 26) * math.sin(z * 19 + 1) * (1 - v) + .012 * math.sin(a * 3) * v, BK[2] + z)
bm = grid(28, 9, blanket); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # close the crown and the seam
part('Dressing', 'prints', bm, uv=plaid_uv)
def flap(u, v):
    a = -.75 + (u - .5) * .95; r = .19 + .05 * math.sin(v * math.pi * .5) + .012 * (v > .3)
    y = .315 + .03 * math.sin(v * math.pi) - .2 * max(0, v - .3) ** 1.1 + .01 * math.sin(u * 11) * v
    return (BK[0] + r * math.cos(a), y, BK[2] + r * math.sin(a))
part('Dressing', 'prints', grid(14, 12, flap), uv=lambda co: (.25 + (math.atan2(co[2] - BK[2], co[0] - BK[0]) + .75) * .17, .6 + co[1] / .14 * .12))

# --- 5a. By the beanbag: a weathered crate as a side table, an enamel mug, books -------------------
CR = (-1.52, 0, -.33); GREY = (.6, .66, .74)  # over the orange log grain this gives weathered grey-brown
for dz in (-.17, .17):
    part('Dressing', 'logs', box((CR[0], .17, CR[2] + dz), (.44, .34, .016), .003), tone=GREY)
for k in range(3):
    for (dx, dy, sx, sy) in [(-.146 + .146 * k, .332, .13, .016), (-.146 + .146 * k, .008, .13, .016)]:
        part('Dressing', 'logs', box((CR[0] + dx, dy, CR[2]), (sx, sy, .356), .003), tone=tuple(c * random.uniform(.9, 1.08) for c in GREY))
    part('Dressing', 'logs', box((CR[0] - .212, .058 + .112 * k, CR[2]), (.016, .1, .356), .003), tone=tuple(c * random.uniform(.9, 1.08) for c in GREY))
for i, (h, t, cloth, tilt) in enumerate([(.235, .04, '#742c26', .0), (.22, .03, '#c9b78f', .0), (.24, .045, '#34493a', .0), (.21, .028, '#27313f', .16)]):
    x = CR[0] - .15 + sum(b for b in [.04, .03, .045, .028][:i]) + .004 * i
    bm_cover = turn(box((x + t / 2, .016 + h / 2, CR[2] + .01), (t, h, .16), .004), rotz=-tilt, about=(x, .016, 0))
    part('Dressing', 'wool', bm_cover, tone=lin(cloth))
    part('Dressing', 'paper', turn(box((x + t / 2, .016 + h / 2, CR[2] + .004), (t - .008, h - .008, .16), .001), rotz=-tilt, about=(x, .016, 0)))
MUG = (CR[0] + .1, .341, CR[2] - .04)
part('Dressing', 'glaze', lathe([(0, 0), (.036, 0), (.04, .006), (.04, .076), (.04, .079), (.042, .088), (.037, .088), (.0365, .079), (.0365, .076), (.035, .012), (0, .01)], MUG, 20), tone=lambda co: lin('#27313f') if co[1] - MUG[1] > .078 else lin('#e6dcc3'))
part('Dressing', 'glaze', sweep([(MUG[0] + .04 * 0, MUG[1] + .045 + .026 * math.sin(a), MUG[2] + .04 + .024 * math.cos(a - math.pi / 2)) for a in [-math.pi / 2 + k * math.pi / 8 for k in range(9)]], .005, 6, flat=.7), tone=lin('#e6dcc3'))
book('Dressing', (CR[0] - .07, .341, CR[2] + .02), (.15, .028, .21), .35, lin('#a5804a'))
y = .0125
for w, t, d, cloth, roty in [(.2, .042, .27, '#27313f', .2), (.18, .034, .25, '#8f8259', -.08), (.17, .03, .23, '#742c26', .32), (.14, .022, .2, '#34493a', .05)]:
    book('Dressing', (-.93, y, .36), (w, t, d), roty, lin(cloth)); y += t

# --- 5b. A fern in a stoneware crock, in the corner by the guestbook table -------------------------
FERN = (-2.14, 0, -1.74)
crock('Dressing', FERN, .15, .30, seg=28)
part('Dressing', 'leaf', lathe([(0, .268), (.13, .27)], FERN, 14), tone=lin('#2a211a'))
frond_bm = bmesh.new()
for k in range(34):
    inner = k < 9  # young fronds stand in the middle, older ones arch over the rim
    a = k * 2.399 + random.uniform(-.2, .2); length = random.uniform(.34, .5) if inner else random.uniform(.5, .74); rise = random.uniform(1.15, 1.45) if inner else random.uniform(.55, 1.1)
    d = Vector((math.cos(a), 0, math.sin(a))); across = d.cross(Vector((0, 1, 0))); spine = []
    for i in range(15):
        t = i / 14
        p = Vector((FERN[0], .27, FERN[2])) + d * length * (t * math.cos(rise) + .3 * t * t) + Vector((0, length * (t * math.sin(rise) - .5 * t * t * (1.7 - rise)), 0))
        # Fronds bend where they meet the walls or the guestbook table.
        p.x = max(WALL_L + .03, min(-1.80, p.x)); p.z = max(-2.03, p.z)
        spine.append(frond_bm.verts.new(p))
    for i in range(1, 14):
        t = i / 14; p, q = spine[i], spine[i + 1]; w = length * .27 * math.sin(math.pi * min(1, t * 1.2 + .1)) ** .7 * (1 - .45 * t)
        for s in (-1, 1):
            tip = frond_bm.verts.new((p.co + q.co) / 2 + across * s * w + Vector((0, -.3 * w, 0)) + (q.co - p.co) * .7)
            frond_bm.faces.new((p, tip, q) if s > 0 else (q, tip, p))
for v in frond_bm.verts:  # leaflet tips stay out of the logs too
    v.co.x = max(WALL_L + .03, v.co.x); v.co.z = max(-2.03, v.co.z)
# Smooth across each frond so the leaflets share vertices and shade softly.
part('Dressing', 'leaf', frond_bm, tone=lambda co: tuple(c * (.6 + .62 * min(1, max(0, (co[1] - .27) / .5))) for c in lin('#4f7040')), angle=180)

# --- 5c. Overhead: bundles of dried herbs under the left beam, an unlit lantern over the beanbag ---
BEAM_Y = 3.362  # underside of the two support beams at x = +-1.55
def bundle(c, length, colour, head, n=24):
    tie = Vector(c); bm = bmesh.new(); heads = bmesh.new()
    for k in range(n):
        a = random.uniform(0, math.tau); spread = random.uniform(.1, 1) ** .6 * length * .3
        tip = tie + Vector((spread * math.cos(a), -length * random.uniform(.75, 1), spread * math.sin(a)))
        top = tie + Vector((.3 * spread * math.cos(a + 2), .05, .3 * spread * math.sin(a + 2)))
        side = (tip - tie).cross(Vector((math.cos(a + 1), 0, math.sin(a + 1)))).normalized() * .0022
        bm.faces.new([bm.verts.new(v) for v in (top - side, top + side, tip + side, tip - side)])
        for j in range(3):  # leaves or flower heads along the lower half
            p = tie.lerp(tip, .45 + .22 * j + random.uniform(-.05, .05)); w = Vector((random.uniform(-1, 1), random.uniform(-.6, .2), random.uniform(-1, 1))).normalized() * head
            u = w.cross(tip - tie).normalized() * head * .35
            heads.faces.new([heads.verts.new(v) for v in (p, p + w * .5 + u, p + w, p + w * .5 - u)])
    part('Dressing', 'leaf', bm, tone=tuple(v * .6 for v in colour))
    part('Dressing', 'leaf', heads, tone=lambda co: tuple(v * (.8 + .4 * ((co[0] * 97 + co[1] * 61) % 1)) for v in colour))
    part('Dressing', 'leaf', sweep([c, (c[0], BEAM_Y - .012, c[2])], .0022, 4), tone=lin('#a08552'))
    part('Dressing', 'leaf', sweep([(c[0] + .012 * math.cos(k * math.tau / 8), c[1] - .012, c[2] + .012 * math.sin(k * math.tau / 8)) for k in range(8)], .004, 4, closed=True), tone=lin('#a08552'))
    part('Dressing', 'iron', sweep(spline([(c[0], BEAM_Y + .01, c[2]), (c[0], BEAM_Y - .02, c[2]), (c[0] + .012, BEAM_Y - .03, c[2]), (c[0], BEAM_Y - .012, c[2])], 3), .003, 5))
for z, drop, length, colour, head in [(-1.42, .2, .44, '#7f8a60', .05), (-1.14, .3, .38, '#7a6a88', .032), (-.88, .16, .48, '#b89a58', .042), (-.60, .26, .36, '#93603f', .036), (-.34, .2, .42, '#6f7f5a', .05)]:
    bundle((-1.55, BEAM_Y - drop, z), length, lin(colour), head)
HANG = (-1.55, 2.62, .78)
lantern('Dressing', HANG)
part('Dressing', 'iron', sweep([(HANG[0], BEAM_Y + .01, HANG[2]), (HANG[0], HANG[1] + .365, HANG[2])], .0035, 5))
part('Dressing', 'iron', sweep([(HANG[0] + .012 * math.cos(k * math.tau / 8), HANG[1] + .365 + .012 * math.sin(k * math.tau / 8), HANG[2]) for k in range(8)], .003, 4, closed=True, up=(0, 0, 1)))

# --- 5d. The light switch: on the door wall, between the door frame and the coat. The hearth fills the handle
# side. (CeilingSwitch in RoomProps.tsx draws the plate.)
bpy.data.objects['ks_ceiling_switch'].location = (.86, -2.08, 1.2)

# --- 6. Floor: a darker oiled finish, so walls, floor and furniture stop reading as one tone ------
floor = M['Woodland_Oak_Floorboards']; fp = principled(floor); link = fp.inputs['Base Color'].links[0]
stain = floor.node_tree.nodes.new('ShaderNodeMix'); stain.data_type = 'RGBA'; stain.blend_type = 'MULTIPLY'; stain.inputs['Factor'].default_value = 1
stain.inputs['B'].default_value = (.62, .55, .52, 1)
floor.node_tree.links.new(link.from_socket, stain.inputs['A']); floor.node_tree.links.new(stain.outputs['Result'], fp.inputs['Base Color'])

# --- Join: one mesh per root and material ---------------------------------------------------------
bpy.context.view_layer.update()
for root in sorted({r for r, _ in parts}):
    empty = bpy.data.objects.new(root, None); bpy.context.collection.objects.link(empty)
    for (r, mat), items in parts.items():
        if r != root:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in items:
            o.select_set(True)
        bpy.context.view_layer.objects.active = items[0]
        if len(items) > 1:
            bpy.ops.object.join()
        o = items[0]
        # 'Quality_' meshes receive shadows but cast none (useRoomAsset.ts): right for a rug lying on the floor.
        o.name = o.data.name = ('Quality_' if mat == 'rug' else '') + root + '_' + mat.capitalize()
        if mat in TONED:
            attrs = o.data.color_attributes; attrs.active_color_name = 'Tone'; attrs.render_color_index = attrs.active_color_index
        o['quality_static_batch'] = True  # lets the runtime share one material copy across these meshes
        o.parent = empty
bpy.context.view_layer.update()
print('WOODLAND_DRESSING', sum(len(v) for v in parts.values()), 'parts in', len(parts), 'meshes')
