"""Shared by game_rocket.py and game_parts.py, on top of lib_hard.py: rounded hull plates, extra surface kinds, the
game's livery, culling from all sides, and the four repair parts (carried by Bolt and shown installed on the rocket).

Blender space is Z up and -Y is the front (+Z in glTF). Azimuths run from the front towards +X.
"""
import re
import lib_hard as LH
from lib_hard import *

GAME_OUT = args().get('out') or os.path.join(ROOT, 'src', 'assets', 'models')
# extra kinds: factory-fresh paint and metal, and wire colours
NEW_WHITE, NEW_ORANGE, RED, YELLOW, SKY, NEW_STEEL = range(30, 36)
GOLD = 36  # crumpled insulation foil
SEAM = 37  # what shows in the gaps between hull plates: dusty sealant, not black


def patch(old, new, count=1):
    """Change one place of the paint shader; fails loudly when lib_hard.py moves on."""
    assert LH.UBER_OSL.count(old) >= 1, old
    LH.UBER_OSL = LH.UBER_OSL.replace(old, new, count)


def game_paint(up=(0, 0, 1), ground=0.0, core=(1.33, 1.71), livery='', scorch=None, soot=(3.0, 4.7)):
    """Adapts UBER_OSL. up, ground: which way is up and where the soil lies in model space; core: radii of the dark engine core;
    livery: OSL lines that set o (orange) from az, zz, aa; scorch: (x, y, z, r) of a burnt hole."""
    patch("  if (Deep > 0) {  // rocket: darker structure", '''
  int fresh = kind >= 30;
  if (kind == 30) { base = color(0.74, 0.72, 0.67); rough = 0.40; paint = 1; wear = 0; }
  else if (kind == 31) { base = color(0.68, 0.20, 0.022); rough = 0.36; paint = 1; wear = 0; }
  else if (kind == 32) { base = color(0.235, 0.075, 0.066); rough = 0.65; wear = 0.4; }
  else if (kind == 33) { base = color(0.34, 0.245, 0.10); rough = 0.65; wear = 0.4; }
  else if (kind == 34) { base = color(0.075, 0.115, 0.235); rough = 0.65; wear = 0.4; }
  else if (kind == 35) { base = color(0.70, 0.67, 0.62); metal = 0.95; rough = 0.24; wear = 0; }
  else if (kind == 36) { base = color(0.72, 0.42, 0.13); metal = 0.95; rough = 0.30; wear = 0.2; ht += 0.010 * fabs(noise("perlin", p * 17)) + 0.006 * fabs(noise("perlin", p * 41)); }
  else if (kind == 37) { base = color(0.105, 0.096, 0.086) * (1 + 0.8 * noise("perlin", p * 2.3)); rough = 0.9; wear = 0; }
  color clean0 = base; float rough0 = rough, metal0 = metal;
  if (Deep > 0) {  // rocket: darker structure''')
    patch('  float aoa = mix(1, AOL, 0.35);', '''  if (fresh) { base = mix(base, clean0, 0.78); rough = mix(rough, rough0, 0.8); metal = mix(metal, metal0, 0.9); }
  float aoa = mix(1, AOL, 0.35);''')
    a = LH.UBER_OSL.index('    if (aa > -113'); b = LH.UBER_OSL.index('    // big flaked losses')
    LH.UBER_OSL = LH.UBER_OSL[:a] + livery + LH.UBER_OSL[b:]
    if livery:  # sheet metal is never quite flat: soft dents that bend the reflections
        patch('  // ---- plate features', '  if (hull) ht += 0.020 * fbm(p * 1.3, 2) + 0.0035 * noise("perlin", p * 7.0);\n  // ---- plate features')
        # stains on the hull: grey dirt instead of brown, half as strong, and running down only from a plate's upper seam;
        # on the torn tail plates (azimuth 180, under the band) a quarter, or they read as weathered boards
        patch('    float stm = ss(0.08, 0.32, st)', '''    float az_ = fabs(degrees(atan2(p[0], -p[1])));
    float tail = hull && az_ > 156 && p[2] < 4.21;
    float below = h < 90 ? h - lv : 0.35;
    float run = hull ? mix(0.15, 1, 1 - ss(0.05, 0.8, below)) * (tail ? 0.30 : 0.80) : 1;
    color grime = hull ? color(0.52, 0.50, 0.475) : color(0.55, 0.42, 0.30);
    float stm = run * ss(0.08, 0.32, st)''')
        patch('base * color(0.55, 0.42, 0.30), stm', 'base * grime, stm')
        patch('float s2m = ss(0.10, 0.27, s2);', 'float s2m = ss(0.10, 0.27, s2) * run;')
        patch('base * color(0.42, 0.31, 0.22), s2m', 'base * (hull ? color(0.40, 0.385, 0.37) : color(0.42, 0.31, 0.22)), s2m')
        patch('ss(0.54, 0.60, l2) *', '(hull ? 0.7 : 1) * ss(0.54, 0.60, l2) *')
        # each plate its own white, in clear steps; dirt lies cool and grey under seams and rivets on every side of the ship
        patch('(rnd - 0.5) * 0.12;', '(hull ? (floor(rnd * 4.99) / 4 - 0.5) * 0.25 : (rnd - 0.5) * 0.12);')
        patch('    base = mix(base, base * color(0.40, 0.26, 0.16), rivGrime * 0.75);', '''    if (hull) {
      float un = (1 - ss(0.02, 0.46, below)) * ss(-0.24, 0.08, fbm(point(pr[0] * 5, pr[1] * 5, pr[2] * 1.2), 4)), sd = ss(0.03, 0.24, fbm(pr * vector(3.1, 3.1, 1.1) + 21.0, 5));
      base = mix(base, base * color(0.36, 0.355, 0.35), max(un * 0.85, sd * 0.55) * (1 - 0.7 * letter) * (tail ? 0.6 : 1)); rough += 0.10 * un;
    }
    base = mix(base, base * (hull ? color(0.36, 0.345, 0.33) : color(0.40, 0.26, 0.16)), rivGrime * 0.75);''')
        patch('base = mix(base, color(0.030, 0.021, 0.014), g * 0.62', 'base = mix(base, hull ? color(0.070, 0.064, 0.058) : color(0.030, 0.021, 0.014), g * (hull ? 0.30 + 0.40 * ss(-0.12, 0.2, nM + nL) : 0.62)')
        # lettering keeps its strokes: worn thin in places, never gone
        patch('float tx = Txt * (1 - ss(0.20, 0.26, fbm(p * 9.0, 6))) * (1 - 0.40', 'letter = Txt; float tx = Txt * (1 - 0.55 * ss(0.24, 0.32, fbm(p * 9.0, 6))) * (1 - 0.25')
        patch('  // ---- livery:', '  float letter = 0;\n  // ---- livery:')
        patch('    chip *= min(1, wear);', '    chip *= min(1, wear) * (1 - 0.9 * letter);')
        patch(' * run;', ' * run * (1 - 0.6 * letter);')
        patch('mix(0.42, 1, AOL) : AOL', 'mix(0.42, 1, AOL) : kind == 37 ? 0.6 : AOL')
    u = 'vector(%f, %f, %f)' % tuple(up)
    patch('ss(0.0, 0.9, p[2] * Scale + nM * 0.5)', f'ss(0.0, 0.9, (dot(vector(p), {u}) - {ground:f}) * 1.15 + nM * 0.5)')
    patch('Nw[2]', f'dot(Nw, {u})')
    patch('ss(1.75, 2.25, hypot(p[0], p[1]))', 'ss(%f, %f, hypot(p[0], p[1]))' % core)
    patch('ss(4.1, 5.4, p[2] + Drop', 'ss(%f, %f, p[2]' % soot)
    if scorch:
        patch('  base = mix(base, color(0.028, 0.022, 0.017), so * 0.8);', '''  { float hd = distance(p, point(%f, %f, %f)) / %f + 0.35 * nM + 0.25 * nF; so = max(so, 1.15 * (1 - ss(0.9, 1.9, hd)));
    if (hull) base = mix(base, base * color(0.55, 0.36, 0.22), 0.8 * (1 - ss(1.2, 2.7, hd + nL))); }
  base = mix(base, color(0.028, 0.022, 0.017), so * 0.8);''' % scorch)


