"""Shared toolkit for the sets of the short movies (game_workshop.py), on top of lib_game.py: rounded frames, belts and cloth,
copies of a part that share its texels, handwriting as thin geometry, soft skinned figures, and a writer for the finished set.

Blender space is Z up and -Y is the front (+Z in glTF). `rrect`, `dense`, `loops`, `quad`, `belt` and `disc` are the same as in game_cabin.py.
"""
from lib_game import *
import lib_ground as LG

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


SAMPLES = 200.0
INK_KIND = None                                    # game_workshop.py sets it: ink gets its colour from one shared texel after packing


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

    def quad(self, w, h, M, kind, back=None):
        """One rectangle facing the viewer (-Y of M), centred; LOC runs from its lower left corner."""
        V = [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]
        self._add(V, [([0, 1, 2, 3], [(0, 0), (w, 0), (w, h), (0, h)], 'f', kind, self.rng.random(), (w, h, 0.0))], M)

    def belt(self, pts, across, w, t=0.005, kind=STEEL, close=False, step=0.12):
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

    # ---- copies that share texels with the first one: planks, sheets, jars
    def rep(self, key, M, fn):
        """The first call builds fn() as a sample far away from the set, where nothing shades it (SAMPLES); every call puts a copy of it into
        the frame M, which reuses the texels of the sample. Samples are baked and then thrown away."""
        reg = self.__dict__.setdefault('reg', {})
        if key not in reg:
            f0, m0 = len(self.f), self.M.copy()
            self.M = T(SAMPLES + 5 * len(reg), 0, 20)
            fn()
            reg[key] = (f0, len(self.f), self.M.copy())
            self.M = m0
        f0, f1, M0 = reg[key]
        q, base, idx = self.M @ M @ M0.inverted(), len(self.v), {}
        assert q.to_3x3().determinant() > 0, 'a mirrored copy would turn inside out'
        lp = self.__dict__.setdefault('lp', [0])
        src = self.__dict__.setdefault('src', {})
        for i in range(f0, f1):
            ids = []
            for v in self.f[i]:
                if v not in idx:
                    idx[v] = len(self.v)
                    self.v.append(tuple(q @ Vector(self.v[v])))
                ids.append(idx[v])
            src[len(self.f)] = i
            self.f.append(ids)
            a = self.loop0(i)
            self.uv += self.uv[a:a + len(ids)]
            self.loc += self.loc[a:a + len(ids)]
            self.A.append(self.A[i])
            self.D.append(self.D[i])

    def loop0(self, i):
        c = self.__dict__.setdefault('l0', [0])
        while len(c) <= i:
            c.append(c[-1] + len(self.f[len(c) - 1]))
        return c[i]

    def objs(self):
        """(object with texels of its own, object whose texels are copies or None). finish_copies() fills the second one's UVs."""
        src = self.__dict__.get('src', {})
        for i in range(len(self.f)):
            self.loop0(i)
        out = []
        for part in (False, True):
            keep = [i for i in range(len(self.f)) if (i in src) == part]
            if not keep:
                out.append(None)
                continue
            b = Builder(self.name + ('_Copies' if part else ''))
            m = {}
            for i in keep:
                f = []
                for v in self.f[i]:
                    if v not in m:
                        m[v] = len(b.v)
                        b.v.append(self.v[v])
                    f.append(m[v])
                b.f.append(f)
                a = self.loop0(i)
                b.uv += self.uv[a:a + len(f)]
                b.loc += self.loc[a:a + len(f)]
                b.A.append(self.A[i])
                b.D.append(self.D[i])
            ob = b.obj()
            ids = ob.data.attributes.new('fid', 'INT', 'FACE')
            ids.data.foreach_set('value', np.array([src[i] if part else i for i in keep], 'i'))
            out.append(ob)
        return out

    # ---- a board: front and edges only, facing the viewer (-Y of M), centred; its back lies on the plane of M
    def board(self, w, h, M=T(), kind=0, t=0.022, b=0.005, rivet=0.0, sides=True):
        b = min(b, w * 0.3, h * 0.3)
        r = lambda i, y: [(-w / 2 + i, y, -h / 2 + i), (w / 2 - i, y, -h / 2 + i), (w / 2 - i, y, h / 2 - i), (-w / 2 + i, y, h / 2 - i)]
        V = r(b, -t) + r(0, -t + b) + r(0, 0)
        rnd = self.rng.random()
        F = [([0, 1, 2, 3], [(p[0] + w / 2, p[2] + h / 2) for p in V[:4]], 'f', kind, rnd, (w, h, rivet))]
        for k in (0, 4) if sides else (0,):
            for i in range(4):
                j = (i + 1) % 4
                ids = [k + 4 + i, k + 4 + j, k + j, k + i]
                if k == 0:
                    F.append((ids, [(V[q][0] + w / 2, V[q][2] + h / 2) for q in ids], 'f', kind, rnd, (w, h, rivet)))
                else:
                    L = w if i % 2 == 0 else h
                    F.append((ids, [(0, 0), (L, 0), (L, t), (0, t)], 's%d' % i, kind, rnd, (99, 99, 0.0)))
        self._add(V, F, M, {'s%d' % i: 0.35 for i in range(4)})

    def poly(self, pts, M, kind, scale=1.0):
        """Flat outline facing the viewer (-Y of M), counter-clockwise for him."""
        x0, z0 = min(p[0] for p in pts), min(p[1] for p in pts)
        w, h = max(p[0] for p in pts) - x0, max(p[1] for p in pts) - z0
        from mathutils.geometry import tessellate_polygon
        V = [(x, 0, z) for x, z in pts]
        rnd, F = self.rng.random(), []
        for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in pts]]):
            a, b, c = [Vector(pts[i]) for i in t]
            t = list(t) if (b - a).cross(c - a) > 0 else list(t)[::-1]
            F.append((t, [((pts[i][0] - x0) * scale, (pts[i][1] - z0) * scale) for i in t], 'f', kind, rnd, (w, h, 0.0)))
        self._add(V, F, M)

    def stroke(self, pts, w, M, kind, seed=0, wob=0.12, cap=True):
        """A brush or crayon line through (x, z) points, facing the viewer; w: width, thinner at the ends."""
        rng, P = random.Random(seed), [Vector(p) for p in pts]
        L, V, F = [0.0], [], []
        for a, b in zip(P, P[1:]):
            L.append(L[-1] + (b - a).length)
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            n = Vector((-t.y, t.x))
            k = w / 2 * (1 + rng.uniform(-wob, wob)) * (0.55 if cap and i in (0, len(P) - 1) else 1)
            for s in (-1, 1):
                q = p + n * s * k
                V.append((q.x, 0, q.y))
        rnd = self.rng.random()
        for i in range(len(P) - 1):
            F.append(([2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1], [(L[i], 0), (L[i + 1], 0), (L[i + 1], w), (L[i], w)], 'f', kind, rnd, (L[-1], w, 0.0)))
        self._add(V, F, M)

    def write(self, text, M, size, kind, hand=True, seed=1, bold=0.018, res=2, uvs=None, width=None):
        """Lettering as flat geometry, facing the viewer (-Y of M), centred; size: height of a letter in metres."""
        keep, self.uvs = self.uvs, uvs
        G = glyph_meshes(text, hand, seed, bold, res)
        P = np.concatenate([p for p, _ in G])
        lo, hi = P.min(0), P.max(0)
        k = size if width is None else width / (hi[0] - lo[0])
        for p, tr in G:
            q = (p - (lo + hi) / 2) * k
            self.uvs = uvs or (0.012 if kind == INK_KIND else 0.045) / max(np.ptp(q, 0).max(), 1e-3)            # every letter gets a few texels of clean ink, no more
            c = q.min(0)
            self._add([(x, 0, z) for x, z in q], [(list(t), [tuple(q[i] - c) for i in t], 'f', kind, 0.5, (9, 9, 0.0)) for t in tr], M)
        self.uvs = keep
        return (hi - lo) * k


