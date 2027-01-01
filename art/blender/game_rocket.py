"""HOMEWARD-7 for the game: the whole ship, complete from every side -> src/assets/models/rocket.glb

Design space is the ship's own frame (rocket.inner in src/world/rocket.ts): Z up along the hull, metres, front -Y (+Z in glTF).
The ship leans as it landed; SHIP takes this frame to the ground frame (rocket.outer), so footpads and dust follow the real soil.
The engine bay is modelled in the pilot's units (hull radius 2.5) and scaled by K.
The crew door (Crew_Door) hangs in a real opening that fits the cabin set (game_cabin.py, its root at (0, 5.3, 0) of this frame).
The name stands in one place only, on the tail, under soot until movie C: there it also exists as two sharp patches, Name_Tail (wiped)
and Name_Tail_Dust (sooty). From outside she is just "number 7", in two big numerals on the hull. lib_name.py paints both.
Args: res=2048 spp=12 (texture bake), maps=dir (use the maps an earlier run left in its tmp), geo=1 (geometry only, no .glb;
with look=1 the .blend also gets the paint material, for a preview without a bake), out=dir, tmp=dir.
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_game import *
import lib_name as NAME

A = args()
RES, SPP = int(A.get('res', 2048)), int(A.get('spp', 12))
TMP = A.get('tmp') or tempfile.mkdtemp()
os.makedirs(TMP, exist_ok=True)
reset()
CREAM = 38                                     # indoor paint: the inside of the crew door, as in game_cabin.py

# ------------------------------------------------------------------ frames and gameplay data (keep in step with rocket.ts)
SHIP = T(0, 0, -0.5) @ Matrix.Rotation(0.06, 4, 'X') @ Matrix.Rotation(0.2, 4, 'Y')   # rotation.x = 0.06, rotation.z = -0.2 in three.js
TO_SHIP = SHIP.inverted()
UP = TO_SHIP.to_3x3() @ Vector((0, 0, 1))
LEGS = (-42, 110, 222)                         # azimuths: clear of the terminal (0) and of the meteor hole (180)
FEET = {-42: 2.47, 110: 2.60, 222: 2.45}       # radius of each footpad's centre on the ground
SOIL = {-42: 0.175, 110: 0.195, 222: 0.18}     # soil height there above the soil at the centre (heightAt)
HOLE = (180, 1.45)                             # meteor hole: azimuth, height
PORT_Z = 7.0                                   # the porthole that flickers
K = 0.76
KZ = 0.017
# crew door: azimuth, height of its centre, opening, corner radius; the same numbers as DOOR_* and HINGE in game_cabin.py (floor at 5.3)
DOOR_AZ, DOOR_Z, DOOR_W, DOOR_H, DOOR_K, DOOR_R = 44, 6.05, 1.20, 1.30, 0.15, 1.6
WINDOW = (0.33, 0.135)                         # its round window: height above the door's centre, radius of the glass
HINGE = (DOOR_AZ + math.degrees((DOOR_W / 2 + 0.005) / DOOR_R), 1.775, 5.3)   # foot of the hinge line, which is parallel to the ship's axis
# the name, which Bolt wipes: azimuth of its left end, foot, height of a stencil letter. HOME and WARD-7 lie on either side of a seam.
NAME_AT = (162.9, 2.905, 0.155)
# the big numeral 7: azimuth of its middle, foot, height, width. One stands in front, on a single plate under the porthole, left of where
# the antenna comes and clear of the brackets that hold the front fin (src/world/ship-mend.ts); one at the back, where the bridge of its
# stencil lies on the seam between two rows of plates, clear of the plate from azimuth 166 on, which is copied for the lost tail plate
# (src/world/ship-past.ts)
SEVENS = ((-8, 5.12, 0.92, 0.54), (151, 5.304, 1.60, 0.80))
TAIL = (161.6, 198.6, 2.82, 3.285)             # the patch of the tail with its own texture: azimuths and heights


def rad(z):
    """Hull radius at height z."""
    if z < 4.6:
        return 1.86 + (4.6 - z) * 0.045
    u = min(1.0, (z - 4.6) / 7.0)
    return max(0.02, 1.86 * (1 - u ** 1.5) ** 0.75)


def wrap(a):
    return (a + 180) % 360 - 180


# ------------------------------------------------------------------ hull
H = Shape('Rocket_Hull', 11)
rng = H.rng
bump = lambda a, c, w: max(0.0, 1 - (wrap(a - c) / w) ** 2)   # 1 at c, 0 at c +- w


def low(a):
    """Lower edge of the skirt: arches over the engine between the leg housings, a torn tongue at the back."""
    a = wrap(a)
    z = 3.30
    if -20 < a < 88:
        t = (a + 20) / 108
        z += 0.72 * math.sin(math.pi * t ** 0.75) ** 0.8
    elif 132 < a < 158:
        z += 0.45 * math.sin(math.pi * (a - 132) / 26) ** 0.7
    elif -116 < a < -64:
        z += 0.50 * math.sin(math.pi * (a + 116) / 52) ** 0.7
    return z


B0, B1, B2, B3 = 4.22, 4.80, 6.10, 7.52   # orange band, then plate rows
TH = 0.075
skirt = [(-116, -90, 0.0), (-90, -64, 0.010), (-20, 16, 0.0), (16, 52, 0.010), (52, 88, 0.0), (132, 158, 0.006), (202, 244, 0.0)]
for a0, a1, off in skirt:
    if a0 == 202:
        continue
    H.panel(a0, a1, low, B0, rad, t=0.12, off=off, step=5, zstep=0.6)
    H.panel(a0, a1, lambda a: low(a) - 0.03, lambda a: low(a) + 0.10, rad, t=0.22, b=0.022, off=off + 0.036, rivet=0.010, step=5, rho=0.03)
# leg housings: one tall plate each, a little proud of the skin
for az in LEGS:
    H.panel(az - 22, az + 22, lambda a, c=az: 3.22 + 0.10 * (wrap(a - c) / 22) ** 2, 5.05, rad, t=0.30, b=0.026, off=0.045, step=4, rho=0.16, rivet=0.013)
# the last lower fairing still hanging at the back; the meteor went through it
# (staggered plates of different lengths, each with its own stand-off, over a bent frame)
TA0, TA1 = 159, 199
H.panel(TA0 - 1, 175, 3.31, B0, rad, t=0.12, off=0.012, step=4)
H.panel(175, TA1 + 1, 3.22, B0, rad, t=0.12, off=0.034, step=4)
P0 = len(H.f)
H.panel(TA0 + 2, 183.4, 2.34, 3.30, rad, t=0.07, step=4, off=0.004, rivet=0.012)      # its right seam runs between the A and the R of the name
H.panel(183.4, TA1 + 1, lambda a: 2.05 + 0.10 * math.sin(math.radians((a - 184) * 14)), 3.21, rad, t=0.07, off=0.020, step=2.5, rivet=0.012)
P1 = len(H.f)
H.panel(TA0 - 1, 171, lambda a: 1.80 + 0.012 * (a - TA0), 2.56, rad, t=0.06, off=0.046, step=3, rivet=0.011)
H.panel(171, 184, 1.98, 2.33, rad, t=0.07, step=4, off=-0.012, rivet=0.011)
for z in (2.02, 2.62, 3.22):      # frame ribs behind them, seen in the gaps and from below
    H.lathe([(rad(z) - 0.16, z - 0.035), (rad(z) - 0.085, z - 0.035), (rad(z) - 0.085, z + 0.035), (rad(z) - 0.16, z + 0.035), (rad(z) - 0.16, z - 0.035)], kind=GUN, n=12, a0=TA0 + 1, a1=TA1 - 1)
cx, cz, rh = HOLE[0], HOLE[1], rad(HOLE[1])
TW, TL, TT = math.radians(TA1 - TA0) * rh / 2, cz - 0.93, 1.97 - cz
hr = random.Random(5)
NP = 40
bent = random.Random(8)
notch = [bent.uniform(-1, 1) for _ in range(NP)]
ragged = [0.27 + 0.05 * math.sin(3 * TAU * i / NP + 1) + 0.025 * math.sin(7 * TAU * i / NP) + hr.uniform(-0.03, 0.04) for i in range(NP)]
curl = [hr.random() for i in range(NP)]
V, F, uvq = [], [], []


def tongue(ring, i, dr):
    """Point on the holed plate: ring 0 the outer outline, 3 the ragged edge, 4 and 5 the petals bent inward."""
    t = TAU * i / NP
    c, s = math.cos(t), math.sin(t)
    ro = min(TW / max(abs(c), 1e-6), (TT if s > 0 else TL) / max(abs(s), 1e-6))
    ox, oz = c * ro, s * ro
    if s < 0:  # round the free lower corners
        ox, oz = (c * TW * 1.02, s * TL) if abs(c) < 0.45 else (ox * (1 - 0.05 * abs(s)), oz * (1 - 0.10 * abs(c * s)))
        oz *= 1 + 0.075 * notch[i % NP] * min(1, -s * 2)      # a torn lower edge
    ri = ragged[i % NP]
    k = (0, 0.4, 0.75, 1, 1, 1)[ring]
    x, z = ox * (1 - k) + ri * c * k, oz * (1 - k) + ri * s * k
    if ring < 3:                                     # the lower edge is bent outward, more on one side
        dr += 0.30 * max(0.0, -z - 0.24) ** 1.3 * (1 + 0.9 * x / TW)
    dr += (0, 0, 0.012, 0.045, 0, 0)[ring]
    if ring > 3:                                     # petals torn outward by the blast
        cu = curl[i % NP]
        g = (0.99 + 0.05 * cu, 1.05 + 0.16 * cu)[ring - 4]
        x, z, dr = x * g, z * g, dr + (0.075 + 0.035 * cu, 0.085 + 0.065 * cu)[ring - 4]
    a = cx - TA0 + math.degrees(x / rh)
    return pol(TA0 + a, rad(cz + z) + dr, cz + z), (x + TW, z + TL)


for dr in (0.0, -0.055):
    for ring in range(6):
        for i in range(NP):
            p, q = tongue(ring, i, dr)
            V.append(p); uvq.append(q)
for side in (0, 1):
    for ring in range(5):
        for i in range(NP):
            i2 = (i + 1) % NP
            b = side * 6 * NP
            ids = [b + ring * NP + i, b + ring * NP + i2, b + (ring + 1) * NP + i2, b + (ring + 1) * NP + i]
            if side == 1:
                ids = ids[::-1]
            F.append((ids, [uvq[x] for x in ids], 'f%d%s' % (side, 'r' if ring > 2 else ''), HULL if side == 0 and ring < 3 else GUN, 0.4, (2 * TW, 99, 0.012 if ring < 2 else 0)))
for i in range(NP):
    i2 = (i + 1) % NP
    ids = [6 * NP + i, 6 * NP + i2, i2, i]
    F.append((ids, [(i * 0.1, 0), (i * 0.1 + 0.1, 0), (i * 0.1 + 0.1, 0.045), (i * 0.1, 0.045)], 'e', HULL, 0.4, (99, 99, 0)))
# the outline runs counter-clockwise seen from outside: flip front faces if needed
c = [Vector(V[q]) for q in F[0][0]]
if (c[1] - c[0]).cross(c[2] - c[0]).dot(pol(cx, 1, 0)) < 0:
    F = [(f[0][::-1], f[1][::-1], *f[2:]) for f in F]
H._add(V, F, T(), {'e': 0.3, 'f1': 0.3, 'f1r': 0.5})

# orange band between the housings, then rows of plates; seams never line up from row to row
def between(z0, z1, cuts, sharp=(), **k):
    """sharp: the plates that carried the name before, and carry the big 7 now; they get more texels."""
    q = H.uvs
    for i, a in enumerate(cuts):
        H.uvs = 1.3 if i in sharp else q
        b = cuts[(i + 1) % len(cuts)]
        b += 360 if b <= a else 0
        H.panel(a, b, z0, z1, rad, off=0.010 * (i % 2) + k.get('o', 0), t=k.get('t', TH), step=k.get('step', 6), rivet=k.get('r', 0.012), zstep=k.get('zs', 0.52), rho=k.get('rho', 0.05))
    H.uvs = q


for a0, a1 in ((-20, 34), (34, 88), (132, 166), (166, 200), (244, 296)):
    H.panel(a0, a1, B0 + 0.004, B1, rad, t=TH, off=0.020, step=4, rho=0.05)
for a0, a1 in ((-20, 88), (132, 200), (244, 296)):
    H.panel(a0, a1, B1 + 0.004, 5.05, rad, t=TH, off=0.004, step=5, rho=0.03, rivet=0.010)
between(5.06, B2, [-60, -18, 14, 62, 112, 166, 214, 256], sharp=(0, 4, 7))
H.uvs = 0.85
between(B2 + 0.004, B3, [-31, 30, 82, 130, 186, 236, 284], sharp=(0, 3), step=6, zs=0.48)
between(B3 + 0.004, 8.02, [-64, 8, 80, 152, 224], o=0.012, step=6)         # orange ring under the windows
H.uvs = 0.7
between(8.03, 8.82, [-36, 36, 108, 180, 252], o=0.0, step=6, zs=0.4)        # window band
between(8.83, 9.92, [0, 72, 144, 216, 288], step=9, zs=0.4, r=0.010)
between(9.93, 10.86, [-45, 45, 135, 225], o=0.008, step=9, zs=0.32, r=0.010, rho=0.03)   # nose
H.uvs = 1.0
# dark lining behind the seams, bay ceiling
H.uvs = 0.1
Z = [4.17, 4.6, 5.3, 6.1, 6.9, 7.5, 8.2, 8.9, 9.6, 10.2, 10.8]
H.lathe([(rad(z) - 0.055, z) for z in Z], kind=SEAM, n=40)
H.lathe([(rad(z) - 0.11, z) for z in (3.30, 4.17)], kind=DARK, n=40, inward=True)      # inside of the skirt
H.lathe([(0.001, 4.18), (1.80, 4.16)], kind=DARK, n=32, inward=True)
H.uvs = 0.8
# nose cap and beacon mast
H.lathe([(rad(10.87) + 0.012, 10.86), (rad(10.87) + 0.02, 10.90), (rad(11.05) + 0.02, 11.05), (rad(11.25) + 0.01, 11.25), (rad(11.4), 11.40), (0.11, 11.50), (0.085, 11.58), (0.06, 11.60), (0.028, 11.62), (0.022, 11.90), (0.05, 11.91), (0.05, 11.935), (0.001, 11.94)],
        kind=STEEL, n=28, kinds=[GUN, GUN, STEEL, STEEL, STEEL, STEEL, GUN, BRASS, STEEL, STEEL, GUN, GUN])


def onhull(az, z, off=0.0):
    """Frame on the skin: +Z outward, +Y up along the hull, +X to the right."""
    s = (rad(z + 0.05) - rad(z - 0.05)) / 0.1
    return polM(az, rad(z) + off, z) @ R('X', 90 + math.degrees(math.atan(s)))


# the porthole: a heavy bolted ring round the pane that rocket.ts lights
PM = onhull(0, PORT_Z, 0.0)
PF = T(0, -1.55, PORT_Z) @ R('X', 90)          # upright, so the pane keeps its place and direction
H.lathe([(0.56, -0.17), (0.54, 0.055), (0.51, 0.075), (0.37, 0.085), (0.335, 0.06), (0.325, -0.01), (0.325, -0.08)], PF, STEEL, 36, kinds=[WHITE, WHITE, STEEL, GUN, STEEL, DARK])
for i in range(12):
    H.bolt(PF @ R('Z', i * 30) @ T(0, 0.445, 0.078), 0.026, 0.022)
# window band: twelve small panes in a dark ring
def pane(az, z, w, h):
    M = onhull(az, z, 0.012)
    H.box((w + 0.10, h + 0.10, 0.06), M, GREY, 0.025, 0.006)
    H.box((w, h, 0.03), M @ T(0, 0, 0.022), GLASS, 0.008)


for i in range(12):
    pane(15 + i * 30, 8.44, 0.24, 0.32)
# (the crew door follows at the end of the hull) handrails, hatches
for _ in range(5):          # the small door of the first ship drew five numbers here; without them every later plate would change its tint
    H.rng.random()
H.uvs = 0.8
for az in (77, 196):   # rows of grab rails, one beside the crew door's hinges
    for z in (5.3, 5.62, 5.94, 6.30, 6.62, 6.94, 7.26):
        M = onhull(az, z, 0.0)
        H.tube([M @ Vector((-0.13, 0, 0)), M @ Vector((-0.13, 0, 0.09)), M @ Vector((0.13, 0, 0.09)), M @ Vector((0.13, 0, 0))], 0.014, STEEL, 6, 0.03, 1, caps=False)
for az, z, w, h, k in ((-78, 5.6, 0.42, 0.5, WHITE), (128, 5.5, 0.36, 0.42, GREY), (238, 5.7, 0.5, 0.36, WHITE), (96, 6.7, 0.34, 0.44, WHITE), (-100, 6.6, 0.3, 0.5, GREY), (212, 6.8, 0.4, 0.3, WHITE)):
    M = onhull(az, z, 0.018)
    H.box((w, h, 0.03), M, k, 0.012, 0.008)
    H.box((0.05, 0.12, 0.03), M @ T(w * 0.32, 0, 0.02), STEEL, 0.008)
for az, z in ((36, 7.17), (130, 6.32), (264, 6.32)):   # attitude thruster blocks above the band; the first one sits over the crew door
    M = onhull(az, z, 0.03)
    H.box((0.34, 0.30, 0.16), M, GREY, 0.035, 0.008)
    for x, y, rx, ry in ((0.17, 0, 0, 90), (-0.17, 0, 0, -90), (0, 0.15, -90, 0), (0, -0.15, 90, 0)):
        if az == 36 and y < 0:                    # nothing may fire at the door: a cap instead (one lathe either way, so the dice stay in step)
            H.lathe([(0.066, 0.0), (0.066, 0.018), (0.050, 0.028)], M @ T(x, y, 0.03) @ R('X', rx) @ R('Y', ry), STEEL, 10, cap1=True)
            continue
        H.lathe([(0.03, 0.0), (0.034, 0.03), (0.062, 0.10), (0.056, 0.10), (0.02, 0.02)], M @ T(x, y, 0.03) @ R('X', rx) @ R('Y', ry), GUN, 10)
M = onhull(191.5, 2.66, 0.046)                    # a service hatch on the tail plate: frame, hinges, handle
H.box((0.40, 0.46, 0.03), M, GREY, 0.02, 0.008)
H.box((0.32, 0.38, 0.03), M @ T(0, 0, 0.018), WHITE, 0.02, 0.007)
H.box((0.05, 0.15, 0.035), M @ T(-0.10, 0, 0.045), STEEL, 0.008)
for y in (-0.13, 0.13):
    H.cyl(M @ Vector((0.185, y - 0.04, 0.03)), M @ Vector((0.185, y + 0.04, 0.03)), 0.018, STEEL, 8)
H.tube([onhull(166, 3.05, 0) @ Vector(q) for q in ((-0.02, -0.25, -0.02), (-0.02, -0.25, 0.05), (-0.02, -0.55, 0.05), (0.05, -0.75, 0.05), (0.05, -0.95, -0.03))], 0.017, GUN, 6, 0.05, 2, caps=False)
for az, off in ((-34, 0), (102, 0), (214, 0)):   # latches on the housings' lower corners
    for s in (-1, 1):
        M = polM(az + 8 + s * 17, rad(3.45) + 0.05, 3.45)
        H.box((0.15, 0.05, 0.15), M, GREY, 0.018, 0.007)
        H.lathe([(0.045, 0), (0.045, 0.03), (0.034, 0.045), (0.02, 0.045), (0.018, 0.02), (0.001, 0.02)], M @ T(0, -0.022, 0) @ R('X', 90), STEEL, 12)
# fins above the legs
H.uvs = 0.6
for az in LEGS:
    P = polM(az, 0, 0) @ R('Z', -90) @ R('X', 90)
    poly = [(1.70, 4.16), (2.10, 3.86), (2.40, 3.82), (2.47, 4.02), (2.40, 5.0), (2.10, 6.55), (1.40, 7.35), (1.20, 7.35), (1.60, 5.2)]
    H.prism(poly, 0.17, P @ T(0, 0, -0.085), ORANGE, 0.030, 0.013)
    for s in (-1, 1):
        Q = P @ (T(0, 0, 0.085) if s > 0 else S(1, 1, -1) @ T(0, 0, 0.085))
        H.prism([(2.00, 4.75), (2.26, 4.12), (2.36, 4.12), (2.28, 5.0), (2.12, 5.85), (1.96, 5.9)], 0.014, Q, ORANGE, 0.007, 0.008, back=False)
        H.prism([(1.80, 6.15), (1.98, 6.08), (1.86, 6.62), (1.74, 6.72)], 0.012, Q, GREY, 0.006, 0.006, back=False)
    for z in (5.35, 6.05, 6.75):
        H.box((0.20, 0.34, 0.09), polM(az, rad(z) + 0.02, z), GREY, 0.016, 0.007)
H.uvs = 1.0

# ------------------------------------------------------------------ crew door
def rrect(w, h, rho, n=4):
    """Rounded rectangle, counter-clockwise as seen by the viewer, starting at the right end of the lower edge."""
    out = []
    for qx, qz, a0 in ((w / 2 - rho, -h / 2 + rho, -90), (w / 2 - rho, h / 2 - rho, 0), (-w / 2 + rho, h / 2 - rho, 90), (-w / 2 + rho, -h / 2 + rho, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            out.append((qx + rho * math.cos(a), qz + rho * math.sin(a)))
    return out


def dense(loop, step):
    out = []
    for i, p in enumerate(loop):
        q = loop[(i + 1) % len(loop)]
        n = max(1, math.ceil(math.dist(p, q) / step))
        out += [(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) for k in range(n)]
    return out


def loops(B, rings, kinds, flip=False):
    """Quads between successive rings of points (counter-clockwise for the viewer, the first one outermost)."""
    m, rnd, F = len(rings[0]), B.rng.random(), []
    L, across = [0.0], [0.0]
    for i in range(m):
        L.append(L[-1] + (Vector(rings[0][(i + 1) % m]) - Vector(rings[0][i])).length)
    for a, b in zip(rings, rings[1:]):
        across.append(across[-1] + sum((Vector(a[i]) - Vector(b[i])).length for i in range(m)) / m)
    for j, k in enumerate(kinds):
        for i in range(m):
            i2 = (i + 1) % m
            ids = [j * m + i, j * m + i2, (j + 1) * m + i2, (j + 1) * m + i]
            uv = [(L[i], across[j]), (L[i + 1], across[j]), (L[i + 1], across[j + 1]), (L[i], across[j + 1])]
            if flip:
                ids, uv = ids[::-1], uv[::-1]
            F.append((ids, uv, 'l%d' % int(i * 4 / m), k, rnd, (L[-1], across[-1], 0.0)))
    B._add([tuple(p) for g in rings for p in g], F, T())


def holed(B, at, w, h, rho, cz, r, kind, rivet=0.0, rings=(0, 0.3, 0.65, 1), flip=False, n=32, edge=None):
    """Plate w x h with a round hole of radius r at height cz; at(x, z) gives the point. edge: the exact points of its outline."""
    out = edge or dense(rrect(w, h, rho), 0.02)
    ang = sorted({round(i * 360 / n, 3) for i in range(n)} | {round(math.degrees(math.atan2(z - cz, x)) % 360, 3) for x, z in rrect(w, h, rho, 2)})
    ang = [a for i, a in enumerate(ang) if i == 0 or a - ang[i - 1] > 1.0]
    if edge:
        ang = sorted(math.degrees(math.atan2(z - cz, x)) % 360 for x, z in edge)
    P, V, uvq, F, rnd = [], [], [], [], B.rng.random()
    for a in ang:
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        P.append(((r * c, cz + r * q), max(out, key=lambda o: (o[0] * c + (o[1] - cz) * q) / math.hypot(o[0], o[1] - cz))))
    m = len(ang)
    for k in rings:
        for i, o in P:
            x, z = i[0] + (o[0] - i[0]) * k, i[1] + (o[1] - i[1]) * k
            V.append(tuple(at(x, z)))
            uvq.append((x + w / 2, z + h / 2))
    for j in range(len(rings) - 1):
        for i in range(m):
            ids = [j * m + i, (j + 1) * m + i, (j + 1) * m + (i + 1) % m, j * m + (i + 1) % m]
            ids = ids[::-1] if flip else ids
            F.append((ids, [uvq[q] for q in ids], 'f', kind, rnd, (w, h, rivet)))
    B._add(V, F, T())


def split(B, f, planes, keep):
    """Cut face f of a Builder along planes (n, d: n.p = d). keep=0: what lies outside the box they bound; 1: what lies inside.
    Yields (point ids, uvs, locs); new points are shared between neighbours."""
    ids = B.f[f]
    o = B.start[f]
    poly = [(i, B.uv[o + k], B.loc[o + k]) for k, i in enumerate(ids)]
    out = []
    for n, d in planes:
        side = [n.dot(Vector(B.v[p[0]])) - d for p in poly]
        A_, B_ = [], []                 # A_: outside this plane, B_: still inside
        for k, p in enumerate(poly):
            q, s0, s1 = poly[(k + 1) % len(poly)], side[k], side[(k + 1) % len(poly)]
            (A_ if s0 > 0 else B_).append(p)
            if (s0 > 0) != (s1 > 0):
                a, b, sa, sb = (p, q, s0, s1) if p[0] < q[0] else (q, p, s1, s0)
                t = sa / (sa - sb)
                key = (a[0], b[0], tuple(n), d)
                if key not in B.cutv:
                    B.cutv[key] = len(B.v)
                    B.v.append(tuple(Vector(B.v[a[0]]).lerp(Vector(B.v[b[0]]), t)))
                mix = lambda u, w: (u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t)
                e = (B.cutv[key], mix(a[1], b[1]), mix(a[2], b[2]))
                A_.append(e); B_.append(e)
        if len(A_) > 2:
            out.append(A_)
        poly = B_
        if len(poly) < 3:
            poly = []
            break
    return ([poly] if poly else []) if keep else out


def box_planes(a0, a1, z0, z1):
    r0, r1 = math.radians(a0), math.radians(a1)
    return [(Vector((-math.cos(r0), -math.sin(r0), 0)), 0.0), (Vector((math.cos(r1), math.sin(r1), 0)), 0.0), (Vector((0, 0, -1)), -z0), (Vector((0, 0, 1)), z1)]


def offsets(B):
    B.start, n = [], 0
    for f in B.f:
        B.start.append(n)
        n += len(f)
    B.cutv = {}


def rebuild(B, items):
    """items: (point ids, uvs, locs, face the attributes come from)."""
    A0, D0 = B.A, B.D
    B.f, B.uv, B.loc = [q[0] for q in items], [u for q in items for u in q[1]], [u for q in items for u in q[2]]
    B.A, B.D = [A0[q[3]] for q in items], [D0[q[3]] for q in items]


def touches(B, f, a0, a1, z0, z1):
    P = [B.v[i] for i in B.f[f]]
    az = [wrap(math.degrees(math.atan2(p[0], -p[1])) - (a0 + a1) / 2) for p in P]
    return max(az) > (a0 - a1) / 2 and min(az) < (a1 - a0) / 2 and max(p[2] for p in P) > z0 and min(p[2] for p in P) < z1 and max(az) - min(az) < 90


# the two sharp patches of the tail: copies of the plates' faces, 4 mm above them, with a texture of their own (upper half wiped, lower half sooty)
offsets(H)
tail, seen_ = [], {}
for f in range(P0, P1):
    if not touches(H, f, *TAIL):
        continue
    P = [Vector(H.v[i]) for i in H.f[f]]
    if (P[1] - P[0]).cross(P[2] - P[0]).normalized().dot(pol(math.degrees(math.atan2(P[0].x, -P[0].y)), 1, 0)) < 0.35:
        continue                                       # the plates' edges and thickness
    for poly in split(H, f, box_planes(*TAIL), 1):
        tail.append(([p[0] for p in poly], [p[1] for p in poly], [p[2] for p in poly], f))


def tail_patch(name, row):
    B, ix = Shape(name, 1), {}
    for ids, _, loc, f in tail:
        new = []
        for i in ids:
            if i not in ix:
                p = Vector(H.v[i])
                ix[i] = len(B.v)
                B.v.append(tuple(p + pol(math.degrees(math.atan2(p.x, -p.y)), 0.004, 0)))
            new.append(ix[i])
            a = math.degrees(math.atan2(H.v[i][0], -H.v[i][1])) % 360
            B.uv.append(((a - TAIL[0]) / (TAIL[1] - TAIL[0]) * 0.996 + 0.002, (row + 0.004 + 0.992 * (H.v[i][2] - TAIL[2]) / (TAIL[3] - TAIL[2])) / 2))
        B.f.append(new)
        B.loc += loc
        B.A.append(H.A[f])
        B.D.append(H.D[f])
    return B


NT = [tail_patch('Name_Tail', 1), tail_patch('Name_Tail_Dust', 0)]

# the opening in the plates and in the lining behind them
g = math.degrees((DOOR_W / 2 + 0.025) / DOOR_R)
cut = (DOOR_AZ - g, DOOR_AZ + g, DOOR_Z - DOOR_H / 2 - 0.025, DOOR_Z + DOOR_H / 2 + 0.025)
items = []
for f in range(len(H.f)):
    o = H.start[f]
    if touches(H, f, *cut) and int(H.A[f][0]) in (HULL, SEAM):
        items += [([p[0] for p in q], [p[1] for p in q], [p[2] for p in q], f) for q in split(H, f, box_planes(*cut), 0)]
    else:
        n = len(H.f[f])
        items.append((H.f[f], H.uv[o:o + n], H.loc[o:o + n], f))
rebuild(H, items)

# the hull leans in here and the hinge line does not: a frame like a dormer stands out from the plates, 2 cm below and 20 cm above
dat = lambda x, z, r: pol(DOOR_AZ + math.degrees(x / DOOR_R), r, DOOR_Z + z)
DB = dense(rrect(DOOR_W, DOOR_H, DOOR_K, 4), 0.16)


def ring(gap, r, w=DOOR_W, h=DOOR_H, k=DOOR_K):
    """The opening's outline moved outwards by gap, at radius r; both may depend on the height."""
    out = []
    base = DB if w == DOOR_W else [(x * w / DOOR_W, z * h / DOOR_H) for x, z in DB]
    for i, (x, z) in enumerate(base):
        q, p = base[(i + 1) % len(base)], base[i - 1]
        t = Vector((q[0] - p[0], q[1] - p[1])).normalized()
        gg = gap(z) if callable(gap) else gap
        zz = z - t.x * gg
        out.append(dat(x + t.y * gg, zz, r(DOOR_Z + zz) if callable(r) else r))
    return out


