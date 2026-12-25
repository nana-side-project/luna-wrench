"""The cabin of HOMEWARD-7, the set of the short movies -> src/assets/models/cabin.glb

Design space: metres, Z up, front -Y (+Z in glTF), azimuths from the front towards +X, as in game_rocket.py. The origin is the
centre of the cabin's FLOOR, which lies at z = 5.3 of the ship's own frame (rocket.inner): place the root at (0, 5.3, 0) there.
The room is seen from inside only: walls have no outer side, so a camera may stand outside them and look through.
Yui's repairs (tape, cloth, a jam jar for a lamp, painted rays round the porthole) are listed in the section "care".
Args: res=2048 spp=12 (texture bake), maps=dir (use the maps an earlier run left in its tmp), geo=1 (no bake, no .glb), out=dir, tmp=dir.
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
if not os.path.exists(os.path.join(sys.path[0], 'lib_game.py')):   # trial copy outside the repo
    sys.path.insert(1, os.environ.get('LUNA_BLENDER', '/home/user/luna-wrench/art/blender'))
from lib_game import *
import lib_hard as LH
from mathutils import noise as mnoise

A = args()
RES, SPP = int(A.get('res', 2048)), int(A.get('spp', 12))
TMP = A.get('tmp') or tempfile.mkdtemp()
os.makedirs(TMP, exist_ok=True)
reset()

# ------------------------------------------------------------------ kinds of surface that only the cabin has
(CREAM, PAD, MUSTARD, RUG, PLATE, SILVER, PAPER, CARD, TAPE, WEB, WOOD, FLOOR, SCUFF, SEED, GRILLE, NAVY, T_RENGE, T_MAME, T_MUGI, T_TAG, T_TAG7, SAGE) = range(40, 62)
CABIN_KINDS = '''
  else if (kind == 40) { base = color(0.60, 0.525, 0.39); rough = 0.50; paint = 1; under = color(0.20, 0.185, 0.165); }
  else if (kind == 61) { base = color(0.200, 0.225, 0.145); rough = 0.52; paint = 1; under = color(0.22, 0.20, 0.18); }
  else if (kind == 41) { base = color(0.135, 0.155, 0.105); rough = 0.88; wear = 0.10;                       // tufted cushions
    float ch = fabs(sin(lu * 3.14159 / 0.105)); ht += 0.013 * pow(ch, 0.45); base *= 0.55 + 0.45 * ss(0.05, 0.40, ch);
    ht += 0.0004 * sin(lu * 900) * sin(lv * 900); }
  else if (kind == 42 || kind == 55) { base = kind == 42 ? color(0.46, 0.235, 0.045) : color(0.040, 0.055, 0.105); rough = 0.92; wear = 0.1;   // cloth, hand stitched
    ht += 0.0005 * sin(lu * 700) * sin(lv * 700);
    float e = min(min(lu, w - lu), min(lv, h - lv)), along = (min(lu, w - lu) < min(lv, h - lv)) ? lv : lu;
    float st = (1 - ss(0.0016, 0.0028, fabs(e - 0.012))) * ss(0.35, 0.45, fabs(along / 0.022 - floor(along / 0.022) - 0.5) * 2) * (w < 5);
    base = mix(base, color(0.62, 0.55, 0.42), st); ht += 0.002 * st; }
  else if (kind == 43) { float r = hypot(p[0], p[1]), k = r / 0.047, i = floor(k), f = k - i, a = atan2(p[1], p[0]);  // a rag rug, one braid per ring
    color c[7] = {color(0.30, 0.085, 0.030), color(0.50, 0.40, 0.26), color(0.40, 0.21, 0.05), color(0.055, 0.065, 0.10), color(0.48, 0.38, 0.25), color(0.34, 0.12, 0.04), color(0.15, 0.16, 0.105)};
    float br = a * r / 0.036 + 0.5 * fabs(f - 0.5) * 2; base = c[(int)mod(i * 3 + 1, 7)] * (0.75 + 0.5 * cellnoise(floor(br) + i * 71)); rough = 0.95; wear = 0;
    float g = sin(3.14159 * f), q = fabs(sin(3.14159 * br)); ht += 0.007 * pow(g, 0.6) + 0.004 * pow(q, 0.5) * g; base *= 0.42 + 0.58 * ss(0.0, 0.6, g) * (0.55 + 0.45 * q); }
  else if (kind == 44) { base = color(0.045, 0.040, 0.036); rough = 0.45; wear = 0.3; base = mix(base, color(0.80, 0.66, 0.42), Txt); ht += 0.0008 * Txt; }
  else if (kind == 45) { base = color(0.80, 0.815, 0.82) * (1 + 0.10 * noise("perlin", point(lu * 3, lv * 160, rnd * 9))); metal = 0.68; rough = 0.31; wear = 0.4; }
  else if (kind == 46 || (kind >= 56 && kind <= 58)) { base = color(0.47, 0.325, 0.18) * (1 + 0.25 * noise("perlin", pr * 60)); rough = 0.93; wear = 0; ht += 0.006 * fabs(noise("perlin", p * 24)) + 0.003 * noise("perlin", p * 55); base = mix(base, color(0.045, 0.030, 0.025), Txt * 0.95); }
  else if (kind == 47 || kind == 59 || kind == 60) { base = color(0.64, 0.53, 0.35); rough = 0.9; wear = 0.1; base = mix(base, color(0.035, 0.028, 0.030), Txt * 0.95); }
  else if (kind == 48) { base = color(0.60, 0.50, 0.33); rough = 0.8; wear = 0.1; ht += 0.0006 * sin(lu * 800) + 0.0006 * sin(lv * 800); }
  else if (kind == 49) { float x = lv / max(h, 0.001); base = color(0.47, 0.115, 0.018) * (0.86 + 0.14 * sin(lu * 520)); rough = 0.8; wear = 0.15; base = mix(base, color(0.60, 0.49, 0.32), 1 - ss(0.065, 0.095, fabs(fabs(x - 0.5) - 0.27))); }
  else if (kind == 50) { float gr = noise("perlin", point(lu * 2.2, lv * 60 + 3 * noise("perlin", point(lu * 2, lv * 4, rnd * 9)), rnd * 30)); base = color(0.27, 0.135, 0.055) * (1 + 0.45 * gr); rough = 0.62; wear = 0.6; ht += 0.0008 * gr; }
  else if (kind == 51) { base = color(0.115, 0.105, 0.092); metal = 0.35; rough = 0.55; paint = 0.7; under = color(0.34, 0.31, 0.27);
    float gu = lu / 0.10, gv = lv / 0.10; float dt = hypot(gu - floor(gu) - 0.5, gv - floor(gv) - 0.5); ht += 0.003 * (1 - ss(0.16, 0.22, dt)); }
  else if (kind == 52) { base = color(0.58, 0.185, 0.026) * (0.85 + 0.3 * noise("perlin", point(lu * 60, lv * 500, 1))); rough = 0.6; wear = 0; }
  else if (kind == 53) { base = color(0.33, 0.165, 0.055) * (0.6 + 0.8 * rnd); rough = 0.5; wear = 0; }
  else if (kind == 54) { base = color(0.13, 0.085, 0.045); rough = 0.9; wear = 0; ht += 0.0016 * sin(lu * 480) * sin(lv * 480); base *= 0.75 + 0.35 * sin(lu * 480) * sin(lv * 480); }
'''
# hand-painted rays round the porthole, so that it is a small sun: cream-yellow brush strokes on the cream wall
RAYS = '''
  if (kind == 40 && p[1] < -1.2 && fabs(p[0]) < 0.75) {
    float x = p[0], z = p[2] - 1.7, r = hypot(x, z), a = atan2(x, z) / 6.28318 * 14 + 0.12 * noise("perlin", r * 7);
    float i = floor(a + 0.5), f = (a - i) / 14 * 6.28318 * r, q = cellnoise(i + 40.5), lng = 0.530 + 0.028 * mod(i + 32, 2) + 0.012 * q;
    float wd = 0.024 * (1 - 0.5 * ss(0.44, lng, r)) + 0.004 * noise("perlin", point(x * 40, z * 40, 3));
    float on = (1 - ss(wd - 0.003, wd, fabs(f))) * ss(0.440, 0.446, r) * (1 - ss(lng - 0.006, lng, r + 0.012 * noise("perlin", point(x * 60, z * 60, 1))));
    float dry = ss(-0.45, -0.25, noise("perlin", point(f * 260, r * 9, i * 7)) + 0.35 * (1 - ss(0.44, lng, r)));
    base = mix(base, color(0.66, 0.235, 0.022), on * (0.75 + 0.25 * dry)); ht += 0.0006 * on * dry;
  }
'''
game_paint(ground=-60.0, core=(-2, -1))
patch('int fresh = kind >= 30;', 'int fresh = kind >= 30 && kind < 40;')
patch('  color clean0 = base;', CABIN_KINDS.lstrip().replace('else if', 'if', 1) + RAYS + '  color clean0 = base;')
patch('  } else if (kind != 10 && kind != 11 && kind != 6) {', '  } else if (kind != 10 && kind != 11 && kind != 6 && !(kind == 46 || (kind >= 56 && kind <= 60)) && kind != 43) {')
patch('int clean = Deep > 0 && (kind == 0 || kind == 1);', 'int clean = Deep > 0 && (kind == 0 || kind == 1 || kind == 40 || kind == 61);')
patch('  float cav = 1 - AOS;', '  float ind = (kind == 40 || kind == 1 || kind == 61) ? 0.25 : 1;   // no rain and no exhaust in here\n  float cav = 1 - AOS;')
patch('stm * (Deep > 0 ? 0.42 : 0.62)', 'stm * ind * (Deep > 0 ? 0.42 : 0.62)')
patch('s2m * (clean ? 0.55 : 0.40)', 's2m * ind * (clean ? 0.55 : 0.40)')
patch('    chip *= min(1, wear);', '    chip *= min(1, wear) * (kind == 40 || kind == 61 ? ss(0.10, 0.45, edge + 0.6 * (1 - ss(0.0, 0.05, dr))) : 1);')   # indoors, chips sit on edges only
patch('rivGrime * 0.75', 'rivGrime * 0.75 * ind')
patch('under * 0.75, lg * 0.75', 'under * 0.75, lg * 0.75 * ind')
patch('base = mix(base, base * 1.12 + 0.045, ss(0.05, 0.25, -pa) * 0.6);', 'base = mix(base, base * 1.12 + 0.045, ss(0.05, 0.25, -pa) * 0.6 * ind);')
patch('clamp(cav * 1.5 + nM * 0.5, 0, 1);', 'clamp(cav * 1.5 + nM * 0.5 * ind, 0, 1);')
patch('float ox = ss(0.05, 0.30, nM + 0.5 * nL + cav * 0.35);', 'float ox = ss(0.05, 0.30, nM + 0.5 * nL + cav * 0.35) * (kind == 45 ? 0.25 : 1);')
patch('(kind == 0 ? 0.09 : 0.05)', '(kind == 1 ? 0.05 : 0.13)')     # indoors, paint lasts
patch('color(0.27, 0.245, 0.215), du)', 'color(0.27, 0.245, 0.215), du * 0.45)')   # house dust, not regolith
patch('  float aoa = mix(1, AOL, 0.35);', '''  if (kind == 40 && h < 5) {   // hand height: greasy and rubbed; corners stay darker
    float hh = exp(-pow((p[2] - 1.15) / 0.28, 2)); base = mix(base, base * color(0.80, 0.70, 0.56), 0.35 * hh * ss(-0.15, 0.2, nL + nM)); }
  float aoa = mix(1, AOL, 0.35);''')


# ------------------------------------------------------------------ the room
def ship_rad(z):
    """rad() of game_rocket.py: the hull's radius at height z of the ship."""
    u = min(1.0, max(0.0, (z - 4.6) / 7.0))
    return 1.86 * (1 - u ** 1.5) ** 0.75


