"""Room dressing for Beachfront (owner, 2026-12-23: the rooms "feel like an empty box").
A few large moves that separate the planes of the room (boarded walls, a white board ceiling, deeper
floorboards, a broad striped rug), then a small number of hero pieces: a potted palm, a longboard, a rattan
pendant, oars in a corner, a peg rail by the door, baskets and bottle glass. Runs on
art/beachfront/beachfront.blend after every earlier pass, and can be run again: it first removes what it
added before. All coordinates are Three.js metres (x, y up, z); everything is static and nothing is interactive.

    blender -b art/beachfront/beachfront.blend --factory-startup -P art/beachfront/dressing.py   (then save)
    npm run assets:refresh -- --room beachfront

Parts are joined into one mesh per material to keep the draw count low. Textures are drawn here with numpy
and packed into the .blend; nothing is downloaded.
"""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix

random.seed(1223)
M = bpy.data.materials
D = bpy.data.objects
PREFIX = 'Coastal dressing | '
UP = Vector((0, 1, 0))


def xyz(p):
    return (p[0], -p[2], p[1])


def lin(h):
    """'#rrggbb' swatch -> linear colour for the 'Tone' attribute."""
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


def shade(c, k):
    return tuple(v * k for v in c)


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# --- Start clean: remove what an earlier run added -------------------------------------------------
for o in [o for o in D if o.name.startswith('Dressing') or o.get('ks_dressing')]:
    me = o.data if o.type == 'MESH' else None
    D.remove(o, do_unlink=True)
    if me and not me.users:
        bpy.data.meshes.remove(me)
for m in [m for m in M if m.name.startswith(PREFIX)]:
    M.remove(m)
for i in [i for i in bpy.data.images if i.name.startswith(PREFIX)]:
    bpy.data.images.remove(i)


# --- Textures, drawn here ---------------------------------------------------------------------------
def image(name, rgb, colour=True):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(PREFIX + name, w, h, alpha=False)
    if not colour:
        img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], axis=2).astype(np.float32).ravel())
    img.file_format = 'PNG'; img.pack()
    return img


def normal_from(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(dx)], axis=-1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def noise(rng, shape, sx, sy, power=1.6):
    """Seamless noise; sx > sy gives features that run along x."""
    fy, fx = np.meshgrid(np.fft.fftfreq(shape[0]), np.fft.fftfreq(shape[1]), indexing='ij')
    spectrum = 1 / (np.sqrt((fx * sx) ** 2 + (fy * sy) ** 2) + 1e-3) ** power
    f = np.fft.ifft2(np.fft.fft2(rng.normal(0, 1, shape)) * spectrum).real
    return (f - f.mean()) / f.std()


def weave_tile():
    """Plain weave, 24 threads each way: jute, canvas, straw and sea-grass all take their colour from 'Tone'."""
    n, threads = 256, 24
    rng = np.random.default_rng(51)
    y, x = np.mgrid[0:n, 0:n] / n
    warp, weft = np.cos(x * threads * math.tau), np.cos(y * threads * math.tau)
    over = np.cos(x * threads * math.pi) * np.cos(y * threads * math.pi) > 0  # which thread lies on top
    height = np.where(over, .5 + .5 * warp, .5 + .5 * weft) * (.8 + .2 * np.where(over, weft, warp))
    slub = noise(rng, (n, n), 1, 14, 1.2) * .5 + noise(rng, (n, n), 14, 1, 1.2) * .5  # uneven hand-spun threads
    tone = np.clip(.80 + .16 * height + .035 * slub, 0, 1)
    return image('weave', np.repeat(tone[..., None], 3, axis=2)), image('weave relief', normal_from(height + .15 * slub, 2.2), False)


def board_tile():
    """Four painted boards, one above the other, with a shadow gap under each: 0.72 m tall, 2.88 m wide."""
    n = 512
    rng = np.random.default_rng(52)
    y, x = np.mgrid[0:n, 0:n] / n
    v = (y * 4) % 1
    gap = np.exp(-(np.minimum(v, 1 - v) / .028) ** 2)                 # the dark joint between two boards
    lip = np.exp(-((v - .06) / .035) ** 2) - np.exp(-((v - .94) / .035) ** 2)  # light catches the top edge
    board = np.floor(y * 4)
    drift = np.array([.0, -.03, .014, -.012])[board.astype(int)]     # each board a slightly different white
    grain = noise(rng, (n, n), 30, 2.5, 1.3)                          # brushed paint along the board
    joint = np.exp(-(((x + board * .37) % 1 - .5) / .0022) ** 2) * (1 - gap)  # one butt joint per board, staggered
    tone = np.clip(.955 + drift + .014 * grain - .40 * gap - .14 * joint + .012 * lip, 0, 1)
    height = .02 * grain - 1.0 * gap - .4 * joint
    return image('boards', np.repeat(tone[..., None], 3, axis=2)), image('boards relief', normal_from(height, 2.0), False)


def glaze_sheet():
    """One small sheet for the glossy things. Left half: the longboard's deck, tail at the bottom (a faded
    sea-glass tint, an off-centre cream band, two coral pinstripes, a cedar stringer). Right half: bottle glass."""
    h, w = 512, 256
    rng = np.random.default_rng(53)
    v, u = np.mgrid[0:h, 0:w]
    t = v / (h - 1); x = (u % 128) / 127 * 2 - 1
    rgb = np.empty((h, w, 3))
    sea, cream, coral, cedar = (np.array(lin(c)) for c in ('#7cb3a8', '#f0e8d4', '#cf7460', '#8f6d47'))
    deck = sea[None, None, :] * (.88 + .3 * t)[..., None]            # sun-bleached towards the nose
    def band(a, b):
        return ((x > a) & (x < b))[..., None]
    deck = np.where(band(.27, .55), cream, deck)
    deck = np.where(band(.60, .645) | band(.20, .235), coral * (.9 + .12 * t)[..., None], deck)
    deck = np.where(band(-.017, .017), cedar, deck)
    wear = noise(rng, (h, w), 3, 3, 2.0)[..., None]
    deck = deck * (1 + .035 * wear) * (1 - .22 * smooth_np(.86, 1.0, np.abs(x)))[..., None]
    glass = np.where((u < 192)[..., None], np.array(lin('#2d6a58')), np.array(lin('#86bfb4')))
    glass = glass * (.62 + .7 * t)[..., None] * (1 + .05 * wear)
    rgb[:] = np.clip(np.where((u < 128)[..., None], deck, glass), 0, 1)
    return image('glaze', np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055))  # stored as display values


