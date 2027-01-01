"""The lettering on the hull, for game_rocket.py: the factory's big numeral 7 (row SEVEN), and the ship's name (row NAME), which
stands in one place only, on her tail: the factory's stencil OUTWARD-7, its OUT struck out with one line of a brush, and HOME brushed
over it by Yui (15): upright capitals between two pencil lines, slow and careful, every letter a little her own.

sheet() returns an image of ROWS equal rows. Channels: R = stencil still sound, G = the old stencil under her brush (worn by 22
years), B = wet paint laid on (opacity, with bristle streaks), A is not used. Her pencil lines are a faint part of G.
Row coordinates: x 0..1 along the text, y 0..1 across it, both in the units of BOX.
"""
import math
import numpy as np

# one row in units of the stencil's cap height: x from the H to the 7, y from below the letters to above HOME
CH = 0.6813                       # width of one stencil letter with its gap (as on the first ship: 10 letters on 2.18 m, 0.32 m high)
SEAM = 0.30                       # a gap in the text for the seam between two rows of plates (place 1 and 2)
X_WARD = 4 * 0.705 + SEAM         # where the W begins
LEN = X_WARD + 6 * CH             # end of the 7
Y0, Y1 = -0.16, 1.98
X0, X1 = -0.10, LEN + 0.10
BOX = (X0, X1, Y0, Y1)
ROWS = 2
SEVEN, NAME = 0, 1
SEVEN_H, SEVEN_W = 1.80, 0.90     # the numeral in its row: tall and narrow, its foot at y = 0, its left side at x = 0


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Noise:
    """Value noise in one and two dimensions, repeatable."""

    def __init__(self, seed):
        self.t = np.random.RandomState(seed).rand(4096).astype('f')

    def __call__(self, x, y=0.0):
        x, y = np.asarray(x, 'f') + 500.0, np.asarray(y, 'f') + 500.0
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        f, g = x - i, y - j
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
        h = lambda a, b: self.t[(a * 73 + b * 1949 + (a * b) % 31) & 4095]
        return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g


def curve(pts, step=0.012):
    """Catmull-Rom through the points, evenly spaced."""
    P = np.array(pts, 'f')
    if len(P) > 2:
        P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
        out = []
        for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
            for t in np.arange(0, 1, 1 / 16):
                out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        P = np.array(out + [P[-2]])
    L = np.r_[0, np.cumsum(np.hypot(*(P[1:] - P[:-1]).T))]
    s = np.linspace(0, L[-1], max(3, int(L[-1] / step)))
    return np.c_[np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])], s