H.rng = random.Random(77)
RF = 1.83                                              # face of the frame
fair = lambda z: 0.120 + 0.30 * max(0.0, RF - rad(DOOR_Z + z))
H.uvs = 1.0
loops(H, [ring(fair, lambda z: rad(z) - 0.03), ring(0.112, RF - 0.010), ring(0.102, RF)], [WHITE, WHITE])
loops(H, [ring(0.102, RF), ring(0.016, RF), ring(0.004, RF - 0.012)], [GREY, GREY])
H.uvs = 0.5
loops(H, [ring(0.004, RF - 0.012), ring(0.004, 1.735), ring(-0.012, 1.730), ring(-0.012, 1.700), ring(0.004, 1.695), ring(0.004, 1.645), ring(-0.037, 1.642), ring(-0.037, 1.597)],
      [GREY, RUBBER, RUBBER, RUBBER, GUN, RUBBER, RUBBER])    # the last two are a stop that covers the lip of the cabin's seal
H.uvs = 0.8
for x, z in [(sx * 0.655, z) for sx in (-1, 1) for z in (-0.42, -0.14, 0.14, 0.42)] + [(x, sz * 0.705) for sz in (-1, 1) for x in (-0.36, -0.12, 0.12, 0.36)]:
    if x < 0.6 or abs(z) < 0.3:
        H.bolt(T(*dat(x, z, RF - 0.002)) @ R('Z', DOOR_AZ + math.degrees(x / DOOR_R)) @ R('X', 90), 0.020, 0.014, STEEL)