def smooth_np(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- Materials: the room's own driftwood, plus five for the dressing -----------------------------
def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def toned(name, rough, tile=None, uv=None, bump=.5):
    """Colour comes from each part's 'Tone' attribute (COLOR_0 in the GLB), so one material serves many things."""
    m = M.new(PREFIX + name); m.use_nodes = True
    n = m.node_tree.nodes; l = m.node_tree.links; p = principled(m)
    p.inputs['Roughness'].default_value = rough
    tone = n.new('ShaderNodeVertexColor'); tone.layer_name = 'Tone'
    if not tile:
        l.new(tone.outputs['Color'], p.inputs['Base Color'])
        return m
    colour, relief = tile
    tex = n.new('ShaderNodeTexImage'); tex.image = colour
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
    l.new(tex.outputs['Color'], mix.inputs['A']); l.new(tone.outputs['Color'], mix.inputs['B']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    nrm = n.new('ShaderNodeTexImage'); nrm.image = relief
    nm = n.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = bump
    l.new(nrm.outputs['Color'], nm.inputs['Color']); l.new(nm.outputs['Normal'], p.inputs['Normal'])
    if uv:  # the shell keeps its 'KeepsakeDetail' layer
        for t in (tex, nrm):
            node = n.new('ShaderNodeUVMap'); node.uv_map = uv; l.new(node.outputs['UV'], t.inputs['Vector'])
        nm.uv_map = uv
    return m


def pictured(name, img, rough):
    m = M.new(PREFIX + name); m.use_nodes = True; p = principled(m)
    p.inputs['Roughness'].default_value = rough
    tex = m.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = img
    m.node_tree.links.new(tex.outputs['Color'], p.inputs['Base Color'])
    return m


I = bpy.data.images
MAT = {
    'weave': toned('weave', .95, weave_tile()),            # rug, baskets, straw, canvas, towel
    'paint': toned('paint', .62),                          # leaves, rattan, faded paint, leather, cork
    'glaze': pictured('glaze', glaze_sheet(), .2),         # the longboard and bottle glass
    'boards': toned('boards', .82, board_tile(), 'KeepsakeDetail', .6),
    'floor': toned('floorboards', .8, (I['Keepsake_Detail_wood_color'], I['Keepsake_Detail_wood_normal']), 'KeepsakeDetail', .22),
    'drift': M['Coastal | pale driftwood'],
}
WHITE = (1, 1, 1)
TONED = ('weave', 'paint')
parts = {}


# --- Geometry helpers. Every helper returns a bmesh in web coordinates. ----------------------------
def part(mat, bm, tone=WHITE, uv=None, tile=(.24, .24), angle=75, flat=False, root='Dressing'):
    """File a finished bmesh under (root, material). `tone` and `uv` are constants or functions of a position:
    the vertex's, or with `flat` the face's centre (one colour a face, for crisp stripes). uv='keep' leaves the
    UVs a helper made. Edges under `angle` shade smooth."""
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]; hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    uvl = bm.loops.layers.uv.get('UVMap')
    if mat == 'paint':  # no texture, so no UVs: neighbouring faces then share their vertices
        if uvl:
            bm.loops.layers.uv.remove(uvl)
        uv = 'keep'
    elif not uvl:
        uvl = bm.loops.layers.uv.new('UVMap')
    detail = bm.loops.layers.uv.new('KeepsakeDetail') if mat == 'drift' else None  # the driftwood's relief reads this layer
    col = bm.loops.layers.float_color.new('Tone') if mat in TONED else None
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
        d = max(range(3), key=lambda i: abs(f.normal[i]))
        a, b = sorted([i for i in range(3) if i != d], key=lambda i: hi[i] - lo[i], reverse=True)
        centre = f.calc_center_median() if flat else None
        for loop in f.loops:
            co = loop.vert.co
            if detail:  # grain along the part's longer side, at the scale the furniture uses
                loop[uvl].uv = loop[detail].uv = (co[b] * 2, co[a] * .7)
            elif uv == 'keep':
                pass
            elif uv:
                loop[uvl].uv = uv(co)
            else:  # box projection
                loop[uvl].uv = (co[a] / tile[0], co[b] / tile[1])
            if col:
                loop[col] = (*(tone(centre if flat else co) if callable(tone) else tone), 1)
    for v in bm.verts:
        v.co = xyz(v.co)
    me = bpy.data.meshes.new('Dressing'); bm.to_mesh(me); bm.free()
    me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new('Dressing', me); bpy.context.collection.objects.link(o)
    me.materials.append(MAT[mat])
    parts.setdefault((root, mat), []).append(o)


def box(c, s, r=0, seg=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    return move(bm, c)


def turn(bm, roty=0, rotz=0, rotx=0, about=(0, 0, 0)):
    rot = Matrix.Rotation(roty, 3, 'Y') @ Matrix.Rotation(rotz, 3, 'Z') @ Matrix.Rotation(rotx, 3, 'X')
    bmesh.ops.rotate(bm, cent=about, matrix=rot, verts=bm.verts)
    return bm


def move(bm, d):
    bmesh.ops.translate(bm, vec=d, verts=bm.verts)
    return bm


def aim(bm, base, top, spin=0):
    """Stand a part that was built along +y on `base`, pointing at `top`."""
    rot = UP.rotation_difference((Vector(top) - Vector(base)).normalized()).to_matrix() @ Matrix.Rotation(spin, 3, 'Y')
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=bm.verts)
    return move(bm, base)


def rest(bm, floor=None, wall_x=None):
    """Slide a part down until it stands on `floor`, and sideways until it touches a wall at `wall_x`."""
    if floor is not None:
        move(bm, (0, floor - min(v.co.y for v in bm.verts), 0))
    if wall_x is not None:
        move(bm, (wall_x - (max if wall_x > 0 else min)(v.co.x for v in bm.verts), 0, 0))
    return bm


def lathe(profile, c=(0, 0, 0), seg=24, squash=1, uvscale=(4, 4)):
    """Turned shape about the y axis from (radius, height) pairs, bottom to top. A zero radius closes an end.
    UVs run round the shape (uvscale[0] tiles a turn) and along the profile (uvscale[1] tiles a metre)."""
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); rings = []; along = [0]
    for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
        along.append(along[-1] + math.hypot(r1 - r0, y1 - y0))
    for r, y in profile:
        if r <= 0:
            rings.append([bm.verts.new((c[0], c[1] + y, c[2]))])
        else:
            rings.append([bm.verts.new((c[0] + r * math.cos(k * math.tau / seg), c[1] + y, c[2] + squash * r * math.sin(k * math.tau / seg))) for k in range(seg)])
    for j, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(seg):
            q = [(a[k % len(a)], k, j), (a[(k + 1) % len(a)], k + 1, j), (b[(k + 1) % len(b)], k + 1, j + 1), (b[k % len(b)], k, j + 1)]
            q = [e for i, e in enumerate(q) if e[0] not in [x[0] for x in q[:i]]]
            if len(q) >= 3:
                f = bm.faces.new([e[0] for e in q])
                for loop, (_, ku, jv) in zip(f.loops, q):
                    loop[uvl].uv = (ku / seg * uvscale[0], along[jv] * uvscale[1])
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
    """Surface fn(u, v) -> point, with u, v in 0..1."""
    bm = bmesh.new()
    v = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]))
    return bm


