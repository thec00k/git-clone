"""Room dressing for Neon City (owner, 2026-12-23: "I still feel like I'm in an empty box").
A few large moves that carry their own value contrast in a dark room (a patterned rug, a hung duct, a
glyph sign, posters), then a small number of hero pieces. One more pass on cyberpunk.blend; safe to re-run:

    python3 art/cyberpunk/generate-textures.py        (only when the pictures change)
    blender -b --factory-startup -P art/cyberpunk/dressing.py
    python3 art/pipeline/shrink-textures.py public/room/cyberpunk/cyberpunk.glb
    node scripts/publish-cyberpunk.mjs

All coordinates are Three.js metres (x, y up, z); everything is static and nothing here is interactive.
  Semantic_Rug_oatmeal_linen   the rug. It keeps the default rug's name, so choosing another rug swaps it out.
  Neon_Dressing                everything else that always shows
  Neon_Dressing_Coat           jacket and bag by the door; hidden while a poster hangs there (NeonAtmosphere.tsx)
Parts are joined into one mesh per root and material to keep the draw count low.
"""
import bpy, bmesh, json, math, random
from pathlib import Path
from mathutils import Vector, Matrix

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
if not bpy.data.filepath:
    bpy.ops.wm.open_mainfile(filepath=str(HERE / 'cyberpunk.blend'))
random.seed(1223)
TEX = HERE / 'textures'
SHEET = json.loads((TEX / 'prints-sheet.json').read_text())
SHEET, SHEET_SIZE = SHEET['pictures'], SHEET['size']
M = bpy.data.materials

# --- 0. Start clean: drop an earlier run's objects, the old plain rug, and what only they used ------
for o in [o for o in bpy.data.objects if o.name.startswith(('Neon_Dressing', 'Semantic_Rug_oatmeal_linen', 'Semantic_Rug_terracotta'))]:
    bpy.data.objects.remove(o, do_unlink=True)
for m in [m for m in M if m.name.startswith('Neon Dressing')]:
    M.remove(m)
for i in [i for i in bpy.data.images if i.name.startswith('Neon Dressing')]:
    bpy.data.images.remove(i)

# --- 0b. Room in the triangle budget -------------------------------------------------------------
# The old 3D skyline behind the window (it shows until the dot-grid window has painted) is closed tubes and
# slabs. Faces that point away from every place the camera can stand are never drawn, so they go.
EYE_LO, EYE_HI = (-2.3, 0, -2.25), (2.3, 3.0, 2.1)
culled = 0
for name in ('Neon_Static_Neon Cyan', 'Neon_Static_Neon Magenta', 'Neon_Static_Neon Amber'):
    o = bpy.data.objects[name]; bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    mw = o.matrix_world; n3 = mw.to_3x3(); seen = set(); drop = []; shared = {}
    key = lambda e: frozenset(tuple(round(c, 4) for c in v.co) for v in e.verts)  # the batches are not welded
    for f in bm.faces:
        for e in f.edges:
            shared.setdefault(key(e), []).append(f)
    for f in bm.faces:
        if f.index in seen:
            continue
        stack = [f]; seen.add(f.index); comp = []
        while stack:
            a = stack.pop(); comp.append(a)
            for e in a.edges:
                for b in shared[key(e)]:
                    if b.index not in seen:
                        seen.add(b.index); stack.append(b)
        if max(-(mw @ v.co).y for g in comp for v in g.verts) > -2.3 or any(len(shared[key(e)]) != 2 for g in comp for e in g.edges):
            continue  # in the room, or an open shape whose back can be seen
        for g in comp:
            c = mw @ g.calc_center_median(); n = (n3 @ g.normal).normalized()
            w, wn = (c.x, c.z, -c.y), (n.x, n.z, -n.y)
            if sum((EYE_HI[i] if wn[i] > 0 else EYE_LO[i]) * wn[i] for i in range(3)) <= sum(w[i] * wn[i] for i in range(3)):
                drop.append(g)
    culled += sum(len(g.verts) - 2 for g in drop)
    bmesh.ops.delete(bm, geom=drop, context='FACES'); bm.to_mesh(o.data); bm.free()


def xyz(p):
    return (p[0], -p[2], p[1])