polD = lambda x, z, r: polM(DOOR_AZ + math.degrees(x / DOOR_R), r, DOOR_Z + z)
KN = [z + s * 0.082 for z in (-0.42, 0.42) for s in (-1, 1)]           # hinge: the hull's knuckles, above and below the door's
HP = pol(HINGE[0], HINGE[1], 0)
for z in KN:
    H.cyl(HP + Vector((0, 0, DOOR_Z + z - 0.036)), HP + Vector((0, 0, DOOR_Z + z + 0.036)), 0.074, GUN, 14)
    H.box((0.10, 0.05, 0.066), polD(0.672, z, RF + 0.004), GUN, 0.010)
for z in (-0.30, 0.06):                                 # keepers for the dogs on the other side
    H.box((0.07, 0.05, 0.13), polD(-0.655, z, RF + 0.012), GUN, 0.012)
SB = polD(0, -0.93, rad(5.12) + 0.075)                  # a step, and an orange bar to hold on to over it
H.box((0.66, 0.17, 0.030), SB, GUN, 0.008)
H.box((0.68, 0.022, 0.050), SB @ T(0, -0.086, 0), ORANGE, 0.007)
for x in (-0.24, 0.24):
    H.box((0.035, 0.15, 0.10), SB @ T(x, 0.01, -0.06), GUN, 0.008)
H.uvs = 1.0

# the door itself, drawn closed; Crew_Door turns about the hinge line
D = Shape('Crew_Door_Mesh', 61)
D.M = T(*pol(*HINGE)).inverted()
DWW, DHH, RD, RI = DOOR_W - 0.026, DOOR_H - 0.026, RF - 0.008, 1.655      # RD, RI: its outer and inner face
de = lambda gap, r: ring(gap - 0.013, r)
flat = lambda gap: [(math.radians(math.degrees(math.atan2(x, -y)) - DOOR_AZ) * DOOR_R, z - DOOR_Z) for x, y, z in ring(gap, 1.0)]      # a ring of the rim, unrolled
holed(D, lambda x, z: dat(x, z, RD), DWW - 0.016, DHH - 0.016, DOOR_K - 0.02, WINDOW[0], WINDOW[1] + 0.035, HULL, 0.011, rings=(0, 0.4, 1), edge=flat(-0.021))
D.uvs = 0.6
rim = len(D.f)
loops(D, [de(-0.008, RD), de(0, RD - 0.008), de(0, 1.742), de(-0.012, 1.738), de(-0.012, 1.705), de(-0.022, RI)], [WHITE, GUN, RUBBER, GUN, CREAM], flip=True)
mid = D.M @ polD(0, 0, 1.75)
for f in D.f[rim:]:                                      # the rim must face away from the middle of the door
    a, b, c = (Vector(D.v[i]) for i in f[:3])
    n, q = (b - a).cross(c - a).normalized(), mid.inverted() @ ((a + c) / 2)
    e = Vector((q.x / DWW, 0, q.z / DHH))
    assert abs(n.dot(mid.to_3x3() @ Vector((0, 1, 0)))) > 0.8 or n.dot(mid.to_3x3() @ e) > 0, 'the rim of the crew door is inside out'
D.uvs = 0.8
holed(D, lambda x, z: dat(x, z, RI), DWW - 0.044, DHH - 0.044, DOOR_K - 0.03, WINDOW[0], WINDOW[1] + 0.02, CREAM, 0.011, rings=(0, 0.45, 1), flip=True, edge=flat(-0.035))
D.uvs = 1.0
WF = polD(0, WINDOW[0], 0) @ T(0, -RD, 0) @ R('X', 90)   # the round window: axis outwards
D.lathe([(0.205, -0.02), (0.205, 0.022), (0.193, 0.032), (0.160, 0.034), (WINDOW[1] + 0.004, 0.018), (WINDOW[1], 0.0), (WINDOW[1], -0.05)], WF, STEEL, 20, kinds=[STEEL, STEEL, STEEL, GUN, RUBBER, GUN])
D.lathe([(WINDOW[1] + 0.004, -0.045), (0.001, -0.040)], WF, GLASS, 16)
D.lathe([(0.001, -0.130), (WINDOW[1] + 0.022, -0.130)], WF, GLASS, 12)
D.lathe([(0.185, RI - RD - 0.002), (0.185, RI - RD - 0.018), (0.135, RI - RD - 0.012), (0.135, -0.13)], WF, BRASS, 20, inward=True)
for i in range(8):
    D.bolt(WF @ R('Z', i * 45 + 22.5) @ T(0, 0.179, 0.032), 0.013, 0.011)
D.panel(DOOR_AZ - 13.5, DOOR_AZ + 13.5, DOOR_Z - 0.53, DOOR_Z - 0.21, lambda z: RD + 0.016, t=0.03, b=0.008, kind=WHITE, rho=0.06, rivet=0.009, step=5)
for z in (-0.42, 0.42):                                  # strap hinges
    D.cyl(HP + Vector((0, 0, DOOR_Z + z - 0.040)), HP + Vector((0, 0, DOOR_Z + z + 0.040)), 0.070, STEEL, 14)
    D.panel(DOOR_AZ + 13.8, DOOR_AZ + 21.6, DOOR_Z + z - 0.045, DOOR_Z + z + 0.045, lambda q: RD + 0.022, t=0.03, b=0.006, kind=GUN, rho=0.03, step=4)
    for x in (0.42, 0.50):
        D.bolt(polD(x, z, RD + 0.020) @ R('X', 90), 0.013, 0.012, STEEL)
for z in (-0.30, 0.06):                                  # dogs that lock into the keepers
    D.box((0.17, 0.034, 0.06), polD(-0.525, z, RD + 0.016), STEEL, 0.010)
G = [polD(-0.40, z, RD) @ Vector((0, y, 0)) for z, y in ((0.10, 0.0), (0.10, -0.075), (-0.34, -0.075), (-0.34, 0.0))]
D.tube(G, 0.019, ORANGE, 8, 0.05, 3, caps=False)
for z in (0.10, -0.34):
    D.lathe([(0.040, 0), (0.040, 0.012), (0.02, 0.016)], polD(-0.40, z, RD) @ R('X', 90), GUN, 12)