def ball(c, r, sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return move(bm, c)


def coiled(radius, y0, y1, pitch=.024):
    """Profile of a coiled sea-grass wall: `radius(y)` with a rounded rope every `pitch`."""
    n = max(2, round((y1 - y0) / pitch)); out = []
    for k in range(n):
        ya, yb = y0 + (y1 - y0) * k / n, y0 + (y1 - y0) * (k + .5) / n
        out += [(radius(ya) - .0025, ya), (radius(yb) + .0035, yb)]
    return out + [(radius(y1) - .0025, y1)]


# --- 1. The shell: floorboards, boarded walls and a board ceiling ---------------------------------
X1, Y1, Z0, Z1 = 2.5, 3.15, -2.12, 2.13
# The 22 floorboards were 22 objects with 22 identical materials: one mesh and one material draw the same
# floor. Its colour is a deeper, sun-warmed board, varied a little from plank to plank and darker towards
# the walls, so the pale furniture, the walls and the floor stop reading as one tone.
planks = sorted((o for o in D if o.name.startswith('Woodland_Static_oak_plank_')), key=lambda o: o.name)
floor = planks[0]
if len(planks) > 1:
    bm = bmesh.new()
    for o in planks:
        one = bmesh.new(); one.from_mesh(o.data); one.transform(o.matrix_world)
        me = bpy.data.meshes.new('plank'); one.to_mesh(me); one.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    for co, no in [((0, 0, z), (0, 0, 1)) for z in (Z0 + .45, Z1 - .45)]:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=xyz(co), plane_no=xyz(no), dist=1e-4)
    bm.to_mesh(floor.data); bm.free()
    floor.matrix_world = Matrix.Identity(4)
    for o in planks[1:]:
        D.remove(o, do_unlink=True)
FLOOR = lin('#b0977a')
plank_tone = [random.uniform(.9, 1.07) for _ in range(22)]
bm = bmesh.new(); bm.from_mesh(floor.data)
FLOOR_Y = max(v.co.z for v in bm.verts)
col = bm.loops.layers.float_color.get('Tone') or bm.loops.layers.float_color.new('Tone')
for f in bm.faces:
    k = plank_tone[min(21, max(0, int((f.calc_center_median().x + 2.595) / .2345)))]
    for loop in f.loops:
        x, y, z = loop.vert.co
        loop[col] = (*shade(FLOOR, k * (1 - .17 * math.exp(-max(min(X1 - abs(x), -y - Z0, Z1 + y), 0) / .4))), 1)
bm.to_mesh(floor.data); bm.free()
floor.data.materials.clear(); floor.data.materials.append(MAT['floor'])