FLOOR_Z = 5.3
CEIL = 3.45


def rw(z):
    """Inner wall: 1.6 m up to chest height, then 12 cm inside the hull."""
    return min(1.6, ship_rad(FLOOR_Z + z) - 0.12)


COL_AZ = 25                        # Mira's face looks this way
PORT = (0, 1.70)                   # porthole: azimuth, height of the centre (z 7.0 of the ship)
PORT_R = 0.335
DOOR_AZ, DOOR_Z, DOOR_W, DOOR_H = 44, 0.75, 1.20, 1.30
BOX_AZ, BOX_R, BOX_Z = 84, 1.255, 0.50   # the seed box: centre of its underside
BERTH_AZ, BOLT_R = 145, 0.76       # where Bolt stands strapped in: his origin
LAMP_Z = 3.14                      # behind the twelve small windows (z 8.44 of the ship)
RAIL_R, RAIL_Z = 0.98, 2.08
GRIPS = (110, 77, 44)
SCREEN_AZ, SCREEN_Z = 101, 1.72


def I(az, r, z):
    """Frame on the wall for things that face into the room: +X to the right as seen from inside, -Y into the room."""
    return T(*pol(az, r, z)) @ R('Z', az + 180)


AX = R('X', 90)      # turns a lathe so that its axis points at the viewer (-Y)


def rrect(w, h, rho, n=4):
    """Rounded rectangle, counter-clockwise as seen by the viewer, starting at the right end of the lower edge."""
    out = []
    for cx, cz, a0 in ((w / 2 - rho, -h / 2 + rho, -90), (w / 2 - rho, h / 2 - rho, 0), (-w / 2 + rho, h / 2 - rho, 90), (-w / 2 + rho, -h / 2 + rho, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            out.append((cx + rho * math.cos(a), cz + rho * math.sin(a)))
    return out


def dense(loop, step):
    out = []
    for i, p in enumerate(loop):
        q = loop[(i + 1) % len(loop)]
        n = max(1, math.ceil(math.dist(p, q) / step))
        out += [(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) for k in range(n)]
    return out


class Set(Shape):
    def loops(self, rings, kind, close=True, flip=False, scale=1.0, cap=None, planar=None):
        """Quads between successive rings of points (each counter-clockwise for the viewer, the first ring outermost)."""
        rnd, V, F, m = self.rng.random(), [], [], len(rings[0])
        for g in rings:
            V += [tuple(p) for p in g]
        L = [0.0]
        for i in range(m):
            L.append(L[-1] + (Vector(rings[0][(i + 1) % m]) - Vector(rings[0][i])).length)
        across = [0.0]
        for a, b in zip(rings, rings[1:]):
            across.append(across[-1] + max((Vector(a[i]) - Vector(b[i])).length for i in range(m)))
        ks = kind if isinstance(kind, (list, tuple)) else [kind] * (len(rings) - 1)
        cut = max(1, math.ceil(L[-1] / 1.3))
        for j in range(len(rings) - 1):
            for i in range(m if close else m - 1):
                i2 = (i + 1) % m
                ids = [j * m + i, j * m + i2, (j + 1) * m + i2, (j + 1) * m + i]
                uv = [(L[i], across[j]), (L[i + 1], across[j]), (L[i + 1], across[j + 1]), (L[i], across[j + 1])]
                if flip:
                    ids, uv = ids[::-1], uv[::-1]
                F.append((ids, uv, 's%d' % int(i * cut / m), ks[j], rnd, (L[-1], across[-1], 0.0)))
        if cap is not None:
            b = (len(rings) - 1) * m
            c = sum((Vector(p) for p in rings[-1]), Vector()) / m
            x = (Vector(rings[-1][0]) - c).normalized()
            n = (Vector(rings[-1][1]) - c).cross(Vector(rings[-1][0]) - c).normalized()
            y = n.cross(x)
            uv = [((Vector(p) - c).dot(x) + 2, (Vector(p) - c).dot(y) + 2) for p in rings[-1]]
            ids = [b + i for i in range(m)]
            F.append((ids[::-1] if flip else ids, uv[::-1] if flip else uv, 'cap', cap, rnd, (99, 99, 0)))
        if planar is not None:             # one island, projected along the viewer's axis: the pattern runs on over the edges
            q = planar.inverted()
            P = [q @ Vector(p) for p in V]
            x0, z0, x1, z1 = min(p.x for p in P), min(p.z for p in P), max(p.x for p in P), max(p.z for p in P)
            F = [(f[0], [(P[i].x - x0, P[i].z - z0) for i in f[0]], 'f', f[3], rnd, (x1 - x0, z1 - z0, 0.0)) for f in F]
        self._add(V, F, T())

    def ipanel(self, a0, a1, z0, z1, rf=rw, t=0.022, b=0.006, kind=CREAM, rivet=0.0, step=7.0, off=0.0, rho=0.05, zstep=0.6, gap=0.004, puff=0.0):
        """Curved panel seen from inside; puff: how far a cushion bulges into the room."""
        am = (a0 + a1) / 2
        rm = rf((z0 + z1) / 2)
        ga = math.degrees(gap / rm)
        a0, a1 = a0 + ga, a1 - ga
        z0, z1 = z0 + gap, z1 - gap
        W, H = math.radians(a1 - a0) * rm, z1 - z0
        n, nz = max(1, round((a1 - a0) / step)), max(1, round(H / zstep))
        rho = min(rho, W * 0.4, H * 0.4)
        us = sorted({0.0, rho * 0.3, rho, W - rho, W - rho * 0.3, W} | {rho + (W - 2 * rho) * i / n for i in range(n + 1)})
        us = [x for i, x in enumerate(us) if i == 0 or x - us[i - 1] > 1e-5]
        nx = len(us) - 1
        rnd, V, F, uvq, idx = self.rng.random(), [], [], [], {}
        dm = (W, H, rivet)

        def vert(i, j, k):
            if (i, j, k) not in idx:
                ins, dr = ((1, 0), (0, b), (0, t))[k]
                u = min(max(us[i], ins * b), W - ins * b)
                d = min(us[i], W - us[i], rho)
                c = rho - math.sqrt(max(0.0, rho * rho - (rho - d) ** 2))
                lo, hi = z0 + c + ins * b, z1 - c - ins * b
                z = lo + (hi - lo) * j / nz
                pf = puff * (math.sin(math.pi * us[i] / W) * math.sin(math.pi * j / nz)) ** 0.5 if puff else 0
                a = a1 - math.degrees(u / rm)
                idx[(i, j, k)] = len(V)
                V.append(pol(a, rf(z) - off + dr - pf, z))
                uvq.append((us[i], z - z0))
            return idx[(i, j, k)]
        for j in range(nz):
            for i in range(nx):
                ids = [vert(i, j, 0), vert(i + 1, j, 0), vert(i + 1, j + 1, 0), vert(i, j + 1, 0)]
                F.append((ids, [uvq[q] for q in ids], 'f', kind, rnd, dm))
        loop = [(i, 0) for i in range(nx)] + [(nx, j) for j in range(nz)] + [(i, nz) for i in range(nx, 0, -1)] + [(0, j) for j in range(nz, 0, -1)]
        for m in range(len(loop)):
            p, q = loop[m], loop[(m + 1) % len(loop)]
            for k0, k1 in ((1, 0), (2, 1)):
                c = [vert(*p, k0), vert(*q, k0), vert(*q, k1), vert(*p, k1)]
                F.append((c, [uvq[x] for x in c], 'f' if k0 == 1 else 'e', kind, rnd, dm))
        self._add(V, F, T(), {'e': 0.3})

    def holed(self, at, w, h, rho, cx, cz, r, kind, rivet=0.0, rings=(0, 0.45, 1)):
        """Plate w x h with a round hole of radius r at (cx, cz). at(x, z) gives the point; x to the viewer's right."""
        out = dense(rrect(w, h, rho), 0.02)
        ang = sorted({round(i * 360 / 40, 3) for i in range(40)} | {round(math.degrees(math.atan2(z - cz, x - cx)) % 360, 3) for x, z in rrect(w, h, rho, 2)})
        ang = [a for i, a in enumerate(ang) if i == 0 or a - ang[i - 1] > 1.0]
        P = []
        for a in ang:
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            best = max(out, key=lambda q: ((q[0] - cx) * c + (q[1] - cz) * s) / math.hypot(q[0] - cx, q[1] - cz))
            P.append(((cx + r * c, cz + r * s), best))
        m, V, uvq, F, rnd = len(ang), [], [], [], self.rng.random()
        for k in rings:
            for i, o in P:
                x, z = i[0] + (o[0] - i[0]) * k, i[1] + (o[1] - i[1]) * k
                V.append(tuple(at(x, z)))
                uvq.append((x + w / 2, z + h / 2))
        for j in range(len(rings) - 1):
            for i in range(m):
                i2 = (i + 1) % m
                ids = [j * m + i, (j + 1) * m + i, (j + 1) * m + i2, j * m + i2]
                F.append((ids, [uvq[q] for q in ids], 'f', kind, rnd, (w, h, rivet)))
        self._add(V, F, T())

    def quad(self, w, h, M, kind, back=None):
        """One rectangle facing the viewer (-Y of M), centred; LOC runs from its lower left corner."""
        V = [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]
        self._add(V, [([0, 1, 2, 3], [(0, 0), (w, 0), (w, h), (0, h)], 'f', kind, self.rng.random(), (w, h, 0.0))], M)

    def belt(self, pts, across, w, t=0.005, kind=WEB, close=False, step=0.12):
        """Flat webbing along a path; across: direction of its width (one for all, or one per point)."""
        P = [Vector(p) for p in pts]
        m = len(P)
        L = [0.0]
        for i in range(m if close else m - 1):
            L.append(L[-1] + (P[(i + 1) % m] - P[i]).length)
        V, F, rnd = [], [], self.rng.random()
        for i, p in enumerate(P):
            tan = (P[(i + 1) % m] - P[i - 1]) if close or 0 < i < m - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2])
            c = Vector(across[i] if isinstance(across, list) else across).normalized()
            nrm = c.cross(tan).normalized()
            for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
                V.append(p + c * a * w / 2 + nrm * b * t / 2)
        for i in range(m if close else m - 1):
            i2 = (i + 1) % m
            for s in range(4):
                s2 = (s + 1) % 4
                a, b = (w, t)[s % 2], 0
                ids = [i * 4 + s, i * 4 + s2, i2 * 4 + s2, i2 * 4 + s]
                F.append((ids, [(L[i], 0), (L[i], a), (L[i + 1], a), (L[i + 1], 0)], ('b', s, int(L[i] / 1.2)), kind, rnd, (99.0, a, 0.0)))
        self._add(V, F, T(), {})

    def disc(self, M, prof, kind, n=16, **k):
        """Lathe whose axis points at the viewer of M."""
        self.lathe(prof, M @ AX, kind, n, **k)


def wall_at(az, off=0.0):
    """Maps (x to the right, z up) of a viewer inside onto the wall round azimuth az."""
    return lambda x, z: pol(az - math.degrees(x / rw(z)), rw(z) - off, z)


B = Set('Cabin_Static', 7)
# ---- shell. The gaps between panels show a dark backing.
B.uvs = 0.12
bz = [0.0, 0.5, 1.0, 1.45]
B.lathe([(rw(z) + 0.028, z) for z in bz], kind=SEAM, n=26, a0=67, a1=381, inward=True)
B.lathe([(rw(z) + 0.028, z) for z in (1.45, 1.9, 2.3)], kind=SEAM, n=26, a0=19, a1=341, inward=True)
B.lathe([(rw(z) + 0.028, z) for z in (2.27, 2.6, 3.0, CEIL + 0.02)], kind=SEAM, n=36, inward=True)
B.uvs = 0.62
D0, D1 = 20.0, 68.0                 # the door's part of the wall
low = [68, 102, 128, 162, 194, 226, 258, 290, 318, 340, 380]
for i, (a, b) in enumerate(zip(low, low[1:])):
    B.ipanel(a, b, 0.11, 1.03, kind=PAD, off=0.012, puff=0.030, t=0.05, b=0.012, rho=0.06, zstep=0.23, step=8)