class Shape(Builder):
    """Builder with a hull plate that has rounded corners and follows a curved profile."""

    def _add(self, verts, faces, M, dens={}):
        """Long strips (hoses, pipes) are cut into 1.2 m islands, or the packer could not fill the atlas."""
        faces = [(f[0], f[1], ('s', int(min(q[1] for q in f[1]) / 1.2)) if f[2] == 's' and f[5][1] > 1.8 else f[2], *f[3:]) for f in faces]
        super()._add(verts, faces, M, dens)

    def ring(self, pts, r, kind, n=7):
        """Closed ring of round stock through the points."""
        self.tube(pts, r, kind, n, 0, 1, caps=False)

    def panel(self, a0, a1, z0, z1, rf, t=0.05, b=0.007, kind=HULL, rivet=0.012, step=4.0, off=0.0, rho=0.05, zstep=0.45, gap=0.003, bulge=0.0):
        at = lambda z, a: z(a) if callable(z) else z
        am = (a0 + a1) / 2
        rm = rf((at(z1, am) + at(z0, am)) / 2)
        ga = math.degrees(gap / rm)
        a0, a1 = a0 + ga, a1 - ga
        W = math.radians(a1 - a0) * rm
        rho = min(rho, W * 0.4)
        n = max(1, round((a1 - a0) / step))
        xs = sorted({0.0, rho * 0.25, rho} | {rho + (W - 2 * rho) * i / n for i in range(n + 1)} | {W - rho, W - rho * 0.25, W})
        xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 1e-5]
        nx = len(xs) - 1
        tall = max(at(z1, a0 + (a1 - a0) * x / W) - at(z0, a0 + (a1 - a0) * x / W) for x in xs)
        nz = max(1, round(tall / zstep))
        rnd, V, F = self.rng.random(), [], []

        def pt(i, j, inset, dr):
            x = xs[i]
            d = min(x, W - x, rho)
            c = rho - math.sqrt(max(0.0, rho * rho - (rho - d) ** 2))
            a = a0 + (a1 - a0) * min(max(x, inset * b), W - inset * b) / W
            lo, hi = at(z0, a), at(z1, a)
            zz = lo + gap + c + inset * b + (hi - lo - 2 * (gap + c + inset * b)) * j / nz
            bl = bulge * math.sin(math.pi * x / W) * math.sin(math.pi * j / nz)
            return pol(a, rf(zz) + off + dr + bl, zz), (x, zz - lo)
        uvq, idx = [], {}

        def vert(i, j, k):
            key = (i, j, k)
            if key not in idx:
                p, q = pt(i, j, *((1, 0), (0, -b), (0, -t))[k])
                idx[key] = len(V)
                V.append(p)
                uvq.append(q)
            return idx[key]
        H = 99.0 if callable(z0) or callable(z1) else at(z1, am) - at(z0, am)
        dm = (W, H, rivet)
        for j in range(nz):
            for i in range(nx):
                ids = [vert(i, j, 0), vert(i + 1, j, 0), vert(i + 1, j + 1, 0), vert(i, j + 1, 0)]
                F.append((ids, [uvq[q] for q in ids], 'f', kind, rnd, dm))
        loop = [(i, 0) for i in range(nx)] + [(nx, j) for j in range(nz)] + [(i, nz) for i in range(nx, 0, -1)] + [(0, j) for j in range(nz, 0, -1)]
        L = 0.0
        for m in range(len(loop)):
            p, q = loop[m], loop[(m + 1) % len(loop)]
            c = [vert(*p, 1), vert(*q, 1), vert(*q, 0), vert(*p, 0)]
            F.append((c, [uvq[x] for x in c], 'f', kind, rnd, dm))
            c = [vert(*p, 2), vert(*q, 2), vert(*q, 1), vert(*p, 1)]
            e = (Vector(V[c[0]]) - Vector(V[c[1]])).length
            F.append((c, [(L, 0), (L + e, 0), (L + e, t), (L, t)], 'e', kind, rnd, (99, 99, 0.0)))
            L += e
        self._add(V, F, T(), {'e': 0.4})

    def ribbed(self, pts, r, kind=HOSE, n=8, rib=0.12, step=0.05):
        self.tube(smooth_path(pts, step), r, kind, n, 0, 1, rib=rib, ribstep=step)


