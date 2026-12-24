"""The land beyond the walkable plain, for game_ground.py: crater walls, talus and far ranges from 140 m to 640 m.

One height field on the square grid of tools/ground-data.ts (x east, z south, y up). Inside 140 m, and wherever
chapter 2's valley lies, it is exactly the game's heightAt. Elsewhere it replaces heightAt's round hills, which nobody
can reach (the comms disc ends at 128 m), by land with the same skyline: rock faces with broad buttresses, talus that
has come to rest under them (thermal erosion), terraces, and ranges further out. `caps` keeps everything beyond
heightAt's own hills below the Earth and the rising and setting sun, as seen from anywhere Bolt can stand.
"""
import numpy as np

from lib_ground import blur, fbm2, perlin2, smooth

HALF, STEP = 640.0, 1.25
R0, R1 = 140.0, 640.0  # inner and outer radius of the rim mesh
WALK = 128.0  # MOVE.commsRadius: Bolt never gets further from the rocket

# far massifs: azimuth (deg from north, clockwise), distance, radius along and across the line of sight, height, ruggedness
MASSIFS = [(318, 470, 75, 170, 58, 1.0), (296, 520, 80, 120, 47, 0.8), (342, 540, 60, 110, 45, 0.7), (57, 500, 70, 150, 56, 1.0), (38, 560, 60, 90, 44, 0.7),
           (128, 480, 80, 180, 62, 1.0), (152, 540, 70, 120, 55, 0.8), (218, 470, 80, 170, 60, 1.0), (240, 530, 70, 130, 52, 0.8), (195, 560, 60, 120, 58, 0.8)]


def grid():
    n = int(round(2 * HALF / STEP)) + 1
    a = np.arange(n) * STEP - HALF
    return np.meshgrid(a, a)  # X, Z; row = z


def around(az, table):
    """Periodic interpolation of a per-degree table."""
    return np.interp(np.mod(az, 360), np.arange(361), np.append(table, table[0]))


def circ(az, period, seed, octaves=3):
    """Noise round the compass without a seam: fbm on a circle whose circumference is `period` lattice cells."""
    a = np.radians(az)
    q = period / (2 * np.pi)
    return fbm2(q * np.cos(a) + 31.7, q * np.sin(a) + 11.3, octaves, seed)


def south(X, Z):
    """1 where chapter 2 is played: there the ground stays heightAt."""
    dx, dz = np.maximum(np.abs(X + 25) - 135, 0), np.maximum(np.maximum(98 - Z, Z - 335), 0)
    return 1 - smooth(0, 45, np.hypot(dx, dz))


def crest_tables(H0):
    """Per degree: distance and height of the skyline heightAt draws from the rocket."""
    r = np.arange(150, 221, 1.0)
    dist, top = np.zeros(360), np.zeros(360)
    n = H0.shape[0]
    for d in range(360):
        a = np.radians(d)
        i, j = np.clip(((r * np.sin(a) + HALF) / STEP).astype(int), 0, n - 1), np.clip(((-r * np.cos(a) + HALF) / STEP).astype(int), 0, n - 1)
        h = H0[j, i]
        k = np.argmax((h - 1.5) / r)
        dist[d], top[d] = r[k], h[k]
    ker = np.hanning(15)
    ker /= ker.sum()
    sm = lambda v: np.convolve(np.concatenate([v[-7:], v, v[:7]]), ker, 'valid')
    return sm(dist), sm(top)