_G = {}


def _glyph(font, ch, offset, res):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.font, cu.body, cu.resolution_u, cu.offset = font, ch, res, offset
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.to_mesh()
    me.calc_loop_triangles()
    P = np.array([v.co[:2] for v in me.vertices])
    t, area = [], 0.0
    for q in me.loop_triangles:
        a, b, c = P[list(q.vertices)]
        s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        area += abs(s) / 2
        if abs(s) > 1e-7:
            t.append(tuple(q.vertices) if s > 0 else tuple(q.vertices)[::-1])
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob)
    return P, t, area


def _bold(font, ch, bold, res):
    """A thick letter. Too thick an outline crosses itself and the filled letter loses strokes (its area stops growing): then take the thickest
    sound one and lay three copies of it a little apart."""
    k, best, last = 0.0, None, 0.0
    while k <= bold + 1e-6:
        g = _glyph(font, ch, k, res)
        if g[2] < last * 1.005:
            break
        best, last, ok = g, g[2], k
        k += 0.004
    P, t, _ = best
    d = bold - ok
    if d < 0.005:
        return P, t
    n = len(P)
    print('GLYPH', ch, 'outline', round(ok, 3), 'of', bold, flush=True)
    return np.concatenate([P + [d * math.cos(a), d * math.sin(a)] for a in (0.6, 2.7, 4.8)]), [tuple(i + n * j for i in q) for j in range(3) for q in t]