# Walls: painted boards laid flat, in a warm white; the ceiling the same boards, whiter. Both darken a little
# into the corners and under the ceiling, as a real room does (the app's fill light is even).
WALL, CEILING = lin('#eee1c8'), lin('#f6f1e6')
for name in ['Room_Wall_B_Bot', 'Room_Wall_B_L', 'Room_Wall_B_R', 'Room_Wall_F_L', 'Room_Wall_F_R', 'Room_Wall_F_Top', 'Room_Wall_L', 'Room_Wall_R', 'Beachfront_Arch_Wall', 'Room_Ceiling']:
    o = D[name]; me = o.data; ceiling = name == 'Room_Ceiling'
    bm = bmesh.new(); bm.from_mesh(me)
    if not o.get('ks_dressing_cut') and name != 'Beachfront_Arch_Wall':
        # Cut the big faces where the shading changes: near each corner and under the ceiling.
        inv = o.matrix_world.inverted()
        cuts = [((s * (X1 - d), 0, 0), (1, 0, 0)) for s in (-1, 1) for d in (.12, .3, .6, 1.2)] + [((0, 0, z), (0, 0, 1)) for z in (Z0 + .12, Z0 + .3, Z0 + .6, Z0 + 1.2, Z1 - .12, Z1 - .3, Z1 - .6, Z1 - 1.2)]
        if not ceiling:
            cuts += [((0, y, 0), (0, 1, 0)) for y in (.25, .6, Y1 - .9, Y1 - .5, Y1 - .25, Y1 - .1)]
        for co, no in cuts:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=inv @ Vector(xyz(co)), plane_no=inv.to_3x3() @ Vector(xyz(no)), dist=1e-4)
        o['ks_dressing_cut'] = True
    for layers in (bm.loops.layers.uv, bm.loops.layers.float_color, bm.loops.layers.color):
        while len(layers):
            layers.remove(layers[0])
    uvl = bm.loops.layers.uv.new('KeepsakeDetail'); col = bm.loops.layers.float_color.new('Tone')
    bm.normal_update()
    for f in bm.faces:
        n = o.matrix_world.to_3x3() @ f.normal; n = (n.x, n.z, -n.y)
        d = max(range(3), key=lambda i: abs(n[i]))
        for loop in f.loops:
            w = o.matrix_world @ loop.vert.co; x, y, z = w.x, w.z, -w.y
            # Boards run along the wall, and across the beams on the ceiling.
            loop[uvl].uv = (x / 2.88, z / .72) if d == 1 else (z / 2.88, y / .72) if d == 0 else (x / 2.88, y / .72)
            if ceiling:
                k = 1 - .10 * math.exp(-max(min(X1 - abs(x), z - Z0, Z1 - z), 0) / .35)
            else:
                corner = min(z - Z0, Z1 - z) if d == 0 else X1 - abs(x)
                k = 1 - .13 * math.exp(-max(corner, 0) / .32) - .10 * math.exp(-max(Y1 - y, 0) / .3) - .07 * math.exp(-max(y, 0) / .25)
            loop[col] = (*shade(CEILING if ceiling else WALL, k), 1)
    bm.to_mesh(me); bm.free()
    me.materials.clear(); me.materials.append(MAT['boards'])
for o in [floor] + [D[n] for n in ('Room_Wall_B_Bot', 'Room_Wall_B_L', 'Room_Wall_B_R', 'Room_Wall_F_L', 'Room_Wall_F_R', 'Room_Wall_F_Top', 'Room_Wall_L', 'Room_Wall_R', 'Beachfront_Arch_Wall', 'Room_Ceiling')]:
    attrs = o.data.color_attributes; attrs.active_color_name = 'Tone'; attrs.render_color_index = attrs.active_color_index

# The coral print hung where the photo clothesline's prints now reach (HungPhotos, y 2.13 and up): 17 cm lower.
for name in ('Beachfront_WallArt_coral_Frame', 'Beachfront_WallArt_coral_Print'):
    D[name].location.z += 1.83 - sum((D[name].matrix_world @ Vector(c)).z for c in D[name].bound_box) / 8

# The conch on the sill was 43,000 triangles, a quarter of the room's budget, for a shell 30 cm long.
conch = D['Beachfront_Prop_Seashell']
if not conch.modifiers.get('Dressing budget'):
    thin = conch.modifiers.new('Dressing budget', 'DECIMATE'); thin.ratio = .2
    with bpy.context.temp_override(object=conch, active_object=conch):
        bpy.ops.object.modifier_move_to_index(modifier=thin.name, index=0)

# --- 2. Rug: a broad faded stripe on undyed cotton, under the chair and the middle of the room -------------
# Flat-woven, 2.82 x 2.1 m, off-centre towards the bookshelf; the stripes run towards the window and the warp
# ends are knotted at the two short sides. It takes the old rug's name, so a rug chosen in the drawer still
# replaces it (FurnitureModels.tsx) and the chair still stands on it (ChairFloorContact.tsx).
for name in ['Semantic_Rug_terracotta', 'Semantic_Rug_oatmeal_linen']:
    if D.get(name):
        D.remove(D[name], do_unlink=True)
RUG = (-1.30, 1.52, -1.17, .93)  # x0, x1, z0, z1
COTTON, NAVY, CORAL, SEA, CREAM = lin('#e8dec6'), lin('#34495f'), lin('#cc7059'), lin('#86b3a8'), lin('#efe6d0')
bands = [(COTTON, .12), (NAVY, .30), (COTTON, .05), (NAVY, .03), (COTTON, .10), (CORAL, .09), (COTTON, .33), (NAVY, .05), (COTTON, .05), (NAVY, .05),
         (COTTON, .32), (SEA, .18), (COTTON, .34), (CORAL, .04), (COTTON, .04), (CORAL, .04), (COTTON, .26), (NAVY, .30), (COTTON, .05), (NAVY, .03), (COTTON, .08)]
scale = (RUG[1] - RUG[0]) / sum(w for _, w in bands)
edges = [RUG[0]]
for _, w in bands:
    edges.append(edges[-1] + w * scale)
xs = sorted(set([round(a + (b - a) * i / max(1, round((b - a) / .16)), 5) for a, b in zip(edges, edges[1:]) for i in range(max(1, round((b - a) / .16)))] + [round(RUG[1], 5), RUG[0] + .012, RUG[1] - .012]))
zs = [RUG[2], RUG[2] + .012] + [RUG[2] + (RUG[3] - RUG[2]) * j / 12 for j in range(1, 12)] + [RUG[3] - .012, RUG[3]]


def rug_y(x, z):
    rim = min(x - RUG[0], RUG[1] - x, z - RUG[2], RUG[3] - z)
    return FLOOR_Y + (.008 if rim > .006 else 0) + .0012 * math.sin(x * 9.1 + z * 3.3) * math.sin(z * 7.7) * smooth(0, .2, rim)


