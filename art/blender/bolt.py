"""BOLT-7 for the visual pilot: model, one baked texture atlas, rigid skin.

    blender -b --factory-startup -P art/blender/bolt.py -- [out_dir] [--fast] [--preview dir]

All positions below are glTF space (x right, y up, z forward; Bolt faces +z, so his own right hand is at -x).
Every part is weighted to one joint, so the whole robot is a single skinned draw call; the joints keep identity
rest rotations and can be posed like ordinary nodes.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_ground import Glb, activate, bake_target, blur, cycles, image_array, jpeg_bytes, mesh_arrays, new_image  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FAST = '--fast' in ARGS
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else None
OUT = next((a for a in ARGS if not a.startswith('--') and '=' not in a and a != PREVIEW),
           os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/pilot/assets'))
SIZE = 1024 if FAST else 2048

# joint: (parent, world position in the rest pose)
SR, ER, HR = (-0.47, 1.06, 0.0), (-0.50, 0.755, 0.0), (-0.50, 0.445, 0.0)
SL, EL, HL = (0.47, 1.06, 0.0), (0.50, 0.755, 0.0), (0.50, 0.445, 0.0)
JOINTS = {
    'Bolt_Hips': (None, (0, 0.66, 0)),
    'Bolt_Body': ('Bolt_Hips', (0, 0.76, 0)),
    'Bolt_Head': ('Bolt_Body', (0, 1.27, 0)),
    'Bolt_Pack': ('Bolt_Body', (0, 1.02, -0.30)),
    'Bolt_ArmR': ('Bolt_Body', SR),
    'Bolt_ForearmR': ('Bolt_ArmR', ER),
    'Bolt_Torch': ('Bolt_ForearmR', HR),
    'Bolt_ArmL': ('Bolt_Body', SL),
    'Bolt_ForearmL': ('Bolt_ArmL', EL),
}
JN = list(JOINTS)
TORCH_DIR = Vector((0, -math.cos(math.radians(35)), math.sin(math.radians(35))))
TORCH_TIP = Vector(HR) + TORCH_DIR * 0.645
# suggested pose for the weld (three.js Euler XYZ, radians), stored in the root node's extras
WELD_POSE = {
    'Bolt_Body': [-0.04, 0, 0], 'Bolt_Head': [-0.14, 0.0, 0.05],
    'Bolt_ArmR': [-1.58, -0.09, 0.43], 'Bolt_ForearmR': [-0.17, 0.0, 0.01], 'Bolt_Torch': [0.62, 0.0, 0.0],
    'Bolt_ArmL': [-1.83, 0.28, -0.72], 'Bolt_ForearmL': [0.10, 0.0, -0.12],
}


def B(p):
    """glTF point -> Blender point."""
    return Vector((p[0], -p[2], p[1]))


# ---------- materials ----------

class Nodes:
    """Terse shader-node expressions."""

    def __init__(self, nt):
        self.nt = nt

    def n(self, kind, **kw):
        x = self.nt.nodes.new('ShaderNode' + kind)
        for k, v in kw.items():
            setattr(x, k, v)
        return x

    def put(self, v, sock):
        if isinstance(v, bpy.types.NodeSocket):
            self.nt.links.new(v, sock)
        else:
            sock.default_value = v

    def m(self, op, *a, clamp=False):
        x = self.n('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate(a):
            self.put(v, x.inputs[i])
        return x.outputs[0]

    def step(self, lo, hi, v):
        x = self.n('MapRange', interpolation_type='SMOOTHSTEP')
        for i, s in enumerate((v, lo, hi)):
            self.put(s, x.inputs[i])
        return x.outputs[0]

    def mix(self, f, a, b):
        x = self.n('Mix', data_type='RGBA')
        self.put(f, x.inputs[0])
        self.put((*a, 1) if isinstance(a, tuple) else a, x.inputs[6])
        self.put((*b, 1) if isinstance(b, tuple) else b, x.inputs[7])
        return x.outputs[2]

    def noise(self, scale, detail=4.0, stretch=None, offset=0.0):
        g = self.n('NewGeometry').outputs['Position']
        mp = self.n('Mapping')
        self.put(g, mp.inputs[0])
        mp.inputs[1].default_value = (offset, offset * 1.7, -offset)
        if stretch:
            mp.inputs[3].default_value = stretch
        x = self.n('TexNoise')
        self.put(mp.outputs[0], x.inputs['Vector'])
        x.inputs['Scale'].default_value = scale
        x.inputs['Detail'].default_value = detail
        x.inputs['Roughness'].default_value = 0.6
        return x.outputs[0]


CREAM, ORANGE = (0.74, 0.665, 0.53), (0.80, 0.295, 0.035)
SPEC = {  # base colour, roughness, metalness, wear, bare colour under chips
    'cream': (CREAM, 0.48, 0.0, 1.0, (0.10, 0.085, 0.07)),
    'orange': (ORANGE, 0.46, 0.0, 1.15, (0.13, 0.12, 0.11)),
    'grey': ((0.115, 0.115, 0.12), 0.55, 0.2, 0.8, (0.34, 0.33, 0.31)),
    'rubber': ((0.022, 0.022, 0.024), 0.78, 0.0, 0.0, (0.05, 0.05, 0.05)),
    'steel': ((0.42, 0.40, 0.37), 0.36, 1.0, 0.0, (0.5, 0.5, 0.5)),
    'brass': ((0.50, 0.30, 0.12), 0.38, 1.0, 0.0, (0.5, 0.4, 0.3)),
    'gun': ((0.050, 0.050, 0.054), 0.40, 0.55, 0.9, (0.36, 0.34, 0.31)),
    'visor': ((0.006, 0.008, 0.013), 0.07, 0.0, 0.0, (0.05, 0.05, 0.05)),
    'ink': ((0.035, 0.035, 0.04), 0.6, 0.0, 0.0, (0.05, 0.05, 0.05)),
    'hazard': ((0.85, 0.50, 0.03), 0.5, 0.0, 0.9, (0.15, 0.14, 0.13)),
}
MODES = {}
_mats = {}


def material(kind, lines=()):
    """Weathered material. lines = panel gaps as (axis 'x'|'y'|'z', offset) planes in glTF space;
    ('clean', 0) keeps ground dust off a part that hangs low only in the rest pose."""
    key = (kind, tuple(lines))
    if key in _mats:
        return _mats[key]
    base, rough, metal, wear, bare = SPEC[kind]
    m = bpy.data.materials.new('%s_%d' % (kind, len(_mats)))
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = Nodes(nt)
    geo = N.n('NewGeometry')
    sep = N.n('SeparateXYZ')
    N.put(geo.outputs['Position'], sep.inputs[0])
    px, pz, py = sep.outputs[0], N.m('MULTIPLY', sep.outputs[1], -1.0), sep.outputs[2]
    aon = N.n('AmbientOcclusion', samples=6)
    aon.inputs['Distance'].default_value = 0.22
    ao = aon.outputs['AO']
    aon2 = N.n('AmbientOcclusion', samples=6)
    aon2.inputs['Distance'].default_value = 0.035
    crease = N.m('SUBTRACT', 1.0, aon2.outputs['AO'])
    bev = N.n('Bevel', samples=6)
    bev.inputs[0].default_value = 0.011
    dot = N.n('VectorMath', operation='DOT_PRODUCT')
    N.put(bev.outputs[0], dot.inputs[0])
    N.put(geo.outputs['Normal'], dot.inputs[1])
    edge = N.m('MULTIPLY', N.step(0.008, 0.10, N.m('SUBTRACT', 1.0, dot.outputs['Value'])), N.step(0.55, 0.95, aon2.outputs['AO']))
    broad, fine, chipn = N.noise(3.1, 5), N.noise(38, 5, offset=3), N.noise(17, 8, offset=7)
    col = N.mix(N.m('MULTIPLY', N.step(0.35, 0.75, broad), 0.35), base, tuple(c * 0.62 for c in base))
    r = N.m('ADD', rough, N.m('MULTIPLY', N.m('SUBTRACT', fine, 0.5), 0.35))
    met = metal
    height = N.m('MULTIPLY', fine, 0.10)
    if kind == 'hazard':
        w = N.m('FRACT', N.m('MULTIPLY', N.m('ADD', N.m('ADD', px, pz), py), 17.0))
        col = N.mix(N.m('GREATER_THAN', w, 0.5), col, (0.02, 0.02, 0.022))
    if wear:
        # grime first: streaks running down and dirt gathering in the creases
        streak = N.step(0.52, 0.72, N.noise(9, 4, (1, 1, 0.12), 5))
        dirt = N.m('ADD', N.m('MULTIPLY', streak, 0.42), N.m('MULTIPLY', N.step(0.12, 0.6, crease), 0.75), clamp=True)
        col = N.mix(dirt, col, (0.075, 0.055, 0.038))
        smear = N.m('MULTIPLY', N.step(0.50, 0.66, N.noise(5.5, 9, offset=11)), 0.46)
        col = N.mix(smear, col, (0.16, 0.12, 0.085))
        chip = N.step(0.585, 0.62, N.m('ADD', chipn, N.m('MULTIPLY', edge, 0.17 * wear)))
        spot = N.step(0.70, 0.72, N.noise(30, 3, offset=19))
        scr = N.m('MULTIPLY', N.step(0.70, 0.73, N.noise(26, 2, (1, 1, 0.06), 23)), N.step(0.5, 0.6, broad))
        scr2 = N.m('MULTIPLY', N.step(0.71, 0.74, N.noise(24, 2, (0.07, 0.4, 1.3), 29)), N.step(0.45, 0.6, broad))
        chip = N.m('MAXIMUM', chip, N.m('MAXIMUM', spot, N.m('MULTIPLY', N.m('MAXIMUM', scr, scr2), 0.8)))
        # a paler worn rim of primer around each chip
        halo = N.m('SUBTRACT', N.step(0.55, 0.585, N.m('ADD', chipn, N.m('MULTIPLY', edge, 0.17 * wear))), chip, clamp=True)
        col = N.mix(N.m('MULTIPLY', halo, 0.35), col, tuple(min(1, c * 1.25 + 0.05) for c in base))
        col = N.mix(chip, col, N.mix(N.step(0.4, 0.6, fine), bare, tuple(c * 2.1 for c in bare)))
        met = N.m('ADD', metal, N.m('MULTIPLY', chip, 0.75), clamp=True)
        r = N.m('ADD', r, N.m('SUBTRACT', N.m('MULTIPLY', dirt, 0.28), N.m('MULTIPLY', chip, 0.08)))
        height = N.m('SUBTRACT', height, N.m('MULTIPLY', chip, 0.45))
    elif kind in ('steel', 'brass'):
        soot = N.m('ADD', N.m('MULTIPLY', N.step(0.45, 0.7, N.noise(12, 6, offset=2)), 0.45), N.m('MULTIPLY', N.step(0.1, 0.55, crease), 0.6), clamp=True)
        col = N.mix(soot, col, (0.06, 0.05, 0.042))
        r = N.m('ADD', r, N.m('MULTIPLY', soot, 0.3))
    clean = any(ax == 'clean' for ax, _ in lines)
    for ax, off in lines:
        if ax == 'clean':
            continue
        p = {'x': px, 'y': py, 'z': pz}[ax]
        # only cut faces that are not parallel to the plane
        nsep = N.n('SeparateXYZ')
        N.put(geo.outputs['True Normal'], nsep.inputs[0])
        nn = N.m('ABSOLUTE', nsep.outputs[{'x': 0, 'y': 2, 'z': 1}[ax]])
        d = N.m('ABSOLUTE', N.m('SUBTRACT', p, off))
        g = N.m('MULTIPLY', N.m('SUBTRACT', 1.0, N.step(0.0025, 0.0045, d)), N.m('LESS_THAN', nn, 0.8))
        soft = N.m('MULTIPLY', N.m('SUBTRACT', 1.0, N.step(0.003, 0.018, d)), N.m('MULTIPLY', N.m('LESS_THAN', nn, 0.8), 0.45))
        col = N.mix(soft, col, (0.10, 0.075, 0.055))
        col = N.mix(g, col, (0.012, 0.011, 0.010))
        r = N.m('ADD', r, N.m('MULTIPLY', g, 0.4))
        height = N.m('SUBTRACT', height, N.m('MULTIPLY', g, 2.5))
    # regolith dust: settles on the feet, shins and upward faces
    if kind != 'visor':
        up = N.n('SeparateXYZ')
        N.put(geo.outputs['Normal'], up.inputs[0])
        low = 0.0 if clean else N.m('SUBTRACT', 1.0, N.step(0.02, 0.42, py))
        dust = N.m('ADD', N.m('MULTIPLY', low, 0.62), N.m('MULTIPLY', N.step(0.6, 1.0, up.outputs[2]), 0.16))
        dust = N.m('MULTIPLY', dust, N.step(0.25, 0.65, N.noise(14, 6, offset=31)))
        col = N.mix(dust, col, (0.30, 0.262, 0.222))
        r = N.m('ADD', r, N.m('MULTIPLY', dust, 0.5))
        met = N.m('MULTIPLY', met, N.m('SUBTRACT', 1.0, dust))
    shade = N.n('Emission')
    N.put(col, shade.inputs[0])
    orm = N.n('CombineColor')
    N.put(ao, orm.inputs[0])
    N.put(N.m('MINIMUM', N.m('MAXIMUM', r, 0.05), 1.0), orm.inputs[1])
    N.put(met, orm.inputs[2])
    ormE = N.n('Emission')
    N.put(orm.outputs[0], ormE.inputs[0])
    bump = N.n('Bump')
    bump.inputs['Strength'].default_value = 0.0 if kind == 'visor' else 0.85
    bump.inputs['Distance'].default_value = 0.0016
    N.put(height, bump.inputs['Height'])
    pb = N.n('BsdfPrincipled')
    N.put(col, pb.inputs['Base Color'])
    N.put(r, pb.inputs['Roughness'])
    N.put(met, pb.inputs['Metallic'])
    N.put(bump.outputs[0], pb.inputs['Normal'])
    out = N.n('OutputMaterial')
    MODES[m.name] = (nt, {'color': shade.outputs[0], 'orm': ormE.outputs[0], 'pbr': pb.outputs[0]}, out.inputs[0])
    _mats[key] = m
    return m


def set_mode(mode):
    for nt, outs, sock in MODES.values():
        nt.links.new(outs[mode], sock)


# ---------- geometry ----------

parts = []


def add(bm, joint, mat, name='p'):
    """Finish a bmesh whose coordinates are glTF space. joint is a name or a callable vertex -> (j0, j1, w1)."""
    me = bpy.data.meshes.new(name)
    w = [joint(v.co) if callable(joint) else (JN.index(joint), 0, 0.0) for v in bm.verts]
    for v in bm.verts:
        v.co = B(v.co)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)  # recalc can turn small or inset solids inside out
    bm.to_mesh(me)
    bm.free()
    for i, k in enumerate(('j0', 'j1', 'w1')):
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', [float(t[i]) for t in w])
    me.materials.append(mat if isinstance(mat, bpy.types.Material) else material(mat))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    parts.append(o)
    return o


def place(bm, c, rot):
    bm.transform(Matrix.Translation(Vector(c)) @ Euler(rot).to_matrix().to_4x4())


def box(j, mat, c, size, bevel=0.012, seg=2, rot=(0, 0, 0), taper=(1, 1), panel=0.0, shear=0.0):
    """taper = x and z scale of the top; panel > 0 presses a shallow inset into the large faces."""
    if bevel <= 0.018:
        seg = 1  # weighted normals round small chamfers well enough
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = v.co.y + 0.5
        v.co = Vector((v.co.x * size[0] * (1 + (taper[0] - 1) * k), v.co.y * size[1], v.co.z * size[2] * (1 + (taper[1] - 1) * k) + shear * v.co.y))
    if panel:
        big = sorted(bm.faces, key=lambda f: -f.calc_area())[:4]
        r = bmesh.ops.inset_individual(bm, faces=big, thickness=max(bevel * 1.8, 0.022), depth=0)
        bmesh.ops.inset_individual(bm, faces=big, thickness=0.006, depth=-panel)
        del r
        keep = [e for e in bm.edges if all(abs(abs(v.co.y) - size[1] / 2) < 1e-5 for v in e.verts) or e.calc_length() > 0]
        orig = [e for e in keep if e.is_manifold and e.calc_face_angle(0) > 1.2]
        bmesh.ops.bevel(bm, geom=orig, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    elif bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    place(bm, c, rot)
    return add(bm, j, mat, 'box')


def lathe(j, mat, a, b, prof, n=20):
    """Revolve prof = [(t along a->b, radius), ...]; ends are capped."""
    a, b = Vector(a), Vector(b)
    ax = b - a
    q = Vector((0, 0, 1)).rotation_difference(ax.normalized())
    bm = bmesh.new()
    rings = []
    for t, r in prof:
        rings.append([bm.verts.new(a + ax * t + q @ Vector((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), 0))) for k in range(n)])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return add(bm, j, mat, 'lathe')


def cyl(j, mat, a, b, r, n=20, c=0.006):
    L = (Vector(b) - Vector(a)).length
    k = min(0.45, c / L)
    return lathe(j, mat, a, b, [(0, r - c), (k, r), (1 - k, r), (1, r - c)] if c else [(0, r), (1, r)], n)


def bellows(j, mat, a, b, r, ribs, n=18, depth=0.2):
    prof = [(0, r * (1 - depth))]
    for i in range(ribs):
        prof += [((i + 0.28) / ribs, r), ((i + 0.72) / ribs, r), ((i + 1) / ribs, r * (1 - depth))]
    return lathe(j, mat, a, b, prof, n)


def curve(pts, n):
    p = [Vector(x) for x in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(n + 1):
        t = i / n * (len(pts) - 1)
        k = min(int(t), len(pts) - 2)
        f = t - k
        a, b, c, d = p[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3))
    return out


def tube(j, mat, pts, r, n=8, steps=14, ribbed=False, closed=False, raw=False):
    """Swept hose. j may be (jointA, jointB) for a hose that hangs between two joints."""
    P = [Vector(p) for p in pts] if raw else curve(pts, steps)
    bm = bmesh.new()
    rings, wt = [], {}
    up = Vector((0.31, 0.2, 0.93))
    N = len(P)
    for i, p in enumerate(P):
        t = (P[(i + 1) % N] - P[i - 1]) if closed else (P[min(i + 1, N - 1)] - P[max(i - 1, 0)])
        t.normalize()
        up = (up - t * up.dot(t)).normalized()
        s = t.cross(up)
        rr = r * (0.84 if ribbed and i % 2 else 1.0)
        ring = [bm.verts.new(p + (up * math.cos(2 * math.pi * k / n) + s * math.sin(2 * math.pi * k / n)) * rr) for k in range(n)]
        for v in ring:
            wt[tuple(round(c, 5) for c in v.co)] = i / (N - 1)
        rings.append(ring)
    for r0, r1 in list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else []):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    if isinstance(j, tuple):
        ja, jb = JN.index(j[0]), JN.index(j[1])

        def jf(co):
            t = wt.get(tuple(round(c, 5) for c in co), 0)
            return ja, jb, t * t * (3 - 2 * t)
        return add(bm, jf, mat, 'hose')
    return add(bm, j, mat, 'tube')


def oval(w, h, e, k, n):
    a = 2 * math.pi * k / n
    c, s = math.cos(a), math.sin(a)
    return math.copysign(abs(c) ** (2 / e), c) * w / 2, math.copysign(abs(s) ** (2 / e), s) * h / 2


def dome(j, mat, c, w, h, bulge, e=4.0, n=40, rings=5, rot=(0, 0, 0), curve_x=0.0, keep=True):
    """Superellipse cushion facing +z (visor, eyes, lamps)."""
    bm = bmesh.new()
    rr = []
    for i in range(rings):
        s = math.cos(i / rings * math.pi / 2) if i else 1
        z = math.sin(i / rings * math.pi / 2) * bulge
        rr.append([bm.verts.new((x * s, y * s, z - curve_x * (x * s) ** 2)) for x, y in (oval(w, h, e, k, n) for k in range(n))])
    top = bm.verts.new((0, 0, bulge))
    for r0, r1 in zip(rr, rr[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    for k in range(n):
        bm.faces.new((rr[-1][k], rr[-1][(k + 1) % n], top))
    place(bm, c, rot)
    o = add(bm, j, mat, 'dome')
    if not keep:
        parts.remove(o)
    return o


def collar(j, mat, c, prof, e, n):
    """Closed oval sleeve along z; prof = [(z, width, height), ...]."""
    bm = bmesh.new()
    rr = [[bm.verts.new((c[0] + x, c[1] + y, z)) for x, y in (oval(w, h, e, k, n) for k in range(n))] for z, w, h in prof]
    for r0, r1 in zip(rr, rr[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    bm.faces.new(rr[0][::-1])
    bm.faces.new(rr[-1])
    return add(bm, j, mat, 'collar')


def screw(j, p, d, r=0.011, mat='steel'):
    p, d = Vector(p), Vector(d).normalized()
    lathe(j, mat, p - d * 0.004, p + d * 0.006, [(0, r), (0.75, r), (1, r * 0.6)], 7)


def text(j, body, c, size, rot, mat='ink'):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u = body, size, 'CENTER', 'CENTER', 2
    cu.offset = size * 0.018
    o = bpy.data.objects.new('t', cu)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(o)
    place(bm, c, rot)
    n = Euler(rot).to_matrix() @ Vector((0, 0, 1))
    ob = add(bm, j, mat, 'text')
    # recalc_face_normals is arbitrary on open sheets: orient by hand
    nb = B(n)
    me = ob.data
    me.update()
    if me.polygons and sum((p.normal.dot(nb) for p in me.polygons)) < 0:
        me.flip_normals()


def quad_marks(j, mat, c, size, rot=(0, 0, 0)):
    box(j, mat, c, size, 0.003, 1, rot)


PI = math.pi
HP, BD, HD, PK, AR, FR, TO, AL, FL = JN


def limb(a, b):
    """Euler rotation that takes +y onto the direction a -> b."""
    d = Vector(b) - Vector(a)
    return (math.atan2(d.z, math.hypot(d.x, d.y)), 0, -math.atan2(d.x, d.y))


def build_legs():
    """Thigh and shin are separate blocks with dark joints between them. He stands in a stride: left foot forward, shins upright."""
    box(HP, 'grey', (0, 0.665, 0), (0.36, 0.13, 0.30), 0.03, 2)
    box(HP, 'cream', (0, 0.665, 0.145), (0.20, 0.14, 0.07), 0.02, 2)
    screw(HP, (-0.07, 0.665, 0.18), (0, 0, 1))
    screw(HP, (0.07, 0.665, 0.18), (0, 0, 1))
    for s in (-1, 1):
        hip, knee, foot = Vector((s * 0.205, 0.625, 0)), Vector((s * 0.245, 0.385, s * 0.092 + 0.012)), Vector((s * 0.250, 0, s * 0.108))
        x, fz = foot.x, foot.z
        cyl(HP, 'rubber', (s * 0.10, 0.63, 0), (s * 0.31, 0.63, 0), 0.080, 20)
        cyl(HP, 'steel', (s * 0.31, 0.63, 0), (s * 0.335, 0.63, 0), 0.056, 18)
        screw(HP, (s * 0.335, 0.63, 0), (s, 0, 0), 0.02)
        # thigh
        rot, at = limb(knee, hip), lambda t: tuple(knee.lerp(hip, t))
        box(HP, 'cream', at(0.60), (0.228, 0.172, 0.248), 0.034, 2, rot, (0.96, 0.94), 0.006)
        bellows(HP, 'rubber', at(0.36), at(0.02), 0.078, 3)
        # knee: a dark drum with steel caps, well clear of both shells
        cyl(HP, 'gun', (knee.x - 0.105, knee.y, knee.z), (knee.x + 0.105, knee.y, knee.z), 0.062, 18)
        for q in (-1, 1):
            cyl(HP, 'steel', (knee.x + q * 0.100, knee.y, knee.z), (knee.x + q * 0.118, knee.y, knee.z), 0.040, 14, 0.004)
            screw(HP, (knee.x + q * 0.118, knee.y, knee.z), (q, 0, 0), 0.017)
        cyl(HP, 'rubber', (x, 0.37, fz + 0.005), (x, 0.31, fz), 0.076, 16)
        # shin: a straight block
        box(HP, 'cream', (x, 0.238, fz), (0.252, 0.182, 0.272), 0.034, 2, (0, 0, 0), (0.88, 0.86), 0.007)
        box(HP, 'grey', (x, 0.240, fz - 0.132), (0.13, 0.12, 0.04), 0.012, 1)
        for yy in (0.195, 0.285):
            screw(HP, (x + s * 0.119, yy, fz + 0.080), (s, 0, 0))
            screw(HP, (x + s * 0.119, yy, fz - 0.080), (s, 0, 0))
        # ankle
        bellows(HP, 'rubber', (x, 0.170, fz), (x, 0.100, fz), 0.082, 2, 16)
        for q in (-1, 1):
            cyl(HP, 'steel', (x + q * 0.080, 0.128, fz), (x + q * 0.100, 0.128, fz), 0.026, 12, 0.003)
        # boot: dark sole, big orange toe cap
        box(HP, 'rubber', (x, 0.026, fz + 0.045), (0.285, 0.052, 0.47), 0.016, 1)
        for k in range(5):
            box(HP, 'rubber', (x, 0.018, fz - 0.150 + k * 0.098), (0.302, 0.036, 0.045), 0.006, 1)
        box(HP, 'grey', (x, 0.080, fz - 0.045), (0.245, 0.075, 0.27), 0.024, 2, (0, 0, 0), (0.80, 0.82))
        box(HP, 'orange', (x, 0.088, fz + 0.175), (0.272, 0.112, 0.205), 0.042, 3, (0.10, 0, 0), (0.86, 0.70))
        screw(HP, (x + s * 0.118, 0.080, fz + 0.03), (s, 0.1, 0))
        screw(HP, (x + s * 0.118, 0.080, fz - 0.10), (s, 0.1, 0))


def build_body():
    bellows(BD, 'rubber', (0, 0.70, 0), (0, 0.84, 0), 0.165, 4, 24)
    shell = material('cream', [('y', 1.115), ('x', 0.215), ('x', -0.215)])
    box(BD, shell, (0, 1.015, -0.005), (0.66, 0.37, 0.50), 0.085, 4, (0, 0, 0), (0.94, 0.90))
    box(BD, 'cream', (0, 0.845, 0.0), (0.46, 0.09, 0.38), 0.03, 2, (0, 0, 0), (1.15, 1.12))
    cyl(BD, 'grey', (0, 1.18, 0), (0, 1.235, 0), 0.20, 28, 0.012)
    bellows(BD, 'rubber', (0, 1.215, 0), (0, 1.32, 0), 0.135, 3, 22)
    # chest: the gauge plate of the game; its frame is dark, so that the arm stands out in front of it
    box(BD, 'grey', (0, 1.035, 0.240), (0.36, 0.17, 0.05), 0.016, 2)
    box(BD, 'ink', (0, 1.035, 0.262), (0.27, 0.095, 0.016), 0.006, 1)
    for x in (-0.158, 0.158):
        for y in (0.97, 1.10):
            screw(BD, (x, y, 0.265), (0, 0, 1), 0.010)
    for k in range(4):
        box(BD, 'grey', (0.0, 0.905 + k * 0.017, 0.236), (0.16, 0.008, 0.02), 0.002, 1)
    for s in (-1, 1):
        cyl(BD, 'grey', (s * 0.28, 1.06, 0), (s * 0.37, 1.06, 0), 0.125, 24, 0.01)
        cyl(BD, 'steel', (s * 0.36, 1.06, 0), (s * 0.42, 1.06, 0), 0.085, 20)
        # service cables looping round the waist
        tube(BD, 'rubber', [(s * 0.25, 0.92, 0.18), (s * 0.31, 0.83, 0.14), (s * 0.24, 0.77, 0.02), (s * 0.27, 0.84, -0.16), (s * 0.22, 0.93, -0.25)], 0.018, 8, 18, True)
        tube(BD, 'rubber', [(s * 0.21, 0.90, 0.19), (s * 0.23, 0.80, 0.17), (s * 0.17, 0.75, 0.08), (s * 0.16, 0.80, -0.14)], 0.010, 6, 12)
        cyl(BD, 'brass', (s * 0.25, 0.945, 0.185), (s * 0.25, 0.90, 0.19), 0.026, 10, 0.004)
        box(BD, 'grey', (s * 0.315, 0.96, 0.10), (0.04, 0.10, 0.12), 0.010, 1)


def build_head():
    shell = material('cream', [('z', 0.13), ('y', 1.80), ('x', 0.0)])
    # rounded, slightly wedge-shaped skull: 0.98 wide x 0.72 high x 0.84 deep like the game's
    box(HD, shell, (0, 1.605, -0.005), (0.90, 0.68, 0.80), 0.165, 6, (0, 0, 0), (0.93, 0.93))
    box(HD, 'grey', (0, 1.30, 0.0), (0.46, 0.06, 0.44), 0.02, 2)
    # visor
    n = 44
    collar(HD, 'cream', (0, 1.595), [(0.24, 0.80, 0.545), (0.385, 0.80, 0.545), (0.392, 0.77, 0.515)], 4.2, n)
    ring = [(x, y + 1.595, 0.392) for x, y in (oval(0.765, 0.51, 4.2, k, n) for k in range(n))]
    tube(HD, 'cream', ring, 0.030, 8, closed=True, raw=True)
    dome(HD, 'visor', (0, 1.595, 0.383), 0.725, 0.47, 0.045, 4.0, 44, 6)
    for x in (-1, 1):
        for y in (1.385, 1.805):
            screw(HD, (x * 0.335, y, 0.412), (0, 0, 1), 0.012)
    # brow plate and top hatch
    box(HD, 'orange', (0, 1.905, 0.16), (0.30, 0.05, 0.20), 0.018, 2, (0.10, 0, 0))
    text(HD, 'BOLT-7', (0, 1.933, 0.16), 0.062, (-PI / 2 + 0.10, 0, 0))
    box(HD, 'cream', (0, 1.935, -0.14), (0.44, 0.035, 0.30), 0.014, 2, (-0.03, 0, 0), panel=0.004)
    for x in (-0.19, 0.19):
        for z in (-0.26, -0.02):
            screw(HD, (x, 1.953, z), (0, 1, 0), 0.010)
    for s in (-1, 1):
        # side plate with the round "ear"
        box(HD, 'orange', (s * 0.440, 1.60, -0.06), (0.075, 0.40, 0.40), 0.034, 3, (0, 0, s * 0.04))
        box(HD, 'grey', (s * 0.476, 1.60, -0.06), (0.03, 0.26, 0.26), 0.02, 2, (0, 0, s * 0.04))
        text(HD, '07', (s * 0.4865, 1.435, -0.06), 0.062, (0, s * PI / 2, s * 0.04))
        cyl(HD, 'orange', (s * 0.475, 1.60, -0.06), (s * 0.515, 1.60, -0.06), 0.102, 26, 0.010)
        cyl(HD, 'steel', (s * 0.50, 1.60, -0.06), (s * 0.527, 1.60, -0.06), 0.052, 20)
        for y in (-0.155, 0.155):
            for z in (-0.155, 0.155):
                screw(HD, (s * (0.479 - y * 0.04), 1.60 + y, -0.06 + z), (s, 0, 0), 0.013)
        for k in range(4):
            box(HD, 'ink', (s * 0.418, 1.395, -0.12 + k * 0.035), (0.02, 0.055, 0.014), 0.003, 1)
    # back: vent block and cable socket
    box(HD, 'grey', (0, 1.60, -0.395), (0.42, 0.26, 0.05), 0.016, 2)
    for k in range(5):
        box(HD, 'ink', (0, 1.52 + k * 0.04, -0.421), (0.32, 0.018, 0.014), 0.003, 1)
    # antenna on his left, like the game
    cyl(HD, 'grey', (0.24, 1.90, -0.06), (0.24, 1.955, -0.06), 0.042, 16)
    bellows(HD, 'steel', (0.24, 1.95, -0.06), (0.24, 2.03, -0.06), 0.020, 5, 10, 0.25)
    cyl(HD, 'steel', (0.24, 2.02, -0.06), (0.24, 2.245, -0.06), 0.008, 8, 0.002)
    cyl(HD, 'grey', (0.24, 2.225, -0.06), (0.24, 2.25, -0.06), 0.019, 10, 0.004)


def build_pack():
    """The battery pack: a strong orange block as tall as the torso, with rounded corners, a handle and latches."""
    body = material('orange', [('y', 1.170)])
    W, zc = 0.365, -0.490  # half width, centre
    box(PK, 'grey', (0, 1.00, -0.300), (0.50, 0.42, 0.09), 0.014, 1)
    box(PK, body, (0, 1.000, zc), (2 * W, 0.65, 0.33), 0.070, 4)
    for y in (0.765, 1.235):  # dark bands round the block
        box(PK, 'grey', (0, y, zc), (2 * W + 0.012, 0.050, 0.342), 0.066, 4)
    for s in (-1, 1):
        for y in (0.765, 1.235):
            screw(PK, (s * (W + 0.005), y, zc - 0.075), (s, 0, 0), 0.012)
            screw(PK, (s * (W + 0.005), y, zc + 0.075), (s, 0, 0), 0.012)
        # latches over the lid seam and the LED window on both flanks (the camera sees his right side)
        for z in (-0.075, 0.075):
            box(PK, 'steel', (s * (W + 0.006), 1.150, zc + z), (0.022, 0.095, 0.045), 0.006, 1)
            box(PK, 'gun', (s * (W + 0.018), 1.135, zc + z), (0.012, 0.045, 0.030), 0.004, 1)
        box(PK, 'ink', (s * (W + 0.001), 0.960, zc + 0.045), (0.014, 0.27, 0.085), 0.006, 1)
        box(PK, 'hazard', (s * (W - 0.0005), 0.870, zc - 0.075), (0.008, 0.07, 0.09), 0.002, 1)
    # back face: louvred plate, name
    zb = zc - 0.165
    box(PK, 'grey', (0, 0.920, zb), (0.38, 0.19, 0.03), 0.010, 2)
    for k in range(5):
        box(PK, 'ink', (0, 0.858 + k * 0.031, zb - 0.016), (0.31, 0.014, 0.012), 0.003, 1)
    text(PK, 'BOLT-7', (0, 1.090, zb - 0.0015), 0.105, (0, PI, 0))
    # socket underneath for the cable from the battery case (the scene plugs it in at about (-0.1, 0.6, -0.48))
    lathe(PK, 'gun', (-0.10, 0.70, -0.48), (-0.10, 0.585, -0.48), [(0, 0.055), (0.45, 0.055), (0.5, 0.046), (1, 0.043)], 14)
    # carrying handle
    for s in (-1, 1):
        box(PK, 'steel', (s * 0.17, 1.335, zc - 0.03), (0.05, 0.05, 0.07), 0.010, 1)
        cyl(PK, 'steel', (s * 0.17, 1.335, zc - 0.03), (s * 0.17, 1.420, zc - 0.03), 0.016, 10, 0.003)
    cyl(PK, 'rubber', (-0.195, 1.425, zc - 0.03), (0.195, 1.425, zc - 0.03), 0.026, 12)
    for x in (-0.09, 0.09):
        cyl(PK, 'brass', (x, 1.315, zc - 0.02), (x, 1.350, zc - 0.02), 0.026, 12, 0.004)
        tube((PK, HD), 'rubber', [(x, 1.345, zc - 0.02), (x * 1.1, 1.44, zc + 0.01), (x * 1.3, 1.50, -0.47), (x * 1.2, 1.55, -0.42)], 0.017, 8, 14, True)


def build_arm(s, up, fo, S, E, H):
    """White shells on upper arm and forearm, dark rubber at the elbow and wrist."""
    cyl(up, 'grey', (S[0] - s * 0.055, S[1], 0), (S[0] + s * 0.075, S[1], 0), 0.112, 26, 0.018)
    cyl(up, 'steel', (S[0] + s * 0.07, S[1], 0), (S[0] + s * 0.105, S[1], 0), 0.060, 18)
    screw(up, (S[0] + s * 0.105, S[1], 0), (s, 0, 0), 0.024)
    # pauldron and upper arm
    box(up, 'cream', (S[0] + s * 0.030, S[1] + 0.055, 0), (0.18, 0.16, 0.25), 0.045, 3, (0, 0, -s * 0.18), (0.8, 0.8))
    mx = (S[0] + E[0]) / 2 + s * 0.005
    box(up, 'cream', (mx, 0.920, 0), (0.175, 0.150, 0.190), 0.032, 2, (0, 0, 0), (0.94, 0.94), 0.005)
    # elbow: ribbed sleeve and a wide dark drum
    bellows(up, 'rubber', (mx, 0.860, 0), (E[0], E[1] - 0.005, 0), 0.068, 3)
    cyl(up, 'gun', (E[0] - 0.085, E[1], 0), (E[0] + 0.085, E[1], 0), 0.064, 18)
    for q in (-1, 1):
        cyl(up, 'steel', (E[0] + q * 0.08, E[1], 0), (E[0] + q * 0.10, E[1], 0), 0.040, 16, 0.004)
        screw(up, (E[0] + q * 0.10, E[1], 0), (q, 0, 0), 0.017)
    bellows(fo, 'rubber', (H[0], E[1] - 0.015, 0), (H[0], E[1] - 0.085, 0), 0.070, 2)
    # forearm shell, flares toward the wrist
    y = E[1] - 0.160
    box(fo, material('cream', [('clean', 0)]), (H[0], y, 0), (0.205, 0.180, 0.215), 0.036, 2, (0, 0, 0), (0.84, 0.84), 0.006)
    for z in (-0.06, 0.06):
        screw(fo, (H[0] + s * 0.098, y - 0.03, z), (s, 0, 0), 0.012)
    cyl(fo, 'gun', (H[0], y - 0.075, 0), (H[0], y - 0.115, 0), 0.080, 18)
    tube(fo, 'rubber', [(H[0] - s * 0.03, E[1] - 0.02, -0.085), (H[0] - s * 0.03, E[1] - 0.10, -0.128), (H[0] - s * 0.03, y - 0.05, -0.122), (H[0] - s * 0.02, y - 0.11, -0.06)], 0.012, 6, 10)
    # palm
    box(fo, 'rubber', (H[0], H[1] + 0.022, 0), (0.135, 0.070, 0.140), 0.020, 2)


CLEAN = [('clean', 0)]


def fingers(j, H, s, curl):
    """Three thick dark fingers and a thumb."""
    for k in (-1, 0, 1):
        z = k * 0.046
        box(j, material('gun', CLEAN), (H[0] + s * 0.062, H[1] - 0.018, z), (0.038, 0.080, 0.039), 0.010, 2, (0, 0, s * 0.10))
        box(j, material('rubber', CLEAN), (H[0] + s * (0.056 - curl * 0.024), H[1] - 0.080, z), (0.034, 0.064, 0.035), 0.009, 1, (0, 0, -s * (0.35 + curl)))
    box(j, material('gun', CLEAN), (H[0] - s * 0.060, H[1] - 0.020, 0.012), (0.040, 0.080, 0.048), 0.011, 2, (0, 0, -s * 0.10))
    box(j, material('rubber', CLEAN), (H[0] - s * 0.046, H[1] - 0.080, 0.012), (0.034, 0.060, 0.042), 0.009, 1, (0, 0, s * (0.4 + curl)))


def build_torch():
    """Gunmetal body, one orange band, dark nozzle. Dark on purpose: it has to stand out against the lit arm and the sparks."""
    h, d = Vector(HR) + Vector((0, -0.035, 0)), TORCH_DIR
    d2 = (TORCH_TIP - h).normalized()
    L = (TORCH_TIP - h).length

    def at(t):
        return tuple(h + d2 * t)
    lathe(TO, material('gun', CLEAN), at(-0.18), at(0.09), [(0, 0.026), (0.06, 0.044), (0.2, 0.044), (0.24, 0.037), (0.88, 0.037), (1, 0.050)], 18)
    lathe(TO, material('gun', CLEAN), at(0.085), at(0.235), [(0, 0.044), (0.06, 0.061), (0.94, 0.061), (1, 0.050)], 20)
    for k in range(3):
        lathe(TO, material('rubber', CLEAN), at(0.105 + k * 0.038), at(0.123 + k * 0.038), [(0, 0.060), (0.2, 0.066), (0.8, 0.066), (1, 0.060)], 18)
    lathe(TO, material('orange', CLEAN), at(0.230), at(0.330), [(0, 0.050), (0.08, 0.064), (0.90, 0.064), (1, 0.052)], 20)
    lathe(TO, material('gun', CLEAN), at(0.325), at(L - 0.13), [(0, 0.046), (0.08, 0.052), (0.42, 0.052), (0.50, 0.036), (0.86, 0.036), (0.9, 0.044), (1, 0.044)], 18)
    lathe(TO, material('brass', CLEAN), at(L - 0.135), at(L - 0.105), [(0, 0.044), (0.2, 0.049), (0.8, 0.049), (1, 0.042)], 18)
    lathe(TO, material('gun', CLEAN), at(L - 0.108), at(L - 0.004), [(0, 0.040), (0.35, 0.040), (0.95, 0.021), (1, 0.017)], 18)
    # gas valve and feed pipe along the barrel
    side = Vector((-1, 0, 0))
    v = Vector(at(0.16)) + side * 0.080
    cyl(TO, material('brass', CLEAN), tuple(v - side * 0.026), tuple(v + side * 0.026), 0.020, 12, 0.003)
    tube(TO, material('steel', CLEAN), [tuple(Vector(at(0.08)) + side * 0.060), tuple(Vector(at(0.17)) + side * 0.078), tuple(Vector(at(0.33)) + side * 0.072), tuple(Vector(at(0.46)) + side * 0.036)], 0.010, 6, 12)
    # hose to the pack; weights run from the pack to the torch
    e = at(-0.175)
    tube((PK, TO), material('rubber', CLEAN), [(-0.375, 0.80, -0.45), (-0.45, 0.74, -0.49), (-0.56, 0.58, -0.45), (-0.57, 0.47, -0.32), tuple(Vector(e) - d2 * 0.06), e], 0.023, 8, 44, True)
    cyl(PK, 'brass', (-0.355, 0.80, -0.45), (-0.395, 0.798, -0.45), 0.035, 12, 0.004)


def glow(kind):
    """Emissive pieces are separate small meshes: they need their own materials."""
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    return m


def finish(objs):
    activate(*objs)
    bpy.ops.object.join()
    o = bpy.context.object
    md = o.modifiers.new('t', 'TRIANGULATE')
    md.keep_custom_normals = True
    bpy.ops.object.modifier_apply(modifier='t')
    return o


def main():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    build_legs()
    build_body()
    build_head()
    build_pack()
    build_arm(-1, AR, FR, SR, ER, HR)
    build_arm(1, AL, FL, SL, EL, HL)
    fingers(FR, HR, -1, 0.35)
    fingers(FL, HL, 1, 0.55)
    build_torch()
    for o in parts:
        activate(o)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
        md = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        md.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier='w')
    body = finish(parts[:])
    body.name = 'Bolt_Skin'
    print('BOLT skin tris', len(body.data.polygons))

    # emissive pieces
    gm = glow('glow')
    parts.clear()
    for s in (-1, 1):
        dome(HD, gm, (s * 0.150, 1.600, 0.4225), 0.088, 0.190, 0.012, 3.0, 24, 3, (0, s * 0.10, 0))
    eyes = finish(parts[:])
    parts.clear()
    for k in range(4):
        box(BD, gm, (-0.0975 + k * 0.065, 1.035, 0.271), (0.040, 0.066, 0.008), 0.003, 1)
    for s in (-1, 1):
        for k in range(5):
            box(PK, gm, (s * 0.3745, 0.860 + k * 0.05, -0.445), (0.006, 0.032, 0.058), 0.002, 1)
    leds = finish(parts[:])
    parts.clear()
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.036)
    place(bm, (0.24, 2.275, -0.06), (0, 0, 0))
    add(bm, HD, gm)
    tip = finish(parts[:])
    for o in (eyes, leds, tip):
        o.hide_render = True  # keep them out of the occlusion bake
        for p in o.data.polygons:
            p.use_smooth = True

    # atlas
    activate(body)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    # tilt texel density toward what the camera sees: head, arms and torch over soles and undersides
    me = body.data
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    j0 = np.empty(len(me.vertices), np.float32)
    me.attributes['j0'].data.foreach_get('value', j0)
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', vi)
    dens = np.array([0.85, 0.9, 1.05, 1.0, 1.05, 1.1, 1.15, 0.9, 0.95])[j0[vi].astype(int)]
    me.uv_layers.active.data.foreach_set('uv', (uv * dens[:, None]).ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=0.0015, shape_method='CONCAVE' if not FAST else 'AABB')
    bpy.ops.object.mode_set(mode='OBJECT')

    cycles(8 if FAST else 32)
    imgs = {'color': new_image('bc', SIZE), 'orm': new_image('orm', SIZE, True), 'pbr': new_image('nrm', SIZE, True)}
    for mode, img in imgs.items():
        if mode == 'pbr':
            bpy.context.scene.cycles.samples = 4 if FAST else 12
        set_mode(mode)
        bake_target(body, img)
        activate(body)
        bpy.ops.object.bake(type='NORMAL' if mode == 'pbr' else 'EMIT', margin=6)
        print('BAKED', mode)
    if PREVIEW:
        preview(gm)
    export(body, eyes, leds, tip, {k: image_array(v)[..., :3] for k, v in imgs.items()})


def preview(gm):
    set_mode('pbr')
    for o in bpy.data.objects:
        o.hide_render = False
    b = gm.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value = (0.1, 0.8, 1, 1)
    b.inputs['Emission Strength'].default_value = 4
    sc = cycles(24)
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.14, 0.24, 1)
    sc.world = w
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.color = 5, (1, 0.78, 0.52)
    sun.rotation_euler = Vector((0.75, 0.55, -0.35)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 60
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 700, 800
    for name, p in (('front', (-2.0, 1.7, 4.2)), ('side', (-4.6, 1.8, 0.8)), ('back', (-2.6, 2.1, -3.9))):
        cam.location = B(p)
        cam.rotation_euler = (B((0, 1.12, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREVIEW, 'bolt_%s.png' % name)
        bpy.ops.render.render(write_still=True)


def export(body, eyes, leds, tip, img):
    g = Glb()
    orm = img['orm'].copy()
    orm[..., 0] = blur(orm[..., 0], 1)  # take the sampling noise out of the occlusion
    n = SIZE // 2
    half = orm.reshape(n, 2, n, 2, 3).mean((1, 3))
    tc = g.texture(jpeg_bytes(img['color'], 54), 'bolt_color')
    to = g.texture(jpeg_bytes(half, 48), 'bolt_orm')
    tn = g.texture(jpeg_bytes(img['pbr'], 82), 'bolt_normal')
    mat = g.material('Bolt_Atlas', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicRoughnessTexture': {'index': to}},
                     occlusionTexture={'index': to}, normalTexture={'index': tn})
    cyan = g.emissive('Eye_Cyan', [0.06, 0.70, 1.0], 1.6)
    led = g.emissive('LED_Cyan', [0.06, 0.66, 1.0], 1.3)
    red = g.emissive('Tip_Red', [1.0, 0.07, 0.03], 1.8)

    root = g.node('Bolt', extras={'weldPose': WELD_POSE})
    ids = {}
    for name, (par, p) in JOINTS.items():
        q = JOINTS[par][1] if par else (0, 0, 0)
        ids[name] = g.node(name, ids[par] if par else root, translation=[round(a - b, 6) for a, b in zip(p, q)])
    g.node('Torch_Tip', ids['Bolt_Torch'], translation=[round(a - b, 6) for a, b in zip(TORCH_TIP, HR)])

    a = mesh_arrays(body, ('j0', 'j1', 'w1'), tangents=False)
    z = np.zeros(len(a['pos']))
    w1 = np.round(a['w1'] * 255) / 255
    a['joints'] = np.stack([a['j0'], np.where(w1 > 0, a['j1'], 0), z, z], 1)
    a['weights'] = np.stack([1 - w1, w1, z, z], 1)
    m, deq = g.mesh('Bolt_Skin', a, mat, quantize=True)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(JN), 1, 1))
    for i, k in enumerate(JN):
        # the bind matrices also undo the position quantisation
        ibm[i, :3, :3] *= deq['scale'][0]
        ibm[i, 3, :3] = np.array(deq['translation']) - np.array(JOINTS[k][1])
    g.j['skins'] = [{'inverseBindMatrices': g.accessor(ibm.reshape(-1, 16), target=None), 'joints': [ids[k] for k in JN], 'skeleton': ids[JN[0]]}]
    g.node('Bolt_Skin', root, mesh=m, skin=0)
    tris = a['idx'].size // 3
    for o, name, par, mt in ((eyes, 'Bolt_Eyes', 'Bolt_Head', cyan), (leds, 'Bolt_LED', 'Bolt_Body', led), (tip, 'Bolt_AntennaTip', 'Bolt_Head', red)):
        o.data.uv_layers.active or o.data.uv_layers.new()
        c = mesh_arrays(o, tangents=False)
        c.pop('uv')
        pivot = np.array(JOINTS[par][1])
        centre = c['pos'].mean(0) if name != 'Bolt_LED' else pivot
        c['pos'] = c['pos'] - centre
        mi, _ = g.mesh(name, c, mt)
        g.node(name, ids[par], mesh=mi, translation=(centre - pivot).round(6).tolist())
        tris += c['idx'].size // 3
    print('BOLT tris', tris, 'verts', len(a['pos']))
    os.makedirs(OUT, exist_ok=True)
    g.save(os.path.join(OUT, 'bolt.glb'))


main()