D.uvs = 0.8                                              # inside: grips, dogs, plate and hand wheel, where the cabin's Door has its own
for s in (-1, 1):
    D.tube([dat(s * 0.42, z, 1.645) for z in (-0.52, 0.0, 0.52)], 0.020, ORANGE, 6, 0, 1)
    for z in (-0.36, 0.36):
        D.box((0.16, 0.05, 0.07), polD(s * 0.475, z, 1.637), STEEL, 0.010)
D.box((0.34, 0.03, 0.34), polD(0, -0.17, RI - 0.010) @ R('Y', 45), GREY, 0.02, 0.009)
D.uvs = 0.6
WM = polD(0, -0.17, 1.585)
D.ring([WM @ Vector((0.150 * math.cos(TAU * j / 16), 0, 0.150 * math.sin(TAU * j / 16))) for j in range(17)], 0.0165, ORANGE, 5)
D.cyl(WM @ Vector((0, -0.07, 0)), WM @ Vector((0, 0.03, 0)), 0.042, STEEL, 12)
for i in range(3):
    q = WM @ R('Y', i * 120 + 90)
    D.cyl(q @ Vector((0.03, 0, 0)), q @ Vector((0.145, 0, 0)), 0.011, STEEL, 6, ch=0, caps=(False, False))

# ------------------------------------------------------------------ engine bay (pilot units, scaled)
E = Shape('Rocket_Mech', 23)
BAY = T(0, 0, KZ) @ S(K, K, K)
E.M = BAY
rng = E.rng
PIV = Vector((0.0, 0.0, 3.23))
NM = T(*PIV) @ R('Z', -100) @ R('X', -11)   # nozzle frame: local -Z is the thrust axis; the gimbal adds to the lean, away from the low leg
S0, SL, RX = 0.50, 1.18, 1.27


def bell(s):
    t = max(0.0, (s - S0) / SL)
    return 0.62 + (RX - 0.62) * (1 - (1 - min(t, 1)) ** 1.75)


SE = S0 + SL
E.lathe([(bell(S0 + SL * i / 14), -(S0 + SL * i / 14)) for i in range(14, -1, -1)], NM, NOZZLE, 56)
E.uvs = 0.7
inner, NR = [], 8
for i in range(NR):
    for f, d in ((0.0, 0.052), (0.55, 0.050), (0.70, 0.024), (0.88, 0.024)):
        s = SE - (SL - 0.02) * (i + f) / NR
        inner.append((bell(s) - d, -s))
inner += [(bell(S0 + 0.02) - 0.05, -S0 - 0.02), (0.36, -0.42), (0.30, -0.25), (0.001, -0.2)]
E.lathe(inner, NM, NOZZLE, 38, inward=True, flag=1.0)
E.uvs = 1.0
E.lathe([(RX - 0.045, -SE), (RX - 0.045, -SE - 0.018), (RX + 0.02, -SE - 0.018), (RX + 0.032, -SE), (RX + 0.032, -SE + 0.045), (RX + 0.004, -SE + 0.055)], NM, GUN, 56)
for s, d, w in ((SE - 0.27, 0.016, 0.026), (1.12, 0.016, 0.026)):
    r = bell(s)
    E.lathe([(bell(s + w) - 0.003, -s - w), (r + d + 0.012, -s - w * 0.6), (r + d, -s + w * 0.6), (bell(s - w) - 0.003, -s + w)], NM, NOZZLE, 48)
SF = 0.86
E.lathe([(bell(SF + 0.05) - 0.003, -SF - 0.05), (bell(SF) + 0.055, -SF - 0.035), (bell(SF) + 0.062, -SF - 0.03), (bell(SF) + 0.062, -SF + 0.022), (bell(SF) + 0.05, -SF + 0.03), (bell(SF - 0.04) - 0.003, -SF + 0.035)],
        NM, GUN, 48, kinds=[GUN, BRASS, GUN, GUN, GUN])
for i in range(30):
    E.bolt(NM @ R('Z', i * 12) @ T(0, -bell(SF) - 0.032, -SF + 0.03), 0.015, 0.018)
E.lathe([(0.64, -0.56), (0.80, -0.55), (0.82, -0.53), (0.82, -0.47), (0.80, -0.45), (0.72, -0.44), (0.72, -0.40), (0.78, -0.39), (0.78, -0.33), (0.70, -0.32),
         (0.64, -0.26), (0.58, -0.1), (0.60, 0.04), (0.70, 0.06), (0.70, 0.14), (0.6, 0.16), (0.56, 0.5)], NM, STEEL, 32,
        kinds=[GUN, GUN, BRASS, GUN, GUN, GUN, STEEL, GUN, STEEL, GUN, GUN, GUN, GUN, STEEL, GUN, GUN])
E.lathe([(0.70, -0.30), (1.02, -0.30), (1.05, -0.27), (1.05, -0.12), (1.02, -0.09), (0.70, -0.09)], NM, STEEL, 40, kinds=[GUN, STEEL, STEEL, STEEL, GUN])
E.lathe([(1.045, -0.215), (1.062, -0.21), (1.062, -0.18), (1.045, -0.175)], NM, BRASS, 40)
for i in range(18):
    M = NM @ R('Z', i * 20 + 6)
    E.bolt(M @ T(0, -0.93, -0.09), 0.036, 0.045, GUN if i % 3 else BRASS)
    if i % 2:
        E.box((0.07, 0.05, 0.12), M @ T(0, -1.06, -0.195), GUN, 0.012)
for a in (-100, -10, 80, 170):
    E.box((0.26, 0.17, 0.27), NM @ polM(a, 1.07, -0.195), GUN, 0.03, 0.013)
    E.cyl(NM @ polM(a, 1.17, -0.195) @ Vector((-0.17, 0, 0)), NM @ polM(a, 1.17, -0.195) @ Vector((0.17, 0, 0)), 0.035, BRASS, 8)
E.ring([NM @ pol(a, 0.93, -0.64) for a in range(-180, 181, 12)], 0.058, GUN)
for a in range(-180, 180, 36):
    E.tube([NM @ pol(a, 0.93, -0.64), NM @ pol(a, 0.98, -0.72), NM @ pol(a, bell(0.80), -0.80)], 0.028, BRASS, 6, 0.05, 2)
    E.box((0.09, 0.13, 0.14), NM @ polM(a + 9, 0.92, -0.64), GUN, 0.015)
# gimbal actuators
for a in (30, 150, 270):
    p, q = pol(a, 1.62, 4.05), NM @ pol(a, 1.06, -0.36)
    E.cyl(p, p.lerp(q, 0.55), 0.085, STEEL, 12)
    E.cyl(p.lerp(q, 0.52), p.lerp(q, 0.60), 0.105, BRASS, 12)
    E.cyl(p.lerp(q, 0.58), q, 0.05, CHROME, 10)

# powerhead core and a dark drum, so that no sky shows through the bay
E.lathe([(0.62, 3.25), (0.78, 3.3), (0.78, 3.5), (0.70, 3.55), (0.70, 3.95), (0.82, 4.0), (0.82, 4.2), (0.72, 4.25), (0.72, 5.5)], kind=GUN, n=24,
        kinds=[STEEL, STEEL, GUN, GUN, STEEL, BRASS, STEEL, GUN])
E.uvs = 0.12
E.lathe([(0.6, 3.72), (1.22, 3.86), (1.30, 4.1), (1.30, 5.5)], kind=DARK, n=28)
E.uvs = 1.0


def arc_band(r, z, a0, a1, w, h, k):
    n = max(2, round((a1 - a0) / 10))
    ang = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    E.prism([((r + w / 2) * math.sin(a), -(r + w / 2) * math.cos(a)) for a in ang] + [((r - w / 2) * math.sin(a), -(r - w / 2) * math.cos(a)) for a in ang[::-1]],
            h, T(0, 0, z - h / 2), k, 0.018)
    for i in range(0, n + 1, 2):
        a = a0 + (a1 - a0) * (i + 0.5) / (n + 1)
        E.bolt(polM(a, r + w / 2, z) @ R('X', 90), 0.022, 0.018)


def fitting(p, d, r, k=STEEL):
    M = frame(p, Vector(p) + Vector(d).normalized())
    q = r * 1.55
    E.lathe([(r, -0.05), (q, -0.045), (q, 0.045), (r, 0.05)], M, k, 6)


def actuator(az, r, z0, z1, k=STEEL, rr=0.085, az1=None, r1=None):
    a, b = pol(az, r, z1), pol(az if az1 is None else az1, r if r1 is None else r1, z0)
    pt = lambda t: a + (b - a) * t
    E.cyl(pt(0), pt(0.42), rr, k, 12)
    E.cyl(pt(0.40), pt(0.46), rr * 1.35, GUN, 12)
    E.cyl(pt(0.46), pt(0.62), rr * 0.72, CHROME, 10)
    E.cyl(pt(0.60), pt(0.66), rr * 1.2, BRASS, 10)
    E.cyl(pt(0.66), pt(0.92), rr * 0.9, k, 10)
    E.cyl(pt(0.90), pt(1.0), rr * 1.25, GUN, 10)


def flange(p, d, r, k=STEEL, n=6):
    M = frame(p, Vector(p) + Vector(d))
    E.lathe([(r * 0.98, -0.055), (r * 1.48, -0.055), (r * 1.52, -0.047), (r * 1.52, -0.004), (r * 1.40, 0.0), (r * 1.52, 0.004), (r * 1.52, 0.047), (r * 1.48, 0.055), (r * 0.98, 0.055)], M, k, 16)
    for i in range(n):
        E.bolt(M @ R('Z', i * 360 / n) @ T(0, -r * 1.26, 0.055), r * 0.13 + 0.004, 0.02, BRASS if i % 2 else GUN)


def wheel(M, r=0.13, k=ORANGE):
    E.ring([M @ Vector((r * math.cos(TAU * i / 16), r * math.sin(TAU * i / 16), 0.09)) for i in range(17)], r * 0.14, k, 5)
    for i in range(4):
        E.cyl(M @ T(0, 0, 0.07) @ Vector(), M @ R('Z', i * 90) @ T(r, 0, 0.09) @ Vector(), r * 0.08, k, 4, ch=0, caps=(False, False))
    E.cyl(M @ Vector((0, 0, -0.06)), M @ Vector((0, 0, 0.10)), r * 0.22, STEEL, 8)
    E.box((r * 0.9, r * 0.9, 0.1), M @ T(0, 0, -0.1), GUN, 0.015)


def service_box(a, r, z, w, h, d, k):
    M = polM(a, r, z)
    E.box((w, d, h), M, k, 0.035, 0.012)
    E.box((w * 0.55, 0.05, h * 0.36), M @ T(-w * 0.08, -d / 2, h * 0.14), GUN if k == WHITE else STEEL, 0.015, 0.007)
    E.lathe([(0.07, 0), (0.07, 0.03), (0.05, 0.045), (0.04, 0.01), (0.001, 0.01)], M @ T(w * 0.25, -d / 2, -h * 0.25) @ R('X', 90), STEEL, 12)
    E.cyl(M @ Vector((-w * 0.25, 0, -h / 2)), M @ Vector((-w * 0.25, 0, -h / 2 - 0.15)), 0.045, BRASS, 8)


