"""The four parts Bolt digs up and carries, and the work lamp beside the rocket -> src/assets/models/parts.glb

Every object stands on its own origin exactly as the game places it: the parts are centred on what Bolt holds, the lamp head
turns about its centre and looks along -Y (+Z in glTF), the stand's origin is the soil below the head (HEAD_Z).
Args: res=1024 spp=16, geo=1, out=dir, tmp=dir.
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_game import *

A = args()
RES, SPP = int(A.get('res', 1024)), int(A.get('spp', 16))
TMP = A.get('tmp') or tempfile.mkdtemp()
os.makedirs(TMP, exist_ok=True)
reset()
HEAD_Z = 2.5
I = T()

P = [Shape(n, 60 + i) for i, n in enumerate(('Pump', 'Antenna', 'Core', 'Igniter', 'Lamp_Head', 'Lamp_Stand'))]
pump(P[0], I)
LAMP = antenna(P[1], I)
SCREEN = core(P[2], I)
TIP = igniter(P[3], I)

# lamp head: orange housing with cooling fins, a deep hood and a guard; the lens (0.38 x 0.26 m at y = -0.155) is added by lamp.ts
L = P[4]
L.box((0.46, 0.26, 0.34), T(0, 0.0, 0), ORANGE, 0.035, 0.008)
for i in range(6):
    L.box((0.36, 0.07, 0.016), T(0, 0.155, -0.11 + i * 0.044), GUN, 0.004)
for s in (-1, 1):
    L.box((0.045, 0.10, 0.36), T(s * 0.215, -0.145, 0), GUN, 0.010, 0.006)
    L.box((0.47, 0.10, 0.045), T(0, -0.145, s * 0.155), GUN, 0.010, 0.006)
    for z in (-1, 1):
        L.box((0.075, 0.06, 0.075), T(s * 0.21, -0.165, z * 0.15), RUBBER, 0.018)
        L.bolt(T(s * 0.21, -0.196, z * 0.15) @ R('X', 90), 0.014, 0.008, STEEL)
L.box((0.39, 0.012, 0.27), T(0, -0.134, 0), DARK, 0.0)
for x in (-0.065, 0.065):
    L.cyl((x, -0.182, -0.135), (x, -0.182, 0.135), 0.007, STEEL, 6, ch=0)
for i in range(3):  # visor
    L.box((0.44 - 0.03 * i, 0.07, 0.014), T(0, -0.21 - 0.055 * i, 0.185 - 0.012 * i), GUN, 0.004)
for s in (-1, 1):   # yoke
    L.lathe([(0.055, 0), (0.055, 0.03), (0.04, 0.045), (0.025, 0.045), (0.02, 0.03), (0.001, 0.03)], T(s * 0.23, 0.02, 0) @ R('Y', s * 90), GUN, 16)
    L.box((0.022, 0.06, 0.29), T(s * 0.285, 0.02, -0.12), GREY, 0.006, 0.006)
L.box((0.59, 0.06, 0.024), T(0, 0.02, -0.262), GREY, 0.006, 0.006)
L.tube([(0.10, 0.17, -0.06), (0.10, 0.24, -0.08), (0.10, 0.22, -0.30), (0.02, 0.06, -0.33)], 0.014, RUBBER, 6, 0.06, 4)

# stand: tripod with sliding legs, centre column and a small power pack
B = P[5]
B.cyl((0, 0, 1.50), (0, 0, HEAD_Z - 0.22), 0.035, STEEL, 12)
B.lathe([(0.03, -0.30), (0.055, -0.29), (0.055, -0.25), (0.03, -0.235)], T(0, 0, HEAD_Z), GUN, 14, cap1=True)
B.lathe([(0.04, 1.78), (0.09, 1.79), (0.10, 1.82), (0.10, 1.92), (0.06, 1.95), (0.036, 1.96)], I, GUN, 16, kinds=[GUN, ORANGE, ORANGE, GUN, GUN])
B.lathe([(0.03, 1.02), (0.06, 1.03), (0.06, 1.10), (0.036, 1.12), (0.025, 1.50)], I, GUN, 12, cap0=True)
for i in range(3):
    a = 90 + math.degrees(i * 2.094 + 0.4)
    top, foot = pol(a, 0.09, 1.86), pol(a, 0.66, 0.02)
    for s in (-1, 1):
        o = pol(a + 90, s * 0.024, 0)
        B.cyl(top + o, top.lerp(foot, 0.56) + o, 0.015, GREY, 8)
    B.box((0.09, 0.05, 0.07), frame(top.lerp(foot, 0.55), foot), GUN, 0.010, 0.006)
    B.cyl(top.lerp(foot, 0.30), top.lerp(foot, 0.98), 0.017, STEEL, 8)
    B.lathe([(0.001, -0.10), (0.03, -0.03), (0.065, 0.0), (0.065, 0.018), (0.03, 0.035), (0.001, 0.05)], T(*foot), RUBBER, 12)
    B.cyl(top.lerp(foot, 0.42), pol(a, 0.05, 1.07), 0.009, GUN, 6, ch=0)
    B.cyl(top - pol(a + 90, 0.05, 0), top + pol(a + 90, 0.05, 0), 0.022, GUN, 8)
M = T(0.0, 0.0, 0.62)
B.box((0.30, 0.18, 0.24), M, ORANGE, 0.025, 0.007)
for s in (-1, 1):
    B.box((0.035, 0.20, 0.26), M @ T(s * 0.12, 0, 0), GUN, 0.012, 0.006)
B.box((0.10, 0.012, 0.07), M @ T(0, -0.093, 0.03), DARK, 0.004)
B.cyl((0, 0, 0.74), (0, 0, 1.04), 0.012, STEEL, 6, ch=0)
B.tube(smooth_path([(0.08, 0.09, 0.66), (0.14, 0.16, 0.85), (0.10, 0.12, 1.25), (0.05, 0.05, 1.7), (0.09, 0.10, 2.0), (0.02, 0.05, 2.18)], 0.07), 0.013, RUBBER, 5, 0, 1)

obs = [b.obj() for b in P]
for i, o in enumerate(obs):
    o.location = (i * 4, 0, 0)     # apart, so that they do not shade one another while baking
    print('PART', o.name, tris(o))
pack_tight(obs, RES)
maps = {}
if 'geo' not in A:
    game_paint(ground=-0.55, core=(-2, -1))
    mat = paint_material(None, bevel=0.007, ao=0.35, ao_small=0.045, deep=1)
    mat.node_tree.nodes['UBER'].inputs['Scale'].default_value = 1.45
    maps['Parts'] = bake(obs, mat, 'parts', RES, TMP, SPP)
for o in obs:
    o.location = (0, 0, 0)
    final_material(o, 'Parts')
root = empty('Parts_Root')
leds = {1: ('LED_Red', led_mesh('Antenna_Lamp', [('ball', LAMP, 0.065)])), 2: ('LED_Cyan', led_mesh('Core_Screen', [('quad', SCREEN @ T(0, 0.003, 0), 0.40, 0.22)])),
        3: ('LED_Cyan', led_mesh('Igniter_Tip', [('ball', TIP, 0.08)]))}
for i, o in enumerate(obs):
    n = o.name
    o.name = n + '_Mesh'
    g = empty(n, parent=root)
    o.parent = g
    if i in leds:
        final_material(leds[i][1], leds[i][0])
        leds[i][1].parent = g
if 'geo' in A:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'parts_geo.blend'))
else:
    export(os.path.join(GAME_OUT, 'parts.glb'), maps, TMP, {'color': (RES, 70), 'orm': (RES // 2, 55), 'normal': (RES // 2, 72)},
           emissive={'LED_Red': (1, 0.2, 0.1), 'LED_Cyan': (0.2, 0.8, 1)})