mid = [68, 104, 146, 186, 216, 252, 292, 340.6]
for i, (a, b) in enumerate(zip(mid, mid[1:])):
    B.ipanel(a, b, 1.08, 2.27, kind=CREAM, rivet=0.008, off=0.006 * (i % 2))
B.ipanel(19.4, 68, 1.50, 2.27, rivet=0.008)
B.uvs = 0.5
up = [10, 58, 100, 150, 196, 244, 290, 336, 370]
for i, (a, b) in enumerate(zip(up, up[1:])):
    B.ipanel(a, b, 2.36, 2.96, rivet=0.008, off=0.006 * (i % 2), step=9)
B.uvs = 0.6
for i in range(4):                   # behind the lamps
    B.ipanel(i * 90, i * 90 + 90, 2.97, CEIL, kind=CREAM, rho=0.02, step=7.5, zstep=0.25)
B.uvs = 0.8
# chair rail of wood, orange band, kick strip
band = lambda z0, z1, o, k, a0, a1, n, ch=0.006: B.lathe([(rw(z0) + 0.02, z0), (rw(z0) - o + ch, z0), (rw(z0) - o, z0 + ch), (rw(z1) - o, z1 - ch), (rw(z1) - o + ch, z1), (rw(z1) + 0.02, z1)], kind=k, n=n, a0=a0, a1=a1, inward=True)
band(1.025, 1.085, 0.030, WOOD, 68, 380, 40)
band(2.265, 2.365, 0.022, ORANGE, 0, 360, 44)
band(0.0, 0.11, 0.030, GUN, 68, 380, 40)
# the wall round the porthole
B.uvs = 1.7
pw = 2 * math.radians(19.4) * rw(1.68)
at0 = lambda x, z: pol(-math.degrees(x / rw(1.68)), rw(z + 1.675), z + 1.675)
B.holed(at0, pw, 1.19, 0.03, 0, 0.025, PORT_R + 0.045, CREAM, rivet=0.0, rings=(0, 0.35, 0.7, 1))
B.uvs = 1.0
PM = I(PORT[0], rw(PORT[1]), PORT[1])
B.disc(PM, [(0.405, -0.035), (0.413, 0.012), (0.404, 0.036), (0.378, 0.050), (0.352, 0.045), (PORT_R + 0.004, 0.020), (PORT_R, -0.02), (PORT_R - 0.008, -0.17)], STEEL, 40, kinds=[BRASS, BRASS, BRASS, GUN, STEEL, RUBBER, GUN])
for i in range(8):
    B.bolt(PM @ AX @ R('Z', i * 45 + 22.5) @ T(0, -0.390, 0.036), 0.015, 0.016, STEEL)

# ---- floor: eight wedges round the column, then a rag rug
B.uvs = 0.55
for i in range(8):
    a0, a1 = i * 45 + 2.5 + 0.4, i * 45 + 47.5 - 0.4
    ang = [math.radians(a0 + (a1 - a0) * k / 6) for k in range(7)]
    poly = [(1.66 * math.sin(a), -1.66 * math.cos(a)) for a in ang] + [(0.30 * math.sin(a), -0.30 * math.cos(a)) for a in (ang[-1], ang[3], ang[0])]
    B.prism(poly, 0.03, T(0, 0, -0.03), FLOOR, 0.005, back=False)
B.lathe([(0.2, -0.02), (1.65, -0.02)], kind=DARK, n=24, inward=True)
B.uvs = 1.15
B.lathe([(0.955, 0.001), (0.950, 0.012), (0.925, 0.018), (0.33, 0.018)], kind=RUG, n=48)
B.uvs = 0.8

# ---- ceiling: six ribs run up to a round collar, lamps hang between them
B.uvs = 0.45
B.lathe([(rw(CEIL) + 0.01, CEIL), (0.93, 3.60), (0.66, 3.72), (0.34, 3.77)], kind=GREY, n=36, inward=True)
B.uvs = 0.7
B.lathe([(0.41, 3.78), (0.40, 3.71), (0.37, 3.69), (0.34, 3.71), (0.24, 3.70), (0.20, 3.72), (0.05, 3.72)], kind=GUN, n=28, inward=True, kinds=[ORANGE, ORANGE, ORANGE, GUN, DARK, DARK])
for i in range(12):
    a = i * 30
    pts = [(rw(z) - 0.004, z) for z in (2.36, 2.7, 3.05, CEIL)] + [(0.925, 3.585), (0.66, 3.70), (0.38, 3.745)]
    P = [pol(a, r, z) for r, z in pts]
    B.belt(P[::-1], pol(a + 90, 1, 0), 0.055 if i % 2 == 0 else 0.032, 0.035, CREAM if i % 2 == 0 else GREY)

# ------------------------------------------------------------------ Mira's column
C = T() @ R('Z', COL_AZ)           # -Y looks along COL_AZ
B.uvs = 1.3
SH = 0.185
B.lathe([(0.355, 0.0), (0.355, 0.045), (0.335, 0.065), (0.285, 0.085), (0.262, 0.27), (0.215, 0.33), (0.205, 0.36)], C, GUN, 28, kinds=[GUN, STEEL, GUN, ORANGE, ORANGE, GUN])
for i in range(8):
    B.bolt(C @ R('Z', i * 45 + 22) @ T(0, -0.312, 0.074), 0.018, 0.016, STEEL)
B.lathe([(SH, 0.35), (SH, 0.93)], C, CREAM, 24)
B.lathe([(SH, 0.925), (0.212, 0.93), (0.212, 0.975), (0.200, 0.98)], C, ORANGE, 24)
SZ0, SZ1, SA = 0.98, 1.26, 40      # the section with the socket: open in front
B.lathe([(SH, SZ0), (SH, SZ1)], C, CREAM, 20, a0=SA, a1=360 - SA)
B.lathe([(0.200, SZ1), (0.212, SZ1 + 0.005), (0.212, SZ1 + 0.045), (SH, SZ1 + 0.05)], C, ORANGE, 24)
B.lathe([(SH, 1.30), (SH, 2.36)], C, CREAM, 24)
B.lathe([(SH, 2.355), (0.215, 2.365), (0.225, 2.40), (0.225, 2.47), (0.205, 2.50), (0.15, 2.515), (0.11, 2.60), (0.10, 2.72), (0.085, 3.70)], C, BRASS, 24, kinds=[GUN, GUN, BRASS, GUN, GUN, GUN, STEEL, CREAM])
for z in (1.62, 2.06):
    B.lathe([(SH, z - 0.018), (SH + 0.010, z - 0.014), (SH + 0.010, z + 0.014), (SH, z + 0.018)], C, STEEL, 24)
for i, k in enumerate((RUBBER, BRASS, RUBBER)):
    a = 158 + i * 11
    B.tube([C @ pol(a, SH + 0.016, 0.99), C @ pol(a, SH + 0.016, 1.45), C @ pol(a, SH + 0.022, 1.62), C @ pol(a, SH + 0.022, 2.06), C @ pol(a, SH + 0.016, 2.36)], 0.013, k, 6, 0.05, 2, caps=False)
for z in (1.18, 1.84):
    B.box((0.13, 0.016, 0.045), C @ polM(169, SH + 0.030, z), GUN, 0.006, 0.005)
# socket block: the hole the core belongs to
SOCK_Z, SOCK_R, SOCK_Y = 1.12, 0.068, -0.236
W2 = SH * math.sin(math.radians(SA)) + 0.012
SM = C @ T(0, SOCK_Y, SOCK_Z)
f = lambda x, z: SM @ Vector((x, 0, z))
B.uvs = 1.8
B.holed(f, 2 * W2 - 0.03, 0.25, 0.03, 0, 0, SOCK_R + 0.012, GUN, rivet=0.0, rings=(0, 1))
out = lambda g, y, k=0.03: [SM @ Vector((x, y, z)) for x, z in rrect(2 * W2 - 0.03 + 2 * g, 0.25 + 2 * g, k + g)]
B.loops([out(0.012, 0.12), out(0.015, 0.012), out(0, 0)], [GUN, GUN])
B.disc(SM, [(SOCK_R + 0.030, -0.002), (SOCK_R + 0.028, 0.010), (SOCK_R + 0.006, 0.012), (SOCK_R, 0.004), (SOCK_R - 0.002, -0.12), (0.03, -0.128), (0.026, -0.105), (0.001, -0.105)], ORANGE, 24, kinds=[ORANGE, ORANGE, STEEL, DARK, BRASS, BRASS, BRASS])
# face: speaker, name plate, small red light, three knobs of which one is a wooden spool
FM = C @ T(0, -0.205, 1.62)
B.uvs = 1.5
out = lambda w, h, y, k: [FM @ Vector((x, y, z)) for x, z in rrect(w, h, k)]
B.loops([out(0.325, 0.60, 0.09, 0.06), out(0.325, 0.60, -0.018, 0.06), out(0.305, 0.58, -0.030, 0.05)], CREAM, cap=CREAM)
SP = FM @ T(0, -0.030, 0.125)
B.disc(SP, [(0.132, -0.004), (0.132, 0.014), (0.122, 0.020), (0.108, 0.018), (0.104, 0.004)], ORANGE, 28, kinds=[ORANGE, ORANGE, STEEL, GUN])
B.disc(SP, [(0.106, 0.004), (0.07, 0.010), (0.001, 0.013)], GRILLE, 20)
for x in (-0.05, 0, 0.05):
    B.box((0.007, 0.010, 2 * math.sqrt(0.104 ** 2 - x * x)), SP @ T(x, -0.017, 0), STEEL, 0.002)
B.uvs = 4.0
PL = FM @ T(0, -0.036, -0.100)
B.box((0.262, 0.012, 0.122), PL, BRASS, 0.004)
B.quad(0.250, 0.110, PL @ T(0, -0.0066, 0), PLATE)
B.uvs = 1.6
for x, k in ((-0.095, 0), (-0.04, 0), (0.095, 1)):
    B.disc(FM @ T(x, -0.030, -0.215), [(0.021, 0), (0.021, 0.018), (0.016, 0.022)] if not k else [(0.022, 0), (0.022, 0.006), (0.012, 0.009), (0.012, 0.020), (0.022, 0.023), (0.022, 0.030)], WOOD if k else GUN, 14, cap1=True)
RED_AT = FM @ T(0.030, -0.036, -0.215)
B.disc(FM @ T(0.030, -0.030, -0.215), [(0.020, 0), (0.020, 0.008), (0.014, 0.009)], STEEL, 12)
# twelve conduits rise like the branches of a tree, one to each lamp
B.uvs = 0.5
for i in range(12):
    a = 15 + 30 * i
    rl = rw(LAMP_Z)
    pts = [pol(a, 0.150, 2.40), pol(a, 0.155, 2.62), pol(a, 0.23, 2.92), pol(a, 0.47, 3.20), pol(a, 0.80, 3.33), pol(a, rl - 0.085, 3.285), pol(a, rl - 0.05, 3.22)]
    P = [Vector(p) for p in resample([Vector(p) for p in smooth_path(pts, 0.05)], 0.145)]
    B.tube(P, 0.0165, BRASS if i % 3 else ORANGE, 6, 0, 1, caps=False)
B.uvs = 1.0

# ------------------------------------------------------------------ lamps
LENS = 0.088
JAR = 4                              # this lamp is a jam jar


def lamp_frame(i):
    return I(15 + 30 * i, rw(LAMP_Z) - 0.012, LAMP_Z) @ R('X', 30)