def glyph_meshes(text, hand, seed, bold, res):
    """[(points in em units, triangles)] for each letter of a text; `hand` shakes them like handwriting. Lines are split at \\n."""
    font = bpy.data.fonts.load(os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts', 'Noto Sans CJK Regular.woff2'), check_existing=True)
    out, rng = [], random.Random(seed)
    for li, line in enumerate(text.split('\n')):
        x, row = 0.0, []
        for ch in line:
            if ch in ' \u3000':
                x += 0.4
                continue
            if (ch, bold, res) not in _G:
                _G[(ch, bold, res)] = _bold(font, ch, bold, res)
            P, t = _G[(ch, bold, res)]
            P = P.copy()
            w = np.ptp(P[:, 0])
            P[:, 0] -= P[:, 0].min()
            if hand:
                a, k, c = math.radians(rng.uniform(-8, 5)), rng.uniform(0.88, 1.10), P.mean(0)
                D_ = (P - c) * [k, k * rng.uniform(0.92, 1.06)]
                P = np.stack([D_[:, 0] * math.cos(a) - D_[:, 1] * math.sin(a), D_[:, 0] * math.sin(a) + D_[:, 1] * math.cos(a)], 1) + c + [0, rng.uniform(-0.035, 0.035)]
                for f1, am in ((3.1, 0.035), (6.7, 0.014)):
                    ph = rng.uniform(0, 9)
                    P = P + am * np.stack([np.sin(P[:, 1] * f1 * 1.7 + ph), np.sin(P[:, 0] * f1 * 1.5 + ph * 2)], 1)
            row.append((P + [x, 0], t))
            x += w + (0.05 if hand else 0.10)
        out += [(p - [x / 2, li * 1.18], t) for p, t in row]
    return out


def finish_copies(pairs):
    """After packing: give every copied face the texels of its source."""
    for a, b in pairs:
        if b is None:
            continue
        ma, mb = a.data, b.data
        fa, fb = np.empty(len(ma.polygons), 'i'), np.empty(len(mb.polygons), 'i')
        ma.attributes['fid'].data.foreach_get('value', fa)
        mb.attributes['fid'].data.foreach_get('value', fb)
        st, uva, uvb = np.empty(len(ma.polygons), 'i'), np.empty(len(ma.loops) * 2, 'f'), np.empty(len(mb.loops) * 2, 'f')
        ma.polygons.foreach_get('loop_start', st)
        ma.uv_layers['UVMap'].data.foreach_get('uv', uva)
        uva, uvb, at = uva.reshape(-1, 2), uvb.reshape(-1, 2), dict(zip(fa.tolist(), st.tolist()))
        for p, s in zip(mb.polygons, fb.tolist()):
            n, q = p.loop_total, at[s]
            uvb[p.loop_start:p.loop_start + n] = uva[q:q + n]
        mb.uv_layers['UVMap'].data.foreach_set('uv', uvb.ravel())


# ------------------------------------------------------------------ soft figures: balls and capsules melted together
def melt(name, blobs, kind, voxel, target, smooth=6, uvs=1.0, keep=None):
    """blobs: (a, b, ra, rb, flat) in glTF space, flat = (sx, sy, sz) squeezes the ends. Returns an object ready for the atlas."""
    import bmesh
    bm = bmesh.new()
    for a, b, ra, rb, *fl in blobs:
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        n = max(1, math.ceil(L / (min(ra, rb) * 0.35)))
        for i in range(n + 1):
            t = i / n
            c, r = a.lerp(b, t), ra + (rb - ra) * t
            m = Matrix.Translation((c.x, -c.z, c.y)) @ (S(fl[0][0], fl[0][2], fl[0][1]) if fl else T())
            bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=m)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    activate([ob])
    me.remesh_voxel_size = voxel
    bpy.ops.object.voxel_remesh()
    for t, kw in (('SMOOTH', {'iterations': smooth, 'factor': 0.5}), ('DECIMATE', {'ratio': 1.0})):
        md = ob.modifiers.new('m', t)
        for k, v in kw.items():
            setattr(md, k, v)
        if t == 'DECIMATE':
            md.ratio = min(1.0, target / max(1, tris(ob)))
        bpy.ops.object.modifier_apply(modifier='m')
    return dress(ob, kind, uvs)


