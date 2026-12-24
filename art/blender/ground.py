"""Lunar ground for the visual pilot: terrain, distant cliffs, tyre tracks and instanced rocks.

    blender -b --factory-startup -P art/blender/ground.py -- [out_dir] [--fast]

Writes ground.glb and ground_detail.jpg (tiling detail: RG = normal XY, B = albedo variation).
Everything is computed in glTF space: x right, y up, z towards the south.
"""
import os
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_ground import (Glb, activate, bake_target, blur, cycles, fbm2, image_array, jpeg_bytes, mesh_arrays,  # noqa: E402
                        new_image, perlin2, perlin3, smooth, srgb)

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FAST = '--fast' in ARGS
OUT = next((a for a in ARGS if not a.startswith('--') and '=' not in a),  # key=value belongs to the other scripts
           os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/pilot/assets'))
TEX = 1024 if FAST else 2048

HALF = 80.0  # ground half size
GN = 148  # ground cells per side
CENTRE, WARP = (1.6, 3.0), 3.8  # the grid is densest here, about 0.18 m per cell
NW = np.array([-0.7071, -0.7071])  # view direction: the land falls away and the crater basin opens there
ALBEDO = np.array([0.300, 0.268, 0.236])  # linear regolith

# ---------- height field ----------

_rng = np.random.default_rng(41)
CRATERS = []
for _ in range(400):
    a, r = _rng.uniform(0, 2 * np.pi), 17 + 100 * _rng.random() ** 0.8
    size = 0.9 + 6.5 * _rng.random() ** 3
    c = (r * np.cos(a), r * np.sin(a), size)
    if r - size * 1.6 > 14.5 and all(np.hypot(c[0] - o[0], c[1] - o[1]) > 1.2 * (size + o[2]) for o in CRATERS):
        CRATERS.append(c)
    if len(CRATERS) == 110:
        break

TRACK = np.array([(-6, 6), (-10.5, 4.6), (-14.5, 0.5), (-14.5, -4.5), (-18.5, -8.5), (-25, -10), (-29, -15), (-30, -23), (-34.5, -29.5), (-40, -35)], float)


def spline(pts, n):
    p = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    t = np.linspace(0, len(pts) - 1 - 1e-6, n)
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3)


PATH = spline(TRACK, 170)

# Where the scene puts things (metres, world space). Rocks keep clear of all of this.
# Measured in the running scene; footpads (radius 0.85) with the rocket and its legs turned as in layout.ts (Rocket_Leg_0, 1, 2).
FEET = [(3.85, 0.0), (-0.47, -3.82), (-3.30, -1.98)]
PAD = 0.85
BOLT_AT = (-1.72, 2.06)
CAM, AIM = np.array([6.3, 8.9]), np.array([-0.13, 2.61])  # the fixed camera and the point it orbits (x, z)
LOOK, HALF_FOV = 0.36, np.radians(42)  # drag range either side, half the horizontal field of view of a wide phone


def seen(x, z, margin=1.0):
    """Can the scene's camera ever show the point (x, z)? Instances outside are not generated."""
    for t in np.linspace(-LOOK, LOOK, 5):
        d = CAM - AIM
        cam = AIM + np.array([d[0] * np.cos(t) + d[1] * np.sin(t), -d[0] * np.sin(t) + d[1] * np.cos(t)])
        f = (AIM - cam) / np.linalg.norm(AIM - cam)
        v = np.array([x, z]) - cam
        along, side = v @ f, abs(v[0] * f[1] - v[1] * f[0])
        if along > 0 and side < along * np.tan(HALF_FOV) + margin:
            return True
    return False


def berm(x, z):
    """0..1 mask of the rubble bank: an arc on the camera side of the nozzle, highest right under the rim of the bell."""
    r, a = np.hypot(x, z), np.degrees(np.arctan2(x, z))
    arc = 0.55 * np.exp(-((r - 1.95) / 0.65) ** 2) * smooth(-32, -8, a) * (1 - smooth(96, 128, a))
    u, v = x * 0.54 + z * 0.84, x * 0.84 - z * 0.54  # toward the lens, and across
    heap = np.exp(-((u - 0.85) / 0.80) ** 2 - ((v - 0.3) / 1.75) ** 4)
    return np.maximum(np.maximum(arc, heap), 0.42 * np.exp(-((r / 1.25) ** 4)))


ROCKS = []  # (variant, x, z, yaw, size, tilt x, tilt z, sink); filled by scatter() before the terrain is built


def mounds(x, z):
    """Soil heaped round the larger rocks and pushed up round the footpads, so that nothing just lies on the surface."""
    out = np.zeros_like(x, dtype=np.float64)
    for _, cx, cz, _, s, *_ in ROCKS:
        if s < 0.2:
            continue
        w = 0.62 * s
        m = (np.abs(x - cx) < 2.2 * w) & (np.abs(z - cz) < 2.2 * w)
        if m.any():
            d2 = ((x[m] - cx) ** 2 + (z[m] - cz) ** 2) / (w * w)
            out[m] = np.maximum(out[m], 0.17 * s * np.exp(-d2))
    for cx, cz in FEET:
        d = np.hypot(x - cx, z - cz)
        m = d < 2
        if m.any():
            out[m] = np.maximum(out[m], 0.075 * np.exp(-((d[m] - PAD - 0.10) / 0.15) ** 2))
    return out


def base(x, z, relief=True):
    """Mesh-scale terrain height (wavelengths of about 0.8 m and up)."""
    r = np.hypot(x, z)
    s = x * NW[0] + z * NW[1]
    rough = smooth(12, 42, r)
    h = -10 * smooth(12, 118, s) - 6 * smooth(105, 215, s)
    h = h + rough * ((1.3 - 0.6 * smooth(-10, 25, s)) * fbm2(x / 27, z / 27, 3, 5) + 0.28 * fbm2(x / 7, z / 7, 3, 9))
    if relief:
        h = h + 0.085 * fbm2(x / 4.2, z / 4.2, 3, 13)
        h = h + 0.33 * berm(x, z) * (1 + 0.45 * fbm2(x / 0.8, z / 0.8, 2, 15))
        h = h + mounds(x, z) * (1 + 0.5 * perlin2(x / 0.25, z / 0.25, 16))
    for cx, cz, R in CRATERS:
        d = np.hypot(x - cx, z - cz) / R
        m = d < 2.2
        if m.any():
            dm = d[m]
            bowl = np.where(dm < 1, (dm**2 - 1) * 0.2, 0)
            rim = 0.075 * np.exp(-((dm - 1.04) / 0.24) ** 2)
            h[m] += R * (bowl + rim)
    return h


def height(x, z):
    return base(x, z)