for i in range(12):
    M = lamp_frame(i)
    B.uvs = 0.9
    if i == JAR:
        B.disc(M, [(0.085, -0.05), (0.09, 0.0), (0.072, 0.03), (0.066, 0.034)], STEEL, 16)
        B.ring([M @ AX @ Vector((0.060 * math.cos(TAU * j / 10), 0.060 * math.sin(TAU * j / 10), 0.075)) for j in range(11)], 0.0045, BRASS, 4)
        continue
    B.disc(M, [(0.112, -0.06), (0.128, 0.0), (0.128, 0.022), (0.116, 0.036), (0.100, 0.038), (LENS + 0.002, 0.018)], CREAM, 20, kinds=[GUN, GUN, BRASS, BRASS, STEEL])

# ------------------------------------------------------------------ door frame
DR = 1.6
dat = lambda x, z, r: pol(DOOR_AZ - math.degrees(x / DR), r, DOOR_Z + z)
dl = lambda g, r, k=0.15: [dat(x, z, r) for x, z in dense(rrect(DOOR_W + 2 * g, DOOR_H + 2 * g, k + g, 4), 0.13)]
npt = len(dl(0, 1))


def dring(g, r):
    """The same points of the opening's outline, moved outwards by g and to radius r."""
    base = dense(rrect(DOOR_W, DOOR_H, 0.15, 4), 0.13)
    out = []
    for i, (x, z) in enumerate(base):
        q, p = base[(i + 1) % len(base)], base[i - 1]
        t = Vector((q[0] - p[0], q[1] - p[1])).normalized()
        out.append(dat(x + t.y * g, z - t.x * g, r))
    return out


B.uvs = 0.9
B.loops([dring(0.095, 1.62), dring(0.092, 1.585), dring(0.075, 1.562), dring(0.035, 1.555), dring(0.012, 1.575), dring(0.0, 1.595), dring(-0.035, 1.600), dring(-0.035, 1.630), dring(-0.004, 1.634), dring(-0.004, 1.79)], [ORANGE, ORANGE, ORANGE, ORANGE, GUN, RUBBER, RUBBER, RUBBER, GUN])
# a sloping bezel between frame and wall panels, which lean in above the door
B.uvs = 0.9
sq = [(-0.735, -0.75), (0.735, -0.75), (0.735, 0.77), (-0.735, 0.77)]
outer = []
bl = dense(rrect(DOOR_W, DOOR_H, 0.15, 4), 0.13)
for x, z in bl:
    k = min(0.715 / max(abs(x), 1e-6), (0.765 if z > 0 else 0.75) / max(abs(z), 1e-6))
    outer.append(dat(x * k, z * k, rw(max(0, DOOR_Z + z * k)) + 0.004))
B.loops([outer, dring(0.085, 1.580)], CREAM)

B.lathe([(1.60, -0.03), (1.585, 0.125)], kind=GUN, n=10, a0=18, a1=70, inward=True)      # below the sill

# ------------------------------------------------------------------ Bolt's berth
Q = I(BERTH_AZ, 0, 0)               # origin on the axis; the wall is at y = +r, Bolt looks along -Y
B.uvs = 0.9


def cushion(w, h, x, z, r, t, kind=PAD, tilt=0.0, k=0.07, turn=0.0, puff=0.02):
    M = Q @ T(x, r, z) @ R('Z', turn) @ R('X', tilt)
    g = lambda ww, hh, y, kk: [M @ Vector((a, y, b)) for a, b in rrect(ww, hh, kk, 3)]
    B.loops([g(w, h, 0.02, k), g(w, h, -t * 0.55, k), g(w - 0.03, h - 0.03, -t, max(0.01, k - 0.015)), g(w * 0.6, h * 0.7, -t - puff, 0.05 * min(1, w * 3))], kind, cap=kind, planar=M)


B.box((0.92, 0.10, 1.12), Q @ T(0, 1.587, 0.61), ORANGE, 0.02, 0.010)
# headboard leans in with the wall
HB = Q @ T(0, 1.488, 1.13) @ R('X', 9.5)
B.prism([(-0.46, 0), (0.46, 0), (0.46, 0.55), (0.36, 0.86), (0.26, 0.93), (-0.26, 0.93), (-0.36, 0.86), (-0.46, 0.55)], 0.05, HB @ T(0, 0.05, 0) @ R('X', 90), ORANGE, 0.012, 0.009, back=False)
cushion(0.30, 0.82, -0.165, 0.66, 1.53, 0.03, PAD)
cushion(0.30, 0.82, 0.165, 0.66, 1.53, 0.03, PAD)
cushion(0.62, 0.42, 0, 1.70, 1.405, 0.07, PAD, tilt=9.5, k=0.10)
for s in (-1, 1):                    # wings that hold his pack
    # the right one is short: the hose of his torch hangs there
    cushion(0.17, 0.80 if s > 0 else 0.34, s * 0.455, 0.80 if s > 0 else 0.33, 1.53, 0.19, MUSTARD if s > 0 else PAD, turn=s * -14, k=0.05)
    B.tube([Q @ Vector(q) for q in ((s * 0.40, 1.46, 1.32), (s * 0.40, 1.33, 1.32), (s * 0.40, 1.27, 1.40), (s * 0.40, 1.27, 1.60))], 0.017, STEEL, 8, 0.05, 3)
    B.box((0.27, 0.50, 0.02), Q @ T(s * 0.235, BOLT_R - 0.02, 0.018), RUBBER, 0.008)       # where his boots stand
    B.box((0.25, 0.035, 0.05), Q @ T(s * 0.235, BOLT_R + 0.235, 0.040), ORANGE, 0.010)
    M = Q @ T(s * 0.47, 1.40, 0.90)
    B.box((0.08, 0.07, 0.11), M, STEEL, 0.012, 0.007)                                      # belt anchors
# ------------------------------------------------------------------ the shelf of the seed box
K = I(BOX_AZ, BOX_R, 0)             # origin under the box's centre; -Y into the room
B.uvs = 1.0
for i, z in enumerate((-0.135, 0.0, 0.135)):
    B.box((0.72, 0.125, 0.030), K @ T(0.0, z, BOX_Z - 0.018), WOOD, 0.006)
B.box((0.74, 0.035, 0.055), K @ T(0, -0.215, BOX_Z - 0.030), STEEL, 0.008, 0.006)
for s in (-1, 1):
    B.tube([K @ Vector(q) for q in ((s * 0.29, 0.30, 0.16), (s * 0.29, 0.10, 0.20), (s * 0.29, -0.185, BOX_Z - 0.055))], 0.020, GUN, 8, 0.10, 3)
    B.box((0.09, 0.05, 0.07), K @ T(s * 0.20, -0.235, BOX_Z - 0.035), STEEL, 0.010, 0.006)
    B.box((0.09, 0.05, 0.07), K @ T(s * 0.20, 0.285, 0.99), STEEL, 0.010, 0.006)
B.box((0.80, 0.016, 0.035), K @ T(0, -0.236, 0.0) @ T(0, 0.45, 0.30), GUN, 0.004)

# ------------------------------------------------------------------ wall screen on a bracket
V = I(SCREEN_AZ, rw(SCREEN_Z) - 0.14, SCREEN_Z) @ R('X', 10)
B.uvs = 1.1
g = lambda w, h, y, k: [V @ Vector((x, y, z)) for x, z in rrect(w, h, k)]
B.loops([g(0.50, 0.26, 0.16, 0.04), g(0.62, 0.38, 0.06, 0.06), g(0.62, 0.38, -0.035, 0.06), g(0.595, 0.355, -0.050, 0.05), g(0.535, 0.295, -0.050, 0.035), g(0.515, 0.275, -0.030, 0.025)], [GUN, CREAM, CREAM, CREAM, GUN])
B.quad(0.52, 0.28, V @ T(0, -0.028, 0), DARK)
for i in range(3):
    B.disc(V @ T(0.285, -0.050, 0.10 - 0.05 * i), [(0.011, 0), (0.011, 0.012)], (ORANGE, GUN, GUN)[i], 10, cap1=True)
B.box((0.66, 0.15, 0.022), V @ T(0, -0.035, 0.203), ORANGE, 0.008)
SCREEN_M = V @ T(0, -0.0315, 0)

# ------------------------------------------------------------------ handrails
B.uvs = 1.0
B.tube([pol(a, RAIL_R, RAIL_Z) for a in range(28, 129, 5)], 0.019, STEEL, 8, 0, 1)
for a in (28, 60, 94, 128):
    B.tube([pol(a, RAIL_R, RAIL_Z), pol(a, RAIL_R + 0.005, RAIL_Z + 0.13), pol(a, rw(2.31) - 0.01, 2.315)], 0.013, GUN, 6, 0.10, 3)
    B.lathe([(0.030, 0), (0.030, 0.012)], I(a, rw(2.31) - 0.018, 2.315) @ AX, STEEL, 10, cap1=True)


def bar(az, r, z, dx, dz, L, wrap=None):
    """A grab bar on the wall."""
    M = I(az, r, z)
    d, o = Vector((dx, 0, dz)), 0.085
    p, q = d * -L / 2, d * L / 2
    B.tube([M @ p, M @ (p + Vector((0, -o, 0))), M @ (q + Vector((0, -o, 0))), M @ q], 0.017, STEEL, 8, 0.045, 3, caps=False)
    for e in (p, q):
        B.disc(M @ T(*e), [(0.036, 0.0), (0.036, 0.010), (0.022, 0.014)], GUN, 12)
    if wrap:
        k, a, b = wrap
        B.cyl(M @ (d * a + Vector((0, -o, 0))), M @ (d * b + Vector((0, -o, 0))), 0.0235, k, 10, ch=0.003)


bar(0, rw(1.16) - 0.004, 1.155, 1, 0, 0.62, (TAPE, -0.12, 0.10))          # under the porthole
bar(17, 1.555, 0.76, 0, 1, 0.52)
bar(-66, rw(1.30), 1.30, 1, 0, 0.60, (MUSTARD, 0.02, 0.20))
bar(205, rw(1.30), 1.30, 1, 0, 0.46)

# ------------------------------------------------------------------ left side: locker, bench, air unit
LK = I(-100, 0, 0)
B.uvs = 0.75
B.box((0.60, 0.34, 1.62), LK @ T(0, 1.42, 0.87), CREAM, 0.03)
B.box((0.52, 0.03, 1.50), LK @ T(0, 1.245, 0.88), SAGE, 0.02, 0.010)
for i in range(5):
    B.box((0.26, 0.022, 0.020), LK @ T(0, 1.228, 1.50 - i * 0.045), DARK, 0.005)
B.box((0.045, 0.045, 0.15), LK @ T(-0.195, 1.215, 0.98), STEEL, 0.012)
for z in (0.35, 1.40):
    B.cyl(LK @ Vector((0.262, 1.235, z - 0.06)), LK @ Vector((0.262, 1.235, z + 0.06)), 0.016, STEEL, 8)
BN = I(-50, 0, 0)
B.box((0.80, 0.36, 0.34), BN @ T(0, 1.36, 0.19), CREAM, 0.03, 0.010)
B.box((0.30, 0.02, 0.16), BN @ T(-0.16, 1.178, 0.19), GREY, 0.010, 0.006)
B.box((0.10, 0.025, 0.025), BN @ T(-0.16, 1.166, 0.22), STEEL, 0.006)
cu = lambda w, h, y, k, x0=0: [BN @ Vector((x0 + x, 1.35 + z, y)) for x, z in rrect(w, h, k, 3)][::-1]
for x0, w, k in ((-0.275, 0.25, NAVY), (0.0, 0.29, MUSTARD), (0.275, 0.25, PAD)):    # patchwork cushion
    B.loops([[p for p in cu(w, 0.36, 0.36, 0.03, x0)], cu(w, 0.36, 0.41, 0.03, x0), cu(w - 0.03, 0.33, 0.43, 0.03, x0), cu(w * 0.6, 0.22, 0.442, 0.02, x0)], k, flip=True, cap=k, planar=BN @ T(x0, 1.35, 0) @ R('X', 90))