def dress(ob, kind, uvs=1.0, rnd=0.4):
    """UVs in metres and the attributes of the paint shader for a mesh that did not come from a Builder. kind: number or f(centre, normal)."""
    activate([ob])
    me = ob.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data
    uv = np.empty(len(me.loops) * 2, 'f')
    me.uv_layers['UVMap'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    au = 0.0
    for p in me.polygons:
        q = uv[p.loop_start:p.loop_start + p.loop_total]
        au += abs(sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q)))) / 2
    k = math.sqrt(sum(p.area for p in me.polygons) / max(au, 1e-12))
    lay = me.uv_layers.new(name='loc')
    lay.data.foreach_set('uv', (uv * k).ravel())
    me.uv_layers['UVMap'].data.foreach_set('uv', (uv * k * uvs).ravel())
    n = len(me.polygons)
    kd = [kind(p.center, p.normal) if callable(kind) else kind for p in me.polygons]
    A, D = np.zeros((n, 3), 'f'), np.tile(np.array([99, 99, 0], 'f'), (n, 1))
    A[:, 0], A[:, 1] = kd, rnd
    for nm, d in (('A', A), ('D', D)):
        if nm in me.attributes:
            me.attributes.remove(me.attributes[nm])
        me.attributes.new(nm, 'FLOAT_VECTOR', 'FACE').data.foreach_set('vector', d.ravel())
    me.polygons.foreach_set('use_smooth', [True] * n)
    return ob