def caps(X, Z, H0):
    """Height above which land would reach the Earth (az 15, bottom edge at 6.6 deg) or the low sun (az 90 and 270, 7 deg) seen from the walkable disc."""
    s = 8
    x, z = X[::s, ::s], Z[::s, ::s]
    cap = np.full(x.shape, 400.0)
    n = H0.shape[0]
    for px in np.arange(-WALK, WALK + 1, 16):
        for pz in np.arange(-WALK, WALK + 1, 16):
            if np.hypot(px, pz) > WALK + 4:
                continue
            eye = H0[int((pz + HALF) / STEP), int((px + HALF) / STEP)] + 1.6
            d = np.hypot(x - px, z - pz)
            az = np.degrees(np.arctan2(x - px, -(z - pz)))
            for c, half, el in ((15, 9, 5.7), (90, 8, 5.6), (-90, 8, 5.6)):
                off = np.abs((az - c + 180) % 360 - 180)
                lim = eye + d * np.tan(np.radians(el)) + 400 * smooth(half, half + 7, off)
                cap = np.minimum(cap, np.where(d > 60, lim, 400))
    from_n = np.arange(n) / s
    i = np.minimum(from_n.astype(int), x.shape[0] - 2)
    f = from_n - i
    c = cap[i] * (1 - f[:, None]) + cap[i + 1] * f[:, None]
    return c[:, i] * (1 - f) + c[:, i + 1] * f


def steepness(H):
    return np.hypot(*np.gradient(H, STEP))


def relax(H, hold, rounds, tan):
    """Thermal erosion: soil steeper than `tan` slides to its lower neighbours. hold 0..1: 1 = bedrock that never moves."""
    nb = [(0, 1, 1.0), (1, 0, 1.0), (1, 1, 2**0.5), (1, -1, 2**0.5)]
    for _ in range(rounds):
        D = np.zeros_like(H)
        for dj, di, w in nb:
            a = (slice(0, -dj or None), slice(max(0, -di), -di if di > 0 else None))
            b = (slice(dj, None), slice(max(0, di), di if di < 0 else None))
            diff = H[a] - H[b]
            ex = np.abs(diff) - tan * STEP * w
            mv = np.where(ex > 0, 0.11 * ex * np.sign(diff), 0) * (1 - np.where(diff > 0, hold[a], hold[b]))
            D[a] -= mv
            D[b] += mv
        H = H + D
    return H