AU = I(188, 0, 0)                  # air unit: two bottles and a round fan
for x, k in ((-0.115, CREAM), (0.115, ORANGE)):
    B.lathe([(0.03, 0.10), (0.085, 0.12), (0.100, 0.17), (0.100, 0.80), (0.080, 0.87), (0.035, 0.90), (0.030, 0.95), (0.045, 0.955), (0.045, 0.985)], AU @ T(x, 1.46, 0), k, 18, cap1=True, kinds=[GUN, k, k, k, k, STEEL, GUN, GUN])
    B.lathe([(0.103, 0.30), (0.103, 0.335)], AU @ T(x, 1.46, 0), GUN, 18)
    B.lathe([(0.103, 0.66), (0.103, 0.695)], AU @ T(x, 1.46, 0), GUN, 18)
    B.tube([AU @ Vector(q) for q in ((x, 1.46, 0.97), (x, 1.46, 1.13), (x * 0.4, 1.46, 1.20), (x * 0.4, 1.46, 1.36))], 0.014, BRASS, 6, 0.06, 3)
FN = I(188, rw(1.62) - 0.02, 1.62)
B.disc(FN, [(0.245, -0.03), (0.245, 0.04), (0.225, 0.065), (0.195, 0.065), (0.185, 0.03), (0.182, -0.02), (0.001, -0.02)], CREAM, 28, kinds=[CREAM, CREAM, STEEL, GUN, DARK, DARK])
for i in range(5):
    M = FN @ AX @ R('Z', i * 72)
    B.box((0.075, 0.155, 0.008), M @ T(0, -0.095, 0.005) @ R('Y', 28), GUN, 0.003)
for k in (0.07, 0.13):
    B.ring([FN @ AX @ Vector((k * math.cos(TAU * j / 20), k * math.sin(TAU * j / 20), 0.055)) for j in range(21)], 0.004, STEEL, 4)
for i in range(4):
    B.box((0.010, 0.375, 0.008), FN @ AX @ R('Z', i * 45) @ T(0, 0, 0.055), STEEL, 0.002)
B.disc(FN @ T(0, -0.045, 0), [(0.034, 0), (0.034, 0.016), (0.022, 0.024)], ORANGE, 14, cap1=True)
# a fat hose from the fan to the column's foot, and floor rings where the lighthouse keeper is lashed down
B.uvs = 0.6
KEEP = pol(230, 0.93, 0)
for dx, dy in ((-0.30, 0.25), (0.30, 0.25), (0, -0.33)):
    M = T(*KEEP) @ R('Z', 230 + 180) @ T(dx, dy, 0)
    B.lathe([(0.05, 0.0), (0.05, 0.008), (0.03, 0.012)], M, STEEL, 12, cap1=True)
    B.ring([M @ Vector((0.030 * math.cos(TAU * j / 10), 0.030 * math.sin(TAU * j / 10) - 0.02, 0.014)) for j in range(11)], 0.006, STEEL, 5)

# ------------------------------------------------------------------ care: what Yui did
B.uvs = 1.5


def on_wall(az, z, off=0.0):
    s = math.degrees(math.atan((rw(z + 0.05) - rw(z - 0.05)) / 0.1))
    return I(az, rw(z) - off, z) @ R('X', -s)


def tape(az, z, L, ang, off=0.012, w=0.055):
    """Cloth tape that follows the wall."""
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    P = []
    for i in range(5):
        t = (i / 4 - 0.5) * L
        P.append(pol(az - math.degrees(t * c / rw(z)), rw(z + t * s) - off, z + t * s))
    x = pol(az - 90, 1, 0)
    B.belt(P, x * -s + Vector((0, 0, c)), w, 0.003, TAPE)


tape(-46, 1.86, 0.30, 38)
tape(-46, 1.86, 0.27, -47, 0.015)
tape(160, 2.02, 0.24, 8)
tape(74, 1.30, 0.22, 80)


def patch_on(M, w, h, kind, t=0.006):
    r = lambda ww, hh, y: [M @ Vector((x, y, z)) for x, z in rrect(ww, hh, 0.012, 1)]
    B.loops([r(w, h, 0.004), r(w, h, -t)], kind)
    B.quad(w, h, M @ T(0, -t, 0), kind)


pads = lambda az, z, turn: I(az, rw(z) - 0.047, z) @ R('Y', turn)
patch_on(pads(-9, 0.60, 7), 0.20, 0.17, MUSTARD)                      # under the porthole
patch_on(pads(274, 0.72, -8), 0.17, 0.20, NAVY)
patch_on(pads(114, 0.80, 5), 0.13, 0.13, MUSTARD)
SPL = on_wall(128, 1.52, 0.004)                                        # a biscuit tin's lid riveted over a hole
B.disc(on_wall(271, 1.72, 0.0), [(0.125, 0.0), (0.125, 0.010), (0.115, 0.016), (0.098, 0.016), (0.092, 0.010)], NEW_STEEL, 24, cap1=True)
for i in range(6):
    B.bolt(on_wall(271, 1.72, 0.014) @ AX @ R('Z', i * 60 + (9 if i % 2 else 0)) @ T(0, -0.107, 0), 0.008, 0.006, BRASS)
# lagging on the column: an old blanket, tied with string
B.uvs = 1.3
B.lathe([(SH, 0.50), (SH + 0.016, 0.51), (SH + 0.022, 0.56), (SH + 0.012, 0.605), (SH + 0.022, 0.65), (SH + 0.012, 0.745), (SH + 0.020, 0.79), (SH + 0.012, 0.825), (SH, 0.83)], C, MUSTARD, 24)
for z in (0.605, 0.745):
    B.lathe([(SH + 0.012, z - 0.010), (SH + 0.021, z), (SH + 0.012, z + 0.010)], C, CARD, 18)
# the three wrapped grips on the overhead rail
for a, k in zip(GRIPS, (MUSTARD, NAVY, TAPE)):
    B.tube([pol(a + d, RAIL_R, RAIL_Z) for d in (-6, -3, 0, 3, 6)], 0.029, k, 10, 0, 1)
# spare cable, coiled on a hook beside the berth
B.uvs = 0.7
HK = on_wall(166, 1.44, 0.03)
for j in range(3):
    B.ring([HK @ AX @ Vector(((0.115 + 0.012 * j) * math.cos(TAU * q / 18), (0.135 + 0.012 * j) * math.sin(TAU * q / 18) - 0.02 * j, 0.010 + 0.016 * j)) for q in range(19)], 0.0085, RUBBER, 5)
B.tube([HK @ Vector(q) for q in ((0, 0.04, 0.155), (0, -0.07, 0.155), (0, -0.075, 0.20))], 0.011, STEEL, 6, 0.03, 2)

# ------------------------------------------------------------------ movable things. Each is built about its own pivot.
moving = {}                         # name: (builder, pivot matrix, parent)


def piece(name, pivot, parent=None, seed=None, uvs=1.0):
    b = Set(name, seed or 100 + len(moving))
    b.uvs = uvs
    moving[name] = (b, pivot, parent)
    return b


# ---- door: hinge on its right side as seen from inside (azimuth 66), opens outwards. Pivot axis: vertical.
HINGE = Matrix.Translation(dat(-DOOR_W / 2 - 0.005, -DOOR_Z, 1.775))
D = piece('Door', HINGE, uvs=1.0)
D.M = HINGE.inverted()
inn = lambda x, z: dat(x, z, 1.645)
WIN = (0.0, 0.33, 0.135)
D.holed(inn, DOOR_W - 0.05, DOOR_H - 0.05, 0.13, *WIN, CREAM, rivet=0.011, rings=(0, 0.3, 0.65, 1))
dl2 = lambda g, r: [dat(x, z, r) for x, z in dense(rrect(DOOR_W - 0.05 + 2 * g, DOOR_H - 0.05 + 2 * g, 0.13 + g, 4), 0.13)]
D.loops([dl2(0, 1.785), dl2(0, 1.655), dl2(-0.012, 1.6455)], [GUN, CREAM])
D.uvs = 0.5
D.panel(DOOR_AZ - 20.4, DOOR_AZ + 20.4, DOOR_Z - 0.625, DOOR_Z + 0.625, lambda z: 1.785, t=0.02, b=0.006, kind=WHITE, rho=0.13, step=7)
D.uvs = 1.0
DW = I(DOOR_AZ, 1.645, DOOR_Z + WIN[1])
D.disc(DW, [(0.185, -0.006), (0.185, 0.014), (0.172, 0.022), (0.148, 0.020), (WIN[2], 0.006), (WIN[2], -0.03), (WIN[2], -0.12)], BRASS, 28, kinds=[BRASS, BRASS, STEEL, RUBBER, GUN, GUN])
for s in (-1, 1):                    # ribs, bolts and hinges
    D.tube([dat(s * 0.42, z, 1.640) for z in (-0.52, 0.0, 0.52)], 0.020, ORANGE, 8, 0, 1)
    for z in (-0.36, 0.36):
        D.box((0.16, 0.05, 0.07), I(DOOR_AZ - math.degrees(s * 0.515 / 1.6), 1.632, DOOR_Z + z), STEEL, 0.012, 0.007)
D.box((0.34, 0.03, 0.34), I(DOOR_AZ, 1.640, DOOR_Z - 0.17) @ R('Y', 45), GREY, 0.03, 0.009)
tp = [dat(x, 0.02 * math.sin(x * 9) - 0.53, 1.636) for x in (-0.30, -0.15, 0, 0.12, 0.22)]
D.belt(tp, (0, 0, 1), 0.055, 0.003, TAPE)
WHEEL = I(DOOR_AZ, 1.585, DOOR_Z - 0.17)
Wh = piece('Door_Wheel', HINGE.inverted() @ WHEEL, 'Door', uvs=1.4)
Wh.ring([Vector((0.150 * math.cos(TAU * j / 24), 0, 0.150 * math.sin(TAU * j / 24))) for j in range(25)], 0.0165, ORANGE, 8)
Wh.disc(T(0, 0.045, 0), [(0.045, 0), (0.045, 0.030), (0.034, 0.055), (0.030, 0.062)], STEEL, 16, cap1=True)
for i in range(3):
    q = R('Y', i * 120 + 90)
    Wh.cyl(q @ Vector((0.03, 0, 0)), q @ Vector((0.145, 0, 0)), 0.011, STEEL, 8, ch=0)
Wh.tube([Vector((0.150 * math.cos(math.radians(a)), 0, 0.150 * math.sin(math.radians(a)))) for a in range(60, 121, 12)], 0.022, TAPE, 8, 0, 1)

# ---- the seed box, 0.56 x 0.40 x 0.40 m
BW, BD_, BH, LH_ = 0.56, 0.40, 0.29, 0.11
S0 = K @ T(0, 0, BOX_Z)
X = piece('Seed_Box_Body', T(), 'Seed_Box', uvs=2.0)
cr = lambda w, d, z, k=0.035: [Vector((x, y, z)) for x, y in rrect(w, d, k, 3)]
X.loops([cr(BW - 0.03, BD_ - 0.03, 0.0), cr(BW, BD_, 0.014), cr(BW, BD_, BH - 0.022), cr(BW + 0.012, BD_ + 0.012, BH - 0.018), cr(BW + 0.012, BD_ + 0.012, BH - 0.001), cr(BW - 0.022, BD_ - 0.022, BH - 0.001), cr(BW - 0.03, BD_ - 0.03, 0.02)],
        [SILVER, SILVER, SILVER, SILVER, RUBBER, GREY], flip=False)
