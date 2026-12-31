"""The game's ground art: macro maps of the plain, regolith detail tiles, the rim landscape and the loose rocks.

    blender -b --factory-startup -P art/blender/game_ground.py -- [out=dir] [only=macro,south,detail,broken,rim,rocks] [--fast]

Writes to src/assets/textures: ground_macro.jpg, ground_macro_nrm.jpg, ground_south.jpg, ground_south_nrm.jpg, regolith_fine.jpg, regolith_mid.jpg, rock_broken.jpg, and to
src/assets/models: rim.glb, rocks.glb. heightAt and albedo come from the game itself (tools/ground-data.mjs, needs node).
Space is the game's: x east, y up, z south. Only occlusion, dirt and wear are baked, never sunlight; but for
the valley, whose evening sun does not move: ground_south.jpg holds in its blue where that sun reaches the ground.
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
import lib_rim as rim  # noqa: E402
from lib_ground import (Glb, activate, bake_target, blur, cycles, fbm2, image_array, mesh_arrays, new_image, perlin2,  # noqa: E402
                        perlin3, smooth, srgb)

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OPT = dict(a.split('=', 1) for a in ARGS if '=' in a)
FAST = '--fast' in ARGS
ROOT = os.path.join(HERE, '..', '..')
OUT_T = OPT.get('out', os.path.join(ROOT, 'src/assets/textures'))
OUT_M = OPT.get('out', os.path.join(ROOT, 'src/assets/models'))
ONLY = OPT.get('only', 'macro,south,detail,broken,rim,rocks').split(',')

MACRO_HALF, MACRO_N = 160.0, 1024  # as in tools/ground-data.ts
SOIL = 1.42  # the game's albedo() times this is the linear reflectance of the soil (0.24 on average)
TINT = np.array([1.012, 1.0, 0.984])  # neutral grey; warmth comes from the sun


def save_jpeg(path, rgb, quality):
    """4:4:4 JPEG: the channels hold unrelated data (normals), so chroma must not be halved."""
    import OpenImageIO as oiio
    h, w, _ = rgb.shape
    b = oiio.ImageBuf(oiio.ImageSpec(w, h, 3, 'uint8'))
    b.set_pixels(oiio.ROI(), np.ascontiguousarray(np.clip(rgb, 0, 1).astype(np.float32)))
    b.specmod().attribute('jpeg:subsampling', '4:4:4')
    b.specmod().attribute('Compression', 'jpeg:%d' % quality)
    if not b.write(path):
        raise RuntimeError(b.geterror())
    print('WROTE', path, os.path.getsize(path), 'bytes')


def jpeg444(rgb, quality):
    p = os.path.join(tempfile.mkdtemp(), 'i.jpg')
    save_jpeg(p, rgb, quality)
    with open(p, 'rb') as f:
        return f.read()


def filled(img, normal=False):
    """A baked image with its empty parts filled with a flat normal or the mean colour, which else bleed in as black from a distance."""
    a = image_array(img)[..., :3].copy()
    void = a.max(2) < 0.004
    a[void] = (0.5, 0.5, 1.0) if normal else a[~void].mean(0)
    return a


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def world_data():
    d = OPT.get('data')  # a folder already filled by tools/ground-data.mjs
    if not d:
        d = tempfile.mkdtemp()
        subprocess.run(['node', os.path.join(ROOT, 'tools/ground-data.mjs'), d], check=True)
    macro = np.fromfile(os.path.join(d, 'macro.bin'), '<f4').reshape(MACRO_N, MACRO_N, 6).astype(np.float64)
    n = int(round(2 * rim.HALF / rim.STEP)) + 1
    grid = np.fromfile(os.path.join(d, 'rim.bin'), '<f4').reshape(n, n, 2).astype(np.float64)
    return macro, grid


def horizon_ao(h, step, reach, dirs=8, strength=1.0):
    """Ambient occlusion of a height grid from the horizon in `dirs` directions at the given distances (m)."""
    occ = np.zeros_like(h)
    for k in range(dirs):
        a = 2 * np.pi * (k + 0.37) / dirs
        hor = np.zeros_like(h)
        for s in reach:
            dj, di = int(round(np.sin(a) * s / step)), int(round(np.cos(a) * s / step))
            if di == 0 and dj == 0:
                continue
            q = np.roll(h, (-dj, -di), (0, 1))
            e = (q - h) / (step * np.hypot(di, dj))
            hor = np.maximum(hor, e / np.sqrt(1 + e * e))
        occ += hor
    return np.clip(1 - strength * occ / dirs, 0, 1)


# ---------- macro maps of the plain (320 m, 0.31 m per texel) ----------

def footprints(X, Z):
    """Rough heights of what stands on the plain, only to darken the ground round it: rabbit rock, wall rock, bases, rocket pads."""
    c15, s15 = np.cos(np.radians(15)), np.sin(np.radians(15))
    out = np.zeros_like(X)

    def add(x, z, dx, dz, turn, h, soft=0.25):
        u, v = (X - x) * np.cos(turn) + (Z - z) * np.sin(turn), -(X - x) * np.sin(turn) + (Z - z) * np.cos(turn)
        d = np.sqrt((u / dx) ** 2 + (v / dz) ** 2)
        np.maximum(out, h * (1 - smooth(1 - soft, 1.0, d)), out)
    t = np.radians(15)
    for s in (-1, 1):
        add(-62.2 + s * 3.7 * c15, -12.9 + s * 3.7 * s15, 1.7, 1.0, t, 12)
    add(-62.2, -12.9, 6.4, 4.0, t, 1.7, 0.5)
    wx, wz = 50.2 + 10.5 * s15, -13.5 - 10.5 * c15
    for u in (-6.4, -0.6, 5.6):
        add(wx + u * c15, wz + u * s15, 3.6, 1.6, t, 8)
    for x, z in ((55.4, 32), (0, 92)):
        add(x, z, 4.6, 4.6, 0, 1.6, 0.8)
    return out


def build_macro(m):
    N = MACRO_N
    c = (np.arange(N) + 0.5) * 2 * MACRO_HALF / N - MACRO_HALF
    X, Z = np.meshgrid(c, c)
    h, hx, hz, alb = m[..., 0], m[..., 1], m[..., 2], m[..., 3:6]
    step = 2 * MACRO_HALF / N
    ao = horizon_ao(h + footprints(X, Z), step, (0.4, 0.9, 1.9, 4, 8, 16), 10, 1.15)
    n = unit(np.stack([-hx, np.ones_like(h), -hz], -1))
    save_jpeg(os.path.join(OUT_T, 'ground_macro_nrm.jpg'), np.stack([n[..., 0] * 0.5 + 0.5, n[..., 2] * 0.5 + 0.5, ao], -1), 86)
    # albedo(): grey soil, darker craters and rilles, and the permanent shadows, whose share is solved back from its colour
    g = alb[..., 1]
    s = np.clip((1.03 * g - alb[..., 0]) / 0.0112, 0, 1)
    a = np.where(s < 0.98, (g - 0.04 * s) / np.maximum(1 - s, 0.02), 0.1)
    v = SOIL * a * (1 + 0.16 * fbm2(X / 23, Z / 23, 4, 301) + 0.10 * fbm2(X / 3.1, Z / 3.1, 3, 303))
    v = v * (0.72 + 0.28 * ao)
    # steep crater walls shed their dust and show paler, fresher soil
    v = v * (1 + 0.22 * smooth(0.25, 0.7, np.hypot(hx, hz)))
    dark = np.array([0.014, 0.028, 0.085]) * 1.1
    col = v[..., None] * TINT * (1 - s[..., None]) + dark * s[..., None] * (0.8 + 0.2 * ao[..., None])
    print('MACRO mean albedo', v.mean())
    save_jpeg(os.path.join(OUT_T, 'ground_macro.jpg'), srgb(col), 84)


# ---------- the same for the valley south of the plain (160 m, 0.16 m per texel) ----------

def build_south():
    d = OPT.get('data') or tempfile.mkdtemp()
    if not os.path.exists(os.path.join(d, 'south.json')):
        subprocess.run(['node', os.path.join(ROOT, 'tools/ground-data.mjs'), d, 'south'], check=True)
    with open(os.path.join(d, 'south.json')) as f:
        k = json.load(f)
    m = np.fromfile(os.path.join(d, 'south.bin'), '<f4').astype(np.float64)
    N = int(round((len(m) / 6) ** 0.5))
    m = m.reshape(N, N, 6)
    far = np.fromfile(os.path.join(d, 'south-sun.bin'), '<f4').reshape(2, k['nz'], k['nx'])
    step = k['size'] / N
    c = (np.arange(N) + 0.5) * step
    X, Z = np.meshgrid(c, c)  # from the north-west corner
    h, hx, hz, alb = m[..., 0], m[..., 1], m[..., 2], m[..., 3:6]

    # rock breaks and rubble at the walls: only the maps carry them
    slope = np.hypot(hx, hz)
    rocky = smooth(0.6, 1.3, blur(slope.astype(np.float32), 2).astype(float))
    foot = smooth(0.12, 0.6, blur(slope.astype(np.float32), 14).astype(float)) * (1 - rocky)
    rough = lambda x, z: 0.30 * fbm2(x / 5.5, z / 5.5, 4, 331) * rocky + (0.05 * fbm2(x / 2.6, z / 2.6, 4, 333) + 0.24 * np.maximum(fbm2(x / 1.7, z / 1.7, 3, 335) - 0.12, 0)) * foot + 0.03 * fbm2(x / 3.3, z / 3.3, 3, 337)
    e = step
    n = unit(np.stack([-hx - (rough(X + e, Z) - rough(X - e, Z)) / (2 * e), np.ones_like(h), -hz - (rough(X, Z + e) - rough(X, Z - e)) / (2 * e)], -1))
    ao = horizon_ao(h, step, (0.4, 0.9, 1.9, 4, 8, 16), 10, 1.05)
    save_jpeg(os.path.join(OUT_T, 'ground_south_nrm.jpg'), np.stack([n[..., 0] * 0.5 + 0.5, n[..., 2] * 0.5 + 0.5, ao], -1), 84)

    # where the evening sun reaches: the steepest thing it has to pass, seen from each texel
    az, el = np.radians(k['az']), k['el']
    dx, dz = np.sin(az), -np.cos(az)
    top = np.full_like(h, -9.0)
    s = 0.8
    while s < 200:
        near, cliffs = far[0], far[1]  # the ground as drawn, the ground as it is
        w = smooth(6, 16, s)
        px, pz = (X + dx * s + k['west']) / k['step'], (Z + dz * s) / k['step']
        i, j = np.clip(px.astype(int), 0, k['nx'] - 2), np.clip(pz.astype(int), 0, k['nz'] - 2)
        u, v = np.clip(px - i, 0, 1), np.clip(pz - j, 0, 1)
        at = lambda b, a: near[b, a] * (1 - w) + cliffs[b, a] * w
        q = (at(j, i) * (1 - u) + at(j, i + 1) * u) * (1 - v) + (at(j + 1, i) * (1 - u) + at(j + 1, i + 1) * u) * v
        top = np.maximum(top, (q - h - 0.06) / s)
        s += 0.4 if s < 60 else 0.8
    sun = smooth(-0.45, 0.45, el - np.degrees(np.arctan(top)))
    # what lies deep under its surroundings is darker: the groove reads as a gap, also in the shade and by his lamp
    deep = smooth(0.5, 1.7, blur(h.astype(np.float32), 28).astype(float) - h)
    g = alb[..., 1] * (1 - 0.45 * deep)
    v = SOIL * g * (1 + 0.16 * fbm2(X / 23 + 7, Z / 23, 4, 301) + 0.10 * fbm2(X / 3.1, Z / 3.1, 3, 303))
    v = v * (0.72 + 0.28 * ao) * (1 + 0.16 * smooth(0.25, 0.7, slope)) * (1 + 0.5 * foot * fbm2(X / 2.2, Z / 2.2, 3, 339))
    print('SOUTH mean albedo', v.mean(), 'in the sun', sun.mean())
    save_jpeg(os.path.join(OUT_T, 'ground_south.jpg'), np.stack([srgb(v * TINT[0]), srgb(v * TINT[2]), srgb(sun)], -1), 84)


# ---------- tiling regolith detail ----------

def tile_noise(U, V, f, seed):
    return perlin2(U * f, V * f, seed, f)


def domes(S, U, V, rng, sizes, where, flat=0.62, squash=1.2):
    """Half-buried round grains; `sizes` = (count, r0, r1) in tile units, `where` = density mask in tile space."""
    out = np.zeros((S, S))
    for count, r0, r1 in sizes:
        placed = 0
        for _ in range(count * 8):
            if placed == count:
                break
            x, y, R = rng.random(), rng.random(), rng.uniform(r0, r1)
            if where[int(y * S), int(x * S)] < rng.random():
                continue
            placed += 1
            w = int(np.ceil(R * 1.4 * S)) + 1
            i, j = np.arange(int(x * S) - w, int(x * S) + w + 1), np.arange(int(y * S) - w, int(y * S) + w + 1)
            du, dv = np.meshgrid((i + 0.5) / S - x, (j + 0.5) / S - y)
            an, sq = rng.uniform(0, 3.14), rng.uniform(1, squash)
            p, q = du * np.cos(an) + dv * np.sin(an), -du * np.sin(an) + dv * np.cos(an)
            d2 = (p * p / sq + q * q * sq) / (R * R) * (1 + 0.25 * np.sin(3 * np.arctan2(q, p) + an * 7))
            ix = np.ix_(j % S, i % S)
            out[ix] = np.maximum(out[ix], flat * R * np.clip(1 - d2, 0, 1) ** 0.75)
    return out


def pits(S, U, V, rng, sizes):
    """Micro craters: a bowl with a soft raised lip."""
    out = np.zeros((S, S))
    for count, r0, r1 in sizes:
        for _ in range(count):
            x, y, R = rng.random(), rng.random(), r0 + (r1 - r0) * rng.random() ** 2
            w = int(np.ceil(R * 2.1 * S)) + 1
            i, j = np.arange(int(x * S) - w, int(x * S) + w + 1), np.arange(int(y * S) - w, int(y * S) + w + 1)
            du, dv = np.meshgrid((i + 0.5) / S - x, (j + 0.5) / S - y)
            d = np.hypot(du, dv) / R * (1 + 0.07 * np.sin(2 * np.arctan2(dv, du) + x * 60) + 0.05 * np.sin(5 * np.arctan2(dv, du) + y * 60))
            fresh = rng.uniform(0.25, 1.0) * min(1, (0.010 / R) ** 0.5)  # the larger ones are old and worn
            out[np.ix_(j % S, i % S)] += fresh * R * (0.30 * np.where(d < 1, d * d - 1, 0) + 0.10 * np.exp(-((d - 1.05) / 0.32) ** 2))
    return out


def write_tile(name, h, size, albedo, quality, limit=0):
    """RG = normal (+x, +z of the tile), B = albedo factor with 0.5 = 1. limit: the steepest slope that steps may show."""
    S = h.shape[0]
    e = size / S
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * e)
    hz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * e)
    if limit:
        k = 1 / np.sqrt(1 + (hx**2 + hz**2) / limit**2)
        hx, hz = hx * k, hz * k
    n = unit(np.stack([-hx, np.ones_like(h), -hz], -1))
    out = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 2] * 0.5 + 0.5, np.clip(albedo, 0, 1)], -1)
    out -= out.mean((0, 1)) - 0.5
    print(name, 'rms slope %.3f' % np.sqrt((hx**2 + hz**2).mean()))
    save_jpeg(os.path.join(OUT_T, name), out, quality)


def build_detail():
    # fine: 512 px for 1.6 m. Powdery dust with clods and grains gathered in patches
    S = 512
    c = (np.arange(S) + 0.5) / S
    U, V = np.meshgrid(c, c)
    rng = np.random.default_rng(5)
    h = sum(a * tile_noise(U, V, f, 80 + i) for i, (f, a) in enumerate(((5, 0.0050), (11, 0.0030), (23, 0.0017), (53, 0.0008), (110, 0.0004))))
    where = smooth(0.0, 0.5, tile_noise(U, V, 4, 88) + 0.5 * tile_noise(U, V, 9, 89) + 0.08)
    st = domes(S, U, V, rng, ((46, 0.010, 0.022), (230, 0.005, 0.010), (900, 0.0022, 0.0048)), where * 0.9 + 0.04)
    pit = pits(S, U, V, rng, ((16, 0.010, 0.035),))
    h = h + (st + pit) * 1.6
    cav = h - blur(h.astype(np.float32), 7, True)
    write_tile('regolith_fine.jpg', h, 1.6, 0.5 + 8 * cav + 0.05 * tile_noise(U, V, 40, 90) + 0.03 * (st > 0), 80)
    # middle: 1024 px for 12.8 m. Soft undulation a few centimetres high, micro craters, clods in drifts, smooth dust between
    S = 512 if FAST else 1024
    c = (np.arange(S) + 0.5) / S
    U, V = np.meshgrid(c, c)
    rng = np.random.default_rng(6)
    patch = smooth(-0.3, 0.35, tile_noise(U, V, 3, 91) + 0.5 * tile_noise(U, V, 7, 92))
    h = sum(a * tile_noise(U, V, f, 93 + i) * (0.35 + 0.9 * patch) for i, (f, a) in enumerate(((4, 0.075), (8, 0.055), (15, 0.026), (31, 0.010), (64, 0.0040), (130, 0.0016))))
    pit = pits(S, U, V, rng, ((3, 0.030, 0.050), (16, 0.012, 0.026), (150, 0.003, 0.010)))
    clump = smooth(0.05, 0.55, tile_noise(U, V, 5, 97) + 0.6 * tile_noise(U, V, 13, 98) + 0.1)
    st = domes(S, U, V, rng, ((150, 0.0035, 0.0075), (1300, 0.0018, 0.0036), (4500, 0.0010, 0.0019)), clump * 0.95 + 0.02)
    h = h + pit * 12.8 + st * 12.8 * 0.55
    cav = h - blur(h.astype(np.float32), 10, True)
    write_tile('regolith_mid.jpg', h, 12.8, 0.5 + 1.6 * cav + 0.09 * tile_noise(U, V, 6, 99) + 0.07 * tile_noise(U, V, 21, 100) + 0.05 * (st > 0), 78)


def chips(U, V, rng, n, slope):
    """Flat breaks: every cell of a warped n x n mosaic is one tilted plane at its own depth. Returns height (tile units) and distance to the nearest edge."""
    f, g, o = rng.random((n, n, 2)), rng.normal(0, slope, (n, n, 2)), rng.uniform(-.22, .22, (n, n)) * slope / n
    x, y = U * n, V * n
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    d1, d2, h = np.full(U.shape, 9.0), np.full(U.shape, 9.0), np.zeros(U.shape)
    for a in range(-2, 3):
        for b in range(-2, 3):
            i, j = (cx + a) % n, (cy + b) % n
            dx, dy = x - cx - a - f[j, i, 0], y - cy - b - f[j, i, 1]
            d = np.maximum(np.abs(dx * .92 + dy * .38), np.abs(dy * .95 - dx * .30)) + .25 * np.hypot(dx, dy)  # breaks along two directions
            new = d < d1
            d2 = np.where(new, d1, np.minimum(d2, d))
            h = np.where(new, (g[j, i, 0] * dx + g[j, i, 1] * dy) / n + o[j, i], h)
            d1 = np.where(new, d, d1)
    return h, (d2 - d1) / n


def build_broken():
    """Broken rock, 512 px for 3.2 m: flat faces of 10 to 60 cm with crisp steps between them, a few open cracks, small pits."""
    S = 512
    c = (np.arange(S) + 0.5) / S
    U, V = np.meshgrid(c, c)
    rng = np.random.default_rng(15)
    warp = lambda k, a: a * (tile_noise(U, V, 5, k) + .4 * tile_noise(U, V, 17, k + 1))
    x, y = U + warp(101, .022), V + warp(103, .022)
    h, near = 0, 0
    for n, slope in ((5, .30), (11, .34), (27, .30)):
        a, e = chips(x, y, rng, n, slope)
        some = smooth(-.10, .30, tile_noise(U, V, 4, 105 + n))
        crack = some * (1 - smooth(.0, .008, e)) if n == 5 else 0
        h, near = h + a * (1 if n == 5 else .25 + some) - .006 * crack, near + crack
    pit = pits(S, U, V, rng, ((26, .006, .016), (160, .003, .006)))
    h = h + pit + .0011 * tile_noise(U, V, 60, 110) + .0006 * tile_noise(U, V, 120, 111)
    h = blur(h.astype(np.float32), 1, True) * 1.3
    cav = h - blur(h.astype(np.float32), 9, True)
    write_tile('rock_broken.jpg', h, 3.2, 0.5 + 5 * np.clip(cav, -.03, .015) - .12 * near + .05 * tile_noise(U, V, 9, 112), 72, limit=1.0)


# ---------- the rim landscape: a polar mesh from 140 m to 640 m ----------

AZ, TEX_W, TEX_H = 480, 2048, 512  # mesh columns round the compass; each half of the compass gets one TEX_W x TEX_H strip
PAD = 3  # texels kept free at the edges of a strip
#                 plain          wall (relative to the crest line)    beyond
RINGS = [(0, 140.0, 0), (5, -50.0, 1), (9, -28.0, 1), (25, 13.0, 1), (28, 24.0, 1), (31, 300.0, 0), (37, 440.0, 0), (42, 560.0, 0), (44, 636.0, 0)]


def ring_radius(k, az, dist):
    """Radius of (fractional) ring k at azimuth az (deg)."""
    d = rim.around(az, dist)
    ks = np.array([r[0] for r in RINGS], float)
    rs = np.stack([np.broadcast_to(r[1] + (d if r[2] else 0), d.shape) for r in RINGS])
    i = np.clip(np.searchsorted(ks, k, 'right') - 1, 0, len(ks) - 2)
    f = (k - ks[i]) / (ks[i + 1] - ks[i])
    a, b = np.take_along_axis(rs, i[None], 0)[0], np.take_along_axis(rs, i[None] + 1, 0)[0]
    return a + (b - a) * f


def build_rim(grid):
    H, rock, dist, keep = rim.build(grid[..., 0], FAST)
    ao = horizon_ao(H, rim.STEP, (2.5, 5, 10, 20, 45, 90), 10, 1.0)
    rockw = blur(rock.astype(np.float32), 1).astype(float)
    alb = blur(grid[..., 1].astype(np.float32), 1).astype(float)
    K = RINGS[-1][0]

    def fine(x, z):
        """Height with the relief that only the maps carry: broken rock on the faces, rubble on the talus, soft soil elsewhere."""
        h, w = rim.sample(H, x, z), rim.sample(rockw, x, z)
        crag = 1.5 * fbm2(x / 7.5 + 3, z / 7.5, 5, 311, 0.55) + 0.9 * (np.abs(perlin2(x / 4.2, z / 4.2 + h / 9, 313)) - 0.35) + 0.45 * fbm2(x / 1.9, z / 1.9 + h / 3, 3, 315)
        soil = 0.30 * fbm2(x / 9, z / 9, 4, 317) + 0.10 * fbm2(x / 2.1, z / 2.1, 3, 319)
        rub = np.maximum(fbm2(x / 3.4, z / 3.4, 3, 321) - 0.22, 0) * 2.2 * smooth(0.02, 0.25, w) * (1 - smooth(0.5, 0.9, w))
        return h + w * crag + (1 - w) * soil + rub

    strips_c, strips_n = [], []
    for half in (0, 1):
        tw, th = (TEX_W // 2, TEX_H // 2) if FAST else (TEX_W, TEX_H)
        u = ((np.arange(tw) + 0.5) / tw * TEX_W - PAD) / (TEX_W - 2 * PAD)
        v = ((np.arange(th) + 0.5) / th * TEX_H - PAD) / (TEX_H - 2 * PAD)
        A, KK = np.meshgrid((half + u) * 180, np.clip(v, 0, 1) * K)
        r = ring_radius(KK, A, dist)
        x, z = r * np.sin(np.radians(A)), -r * np.cos(np.radians(A))
        e = 0.35
        n = unit(np.stack([(fine(x - e, z) - fine(x + e, z)) / (2 * e), np.ones_like(x), (fine(x, z - e) - fine(x, z + e)) / (2 * e)], -1))
        h, w, o = fine(x, z), rim.sample(rockw, x, z), rim.sample(ao, x, z)
        cav = np.clip((rim.sample(H, x, z) - h) * 0.22 * w, -0.25, 0.45)
        a = np.minimum(rim.sample(alb, x, z), 0.3)
        soil = SOIL * a * (1 + 0.16 * fbm2(x / 23, z / 23, 4, 301) + 0.10 * fbm2(x / 3.1, z / 3.1, 3, 303))
        stone = 0.235 * (1 + 0.30 * fbm2(x / 17 + h / 13, z / 17, 4, 323) + 0.16 * fbm2(x / 3, z / 3 + h / 2, 3, 325))
        tone = (soil * (1 - 0.8 * w) + stone * 0.8 * w) * (1 - cav) * (0.62 + 0.38 * o)
        rgb = tone[..., None] * (TINT * (1 - 0.5 * w[..., None]) + np.array([0.985, 1.0, 1.02]) * 0.5 * w[..., None])
        strips_c.append(srgb(rgb))
        strips_n.append(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 2] * 0.5 + 0.5, o], -1))
    g = Glb()
    tc = g.texture(jpeg444(np.concatenate(strips_c), 72), 'rim_color', True)
    tn = g.texture(jpeg444(np.concatenate(strips_n), 78), 'rim_normal', True)
    mat = g.material('Rim', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 1.0}, normalTexture={'index': tn})
    # mesh: triangles in order of azimuth, so that the game can draw only the arc in view (one range of the index)
    pos, uv, idx = [], [], []
    for half in (0, 1):
        q, k = np.arange(AZ // 2 + 1) / (AZ // 2), np.arange(K + 1)
        A, KK = np.meshgrid((half + q) * 180, k.astype(float), indexing='ij')
        r = ring_radius(KK, A, dist)
        x, z = r * np.sin(np.radians(A)), -r * np.cos(np.radians(A))
        y = rim.sample(H, x, z)
        y[:, 0] -= 0.9  # the inner edge dips under the plain's own mesh
        y[:, -1] -= 40  # and the outer one closes the horizon
        first = sum(len(p) for p in pos)
        pos.append(np.stack([x, y, z], -1).reshape(-1, 3))
        uu, vv = (PAD + q * (TEX_W - 2 * PAD)) / TEX_W, (half + (PAD + k / K * (TEX_H - 2 * PAD)) / TEX_H) / 2
        uv.append(np.stack(np.meshgrid(uu, vv, indexing='ij'), -1).reshape(-1, 2))
        i, j = np.meshgrid(np.arange(AZ // 2), np.arange(K), indexing='ij')
        a = first + i * (K + 1) + j
        idx.append(np.stack([a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2], -1).reshape(-1, 3))
    pos, uv, idx = np.concatenate(pos), np.concatenate(uv), np.concatenate(idx)
    a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
    if np.cross(b - a, c - a)[:, 1].mean() < 0:
        idx = idx[:, ::-1]
    mesh = {'pos': pos, 'nrm': np.tile([0.0, 1.0, 0.0], (len(pos), 1)), 'uv': uv, 'idx': idx}
    m, tr = g.mesh('Rim', mesh, mat, quantize=True)
    g.node('Rim', mesh=m, **tr)
    print('RIM tris', len(idx))
    g.save(os.path.join(OUT_M, 'rim.glb'))


# ---------- loose rocks ----------

ROCK_TRIS = [(300, 76), (260, 70), (220, 60), (28, None)]  # full and far version; the last one is the gravel


def rock_material():
    """Emits tone x occlusion: grey stone only. The dust on top is added by the game, which knows which way is up."""
    m = bpy.data.materials.new('rock_hi')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out, em, vc, ao, cr, mul = (N('ShaderNode' + t) for t in ('OutputMaterial', 'Emission', 'Attribute', 'AmbientOcclusion', 'MapRange', 'VectorMath'))
    vc.attribute_name = 'tone'
    ao.samples = 8
    ao.inputs['Distance'].default_value = 0.30
    cr.inputs['To Min'].default_value = 0.25
    mul.operation = 'SCALE'
    L(ao.outputs['AO'], cr.inputs['Value'])
    L(vc.outputs['Color'], mul.inputs[0])
    L(cr.outputs[0], mul.inputs['Scale'])
    L(mul.outputs[0], em.inputs['Color'])
    L(em.outputs[0], out.inputs['Surface'])
    return m


def rock_shape(d, rng, k):
    """A broken lunar rock from unit directions d: flat breaks with worn edges, a few secondary chips, impact pits."""
    nf = (15, 11, 18, 10)[k]
    pn = unit(rng.normal(size=(nf, 3)))
    ph = rng.uniform(0.52, 0.95, nf)
    c = d @ pn.T
    cut = np.where(c > 0.05, ph / np.maximum(c, 0.05), 9)
    KS = 95.0  # soft minimum: higher = crisper edges
    rad = -np.log(np.exp(-KS * np.minimum(cut, 3)).sum(1) + np.exp(-KS * 1.06)) / KS
    p = d * rad[:, None] * np.array([[1.0, 0.84, 0.72], [1.0, 0.74, 0.78], [1.0, 0.88, 0.60], [1.0, 0.85, 0.75]][k])
    q = p + 0.05 * np.stack([perlin3(p * 2 + 20 * i, 3) for i in range(3)], 1)
    h = 0.055 * perlin3(q * 1.7 + k * 9, 3) + 0.045 * perlin3(q * 3.7 + k * 5, 4)
    step = perlin3(q * 2.6 + k * 3, 5)
    h = h + 0.060 * smooth(-0.05, 0.05, step) + 0.040 * smooth(-0.04, 0.04, perlin3(q * 4.6 + k, 6))  # chipped layers
    h = h + 0.030 * smooth(-0.04, 0.04, perlin3(q * 9.3 + k, 7))
    cen = unit(rng.normal(size=(30, 3)))
    for i in range(len(cen)):
        o = p[np.argmax(d @ cen[i])]
        rp = 0.035 + 0.13 * rng.random() ** 2.4
        e = np.sqrt(((p - o) ** 2).sum(1)) / rp
        h = h - 0.38 * rp * np.clip(1 - e * e, 0, 1) + 0.07 * rp * np.exp(-((e - 1.1) / 0.25) ** 2)
    return p, h


def build_rocks():
    size = 512 if FAST else 1024
    his, sets = [], []
    mat_hi = rock_material()
    mat_lo = bpy.data.materials.new('rock_lo')
    mat_lo.use_nodes = True
    for k, counts in enumerate(ROCK_TRIS):
        rng = np.random.default_rng(300 + k)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5 if FAST else 7, radius=1, location=(0, 0, 0))
        o = bpy.context.object
        me = o.data
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', co)
        d = unit(co.reshape(-1, 3))
        p, lump = rock_shape(d, rng, k)
        fin = sum(perlin3(p * f + k, 6 + i) * a for i, (f, a) in enumerate(((7, 0.050), (15, 0.034), (31, 0.022), (64, 0.013))))
        p = p + d * (lump + fin)[:, None]
        p = p / np.abs(p).max() * 1.0
        me.vertices.foreach_set('co', p.ravel())
        me.update()
        me.shade_smooth()
        tone = 0.180 * (1 + 0.22 * perlin3(p * 2.4 + k, 11) + 0.14 * perlin3(p * 12, 12) + 4 * np.minimum(0, fin + 0.012))
        spots = smooth(0.32, 0.5, perlin3(p * 9 + 4, 14))  # pale crystals in the breccia
        tone = tone * (1 + 0.35 * spots)
        at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([tone[:, None] * np.array([1.0, 0.995, 0.985]), np.ones((len(p), 1))], 1).ravel().astype(np.float32))
        me.materials.append(mat_hi)
        lods = []
        src = o
        for t in counts:
            if not t:
                continue
            lo = src.copy()
            lo.data = src.data.copy()
            bpy.context.collection.objects.link(lo)
            lo.data.materials.clear()
            lo.data.materials.append(mat_lo)
            activate(lo)
            md = lo.modifiers.new('d', 'DECIMATE')
            md.ratio = t / len(lo.data.polygons)
            md.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier='d')
            if not lods:  # both versions share one unwrap: the far one is the near one, reduced
                bpy.ops.object.mode_set(mode='EDIT')
                bpy.ops.mesh.select_all(action='SELECT')
                bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0)
                bpy.ops.object.mode_set(mode='OBJECT')
            lo.data.set_sharp_from_angle(angle=np.radians(80))
            lo.location.x = o.location.x = k * 4
            lods.append(lo)
            break
        his.append(o)
        sets.append(lods)
    full = [s[0] for s in sets]
    for lo, w in zip(full, (1, 1, 1, 0.4)):
        uvl = lo.data.uv_layers.active.data
        a = np.empty(len(uvl) * 2, np.float32)
        uvl.foreach_get('uv', a)
        uvl.foreach_set('uv', a * w)
    activate(*full)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    cycles(12 if FAST else 48)
    ic, inn = new_image('rc', size), new_image('rn', size, True)
    for img, typ in ((ic, 'EMIT'), (inn, 'NORMAL')):
        for k in range(4):
            bake_target(full[k], img)
            activate(full[k], his[k])
            bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=0.16, max_ray_distance=0.40, use_clear=(k == 0), margin=6)
    g = Glb()
    tc = g.texture(jpeg444(filled(ic), 64), 'rock_color', True)
    tn = g.texture(jpeg444(filled(inn, True), 70), 'rock_normal', True)
    mat = g.material('Rock', pbrMetallicRoughness={'baseColorTexture': {'index': tc}, 'metallicFactor': 0, 'roughnessFactor': 1.0}, normalTexture={'index': tn})
    for k, lo in enumerate(full):
        lo.location.x = 0
        a = mesh_arrays(lo, tangents=False)
        m, _ = g.mesh('Rock_%d' % k, a, mat)
        g.node('Rock_%d' % k, mesh=m)
        print('ROCK', k, 'tris', a['idx'].size // 3)
        if ROCK_TRIS[k][1]:
            activate(lo)
            md = lo.modifiers.new('d', 'DECIMATE')
            md.ratio = ROCK_TRIS[k][1] / len(lo.data.polygons)
            md.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier='d')
            a = mesh_arrays(lo, tangents=False)
            m, _ = g.mesh('Rock_%d_far' % k, a, mat)
            g.node('Rock_%d_far' % k, mesh=m)
            print('ROCK', k, 'far tris', a['idx'].size // 3)
    g.save(os.path.join(OUT_M, 'rocks.glb'))


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
for d_ in (OUT_T, OUT_M):
    os.makedirs(d_, exist_ok=True)
if 'macro' in ONLY or 'rim' in ONLY:
    MACRO, GRID = world_data()
if 'macro' in ONLY:
    build_macro(MACRO)
if 'south' in ONLY:
    build_south()
if 'detail' in ONLY:
    build_detail()
if 'broken' in ONLY:
    build_broken()
if 'rim' in ONLY:
    build_rim(GRID)
if 'rocks' in ONLY:
    build_rocks()
