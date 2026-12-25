"""The game's landmarks: the rabbit rock, the wall rock of puzzle 4, the ridge stones, and the ruined base.

    blender -b --factory-startup -P art/blender/game_landmarks.py -- [out=dir] [only=rocks,base] [data=dir] [--fast]

Writes src/assets/models/landmarks.glb (nodes Rabbit, Wall, Ridge_0..4, all from one atlas) and base.glb (node Base).
The rocks start from the approved shapes (tools/prototype-shapes.ts, needs node) and only their surface is reworked, so
place, size and silhouette stay. Only occlusion, dirt and wear are baked, never sunlight.
"""
import json
import os
import subprocess
import sys
import tempfile

import bpy
import numpy as np

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib_ground as lg  # noqa: E402
import lib_hard as lh  # noqa: E402
from lib_ground import perlin3, smooth  # noqa: E402
from lib_hard import DARK, DISH, GREY, GUN, ORANGE, RUBBER, STEEL, WHITE, BLUE, R, S, T, Vector, frame  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OPT = dict(a.split('=', 1) for a in ARGS if '=' in a)
FAST = '--fast' in ARGS
ROOT = os.path.join(HERE, '..', '..')
OUT = OPT.get('out', os.path.join(ROOT, 'src/assets/models'))
ONLY = OPT.get('only', 'rocks,base').split(',')


def filled(img, normal):
    """A baked image with its empty parts filled with a flat normal or the mean colour, which else bleed in as black from a distance."""
    a = lg.image_array(img)[..., :3].copy()
    void = a.max(2) < 0.004
    a[void] = (0.5, 0.5, 1.0) if normal else a[~void].mean(0)
    return a


def save444(img, quality, normal=False):
    """4:4:4 JPEG bytes of a baked image (normal maps suffer from halved chroma)."""
    import OpenImageIO as oiio
    a = np.ascontiguousarray(filled(img, normal))
    b = oiio.ImageBuf(oiio.ImageSpec(a.shape[1], a.shape[0], 3, 'uint8'))
    b.set_pixels(oiio.ROI(), a)
    b.specmod().attribute('jpeg:subsampling', '4:4:4')
    b.specmod().attribute('Compression', 'jpeg:%d' % quality)
    p = os.path.join(tempfile.mkdtemp(), 'i.jpg')
    if not b.write(p):
        raise RuntimeError(b.geterror())
    with open(p, 'rb') as f:
        return f.read()


# ---------- rock landmarks ----------

#        parts (prefix)  voxel  relief  triangles  texel share
ROCKS = [('Rabbit', 'rabbit.', 0.055, 0.75, 3300, 1.0), ('Wall', 'wall.', 0.055, 0.8, 3600, 0.95)] + [('Ridge_%d' % i, 'ridge.%d' % i, 0.022, 0.30, 270, 1.9) for i in range(5)]
C15, S15 = np.cos(np.radians(15)), np.sin(np.radians(15))


def box(at, size, turn=(0, 0, 0)):
    """Triangles of a turned box; game axes (x, y up, z towards the viewer of puzzle 4), turn in degrees about x, y, z."""
    c = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * np.array(size) / 2
    for ax, d in enumerate(turn):
        a, i, j = np.radians(d), (ax + 1) % 3, (ax + 2) % 3
        u, v = c[:, i] * np.cos(a) - c[:, j] * np.sin(a), c[:, i] * np.sin(a) + c[:, j] * np.cos(a)
        c[:, i], c[:, j] = u, v
    quads = ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))
    return (c[[i for a, b, d, e in quads for i in (a, b, d, a, d, e)]] + np.array(at)).reshape(-1, 3)


def wall_blocks(tri):
    """Big blocks standing 0.3 to 1.3 m out of both faces of the wall, inside its outline; some close the joints between the slabs."""
    rng, out = np.random.default_rng(41), []

    def face(x, y, side):
        """Where the approved shape's front (side 1) or back (-1) lies at x, y."""
        a, b, c = tri[0::3], tri[1::3], tri[2::3]
        d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
        d = np.where(np.abs(d) < 1e-9, 1e-9, d)
        u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / d
        v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / d
        z = (a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2]))[(u >= 0) & (v >= 0) & (u + v <= 1)]
        return (z * side).max() if len(z) else 0.0
    #          x     y    width height out
    south = [(-7.5, 1.2, 2.9, 3.6, .85), (-5.1, 3.9, 2.5, 2.5, .45), (-5.0, .7, 2.2, 2.4, 1.25), (-3.1, 2.4, 1.9, 5.0, .40), (-1.4, 1.2, 2.3, 3.2, 1.10), (-1.3, 5.0, 2.9, 2.5, .65),
             (.9, 2.4, 2.1, 4.8, .50), (2.7, 1.6, 2.0, 5.2, .35), (4.5, 3.9, 2.3, 2.6, .90), (6.9, 1.2, 2.9, 3.5, 1.15), (6.9, 4.9, 2.1, 2.0, .45), (4.5, .6, 1.8, 2.2, .60)]
    north = [(-7.3, 1.6, 2.7, 3.4, .80), (-4.9, 2.6, 2.3, 4.4, .40), (-3.0, 1.4, 1.9, 3.6, .90), (-.8, 3.9, 2.8, 2.9, .60), (-.6, .9, 2.4, 2.5, 1.15), (2.5, 2.2, 2.2, 5.0, .40), (4.7, 1.0, 2.3, 2.8, 1.05), (6.6, 3.9, 2.4, 3.0, .60), (7.4, .8, 1.9, 2.4, .95)]
    # both ends step down in broken blocks, inside the reach of the last colliders
    for x, y, z, w, h, d in ((-9.0, 1.0, .25, 1.7, 4.6, 2.5), (-9.5, .2, -.55, 1.5, 2.9, 1.9), (-9.7, -.2, .75, 1.3, 1.9, 1.6), (8.6, .9, -.2, 1.6, 4.0, 2.4), (9.1, 0, .5, 1.4, 2.4, 1.8)):
        out.append(box((x, y, z), (w, h, d), (rng.uniform(-5, 5), rng.uniform(-16, 16), rng.uniform(-6, 6))))
    for side, rows in ((1, south), (-1, north)):
        for x, y, w, h, o in rows:
            z = np.median([face(x + i * w * .3, y + j * h * .3, side) for i in (-1, 0, 1) for j in (-1, 0, 1)])
            t = 2.0
            out.append(box((x, y, side * (min(z + o, 2.5) - t / 2)), (w, h, t), (side * rng.uniform(-5, 2), rng.uniform(-4, 4), rng.uniform(-5, 5))))
    return out


