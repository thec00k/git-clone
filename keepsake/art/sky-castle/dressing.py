"""Room dressing for Sky Castle (owner, 2026-12-23: the rooms "feel like an empty box").
A few large, calm shapes in one deep celestial blue against the pearl and gold, so floor, walls and
furniture stop reading as one white tone; then one hero piece per wall. Nothing here is interactive
and nothing gives off light.

    python3 art/sky-castle/generate-textures.py        (only when the two pictures change)
    blender -b art/sky-castle/sky-castle.blend --factory-startup -P art/sky-castle/dressing.py
    python3 art/pipeline/shrink-textures.py public/room/sky-castle/sky-castle.glb
    node scripts/publish-sky-castle.mjs

Runs on the remodelled sky-castle.blend, after crystal-remodel.py, and can be run again: it first removes
what an earlier run added. It saves the .blend and exports the room. All coordinates are Three.js
metres (x, y up, z). Everything hangs under one root, 'Dressing', as one mesh per material.

  window wall   repainted dusk blue; one midnight drape on the left, hung from the room's gold rail
  floor         a round 3 m star-chart carpet under the chair; the cloud floor tinted and smoothed beneath it
  ceiling       a painted chart of the heavens inside the existing gold ring
  left          an armillary sphere on a marble stand by the drape; floor cushions under the map
  door wall     a tapestry left of the door, hung from the rail
  right         a narrow banner between bookshelf and display case; a celestial globe and books on the shelf
"""
import bpy, bmesh, math
from pathlib import Path
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
TEX = Path(__file__).with_name('textures')
M = bpy.data.materials
TAU = math.tau
if bpy.context.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')

# --- Start clean: drop whatever an earlier run of this script added ------------------------------
for o in [o for o in bpy.data.objects if o.name.startswith('Dressing')]:
    bpy.data.objects.remove(o, do_unlink=True)
for me in [me for me in bpy.data.meshes if me.name.startswith('Dressing') and not me.users]:
    bpy.data.meshes.remove(me)
for name in ('Sky • celestial cloth', 'Sky • celestial rug', 'Sky • dusk wall'):
    if M.get(name):
        M.remove(M[name])
for img in [i for i in bpy.data.images if i.name.startswith('celestial-')]:
    bpy.data.images.remove(img)


def xyz(p):
    return (p[0], -p[2], p[1])


def lin(h):
    """'#rrggbb' swatch -> linear colour."""
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