def bone_weights(P, chains, joints, soft):
    """Dense weights (points x joints). chains: [[(joint, end point, radius), ...]] from the root outwards; every joint sits at joints[name].
    A point belongs to the nearest chain; along it, weights change softly over `soft` metres round each joint."""
    names = list(joints)
    W, best = np.zeros((len(P), len(names))), np.full(len(P), 1e9)
    rows = np.arange(len(P))
    for ch in chains:
        for k, (j, e, r) in enumerate(ch):
            a = np.array(joints[j], float)
            d = np.array(e, float) - a
            L = np.linalg.norm(d)
            t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
            hit = np.linalg.norm(P - a - t[:, None] * d, axis=1) - r < best - 1e-6
            best = np.where(hit, np.linalg.norm(P - a - t[:, None] * d, axis=1) - r, best)
            me_ = names.index(j)
            pre = names.index(ch[k - 1][0]) if k else me_
            nxt = names.index(ch[k + 1][0]) if k + 1 < len(ch) else me_
            near0 = t < 0.5
            f = 0.5 * (1 - np.clip(np.where(near0, t, 1 - t) * L / min(soft, L * 0.45), 0, 1))
            other = np.where(near0, pre, nxt)
            f = np.where(other == me_, 0, f)
            W[hit] = 0
            W[rows[hit], me_] = 1 - f[hit]
            W[rows[hit], other[hit]] += f[hit]
    return W


def components(P, tri):
    """Label of the connected piece each point belongs to (points at the same place count as one)."""
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    t = inv.ravel()[tri]
    lab = np.arange(inv.max() + 1)
    while True:
        m = lab[t].min(1)
        new = lab.copy()
        for k in range(3):
            np.minimum.at(new, t[:, k], m)
        new = new[new]
        if (new == lab).all():
            return lab[inv.ravel()]
        lab = new


def relax_weights(P, tri, W, n):
    """Average the weights over neighbouring points, so that no edge of the mesh is torn between two chains."""
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    inv = inv.ravel()
    m = inv.max() + 1
    w = np.zeros((m, W.shape[1]))
    w[inv] = W
    e = inv[np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])]
    e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=m)[:, None] + 1e-9
    for _ in range(n):
        s = np.zeros_like(w)
        np.add.at(s, e[:, 0], w[e[:, 1]])
        w = 0.5 * w + 0.5 * s / deg
    return w[inv]