def rabbit_plinth():
    """What the rabbit's slab lies on: a broken pedestal that fills the undercut from the soil to the lip. It ends where Bolt's body ends (colliders + 0.5)."""
    rng, out = np.random.default_rng(42), [box((0, -1.2, 0), (8.6, 3.4, 4.0)), box((0, -1.2, 0), (5.0, 3.4, 5.6))]  # the core: its corners stay inside
    # colliders in props.ts: r 3.4 in the middle, r 2.0 at x = +-3.7
    t, az = np.arange(0, 9, .02), np.linspace(0, 2 * np.pi, 721)
    reach = np.array([max(np.max(np.where(np.hypot(t * np.cos(a) - cx, t * np.sin(a)) < r, t, 0)) for cx, r in ((0, 3.4), (3.7, 2.0), (-3.7, 2.0))) + 0.46 for a in az])
    x, z = reach * np.cos(az), reach * np.sin(az)
    run = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])
    # two courses of blocks side by side along that outline, no gaps between them; their faces lean back towards the lip
    for n, inset, tops, lean in ((19, .0, (.10, .40), (8, 16)), (17, .34, (.62, .86), (4, 11))):
        for i in range(n):
            u = (i + .5 * (n == 17) + rng.uniform(-.16, .16)) / n * run[-1] % run[-1]
            px, pz = np.interp(u, run, x), np.interp(u, run, z)
            qx, qz = (np.interp((u + .5) % run[-1], run, q) - np.interp((u - .5) % run[-1], run, q) for q in (x, z))
            a = np.arctan2(-qx, qz)  # outwards
            d, h, w = 2.4, 3.0, run[-1] / n * rng.uniform(1.25, 1.65)
            b = box((-d / 2, -h / 2, 0), (d, h, w), (rng.uniform(-3, 3), 0, 0))
            k = np.tan(np.radians(rng.uniform(*lean)))
            b[:, 0] -= k * np.maximum(b[:, 1] + 1.2, 0) + inset + rng.uniform(0, .16)  # 1.2 m below its top it stands furthest out
            b[:, 1] += rng.uniform(*tops) + b[:, 2] * np.tan(np.radians(rng.uniform(-7, 7)))
            a += np.radians(rng.uniform(-8, 8))
            out.append(np.stack([px + b[:, 0] * np.cos(a) - b[:, 2] * np.sin(a), b[:, 1], pz + b[:, 0] * np.sin(a) + b[:, 2] * np.cos(a)], 1))
    return out


def rabbit_slab(v, ears):
    """The approved mound with its thin points taken off: held inside an oval, which in depth comes close to the pedestal (seen from the photo's hollow that changes nothing)."""
    x, y, z = v[~ears].T
    q = np.maximum(1e-6, np.hypot(x / 7.4, z / 4.2))
    k = np.where(q > .9, .9 + (q - .9) * .2, q) / q
    v[~ears] = np.stack([x * k, y, z * k], 1)
    return v


def rabbit_lip():
    """The slab's edge: thick blocks with open joints between them instead of one sharp rim."""
    rng, out, n = np.random.default_rng(44), [], 13
    for i in range(n):
        a = 2 * np.pi * (i + rng.uniform(-.15, .15)) / n
        x, z = 6.55 * np.cos(a), 3.75 * np.sin(a)
        yaw = np.degrees(np.arctan2(3.75 * np.cos(a), -6.55 * np.sin(a)))  # along the rim
        out.append(box((x * .86, rng.uniform(-.02, .12), z * .83), (rng.uniform(2.1, 2.8), rng.uniform(1.1, 1.35), 1.5), (rng.uniform(-6, 6), -yaw + rng.uniform(-7, 7), rng.uniform(-5, 5))))
    return out


def ridge_blocks(k):
    """A low broken shelf towards the neighbours, so that the five stones are one outcrop."""
    rng, out = np.random.default_rng(50 + k), []
    for s in ((1,) if k == 0 else (-1,) if k == 4 else (-1, 1)):
        for u, w, h in ((.75, 1.0, .30), (1.15, .8, .16)):
            v = rng.uniform(-.25, .25)
            out.append(box((s * u * C15 - v * S15, h / 2 - .3 + rng.uniform(-.05, .05), s * u * S15 + v * C15), (.75, h + .6, w * rng.uniform(1.0, 1.4)), (rng.uniform(-6, 6), -15 + rng.uniform(-22, 22), rng.uniform(-9, 9))))
    return out


def ridge_shape(p, k):
    """Each of the five stones breaks in its own way: flat breaks with crisp edges instead of one round loaf. The top keeps its height."""
    top, rng = p[:, 2].max(), np.random.default_rng(60 + k)

    def cut(n, share, hard=0.95):
        nonlocal p
        n = np.array(n, float) / np.linalg.norm(n)
        d = p @ n
        lim = np.quantile(d[p[:, 2] > 0.1], share)
        p = p - n * (np.maximum(d - lim, 0) * hard)[:, None]
    a0 = rng.uniform(0, 6.3)
    for i in range(6):
        a = a0 + i * 1.047 + rng.uniform(-.35, .35)
        cut((np.cos(a), np.sin(a), rng.uniform(-.1, .55)), rng.uniform(.80, .93))
    u = p[:, 0] * np.cos(a0) + p[:, 1] * np.sin(a0)
    v = -p[:, 0] * np.sin(a0) + p[:, 1] * np.cos(a0)
    lower = lambda q, by: np.where(p[:, 2] > 0.05, p[:, 2] - by * q * np.clip(p[:, 2] / .5, 0, 1), p[:, 2])
    if k == 0:    # split in two
        cut((.15, -.1, 1), .80)
        p[:, 2] = lower(np.exp(-((u + .12 * v) / .11) ** 2), .75)
        p[:, 2] = lower(smooth(.02, .10, u + .12 * v), .13)
    elif k == 1:  # a tilted slab
        cut((-.42, .16, 1), .62)
    elif k == 2:  # one corner has broken off
        cut((.08, .12, 1), .80)
        p[:, 2] = lower(smooth(.10, .20, u + .35 * v), .42)
    elif k == 3:  # tilted the other way, with a step
        cut((.36, -.22, 1), .68)
        p[:, 2] = lower(smooth(.28, .36, v - .2 * u), .24)
    else:         # a flat table with a cracked edge
        cut((-.05, -.12, 1), .72)
        p[:, 2] = lower(smooth(.38, .45, u), .30)
        p[:, 2] = lower(np.exp(-((v - .1) / .07) ** 2), .22)
    z = p[:, 2]
    p[:, 2] = np.where(z > 0, z * top / z.max(), z)
    return p


def shapes():
    d = OPT.get('data')
    if not d:
        d = tempfile.mkdtemp()
        subprocess.run(['node', os.path.join(ROOT, 'tools/ground-data.mjs'), d, 'shapes'], check=True)
    with open(os.path.join(d, 'shapes.json')) as f:
        return json.load(f)


def verts(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def chips(p, size, seed, slope, step=.9):
    """Flat breaks in space: each cell of a jittered grid is one tilted plane at its own depth. Returns (height, distance to the nearest edge in m, a random per cell)."""
    size = np.array(size, float)
    g = p / size
    c = np.floor(g)

    def rnd(q, i):
        return np.modf(np.abs(np.sin(q @ np.array([127.1, 311.7, 74.7]) + seed * 13.7 + i * 57.3) * 43758.5453))[0]
    d1, d2 = np.full(len(p), 9.0), np.full(len(p), 9.0)
    h, r = np.zeros(len(p)), np.zeros(len(p))
    for a in range(-1, 2):
        for b in range(-1, 2):
            for e in range(-1, 2):
                q = c + (a, b, e)
                f = np.stack([rnd(q, i) for i in range(3)], 1)
                d = (g - q - .15 - .7 * f) * size / size.mean()
                l = np.maximum(np.maximum(np.abs(d @ (.95, .28, .10)), np.abs(d @ (-.26, .95, -.12))), np.abs(d @ (-.12, .08, .99))) + .3 * np.sqrt((d * d).sum(1))
                t = np.stack([rnd(q, 3 + i) - .5 for i in range(3)], 1) * 2
                new = l < d1
                d2 = np.where(new, d1, np.minimum(d2, l))
                h = np.where(new, slope * (d * t).sum(1) * size.mean() + (rnd(q, 6) - .5) * step * slope * size.mean(), h)
                r = np.where(new, rnd(q, 7), r)
                d1 = np.where(new, l, d1)
    return h, (d2 - d1) * size.mean() * .5, r


def broken_rock(o, p, n, name, k):
    """Hard rock for the two big landmarks: steps and flat breaks with crisp, chipped edges at four scales, open joints and pits. No soft folds."""
    me = o.data
    # how far each point stands out of its surroundings: edges are chipped, notches stay
    e = np.empty(len(me.edges) * 2, int)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    cnt, s = np.bincount(e.ravel(), minlength=len(p)), p.copy()
    for _ in range(9):
        s = np.stack([np.bincount(e[:, 0], s[e[:, 1], i], len(p)) + np.bincount(e[:, 1], s[e[:, 0], i], len(p)) for i in range(3)], 1) / cnt[:, None]
    out = np.maximum(0, ((p - s) * n).sum(1))
    ear = smooth(1.9, 2.6, p[:, 2]) if name == 'Rabbit' else np.zeros(len(p))
    under = 1 - smooth(.0, .5, p[:, 2]) if name == 'Rabbit' else 0
    w = p + (.07 if name == 'Wall' else .14) * np.stack([perlin3(p / .9 + 20 * i, 3 + k) for i in range(3)], 1) + .035 * np.stack([perlin3(p / .22 + 20 * i, 6 + k) for i in range(3)], 1)
    h, tone, dark = np.zeros(len(p)), np.zeros(len(p)), np.zeros(len(p))
    #                    cell (x, depth, height)  slope
    big = ((1.9, 1.9, 2.5), .10) if name == 'Wall' else ((2.4, 2.4, 1.7), .10)
    for i, (size, slope) in enumerate((big, ((.80, .80, 1.0), .10), ((.38, .38, .44), .11), ((.20, .20, .20), .09))):
        a, edge, r = chips(w, size, 11 * k + i, slope, 1.8 if i == 0 else .9)
        a = a * (1 - .45 * ear) if i < 2 else a
        gap = smooth(.0, .25, perlin3(p / 1.3 + 9 * i, 80 + i)) if i < 2 else 0
        crack = gap * (1 - smooth(.0, .07 if i == 0 else .04, edge))
        h += a - (.16 if i == 0 else .06) * crack
        dark = np.maximum(dark, crack)
        tone += (.10, .09, .08, .05)[i] * (r - .5)
    chip = chips(w + 3.3, (.42, .42, .5), 97 + k, .2)[2]
    h -= out * (.12 + 1.5 * smooth(.60, .64, chip))
    rng = np.random.default_rng(700 + k)
    for i in rng.integers(0, len(p), 110):  # impact pits
        rp = .05 + .22 * rng.random() ** 3
        d = np.sqrt(((p - p[i]) ** 2).sum(1)) / rp
        h += rp * (-.34 * np.clip(1 - d * d, 0, 1) + .05 * np.exp(-((d - 1.1) / .25) ** 2))
    h = np.clip(h, -.34, .20)
    if name == 'Rabbit':  # deep notches would leave the thin lip in rags and icicles
        h = np.where(p[:, 2] < 1.9, np.clip(h, -.13, .12), h)
    top = n[:, 2] > .5
    h = np.where(top, np.clip(h, -.08, .08), h)  # the skyline is part of the puzzles
    p = p + n * h[:, None]
    me.vertices.foreach_set('co', p.ravel())
    me.update()
    me.shade_smooth()
    tone = .205 * (1 + tone + .05 * perlin3(p / 2.1, 11) + .05 * perlin3(p / .11, 12)) * (1 - .45 * dark) * (1 + .10 * np.clip(out / .06, 0, 1))
    tone = tone * (.74 + .26 * smooth(-.3, 1.3, p[:, 2])) * (1 - .30 * under)
    at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([tone[:, None] * np.array([1.0, .995, .985]), np.ones((len(p), 1))], 1).ravel().astype(np.float32))
    print('HI', name, len(p), 'verts', p.min(0).round(2), p.max(0).round(2), flush=True)
    return o


def rock_mesh(name, parts, voxel, amp, k):
    """The approved shape as one skin, its flat facets broken up into layered, cracked, pitted rock."""
    v = np.concatenate([np.array(p['tris'], float).reshape(-1, 3) for p in parts])
    if name == 'Rabbit':
        v = rabbit_slab(v, np.concatenate([np.full(len(p['tris']) // 3, 'ear' in p['name']) for p in parts]))
    if name == 'Wall':
        v[:, 2] *= 0.42  # thinner than approved: the blocks set in front of it bring it back to its depth
    more = wall_blocks(v) if name == 'Wall' else rabbit_plinth() + rabbit_lip() if name == 'Rabbit' else ridge_blocks(int(name[-1]))
    v = np.concatenate([v] + more)
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)  # y up -> z up
    me = bpy.data.meshes.new(name + '_hi')
    me.from_pydata(v.tolist(), [], np.arange(len(v)).reshape(-1, 3).tolist())
    o = bpy.data.objects.new(name + '_hi', me)
    bpy.context.collection.objects.link(o)
    lg.activate(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    voxel = voxel * (1.8 if FAST else 1)
    md = o.modifiers.new('r', 'REMESH')
    md.mode, md.voxel_size = 'VOXEL', voxel
    bpy.ops.object.modifier_apply(modifier='r')
    md = o.modifiers.new('s', 'LAPLACIANSMOOTH')  # rounds the straight facets without shrinking the whole
    md.lambda_factor, md.iterations, md.use_volume_preserve = 1.0, 4 if name.startswith('Ridge') else 1, True
    if name == 'Wall':
        o.modifiers.remove(md)  # its blocks keep their corners
    else:
        bpy.ops.object.modifier_apply(modifier='s')
    me = o.data
    p = verts(me)
    if name.startswith('Ridge'):
        p = ridge_shape(p, k - 2)
        me.vertices.foreach_set('co', p.ravel())
        me.update()
    n = np.empty(len(p) * 3)
    me.vertices.foreach_get('normal', n)
    n = n.reshape(-1, 3)
    if not name.startswith('Ridge'):
        return broken_rock(o, p, n, name, k)
    q = p + 0.5 * amp * np.stack([perlin3(p / (2.6 * amp) + 20 * i, 3) for i in range(3)], 1)
    up = q * np.array([1.0, 1.0, 0.34])  # features stand upright: the rock splits along steep joints
    h = 0.07 * perlin3(up / (2.3 * amp) + k * 9, 3)
    for f, a, s in ((1.75, 0.13, 5), (0.95, 0.07, 6)):  # broken plates: flat steps between worn faces
        h += a * (smooth(-0.12, 0.12, perlin3(up / (f * amp) + k * 3, s)) - 0.5)
    # joints: three sets of nearly flat, unevenly spaced splits; each block between them has weathered to its own depth
    cells = np.zeros(len(p))
    for i, (d, gap) in enumerate((((0.92, 0.38, 0.12), 2.7), ((-0.42, 0.89, 0.18), 2.4), ((0.16, -0.10, 0.98), 3.1))):
        u = p @ np.array(d) / (gap * amp) + 0.55 * perlin3(p / (2.8 * amp) + 40 + k, 60 + i) + 0.10 * perlin3(p / (0.5 * amp), 70 + i)
        c = np.floor(u)
        cells = cells * 57.0 + c
        edge = np.minimum(u - c, 1 - (u - c))
        open_ = smooth(0.02, 0.30, perlin3(p / (1.9 * amp) + 9 * i + k, 80 + i))  # most of a split is closed, the rest gapes
        h -= 0.24 * open_ * (1 - smooth(0.0, 0.015 + 0.055 * open_, edge))
    h += 0.24 * (np.modf(np.abs(np.sin(cells * 12.9898 + k)) * 43758.5453)[0] - 0.5)
    ledge = perlin3(q * np.array([0.25, 0.25, 1.5]) / amp + 5 + k, 9)
    h += 0.11 * smooth(-0.04, 0.04, ledge)
    fin = sum(a * perlin3(p / (f * amp) + k, 20 + i) for i, (f, a) in enumerate(((0.34, 0.050), (0.17, 0.038), (0.09, 0.022))))
    rng = np.random.default_rng(700 + k)
    for i in rng.integers(0, len(p), 60):  # impact pits
        rp = amp * (0.10 + 0.42 * rng.random() ** 3)
        e = np.sqrt(((p - p[i]) ** 2).sum(1)) / rp
        h = h - 0.30 * rp / amp * np.clip(1 - e * e, 0, 1) + 0.05 * rp / amp * np.exp(-((e - 1.1) / 0.25) ** 2)
    h = np.clip(h, -0.40, 0.22)
    h = np.where(n[:, 2] > 0.5, np.clip(h, -0.10, 0.10), h)  # the skyline is part of the puzzles
    p = p + n * ((h + fin) * amp)[:, None]
    me.vertices.foreach_set('co', p.ravel())
    me.update()
    me.shade_smooth()
    tone = 0.205 * (1 + 0.10 * perlin3(up / (1.6 * amp) + k, 11) + 0.12 * perlin3(p / (0.3 * amp), 12) + 0.16 * np.clip(h, -0.3, 0.12) + 3 * np.minimum(0, fin + 0.008))
    tone = tone * (1 + 0.14 * smooth(0.20, 0.5, perlin3(p / (0.42 * amp) + 4, 14)))
    tone = tone * (0.72 + 0.28 * smooth(-0.4 * amp, 1.6 * amp, p[:, 2]))  # less open sky, more old dust near the ground
    at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([tone[:, None] * np.array([1.0, 0.995, 0.985]), np.ones((len(p), 1))], 1).ravel().astype(np.float32))
    print('HI', name, len(p), 'verts', p.min(0).round(2), p.max(0).round(2), flush=True)
    return o


def tone_material(ao_dist):
    m = bpy.data.materials.new('tone')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out, em, vc, ao, cr, mul = (N('ShaderNode' + t) for t in ('OutputMaterial', 'Emission', 'Attribute', 'AmbientOcclusion', 'MapRange', 'VectorMath'))
    vc.attribute_name = 'tone'
    ao.samples = 8
    ao.inputs['Distance'].default_value = ao_dist
    cr.inputs['To Min'].default_value = 0.78
    mul.operation = 'SCALE'
    L(ao.outputs['AO'], cr.inputs['Value'])
    L(vc.outputs['Color'], mul.inputs[0])
    L(cr.outputs[0], mul.inputs['Scale'])
    L(mul.outputs[0], em.inputs['Color'])
    L(em.outputs[0], out.inputs['Surface'])
    return m


def build_rocks():
    src, size = shapes(), 512 if FAST else 1024
    lo_mat = bpy.data.materials.new('lo')
    lo_mat.use_nodes = True
    his, los = [], []
    for k, (name, prefix, voxel, amp, count, share) in enumerate(ROCKS):
        hi = rock_mesh(name, [s for s in src if s['name'].startswith(prefix)], voxel, amp, k)
        hi.data.materials.clear()
        hi.data.materials.append(tone_material(1.1 * amp))
        lo = hi.copy()
        lo.data = hi.data.copy()
        bpy.context.collection.objects.link(lo)
        lo.data.materials.clear()
        lo.data.materials.append(lo_mat)
        lg.activate(lo)
        md = lo.modifiers.new('d', 'DECIMATE')
        md.ratio = count / (2 * len(lo.data.polygons))
        md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
        # what lies deep in the soil is never seen
        me = lo.data
        z = verts(me)[:, 2]
        floor = -1.0 if amp > 0.5 else -0.9
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=1.1 if amp < .5 else .85, island_margin=0.0)
        bpy.ops.object.mode_set(mode='OBJECT')
        print('LO', name, len(me.polygons), 'lowest', z.min().round(2), 'floor', floor)
        uvl = me.uv_layers.active.data
        a = np.empty(len(uvl) * 2, np.float32)
        uvl.foreach_get('uv', a)
        area3 = sum(f.area for f in me.polygons)
        uv, tri = a.reshape(-1, 2), np.array([f.loop_indices[:] for f in me.polygons])
        e1, e2 = uv[tri[:, 1]] - uv[tri[:, 0]], uv[tri[:, 2]] - uv[tri[:, 0]]
        area2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
        uvl.foreach_set('uv', (a * share * np.sqrt(area3 / area2)).astype(np.float32))
        me.set_sharp_from_angle(angle=np.radians(75 if amp < .5 else 42))
        hi.location.x = lo.location.x = k * 40
        his.append(hi)
        los.append(lo)
    lg.activate(*los)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    lg.cycles(8 if FAST else 32)
    ic, inn = lg.new_image('lc', size), lg.new_image('ln', size, True)
    for img, typ in ((ic, 'EMIT'), (inn, 'NORMAL')):
        for k, (hi, lo) in enumerate(zip(his, los)):
            amp = ROCKS[k][3]
            lg.bake_target(lo, img)
            lg.activate(lo, hi)
            bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=0.45 * amp if amp < .5 else .20, max_ray_distance=1.1 * amp if amp < .5 else .6, use_clear=(k == 0), margin=5)
    g = lg.Glb()
    tc = g.texture(save444(ic, 60), 'landmark_color', True)
    tn = g.texture(save444(inn, 64, True), 'landmark_normal', True)
    mat = g.material('Landmark', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 1.0}, normalTexture={'index': tn})
    for (name, *_), lo in zip(ROCKS, los):
        lo.location.x = 0
        m, _ = g.mesh(name, lg.mesh_arrays(lo, tangents=False), mat)
        g.node(name, mesh=m)
    g.save(os.path.join(OUT, 'landmarks.glb'))