def hidden(ob, occluders, views):
    """Indices of the faces of ob that none of the viewpoints can see."""
    from mathutils.bvhtree import BVHTree
    V, F = [], []
    for o in occluders:
        b = len(V)
        V += [o.matrix_world @ v.co for v in o.data.vertices]
        F += [[b + i for i in p.vertices] for p in o.data.polygons]
    bvh = BVHTree.FromPolygons(V, F)
    me, mw = ob.data, ob.matrix_world
    views = [Vector(v) for v in views]
    dead, order = set(), list(range(len(views)))
    for p in me.polygons:
        n, c = (mw.to_3x3() @ p.normal).normalized(), mw @ p.center
        pts = [c] + [c.lerp(mw @ me.vertices[i].co, 0.85) for i in p.vertices[:6]]
        seen = False
        for k, vi in enumerate(order):
            if n.dot(views[vi] - c) <= 0:
                continue
            for q in pts:
                d = views[vi] - q
                if bvh.ray_cast(q + n * 0.0015, d.normalized(), d.length)[0] is None:
                    seen = True
                    break
            if seen:
                order.insert(0, order.pop(k))
                break
        if not seen:
            dead.add(p.index)
    return dead


def drop_faces(ob, dead):
    before = tris(ob)
    activate([ob])
    me = ob.data
    me.vertices.foreach_set('select', [False] * len(me.vertices))
    me.edges.foreach_set('select', [False] * len(me.edges))
    me.polygons.foreach_set('select', [i in dead for i in range(len(me.polygons))])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.delete(type='FACE')
    bpy.ops.object.mode_set(mode='OBJECT')
    print('CULL', ob.name, before, '->', tris(ob), flush=True)