def front_set(o, full=True, wires=True):
    """The composed machinery of the pilot, turned round the bay by o degrees. full=False: a lighter variation."""
    p_ = lambda a, r, z: pol(a + o, r, z)
    arc_band(1.36, 4.00, o - 84, o - 20, 0.30, 0.22, STEEL)
    arc_band(1.30, 4.62, o - 60, o - 28, 0.22, 0.15, STEEL)
    arc_band(1.42, 3.62, o + 26, o + 74, 0.26, 0.20, GREY)
    actuator(o - 52, 1.62, 3.72, 5.3, STEEL, 0.135)
    actuator(o - 72, 1.66, 3.5, 5.2, GUN, 0.115)
    actuator(o - 44, 1.12, 2.95, 4.0, BRASS, 0.075, o - 46, 0.98)
    actuator(o + 60, 1.3, 3.0, 4.3, STEEL, 0.09, o + 58, 1.05)
    if full:
        actuator(o - 34, 1.15, 2.85, 3.95, GUN, 0.09, o - 36, 0.95)
    # the scuffed plate with a slot and corner studs
    M = polM(o - 14, 2.02, 4.62) @ R('X', -4)
    E.box((0.96, 0.16, 1.10), M, GUN if full else GREY, 0.035, 0.015)
    E.box((0.70, 0.03, 0.30), M @ T(-0.06, -0.09, 0.26), GUN, 0.01, 0.010)
    E.box((0.16, 0.05, 0.44), M @ T(0.24, -0.085, -0.20), STEEL, 0.025)
    E.box((0.30, 0.03, 0.16), M @ T(-0.24, -0.09, -0.30), GREY, 0.01, 0.008)
    E.box((0.98, 0.10, 0.10), M @ T(0, -0.05, -0.60), STEEL, 0.02, 0.010)
    for x in (-0.39, 0.39):
        for z in (-0.47, 0.47):
            E.bolt(M @ T(x, -0.08, z) @ R('X', 90), 0.034, 0.035, BRASS)
    E.box((0.74, 0.42, 1.0), polM(o - 14, 1.70, 4.75), DARK, 0.03)
    E.box((0.46, 0.34, 0.8), polM(o - 37, 1.70, 4.70), GUN, 0.05, 0.013)
    E.box((0.56, 0.36, 0.62), polM(o + 50, 1.72, 4.30), GUN, 0.03, 0.013)
    # thick pipes
    E.tube([p_(-30, 1.52, 3.86), p_(-19, 1.80, 3.80), p_(-10, 1.84, 3.78), p_(-7, 1.72, 3.34), p_(-5, 1.0, 3.20)], 0.125, STEEL, 14, 0.20, 5)
    flange(p_(-19, 1.80, 3.80), p_(-10, 1.84, 3.78) - p_(-19, 1.80, 3.80), 0.125, GUN); flange(p_(-7.6, 1.75, 3.50), (0, 0.1, 1), 0.125, STEEL)
    E.tube([p_(-62, 1.78, 5.3), p_(-62, 1.78, 4.32), p_(-54, 1.72, 3.98), p_(-45, 1.50, 3.62), p_(-41, 0.9, 3.42)], 0.115, STEEL if full else BRASS, 14, 0.22, 5)
    flange(p_(-62, 1.78, 4.62), (0, 0, 1), 0.115, GUN)
    E.tube([p_(5, 2.02, 5.3), p_(5, 2.02, 4.10), p_(9, 1.88, 3.76), p_(12, 1.0, 3.40)], 0.105, STEEL, 14, 0.20, 5)
    flange(p_(5, 2.02, 4.40), (0, 0, 1), 0.105, GUN)
    E.tube([p_(60, 1.95, 5.2), p_(58, 1.95, 3.72), p_(48, 1.8, 3.46), p_(38, 1.0, 3.30)], 0.14, GUN, 14, 0.24, 5)
    flange(p_(58.5, 1.95, 3.98), (0, 0, 1), 0.14, STEEL); flange(p_(49.5, 1.83, 3.51), p_(58, 1.95, 3.72) - p_(48, 1.8, 3.46), 0.14, BRASS)
    E.tube([p_(16, 1.6, 5.0), p_(17, 1.6, 3.78), p_(26, 1.5, 3.6), p_(28, 0.9, 3.4)], 0.065, BRASS, 8, 0.12, 4)
    # corrugated hoses
    E.ribbed([p_(-15, 1.70, 3.58), p_(-4, 2.02, 3.50), p_(8, 2.08, 3.72), p_(12, 2.06, 4.2), p_(10, 2.0, 5.2)], 0.082, BLUE if full else HOSE, 9, 0.13, 0.044)
    E.ribbed([p_(17, 2.02, 4.8), p_(18, 2.04, 4.1), p_(24, 1.98, 3.62), p_(33, 1.86, 3.60), p_(37, 1.72, 4.2)], 0.066, HOSE, 8, 0.13, 0.044)
    E.ribbed([p_(-33, 1.60, 4.15), p_(-37, 1.68, 3.75), p_(-46, 1.52, 3.36), p_(-54, 1.0, 3.14)], 0.085, HOSE, 8, 0.13, 0.044)
    # thruster pair and a diagonal strut
    for az, r in ((16, 2.16), (26, 2.18)):
        a = p_(az, r, 4.64)
        E.lathe([(0.10, -0.62), (0.13, -0.60), (0.13, -0.42), (0.17, -0.40), (0.17, -0.22), (0.12, -0.2), (0.12, 0.0), (0.2, 0.02), (0.2, 0.7)], T(*a), STEEL, 14,
                cap0=True, kinds=[BRASS, BRASS, GUN, STEEL, GUN, STEEL, GUN, GREY])
    a, b = p_(19, 2.15, 3.92), p_(38, 1.95, 3.05)
    E.cyl(a, a.lerp(b, 0.60), 0.105, GUN, 14); E.cyl(a.lerp(b, 0.56), a.lerp(b, 0.64), 0.135, BRASS, 14); E.cyl(a.lerp(b, 0.62), b, 0.062, CHROME, 12)
    E.box((0.3, 0.3, 0.9), polM(o + 38, 1.66, 3.40), GUN, 0.03, 0.01)
    wheel(polM(o - 68, 1.92, 4.0) @ R('X', 90), 0.13)
    wheel(polM(o + 3, 2.16, 4.22) @ R('X', 90), 0.10, RUST)
    wheel(polM(o + 33, 1.98, 3.95) @ R('X', 70), 0.12)
    # wiring bundles
    for a0, a1, z0, z1 in ((-80, -36, 4.9, 3.6), (-30, 14, 3.55, 4.6), (14, 60, 4.7, 3.5)):
        for j in range(3 if full else 2 if wires else 0):
            w = rng.uniform(-0.03, 0.03)
            E.tube(smooth_path([p_(a0 + (a1 - a0) * t + rng.uniform(-1.5, 1.5), 1.62 + w + 0.04 * math.sin(t * 9 + j), z0 + (z1 - z0) * t - 0.28 * math.sin(math.pi * t) + j * 0.022)
                               for t in (0, 0.25, 0.5, 0.75, 1)], 0.18), 0.015, rng.choice([RUBBER, RUBBER, ORANGE, BLUE]), 4, caps=False)


front_set(20)
E.uvs = 0.6
front_set(150, False)
E.uvs = 0.5
front_set(-94, False, False)
E.uvs = 1.0
for q in ((-70, 1.98, 4.10, 0.46, 0.44, 0.26, WHITE), (-104, 1.98, 4.05, 0.46, 0.50, 0.28, WHITE), (-88, 2.02, 3.82, 0.34, 0.40, 0.24, GREY), (80, 1.98, 4.0, 0.46, 0.5, 0.28, GREY),
          (134, 2.02, 4.1, 0.40, 0.60, 0.26, WHITE), (152, 2.0, 3.95, 0.34, 0.42, 0.26, GREY), (246, 2.0, 3.95, 0.44, 0.56, 0.3, WHITE), (205, 1.9, 3.7, 0.5, 0.6, 0.3, GUN)):
    service_box(*q)

# routed pipework: down from the ceiling, sideways jogs, into the core
KP = [STEEL] * 3 + [BRASS] * 2 + [GUN] * 7 + [HOSE] * 3
for r0, cnt in ((1.36, 18), (1.56, 17), (1.78, 12)):
    for i in range(cnt):
        az = 360 * (i + rng.random() * 0.8) / cnt
        E.uvs = 0.4
        rr = rng.choice([0.038, 0.045, 0.055, 0.07])
        r1 = r0 + rng.uniform(-0.06, 0.06)
        pts, z = [pol(az, r1, 5.42)], rng.uniform(4.0, 4.9)
        for _ in range(rng.choice([1, 2, 2])):
            pts.append(pol(az, r1, z))
            da = rng.choice([-1, 1]) * rng.uniform(5, 17)
            pts.append(pol(az + da / 2, r1 * 1.004, z))
            az += da
            pts.append(pol(az, r1, z))
            if rng.random() < 0.6:
                fitting(pol(az, r1, z - 0.13), (0, 0, 1), rr, rng.choice([STEEL, BRASS, GUN]))
            z -= rng.uniform(0.25, 0.55)
            if z < 3.45:
                break
        z = max(z, 3.3)
        pts += [pol(az, r1, z), pol(az + rng.uniform(-6, 6), 0.75, z - rng.uniform(0.02, 0.2))]
        E.tube(pts, rr, rng.choice(KP), 5 if rr < 0.045 else 6, rr * 2.4, 2, caps=False)
E.uvs = 0.6
for i in range(30):
    az, z, r, s = rng.uniform(0, 360), rng.uniform(3.35, 4.9), rng.uniform(1.25, 1.6), rng.uniform(0.08, 0.16)
    M, k = polM(az, r, z), rng.choice([STEEL, GUN, GUN, GREY, GREY, BRASS])
    if rng.random() < 0.6:
        E.box((s * rng.uniform(0.8, 1.8), s, s * rng.uniform(0.7, 1.6)), M, k, 0.01, 0.006)
    else:
        E.cyl(M @ Vector((0, 0, -s)), M @ Vector((0, 0, s)), s * 0.5, k, 8)
        E.cyl(M @ Vector((0, 0, s)), M @ Vector((0, 0, s * 1.3)), s * 0.3, BRASS, 6)
E.uvs = 0.4
for a in range(0, 360, 60):   # thrust-frame beams
    b0, b1 = pol(a + 10, 1.95, 5.4), pol(a + 18, 0.8, 3.7)
    E.box((0.12, 0.16, (b1 - b0).length), frame(b0, b1) @ T(0, 0, (b1 - b0).length / 2), GUN, 0.02)
for a, r, z0, z1, rr, k in ((100, 1.55, 3.2, 5.2, 0.27, STEEL), (124, 1.62, 3.4, 5.2, 0.27, GOLD), (-114, 1.6, 3.3, 5.2, 0.27, WHITE), (182, 1.5, 3.2, 5.2, 0.36, STEEL), (226, 1.6, 3.4, 5.2, 0.28, GOLD), (-42, 1.6, 3.4, 5.2, 0.30, STEEL)):
    P = pol(a, r, 0)
    E.lathe([(0.02, z0), (rr * 0.6, z0 + 0.03), (rr * 0.93, z0 + 0.12), (rr, z0 + 0.25), (rr, z1 - 0.2), (rr * 0.7, z1)], T(P.x, P.y, 0), k, 18)
    for z in (z0 + 0.35, z1 - 0.75):
        E.lathe([(rr, z - 0.04), (rr + 0.02, z - 0.035), (rr + 0.02, z + 0.035), (rr, z + 0.04)], T(P.x, P.y, 0), GUN, 18)
# loose hoses hanging down to the soil
soil = lambda a, r, up=0.05: (BAY.inverted() @ TO_SHIP) @ (pol(a, r, 0.03 * r * r + up))
E.uvs = 0.7
for a, da in ((52, 16), (-78, -14), (136, 14)):
    E.ribbed([pol(a, 1.85, 4.3), pol(a + da * 0.3, 2.08, 3.2), pol(a + da * 0.5, 2.0, 2.2), soil(a + da * 0.6, 1.50, 0.42), soil(a + da * 0.85, 1.60, 0.12), soil(a + da * 1.4, 1.78, 0.035), soil(a + da * 2.2, 1.74, 0.03), soil(a + da * 2.8, 1.95, 0.03), soil(a + da * 2.7, 2.25, 0.03)], 0.055, HOSE, 6, 0.13, 0.06)

# ------------------------------------------------------------------ service arm with Mira's terminal at the front (ship frame, metres)
E.M = Matrix.Identity(4)
E.uvs = 1.0
AY = -1.52
E.box((0.46, 0.16, 0.24), T(0, -1.72, 3.86), WHITE, 0.03, 0.010)
for x in (-0.15, 0.15):
    E.box((0.075, 0.095, 2.42), T(x, AY, 2.60), ORANGE, 0.016, 0.009)
    E.cyl((x, AY, 1.42), (x, AY, 1.10), 0.028, CHROME, 10)
    E.box((0.11, 0.12, 0.10), T(x, AY, 1.42), GUN, 0.015)
for z in (3.55, 3.20, 2.85, 2.50, 2.15):
    E.cyl((-0.15, AY, z), (0.15, AY, z), 0.018, STEEL, 8, caps=(False, False))
E.box((0.40, 0.03, 0.56), T(0, AY, 1.76), GREY, 0.012, 0.008)       # rack plate: the navigation core docks here
for x in (-0.23, 0.23):
    E.box((0.05, 0.10, 0.44), T(x, AY - 0.03, 1.76), GUN, 0.010)
for z in (1.62, 1.90):
    E.box((0.22, 0.03, 0.03), T(0, AY - 0.025, z), STEEL, 0.006)
E.lathe([(0.05, 0), (0.05, 0.03), (0.035, 0.04), (0.03, 0.01), (0.001, 0.01)], T(0, AY - 0.015, 1.76) @ R('X', 90), BRASS, 12)
# the terminal: hood, bezel, keys. The screen (0.50 x 0.36 m) is added by rocket.ts at TERM
TERM = Vector((0, -1.475, 1.0))
E.box((0.68, 0.24, 0.52), T(0, TERM.y + 0.145, 1.0), WHITE, 0.035, 0.010)
for s in (-1, 1):
    E.box((0.05, 0.10, 0.50), T(s * 0.305, TERM.y - 0.005, 1.0), ORANGE, 0.012, 0.006)
    E.cyl((s * 0.20, TERM.y + 0.12, 0.76), (s * 0.20, TERM.y + 0.12, 0.66), 0.035, BRASS, 10)