def pebbles(x, z, cell, rmax, prob, seed):
    """Half-buried clods as a height layer: soft, slightly irregular domes. They exist only in the baked textures."""
    out = np.zeros_like(x)
    gx, gz = np.floor(x / cell), np.floor(z / cell)
    wob = 1 + 0.30 * perlin2(x / (rmax * 0.9), z / (rmax * 0.9), seed + 200)
    for ox in (-1, 0, 1):
        for oz in (-1, 0, 1):
            ix, iz = (gx + ox).astype(np.int64), (gz + oz).astype(np.int64)

            def rnd(k):
                v = np.sin(ix * 127.1 + iz * 311.7 + (seed + k) * 74.7) * 43758.5453
                return v - np.floor(v)
            R = rmax * (0.25 + 0.75 * rnd(3) ** 2) * (rnd(4) < prob)
            dx, dz = x - (ix + rnd(1)) * cell, z - (iz + rnd(2)) * cell
            an = rnd(5) * 6.283
            u, v = dx * np.cos(an) + dz * np.sin(an), -dx * np.sin(an) + dz * np.cos(an)
            d = np.hypot(u / 1.15, v * 1.15) / np.maximum(R, 1e-4) * wob
            out = np.maximum(out, np.where(R > 0, 0.62 * R * np.clip(1 - d * d, 0, 1) ** 0.8, 0))
    return out


def scatter():
    """Decides where every rock goes (ROCKS). The terrain is shaped round them afterwards."""
    rng = np.random.default_rng(7)
    taken = []

    def put(v, x, z, s, sink=0.36, gap=0.8):
        if any((x - a) ** 2 + (z - b) ** 2 < (gap * (s + t) * 0.5) ** 2 for a, b, t in taken if t > 0.09):
            return False
        taken.append((x, z, s))
        ROCKS.append((v, x, z, rng.uniform(0, 6.283), s, rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), sink))
        return True

    def ok(x, z, s, heap=False):
        """Footpads, Bolt, the props, the lens and the rover's path stay clear."""
        if abs(x) > 78 or abs(z) > 78 or not seen(x, z, 1.0 + s):
            return False
        if any(np.hypot(x - a, z - b) < PAD + 0.08 + 0.52 * s for a, b in FEET):
            return False
        if np.hypot(x - BOLT_AT[0], z - BOLT_AT[1]) < 0.62 + 0.6 * s:
            return False
        if s > 0.11 and -3.9 < x < 1.5 and 3.4 < z < 8.2:  # toolbox, mat, battery case, cables
            return False
        if s > 0.2 and not heap and -2.6 < x < 7.5 and 1.6 < z < 11 and np.hypot(x, z) > 3.2:
            return False
        if s > 0.12 and np.hypot(x - CAM[0], z - CAM[1]) < 5.6:
            return False
        if np.hypot(x + 21.5, z + 1.2) < 2.2 + s or np.hypot(x + 19.5, z + 0.6) < 2.6 + s:  # dish, debris
            return False
        if s > 0.12 and np.min(np.hypot(PATH[:, 0] - x, PATH[:, 1] - z)) < 1.3 + s * 0.6:
            return False
        return True

    def polar(r0, r1, power=1.0, front=0.0):
        r = r0 + (r1 - r0) * rng.random() ** power
        a = rng.uniform(0, 2 * np.pi) if rng.random() > front else np.radians(225 + rng.uniform(-62, 62))
        return r * np.cos(a), r * np.sin(a)

    def fill(vs, n, sizes, where, power=2.2, heap=False, **kw):
        c = 0
        for _ in range(n * 80):
            if c == n:
                break
            x, z = where()
            s = sizes[0] + (sizes[1] - sizes[0]) * rng.random() ** power
            if ok(x, z, s, heap) and put(int(rng.choice(vs)), x, z, s, **kw):
                c += 1
        return c

    def clustered(centres, spread):
        def f():
            c = centres[rng.integers(len(centres))]
            return c[0] + rng.normal() * spread, c[1] + rng.normal() * spread
        return f

    # 1. boulders with their broken-off neighbours: ten clusters, then single ones further out
    hubs = [(-5.2, 2.9, 0.85), (-7.6, 3.9, 1.05), (-8.6, 0.9, 0.8), (-11.8, 5.6, 1.5), (-12.6, 2.4, 1.0), (-13.8, -1.8, 1.1),  # left mid-ground
            (-4.6, -5.4, 0.9), (-9.6, -7.4, 1.3),   # behind Bolt and beyond
            (-20.5, -5.4, 1.4), (-22.0, -15.0, 1.7),  # along the tracks
            (7.6, 1.2, 0.75), (9.6, -1.6, 1.2)]     # right of the front leg
    for i, (x, z, s) in enumerate(hubs):
        put(i % 2, x, z, s, sink=0.33)
        near = [(x, z)]
        fill([2, 3], 7 if s > 0.7 else 5, (0.25, 0.72), clustered(near, 0.55 + 0.75 * s), power=1.5, heap=True, sink=0.36, gap=0.62)
        fill([4], 9, (0.08, 0.22), clustered(near, 0.7 + 0.8 * s), power=1.2, sink=0.38, gap=0.6)
    fill([0, 1], 14, (1.0, 3.4), lambda: polar(17, 60, 0.8, 0.95))
    big = [(a, b) for a, b, t in taken if t > 1.0 and np.hypot(a, b) > 16]
    fill([2, 3], 24, (0.3, 1.1), clustered(big, 2.2))
    fill([2, 3], 34, (0.35, 1.2), lambda: polar(11, 55, 0.8, 0.95))

    # 2. the rubble bank: overlapping, half-buried lumps, densest right in front of the bell's rim, thinning out toward the legs
    def bank():
        a, r = np.radians(rng.uniform(-24, 118)), 1.95 + rng.normal() * 0.48
        return r * np.sin(a), r * np.cos(a)

    def rim():
        u, v = 0.95 + abs(rng.normal()) * 0.75 - 0.45, rng.uniform(-1.6, 2.3)
        return u * 0.54 + v * 0.84, u * 0.84 - v * 0.54

    def under():
        a, r = rng.uniform(0, 6.283), 1.6 * rng.random() ** 0.6
        return r * np.sin(a), r * np.cos(a)

    def pads():
        f, a, r = FEET[int(rng.choice([0, 0, 2]))], rng.uniform(0, 6.283), rng.uniform(1.0, 1.6)
        return f[0] + r * np.sin(a), f[1] + r * np.cos(a)
    # a few single stones lead from the bank to the front footpad
    for i, (x, z, q) in enumerate(((2.9, 0.85, 0.50), (2.2, 1.0, 0.38), (2.35, -0.9, 0.34), (2.75, -0.35, 0.28), (2.0, 2.0, 0.24), (2.75, 1.75, 0.20))):
        put(2 + i % 2 if q < 0.45 else 1, x, z, q, sink=0.36)
    n = fill([2, 3], 10, (0.42, 0.62), rim, power=1.0, heap=True, sink=0.42, gap=0.7)
    n += fill([2, 3], 74, (0.15, 0.42), rim, power=1.6, heap=True, sink=0.40, gap=0.50)
    n += fill([2, 3], 52, (0.14, 0.42), bank, power=1.8, heap=True, sink=0.42, gap=0.55)
    n += fill([4], 110, (0.07, 0.17), rim, power=1.0, heap=True, sink=0.36, gap=0.42)
    n += fill([4], 40, (0.07, 0.17), bank, power=1.0, heap=True, sink=0.36, gap=0.42)
    n += fill([2, 3], 14, (0.16, 0.36), under, power=1.2, heap=True, sink=0.40, gap=0.52)
    n += fill([2, 3], 20, (0.12, 0.30), pads, power=1.3, heap=True, sink=0.42, gap=0.55)
    print('BERM rocks', n)
    # 3. gravel: sparse, in patches, so that the dust between the clusters stays smooth
    fill([4], 60, (0.06, 0.17), clustered([(2.6, 3.6), (4.4, 5.0), (0.8, 3.2), (6.2, 3.6), (3.4, 6.0), (-3.4, 2.6)], 0.8), sink=0.38)
    mids = [(a, b) for a, b, t in taken if 0.3 < t < 1.3]
    fill([4], 60, (0.09, 0.26), clustered(mids, 1.0), sink=0.40, gap=0.6)


# ---------- ground ----------

def axis(q01, c):
    q0, q1 = np.arcsinh((-HALF - c) / WARP), np.arcsinh((HALF - c) / WARP)
    return c + WARP * np.sinh(q0 + (q1 - q0) * q01)


def bilinear(a, fx, fy):
    n, m = a.shape
    fx, fy = np.clip(fx, 0, m - 1.001), np.clip(fy, 0, n - 1.001)
    ix, iy = fx.astype(np.int32), fy.astype(np.int32)
    tx, ty = (fx - ix).astype(np.float32), (fy - iy).astype(np.float32)
    return (a[iy, ix] * (1 - tx) + a[iy, ix + 1] * tx) * (1 - ty) + (a[iy + 1, ix] * (1 - tx) + a[iy + 1, ix + 1] * tx) * ty


def ground_ao(h, xs, zs):
    """Horizon-based ambient occlusion on the warped height field."""
    n = len(xs)
    X, Z = np.meshgrid(xs, zs)
    occ = np.zeros_like(h)
    dirs, steps = 8, (0.04, 0.1, 0.22, 0.5, 1.2, 3.0)
    q = [(np.arcsinh((-HALF - c) / WARP), np.arcsinh((HALF - c) / WARP)) for c in CENTRE]
    for k in range(dirs):
        a = 2 * np.pi * (k + 0.5) / dirs
        hor = np.zeros_like(h)
        for s in steps:
            fx = (np.arcsinh((X + np.cos(a) * s - CENTRE[0]) / WARP) - q[0][0]) / (q[0][1] - q[0][0]) * n - 0.5
            fz = (np.arcsinh((Z + np.sin(a) * s - CENTRE[1]) / WARP) - q[1][0]) / (q[1][1] - q[1][0]) * n - 0.5
            d = (bilinear(h, fx, fz) - h) / s
            hor = np.maximum(hor, d / np.sqrt(1 + d * d))
        occ += hor
    return np.clip(1 - occ / dirs * 1.25, 0, 1)


def normalize(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def tangent_space(nw, n, t):
    """World normals nw expressed in the frame (t, n x t, n); encoded 0..1."""
    t = normalize(t - n * (n * t).sum(-1, keepdims=True))
    b = np.cross(n, t)
    c = np.stack([(nw * t).sum(-1), (nw * b).sum(-1), (nw * n).sum(-1)], -1)
    return c * 0.5 + 0.5


def grid_index(rows, cols):
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None]).ravel()
    return np.stack([i, i + cols, i + 1, i + 1, i + cols, i + cols + 1], 1)


def geo_normals(fn, x, z, e):
    return normalize(np.stack([(fn(x - e, z) - fn(x + e, z)) / (2 * e), np.ones_like(x), (fn(x, z - e) - fn(x, z + e)) / (2 * e)], -1))


def build_ground(g):
    q = np.arange(GN + 1) / GN
    vx, vz = axis(q, CENTRE[0]), axis(q, CENTRE[1])
    X, Z = np.meshgrid(vx, vz)
    H = height(X, Z)
    n = geo_normals(height, X, Z, np.maximum(0.12, 0.4 * np.abs(np.gradient(vx))[None, :]))
    uv = np.stack(np.meshgrid(q, q), -1)
    t = np.zeros_like(n)
    t[..., 0] = 1
    tv = normalize(t - n * n[..., :1])
    mesh = {'pos': np.stack([X, H, Z], -1).reshape(-1, 3), 'nrm': n.reshape(-1, 3), 'uv': uv.reshape(-1, 2),
            'tan': np.concatenate([tv, np.ones_like(X)[..., None]], -1).reshape(-1, 4), 'idx': grid_index(GN + 1, GN + 1)}

    # textures share the warped parameter space: about 2 cm per texel around Bolt, 25 cm at the rim
    u = (np.arange(TEX) + 0.5) / TEX
    xs, zs = axis(u, CENTRE[0]), axis(u, CENTRE[1])
    X, Z = np.meshgrid(xs.astype(np.float64), zs.astype(np.float64))
    texel = np.maximum(*np.meshgrid(np.gradient(xs), np.gradient(zs)))
    h = height(X, Z)
    r = np.hypot(X, Z)
    # broad soft undulation (0.5-3 m wide, a few centimetres high), stronger in some places: the low sun turns it into long shadows
    patch = smooth(-0.30, 0.30, fbm2(X / 5, Z / 5, 3, 79))
    for lam, amp in ((3.1, 0.060), (1.7, 0.050), (0.85, 0.019), (0.42, 0.0055), (0.2, 0.0012), (5.0, 0.10)):
        k = smooth(2.2, 5, lam / texel)
        if lam > 4:
            k = k * smooth(14, 26, r)
        h = h + amp * k * (0.30 + 0.95 * patch) * perlin2(X / lam, Z / lam, int(lam * 100))
    # clods gather in patches; the other 60 % of the ground is smooth dust
    clump = smooth(-0.04, 0.26, fbm2(X / 3.2, Z / 3.2, 3, 77))
    bank = np.minimum(1, berm(X, Z) * 1.5)
    stones = np.zeros_like(h)
    for cell, rm, pr, sd in ((0.17, 0.045, 0.6, 1), (0.36, 0.10, 0.5, 2), (1.3, 0.26, 0.45, 3), (3.4, 0.6, 0.5, 4)):
        k = smooth(1.5, 3.5, rm / texel) * (1 if cell < 1 else smooth(10, 16, r))
        stones = np.maximum(stones, pebbles(X, Z, cell, rm, pr, sd) * k * clump * 0.85)
    # the bank itself is a mass of lumps, so the gaps between the real rocks are filled
    for cell, rm, pr, sd in ((0.15, 0.075, 0.9, 11), (0.30, 0.16, 0.85, 12), (0.55, 0.27, 0.7, 13)):
        stones = np.maximum(stones, pebbles(X, Z, cell, rm, pr, sd) * bank)
    h = h + stones
    hx = np.gradient(h, axis=1) / np.gradient(xs)[None]
    hz = np.gradient(h, axis=0) / np.gradient(zs)[:, None]
    nw = normalize(np.stack([-hx, np.ones_like(h), -hz], -1))
    fx, fz = X * 0 + (u * GN)[None], X * 0 + (u * GN)[:, None]
    nb = normalize(np.stack([bilinear(n[..., i], fx, fz) for i in range(3)], -1))
    tb = np.zeros_like(nb)
    tb[..., 0] = 1
    nmap = tangent_space(nw, nb, tb)
    ao = ground_ao(h.astype(np.float32), xs, zs)
    # albedo: broad maturity patches, fine mottling, paler stones, darker cavities; no directional light
    v = 1 + 0.15 * fbm2(X / 14, Z / 14, 4, 51) + 0.13 * fbm2(X / 1.7, Z / 1.7, 4, 53) + 0.03 * perlin2(X / 0.12, Z / 0.12, 55) * smooth(2, 4, 0.12 / texel)
    v = v * (1 + 0.07 * smooth(0.004, 0.02, stones)) * (0.84 + 0.16 * ao)
    scorch = np.exp(-(r / 2.6) ** 4)  # landing burn under the nozzle
    v = v * (1 - 0.2 * scorch)
    warm = 0.5 + 0.5 * fbm2(X / 9, Z / 9, 3, 57)
    col = ALBEDO[None, None] * v[..., None] * (1 + (warm[..., None] - 0.5) * np.array([0.08, 0.0, -0.10]))
    tc = g.texture(jpeg_bytes(srgb(col), 78), 'ground_color', True)
    tn = g.texture(jpeg_bytes(nmap, 77), 'ground_normal', True)
    small = ao.reshape(TEX // 2, 2, TEX // 2, 2).mean((1, 3))
    ta = g.texture(jpeg_bytes(np.repeat(small[..., None], 3, -1), 72), 'ground_ao', True)
    mat = g.material('Regolith', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 0.96},
                     normalTexture={'index': tn}, occlusionTexture={'index': ta})
    m, tr = g.mesh('Ground', mesh, mat, quantize=True)
    g.node('Ground_Mesh', g.node('Ground'), mesh=m, **tr)
    return mesh, H, vx, vz


def surface(H, vx, vz):
    """Exact height of the triangulated ground mesh at any point."""
    def f(x, z):
        i = np.clip(np.searchsorted(vx, x) - 1, 0, GN - 1)
        j = np.clip(np.searchsorted(vz, z) - 1, 0, GN - 1)
        a, b = (x - vx[i]) / (vx[i + 1] - vx[i]), (z - vz[j]) / (vz[j + 1] - vz[j])
        h00, h10, h01, h11 = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
        return np.where(a + b <= 1, h00 + (h10 - h00) * a + (h01 - h00) * b, h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b))
    return f


# ---------- cliffs ----------

# Only the arc the camera can ever see is built, as a profile swept along the azimuth a (degrees, 0 = +x, 90 = +z):
# plain, talus at 30 degrees, near-vertical face with gullies and ledges, sharp lip, level plateau out to the horizon.
#   v:     0 ......... 0.24 ........ 0.42 ............................... 0.82 .. 0.86 ........ 1
KN = np.array([0, 0.24, 0.42, 0.82, 0.86, 1.0])


def wall(a, right):
    """(rim radius, rim height) by azimuth. The right-hand cliff is a long straight wall turned toward the sun side."""
    broad = fbm2(a / 9.0, a * 0 + 3.3, 3, 101)
    if right:
        ca = -np.cos(np.radians(a - 110))
        rw = 130 / ca + 7 * broad + 2 * fbm2(a / 5.0, a * 0 + 8.1, 2, 103)
        top = np.interp(a, [236, 240, 246, 252, 260, 272, 285, 300], [-3, 0, 16, 19.5, 25, 29, 27, 20]) + 1.2 * broad
    else:  # the rim is almost level with the eye: the plateau behind it is seen edge-on, so only a thin lit line remains
        rw = np.interp(a, [140, 170, 190, 208, 222, 236, 250], [215, 206, 198, 201, 197, 203, 200]) + 9 * broad + 3 * fbm2(a / 5.0, a * 0 + 5.7, 2, 105)
        top = 2.5 + 0.7 * broad + 0.45 * fbm2(a / 1.7, a * 0 + 2.2, 3, 107)
    return rw, top


# separate rounded hills on the plain in front of the far wall: azimuth, distance, radius, height
HILLS = ((187.5, 122, 17, 5.2), (199, 138, 15, 4.4), (209.5, 126, 21, 6.0), (217.5, 142, 17, 6.6), (229, 124, 17, 5.0))


def cliff_surface(u, v, a0, a1, right, fine):
    """Points of the swept profile plus the recess depth (for cavity shading) and the profile weights."""
    U, V = np.meshgrid(u, v)
    a = a0 + (a1 - a0) * U
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    rw, top = wall(a, right)
    s_ = lambda r: r * np.cos(np.radians(a - 225))
    rin = 0.985 * HALF / np.maximum(np.abs(c), np.abs(s))
    floor = -10 * smooth(12, 118, s_(rw))
    H = top - floor
    tal = 0.40 if right else 0.34    # share of the height taken by the talus
    r3 = rw                          # lip
    r2 = r3 - (0.34 if right else 0.30) * H  # foot of the face
    r1 = r2 - tal * H / np.tan(np.radians(30))
    t = [np.clip((V - KN[i]) / (KN[i + 1] - KN[i]), 0, 1) for i in range(5)]
    arc = np.radians(a) * (130.0 if right else 195.0)
    face = smooth(KN[2] - 0.05, KN[2] + 0.05, V) * (1 - smooth(KN[3] - 0.01, KN[4], V))
    talus = smooth(KN[1] - 0.02, KN[1] + 0.06, V) * (1 - smooth(KN[2], KN[2] + 0.08, V))
    y_ = floor + H * (tal * t[1] + (1 - tal) * t[2])
    y0 = height(rin * c, rin * s) - 1.2
    plain = y0 + (floor - y0) * smooth(0, 0.8, t[0])
    r = rin + (r1 - rin) * t[0] + (r2 - r1) * t[1] + (r3 - r2) * t[2] + 2.5 * t[3] + (425 - r3 - 2.5) * t[4]
    y = plain + tal * H * t[1] ** 1.25 + (1 - tal) * H * (0.96 * t[2] + 0.04 * smooth(0, 1, t[3]))
    X0, Z0 = r * c, r * s
    env = np.sin(np.pi * t[0]) * (V < KN[1])
    y = y + env * 0.35 * fbm2(X0 / 13, Z0 / 13, 3, 113)
    if right:
        y = y + env * 3.0 * np.maximum(0, fbm2(X0 / 45, Z0 / 45, 3, 115) + 0.1)
    else:
        lump = 1 + 0.38 * fbm2(X0 / 14, Z0 / 14, 3 if fine else 2, 116)
        for ha, hr, rad_, hh in HILLS:
            d = np.hypot(X0 - hr * np.cos(np.radians(ha)), Z0 - hr * np.sin(np.radians(ha))) / rad_
            y = y + smooth(0, 0.12, t[0]) * (V < KN[1]) * hh * np.exp(-1.5 * d ** 1.7) * lump * smooth(1, 0.85, t[0])
        # behind the lip the land drops out of sight; one clear peak and a lower shoulder rise from it
        beyond = smooth(0.0, 0.25, t[4])
        rough = np.maximum(0, fbm2(a / 1.5, r / 45, 5, 117, ridged=True) + 0.55)
        y = y + beyond * (-4.0 + (12.0 * np.exp(-np.abs((a - 219.8) / 2.6) ** 1.3) + 5.0 * np.exp(-((a - 197) / 2.6) ** 2)) * (0.15 + 0.75 * rough) * np.exp(-((t[4] - 0.5) / 0.3) ** 2))
    # gullies: V-shaped channels that run unbroken from the rim into the talus and open downwards, at three scales.
    # A slow warp of the arc length makes their spacing uneven; they wander a little on the way down.
    down = 1 - np.clip((y_ - floor) / np.maximum(H, 1), 0, 1)  # 0 at the rim, 1 on the plain
    warp = arc + 7.0 * fbm2(arc / 38, arc * 0 + 1.7, 2, 120)
    wander = 0.9 * fbm2(arc / 14, y_ / 9, 2, 121) + 0.35 * fbm2(arc / 4, y_ / 4, 2, 119)

    def channel(lam, seed, top_k, foot_k):
        n = np.abs(perlin2(warp / lam + wander / lam, y_ / (9 * lam) + 0.5, seed))
        return np.clip(1 - n * (top_k + (foot_k - top_k) * down), 0, 1)
    lam1 = 12.0 if right else 19.0
    lod = lambda lam: 1.0 if fine else smooth(2.0, 6.0, lam)
    g1 = channel(lam1, 123, 4.2, 1.5)
    g2 = channel(lam1 * 0.37, 125, 3.2, 1.6)
    g3 = channel(lam1 * 0.13, 127, 2.6, 1.6)
    butt = fbm2(warp / (lam1 * 3), arc * 0 + 0.4, 2, 122)  # buttresses
    amp = (0.112 if right else 0.085) * H * (0.70 + 0.8 * smooth(-0.35, 0.35, fbm2(arc / 47, arc * 0 + 6.1, 2, 128)))
    rec = (0.8 * butt + 0.62 * g1 + ((0.40 if right else 0.30) * g2 * (0.55 + 0.45 * g1) * lod(lam1 * 0.37)) + (0.19 if right else 0.10) * g3 * lod(lam1 * 0.13)) * amp
    crag = (fbm2(arc / 2.4, y_ / 2.0, 5, 129, 0.62) * (0.026 if right else 0.014) * H) if fine else 0
    # below the face the channels turn into debris cones: they fade out while the ground between them sinks back
    keep = face + talus * smooth(KN[1] + 0.03, KN[2], V)
    cone = -0.55 * g1 * amp * talus * (1 - smooth(KN[1] + 0.05, KN[2] + 0.02, V))
    dep = rec * keep + crag * face
    r = r + np.maximum(dep, -0.2 * H) + cone
    y = y - 0.045 * H * g1 * smooth(KN[3] - 0.03, KN[3] + 0.01, V) * (1 - smooth(KN[4], KN[4] + 0.05, V)) * (1 if right else 0.5)  # notched rim
    if fine:
        foot = talus + (1 - smooth(0, 0.45, 1 - t[0])) * (V < KN[1])
        rub = np.maximum(pebbles(arc, r, 3.6, 1.5, 0.55, 5), np.maximum(pebbles(arc, r, 1.7, 0.75, 0.7, 6), pebbles(arc, r, 0.9, 0.4, 0.8, 7)))
        y = y + (1 - face) * 0.12 * fbm2(X0 / 2.2, Z0 / 2.2, 4, 131) + foot * (rub * (1.25 if right else 0.5) + 0.25 * fbm2(arc / 1.8, r / 1.8, 4, 133))
    P = np.stack([r * c, y, r * s], -1)
    T = np.stack([-s, 0 * s, c], -1)
    return U, V, P, T, dep, face, talus, H


TALUS = []  # surface points at the foot of the right cliff, for its boulders


