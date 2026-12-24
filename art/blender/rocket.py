"""HOMEWARD-7, lower 9.6 m: hull plates, engine bay, bell nozzle, three landing legs -> src/pilot/assets/rocket.glb

Design space: the hero side faces -Y (az 0), the sun and Bolt are on the left (az < 0). At the end everything is
turned 45 degrees so that the hero side faces +X/+Z in glTF.
Hull, bay and bell are modelled around the original height and lowered by DROP; the legs are built at final height.
Args: res=2048 spp=12 (texture bake), geo=1 (skip the bake, flat grey preview).
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_hard import *

A = args()
RES, SPP = int(A.get('res', 2048)), int(A.get('spp', 12))
TMP = A.get('tmp') or tempfile.mkdtemp()
reset()

rad = lambda z: 2.50 - (z - 4.0) * 0.075  # hull radius at height z
Z_TOP = 9.6 + 0.8
DROP = 0.8  # how far hull and engine sit below their modelling height (bell rim about 0.35 m above ground)

# ------------------------------------------------------------------ hull shell
H = Builder('Rocket_Hull', 11)
H.M = T(0, 0, -DROP)
rng = H.rng


def plate(a0, a1, z0, z1, **k):
    g = 0.22  # half gap between plates, degrees
    H.shell(a0 + g, a1 - g, z0, z1, rad, **k)


# The hero side is one big curved shell: few large plates that follow the hull radius, 1-3 cm apart in depth.
# Detail lives in seams, rivets and wear. The lower edge is a single sweep that climbs from the left to the housing.
arch = lambda a: 4.12 + 1.08 * math.sin(min(1.0, max(0.0, (a + 90) / 93)) * math.pi / 2)
HB = lambda a: 4.68 + 0.22 * ((a - 21) / 20) ** 2         # lower edge of the housing right of centre
RB = lambda a: 4.80 - 0.30 * min(1.0, max(0.0, (a - 38) / 48))
BAND0, BAND1 = 5.37, 6.07                                   # orange band
plate(-112, -48, arch, BAND0 - 0.012, t=0.14, b=0.016, step=3)
plate(-48, -3, arch, BAND0 - 0.012, t=0.14, b=0.016, off=0.010, step=3)
H.shell(-112, -3.2, lambda a: arch(a) - 0.025, lambda a: arch(a) + 0.10, rad, t=0.30, b=0.030, off=0.045, rivet=0.012, step=3)   # thick lip
plate(-112, -62, BAND0, BAND1, off=0.022, step=3)
plate(-62, -3, BAND0, BAND1, off=0.022, step=3)
plate(-112, -40, BAND1 + 0.012, 8.0, step=3)
plate(-40, -3, BAND1 + 0.012, 8.0, off=0.010, step=3)
H.shell(-2.5, 37.7, HB, 6.75, rad, t=0.42, b=0.03, off=0.040, rivet=0.014, step=3)      # housing: one tall plate
H.shell(38.3, 86, RB, 6.75, rad, t=0.40, b=0.03, off=0.015, rivet=0.013, step=3)
H.uvs = 0.45
plate(-112, -52, 8.015, Z_TOP)
plate(-52, -3, 8.015, Z_TOP)
H.shell(-2.5, 37.7, 6.77, Z_TOP, rad, t=0.2, b=0.03, off=0.040, rivet=0.016)
H.shell(38.3, 86, 6.77, Z_TOP, rad, t=0.2, b=0.03, off=0.015, rivet=0.016)
H.uvs = 0.3
for i, (a0, a1) in enumerate(((86, 118), (118, 152), (152, 186), (186, 217), (217, 248))):
    for z0, z1 in ((4.4 + 0.15 * (i % 2), 6.4), (6.41, 8.2), (8.21, Z_TOP)):
        plate(a0, a1, z0, z1)
H.uvs = 0.1
H.lathe([(2.02, 5.45), (2.20, 5.2), (2.34, 5.2)], kind=DARK, n=48, inward=True)
H.lathe([(2.31, 5.18), (rad(Z_TOP) - 0.09, Z_TOP - 0.02)], kind=DARK, n=48)       # dark shell behind the seams
H.lathe([(0.001, 5.5), (2.05, 5.45)], kind=DARK, n=32, inward=True)       # bay ceiling
H.lathe([(rad(Z_TOP), Z_TOP - 0.03), (0.001, Z_TOP)], kind=GREY, n=32)
H.uvs = 1.0

# portholes
def porthole(az, z, off, r=0.2, k=DARK):
    M = polM(az, rad(z) + off, z) @ R('X', 90)
    H.lathe([(r * 1.5, -0.02), (r * 1.5, 0.03), (r * 1.38, 0.05), (r * 1.1, 0.05), (r, 0.03), (r * 0.97, -0.01)], M, STEEL, 28)
    H.lathe([(r * 0.98, 0.002), (0.001, 0.012)], M, GLASS, 28)
    for i in range(10):
        H.bolt(M @ R('Z', i * 36) @ T(r * 1.24, 0, 0.05), 0.017, 0.014)


porthole(28.5, 5.30, 0.040, 0.17)

# one latch and the two pivot blocks on the housing's lower corners; nothing else interrupts the skin
def latch(az, z, off=0.0, s=1.0):
    M = polM(az, rad(z) + off, z)
    H.box((0.10 * s, 0.06, 0.26 * s), M, GREY, 0.01)
    H.box((0.05 * s, 0.05, 0.16 * s), M @ T(0, -0.04, 0.01), STEEL, 0.01)
    H.cyl(M @ T(-0.06 * s, -0.045, 0.09 * s) @ Vector(), M @ T(0.06 * s, -0.045, 0.09 * s) @ Vector(), 0.014 * s, STEEL, 8)


latch(16.5, 5.18, 0.045, 1.15)
for az, z, off in ((1.0, 5.02, 0.04), (34.2, 4.93, 0.04)):
    M = polM(az, rad(z) + off + 0.02, z)
    H.box((0.21, 0.06, 0.21), M, GREY, 0.02, 0.008)
    H.lathe([(0.062, 0), (0.062, 0.04), (0.046, 0.06), (0.03, 0.06), (0.026, 0.03), (0.001, 0.03)], M @ T(0, -0.03, 0) @ R('X', 90), STEEL, 14)

# ---- fins: thick orange slabs with inset panels
def fin(az, uvs):
    H.uvs = uvs
    M = polM(az, 0, 0) @ R('Z', -90)     # local X = outward, extruded along local Z after R('X', 90)
    P = M @ R('X', 90)
    poly = [(2.20, 5.2), (2.95, 4.05), (3.42, 3.72), (3.52, 4.0), (3.38, 5.6), (2.90, 8.7), (1.95, 9.5)]
    H.prism(poly, 0.26, P @ T(0, 0, -0.13), ORANGE, 0.04, 0.016)
    for s in (-1, 1):
        Q = P @ (T(0, 0, 0.13) if s > 0 else R('Y', 180) @ S(-1, 1, 1) @ T(0, 0, 0.13) @ S(1, 1, 1))
        pl = [(2.62, 5.35), (3.05, 4.5), (3.28, 4.5), (3.18, 5.6), (3.02, 6.7), (2.62, 6.9)]
        H.prism(pl, 0.022, Q, ORANGE, 0.012, 0.010, back=False)
        H.prism([(2.72, 7.15), (2.95, 7.1), (2.86, 7.9), (2.72, 7.95)], 0.018, Q, GREY, 0.01, 0.008, back=False)
    for z in (5.6, 6.6, 7.6, 8.6):
        H.box((0.26, 0.46, 0.12), polM(az, rad(z) + 0.02, z), GREY, 0.02, 0.009)


fin(91, 0.75)
fin(-122, 0.3)
fin(200, 0.25)

# ------------------------------------------------------------------ engine (mech atlas)
E = Builder('Rocket_Mech', 23)
E.M = T(0, 0, -DROP)
rng = E.rng
PIV = Vector((0.0, -0.02, 3.23))
NM = T(*PIV) @ R('Z', 8) @ R('X', -35)   # nozzle frame: local -Z is the thrust axis, the mouth faces the scene's camera

# bell: (s below the pivot, radius)
S0, SL, RX = 0.50, 1.18, 1.27
def bell(s):
    t = max(0.0, (s - S0) / SL)
    return 0.62 + (RX - 0.62) * (1 - (1 - min(t, 1)) ** 1.75)


SE = S0 + SL
prof = [(bell(S0 + SL * i / 18), -(S0 + SL * i / 18)) for i in range(18, -1, -1)]
E.uvs = 1.0
E.lathe(prof, NM, NOZZLE, 64)
# inside: real ring ribs, so that they catch the light at the lip and sink into black further in
E.uvs = 0.75
inner = []
NR = 13
for i in range(NR):
    for f, d in ((0.0, 0.052), (0.55, 0.050), (0.70, 0.024), (0.88, 0.024)):
        s = SE - (SL - 0.02) * (i + f) / NR
        inner.append((bell(s) - d, -s))
inner += [(bell(S0 + 0.02) - 0.05, -S0 - 0.02), (0.36, -0.42), (0.30, -0.25), (0.001, -0.2)]
E.lathe(inner, NM, NOZZLE, 56, inward=True, flag=1.0)
E.uvs = 1.0
E.lathe([(RX - 0.045, -SE), (RX - 0.045, -SE - 0.018), (RX + 0.02, -SE - 0.018), (RX + 0.032, -SE), (RX + 0.032, -SE + 0.045), (RX + 0.004, -SE + 0.055)], NM, GUN, 64)
for s, d, w in ((SE - 0.27, 0.016, 0.026), (1.12, 0.016, 0.026)):   # hoop bands
    r = bell(s)
    E.lathe([(bell(s + w) - 0.003, -s - w), (r + d + 0.012, -s - w * 0.6), (r + d, -s + w * 0.6), (bell(s - w) - 0.003, -s + w)], NM, NOZZLE, 56)
# the bolted shoulder flange: the seam Bolt is welding
SF = 0.86
E.lathe([(bell(SF + 0.05) - 0.003, -SF - 0.05), (bell(SF) + 0.055, -SF - 0.035), (bell(SF) + 0.062, -SF - 0.03), (bell(SF) + 0.062, -SF + 0.022), (bell(SF) + 0.05, -SF + 0.03), (bell(SF - 0.04) - 0.003, -SF + 0.035)],
        NM, GUN, 64, kinds=[GUN, BRASS, GUN, GUN, GUN])
for i in range(36):
    E.bolt(NM @ R('Z', i * 10) @ T(0, -bell(SF) - 0.032, -SF + 0.03), 0.014, 0.018)
# throat: stacked flanges, collars, turbine manifold
E.lathe([(0.64, -0.56), (0.80, -0.55), (0.82, -0.53), (0.82, -0.47), (0.80, -0.45), (0.72, -0.44), (0.72, -0.40), (0.78, -0.39), (0.78, -0.33), (0.70, -0.32),
         (0.64, -0.26), (0.58, -0.1), (0.60, 0.04), (0.70, 0.06), (0.70, 0.14), (0.6, 0.16), (0.56, 0.5)], NM, STEEL, 40,
        kinds=[GUN, GUN, BRASS, GUN, GUN, GUN, STEEL, GUN, STEEL, GUN, GUN, GUN, GUN, STEEL, GUN, GUN])
for i in range(28):
    E.bolt(NM @ R('Z', i * 360 / 28) @ T(0, -0.765, -0.45), 0.017, 0.022)
# heavy collar ring round the throat: a split clamp with big studs, the largest single form above the bell
E.lathe([(0.70, -0.30), (1.02, -0.30), (1.05, -0.27), (1.05, -0.12), (1.02, -0.09), (0.70, -0.09)], NM, STEEL, 48, kinds=[GUN, STEEL, STEEL, STEEL, GUN])
E.lathe([(1.045, -0.215), (1.062, -0.21), (1.062, -0.18), (1.045, -0.175)], NM, BRASS, 48)
for i in range(18):
    M = NM @ R('Z', i * 20 + 6)
    E.bolt(M @ T(0, -0.93, -0.09), 0.036, 0.045, GUN if i % 3 else BRASS)
    E.box((0.07, 0.05, 0.12), M @ T(0, -1.06, -0.195), GUN, 0.012)
for a in (-100, -38, 22, 84):   # clamp ears
    E.box((0.26, 0.17, 0.27), NM @ polM(a, 1.07, -0.195), GUN, 0.03, 0.013)
    E.cyl(NM @ polM(a, 1.17, -0.195) @ Vector((-0.17, 0, 0)), NM @ polM(a, 1.17, -0.195) @ Vector((0.17, 0, 0)), 0.035, BRASS, 8)
# feed ring around the bell shoulder, with stub lines down onto the bell
ring = [NM @ pol(a, 0.93, -0.64) for a in range(-180, 181, 12)]
E.tube(ring, 0.058, GUN, 8, caps=False)
for a in range(-150, 151, 30):
    E.tube([NM @ pol(a, 0.93, -0.64), NM @ pol(a, 0.98, -0.72), NM @ pol(a, bell(0.80) + 0.0, -0.80)], 0.028, BRASS, 6, 0.05, 2)
    E.box((0.09, 0.13, 0.14), NM @ polM(a + 9, 0.92, -0.64), GUN, 0.015)
# exhaust duct lying on the bell, right side
E.tube([pol(34, 1.62, 3.9), NM @ pol(62, 1.24, -0.45), NM @ pol(64, 1.32, -0.85), NM @ pol(61, 1.44, -1.28)], 0.11, GUN, 12, 0.18, 5)
for s, r in ((-0.62, 1.29), (-1.06, 1.38)):
    E.box((0.32, 0.10, 0.07), NM @ polM(63, r, s), STEEL, 0.012)

# left flank under the skirt: dark bulkhead with white service boxes, so that the shell does not read as an open hoop
E.uvs = 0.3
E.lathe([(1.98, 3.98), (2.08, 4.02), (2.12, 5.3)], kind=GUN, n=10, a0=-128, a1=-58)
E.uvs = 1.0
for a, z, w, h, k in ((-70, 4.36, 0.50, 0.46, WHITE), (-83, 4.12, 0.42, 0.40, WHITE), (-58, 4.72, 0.34, 0.36, GREY), (-98, 4.10, 0.46, 0.40, WHITE)):
    M = polM(a, 2.16, z)
    E.box((w, 0.24, h), M, k, 0.035, 0.012)
    E.lathe([(0.085, 0), (0.085, 0.03), (0.06, 0.045), (0.05, 0.01), (0.001, 0.01)], M @ T(-w * 0.18, -0.12, h * 0.06) @ R('X', 90), STEEL, 14)
    E.cyl(M @ Vector((w * 0.2, 0, -h / 2)), M @ Vector((w * 0.2, 0, -h / 2 - 0.15)), 0.045, BRASS, 10)

# powerhead core and dark drum so that no sky shows through the bay
E.lathe([(0.62, 3.25), (0.78, 3.3), (0.78, 3.5), (0.70, 3.55), (0.70, 3.95), (0.82, 4.0), (0.82, 4.2), (0.72, 4.25), (0.72, 5.5)], kind=GUN, n=28,
        kinds=[STEEL, STEEL, GUN, GUN, STEEL, BRASS, STEEL, GUN])
E.uvs = 0.12
E.lathe([(0.6, 3.72), (1.22, 3.86), (1.30, 4.1), (1.30, 5.5)], kind=DARK, n=32)
E.uvs = 1.0


def arc_band(r, z, a0, a1, w, h, k, rv=0.0, M=T()):
    """Curved beam (clamp segment) at radius r."""
    n = max(2, round((a1 - a0) / 8))
    out = [(r + w / 2) * Vector((math.sin(math.radians(a0 + (a1 - a0) * i / n)), -math.cos(math.radians(a0 + (a1 - a0) * i / n)))) for i in range(n + 1)]
    inn = [(r - w / 2) * Vector((math.sin(math.radians(a0 + (a1 - a0) * i / n)), -math.cos(math.radians(a0 + (a1 - a0) * i / n)))) for i in range(n, -1, -1)]
    E.prism([(p.x, p.y) for p in out + inn], h, M @ T(0, 0, z - h / 2), k, 0.018)
    for i in range(0, n + 1, 2):
        a = a0 + (a1 - a0) * (i + 0.5) / (n + 1)
        E.bolt(M @ T(0, 0, z + h / 2) @ polM(a, r, 0), 0.024, 0.02)
        E.bolt(M @ polM(a, r + w / 2, z) @ R('X', 90), 0.020, 0.018)


arc_band(1.36, 4.00, -84, -20, 0.30, 0.22, STEEL)
arc_band(1.30, 4.62, -60, -28, 0.22, 0.15, STEEL)
arc_band(1.30, 3.56, -74, -24, 0.20, 0.15, GUN)
arc_band(1.42, 3.62, 26, 74, 0.26, 0.20, GREY)
arc_band(1.32, 4.35, 40, 100, 0.22, 0.16, STEEL)
arc_band(1.2, 4.1, 120, 250, 0.22, 0.16, GUN)


def fitting(p, d, r, k=STEEL, s=1.0):
    """Union nut + collars around a pipe at p along direction d."""
    d = Vector(d).normalized()
    M = frame(p, Vector(p) + d)
    q = r * 1.55
    E.lathe([(r, -0.05 * s), (q, -0.045 * s), (q, 0.045 * s), (r, 0.05 * s)], M, k, 6 if s < 1.1 else 10)
    if s < 1.1 and rng.random() < 0.5:
        return
    E.lathe([(r, 0.05 * s), (r * 1.3, 0.055 * s), (r * 1.3, 0.09 * s), (r, 0.095 * s)], M, BRASS if k == STEEL else STEEL, 6)


# hero verticals on the left: actuators / feed lines between the bands (as in the reference)
def actuator(az, r, z0, z1, k=STEEL, rr=0.085, az1=None, r1=None):
    a, b = pol(az, r, z1), pol(az if az1 is None else az1, r if r1 is None else r1, z0)
    d = b - a
    pt = lambda t: a + d * t
    E.cyl(pt(0), pt(0.42), rr, k, 14)
    E.cyl(pt(0.40), pt(0.46), rr * 1.35, GUN, 14)
    E.cyl(pt(0.46), pt(0.62), rr * 0.72, CHROME, 12)
    E.cyl(pt(0.60), pt(0.66), rr * 1.2, BRASS, 12)
    E.cyl(pt(0.66), pt(0.92), rr * 0.9, k, 12)
    E.cyl(pt(0.90), pt(1.0), rr * 1.25, GUN, 12)


actuator(-52, 1.62, 3.72, 5.3, STEEL, 0.135)
actuator(-72, 1.66, 3.5, 5.2, GUN, 0.115)
actuator(-44, 1.12, 2.95, 4.0, BRASS, 0.075, -46, 0.98)
actuator(-60, 1.2, 2.9, 4.0, STEEL, 0.075, -62, 1.0)
actuator(-34, 1.15, 2.85, 3.95, GUN, 0.09, -36, 0.95)
actuator(60, 1.3, 3.0, 4.3, STEEL, 0.09, 58, 1.05)
actuator(78, 1.4, 3.1, 4.6, GUN, 0.09)
# the big scuffed plate at upper centre, with a slot and four corner studs; darker boxes beside it
PM = polM(-14, 2.06, 4.66) @ R('X', -4)
E.box((0.96, 0.16, 1.20), PM, GUN, 0.035, 0.015)
E.box((0.70, 0.03, 0.30), PM @ T(-0.06, -0.09, 0.30), GUN, 0.01, 0.010)
E.box((0.16, 0.05, 0.44), PM @ T(0.24, -0.085, -0.20), STEEL, 0.025)
E.box((0.08, 0.05, 0.34), PM @ T(0.24, -0.10, -0.20), DARK, 0.01)
E.box((0.30, 0.03, 0.16), PM @ T(-0.24, -0.09, -0.32), GREY, 0.01, 0.008)
E.box((0.98, 0.10, 0.10), PM @ T(0, -0.05, -0.64), STEEL, 0.02, 0.010)
for x in (-0.39, 0.39):
    for z in (-0.52, 0.52):
        E.bolt(PM @ T(x, -0.08, z) @ R('X', 90), 0.034, 0.035, BRASS)
E.box((0.74, 0.42, 1.0), polM(-14, 1.70, 4.75), DARK, 0.03)
E.box((0.46, 0.34, 0.8), polM(-37, 1.70, 4.70), GUN, 0.05, 0.013)
E.box((0.40, 0.30, 0.6), polM(-86, 1.72, 4.40), GREY, 0.03, 0.011)
E.box((0.56, 0.36, 0.62), polM(50, 1.72, 4.30), GUN, 0.03, 0.013)
E.box((0.42, 0.3, 0.85), polM(70, 1.75, 4.0), GUN, 0.03, 0.012)


def flange(p, d, r, k=STEEL, n=8):
    """Bolted pipe flange pair at p along d."""
    M = frame(p, Vector(p) + Vector(d))
    for z0 in (-0.055, 0.008):
        E.lathe([(r * 0.98, z0), (r * 1.48, z0), (r * 1.52, z0 + 0.008), (r * 1.52, z0 + 0.039), (r * 1.48, z0 + 0.047), (r * 0.98, z0 + 0.047)], M, k, 18)
    for i in range(n):
        E.bolt(M @ R('Z', i * 360 / n) @ T(0, -r * 1.26, 0.055), r * 0.13 + 0.004, 0.02, BRASS if i % 2 else GUN)


# four thick pipes carry the composition; everything thinner is secondary
E.tube([pol(-30, 1.52, 3.86), pol(-19, 1.80, 3.80), pol(-10, 1.84, 3.78), pol(-7, 1.72, 3.34), pol(-5, 1.20, 3.24)], 0.125, STEEL, 16, 0.20, 6)   # bright elbow under the plate
flange(pol(-19, 1.80, 3.80), pol(-10, 1.84, 3.78) - pol(-19, 1.80, 3.80), 0.125, GUN); flange(pol(-7.6, 1.75, 3.50), (0, 0.1, 1), 0.125, STEEL)
E.tube([pol(-62, 1.78, 5.3), pol(-62, 1.78, 4.32), pol(-54, 1.72, 3.98), pol(-45, 1.50, 3.62), pol(-41, 1.0, 3.42)], 0.115, STEEL, 16, 0.22, 6)
flange(pol(-62, 1.78, 4.62), (0, 0, 1), 0.115, GUN); flange(pol(-46, 1.52, 3.66), pol(-54, 1.72, 3.98) - pol(-45, 1.50, 3.62), 0.115, BRASS)
E.tube([pol(5, 2.02, 5.2), pol(5, 2.02, 4.10), pol(9, 1.88, 3.76), pol(12, 1.25, 3.40)], 0.105, STEEL, 16, 0.20, 6)
flange(pol(5, 2.02, 4.40), (0, 0, 1), 0.105, GUN)
E.tube([pol(60, 1.95, 4.7), pol(58, 1.95, 3.72), pol(48, 1.8, 3.46), pol(38, 1.2, 3.30)], 0.14, GUN, 16, 0.24, 6)
flange(pol(58.5, 1.95, 3.98), (0, 0, 1), 0.14, STEEL); flange(pol(49.5, 1.83, 3.51), pol(58, 1.95, 3.72) - pol(48, 1.8, 3.46), 0.14, BRASS)
# secondary lines
E.tube([pol(-88, 1.7, 4.9), pol(-84, 1.7, 3.95), pol(-68, 1.5, 3.8), pol(-64, 1.05, 3.35)], 0.06, BRASS, 10, 0.12, 5)
E.tube([pol(16, 1.6, 5.0), pol(17, 1.6, 3.78), pol(26, 1.5, 3.6), pol(28, 1.0, 3.4)], 0.065, BRASS, 10, 0.12, 5)
# corrugated hoses
E.tube(smooth_path([pol(-15, 1.70, 3.58), pol(-4, 2.02, 3.50), pol(8, 2.08, 3.72), pol(12, 2.06, 4.2), pol(10, 2.0, 5.2)]), 0.082, BLUE, 12, 0, 1, rib=0.13, ribstep=0.034)
E.tube(smooth_path([pol(17, 2.02, 4.8), pol(18, 2.04, 4.1), pol(24, 1.98, 3.62), pol(33, 1.86, 3.60), pol(37, 1.72, 4.2)]), 0.066, HOSE, 10, 0, 1, rib=0.13, ribstep=0.034)
E.tube(smooth_path([pol(-33, 1.60, 4.15), pol(-37, 1.68, 3.75), pol(-46, 1.52, 3.36), pol(-54, 1.18, 3.14)]), 0.085, HOSE, 10, 0, 1, rib=0.13, ribstep=0.036)
fitting(pol(-51, 1.28, 3.20), (0.3, 0.2, 1), 0.09, BRASS, 1.4)
# hoses that hang to the ground on the right
E.tube(smooth_path([pol(26, 1.72, 3.9), pol(31, 1.9, 3.1), pol(38, 2.15, 2.55), pol(48, 2.2, 2.45), pol(56, 2.0, 2.9), pol(60, 1.75, 3.7)]), 0.052, HOSE, 8, 0, 1, rib=0.13, ribstep=0.036)
E.tube(smooth_path([pol(31, 1.8, 4.0), pol(38, 2.1, 3.0), pol(48, 2.2, 1.95), pol(53, 2.3, 1.15), pol(55, 2.5, 0.85), pol(62, 2.95, 0.83)]), 0.050, HOSE, 8, 0, 1, rib=0.13, ribstep=0.036)
# thruster cluster and diagonal strut under the housing
for az, r in ((16, 2.2), (26, 2.25)):
    a = pol(az, r, 4.64)
    E.lathe([(0.10, -0.62), (0.13, -0.60), (0.13, -0.42), (0.17, -0.40), (0.17, -0.22), (0.12, -0.2), (0.12, 0.0), (0.2, 0.02), (0.2, 0.1)], T(*a), STEEL, 16,
            cap0=True, kinds=[BRASS, BRASS, GUN, STEEL, GUN, STEEL, GUN, GREY])
E.cyl(pol(17, 2.22, 4.10), pol(17, 1.95, 3.80), 0.11, BRASS, 14)
a, b = pol(19, 2.25, 3.92), pol(36, 2.05, 2.90)
E.cyl(a, a.lerp(b, 0.60), 0.105, GUN, 16); E.cyl(a.lerp(b, 0.56), a.lerp(b, 0.64), 0.135, BRASS, 16); E.cyl(a.lerp(b, 0.62), b, 0.062, CHROME, 14)
for t in (0.16, 0.38):
    E.cyl(a.lerp(b, t), a.lerp(b, t + 0.05), 0.122, STEEL, 16)
    E.box((0.07, 0.10, 0.08), frame(a.lerp(b, t), b) @ T(0, 0.12, 0.02), GUN, 0.012)
for p, d in ((pol(19, 2.25, 3.92), 0.13), (pol(36, 2.05, 2.90), 0.13)):
    E.cyl(p + pol(20, 0.09, 0), p - pol(20, 0.09, 0), d, GUN, 14)
E.box((0.3, 0.3, 0.9), polM(38, 1.72, 3.35), GUN, 0.03, 0.01)
E.tube([pol(36, 2.05, 2.90), pol(44, 1.8, 3.2), pol(46, 1.6, 4.2)], 0.06, GUN, 10, 0.1)


# valve hand wheels
def wheel(M, r=0.13, k=ORANGE):
    E.tube([M @ Vector((r * math.cos(TAU * i / 18), r * math.sin(TAU * i / 18), 0.09)) for i in range(19)], r * 0.13, k, 6, caps=False)
    for i in range(4):
        E.cyl(M @ T(0, 0, 0.07) @ Vector(), M @ R('Z', i * 90) @ T(r, 0, 0.09) @ Vector(), r * 0.08, k, 5, ch=0)
    E.cyl(M @ Vector((0, 0, -0.06)), M @ Vector((0, 0, 0.10)), r * 0.22, STEEL, 8)
    E.box((r * 0.9, r * 0.9, 0.1), M @ T(0, 0, -0.1), GUN, 0.015)


wheel(polM(-68, 1.92, 4.0) @ R('X', 90), 0.13)
wheel(polM(3, 2.16, 4.22) @ R('X', 90), 0.10, RUST)
wheel(polM(33, 1.98, 3.95) @ R('X', 70), 0.12)
wheel(polM(-30, 1.66, 3.60) @ R('X', 90), 0.09, BRASS)

# routed pipework: down from the ceiling, sideways jogs, into the core
KP = [STEEL] * 3 + [BRASS] * 2 + [GUN] * 7 + [HOSE] * 3
layers = [(1.36, 22), (1.56, 18), (1.78, 13), (1.97, 9)]
for r0, cnt in layers:
    for i in range(cnt):
        az = -112 + 215 * (i + rng.random() * 0.8) / cnt
        if r0 > 1.7 and -34 < az < -6 or r0 > 1.9 and -62 < az < 34:
            continue
        E.uvs = 0.65 if -90 < az < 75 else 0.3
        rr = rng.choice([0.03, 0.038, 0.045, 0.055, 0.07])
        k = rng.choice(KP)
        r1 = r0 + rng.uniform(-0.06, 0.06)
        pts = [pol(az, r1, 5.42)]
        z = rng.uniform(4.0, 4.9)
        for _ in range(rng.choice([1, 2, 2, 3])):
            pts.append(pol(az, r1, z))
            da = rng.choice([-1, 1]) * rng.uniform(5, 17)
            pts.append(pol(az + da / 2, r1 * 1.004, z))
            az += da
            pts.append(pol(az, r1, z))
            if rng.random() < 0.7:
                fitting(pol(az, r1, z - 0.13), (0, 0, 1), rr, rng.choice([STEEL, BRASS, GUN]))
            z -= rng.uniform(0.25, 0.55)
            if z < 3.45:
                break
        z = max(z, 3.3)
        pts.append(pol(az, r1, z))
        pts.append(pol(az + rng.uniform(-6, 6), 0.75, z - rng.uniform(0.02, 0.2)))
        E.tube(pts, rr, k, 5 if rr < 0.025 else 6 if rr < 0.045 else 8, rr * 2.4, 2, caps=False)
        if rng.random() < 0.5:
            fitting(pol(pts and az, r1 - 0.2, z - 0.05), pol(az, 1, 0), rr, GUN)
# small boxes, solenoids, clamps scattered between the pipes
for i in range(48):
    az = rng.uniform(-100, 95)
    z = rng.uniform(3.35, 5.2)
    r = rng.uniform(1.25, 1.6)
    s = rng.uniform(0.07, 0.16)
    M = polM(az, r, z)
    k = rng.choice([STEEL, GUN, GUN, GREY, GREY, BRASS])
    if rng.random() < 0.55:
        E.box((s * rng.uniform(0.8, 1.8), s, s * rng.uniform(0.7, 1.6)), M, k, 0.01, 0.006)
        E.bolt(M @ T(0, -s / 2, 0) @ R('X', 90), 0.018, 0.02, BRASS)
    else:
        E.cyl(M @ Vector((0, 0, -s)), M @ Vector((0, 0, s)), s * 0.5, k, 10)
        E.cyl(M @ Vector((0, 0, s)), M @ Vector((0, 0, s * 1.3)), s * 0.3, BRASS, 8)
# equipment slung at the outer sides, closes the silhouette below the skirt
for az, r, z, s in ((-108, 1.85, 4.15, (0.5, 0.4, 0.7)), (-76, 1.95, 3.75, (0.34, 0.3, 0.5)), (62, 2.0, 4.1, (0.45, 0.4, 0.8)), (84, 1.9, 3.75, (0.55, 0.45, 0.6)), (104, 1.85, 4.3, (0.6, 0.45, 0.9))):
    M = polM(az, r, z)
    k = rng.choice([GREY, GUN, WHITE])
    E.box(s, M, k, 0.035, 0.011)
    E.box((s[0] * 0.55, 0.06, s[2] * 0.4), M @ T(0, -s[1] / 2, s[2] * 0.12), STEEL, 0.015, 0.007)
    E.cyl(M @ Vector((-s[0] * 0.25, 0, -s[2] / 2)), M @ Vector((-s[0] * 0.25, 0, -s[2] / 2 - 0.16)), 0.05, BRASS, 10)
    E.tube([M @ Vector((s[0] * 0.25, 0, -s[2] / 2)), M @ Vector((s[0] * 0.25, 0, -s[2] / 2 - 0.2)), pol(az * 0.9, 1.0, z - s[2] / 2 - 0.35)], 0.035, STEEL, 8, 0.08, 3, caps=False)
# wiring bundles
for a0, a1, z0, z1 in ((-80, -36, 4.9, 3.6), (-30, 14, 3.55, 4.6), (14, 60, 4.7, 3.5), (52, 88, 3.7, 4.9)):
    for j in range(3):
        o = rng.uniform(-0.03, 0.03)
        E.tube(smooth_path([pol(a0 + (a1 - a0) * t + rng.uniform(-1.5, 1.5), 1.62 + o + 0.04 * math.sin(t * 9 + j), z0 + (z1 - z0) * t - 0.28 * math.sin(math.pi * t) + j * 0.022)
                           for t in (0, 0.25, 0.5, 0.75, 1)], 0.16), 0.014, rng.choice([RUBBER, RUBBER, ORANGE, BLUE]), 5, caps=False)
    for t in (0.25, 0.55, 0.8):
        E.box((0.03, 0.10, 0.12), polM(a0 + (a1 - a0) * t, 1.63, z0 + (z1 - z0) * t - 0.28 * math.sin(math.pi * t) + 0.03), STEEL, 0.006)
# thrust-frame beams from the ceiling to the core, and tanks on the back/right
E.uvs = 0.4
for a in (-95, -30, 30, 95, 150, 210):
    b0, b1 = pol(a, 1.95, 5.4), pol(a + 8, 0.8, 3.7)
    E.box((0.12, 0.16, (b1 - b0).length), frame(b0, b1) @ T(0, 0, (b1 - b0).length / 2), GUN, 0.02)
for a, r, z0, z1, rr in ((92, 1.55, 3.2, 4.9, 0.26), (120, 1.6, 3.4, 5.0, 0.3), (-105, 1.55, 3.3, 4.8, 0.24), (180, 1.4, 3.3, 5.0, 0.4), (215, 1.6, 3.4, 5.0, 0.3)):
    P = pol(a, r, 0)
    E.lathe([(0.02, z0), (rr * 0.6, z0 + 0.03), (rr * 0.93, z0 + 0.12), (rr, z0 + 0.25), (rr, z1 - 0.2), (rr * 0.7, z1)], T(P.x, P.y, 0), WHITE if a in (120, -105) else STEEL, 20)
    for z in (z0 + 0.35, z1 - 0.35):
        E.lathe([(rr, z - 0.04), (rr + 0.02, z - 0.035), (rr + 0.02, z + 0.035), (rr, z + 0.04)], T(P.x, P.y, 0), GUN, 20)

# ------------------------------------------------------------------ landing leg (built once at az 0, shares the atlas)
L = Builder('Leg', 31)
top, ank = Vector((0, -2.42, 4.95 - DROP)), Vector((0, -3.85, 0.58))
LM = frame(top, ank)            # local +Z down the strut
LL = (ank - top).length
yo = LM.inverted().to_3x3() @ Vector((0, -1, 0))
# white shoulder housing with a round socket
Hs = LM @ T(0, 0, 0.1)
L.box((1.05, 0.9, 1.15), T(0, -2.30, 4.98 - DROP) @ R('X', 24), WHITE, 0.07, 0.010)
L.box((0.5, 0.55, 0.9), T(-0.62, -2.18, 4.55 - DROP) @ R('X', 14), WHITE, 0.04, 0.009)
L.lathe([(0.28, -0.12), (0.37, -0.10), (0.37, 0.06), (0.345, 0.09), (0.345, 0.13), (0.37, 0.15), (0.37, 0.24), (0.34, 0.27), (0.30, 0.27), (0.27, 0.22), (0.26, 0.1)], Hs @ T(0, 0, 0.10), GUN, 28,
        kinds=[GUN, GREY, STEEL, GUN, STEEL, GREY, STEEL, GUN, DARK, DARK])
for i in range(12):
    L.bolt(Hs @ R('Z', i * 30) @ T(0, -0.32, 0.37), 0.016, 0.016)
# steel shoulder joint
L.lathe([(0.21, 0.2), (0.245, 0.45), (0.245, 0.56), (0.22, 0.58), (0.22, 0.66), (0.275, 0.68), (0.275, 0.78), (0.24, 0.81), (0.22, 0.88)], LM, STEEL, 28,
        kinds=[GUN, STEEL, STEEL, CHROME, STEEL, GUN, STEEL, STEEL])
# main orange barrel, white lower collar
B1, B2 = 2.06, 2.60   # end of the barrel, end of the collar
L.lathe([(0.24, 0.82), (0.31, 0.86), (0.37, B1)], LM, ORANGE, 32)
L.lathe([(0.37, B1), (0.40, B1 + 0.02), (0.415, B2 - 0.04), (0.395, B2), (0.35, B2), (0.32, B2 - 0.06), (0.22, B2 - 0.08)], LM, WHITE, 32, kinds=[WHITE, WHITE, WHITE, STEEL, GUN, DARK])
L.lathe([(0.314, 0.89), (0.334, 0.90), (0.337, 0.97), (0.318, 0.98)], LM, GUN, 32)
for s, r in ((1.36, 0.335), (1.80, 0.357)):
    L.lathe([(r, s - 0.045), (r + 0.012, s - 0.04), (r + 0.013, s + 0.04), (r + 0.002, s + 0.045)], LM, ORANGE, 32)
for i in range(14):
    L.bolt(LM @ T(0, 0, B2 - 0.30) @ R('Z', i * 360 / 14) @ T(0, -0.405, 0) @ R('X', 90), 0.018, 0.016)
# clean chrome piston between the collar and the ankle
L.lathe([(0.27, B2 - 0.12), (0.27, B2 + 0.03), (0.25, B2 + 0.05), (0.215, B2 + 0.06)], LM, RUBBER, 24)
L.lathe([(0.200, B2 - 0.1), (0.200, LL - 0.48)], LM, CHROME, 32)
L.lathe([(0.195, LL - 0.54), (0.250, LL - 0.52), (0.250, LL - 0.42), (0.232, LL - 0.41), (0.232, LL - 0.28), (0.250, LL - 0.27), (0.250, LL - 0.22), (0.19, LL - 0.20)], LM, GUN, 24, kinds=[GUN, STEEL, GUN, GUN, GUN, STEEL, GUN])
for i in range(10):
    L.bolt(LM @ R('Z', i * 36) @ T(0, -0.248, LL - 0.345) @ R('X', 90), 0.016, 0.014)
L.box((0.28, 0.28, 0.44), LM @ T(0, 0, LL - 0.10), GUN, 0.05, 0.012)
# side rail with its own small hydraulic ram (left side) and hose
for sx, sc in ((-1, 1.0), (1, 0.8)):
    x, yi = sx * 0.36, -0.30 * yo.y   # tucked behind the barrel, on the engine side
    L.box((0.16 * sc, 0.22 * sc, 1.05), LM @ T(x, yi, 1.44), WHITE if sx < 0 else GREY, 0.03, 0.012)
    L.box((0.20 * sc, 0.27 * sc, 0.42), LM @ T(x * 1.02, yi, 1.98), WHITE, 0.05, 0.012)
    for s in (1.05, 1.55, 2.05):
        L.box((0.2, 0.16, 0.12), LM @ T(x * 0.8, yi * 0.8, s), GUN, 0.02)
    p = lambda s: LM @ Vector((x * 1.02, yi, s))
    L.cyl(p(2.15), p(2.55), 0.060, GUN, 12)
    L.cyl(p(2.52), p(LL - 0.35), 0.032, CHROME, 10)
    L.cyl(p(2.55), p(2.60), 0.072, BRASS, 12)
    L.cyl(p(LL - 0.4), p(LL - 0.18), 0.052, GUN, 10)
L.tube(smooth_path([LM @ Vector((-0.30, -0.18 * yo.y, 0.9)), LM @ Vector((-0.42, -0.12 * yo.y, 1.25)), LM @ Vector((-0.43, -0.10 * yo.y, 1.75)), LM @ Vector((-0.46, -0.10 * yo.y, 2.25)), LM @ Vector((-0.28, -0.12 * yo.y, 2.75))]),
       0.028, HOSE, 6, 0, 1, rib=0.12, ribstep=0.045)
# access plate on the barrel
L.box((0.22, 0.05, 0.4), LM @ T(0, 0, 1.18) @ R('Z', 0 if yo.y < 0 else 180) @ T(0, -0.318, 0), GREY, 0.012, 0.008)
# braces to the hull
for sx in (-1, 1):
    a, b = Vector((sx * 0.95, -1.95, 4.35 - DROP)), LM @ Vector((sx * 0.24, -0.32 * yo.y, 1.55))   # ends on the back of the barrel
    L.cyl(a, a.lerp(b, 0.62), 0.078, GREY, 14)
    for t in (0.14, 0.36):   # clamps with a stud
        L.cyl(a.lerp(b, t), a.lerp(b, t + 0.055), 0.095, STEEL, 14)
    L.cyl(a.lerp(b, 0.58), a.lerp(b, 0.66), 0.098, GUN, 14)
    L.cyl(a.lerp(b, 0.655), a.lerp(b, 0.68), 0.07, BRASS, 12)
    L.cyl(a.lerp(b, 0.66), b, 0.045, CHROME, 12)
    L.cyl(a - Vector((0.1, 0, 0)), a + Vector((0.1, 0, 0)), 0.11, GUN, 14)
    L.cyl(b - Vector((0.09, 0, 0)), b + Vector((0.09, 0, 0)), 0.09, GUN, 14)
# foot: gusset plates, pin, dished pad with a rusty orange rim
F = T(0, ank.y, 0)
gus = [(-0.50, 0.0), (0.50, 0.0), (0.44, 0.10), (0.16, 0.62), (0.08, 0.68), (-0.08, 0.68), (-0.16, 0.62), (-0.44, 0.10)]
for sx in (-1, 1):
    L.prism(gus, 0.05, F @ T(sx * 0.23 - 0.025, 0, 0.09) @ R('Z', 90) @ R('X', 90), GREY, 0.012, 0.013)
    L.prism([(0, 0), (0.30, 0), (0.30, 0.04), (0.06, 0.36), (0, 0.36)], 0.045, F @ T(sx * 0.255, 0.0225, 0.09) @ S(sx, 1, 1) @ R('X', 90), GREY, 0.01)
L.cyl(F @ Vector((-0.34, 0, 0.58)), F @ Vector((0.34, 0, 0.58)), 0.08, STEEL, 18)
for sx in (-1, 1):
    L.cyl(F @ Vector((sx * 0.29, 0, 0.58)), F @ Vector((sx * 0.35, 0, 0.58)), 0.11, GUN, 6)
# pad: pressed 4 cm into the soil, a flat dish with a raised rim and six low radial ribs
L.lathe([(0.78, -0.06), (0.835, -0.03), (0.835, 0.055), (0.85, 0.06), (0.85, 0.135), (0.83, 0.155), (0.755, 0.155), (0.73, 0.095), (0.45, 0.075), (0.42, 0.105), (0.001, 0.115)], F, RUST, 44,
        kinds=[RUST, RUST, ORANGE, ORANGE, ORANGE, ORANGE, RUST, RUST, GREY, GREY])
for i in range(6):
    L.prism([(-0.745, 0.07), (-0.36, 0.07), (-0.36, 0.20), (-0.745, 0.125)], 0.06, F @ R('Z', i * 60 + 30) @ T(-0.03, 0, 0) @ R('Z', 90) @ R('X', 90), RUST, 0.012)
for i in range(12):
    L.bolt(F @ R('Z', i * 30 + 15) @ T(0, -0.792, 0.153), 0.022, 0.016)

hull, mech, leg = H.obj(), E.obj(), L.obj()
for o in (hull, mech, leg):
    print('PART', o.name, tris(o), 'tris', len(o.data.polygons))

LEGS = (50, 168, -90)
leg.matrix_world = R('Z', LEGS[0])
activate([leg])
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

# drop everything that cannot be seen from the playable side (az -125..125 for the engine, all round for the leg)
bpy.context.view_layer.update()
ring_ = lambda a0, a1, n, rs: [pol(a0 + (a1 - a0) * i / (n - 1), r, z) for i in range(n) for r, z in rs]
cull(mech, [hull, mech], ring_(-125, 125, 15, ((6.5, 0.4), (9, 1.7), (14, 4.5))))
cull(leg, [leg], [Vector((v.x * 0.8, v.y * 0.8, v.z)) for v in ring_(0, 330, 12, ((9, 0.4), (11, 2.0), (16, 6)))])
pack([hull], RES)
pack([mech, leg], RES)
maps = {}
if 'geo' not in A:
    bpy.ops.mesh.primitive_plane_add(size=60)      # ground, for contact occlusion only
    gp = bpy.context.object
    TXT = text_mask('HOMEWARD-7')
    mat = paint_material(TXT, (0.8, 23.0, 5.66 - DROP, 5.88 - DROP), bevel=0.014, ao=1.1, ao_small=0.10, drop=DROP, deep=1)
    # temporary extra legs so that the hull gets their occlusion as well
    maps['Rocket_Hull'] = bake([hull], mat, 'rocket_hull', RES, TMP, SPP)
    maps['Rocket_Mech'] = bake([mech, leg], mat, 'rocket_mech', RES, TMP, SPP)
    bpy.data.objects.remove(gp)

TURN = R('Z', 45)
for o in (hull, mech, leg):
    final_material(o, 'Rocket_Hull' if o is hull else 'Rocket_Mech')
    activate([o])
    o.matrix_world = TURN
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
# the three legs are nodes that share one mesh
leg.name = 'Rocket_Leg_0'
legs = [leg]
for i, az in enumerate(LEGS[1:], 1):
    c = bpy.data.objects.new('Rocket_Leg_%d' % i, leg.data)
    bpy.context.scene.collection.objects.link(c)
    c.rotation_euler.z = math.radians(az - LEGS[0])
    legs.append(c)
WAZ = -80  # weld azimuth in the nozzle frame
root = empty('Rocket')
for o in [hull, mech] + legs:
    o.parent = root
SW = 0.93  # just below the shoulder flange
weld = T(0, 0, -DROP) @ NM @ pol(WAZ, bell(SW) + 0.012, -SW)
print('RIM', min((T(0, 0, -DROP) @ NM @ pol(a, RX, -SE)).z for a in range(0, 360, 5)))
empty('Weld_Target', TURN @ weld, root)
empty('Engine_Marker', TURN @ pol(-4, 1.5, 3.45 - DROP), root)
print('WELD blender', TURN @ weld, 'axis', TURN @ PIV)
if 'geo' in A:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'rocket_geo.blend'))
else:
    export(os.path.join(OUT, 'rocket.glb'), maps, TMP, {'color': (RES, 72), 'orm': (RES // 2, 62), 'normal': (RES * 3 // 4, 76)})
