"""The rabbit rock once more, coarse: what the iron sand on Bolt's back becomes while he waits in puzzle 3 (src/fx/sand-ears.ts).

    blender -b --factory-startup -P art/blender/game_small_rabbit.py -- [tris=300]

Reads the finished node Rabbit out of src/assets/models/landmarks.glb, so run it after game_landmarks.py, and writes
src/world/small-rabbit.ts: nothing is baked and no asset pack grows. What lies under the soil is cut away; the frame stays
the big rock's own (metres, y up, its foot at the origin).
"""
import base64
import os
import sys

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
OPT = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
TRIS = int(OPT.get('tris', 300))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'src/assets/models/landmarks.glb'))
ob = bpy.data.objects['Rabbit']
bm = bmesh.new()
bm.from_mesh(ob.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
# Blender has z up. A little of the foot stays, for soil that is not level.
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, -0.6), plane_no=(0, 0, 1), clear_inner=True)
bmesh.ops.triangulate(bm, faces=bm.faces)
me = bpy.data.meshes.new('small')
bm.to_mesh(me)
small = bpy.data.objects.new('small', me)
bpy.context.scene.collection.objects.link(small)
bpy.context.view_layer.objects.active = small
md = small.modifiers.new('d', 'DECIMATE')
md.ratio = min(1, TRIS / len(me.polygons))
bpy.ops.object.modifier_apply(modifier='d')
me = small.data
me.calc_loop_triangles()
v = np.array([(p.co.x, p.co.z, -p.co.y) for p in me.vertices])
t = np.array([f.vertices[:] for f in me.loop_triangles])
assert len(v) <= 256, len(v)
print('triangles', len(t), 'corners', len(v), 'from', v.min(0), 'to', v.max(0))
STEP = 15 / 32767
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
with open(os.path.join(ROOT, 'src/world/small-rabbit.ts'), 'w') as f:
    f.write(f"""// Written by art/blender/game_small_rabbit.py; do not edit. The rabbit rock in {len(t)} triangles, in its own frame (m, y up).
const bytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** x, y, z of every corner. */
export const smallRabbitPos = (): Float32Array<ArrayBuffer> => Float32Array.from(new Int16Array(bytes('{b64((v / STEP).round().astype('<i2'))}').buffer), (n) => (n * 15) / 32767);
/** Three corners a triangle. */
export const smallRabbitIdx = (): Uint8Array<ArrayBuffer> => bytes('{b64(t.astype('u1'))}');
""")