class SetGlb(LG.Glb):
    """GLB writer: flat list of named nodes, quantised meshes, rigid skins with unrotated joints."""

    def frame(self, name, M, parent=None):
        t, q = M.to_translation(), M.to_quaternion()
        kw = {}
        if t.length > 1e-7:
            kw['translation'] = [round(v, 6) for v in (t.x, t.z, -t.y)]
        if abs(q.w) < 1 - 1e-7:
            kw['rotation'] = [round(v, 7) for v in (q.x, q.z, -q.y, q.w)]
        return self.node(name, parent, **kw)

    def arrays(self, obs):
        out = None
        for o in obs:
            activate([o])
            md = o.modifiers.new('tri', 'TRIANGULATE')
            md.keep_custom_normals = True
            bpy.ops.object.modifier_apply(modifier='tri')
            a = LG.mesh_arrays(o, tangents=False) if len(o.data.polygons) else None
            if a is None:
                continue
            if out is None:
                out = a
            else:
                a['idx'] = a['idx'] + len(out['pos'])
                out = {k: np.concatenate([out[k], a[k]]) for k in out}
        return out

    def put(self, name, obs, mat, parent):
        a = self.arrays(obs)
        m, tr = self.mesh(name, a, mat, quantize=True)
        self.node(name, parent, mesh=m, **tr)
        self.log(name, a)

    def log(self, name, a):
        self.__dict__.setdefault('stat', []).append((name, a['idx'].size // 3, len(a['pos'])))

    def skeleton(self, joints, parents, root):
        """joints: {name: point in glTF space}; returns {name: node}."""
        ids = {}
        for n, p in joints.items():
            par = parents.get(n)
            o = joints[par] if par else (0, 0, 0)
            ids[n] = self.node(n, ids[par] if par else root, translation=[round(a - b, 6) for a, b in zip(p, o)])
        return ids

    def skinned(self, name, obs, mat, parent, joints, ids, weigh, relax=4):
        a = self.arrays(obs)
        P = a['pos'].astype(float)
        W = relax_weights(P, a['idx'].reshape(-1, 3), weigh(P, a['idx'].reshape(-1, 3)), relax)
        top = np.argsort(-W, 1)[:, :4]
        w = np.take_along_axis(W, top, 1)
        w = np.round(w / w.sum(1, keepdims=True) * 255)
        w[:, 0] += 255 - w.sum(1)
        a['joints'], a['weights'] = np.where(w > 0, top, 0), w / 255
        m, dq = self.mesh(name, a, mat, quantize=True)
        ibm = np.tile(np.eye(4, dtype=np.float32), (len(joints), 1, 1))
        for i, k in enumerate(joints):
            ibm[i, :3, :3] *= dq['scale'][0]
            ibm[i, 3, :3] = np.array(dq['translation']) - np.array(joints[k])
        self.j.setdefault('skins', []).append({'inverseBindMatrices': self.accessor(ibm.reshape(-1, 16), target=None), 'joints': [ids[k] for k in joints]})
        self.node(name, parent, mesh=m, skin=len(self.j['skins']) - 1)
        self.log(name, a)


def drop_faces(ob, dead):
    """Delete exactly these faces. (The one in lib_game selects them in edit mode, where a face whose corners all belong to deleted neighbours
    goes as well: that took most of the roof.)"""
    import bmesh
    before, bm = tris(ob), bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    print('CULL', ob.name, before, '->', tris(ob), flush=True)


def mend_specks(ob, res, least=40):
    """After packing: islands of a few pixels would come out black. Their faces take one texel from the middle of a neighbour in a real island."""
    from bpy_extras import mesh_utils
    me = ob.data
    uv = me.uv_layers['UVMap'].data
    q = lambda p: [Vector(uv[i].uv) for i in p.loop_indices]
    area = lambda c: abs(sum(a.x * b.y - a.y * b.x for a, b in zip(c, c[1:] + c[:1]))) / 2 * res * res
    specks = set()
    for isl in mesh_utils.mesh_linked_uv_islands(me):
        if sum(area(q(me.polygons[f])) for f in isl) < least:
            specks |= set(isl)
    good = {}
    for p in me.polygons:
        if p.index not in specks:
            for v in p.vertices:
                if v not in good or area(q(p)) > good[v][0]:
                    good[v] = (area(q(p)), sum(q(p), Vector((0, 0))) / p.loop_total)
    n = len(specks)
    while specks:
        done = [f for f in specks if any(v in good for v in me.polygons[f].vertices)]
        if not done:
            break
        for f in done:
            p = me.polygons[f]
            c = max((good[v] for v in p.vertices if v in good), key=lambda t: t[0])
            for i in p.loop_indices:
                uv[i].uv = c[1]
            for v in p.vertices:
                good.setdefault(v, c)
            specks.discard(f)
    print('SPECKS', ob.name, n, 'faces mended', flush=True)


def soften_normals(path, out, obs, keep=0.12):
    """Rewrite a baked normal map so that the texels of obs keep only a little of their relief (detail finer than a texel had turned into ribs)."""
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    mask = np.zeros((h, w), bool)
    for ob in obs:
        me = ob.data
        me.calc_loop_triangles()
        uv = np.empty(len(me.loops) * 2, 'f')
        me.uv_layers['UVMap'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2) * (w, h) - 0.5
        for t in me.loop_triangles:
            a, b, c = uv[list(t.loops)]
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 2, 0)
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 3
            mask[y0:min(y1, h), x0:min(x1, w)] |= True if (x1 - x0) * (y1 - y0) < 60 else _inside(a, b, c, x0, min(x1, w), y0, min(y1, h))
    px[mask, :3] = np.array([0.5, 0.5, 1.0], 'f') * (1 - keep) + px[mask, :3] * keep
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = out, 'PNG'
    img.save()
    return out


def _inside(a, b, c, x0, x1, y0, y1, pad=1.5):
    Y, X = np.mgrid[y0:y1, x0:x1]
    s = 1 if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 else -1
    ok = np.ones(X.shape, bool)
    for p, q in ((a, b), (b, c), (c, a)):
        d = q - p
        ok &= s * (d[0] * (Y - p[1]) - d[1] * (X - p[0])) > -pad * (np.hypot(*d) + 1e-9)
    return ok


def plain_cloth(path, out, obs):
    """Take light seam stitches out of a baked colour map on sleeves and coats (parts with their own width under 0.15 m, such as pockets, keep
    theirs): a texel much lighter than the usual colour of its cloth, and its neighbours, get that colour. Finds nothing in maps without stitches."""
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    n = 0
    for ob in obs:
        me = ob.data
        uv = np.empty(len(me.loops) * 2, 'f')
        me.uv_layers['UVMap'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2) * (w, h) - 0.5
        A, D = me.attributes['A'].data, me.attributes['D'].data
        masks = {}
        for p in me.polygons:
            if D[p.index].vector[0] < 0.15:
                continue
            m = masks.setdefault(int(A[p.index].vector[0]), np.zeros((h, w), bool))
            q = uv[p.loop_start:p.loop_start + p.loop_total]
            x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0)
            x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 3, (w, h))
            for i in range(1, len(q) - 1):
                m[y0:y1, x0:x1] |= _inside(q[0], q[i], q[i + 1], x0, x1, y0, y1)
        lum = px[..., :3].sum(2)
        for kind, m in masks.items():
            mid = np.median(lum[m])
            bad = m & (lum > mid * 1.25 + 0.12)
            g = np.pad(bad, 1)
            bad = m & (g[1:-1, 1:-1] | g[:-2, 1:-1] | g[2:, 1:-1] | g[1:-1, :-2] | g[1:-1, 2:])
            base = np.median(px[m & ~bad][:, :3], 0)
            px[bad, :3] = base
            n += int(bad.sum())
            print('CLOTH', ob.name, kind, 'texels', int(m.sum()), 'repainted', int(bad.sum()), 'colour', base.round(3), flush=True)
    print('STITCHES', n, 'texels repainted', flush=True)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = out, 'PNG'
    img.save()
    return out