def stroke(img, pts, w, rng, sx, sy, dry=0.35, load=1.0):
    """One pull of a flat bristle brush along the points; w: its width. dry: how far the paint runs out towards the end."""
    H, W = img.shape
    P, s = curve(pts)
    nz, nz2 = Noise(rng.randrange(1 << 30)), Noise(rng.randrange(1 << 30))
    # the hand: a slow drift of a few millimetres, no tremor
    t = np.gradient(P, axis=0)
    n = np.c_[-t[:, 1], t[:, 0]] / np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    P = P + n * ((nz(s * 3.1, 7.3) - 0.5) * 0.030)[:, None]
    ww = w * (0.94 + 0.14 * nz(s * 4.0, 1.7)) * (0.88 + 0.12 * ss(0, 0.10, s))
    x0, x1 = P[:, 0].min() - w, P[:, 0].max() + w
    y0, y1 = P[:, 1].min() - w, P[:, 1].max() + w
    c0, c1 = max(0, int((x0 - X0) * sx)), min(W, int((x1 - X0) * sx) + 1)
    r0, r1 = max(0, int((y0 - Y0) * sy)), min(H, int((y1 - Y0) * sy) + 1)
    X = X0 + (np.arange(c0, c1) + 0.5) / sx
    Y = Y0 + (np.arange(r0, r1) + 0.5) / sy
    X, Y = np.meshgrid(X.astype('f'), Y.astype('f'))
    best, at = np.full(X.shape, 9e9, 'f'), np.zeros(X.shape, int)
    for i in range(0, len(P)):
        d = (X - P[i, 0]) ** 2 + (Y - P[i, 1]) ** 2
        m = d < best
        best[m], at[m] = d[m], i
    p, nn = P[at], n[at]
    u = ((X - p[..., 0]) * nn[..., 0] + (Y - p[..., 1]) * nn[..., 1]) / (ww[at] / 2)      # -1..1 across
    tt = t[at] / np.maximum(np.hypot(*t.T), 1e-6)[at][..., None]
    along = (X - p[..., 0]) * tt[..., 0] + (Y - p[..., 1]) * tt[..., 1]                    # beyond the ends only
    S, L = s[at] + along, s[-1]
    r = np.abs(u)
    side = 1 - ss(0.90, 1.02, r + 0.10 * (nz2(S * 17, np.sign(u) * 5) - 0.5) + 0.03 * (nz2(S * 70, np.sign(u) * 9) - 0.5))
    a0 = -w * (0.10 + 0.08 * nz(u * 3.0, 3.3)) + 0.05 * w * r ** 3                         # the ends: bristles, slightly rounded
    a1 = L + w * (0.05 + 0.15 * nz(u * 5.0, 9.1)) - 0.12 * w * r ** 3
    ends = ss(a0 - 0.012, a0 + 0.012, S) * (1 - ss(a1 - 0.020, a1 + 0.020, S))
    br = 0.6 * nz(u * 7.0 + 0.5 * nz2(S * 1.2), S * 0.7) + 0.4 * nz2(u * 19.0, S * 1.6)     # bristle tracks
    run = ss(0.30, 1.0, S / L) * dry
    cov = ss(0.02, 0.20, br + 0.62 - 1.05 * run - 0.10 * r ** 4)
    body = (0.80 + 0.20 * ss(0.15, 0.75, br)) * load
    a = side * ends * cov * np.minimum(body, 1.0)
    v = img[r0:r1, c0:c1]
    v[...] = np.maximum(v, a) + 0.10 * np.minimum(v, a) * (1 - np.maximum(v, a))
    return P


def letters(rng, x, y, w, h):
    """Strokes of H, O, M, E in the order a careful hand paints them; every letter fills its cell between the pencil lines."""
    j = lambda k: rng.uniform(-k, k)
    out = []
    # H
    a, b = x[0] + j(.012), x[0] + w[0] + j(.012)
    out += [[(a + .015, y + h + j(.02)), (a + j(.01), y + j(.015))], [(b + .012, y + h + j(.02)), (b - .005 + j(.01), y + j(.015))],
            [(a - .02, y + h * (.50 + j(.02))), (b + .02, y + h * (.535 + j(.02)))]]
    # O: left half, then right half
    cx, cy, rx, ry = x[1] + w[1] / 2, y + h / 2, w[1] / 2 + .012, h / 2 + .005
    arc = lambda a0, a1: [(cx + rx * abs(math.cos(math.radians(t))) ** .86 * math.copysign(1, math.cos(math.radians(t))), cy + ry * abs(math.sin(math.radians(t))) ** .9 * math.copysign(1, math.sin(math.radians(t)))) for t in np.linspace(a0, a1, 8)]
    out += [arc(78, 268), arc(98, -88)]
    # M
    a, b, m = x[2] + j(.01), x[2] + w[2] + j(.01), x[2] + w[2] / 2 + j(.012)
    lo = y + h * (.22 + j(.03))
    out += [[(a + .03, y + h + j(.012)), (a - .012, y + j(.02))], [(a + .045, y + h - .02), (m, lo)], [(b - .045, y + h - .015), (m + .01, lo + .01)], [(b - .03, y + h + j(.012)), (b + .016, y + j(.02))]]
    # E, after a pause: the brush was filled again, and it stands a little prouder than the rest
    a, b = x[3] + j(.008), x[3] + w[3]
    k = h * 1.035
    out += [[(a + .012, y + k), (a, y - .006)], [(a - .01, y + k - .018), (b + .01, y + k + .012)], [(a, y + k * .535), (b - .055, y + k * .55)], [(a - .012, y + .018), (b + .035, y + .035)]]
    return out


