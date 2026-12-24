"""Shared helpers for bolt.py and ground.py: numpy noise, JPEG output, mesh extraction and a small GLB writer.

The GLB writer exists because the stock exporter cannot write quantised attributes, a rigid skin with
glTF-aligned joints (identity rest rotations) or EXT_mesh_gpu_instancing the way the pilot needs them.
All coordinates handed to the writer are glTF space (Y up, metres).
"""
import json
import os
import struct
import tempfile

import bpy
import numpy as np

# ---------- noise ----------


def _hash(ix, iy, iz, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF).astype(np.uint32)


def perlin2(x, y, seed=0, period=None):
    """Gradient noise in about -1..1. `period` (integer lattice cells) makes it tile."""
    x0, y0 = np.floor(x), np.floor(y)
    fx, fy = (x - x0).astype(np.float32), (y - y0).astype(np.float32)
    ix, iy = x0.astype(np.int64), y0.astype(np.int64)
    u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)

    def g(ox, oy):
        jx, jy = ix + ox, iy + oy
        if period:
            jx, jy = jx % period, jy % period
        a = _hash(jx, jy, 0, seed).astype(np.float32) * np.float32(2 * np.pi / 2**32)
        return np.cos(a) * (fx - ox) + np.sin(a) * (fy - oy)

    a = g(0, 0) * (1 - u) + g(1, 0) * u
    b = g(0, 1) * (1 - u) + g(1, 1) * u
    return (a * (1 - v) + b * v) * 1.5


def perlin3(p, seed=0):
    """3D gradient noise for an (n,3) array."""
    p0 = np.floor(p)
    f = p - p0
    i = p0.astype(np.int64)
    w = f * f * f * (f * (f * 6 - 15) + 10)
    out = np.zeros(len(p))
    for ox in (0, 1):
        for oy in (0, 1):
            for oz in (0, 1):
                h = _hash(i[:, 0] + ox, i[:, 1] + oy, i[:, 2] + oz, seed)
                th = (h & 0xFFFF) * (2 * np.pi / 65536)
                cz = (h >> 16) * (2 / 65536) - 1
                s = np.sqrt(np.maximum(0, 1 - cz * cz))
                d = np.cos(th) * s * (f[:, 0] - ox) + np.sin(th) * s * (f[:, 1] - oy) + cz * (f[:, 2] - oz)
                k = (w[:, 0] if ox else 1 - w[:, 0]) * (w[:, 1] if oy else 1 - w[:, 1]) * (w[:, 2] if oz else 1 - w[:, 2])
                out += d * k
    return out * 1.5


def fbm2(x, y, octaves, seed=0, gain=0.5, lac=2.03, ridged=False):
    s, a, n = 0, 1.0, 0
    for o in range(octaves):
        v = perlin2(x, y, seed + o * 17)
        if ridged:
            v = 1 - 2 * np.abs(v)
        s = s + v * a
        n += a
        a *= gain
        x, y = x * lac + 13.7, y * lac - 7.1
    return s / n


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def srgb(lin):
    lin = np.clip(lin, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


# ---------- images ----------


def jpeg_bytes(rgb, quality=85):
    """rgb: (h,w,3) floats 0..1, already encoded the way the texture stores them; row 0 = top of the image."""
    h, w, _ = rgb.shape
    img = bpy.data.images.new('tmp_out', w, h, alpha=False)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb[::-1], 0, 1)
    img.pixels.foreach_set(px.ravel())
    data = image_jpeg(img, quality)
    bpy.data.images.remove(img)
    return data


def image_jpeg(img, quality=85):
    path = os.path.join(tempfile.mkdtemp(), 'i.jpg')
    img.file_format = 'JPEG'
    img.save(filepath=path, quality=quality)
    with open(path, 'rb') as f:
        data = f.read()
    os.remove(path)
    return data


def image_array(img):
    """Pixels as (h,w,4), row 0 = top."""
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)[::-1]


def blur(a, r, wrap=False):
    """Box blur (applied twice) of a 2D array."""
    mode = 'wrap' if wrap else 'edge'
    for _ in range(2):
        for ax in (0, 1):
            pad = [(0, 0), (0, 0)]
            pad[ax] = (r + 1, r)
            c = np.cumsum(np.pad(a, pad, mode=mode).astype(np.float64), axis=ax)
            n = a.shape[ax]
            hi = np.take(c, np.arange(n) + 2 * r + 1, axis=ax)
            lo = np.take(c, np.arange(n), axis=ax)
            a = ((hi - lo) / (2 * r + 1)).astype(np.float32)
    return a