def build_cliffs(g):
    root = g.node('Cliffs')
    total = 0
    for name, a0, a1, cols, rows, tw, th, right in (('Cliffs', 152.0, 241.5, 190, 30, TEX, TEX // 4, False),
                                                    ('Cliffs_Right', 239.5, 296.0, 150, 34, TEX, TEX // 4, True)):
        uu, vv = np.arange(cols + 1) / cols, np.arange(rows + 1) / rows
        # rows gather on the talus, face and lip
        vv = np.interp(np.arange(rows + 1) / rows, [0, 0.16, 0.34, 0.86, 0.93, 1] if right else [0, 0.36, 0.48, 0.80, 0.90, 1], [KN[0], KN[1], KN[2], KN[3], KN[4], KN[5]])
        U, V, P, T, *_ = cliff_surface(uu, vv, a0, a1, right, False)
        P[-1, :, 1] -= 25  # close the horizon behind the last ridge
        if right:
            TALUS.append(P[(vv > KN[1] - 0.06) & (vv < KN[1] + 0.07)][:, 4:-4])
        mapv = [0, 0.10, 0.38, 0.91, 0.96, 1] if right else [0, 0.34, 0.48, 0.88, 0.93, 1]
        # texture space: v is stretched the same way, so u, v of the map = normalised row
        ty = (np.arange(th) + 0.5) / th
        tv = np.interp(ty, mapv, KN)
        row_uv = np.interp(vv, KN, mapv)
        tu = (np.arange(tw) + 0.5) / tw
        Uf, Vf, Pf, Tf, dep, face, talus, H = cliff_surface(tu, tv, a0, a1, right, True)

        def normals(Q):
            n = np.cross(np.gradient(Q, axis=0), np.gradient(Q, axis=1))
            return normalize(n)
        nw = normals(Pf)
        if (nw[..., 1].mean()) < 0:
            nw = -nw
        # vertex normals = the same field, averaged over one mesh cell; the normal map carries the rest
        soft = np.stack([blur(nw[..., i].astype(np.float32), max(2, tw // cols // 3)) for i in range(3)], -1)
        fx, fy = np.meshgrid(uu * tw - 0.5, row_uv * th - 0.5)
        n = normalize(np.stack([bilinear(soft[..., i], fx, fy) for i in range(3)], -1))
        t = normalize(T - n * (n * T).sum(-1, keepdims=True))
        idx = grid_index(rows + 1, cols + 1)[:, ::-1]
        mesh = {'pos': P.reshape(-1, 3), 'nrm': n.reshape(-1, 3), 'uv': np.stack([U, np.broadcast_to(row_uv[:, None], U.shape)], -1).reshape(-1, 2),
                'tan': np.concatenate([t, np.ones_like(U)[..., None]], -1).reshape(-1, 4), 'idx': idx}
        gx, gy = np.meshgrid(tu * cols, np.interp(ty, row_uv, np.arange(rows + 1)))
        nb = normalize(np.stack([bilinear(n[..., i], gx, gy) for i in range(3)], -1))
        nmap = tangent_space(nw, nb, Tf)
        # cavity shading from the recess depth and the relief at three scales; nothing here knows where the sun is
        occ = 0
        for rad_, w in ((3, 0.8), (9, 0.9), (26, 0.8)):
            occ = occ + w * np.clip((dep - blur(dep.astype(np.float32), rad_)) / (0.05 * H), -0.6, 1.4)
        lum = Pf[..., 1]
        low = np.clip((blur(lum.astype(np.float32), 8) - lum) / 1.2, -0.3, 1) * (1 - face)
        ao = np.clip(1 - (0.24 if right else 0.26) * occ - 0.2 * low, 0.45, 1.15)
        arc = np.radians(a0 + (a1 - a0) * Uf) * (130 if right else 195)
        strata = perlin2(lum / 1.5 + 0.8 * fbm2(arc / 30, lum / 30, 2, 141), arc / 60, 143) + 0.6 * perlin2(lum / 0.55 + 0.6 * fbm2(arc / 30, lum / 30, 2, 141), arc / 25, 145)
        streak = fbm2(arc / 1.3, lum / 14, 4, 147, 0.6)
        v_ = ao * (1 + face * ((0.05 if right else 0.10) * strata + (0.15 if right else 0.26) * streak)) * (1 + 0.10 * fbm2(arc / 40, lum / 20, 3, 149)) * (1 + (0.16 * fbm2(arc / 3, Pf[..., 0] / 3 + Pf[..., 2] / 3, 4, 151) - 0.06) * (1 - face))
        grey = np.array([0.375, 0.365, 0.355]) if right else np.array([0.262, 0.260, 0.262])
        near = ALBEDO * 0.98  # the plain takes the regolith's own colour where it meets the ground mesh
        k = (1 - smooth(0.02, 0.20, Vf))[..., None]
        col = (near * k + grey * (1 - k)) * v_[..., None]
        low_ = name.lower()
        tc = g.texture(jpeg_bytes(srgb(col), 76), low_ + '_color', True)
        tn = g.texture(jpeg_bytes(nmap, 68), low_ + '_normal', True)
        mat = g.material(name, pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 1.0},
                         normalTexture={'index': tn})
        m, tr = g.mesh(name, mesh, mat, quantize=True)
        g.node(name + '_Mesh', root, mesh=m, **tr)
        total += idx.size // 3
    return total


# ---------- tyre tracks ----------

def build_tracks(g, surf):
    seg = np.linalg.norm(np.diff(PATH, axis=0), axis=1)
    dist = np.concatenate([[0], np.cumsum(seg)])
    d = normalize(np.gradient(PATH, axis=0))
    side = np.stack([-d[:, 1], d[:, 0]], -1)
    #        edge  berm  rut          middle      rut          berm  edge
    off = np.array([-0.92, -0.78, -0.70, -0.40, -0.30, 0.30, 0.40, 0.70, 0.78, 0.92])
    alp = np.array([0, 0.55, 1, 1, 0.35, 0.35, 1, 1, 0.55, 0])
    n, k = len(PATH), len(off)
    P = PATH[:, None] + side[:, None] * off[None, :, None]
    y = surf(P[..., 0], P[..., 1]) + 0.03
    nr = geo_normals(height, P[..., 0], P[..., 1], 0.3)
    t = np.repeat(np.stack([side[:, 0], 0 * side[:, 0], side[:, 1]], -1)[:, None], k, 1)
    t = normalize(t - nr * (nr * t).sum(-1, keepdims=True))
    ends = np.minimum(smooth(0.3, 7.5, dist), 1 - smooth(dist[-1] - 6, dist[-1], dist))
    # dust has drifted over parts of both ruts, independently of each other
    lane = np.sign(off)[None] * 5.0
    drift = 0.22 + 0.78 * smooth(-0.30, 0.12, fbm2(dist[:, None] / 2.6 + lane, lane * 1.3, 3, 73))
    col = np.ones((n, k, 4))
    col[..., 3] = alp[None] * ends[:, None] * drift
    uv = np.stack([np.broadcast_to((off + 0.92) / 1.84, (n, k)), np.broadcast_to(dist[:, None] / 5.52, (n, k))], -1)
    mesh = {'pos': np.stack([P[..., 0], y, P[..., 1]], -1).reshape(-1, 3), 'nrm': nr.reshape(-1, 3), 'uv': uv.reshape(-1, 2),
            'tan': np.concatenate([t, np.ones((n, k, 1))], -1).reshape(-1, 4), 'color': col.reshape(-1, 4), 'idx': grid_index(n, k)[:, ::-1]}
    # one tile, 1.84 m wide and 5.52 m long: two shallow ruts; the tread shows only here and there
    S, TH = 256, 768
    U, V = np.meshgrid((np.arange(S) + 0.5) / S * 1.84 - 0.92, (np.arange(TH) + 0.5) / TH * 5.52)
    e = 1.84 / S
    pn = lambda f, sd: perlin2(U / 1.84 * f + 40, V / 5.52 * 3 * f, sd, 3 * f)
    au = np.abs(U + 0.02 * pn(4, 74))
    rut = smooth(0.38, 0.47, au) * (1 - smooth(0.64, 0.72, au))
    bank = np.exp(-((au - 0.76) / 0.05) ** 2) + 0.7 * np.exp(-((au - 0.35) / 0.045) ** 2)
    nz = pn(12, 71) + 0.6 * pn(36, 72)
    lug = np.sin((V / 5.52 * 34 + np.abs(au - 0.55) * 2.4 + 0.10 * pn(6, 75)) * 2 * np.pi)
    tread = smooth(-0.05, 0.45, pn(5, 76) + 0.3 * pn(12, 77)) * rut
    h = -0.032 * rut + 0.018 * bank * (1 + 0.8 * nz) + 0.008 * tread * smooth(-0.6, 0.6, lug) + 0.005 * nz
    hu = np.gradient(h, axis=1) / e
    hv = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * e)
    # n x t for t = side, n = up points against the direction of travel, so green follows -V
    nm = normalize(np.stack([-hu, np.zeros_like(h), np.ones_like(h)], -1) + np.stack([0 * h, hv, 0 * h], -1)) * 0.5 + 0.5
    v = (1 - 0.22 * rut + 0.07 * bank) * (1 - 0.07 * tread * (lug < 0)) * (1 + 0.07 * nz)
    tc = g.texture(jpeg_bytes(srgb(ALBEDO[None, None] * 0.97 * v[..., None]), 82), 'tracks_color')
    tn = g.texture(jpeg_bytes(nm, 82), 'tracks_normal')
    mat = g.material('Tracks', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 0.96},
                     normalTexture={'index': tn}, alphaMode='BLEND')
    m, _ = g.mesh('Tracks', mesh, mat)
    g.node('Tracks_Mesh', g.node('Tracks'), mesh=m)
    return mesh['idx'].size // 3


# ---------- rocks ----------

ROCK_TRIS = [320, 320, 104, 104, 20]


def rock_material():
    m = bpy.data.materials.new('rock_hi')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out = N('ShaderNodeOutputMaterial')
    em = N('ShaderNodeEmission')
    vc = N('ShaderNodeAttribute')
    vc.attribute_name = 'tone'
    ao = N('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = 0.35
    cr = N('ShaderNodeMapRange')
    cr.inputs['To Min'].default_value = 0.35
    L(ao.outputs['AO'], cr.inputs['Value'])
    mul = N('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    L(vc.outputs['Color'], mul.inputs[0])
    L(cr.outputs[0], mul.inputs['Scale'])
    L(mul.outputs[0], em.inputs['Color'])
    L(em.outputs[0], out.inputs['Surface'])
    return m


def near2(p, q):
    """Distance from every point of p to its nearest point of q."""
    return np.sqrt(np.maximum(0, ((p * p).sum(1)[:, None] + (q * q).sum(1)[None] - 2 * p @ q.T).min(1)))


def rock_shape(d, rng, k):
    """A lunar rock from unit directions d: a lump with a few worn breaks, clods grown together, and impact pits."""
    nf = 12 if k < 2 else 9
    pn = normalize(rng.normal(size=(nf, 3)))
    ph = rng.uniform(0.66, 1.0, nf)
    c = d @ pn.T
    cut = np.where(c > 0.05, ph / np.maximum(c, 0.05), 9)
    K = 26.0  # soft minimum: the breaks meet in rounded edges
    rad = -np.log(np.exp(-K * np.minimum(cut, 3)).sum(1) + np.exp(-K * 1.12)) / K
    p = d * rad[:, None] * np.array([1.0, rng.uniform(0.72, 0.86), rng.uniform(0.64, 0.74)])
    ball = lambda n: normalize(rng.normal(size=(n, 3))) * rng.uniform(0.62, 1.0, (n, 1)) * np.array([1, 0.8, 0.7])
    dome = lambda q, r: np.clip(1 - (near2(p, q) / r) ** 2, -0.5, 1)
    h = 0.120 * perlin3(p * 1.5 + k * 9, 3) + 0.100 * perlin3(p * 3.3 + k * 5, 4)
    h = h + 0.030 * dome(ball(34), 0.42) + 0.022 * dome(ball(170), 0.20)
    q = ball(26)
    for i in range(len(q)):  # concave pits with a faint lip
        q[i] = p[np.argmin(((p - q[i]) ** 2).sum(1))]
        rp = 0.05 + 0.13 * rng.random() ** 2
        e = np.sqrt(((p - q[i]) ** 2).sum(1)) / rp
        h = h - 0.34 * rp * np.clip(1 - e * e, 0, 1) + 0.05 * rp * np.exp(-((e - 1.1) / 0.25) ** 2)
    return p, h


def build_rocks(g, surf):
    size = 512 if FAST else 1024
    his, los = [], []
    mat_hi = rock_material()
    mat_lo = bpy.data.materials.new('rock_lo')
    mat_lo.use_nodes = True
    for k in range(5):
        rng = np.random.default_rng(100 + k)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5 if FAST else 7, radius=1, location=(0, 0, 0))
        o = bpy.context.object
        me = o.data
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', co)
        d = normalize(co.reshape(-1, 3))
        p, lump = rock_shape(d, rng, k)
        top = smooth(0.0, 0.5, d[:, 2])  # dust fills the fine relief of the upper side
        fin = sum(perlin3(p * f + k, 6 + i) * a for i, (f, a) in enumerate(((6.5, 0.050), (14, 0.030), (30, 0.016), (62, 0.008)))) * (1 - 0.4 * top)
        p = (p + d * (lump + fin)[:, None]) * 0.5
        me.vertices.foreach_set('co', p.ravel())
        me.update()
        me.shade_smooth()
        nz = np.empty(len(me.vertices) * 3, np.float32)
        me.vertex_normals.foreach_get('vector', nz)
        nz = nz.reshape(-1, 3)[:, 2]
        tone = 0.80 * (1 + 0.20 * perlin3(p * 5 + k, 11) + 0.12 * perlin3(p * 24, 12) + 1.6 * np.minimum(0, fin + 0.01) * 4)
        tone = tone * (0.66 + 0.34 * smooth(-0.6, 0.3, nz)) * (0.74 + 0.26 * smooth(-0.14, 0.06, p[:, 2]))  # dark near the soil line
        dust = smooth(0.15, 0.75, nz + 0.35 * perlin3(p * 6, 13)) * 0.9
        rgb = (ALBEDO * np.array([0.96, 0.97, 0.99]))[None] * tone[:, None] * (1 - dust[:, None]) + ALBEDO[None] * 1.02 * dust[:, None]
        at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([rgb, np.ones((len(p), 1))], 1).ravel().astype(np.float32))
        me.materials.append(mat_hi)
        lo = o.copy()
        lo.data = me.copy()
        bpy.context.collection.objects.link(lo)
        lo.data.materials.clear()
        lo.data.materials.append(mat_lo)
        activate(lo)
        md = lo.modifiers.new('d', 'DECIMATE')
        md.ratio = ROCK_TRIS[k] / len(me.polygons)
        md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
        lo.data.set_sharp_from_angle(angle=np.radians(75))  # rounded: the normal map carries the relief
        for ob in (o, lo):
            ob.location.x = k * 3
            ob.name = ('hi' if ob is o else 'lo') + str(k)
        his.append(o)
        los.append(lo)
    # shared atlas; the hero boulders get the largest share
    for k, lo in enumerate(los):
        activate(lo)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0.0)
        bpy.ops.object.mode_set(mode='OBJECT')
        uvl = lo.data.uv_layers.active.data
        a = np.empty(len(uvl) * 2, np.float32)
        uvl.foreach_get('uv', a)
        uvl.foreach_set('uv', a * [1, 1, 0.7, 0.7, 0.42][k])
    activate(*los)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    cycles(16 if FAST else 48)
    ic, inn = new_image('rc', size), new_image('rn', size, True)
    bk = bpy.context.scene.render.bake
    bk.margin = 6
    for img, typ in ((ic, 'EMIT'), (inn, 'NORMAL')):
        for k in range(5):
            bake_target(los[k], img)
            activate(los[k], his[k])
            bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=0.11, max_ray_distance=0.30, use_clear=(k == 0), margin=6)
    tc = g.texture(jpeg_bytes(image_array(ic)[..., :3], 74), 'rock_color', True)
    tn = g.texture(jpeg_bytes(image_array(inn)[..., :3], 74), 'rock_normal', True)
    mat = g.material('Rock', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 0.93},
                     normalTexture={'index': tn})

    # ground height, minus the share of the rock that is buried (its height is about 0.72 of its size)
    lists = [[] for _ in range(5)]
    for v, x, z, yaw, s, rx, rz, sink in ROCKS:
        y = float(surf(np.array([x]), np.array([z]))[0])
        lists[v].append((x, y + 0.36 * s * (1 - 2 * sink), z, yaw, s, rx, rz))
    rng = np.random.default_rng(9)
    foot = TALUS[0].reshape(-1, 3)  # boulders that have rolled down the right cliff
    for i in range(34):
        x, y, z = foot[rng.integers(len(foot))]
        s = 1.4 + 2.6 * rng.random() ** 2.5
        lists[i % 2 if s > 2.6 else 2 + i % 2].append((x, y + 0.08 * s, z, rng.uniform(0, 6.283), s, 0.2, 0.1))

    root = g.node('Rocks')
    drawn = 0
    for k, lo in enumerate(los):
        lo.location.x = 0
        a = mesh_arrays(lo, tangents=False)
        m, _ = g.mesh('Rock_%d' % k, a, mat)
        L = np.array(lists[k])
        cy, sy = np.cos(L[:, 3] / 2), np.sin(L[:, 3] / 2)
        cx, sx, cz, sz = np.cos(L[:, 5] / 2), np.sin(L[:, 5] / 2), np.cos(L[:, 6] / 2), np.sin(L[:, 6] / 2)
        # yaw * small tilt
        tx, ty, tz, tw = sx * cz, -sx * sz, cx * sz, cx * cz
        rot = np.stack([cy * tx + sy * tz, cy * ty + sy * tw, cy * tz - sy * tx, cy * tw - sy * ty], 1)
        rot = rot / np.linalg.norm(rot, axis=1, keepdims=True)
        s = L[:, 4:5] * np.stack([rng.uniform(0.92, 1.08, len(L)) for _ in range(3)], 1)
        tint = rng.uniform(0.84, 1.12, (len(L), 1)) * np.stack([np.ones(len(L)), rng.uniform(0.97, 1.0, len(L)), rng.uniform(0.93, 1.02, len(L))], 1)
        g.instances(g.node('Rock_%d' % k, root, mesh=m), L[:, :3], rot, s, tint)
        n = a['idx'].size // 3
        drawn += n * len(L)
        print('ROCK', k, 'tris', n, 'x', len(L))
    return drawn


# ---------- tiling detail ----------

def build_detail(path):
    """512 px tile meant for 1.6 m: RG = tangent-space normal XY (R along +X, G along -Z), B = albedo factor (0.5 = 1)."""
    S = 512
    c = (np.arange(S) + 0.5) / S
    U, V = np.meshgrid(c, c)
    h = np.zeros((S, S))
    for i, (f, a) in enumerate(((5, 0.0040), (11, 0.0019), (23, 0.0010), (55, 0.0004), (110, 0.0002))):
        h += a * perlin2(U * f, V * f, 80 + i, f)
    # soft round grains at three sizes, gathered in patches; more than half of the tile is plain dust
    rng = np.random.default_rng(5)
    where = perlin2(U * 4, V * 4, 88, 4) + 0.5 * perlin2(U * 9, V * 9, 89, 9)
    st = np.zeros((S, S))
    for count, r0, r1 in ((40, 0.010, 0.019), (190, 0.005, 0.009), (480, 0.0025, 0.0045)):
        for _ in range(count * 6):
            x, y, R = rng.random(), rng.random(), rng.uniform(r0, r1)
            if where[int(y * S), int(x * S)] < 0.10 + 0.25 * rng.random():
                continue
            du, dv = (U - x + 0.5) % 1 - 0.5, (V - y + 0.5) % 1 - 0.5
            an = rng.uniform(0, 3.14)
            p, q = du * np.cos(an) + dv * np.sin(an), -du * np.sin(an) + dv * np.cos(an)
            d2 = (p * p / 1.2 + q * q * 1.2) / (R * R)
            st = np.maximum(st, 0.62 * R * np.clip(1 - d2, 0, 1))
    h += st
    e = 1.6 / S
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * e)
    hz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * e)
    n = normalize(np.stack([-hx, hz, np.ones_like(h)], -1)) * 0.5 + 0.5
    cav = h - blur(h.astype(np.float32), 8, True)
    n[..., 2] = np.clip(0.5 + 7 * cav + 0.04 * perlin2(U * 40, V * 40, 90, 40), 0, 1)
    n[..., :2] -= n[..., :2].mean((0, 1)) - 0.5
    n[..., 2] -= n[..., 2].mean() - 0.5
    data = jpeg_bytes(n, 85)
    with open(path, 'wb') as f:
        f.write(data)
    print('WROTE', path, len(data), 'bytes')


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
os.makedirs(OUT, exist_ok=True)
glb = Glb()
scatter()
gm, GH, GX, GZ = build_ground(glb)
surf = surface(GH, GX, GZ)
print('GROUND tris', gm['idx'].size // 3)
print('CLIFFS tris', build_cliffs(glb))
print('TRACKS tris', build_tracks(glb, surf))
if '--no-rocks' not in ARGS:
    print('ROCKS drawn tris', build_rocks(glb, surf))
flat = np.hypot(gm['pos'][:, 0], gm['pos'][:, 2]) < 14
print('slope within 14 m: max %.2f deg' % np.degrees(np.arccos(gm['nrm'][flat][:, 1].min())), 'height range', gm['pos'][flat][:, 1].min(), gm['pos'][flat][:, 1].max())
for px, pz in ((0, 0), (6, 4), (-6, 6), (-14, -10), (-20, -14), (12, 11)):
    print('height at', px, pz, round(float(surf(np.array([float(px)]), np.array([float(pz)]))[0]), 3))
glb.save(os.path.join(OUT, 'ground.glb'))
build_detail(os.path.join(OUT, 'ground_detail.jpg'))