X.uvs = 0.8
X.quad(BW - 0.06, BD_ - 0.06, T(0, 0, 0.022) @ R('X', -90), GREY)
X.quad(BW - 0.05, BD_ - 0.05, T(0, 0, 0.002) @ R('X', 90), SILVER)
X.uvs = 1.6
for x in (-0.14, 0.0, 0.14):       # pressed ribs
    for s in (-1, 1):
        X.box((0.035, 0.010, BH - 0.075), T(x, s * (BD_ / 2 + 0.003), BH / 2 - 0.004), SILVER, 0.0045)
for s in (-1, 1):
    for q in (-1, 1):
        X.box((0.060, 0.060, 0.060), T(s * (BW / 2 - 0.024), q * (BD_ / 2 - 0.024), 0.026), GUN, 0.018)
    X.box((0.052, 0.018, 0.070), T(s * 0.205, -BD_ / 2 - 0.012, BH - 0.045), STEEL, 0.006)       # lower half of the latches
    X.box((0.012, 0.17, 0.085), T(s * (BW / 2 + 0.004), 0, 0.17), GUN, 0.005, 0.005)
    X.tube([Vector((s * (BW / 2 + 0.006), y, z)) for y, z in ((-0.065, 0.185), (-0.065, 0.12), (0.065, 0.12), (0.065, 0.185))], 0.010, RUBBER, 6, 0.02, 2)
    X.tube([Vector((s * (BW / 2 + d), y, 0.175)) for d, y in ((0.004, -0.07), (0.035, -0.07), (0.035, 0.07), (0.004, 0.07))], 0.011, STEEL, 6, 0.02, 2)
# bags of seed: beans, wheat, and the milk vetch in front with its mouth open
def bag(M, w, h, d, label, openm=0.0, k=0):
    top = 0.10 * w
    prof = [(1.0, 0.0, 1.0), (1.06, 0.10, 1.15), (1.03, 0.45, 1.05), (0.97, 0.80, 0.55), (0.95, 1.0, 0.16 + openm)]
    rng = random.Random(k)
    rings = []
    for sx, z, sy in prof:
        rings.append([M @ Vector((x * sx + rng.uniform(-1, 1) * 0.003, y * sy, z * h + rng.uniform(-1, 1) * (0.006 if z == 1.0 else 0.0))) for x, y in dense(rrect(w, d, d * 0.35, 2), 0.06)])
    X.uvs = 1.6
    X.loops(rings, PAPER)
    if openm:
        X.loops([rings[-1], [p + (M.to_3x3() @ Vector((0, 0, -0.030))) for p in rings[-1]]], PAPER, cap=SEED)
    else:                              # folded top
        X.box((w * 0.97, d * 0.30, 0.030), M @ T(0, 0, h), PAPER, 0.006)
    if label:
        X.uvs = 4.2
        s = math.degrees(math.atan2(d * 0.25, h * 0.35))
        lw = w * 0.92
        # the label follows the bulge of the bag
        n, lv, lf = 5, [], []
        zs = [0.10, 0.28, 0.45, 0.62, 0.78]
        dep = lambda z: next(p[2] + (q[2] - p[2]) * (z - p[1]) / (q[1] - p[1]) for p, q in zip(prof, prof[1:]) if p[1] <= z <= q[1])
        for z in zs:
            lv += [(-lw / 2, -d / 2 * dep(z) - 0.0025, z * h), (lw / 2, -d / 2 * dep(z) - 0.0025, z * h)]
        rn, H_ = X.rng.random(), (zs[-1] - zs[0]) * h
        for j in range(4):
            lf.append(([2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2], [(0, (zs[j] - zs[0]) * h), (lw, (zs[j] - zs[0]) * h), (lw, (zs[j + 1] - zs[0]) * h), (0, (zs[j + 1] - zs[0]) * h)], 'f', label, rn, (lw, H_, 0.0)))
        X._add(lv, lf, M)


bag(T(-0.165, 0.055, 0.025) @ R('X', -10) @ R('Z', 5), 0.17, 0.235, 0.10, T_MAME, k=1)
bag(T(0.165, 0.060, 0.025) @ R('X', -9) @ R('Z', -6), 0.17, 0.240, 0.10, T_MUGI, k=2)
bag(T(0.0, 0.110, 0.025) @ R('X', -6), 0.16, 0.225, 0.09, 0, k=3)
RB = T(-0.010, -0.158, 0.205) @ R('X', -64) @ R('Y', -4)
bag(RB, 0.27, 0.215, 0.080, T_RENGE, openm=0.95, k=4)
X.uvs = 1.0
sr = random.Random(12)
X.box((0.50, 0.33, 0.05), T(0, 0, 0.045), PAPER, 0.02)
for i in range(74):                 # small brown seeds at the open mouth and in the fold in front of the bag
    if i < 40:                     # heaped up in the mouth
        u, v = sr.uniform(-1, 1), sr.uniform(-1, 1)
        q = RB @ Vector((u * 0.100, v * 0.030, 0.215 - 0.032 + 0.020 * (1 - u * u) + sr.uniform(0, 0.006)))
    elif i < 52:                   # a few have rolled down the bag
        u = sr.uniform(-0.09, 0.10)
        q = RB @ Vector((u, -0.046, sr.uniform(0.172, 0.212)))
    else:
        q = Vector((sr.uniform(0.13, 0.235), sr.uniform(-0.165, -0.075), 0.078 + sr.uniform(0, 0.010)))
    X.lathe([(0.001, -0.0060), (0.0058, -0.0032), (0.0062, 0.0025), (0.001, 0.0060)], T(*q) @ R('Z', sr.uniform(0, 360)) @ R('X', sr.uniform(0, 180)) @ S(1.35, 0.9, 1), SEED, 7)

LIDP = T(0, BD_ / 2 + 0.004, BH + 0.002)
Ld = piece('Seed_Box_Lid', LIDP, 'Seed_Box', uvs=2.0)
Ld.M = LIDP.inverted() @ T(0, 0, BH)
Ld.loops([cr(BW + 0.012, BD_ + 0.012, 0.001), cr(BW + 0.012, BD_ + 0.012, 0.017), cr(BW, BD_, 0.021), cr(BW, BD_, LH_ - 0.022), cr(BW - 0.040, BD_ - 0.040, LH_)], SILVER, cap=SILVER)
Ld.uvs = 0.8
Ld.loops([cr(BW + 0.012, BD_ + 0.012, 0.001), cr(BW - 0.03, BD_ - 0.03, 0.002), cr(BW - 0.05, BD_ - 0.05, LH_ - 0.02)], GREY, flip=True, cap=GREY)
Ld.uvs = 1.6
for x in (-0.14, 0.0, 0.14):
    Ld.box((0.035, BD_ - 0.12, 0.010), T(x, 0, LH_ + 0.002), SILVER, 0.0045)
for s in (-1, 1):
    Ld.box((0.044, 0.020, 0.052), T(s * 0.205, -BD_ / 2 - 0.014, 0.022), STEEL, 0.006)
    Ld.cyl((s * 0.16 - 0.05, BD_ / 2 + 0.008, 0.0), (s * 0.16 + 0.05, BD_ / 2 + 0.008, 0.0), 0.009, STEEL, 8)
    for q in (-1, 1):
        Ld.box((0.060, 0.060, 0.050), T(s * (BW / 2 - 0.024), q * (BD_ / 2 - 0.024), LH_ - 0.016), GUN, 0.018)
# belts wound round box and shelf, and the same belts open on the empty shelf
def round_box(b, axis, at, g=0.010, w=0.050, extra=0.0):
    """One belt round the box; axis 'x': it runs over the top and under the shelf, 'z': round the sides."""
    if axis == 'x':
        P = [Vector((at + extra * (z - 0.2), y, z)) for y, z in dense([(q[0], q[1] + (BH + LH_) / 2 - 0.025) for q in rrect(BD_ + 0.030 + 2 * g, BH + LH_ + 0.062 + 2 * g, 0.030, 2)], 0.2)]
        b.belt(P, (1, 0, 0), w, 0.006, WEB, close=True)
    else:
        P = [Vector((x, y, at)) for x, y in dense(rrect(BW + 0.030 + 2 * g, BD_ + 0.030 + 2 * g, 0.045, 3), 0.25)]
        b.belt(P, (0, 0, 1), w, 0.006, WEB, close=True)


def buckle(b, M, s=1.0):
    b.box((0.075 * s, 0.020, 0.080 * s), M, STEEL, 0.008)
    b.box((0.040 * s, 0.014, 0.030 * s), M @ T(0, -0.011, 0), ORANGE, 0.005)


So = piece('Straps_On', S0, uvs=1.3)
for x, e in ((-0.215, 0.10), (-0.075, -0.05), (0.075, 0.06), (0.215, -0.10)):
    round_box(So, 'x', x, extra=e)
round_box(So, 'z', 0.115, g=0.017)
round_box(So, 'z', 0.205, g=0.017)
for x, z in ((-0.075, 0.30), (0.215, 0.27)):
    buckle(So, T(x, -BD_ / 2 - 0.036, z))
buckle(So, T(0.055, -BD_ / 2 - 0.042, 0.115) @ R('Y', 90))
Sf = piece('Straps_Off', S0, uvs=1.3)
for s, L in ((-1, 0.0), (1, 0.05)):
    hang = [Vector((s * 0.20 + q[0], q[1], q[2])) for q in ((0, 0.275, 0.49), (0, 0.262, 0.30), (0.01 * s, 0.245, 0.14), (0.02 * s, 0.225, 0.030), (0.03 * s, 0.150, 0.008), (0.045 * s, 0.02, 0.008), (0.05 * s, -0.10, 0.008), (0.05 * s, -0.17 - L * 0.5, 0.009))]
    P = smooth_path(hang, 0.06)
    Sf.belt(P, (1, 0, 0), 0.050, 0.006, WEB)
    buckle(Sf, Matrix.Translation(P[-1] + Vector((0, 0.03, 0.012))) @ R('X', -90))
    P = smooth_path([Vector((s * 0.20 + q[0], q[1], q[2])) for q in ((0, -0.262, -0.035), (0, -0.275, -0.10), (0.01, -0.262, -0.20), (0.015 - 0.01 * s, -0.255, -0.31 - L))], 0.06)
    Sf.belt(P, (1, 0, 0), 0.050, 0.006, WEB)
    Sf.box((0.046, 0.010, 0.050), Matrix.Translation(P[-1]), STEEL, 0.004)
# cargo tag on the right latch: plain back in front, the written side turns up when code turns it by 180 degrees about Y (glTF)
TAGP = T(0.160, -BD_ / 2 - 0.062, 0.215)
tag_poly = [(-0.078, -0.112), (0.078, -0.112), (0.078, -0.026), (0.050, 0.0), (-0.050, 0.0), (-0.078, -0.026)]
for nm, kd in (('Tag', T_TAG), ('Tag_Written', T_TAG7)):
    Tg = piece(nm, TAGP, 'Seed_Box', uvs=3.0)
    Tg.prism(tag_poly, 0.0024, T(0, 0.0012, 0) @ R('X', 90), CARD, 0.0)
    Tg.uvs = 5.0
    Tg.quad(0.144, 0.076, T(0, 0.0014, -0.071) @ R('Z', 180), kd)
    Tg.uvs = 2.0
    Tg.disc(T(0, -0.0012, -0.018), [(0.011, 0), (0.011, 0.002), (0.005, 0.002)], BRASS, 12)
    Tg.disc(T(0, 0.0012, -0.018) @ R('Z', 180), [(0.011, 0), (0.011, 0.002), (0.005, 0.002)], BRASS, 12)
    Tg.tube([(0, 0, -0.018), (0.006, 0.010, 0.020), (0.0, 0.036, 0.060)], 0.0022, CARD, 4, 0.02, 2)

