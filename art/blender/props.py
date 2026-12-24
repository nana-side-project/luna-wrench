"""Props around the work site: Toolbox, BatteryCase, ToolMat, Dish, Debris -> src/pilot/assets/props.glb

One shared 2048 px atlas ("Props") plus the emissive "LED_Cyan" material. Each root sits at its own origin on the
ground and faces -Y (glTF +Z).
Args: res=2048 spp=12, geo=1 (geometry only).
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_hard import *

A = args()
RES, SPP = int(A.get('res', 2048)), int(A.get('spp', 12))
TMP = A.get('tmp') or tempfile.mkdtemp()
reset()


# ------------------------------------------------------------------ small tool parts (all lie along local +X)
def wrench(B, M, L=0.36, k=STEEL, s=1.0):
    """Combination wrench lying in the XY plane."""
    w, h = 0.020 * s, 0.050 * s
    jaw = [(L - 0.02, w * 0.6), (L + h * 0.2, h * 0.85), (L + h * 1.25, h * 0.80), (L + h * 1.45, h * 0.42), (L + h * 0.62, h * 0.36), (L + h * 0.45, 0),
           (L + h * 0.62, -h * 0.36), (L + h * 1.45, -h * 0.42), (L + h * 1.25, -h * 0.80), (L + h * 0.2, -h * 0.85), (L - 0.02, -w * 0.6)]
    B.prism([(0.02, -w * 0.6)] + jaw[::-1] + [(0.02, w * 0.6)], 0.014 * s, M, k, 0.003)
    B.lathe([(0.022 * s, 0), (0.036 * s, 0.0), (0.038 * s, 0.003), (0.038 * s, 0.016 * s), (0.036 * s, 0.018 * s), (0.022 * s, 0.018 * s), (0.022 * s, 0)], M @ T(0, 0, -0.002), k, 14)


def socket(B, M, r=0.045, h=0.10, k=CHROME):
    B.lathe([(r * 0.9, 0), (r, 0.006), (r, h * 0.45), (r * 0.86, h * 0.5), (r * 0.86, h * 0.58), (r, h * 0.62), (r, h - 0.006), (r * 0.93, h), (r * 0.62, h), (r * 0.6, h * 0.6), (0.001, h * 0.6)],
            M, k, 18, cap0=True, kinds=[STEEL, STEEL, GUN, GUN, GUN, k, STEEL, STEEL, DARK, DARK])


def rod(B, M, L=0.4, r=0.035, k=STEEL):
    """Turned cylinder (piston, torque extension) along +X."""
    B.lathe([(r * 0.7, 0), (r, 0.01), (r, L * 0.22), (r * 0.8, L * 0.24), (r * 0.8, L * 0.32), (r, L * 0.34), (r, L * 0.8), (r * 1.12, L * 0.82), (r * 1.12, L * 0.97), (r, L), (r * 0.55, L), (r * 0.5, L * 0.9), (0.001, L * 0.9)],
            M @ R('Y', 90), k, 16, cap0=True, kinds=[k, k, GUN, CHROME, GUN, k, k, GUN, GUN, STEEL, DARK, DARK])


def screwdriver(B, M, L=0.24, k=PLASTIC):
    B.lathe([(0.012, 0), (0.019, 0.008), (0.017, 0.05), (0.020, 0.09), (0.010, 0.11)], M @ R('Y', 90), k, 10, cap0=True)
    B.cyl(M @ Vector((0.105, 0, 0)), M @ Vector((L, 0, 0)), 0.006, CHROME, 6)


def ratchet(B, M, L=0.34):
    B.cyl(M @ Vector((0, 0, 0)), M @ Vector((L * 0.45, 0, 0)), 0.018, RUBBER, 10)
    B.cyl(M @ Vector((L * 0.45, 0, 0)), M @ Vector((L, 0, 0)), 0.011, STEEL, 8)
    B.cyl(M @ Vector((L + 0.02, 0, -0.016)), M @ Vector((L + 0.02, 0, 0.018)), 0.034, STEEL, 14)


def drill(B, M):
    """Cordless drill lying on its side; body along +X."""
    B.lathe([(0.05, 0), (0.058, 0.02), (0.058, 0.17), (0.046, 0.20), (0.044, 0.22), (0.036, 0.225), (0.034, 0.27), (0.016, 0.30), (0.012, 0.30)], M @ R('Y', 90), PLASTIC, 16, cap0=True, cap1=True,
            kinds=[RUBBER, PLASTIC, PLASTIC, GUN, GUN, STEEL, STEEL, STEEL])
    B.cyl(M @ Vector((0.30, 0, 0)), M @ Vector((0.42, 0, 0)), 0.006, CHROME, 6)
    B.box((0.055, 0.17, 0.05), M @ T(0.075, -0.11, 0) @ R('Z', -10), RUBBER, 0.014)
    B.box((0.12, 0.06, 0.09), M @ T(0.085, -0.215, 0) @ R('Z', -10), PLASTIC, 0.012)
    B.box((0.02, 0.03, 0.03), M @ T(0.115, -0.07, 0), GUN, 0.005)


def gearbox(B, M, s=1.0):
    """Octagonal machined housing with a bore, the big part on the mat in the reference."""
    M = M @ S(s, s, s)
    h, c = 0.17, 0.09
    oc = [(-h + c, 0), (h - c, 0), (h, c), (h, 2 * h - c), (h - c, 2 * h), (-h + c, 2 * h), (-h, 2 * h - c), (-h, c)]
    B.prism(oc, 0.44, M @ T(0, 0.22, 0.01) @ R('X', 90), STEEL, 0.014)
    F = M @ T(0, -0.22, h + 0.01) @ R('X', 90)
    B.lathe([(0.145, 0), (0.145, 0.014), (0.135, 0.02), (0.11, 0.02), (0.105, 0.035), (0.082, 0.035), (0.075, 0.02), (0.07, 0.022), (0.055, 0.004), (0.001, 0.004)], F, STEEL, 28,
            kinds=[GUN, GUN, STEEL, STEEL, CHROME, STEEL, GUN, DARK, DARK])
    for i in range(8):
        B.bolt(F @ R('Z', i * 45 + 22.5) @ T(0.123, 0, 0.02), 0.010, 0.012)
    for x in (-1, 1):
        B.box((0.02, 0.26, 0.17), M @ T(x * h, 0.02, h + 0.01), GUN, 0.006, 0.006)
        B.box((0.012, 0.16, 0.09), M @ T(x * (h + 0.007), 0.02, h + 0.01), DARK, 0.004)
    B.box((0.16, 0.26, 0.018), M @ T(0, 0.02, 2 * h + 0.015), GREY, 0.006, 0.006)
    for x in (-1, 1):
        B.box((0.07, 0.36, 0.025), M @ T(x * 0.12, 0, 0.0125), GUN, 0.006)


# ------------------------------------------------------------------ toolbox: 1.36 x 0.66 m, open
B = Builder('Toolbox_Mesh', 5)
W, DP, HB, HL, t = 1.36, 0.66, 0.40, 0.26, 0.035


def tub(M, w, d, h, t, k, kin, b=0.03):
    """Open box made of a floor and four chamfered walls; interior faces use kind kin."""
    B.box((w, d, t), M @ T(0, 0, t / 2), k, b * 0.5)
    B.box((w - 2 * t, d - 2 * t, 0.01), M @ T(0, 0, t + 0.004), kin)
    for sy in (-1, 1):
        B.box((w, t, h), M @ T(0, sy * (d - t) / 2, h / 2), k, 0.012)
        B.box((w - 2 * t, 0.008, h - t - 0.03), M @ T(0, sy * (d / 2 - t - 0.003), h / 2), kin)
    for sx in (-1, 1):
        B.box((t, d, h), M @ T(sx * (w - t) / 2, 0, h / 2), k, 0.012)
        B.box((0.008, d - 2 * t, h - t - 0.03), M @ T(sx * (w / 2 - t - 0.003), 0, h / 2), kin)


tub(T(0, 0, 0.02), W, DP, HB, t, PLASTIC, DARK)
LID = T(0, DP / 2 - 0.005, 0.02 + HB + 0.012) @ R('X', 104) @ T(0, DP / 2 + 0.005, 0) @ R('X', 180)
# lid frame: local -Z is the outer top once opened, the hinge edge is the back
LID = T(0, DP / 2 + 0.01, HB + 0.045) @ R('X', -104) @ T(0, -DP / 2, 0) @ S(1, 1, -1) @ T(0, 0, -HL)
tub(LID, W, DP, HL, t, PLASTIC, GREY)
# corner guards, ribs, rim
for sx in (-1, 1):
    for sy in (-1, 1):
        for z, h in ((0.085, 0.13), (0.355, 0.11)):
            B.box((0.12, 0.12, h), T(sx * (W / 2 - 0.045), sy * (DP / 2 - 0.045), z), GUN if z < 0.2 else PLASTIC, 0.022)
        B.box((0.12, 0.12, 0.12), LID @ T(sx * (W / 2 - 0.045), sy * (DP / 2 - 0.045), 0.045), GUN, 0.022)
        B.box((0.10, 0.10, 0.10), LID @ T(sx * (W / 2 - 0.038), sy * (DP / 2 - 0.038), HL - 0.055), PLASTIC, 0.02)
    B.box((0.03, 0.30, 0.20), T(sx * (W / 2 + 0.006), 0, 0.22), GREY, 0.01, 0.006)          # side plates + handles
    B.tube([(sx * (W / 2 + 0.015), -0.11, 0.27), (sx * (W / 2 + 0.07), -0.11, 0.25), (sx * (W / 2 + 0.07), 0.11, 0.25), (sx * (W / 2 + 0.015), 0.11, 0.27)], 0.014, RUBBER, 8, 0.03, 3)
B.box((W + 0.03, 0.05, 0.045), T(0, -DP / 2 - 0.004, 0.395), PLASTIC, 0.014)
B.box((W + 0.03, 0.05, 0.045), LID @ T(0, -DP / 2 - 0.004, HL - 0.025), PLASTIC, 0.014)
for x in (-0.40, -0.13, 0.13, 0.40):
    B.box((0.055, 0.03, 0.26), T(x, -DP / 2 - 0.006, 0.20), PLASTIC, 0.01)
    B.box((0.055, 0.5, 0.03), LID @ T(x, 0, -0.006), PLASTIC, 0.01)
    B.box((0.055, 0.03, 0.2), T(x, DP / 2 + 0.006, 0.20), PLASTIC, 0.01)
for x in (-0.40, 0.40):                                                     # latches
    B.box((0.13, 0.03, 0.17), T(x, -DP / 2 - 0.028, 0.335), GUN, 0.01, 0.006)
    B.box((0.085, 0.025, 0.13), T(x, -DP / 2 - 0.05, 0.325) @ R('X', 12), STEEL, 0.008)
    B.cyl((x - 0.055, -DP / 2 - 0.045, 0.40), (x + 0.055, -DP / 2 - 0.045, 0.40), 0.011, STEEL, 8)
    B.box((0.10, 0.03, 0.08), LID @ T(x, -DP / 2 - 0.02, HL - 0.05), GUN, 0.01)
for sx in (-1, 1):                                                          # front carry handle
    B.box((0.05, 0.05, 0.09), T(sx * 0.15, -DP / 2 - 0.028, 0.27), GUN, 0.01)
B.tube([(-0.15, -DP / 2 - 0.045, 0.27), (-0.15, -DP / 2 - 0.085, 0.215), (0.15, -DP / 2 - 0.085, 0.215), (0.15, -DP / 2 - 0.045, 0.27)], 0.019, RUBBER, 10, 0.03, 3)
B.box((0.22, 0.012, 0.055), T(0, -DP / 2 - 0.013, 0.345), STEEL, 0.004, 0.0045)       # name plate
for x in (-0.45, 0, 0.45):                                                  # hinges
    B.cyl((x - 0.07, DP / 2 + 0.018, HB + 0.03), (x + 0.07, DP / 2 + 0.018, HB + 0.03), 0.017, STEEL, 10)
# lid interior: pressed panel with slots, strap, clip-in tools
B.box((0.42, 0.46, 0.02), LID @ T(-0.42, 0, 0.055), GREY, 0.01, 0.006)
for x in (-0.50, -0.42, -0.34):
    B.box((0.03, 0.34, 0.012), LID @ T(x, 0, 0.066), DARK, 0.004)
B.box((0.72, 0.46, 0.02), LID @ T(0.22, 0, 0.055), GUN, 0.01, 0.006)
for i in range(4):
    wrench(B, LID @ T(-0.02 + i * 0.13, 0.17, 0.075) @ R('Z', -90), 0.22 + 0.03 * i, STEEL, 0.9)
B.box((0.66, 0.05, 0.02), LID @ T(0.22, 0.05, 0.095), RUBBER, 0.006)
# contents: inner tray, drill, extension pieces, sockets, cable coil
B.box((W - 0.12, DP - 0.12, 0.26), T(0, 0, 0.19), GUN)
B.M = T(0, 0, 0.055)                                                         # heaped a little above the rim
tr = T(0.30, 0.10, 0.27)
for M, w, d in ((tr, 0.62, 0.32),):
    B.box((w, d, 0.012), M, PLASTIC)
    for s in (-1, 1):
        B.box((w, 0.014, 0.12), M @ T(0, s * d / 2, 0.06), PLASTIC, 0.004)
        B.box((0.014, d, 0.12), M @ T(s * w / 2, 0, 0.06), PLASTIC, 0.004)
    B.box((0.012, d, 0.10), M @ T(-0.06, 0, 0.05), PLASTIC)
    B.box((0.35, 0.012, 0.10), M @ T(0.13, 0.03, 0.05), PLASTIC)
for i in range(5):
    socket(B, tr @ T(-0.02 + i * 0.07, 0.10, 0.01), 0.020 + 0.003 * i, 0.10 + 0.012 * i)
for i in range(3):
    screwdriver(B, tr @ T(-0.01, -0.12 + i * 0.05, 0.06 + 0.012 * i) @ R('Y', -8) @ R('Z', 6 * i - 6), 0.30, (PLASTIC, RUBBER, RUST)[i])
B.box((0.36, 0.2, 0.17), T(-0.42, 0.19, 0.33), PLASTIC, 0.02, 0.008)      # small power unit standing in the box
B.box((0.2, 0.02, 0.05), T(-0.42, 0.085, 0.34), DARK, 0.006)
for x in (-0.53, -0.31):
    socket(B, T(x, 0.19, 0.41), 0.045, 0.12)
drill(B, T(-0.10, 0.02, 0.35) @ R('Z', 160) @ R('X', 14))
rod(B, T(-0.58, -0.10, 0.44) @ R('Z', -14) @ R('Y', 12), 0.46, 0.050, STEEL)
rod(B, T(-0.12, -0.22, 0.38) @ R('Z', 5) @ R('Y', 4), 0.42, 0.030, GUN)
ratchet(B, T(0.05, -0.17, 0.415) @ R('Z', 14), 0.42)
wrench(B, T(0.14, -0.24, 0.40) @ R('Z', 6) @ R('Y', -5), 0.38)
wrench(B, T(-0.45, -0.24, 0.40) @ R('Z', -4) @ R('X', 20), 0.30)
wrench(B, T(0.42, -0.10, 0.415) @ R('Z', 200) @ R('X', -15), 0.30, BRASS)
for r, z in ((0.10, 0.36), (0.095, 0.385), (0.10, 0.41)):
    B.tube([(0.50 + r * math.cos(TAU * i / 14), -0.17 + r * math.sin(TAU * i / 14), z) for i in range(15)], 0.012, (RUBBER, PLASTIC, RUBBER)[int(z * 100) % 3], 6, caps=False)
for i in range(16):                                                         # loose bits
    x, y = B.rng.uniform(-0.6, 0.6), B.rng.uniform(-0.28, 0.0)
    B.cyl((x, y, 0.32), (x + B.rng.uniform(-0.08, 0.08), y + B.rng.uniform(-0.05, 0.05), 0.35), B.rng.uniform(0.014, 0.03), B.rng.choice([STEEL, GUN, BRASS, RUBBER]), 8)
B.M = Matrix.Identity(4)
box_b = B

# ------------------------------------------------------------------ battery case 0.62 x 0.40 x 0.42
B = Builder('BatteryCase_Mesh', 6)
B.box((0.60, 0.38, 0.25), T(0, 0, 0.155), PLASTIC, 0.035)
B.box((0.60, 0.38, 0.13), T(0, 0, 0.352), PLASTIC, 0.035)
B.box((0.575, 0.355, 0.04), T(0, 0, 0.283), DARK)
for sx in (-1, 1):
    for sy in (-1, 1):
        for z in (0.07, 0.375):
            B.box((0.09, 0.09, 0.10), T(sx * 0.268, sy * 0.158, z), GUN, 0.018)
        B.box((0.07, 0.07, 0.04), T(sx * 0.24, sy * 0.13, 0.02), RUBBER, 0.01)
        B.bolt(T(sx * 0.268, sy * 0.2035, 0.375) @ R('X', 90 * sy), 0.011, 0.008)
    for z, h in ((0.155, 0.27), (0.352, 0.15)):                             # wrap-around straps
        B.box((0.075, 0.405, h), T(sx * 0.165 - 0.02, 0, z), RUBBER, 0.012)
    B.box((0.055, 0.03, 0.10), T(sx * 0.165 - 0.02, -0.21, 0.283), STEEL, 0.008)
    B.tube([(sx * 0.12, -0.0, 0.41), (sx * 0.12, 0, 0.475), (sx * 0.26, 0, 0.475), (sx * 0.26, 0, 0.41)], 0.014, GUN, 8, 0.03, 3)
B.tube([(-0.19, -0.10, 0.41), (-0.19, -0.10, 0.49), (0.19, -0.10, 0.49), (0.19, -0.10, 0.41)], 0.018, RUBBER, 10, 0.04, 4)
B.box((0.115, 0.022, 0.27), T(0.055, -0.198, 0.19), DARK, 0.008)
B.box((0.10, 0.014, 0.05), T(-0.055, -0.197, 0.36), RUST, 0.004)
B.box((0.09, 0.012, 0.11), T(-0.235, -0.194, 0.17), GREY, 0.004, 0.005)
B.box((0.09, 0.012, 0.13), T(0.245, -0.194, 0.20), GREY, 0.004, 0.005)
for sx in (-1, 1):                                                          # cable sockets left and right
    B.lathe([(0.055, 0), (0.055, 0.03), (0.042, 0.035), (0.042, 0.07), (0.03, 0.075), (0.001, 0.075)], T(sx * 0.30, 0, 0.12) @ R('Y', 90 * sx), GUN, 14)
batt_b = B
Q = Builder('BatteryCase_LED', 7)
for i in range(5):
    Q.box((0.062, 0.010, 0.022), T(0.055, -0.211, 0.10 + i * 0.043), LED, 0.003)
led_b = Q

# ------------------------------------------------------------------ mat 2.2 x 1.35 m with loose tools
B = Builder('ToolMat_Mesh', 8)
rg = B.rng
ph = [rg.uniform(0, 6) for _ in range(8)]
MW, MD, nx, ny = 2.2, 1.35, 44, 27


def cloth(u, v):
    """Wrinkled sheet; the right edge and the front-right corner are folded up."""
    x, y = (u - 0.5) * MW, (v - 0.5) * MD
    e = max(0, abs(u - 0.5) * 2 - 0.72) / 0.28
    e2 = max(0, abs(v - 0.5) * 2 - 0.70) / 0.30
    z = 0.012 + 0.010 * (1 + math.sin(x * 7 + ph[0] + 2 * math.sin(y * 3))) * (0.3 + e + e2) + 0.016 * e * (1 + math.sin(y * 13 + ph[1])) + 0.014 * e2 * (1 + math.sin(x * 11 + ph[2]))
    f = max(0, (u - 0.80) / 0.20)
    z += 0.085 * f * f * max(0, math.sin(y * 5.2 + ph[3] + 3.3 * f)) + 0.05 * math.sin(math.pi * min(1, f * 1.2)) * max(0, math.sin(y * 4 + 1))
    x -= 0.10 * f * f * (1 + 0.5 * math.sin(y * 6))
    return Vector((x + 0.02 * math.sin(y * 9 + ph[4]), y + 0.025 * math.sin(x * 6 + ph[5]), max(z, 0.008)))


V, F = [cloth(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)], []
for j in range(ny):
    for i in range(nx):
        a = j * (nx + 1) + i
        F.append(([a, a + 1, a + nx + 2, a + nx + 1], [((i + p) * MW / nx, (j + q) * MD / ny) for p, q in ((0, 0), (1, 0), (1, 1), (0, 1))], 'f', CLOTH, 0.4, (MW, MD, 0.0)))
B.uvs = 0.55
B._add(V, F, T())
B.uvs = 0.8
edge_pts = [cloth(i / 40, 0) for i in range(41)] + [cloth(1, j / 24) for j in range(1, 25)] + [cloth(1 - i / 40, 1) for i in range(1, 41)] + [cloth(0, 1 - j / 24) for j in range(1, 25)]
B.tube([p + Vector((0, 0, 0.002)) for p in edge_pts], 0.011, CLOTH, 5, 0, 1, caps=False)     # hem
B.uvs = 1.0
gearbox(B, T(-0.10, 0.10, 0.02) @ R('Z', 34), 1.0)
socket(B, T(-0.62, 0.18, 0.02), 0.075, 0.20, STEEL)
socket(B, T(0.28, 0.30, 0.02), 0.065, 0.24, STEEL)
socket(B, T(-0.45, 0.34, 0.02), 0.045, 0.12)
rod(B, T(-0.85, -0.22, 0.075) @ R('Z', -8), 0.52, 0.052, BRASS)
rod(B, T(-0.02, -0.36, 0.06) @ R('Z', 22), 0.62, 0.036, GUN)
rod(B, T(0.40, 0.02, 0.06) @ R('Z', 9), 0.38, 0.042, STEEL)
B.box((0.12, 0.12, 0.09), T(0.80, 0.09, 0.07) @ R('Z', 9), GUN, 0.02, 0.007)
wrench(B, T(-0.35, -0.48, 0.03) @ R('Z', 10), 0.40, STEEL, 1.2)
wrench(B, T(0.30, -0.20, 0.03) @ R('Z', -20), 0.34, STEEL, 1.1)
wrench(B, T(-0.80, -0.42, 0.03) @ R('Z', 28), 0.30, STEEL, 1.0)
ratchet(B, T(0.05, 0.48, 0.045) @ R('Z', -10), 0.40)
screwdriver(B, T(0.52, -0.42, 0.04) @ R('Z', 35), 0.30)
drill(B, T(-0.98, 0.32, 0.075) @ R('Z', -25))
for i in range(14):                                                         # nuts, bolts
    B.bolt(T(rg.uniform(-0.9, 0.7), rg.uniform(-0.55, 0.5), 0.022) @ R('Z', rg.uniform(0, 60)), rg.uniform(0.016, 0.028), rg.uniform(0.014, 0.03), rg.choice([STEEL, BRASS, GUN]))
mat_b = B

# ------------------------------------------------------------------ dish antenna: 3 m reflector on a tripod, 3.6 m tall
B = Builder('Dish_Mesh', 9)
B.uvs = 0.32
DR, FOC = 1.5, 1.25
TILT = T(0, 0, 2.05) @ R('Z', 28) @ R('X', 42)      # local +Z = boresight, looking up to the front right
pz = lambda r: r * r / (4 * FOC)
pr = [0.001, 0.25, 0.5, 0.8, 1.1, 1.33, DR]
sheet = [(r, pz(r) + 0.14) for r in pr]
B.lathe(sheet[::-1], TILT, DISH, 48, kinds=[DISH, GREY, DISH, DISH, DISH, GREY])
B.uvs = 0.2
B.lathe([(r, z - 0.03) for r, z in sheet], TILT, GREY, 48)
B.uvs = 0.32
B.lathe([(DR - 0.005, pz(DR) + 0.105), (DR + 0.03, pz(DR) + 0.11), (DR + 0.03, pz(DR) + 0.15), (DR - 0.005, pz(DR) + 0.155)], TILT, STEEL, 48)
for i in range(16):                                                         # ribs in front and behind, rim lugs
    M = TILT @ R('Z', i * 22.5)
    for a, b in zip(pr[1:], pr[2:]):
        p0, p1 = Vector((0, -a, pz(a) + 0.146)), Vector((0, -b, pz(b) + 0.146))
        B.box((0.022, 0.016, (p1 - p0).length), M @ frame(p0, p1) @ T(0, 0, (p1 - p0).length / 2), GUN)
        if i % 2 == 0:
            q0, q1 = Vector((0, -a, pz(a) + 0.07)), Vector((0, -b, pz(b) + 0.085))
            B.box((0.03, 0.08, (q1 - q0).length), M @ frame(q0, q1) @ T(0, 0, (q1 - q0).length / 2), STEEL)
    if i % 2 == 0:
        B.box((0.09, 0.08, 0.11), M @ T(0, -DR - 0.05, pz(DR) + 0.13), GUN, 0.015)
        B.cyl(M @ Vector((0, -DR - 0.05, pz(DR) + 0.16)), M @ Vector((0, -DR - 0.05, pz(DR) + 0.25)), 0.03, STEEL, 8)
for r in (0.55, 1.05):                                                      # hoops on the reflector
    B.tube([TILT @ pol(a, r, pz(r) + 0.15) for a in range(0, 361, 15)], 0.013, GUN, 5, caps=False)
FP = 1.32                                                                   # feed on four struts
for i in range(4):
    B.cyl(TILT @ R('Z', 45 + i * 90) @ Vector((0, -1.18, pz(1.18) + 0.15)), TILT @ R('Z', 45 + i * 90) @ Vector((0, -0.10, FP)), 0.022, STEEL, 7)
B.lathe([(0.05, FP - 0.18), (0.13, FP - 0.10), (0.13, FP + 0.10), (0.17, FP + 0.12), (0.17, FP + 0.2), (0.09, FP + 0.27), (0.001, FP + 0.28)], TILT, GUN, 16, cap0=True, kinds=[BRASS, STEEL, GUN, GUN, WHITE, WHITE])
B.lathe([(0.17, 0.14), (0.15, 0.22), (0.07, 0.30), (0.05, 0.45), (0.001, 0.46)], TILT, GUN, 14)
# hub, yoke, mast
B.lathe([(0.12, -0.42), (0.26, -0.38), (0.34, -0.10), (0.34, 0.10), (0.24, 0.13)], TILT, STEEL, 20, cap0=True, kinds=[GUN, GREY, STEEL, GUN])
for i in range(8):
    B.cyl(TILT @ R('Z', i * 45) @ Vector((0, -0.32, -0.05)), TILT @ R('Z', i * 45) @ Vector((0, -1.0, pz(1.0) + 0.07)), 0.018, STEEL, 6)
for sx in (-1, 1):
    B.box((0.08, 0.34, 0.75), T(0, 0, 1.80) @ R('Z', 28) @ T(sx * 0.40, 0, 0), WHITE, 0.03, 0.01)
    B.cyl(T(0, 0, 2.0) @ R('Z', 28) @ Vector((sx * 0.30, 0, 0)), T(0, 0, 2.0) @ R('Z', 28) @ Vector((sx * 0.50, 0, 0)), 0.13, GUN, 14)
B.box((0.95, 0.42, 0.14), T(0, 0, 1.45) @ R('Z', 28), GREY, 0.03, 0.01)
B.lathe([(0.26, 0.78), (0.26, 0.9), (0.19, 0.95), (0.19, 1.25), (0.30, 1.28), (0.30, 1.40)], T(), STEEL, 20, kinds=[GUN, GUN, STEEL, GUN, GUN])
B.lathe([(0.85, 0.0), (0.80, 0.10), (0.42, 0.74), (0.34, 0.80), (0.001, 0.81)], T(), WHITE, 8, kinds=[GUN, WHITE, GREY, GREY])   # angular pedestal
for i in range(8):
    M = R('Z', 22.5 + i * 45)
    if i % 2:
        B.box((0.24, 0.06, 0.30), M @ T(0, -0.60, 0.34) @ R('X', -29), GREY, 0.012, 0.009)
for i in range(3):                                                          # tripod
    M = R('Z', 30 + i * 120)
    top_, ft = M @ Vector((0, -0.24, 1.28)), M @ Vector((0, -1.55, 0.05))
    B.cyl(top_, top_.lerp(ft, 0.55), 0.055, STEEL, 10)
    B.cyl(top_.lerp(ft, 0.53), top_.lerp(ft, 0.60), 0.075, ORANGE, 10)
    B.cyl(top_.lerp(ft, 0.60), ft, 0.036, CHROME, 8)
    B.cyl(M @ Vector((0, -0.30, 0.62)), top_.lerp(ft, 0.56), 0.022, GUN, 6)
    B.lathe([(0.20, 0), (0.22, 0.02), (0.20, 0.05), (0.07, 0.07), (0.06, 0.13), (0.001, 0.14)], T(ft.x, ft.y, 0), GUN, 14)
B.tube(smooth_path([TILT @ Vector((0.2, 0.1, -0.3)), Vector((0.45, 0.35, 1.5)), Vector((0.55, 0.6, 0.8)), Vector((0.8, 0.95, 0.05)), Vector((1.6, 1.2, 0.03))], 0.12), 0.025, RUBBER, 6, 0, 1)
B.tube(smooth_path([Vector((-0.3, -0.25, 1.35)), Vector((-0.5, -0.45, 1.0)), Vector((-0.42, -0.5, 0.6))], 0.12), 0.02, RUBBER, 6, 0, 1)
dish_b = B

# ------------------------------------------------------------------ debris: crates and torn panels, about 5 x 3 m
B = Builder('Debris_Mesh', 10)
B.uvs = 0.36
rg = B.rng


def crate(M, s, k=WHITE, lid=GREY):
    w, d, h = s
    B.box(s, M @ T(0, 0, h / 2), k, 0.04, 0.011)
    for sx in (-1, 1):
        for sy in (-1, 1):
            B.box((0.09, 0.09, h + 0.03), M @ T(sx * (w / 2 - 0.03), sy * (d / 2 - 0.03), h / 2), GUN, 0.015)
    B.box((w * 0.55, 0.03, h * 0.45), M @ T(0, -d / 2 - 0.008, h * 0.52), lid, 0.01, 0.008)
    B.box((w * 0.7, d * 0.6, 0.04), M @ T(0, 0, h + 0.012), lid, 0.012, 0.009)
    for x in (-0.25, 0.25):
        B.cyl(M @ Vector((w * x, 0, h + 0.02)), M @ Vector((w * x, 0, h + 0.13)), 0.05, GUN, 10)
    B.tube([M @ Vector((-w * 0.18, -d / 2, h * 0.85)), M @ Vector((-w * 0.18, -d / 2 - 0.07, h * 0.85)), M @ Vector((w * 0.18, -d / 2 - 0.07, h * 0.85)), M @ Vector((w * 0.18, -d / 2, h * 0.85))], 0.014, STEEL, 6, 0.03, 2)


crate(T(-1.75, 0.15, -0.10) @ R('Z', 18) @ R('Y', -11), (1.05, 0.8, 0.72))
crate(T(-0.70, 0.55, -0.05) @ R('Z', -12) @ R('X', 6), (0.8, 0.7, 0.55), GREY, WHITE)
crate(T(1.75, 0.10, -0.12) @ R('Z', -24) @ R('Y', 13), (0.95, 0.75, 0.6))
crate(T(-0.95, -0.55, -0.03) @ R('Z', 40), (0.5, 0.42, 0.34), ORANGE)
# torn hull panels standing in the dust
B.box((0.85, 0.07, 1.25), T(0.35, 0.35, 0.50) @ R('Z', 14) @ R('X', -17) @ R('Y', 9), WHITE, 0.02, 0.013)
B.box((0.30, 0.05, 0.45), T(0.35, 0.29, 0.55) @ R('Z', 14) @ R('X', -17) @ R('Y', 9), GREY, 0.012, 0.009)
B.box((0.62, 0.07, 1.05), T(1.12, 0.50, 0.42) @ R('Z', -10) @ R('X', 9) @ R('Y', -4), GREY, 0.02, 0.012)
B.prism([(0, 0), (1.3, 0.05), (1.15, 0.45), (0.85, 0.62), (0.6, 0.55), (0.1, 0.8)], 0.05, T(0.0, -0.75, 0.02) @ R('X', 7) @ R('Z', 8), WHITE, 0.012, 0.012)
B.prism([(0, 0), (0.9, -0.05), (0.8, 0.5), (0.35, 0.42), (0.05, 0.6)], 0.04, T(-2.4, -0.7, 0.03) @ R('Y', -8) @ R('Z', -20), ORANGE, 0.010, 0.011)
for i in range(9):                                                          # struts and pipes
    a = Vector((rg.uniform(-1.9, 1.7), rg.uniform(-0.7, 0.4), rg.uniform(0.02, 0.45)))
    b = a + Vector((rg.uniform(-0.8, 0.8), rg.uniform(-0.5, 0.5), 0))
    b.z = 0.03
    B.cyl(a, b, rg.uniform(0.016, 0.035), rg.choice([STEEL, GUN, RUST]), 7)
for i in range(16):
    s = rg.uniform(0.06, 0.18)
    B.box((s * rg.uniform(0.8, 2), s, s * 0.6), T(rg.uniform(-2.3, 2.2), rg.uniform(-0.95, 0.5), s * 0.2) @ R('Z', rg.uniform(0, 180)) @ R('X', rg.uniform(-25, 25)), rg.choice([GREY, GUN, WHITE, RUST]), 0.012, 0.006)
B.tube(smooth_path([Vector((-0.4, 0.3, 0.6)), Vector((-0.1, 0.05, 0.12)), Vector((0.35, -0.2, 0.03)), Vector((0.9, -0.1, 0.03)), Vector((1.4, -0.35, 0.04))], 0.1), 0.022, RUBBER, 6, 0, 1)
B.lathe([(0.02, 0.0), (0.22, 0.06), (0.30, 0.20), (0.30, 0.55), (0.22, 0.69), (0.02, 0.75)], T(0.75, -0.42, 0.24) @ R('Z', 35) @ R('Y', 90) @ T(0, 0, -0.38), STEEL, 18, kinds=[GUN, STEEL, DISH, STEEL, GUN])
deb_b = B

# ------------------------------------------------------------------ assemble
parts = {'Toolbox': [box_b], 'BatteryCase': [batt_b, led_b], 'ToolMat': [mat_b], 'Dish': [dish_b], 'Debris': [deb_b]}
obs, xs = {}, {}
for i, (n, bs) in enumerate(parts.items()):
    obs[n] = [b.obj() for b in bs]
    xs[n] = (i - 2) * 14.0                     # far apart while baking, so they do not occlude each other
dome = lambda rs: [pol(a, r, z) for a in range(0, 360, 30) for r, z in rs]
obs['Toolbox'][0].data.transform(T(0, 0, -0.02))          # corner feet on the ground
led = obs['BatteryCase'][1]
for n, os_ in obs.items():
    near = n in ('Toolbox', 'BatteryCase', 'ToolMat')
    cull(os_[0], os_[:1], dome(((2.2, 0.4), (3, 1.7), (2.5, 3.5)) if near else ((7, 0.6), (9, 3), (9, 7))))
    os_[0].location.x = xs[n]
bpy.context.view_layer.update()
main = [o[0] for o in obs.values()]
pack(main, RES)
maps = {}
if 'geo' not in A:
    bpy.ops.mesh.primitive_plane_add(size=120)
    gp = bpy.context.object
    gp.location.z = -0.002
    mat = paint_material(None, bevel=0.005, ao=0.35, ao_small=0.035)
    mat.node_tree.nodes['UBER'].inputs['Scale'].default_value = 2.6
    maps['Props'] = bake(main, mat, 'props', RES, TMP, SPP)
    bpy.data.objects.remove(gp)
for n, os_ in obs.items():
    r = empty(n)
    for o in os_:
        o.location = (0, 0, 0)
        final_material(o, 'LED_Cyan' if o is led else 'Props')
        o.parent = r
    if n == 'BatteryCase':
        empty('Battery_CableL', (-0.38, 0, 0.12), r)
        empty('Battery_CableR', (0.38, 0, 0.12), r)
if 'geo' in A:
    for i, n in enumerate(obs):
        bpy.data.objects[n].location.x = (-1.3, 0.5, 0.2, 3.5, 6.5)[i]
    bpy.data.objects['Dish'].location.y = bpy.data.objects['Debris'].location.y = 5
    bpy.data.objects['ToolMat'].location.y = -1.4
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'props_geo.blend'))
else:
    export(os.path.join(OUT, 'props.glb'), maps, TMP, {'color': (RES, 62), 'orm': (RES // 2, 60), 'normal': (RES * 3 // 4, 72)}, emissive={'LED_Cyan': (0.06, 0.72, 1.0)})
