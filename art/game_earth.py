#!/usr/bin/env python3
"""Builds the game's Earth: src/assets/textures/earth.jpg (land and sea) and earth_clouds.jpg (cloud cover, grey).

Input : NASA "Blue Marble" land map (public domain, see docs/art/CREDITS.md), 1920x960 equirectangular.
Output: two full equirectangular maps, longitude -180..180 from left to right. The clouds are procedural and seeded;
        they are a separate map because they drift over the ground in the game. No sunlight is baked.
Usage : python3 art/game_earth.py <land_shallow_topo.jpg>      (needs numpy + Pillow)
The cloud and colour recipe is the pilot's (art/earth.py), carried round the whole globe.
"""
import os, sys
import numpy as np
from PIL import Image

W, H = 1536, 768
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'textures')
rng = np.random.default_rng(71)

land = np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((W, H), Image.Resampling.LANCZOS), np.float32) / 255
lon = np.radians(-180 + (np.arange(W) + .5) / W * 360)[None, :]
lat = np.radians(90 - (np.arange(H) + .5) / H * 180)[:, None]
P = np.stack([np.cos(lat) * np.cos(lon), np.broadcast_to(np.sin(lat), (H, W)), np.cos(lat) * np.sin(lon)], -1)

perm = rng.random((64, 64, 64), np.float32)
def noise(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = np.where(dx, f[..., 0], 1 - f[..., 0]) * np.where(dy, f[..., 1], 1 - f[..., 1]) * np.where(dz, f[..., 2], 1 - f[..., 2])
                r = r + w * perm[(i[..., 0] + dx) & 63, (i[..., 1] + dy) & 63, (i[..., 2] + dz) & 63]
    return r
def fbm(p, o=6, g=.53):
    a, s, n = 1., 0., 0.
    for k in range(o):
        s = s + a * noise(p * 2.03 ** k + 7.3 * k); n += a; a *= g
    return s / n

# Three small low-pressure swirls; everything else is broken, wispy cloud from noise warped by noise, drawn out along latitude.
q = P.copy()
for clat, clon, rad, turn in [(-46, 112, .15, 1.8), (43, -38, .16, -1.9), (-40, -120, .17, 1.7)]:
    a, b = np.radians(clat), np.radians(clon)
    c = np.array([np.cos(a) * np.cos(b), np.sin(a), np.cos(a) * np.sin(b)])
    d = np.arccos(np.clip(P @ c, -1, 1)); ang = (-turn * np.exp(-(d / rad) ** 2))[..., None]
    q = q * np.cos(ang) + np.cross(np.broadcast_to(c, q.shape), q) * np.sin(ang) + c * (q @ c)[..., None] * (1 - np.cos(ang))
STRETCH = np.array([1, 2.6, 1])
w1 = np.stack([fbm(q * STRETCH * 1.7 + k * 11., 4) for k in range(3)], -1) - .5
w2 = np.stack([fbm((q * STRETCH * 4.2 + w1 * 3.) + 31 + k * 7., 4) for k in range(3)], -1) - .5
base = fbm(q * STRETCH * 2.3 + w1 * 2.4 + w2 * 1.1 + 20, 7, .58)
wisp = fbm(q * STRETCH * 9. + w1 * 5. + w2 * 4. + 3, 5, .62)
deg = np.degrees(lat)
belt = .05 * np.exp(-((deg - 5) / 9) ** 2) + .07 * np.exp(-((deg + 47) / 14) ** 2) - .10 * np.exp(-((deg - 54) / 17) ** 2) - .06 * np.exp(-((deg + 24) / 9) ** 2) - .05 * np.exp(-((deg - 27) / 9) ** 2)
# Long curved bands, as fronts draw them over the Indian and Southern Oceans; thin streaks over northern Asia.
slope = P * np.array([1, 5.5, 1]) + np.stack([0 * P[..., 0], 1.6 * np.sin(2 * (lon + .4)) * np.ones((H, 1)), 0 * P[..., 0]], -1)
front = fbm(slope * 1.9 + w1 * 2.2 + w2 * .8 + 77, 6, .55) - .5
south = np.exp(-((deg + 36) / 20) ** 2)
north = np.exp(-((deg - 55) / 17) ** 2)
field = base + .55 * (wisp - .5) + belt + front * (.95 * south + .7 * north)
seen = np.abs(deg[:, 0]) < 65
cut = np.quantile(field[seen], .53)  # 47 % of the visible latitudes carry some cloud
c = np.clip((field - cut) / .21, 0, 1) ** 1.2
c = np.clip(c * (.45 + .95 * fbm(q * STRETCH * 5 + w2 * 3 + 50, 5)), 0, .95).astype(np.float32)
# Deep blue ocean (about sRGB 12, 45, 110), a little lighter over the shallows; land pulled from vivid green to olive and tan.
def blur(a, px):
    k = np.exp(-.5 * (np.arange(-int(3 * px) - 1, int(3 * px) + 2) / px) ** 2); k /= k.sum()
    for axis in (0, 1):
        a = sum(w * np.roll(a, i - len(k) // 2, axis) for i, w in enumerate(k))
    return a.astype(np.float32)
sea = np.clip((land[..., 2] - np.maximum(land[..., 0], land[..., 1])) * 9, 0, 1)[..., None]
# The source mixes land and sea into a dark line along every coast: give shore pixels the colour of the land behind them.
inland = (blur(sea, 1.2) < .04).astype(np.float32)
shore = np.clip(1.6 * blur(1 - inland, 1.), 0, 1)
near = blur(land * inland, 3.) / np.maximum(blur(inland, 3.), 1e-3)
land = np.where(blur(inland, 3.) > .02, land * (1 - shore * (1 - sea)) + near * shore * (1 - sea), land)
sea = blur(sea, .7)
grey = land.mean(-1, keepdims=True)
dry = (grey + (land - grey) * .5) * np.array([1.24, 1.07, .90])
col = dry * (1 - sea) + sea * (np.array([.047, .176, .43]) + (land - np.array([.02, .05, .14])) * .5)
ice = np.clip((-deg - 60) / 6, 0, 1)[..., None]  # the source shows the Antarctic ice sheet in sandy tones
col = col * (1 - ice) + ice * (.55 + .4 * col.mean(-1, keepdims=True)) * np.array([.95, .98, 1.])
Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'earth.jpg'), quality=72, optimize=True, progressive=False)
clouds = Image.fromarray((c * 255).astype(np.uint8)).resize((1024, 512), Image.Resampling.LANCZOS)
clouds.save(os.path.join(OUT, 'earth_clouds.jpg'), quality=66, optimize=True, progressive=False)
for f in ('earth.jpg', 'earth_clouds.jpg'):
    print(f, os.path.getsize(os.path.join(OUT, f)))