# --- Materials -----------------------------------------------------------------------------------
def pictured(name, image, rough, toned=False):
    """A picture, optionally multiplied by each part's 'Tone' attribute (COLOR_0 in the GLB)."""
    m = M.new(name); m.use_nodes = True; p = principled(m); n = m.node_tree.nodes; l = m.node_tree.links
    p.inputs['Roughness'].default_value = rough
    tex = n.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(TEX / image)); tex.image.pack()
    if not toned:
        l.new(tex.outputs['Color'], p.inputs['Base Color'])
        return m
    tone = n.new('ShaderNodeVertexColor'); tone.layer_name = 'Tone'
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
    l.new(tex.outputs['Color'], mix.inputs['A']); l.new(tone.outputs['Color'], mix.inputs['B']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    return m


MAT = {
    'cloth': pictured('Sky • celestial cloth', 'celestial-cloth.jpg', .94, toned=True),  # painted and woven pieces, plain cloth
    'rug': pictured('Sky • celestial rug', 'celestial-rug.jpg', .97),
    'gold': M['Sky • champagne gold'], 'marble': M['Sky • white marble'],
}
WHITE = (1, 1, 1)
MIDNIGHT, VIOLET, PEARL, BRAID = lin('#1f2966'), lin('#6a5c9e'), lin('#e9e6ef'), lin('#c9a050')
parts = {}

# The window wall: a dusk blue behind the white columns, the round window and the marble cabinet.
wall = M['Sky • mist blue'].copy(); wall.name = 'Sky • dusk wall'
principled(wall).inputs['Base Color'].default_value = (*lin('#5b6690'), 1)
principled(wall).inputs['Roughness'].default_value = .86
bpy.data.objects['Sky_Window_Masonry'].data.materials[0] = wall
# The cloud floor: a soft periwinkle, so the pale furniture stands on something.
principled(M['Sky • cloud silk']).inputs['Base Color'].default_value = (*lin('#a6b3dc'), 1)

# The cloud floor's relief is levelled where the carpet and the standing pieces go. The first run keeps the
# authored heights in an attribute, so running again starts from them.
floor = bpy.data.objects['Sky_Cloud_Floor']
base = floor.data.attributes.get('ks_relief') or floor.data.attributes.new('ks_relief', 'FLOAT', 'POINT')
if not any(d.value for d in base.data):
    for v, d in zip(floor.data.vertices, base.data):
        d.value = (floor.matrix_world @ v.co).z
LEVEL = []  # (x, z, radius, feather, height)


def level_floor():
    inv = floor.matrix_world.inverted()
    for v, d in zip(floor.data.vertices, base.data):
        w = floor.matrix_world @ v.co; w.z = d.value
        for x, z, r, feather, h in LEVEL:
            t = min(1, max(0, (math.hypot(w.x - x, -w.y - z) - r) / feather)); t = t * t * (3 - 2 * t)
            w.z = min(w.z, h + (d.value - h) * t)
        v.co = inv @ w
    floor.data.update()


# --- Geometry helpers. Every helper returns a bmesh in web coordinates. ---------------------------
def atlas(px, py):
    """Pixel on the 2048 x 1024 cloth sheet -> UV."""
    return (px / 2048, 1 - py / 1024)


def plain(a, b):
    """UV in the sheet's patch of plain weave for a point a, b metres across the cloth (mirrored, so it never leaves the patch)."""
    return atlas(1836 + 200 * (1 - abs(a / .2 % 2 - 1)), 748 + 264 * (1 - abs(b / .264 % 2 - 1)))


def part(mat, bm, tone=WHITE, uv=None, angle=75):
    """File a finished bmesh under its material. `tone` and `uv` are constants or functions of the vertex position ('keep' leaves what the bmesh has).
    Edges under `angle` shade smooth."""
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]; hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    uvl = bm.loops.layers.uv.get('MaterialUV')
    if mat == 'gold':  # no texture, so no UVs: neighbouring faces then share their vertices
        if uvl:
            bm.loops.layers.uv.remove(uvl)
        uv = 'keep'
    elif not uvl:
        uvl = bm.loops.layers.uv.new('MaterialUV')
    col = (bm.loops.layers.float_color.get('Tone') or bm.loops.layers.float_color.new('Tone')) if mat == 'cloth' else None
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
            else:  # box projection
                loop[uvl].uv = plain(co[a], co[b]) if mat == 'cloth' else (co[a] / .6, co[b] / .6)
            if col and tone != 'keep':
                loop[col] = (*(tone(co) if callable(tone) else tone), 1)
    for v in bm.verts:
        v.co = xyz(v.co)
    me = bpy.data.meshes.new('Dressing'); bm.to_mesh(me); bm.free()
    me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new('Dressing', me); bpy.context.collection.objects.link(o)
    me.materials.append(MAT[mat])
    parts.setdefault(mat, []).append(o)