E.prism([(-0.36, 0), (0.36, 0), (0.33, 0.17), (-0.33, 0.17)], 0.03, T(0, TERM.y + 0.03, 1.235) @ R('X', 180) , GUN, 0.006)
E.box((0.56, 0.05, 0.05), T(0, TERM.y, 0.785), GUN, 0.010)
for i in range(6):
    E.box((0.055, 0.02, 0.030), T(-0.20 + i * 0.08, TERM.y - 0.030, 0.787), ORANGE if i == 5 else STEEL, 0.006)
E.box((0.56, 0.02, 0.42), T(0, TERM.y + 0.022, 1.0), DARK, 0.004)
E.ribbed([(0.24, AY + 0.02, 1.2), (0.36, AY - 0.02, 1.5), (0.33, AY + 0.05, 2.3), (0.36, AY + 0.0, 3.0), (0.24, -1.6, 3.7)], 0.032, HOSE, 7, 0.13, 0.036)

# ------------------------------------------------------------------ landing legs: same parts, different piston lengths
B1_, B2_ = 1.55, 2.02   # end of the barrel and of its collar along the strut (pilot units)


def leg(az, name):
    L = Shape(name, 31)
    back = (R('Z', az) @ S(K, K, K)).inverted()
    L.M = back.inverted()
    ground = TO_SHIP @ T(*pol(az, FEET[az], SOIL[az] - 0.035))
    F = back @ ground @ R('Z', az) @ S(K, K, K)     # pad frame, upright on the soil
    top, ank = Vector((0, -2.31, 4.72)), F @ Vector((0, 0, 0.58))
    LM = frame(top, ank, (0, 1, 0))
    LL = (ank - top).length
    yo = LM.inverted().to_3x3() @ Vector((0, -1, 0))
    yo = 1 if yo.y > 0 else -1
    print('LEG', az, 'length', round(LL * K, 2), 'm, piston', round((LL - B2_) * K, 2))
    # shoulder housing
    L.box((0.98, 0.72, 1.00), T(0, -2.22, 4.80) @ R('X', 10), WHITE, 0.09, 0.010)
    L.box((0.60, 0.14, 0.50), T(0, -2.60, 4.84) @ R('X', 10), GREY, 0.03, 0.009)
    L.box((0.42, 0.50, 0.80), T(-0.60, -2.12, 4.40) @ R('X', 8), WHITE, 0.05, 0.009)
    L.box((0.30, 0.40, 0.60), T(0.58, -2.10, 4.42) @ R('X', 8), GREY, 0.05, 0.009)
    L.lathe([(0.28, -0.02), (0.37, 0.0), (0.37, 0.16), (0.345, 0.19), (0.345, 0.23), (0.37, 0.25), (0.37, 0.34), (0.34, 0.37), (0.30, 0.37), (0.27, 0.32), (0.26, 0.2)], LM, GUN, 24,
            kinds=[GUN, GREY, STEEL, GUN, STEEL, GREY, STEEL, GUN, DARK, DARK])
    for i in range(10):
        L.bolt(LM @ R('Z', i * 36) @ T(0, -0.32, 0.37), 0.018, 0.016)
    L.lathe([(0.21, 0.3), (0.245, 0.45), (0.245, 0.52), (0.22, 0.54), (0.275, 0.56), (0.275, 0.64), (0.24, 0.67), (0.22, 0.72)], LM, STEEL, 24, kinds=[GUN, STEEL, CHROME, STEEL, GUN, STEEL, STEEL])
    # orange barrel, white collar, chrome piston
    L.lathe([(0.24, 0.68), (0.31, 0.72), (0.36, B1_)], LM, ORANGE, 28)
    L.lathe([(0.36, B1_), (0.40, B1_ + 0.02), (0.415, B2_ - 0.04), (0.395, B2_), (0.35, B2_), (0.32, B2_ - 0.06), (0.22, B2_ - 0.08)], LM, WHITE, 28, kinds=[WHITE, WHITE, WHITE, STEEL, GUN, DARK])
    for s, r in ((0.80, 0.316), (1.10, 0.334), (1.40, 0.352)):
        L.lathe([(r, s - 0.04), (r + 0.014, s - 0.035), (r + 0.015, s + 0.035), (r + 0.003, s + 0.04)], LM, GUN if s < 1 else ORANGE, 28)
    for i in range(12):
        L.bolt(LM @ T(0, 0, B2_ - 0.25) @ R('Z', i * 30) @ T(0, -0.405, 0) @ R('X', 90), 0.019, 0.016)
    L.lathe([(0.27, B2_ - 0.12), (0.27, B2_ + 0.03), (0.25, B2_ + 0.05), (0.205, B2_ + 0.06)], LM, RUBBER, 24)
    L.lathe([(0.200, B2_ - 0.1), (0.200, LL - 0.40)], LM, CHROME, 28)
    L.lathe([(0.195, LL - 0.46), (0.250, LL - 0.44), (0.250, LL - 0.36), (0.232, LL - 0.35), (0.232, LL - 0.26), (0.250, LL - 0.25), (0.250, LL - 0.20), (0.19, LL - 0.18)], LM, GUN, 20, kinds=[GUN, STEEL, GUN, GUN, GUN, STEEL, GUN])
    L.box((0.28, 0.28, 0.42), LM @ T(0, 0, LL - 0.09), GUN, 0.05, 0.012)
    # rails with their own small rams
    for sx, sc in ((-1, 1.0), (1, 0.8)):
        x, yi = sx * 0.36, -0.26 * yo
        L.box((0.16 * sc, 0.22 * sc, 0.80), LM @ T(x, yi, 1.15), WHITE if sx < 0 else GREY, 0.03, 0.012)
        L.box((0.20 * sc, 0.27 * sc, 0.36), LM @ T(x * 1.02, yi, 1.55), WHITE, 0.05, 0.012)
        for s in (0.88, 1.28, 1.64):
            L.box((0.2, 0.16, 0.12), LM @ T(x * 0.8, yi * 0.8, s), GUN, 0.02)
        p = lambda s: LM @ Vector((x * 1.02, yi, s))
        L.cyl(p(1.70), p(2.06), 0.060, GUN, 10)
        L.cyl(p(2.04), p(LL - 0.28), 0.032, CHROME, 8)
        L.cyl(p(2.05), p(2.10), 0.072, BRASS, 10)
        L.cyl(p(LL - 0.34), p(LL - 0.12), 0.052, GUN, 8)
    L.tube(smooth_path([LM @ Vector(q) for q in ((-0.30, -0.16 * yo, 0.7), (-0.44, -0.10 * yo, 1.0), (-0.45, -0.08 * yo, 1.4), (-0.46, -0.08 * yo, 1.9), (-0.28, -0.10 * yo, 2.2))], 0.05), 0.030, HOSE, 6, 0, 1, rib=0.12, ribstep=0.055)
    L.box((0.22, 0.05, 0.36), LM @ T(0, 0, 1.24) @ R('Z', 180 if yo > 0 else 0) @ T(0, -0.335, 0), GREY, 0.012, 0.008)
    # braces up to the hull
    for sx in (-1, 1):
        a, b = Vector((sx * 0.92, -1.75, 4.45)), LM @ Vector((sx * 0.24, -0.30 * yo, 1.45))
        L.cyl(a, a.lerp(b, 0.62), 0.078, GREY, 12)
        L.cyl(a.lerp(b, 0.30), a.lerp(b, 0.38), 0.095, STEEL, 12)
        L.cyl(a.lerp(b, 0.58), a.lerp(b, 0.66), 0.098, GUN, 12)
        L.cyl(a.lerp(b, 0.66), b, 0.045, CHROME, 10)
        L.cyl(a - Vector((0.1, 0, 0)), a + Vector((0.1, 0, 0)), 0.11, GUN, 12)
        L.cyl(b - Vector((0.09, 0, 0)), b + Vector((0.09, 0, 0)), 0.09, GUN, 12)
    # foot: gussets, pin, dished pad with a rusty orange rim
    gus = [(-0.50, 0.0), (0.50, 0.0), (0.44, 0.10), (0.16, 0.62), (0.08, 0.68), (-0.08, 0.68), (-0.16, 0.62), (-0.44, 0.10)]
    for sx in (-1, 1):
        L.prism(gus, 0.05, F @ T(sx * 0.23 - 0.025, 0, 0.09) @ R('Z', 90) @ R('X', 90), GREY, 0.012, 0.013)
        L.prism([(0, 0), (0.30, 0), (0.30, 0.04), (0.06, 0.36), (0, 0.36)], 0.045, F @ T(sx * 0.255, 0.0225, 0.09) @ S(sx, 1, 1) @ R('X', 90), GREY, 0.01)
    L.cyl(F @ Vector((-0.34, 0, 0.58)), F @ Vector((0.34, 0, 0.58)), 0.08, STEEL, 16)
    for sx in (-1, 1):
        L.cyl(F @ Vector((sx * 0.29, 0, 0.58)), F @ Vector((sx * 0.35, 0, 0.58)), 0.11, GUN, 6)
    L.lathe([(0.74, -0.14), (0.79, -0.03), (0.79, 0.055), (0.80, 0.06), (0.80, 0.135), (0.78, 0.155), (0.705, 0.155), (0.68, 0.095), (0.45, 0.075), (0.42, 0.105), (0.001, 0.115)], F, RUST, 36,
            kinds=[RUST, RUST, ORANGE, ORANGE, ORANGE, ORANGE, RUST, RUST, GREY, GREY])
    for i in range(6):
        L.prism([(-0.695, 0.07), (-0.36, 0.07), (-0.36, 0.20), (-0.695, 0.125)], 0.06, F @ R('Z', i * 60 + 30) @ T(-0.03, 0, 0) @ R('Z', 90) @ R('X', 90), RUST, 0.012)
        L.bolt(F @ R('Z', i * 60) @ T(0, -0.742, 0.153), 0.022, 0.016)
    return L.obj()


# ------------------------------------------------------------------ torn wires at the hole, and the four repairs
W = Shape('Wires_Torn', 41)
W.uvs = 0.9
wr = random.Random(12)
hx = lambda x, r, z: pol(180 - math.degrees(x / rh), r, z)   # x to the right when seen from behind... towards +X
gz = lambda x, r, up: (lambda p: (p.x, p.y, p.z))(TO_SHIP @ Vector((x, r, 0.03 * r * r + up)))
for i, k in enumerate((RUBBER, GREY, SKY, RUBBER, RED, BRASS, YELLOW, GUN)):
    x = (-0.15, 0.02, 0.13, -0.07, 0.17, 0.06, -0.02, -0.12)[i]
    out = (0.42, 0.33, 0.47, 0.20, 0.24, 0.30, 0.17, 0.26)[i]
    drop_ = (0.0, 0.0, 0.0, 0.55, 0.62, 0.35, 0.20, 0.42)[i]
    end = [Vector((x * 1.9, rh + out + 0.12, 0)), Vector((x * 2.6 + 0.1, rh + out + 0.42, 0))]
    p = [Vector((x * 0.7, 1.35, 1.52 + 0.05 * (i % 3))), Vector((x, 1.62, 1.50 + 0.05 * (i % 3))), Vector((x * 1.1, rh + 0.02, 1.40 + 0.04 * (i % 2))), Vector((x * 1.4, rh + out * 0.62, 1.12 + drop_ * 0.2))]
    if drop_:
        p.append(Vector((x * 1.7, rh + out * 0.75, 0.72 + drop_ * 0.5)))
    else:
        for e, up in zip(end, (0.06, 0.03)):
            q = TO_SHIP @ Vector((SHIP @ Vector((e.x, e.y, 0.9)))[:2] + (0,))
            q = TO_SHIP @ (Vector((*(SHIP @ Vector((e.x, e.y, 0.6)))[:2], 0.03 * e.y * e.y + up)))
            p.append(q)
    path = smooth_path(p, 0.06)
    W.tube(path, 0.0145 if i < 3 else 0.0105, k, 5, 0, 1)
    d = (path[-1] - path[-2]).normalized()
    for j in range(3 if k != BRASS else 0):   # frayed copper
        s = Vector((wr.uniform(-1, 1), wr.uniform(-1, 1), wr.uniform(-0.2, 1))) * 0.022
        W.cyl(path[-1], path[-1] + d * 0.05 + s * 0.8, 0.0035, BRASS, 4, ch=0, caps=(False, False))