def lin(h, k=1.0):
    """'#rrggbb' swatch -> linear colour for the 'Tone' attribute."""
    return tuple(k * (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


# --- Materials: two that take their colour from each part's 'Tone' attribute, two with pictures ----
def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def toned(name, rough, two_sided):
    m = M.new('Neon Dressing ' + name); m.use_nodes = True; p = principled(m)
    p.inputs['Roughness'].default_value = rough; m.use_backface_culling = not two_sided
    tone = m.node_tree.nodes.new('ShaderNodeVertexColor'); tone.layer_name = 'Tone'
    m.node_tree.links.new(tone.outputs['Color'], p.inputs['Base Color'])
    return m


def pictured(name, image, rough, glow=None):
    m = M.new('Neon Dressing ' + name); m.use_nodes = True; p = principled(m)
    p.inputs['Roughness'].default_value = rough
    for file, socket in [(image, 'Base Color'), (glow, 'Emission Color')]:
        if file:
            tex = m.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(TEX / file)); tex.image.pack()
            tex.image.name = 'Neon Dressing ' + file
            m.node_tree.links.new(tex.outputs['Color'], p.inputs[socket])
    if glow:
        p.inputs['Emission Strength'].default_value = 1
    return m


MAT = {
    'gloss': toned('Gloss', .42, False),    # painted metal, enamel, plastic, glazed pot
    'matte': toned('Matte', .86, True),     # leaves, card, cloth, rubber
    'rug': pictured('Rug', 'rug-color.jpg', .96),
    'prints': pictured('Prints', 'prints-color.jpg', .8, 'prints-glow.jpg'),
}
WHITE = (1, 1, 1)
TONED = ('gloss', 'matte')
parts = {}


# --- Geometry helpers. Every helper returns a bmesh in web coordinates. --------------------------
def part(root, mat, bm, tone=WHITE, uv=None, angle=40):
    """File a finished bmesh under (root, material). `tone` and `uv` are constants or functions of the vertex position;
    a bmesh that already carries 'Tone' or 'MaterialUV' keeps it. Edges under `angle` shade smooth."""
    uvl = bm.loops.layers.uv.get('MaterialUV')
    if mat in TONED:
        if uvl:
            bm.loops.layers.uv.remove(uvl)
        col = bm.loops.layers.float_color.get('Tone')
        if not col:
            col = bm.loops.layers.float_color.new('Tone')
            for f in bm.faces:
                for loop in f.loops:
                    loop[col] = (*(tone(loop.vert.co) if callable(tone) else tone), 1)
    elif uv:
        uvl = uvl or bm.loops.layers.uv.new('MaterialUV')
        for f in bm.faces:
            for loop in f.loops:
                loop[uvl].uv = uv(loop.vert.co)
    for f in bm.faces:
        f.smooth = True
    for v in bm.verts:
        v.co = xyz(v.co)
    me = bpy.data.meshes.new('Dressing'); bm.to_mesh(me); bm.free()
    me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new('Dressing', me); bpy.context.collection.objects.link(o)
    me.materials.append(MAT[mat])
    parts.setdefault((root, mat), []).append(o)


def turn(bm, roty=0, rotz=0, rotx=0, about=(0, 0, 0)):
    rot = Matrix.Rotation(roty, 3, 'Y') @ Matrix.Rotation(rotz, 3, 'Z') @ Matrix.Rotation(rotx, 3, 'X')
    bmesh.ops.rotate(bm, cent=about, matrix=rot, verts=bm.verts)
    return bm


def move(bm, d):
    bmesh.ops.translate(bm, vec=d, verts=bm.verts)
    return bm


def box(c, s, r=0, roty=0, seg=2, rotz=0, rotx=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    return move(turn(bm, roty, rotz, rotx), c)


def lathe(profile, c=(0, 0, 0), seg=24):
    """Turned shape about the y axis from (radius, height) pairs, bottom to top. A zero radius closes an end."""
    bm = bmesh.new(); rings = []
    for r, y in profile:
        if r <= 0:
            rings.append([bm.verts.new((c[0], c[1] + y, c[2]))])
        else:
            rings.append([bm.verts.new((c[0] + r * math.cos(k * math.tau / seg), c[1] + y, c[2] + r * math.sin(k * math.tau / seg))) for k in range(seg)])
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


def sheet(name):
    """UV rectangle of a picture on the print sheet, as four corners: bl, br, tr, tl."""
    px, py, w, h = SHEET[name]; W, H = SHEET_SIZE
    u0, u1, v0, v1 = (px + .5) / W, (px + w - .5) / W, 1 - (py + h - .5) / H, 1 - (py + .5) / H
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def quad(corners, uvs):
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('MaterialUV')
    f = bm.faces.new([bm.verts.new(c) for c in corners])
    for loop, uv in zip(f.loops, uvs):
        loop[uvl].uv = uv
    return bm


def picture(root, name, origin, right, up, w, h):
    """A flat picture from the sheet: `origin` is its centre, `right` and `up` its unit axes as seen by the viewer."""
    o, r, u = Vector(origin), Vector(right) * w / 2, Vector(up) * h / 2
    part(root, 'prints', quad([o - r - u, o + r - u, o + r + u, o - r + u], sheet(name)))


# --- 1. Rug: 2.64 x 2.16 m under the chair, the desk's front legs and the middle of the room -------
RUG = (-1.22, 1.42, -1.46, .70)  # x0, x1, z0, z1
FLOOR = .014  # top of the deck planks
def rug_point(u, v):
    x = RUG[0] + (RUG[1] - RUG[0]) * u; z = RUG[2] + (RUG[3] - RUG[2]) * v
    rim = min(u, 1 - u, v, 1 - v)
    return (x, FLOOR + .011 * min(1, rim / .012) ** .5 + .0012 * math.sin(x * 9.1 + z * 3.3) * math.sin(z * 7.7), z)
bm = grid(16, 12, rug_point); uvl = bm.loops.layers.uv['MaterialUV']
for f in bm.faces:
    for loop in f.loops:
        loop[uvl].uv = (loop[uvl].uv.x, 1 - loop[uvl].uv.y)  # the picture's top lies toward the window
bmesh.ops.reverse_faces(bm, faces=bm.faces)
part('Rug', 'rug', bm, angle=180)
# Knotted warp ends on the two short sides, in the binding's bone.
bm = bmesh.new(); uvl = bm.loops.layers.uv.new('MaterialUV')
for x0, out in [(RUG[0], -1), (RUG[1], 1)]:
    z = RUG[2] + .012
    while z < RUG[3] - .012:
        length = random.uniform(.045, .06); skew = random.uniform(-.008, .008); w = .0045
        f = bm.faces.new([bm.verts.new(p) for p in [(x0, FLOOR + .004, z - w), (x0, FLOOR + .004, z + w), (x0 + out * length, FLOOR + .0015, z + skew + w * .5), (x0 + out * length, FLOOR + .0015, z + skew - w * .5)][::out]])
        for loop in f.loops:
            loop[uvl].uv = (.5, 1 - 21 / 832)  # the bone line in the binding
        z += random.uniform(.013, .017)
part('Rug', 'rug', bm)

# --- 2. Hung duct: along the right wall above the bookshelf, round the corner and over the door ----
# It hangs 18 cm off the walls on drop rods, so the corner neon and the ceiling ring run behind and above it.
# It stops short of the left wall, where the corner neon stands.
DX, DY, DZ, DW, DH = 2.17, 2.70, 1.87, .30, .26
STEEL, STEEL_LIGHT, SHADOW = lin('#7b8399'), lin('#9aa1b6'), lin('#0c0d16')
def duct(a, b, along, shade):
    """One length between two joints, with a flange at `a`. `along` is 'z' (right wall) or 'x' (door wall)."""
    mid, run = (a + b) / 2, abs(b - a) - .004
    if along == 'z':
        part('Neon_Dressing', 'gloss', box((DX, DY, mid), (DW, DH, run), .012), tone=tuple(c * shade for c in STEEL))
        part('Neon_Dressing', 'gloss', box((DX, DY, a), (DW + .05, DH + .05, .026), .005, seg=1), tone=STEEL_LIGHT)
    else:
        part('Neon_Dressing', 'gloss', box((mid, DY, DZ), (run, DH, DW), .012), tone=tuple(c * shade for c in STEEL))
        part('Neon_Dressing', 'gloss', box((a, DY, DZ), (.026, DH + .05, DW + .05), .005, seg=1), tone=STEEL_LIGHT)
def hanger(x, z, along, top):
    sx, sz = (DW + .1, .04) if along == 'z' else (.04, DW + .1)
    part('Neon_Dressing', 'gloss', box((x, DY - DH / 2 - .008, z), (sx, .012, sz), .003, seg=1), tone=STEEL_LIGHT)
    for s in (-1, 1):
        px, pz = (x + s * (DW / 2 + .035), z) if along == 'z' else (x, z + s * (DW / 2 + .035))
        part('Neon_Dressing', 'gloss', sweep([(px, DY - DH / 2 - .012, pz), (px, top, pz)], .005, 6), tone=STEEL, angle=80)
def grille(c, along, length):
    """Louvred grille on the room side of a run, centred at `c` along it."""
    def place(bm):  # built for the right-wall run, whose room side faces -x
        return move(bm, (DX, DY, c)) if along == 'z' else move(turn(bm, roty=-math.pi / 2), (c, DY, DZ))
    part('Neon_Dressing', 'gloss', place(box((-DW / 2 - .004, 0, 0), (.012, .19, length), .004, seg=1)), tone=STEEL_LIGHT)
    part('Neon_Dressing', 'matte', place(box((-DW / 2 - .0105, 0, 0), (.002, .15, length - .04))), tone=SHADOW)
    for k in range(6):
        part('Neon_Dressing', 'gloss', place(box((-DW / 2 - .016, -.0625 + k * .025, 0), (.022, .004, length - .04), rotz=-.6)), tone=STEEL_LIGHT)
for (a, b), shade in zip([(-2.125, -1.62), (-1.62, -.55), (-.55, .52), (.52, DZ - .19)], (.94, 1.04, .98, 1.06)):
    duct(a, b, 'z', shade)
part('Neon_Dressing', 'gloss', box((DX, DY, DZ), (DW + .04, DH + .04, DW + .04), .014), tone=tuple(c * .9 for c in STEEL))  # the corner box
for (a, b), shade in zip([(DX - DW / 2 - .02, .93), (.93, -.3), (-.3, -1.02)], (1.0, .93, 1.05)):
    duct(a, b, 'x', shade)
part('Neon_Dressing', 'gloss', box((-1.02, DY, DZ), (.026, DH + .05, DW + .05), .005, seg=1), tone=STEEL_LIGHT)  # end cap
hanger(DX, -1.42, 'z', 3.04); hanger(DX, 1.2, 'z', 3.15); hanger(1.3, DZ, 'x', 3.15); hanger(-.66, DZ, 'x', 3.15)
grille(-.03, 'z', .62); grille(.32, 'x', .5)

# --- 3. Glyph sign on the window wall, between the window and the honeycomb lights -----------------
SX, SY, SW, SH, WALL_W = 1.29, 1.98, .27, 1.06, -2.13
ENAMEL, ALLOY = lin('#1d1a33'), lin('#8f93ad')
part('Neon_Dressing', 'gloss', box((SX, SY, WALL_W + .06), (SW, SH, .07), .008), tone=ENAMEL)
for dx, dy, sx, sy in [(0, SH / 2 - .008, SW, .016), (0, -SH / 2 + .008, SW, .016), (SW / 2 - .008, 0, .016, SH), (-SW / 2 + .008, 0, .016, SH)]:
    part('Neon_Dressing', 'gloss', box((SX + dx, SY + dy, WALL_W + .097), (sx, sy, .012), .004, seg=1), tone=ALLOY)
picture('Neon_Dressing', 'sign', (SX, SY, WALL_W + .0965), (1, 0, 0), (0, 1, 0), SW - .03, SH - .03)
for y in (SY - .36, SY + .36):
    part('Neon_Dressing', 'gloss', box((SX, y, WALL_W + .0125), (.09, .05, .025), .004, seg=1), tone=ALLOY)
part('Neon_Dressing', 'gloss', lathe([(.016, 0), (.016, .03), (.011, .036)], (SX, SY + SH / 2, WALL_W + .045), 10), tone=ALLOY)
part('Neon_Dressing', 'gloss', sweep([(SX, SY + SH / 2 + .03, WALL_W + .045), (SX, 3.14, WALL_W + .045)], .009, 8), tone=STEEL, angle=80)
for y in (2.72, 3.0):
    part('Neon_Dressing', 'gloss', box((SX, y, WALL_W + .03), (.05, .022, .06), .004, seg=1), tone=STEEL_LIGHT)

# --- 4. Conduit along the top of the left wall, with a junction box feeding the map ----------------
WALL_L = -2.5
CX = WALL_L + .03
for y, z1 in [(2.80, -.28), (2.86, -.28)]:
    part('Neon_Dressing', 'gloss', sweep([(CX, y, 2.125), (CX, y, z1)], .011, 8, up=(1, 0, 0)), tone=STEEL, angle=80)
part('Neon_Dressing', 'gloss', sweep([(CX, 2.83, -.42), (CX, 2.83, -2.125)], .011, 8, up=(1, 0, 0)), tone=STEEL, angle=80)
part('Neon_Dressing', 'gloss', box((WALL_L + .038, 2.83, -.35), (.075, .19, .15), .008), tone=STEEL_LIGHT)
part('Neon_Dressing', 'gloss', box((WALL_L + .078, 2.83, -.35), (.006, .15, .11), .003, seg=1), tone=STEEL)
part('Neon_Dressing', 'gloss', sweep([(CX, 2.735, -.35), (CX, 2.50, -.35)], .011, 8, up=(1, 0, 0)), tone=STEEL, angle=80)
for z in (1.75, .95, .15, -1.1, -1.9):
    for y in ((2.80, 2.86) if z > -.28 else (2.83,)):
        part('Neon_Dressing', 'gloss', box((WALL_L + .022, y, z), (.044, .034, .022), .004, seg=1), tone=STEEL_LIGHT)

# --- 5. Posters on the left wall above the beanbag --------------------------------------------------
def poster(name, zc, yc, w, h, tilt, out, curl=.014, tape='tt'):
    """Paper on the left wall facing the room: bottom corners lift a little. `tape` says which corners are taped."""
    u0, v0 = sheet(name)[0]; u1, v1 = sheet(name)[2]
    def point(u, v):
        a, b = (u - .5) * w, (v - .5) * h
        lift = curl * (max(0, abs(2 * u - 1) - .55) / .45) ** 2 * (max(0, .45 - v) / .45) ** 2
        bulge = .003 * math.sin(u * math.pi * 2 + zc * 9) * math.sin(v * math.pi)
        return (WALL_L + out + lift + bulge, yc + a * math.sin(tilt) + b * math.cos(tilt), zc - a * math.cos(tilt) + b * math.sin(tilt))
    bm = grid(8, 8, point); uvl = bm.loops.layers.uv['MaterialUV']
    for f in bm.faces:
        for loop in f.loops:
            loop[uvl].uv = (u0 + (u1 - u0) * loop[uvl].uv.x, v0 + (v1 - v0) * loop[uvl].uv.y)
    part('Neon_Dressing', 'prints', bm, angle=180)
    for (u, v), on in zip([(.06, .97), (.94, .97), (.06, .03), (.94, .03)], tape.ljust(4, ' ')):
        if on == 't':
            c = Vector(point(u, v)) + Vector((.0015, 0, 0)); spin = tilt + random.uniform(-.5, .5) + (.8 if u < .5 else -.8)
            r, up = Vector((0, math.sin(spin), -math.cos(spin))), Vector((0, math.cos(spin), math.sin(spin)))
            picture('Neon_Dressing', 'tape', c, r, up, .075, .026)
# The big one lies flat; the two that overlap it hang a few millimetres further out.
poster('poster_sun', 1.40, 2.02, .74, 1.05, .018, .004, curl=0, tape='tttt')
poster('poster_glyph', 1.70, 1.42, .48, .64, -.045, .014, curl=.02)
poster('flyer', 1.85, 2.22, .26, .365, .07, .013, curl=.012)

# --- 6. Equipment cases under the map, with one live status panel -----------------------------------
RUBBER = lin('#14151c')
def case(root, c, size, tone, roty=0, latches=(-.25, .25), lid=.3):
    """Flight case: `c` is the centre of its underside, size (depth x, height, length z), lid seam `lid` of the way down."""
    d, h, w = size; seam = h * (1 - lid)
    def place(bm):
        return move(turn(bm, roty=roty), c)
    part(root, 'gloss', place(box((0, seam / 2 - .002, 0), (d, seam - .004, w), .012)), tone=tone)
    part(root, 'gloss', place(box((0, (seam + h) / 2 + .002, 0), (d, h - seam - .004, w), .012)), tone=tone)
    part(root, 'matte', place(box((0, seam, 0), (d - .012, .012, w - .012))), tone=RUBBER)
    for sx in (-1, 1):
        for sy in (0, 1):
            for sz in (-1, 1):
                part(root, 'gloss', place(box((sx * (d / 2 - .016), sy * h + (.5 - sy) * .036, sz * (w / 2 - .016)), (.04, .04, .04), .011)), tone=ALLOY)
    for k in latches:
        part(root, 'gloss', place(box((d / 2 + .003, seam, k * w), (.01, .06, .04), .003, seg=1)), tone=ALLOY)
    grip = [(d / 2 + .004 + .028 * math.sin(a), seam - .1, .07 * math.cos(a)) for a in [i * math.pi / 8 for i in range(9)]]
    part(root, 'matte', place(sweep(grip, .008, 6)), tone=RUBBER, angle=80)
CASE_X = -2.265  # back clear of the wainscot battens, front short of the walking line
case('Neon_Dressing', (CASE_X, .03, -.02), (.30, .34, .92), lin('#4a56a6'))
for dx in (-.1, .1):
    for dz in (-.38, .38):
        part('Neon_Dressing', 'matte', lathe([(.022, 0), (.026, .004), (.026, .03)], (CASE_X + dx, 0, -.02 + dz), 10), tone=RUBBER)
B = (CASE_X - .005, .37, -.2); B_TURN = .07
case('Neon_Dressing', B, (.27, .25, .56), lin('#b9b7c9'), roty=B_TURN, latches=(-.3, .3), lid=.22)
f = Vector((math.cos(B_TURN), 0, -math.sin(B_TURN))); r = Vector((math.sin(B_TURN), 0, math.cos(B_TURN)))
picture('Neon_Dressing', 'panel', Vector(B) + f * .1365 + Vector((0, .075, 0)), -r, (0, 1, 0), .3, .061)
case('Neon_Dressing', (CASE_X + .03, 0, -.80), (.2, .46, .34), lin('#d9922e'), roty=-.16, latches=(0,), lid=.25)
picture('Neon_Dressing', 'label_stencil', Vector((CASE_X + .03, .15, -.80)) + Vector((math.cos(-.16), 0, math.sin(.16))) * .1015, (math.sin(.16), 0, -math.cos(.16)), (0, 1, 0), .15, .096)
# Two magazines on the long case's free end.
for k, (name, spin, dz) in enumerate([('magazine_b', .32, .0), ('magazine_a', -.12, .012)]):
    c = Vector((CASE_X + .005, .372 + k * .007, .27 + dz))
    part('Neon_Dressing', 'matte', box(c + Vector((0, .003, 0)), (.2, .006, .28), roty=spin), tone=lin('#d8d2c2'))
    picture('Neon_Dressing', name, c + Vector((0, .0065, 0)), (math.sin(spin), 0, math.cos(spin)), (math.cos(spin), 0, -math.sin(spin)), .28, .2)

# --- 7. On top of the bookshelf (y 1.862, z -1.06..0.38 once the runtime has slid it): archive boxes --
TOP = 1.863
CARD, CARD_PINK, CARD_BLUE = lin('#cfc8b8'), lin('#a8456a'), lin('#3d4a80')
def filebox(c, size, tone, roty, label=None):
    """Card archive box with a lid: `c` is the centre of its underside, size (depth x, height, length z)."""
    d, h, w = size
    part('Neon_Dressing', 'matte', move(turn(box((0, (h - .05) / 2, 0), (d, h - .05, w), .004, seg=1), roty=roty), c), tone=tone)
    part('Neon_Dressing', 'matte', move(turn(box((0, h - .035, 0), (d + .012, .07, w + .012), .005, seg=1), roty=roty), c), tone=tuple(v * .86 for v in tone))
    if label:
        f = Vector((-math.cos(roty), 0, math.sin(roty)))  # the face toward the room
        picture('Neon_Dressing', label, Vector(c) + f * (d / 2 + .001) + Vector((0, (h - .07) / 2, 0)), (f.z, 0, -f.x), (0, 1, 0), .15, .093)
filebox((2.19, TOP, -.82), (.25, .23, .37), CARD, .04, 'label_bone')
filebox((2.185, TOP + .23, -.80), (.23, .17, .33), CARD_PINK, -.16)
filebox((2.19, TOP, -.33), (.25, .27, .35), CARD_BLUE, -.09, 'label_stencil')
# Rolled drawings lying beside the boxes.
for k, (dx, dy, length, tone, skew) in enumerate([(-.035, .031, .52, '#d8d2c2', .04), (.04, .031, .46, '#c9c2b0', -.03), (.0, .086, .5, '#e0aab9', .09)]):
    z0 = .13 - length / 2 + .02 * k; a = Vector((2.19 + dx - skew * length / 2, TOP + dy, z0)); b = Vector((2.19 + dx + skew * length / 2, TOP + dy, z0 + length))
    part('Neon_Dressing', 'matte', sweep([a, b], .031, 10, up=(1, 0, 0)), tone=lin(tone), angle=80)
    part('Neon_Dressing', 'matte', sweep([a - (b - a).normalized() * .001, a + (b - a).normalized() * .004], .024, 10, up=(1, 0, 0)), tone=SHADOW, angle=80)
    part('Neon_Dressing', 'matte', sweep([a.lerp(b, .5) - Vector((0, 0, .006)), a.lerp(b, .5) + Vector((0, 0, .006))], .0325, 10, up=(1, 0, 0)), tone=lin('#43c9cf', .7), angle=80)

# --- 8. One living thing: a snake plant in a glazed pot, in the corner by the pink neon -------------
# It stays under 1.45 m: the photo clothesline crosses this corner at 2.25 m.
POT = (-2.19, 0, -1.80); POT_H = .42
part('Neon_Dressing', 'matte', lathe([(0, 0), (.125, 0), (.13, .006), (.13, .028), (0, .028)], POT, 22), tone=RUBBER)
part('Neon_Dressing', 'gloss', lathe([(0, .028), (.118, .028), (.128, .04), (.1398, .165), (.1402, .168), (.162, POT_H - .02), (.168, POT_H - .008), (.166, POT_H), (.152, POT_H), (.148, POT_H - .03), (0, POT_H - .03)], POT, 26),
     tone=lambda co: lin('#b0456f') if co[1] < .166 else (lin('#d9d3c6', .5) if co[1] > POT_H - .035 and math.hypot(co[0] - POT[0], co[2] - POT[2]) < .15 else lin('#d9d3c6')))
part('Neon_Dressing', 'matte', lathe([(0, POT_H - .028), (.149, POT_H - .03)], POT, 14), tone=lin('#1c1712'))
LEAF, LEAF_DARK, MARGIN = lin('#3f9a6c'), lin('#2a7257'), lin('#d6dc8c')
leaves = bmesh.new(); tone = leaves.loops.layers.float_color.new('Tone')
for k in range(21):
    inner = k < 7  # the young leaves stand straight in the middle, older ones lean out
    a = k * 2.399 + random.uniform(-.25, .25); length = random.uniform(.8, 1.0) if inner else random.uniform(.5, .88)
    lean = random.uniform(.03, .1) if inner else random.uniform(.14, .34); width = random.uniform(.085, .11); twist = random.uniform(-1.1, 1.1); bend = random.uniform(-.12, .2)
    out = Vector((math.cos(a), 0, math.sin(a))); base = Vector((POT[0], POT_H - .04, POT[2])) + out * (.02 if inner else random.uniform(.05, .1))
    rows = []; phase = random.uniform(0, 6)
    for i in range(12):
        t = i / 11
        p = base + out * length * (math.sin(lean) * t + bend * t * t * .5) + Vector((0, length * math.cos(lean) * t * (1 - .06 * t), 0))
        # Leaves bend where they meet the two walls.
        p.x = max(WALL_L + .1, p.x); p.z = max(WALL_W + .1, p.z)
        w = width * (.6 + .4 * math.sin(math.pi * t ** .8)) * min(1, (1 - t) / .2) ** .75
        across = Matrix.Rotation(a + math.pi / 2 + twist * t, 3, 'Y') @ Vector((1, 0, 0)); fold = across.cross(Vector((0, 1, 0)))
        rows.append(([leaves.verts.new(p + across * w / 2 * s + fold * w * .16 * (abs(s) - .5)) for s in (-1, -.72, 0, .72, 1)], t))
    for (r0, t0), (r1, t1) in zip(rows, rows[1:]):
        for j in range(4):
            f = leaves.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
            for loop, t in zip(f.loops, (t0, t0, t1, t1)):
                band = .5 + .5 * math.sin(t * 30 + phase + .9 * math.sin(t * 11 + phase))
                c = MARGIN if j in (0, 3) else tuple(d + (l - d) * band for d, l in zip(LEAF_DARK, LEAF))
                loop[tone] = (*(v * (.45 + .55 * min(1, loop.vert.co.y / .9)) for v in c), 1)  # darker down in the pot
part('Neon_Dressing', 'matte', leaves, angle=180)

# --- 9. By the door: a rain jacket on a hook rail and a courier bag on the floor ---------------------
# RoomPoster.tsx hangs the optional poster on this stretch of wall, so this set yields to it.
WALL_B = 2.13
part('Neon_Dressing_Coat', 'gloss', box((1.16, 1.86, WALL_B - .012), (.62, .07, .024), .006), tone=ENAMEL)
for x in (.93, 1.08, 1.27, 1.39):
    part('Neon_Dressing_Coat', 'gloss', sweep(spline([(x, 1.865, WALL_B - .024), (x, 1.84, WALL_B - .08), (x, 1.822, WALL_B - .11), (x, 1.836, WALL_B - .135), (x, 1.868, WALL_B - .14)], 4), .0055, 6), tone=ALLOY, angle=80)
COAT, CTR = lin('#dc9a2a'), 1.27
levels = [(1.83, .03, .028), (1.79, .075, .045), (1.74, .16, .058), (1.67, .21, .066), (1.58, .225, .068), (1.25, .222, .064), (.98, .245, .075)]
def coat_point(u, v):
    y = 1.83 - (1.83 - .98) * v ** 1.25
    i = max(k for k in range(len(levels) - 1) if levels[k][0] >= y); (y0, a0, b0), (y1, a1, b1) = levels[i], levels[i + 1]
    t = (y0 - y) / (y0 - y1); t = t * t * (3 - 2 * t); a = a0 + (a1 - a0) * t; b = b0 + (b1 - b0) * t
    th = u * math.tau; c, s = math.cos(th), math.sin(th)
    fold = 1 + (.045 + .09 * v) * v * math.sin(7 * th + 2 * v + 1) * (.4 + .6 * abs(s))
    sx = math.copysign(abs(c) ** .75, c); sz = math.copysign(abs(s) ** .75, s)
    return (CTR + a * sx * fold, y, WALL_B - .006 - b + b * sz * fold - (.012 * v if s < -.9 else 0))
def cloth(bm, colour, out=0, at=lambda u, v: (u, v)):
    """Tone a coat_point surface: fold valleys and the wall side go darker. Trim gives `at` (its place on the coat) and `out` (its lift)."""
    uvl = bm.loops.layers.uv['MaterialUV']; tone = bm.loops.layers.float_color.new('Tone')
    for f in bm.faces:
        for loop in f.loops:
            u, v = at(*loop[uvl].uv); th = u * math.tau
            k = (.62 + .38 * (.5 - .5 * math.sin(th))) * (1 - .3 * v * max(0, -math.sin(7 * th + 2 * v + 1))) * (1 - .12 * v)
            loop[tone] = (*(c * k for c in colour), 1)
    if out:
        for vert in bm.verts:
            vert.co += Vector((vert.co.x - CTR, 0, vert.co.z - (WALL_B - .07))).normalized() * out
    return bm
part('Neon_Dressing_Coat', 'matte', cloth(grid(40, 20, coat_point), COAT), angle=180)
flap = lambda u, v: (.735 + .03 * u, .04 + .96 * v)
part('Neon_Dressing_Coat', 'matte', cloth(grid(2, 20, lambda u, v: coat_point(*flap(u, v))), tuple(c * .8 for c in COAT), .004, flap), angle=180)
band = lambda u, v: (u, .8 + .06 * v)
part('Neon_Dressing_Coat', 'matte', cloth(grid(40, 1, lambda u, v: coat_point(*band(u, v))), lin('#c9ced9'), .003, band), angle=180)
for u0 in (.59, .84):
    pocket = lambda u, v: (u0 + .07 * u, .55 + .05 * v)
    part('Neon_Dressing_Coat', 'matte', cloth(grid(3, 1, lambda u, v: coat_point(*pocket(u, v))), tuple(c * .78 for c in COAT), .005, pocket), angle=180)
for s in (-1, 1):
    arm = spline([(CTR + s * .185, 1.69, WALL_B - .064), (CTR + s * .225, 1.56, WALL_B - .089), (CTR + s * .245, 1.32, WALL_B - .099), (CTR + s * .238, 1.12, WALL_B - .089)], 4)
    part('Neon_Dressing_Coat', 'matte', sweep(arm, [.05 + .008 * math.sin(i * .6) for i in range(len(arm) - 1)] + [.047], 10, flat=.62, up=(0, 0, 1)), tone=tuple(c * .92 for c in COAT), angle=80)
    part('Neon_Dressing_Coat', 'matte', sweep([(CTR + s * .238, 1.135, WALL_B - .089), (CTR + s * .237, 1.09, WALL_B - .088)], .052, 10, flat=.64, up=(0, 0, 1)), tone=lin('#2a2d3a'), angle=80)
hood = [(CTR + .1 * math.cos(k * math.tau / 18), 1.775 + .03 * math.sin(k * math.tau / 18), WALL_B - .06 + .052 * math.sin(k * math.tau / 18)) for k in range(18)]
part('Neon_Dressing_Coat', 'matte', sweep(hood, .028, 8, closed=True, flat=.55), tone=tuple(c * .9 for c in COAT), angle=80)
# Courier bag leaning on the wall under the rail's free hooks.
BAG, FLAP = lin('#2f3566'), lin('#3d4a80')
def bag(bm):
    return move(turn(bm, rotx=-.14), (.93, 0, WALL_B - .15))
part('Neon_Dressing_Coat', 'matte', bag(box((0, .19, 0), (.36, .38, .16), .05, seg=4)), tone=BAG)
part('Neon_Dressing_Coat', 'matte', bag(box((0, .29, -.078), (.375, .2, .03), .012, seg=3)), tone=FLAP)
for x in (-.09, .09):
    part('Neon_Dressing_Coat', 'matte', bag(box((x, .25, -.096), (.026, .2, .006), .002, seg=1)), tone=lin('#43c9cf', .8))
    part('Neon_Dressing_Coat', 'gloss', bag(box((x, .19, -.1), (.036, .03, .008), .003, seg=1)), tone=ALLOY)
part('Neon_Dressing_Coat', 'matte', bag(sweep(spline([(-.16, .36, .03), (-.1, .5, .05), (.1, .5, .05), (.16, .36, .03)], 5), .012, 6, flat=.35)), tone=RUBBER, angle=80)

# --- Two things from earlier passes ---------------------------------------------------------------
# The mushroom bowl stands clear of the window frame's rounded corner, and the light switch is on the door
# wall by the handle (CeilingSwitch in RoomProps.tsx draws the plate).
for o in bpy.data.objects:
    if o.name.startswith('Neon_Mushroom') and not o.get('ks_clear_of_frame'):
        o.location.x -= .12; o['ks_clear_of_frame'] = True
bpy.data.objects['ks_ceiling_switch'].location = (-.49, -2.115, 1.2)

# --- Join: one mesh per root and material ---------------------------------------------------------
bpy.context.view_layer.update()
tris = 0
for root in sorted({r for r, _ in parts}):
    empty = None
    if root != 'Rug':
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
        o.name = o.data.name = 'Semantic_Rug_oatmeal_linen' if root == 'Rug' else root + '_' + mat.capitalize()
        if mat in TONED:
            attrs = o.data.color_attributes; attrs.active_color_name = 'Tone'; attrs.render_color_index = attrs.active_color_index
        if mat == 'gloss':  # large flat faces stay flat beside their bevels
            mod = o.modifiers.new('Weighted', 'WEIGHTED_NORMAL'); mod.keep_sharp = True; mod.weight = 100
            bpy.ops.object.modifier_apply(modifier=mod.name)
        o.parent = empty
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
bpy.context.view_layer.update()

bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
out = ROOT / 'public' / 'room' / 'cyberpunk' / 'cyberpunk.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False,
                          export_lights=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
print('NEON_DRESSING', sum(len(v) for v in parts.values()), 'parts joined into', len(parts), 'meshes,', tris, 'triangles; culled', culled, 'hidden skyline triangles;', out.stat().st_size, 'bytes')