def sheet(bpy, text_mask, bold, W=2048, H=512, seed=15):
    import random
    out = np.zeros((ROWS * H, W, 4), 'f')
    sx, sy = W / (X1 - X0), H / (Y1 - Y0)

    def stencil(txt, x, n):
        """Letters as on the first ship, at x, n letters wide."""
        w, h = round(n * CH * sx), round(sy)
        im = bold(text_mask(txt, w, h), w, h, max(1, round(0.0255 * h)))
        a = np.empty(w * h * 4, 'f')
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        full = np.zeros((H, W), 'f')
        i, k = round((x - X0) * sx), round((0 - Y0) * sy)
        full[k:k + h, i:i + w] = a.reshape(h, w, 4)[..., 0]
        return full
    ward = stencil('WARD-7', X_WARD, 5.86)
    old = stencil('OUT', X_WARD - SEAM * 0.72 - 3 * 0.70, 3.0)
    w, h = round(SEVEN_W * sx), round(SEVEN_H * sy)
    im = bold(text_mask('7', w, h), w, h, round(0.012 * h))
    a = np.empty(w * h * 4, 'f')
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    a = a.reshape(h, w, 4)[..., 0]
    a[int(h * 0.48):int(h * 0.515)] = 0        # the bridge of a stencil this big
    i, k = round(-X0 * sx), round(-Y0 * sy)
    out[SEVEN * H + k:SEVEN * H + k + h, i:i + w, 0] = a
    yy, xx = np.mgrid[0:H, 0:W].astype('f')
    xx, yy = X0 + (xx + .5) / sx, Y0 + (yy + .5) / sy
    rng = random.Random(seed * 101 + 3)        # the hand that painted it: the same dice as ever
    nz = Noise(903)
    B = np.zeros((H, W), 'f')
    # one line through OUT, from its left foot up to the top of the T, clear of the feet of HOME; the brush runs dry
    xo = X_WARD - SEAM * 0.72 - 3 * 0.70
    stroke(B, [(xo + dx, y + rng.uniform(-.02, .02)) for dx, y in STRIKE], 0.112, rng, sx, sy, dry=0.70)
    x = [0.10, 0.80, 1.52, 2.34]
    pulls = letters(rng, x, HOME_Y, [0.40, 0.43, 0.52, 0.40], HOME_H)
    for q in pulls:                            # a full brush, and only its very last pull runs out
        stroke(B, q, 0.165, rng, sx, sy, dry=0.40 if q is pulls[-1] else 0.25)
    pencil = np.zeros((H, W), 'f')
    for y, a in ((HOME_Y - 0.075, -0.004), (HOME_Y + HOME_H + 0.085, 0.003)):
        d = np.abs(yy - y - a * xx)
        pencil = np.maximum(pencil, (1 - ss(0.004, 0.012, d)) * ss(-0.04, 0.0, xx) * (1 - ss(X_WARD - 0.32, X_WARD - 0.24, xx + 0.1 * nz(yy * 3))) * (0.25 + 0.5 * nz(xx * 9, y * 7)))
    o = out[NAME * H:(NAME + 1) * H]
    o[..., 0], o[..., 1], o[..., 2] = ward, np.maximum(old, 0.8 * pencil), B
    out[..., 3] = 1
    im = bpy.data.images.new('name', W, ROWS * H, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(out.ravel())
    im.update()
    im.pack()
    return im


HOME_Y, HOME_H = 0.80, 1.00        # her letters' feet and height, in stencil heights
STRIKE = ((-0.20, 0.20), (0.90, 0.42), (2.22, 0.62))     # her line through OUT: distance from the O's left side, height