# ---------- Blender mesh -> arrays (glTF space) ----------


def to_gltf(v):
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def mesh_arrays(obj, attrs=(), tangents=True):
    """Welded vertex arrays of a triangulated mesh object: pos, nrm, tan, uv, extra point attributes, idx."""
    me = obj.data
    n = len(me.loops)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    uv = np.empty(n * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    nr = np.empty(n * 3, np.float32)
    me.corner_normals.foreach_get('vector', nr)
    rows = [to_gltf(co.reshape(-1, 3)[vi]), to_gltf(nr.reshape(-1, 3)), np.stack([uv[:, 0], 1 - uv[:, 1]], 1)]
    if tangents:
        me.calc_tangents()
        tg, sg = np.empty(n * 3, np.float32), np.empty(n, np.float32)
        me.loops.foreach_get('tangent', tg)
        me.loops.foreach_get('bitangent_sign', sg)
        rows.append(np.concatenate([to_gltf(tg.reshape(-1, 3)), sg[:, None]], 1))
    for a in attrs:
        buf = np.empty(len(me.vertices), np.float32)
        me.attributes[a].data.foreach_get('value', buf)
        rows.append(buf[vi][:, None])
    allr = np.concatenate(rows, 1)
    _, first, inv = np.unique(np.round(allr, 4), axis=0, return_index=True, return_inverse=True)
    # keep first-use order so the output is stable and cache friendly
    order = np.argsort(first)
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    v = allr[first[order]]
    out = {'pos': v[:, :3], 'nrm': v[:, 3:6], 'uv': v[:, 6:8], 'idx': rank[inv.ravel()].astype(np.uint32)}
    c = 8
    if tangents:
        out['tan'] = v[:, 8:12]
        c = 12
    for i, a in enumerate(attrs):
        out[a] = v[:, c + i]
    return out


# ---------- GLB writer ----------


class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = {
            'asset': {'version': '2.0', 'generator': 'luna-wrench art pipeline'},
            'scene': 0,
            'scenes': [{'nodes': []}],
            'nodes': [], 'meshes': [], 'materials': [], 'textures': [], 'images': [],
            'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497},
                         {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
            'accessors': [], 'bufferViews': [], 'extensionsUsed': [],
        }

    def _view(self, data, stride=None, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if stride:
            v['byteStride'] = stride
        if target:
            v['target'] = target
        self.bin += data
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def _ext(self, name, required=False):
        if name not in self.j['extensionsUsed']:
            self.j['extensionsUsed'].append(name)
        if required and name not in self.j.setdefault('extensionsRequired', []):
            self.j['extensionsRequired'].append(name)

    def accessor(self, arr, normalized=False, minmax=False, target=34962):
        arr = np.ascontiguousarray(arr)
        ct = {'float32': 5126, 'uint32': 5125, 'uint16': 5123, 'int16': 5122, 'uint8': 5121, 'int8': 5120}[arr.dtype.name]
        n = 1 if arr.ndim == 1 else arr.shape[1]
        size = arr.dtype.itemsize * n
        stride = None
        if target == 34962 and size % 4:
            pad = (4 - size % 4) // arr.dtype.itemsize
            stored = np.concatenate([arr.reshape(len(arr), n), np.zeros((len(arr), pad), arr.dtype)], 1)
            stride = size + pad * arr.dtype.itemsize
        else:
            stored = arr
        a = {'bufferView': self._view(stored.tobytes(), stride, target), 'componentType': ct, 'count': len(arr),
             'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[n]}
        if normalized:
            a['normalized'] = True
        if minmax:
            a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        self.j['accessors'].append(a)
        return len(self.j['accessors']) - 1

    def texture(self, jpeg, name, clamp=False):
        self.j['images'].append({'bufferView': self._view(jpeg), 'mimeType': 'image/jpeg', 'name': name})
        self.j['textures'].append({'source': len(self.j['images']) - 1, 'sampler': 1 if clamp else 0, 'name': name})
        return len(self.j['textures']) - 1

    def material(self, name, **kw):
        self.j['materials'].append({'name': name, **kw})
        return len(self.j['materials']) - 1

    def emissive(self, name, color, strength):
        """Black material that only glows; three.js reads the strength as emissiveIntensity."""
        self._ext('KHR_materials_emissive_strength')
        return self.material(name, pbrMetallicRoughness={'baseColorFactor': [0, 0, 0, 1], 'metallicFactor': 0, 'roughnessFactor': 0.4},
                             emissiveFactor=color, extensions={'KHR_materials_emissive_strength': {'emissiveStrength': strength}})

    def mesh(self, name, a, material, quantize=False):
        """Returns (mesh index, node transform to undo quantisation)."""
        self._ext('KHR_mesh_quantization', True)
        at, tr = {}, {}
        pos = a['pos'].astype(np.float32)
        if quantize:
            lo, hi = pos.min(0), pos.max(0)
            c, s = (lo + hi) / 2, float((hi - lo).max() / 2)
            at['POSITION'] = self.accessor(np.round((pos - c) / s * 32767).astype(np.int16), True, True)
            tr = {'translation': c.tolist(), 'scale': [s] * 3}
        else:
            at['POSITION'] = self.accessor(pos, minmax=True)

        def i8(v):
            return np.round(np.clip(v, -1, 1) * 127).astype(np.int8)

        def unit(v):
            return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)

        at['NORMAL'] = self.accessor(i8(unit(a['nrm'])), True)
        if 'tan' in a:
            at['TANGENT'] = self.accessor(i8(np.concatenate([unit(a['tan'][:, :3]), a['tan'][:, 3:]], 1)), True)
        if 'uv' in a:
            uv = a['uv']
            if uv.min() >= 0 and uv.max() <= 1:
                at['TEXCOORD_0'] = self.accessor(np.round(uv * 65535).astype(np.uint16), True)
            else:
                at['TEXCOORD_0'] = self.accessor(uv.astype(np.float32))
        if 'color' in a:
            at['COLOR_0'] = self.accessor(np.round(np.clip(a['color'], 0, 1) * 255).astype(np.uint8), True)
        if 'joints' in a:
            at['JOINTS_0'] = self.accessor(a['joints'].astype(np.uint8))
            at['WEIGHTS_0'] = self.accessor(np.round(a['weights'] * 255).astype(np.uint8), True)
        idx = a['idx'].ravel()
        idx = idx.astype(np.uint16 if len(pos) < 65535 else np.uint32)
        self.j['meshes'].append({'name': name, 'primitives': [
            {'attributes': at, 'indices': self.accessor(idx, target=34963), 'material': material}]})
        return len(self.j['meshes']) - 1, tr

    def node(self, name, parent=None, **kw):
        self.j['nodes'].append({'name': name, **kw})
        i = len(self.j['nodes']) - 1
        if parent is None:
            self.j['scenes'][0]['nodes'].append(i)
        else:
            self.j['nodes'][parent].setdefault('children', []).append(i)
        return i

    def instances(self, node, t, r, s, color=None):
        self._ext('EXT_mesh_gpu_instancing', True)
        at = {'TRANSLATION': self.accessor(t.astype(np.float32)), 'ROTATION': self.accessor(r.astype(np.float32)),
              'SCALE': self.accessor(s.astype(np.float32))}
        if color is not None:
            at['_COLOR_0'] = self.accessor(color.astype(np.float32))
        self.j['nodes'][node]['extensions'] = {'EXT_mesh_gpu_instancing': {'attributes': at}}

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        j = {k: v for k, v in self.j.items() if v != []}
        j['buffers'] = [{'byteLength': len(self.bin)}]
        js = json.dumps(j, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(self.bin)))
            f.write(struct.pack('<I4s', len(js), b'JSON') + js)
            f.write(struct.pack('<I4s', len(self.bin), b'BIN\0') + bytes(self.bin))
        print('WROTE', path, os.path.getsize(path), 'bytes')


# ---------- baking ----------


def cycles(samples, seed=7):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.seed = seed
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = False
    return sc


def bake_target(obj, img):
    """Point every material of obj at img."""
    for m in obj.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'BAKE'
        n.image = img
        nt.nodes.active = n


def new_image(name, size, data=False):
    img = bpy.data.images.new(name, size, size, alpha=False)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    return img


def activate(obj, *others):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in (obj, *others):
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj
