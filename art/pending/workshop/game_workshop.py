"""Yui's workshop, the set of the short movies M1, M5, M7 and of the last picture of the credits -> src/assets/models/workshop.glb

Design space: metres, Z up, front -Y (+Z in glTF), +X to the right. The origin is the middle of the FLOOR. The room is 8 m (x) by 6 m (y);
the big window is in the back wall (y = +3, glTF z = -3). It is seen from inside only.
Everything that code moves, lights, shows or hides is a node of its own; its pivot is where the thing turns or is held.
Args: res=2048 spp=12 (texture bake), maps=dir (use the maps an earlier run left in its tmp), geo=1 (no bake, no .glb), out=dir, tmp=dir.
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
if not os.path.exists(os.path.join(sys.path[0], 'lib_game.py')):   # trial copy outside the repo
    sys.path.insert(1, os.environ.get('LUNA_BLENDER', '/home/user/luna-wrench/art/blender'))
from lib_set import *
import lib_hard as LH
from lib_workshop_paint import *

import lib_set
lib_set.INK_KIND = INK
A = args()
RES, SPP = int(A.get('res', 2048)), int(A.get('spp', 12))
TMP = A.get('tmp') or tempfile.mkdtemp()
os.makedirs(TMP, exist_ok=True)
reset()

# ------------------------------------------------------------------ the room
HX, HY = 4.0, 3.0
roof = lambda y: 3.05 - 0.0667 * y            # 2.85 m over the window, 3.25 m at the door
WX, WZ0, WZ1 = 1.5, 1.0, 2.6                  # the window: 3.0 x 1.6 m, sill at 1.0 m
WALL = {'N': lambda u, z, o=0.0: T(u, HY - o, z), 'S': lambda u, z, o=0.0: T(-u, -HY + o, z) @ R('Z', 180),
        'E': lambda u, z, o=0.0: T(HX - o, -u, z) @ R('Z', -90), 'W': lambda u, z, o=0.0: T(-HX + o, u, z) @ R('Z', 90)}   # u runs to the viewer's right

B = Set('Workshop_Static', 11)
rng = random.Random(5)
# ---- behind the boards: dark
B.uvs = 0.05
for w, L in (('N', HX), ('S', HX), ('E', HY), ('W', HY)):
    if w == 'N':
        for u0, u1, z0, z1 in ((-HX - 0.1, -WX - 0.03, -0.2, 3.0), (WX + 0.03, HX + 0.1, -0.2, 3.0), (-WX - 0.03, WX + 0.03, -0.2, WZ0 - 0.03), (-WX - 0.03, WX + 0.03, WZ1 + 0.03, 3.0)):
            B.quad(u1 - u0, z1 - z0, WALL[w]((u0 + u1) / 2, (z0 + z1) / 2), DARK)
    else:
        B.quad(2 * L + 0.2, 3.55, WALL[w](0, 1.575), DARK)
B.quad(8.0, 6.05, T(0, 0, -0.024) @ R('X', -90), DARK)

SLITS = []                                      # gaps through which daylight falls: (frame, width, height)


def clad(w, u0, u1, z0, z1, L, tag, n=5, slits=0.0):
    """Upright boards of different width from z0 to z1 (a number or a function of u); L: length the shared texels are painted for."""
    u = u0
    widths = [0.17, 0.215, 0.185, 0.24, 0.20, 0.155, 0.225, 0.19]
    while u < u1 - 0.05:
        i = rng.randrange(n)
        wd = widths[i]
        if u + wd > u1:
            wd_ = u1 - u
        else:
            wd_ = wd
        g = rng.uniform(0.004, 0.010)
        top = (z1(u + wd_ / 2) if callable(z1) else z1) + rng.uniform(-0.012, 0.008)
        h = top - z0
        B.uvs = 1.08
        B.rep((tag, i), WALL[w](u + wd_ / 2, z0 + h / 2, 0.018 + rng.uniform(0, 0.012)) @ S((wd_ - g) / wd, 1, h / L), lambda: B.board(wd, L, T(), PLANK, 0.02, 0.006, sides=False))
        if slits and rng.random() < slits and u + wd_ < u1 - 0.1:
            SLITS.append((WALL[w](u + wd_, z0 + h * rng.uniform(0.35, 0.6), 0.006), 0.012, h * rng.uniform(0.35, 0.75)))
        u += wd_


clad('N', -HX, -WX - 0.05, 0.02, roof(HY) - 0.03, 2.85, 'hi', slits=0.0)
clad('N', WX + 0.05, HX, 0.02, roof(HY) - 0.03, 2.85, 'hi', slits=0.0)
clad('N', -WX - 0.05, WX + 0.05, 0.02, WZ0 - 0.06, 0.92, 'lo', 4)
# over the window, up to the roof: a house that hides its lamp leaves no gap here
for i, (x0, x1) in enumerate(((-4.0, -1.35), (-1.35, 1.30), (1.30, 4.0))):
    B.uvs = 1.0
    B.quad(x1 - x0, 0.36, T((x0 + x1) / 2, HY - 0.004, 2.76), DARK)
    B.rep('gap', WALL['N']((x0 + x1) / 2, 2.795, 0.014 + 0.004 * (i % 2)) @ S((x1 - x0 - 0.006) / 2.7, 1, 1), lambda: B.board(2.7, 0.205, T(), PLANK, 0.020, 0.005, sides=False))
clad('W', -HY, HY, 0.02, lambda u: roof(u) - 0.03, 2.85, 'hi', slits=0.28)
clad('E', -HY, HY, 0.02, lambda u: roof(-u) - 0.03, 2.85, 'hi', slits=0.0)
clad('S', -HX, HX, 0.02, roof(-HY) - 0.03, 2.85, 'hi', slits=0.0)


def sheet(w, u, z, W, H, turn=0.0, key=None, o=0.045):
    """Corrugated iron over the boards."""
    B.uvs = 1.0
    B.rep(('iron', key or (W, H)), WALL[w](u, z, o) @ R('Y', turn), lambda: B.board(W, H, T(), CORR, 0.012, 0.004))
    for x in (-W / 2 + 0.08, 0, W / 2 - 0.08):
        for y in (-H / 2 + 0.06, H / 2 - 0.06):
            B.uvs = 1.0
            B.rep('nail', WALL[w](u, z, o + 0.012) @ R('Y', turn) @ T(x, 0, y) @ AX, lambda: B.lathe([(0.014, 0), (0.011, 0.005)], kind=STEEL, n=6, cap1=True))


def patchwork(w, u, z, W, H, kind, turn=0.0, o=0.045, rivet=0.008):
    """A plate of something older, nailed or riveted on."""
    B.uvs = 0.75
    B.board(W, H, WALL[w](u, z, o) @ R('Y', turn), kind, 0.010, 0.003, rivet)


sheet('N', -3.42, 0.62, 0.90, 1.20, 1.5)
sheet('W', -2.45, 1.75, 0.90, 1.20, -1)
sheet('W', 0.10, 2.36, 0.90, 1.20, 90, o=0.050)
sheet('E', 2.38, 0.66, 0.90, 1.20, 0)
sheet('S', 3.45, 1.60, 0.90, 1.20, 1)
sheet('S', -3.35, 2.10, 0.90, 1.20, -2)
patchwork('N', 3.22, 2.36, 1.28, 0.62, CREAMP, 0)
patchwork('N', 2.10, 0.52, 0.80, 0.72, SAGE, -1.2)
patchwork('N', -2.12, 0.55, 0.74, 0.60, CREAMP, 1.0)
patchwork('W', -0.62, 0.62, 0.95, 0.85, SAGE, 0.8)
patchwork('E', 0.35, 2.52, 1.30, 0.62, CREAMP, 0, rivet=0.010)
patchwork('E', -2.42, 1.62, 0.70, 1.45, ORANGE, 0.5, rivet=0.011)          # a plate from the ship
patchwork('S', -1.45, 2.52, 1.15, 0.70, CREAMP, -1, rivet=0.010)
patchwork('S', 0.98, 0.95, 0.72, 1.15, OCHRE, 1.5)

# ---- frame of the shed: posts, sills, rafters
B.uvs = 0.5


def beam(a, b, w, h, key, kind=BEAM):
    """Squared timber from a to b, w wide and h high."""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    M = frame(a, b) @ T(0, 0, L / 2)
    B.rep((key, w, h), M @ S(1, 1, L / 3.0), lambda: B.box((w, h, 3.0), T(), kind, 0.010, skip=('+z', '-z')))


for sx in (-1, 1):
    for sy in (-1, 1):
        beam((sx * 3.90, sy * 2.90, 0), (sx * 3.90, sy * 2.90, roof(sy * 2.9)), 0.14, 0.14, 'post')
for x in (-1.62, 1.62):
    beam((x, 2.93, 0), (x, 2.93, roof(2.93)), 0.10, 0.12, 'stud')
for y in (-1.15, 0.95):
    beam((-3.93, y, 0), (-3.93, y, roof(y)), 0.12, 0.10, 'stud2')
    beam((3.93, y, 0), (3.93, y, roof(y)), 0.12, 0.10, 'stud2')
for i in range(7):
    x = -3.6 + 1.2 * i
    beam((x, -3.0, roof(-3.0) - 0.07), (x, 3.0, roof(3.0) - 0.07), 0.075, 0.13, 'rafter')
beam((-4, 2.93, 2.70), (4, 2.93, 2.70), 0.12, 0.13, 'plate')
beam((-4, 0.0, roof(0) - 0.20), (4, 0.0, roof(0) - 0.20), 0.13, 0.15, 'ridge')
beam((-1.6, 2.94, 0.93), (1.6, 2.94, 0.93), 0.10, 0.10, 'plate')
# corrugated roof, laid over the rafters
B.uvs = 0.95
for i in range(9):
    for j, (y0, y1) in enumerate(((-3.05, -1.47), (-1.53, 0.05), (-0.05, 1.53), (1.47, 3.05))):
        x = -3.62 + i * 0.905
        lap = 0.004 * (i % 2) + 0.007 * (j % 2)
        M = frame((x, y0, roof(y0) + lap), (x, y1, roof(y1) + lap), up=(0, 0, 1)) @ T(0, 0, 0.79)
        # board() faces -Y of its frame: turn it to look down
        k = (i * 2 + j * 5 + i // 3) % 3
        B.rep(('roof', k), M @ T(0, 0.008 * (i % 2), 0), lambda: B.board(0.94, 1.60, T(), CORR, 0.006, 0.002, sides=False))
# ---- floor boards, a few of them replaced by iron
FL = [(0.235, 2.2), (0.26, 2.6), (0.22, 2.4), (0.25, 2.0), (0.245, 2.5), (0.23, 2.3)]
y, row = -3.0, 0
while y < 3.0:
    wd = (0.24, 0.255, 0.225, 0.25)[row % 4]
    x = -4.0 - rng.uniform(0, 1.8)
    while x < 4.0:
        i = rng.randrange(6)
        L = FL[i][1]
        x1 = x + L
        a, b = max(x, -4.0), min(x1, 4.0)
        if b - a > 0.05:
            B.uvs = 1.08
            B.rep(('fl', i), T((a + b) / 2, y + wd / 2, rng.uniform(-0.004, 0.0)) @ R('X', -90) @ S((b - a - 0.006) / L, 1, (wd - 0.006) / FL[i][0]), lambda: B.board(L, FL[i][0], T(0, 0.018, 0), FLOORW, 0.018, 0.004, sides=False))
        x = x1
    y += wd
    row += 1
B.uvs = 0.7
for x, y, w, h, k, a in ((1.02, -1.45, 0.92, 0.78, CHECK, 2), (-1.65, -2.35, 1.05, 0.62, CHECK, -1), (3.0, 2.2, 0.8, 0.7, CHECK, 0)):
    B.board(w, h, T(x, y, 0.002) @ R('Z', a) @ R('X', -90), k, 0.006, 0.003, 0.007)
# rag mat under the window: sewn from sacks
B.uvs = 0.85
MAT = T(-0.05, 2.02, 0.0) @ R('Z', 2) @ R('X', -90)
for i, (w, k) in enumerate(((0.44, OAT), (0.40, RUSTC), (0.46, NAVY), (0.42, MUSTARD))):
    x = (-0.65, -0.23, 0.20, 0.64)[i]
    B.board(w, 0.98, MAT @ T(x, 0, 0), k, 0.012 + 0.002 * (i % 2), 0.006)

# ------------------------------------------------------------------ the window: three salvaged frames
def ringframe(cx, cz, w, h, t, rho_out, rho_in, kind, depth=0.075, o=0.0, inner=RUBBER, n=3):
    M = T(cx, HY - 0.03 - o, cz)
    g = lambda ww, hh, k, y: [M @ Vector((x, y, z)) for x, z in rrect(ww, hh, k, n)]
    B.loops([g(w, h, rho_out, 0.05), g(w, h, rho_out, -depth + 0.008), g(w - 0.016, h - 0.016, max(0.004, rho_out - 0.008), -depth), g(w - 2 * t + 0.014, h - 2 * t + 0.014, rho_in + 0.007, -depth), g(w - 2 * t, h - 2 * t, rho_in, -depth + 0.010), g(w - 2 * t, h - 2 * t, rho_in, 0.05)],
            [kind, kind, kind, kind, inner])
    return M


GLASS_P = []                                    # panes: (x0, x1, z0, z1)
B.uvs = 1.0
# left: a house window with cross bars
M = ringframe(-1.03, 1.80, 0.94, 1.60, 0.065, 0.004, 0.004, CREAMP, inner=CREAMP, n=1)
B.box((0.036, 0.05, 1.48), M @ T(0, -0.035, 0), CREAMP, 0.006)
B.box((0.82, 0.048, 0.036), M @ T(0, -0.035, 0.26), CREAMP, 0.006)
B.box((0.82, 0.048, 0.036), M @ T(0, -0.035, -0.26), CREAMP, 0.006)
B.box((0.05, 0.03, 0.09), M @ T(0.435, -0.085, -0.05), BRASS, 0.006)
GLASS_P.append((-1.45, -0.61, 1.05, 2.55))
# middle: the windscreen of an old truck, upright
ringframe(0.12, 1.80, 1.34, 1.60, 0.075, 0.03, 0.17, SAGE, 0.060, n=5)
GLASS_P.append((-0.50, 0.74, 1.05, 2.55))
# right: a train's drop window above, a tin plate and a small pane below
ringframe(1.15, 2.06, 0.70, 1.08, 0.055, 0.02, 0.09, STEEL, 0.066, n=4)
B.box((0.58, 0.03, 0.04), T(1.15, HY - 0.085, 2.12), STEEL, 0.008)
GLASS_P.append((0.86, 1.44, 1.58, 2.54))
ringframe(1.15, 1.25, 0.70, 0.52, 0.060, 0.004, 0.004, RUSTP, 0.070, inner=RUSTP, n=1)
GLASS_P.append((0.86, 1.44, 1.04, 1.46))
B.uvs = 0.9
for s in (-1, 1):                               # casing round all three
    B.box((0.10, 0.05, 1.86), T(s * 1.555, HY - 0.075, 1.80), PLANK, 0.008)
B.box((3.30, 0.05, 0.11), T(0, HY - 0.078, 2.655), PLANK, 0.008)
B.box((3.34, 0.27, 0.045), T(0, HY - 0.155, 0.985), WOOD, 0.010)          # sill
SILL = 1.0075
B.uvs = 1.2
B.belt([(-0.78, HY - 0.026, 1.16), (-0.93, HY - 0.028, 1.32), (-1.0, HY - 0.026, 1.40)], (0.75, 0, 0.66), 0.045, 0.002, TAPE)
B.belt([(-1.0, HY - 0.029, 1.17), (-0.86, HY - 0.031, 1.31), (-0.74, HY - 0.029, 1.42)], (0.75, 0, -0.66), 0.045, 0.002, TAPE)


def can(M, r, h, label=None, key='can', soil=False):
    """An old food tin."""
    def f():
        p = [(r, 0), (r + 0.002, 0.004), (r, 0.010), (r, h * 0.33), (r - 0.0015, h * 0.36), (r, h * 0.39), (r - 0.0015, h * 0.42), (r, h * 0.45), (r, h - 0.006), (r + 0.002, h - 0.003), (r - 0.003, h), (r - 0.004, h - 0.012)]
        B.lathe(p, kind=TIN, n=14, kinds=[TIN] * 11 if label is None else [TIN, TIN, label, label, label, label, label, label, TIN, TIN, TIN])
        if soil:
            B.lathe([(r - 0.004, h - 0.012), (0.001, h - 0.006)], kind=SOIL, n=14)
        else:
            B.lathe([(r - 0.004, h - 0.012), (r - 0.006, h * 0.5), (0.001, h * 0.5)], kind=DARK, n=14)
    B.rep(key, M, f)


def sprout(M, h, seed):
    """A young potato plant: a few stems with rounded leaves."""
    r = random.Random(seed)
    for s in range(3):
        a, lean = r.uniform(0, 360), r.uniform(0.15, 0.45)
        q = M @ R('Z', a)
        top = Vector((0, -h * lean, h * r.uniform(0.75, 1.0)))
        B.uvs = 0.6
        B.tube([q @ Vector((0, 0, -0.01)), q @ Vector((0, -h * lean * 0.3, top.z * 0.5)), q @ top], 0.0032, LEAF, 4, 0.02, 2, caps=False)
        for k in range(5):
            t = 0.35 + 0.65 * k / 4
            p = Vector((0, -h * lean * t, top.z * t))
            L = 0.048 * (1.15 - 0.45 * t) * r.uniform(0.9, 1.25)
            lm = q @ T(*p) @ R('Z', (k % 2) * 180 + r.uniform(-50, 50) + (0 if k < 4 else 90)) @ R('X', -r.uniform(5, 35))
            B.uvs = 1.4
            for up in (0, 1):                       # both sides
                V = [(0, 0, 0), (L * 0.34, -L * 0.35, 0.004), (L * 0.30, -L * 0.75, 0.002), (0, -L * 1.05, -L * 0.12), (-L * 0.30, -L * 0.75, 0.002), (-L * 0.34, -L * 0.35, 0.004), (0, -L * 0.5, -0.006)]
                F = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (5, 0, 6)]
                rd = r.random()
                B._add(V, [(list(t_)[::-1] if up else list(t_), [(V[i][0] + L, -V[i][1]) for i in (t_[::-1] if up else t_)], 'f%d' % up, LEAF, rd, (99, 99, 0)) for t_ in F], lm)


for x, h, k in ((-1.22, 0.13, 1), (-0.98, 0.17, 2), (1.02, 0.15, 3)):
    B.uvs = 1.3
    can(T(x, HY - 0.15, SILL), 0.046, 0.105, OCHRE if k == 2 else None, 'pot%d' % (k == 2), soil=True)
    sprout(T(x, HY - 0.15, SILL + 0.095), h, k)

# ------------------------------------------------------------------ the village's old post
PX, PY, PTURN, PW = 0.0, -2.72, 30, 0.225
POST = T(PX, PY, 0) @ R('Z', 180 - PTURN)        # its marked face looks to the window side and a little to the bench (+X)
FACE = POST @ T(0, -PW / 2, 0)                   # on the marked face: x to the viewer's right, z = height
B.uvs = 1.25
B.box((PW, PW, 3.16), POST @ T(0, 0, 1.585), POSTW, 0.018, skip=('+z', '-z', '+y'))
B.uvs = 0.9
B.box((PW + 0.10, PW + 0.10, 0.10), POST @ T(0, 0, 0.05), BEAM, 0.015)
for z in (2.78, 2.86):
    B.lathe([(PW * 0.72, -0.02), (PW * 0.73, 0.0), (PW * 0.72, 0.02)], POST @ T(0, 0, z) @ R('Z', 45), GUN, 4)
# read on a phone: large letters, a thick brush
NAMES = [('ソウ', 0.78), ('モモ', 0.93), ('リク', 1.07), ('ハナ', 1.20), ('タキ', 1.33), ('ユイ', 1.465)]     # the six children who grew up here


def mark(b, z, text, seed, size=0.058, FM=FACE, line=True):
    """One line of the height chart with a name."""
    r = random.Random(seed)
    b.uvs = 0.5
    if line:
        b.stroke([(-0.103 + 0.035 * i, z + r.uniform(-0.0015, 0.0015)) for i in range(7)], 0.0075, FM @ T(0, -0.0012, 0), INK, seed)
    if text:
        b.write(text, FM @ T(0.008, -0.0012, z + 0.010 + size * 0.55), size, INK, seed=seed, bold=0.020, width=size * 0.94 * len(text))


for i, (n, z) in enumerate(NAMES):
    mark(B, z, n, 20 + i, 0.054 if n == 'ユイ' else 0.058)

# They are children of six houses: the post stood in the village's day room. Before each name stands the name of the house (as on the batteries, FAM),
# and every family wrote with its own hand and ink. The room's sign hangs on the post to this day. All this is made after the atlas is packed, by
# late_writing(): it takes texels that late_paint() paints into an empty corner of the finished maps, so it needs no new bake. The plain names
# above stay in the packing and are dropped afterwards; what the bake painted under them is wiped off there.
HOMES = {   # first name: (house, ink, seed, thickness, height of the letters, slope in degrees)
    'タキ': ('ミナセ', 'blue', 61, 0.022, 1.00, 0.0), 'ハナ': ('トオノ', 'brown', 72, 0.016, 1.10, 2.0), 'リク': ('カザマ', 'black', 83, 0.026, 0.98, -1.5),
    'モモ': ('ツムギ', 'red', 94, 0.018, 0.92, 1.0), 'ソウ': ('ヒナタ', 'green', 105, 0.024, 1.04, -2.0), 'アカリ': ('モリベ', 'black', 116, 0.018, 1.00, 0.0)}
SIGN_W, SIGN_H = 0.190, 0.152                    # こども / べや. Left of the post under the magnet: the only free place that all the shots of the post see
SIGN_AT = FACE @ T(-0.148, -0.0145, 1.652) @ R('Y', -2.0)

# ------------------------------------------------------------------ the bench
BX0, BX1, BY, BZ = 2.05, 3.15, 1.38, 0.62
B.uvs = 1.45
bw = (BX1 - BX0) / 5
for i in range(5):                               # three planks, two of them used twice, turned round
    B.rep(('top', i % 3), T(BX0 + bw * (i + 0.5), rng.uniform(-0.012, 0.012), BZ - 0.025) @ R('Z', 180 * (i // 3)), lambda: B.box((bw - 0.006, 2 * BY, 0.05), T(), BENCH, 0.007, skip=('-z',)))
B.uvs = 0.7
B.box((0.045, 2 * BY - 0.14, 0.09), T(BX0 + 0.07, 0, BZ - 0.095), BEAM, 0.008)
B.box((0.045, 2 * BY - 0.14, 0.09), T(BX1 - 0.07, 0, BZ - 0.095), BEAM, 0.008)
for x in (BX0 + 0.08, BX1 - 0.08):
    for y in (-BY + 0.12, BY - 0.12):
        B.rep('leg', T(x, y, 0.285), lambda: B.box((0.10, 0.10, 0.57), T(), BEAM, 0.010, skip=('-z', '+z')))
B.board(2.4, 0.9, T(2.62, 0, 0.17) @ R('Z', 90) @ R('X', -90), PLANK, 0.02, 0.006)
B.uvs = 1.0
VI = T(BX0 + 0.10, -BY + 0.22, BZ)               # vice
B.box((0.18, 0.15, 0.035), VI @ T(0, 0, 0.018), SAGE, 0.008)
B.box((0.11, 0.10, 0.09), VI @ T(0.02, 0, 0.075), SAGE, 0.015)
B.box((0.045, 0.16, 0.10), VI @ T(-0.015, 0, 0.135), SAGE, 0.012)
B.box((0.045, 0.16, 0.10), VI @ T(-0.085, 0, 0.135), SAGE, 0.012)
B.box((0.016, 0.15, 0.03), VI @ T(-0.044, 0, 0.170), STEEL, 0.003)
B.box((0.016, 0.15, 0.03), VI @ T(-0.056, 0, 0.170), STEEL, 0.003)
B.cyl(VI @ Vector((-0.20, 0, 0.115)), VI @ Vector((-0.10, 0, 0.115)), 0.013, STEEL, 8)
B.cyl(VI @ Vector((-0.185, -0.09, 0.09)), VI @ Vector((-0.185, 0.09, 0.14)), 0.006, STEEL, 6)


def jar(M, r=0.042, h=0.115, fill=BRASS, key=None):
    """A jam jar with screws or nuts: the glass is only a rim and a glint, what is inside is what one sees."""
    def f():
        B.uvs = 1.2
        B.lathe([(r * 0.92, 0), (r, 0.006), (r, h * 0.62)], kind=fill, n=12)
        B.lathe([(r, h * 0.62), (0.001, h * 0.66)], kind=fill, n=12)
        B.lathe([(r * 1.02, h * 0.62), (r * 1.02, h * 0.80), (r * 0.80, h * 0.90)], kind=JARG, n=12)
        B.lathe([(r * 0.84, h * 0.88), (r * 0.86, h * 0.90), (r * 0.86, h), (r * 0.80, h * 1.02)], kind=OCHRE, n=12, cap1=True)
    B.rep(key or ('jar', fill), M, f)


def crate(M, w, d, h, key, kind=PLANK):
    """An open box of slats."""
    def f():
        B.uvs = 0.7
        n = max(2, round(h / 0.11))
        for i in range(n):
            z = h * (i + 0.5) / n
            for a, L, q in ((0, w, d / 2), (180, w, d / 2), (90, d, w / 2), (270, d, w / 2)):
                B.board(L - 0.004, h / n - 0.012, R('Z', a) @ T(0, -q + 0.012, z), kind, 0.012, 0.003)
        for sx in (-1, 1):
            for sy in (-1, 1):
                B.box((0.03, 0.03, h - 0.02), T(sx * (w / 2 - 0.025), sy * (d / 2 - 0.025), h / 2), BEAM, 0.004, skip=('-z',))
        B.quad(w - 0.03, d - 0.03, T(0, 0, h * 0.55) @ R('X', -90), DARK)
    B.rep(key, M, f)


# under the bench
crate(T(2.60, 0.72, 0.19) @ R('Z', 90), 0.62, 0.50, 0.26, 'crate')
crate(T(2.62, -0.02, 0.19) @ R('Z', 90), 0.62, 0.50, 0.26, 'crate')
B.uvs = 0.8
for i, (x, y, r) in enumerate(((2.40, 0.62, 0.035), (2.52, 0.80, 0.045), (2.70, 0.58, 0.03), (2.72, 0.84, 0.04))):   # pipes and rolls in the crates
    B.rep(('roll', i % 2), T(x, y, 0.30) @ R('X', 12 * (i - 1)), lambda: B.lathe([(r * 0.6, 0.0), (r, 0.0), (r, 0.22), (r * 0.6, 0.22), (r * 0.55, 0.05)], kind=(BRASS, GUN)[i % 2], n=10))
B.box((0.42, 0.34, 0.28), T(2.62, -0.82, 0.32), ORANGE, 0.02, 0.008)
B.box((0.44, 0.36, 0.04), T(2.62, -0.82, 0.44), GUN, 0.008)
# along the far edge of the bench: tins, jars and a tool roll
for i, (x, y, f) in enumerate(((3.05, 1.22, BRASS), (2.94, 1.27, STEEL), (3.06, 1.10, RUST), (3.05, -1.08, STEEL), (2.95, -1.18, BRASS))):
    jar(T(x, y, BZ) @ R('Z', i * 40), fill=f)
can(T(2.84, 1.20, BZ), 0.05, 0.12, RUSTP, 'can_r')
B.uvs = 1.0
for i in range(5):                               # brushes and files in the tin
    a = i * 72
    B.cyl(T(2.84, 1.20, BZ) @ pol(a, 0.012, 0.06), T(2.84, 1.20, BZ) @ pol(a, 0.045, 0.22 + 0.02 * (i % 3)), 0.0055, (WOOD, ORANGE, WOOD, STEEL, SAGE)[i], 6, ch=0)

# ------------------------------------------------------------------ the east wall behind the bench: shelves and tools
def shelf(y0, y1, z, d=0.30, x=HX - 0.05):
    B.uvs = 0.8
    B.rep(('shelf', round(y1 - y0, 2)), T(x - d / 2, (y0 + y1) / 2, z), lambda: B.box((d, y1 - y0, 0.028), T(), BENCH, 0.006))
    for y in (y0 + 0.12, y1 - 0.12):
        B.uvs = 0.6
        B.rep('bracket', T(x, y, z - 0.014), lambda: B.tube([(0, 0, -0.18), (-0.02, 0, -0.17), (-0.25, 0, -0.012), (-0.27, 0, -0.004)], 0.008, GUN, 5, 0.03, 1, caps=False))


for z in (1.02, 1.42, 1.82):
    shelf(1.05, 2.75, z)
r3 = random.Random(8)


def box_of(M, w, d, h, kind, key=None):
    B.uvs = 0.9
    B.rep(key or ('bx', kind, w), M, lambda: (B.box((w, d, h), T(0, 0, h / 2), kind, 0.008), B.box((w + 0.008, d + 0.008, h * 0.22), T(0, 0, h * 0.90), kind, 0.006), B.quad(w * 0.5, h * 0.3, T(0, -d / 2 - 0.0015, h * 0.45), CARD)))


for z, items in ((1.034, ('b', 'j', 'j', 'c', 'B', 'j', 'c')), (1.434, ('B', 'c', 'c', 'b', 'j', 'j', 'j')), (1.834, ('b', 'B', 'j', 'c', 'b', 'c'))):
    y = 2.62
    for it in items:
        w = {'b': 0.26, 'B': 0.32, 'j': 0.11, 'c': 0.125}[it]
        M = T(HX - 0.19 + r3.uniform(-0.02, 0.02), y - w / 2, z) @ R('Z', -90 + r3.uniform(-9, 9))
        if it == 'j':
            jar(M, fill=r3.choice((BRASS, STEEL, RUST)))
        elif it == 'c':
            can(M, 0.05, 0.12, RUSTP, 'can_r')
        else:
            box_of(M, w - 0.03, 0.20, 0.17 if it == 'b' else 0.21, SAGE if it == 'b' else TIN)
        y -= w + 0.015
# tool board: every tool has its nail
TB = WALL['E'](0.30, 1.72, 0.052)
B.uvs = 0.9
B.board(2.10, 1.02, TB, OCHREB, 0.014, 0.004)
B.uvs = 1.1


def tool(kind, x, z, k=1.0, turn=0.0):
    M = TB @ T(x, -0.030, z) @ R('Y', turn) @ S(k, 1, k)
    if kind == 'spanner':
        c = [(-0.022, -0.135), (0.022, -0.135), (0.024, -0.105), (0.012, -0.085), (0.012, 0.075), (0.030, 0.098), (0.030, 0.132), (0.013, 0.138), (0.013, 0.108), (-0.013, 0.108), (-0.013, 0.138), (-0.030, 0.132), (-0.030, 0.098), (-0.012, 0.075), (-0.012, -0.085), (-0.024, -0.105)]
        B.prism(c, 0.010, M @ T(0, 0.010, 0) @ R('X', 90), STEEL, 0.002, back=False)
    elif kind == 'hammer':
        B.cyl(M @ Vector((0, 0, -0.17)), M @ Vector((0, 0, 0.10)), 0.012, WOOD, 8)
        B.box((0.13, 0.030, 0.034), M @ T(0, 0, 0.115), GUN, 0.006)
    elif kind == 'saw':
        B.prism([(-0.05, -0.21), (0.0, -0.21), (0.030, 0.12), (-0.075, 0.12)], 0.003, M @ R('X', 90), STEEL, 0.0, back=False)
        B.tube([M @ Vector(p) for p in ((-0.06, -0.008, 0.12), (-0.075, -0.008, 0.21), (0.005, -0.008, 0.22), (0.03, -0.008, 0.12), (-0.05, -0.008, 0.115))], 0.013, WOOD, 6, 0.03, 2, caps=False)
    elif kind == 'pliers':
        for s in (-1, 1):
            B.tube([M @ Vector(p) for p in ((s * 0.028, 0, -0.12), (s * 0.026, 0, -0.03), (s * 0.004, 0, 0.03), (s * -0.012, 0, 0.055), (s * -0.004, 0, 0.09))], 0.0075, RUSTP if s else STEEL, 6, 0.03, 2)
        B.disc(M @ T(0, -0.008, 0.032), [(0.011, 0), (0.010, 0.004)], STEEL, 8, cap1=True)
    elif kind == 'driver':
        B.cyl(M @ Vector((0, 0, -0.13)), M @ Vector((0, 0, -0.02)), 0.014, ORANGE, 8)
        B.cyl(M @ Vector((0, 0, -0.02)), M @ Vector((0, 0, 0.11)), 0.0045, STEEL, 6, ch=0)


for a in ((('spanner', -0.92, 0.22, 1.35), ('spanner', -0.78, 0.24, 1.15), ('spanner', -0.66, 0.26, 0.98), ('spanner', -0.56, 0.27, 0.82), ('hammer', -0.36, 0.20, 1.1), ('hammer', -0.16, 0.24, 0.8), ('pliers', 0.02, 0.25, 1.2), ('pliers', 0.15, 0.26, 1.0), ('saw', 0.36, 0.18, 1.05),
           ('driver', -0.90, -0.26, 1.1), ('driver', -0.80, -0.26, 1.0), ('driver', -0.71, -0.27, 0.9), ('driver', -0.63, -0.27, 0.8))):
    tool(*a)
B.box((1.55, 0.05, 0.03), TB @ T(-0.25, -0.020, 0.415), WOOD, 0.005)
# a coil of hose and a gear on nails, notes pinned up
for j in range(3):
    B.ring([TB @ T(0.80, -0.030 - 0.018 * j, 0.05) @ Vector(((0.15 + 0.01 * j) * math.cos(TAU * q / 16), 0, (0.18 + 0.01 * j) * math.sin(TAU * q / 16))) for q in range(17)], 0.011, RUBBER, 5)
B.uvs = 0.9


def note(w, u, z, W, H, turn, seed, o=0.062):
    """A sheet of paper with a pencil sketch of some part."""
    M = WALL[w](u, z, o) @ R('Y', turn)
    B.uvs = 0.8
    B.quad(W, H, M, PAPER)
    r = random.Random(seed)
    q = M @ T(0, -0.0015, 0)
    B.uvs = 0.3
    if seed % 3 == 0:            # a gear
        B.stroke([((W * 0.26 + (0.012 if i % 2 else 0)) * math.cos(TAU * i / 24), H * 0.10 + (W * 0.26 + (0.012 if i % 2 else 0)) * math.sin(TAU * i / 24)) for i in range(25)], 0.004, q, INK, seed)
        B.stroke([(W * 0.09 * math.cos(TAU * i / 10), H * 0.10 + W * 0.09 * math.sin(TAU * i / 10)) for i in range(11)], 0.004, q, INK, seed)
    elif seed % 3 == 1:          # a wiring plan
        B.stroke([(-W * 0.35, H * 0.3), (0, H * 0.3), (0, 0.0), (W * 0.32, 0.0), (W * 0.32, -H * 0.2)], 0.004, q, INK, seed, cap=False)
        B.stroke([(-W * 0.35, H * 0.15), (-W * 0.12, H * 0.15), (-W * 0.12, -H * 0.2), (W * 0.32, -H * 0.2)], 0.004, q, CRAY_O, seed, cap=False)
    else:                        # a hand of three fingers, Bolt's
        for x in (-0.25, 0, 0.25):
            B.stroke([(W * x * 0.6, -H * 0.02), (W * x, H * 0.18), (W * x * 0.9, H * 0.34)], 0.007, q, INK, seed + 1)
        B.stroke([(-W * 0.2, 0), (-W * 0.17, -H * 0.2), (W * 0.17, -H * 0.2), (W * 0.2, 0)], 0.005, q, INK, seed)
    for i in range(3):
        B.stroke([(-W * 0.36 + W * 0.1 * k, -H * (0.30 + 0.06 * i) + r.uniform(-0.001, 0.001)) for k in range(5 + r.randrange(3))], 0.0028, q, INK, seed + i, 0.4)
    B.uvs = 1.0
    B.belt([M @ Vector((-0.03, -0.002, H / 2 - 0.004)), M @ Vector((0.03, -0.002, H / 2 + 0.004))], M.to_3x3() @ Vector((0, 0, 1)), 0.022, 0.001, TAPE)


note('E', -0.62, 2.45, 0.24, 0.32, -3, 3)
note('S', -0.62, 1.72, 0.26, 0.34, 3, 1)
note('S', -0.98, 1.60, 0.22, 0.28, -4, 3)
note('W', 1.10, 1.74, 0.24, 0.32, 2, 2)
note('W', 1.44, 1.66, 0.20, 0.26, -5, 4)
note('W', 0.80, 1.62, 0.19, 0.24, 4, 0)

# ------------------------------------------------------------------ Yui's desk
DX, DY, DW, DD, DZ = -2.95, 1.90, 1.70, 0.90, 0.68     # DW along y
B.uvs = 1.0
for i in range(4):
    B.box((DD / 4 - 0.005, DW, 0.035), T(DX - DD / 2 + DD / 4 * (i + 0.5), DY, DZ - 0.018), WOOD, 0.006, skip=('-z',))
B.uvs = 0.7
for x in (DX - DD / 2 + 0.06, DX + DD / 2 - 0.06):
    for y in (DY - DW / 2 + 0.06, DY + DW / 2 - 0.06):
        B.rep('dleg', T(x, y, 0.32), lambda: B.box((0.065, 0.065, 0.64), T(), WOOD, 0.008, skip=('-z', '+z')))
B.box((0.03, DW - 0.1, 0.10), T(DX + DD / 2 - 0.05, DY, DZ - 0.085), WOOD, 0.006)
B.box((0.34, 0.50, 0.40), T(DX - 0.05, DY - 0.55, 0.21), SAGE, 0.012, 0.007)         # a cabinet with two drawers under it
for z in (0.12, 0.31):
    B.box((0.012, 0.44, 0.16), T(DX + 0.125, DY - 0.55, z), CREAMP, 0.004)
    B.box((0.025, 0.12, 0.018), T(DX + 0.142, DY - 0.55, z + 0.02), BRASS, 0.005)
# stool
B.uvs = 1.0
STOOL = T(-2.02, 1.95, 0)
B.lathe([(0.17, 0.40), (0.185, 0.405), (0.185, 0.435), (0.172, 0.445), (0.001, 0.448)], STOOL, WOOD, 18, kinds=[WOOD, WOOD, WOOD, MUSTARD])
for i in range(3):
    B.rep('sleg', STOOL @ R('Z', 120 * i + 20), lambda: B.cyl((0, -0.12, 0.41), (0, -0.19, 0.0), 0.017, WOOD, 7, ch=0, caps=(False, False)))
B.ring([STOOL @ pol(20 * i, 0.158, 0.17) for i in range(19)], 0.007, GUN, 5)
# shelf over the desk with books, tins and a small figure made of nuts
B.uvs = 0.8
B.box((0.24, 1.55, 0.028), T(-3.83, 1.15, 1.30), BENCH, 0.006)
for y in (0.55, 1.75):
    B.rep('bracket', T(-3.96, y, 1.286) @ R('Z', 180), lambda: None)
y, r4 = 0.46, random.Random(3)
for i in range(9):
    t, h = r4.uniform(0.022, 0.045), r4.uniform(0.17, 0.235)
    B.uvs = 0.9
    B.box((h * 0.68, t, h), T(-3.84, y + t / 2, 1.315 + h / 2) @ R('X', -6 if i == 8 else r4.uniform(-1, 1)), (RUSTC, OCHRE, SAGE, CARD, NAVY)[i % 5], 0.004)
    y += t + 0.003
for i, f in enumerate((BRASS, STEEL)):
    jar(T(-3.82, 1.02 + 0.13 * i, 1.314), fill=f)
FIG = T(-3.80, 1.45, 1.314) @ R('Z', 70)          # a toy: a little robot of nuts and a tin
B.uvs = 1.6
for s in (-1, 1):
    B.cyl(FIG @ Vector((s * 0.018, 0, 0)), FIG @ Vector((s * 0.018, 0, 0.045)), 0.010, STEEL, 6)
    B.cyl(FIG @ Vector((s * 0.034, 0, 0.055)), FIG @ Vector((s * 0.044, -0.012, 0.095)), 0.006, BRASS, 6)
B.box((0.056, 0.040, 0.055), FIG @ T(0, 0, 0.073), ORANGE, 0.006)
B.box((0.074, 0.056, 0.052), FIG @ T(0, 0, 0.130), CREAMP, 0.010)
B.box((0.050, 0.004, 0.026), FIG @ T(0, -0.029, 0.130), DARK, 0.001)

# ------------------------------------------------------------------ stove, door side
ST = T(-3.32, -1.30, 0)
B.uvs = 0.9
B.lathe([(0.14, 0.18), (0.21, 0.20), (0.235, 0.26), (0.235, 0.74), (0.21, 0.81), (0.10, 0.85), (0.075, 0.85), (0.075, 0.90)], ST, STOVE, 20)       # an old gas bottle
for i in range(3):
    B.rep('stleg', ST @ R('Z', 120 * i), lambda: B.box((0.03, 0.03, 0.22), T(0, -0.17, 0.11), GUN, 0.004))
B.tube([ST @ Vector(p) for p in ((0, 0, 0.88), (0, 0, 1.75), (-0.24, 0.0, 1.98), (-0.24, 0.0, 3.2))], 0.062, STOVE, 12, 0.12, 4, caps=False)
for z in (1.25, 2.55):
    B.lathe([(0.064, 0), (0.070, 0.006), (0.070, 0.03), (0.064, 0.036)], ST @ T(0 if z < 1.5 else -0.24, 0, z), GUN, 12)
SD = ST @ R('Z', 75)                              # its door looks into the room
B.box((0.24, 0.05, 0.22), SD @ T(0, -0.225, 0.46), GUN, 0.012, 0.007)
B.box((0.018, 0.02, 0.09), SD @ T(0.095, -0.265, 0.46), STEEL, 0.004)
B.box((0.10, 0.02, 0.10), SD @ T(-0.015, -0.258, 0.46), DARK, 0.002)
for i in range(4):
    B.box((0.10, 0.012, 0.010), SD @ T(-0.015, -0.270, 0.42 + 0.027 * i), GUN, 0.002)
B.lathe([(0.075, 0), (0.095, 0.01), (0.10, 0.06), (0.085, 0.11), (0.03, 0.135), (0.012, 0.14), (0.012, 0.155), (0.001, 0.158)], ST @ T(0.05, -0.02, 0.86), ENAMEL, 16)   # kettle
B.tube([ST @ Vector(p) for p in ((0.05, -0.115, 0.94), (0.05, -0.16, 0.97), (0.05, -0.185, 1.02))], 0.013, ENAMEL, 7, 0.03, 2)
B.tube([ST @ Vector(p) for p in ((0.05, 0.065, 0.98), (0.05, 0.05, 1.09), (0.05, -0.07, 1.09), (0.05, -0.085, 0.98))], 0.008, WOOD, 6, 0.04, 2)
B.uvs = 0.7
B.board(0.95, 0.95, T(-3.30, -1.30, 0.004) @ R('X', -90), CORR, 0.004, 0.002)
crate(T(-3.42, -0.42, 0) @ R('Z', 80), 0.62, 0.50, 0.26, 'crate')
for i in range(9):                                # firewood: broken furniture
    B.rep(('log', i % 3), T(-3.42 + 0.055 * (i % 3 - 1) * 1.9, -0.42, 0.20 + 0.06 * (i // 3)) @ R('Z', 80 + (i * 37) % 14 - 7) @ R('X', 90) @ T(0, 0, -0.2), lambda: B.box((0.055, 0.045, 0.44), T(), (PLANK, WOOD, BEAM)[i % 3], 0.006))
# potatoes: one half-empty sack
SK = T(-3.45, 0.42, 0)
B.uvs = 0.8
rs = random.Random(9)
rings = []
for sc, z in ((0.80, 0.0), (1.05, 0.05), (1.08, 0.14), (0.95, 0.24), (0.70, 0.31), (0.74, 0.35), (0.62, 0.36), (0.60, 0.30)):
    rings.append([SK @ Vector((0.17 * sc * math.cos(TAU * i / 14) * (1 + rs.uniform(-0.05, 0.05)), 0.15 * sc * math.sin(TAU * i / 14) * (1 + rs.uniform(-0.05, 0.05)), z + rs.uniform(-0.01, 0.01) * (z > 0))) for i in range(14)])
B.loops(rings, OAT, cap=DARK)


def spud(b, M, L, seed, kind=POTATO):
    """A small potato, long axis X."""
    r = random.Random(seed)
    ph = [r.uniform(0, 6) for _ in range(3)]
    pr = [(max(0.0003, L * 0.33 * math.sin(math.pi * t) ** 0.75 * (1 + 0.07 * math.sin(5 * t + ph[0]))), L * (t - 0.5)) for t in (0.0, 0.08, 0.25, 0.45, 0.65, 0.85, 0.95, 1.0)]
    b.lathe(pr, M @ R('Y', 90) @ S(1, 0.88, 1), kind, 9)


B.uvs = 1.5
for i in range(5):
    a = i * 72 + 10
    B.rep(('spud', i % 2), SK @ T(0.055 * math.cos(math.radians(a)), 0.05 * math.sin(math.radians(a)), 0.325) @ R('Z', a), lambda: spud(B, T(), 0.055, i))
# door in the front wall: a hatch of the wreck. Frame only; the leaf is a node.
DOORX, DOW, DOH = -2.35, 0.92, 1.96
DM = T(DOORX, -HY + 0.05, 0) @ R('Z', 180)
B.uvs = 0.8
g = lambda e, y, k: [DM @ Vector((x, y, z + DOH / 2)) for x, z in rrect(DOW + 2 * e, DOH + 2 * e, k + e, 3)]
B.loops([g(0.09, 0.03, 0.05), g(0.09, -0.05, 0.05), g(0.075, -0.06, 0.05), g(0.012, -0.06, 0.05), g(0.0, -0.045, 0.05), g(0.0, 0.03, 0.05)], [GUN, GUN, GUN, GUN, RUBBER])
# a spare robot arm and coils on the front wall, a shelf of finds beside the door
B.uvs = 0.8
for k, (u, z) in enumerate(((-1.62, 1.62), (-1.95, 1.50))):
    for j in range(3):
        B.ring([WALL['S'](u, z, 0.06 + 0.016 * j) @ Vector(((0.13 + 0.008 * j) * math.cos(TAU * q / 16), 0, (0.17 + 0.01 * j) * math.sin(TAU * q / 16))) for q in range(17)], 0.0085, (RUBBER, ORANGE)[k], 5)
AR = WALL['S'](0.92, 2.02, 0.13)
B.uvs = 1.0
B.cyl(AR @ Vector((0, 0.10, 0.0)), AR @ Vector((0, -0.02, 0)), 0.055, STEEL, 12)
B.box((0.11, 0.11, 0.32), AR @ T(0, 0, -0.20), CREAMP, 0.022)
B.cyl(AR @ Vector((-0.07, 0, -0.39)), AR @ Vector((0.07, 0, -0.39)), 0.045, GUN, 12)
B.box((0.10, 0.10, 0.28), AR @ T(0.02, -0.02, -0.56) @ R('X', -6), CREAMP, 0.022)
for x in (-0.03, 0.03):
    B.box((0.025, 0.05, 0.10), AR @ T(x + 0.02, -0.035, -0.75), GUN, 0.008)

# ------------------------------------------------------------------ hanging things
B.uvs = 0.6
LAMPC = Vector((0.30, 0.10, 2.36))
B.tube([(0.30, 0.0, roof(0) - 0.13), (0.30, 0.10, 2.80), tuple(LAMPC + Vector((0, 0, 0.09)))], 0.006, RUBBER, 5, 0.05, 2, caps=False)
B.uvs = 1.1
B.lathe([(0.205, -0.075), (0.21, -0.072), (0.19, -0.035), (0.13, 0.012), (0.055, 0.045), (0.040, 0.055), (0.040, 0.10), (0.015, 0.11)], T(*LAMPC), SAGE, 24, kinds=[SAGE, SAGE, SAGE, SAGE, SAGE, GUN, GUN])
B.lathe([(0.205, -0.075), (0.186, -0.038), (0.127, 0.008), (0.050, 0.040), (0.02, 0.042)], T(*LAMPC), ENAMEL, 24, inward=True)
B.uvs = 0.5
for i, (x0, x1, y, sag, k) in enumerate(((-3.6, 0.3, 0.06, 0.20, RUBBER), (0.3, 3.6, 0.06, 0.24, RUBBER), (-2.4, 0.0, -1.7, 0.18, BRASS))):
    pts = [Vector((x0 + (x1 - x0) * t, y, roof(y) - 0.15 - 4 * sag * t * (1 - t))) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
    B.tube([Vector(p) for p in resample(smooth_path(pts, 0.1), 0.3)], 0.006, k, 4, 0, 1, caps=False)
for i, (x, y) in enumerate(((-1.2, 1.25), (1.2, -0.9))):   # bundles of dried leaves and a coil on the rafters
    M = T(x, y, roof(y) - 0.14)
    B.uvs = 0.7
    if i == 0:
        for j in range(7):
            a = j * 51
            B.cyl(M @ Vector((0, 0, -0.02)), M @ pol(a, 0.05, -0.34 - 0.03 * (j % 3)), 0.012, OAT, 5, r2=0.030, ch=0)
        B.lathe([(0.018, -0.06), (0.026, -0.05), (0.018, -0.03)], M, CARD, 8)
    else:
        for j in range(3):
            B.ring([M @ Vector((0.0 + 0.012 * j, 0.15 * math.cos(TAU * q / 16), -0.18 + 0.17 * math.sin(TAU * q / 16))) for q in range(17)], 0.010, GUN, 5)


# ---- a cushion by the stove, a barrel for rain water in the corner
B.uvs = 0.7
cu_ = lambda k, z: [Vector((-2.62 + 0.27 * k * math.cos(TAU * i / 20) * (1 + 0.02 * math.sin(6 * i)), -1.00 + 0.25 * k * math.sin(TAU * i / 20), z)) for i in range(20)]
B.loops([cu_(0.93, 0.0), cu_(1.0, 0.03), cu_(1.0, 0.055), cu_(0.90, 0.095), cu_(0.5, 0.108), cu_(0.06, 0.088)], RUSTC, cap=OAT)
B.lathe([(0.235, 0.0), (0.262, 0.14), (0.275, 0.40), (0.262, 0.66), (0.240, 0.80), (0.226, 0.80), (0.226, 0.70)], T(-3.52, -2.50, 0), PLANK, 20)
B.lathe([(0.2275, 0.70), (0.001, 0.70)], T(-3.52, -2.50, 0), JARG, 20)
for z, q in ((0.13, 0.264), (0.66, 0.265)):
    B.lathe([(q, z - 0.022), (q + 0.004, z - 0.02), (q + 0.004, z + 0.02), (q, z + 0.022)], T(-3.52, -2.50, 0), RUST, 20)
B.disc(T(-3.52, -2.62, 0.808) @ R('X', 84) @ R('Z', 0), [(0.060, 0.0), (0.066, -0.004), (0.066, -0.010)], TIN, 14, cap0=True)

# ------------------------------------------------------------------ movable things. Each is built about its own pivot.
moving = {}                         # name: (builder, pivot matrix, parent)


def piece(name, pivot=None, parent=None, uvs=1.0):
    b = Set(name, 100 + len(moving))
    b.uvs = uvs
    moving[name] = (b, pivot or T(), parent)
    return b


# ---- height chart: what is written in front of the camera, one node per event
m7 = piece('Mark_7', FACE)                        # M1-4: the seventh line, at Bolt's height
mark(m7, 1.95, None, 7, FM=T())
m7.write('7', T(0.035, -0.0012, 1.995), 0.085, INK, seed=6, bold=0.03)
mk = piece('Mark_Yui_New', FACE)                  # credits: Yui has grown; 7 is as tall as ever
mark(mk, 1.555, 'ユイ', 41, 0.058, FM=T())
m7b = piece('Mark_7_Again', FACE)
m7b.stroke([(-0.104 + 0.026 * i, 1.950) for i in range(9)], 0.0095, T(0, -0.0018, 0), INK, 5)          # drawn exactly over the old line: a robot does not grow
m7b.stroke([(0.070, 1.990), (0.082, 1.972), (0.104, 2.022)], 0.0075, T(0, -0.0012, 0), INK, 8)         # and ticked off
mm = piece('Mark_Mira', FACE)
mm.write('ミラ', T(-0.030, -0.0012, 2.140), 0.078, INK, seed=31, bold=0.020, width=0.118)
mm.stroke([(0.073, 2.080), (0.072, 2.12), (0.074, 2.16), (0.073, 2.215)], 0.012, T(0, -0.0012, 0), INK, 3)
mm.stroke([(0.048, 2.185), (0.073, 2.220), (0.098, 2.183)], 0.012, T(0, -0.0012, 0), INK, 4)
mm.write('はみだし', T(0, -0.0012, 2.268), 0.052, INK, seed=33, bold=0.020, width=0.204)
mb = piece('Mark_Baby', FACE)                     # the new lowest line
mark(mb, 0.545, 'アカリ', 51, size=0.054, FM=T())
pn = piece('Pencil', FACE @ T(0.04, -0.03, 1.95), uvs=1.5)      # a stub of charcoal pencil, axis X
pn.cyl((0.012, 0, 0), (0.095, 0, 0), 0.0052, RUSTP, 7, ch=0)
pn.lathe([(0.0008, 0), (0.0052, 0.013)], R('Y', 90), CARD, 7)

# ---- the magnet on its nail. Later the heart of Bolt's rake. Pivot: the nail.
MAGP = POST @ T(-PW / 2 - 0.085, -PW / 2 + 0.03, 2.06)
B.uvs = 1.0
B.cyl(POST @ Vector((-PW / 2 + 0.01, -PW / 2 + 0.03, 2.055)), POST @ Vector((-PW / 2 - 0.10, -PW / 2 + 0.03, 2.068)), 0.0045, STEEL, 6)
mg = piece('Magnet', MAGP, uvs=1.5)
mg.tube([(0.012, 0, -0.165), (0.004, 0, -0.03), (0, 0, 0.004), (-0.004, 0, -0.03), (-0.012, 0, -0.165)], 0.003, CARD, 5, 0.01, 2, caps=False)
u = [(0.050 * math.cos(math.radians(a)), 0.050 * math.sin(math.radians(a))) for a in range(0, 181, 18)]
path = [(0.050, -0.105), (0.050, -0.055)] + [(x, y) for x, y in u] + [(-0.050, -0.055), (-0.050, -0.105)]


def ushape(b, pts, w, d, M, kind, tips):
    """Flat bar bent along pts (x, z), w wide in the plane and d deep."""
    P = [Vector((x, 0, z)) for x, z in pts]
    rings = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        n = Vector((-t.z, 0, t.x))
        rings.append([M @ (p + n * a * w / 2 + Vector((0, c * d / 2, 0))) for a, c in ((-1, -0.8), (-0.8, -1), (0.8, -1), (1, -0.8), (1, 0.8), (0.8, 1), (-0.8, 1), (-1, 0.8))])
    ks = [STEEL if i in (0, len(P) - 2) else kind for i in range(len(P) - 1)]
    b.loops(rings, ks, flip=True)
    for r, f in ((rings[0], 1), (rings[-1], 0)):
        c = sum(r, Vector()) / 8
        q = [((v - c).x + 1, (v - c).y + 1) for v in r]
        b._add(r, [(list(range(8))[::-1] if f else list(range(8)), q[::-1] if f else q, 'c', STEEL, 0.3, (99, 99, 0))], T())


ushape(mg, path, 0.040, 0.034, T(0, 0, -0.200), RUSTP, STEEL)

# ---- umbrella, open. Pivot: middle of the canopy; the handle runs along -Y of the design frame (+Z in glTF is the outside).
UMP = T(-2.72, HY - 0.215, 1.86) @ R('Y', 14) @ R('X', -4)
um = piece('Umbrella', UMP, uvs=0.95)
UR, N8 = 0.47, 8
prof = [(0.012, -0.150), (0.15, -0.138), (0.29, -0.098), (0.40, -0.040), (UR, 0.028)]
PATCH = {2: (1.6, 2.9, SKYP), 5: (0.9, 2.2, PALEC), 7: (2.2, 3.6, SKYP), 0: (2.5, 3.6, MUSTARD), 4: (2.7, 3.7, PALEC)}


def gore(k, t, s, o=0.0):
    """Point on the canopy: gore k, t along the rib 0..4, s across -1..1. The cloth sags a little between the ribs."""
    j = min(int(t), 3)
    r = prof[j][0] + (prof[j + 1][0] - prof[j][0]) * (t - j)
    y = prof[j][1] + (prof[j + 1][1] - prof[j][1]) * (t - j)
    a = math.radians(45 * k + 22.5 * s)
    r *= math.cos(math.radians(22.5)) / math.cos(math.radians(22.5 * s)) * (1 + 0.035 * (abs(s) - 1) * (t / 4) ** 2)
    return Vector((r * math.sin(a), y - o + 0.012 * (1 - s * s) * (t / 4), r * math.cos(a)))


for k in range(8):
    for side in (0, 1):
        V, F, rd = [], [], um.rng.random()
        for j in range(5):
            for s in (-1, 0, 1):
                V.append(gore(k, j, s, 0.0 if side else -0.003))
        dims = (99, 99, 0)
        for j in range(4):
            for i in range(2):
                ids = [j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3]
                uv = [((V[q].x * math.cos(math.radians(45 * k)) - V[q].z * math.sin(math.radians(45 * k))) + 0.2, V[q].x * math.sin(math.radians(45 * k)) + V[q].z * math.cos(math.radians(45 * k))) for q in ids]
                F.append((ids if side else ids[::-1], uv if side else uv[::-1], 'g', SKYC, rd, dims))
        um._add(V, F, T(), {})
    if k in PATCH:
        t0, t1, kd = PATCH[k]
        V, F = [], []
        n = 3
        for j in range(n + 1):
            for i in range(3):
                V.append(gore(k, t0 + (t1 - t0) * j / n, -0.62 + 0.62 * i * (1 + 0.1 * (k % 2)), 0.005))
        W_, H_ = (V[2] - V[0]).length, (V[-1] - V[2]).length
        for j in range(n):
            for i in range(2):
                ids = [j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3]
                F.append((ids, [(W_ * (q % 3) / 2, H_ * (q // 3) / n) for q in ids], 'p', kd, um.rng.random(), (W_, H_, 0)))
        um._add(V, F, T())
    a = math.radians(45 * k + 22.5)
    um.uvs = 0.5
    um.tube([Vector((r * math.sin(a), y + 0.007, r * math.cos(a))) for r, y in prof], 0.0035, STEEL, 4, 0, 1, caps=False)
    um.cyl(Vector((UR * 0.995 * math.sin(a), 0.026, UR * 0.995 * math.cos(a))), Vector((UR * 1.03 * math.sin(a), 0.040, UR * 1.03 * math.cos(a))), 0.006, OCHRE, 5, ch=0)
    um.uvs = 0.95
um.disc(T(0, -0.150, 0), [(0.020, -0.004), (0.016, 0.004), (0.006, 0.010), (0.005, 0.045), (0.002, 0.050)], OCHRE, 10)
us = piece('Umbrella_Shaft', T(), 'Umbrella', uvs=1.0)       # hidden while the umbrella hangs on the wall
us.cyl((0, -0.15, 0), (0, 0.56, 0), 0.0065, STEEL, 7, ch=0)
us.tube([(0, 0.54, 0), (0, 0.72, 0), (0.0, 0.76, 0.03), (0, 0.75, 0.075), (0, 0.70, 0.08)], 0.012, WOOD, 8, 0.03, 3)
for k in range(8):
    a = math.radians(45 * k + 22.5)
    us.cyl((0, 0.10, 0), (0.26 * math.sin(a), -0.10, 0.26 * math.cos(a)), 0.0028, STEEL, 4, ch=0, caps=(False, False))
us.lathe([(0.010, 0.085), (0.014, 0.09), (0.014, 0.12), (0.010, 0.125)], R('X', -90), GUN, 8)

# ---- the thick cloth over the window. Pivot: its upper left corner on the wire, so that scale.x gathers it.
B.uvs = 0.6
B.cyl((-1.86, HY - 0.155, 2.70), (1.86, HY - 0.155, 2.70), 0.006, STEEL, 6, ch=0)
for s in (-1, 1):
    B.box((0.03, 0.10, 0.05), T(s * 1.84, HY - 0.11, 2.70), WOOD, 0.004)
CLP = T(-1.70, HY - 0.155, 2.69)


def curtain(b, W, H, folds, amp, seed, patches, kind=CURTAIN):
    r = random.Random(seed)
    ph = [r.uniform(0, 6) for _ in range(4)]
    n, m = folds * 6, 7
    P = {}

    def at(i, j, o=0.0):
        u, v = i / n, j / m
        a = amp * (0.35 + 0.65 * v) * (1 + 0.4 * math.sin(u * 7 + ph[0]))
        y = a * math.sin(u * folds * TAU + ph[1] + 0.5 * math.sin(v * 2.2 + ph[2])) + 0.25 * a * math.sin(u * folds * 2.7 * TAU + ph[3])
        y = min(y, 0.18 * y)                     # folds lean into the room: towards the wall they would meet the studs and the window frame
        z = -v * H * (1 + 0.012 * math.sin(u * 11 + ph[1])) - 0.022 * abs(math.sin(u * folds * math.pi * 0.5)) * (1 - v) ** 3
        return Vector((u * W, y - o, z))
    for side in (0,):                            # one sheet that faces the room: hung in folds it never shows its back from inside
        b.uvs = 0.62
        rd = 0.37
        V = [at(i, j) for j in range(m + 1) for i in range(n + 1)]
        F = []
        for j in range(m):
            for i in range(n):
                k = kind
                for (a, c, d, e, kd) in patches:
                    if a <= i < c and d <= j < e:
                        k = kd
                ids = [(j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1, j * (n + 1) + i]
                uv = [(q % (n + 1) / n * W * 1.25, H - (q // (n + 1)) / m * H) for q in ids]
                F.append((ids[::-1] if side else ids, uv[::-1] if side else uv, 'c', k, rd, (99, 99, 0)))
        b._add(V, F, T())
    b.uvs = 0.6
    for i in range(0, n + 1, 6):
        b.ring([at(i, 0) + Vector((0.0, 0.016 * math.cos(TAU * q / 8), 0.010 + 0.016 * math.sin(TAU * q / 8))) for q in range(9)], 0.0025, STEEL, 3)


cl = piece('Cloth_Closed', CLP)
curtain(cl, 3.40, 1.655, 11, 0.045, 3, [(9, 21, 2, 5, OAT), (39, 48, 4, 6, RUSTC), (54, 63, 2, 4, PALEC)])
co = piece('Cloth_Open', CLP)
curtain(co, 0.52, 1.655, 5, 0.075, 4, [(6, 14, 2, 5, OAT), (20, 26, 4, 6, RUSTC)])

# ---- radio receiver on the desk. Pivot: middle of its foot.
RDP = T(-2.98, 2.50, DZ) @ R('Z', 22)
RLAMP = (0.143, -0.106, 0.128)
rd_ = piece('Radio', RDP, uvs=1.5)
rd_.box((0.40, 0.20, 0.25), T(0, 0, 0.135), WOOD, 0.014, skip=('+y',))
rd_.box((0.40, 0.012, 0.25), T(0, 0.10, 0.135), TIN, 0.003, 0.005)
rd_.box((0.36, 0.012, 0.21), T(0, -0.100, 0.135), CREAMP, 0.006)
SPK = T(-0.090, -0.106, 0.140)
rd_.disc(SPK, [(0.082, 0), (0.082, 0.008), (0.074, 0.012), (0.070, 0.004), (0.001, 0.001)], BRASS, 20, kinds=[BRASS, BRASS, BRASS, DARK])
for i in range(5):
    x = -0.052 + 0.026 * i
    rd_.box((0.007, 0.006, 2 * math.sqrt(0.070 ** 2 - x * x)), SPK @ T(x, -0.008, 0), WOOD, 0.0015)
rd_.box((0.150, 0.010, 0.060), T(0.090, -0.108, 0.195), GUN, 0.004)         # dial window; the scale is Radio_Dial
rd_.disc(T(0.040, -0.106, 0.058), [(0.021, 0), (0.021, 0.012), (0.016, 0.016)], BRASS, 12, cap1=True)
rd_.disc(T(*RLAMP), [(0.031, 0), (0.031, 0.005), (0.026, 0.007), (0.024, 0.001)], BRASS, 16)
for s in (-1, 1):
    rd_.box((0.06, 0.16, 0.014), T(s * 0.14, 0, 0.005), RUBBER, 0.003)
rd_.tube([(0.15, 0.06, 0.255), (0.16, 0.07, 0.40), (0.20, 0.09, 0.80), (0.215, 0.10, 0.96)], 0.0028, STEEL, 5, 0.03, 1)      # aerial
rd_.belt([(-0.155, -0.1075, 0.045), (-0.19, -0.1075, 0.085)], (0.7, 0, 0.7), 0.035, 0.002, TAPE)
rd_.box((0.075, 0.05, 0.03), T(-0.10, 0.02, 0.272), GUN, 0.005)            # what Yui added on top: a coil and a strip of terminals
rd_.lathe([(0.018, 0), (0.018, 0.045), (0.010, 0.050)], T(-0.02, 0.02, 0.258), BRASS, 10, cap1=True)
rd_.tube([(-0.02, 0.0, 0.30), (-0.06, -0.01, 0.315), (-0.10, 0.02, 0.29)], 0.0028, RED, 4, 0.02, 2)
rk = piece('Radio_Knob', T(0.106, -0.106, 0.058), 'Radio', uvs=1.6)         # volume: turns about its Z axis in glTF
rk.disc(T(), [(0.024, 0), (0.024, 0.014), (0.018, 0.019)], WOOD, 14, cap1=True)
rk.box((0.004, 0.004, 0.017), T(0, -0.0195, 0.010), CREAMP, 0.0008)

# ---- desk lamp: Base (turns about Y), Arm, Head
DLP = T(-2.70, 1.24, DZ)
dl_ = piece('Desk_Lamp', DLP, uvs=1.2)
dl_.lathe([(0.075, 0), (0.082, 0.006), (0.075, 0.020), (0.030, 0.030), (0.018, 0.045)], T(), ORANGE, 18, kinds=[ORANGE, ORANGE, ORANGE, GUN])
dl_.cyl((0, 0, 0.04), (0, 0, 0.07), 0.014, STEEL, 8)
A1 = T(0, 0, 0.07) @ R('X', -20)
arm = piece('Desk_Lamp_Arm', A1, 'Desk_Lamp', uvs=1.0)
for s in (-1, 1):
    arm.cyl((s * 0.011, 0, 0), (s * 0.011, 0, 0.30), 0.0045, STEEL, 6, ch=0)
arm.cyl((-0.02, 0, 0.30), (0.02, 0, 0.30), 0.012, GUN, 8)
A2 = T(0, 0, 0.30) @ R('X', 70)
hd = piece('Desk_Lamp_Head', A2, 'Desk_Lamp_Arm', uvs=1.2)
for s in (-1, 1):
    hd.cyl((s * 0.011, 0, 0), (s * 0.011, 0, 0.20), 0.0045, STEEL, 6, ch=0)
HDM = T(0, 0, 0.21) @ R('X', 60)
hd.lathe([(0.018, -0.045), (0.024, -0.040), (0.028, 0.0), (0.060, 0.040), (0.078, 0.100), (0.082, 0.105)], HDM, ORANGE, 18, cap0=True)
hd.lathe([(0.020, 0.0), (0.056, 0.042), (0.074, 0.100), (0.082, 0.105)], HDM, ENAMEL, 18, inward=True)

# ---- the box with the ice kit
KIT = T(-1.40, 1.80, 0) @ R('Z', 8)
ik = piece('Ice_Kit', KIT, uvs=1.3)
cr = lambda w, d, z, k=0.03: [Vector((x, y, z)) for x, y in rrect(w, d, k, 2)]
ik.loops([cr(0.57, 0.37, 0.0), cr(0.60, 0.40, 0.02), cr(0.60, 0.40, 0.255)], ORANGE)
ik.loops([cr(0.612, 0.412, 0.255), cr(0.612, 0.412, 0.325), cr(0.575, 0.375, 0.350)], [ORANGE, ORANGE], cap=ORANGE)
ik.loops([cr(0.60, 0.40, 0.255), cr(0.612, 0.412, 0.255)], GUN)
for s in (-1, 1):
    ik.box((0.05, 0.014, 0.08), T(s * 0.19, -0.210, 0.255), STEEL, 0.004)
    ik.box((0.03, 0.416, 0.30), T(s * 0.275, 0, 0.165), GUN, 0.006, skip=('+z', '-z'))
    ik.tube([(s * 0.300, -0.07, 0.20), (s * 0.335, -0.07, 0.20), (s * 0.335, 0.07, 0.20), (s * 0.300, 0.07, 0.20)], 0.009, RUBBER, 6, 0.02, 2)
ik.uvs = 1.8
KL = T(0, 0.0, 0.3512) @ R('Z', -3) @ R('X', -90)
ik.quad(0.46, 0.25, KL, PAPER)
ik.write('氷のキット', KL @ T(0.02, -0.0012, -0.040), 0.08, INK, seed=12, bold=0.014, width=0.40)
kl = piece('Ice_Kit_Later', T(), 'Ice_Kit')       # written afterwards, before the journey: hidden in M1
kl.write('もしものときの', KL @ T(-0.015, -0.0012, 0.068), 0.05, INK, seed=15, bold=0.010, width=0.34)

# ---- small things that hands use
WR = piece('Wrench', T(2.24, -0.60, BZ + 0.021) @ R('Z', 142), uvs=1.8)       # the same wrench as in Bolt's fist: axis -Y here = +Z in glTF
c, r_, w_ = 0.50, 0.098, 0.044
pts = []
for k in range(15):
    a = 0.30 + 0.62 + (TAU - 1.24) * k / 14
    q = r_ * (1 + 0.10 * math.cos(a - 0.30) ** 2)
    pts.append((q * math.cos(a), q * math.sin(a)))
mm_ = lambda u, v: (u * math.cos(0.3) - v * math.sin(0.3), u * math.sin(0.3) + v * math.cos(0.3))
pts += [mm_(0.088, -w_), mm_(0.0, -w_), mm_(-0.030, -w_ * 0.45), mm_(-0.030, w_ * 0.45), mm_(0.0, w_), mm_(0.088, w_)]
WR.prism([(y, -x - c) for x, y in pts], 0.040, T(0, 0, -0.020), STEEL, 0.006)
WR.box((0.050, 0.36, 0.022), T(0, -0.245, 0), STEEL, 0.006)
for s in (-1, 1):
    WR.box((0.014, 0.35, 0.034), T(s * 0.021, -0.245, 0), STEEL, 0.004)
WR.lathe([(0.022, -0.150), (0.030, -0.142), (0.030, -0.108), (0.034, -0.106), (0.038, -0.100), (0.036, -0.088), (0.033, -0.086), (0.033, 0.086), (0.036, 0.088), (0.038, 0.100), (0.026, 0.106)], R('X', 90), ORANGE, 12, cap0=True, cap1=True, kinds=[STEEL, STEEL, STEEL, RUBBER, RUBBER, RUBBER, ORANGE, RUBBER, RUBBER, RUBBER])


def core_shape(b, burnt):
    """The core of the cabin (see game_cabin.py): 0.126 m across, 0.12 m deep, front towards -Y."""
    k = (lambda q: BURNT) if burnt else (lambda q: q)
    for x in (-0.026, 0.026):                      # the steel handle across its front: the minus sign by which one knows it
        b.cyl((x, 0.010, 0), (x, -0.030, 0), 0.006, k(STEEL), 6, ch=0)
    if burnt:
        b.tube([(-0.034, -0.030, 0.001), (-0.018, -0.030, 0.0), (-0.002, -0.026, -0.005), (0.014, -0.022, -0.011), (0.027, -0.027, -0.004), (0.036, -0.033, 0.004)], 0.008, ASH, 8, 0.006, 2)
    else:
        b.cyl((-0.032, -0.030, 0), (0.032, -0.030, 0), 0.008, STEEL, 8)
    b.disc(T(), [(0.044, -0.105), (0.060, -0.100), (0.063, -0.090), (0.063, -0.074), (0.052, -0.070)], STEEL, 18, cap0=True, kinds=[ASH, ASH, BURNT, ASH] if burnt else None)
    b.disc(T(), [(0.052, -0.030), (0.063, -0.026), (0.063, 0.004), (0.058, 0.014), (0.048, 0.016), (0.044, 0.010)], STEEL, 18, kinds=[ASH, BURNT, ASH, ASH, BURNT] if burnt else [STEEL, ORANGE, ORANGE, STEEL, GUN])
    for i in range(6):
        b.box((0.012, 0.050, 0.012), R('Y', i * 60) @ T(0.056, 0.050, 0), k(GUN), 0.003)
    if burnt:
        b.disc(T(), [(0.050, -0.072), (0.050, -0.028)], BURNT, 16)
        b.disc(T(), [(0.044, 0.010), (0.034, 0.013)], BURNT, 16, cap1=True)
        ck = [(-0.032, 0.026), (-0.017, 0.021), (-0.010, 0.012), (0.004, 0.015), (0.012, 0.022), (0.026, 0.019)]      # one crack; in it a last trace of its orange
        b.uvs = 9.0
        b.stroke(ck, 0.0042, T(0, -0.0148, 0), ORANGE, 4, 0.45)
        for a, w_ in ((62, 0.020), (81, 0.011), (-150, 0.013)):
            b.stroke([(-w_ / 2, -0.004), (0, 0.001), (w_ / 2, 0.002)], 0.009, R('Y', a) @ T(0, 0.010, 0.0636) @ R('X', -90), ORANGE, int(w_ * 999), 0.45)


CB = piece('Core_Burnt', T(2.40, 0.10, BZ + 0.063) @ R('Z', -64) @ R('Y', 20), uvs=2.0)     # lies on the bench on its side
core_shape(CB, True)
MU = piece('Cup', T(-2.66, 2.12, DZ), uvs=1.8)    # tea bowl without a handle
MU.lathe([(0.022, 0), (0.024, 0.004), (0.034, 0.012), (0.039, 0.040), (0.040, 0.078), (0.0385, 0.080), (0.037, 0.078), (0.035, 0.066)], T(), ENAMEL, 16, kinds=[ENAMEL, ENAMEL, NAVY, NAVY, ENAMEL, ENAMEL, ENAMEL])
MU.lathe([(0.0352, 0.066), (0.001, 0.066)], T(), OCHRE, 16)
HM = piece('Hand_Mirror', T(-2.62, 1.55, DZ + 0.012) @ R('X', -90), uvs=1.5)               # face -Y of its frame, grip down
HM.disc(T(), [(0.052, -0.010), (0.062, -0.006), (0.062, 0.006), (0.053, 0.008), (0.050, 0.004)], OCHRE, 20, cap0=True)
HM.disc(T(), [(0.051, 0.004), (0.001, 0.0045)], CHROME, 20)
HM.cyl((0, 0, -0.058), (0, 0, -0.150), 0.009, OCHRE, 8)
for nm, sgn in (('Potato_Half_A', -1), ('Potato_Half_B', 1)):       # one potato as long as a thumb, cut in two; cut faces meet at the pivot
    po = piece(nm, T(-2.56 + 0.05 * sgn, 1.80, DZ + 0.016), uvs=3.0)
    pr = [(0.0175, 0.0), (0.0172, 0.007), (0.0145, 0.016), (0.0085, 0.024), (0.0004, 0.0275)]
    po.lathe(pr, R('Y', 90 * sgn) @ S(1, 0.9, 1), POTATO, 12)
    po.lathe([(0.0004, 0.0), (0.0175, 0.0)], R('Y', 90 * sgn) @ S(1, 0.9, 1), CUT, 12)
RG = piece('Rag', T(2.30, 0.95, BZ + 0.03), uvs=1.0)                # crumpled cloth in the hand that wipes his back
rr_ = random.Random(4)
rg = []
for t, z in ((0.25, -0.030), (0.80, -0.026), (1.0, -0.006), (0.92, 0.014), (0.62, 0.026), (0.30, 0.018), (0.12, 0.028)):
    rg.append([Vector((0.085 * t * math.cos(TAU * i / 16) * (1 + rr_.uniform(-0.18, 0.18)), 0.065 * t * math.sin(TAU * i / 16) * (1 + rr_.uniform(-0.18, 0.18)), z + rr_.uniform(-0.007, 0.007))) for i in range(16)])
RG.loops(rg, RAG, cap=RAG)

# ---- the old man's lantern without its battery. Pivot: middle of its foot.
LAN = T(2.50, 1.02, BZ) @ R('Z', -100)
la = piece('Lantern', LAN, uvs=1.5)
la.loops([cr(0.150, 0.130, 0.0, 0.02), cr(0.160, 0.140, 0.008, 0.024), cr(0.160, 0.140, 0.102, 0.024), cr(0.135, 0.115, 0.114, 0.02), cr(0.09, 0.09, 0.118, 0.04)], RUSTP, cap=GUN)
la.box((0.110, 0.012, 0.080), T(0, -0.0665, 0.055), DARK, 0.002)             # the empty bay behind the open flap
g = lambda w, h, y, k=0.008: [Vector((x, y, z + 0.055)) for x, z in rrect(w, h, k, 1)]
la.loops([g(0.128, 0.096, -0.068), g(0.128, 0.096, -0.078), g(0.112, 0.082, -0.080), g(0.108, 0.078, -0.0735)], STEEL)
for x in (-0.028, 0.028):
    la.tube([(x + 0.009 * math.cos(a * 1.2), -0.076, 0.042 + 0.0028 * a + 0.004 * math.sin(a * 1.2)) for a in range(11)], 0.0014, BRASS, 4, 0, 1)
la.lathe([(0.036, 0.116), (0.044, 0.120), (0.044, 0.128)], T(), STEEL, 14)
la.lathe([(0.058, 0.232), (0.064, 0.236), (0.050, 0.262), (0.022, 0.276), (0.020, 0.288), (0.001, 0.290)], T(), RUSTP, 16)
la.lathe([(0.044, 0.225), (0.058, 0.232)], T(), GUN, 14)
for i in range(4):
    a = 45 + 90 * i
    la.cyl(pol(a, 0.050, 0.118), pol(a, 0.054, 0.236), 0.0032, STEEL, 5, ch=0)
la.ring([pol(20 * i, 0.053, 0.177) for i in range(19)], 0.0025, STEEL, 4)
LT = T(0.012, -0.0600, 0.146) @ R('Y', 5)          # its name tag hangs over the bay, from the cage
la.quad(0.092, 0.036, LT, CARD)
la.quad(0.092, 0.036, LT @ T(0, 0.0012, 0) @ R('Z', 180), CARD)
la.write('ハタノ', LT @ T(0, -0.0009, 0), 0.024, INK, seed=5, res=1, bold=0.012, width=0.074)
la.cyl(LT @ Vector((0, 0, 0.016)), (0, -0.053, 0.178), 0.0012, OAT, 3, ch=0, caps=(False, False))
lh = piece('Lantern_Handle', T(0, 0, 0.250), 'Lantern')     # wire bow, tips over about X
lh.tube([(-0.062, 0, 0), (-0.066, 0, 0.05), (-0.03, 0, 0.115), (0.03, 0, 0.115), (0.066, 0, 0.05), (0.062, 0, 0)], 0.003, STEEL, 5, 0.04, 3)
lh.cyl((-0.032, 0, 0.114), (0.032, 0, 0.114), 0.008, WOOD, 8)
lf = piece('Lantern_Flap', T(-0.064, -0.078, 0.055), 'Lantern', uvs=1.6)      # rotation.y = 0 closed; opens to about -115 degrees
lf.box((0.128, 0.006, 0.096), T(0.064, -0.003, 0), RUSTP, 0.002)
lf.box((0.012, 0.008, 0.022), T(0.116, -0.008, 0), STEEL, 0.002)

# ---- four of the ship's twelve windows. Pivot: middle of the foot of each; they lean back a little.
SW, ANCHOR = {}, {}                                # nothing but their light changes, so frames, props and wires are one mesh
wi = piece('Ship_Windows', T())
for i in range(4):
    M = T(2.86 + (0.012, -0.02, 0.01, -0.01)[i], 0.555 - 0.37 * i, BZ) @ R('Z', -90 + (4, -3, 2, -5)[i])
    ANCHOR['Ship_Window_%d' % (i + 1)] = (M, 'Ship_Windows')
    wi.M, wi.uvs = M.copy(), 1.5
    w_, LN = wi, R('X', -9) @ T(0, 0, 0.205)
    g = lambda ww, hh, y, k: [LN @ Vector((x, y, z)) for x, z in rrect(ww, hh, k, 3)]
    w_.loops([g(0.31, 0.40, 0.035, 0.045), g(0.32, 0.41, 0.028, 0.05), g(0.32, 0.41, -0.012, 0.05), g(0.306, 0.396, -0.022, 0.045), g(0.236, 0.326, -0.022, 0.032), g(0.226, 0.316, -0.012, 0.028), g(0.226, 0.316, 0.004, 0.028)], [GUN, GREY, GREY, GREY, STEEL, RUBBER])
    w_.quad(0.30, 0.39, LN @ T(0, 0.034, 0) @ R('Z', 180), GUN)
    for sx in (-1, 1):
        for sz in (-1, 0, 1):
            w_.bolt(LN @ T(sx * 0.136, -0.021, sz * 0.15) @ AX, 0.008, 0.006, STEEL)
    w_.box((0.18, 0.13, 0.016), T(0, 0.055, 0.008), PLANK, 0.003)
    w_.box((0.03, 0.012, 0.22), T(0, 0.118, 0.10) @ R('X', 16), WOOD, 0.003)
    if i in (1, 3):
        w_.belt([LN @ Vector((-0.125 + 0.0 * i, -0.0235, 0.12)), LN @ Vector((-0.07, -0.0235, 0.185))], (0.7, 0, -0.7), 0.030, 0.0015, TAPE)
    SW[i] = LN
wi.M, wi.uvs = T(), 0.8                            # they are joined by a cable that ends in a small box
P = [Vector((3.02, 0.555 - 0.37 * i, BZ + 0.05)) for i in range(4)]
for a, b in zip(P, P[1:]):
    wi.tube(smooth_path([a, a.lerp(b, 0.3) + Vector((0.02, 0, -0.038)), a.lerp(b, 0.7) + Vector((0.025, 0, -0.040)), b], 0.05), 0.006, RUBBER, 5, 0, 1, caps=False)
wi.box((0.13, 0.18, 0.07), T(3.04, -0.82, BZ + 0.035), CREAMP, 0.010, 0.005)
wi.tube(smooth_path([P[3], Vector((3.05, -0.66, BZ + 0.012)), Vector((3.04, -0.73, BZ + 0.03))], 0.05), 0.006, RUBBER, 5, 0, 1, caps=False)

# ---- Bolt's low seat at the bench in M7 (0.30 m): on it he looks over the bench top instead of touching the roof
SEAT = 0.30
bs = piece('Bolt_Seat', T(1.62, 0.0, 0) @ R('Z', 90), uvs=0.9)
for i in range(3):
    bs.box((0.62, 0.205, 0.035), T(0, -0.21 + 0.21 * i, SEAT - 0.018), PLANK, 0.006)
for a, L, q in ((0, 0.60, 0.31), (180, 0.60, 0.31), (90, 0.62, 0.30), (270, 0.62, 0.30)):
    for z in (0.07, 0.19):
        bs.board(L, 0.10, R('Z', a) @ T(0, -q + 0.012, z), PLANK, 0.014, 0.004)
bs.uvs = 1.0
bs.box((0.52, 0.42, 0.020), T(0, 0.0, SEAT + 0.006), MUSTARD, 0.009)

# ------------------------------------------------------------------ Bolt's chest, opened. In Bolt's own space (add it to Bolt_Body, see the marker).
CH = T(0, -0.262, 1.030)                          # front of his gauge plate: x, -z, y of bolt.glb
ch = piece('Chest', CH, uvs=1.6)
CW, CHH = 0.50, 0.335
g = lambda w, h, y, k: [Vector((x, y, z)) for x, z in rrect(w, h, k, 2)]
ch.loops([g(CW - 0.02, CHH - 0.02, 0.03, 0.03), g(CW, CHH, 0.0, 0.035), g(CW, CHH, -0.052, 0.035), g(CW - 0.012, CHH - 0.012, -0.060, 0.03), g(CW - 0.050, CHH - 0.050, -0.060, 0.02), g(CW - 0.056, CHH - 0.056, -0.052, 0.018), g(CW - 0.056, CHH - 0.056, -0.016, 0.018)],
         [CREAMP, CREAMP, CREAMP, CREAMP, GUN, GUN], cap=GUN)
for z in (-0.049, 0.049):                         # two shelves
    ch.box((CW - 0.06, 0.036, 0.007), T(0, -0.034, z), STEEL, 0.001)
for x in (-0.105, 0.0, 0.105):
    ch.box((0.005, 0.012, CHH - 0.06), T(x, -0.021, 0), STEEL, 0.001)
LDP = T(-CW / 2 - 0.004, -0.056, 0)               # hinge on the viewer's left; rotation.y = 0 closed, about -118 degrees open
cd = piece('Chest_Lid', LDP, 'Chest', uvs=1.6)
cd.loops([[p + Vector((CW / 2 + 0.004, 0, 0)) for p in q] for q in (g(CW - 0.02, CHH - 0.02, 0.0, 0.028), g(CW, CHH, -0.005, 0.035), g(CW, CHH, -0.020, 0.035), g(CW - 0.014, CHH - 0.014, -0.026, 0.028))], CREAMP, cap=CREAMP)
cd.loops([[p + Vector((CW / 2 + 0.004, 0, 0)) for p in q] for q in (g(CW - 0.02, CHH - 0.02, 0.0, 0.028)[::-1], g(CW - 0.06, CHH - 0.06, -0.003, 0.02)[::-1])], GUN, cap=GUN)
cd.box((0.36, 0.012, 0.17), T(CW / 2 + 0.004, -0.030, 0.0), GREY, 0.004, 0.009)
cd.box((0.27, 0.004, 0.095), T(CW / 2 + 0.004, -0.0375, 0.0), DARK, 0.001)
cd.box((0.03, 0.014, 0.06), T(CW - 0.012, -0.032, 0), STEEL, 0.004)
for z in (-0.11, 0.11):
    cd.cyl((0, -0.004, z - 0.022), (0, -0.004, z + 0.022), 0.008, STEEL, 7)
cc = piece('Core_Live', T(0, -0.050, 0), 'Chest', uvs=2.0)     # M1-3: the core somebody gave him; hidden once the batteries are in
core_shape(cc, False)
cc.lathe([(0.075, 0.034), (0.090, 0.026), (0.088, 0.010), (0.068, 0.008)], R('X', 90) @ T(0, 0, -0.034), ORANGE, 20)

# twelve batteries, one from each house: shape, colour, name. Cells are 0.110 x 0.093 m.
FAM = ['ミナセ', 'トオノ', 'カザマ', 'クヌギ', 'イサゴ', 'ツムギ', 'モリベ', 'アマネ', 'ヒナタ', 'オギワ', 'ユイ', 'ハタノ']
SHAPES = ['cell', 'nine', 'twin', 'flat', 'round', 'cell2', 'car', 'cell3', 'nine2', 'phone', 'can', 'lantern']
b11 = piece('Batteries_11', T(0, -0.018, 0), 'Chest', uvs=2.4)
BAT_AT = []
for i in range(12):
    x, z = -0.166 + 0.1105 * (i % 4), 0.098 - 0.098 * (i // 4)
    b = b11 if i < 11 else piece('Battery_12', T(0, -0.018, 0) @ T(x, 0, z), 'Chest', uvs=2.4)      # the old man's: it comes last, from his lantern
    M = T(x, 0, z) if i < 11 else T()
    BAT_AT.append(CH @ T(0, -0.018, 0) @ T(x, -0.03, z))
    s, bot = SHAPES[i], -0.043
    if s in ('cell', 'cell2', 'cell3'):          # upright cells
        n, r, h, k = {'cell': (1, 0.021, 0.072, BAT1), 'cell2': (2, 0.0155, 0.064, BAT3), 'cell3': (3, 0.0115, 0.058, BAT4)}[s]
        for q in range(n):
            X = M @ T((q - (n - 1) / 2) * r * 2.15, -0.024, bot)
            b.lathe([(r * 0.93, 0), (r, 0.002), (r, h * 0.22), (r, h - 0.004), (r * 0.9, h), (r * 0.36, h + 0.001), (r * 0.34, h + 0.006)], X, k, 12, cap1=True, kinds=[STEEL, BAT5 if n != 3 else BAT6, k, STEEL, STEEL, STEEL])
    elif s in ('nine', 'nine2'):
        k = (BAT2, BAT6)[s == 'nine2']
        w = 0.046 if s == 'nine' else 0.066
        b.box((w, 0.034, 0.060), M @ T(0, -0.021, bot + 0.030), k, 0.004)
        b.box((w + 0.001, 0.035, 0.018), M @ T(0, -0.021, bot + 0.022), BAT5 if s == 'nine' else BAT3, 0.004)
        for q in (-1, 1):
            b.lathe([(0.006, 0), (0.007, 0.004), (0.005, 0.005)], M @ T(q * w * 0.27, -0.021, bot + 0.060), STEEL, 7, cap1=True)
    elif s == 'twin':
        for q in (-1, 1):
            b.box((0.038, 0.040, 0.058), M @ T(q * 0.020, -0.023, bot + 0.029), (BAT5, BAT1)[q > 0], 0.005)
            b.cyl(M @ Vector((q * 0.020, -0.023, bot + 0.058)), M @ Vector((q * 0.020, -0.023, bot + 0.068)), 0.006, BRASS, 7)
    elif s == 'flat':
        b.box((0.088, 0.026, 0.048), M @ T(0, -0.018, bot + 0.024), BAT3, 0.006)
        for q in (-1, 1):
            b.box((0.012, 0.004, 0.022), M @ T(q * 0.026, -0.020, bot + 0.055) @ R('Y', q * 12), BRASS, 0.001)
    elif s == 'round':
        b.disc(M @ T(0, 0, -0.004), [(0.038, 0), (0.038, 0.022), (0.034, 0.026), (0.018, 0.027), (0.016, 0.032)], TIN, 18, cap1=True, kinds=[BAT4, STEEL, STEEL, STEEL])
    elif s == 'car':
        b.box((0.092, 0.042, 0.056), M @ T(0, -0.024, bot + 0.028), BAT6, 0.005)
        b.box((0.094, 0.044, 0.012), M @ T(0, -0.024, bot + 0.052), BAT1, 0.004)
        for q in (-1, 1):
            b.cyl(M @ Vector((q * 0.030, -0.024, bot + 0.058)), M @ Vector((q * 0.030, -0.024, bot + 0.070)), 0.0075, (STEEL, BRASS)[q > 0], 8)
    elif s == 'phone':
        b.box((0.064, 0.014, 0.074), M @ T(0, -0.012, bot + 0.037), BAT5, 0.004)
        b.box((0.052, 0.002, 0.020), M @ T(0, -0.0195, bot + 0.055), BAT4, 0.0005)
    elif s == 'can':
        b.lathe([(0.030, 0), (0.031, 0.003), (0.031, 0.062), (0.028, 0.066), (0.012, 0.067), (0.011, 0.075)], M @ T(0, -0.032, bot), BAT2, 16, cap1=True, kinds=[STEEL, BAT2, STEEL, STEEL, STEEL])
    else:                                          # the lantern's own block with two springs
        b.box((0.082, 0.044, 0.062), M @ T(0, -0.025, bot + 0.031), BAT3, 0.005)
        b.box((0.084, 0.046, 0.020), M @ T(0, -0.025, bot + 0.020), BAT1, 0.005)
        for q in (-1, 1):
            b.lathe([(0.012, 0), (0.011, 0.006), (0.0105, 0.007), (0.009, 0.012), (0.008, 0.013), (0.006, 0.018)], M @ T(q * 0.020, -0.025, bot + 0.062), BRASS, 7, cap1=True)
    tw, front = 0.026 + 0.0210 * len(FAM[i]) + (0.012 if len(FAM[i]) < 3 else 0), {'phone': -0.021, 'flat': -0.033, 'round': -0.034, 'nine': -0.040, 'nine2': -0.040, 'cell': -0.047, 'cell2': -0.042, 'cell3': -0.038, 'twin': -0.045, 'car': -0.047, 'can': -0.065}.get(s, -0.050)
    TG = M @ T(0.002 * (i % 3 - 1), front, bot + 0.022) @ R('Y', (-4, 3, -2, 5, -5)[i % 5])
    b.quad(tw, 0.034, TG, CARD if i % 3 else PAPER)
    b.write(FAM[i], TG @ T(0, -0.0009, 0), 0.0225, INK, seed=60 + i, res=1, bold=0.004, width=min(tw * 0.82, 0.0245 * len(FAM[i])))
    # a wire from every battery to the brass rail along the top
    b.uvs = 0.8
    if i < 11:
        k = (RED, YELLOW, SAGE, RUBBER)[i % 4]
        zt = 0.150
        b.tube([M @ Vector((0.012, -0.026, 0.024)), M @ Vector((0.030, -0.052, 0.036)), M @ Vector((0.050, -0.047, 0.045))] + ([Vector((x + 0.0505, -0.047, z + 0.10)), Vector((x + 0.0505, -0.040, zt))] if z < 0.09 else [Vector((x + 0.0505, -0.040, zt))]), 0.0022, k, 4, 0.02, 1, caps=False)
    else:
        b.tube([M @ Vector((0.020, -0.025, 0.036)), M @ Vector((0.034, -0.050, 0.044)), M @ Vector((0.047, -0.047, 0.070))], 0.0026, RED, 5, 0.02, 2)
        b.box((0.012, 0.010, 0.014), M @ T(0.047, -0.047, 0.076), BRASS, 0.002)
    b.uvs = 2.4
b11.cyl((-0.21, -0.034, 0.150), (0.215, -0.034, 0.150), 0.0045, BRASS, 6)

# ------------------------------------------------------------------ the picture of the six ships, and Yui's words
PI_ = T(2.62, HY - 0.052, 1.74) @ R('Y', -1.5)
pc = piece('Picture_Six', PI_, uvs=1.3)
pc.quad(0.86, 0.66, T(), PAPER)
q0 = T(0, -0.0010, 0.055)
pr_ = random.Random(2)
pc.uvs = 1.0
pc.stroke([(0.205 * math.cos(TAU * i / 36 + 0.3), 0.205 * math.sin(TAU * i / 36 + 0.3)) for i in range(37)], 0.006, q0, CRAY_G, 1, 0.5, cap=False)       # the ring that holds them
for i in range(6):                                # each a small rocket, nose outwards, one lit window in the ship on watch
    M = q0 @ R('Y', i * 60 + 4) @ T(0, -0.0006, 0.175)
    j = lambda x, z: (x + pr_.uniform(-0.0025, 0.0025), z + pr_.uniform(-0.0025, 0.0025))
    body = [j(-0.026, -0.055), j(0.026, -0.055), j(0.031, -0.01), j(0.024, 0.030), j(0.004, 0.062), j(-0.004, 0.062), j(-0.024, 0.030), j(-0.031, -0.01)]
    pc.poly(body, M, CRAY_K)
    pc.poly([(x * 0.80, z * 0.88 + 0.001) for x, z in body], M @ T(0, -0.0006, 0), PALEC)
    for s in (-1, 1):
        pc.poly([(s * 0.026, -0.060), (s * 0.050, -0.066), (s * 0.028, -0.018)] if s > 0 else [(s * 0.050, -0.066), (s * 0.026, -0.060), (s * 0.028, -0.018)], M, CRAY_O)
    pc.poly([(-0.024, -0.032), (0.024, -0.032), (0.026, -0.014), (-0.026, -0.014)], M @ T(0, -0.0012, 0), CRAY_O)
    pc.poly([(0.009 * math.cos(TAU * a / 8), 0.016 + 0.009 * math.sin(TAU * a / 8)) for a in range(8)], M @ T(0, -0.0012, 0), CRAY_Y if i == 0 else CRAY_K)
pc.poly([(0.036 * math.cos(TAU * a / 14) + 0.0, 0.036 * math.sin(TAU * a / 14)) for a in range(14)], q0 @ T(0, -0.0006, 0), CRAY_Y)                       # the box of seeds they kept
pc.poly([(-0.004, -0.018), (0.004, -0.018), (0.004, 0.004), (-0.004, 0.004)], q0 @ T(0, -0.0012, 0), CRAY_K)
for s in (-1, 1):
    pc.poly([(s * 0.002, 0.000), (s * 0.022, 0.008), (s * 0.014, 0.020)][::s], q0 @ T(0, -0.0012, 0), CRAY_K)
for i in range(11):                               # a few stars
    a, r_ = pr_.uniform(0, TAU), pr_.uniform(0.27, 0.40)
    x, z = r_ * math.cos(a), max(-0.20, min(0.24, r_ * 0.62 * math.sin(a)))
    pc.stroke([(x - 0.006, z), (x + 0.006, z)], 0.003, q0, CRAY_B, i)
    pc.stroke([(x, z - 0.006), (x, z + 0.006)], 0.003, q0, CRAY_B, i)
pc.write('つぎは、むかえに。', T(0, -0.0012, -0.268), 0.07, INK, seed=77, bold=0.010, width=0.66)
pc.uvs = 1.2
for sx in (-1, 1):
    for sz in (-1, 1):
        M = T(sx * 0.415, 0, sz * 0.315) @ R('Y', sx * sz * 45)
        pc.belt([M @ Vector((-0.045, -0.002, 0)), M @ Vector((0.045, -0.002, 0))], M.to_3x3() @ Vector((0, 0, 1)), 0.030, 0.0012, TAPE)

# ------------------------------------------------------------------ door leaf. Hinge on the viewer's left seen from inside; opens outwards.
DHP = DM @ T(-DOW / 2 + 0.004, 0.0, 0)
do = piece('Door', DHP, uvs=0.9)
g = lambda w, h, y, k: [Vector((x + DOW / 2, y, z + DOH / 2)) for x, z in rrect(w, h, k, 3)]
do.loops([g(DOW - 0.01, DOH - 0.01, 0.03, 0.05), g(DOW - 0.01, DOH - 0.01, -0.012, 0.05), g(DOW - 0.03, DOH - 0.03, -0.020, 0.04)], ORANGE, cap=ORANGE)
do.quad(DOW - 0.02, DOH - 0.02, T(DOW / 2, 0.031, DOH / 2) @ R('Z', 180), GUN)
for z in (0.42, 1.28):
    do.box((DOW - 0.16, 0.022, 0.09), T(DOW / 2, -0.028, z), GREY, 0.006, 0.009)
do.box((0.40, 0.020, 0.30), T(DOW / 2, -0.026, 1.60), CREAMP, 0.012, 0.009)
do.box((0.035, 0.06, 0.16), T(DOW - 0.10, -0.045, 1.02), STEEL, 0.010)
do.belt([(0.28, -0.0225, 0.62), (0.46, -0.0225, 0.75), (0.62, -0.0225, 0.90)], (0.6, 0, -0.7), 0.05, 0.002, TAPE)

# ------------------------------------------------------------------ outside, seen through the window only
og = piece('Out_Ground', T(), uvs=0.017)
GZ = -0.25
hr = random.Random(12)
xs, ys = [-60, -34, -18, -8, 0, 8, 18, 34, 60], [3.4, 7, 14, 26, 45, 75]
hh = lambda x, y: GZ + (0 if y < 5 else 0.0) - (0.35 if 5 < y < 30 else 0) + (0.9 * math.sin(x * 0.05 + 1) + 1.2 if y > 60 else 0.25 * math.sin(x * 0.31 + y) if y > 5 else 0)
V = [(x * (1 if y > 12 else 0.5), y, hh(x, y)) for y in ys for x in xs]
F = []
for j in range(len(ys) - 1):
    for i in range(len(xs) - 1):
        ids = [j * 9 + i, j * 9 + i + 1, j * 9 + i + 10, j * 9 + i + 9]
        F.append((ids, [(V[q][0] + 60, V[q][1]) for q in ids], 'g', GROUND, 0.5, (99, 99, 0)))
og._add(V, F, T())


def heap(b, x, y, w, h, seed, n=26):
    """A pile of dead machines: plates, wheels, tubes and beams on a mound."""
    r = random.Random(seed)
    b.uvs = 0.045
    m = [(w * 0.52 * math.cos(TAU * i / 12) * r.uniform(0.85, 1.1), w * 0.36 * math.sin(TAU * i / 12) * r.uniform(0.85, 1.1)) for i in range(12)]
    b.loops([[Vector((x + p * k * r.uniform(0.92, 1.08), y + q * k, GZ - 0.4 + h * z * r.uniform(0.9, 1.1))) for p, q in m] for k, z in ((1.0, 0.0), (0.80, 0.42), (0.50, 0.78), (0.20, 0.98))], HEAP, cap=HEAP)
    for i in range(n):
        a, t = r.uniform(0, TAU), r.uniform(0.0, 0.85)
        p = Vector((x + math.cos(a) * w * 0.48 * (1 - t), y + math.sin(a) * w * 0.32 * (1 - t), GZ - 0.35 + h * (0.12 + t * 0.95)))
        M = T(*p) @ R('Z', r.uniform(0, 360)) @ R('X', r.uniform(-60, 60)) @ R('Y', r.uniform(-50, 50))
        b.uvs = 0.065
        q = i % 5
        s = r.uniform(0.6, 1.25) * h / 3.2
        if q == 0:
            b.lathe([(0.35 * s, -0.12 * s), (0.62 * s, -0.12 * s), (0.62 * s, 0.12 * s), (0.35 * s, 0.12 * s), (0.35 * s, -0.12 * s)], M, HEAP, 10)
        elif q == 1:
            b.box((1.3 * s, 0.08 * s, 0.9 * s), M, (GREY, ORANGE, HEAP)[i % 3], 0)
        elif q == 2:
            b.cyl(M @ Vector((0, 0, -0.9 * s)), M @ Vector((0, 0, 0.9 * s)), 0.13 * s, HEAP, 6, ch=0)
        elif q == 3:
            b.box((0.7 * s, 0.6 * s, 0.55 * s), M, (CREAMP, GREY)[i % 2], 0.04 * s)
        else:
            b.box((2.1 * s, 0.10 * s, 0.10 * s), M, RUST, 0)


ho = piece('Out_Heaps', T())
heap(ho, -13.5, 26, 15, 4.6, 1, 30)
heap(ho, -1.0, 33, 13, 2.5, 2, 18)
heap(ho, 11.5, 24, 11, 3.0, 3, 22)
heap(ho, -7.5, 17.5, 5.5, 1.3, 4, 12)
SHX, SHY = -4.4, 30.0                              # the ship stands upright, buried to half her height
sh = piece('Out_Ship', T(SHX, SHY, GZ), uvs=0.10)
rad = lambda z: 1.86 * (1 - min(1, max(0, (z - 4.6) / 7.0)) ** 1.5) ** 0.75
zs = [3.6, 4.6, 5.6, 6.6, 7.5, 8.05, 8.85, 9.6, 10.3, 10.9, 11.35, 11.58]
sh.lathe([(max(0.02, rad(z)), z - 4.2) for z in zs], T(), CONE, 24, kinds=[CREAMP, CREAMP, CREAMP, CREAMP, ORANGE, GREY, CREAMP, CREAMP, CREAMP, ORANGE, ORANGE])
for a in (40, 160, 280):
    sh.prism([(0, 0), (1.0, -0.8), (1.0, 0.9), (0, 2.6)], 0.12, R('Z', a) @ T(1.75, 0.06, 0.2) @ R('X', 90), ORANGE, 0)
for i in range(12):
    sh.box((0.24, 0.03, 0.32), polM(15 + 30 * i, rad(8.44) + 0.01, 4.24), DARK, 0)
vi_ = piece('Out_Village', T(), uvs=0.06)          # twelve small houses far to the right
VIL = []
for i in range(12):
    x, y = 13 + 3.3 * (i % 6) + hr.uniform(-0.7, 0.7) + 2.0 * (i // 6), 47 + 7 * (i // 6) + hr.uniform(-1.5, 1.5)
    w, d, h = hr.uniform(1.9, 2.6), hr.uniform(1.8, 2.3), hr.uniform(1.4, 1.8)
    M = T(x, y, GZ - 0.1 + 0.5 * (i // 6)) @ R('Z', hr.uniform(-25, 25))
    vi_.prism([(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + w * 0.36), (-w / 2, h)], d, M @ T(0, d / 2, 0) @ R('X', 90), HOUSE, 0)
    for s in (-1, 1):
        vi_.box((w * 0.68, d + 0.3, 0.09), M @ T(s * w * 0.27, 0, h + w * 0.16) @ R('Y', s * 36), (CORR, RUSTP, GUN)[i % 3], 0)
    vi_.box((0.22, 0.22, 0.8), M @ T(w * 0.22, 0.2, h + w * 0.40), HEAP, 0)
    VIL.append(M @ T(-w * 0.15, -d / 2 - 0.02, h * 0.50))
# the old man as he passes the window at night with his lantern, or seen from behind: a dark shape, no face. Pivot between his feet, 1.64 m tall.
of = piece('Old_Figure', T(-1.0, 5.2, GZ), uvs=0.16)
ov = lambda z, a, b, y=0.0: [Vector((a * math.cos(TAU * i / 12), y + b * math.sin(TAU * i / 12), z)) for i in range(12)]
of.loops([ov(0.42, 0.24, 0.19), ov(0.75, 0.225, 0.175), ov(1.02, 0.215, 0.165), ov(1.22, 0.235, 0.155, -0.02), ov(1.33, 0.205, 0.130, -0.03), ov(1.385, 0.12, 0.10, -0.04), ov(1.42, 0.085, 0.085, -0.05)], OLDCOAT, cap=OLDCOAT)
of.loops([ov(1.345, 0.118, 0.115, -0.045), ov(1.375, 0.132, 0.128, -0.05), ov(1.415, 0.120, 0.118, -0.055), ov(1.425, 0.08, 0.08, -0.055)], RUSTC)       # scarf
of.lathe([(0.055, 0.0), (0.088, 0.05), (0.095, 0.11), (0.085, 0.17)], T(0, -0.065, 1.38), OLDCOAT, 10)
of.lathe([(0.205, 0.008), (0.215, 0.0), (0.15, 0.022), (0.105, 0.030), (0.098, 0.095), (0.070, 0.118), (0.001, 0.112)], T(0, -0.065, 1.522) @ R('X', 7), OAT, 14)            # straw hat
of.lathe([(0.095, 0.028), (0.15, 0.018), (0.215, 0.0)], T(0, -0.065, 1.520) @ R('X', 7), OAT, 14, inward=True)
of.tube([(-0.20, -0.02, 1.27), (-0.285, -0.10, 1.09), (-0.262, -0.28, 1.21), (-0.250, -0.355, 1.28)], 0.056, OLDCOAT, 7, 0.06, 2)
of.tube([(0.20, -0.02, 1.27), (0.27, 0.01, 1.05), (0.265, -0.05, 0.84)], 0.055, OLDCOAT, 7, 0.06, 2)
of.lathe([(0.001, -0.05), (0.040, -0.03), (0.044, 0.01), (0.028, 0.04), (0.001, 0.05)], T(-0.248, -0.390, 1.310), GLOVE, 8)
of.lathe([(0.001, -0.06), (0.036, -0.03), (0.040, 0.02), (0.001, 0.05)], T(0.263, -0.055, 0.79), GLOVE, 8)
for s in (-1, 1):
    of.cyl((s * 0.10, 0, 0.07), (s * 0.095, 0, 0.50), 0.075, BOOT, 8, ch=0)
    of.box((0.12, 0.27, 0.09), T(s * 0.10, -0.045, 0.045), BOOT, 0.015)
# the cable from the ship, through the window frame, down to Bolt's chest (M1-3)
sc_ = piece('Ship_Cable', T(), uvs=0.3)
sc_.tube(smooth_path([Vector((SHX + 1.2, SHY - 1.4, 1.6)), Vector((-3.0, 20, 0.7)), Vector((-1.0, 11, 0.45)), Vector((0.55, 5.0, 0.75)), Vector((0.80, 3.05, 1.045))], 0.9), 0.02, RUBBER, 5, 0, 1, caps=False)
sc_.tube(smooth_path([Vector((0.80, 3.03, 1.05)), Vector((0.80, 2.80, 1.045)), Vector((0.83, 2.68, 0.85)), Vector((0.92, 2.60, 0.25)), Vector((1.10, 2.35, 0.022)), Vector((1.45, 1.55, 0.022)), Vector((1.72, 0.85, 0.022)), Vector((1.86, 0.45, 0.30)), Vector((1.93, 0.20, 0.78)), Vector((1.95, 0.06, 1.02))], 0.08), 0.012, ORANGE, 6, 0, 1)
sc_.cyl((1.955, 0.05, 1.03), (2.02, 0.0, 1.065), 0.024, STEEL, 9)

# ------------------------------------------------------------------ people: hands with sleeves, and Yui from behind. Points in glTF space.
# A right hand: wrist at the origin, fingers along +Z, back of the hand up (+Y), thumb towards +X. scale.x = -1 makes the left one.
FING = {'Thumb': [(0.018, -0.006, 0.014), (0.040, -0.011, 0.043), (0.052, -0.013, 0.068), (0.060, -0.014, 0.090)],
        'Index': [(0.0265, 0.001, 0.079), (0.0300, 0.001, 0.116), (0.0322, 0.000, 0.139), (0.0340, -0.001, 0.157)],
        'Middle': [(0.0088, 0.003, 0.083), (0.0097, 0.003, 0.124), (0.0102, 0.002, 0.150), (0.0106, 0.001, 0.169)],
        'Ring': [(-0.0092, 0.002, 0.078), (-0.0118, 0.002, 0.115), (-0.0134, 0.001, 0.139), (-0.0146, 0.000, 0.157)],
        'Little': [(-0.0262, -0.002, 0.069), (-0.0316, -0.002, 0.097), (-0.0348, -0.003, 0.114), (-0.0374, -0.004, 0.129)]}
FR = {'Thumb': (0.0140, 0.0112, 0.0102, 0.0086), 'Index': (0.0100, 0.0086, 0.0079, 0.0070), 'Middle': (0.0102, 0.0088, 0.0081, 0.0072), 'Ring': (0.0099, 0.0084, 0.0077, 0.0069), 'Little': (0.0092, 0.0073, 0.0067, 0.0060)}
ELB, SHO = (0, 0, -0.225), (0, 0, -0.480)
FINGO = {f: [(x * 1.36 + (0.004 if f == 'Thumb' else 0), y, z) for x, y, z in p] for f, p in FING.items()}      # the old man's glove: a broad hand
FG = {'YuiH_': FING, 'OldH_': FINGO}


def arm_joints(pre):
    J = {pre + 'Shoulder': SHO, pre + 'Elbow': ELB, pre + 'Wrist': (0, 0, 0)}
    P = {pre + 'Elbow': pre + 'Shoulder', pre + 'Wrist': pre + 'Elbow'}
    for f, p in FG[pre].items():
        for i in range(3):
            J[f'{pre}{f}{i + 1}'] = p[i]
            P[f'{pre}{f}{i + 1}'] = f'{pre}{f}{i}' if i else pre + 'Wrist'
    return J, P


def arm_chains(pre):
    ch = [[(pre + 'Shoulder', ELB, 0.03), (pre + 'Elbow', (0, 0, 0), 0.03), (pre + 'Wrist', (0, 0, 0.055), 0.026)]]
    for f, p in FG[pre].items():
        ch.append([(pre + 'Wrist', p[0], 0.004)] + [(f'{pre}{f}{i + 1}', p[i + 1], FR[f][i]) for i in range(3)])
    return ch


def hand_mesh(name, kind, fat=1.0, target=2300, arm=True, pts=FING):
    bl = []
    for f, p in pts.items():
        for i in range(3):
            bl.append((p[i], p[i + 1], FR[f][i] * fat, FR[f][i + 1] * fat))
        if f != 'Thumb':
            a = Vector(p[0])
            bl.append(((a.x * 0.62, a.y - 0.004, 0.012), (a.x, a.y - 0.004, a.z - 0.004), 0.0135 * fat, 0.0120 * fat))
    bl += [((0.010, -0.007, 0.016), (0.026, -0.010, 0.042), 0.0165 * fat, 0.0130 * fat), ((-0.017, -0.008, 0.016), (-0.022, -0.007, 0.050), 0.0140 * fat, 0.0115 * fat),
           ((0, -0.004, 0.030), (0, -0.003, 0.066), 0.016 * fat, 0.013 * fat, (1.55, 0.72, 1))]
    if arm:
        bl += [((0, -0.002, -0.020), (0, -0.003, 0.022), 0.0200, 0.0190, (1.22, 0.86, 1)), ((0, -0.002, -0.150), (0, -0.002, -0.015), 0.0300, 0.0205, (1.12, 0.92, 1))]
    else:
        bl += [((0, -0.002, -0.012), (0, -0.003, 0.022), 0.0235, 0.0220, (1.22, 0.9, 1)), ((0, 0, -0.060), (0, -0.001, -0.014), 0.036, 0.026, (1.10, 0.94, 1))]
    return melt(name, bl, kind, 0.0019, target, 7, 1.9)


def sleeve(name, prof, kinds, seed, seg=18, patch=None):
    """Rings along -Z: prof = [(z, radius, sideways squeeze)], from the opening towards the shoulder; small random folds."""
    b, r = Set(name, seed), random.Random(seed)
    b.uvs = 1.0
    ph = [r.uniform(0, 6) for _ in range(6)]
    rings = []
    for z, rd, wob in prof:
        g = []
        for i in range(seg):
            a = TAU * i / seg
            k = 1 + 0.6 * wob * (0.6 * math.sin(3 * a + ph[0] + z * 31) + 0.5 * math.sin(2 * a + ph[1] - z * 47) + 0.35 * math.sin(5 * a + ph[2] + z * 70))
            g.append(Vector((rd * k * 1.06 * math.cos(a), -z - 0.004 * wob * 10 * math.sin(2 * a + ph[3]), rd * k * 0.96 * math.sin(a) - 0.002)))
        rings.append(g)
    b.loops(rings, kinds, flip=True)
    if patch:                                      # a mend, sewn on: rings j0..j1, points i0..i1 (i counts from +X over the back of the arm)
        j0, j1, i0, i1, k = patch
        n, q = i1 - i0 + 1, []
        for j in range(j0, j1 + 1):
            c = sum(rings[j], Vector()) / seg
            q += [rings[j][i] + (rings[j][i] - c).normalized() * 0.0028 for i in range(i0, i1 + 1)]
        w_, h_ = (q[n - 1] - q[0]).length * 1.1, (q[-1] - q[n - 1]).length
        F = []
        for j in range(j1 - j0):
            for i in range(n - 1):
                ids = [j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1]
                F.append((ids, [(w_ * (a % n) / (n - 1), h_ * (a // n) / (j1 - j0)) for a in ids], 'p', k, 0.5, (99, 99, 0)))
        b._add(q, F, T())
    if 'maps' not in A:
        no_stitches(b)
    return b.obj()


people = {}                                       # name: object. Skinned meshes, built at their rest pose
people['Yui_Hand'] = hand_mesh('Yui_Hand', SKIN)
z0 = -0.060                                       # many turns: a grown-up's sleeve on a girl of 13
prA = [(z0 - 0.020, 0.030, 0.02), (z0 - 0.002, 0.036, 0.03), (z0 + 0.004, 0.045, 0.04), (z0 - 0.006, 0.054, 0.05), (z0 - 0.024, 0.056, 0.05), (z0 - 0.034, 0.051, 0.05), (z0 - 0.035, 0.057, 0.05), (z0 - 0.052, 0.061, 0.06),
       (z0 - 0.066, 0.056, 0.05), (z0 - 0.067, 0.061, 0.06), (z0 - 0.084, 0.064, 0.06), (z0 - 0.098, 0.057, 0.05), (z0 - 0.102, 0.052, 0.07), (z0 - 0.130, 0.056, 0.10), (z0 - 0.165, 0.058, 0.12), (z0 - 0.200, 0.064, 0.09), (z0 - 0.260, 0.064, 0.10), (z0 - 0.330, 0.072, 0.09), (z0 - 0.430, 0.084, 0.07), (z0 - 0.560, 0.088, 0.09), (z0 - 0.690, 0.091, 0.07), (z0 - 0.800, 0.094, 0.05)]      # past the shoulder joint, so that no picture shows its end
people['Yui_Sleeve_13'] = sleeve('Yui_Sleeve_13', prA, [DARK, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB] + [NAVY] * 9, 3)
z0 = -0.022                                       # one turn: she has grown into it
prB = [(z0 - 0.020, 0.026, 0.02), (z0 - 0.002, 0.031, 0.03), (z0 + 0.003, 0.038, 0.03), (z0 - 0.008, 0.044, 0.04), (z0 - 0.034, 0.047, 0.05), (z0 - 0.050, 0.044, 0.04), (z0 - 0.053, 0.040, 0.05), (z0 - 0.090, 0.045, 0.09), (z0 - 0.130, 0.048, 0.11), (z0 - 0.175, 0.053, 0.12), (z0 - 0.215, 0.058, 0.09), (z0 - 0.290, 0.060, 0.10), (z0 - 0.370, 0.069, 0.08), (z0 - 0.460, 0.080, 0.07), (z0 - 0.590, 0.085, 0.08), (z0 - 0.720, 0.089, 0.06), (z0 - 0.830, 0.092, 0.05)]
people['Yui_Sleeve_15'] = sleeve('Yui_Sleeve_15', prB, [DARK, NAVYB, NAVYB, NAVYB, NAVYB, NAVYB] + [NAVY] * 10, 5)
people['Old_Glove'] = hand_mesh('Old_Glove', GLOVE, 1.60, 1900, arm=False, pts=FINGO)
z0 = -0.050
prO = [(z0 + 0.036, 0.034, 0.02), (z0 + 0.040, 0.042, 0.03), (z0 + 0.010, 0.049, 0.03), (z0 - 0.034, 0.061, 0.03), (z0 - 0.037, 0.0655, 0.03), (z0 - 0.050, 0.0675, 0.03), (z0 - 0.053, 0.0635, 0.03), (z0 - 0.036, 0.052, 0.04),       # gauntlet with a hemmed edge, then the sleeve
       (z0 - 0.062, 0.051, 0.06), (z0 - 0.100, 0.055, 0.09), (z0 - 0.150, 0.057, 0.11), (z0 - 0.200, 0.063, 0.09), (z0 - 0.280, 0.066, 0.10), (z0 - 0.360, 0.076, 0.08), (z0 - 0.450, 0.084, 0.07), (z0 - 0.580, 0.089, 0.08), (z0 - 0.710, 0.093, 0.06), (z0 - 0.820, 0.096, 0.05)]
people['Old_Sleeve'] = sleeve('Old_Sleeve', prO, [GLOVE, GLOVE, GLOVE, GLOVEH, GLOVEH, GLOVEH, DARK] + [OLDCOAT] * 10, 8, patch=(8, 11, 3, 7, MUSTARD))

# ---- Yui seen from behind, 1.46 m tall, standing, arms down. Her face is never shown: there is none.
BJ = {'Yui_Hips': (0, 0.80, 0), 'Yui_Spine': (0, 0.96, 0), 'Yui_Head': (0, 1.215, -0.005),
      'Yui_ArmR': (-0.150, 1.145, 0), 'Yui_ForearmR': (-0.212, 0.930, -0.008), 'Yui_HandR': (-0.236, 0.735, 0.018),
      'Yui_ArmL': (0.150, 1.145, 0), 'Yui_ForearmL': (0.212, 0.930, -0.008), 'Yui_HandL': (0.236, 0.735, 0.018),
      'Yui_ThighR': (-0.078, 0.775, 0), 'Yui_ShinR': (-0.080, 0.440, 0.004), 'Yui_FootR': (-0.082, 0.095, -0.006),
      'Yui_ThighL': (0.078, 0.775, 0), 'Yui_ShinL': (0.080, 0.440, 0.004), 'Yui_FootL': (0.082, 0.095, -0.006)}
BP = {'Yui_Spine': 'Yui_Hips', 'Yui_Head': 'Yui_Spine', 'Yui_ThighR': 'Yui_Hips', 'Yui_ThighL': 'Yui_Hips', 'Yui_ArmR': 'Yui_Spine', 'Yui_ArmL': 'Yui_Spine',
      'Yui_ForearmR': 'Yui_ArmR', 'Yui_ForearmL': 'Yui_ArmL', 'Yui_HandR': 'Yui_ForearmR', 'Yui_HandL': 'Yui_ForearmL', 'Yui_ShinR': 'Yui_ThighR', 'Yui_ShinL': 'Yui_ThighL', 'Yui_FootR': 'Yui_ShinR', 'Yui_FootL': 'Yui_ShinL'}
# the coat is lofted, not melted: a grown-up's work coat, tied at the waist with a cord, with a clean wide hem and a stand-up collar
ct = Set('Yui_Coat', 6)
ct.uvs = 0.62
cz = lambda y, z: Vector((y[0], -z, y[1]))
SEG = 26


def ring_(y, a, b, f, dz=0.0):
    """Oval ring at height y: half width a, half depth b, folds f; the folds hang from the cord."""
    g = []
    for i in range(SEG):
        t = TAU * i / SEG
        k = 1 + f * (0.55 * math.sin(7 * t + 0.6) + 0.45 * math.sin(4 * t + 2.0 + y * 2) + 0.3 * math.sin(11 * t + 1.1))
        q = 1 - 0.10 * abs(math.sin(2 * t)) ** 2 * 0      # plain oval
        g.append(Vector((a * k * q * math.cos(t), -(b * k * q * math.sin(t) + dz), y + 0.10 * f * math.sin(3 * t + 1))))
    return g


ct.loops([ring_(0.500, 0.185, 0.138, 0.05), ring_(0.424, 0.212, 0.164, 0.10), ring_(0.420, 0.220, 0.171, 0.11), ring_(0.432, 0.221, 0.172, 0.11), ring_(0.51, 0.214, 0.165, 0.11), ring_(0.59, 0.206, 0.157, 0.10), ring_(0.66, 0.197, 0.149, 0.09), ring_(0.73, 0.186, 0.139, 0.08), ring_(0.80, 0.172, 0.126, 0.065), ring_(0.85, 0.161, 0.114, 0.055), ring_(0.895, 0.151, 0.104, 0.05),
          ring_(0.925, 0.139, 0.094, 0.025), ring_(0.955, 0.150, 0.104, 0.05), ring_(1.02, 0.160, 0.110, 0.035), ring_(1.09, 0.163, 0.106, 0.015), ring_(1.135, 0.150, 0.094, 0), ring_(1.170, 0.112, 0.074, 0), ring_(1.187, 0.078, 0.062, 0),
          ring_(1.196, 0.082, 0.070, 0.01, -0.004), ring_(1.232, 0.092, 0.080, 0.02, -0.008), ring_(1.238, 0.088, 0.076, 0.02, -0.008), ring_(1.205, 0.066, 0.056, 0, -0.004)],
         [DARK, NAVYB] + [NAVY] * 15 + [NAVYB, NAVYB, NAVYB, NAVYB], flip=True)
ct.uvs = 0.9
ct.tube([Vector((p.x * 1.03, p.y * 1.03, 0.925 + 0.006 * math.sin(i))) for i, p in enumerate(ring_(0.925, 0.143, 0.098, 0.02) + ring_(0.925, 0.143, 0.098, 0.02)[:1])], 0.0075, OAT, 5, 0, 1, caps=False)
for s, q in ((-1, 0.0), (1, 0.03)):                # its ends hang down at the back, a little to one side
    ct.tube([(0.035, 0.112, 0.925), (0.045 + 0.02 * s, 0.128, 0.88), (0.045 + 0.026 * s, 0.140, 0.79 + q)], 0.0062, OAT, 5, 0.02, 1)
ct.box((0.105, 0.010, 0.115), T(0.085, 0.118, 0.775) @ R('Z', 180 - 26) @ R('X', 10), NAVYB, 0.003)             # a patch that was once a pocket
for s in (-1, 1):
    S_, E_, H_ = Vector((s * 0.118, 0.0, 1.122)), Vector((s * 0.208, 0.008, 0.930)), Vector((s * 0.236, -0.018, 0.735))
    M_ = E_.lerp(H_, 0.80)
    pth = [(S_, 0.050, 0), (S_.lerp(E_, 0.16), 0.064, 0), (S_.lerp(E_, 0.45), 0.062, 0.05), (S_.lerp(E_, 0.85), 0.055, 0.08), (E_.lerp(M_, 0.10), 0.057, 0.10), (E_.lerp(M_, 0.36), 0.053, 0.08),
           (E_.lerp(M_, 0.40), 0.061, 0.04), (E_.lerp(M_, 0.55), 0.065, 0.05), (E_.lerp(M_, 0.68), 0.060, 0.04), (E_.lerp(M_, 0.70), 0.064, 0.04), (E_.lerp(M_, 0.86), 0.066, 0.05), (E_.lerp(M_, 0.99), 0.060, 0.03), (E_.lerp(M_, 1.0), 0.050, 0.02), (E_.lerp(M_, 0.80), 0.042, 0)]
    rg = []
    for i, (c, r, f) in enumerate(pth):
        d = ((E_ - S_) if i < 3 else (M_ - S_) if i < 5 else (M_ - E_)).normalized()
        u = d.cross(Vector((0, 1, 0))).normalized()
        v = u.cross(d)
        rg.append([c + (u * math.cos(TAU * j / 14) + v * math.sin(TAU * j / 14) * 0.94) * r * (1 + f * math.sin(3 * TAU * j / 14 + i * 1.9)) for j in range(14)])
    ct.uvs = 0.62
    n0 = len(ct.f)
    ct.loops(rg, [NAVY] * 5 + [NAVYB] * 7 + [DARK], flip=True)
    if 'maps' not in A:
        no_stitches(ct, n0)
skin, legs = [((0, 1.16, 0), (0, 1.25, 0.004), 0.043, 0.043), ((0, 1.335, 0.014), (0, 1.322, 0.018), 0.090, 0.084, (0.92, 1.08, 1.0))], []
for s in (-1, 1):
    S_, E_, H_ = (s * 0.142, 1.130, 0), (s * 0.212, 0.930, -0.008), (s * 0.236, 0.735, 0.018)
    m = tuple(Vector(E_).lerp(Vector(H_), 0.72))
    skin += [(m, H_, 0.024, 0.020), (H_, (s * 0.241, 0.690, 0.024), 0.031, 0.029, (0.62, 1, 1)), ((s * 0.236, 0.715, 0.034), (s * 0.226, 0.672, 0.054), 0.012, 0.0095)] + [((s * 0.241, 0.690, 0.004 + 0.0135 * q), (s * (0.243 - 0.004 * abs(q - 1.5)), 0.634 + 0.006 * abs(q - 1.6), 0.008 + 0.0125 * q), 0.0098, 0.0080) for q in range(4)]
    legs += [((s * 0.078, 0.74, 0), (s * 0.080, 0.44, 0.004), 0.078, 0.070), ((s * 0.080, 0.44, 0.004), (s * 0.082, 0.22, -0.004), 0.069, 0.066), ((s * 0.082, 0.188, -0.004), (s * 0.082, 0.160, -0.004), 0.073, 0.073, (1, 0.45, 1))]      # work trousers with a rolled cuff
    legs += [((s * 0.082, 0.235, -0.004), (s * 0.082, 0.07, -0.006), 0.052, 0.050), ((s * 0.082, 0.045, -0.030), (s * 0.088, 0.040, 0.090), 0.046, 0.043, (1.0, 0.85, 1))]
hair = [((0, 1.352, -0.004), (0, 1.345, -0.006), 0.113, 0.113, (0.98, 1.0, 1.02))]
hr_ = random.Random(21)
for i in range(15):                               # a bob that ends at the collar in pointed locks, open to the front
    a = math.radians(-128 + 256 * i / 14)
    x, z = 0.098 * math.sin(a), -0.098 * math.cos(a)
    L = 0.115 + 0.022 * hr_.random() - 0.02 * abs(i - 7) / 7
    hair.append(((x * 0.86, 1.365, z * 0.86 - 0.002), (x * (1.04 + 0.05 * hr_.random()), 1.355 - L, z * 1.03 - 0.004), 0.036, 0.0115))
for i in range(5):                                # fringe seen past the cheek
    x = -0.072 + 0.036 * i
    hair.append(((x * 0.7, 1.425, 0.066), (x, 1.352 + 0.006 * (i % 2), 0.099), 0.028, 0.010))
people['Yui_Coat'] = ct.obj()
people['Yui_Hair'] = melt('Yui_Hair', hair, HAIR, 0.0052, 1500, 3, 0.80)
people['Yui_Skin'] = melt('Yui_Skin', skin, SKIN, 0.0048, 900, 3, 0.55)
people['Yui_Legs'] = melt('Yui_Legs', legs, lambda c, n: BOOT if c.z < 0.124 else TROUSER, 0.0080, 1100, 3, 0.50)
tie = Set('Yui_Tie', 4)                            # a strip of orange cloth round her hair, knotted at the side
tie.uvs = 1.2
tp = [Vector((0.1165 * math.sin(a), 0.1185 * math.cos(a) + 0.004, 1.388 - 0.030 * math.cos(a) * -1 - 0.016)) for a in [math.radians(-115 + 230 * i / 18) for i in range(19)]]
tie.belt(tp, (0, -0.35, 1), 0.030, 0.006, RUSTC)
tie.belt([(0.088, 0.085, 1.392), (0.106, 0.104, 1.372), (0.112, 0.112, 1.318)], (0.3, -0.5, 0.8), 0.024, 0.004, RUSTC)
tie.belt([(0.084, 0.090, 1.392), (0.088, 0.114, 1.376), (0.086, 0.126, 1.332)], (0.3, -0.5, 0.8), 0.022, 0.004, RUSTC)
people['Yui_Tie'] = tie.obj()
BODY = ['Yui_Coat', 'Yui_Hair', 'Yui_Skin', 'Yui_Legs', 'Yui_Tie']
BC = [[('Yui_Hips', BJ['Yui_Spine'], 0.10), ('Yui_Spine', (0, 1.19, 0), 0.10), ('Yui_Head', (0, 1.45, 0), 0.10)], [('Yui_Hips', (0, 0.60, 0), 0.095)]]
for s in 'RL':
    x = 1 if s == 'L' else -1
    BC.append([('Yui_Spine', BJ['Yui_Arm' + s], 0.03), ('Yui_Arm' + s, BJ['Yui_Forearm' + s], 0.055), ('Yui_Forearm' + s, BJ['Yui_Hand' + s], 0.05), ('Yui_Hand' + s, (x * 0.240, 0.66, 0.028), 0.03)])
    BC.append([('Yui_Thigh' + s, BJ['Yui_Shin' + s], 0.075), ('Yui_Shin' + s, BJ['Yui_Foot' + s], 0.06), ('Yui_Foot' + s, (x * 0.088, 0.04, 0.09), 0.05)])

# ------------------------------------------------------------------ things that glow, and glass. No atlas; every one has its own material.
glow = {}                                          # name: (builder, pivot, parent, colour, strength)


def light(name, M, parent=None, col=(1, 0.62, 0.26), k=2.5):
    b = Set(name, 9)
    glow[name] = (b, M, parent, col, k)
    return b


ball = lambda r, n=7: [(max(0.0004, r * math.sin(math.pi * i / n)), -r * math.cos(math.pi * i / n)) for i in range(n + 1)]
light('Lamp_Ceiling_Glow', T(*LAMPC) @ T(0, 0, -0.035)).lathe(ball(0.042), T(), LED, 12)
light('Desk_Lamp_Glow', HDM @ T(0, 0, 0.055), 'Desk_Lamp_Head').lathe(ball(0.030), T(), LED, 10)
light('Lantern_Glow', T(0, 0, 0.178), 'Lantern', (1, 0.55, 0.18), 3).lathe([(0.004, -0.050), (0.020, -0.045), (0.024, -0.01), (0.018, 0.025), (0.004, 0.045)], T(), LED, 10)
light('Radio_Lamp', T(RLAMP[0], RLAMP[1] - 0.003, RLAMP[2]), 'Radio', (1, 0.40, 0.10), 4).disc(T(), [(0.025, 0.0), (0.021, 0.008), (0.010, 0.013)], LED, 14, cap1=True)
dial = light('Radio_Dial', T(0.090, -0.1135, 0.195), 'Radio', (1, 0.70, 0.34), 0.9)
dial.quad(0.140, 0.050, T(), LED)
light('Stove_Glow', SD @ T(-0.015, -0.2685, 0.46), None, (1, 0.28, 0.04), 2.5).quad(0.10, 0.10, T(), LED)
light('Core_Live_Glow', T(), 'Core_Live', (1, 0.45, 0.10), 3).disc(T(), [(0.050, -0.072), (0.050, -0.028)], LED, 16)
glow['Core_Live_Glow'][0].disc(T(), [(0.044, 0.010), (0.034, 0.013)], LED, 16, cap1=True)
for i in range(4):                                 # お か え り: one after another
    light('Ship_Window_%d_Glow' % (i + 1), SW[i] @ T(0, 0.004, 0), 'Ship_Window_%d' % (i + 1), (1, 0.62, 0.26), 2.5).loops([[Vector((x, 0, z)) for x, z in rrect(0.232, 0.322, 0.030, 3)], [Vector((x, 0.0, z)) for x, z in rrect(0.18, 0.27, 0.02, 3)]], LED, cap=LED)
cb_ = light('Chest_Bars', T(CW / 2 + 0.004, -0.0398, 0.0), 'Chest_Lid', (0.16, 0.95, 1.30), 1.2)     # his charge, as on his own front plate: lit while the lid is shut
for x in (-0.087, -0.029, 0.029, 0.087):
    cb_.quad(0.036, 0.066, T(x, 0, 0), LED)
light('Out_Ship_Window', T(SHX, SHY, GZ) @ polM(-15, rad(8.44) + 0.04, 4.24), None, (1, 0.62, 0.26), 4).quad(0.24, 0.32, T(), LED)
sl = light('Day_Slits', T(), None, (1, 0.90, 0.72), 3)       # daylight between the boards of the west wall
for M, w_, h_ in SLITS:
    sl.quad(w_, h_, M @ T(0, -0.022, 0), LED)
gl = Set('Window_Glass', 9)
for x0, x1, z0, z1 in GLASS_P:
    gl.quad(x1 - x0, z1 - z0, T((x0 + x1) / 2, HY - 0.018, (z0 + z1) / 2), LED)

# ------------------------------------------------------------------ meshes, hidden faces, atlas
hair_at, hand_at = (0, -24, 0), (0, -20, 0)        # where these two are baked: their shader needs to know
nails = f'    point q = p - point{hand_at};\n'
for f, p in FING.items():
    a, b = [Vector((v[0], -v[2], v[1])) for v in (p[2], p[3])]
    d = (b - a).normalized()
    up = Vector((0.55, 0, 0.83)) if f == 'Thumb' else Vector((0, 0, 1))
    up = (up - d * up.dot(d)).normalized()
    x = up.cross(d)
    c, k = b + up * FR[f][3] * 0.75 - d * 0.0005, 1.25 if f == 'Thumb' else 0.78 if f == 'Little' else 1.0
    vec = lambda v: 'vector(%.5f, %.5f, %.5f)' % tuple(v)
    nails += f'''    {{ vector r = q - point({c.x:.5f}, {c.y:.5f}, {c.z:.5f}); float e = pow(pow(fabs(dot(r, {vec(d)})) / {0.0066 * k:.5f}, 2.6) + pow(fabs(dot(r, {vec(x)})) / {0.0052 * k:.5f}, 2.6), 0.385); float on = (1 - ss(0.88, 1.0, e)) * (dot(r, {vec(up)}) > -0.0035);
      base = mix(base, base * color(0.80, 0.62, 0.55), (1 - ss(1.0, 1.35, e)) * (dot(r, {vec(up)}) > -0.0035)); base = mix(base, color(0.70, 0.42, 0.31), on); rough = mix(rough, 0.35, on); ht += 0.0006 * on;
      base = mix(base, base * color(1.02, 0.80, 0.74), 1 - ss(0.004, 0.016, distance(q, point({b.x:.5f}, {b.y:.5f}, {b.z:.5f})))); }}\n'''
    for v in p[:3]:
        nails += f'    {{ vector r = q - point({v[0]:.5f}, {-v[2]:.5f}, {v[1]:.5f}); float e = length(r); if (r[2] > 0.002) {{ base = mix(base, base * color(0.96, 0.78, 0.71), 0.8 * (1 - ss(0.005, 0.013, e))); ht += 0.0005 * (1 - ss(0.003, 0.011, e)) * sin(r[1] * 2600); }} }}\n'
nails += '    base = mix(base, base * color(0.50, 0.44, 0.40), 0.32 * ss(0.10, 0.40, fbm(p * 46, 4)) * ss(0.02, 0.10, -q[1]));   // traces of oil on the fingers\n'
paint_shader({'HAIR': hair_at[:2], 'SKIN': nails})

pairs = [B.objs()]
static, copies = pairs[0]
obs = {n: b.obj() for n, (b, _, _) in moving.items()}
print('PART static', tris(static), '+ copies', tris(copies), flush=True)
for n, o in {**obs, **people}.items():
    print('PART', n, tris(o), 'tris', flush=True)
if 'nocull' not in A:
    sky = lambda o: {p.index for p in o.data.polygons if p.center.y > 2.9 and p.center.z > 2.55}      # the strip under the eaves: seen through slits that the sample points miss
    bpy.context.view_layer.update()
    views = [(x, y, z) for x in (-2.2, -0.9, 0.4, 1.6, 3.35) for y in (-2.2, -0.9, 0.5, 1.7, 2.45) for z in (0.25, 0.9, 1.55, 2.3)]
    views += [(3.6, -2.6, 2.6), (3.7, -0.9, 1.4), (3.4, 0.6, 1.9), (1.9, 0, 0.3), (-2.4, 1.0, 0.95)]
    views = [v for v in views if not (2.0 < v[0] < 3.2 and abs(v[1]) < 1.4 and v[2] < 0.7)]
    fid = lambda o: LG.np.array([d.value for d in o.data.attributes['fid'].data])
    both = [static, copies]
    drop_faces(copies, hidden(copies, both, views) - sky(copies))
    used = set(int(i) for i in fid(copies))                            # samples of parts that are still seen somewhere
    big = {p.index for p in static.data.polygons if p.area > 1.9}       # the dark behind the boards shows through gaps that no sample point meets
    dead, f = hidden(static, both, views) - sky(static), fid(static)
    drop_faces(static, {p.index for p in static.data.polygons if (int(f[p.index]) not in used if p.center.x > 100 else p.index in dead and p.index not in big)})
inkwell = Set('Ink', 1)                            # all lettering takes the middle texel of this one patch: letters are far too thin for texels of their own
inkwell.quad(0.09, 0.09, T(300, 0, 20), INK)
inkwell = inkwell.obj()
allobs = [static] + list(obs.values()) + list(people.values()) + [inkwell]
if 'geo' in A:                                     # which part takes how much of the atlas
    for o in allobs:
        me = o.data
        uv = np.empty(len(me.loops) * 2, 'f')
        me.uv_layers['UVMap'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        ar, big = 0.0, (0, 0)
        isl = {}
        for p in me.polygons:
            q0_ = uv[p.loop_start:p.loop_start + p.loop_total].astype('d')
            q = q0_ - q0_[0]
            ar += abs(sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q)))) / 2
            e = isl.setdefault((int(q0_[0][0] // 40), int(q0_[0][1] // 40)), [9e9, -9e9, 9e9, -9e9])
            e[0], e[1], e[2], e[3] = min(e[0], q0_[:, 0].min()), max(e[1], q0_[:, 0].max()), min(e[2], q0_[:, 1].min()), max(e[3], q0_[:, 1].max())
        w = max(max(e[1] - e[0], e[3] - e[2]) for e in isl.values())
        print('UVAREA %-22s %.3f m2, longest island %.2f m' % (o.name, ar, w))
ink0 = {o.name: LH.np.hypot(*(np.array(o.data.uv_layers['UVMap'].data[0].uv) - np.array(o.data.uv_layers['UVMap'].data[1].uv))) for o in allobs[:1]}
pack_tight(allobs, RES)
print('DENSITY %.0f px per metre for parts built with uvs = 1' % (RES * LH.np.hypot(*(np.array(static.data.uv_layers['UVMap'].data[0].uv) - np.array(static.data.uv_layers['UVMap'].data[1].uv))) / ink0[static.name]))
finish_copies(pairs)
q_ = np.empty(8, 'f')
inkwell.data.uv_layers['UVMap'].data.foreach_get('uv', q_)
q_, n_ = q_.reshape(-1, 2).mean(0), 0
for o in allobs[:-1] + ([copies] if copies else []):
    kd, uv = o.data.attributes['A'].data, o.data.uv_layers['UVMap'].data
    for p in o.data.polygons:
        if int(kd[p.index].vector[0]) == INK:
            n_ += 1
            for i in p.loop_indices:
                uv[i].uv = q_
print('INK', n_, 'faces share one texel', flush=True)
for o in people.values():
    mend_specks(o, RES, 16 if o.name == 'Yui_Hair' else 40)

# ------------------------------------------------------------------ bake
maps = {}
if 'maps' in A:
    maps = {k: os.path.join(A['maps'], f'workshop_{k}.png') for k in ('color', 'orm', 'normal')}
elif 'geo' not in A:
    mat = paint_material(None, None, bevel=0.005, ao=0.45, ao_small=0.045, deep=1)
    mat.node_tree.nodes['UBER'].inputs['Scale'].default_value = 1.4
    for i, o in enumerate(list(obs.values()) + list(people.values())):       # what comes and goes must not darken what stands behind it
        o.location = (90 + 4 * i, 0, 0)
    for n in ('Out_Ground', 'Out_Heaps', 'Out_Ship', 'Out_Village', 'Ship_Cable', 'Old_Figure'):
        obs[n].location = (0, 0, 60) if n != 'Out_Ship' else (0, 60, 60)
    people['Yui_Hand'].location, people['Yui_Hair'].location = hand_at, hair_at
    maps = bake(allobs, mat, 'workshop', RES, TMP, SPP)
    for o in allobs:
        o.location = (0, 0, 0)

drop_faces(static, {p.index for p in static.data.polygons if p.center.x > 100})      # the samples have done their work

# ------------------------------------------------------------------ the sign of the day room, the names of the houses
LATE_X, LATE_Y = 5, 800                           # an empty corner of the 2048 atlas (pixels from the left and from the top)
SIGN_PX = (192, 160)
INKS = {'blue': (0.12, 0.15, 0.27), 'brown': (0.29, 0.17, 0.10), 'red': (0.35, 0.12, 0.09), 'green': (0.12, 0.22, 0.17), 'black': None, 'wood': (0.40, 0.31, 0.23)}     # as stored (sRGB); None: the common ink
patch_px = lambda k: (LATE_X + 10 + 20 * list(INKS).index(k), LATE_Y + SIGN_PX[1] + 16)      # the middle of a 16 pixel patch


def late_writing():
    """-> (objects for Workshop_Static, objects for Mark_Baby): thin letters and the sign, with their texels."""
    out, inv = {}, POST.inverted()

    def texel(o, k):
        u = q_ if INKS[k] is None else ((patch_px(k)[0]) / 2048, 1 - patch_px(k)[1] / 2048)
        uv = o.data.uv_layers['UVMap'].data
        for i in range(len(uv)):
            uv[i].uv = u
        return o

    gone = set()                                   # the plain names; their lines take the ink of the house
    uv = static.data.uv_layers['UVMap'].data
    for p in static.data.polygons:
        c = inv @ p.center
        if int(static.data.attributes['A'].data[p.index].vector[0]) != INK or abs(c.y + PW / 2) > 0.004 or abs(c.x) > 0.12:
            continue
        for n, z in NAMES:
            if n in HOMES and abs(c.z - z) < 0.006 and INKS[HOMES[n][1]]:
                x, y = patch_px(HOMES[n][1])
                for i in p.loop_indices:
                    uv[i].uv = (x / 2048, 1 - y / 2048)
            elif n in HOMES and 0.006 < c.z - z < 0.09:
                gone.add(p.index)
    assert len(gone) > 100, len(gone)
    drop_faces(static, gone)
    for n, z in NAMES:
        if n in HOMES:
            h, k, seed, bold, tall, tilt = HOMES[n]
            b = Set('Late_' + n, seed)
            M = lambda x, dz: FACE @ T(x, -0.0012, z + 0.010 + dz) @ R('Y', tilt)
            b.write(h, M(-0.0530, 0.022) @ Matrix.Diagonal((1, 1, 1.50 * tall, 1)), 0.05, INK, seed=seed, bold=min(bold * 0.75, 0.012 if 'ザ' in h else 1), width=0.077)       # not past the chamfer: there they vanish against the wall
            b.write(n, M(0.0495, 0.032) @ Matrix.Diagonal((1, 1, 1.04 * tall, 1)), 0.058, INK, seed=20 + [m[0] for m in NAMES].index(n), bold=max(bold, 0.020), width=0.105)
            out[n] = texel(b.obj(), k)
    h, k, seed, bold, tall, tilt = HOMES['アカリ']  # three letters and three do not fit on one line: this house wrote its name above
    b = Set('Late_baby', seed)
    b.write(h, T(-0.028, -0.0012, 0.545 + 0.095) @ Matrix.Diagonal((1, 1, 1.12, 1)), 0.05, INK, seed=seed, bold=bold, width=0.108)
    baby = texel(b.obj(), k)

    w, h = SIGN_W / 2, SIGN_H / 2                  # an old board, one corner broken off
    P = [(-w + 0.027, -h), (w - 0.002, -h + 0.001), (w, h - 0.002), (-w + 0.002, h), (-w, -h + 0.030), (-w + 0.009, -h + 0.024), (-w + 0.013, -h + 0.012), (-w + 0.023, -h + 0.008)]
    b = Set('Late_board', 5)
    b.poly(P, SIGN_AT, PLANK)
    face = b.obj()
    uv = face.data.uv_layers['UVMap'].data
    for l in face.data.loops:
        v = SIGN_AT.inverted() @ face.data.vertices[l.vertex_index].co
        uv[l.index].uv = ((LATE_X + (v.x / SIGN_W + 0.5) * SIGN_PX[0]) / 2048, 1 - (LATE_Y + (0.5 - v.z / SIGN_H) * SIGN_PX[1]) / 2048)
    b = Set('Late_edge', 6)
    n = len(P)
    b._add([(x, y, z) for y in (0, 0.012) for x, z in P], [([i, i + n, (i + 1) % n + n, (i + 1) % n], [(0, 0)] * 4, i, PLANK, 0.5, (1, 1, 0)) for i in range(n)], SIGN_AT)
    return [*out.values(), face, texel(b.obj(), 'wood')], [baby]


KANA = {   # the strokes of the sign's letters; x to the right, y down, 0..1
    'こ': [[(0.18, 0.20), (0.50, 0.15), (0.82, 0.21)], [(0.15, 0.62), (0.20, 0.80), (0.50, 0.87), (0.88, 0.80)]],
    'ど': [[(0.28, 0.10), (0.34, 0.28), (0.42, 0.46)], [(0.78, 0.34), (0.42, 0.48), (0.18, 0.66), (0.20, 0.84), (0.48, 0.91), (0.82, 0.86)], [(0.72, 0.02), (0.80, 0.15)], [(0.92, -0.04), (1.00, 0.09)]],
    'も': [[(0.48, 0.03), (0.41, 0.38), (0.38, 0.72), (0.52, 0.93), (0.76, 0.90), (0.88, 0.74), (0.84, 0.58)], [(0.14, 0.29), (0.42, 0.31), (0.72, 0.26)], [(0.12, 0.55), (0.40, 0.57), (0.68, 0.52)]],
    'べ': [[(0.02, 0.66), (0.18, 0.48), (0.32, 0.33), (0.46, 0.40), (0.70, 0.62), (0.96, 0.82)], [(0.62, 0.18), (0.71, 0.32)], [(0.82, 0.10), (0.91, 0.24)]],
    'や': [[(0.06, 0.48), (0.38, 0.34), (0.70, 0.24), (0.92, 0.34), (0.86, 0.52), (0.62, 0.57)], [(0.50, 0.00), (0.61, 0.13)], [(0.22, 0.14), (0.35, 0.50), (0.52, 0.96)]]}


def late_paint(color, orm):
    """The texels of late_writing(): paints the sign and the inks, and wipes the plain names off the post. Returns the paths of the new maps."""
    W, H = SIGN_PX
    S = 3                                          # drawn three times as large
    r = np.random.default_rng(7)

    def noise(cx, cy, w=W * S, h=H * S):           # smooth noise 0..1 with cells of cx by cy pixels (of the map)
        g = r.random((int(h / S / cy) + 3, int(w / S / cx) + 3))
        x, y = np.arange(w) / S / cx, np.arange(h) / S / cy
        i, j = x.astype(int), y.astype(int)
        fx, fy = (lambda t: t * t * (3 - 2 * t))(x - i), (lambda t: t * t * (3 - 2 * t))(y - j)[:, None]
        g0, g1 = g[j][:, i] * (1 - fx) + g[j][:, i + 1] * fx, g[j + 1][:, i] * (1 - fx) + g[j + 1][:, i + 1] * fx
        return g0 * (1 - fy) + g1 * fy

    ss_ = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
    Y, X = np.mgrid[0:H * S, 0:W * S] / S + 0.5 / S
    grain = 0.6 * noise(26, 1.6) + 0.4 * noise(60, 4)
    img = np.array(INKS['wood'])[None, None] * (0.72 + 0.56 * grain)[..., None]
    lay = lambda c, a: img * (1 - a[..., None]) + np.array(c)[None, None] * a[..., None]
    edge = np.minimum(np.minimum(X, W - X), np.minimum(Y, H - Y))
    broken = np.hypot(X, H - Y) / 40               # about 1 at the broken corner
    worn = 0.45 * noise(9, 5) + 0.35 * noise(4, 2) + 0.20 * grain - 0.30 * (1 - ss_(0, 9, edge)) - 0.35 * (1 - ss_(0.7, 1.25, broken))
    coat = ss_(0.235, 0.275, worn)
    img = lay((0.80, 0.745, 0.615), coat * (0.90 + 0.10 * noise(20, 14)))
    img *= (0.93 + 0.10 * noise(34, 26))[..., None]
    band = ss_(3.6, 4.4, edge) * (1 - ss_(8.0, 8.8, edge)) * ss_(0.36, 0.46, worn)
    img = lay((0.36, 0.55, 0.60), 0.85 * band)      # a border that was sky blue
    thin = 0.55 * noise(5, 3.5) + 0.45 * noise(2.2, 1.8)      # where the brush colour has come off
    rub = 0.94 * ss_(0.20, 0.32, thin) * ss_(0.20, 0.27, worn)
    red, blue, green = (0.64, 0.22, 0.14), (0.17, 0.31, 0.45), (0.18, 0.36, 0.22)
    for i, c in enumerate((red, blue, green, blue, red)):      # painted with a round brush, a colour for each letter
        d = np.full(X.shape, 9e9)
        for line in KANA['こどもべや'[i]]:
            q = np.array(line, float) * (48, 55) + (17 + 54 * (i % 3), 18 + 67 * (i // 3))
            q = np.stack([np.interp(np.linspace(0, len(q) - 1, 40), range(len(q)), q[:, k]) for k in (0, 1)], 1)
            for _ in range(12):                    # rounds the bends
                q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
            w_ = 3.9 + 0.5 * np.sin(np.arange(40) / 7 + i)
            for (x, y), k in zip(q, w_):
                d = np.minimum(d, np.hypot(X - x, Y - y) - k)
        img = lay(c, (1 - ss_(-0.3, 0.5, d + 0.9 * (thin - 0.5))) * rub)
    dx, dy = X - 150, Y - 113                      # and a flower, to fill the line
    rr, an = np.hypot(dx, dy), np.arctan2(dy, dx)
    img = lay((0.80, 0.42, 0.10), (rr < 15 + 5.5 * np.cos(5 * an + 1.6)) * rub)
    img = lay((0.80, 0.745, 0.615), (rr < 6.6) * rub)
    for y in (15, H - 15):                         # two nails, and rust under them
        x = W - 14
        img = lay((0.36, 0.19, 0.10), 0.55 * (np.abs(X - x) < 2.6) * (Y > y) * (1 - ss_(3, 20, Y - y)))
        d = np.hypot(X - x, Y - y)
        img = lay((0.20, 0.17, 0.15), 1 - ss_(4.6, 5.6, d))
        img = lay((0.46, 0.42, 0.38), 1 - ss_(0.8, 2.4, np.hypot(X - x + 1.4, Y - y + 1.6)))
    img *= (0.80 + 0.20 * ss_(0, 5, edge))[..., None]
    img = np.clip(img.reshape(H, S, W, S, 3).mean((1, 3)), 0, 1)

    me = static.data                               # where the marked face of the post lies in the atlas
    uv, inv = me.uv_layers['UVMap'].data, POST.inverted()
    p = max((p for p in me.polygons if int(me.attributes['A'].data[p.index].vector[0]) == POSTW and abs((inv @ p.center).y + PW / 2) < 0.002), key=lambda p: p.area)
    C = np.array([[*(lambda v: (v.x, v.z, 1))(inv @ me.vertices[me.loops[i].vertex_index].co), *uv[i].uv] for i in p.loop_indices])
    to_uv = np.linalg.lstsq(C[:, :3], C[:, 3:], rcond=None)[0]
    assert abs(to_uv[0, 1]) < 1e-3 and abs(to_uv[1, 0]) < 1e-3, 'the post lies across in the atlas'
    paths = []
    for path, name in ((color, 'color_late.png'), (orm, 'orm_late.png')):
        im = bpy.data.images.load(path, check_existing=False)
        if path == orm:
            im.colorspace_settings.name = 'Non-Color'
        w, h = im.size
        assert (w, h) == (2048, 2048), 'the places above are given for an atlas of 2048 pixels'
        px = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)[::-1].copy()      # rows from the top
        x0, y0 = LATE_X, LATE_Y
        assert px[y0 - 4:y0 + H + 28, x0 - 4:x0 + W + 4, :3].max() == 0, 'the corner of the atlas is not empty any more: choose another'
        if path == color:
            px[y0:y0 + H, x0:x0 + W, :3] = img
        else:
            px[y0:y0 + H + 26, x0:x0 + W, :3] = (1, 0.80, 0)
        for pad in range(3):                       # the border repeats outwards
            px[y0 - 1 - pad, x0:x0 + W], px[y0 + H + pad, x0:x0 + W] = px[y0, x0:x0 + W], px[y0 + H - 1, x0:x0 + W]
            px[y0 - 3:y0 + H + 3, x0 - 1 - pad], px[y0 - 3:y0 + H + 3, x0 + W + pad] = px[y0 - 3:y0 + H + 3, x0], px[y0 - 3:y0 + H + 3, x0 + W - 1]
        if path == color:
            for k, c in INKS.items():
                if c:
                    x, y = patch_px(k)
                    px[y - 8:y + 8, x - 8:x + 8, :3] = c
        for n, z in NAMES:                         # the grain of the post runs upwards: carry it across the old letters
            if n in HOMES:
                (u0, v0), (u1, v1) = np.array([-0.064, z + 0.074, 1]) @ to_uv, np.array([0.080, z + 0.0075, 1]) @ to_uv
                a, b, c, d = int(u0 * w), int(u1 * w) + 1, int((1 - v0) * h), int((1 - v1) * h)
                a, b, c, d = min(a, b), max(a, b), min(c, d), max(c, d)
                px[c:d, a:b, :3] = px[c - 3:c, a:b, :3].mean(0)[None] * (1 + 0.05 * (np.random.default_rng(c).random((d - c, 1, 1)) - 0.5))
        im.pixels.foreach_set(px[::-1].ravel())
        im.filepath_raw, im.file_format = os.path.join(TMP, name), 'PNG'
        im.save()
        paths.append(im.filepath_raw)
    return paths


late_static, late_baby = late_writing()

# ------------------------------------------------------------------ the finished set
G = SetGlb()
MAT = {}
if maps:
    TUBES = [people[n] for n in ('Yui_Sleeve_13', 'Yui_Sleeve_15', 'Old_Sleeve', 'Yui_Coat')]
    maps['normal'] = soften_normals(maps['normal'], os.path.join(TMP, 'normal_soft.png'), TUBES)
    maps['color'] = plain_cloth(maps['color'], os.path.join(TMP, 'color_plain.png'), TUBES)
    maps['color'], maps['orm'] = late_paint(maps['color'], maps['orm'])
    q = int(A.get('q', 56))
    tex = {k: G.texture(squeeze((jpeg444 if k == 'color' else LH.jpeg)(maps[k], r, qq, TMP)), 'workshop_' + k, True) for k, r, qq in (('color', RES, q), ('orm', RES // 2, 46), ('normal', RES // 2, 64))}
    MAT['Workshop'] = G.material('Workshop', pbrMetallicRoughness={'baseColorTexture': {'index': tex['color']}, 'metallicRoughnessTexture': {'index': tex['orm']}, 'metallicFactor': 1, 'roughnessFactor': 1},
                                 occlusionTexture={'index': tex['orm']}, normalTexture={'index': tex['normal']})
else:
    MAT['Workshop'] = G.material('Workshop', pbrMetallicRoughness={'baseColorFactor': [0.5, 0.45, 0.4, 1], 'metallicFactor': 0, 'roughnessFactor': 0.8})
MAT['Glass'] = G.material('Glass', alphaMode='BLEND', pbrMetallicRoughness={'baseColorFactor': [0.75, 0.86, 0.9, 0.05], 'metallicFactor': 0, 'roughnessFactor': 0.10})
root = G.node('Workshop')
G.put('Workshop_Static', [static] + ([copies] if copies else []) + late_static, MAT['Workshop'], root)
nodes = {}
for n, (b, M, par) in moving.items():
    nodes[n] = G.frame(n, M, nodes[par] if par else root)
    G.put(n + '_Mesh', [obs[n]] + (late_baby if n == 'Mark_Baby' else []), MAT['Workshop'], nodes[n])
for n, (M, par) in ANCHOR.items():
    nodes[n] = G.frame(n, M, nodes[par])
for n, (b, M, par, col, k) in glow.items():
    nodes[n] = G.frame(n, M, nodes[par] if par else root)
    G.put(n + '_Mesh', [b.obj()], G.emissive(n, list(col), k), nodes[n])
nodes['Window_Glass'] = G.node('Window_Glass', root)
G.put('Window_Glass_Mesh', [gl.obj()], MAT['Glass'], nodes['Window_Glass'])

# hands: root at the shoulder's rest position 0.48 m behind the wrist; move the root, turn the joints
for rootname, pre, parts, at in (('Yui_Arm', 'YuiH_', ('Yui_Hand', 'Yui_Sleeve_13', 'Yui_Sleeve_15'), (1.4, 0.9, -1.4)), ('Old_Arm', 'OldH_', ('Old_Glove', 'Old_Sleeve'), (-1.6, 0.9, -1.0))):
    J, P = arm_joints(pre)
    e = G.node(rootname, root, translation=list(at))
    ids = G.skeleton(J, P, e)
    for n in parts:
        G.skinned(n, [people[n]], MAT['Workshop'], e, J, ids, lambda X, _, p=pre, j=J: bone_weights(X, arm_chains(p), j, 0.011), 2)
G.frame('Old_Figure_Lantern', T(-0.248, -0.390, 1.310 - 0.364), nodes['Old_Figure'])       # put the Lantern here while he carries it
e = G.node('Yui', root, translation=[0, 0, -1.9])
ids = G.skeleton(BJ, BP, e)


NJ = list(BJ)


def body_weights(X, tri):
    """Sleeves and hands follow the arms only, everything else follows trunk and legs only: a raised arm must not lift the hem."""
    lab, W = components(X, tri), np.zeros((len(X), len(BJ)))
    for k in np.unique(lab):
        m = lab == k
        side = abs(X[m, 0].mean()) > 0.12
        W[m] = bone_weights(X[m], [c for c in BC if any('Arm' in j[0] for j in c) == side], BJ, 0.07)
        y0, y1 = X[m, 1].min(), X[m, 1].max()
        if not side and y0 > 0.3 and y0 < 0.93 and y1 < 1.3:       # coat, cord, patch: below the waist the cloth goes over from the hips to both thighs in one smooth sheet
            P, w = X[m], np.zeros((m.sum(), len(BJ)))
            sm = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
            low, left = 1 - sm(0.66, 0.90, P[:, 1]), sm(-0.13, 0.13, P[:, 0])
            top = W[m] * (P[:, 1] > 0.90)[:, None]
            top[:, NJ.index('Yui_Hips')] += P[:, 1] <= 0.90
            w += top * (1 - low)[:, None]
            w[:, NJ.index('Yui_ThighL')] += low * left
            w[:, NJ.index('Yui_ThighR')] += low * (1 - left)
            W[m] = w
    return W


G.skinned('Yui_Body', [people[n] for n in BODY], MAT['Workshop'], e, BJ, ids, body_weights, 7)

# ---- the reflection: a small smiling face drawn in light on Bolt's black visor. Black is transparent: add it to the picture.
def face_picture(n=256):
    y, x = np.mgrid[0:n, 0:n].astype('f') / (n - 1) * 2 - 1
    y = -y
    sm = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    c = np.zeros((n, n, 3), 'f')
    grain = 1 + 0.07 * LG.fbm2(x * 9 + 20, y * 9 + 20, 3, 4)

    def lay(mask, col):
        nonlocal c
        m = np.clip(mask, 0, 1)[..., None]
        c = c * (1 - m) + np.array(col, 'f') * m
    ell = lambda cx, cy, a, b: np.hypot((x - cx) / a, (y - cy) / b)
    s = 0.035
    lay(1 - sm(1 - s, 1 + s, ell(0, 0.08, 0.60, 0.64)), (0.20, 0.10, 0.05))                       # hair behind
    for i in range(7):                                                                            # its ends, turned out a little
        a = -0.54 + 0.18 * i
        lay(1 - sm(0.8, 1.1, ell(a * 1.05, -0.40 - 0.05 * (i % 2), 0.12, 0.20)), (0.20, 0.10, 0.05))
    lay(1 - sm(0.9, 1.1, ell(0, -0.72, 0.17, 0.22)), (0.66, 0.36, 0.20))                          # neck
    lay(1 - sm(0.93, 1.05, ell(0, -1.08, 0.72, 0.40)), (0.10, 0.14, 0.26))                        # collar of the coat
    jaw = np.where(y < -0.05, 1 - 0.20 * ((y + 0.05) / 0.62) ** 2, 1)
    lay(1 - sm(0.96, 1.04, np.hypot(x / (0.455 * jaw), (y + 0.06) / 0.56)), (0.95, 0.62, 0.38))   # face
    for sx in (-1, 1):
        lay(0.45 * np.exp(-ell(sx * 0.27, -0.20, 0.13, 0.085) ** 2 * 1.4), (1.0, 0.36, 0.20))     # cheeks
        u = (x - sx * 0.195) / 0.108
        ye = -0.035 + 0.075 * (1 - u * u)                                                         # eyes shut with laughing: two arcs
        lay((1 - sm(0.018, 0.040, np.abs(y - ye))) * (np.abs(u) < 1.05) * (1 - sm(0.9, 1.05, np.abs(u))), (0.13, 0.055, 0.03))
        ub = (x - sx * 0.205) / 0.11
        lay(0.7 * (1 - sm(0.010, 0.030, np.abs(y - (0.175 + 0.035 * (1 - ub * ub))))) * (1 - sm(0.8, 1.0, np.abs(ub))), (0.30, 0.14, 0.07))
    um_ = x / 0.200
    top, bot = -0.265 - 0.030 * (1 - um_ * um_), -0.265 - 0.165 * np.sqrt(np.clip(1 - um_ * um_, 0, 1))
    lay(sm(-0.012, 0.012, top - y) * sm(-0.012, 0.012, y - bot) * (np.abs(um_) < 1), (0.50, 0.12, 0.07))      # open smile
    lay(0.9 * sm(-0.010, 0.010, top - y) * (1 - sm(0.030, 0.052, top - y)) * (np.abs(um_) < 0.86), (1.0, 0.90, 0.76))
    lay(0.35 * (1 - sm(0.012, 0.035, np.hypot(x - 0.012, (y + 0.165) * 1.3))), (0.80, 0.36, 0.20))            # nose
    fr = 0.300 + 0.045 * np.sin(x * 15 + 0.6) + 0.10 * np.abs(x)                                  # fringe
    lay(sm(-0.02, 0.02, y - fr) * (1 - sm(0.94, 1.02, ell(0, 0.08, 0.60, 0.64))), (0.26, 0.135, 0.065))
    band = np.abs(y - (0.505 - 0.28 * x * x))
    lay((1 - sm(0.036, 0.060, band)) * (1 - sm(0.94, 1.02, ell(0, 0.08, 0.60, 0.64))), (0.72, 0.27, 0.10))    # the strip of cloth
    lay(0.35 * np.exp(-ell(-0.22, 0.64, 0.20, 0.045) ** 2), (1.0, 0.75, 0.50))
    c *= grain[..., None]
    side = 0.72 + 0.42 * sm(-0.9, 0.6, x * 0.8 + y * 0.5)                                         # light from the window
    c *= side[..., None]
    c = np.stack([LG.blur(c[..., i], max(1, n // 128)) for i in range(3)], 2)
    c *= (1 - sm(0.70, 0.98, np.hypot(x * 0.97, y * 0.93)))[..., None]
    return np.clip(c, 0, 1)


img = face_picture(256)
MAT['Reflection'] = G.material('Reflection', alphaMode='BLEND', pbrMetallicRoughness={'baseColorTexture': {'index': G.texture(LG.jpeg_bytes(img, 86), 'reflection', True)}, 'metallicFactor': 0, 'roughnessFactor': 1}, extensions={'KHR_materials_unlit': {}})
G._ext('KHR_materials_unlit')


def grid(nx, ny, f, uv, alpha=None):
    """Small smooth grid facing +Z. f(u, v) -> glTF point."""
    P = np.array([f(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)], 'f')
    N = np.tile(np.array([0, 0, 1], 'f'), (len(P), 1))
    U = np.array([uv(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)], 'f')
    I_ = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            I_ += [a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1]
    d = {'pos': P, 'nrm': N, 'uv': U, 'idx': np.array(I_, np.uint32)}
    if alpha:
        d['color'] = np.array([(1, 1, 1, alpha(i / nx, j / ny)) for j in range(ny + 1) for i in range(nx + 1)], 'f')
    return d


VZ = lambda x, y: 0.383 + 0.045 * math.sqrt(max(0.0, 1 - (abs(x) / 0.3625) ** 4 - (abs(y) / 0.235) ** 4)) ** 1.0 + 0.0065
RFX, RFY, RFS = 0.0, -0.045, 0.190               # in Bolt_Head space the visor's middle is (0, 0.325, 0.39)
a = grid(6, 6, lambda u, v: (RFX + (u - 0.5) * RFS, 0.325 + RFY + (v - 0.5) * RFS, VZ(RFX + (u - 0.5) * RFS, RFY + (v - 0.5) * RFS)), lambda u, v: (1 - u, 1 - v))
m, tr = G.mesh('Reflection_Mesh', a, MAT['Reflection'], quantize=True)
G.node('Reflection_Mesh', G.node('Reflection', root), mesh=m, **tr)
G.log('Reflection', a)
# soot over the name on his back; vertex alpha is the soot, code wipes it by lowering it round the hand. In Bolt_Body space (y from the ground)
sr = random.Random(6)
al = lambda u, v: max(0.0, min(1.0, 1.35 * min(1, 5 * min(u, 1 - u), 4 * min(v, 1 - v)) - 0.25 * sr.random()))
MAT['Soot'] = G.material('Soot', alphaMode='BLEND', pbrMetallicRoughness={'baseColorFactor': [0.020, 0.016, 0.013, 1], 'metallicFactor': 0, 'roughnessFactor': 0.95})
a = grid(16, 8, lambda u, v: (0.31 - 0.62 * u, 0.985 + 0.20 * v, -0.6625), lambda u, v: (u, v), al)
a['nrm'][:, 2] = -1
m, tr = G.mesh('Soot_Mesh', a, MAT['Soot'], quantize=True)
G.node('Soot_Mesh', G.node('Soot', root), mesh=m, **tr)
G.log('Soot', a)

# ---- markers: where Bolt, people and lights go. +Z of a marker is the way they face.
yaw = lambda x, y, d, z=0.0: T(x, y, z) @ R('Z', d)     # d: 0 faces the front (+Z in glTF), 90 the bench side (+X), 180 the window
MARK = {'Bolt_Bench': yaw(2.27, 0, -90, BZ - 0.546), 'Bolt_Stand': yaw(1.55, 0, -90), 'Bolt_Post': yaw(0.62, -1.55, 0) @ R('Z', -28), 'Bolt_Window': yaw(-0.10, 1.42, 180), 'Bolt_Table': yaw(1.62, 0, 90, SEAT + 0.016 - 0.546), 'Bolt_End': yaw(0.18, 1.72, 180),
        'Keeper_End': yaw(-0.95, 1.80, 180), 'Yui_Window': yaw(-1.02, 2.35, 180), 'Yui_Desk': yaw(-2.10, 1.95, -90), 'Yui_Post': yaw(0.75, -2.0, -30), 'Bolt_Chest_Space': CH,
        'Light_Ceiling': T(*LAMPC) @ T(0, 0, -0.10), 'Light_Stove': SD @ T(0, -0.35, 0.46), 'Light_Moon': T(1.6, 9.0, 6.6), 'Light_Sun': T(5.2, 8.0, 7.0), 'Moon_Window': T(12 * -0.20, 24, 1.5 + 12.0), 'Lantern_Path_A': T(-5.0, 4.6, 0.55), 'Lantern_Path_B': T(4.6, 4.6, 0.55),
        'Spot_1': T(0.6, 1.0, 0.02), 'Spot_2': T(-0.6, 0.2, 0.02), 'Spot_3': KIT @ T(0, 0, 0.36), 'Cup_Set': T(-2.66, 2.12, DZ), 'Lantern_Left': LAN, 'Ship_Line_End': T(2.0, 0, 1.075), 'Window_Center': T(0, HY, 1.8)}
for n, M in MARK.items():
    G.frame(n, M, root)
for i, M in enumerate(BAT_AT):
    G.frame('Battery_At_%02d' % (i + 1), CH.inverted() @ M, nodes['Chest'])
for i, M in enumerate(VIL):
    G.frame('Village_Light_%02d' % (i + 1), M, root)
total = sum(s[1] for s in G.stat)
for s in G.stat:
    print('MESH %-24s tris=%d verts=%d' % s)
print('TOTAL', total, 'tris')
if 'geo' in A:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'workshop_geo.blend'))
os.makedirs(GAME_OUT, exist_ok=True)
G.save(os.path.join(TMP if 'geo' in A else GAME_OUT, 'workshop.glb'))