# ---------- the ruined base: game (x, y, z) = here (x, -z, y) ----------

def plates(B, M, r, L, az, cuts, missing, kinds, t=0.045):
    """A skin of curved plates round +Z over a dark inner hull; `missing` plates show the frame underneath."""
    B.M = M
    n = 0
    for j, (z0, z1) in enumerate(zip(cuts, cuts[1:])):
        for a0, a1 in zip(az, az[1:]):
            n += 1
            if (j, a0) in missing:
                continue
            k = kinds.get(j, WHITE)
            if k is WHITE and B.rng.random() < 0.16:
                k = GREY
            B.shell(a0 + 0.35, a1 - 0.35, z0 + 0.012, z1 - 0.012, lambda z: r, t, 0.012, k, 0.013, 15, B.rng.uniform(-0.012, 0.012))
    B.M = T()


def torn(B, M, w, h, kind):
    """A ragged piece of hull plate."""
    r = B.rng
    pts = [(0, 0), (w * r.uniform(0.4, 0.6), h * r.uniform(-0.12, 0.05)), (w, h * r.uniform(-0.05, 0.1)), (w * r.uniform(0.82, 1.0), h * 0.55), (w * r.uniform(0.55, 0.75), h * r.uniform(0.7, 0.85)), (w * 0.4, h * r.uniform(0.6, 0.75)), (w * 0.1, h)]
    B.prism(pts, 0.045, M, kind, 0.01, 0.012)


def crate(B, M, s, k, lid):
    w, d, h = s
    B.box(s, M @ T(0, 0, h / 2), k, 0.04, 0.011)
    for sx in (-1, 1):
        for sy in (-1, 1):
            B.box((0.09, 0.09, h + 0.03), M @ T(sx * (w / 2 - 0.03), sy * (d / 2 - 0.03), h / 2), GUN, 0.015)
    B.box((w * 0.55, 0.03, h * 0.45), M @ T(0, -d / 2 - 0.008, h * 0.52), lid, 0.01, 0.008)
    B.box((w * 0.7, d * 0.6, 0.04), M @ T(0, 0, h + 0.012), lid, 0.012, 0.009)