def parts_by_area(ob):
    """Connected parts of a mesh (split along hard edges counts as one): list of (area, face indices), biggest first."""
    me = ob.data
    parent = list(range(len(me.vertices)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for p in me.polygons:
        a = find(p.vertices[0])
        for i in p.vertices[1:]:
            parent[find(i)] = a
    out = {}
    for p in me.polygons:
        q = out.setdefault(find(p.vertices[0]), [0.0, []])
        q[0] += p.area
        q[1].append(p.index)
    return sorted(out.values(), key=lambda q: -q[0])


# ------------------------------------------------------------------ the four repair parts
# Each builder call draws the part centred on the origin of matrix M, at the size Bolt carries it.
def pump(B, M):
    """Fuel pump: a fat orange motor with steel end caps, a volute and an outlet elbow. About 0.5 x 0.5 x 0.55 m, axis Z."""
    k = B.M
    B.M = k @ M
    B.lathe([(0.10, -0.27), (0.215, -0.27), (0.235, -0.25), (0.235, -0.19), (0.215, -0.18), (0.215, 0.12), (0.235, 0.13), (0.235, 0.20), (0.215, 0.22), (0.12, 0.235), (0.11, 0.29), (0.001, 0.29)],
            T(), NEW_ORANGE, 28, cap0=True, kinds=[NEW_STEEL, NEW_STEEL, NEW_STEEL, GUN, NEW_ORANGE, GUN, NEW_STEEL, NEW_STEEL, NEW_STEEL, GUN, NEW_STEEL])
    for i in range(12):  # cooling fins
        B.box((0.020, 0.032, 0.24), R('Z', i * 30 + 15) @ T(0, -0.224, -0.03), NEW_ORANGE, 0.005)
    for i in range(8):
        B.bolt(R('Z', i * 45) @ T(0, -0.175, 0.222), 0.016, 0.018, GUN)
    B.box((0.15, 0.04, 0.12), T(0, -0.245, 0.02), NEW_WHITE, 0.012, 0.006)  # name plate
    B.box((0.09, 0.012, 0.03), T(0, -0.267, 0.035), GUN, 0.003)
    # outlet elbow and flange on the side, inlet at the bottom
    B.tube([(0.18, 0, -0.10), (0.33, 0, -0.10), (0.33, 0, 0.16)], 0.052, NEW_STEEL, 12, 0.09, 4)
    for z in (0.10, 0.155):
        B.lathe([(0.05, 0), (0.085, 0), (0.09, 0.006), (0.09, 0.028), (0.085, 0.034), (0.05, 0.034)], T(0.33, 0, z), GUN if z < 0.12 else NEW_STEEL, 18)
    B.lathe([(0.04, 0.0), (0.05, 0.0), (0.05, 0.02)], T(0.33, 0, 0.175), DARK, 12)
    B.lathe([(0.062, -0.34), (0.075, -0.34), (0.08, -0.33), (0.08, -0.30), (0.06, -0.295), (0.06, -0.26)], T(), NEW_STEEL, 16, cap0=True)
    B.M = k


def antenna(B, M):
    """Signal dish, opening along +Z: rim radius 0.34 m, ribs, three struts and a feed; returns the frame of its red lamp."""
    k = B.M
    M = M @ S(0.8, 0.8, 0.8)
    B.M = k @ M
    f = lambda r: 0.02 + 0.9 * r * r
    P = [0.05, 0.13, 0.22, 0.31, 0.39, 0.42]
    B.lathe([(r, f(r)) for r in P], T(), NEW_WHITE, 32, inward=True)
    B.lathe([(r, f(r) - 0.016) for r in P[:-2]] + [(0.39, f(0.39) - 0.022), (0.43, f(0.42) - 0.018), (0.432, f(0.42) + 0.004), (0.42, f(0.42))], T(), NEW_WHITE, 32,
            kinds=[NEW_WHITE] * 4 + [NEW_STEEL] * 3)
    for i in range(8):   # ribs on the back
        a = i * 45
        B.prism([(0.06, 0.002), (0.39, f(0.39) - 0.012), (0.39, f(0.39) - 0.022), (0.25, 0.018), (0.06, -0.06)][::-1], 0.012, R('Z', a) @ R('X', 90) @ T(0, 0, -0.006), GUN)
    B.lathe([(0.001, -0.20), (0.045, -0.20), (0.05, -0.19), (0.05, -0.08), (0.10, -0.07), (0.10, 0.0), (0.06, 0.02), (0.001, 0.03)], T(), GUN, 18, kinds=[GUN, GUN, NEW_ORANGE, GUN, NEW_STEEL, GUN, GUN])
    top = 0.36
    for i in range(3):
        B.cyl(R('Z', i * 120 + 30) @ Vector((0, -0.34, f(0.34))), R('Z', i * 120 + 30) @ Vector((0, -0.03, top - 0.01)), 0.009, NEW_STEEL, 6, ch=0)
    B.lathe([(0.03, top - 0.05), (0.05, top - 0.03), (0.05, top + 0.02), (0.03, top + 0.03), (0.03, top + 0.035)], T(), GUN, 14, cap0=True, cap1=True)
    B.box((0.09, 0.07, 0.11), T(0, 0.09, -0.12), NEW_WHITE, 0.012, 0.006)
    B.M = k
    return M @ T(0, 0, top + 0.055)  # lamp


def core(B, M):
    """Navigation core: dark rugged box 0.62 x 0.42 x 0.42 with orange guard rails; its screen (a separate glowing face) is on -Y."""
    k = B.M
    B.M = k @ M
    B.box((0.56, 0.36, 0.36), T(), GUN, 0.03)
    for x in (-1, 1):
        for z in (-1, 1):  # bumpers along the four long edges, orange end frames
            B.box((0.60, 0.07, 0.07), T(0, -0.165, z * 0.165), GREY, 0.018)
            B.box((0.60, 0.07, 0.07), T(0, 0.165, z * 0.165), GREY, 0.018)
        B.box((0.06, 0.42, 0.075), T(x * 0.275, 0, 0.170), NEW_ORANGE, 0.016)
        B.box((0.06, 0.42, 0.075), T(x * 0.275, 0, -0.170), NEW_ORANGE, 0.016)
        B.box((0.06, 0.075, 0.42), T(x * 0.275, -0.170, 0), NEW_ORANGE, 0.016)
        B.box((0.06, 0.075, 0.42), T(x * 0.275, 0.170, 0), NEW_ORANGE, 0.016)
        for z in (-0.17, 0.17):
            B.bolt(T(x * 0.275, -0.2075, z) @ R('X', 90), 0.014, 0.010, NEW_STEEL)
    B.box((0.44, 0.03, 0.27), T(0, -0.187, 0), DARK, 0.01)          # bezel
    B.box((0.30, 0.20, 0.03), T(0, 0, 0.19), NEW_WHITE, 0.01, 0.007)  # lid
    for y in (-0.07, 0, 0.07):
        B.box((0.22, 0.02, 0.02), T(0, y, 0.21), GUN, 0.004)
    B.tube([(-0.12, 0.10, 0.19), (-0.12, 0.10, 0.25), (0.12, 0.10, 0.25), (0.12, 0.10, 0.19)], 0.014, NEW_STEEL, 8, 0.04, 3, caps=False)
    for z in (-0.07, 0.03, 0.10):
        B.lathe([(0.03, 0), (0.03, 0.03), (0.02, 0.035), (0.02, 0.01), (0.001, 0.01)], T(0.12 - (z + 0.07), 0.18, z) @ R('X', -90), BRASS, 10)
    B.M = k
    return M @ T(0, -0.2045, 0)  # screen centre; 0.40 x 0.22 m


def igniter(B, M):
    """Igniter: a tapered plug 0.62 m long, axis Z, with a ceramic neck, three orange coils and a glowing tip (separate)."""
    k = B.M
    B.M = k @ M
    B.lathe([(0.10, -0.31), (0.185, -0.31), (0.195, -0.30), (0.195, -0.25), (0.165, -0.24), (0.158, 0.13), (0.175, 0.14), (0.175, 0.18), (0.12, 0.20), (0.075, 0.22), (0.065, 0.31), (0.03, 0.325)],
            T(), GUN, 24, cap0=True, cap1=True, kinds=[NEW_STEEL, NEW_STEEL, NEW_STEEL, GUN, GUN, NEW_STEEL, NEW_STEEL, GUN, NEW_WHITE, NEW_WHITE, NEW_STEEL])
    for i in range(3):
        z = -0.17 + i * 0.125
        B.ring([(0.178 * math.cos(TAU * j / 18), 0.178 * math.sin(TAU * j / 18), z) for j in range(19)], 0.032, NEW_ORANGE)
    for i in range(3):  # the cage round the tip
        q = R('Z', i * 120 + 20)
        B.tube([q @ Vector((0, -0.14, 0.17)), q @ Vector((0, -0.13, 0.34)), q @ Vector((0, -0.04, 0.44))], 0.011, NEW_STEEL, 6, 0.05, 3)
    B.lathe([(0.025, 0.43), (0.055, 0.435), (0.055, 0.455), (0.025, 0.46)], T(), NEW_STEEL, 14, cap0=True, cap1=True)
    B.box((0.10, 0.06, 0.16), T(0, -0.185, -0.045), NEW_WHITE, 0.012, 0.006)
    B.lathe([(0.03, 0), (0.03, 0.05), (0.02, 0.055), (0.001, 0.05)], T(0, -0.21, -0.045) @ R('X', 90), BRASS, 10)
    B.M = k
    return M @ T(0, 0, 0.375)  # tip, radius about 0.05


def led_mesh(name, items):
    """Small glowing surfaces, no texture. items: ('ball', M, r) or ('quad', M, w, h), a quad faces -Y of M."""
    B = Builder(name, 3)
    for it in items:
        if it[0] == 'ball':
            r = it[2]
            B.lathe([(r * math.sin(math.radians(a)), -r * math.cos(math.radians(a))) for a in (1, 40, 75, 105, 140, 179)], it[1], LED, 10)
        else:
            B.box((it[2], 0.006, it[3]), it[1], LED, 0.0, skip=('+y', '+x', '-x', '+z', '-z'))
    return B.obj()


def bold(img, w, h, px):
    """Thicken lettering made by text_mask."""
    a = np.empty(w * h * 4, 'f')
    img.pixels.foreach_get(a)
    m = a.reshape(h, w, 4)[..., 0] > 0.5
    for _ in range(px):
        q = m.copy()
        q[1:] |= m[:-1]; q[:-1] |= m[1:]; q[:, 1:] |= m[:, :-1]; q[:, :-1] |= m[:, 1:]
        m = q
    m[int(h * 0.49):int(h * 0.51)] = False
    img.pixels.foreach_set(np.repeat(m[..., None].astype('f'), 4, 2).ravel())
    img.update()
    img.pack()
    return img


def pack_tight(obs, res):
    """pack() from lib_hard.py with the islands' true outlines: culled engine parts leave ragged islands."""
    activate(obs)
    for o in obs:
        o.data.uv_layers.active = o.data.uv_layers['UVMap']
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=3.0 / res, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    au = 0.0
    for o in obs:
        me = o.data
        uv = np.empty(len(me.loops) * 2, 'f')
        me.uv_layers['UVMap'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        me.calc_loop_triangles()
        t = np.array([x.loops[:] for x in me.loop_triangles])
        a, b, c = uv[t[:, 0]], uv[t[:, 1]], uv[t[:, 2]]
        au += np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])).sum() / 2
    area = sum(p.area for o in obs for p in o.data.polygons)
    print(f'PACK util={au:.2f} area={area:.1f}m2 mean={math.sqrt(au / area) * res:.0f}px/m', flush=True)