def box(c, s, r=0, roty=0, seg=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    turn(bm, roty); bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def turn(bm, roty=0, rotz=0, rotx=0, about=(0, 0, 0)):
    rot = Matrix.Rotation(roty, 3, 'Y') @ Matrix.Rotation(rotz, 3, 'Z') @ Matrix.Rotation(rotx, 3, 'X')
    bmesh.ops.rotate(bm, cent=about, matrix=rot, verts=bm.verts)
    return bm


def move(bm, d):
    bmesh.ops.translate(bm, vec=d, verts=bm.verts)
    return bm


def lathe(profile, c=(0, 0, 0), seg=24):
    """Turned shape about the y axis from (radius, height) pairs. A zero radius closes an end."""
    bm = bmesh.new(); rings = []
    for r, y in profile:
        if r <= 0:
            rings.append([bm.verts.new((c[0], c[1] + y, c[2]))])
        else:
            rings.append([bm.verts.new((c[0] + r * math.cos(k * TAU / seg), c[1] + y, c[2] + r * math.sin(k * TAU / seg))) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            q = [a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]]
            q = [v for i, v in enumerate(q) if v not in q[:i]]
            if len(q) >= 3:
                bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def sweep(pts, r, seg=8, closed=False, up=(0, 1, 0)):
    """Round rod along a path."""
    pts = [Vector(p) for p in pts]; n = len(pts); bm = bmesh.new(); rings = []
    side = None
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n if closed else min(i + 1, n - 1)] - pts[(i - 1) % n if closed else max(i - 1, 0)]).normalized()
        if side is None:
            side = t.cross(Vector(up))
            if side.length < 1e-4:
                side = t.cross(Vector((1, 0, 0)))
        side = (side - t * side.dot(t)).normalized(); other = t.cross(side)
        rings.append([bm.verts.new(p + (side * math.cos(k * TAU / seg) + other * math.sin(k * TAU / seg)) * r) for k in range(seg)])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if not closed:
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def circle(c, r, normal, n=24):
    N = Vector(normal).normalized(); A = N.orthogonal().normalized(); B = N.cross(A)
    return [Vector(c) + (A * math.cos(k * TAU / n) + B * math.sin(k * TAU / n)) * r for k in range(n)]