def rug_tone(c):
    colour = next(col for (col, _), b in zip(bands, edges[1:]) if c[0] < b + 1e-6)
    return shade(colour, 1.06 - .12 * (c[2] - RUG[2]) / (RUG[3] - RUG[2]))  # sun-bleached towards the window


rug = bmesh.new()
v = [[rug.verts.new((x, rug_y(x, z), z)) for x in xs] for z in zs]
for j in range(len(zs) - 1):
    for i in range(len(xs) - 1):
        rug.faces.new((v[j][i], v[j + 1][i], v[j + 1][i + 1], v[j][i + 1]))
part('weave', rug, tone=rug_tone, uv=lambda co: (co[0] / .2, co[2] / .2), flat=True, root='Rug')
fringe = bmesh.new()
for x0, out in [(RUG[0], -1), (RUG[1], 1)]:
    z = RUG[2] + .012
    while z < RUG[3] - .012:
        length = random.uniform(.05, .068); skew = random.uniform(-.008, .008); w = .0045
        fringe.faces.new([fringe.verts.new(p) for p in [(x0, FLOOR_Y + .004, z - w), (x0, FLOOR_Y + .004, z + w), (x0 + out * length, FLOOR_Y + .0015, z + skew + w * .5), (x0 + out * length, FLOOR_Y + .0015, z + skew - w * .5)][::out]])
        z += random.uniform(.013, .017)
part('weave', fringe, tone=shade(CREAM, .93), tile=(.03, .03), root='Rug')

# --- 3. Left wall, window end: a kentia palm in a dipped sea-grass basket -------------------------
# The room's one big dark, organic shape. It stands against the wainscot between the guestbook table and the
# map, clear of the map (z -0.87 and up).
SEAGRASS, LEAF = lin('#b99c69'), lin('#4f7247')
PALM = (-2.22, FLOOR_Y, -1.52)


def basket(c, r, h, belly, dipped=0, seg=26):
    """Coiled sea-grass basket; `dipped` is the height of a band of white paint from the floor."""
    radius = lambda y: r * (1 + belly * math.sin(math.pi * min(1, y / h * 1.08)) - .06 * (y / h))
    prof = [(0, 0), (radius(0) - .012, 0)] + coiled(radius, .004, h) + [(radius(h) - .014, h - .004), (radius(h) - .016, h - .05), (0, h - .05)]
    tone = lambda co: shade(lin('#e9e2d0'), .97) if co[1] - c[1] < dipped else shade(lin('#3b3026'), 1) if co[1] - c[1] > h - .06 and math.hypot(co[0] - c[0], co[2] - c[2]) < radius(h) - .013 else SEAGRASS
    part('weave', lathe(prof, c, seg, uvscale=(6, 5)), tone=tone, flat=True, uv='keep')
    return radius(h)


def frond(base, az, h, reach, droop, green):
    """One arching frond: a bare stalk, then paired leaflets that lengthen, shorten and droop."""
    d = Vector((math.cos(az), 0, math.sin(az))); b = Vector(base)
    path = spline([b, b + d * (.08 * reach) + UP * (.45 * h), b + d * (.30 * reach) + UP * (.84 * h), b + d * (.60 * reach) + UP * h,
                   b + d * (.85 * reach) + UP * (h - .4 * droop), b + d * reach + UP * (h - droop)], 5)
    n = len(path) - 1
    part('paint', sweep(path, [.0105 - .008 * i / n for i in range(n + 1)], 4), tone=shade(green, 1.35))
    bm = bmesh.new(); first = int(n * .38)
    for i in range(first, n + 1):
        u = (i - first) / (n - first); q = path[i]
        t = (path[min(i + 1, n)] - path[max(i - 1, 0)]).normalized()
        side = t.cross(UP).normalized()
        for s in (-1, 1) if i < n else (0,):
            length = .33 * float(np.interp(u, [0, .25, .6, 1], [.5, 1, .85, .45])) * random.uniform(.9, 1.08)
            fwd = .5 + .35 * u + random.uniform(-.08, .08) if s else math.pi / 2
            along = (side * s * math.cos(fwd) + t * math.sin(fwd)).normalized()
            across = (t - along * t.dot(along)).normalized() if s else side
            nrm = across.cross(along); nrm = -nrm if nrm.y < 0 else nrm
            sag = random.uniform(.45, .8); row = []
            for k, w in enumerate((.3, 1, .78, .08)):
                c = q + along * (length * k / 3) + UP * length * (.14 * k / 3 - sag * (k / 3) ** 2)
                row.append([bm.verts.new(c - across * .017 * w), bm.verts.new(c - nrm * .007 * w), bm.verts.new(c + across * .017 * w)])
            for a, c in zip(row, row[1:]):
                bm.faces.new((a[0], a[1], c[1], c[0])); bm.faces.new((a[1], a[2], c[2], c[1]))
    for vert in bm.verts:  # leaves that reach the wall lie against it
        vert.co.x = max(vert.co.x, -2.40); vert.co.z = max(vert.co.z, -2.02)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    part('paint', bm, tone=lambda co: shade(green, .78 + .5 * smooth(0, 1, (co[1] - b.y) / h)))


rim = basket(PALM, .178, .40, .09, dipped=.15)
for hx, hz in ((1, 0), (-1, 0)):  # two small rope handles
    c = Vector((PALM[0] + hx * (rim + .002), PALM[1] + .345, PALM[2]))
    part('weave', sweep([c + Vector((hx * .032 * math.sin(a), -.022 * math.sin(a), .05 * math.cos(a))) for a in [k * math.pi / 8 for k in range(9)]], .007, 6), tone=shade(SEAGRASS, .9), tile=(.05, .05))