# ---- Bolt's belt, closed round him and open. Pivot: his origin in the berth.
BO = Q @ T(0, BOLT_R, 0)
Ho = piece('Harness_On', BO, uvs=1.3)
BZ, BF = 0.880, -0.300
arcp = [(-0.475, 0.60, 0.91), (-0.395, 0.36, 0.90), (-0.368, 0.10, 0.885), (-0.352, -0.14, BZ), (-0.31, -0.255, BZ), (-0.20, BF, BZ), (0.0, BF - 0.006, BZ), (0.20, BF, BZ), (0.31, -0.255, BZ), (0.352, -0.14, BZ), (0.368, 0.10, 0.885), (0.395, 0.36, 0.90), (0.475, 0.60, 0.91)]
Ho.belt([Vector(p) for p in arcp], (0, 0, 1), 0.062, 0.007, WEB)
BUCK = Vector((0.0, BF - 0.020, BZ))
Ho.disc(Matrix.Translation(BUCK), [(0.052, -0.008), (0.056, 0.004), (0.052, 0.014), (0.036, 0.017), (0.030, 0.012)], STEEL, 20, kinds=[GUN, STEEL, STEEL, GUN])
Ho.disc(Matrix.Translation(BUCK), [(0.030, 0.010), (0.028, 0.020), (0.020, 0.024)], ORANGE, 16, cap1=True)
Hf = piece('Harness_Off', BO, uvs=1.3)
for s in (-1, 1):
    P = smooth_path([Vector((s * q[0], q[1], q[2])) for q in ((0.475, 0.60, 0.91), (0.470, 0.505, 0.885), (0.468, 0.490, 0.78), (0.462, 0.505, 0.62), (0.455, 0.520, 0.44 + 0.05 * s))], 0.07)
    Hf.belt(P, (1, 0, 0), 0.062, 0.007, WEB)
    if s > 0:
        Hf.disc(Matrix.Translation(P[-1] + Vector((0, -0.006, -0.03))), [(0.052, -0.008), (0.056, 0.004), (0.052, 0.014), (0.036, 0.017), (0.030, 0.020)], STEEL, 18, cap0=True, cap1=True, kinds=[GUN, STEEL, STEEL, ORANGE])
    else:
        Hf.box((0.050, 0.010, 0.075), Matrix.Translation(P[-1] + Vector((0, 0, -0.02))), STEEL, 0.004)

# ---- the core, and the cover that hides its socket until the last choice
Co = piece('Core_Body', T(), 'Core', uvs=2.2)
Co.disc(T(), [(0.044, -0.105), (0.060, -0.100), (0.063, -0.090), (0.063, -0.074), (0.052, -0.070)], STEEL, 20, cap0=True)
Co.disc(T(), [(0.052, -0.030), (0.063, -0.026), (0.063, 0.004), (0.058, 0.014), (0.048, 0.016), (0.044, 0.010)], STEEL, 20, kinds=[STEEL, ORANGE, ORANGE, STEEL, GUN])
for i in range(6):
    Co.box((0.012, 0.050, 0.012), R('Y', i * 60) @ T(0.056, 0.050, 0), GUN, 0.003)
for x in (-0.026, 0.026):
    Co.cyl((x, 0.010, 0), (x, -0.030, 0), 0.006, STEEL, 6, ch=0)
Co.cyl((-0.032, -0.030, 0), (0.032, -0.030, 0), 0.008, STEEL, 8)
COVP = SM @ T(0, -0.014, -0.104)
Cv = piece('Socket_Cover', COVP, uvs=2.0)
Cv.M = T(0, 0, 0.104)
Cv.box((0.200, 0.016, 0.205), T(), CREAM, 0.007, 0.006)
Cv.box((0.060, 0.020, 0.024), T(0, -0.012, 0.074), STEEL, 0.005)
for x in (-0.06, 0.06):
    Cv.cyl((x - 0.02, 0, -0.103), (x + 0.02, 0, -0.103), 0.010, STEEL, 8)

# ---- orange paint rubbed off on the column in the crash: thin flakes on both sides of Mira's face
Sc = piece('Scuff', T(), uvs=1.0)
sr = random.Random(3)
for c0, z0, n in ((-64, 1.125, 9), (68, 1.07, 11)):
    for i in range(n):
        a, z = c0 + sr.gauss(0, 9), min(1.225, max(1.005, z0 + (i / (n - 1) - 0.5) * 0.21 + sr.gauss(0, 0.012)))
        big = math.exp(-((i / (n - 1) - 0.5) / 0.30) ** 2)
        L, h_, sl = 0.05 + 0.10 * big * sr.uniform(0.6, 1.15), 0.006 + 0.022 * big * sr.uniform(0.5, 1.2), sr.uniform(-0.10, 0.04)
        m, V_, F_ = 9, [], []
        for j in range(m + 1):
            u = j / m
            wd = h_ * (math.sin(math.pi * (0.08 + 0.80 * u)) ** 0.6) * sr.uniform(0.55, 1.15) if 0 < j < m else 0.0005
            aa, o = a + math.degrees((u - 0.5) * L / SH), sr.uniform(-0.15, 0.15) * h_
            for q in (-1, 1):
                V_.append((aa, z + o + sl * u * L + q * wd / 2))
        pts = [(C @ pol(x, SH + 0.0012, y)) for x, y in V_]
        for j in range(m):
            ids = [2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1]
            F_.append((ids, [(V_[q][0] * 0.0032 + 9, V_[q][1]) for q in ids], 'f', SCUFF, sr.random(), (99, 99, 0)))
        Sc._add(pts, F_, T())

# ---- a hex nut on a strip of cloth by the porthole: shows whether the ship falls, floats or shakes. Pivot: its hook.
CHP = Matrix.Translation(pol(-20.5, rw(2.20) - 0.075, 2.235)) @ R('Z', -20)
B.uvs = 1.2
B.tube([pol(-20.5, rw(2.28), 2.285), pol(-20.5, rw(2.20) - 0.070, 2.27), CHP.translation], 0.007, STEEL, 6, 0.03, 2)
Ch = piece('Charm', CHP, uvs=1.6)
Ch.tube([(0, 0, 0), (0, 0, -0.17)], 0.0028, CARD, 4, 0, 1)
nut = [(0.040 * math.cos(math.radians(a)), 0.040 * math.sin(math.radians(a))) for a in range(0, 360, 60)]
M = T(0, 0.011, -0.205) @ R('X', 90) @ R('Z', 30)
o_, i_ = [M @ Vector((x, y, 0)) for x, y in nut], [M @ Vector((x * 0.5, y * 0.5, 0)) for x, y in nut]
up_ = M.to_3x3() @ Vector((0, 0, 0.022))
Ch.loops([i_, o_, [p + up_ for p in o_], [p + up_ for p in i_], i_], BRASS)
Ch.belt([(0, 0, -0.240), (0.004, 0.004, -0.29), (-0.002, -0.004, -0.345)], (1, 0, 0), 0.026, 0.002, MUSTARD)
Ch.belt([(0, 0, -0.238), (0.022, -0.004, -0.28), (0.030, 0.003, -0.32)], (0.9, 0, 0.35), 0.022, 0.002, NAVY)

# ---- the thin line from ship to Bolt after he gave his core: column foot, floor, up to his pack
Li = piece('Lifeline', T(), uvs=0.8)
bp = lambda x, y, z: BO @ Vector((x, y, z))          # Bolt space in the berth: y = +back
Li.tube(smooth_path([pol(80, 0.262, 0.20), pol(82, 0.36, 0.15), pol(88, 0.50, 0.045), pol(97, 0.74, 0.030), pol(108, 1.02, 0.030), pol(117, 1.20, 0.05), bp(0.62, 0.72, 0.25), bp(0.60, 0.66, 0.55), bp(0.50, 0.66, 0.80), bp(0.33, 0.62, 0.90)], 0.06), 0.0125, ORANGE, 7, 0, 1)
Li.cyl(bp(0.36, 0.62, 0.90), bp(0.27, 0.62, 0.90), 0.026, STEEL, 10)
Li.cyl(pol(80, 0.235, 0.20), pol(80, 0.285, 0.198), 0.026, STEEL, 10)
B.uvs = 1.0
B.lathe([(0.034, 0), (0.034, 0.012), (0.024, 0.016)], polM(80, 0.272, 0.20) @ AX, GUN, 12, cap1=True)


# ------------------------------------------------------------------ unlit things
def raw_mesh(name, verts, faces, uvs, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array([uvs[i] for f in faces for i in f], 'f').ravel())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def round_face(M, prof, n, u=None):
    """Lathe towards the viewer as (verts, faces, uvs). u: fixed texture u (the lamp's number), v = radius 0..1; else planar 0..1."""
    V, F, U = [], [], []
    rr = max(r for r, _ in prof)
    for r, y in prof:
        for i in range(n):
            a = TAU * i / n
            V.append(M @ Vector((r * math.cos(a), -y, r * math.sin(a))))
            U.append((u, r / rr) if u is not None else (0.5 + 0.5 * r / rr * math.cos(a), 0.5 + 0.5 * r / rr * math.sin(a)))
    for j in range(len(prof) - 1):
        F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    F.append(tuple((len(prof) - 1) * n + i for i in range(n)))
    return V, F, U


def collect(name, items):
    V, F, U = [], [], []
    for v, f, u in items:
        b = len(V)
        V, F, U = V + v, F + [tuple(b + i for i in q) for q in f], U + u
    return raw_mesh(name, V, F, U)


glow = {}
glow['Lamps'] = (collect('Lamps', [round_face(lamp_frame(i), [(LENS, 0.018), (LENS * 0.8, 0.032), (LENS * 0.45, 0.042), (0.01, 0.045)] if i != JAR else [(0.060, 0.030), (0.060, 0.125), (0.052, 0.145), (0.03, 0.152)], 16, (i + 0.5) / 12) for i in range(12)]), 'Lamp', T(), None)
glow['Screen'] = (raw_mesh('Screen', [(-0.255, 0, -0.135), (0.255, 0, -0.135), (0.255, 0, 0.135), (-0.255, 0, 0.135)], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)]), 'Screen', SCREEN_M, None)
glow['Lamp_Red'] = (collect('Lamp_Red', [round_face(T(), [(0.014, -0.002), (0.012, 0.008), (0.005, 0.013)], 10)]), 'Lamp_Red', RED_AT, None)
glow['Porthole_Glass'] = (collect('Porthole_Glass', [round_face(T(), [(PORT_R, 0.0)], 32)]), 'Glass', I(PORT[0], 1.53, PORT[1]), None)
glow['Door_Glass'] = (collect('Door_Glass', [round_face(T(), [(WIN[2] + 0.004, 0.0)], 20)]), 'Glass', HINGE.inverted() @ I(DOOR_AZ, 1.72, DOOR_Z + WIN[1]), 'Door')
cg = [round_face(T(), [(0.050, -0.072), (0.050, -0.028)], 18, 0.5), round_face(T(), [(0.044, 0.010), (0.034, 0.013)], 18, 0.5)]
glow['Core_Glow'] = (collect('Core_Glow', cg), 'Core_Glow', T(), 'Core')

# ------------------------------------------------------------------ meshes, hidden faces, atlas
static = B.obj()
obs = {n: b.obj() for n, (b, _, _) in moving.items()}
print('PART', 'static', tris(static), 'tris')
for n, o in obs.items():
    print('PART', n, tris(o), 'tris', flush=True)
bpy.context.view_layer.update()
views = [pol(a + 11, r, z) for r, n, zs in ((0.55, 10, (0.35, 1.3, 2.0)), (0.80, 12, (0.12, 0.9, 1.6)), (1.05, 14, (0.45, 1.2, 1.75, 2.6)), (1.36, 18, (0.15, 0.7, 1.2, 1.7))) for z in zs for a in [360 * i / n for i in range(n)]]
views += [pol(a, 0.45, 3.0) for a in range(0, 360, 60)]
if 'nocull' not in A:
    k = np.empty(len(static.data.polygons) * 3, 'f')
    static.data.attributes['A'].data.foreach_get('vector', k)
    k = np.round(k.reshape(-1, 3)[:, 0]).astype(int)
    drop_faces(static, {i for i in hidden(static, [static], views) if k[i] not in (SEAM, DARK, PAD, CREAM, FLOOR) or static.data.polygons[i].area < 0.004})