def build_base():
    lh.reset()
    B = lh.Builder('Base_Mesh', 23)
    # main module, lying along x: r 1.6, 6 m long, its far end torn open
    B.uvs = 0.5
    M = frame((-3, 0, 1.5), (3, 0, 1.5), (0, 0, 1))
    B.lathe([(1.52, 0.05), (1.52, 5.7)], M, GUN, 24)
    B.lathe([(1.44, 0.05), (1.44, 5.6)], M, DARK, 24, inward=True)
    az = list(range(0, 361, 45))
    cuts = [0.0, 1.25, 2.5, 3.75, 4.22, 4.58, 5.8]
    plates(B, M, 1.6, 6, az, cuts, {(0, 90), (0, 135), (1, 135), (0, 180), (2, 45)}, {4: ORANGE})
    for z in (0.03, 1.25, 2.5, 3.75, 5.82):
        B.lathe([(1.5, z - 0.05), (1.625, z - 0.045), (1.625, z + 0.045), (1.5, z + 0.05)], M, STEEL if z in (0.03, 5.82) else GREY, 24)
    B.lathe([(1.58, 5.8), (1.48, 5.96), (1.1, 6.1), (0.72, 6.14), (0.72, 6.22), (0.62, 6.22), (0.60, 6.16), (0.001, 6.16)], M, WHITE, 24, kinds=[GREY, WHITE, WHITE, STEEL, STEEL, GUN, GREY])
    B.box((0.7, 0.12, 0.05), M @ T(0, 0, 6.18), ORANGE, 0.01)
    for i in range(12):  # frame inside and in the holes
        B.box((0.05, 0.07, 5.6), M @ R('Z', i * 30 + 15) @ T(0, -1.45, 2.85), STEEL, 0.0, skip=('-z', '+z'))
    for i in range(8):
        B.bolt(M @ R('Z', i * 45) @ T(0, -0.9, 6.115), 0.035, 0.03)
    for s in (-1, 1):  # pipes along the flanks, saddles
        B.tube([(-2.6, s * 1.56, 1.98), (2.1, s * 1.56, 1.98), (2.3, s * 1.52, 1.4), (2.3, s * 1.35, 0.4)], 0.05, STEEL, 6, 0.1, 2)
        for x in (-2.0, 0.6, 2.4):
            B.box((0.28, 0.5, 1.5), T(x, s * 1.25, 0.05), GUN, 0.05, 0.012)
    B.box((0.9, 0.7, 0.32), T(-0.4, 0.1, 3.18), GREY, 0.05, 0.012)  # roof gear
    B.cyl((0.9, 0.0, 3.05), (0.9, 0.0, 3.5), 0.16, STEEL, 12)
    # second module: an open tube r 1.4, 4 m, half sunk and tilted
    d = Vector((-0.980, -0.049, 0.193)).normalized()
    c = Vector((-1.5, -4.2, 1.0))
    M2 = frame(c - d * 2, c + d * 2)
    B.lathe([(1.33, 0.03), (1.33, 3.97)], M2, GUN, 22)
    B.lathe([(1.27, 0.03), (1.27, 3.97)], M2, DARK, 22, inward=True)
    plates(B, M2, 1.4, 4, az, [0.0, 1.0, 2.0, 3.0, 4.0], {(3, 180), (3, 225), (2, 180), (0, 90)}, {1: ORANGE})
    for z in (0.03, 1.0, 2.0, 3.0, 3.97):
        B.lathe([(1.22, z - 0.05), (1.425, z - 0.045), (1.425, z + 0.045), (1.22, z + 0.05), (1.22, z - 0.05)], M2, STEEL, 22)
    # broken dome: r 2.6 round (4.5, -3.2 south), open on one side
    D, a0, a1 = T(4.5, 3.2, 0), -90.0, 189.0
    th = [np.radians(x) for x in (100, 78, 56, 34, 14)]
    P = [(2.6 * np.sin(x), 2.6 * np.cos(x)) for x in th]
    B.lathe([(r * 0.975, z * 0.975) for r, z in P], D, GUN, 20, a0, a1)
    B.lathe([(r * 0.955, z * 0.955) for r, z in P], D, DARK, 20, a0, a1, inward=True)
    na = 8
    for j in range(len(P) - 1):
        for i in range(na):
            if (j, i) in {(2, 7), (3, 6), (3, 7), (1, 0), (2, 3)}:
                continue
            q0, q1 = a0 + (a1 - a0) * i / na, a0 + (a1 - a0) * (i + 1) / na
            (r0, z0), (r1, z1) = P[j], P[j + 1]
            f = lambda z, r0=r0, z0=z0, r1=r1, z1=z1: r0 + (r1 - r0) * (z - z0) / (z1 - z0)
            B.M = D
            B.shell(q0 + 0.5, q1 - 0.5, z0 + 0.015, z1 - 0.015, f, 0.05, 0.012, ORANGE if j == 0 and i in (3, 4) else GREY if (i + j) % 5 == 0 else WHITE, 0.014, 12)
            B.M = T()
    for i in range(na + 1):  # ribs, standing out at the break
        q = a0 + (a1 - a0) * i / na
        B.tube([D @ lh.pol(q, r * 1.005, z * 1.005) for r, z in P], 0.05 if i in (0, na) else 0.03, STEEL, 5, caps=False)
    for r, z in P[1:]:
        B.tube([D @ lh.pol(a0 + (a1 - a0) * i / 20, r * 1.005, z * 1.005) for i in range(21)], 0.028, GUN, 5, caps=False)
    B.cyl(D @ Vector((0, 0, -0.3)), D @ Vector((0, 0, 0.9)), 0.35, GREY, 14)  # what the dome sheltered
    B.box((1.1, 0.7, 0.9), D @ T(0.9, 0.5, 0.3) @ R('Z', 20), GREY, 0.05, 0.012)
    # mast with a small dish
    m0, m1 = Vector((-3.05, 2.5, -0.35)), Vector((-4.94, 2.5, 5.65))
    B.cyl(m0, m1, 0.075, STEEL, 8, 0.055)
    for f in (0.3, 0.6, 0.86):
        q = m0.lerp(m1, f)
        B.cyl(q - (m1 - m0).normalized() * 0.08, q + (m1 - m0).normalized() * 0.08, 0.11, ORANGE if f == 0.6 else GUN, 8)
    for x, y in ((-2.3, 3.9), (-2.3, 1.1)):  # stays
        B.cyl(m0.lerp(m1, 0.62), (x, y, -0.05), 0.014, GUN, 4)
    K = frame(m1, m1 + Vector((-0.89, 0.1, 0.45)))
    B.lathe([(0.001, 0.0), (0.3, 0.05), (0.56, 0.17), (0.72, 0.30)][::1], K, DISH, 18, kinds=[GREY] * 3)
    B.lathe([(0.001, 0.03), (0.3, 0.08), (0.56, 0.20), (0.72, 0.31)], K, DISH, 18, inward=True)
    B.cyl(K @ Vector((0, 0, 0.03)), K @ Vector((0, 0, 0.55)), 0.022, STEEL, 6)
    B.cyl(K @ Vector((0, 0, 0.5)), K @ Vector((0, 0, 0.6)), 0.06, GUN, 8)
    B.box((0.25, 0.3, 0.35), T(-4.75, 2.5, 5.2), GUN, 0.03)
    # fallen solar panels
    for i, (rx, rz, ry) in enumerate(((9, 14, 5), (4, 38, -7), (13, -12, 6))):
        Q = T(-2 + i * 2.4, 4.8, 0.17 + i * 0.09) @ R('Z', rz) @ R('X', rx) @ R('Y', ry)
        B.box((2.2, 1.2, 0.05), Q, GREY, 0.012)
        for u in range(4):
            for v in range(2):
                if (i, u, v) in ((0, 3, 1), (2, 0, 0)):
                    continue
                B.box((0.51, 0.55, 0.012), Q @ T(-0.81 + u * 0.54, -0.29 + v * 0.58, 0.03), BLUE, 0.003, skip=('-z',))
        B.cyl(Q @ Vector((-1.0, 0, -0.05)), Q @ Vector((1.0, 0, -0.05)), 0.03, STEEL, 6)
    # crates and torn plates between the modules, inside the ring of colliders or flat on the ground
    crate(B, T(1.6, -2.15, -0.12) @ R('Z', 17) @ R('Y', -8), (1.0, 0.75, 0.68), WHITE, GREY)
    crate(B, T(2.35, -1.55, -0.08) @ R('Z', -28), (0.62, 0.5, 0.42), ORANGE, GREY)
    crate(B, T(-2.3, -2.2, -0.15) @ R('Z', 40) @ R('X', 10), (0.8, 0.65, 0.55), GREY, WHITE)
    torn(B, T(-3.5, 0.5, 0.05) @ R('Z', 160) @ R('X', 8), 1.2, 0.9, WHITE)
    torn(B, T(0.4, -2.5, 0.03) @ R('Z', 200) @ R('X', -6), 0.9, 0.8, ORANGE)
    torn(B, T(2.2, 1.6, 0.3) @ R('Z', 30) @ R('X', 62), 1.1, 1.3, GREY)
    B.tube(lh.smooth_path([Vector((-3.0, -0.6, 0.9)), Vector((-3.5, -0.9, 0.2)), Vector((-3.4, -1.9, 0.03)), Vector((-2.6, -2.7, 0.06))], 0.2), 0.045, RUBBER, 5, 0, 1)
    ob = B.obj()
    print('BASE tris', lh.tris(ob), flush=True)
    views = [lh.pol(a, r, z) for r, z in ((8, 1.0), (7, 3), (16, 6), (6, 9)) for a in range(0, 360, 20)] + [Vector((-4.6, -0.2, 1.4)), Vector((2.6, 1.2, 1.2)), Vector((-4.2, -4.4, 1.4)), Vector((1.2, -4.0, 1.2))]
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)  # else cull() also drops faces between culled ones
    lh.cull(ob, [ob], views)
    size = 1024 if FAST else 2048
    lh.pack([ob], size)
    bpy.ops.mesh.primitive_plane_add(size=120)
    gp = bpy.context.object
    mat = lh.paint_material(None, bevel=0.012, ao=0.8, ao_small=0.07)
    tmp = tempfile.mkdtemp()
    maps = {'Base': lh.bake([ob], mat, 'base', size, tmp, 4 if FAST else 8)}
    bpy.data.objects.remove(gp)
    lh.final_material(ob, 'Base')
    ob.parent = lh.empty('Base')
    q = size // 1024
    lh.export(os.path.join(OUT, 'base.glb'), maps, tmp, {'color': (size * 3 // 4, 56), 'orm': (512 * q // 2, 60), 'normal': (512 * q, 70)})


os.makedirs(OUT, exist_ok=True)
if 'rocks' in ONLY:
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    build_rocks()
if 'base' in ONLY:
    build_base()