def build(H0, quick=False):
    """Returns (height field, rock 0..1: bare rock face, crest distance per degree)."""
    X, Z = grid()
    r = np.hypot(X, Z)
    az = np.degrees(np.arctan2(X, -Z))
    arc = np.radians(az)
    dist, top = crest_tables(H0)
    keep = np.maximum(1 - smooth(142, 168, r), south(X, Z))
    ct = around(az, top)
    # the wall's line: never a circle; bays and headlands of 40-120 m
    bays = 13 * circ(az, 11, 201) + 7 * circ(az, 29, 203, 2)
    lip = np.clip(around(az, dist), 188, 208) + bays
    cliff = smooth(-0.20, 0.16, circ(az, 9, 207, 2) + 0.05)  # where the wall is rock, elsewhere a long slope
    # buttresses and gullies push the wall back and forth; noise in x, z so that they are not all radial
    but = fbm2(X / 52, Z / 52, 3, 211)
    gul = np.clip(1 - np.abs(perlin2(X / 31 + 1.1 * but, Z / 31, 213)) * 1.9, 0, 1) ** 1.5 * smooth(-0.35, 0.25, perlin2(X / 70, Z / 70, 214))
    s = lip - r + 17 * but - 9 * gul + 2.4 * fbm2(X / 13, Z / 13, 4, 215)
    plain = 1.2 + 3.4 * smooth(150, 200, r) + 2.6 * fbm2(X / 46, Z / 46, 4, 217) * smooth(145, 175, r)
    plain = plain + 4.5 * np.maximum(0, fbm2(X / 30 + 9, Z / 30, 3, 219)) ** 1.0 * smooth(150, 172, r)
    h = np.maximum(ct * (1 + 0.10 * circ(az, 40, 221, 3)), 4)
    # face: two benches of uneven height, 60-70 deg between them
    bench = 0.52 + 0.22 * circ(az, 17, 223, 2)
    wall1 = h - 2.3 * np.maximum(0, s)  # upper face
    ledge = h * bench - 0.35 * np.maximum(0, s - h * (1 - bench) / 2.3)
    wall2 = h * bench - 1.9 * np.maximum(0, s - h * (1 - bench) / 2.3 - 3.5)
    face = np.maximum(wall1, np.minimum(ledge, wall2))
    slope = h * (1 - smooth(-4, 46, s)) * 0.97
    body = face * cliff + slope * (1 - cliff)
    # behind the lip the plateau falls away, so that the crest is a crest
    back = np.maximum(0, -s)
    body = body - np.where(s < 0, 0.10 * back + 0.0011 * back**2, 0) + (s < 0) * 1.6 * fbm2(X / 22, Z / 22, 3, 225) * smooth(0, 10, back)
    far = 3 + 5 * fbm2(X / 90, Z / 90, 4, 227)
    ridged = fbm2(X / 85, Z / 85, 5, 229, 0.42, ridged=True)
    crag = fbm2(X / 24, Z / 24, 4, 231, ridged=True)
    for a, d, along, across, hh, rug in MASSIFS:
        ux, uz = np.sin(np.radians(a)), -np.cos(np.radians(a))
        u, v = X * ux + Z * uz - d, X * uz - Z * ux
        v = v + 30 * but
        g = np.exp(-(np.abs(u / along) ** 2.2 + np.abs(v / across) ** 2.4))
        far = np.maximum(far, hh * g * (0.86 + rug * (0.20 * ridged + 0.05 * crag)))
    # the old crater's outer wall closes the gaps: a long level rim far away, in all directions
    ring = 540 + 26 * circ(az, 7, 233)
    t = ring - r + 16 * but
    outer = (24 + 7 * circ(az, 13, 235, 3)) * (1 - 0.9 * smooth(0, 44, t)) - 0.05 * np.maximum(0, -t)
    far = np.maximum(far, outer)
    T = np.maximum(plain, body)
    T = np.where(s < 0, np.maximum(body, far), np.maximum(T, 0))
    cap = caps(X, Z, H0)
    T = np.where(r > 222, np.minimum(T, cap - 6 * np.exp(-np.maximum(cap - T, 0) / 6) * (T > cap - 30)), T)
    H = H0 * keep + T * (1 - keep)
    # rock holds on the faces; everything below comes to rest at about 33 deg
    hold = np.clip(np.maximum(smooth(0.9, 1.6, steepness(H)) * 0.965, keep), 0, 1)
    H = relax(H, hold, 40 if quick else 260, 0.64)
    # chapter 2's far slopes are data for its own mesh later; out here they only need to read as worn land
    sth = south(X, Z) * smooth(142, 160, r)
    soft = relax(blur(H0.astype(np.float32), 2).astype(float), np.zeros_like(H), 20 if quick else 60, 0.9)
    # ... and its evenly fluted cliffs as broken walls: the flutes go, bays and spurs of uneven size, level beds and a
    # slope of debris at the foot come in
    wide = blur(blur(H0.astype(np.float32), 5), 4).astype(float)
    st = smooth(0.35, 0.85, blur(steepness(wide).astype(np.float32), 2).astype(float))
    soft = soft * (1 - st) + wide * st
    push = 5.5 * fbm2(X / 47, Z / 47, 3, 237) + 3.2 * np.abs(perlin2(X / 19, Z / 19 + 0.6 * but, 239)) + 1.6 * fbm2(X / 8, Z / 8, 3, 241)
    bed = 6.5
    q = soft / bed + 0.7 * fbm2(X / 60, Z / 60, 2, 243)
    f = q - np.floor(q)
    step = (smooth(0.30, 0.85, f) - f) * bed * 0.75
    soft = soft + st * (push + step)
    soft = relax(soft, st * 0.90, 20 if quick else 70, 0.72)
    H = np.where(keep > 0.999, H0, H) * (1 - sth) + soft * sth
    rock = smooth(0.72, 1.15, steepness(H)) * smooth(142, 160, r)
    return H, rock, around(np.arange(360) * 1.0, np.clip(dist, 188, 208)), keep


def sample(a, x, z):
    """Bilinear lookup of a grid array at world points."""
    n = a.shape[0]
    fx, fz = np.clip((x + HALF) / STEP, 0, n - 1.001), np.clip((z + HALF) / STEP, 0, n - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v