def no_stitches(b, first=0):
    """Tell the paint shader that the faces from number `first` on are cloth without an edge of its own."""
    for i in range(first, len(b.f)):
        b.D[i] = (99, 99, 0)


def jpeg444(png, res, quality, tmp):
    """Like lib_hard.jpeg, but with full colour resolution and progressive: with 4:2:0 the colours of neighbouring islands stain grey and brown ones."""
    import OpenImageIO as oiio
    b = oiio.ImageBufAlgo.channels(oiio.ImageBuf(png), (0, 1, 2))
    assert b.spec().width == res
    for k, v in (('Compression', 'jpeg:%d' % quality), ('jpeg:subsampling', '4:4:4'), ('jpeg:progressive', 1)):
        b.specmod().attribute(k, v)
    p = os.path.join(tmp, os.path.basename(png)[:-4] + '_444.jpg')
    assert b.write(p), b.geterror()
    return open(p, 'rb').read()


def squeeze(jpg):
    """The same picture, bit for bit, in fewer bytes (better Huffman tables and scans). Needs `pip install mozjpeg-lossless-optimization` for the python3
    of the system; without it the file is only about 27 kB larger."""
    import subprocess
    run = subprocess.run(['python3', '-c', 'import sys, mozjpeg_lossless_optimization as m; sys.stdout.buffer.write(m.optimize(sys.stdin.buffer.read(), copy=m.COPY_MARKERS.NONE))'], input=jpg, capture_output=True)
    if run.returncode or not run.stdout.startswith(b'\xff\xd8'):
        print('SQUEEZE not available: the maps stay as they are', run.stderr.decode()[-200:], flush=True)
        return jpg
    print('SQUEEZE', len(jpg), '->', len(run.stdout), flush=True)
    return run.stdout