stalk = (PALM[0], PALM[1] + .34, PALM[2])
for az, h, reach, droop, k in [(-100, 1.02, .50, .30, 1.0), (-60, 1.36, .44, .2, .92), (-24, 1.14, .66, .34, 1.08), (10, 1.56, .30, .12, 1.0), (40, .96, .62, .36, .95),
                               (74, 1.28, .46, .22, 1.1), (104, 1.0, .42, .3, .9), (-142, 1.44, .22, .10, 1.05), (160, 1.18, .2, .14, .96)]:
    a = math.radians(az)
    frond((stalk[0] + .03 * math.cos(a), stalk[1], stalk[2] + .03 * math.sin(a)), a, h, reach, droop, shade(LEAF, k))
# A new leaf still closed: a pale spear in the middle.
part('paint', sweep(spline([stalk, (stalk[0] + .02, stalk[1] + .6, stalk[2] - .01), (stalk[0] + .05, stalk[1] + 1.22, stalk[2] - .03)], 4), [.009, .009, .01, .011, .012, .012, .01, .007, .002], 4), tone=lin('#7f9557'))

# --- 4. Right wall, door end: a longboard leaning between the bookshelf and the display case --------
# 2.74 m (9 ft), deck to the room, tail on the floor outside the walking area (x < 2.08).
outline = spline([(0, .03, 0), (.012, .095, 0), (.05, .152, 0), (.15, .216, 0), (.30, .262, 0), (.46, .28, 0), (.62, .270, 0), (.77, .232, 0), (.89, .162, 0), (.955, .098, 0), (.988, .045, 0), (1, .012, 0)], 3)
LENGTH, SECTION = 2.74, 16
bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); rings = []
for t, w, _ in outline:
    thick = .062 * (.3 + .7 * math.sin(math.pi * min(.97, max(.03, t))) ** .6)
    rocker = .07 * max(0, (t - .55) / .45) ** 2 + .02 * max(0, (.15 - t) / .15) ** 2
    ring = []
    for k in range(SECTION):
        c, s = math.cos(k * math.tau / SECTION), math.sin(k * math.tau / SECTION)
        ring.append(bm.verts.new((rocker + thick / 2 * math.copysign(abs(s) ** .75, s), t * LENGTH, w * math.copysign(abs(c) ** .7, c))))
    rings.append((ring, t, w))
def board_uv(vert, t, w):
    return ((vert.co.z / .28 * .5 + .5) * .5 * .996 + .001, t)
for (a, ta, wa), (b, tb, wb) in zip(rings, rings[1:]):
    for k in range(SECTION):
        f = bm.faces.new((a[k], a[(k + 1) % SECTION], b[(k + 1) % SECTION], b[k]))
        for loop, (ring_t, ring_w) in zip(f.loops, ((ta, wa), (ta, wa), (tb, wb), (tb, wb))):
            loop[uvl].uv = board_uv(loop.vert, ring_t, ring_w)
for ring, t, w in (rings[0], rings[-1]):
    f = bm.faces.new(ring)
    for loop in f.loops:
        loop[uvl].uv = board_uv(loop.vert, t, w)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
turn(bm, roty=math.pi)                       # deck to the room
turn(bm, rotz=-math.radians(5.4), rotx=.03)  # lean on the wall, a little askew
turn(bm, roty=-.06)
part('glaze', rest(move(bm, (2.2, 0, .74)), FLOOR_Y + .002, 2.494), uv='keep')

# --- 5. Back-left corner: two weathered oars behind the beanbag ------------------------------------
def oar(base, top, spin, length, paint):
    """Built along +y, grip down. `paint` is a list of (from, to, colour) along the blade, 0 at its throat, 1 at its tip."""
    k = length / 2.05
    round_part = [(0, .014), (.012, .019), (.10, .0175), (.13, .0215), (.6 * k, .0215), (1.36 * k, .0215)]
    part('drift', aim(sweep([(0, y, 0) for y, _ in round_part], [r for _, r in round_part], 10), base, top, spin))
    blade = [(1.36 * k, .0215), (1.46 * k, .03), (1.57 * k, .058), (1.72 * k, .076), (1.88 * k, .08), (1.99 * k, .067), (2.035 * k, .038), (2.05 * k, .012)]
    path = spline([(0, y, 0) for y, _ in blade], 4); half = spline([(w, 0, 0) for _, w in blade], 4); n = len(path) - 1
    def blade_bm(grow, a, b):
        keep = [i for i in range(n + 1) if a <= i / n <= b]
        return aim(sweep([path[i] for i in keep], [half[i][0] * grow for i in keep], 12, flat=.15 if grow == 1 else .18, up=(1, 0, 0)), base, top, spin)
    part('drift', blade_bm(1, 0, 1))
    for a, b, colour in paint:
        part('paint', blade_bm(1.03, a, b), tone=colour)
    part('paint', aim(sweep([(0, y, 0) for y in (.60 * k, .615 * k, .79 * k, .805 * k)], [.022, .0265, .0265, .022], 10), base, top, spin), tone=lin('#8a6748'))  # leather collar


oar((-2.31, FLOOR_Y, 1.90), (-2.455, 2.04, 2.02), .2, 2.05, [(.5, 1.01, lin('#3d5068'))])              # blade flat to the left wall
oar((-2.14, FLOOR_Y, 1.99), (-2.27, 1.83, 2.095), 1.45, 1.86, [(.42, .62, lin('#c9806c')), (.7, 1.01, lin('#e9e1cc'))])  # and to the back wall

# --- 6. Back wall, left of the door: a peg rail with a straw hat, a beach towel and a canvas tote ---
# Left of the door, so the stretch right of it stays free for the optional poster (RoomPoster.tsx), and far
# enough from x -0.85 that the Christmas tree and the pumpkins stand clear in front of the wall.
WALL_B, RAIL_Y = 2.13, 1.80
part('paint', box((-1.44, RAIL_Y, WALL_B - .011), (1.04, .085, .022), .005), tone=lin('#bcd6d4'))
PEGS = (-1.82, -1.44, -1.06)
for x in PEGS:
    peg = lathe([(0, 0), (.011, 0), (.009, .022), (.008, .05), (.0135, .062), (.0155, .07), (.012, .078), (0, .08)], seg=10)
    part('paint', move(turn(peg, rotx=-math.pi / 2), (x, RAIL_Y, WALL_B - .022)), tone=lin('#d8ccb0'))
# Straw hat on the first peg, crown to the room: the peg ends inside the crown and the brim clears the rail.
STRAW = lin('#d8bd84')
hat = lathe([(.232, 0), (.20, .005), (.13, .012), (.102, .02), (.099, .055), (.093, .098), (.07, .11), (0, .114)], seg=28, uvscale=(8, 5))
for vert in hat.verts:  # a soft, uneven brim
    r, a = math.hypot(vert.co.x, vert.co.z), math.atan2(vert.co.z, vert.co.x)
    vert.co.y += .016 * smooth(.1, .23, r) * (math.sin(2 * a + 1.1) + .4 * math.sin(3 * a))
band = lathe([(.1035, .022), (.104, .024), (.102, .054), (.1005, .056)], seg=28)
for bm, tone in ((hat, STRAW), (band, NAVY)):
    move(turn(turn(bm, rotx=-math.pi / 2), rotz=.25, rotx=.1), (PEGS[0] + .01, RAIL_Y - .075, WALL_B - .075))
    part('weave', bm, tone=tone, uv='keep' if bm is hat else None)
# Towel, hung by its middle from the middle peg: faded coral with cream bands near the hem.
TX = PEGS[1] - .01


def towel(u, v):
    half = .03 + .125 * smooth(0, .34, v)
    fold = (.012 + .02 * smooth(0, .5, v)) * (.5 + .5 * math.cos((u - .5) * math.tau * 2.5 + .7))
    return (TX + (u - .5) * 2 * half + .012 * math.sin(v * 5), RAIL_Y - .012 - v * .78, WALL_B - .028 - .04 * (1 - smooth(0, .12, v)) - fold)


part('weave', grid(20, 24, towel), tone=lambda c: shade(CREAM, .97) if (RAIL_Y - .012 - c[1]) / .78 * 24 % 24 // 1 in (19, 21, 22) else lin('#cf7d66'), uv=lambda co: (co[0] / .16, co[1] / .16), flat=True)
# Canvas tote on the last peg, navy base and straps.
CX, CANVAS = PEGS[2], lin('#e4dac4')
bag = box((0, 0, 0), (.33, .30, .10), .03, 3)
bmesh.ops.bisect_plane(bag, geom=bag.verts[:] + bag.edges[:] + bag.faces[:], plane_co=(0, -.065, 0), plane_no=(0, 1, 0), dist=1e-4)
for vert in bag.verts:
    f = min(1, max(0, (vert.co.y + .15) / .30))
    vert.co.x *= 1.05 - .13 * f; vert.co.z *= .7 + .55 * (1 - f) ** 1.5
    vert.co.y -= .012 * (1 - abs(vert.co.x) / .17) * (1 - f)
part('weave', move(turn(bag, rotz=-.04), (CX, 1.25, WALL_B - .07)), tone=lambda c: NAVY if c[1] < 1.25 - .068 else CANVAS, tile=(.12, .12), flat=True)
strap = spline([(CX - .09, 1.385, WALL_B - .075), (CX - .07, 1.56, WALL_B - .06), (CX - .016, RAIL_Y + .012, WALL_B - .07), (CX + .016, RAIL_Y + .012, WALL_B - .07), (CX + .062, 1.56, WALL_B - .06), (CX + .078, 1.385, WALL_B - .075)], 5)
part('weave', sweep(strap, .013, 6, flat=.25, up=(0, 0, 1)), tone=NAVY, tile=(.12, .12))

# --- 7. Reading corner: a rattan bell shade over the beanbag, with no bulb in it --------------------
SHADE, RATTAN = (-1.70, 2.62, 1.22), lin('#b98c52')
bell = spline([(.045, 0, 0), (.10, -.025, 0), (.185, -.085, 0), (.255, -.175, 0), (.30, -.29, 0), (.318, -.40, 0), (.31, -.455, 0)], 2)
for k in range(26):
    a = k * math.tau / 26
    part('paint', sweep([(SHADE[0] + r * math.cos(a), SHADE[1] + y, SHADE[2] + r * math.sin(a)) for r, y, _ in bell], .0045, 3), tone=RATTAN)
for i, thick in ((2, .006), (4, .0045), (6, .0045), (8, .0045), (10, .0045), (12, .008)):
    r, y, _ = bell[i]
    part('paint', sweep([(SHADE[0] + (r + .003) * math.cos(k * math.tau / 26), SHADE[1] + y, SHADE[2] + (r + .003) * math.sin(k * math.tau / 26)) for k in range(26)], thick, 4, closed=True), tone=shade(RATTAN, .82))
BRONZE = lin('#4a4034')
part('paint', lathe([(0, -.03), (.022, -.03), (.022, -.004), (.052, 0), (.052, .028), (.016, .044), (.016, .062), (0, .062)], SHADE, 14), tone=BRONZE)
part('paint', sweep([(SHADE[0], SHADE[1] + .06, SHADE[2]), (SHADE[0], Y1, SHADE[2])], .0035, 5), tone=shade(CREAM, .8))
part('paint', lathe([(0, -.03), (.03, -.028), (.046, -.01), (.05, 0)], (SHADE[0], Y1, SHADE[2]), 14), tone=BRONZE)

# --- 8. Left wall, under the map: a sea-grass basket with three rolled towels -----------------------
TUB = (-2.20, FLOOR_Y, -.38)
basket(TUB, .215, .36, .05)


def roll(base, top, r, colours):
    """Rolled towel standing in the basket; `colours` are (length, colour) stripes from the base."""
    prof = [(0, 0), (r * .8, 0)]; y = .01; stripes = []
    for length, colour in colours:
        prof += [(r, y), (r, y + length - .001)]; stripes.append((y + length, colour)); y += length
    prof += [(r * .82, y + .008), (r * .3, y + .004), (0, y - .004)]
    b, axis = Vector(base), (Vector(top) - Vector(base)).normalized()
    part('weave', aim(lathe(prof, seg=14, uvscale=(3, 5)), base, top), tone=lambda c: shade(next((col for end, col in stripes if (Vector(c) - b).dot(axis) < end), stripes[-1][1]), .86 if (Vector(c) - b).dot(axis) > y else 1), flat=True, uv='keep')


# Each leans out a little from its own third of the basket, inside the rim and clear of the other two.
def leaning(az, y):
    d = .074 + .11 * (y - .08)
    return (TUB[0] + d * math.cos(math.radians(az)), y, TUB[2] + d * math.sin(math.radians(az)))


roll(leaning(180, .08), leaning(180, .70), .062, [(.38, SEA), (.035, CREAM), (.035, SEA), (.035, CREAM), (.125, SEA)])
roll(leaning(-60, .08), leaning(-60, .60), .062, [(.40, CREAM), (.03, NAVY), (.025, CREAM), (.03, NAVY), (.03, CREAM)])
roll(leaning(60, .08), leaning(60, .52), .062, [(.43, lin('#cf7d66'))])

# --- 9. On the bookshelf: a demijohn, a woven tray against the wall, books and a glass float --------
# The shelf stands 22 cm nearer the window in the app (BOOKSHELF_WINDOW_SHIFT), so its top runs z -1.30..0.18.
# Nothing here is taller than 25 cm near z -1.0, where the photo clothesline ends above (y 2.58).
TOP = 1.861
jug = (2.185, TOP, -.02)
part('glaze', lathe([(0, 0), (.10, 0), (.124, .018), (.136, .11), (.132, .21), (.104, .295), (.055, .345), (.029, .37), (.029, .41), (.035, .414), (.035, .43), (.022, .432), (.02, .40), (0, .40)], jug, 22, uvscale=(0, 0)),
     uv=lambda co: (.56 + .12 * (.5 + .5 * math.sin(math.atan2(co[2] - jug[2], co[0] - jug[0]))), .03 + .94 * (co[1] - TOP) / .432))
part('paint', lathe([(0, .40), (.021, .40), (.023, .45), (.018, .458), (0, .458)], jug, 12), tone=lin('#b08d5e'))
tray = lathe([(0, .012), (.07, .012), (.071, .010), (.10, .010), (.101, .012), (.13, .012), (.131, .010), (.15, .010), (.185, .02), (.2, .05), (.206, .05), (.196, .012), (.17, 0), (0, 0)], seg=30, uvscale=(7, 5))
rest(move(turn(tray, rotz=math.pi / 2 - .5), (2.3, 2.0, -.50)), TOP + .001, 2.497)
mid = (min(v.co.y for v in tray.verts) + max(v.co.y for v in tray.verts)) / 2
part('weave', tray, flat=True, uv='keep',
     tone=lambda c: (lambda r: NAVY if .10 < r < .13 else shade(CREAM, .95) if .071 < r < .10 else SEAGRASS)(math.hypot((c[1] - mid) / math.cos(.5), c[2] + .50)))
y = TOP
for w, t, d, cloth, roty in [(.17, .04, .24, '#3d5068', .08), (.16, .03, .22, '#e3d8bf', -.14), (.14, .026, .2, '#c9806c', .3)]:
    part('paint', move(turn(box((0, t / 2, 0), (w - .012, t - .008, d - .014), .001), roty + math.pi / 2), (2.19, y, -1.02)), tone=lin('#efe8d6'))
    for bm in [box((-w / 2 + .003, t / 2, 0), (.006, t, d), .0025)] + [box((0, yy, 0), (w, .004, d), .0015) for yy in (.002, t - .002)]:
        part('paint', move(turn(bm, roty + math.pi / 2), (2.19, y, -1.02)), tone=lin(cloth))
    y += t
part('glaze', ball((2.2, TOP + .068, -.72), .062), uv=lambda co: (.86 + .1 * (co[0] - 2.2) / .062, .35 + .5 * (co[1] - TOP) / .13))
part('weave', sweep([(2.2 + .034 * math.cos(k * math.tau / 14), TOP + .008, -.72 + .034 * math.sin(k * math.tau / 14)) for k in range(14)], .008, 6, closed=True), tone=shade(SEAGRASS, .9), tile=(.05, .05))

# --- 10. The light switch: on the door wall by the handle (CeilingSwitch in RoomProps.tsx draws the plate) ---
D['ks_ceiling_switch'].location = (-.49, -2.115, 1.2)

# --- Join: one mesh per material --------------------------------------------------------------------
bpy.context.view_layer.update()
for (root, mat), items in parts.items():
    if len(items) > 1:
        with bpy.context.temp_override(active_object=items[0], selected_editable_objects=items, selected_objects=items):
            bpy.ops.object.join()
    o = items[0]
    o.name = o.data.name = 'Semantic_Rug_oatmeal_linen' if root == 'Rug' else root + '_' + mat.capitalize()
    o['ks_dressing'] = True
    if mat in TONED:
        attrs = o.data.color_attributes; attrs.active_color_name = 'Tone'; attrs.render_color_index = attrs.active_color_index
bpy.context.view_layer.update()
print('BEACHFRONT_DRESSING', sum(len(v) for v in parts.values()), 'parts in', len(parts), 'meshes;',
      sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in D if o.get('ks_dressing')), 'triangles')