R1 = Shape('Repair_1_Mesh', 51)   # fuel pump, hung in the open bay right of the terminal
PMP = polM(27, 1.56, 2.62)
pump(R1, PMP)
R1.uvs = 0.8
R1.box((0.40, 0.06, 0.12), PMP @ T(0, 0.23, 0.05), NEW_STEEL, 0.012, 0.007)
for x in (-0.16, 0.16):
    R1.box((0.06, 0.05, 1.10), PMP @ T(x, 0.24, 0.62), NEW_WHITE, 0.012, 0.007)
R1.tube([PMP @ Vector((0, 0, 0.27)), PMP @ Vector((0, 0, 0.55)), PMP @ Vector((0.10, 0.12, 0.75)), PMP @ Vector((0.10, 0.12, 1.35))], 0.05, NEW_STEEL, 12, 0.12, 4)
R1.tube([PMP @ Vector((0.33, 0, 0.17)), PMP @ Vector((0.33, 0, 0.42)), PMP @ Vector((0.33, 0.25, 0.62)), PMP @ Vector((0.30, 0.45, 0.75))], 0.045, NEW_ORANGE, 10, 0.10, 4)
R1.tube([PMP @ Vector((0, 0, -0.33)), PMP @ Vector((0, 0.02, -0.45)), PMP @ Vector((-0.05, 0.40, -0.40))], 0.045, NEW_STEEL, 10, 0.10, 4)

R2 = Shape('Repair_2_Mesh', 52)   # antenna on the shoulder, looking to the sky over the arrival side
AB = polM(7, rad(5.24) + 0.02, 5.24)          # left of the crew door's swing, and low enough to keep the porthole in view from the soil
DISH = AB @ T(0, -0.46, 0.13) @ R('Z', 12) @ R('X', 38) @ T(0, 0, -0.16)      # the joint on top of the mast; the dish opens along its +Z
J = AB.inverted() @ DISH.translation
R2.box((0.26, 0.10, 0.34), AB @ T(0, 0.0, 0), NEW_WHITE, 0.02, 0.008)
R2.tube([AB @ Vector((0, -0.04, -0.09)), AB @ Vector((0, J.y + 0.02, -0.08)), AB @ (J + Vector((0, 0, -0.03)))], 0.040, NEW_STEEL, 10, 0.06, 4)
R2.cyl(AB @ Vector((0, -0.04, 0.08)), AB @ Vector((0, J.y + 0.07, -0.05)), 0.018, NEW_STEEL, 8)
R2.lathe([(0.001, -0.052), (0.036, -0.040), (0.052, 0.0), (0.036, 0.040), (0.001, 0.052)], AB @ T(*J), GUN, 12)      # ball joint
R2.tube(smooth_path([AB @ Vector((0.10, -0.05, 0.05)), AB @ Vector((0.17, -0.20, -0.02)), AB @ Vector((0.12, J.y + 0.03, -0.13)), AB @ (J + Vector((0.025, 0.0, -0.045)))], 0.04), 0.012, RED, 5, 0, 1)
AIM = (97, 25)
R2D = Shape('Repair_2_Dish_Mesh', 52)         # it turns on the joint; the code may aim it (movie B: slowly to the Earth)
R2D.M = R('X', 90)                            # the empty's glTF +Z is the dish's axis, so that Object3D.lookAt aims it
LAMP2 = R2D.M @ antenna(R2D, T(0, 0, 0.16))
DISH = DISH @ R('X', -90)

R3 = Shape('Repair_3_Mesh', 53)   # navigation core in the rack of the service arm, just above the terminal
CM = T(0, AY - 0.25, 1.76)
SCR3 = core(R3, CM)
R3.tube(smooth_path([CM @ Vector((0.20, 0.16, 0.20)), CM @ Vector((0.30, 0.16, 0.34)), CM @ Vector((0.22, 0.20, 0.55)), CM @ Vector((0.16, 0.22, 0.80))], 0.05), 0.016, YELLOW, 6, 0, 1)

R4 = Shape('Repair_4_Mesh', 54)   # igniter at the throat, seen under the skirt at the back; new wiring and a cage over the hole
IM = polM(146, 1.30, 2.30) @ R('X', 158)
TIP4 = igniter(R4, IM)
R4.box((0.30, 0.10, 0.14), IM @ T(0, 0.17, -0.10), NEW_STEEL, 0.015, 0.007)
R4.tube([IM @ Vector((0, 0.2, -0.1)), IM @ Vector((0, 0.42, -0.35)), IM @ Vector((0, 0.42, -1.0))], 0.035, NEW_WHITE, 8, 0.1, 3)
on = lambda v: Vector((v[0], math.sqrt(max(0.1, v[1] ** 2 - v[0] ** 2)), v[2]))
for i, k in enumerate((RED, YELLOW, SKY)):       # the new harness: dark sleeves, each with a small coloured tag
    x = (i - 1) * 0.062
    path = smooth_path([on(q) for q in ((x, rh + 0.06, 1.70), (x, rh + 0.075, 1.95), (x * 0.8, rh + 0.085, 2.25), (x * 0.8 + 0.03, rh + 0.09, 2.56), (x * 0.7 + 0.05, rh + 0.07, 2.76), (x * 0.7 + 0.05, rh - 0.05, 2.84))], 0.10)
    R4.tube(path, 0.021, RUBBER, 6, 0, 1)
    c = min(range(1, len(path) - 1), key=lambda j: abs(path[j].z - (2.06 + 0.07 * i)))
    d = (path[c + 1] - path[c - 1]).normalized() * 0.022
    R4.cyl(path[c] - d, path[c] + d, 0.026, k, 8)
for z, w in ((1.93, 0.26), (2.27, 0.23), (2.62, 0.23)):   # clamps
    R4.box((w, 0.06, 0.05), polM(180 - math.degrees((0.04 if z > 2.5 else 0) / rh), rh + 0.095, z), GREY, 0.012, 0.008)
# a riveted cover over the hole, standing clear of the torn metal
R4.panel(167.5, 192.5, 1.07, 1.80, rad, t=0.15, b=0.020, kind=NEW_STEEL, off=0.155, rho=0.10, rivet=0.010, step=6)
R4.panel(168.3, 191.7, 1.40, 1.50, rad, t=0.02, b=0.006, kind=NEW_ORANGE, off=0.170, rho=0.02, rivet=0, step=6)
for a in (166.2, 193.8):
    for z in (1.20, 1.65):
        R4.box((0.11, 0.025, 0.09), polM(a, rh + 0.03, z), NEW_STEEL, 0.008, 0.007)
        R4.bolt(polM(a, rh + 0.043, z) @ R('X', 90), 0.017, 0.014, STEEL)

# ember: the hot ragged edge of the hole, lit by rocket.ts
V, F = [], []
for k in (0.0, 0.22, 0.42):
    for i in range(NP):
        p, q = Vector(tongue(3, i, 0.004)[0]), Vector(tongue(4, i, 0.004)[0])
        V.append(tuple(p.lerp(q, k)))
for r_ in (0, 1):
    for i in range(NP):
        i2 = (i + 1) % NP
        F.append([r_ * NP + i, r_ * NP + i2, (r_ + 1) * NP + i2, (r_ + 1) * NP + i])
a, b, c = (Vector(V[q]) for q in F[0][:3])
if (b - a).cross(c - a).dot(pol(cx, 1, 0)) < 0:
    F = [f[::-1] for f in F]

hull, mech = H.obj(), E.obj()
door, tails = D.obj(), [b.obj() for b in NT]
door.location = pol(*HINGE)
legs = [leg(az, 'Leg%d' % i) for i, az in enumerate(LEGS)]
wires = W.obj()
reps = [b.obj() for b in (R1, R2, R3, R4, R2D)]
dish = reps[4]
dish.matrix_world = DISH
assert len({len(o.data.polygons) for o in legs}) == 1, 'the legs must share their topology'
for o in [hull, door, mech] + legs + tails + [wires] + reps:
    print('PART', o.name, tris(o), 'tris', flush=True)

# drop what nobody can see: from all round, close and far, low and from above the engine
bpy.context.view_layer.update()
views = [TO_SHIP @ pol(a, r, z) for i, (r, z, n) in enumerate(((3.2, 0.7, 12), (3.4, 2.0, 12), (5.5, 0.8, 12), (9, 3.0, 8), (14, 9.0, 6))) for a in [360 * (j + 0.5 * (i % 2)) / n for j in range(n)]]
if 'nocull' not in A:
    drop_faces(mech, hidden(mech, [hull, mech], views))
    dead = None
    for o in legs:
        d = hidden(o, [o, hull], views)
        dead = d if dead is None else dead & d
    for o in legs:
        drop_faces(o, dead)
    drop_faces(hull, hidden(hull, [hull, mech], views))

pack_tight([hull, door], RES)
pack_tight([mech, legs[0], wires] + reps, RES)
n = len(legs[0].data.loops)
uv = np.empty(n * 2, 'f')
legs[0].data.uv_layers['UVMap'].data.foreach_get('uv', uv)
for o in legs[1:]:
    o.data.uv_layers['UVMap'].data.foreach_set('uv', uv)

maps = {}
if 'maps' in A:
    maps = {f'Rocket_{n}': {k: os.path.join(A['maps'], f'rocket_{n.lower()}_{k}.png') for k in ('color', 'orm', 'normal')} for n in ('Hull', 'Mech', 'Name')}
elif 'geo' not in A or 'look' in A:
    LIVERY = '''
    if (zz > 4.21 && zz < 4.80) o = 1;                                      // broad band above the engine
    if (zz > 7.52 && zz < 8.02) o = 1;                                      // ring under the windows
    if (zz > 9.93) o = 1;                                                   // nose
    if (aa > 67 && aa < 112 && zz > 5.06 && zz < 6.10) o = 1;               // single plates
    if (aa < -108 && aa > -146 && zz > 5.06 && zz < 6.10) o = 1;
    if (aa > 130 && aa < 160 && zz > 3.2 && zz < 4.21) o = 1;
    if (aa > -76 && aa < -44 && zz > 6.10 && zz < 6.62) o = 1;
'''
    hp = pol(cx, rad(cz), cz)
    game_paint(UP, 0.62, livery=LIVERY, scorch=(hp.x, hp.y, hp.z, 0.36))
    # the name: worn stencil, her brush over it in thick navy paint; and the soot that hides it on the tail until Bolt wipes it (Dusty)
    patch('float Drop = 0,', 'color Ltr = 0, float Dusty = 0, float Drop = 0,')
    a_ = LH.UBER_OSL.index('    letter = Txt; float tx'); b_ = LH.UBER_OSL.index('\n', LH.UBER_OSL.index('base = mix(base, color(0.035, 0.035, 0.045), tx'))
    TX = LH.UBER_OSL[a_:b_]
    patch(TX, TX + '''
    { float old = Ltr[1] * (1 - 0.7 * ss(0.04, 0.26, fbm(p * 21.0 + 3.0, 5)));            // 22 years of weather, half gone
      base = mix(base, color(0.045, 0.045, 0.055), old * (1 - o) * 0.80);
      brush = Ltr[2]; letter = max(letter, max(old * 0.7, brush)); }''')
    patch('  color clean0 = base;', '  if (kind == 38) { base = color(0.66, 0.575, 0.43) * (1 + 0.10 * noise("perlin", p * 2.3)); rough = 0.50; paint = 1; under = color(0.20, 0.185, 0.165); wear = 0.3; }\n  color clean0 = base;')
    patch('  // ---- plate features', '''  if (hull && brush > 0) {
    base = mix(base, color(0.011, 0.023, 0.058) * (0.75 + 0.5 * brush), ss(0.0, 0.7, brush) * 0.97); rough = mix(rough, 0.34, brush); ht += 0.0016 * brush;
  }
  // ---- plate features''')
    patch('  float aoa = mix(1, AOL, 0.35);', '''  if (hull && Dusty > 0) {
    float ta = degrees(atan2(p[0], -p[1])); if (ta < 0) ta += 360;
    float e = min(min(ta - %f, %f - ta) * 0.052, min(1.6 * (p[2] - %f), 2.6 * (%f - p[2]))) + 0.09 * nM + 0.05 * nF;
    float so2 = ss(-0.01, 0.12, e) * ss(0.0, 0.03, min(min(ta - %f, %f - ta) * 0.0337, min(p[2] - %f, %f - p[2])));
    float grain = fbm(p * vector(6, 6, 2.6) + 7.0, 6), fine = fbm(p * 60.0, 4);
    float cover = clamp(0.955 + 0.30 * grain + 0.20 * fine, 0.92, 0.985);     // some dark strokes may be guessed;
    so2 *= mix(cover, 0.995, (1 - ss(3.02, 3.05, p[2])) * (1 - ss(177.0, 177.8, ta))) * Dusty;     // OUT and the line through it not at all
    base = mix(base, color(0.105, 0.094, 0.082) * (1 + 0.7 * grain + 0.6 * fine), so2); rough = mix(rough, 0.92, so2); metal *= 1 - so2; ht = mix(ht, 0.3 * (ht - 0.0016 * brush) + 0.0012 * fine, so2);
  }
  float aoa = mix(1, AOL, 0.35);''' % (TAIL * 2))
    patch('  float letter = 0;\n', '  float letter = 0, brush = 0;\n')
    bpy.ops.mesh.primitive_plane_add(size=60)      # the soil, for contact occlusion only
    gp = bpy.context.object
    gp.matrix_world = TO_SHIP @ T(0, 0, 0.12)
    TXT = NAME.sheet(bpy, text_mask, bold)
    mat = paint_material(TXT, (0, 1, 0, 1), bevel=0.012, ao=0.9, ao_small=0.085, deep=1)
    PLACES = [(*NAME_AT, NAME_AT[2], 0, NAME.NAME, 1.0)]     # azimuth, foot, scale up and across; x of the row at that azimuth, row, where it ends (0..1)
    PLACES += [(a, z, h / NAME.SEVEN_H, w / NAME.SEVEN_W, NAME.SEVEN_W / 2, NAME.SEVEN, (NAME.SEVEN_W - NAME.X0) / (NAME.X1 - NAME.X0) + 0.002) for a, z, h, w in SEVENS]
    code = '''shader m(point Po = 0, output vector UV = 0) {
  float az = degrees(atan2(Po[0], -Po[1])), z = Po[2], r = hypot(Po[0], Po[1]); UV = vector(-1, -1, 0);
  float side[%d] = {%s}, z0[%d] = {%s}, up[%d] = {%s}, un[%d] = {%s}, mid[%d] = {%s}, row[%d] = {%s}, end[%d] = {%s};
  for (int i = 0; i < %d; i++) {
    float d = az - side[i]; d -= 360 * floor(d / 360 + 0.5); d = radians(d) * r;
    float u = (d / un[i] + mid[i] - (%f)) / %f, v = ((z - z0[i]) / up[i] - (%f)) / %f;
    if (u > 0 && u < end[i] && v > 0.004 && v < 0.996) UV = vector(u, (row[i] + v) / %d, 0);
  }
}''' % (*(q for k in range(7) for q in (len(PLACES), ', '.join(str(n[k]) for n in PLACES))), len(PLACES), NAME.X0, NAME.X1 - NAME.X0, NAME.Y0, NAME.Y1 - NAME.Y0, NAME.ROWS)
    for node in mat.node_tree.nodes:
        if node.type == 'SCRIPT' and node.name != 'UBER':
            t = bpy.data.texts.new('map2.osl')
            t.write(code)
            node.script = t
            node.update()
            geo = next(q for q in mat.node_tree.nodes if q.type == 'NEW_GEOMETRY')
            img = next(q for q in mat.node_tree.nodes if q.type == 'TEX_IMAGE')
            mat.node_tree.links.new(geo.outputs['Position'], node.inputs[0])
            mat.node_tree.links.new(node.outputs[0], img.inputs[0])
            sep = mat.node_tree.nodes.new('ShaderNodeSeparateColor')
            mat.node_tree.links.new(img.outputs[0], sep.inputs[0])
            mat.node_tree.links.new(sep.outputs[0], mat.node_tree.nodes['UBER'].inputs['Txt'])
            mat.node_tree.links.new(img.outputs[0], mat.node_tree.nodes['UBER'].inputs['Ltr'])
    mat.node_tree.nodes['UBER'].inputs['Scale'].default_value = 1.3
    mat.node_tree.nodes['UBER'].inputs['Dusty'].default_value = 1
if 'look' in A:
    for o in [hull, door, mech] + legs + tails + [wires] + reps:
        o.data.materials.clear()
        o.data.materials.append(mat)
    bpy.data.objects.remove(gp)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'rocket_look.blend'))
    sys.exit(0)
if 'geo' not in A and 'maps' not in A:
    others = legs[1:]
    for o in reps + [wires] + tails:
        o.hide_render = True                       # what comes and goes must not darken what stands behind it
    maps['Rocket_Hull'] = bake([hull, door], mat, 'rocket_hull', RES, TMP, SPP)
    # the tail's patches: the same paint at the same place, with and without the soot, each in its half of one texture
    halves = []
    for o, soot_ in zip(tails, (0, 1)):
        mat.node_tree.nodes['UBER'].inputs['Dusty'].default_value = soot_
        o.hide_render = False
        halves.append(bake([o], mat, 'rocket_name%d' % soot_, RES, TMP, SPP))
        o.hide_render = True
    maps['Rocket_Name'] = {}
    for k in ('color', 'orm', 'normal'):
        up_, lo_ = (bpy.data.images.load(h[k]) for h in halves)
        px = np.empty((2, RES * RES * 4), 'f')
        for i, im in enumerate((lo_, up_)):
            im.colorspace_settings.name = 'Non-Color'
            im.pixels.foreach_get(px[i])
        px = px.reshape(2, RES, RES, 4)
        px[0, RES // 2:] = px[1, RES // 2:]
        lo_.pixels.foreach_set(px[0].ravel())
        maps['Rocket_Name'][k] = lo_.filepath_raw = os.path.join(TMP, 'rocket_name_%s.png' % k)
        lo_.file_format = 'PNG'
        lo_.save()
    wires.hide_render = False
    for o in others:
        o.hide_render = True                       # the three legs share one set of texels
    maps['Rocket_Mech'] = bake([mech, legs[0], wires], mat, 'rocket_mech', RES, TMP, SPP)
    for o in reps:
        o.hide_render = False
    wires.hide_render = True
    more = bake(reps, mat, 'rocket_rep', RES, TMP, max(2, SPP // 2))
    # merge: the repairs' texels (and their margin) come from the second bake
    for k in ('color', 'orm', 'normal'):
        a, b = bpy.data.images.load(maps['Rocket_Mech'][k]), bpy.data.images.load(more[k])
        pa, pb = np.empty(RES * RES * 4, 'f'), np.empty(RES * RES * 4, 'f')
        for im, px in ((a, pa), (b, pb)):
            im.colorspace_settings.name = 'Non-Color'
            im.pixels.foreach_get(px)
        pa, pb = pa.reshape(-1, 4), pb.reshape(-1, 4)
        if k == 'color':
            own = pb[:, :3].sum(1) > 0
        pa[own] = pb[own]
        a.pixels.foreach_set(pa.ravel())
        a.filepath_raw, a.file_format = maps['Rocket_Mech'][k], 'PNG'
        a.save()
    bpy.data.objects.remove(gp)

stock_jpeg = LH.jpeg


def jpeg(png, res, quality, tmp):
    """The name's texture is twice as wide as it is high and has its own sizes; everything else as in lib_hard.py."""
    if 'rocket_name' not in png:
        return stock_jpeg(png, res, quality, tmp)
    w, quality = {'color': (RES, 62), 'orm': (RES // 2, 45), 'normal': (RES // 2, 66)}[png[:-4].split('_')[-1]]
    im = bpy.data.images.load(png)
    im.colorspace_settings.name = 'Non-Color'
    im.scale(w, w // 2)
    p = os.path.join(tmp, os.path.basename(png)[:-4] + '.jpg')
    im.file_format = 'JPEG'
    im.save(filepath=p, quality=quality)
    return open(p, 'rb').read()


LH.jpeg = jpeg
# ------------------------------------------------------------------ scene graph
for o in [hull, door, mech] + legs + [wires] + reps:
    final_material(o, 'Rocket_Hull' if o in (hull, door) else 'Rocket_Mech')
for o in tails:
    final_material(o, 'Rocket_Name')
activate([mech] + legs)
bpy.ops.object.join()
root = empty('Rocket')


def thin(ob, ratio):
    """Edge-collapse; the baked maps carry the detail that goes."""
    md = ob.modifiers.new('d', 'DECIMATE')
    md.ratio, md.use_collapse_triangulate = ratio, True
    activate([ob])
    bpy.ops.object.modifier_apply(modifier='d')
    print('THIN', ob.name, tris(ob))


def far_copy(ob, keep_area, ratio, name):
    """Distant version: the biggest parts only, then an edge-collapse; it shares the atlas."""
    c = bpy.data.objects.new(name, ob.data.copy())
    bpy.context.scene.collection.objects.link(c)
    got, total, keep = 0.0, sum(p.area for p in c.data.polygons), set()
    for ar, ids in parts_by_area(c):
        if got > total * keep_area:
            break
        got += ar
        keep.update(ids)
    drop_faces(c, set(range(len(c.data.polygons))) - keep)
    md = c.modifiers.new('d', 'DECIMATE')
    md.ratio, md.use_collapse_triangulate = ratio, True
    activate([c])
    bpy.ops.object.modifier_apply(modifier='d')
    print('FAR', name, tris(c))
    return c


thin(hull, 0.8)
thin(mech, 0.52)
shut = bpy.data.objects.new('shut', door.data.copy())     # from afar the door is always closed: it is part of Far_Hull
bpy.context.scene.collection.objects.link(shut)
shut.matrix_world = T(*pol(*HINGE))
whole = bpy.data.objects.new('whole', hull.data.copy())
bpy.context.scene.collection.objects.link(whole)
activate([whole, shut])
bpy.ops.object.join()
fars = [far_copy(whole, 0.93, 0.32, 'Far_Hull'), far_copy(mech, 0.76, 0.28, 'Far_Mech')]
bpy.data.objects.remove(whole)
near, far = empty('Rocket_Near', parent=root), empty('Rocket_Far', parent=root)
for o in (hull, mech, wires, *tails):
    o.parent = near
dg = empty('Crew_Door', pol(*HINGE), near)        # turn it about glTF Y: 0 closed, +112 degrees open, like Door in cabin.glb
door.parent, door.location = dg, (0, 0, 0)
for o in fars:
    o.parent = far
me = bpy.data.meshes.new('Hole_Ember')
me.from_pydata(V, [], F)
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
ember = bpy.data.objects.new('Hole_Ember', me)
bpy.context.scene.collection.objects.link(ember)
final_material(ember, 'Ember')
ember.parent = near
leds = {1: led_mesh('Repair_2_Lamp', [('ball', LAMP2, 0.065)]), 2: led_mesh('Repair_3_Screen', [('quad', SCR3 @ T(0, 0.003, 0), 0.40, 0.22)]), 3: led_mesh('Repair_4_Tip', [('ball', TIP4, 0.07)])}
for i, o in enumerate(reps[:4]):
    g = empty('Repair_%d' % (i + 1), parent=root)
    o.parent = g
    if i in leds:
        final_material(leds[i], 'LED_Red' if i == 1 else 'LED_Cyan')
        leds[i].parent = g
    if i == 1:
        dg2 = empty('Repair_2_Dish', parent=g)
        dg2.matrix_local = DISH
        # where movie B turns it to: as near to the Earth (azimuth 147, height 14 degrees of this frame, behind the ship) as the hull lets it
        a = pol(AIM[0], math.cos(math.radians(AIM[1])), math.sin(math.radians(AIM[1])))
        empty('Repair_2_Aim', parent=g).matrix_local = T(*DISH.translation) @ (DISH.to_3x3() @ Vector((0, -1, 0))).rotation_difference(a).to_matrix().to_4x4() @ DISH.to_3x3().to_4x4()
        for q in (dish, leds[1]):
            q.parent, q.matrix_local = dg2, T()
# points for the code
BX = BAY @ NM @ T(0, 0, -SE)
e = empty('Bell_Exit', parent=root)       # centre of the mouth; its -Y (glTF) is the thrust axis
q = BX.to_3x3().normalized().to_4x4()
q.translation = BX.translation
e.matrix_local = q
empty('Terminal', TERM, root)
empty('Porthole', PF @ Vector((0, 0, 0.0)), root)
empty('Cabin_Floor', (0, 0, 5.3), root)           # the root of cabin.glb goes here
e = empty('Crew_Door_Window', parent=dg)          # its glTF +Z looks outwards, for a lit pane
e.matrix_local = T(*(WF @ Vector((0, 0, -0.03)) - pol(*HINGE))) @ R('Z', DOOR_AZ)
empty('Hole', pol(cx, rad(cz), cz), root)
bpy.context.view_layer.update()
lo = min((SHIP @ BX @ pol(a, RX * K, 0)).z for a in range(0, 360, 5))
print('RIM lowest', round(lo, 3), 'm above the soil datum; exit', tuple(round(x, 3) for x in BX.translation))
for o in bpy.data.objects:
    if o.type == 'MESH':
        print('OBJ', o.name, tris(o))
if 'geo' in A:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'rocket_geo.blend'))
else:
    export(os.path.join(GAME_OUT, 'rocket.glb'), maps, TMP, {'color': (RES, 47), 'orm': (RES // 2, 42), 'normal': (RES // 2, 62)},
           emissive={'Ember': (1, 0.3, 0.05), 'LED_Red': (1, 0.2, 0.1), 'LED_Cyan': (0.2, 0.8, 1)})