def band(c, r, normal, width, thick, n=40):
    """A flat ring of rectangular section: `width` across the radius, `thick` along the normal."""
    N = Vector(normal).normalized(); A = N.orthogonal().normalized(); B = N.cross(A); bm = bmesh.new(); rings = []
    for k in range(n):
        d = A * math.cos(k * TAU / n) + B * math.sin(k * TAU / n)
        rings.append([bm.verts.new(Vector(c) + d * (r + sw * width / 2) + N * (st * thick / 2)) for sw, st in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for i in range(n):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def grid(nu, nv, fn, u=(0, 1), v=(0, 1), rect=None):
    """Open surface fn(u, v) -> point over part of the unit square. With `rect` (x, y, w, h in sheet pixels,
    y down) the whole unit square shows that picture; otherwise UVs are left to part()."""
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('MaterialUV') if rect else None
    at = lambda i, j: (u[0] + (u[1] - u[0]) * i / nu, v[0] + (v[1] - v[0]) * j / nv)
    vs = [[bm.verts.new(fn(*at(i, j))) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            f = bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
            if rect:
                for loop, (a, b) in zip(f.loops, [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]):
                    s, t = at(a, b)
                    loop[uvl].uv = atlas(rect[0] + rect[2] * s, rect[1] + rect[3] * (1 - t))
    return bm


def ball(c, r, squash=(1, 1, 1), sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=squash, verts=bm.verts); bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def rod(a, b, r, knob=1.9):
    """A gold rod between two points with a turned knob at each end."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized()
    part('gold', sweep([a, b], r, 10))
    for p, s in ((a, -1), (b, 1)):
        part('gold', ball(p + d * s * r * knob * .7, r * knob))
        part('gold', sweep([p - d * s * r * .8, p + d * s * r * .1], r * 1.35, 10))


def cords(rod_a, rod_b, rail, inset=.12):
    """Two gold cords from a hanging rod up to the room's rail. `rail` moves a point on the rod to the rail above it."""
    a, b = Vector(rod_a), Vector(rod_b); d = (b - a).normalized()
    for p in (a + d * inset, b - d * inset):
        part('gold', sweep([p, rail(p)], .004, 5))
        part('gold', sweep(circle(rail(p), .017, d, 10), .004, 4, closed=True))


# --- 1. The carpet: 3 m round, under the chair and across the middle of the room ---------------
RUG, RUG_R = (-.15, 0), 1.5
bm = lathe([(0, .014), (RUG_R * .55, .014), (RUG_R * .93, .014), (RUG_R * .986, .012), (RUG_R, .004)], (RUG[0], 0, RUG[1]), 72)
part('rug', bm, uv=lambda co: (.5 + .4975 * (co[0] - RUG[0]) / RUG_R, .5 - .4975 * (co[2] - RUG[1]) / RUG_R))
LEVEL.append((*RUG, RUG_R + .05, .32, .003))

# --- 2. The ceiling: a chart of the heavens painted inside the gold ring around the fan -----------
CEIL_R = 1.214
bm = lathe([(0, 3.1472), (CEIL_R * .5, 3.1472), (CEIL_R, 3.1472)], seg=64)
part('cloth', bm, uv=lambda co: atlas(512 + 498 * co[0] / CEIL_R, 512 + 498 * co[2] / CEIL_R))

# --- 3. The drape: one fall of midnight cloth left of the window, hung by rings from the gold rail --
# Gathered along the rail between the corner and the column, tied back to the corner at 1.36 m and
# falling to the floor, so the wall above the guestbook table stays clear.
RAIL_Y, RAIL_Z = 2.99, -2.035
OUTER, TOP, TIE, FOOT, TIE_Y, Y0, Y1, DRAPE_Z = -2.36, -1.50, -2.13, -2.02, 1.36, .03, 2.955, -2.047
def drape_inner(y):
    if y >= TIE_Y:
        return TIE + (TOP - TIE) * ((y - TIE_Y) / (Y1 - TIE_Y)) ** 1.7
    return TIE + (FOOT - TIE) * (1 - ((y - Y0) / (TIE_Y - Y0)) ** 2)
def drape_point(u, v):
    y = Y0 + (Y1 - Y0) * v; b = drape_inner(y); a = OUTER + (OUTER - b) * .03 * math.sin(v * 9)
    pinch = math.exp(-((y - TIE_Y) / .13) ** 2)
    depth = .04 * (1 - .55 * pinch) * (1 + .25 * math.sin(v * 5 + .6))
    wave = math.sin(TAU * 6 * u + .6 + .7 * math.sin(v * 4.3 + .6))
    return (a + (b - a) * u, y, DRAPE_Z + depth * wave + .02 * pinch)
def folds(colour):
    return lambda co: tuple(c * (.42 + .7 * min(1, max(0, (co[2] - DRAPE_Z + .036) / .076))) for c in colour)
cloth_uv = lambda co: plain(co[0], co[1])
part('cloth', grid(31, 40, drape_point, u=(0, .955), v=(.024, 1)), tone=folds(MIDNIGHT), uv=cloth_uv)
part('cloth', grid(2, 40, drape_point, u=(.955, 1), v=(.024, 1)), tone=folds(BRAID), uv=cloth_uv)   # braid down the leading edge
part('cloth', grid(33, 1, drape_point, v=(0, .024)), tone=folds(BRAID), uv=cloth_uv)                  # and along the hem
for k in range(8):
    x = OUTER + .03 + (TOP - OUTER - .06) * k / 7
    part('gold', sweep(circle((x, RAIL_Y - .014, RAIL_Z), .027, (1, 0, 0), 12), .0045, 5, closed=True))
# Tie-back: a gold rope round the gathered cloth, with a tassel.
tie_c = ((OUTER + TIE) / 2, TIE_Y, DRAPE_Z + .012)
part('gold', sweep([Vector(tie_c) + Vector((.119 * math.cos(t), .018 * math.cos(t), .06 * math.sin(t))) for t in [k * TAU / 20 for k in range(20)]], .011, 6, closed=True))
tassel = (TIE + .015, TIE_Y - .02, DRAPE_Z + .07)
part('gold', lathe([(0, .012), (.014, .006), (.02, -.008), (.013, -.022), (.014, -.03), (.022, -.05), (.03, -.135), (0, -.135)], tassel, 12))
part('gold', sweep([tassel, (tassel[0] - .03, TIE_Y + .012, DRAPE_Z + .068)], .004, 5))

# --- 4. Armillary sphere on a marble stand, in the corner by the drape ---------------------------
ARM = (-2.16, -1.44)
C = Vector((ARM[0], 1.30, ARM[1]))
MERIDIAN = Vector((.82, 0, .57))                      # normal of the upright ring: it faces into the room
AXIS = Matrix.Rotation(math.radians(23.5), 3, MERIDIAN) @ Vector((0, 1, 0))
SIDE = AXIS.cross(MERIDIAN).normalized()
part('gold', lathe([(0, 0), (.17, 0), (.176, .012), (.166, .03), (.12, .044), (.07, .054)], (ARM[0], .004, ARM[1]), 28))
part('marble', lathe([(.062, .05), (.076, .09), (.05, .16), (.036, .30), (.03, .50), (.034, .70), (.048, .82), (.058, .88), (.04, .93)], (ARM[0], .004, ARM[1]), 20))
part('gold', lathe([(.046, .925), (.056, .94), (.046, .962), (.02, .974), (.015, 1.05), (0, 1.05)], (ARM[0], .004, ARM[1]), 16))
part('gold', band(C, .262, (0, 1, 0), .032, .012))                                    # horizon
part('gold', band(C, .246, MERIDIAN, .024, .012))                                     # meridian
part('gold', sweep([C + (MERIDIAN.normalized() * math.cos(t) + Vector((0, 1, 0)) * math.sin(t)) * .266 for t in [math.pi + math.pi * k / 14 for k in range(15)]], .009, 6, up=(0, 0, 1)))  # cradle under the horizon
part('gold', band(C, .214, AXIS, .026, .010))                                         # equator
for s in (-1, 1):
    part('gold', band(C + AXIS * s * .214 * math.sin(math.radians(23.5)), .214 * math.cos(math.radians(23.5)), AXIS, .012, .008, 32))  # tropics
part('gold', band(C, .198, Matrix.Rotation(math.radians(23.5), 3, SIDE) @ AXIS, .036, .008))  # ecliptic
part('gold', band(C, .214, SIDE, .014, .008))                                         # colure
part('gold', sweep([C - AXIS * .262, C + AXIS * .30], .0055, 6))
part('gold', ball(C + AXIS * .30, .014, sub=1))
part('gold', ball(C, .05))
LEVEL.append((*ARM, .22, .2, .004))

# --- 5. Tapestry on the door wall, left of the door, hung from the rail ---------------------------
TAP_X, TAP_W, TAP_TOP, TAP_Z = -1.40, 1.56, 2.84, 2.092
TAP_H = TAP_W * 984 / 800
def tapestry(u, v):  # u runs left to right as seen from the room (towards -x)
    return (TAP_X + TAP_W * (.5 - u), TAP_TOP - TAP_H * (1 - v), TAP_Z - .012 * math.sin(u * math.pi * 3 + .5) * (.25 + .75 * (1 - v)) ** 1.5)
part('cloth', grid(14, 12, tapestry, rect=(1024, 0, 800, 984)), uv='keep')
for y, r in ((TAP_TOP + .012, .015), (TAP_TOP - TAP_H - .008, .011)):
    rod((TAP_X - TAP_W / 2 - .05, y, TAP_Z - .004), (TAP_X + TAP_W / 2 + .05, y, TAP_Z - .004), r)
cords((TAP_X - TAP_W / 2, TAP_TOP + .012, TAP_Z - .004), (TAP_X + TAP_W / 2, TAP_TOP + .012, TAP_Z - .004), lambda p: Vector((p.x, RAIL_Y - .008, 2.036)), .16)

# --- 6. Banner on the right wall, between the bookshelf and the display case ----------------------
BAN_Z, BAN_W, BAN_TOP, BAN_X = .78, .56, 2.84, 2.468
BAN_H = BAN_W * 736 / 224
def banner(u, v):  # u runs towards +z
    return (BAN_X - .008 * math.sin(u * math.pi * 2 + .3) * (1 - v) ** 1.5, BAN_TOP - BAN_H * (1 - v), BAN_Z + BAN_W * (u - .5))
part('cloth', grid(6, 10, banner, rect=(1824, 0, 224, 736)), uv='keep')
for y, r in ((BAN_TOP + .011, .013), (BAN_TOP - BAN_H - .007, .010)):
    rod((BAN_X - .004, y, BAN_Z - BAN_W / 2 - .04), (BAN_X - .004, y, BAN_Z + BAN_W / 2 + .04), r)
cords((BAN_X - .004, BAN_TOP + .011, BAN_Z - BAN_W / 2), (BAN_X - .004, BAN_TOP + .011, BAN_Z + BAN_W / 2), lambda p: Vector((2.419, RAIL_Y - .008, p.z)), .07)

# --- 7. On the bookshelf: a celestial globe and three cloth-bound books ---------------------------
# The app moves the bookshelf 0.22 m towards the window (BOOKSHELF_WINDOW_SHIFT); these are placed for that.
SHELF_Y = 1.86
G = Vector((2.19, SHELF_Y + .062 + .178, -.52)); GR = .16
bm = lathe([(0, -GR)] + [(GR * math.cos(a), GR * math.sin(a)) for a in [-math.pi / 2 + math.pi * k / 14 for k in range(1, 14)]] + [(0, GR)], seg=28)
uvl = bm.loops.layers.uv.new('MaterialUV')
for f in bm.faces:  # the chart wrapped from the north pole (its sun) down to the south
    mid = f.calc_center_median()
    for loop in f.loops:
        co = loop.vert.co; r = .5 - math.asin(max(-1, min(1, co.y / GR))) / math.pi
        lon = math.atan2(co.z, co.x) if math.hypot(co.x, co.z) > 1e-5 else math.atan2(mid.z, mid.x)
        loop[uvl].uv = atlas(512 + 440 * r * math.cos(lon), 512 + 440 * r * math.sin(lon))
turn(bm, rotz=math.radians(-23.5)); move(bm, G)
part('cloth', bm, uv='keep')
globe_axis = Matrix.Rotation(math.radians(-23.5), 3, 'Z') @ Vector((0, 1, 0))
part('gold', band(G, GR + .014, (0, 0, 1), .014, .010, 36))                           # meridian ring
part('gold', sweep([G - globe_axis * (GR + .02), G + globe_axis * (GR + .02)], .004, 5))
part('gold', lathe([(0, 0), (.085, 0), (.09, .01), (.062, .022), (.022, .034), (.016, .066), (0, .066)], (G.x, SHELF_Y, G.z), 20))
def book(c, size, roty, colour):  # c is the middle of the underside; the spine faces the room (-x)
    w, t, d = size; bms = [box((.004, t / 2, 0), (w - .012, t - .012, d - .012)), box((0, .004, 0), (w, .008, d), .002), box((0, t - .004, 0), (w, .008, d), .002), box((-w / 2 + .004, t / 2, 0), (.008, t, d), .002)]
    for i, b in enumerate(bms):
        turn(b, roty); move(b, c)
        part('cloth', b, tone=PEARL if i == 0 else colour)
y = SHELF_Y
for size, roty, colour, dz in [((.21, .042, .29), .06, MIDNIGHT, 0), ((.19, .034, .26), -.12, lin('#d9d4e4'), .01), ((.17, .03, .235), .2, VIOLET, -.012)]:
    book((2.20, y, .0 + dz), size, roty, colour); y += size[1]

# --- 8. Floor cushions under the map --------------------------------------------------------------
def cushion(c, a, t, colour, roty=0, lean=0):
    """A plump square pillow of side 2a and thickness t, buttoned in the middle, with braid round its seam.
    `lean` stands it up against the left wall. Its shading is painted in: the room's light is too even to model it."""
    def side(sign):
        def fn(u, v):
            s, w = 2 * u - 1, 2 * v - 1
            puff = ((1 - s ** 6) * (1 - w ** 6)) ** .5 * (1 - .42 * math.exp(-(s * s + w * w) / .035))
            return (a * s * (1 - .08 * (1 - w * w)), sign * t / 2 * puff, a * w * (1 - .08 * (1 - s * s)))
        return fn
    rim = [(a * s * (1 - .08 * (1 - w * w)), 0, a * w * (1 - .08 * (1 - s * s))) for s, w in
           [(-1 + 2 * k / 8, -1) for k in range(8)] + [(1, -1 + 2 * k / 8) for k in range(8)] + [(1 - 2 * k / 8, 1) for k in range(8)] + [(-1, 1 - 2 * k / 8) for k in range(8)]]
    pieces = [(grid(12, 12, side(1)), colour, 1), (grid(12, 12, side(-1)), colour, .72), (sweep(rim, .008, 5, closed=True), BRAID, 1)]
    for bm, tone, lit in pieces:
        col = bm.loops.layers.float_color.new('Tone')
        for f in bm.faces:
            for loop in f.loops:
                loop[col] = (*(v * lit * (.5 + .5 * min(1, abs(loop.vert.co.y) / (t * .42)) ** .7) for v in tone), 1) if tone is colour else (*tone, 1)
        turn(bm, roty, lean); move(bm, c)
        part('cloth', bm, tone='keep')
    button = ball((0, t / 2 * .58 + .003, 0), .024, (1, .45, 1))
    turn(button, roty, lean); move(button, c)
    part('gold', button)
cushion((-2.07, .132, .30), .34, .24, MIDNIGHT, .1)
cushion((-2.07, .345, .34), .29, .20, VIOLET, -.42)
cushion((-2.27, .25, -.36), .27, .18, PEARL, .2, math.radians(-62))
LEVEL.append((-2.2, .0, .62, .25, .012))
level_floor()

# --- 9. The window wall's columns start above the furniture ----------------------------------------
# The right one ran down through the filing cabinet. Both now hang on the wall: the foot of each column is
# raised, and closed underneath by a small gold corbel.
LIFT = .92
for o in [bpy.data.objects['Sky_Architecture_porcelain'], bpy.data.objects['Sky_Architecture_champagne gold']]:
    if not o.get('ks_columns_raised'):
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            if min(abs(p.x + 1.32), abs(p.x - 1.02)) < .17 and abs(p.y - 2.04) < .17 and p.z < .5:
                v.co = o.matrix_world.inverted() @ (p + Vector((0, 0, LIFT)))
        o['ks_columns_raised'] = True
for x in (-1.32, 1.02):
    part('gold', lathe([(0, -.07), (.018, -.066), (.03, -.05), (.05, -.036), (.095, -.014), (.112, 0), (0, 0)], (x, LIFT, -2.04), 24))

# --- 10. The light switch: on the door wall by the handle (CeilingSwitch in RoomProps.tsx draws the plate) ---
bpy.data.objects['ks_ceiling_switch'].location = (-.49, -2.115, 1.2)

# --- Join: one mesh per material under one root ---------------------------------------------------
bpy.context.view_layer.update()
root = bpy.data.objects.new('Dressing', None); bpy.context.collection.objects.link(root)
count = sum(len(v) for v in parts.values())
for mat, items in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in items:
        o.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
    if len(items) > 1:
        bpy.ops.object.join()
    o = items[0]
    o.name = o.data.name = 'Dressing_' + mat.capitalize()
    if mat == 'cloth':
        attrs = o.data.color_attributes; attrs.active_color_name = 'Tone'; attrs.render_color_index = attrs.active_color_index
    o.parent = root
bpy.context.view_layer.update()
triangles = sum(len(p.vertices) - 2 for o in root.children for p in o.data.polygons)

bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
out = ROOT / 'public' / 'room' / 'sky-castle' / 'sky-castle.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False,
                          export_lights=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
print('SKY_CASTLE_DRESSING', count, 'parts in', len(parts), 'meshes,', triangles, 'triangles,', out.stat().st_size, 'bytes')