allobs = [static] + list(obs.values())
pack_tight(allobs, RES)

# ------------------------------------------------------------------ lettering
SHEET = 1024
CELLS = {PLATE: (0, 0, 1, 0.44), T_RENGE: (0, 0.44, 0.60, 0.80), T_MAME: (0.60, 0.44, 0.80, 0.70), T_MUGI: (0.80, 0.44, 1.0, 0.70), T_TAG: (0, 0.80, 0.25, 1.0), T_TAG7: (0.25, 0.80, 0.50, 1.0)}


def glyphs(text, size, hand, seed, lines=1.25):
    """Triangles of a text in em units, optionally shaken like handwriting. Returns a list of (3, 2) arrays, centred."""
    font = bpy.data.fonts.load(os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts', 'Noto Sans CJK Regular.woff2'), check_existing=True)
    out, rng = [], random.Random(seed)
    for li, line in enumerate(text.split('\n')):
        x = 0.0
        row = []
        for ch in line:
            if ch in ' \u3000':
                x += 0.35 if ch == ' ' else 0.6
                continue
            cu = bpy.data.curves.new('t', 'FONT')
            cu.font, cu.body, cu.resolution_u = font, ch, 4
            ob = bpy.data.objects.new('t', cu)
            bpy.context.scene.collection.objects.link(ob)
            bpy.context.view_layer.update()
            me = ob.to_mesh()
            me.calc_loop_triangles()
            P = np.array([v.co[:2] for v in me.vertices])
            t = [tuple(q.vertices) for q in me.loop_triangles]
            ob.to_mesh_clear()
            bpy.data.objects.remove(ob)
            w = P[:, 0].max() - P[:, 0].min()
            P[:, 0] -= P[:, 0].min()
            if hand:
                a = math.radians(rng.uniform(-7, 5))
                k = rng.uniform(0.90, 1.08)
                c = P.mean(0)
                D_ = (P - c) * [k, k * rng.uniform(0.94, 1.06)]
                P = np.stack([D_[:, 0] * math.cos(a) - D_[:, 1] * math.sin(a), D_[:, 0] * math.sin(a) + D_[:, 1] * math.cos(a)], 1) + c + [0, rng.uniform(-0.025, 0.025)]
                for n_, (f1, am) in enumerate(((3.1, 0.030), (6.7, 0.012))):
                    ph = rng.uniform(0, 9)
                    P = P + am * np.stack([np.sin(P[:, 1] * f1 * 1.7 + ph), np.sin(P[:, 0] * f1 * 1.5 + ph * 2)], 1)
            row += [(P + [x, 0])[list(q)] for q in t]
            x += w + (0.10 if not hand else 0.05)
        out += [q - [x / 2, li * lines] for q in row]
    allp = np.concatenate(out)
    lo, hi = allp.min(0), allp.max(0)
    return [(q - (lo + hi) / 2) * size / (hi[0] - lo[0]) for q in out]


def lettering():
    """One mask with every text of the cabin; each cell keeps its part's proportions, so letters are not stretched."""
    ss_ = 2
    n = SHEET * ss_
    img = np.zeros((n, n), 'f')
    # cell -> (width/height of the part in metres, [(text, its width as share of the cell's, x, y, hand, seed)])
    J = {PLATE: (0.250 / 0.110, [('船内AI', 0.42, 0, 0.54, False, 0), ('MIRA', 0.72, 0, -0.32, False, 0)]),
         T_RENGE: (0.2484 / (0.68 * 0.215), [('れんげ', 0.66, -0.02, 0.36, True, 4), ('土をなおす花', 0.86, 0.02, -0.50, True, 9)]),
         T_MAME: (0.1564 / (0.68 * 0.235), [('豆', 0.58, 0, 0, True, 5)]), T_MUGI: (0.1564 / (0.68 * 0.24), [('麦', 0.60, 0, 0, True, 6)]),
         T_TAG: (0.144 / 0.076, [('6号', 0.30, -0.31, 0.04, True, 2), ('→', 0.15, -0.015, 0.0, True, 3)]),
         T_TAG7: (0.144 / 0.076, [('6号', 0.30, -0.31, 0.04, True, 2), ('→', 0.15, -0.015, 0.0, True, 3), ('7号', 0.32, 0.29, -0.02, True, 21)])}
    for kd, (asp, items) in J.items():
        x0, y0, x1, y1 = [q * n for q in CELLS[kd]]
        for text, size, dx, dy, hand, seed in items:
            for q in glyphs(text, 1.0, hand, seed):
                p = np.stack([x0 + (0.5 + dx + q[:, 0] * size) * (x1 - x0), y0 + (0.5 + dy * 0.5 * 1.0 + q[:, 1] * size * asp) * (y1 - y0)], 1)
                a, b, c = p
                lo, hi = np.floor(p.min(0)).astype(int).clip(0), np.ceil(p.max(0)).astype(int).clip(0, n)
                if (hi <= lo).any():
                    continue
                yy, xx = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]] + 0.5
                d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if abs(d) < 1e-9:
                    continue
                s = ((b[0] - a[0]) * (yy - a[1]) - (b[1] - a[1]) * (xx - a[0])) / d
                r = ((xx - a[0]) * (c[1] - a[1]) - (yy - a[1]) * (c[0] - a[0])) / d
                img[lo[1]:hi[1], lo[0]:hi[0]][(s >= -1e-3) & (r >= -1e-3) & (s + r <= 1.002)] = 1
    # brush: thicken and round the strokes, each cell by its own amount
    for kd, (x0, y0, x1, y1) in CELLS.items():
        c = (slice(int(y0 * n), int(y1 * n)), slice(int(x0 * n), int(x1 * n)))
        src, k = img[c].copy(), {PLATE: 4, T_RENGE: 9, T_MAME: 6, T_MUGI: 4}.get(kd, 4)
        for dx in range(-k, k + 1):
            for dy in range(-k, k + 1):
                if dx * dx + dy * dy <= k * k + 1:
                    img[c] = np.maximum(img[c], np.roll(np.roll(src, dx, 1), dy, 0))
    img = img.reshape(SHEET, ss_, SHEET, ss_).mean((1, 3))
    im = bpy.data.images.new('lettering', SHEET, SHEET)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.repeat(img[..., None].astype('f'), 4, 2).ravel())
    im.update()
    im.pack()
    return im


# ------------------------------------------------------------------ bake
maps = {}
if 'maps' in A:
    maps['Cabin'] = {k: os.path.join(A['maps'], f'cabin_{k}.png') for k in ('color', 'orm', 'normal')}
elif 'geo' not in A:
    TXT = lettering()
    if 'letters' in A:
        TXT.filepath_raw, TXT.file_format = os.path.join(TMP, 'letters.png'), 'PNG'
        TXT.save()
    mat = paint_material(TXT, (0, 1, 0, 1), bevel=0.006, ao=0.55, ao_small=0.05, deep=1)
    nt = mat.node_tree
    code = 'shader m(vector LOC = 0, vector A = 0, vector D = 1, output vector UV = 0) {\n  int k = (int)floor(A[0] + 0.5); UV = vector(-1, -1, 0); float x = LOC[0] / D[0], y = LOC[1] / D[1];\n'
    for kd, (x0, y0, x1, y1) in CELLS.items():
        code += f'  if (k == {kd}) UV = vector({x0} + x * {x1 - x0}, {y0} + y * {y1 - y0}, 0);\n'
    for node in nt.nodes:
        if node.type == 'SCRIPT' and node.name != 'UBER':
            t = bpy.data.texts.new('cells.osl')
            t.write(code + '}')
            node.script = t
            node.update()
            for l in nt.nodes['UBER'].inputs:
                if l.name in ('LOC', 'A', 'D'):
                    nt.links.new(l.links[0].from_socket, node.inputs[l.name])
            nt.links.new(node.outputs[0], next(q for q in nt.nodes if q.type == 'TEX_IMAGE').inputs[0])
    nt.nodes['UBER'].inputs['Scale'].default_value = 1.4
    for i, o in enumerate(obs.values()):           # what comes and goes must not darken what stands behind it
        o.location = (6 + 3 * i, 0, 0)
    for o, *_ in glow.values():
        o.hide_render = True
    # OSL reads world positions: only the static set uses them (rays, rug), so moving the pieces apart is harmless
    maps['Cabin'] = bake(allobs, mat, 'cabin', RES, TMP, SPP)
    for o in obs.values():
        o.location = (0, 0, 0)

# ------------------------------------------------------------------ scene graph
root = empty('Cabin')


def node(name, M, parent):
    e = empty(name, parent=parent)
    e.rotation_mode = 'QUATERNION'
    e.location, e.rotation_quaternion = M.to_translation(), M.to_quaternion()
    return e


groups = {'Seed_Box': node('Seed_Box', S0, root), 'Core': node('Core', SM @ T(0, -0.006, 0), root)}
final_material(static, 'Cabin')
static.parent = root
for n, (b, M, par) in moving.items():
    o = obs[n]
    o.name = n + '_Mesh'
    groups[n] = node(n, M, groups[par] if par else root)
    final_material(o, 'Cabin')
    o.parent = groups[n]
for n, (o, m, M, par) in glow.items():
    final_material(o, m)
    if M == Matrix.Identity(4) and n != 'Core_Glow':
        o.parent = root
        continue
    o.name = n + '_Mesh'
    groups[n] = node(n, M, groups[par] if par else root)
    o.parent = groups[n]
for i in range(12):
    node('Lamp_%02d' % i, lamp_frame(i) @ T(0, -0.05, 0), root)
P = {'Bolt_Berth': BO, 'Bolt_Insert': C @ T(0, -0.74, 0) @ R('Z', 180), 'Bolt_Hug': C @ T(0, -0.665, 0) @ R('Z', 180), 'Bolt_Window': T(*pol(0, 0.92, 0)), 'Bolt_Door': T(*pol(DOOR_AZ, 0.92, 0)) @ R('Z', DOOR_AZ),
     'Keeper': T(*KEEP) @ R('Z', 230 + 180), 'Socket': SM, 'Porthole': PM, 'Buckle': BO @ T(*BUCK)}
for n, M in P.items():
    node(n, M, root)
for i, a in enumerate(GRIPS):
    node('Grip_%d' % (i + 1), I(a, RAIL_R, RAIL_Z), root)
bpy.context.view_layer.update()
total = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        total += tris(o)
print('TOTAL', total, 'tris')
if 'geo' in A:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'cabin_geo.blend'))
else:
    dst = os.path.join(GAME_OUT, 'cabin.glb')
    export(dst, maps, TMP, {'color': (RES, int(A.get('q', 62))), 'orm': (RES // 2, 50), 'normal': (RES // 2, 66)},
           emissive={'Lamp': (1, 0.62, 0.26), 'Screen': (0.35, 0.2, 0.08), 'Lamp_Red': (1, 0.12, 0.05), 'Core_Glow': (1, 0.45, 0.10), 'Glass': (0, 0, 0)})
    # the panes are see-through: code gives them rain, soot and light
    d = open(dst, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    js = json.loads(d[20:20 + n])
    for m in js['materials']:
        if m['name'] == 'Glass':
            m.pop('emissiveFactor', None)
            m.pop('extensions', None)
            m['alphaMode'], m['pbrMetallicRoughness'] = 'BLEND', {'baseColorFactor': [0.75, 0.86, 0.9, 0.05], 'metallicFactor': 0, 'roughnessFactor': 0.08}
    jb = json.dumps(js, separators=(',', ':')).encode()
    jb += b' ' * (-len(jb) % 4)
    rest = d[20 + n:]
    with open(dst, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, 20 + len(jb) + len(rest)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + rest)
    print('CABIN', dst, os.path.getsize(dst), 'bytes')
