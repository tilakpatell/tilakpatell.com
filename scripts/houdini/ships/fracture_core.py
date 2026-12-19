"""A ship's pre-fractured pieces, cut in Houdini, for every ship that gets one.

Run by a ship's own plan (fracture_tie.py and the ships after it), never alone.
The plan names the ship's meshes, which piece each starts in, and its cuts:
noisy closed cutters (a box or a ball, in the hull's unit frame) that Houdini's
Boolean shatters a set of meshes with, the part inside going to another piece.
Every cut leaves its seam marked (point attribute `rim`), and what is left of
the work is plain numpy on the pieces' arrays:

- the torn rim: the plating's own thickness along every seam, a band of the
  trim sheet's torn edge, scorched;
- the inner skin: the shell offset inward and turned to face in, in the trim
  sheet's insulation or inner plating, shredded at the rim;
- frames, stringers, ducts and cable runs: hoops sliced from the inner skin
  across the piece's long axis, bars and tubes along it, ending at the rim,
  the cables' cut ends hanging out of it;
- scorch: a vertex colour that darkens the paint toward a tear (the outside
  keeps the ship's own maps; the colour multiplies them).

Out: for each of the site's four cuts (scripts/gen3d/budget.mjs), a JSON and a
binary of every piece's triangles by material, in the file's frame, for
fracture_pack.mjs to make the GLBs. The source meshes are reduced in Houdini
(PolyReduce) to each cut's share before they are cut, so every cut is the same
break at its own detail.

Threads: HOUDINI_MAXTHREADS, OMP_NUM_THREADS and OPENBLAS_NUM_THREADS at 4, set
by the caller (C:\\houdini-space\\QUEUE.md).
"""

import json
import math
import os

import numpy as np

import hou

# ---------------------------------------------------------------- the trim sheet
# The one shared trim sheet's layout (fracture_trim.py bakes it): strips across
# the whole width that tile along u, and two squares below them.
#   name: (v0, v1) for a strip; (u0, v0, u1, v1) for a square
TRIM = {
    'torn': (0.0, 0.0625),
    'flange': (0.0625, 0.125),
    'web': (0.125, 0.1875),
    'duct': (0.1875, 0.25),
    'cable': (0.25, 0.3125),
    'burnt': (0.3125, 0.375),
    'quilt': (0.375, 0.5),
    'plating': (0.0, 0.5, 0.5, 1.0),
    'insulation': (0.5, 0.5, 1.0, 1.0),
}
# metres of the ship one tile of a strip spans along u, and one square spans
STRIP_TILE_M = 0.6
SQUARE_M = 1.2


# ---------------------------------------------------------------- noise
class Noise:
    """Smooth and ridged noise, deterministic by seed, as a sum of waves."""

    def __init__(self, seed, waves=12):
        rng = np.random.default_rng(seed)
        d = rng.normal(size=(waves, 3))
        self.dirs = d / np.linalg.norm(d, axis=1, keepdims=True)
        self.phase = rng.uniform(0, 2 * math.pi, size=waves)

    def wave(self, p, freq):
        return np.sin(p @ (self.dirs.T * freq) + self.phase)

    def fbm(self, p, freq, octaves=4):
        out = np.zeros(len(p))
        a = 1.0
        norm = 0.0
        for o in range(octaves):
            out += a * self.wave(p, freq * (2.07 ** o)).mean(axis=1) * math.sqrt(self.dirs.shape[0])
            norm += a
            a *= 0.5
        return out / norm / 2.0

    def ridged(self, p, freq, octaves=3):
        out = np.zeros(len(p))
        a = 1.0
        norm = 0.0
        for o in range(octaves):
            w = self.wave(p, freq * (2.13 ** o))
            out += a * (1.0 - np.abs(w)).mean(axis=1)
            norm += a
            a *= 0.55
        return out / norm


# ---------------------------------------------------------------- meshes in numpy
def normals_of(P, T):
    """Area-weighted point normals."""
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    n = np.linalg.norm(N, axis=1, keepdims=True)
    return N / np.maximum(n, 1e-12)


def weld(P, T, tol):
    """Points closer than tol made one (a grid of tol), for topology only."""
    key = np.round(P / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    return P[first], inv[T]


def boundary_edges(T):
    """Edges used by one triangle, in that triangle's winding, with the triangle's index."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    tri = np.concatenate([np.arange(len(T))] * 3)
    key = np.sort(e, axis=1)
    _, inv, counts = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    once = counts[inv.reshape(-1)] == 1
    return e[once], tri[once]


def chains(edges):
    """Edges (i, j) followed into runs: a list of point-index lists."""
    nxt = {}
    for i, j in edges:
        nxt.setdefault(int(i), []).append(int(j))
    has_prev = {int(j) for _, j in edges}
    used = set()
    runs = []
    # runs that have a start first, then whatever loops are left
    for i, j in sorted(((int(i), int(j)) for i, j in edges), key=lambda e: e[0] in has_prev):
        if (i, j) in used:
            continue
        run = [i]
        cur = i
        while True:
            options = [k for k in nxt.get(cur, []) if (cur, k) not in used]
            if not options:
                break
            k = options[0]
            used.add((cur, k))
            run.append(k)
            cur = k
            if cur == i:
                break
        if len(run) > 1:
            runs.append(run)
    return runs


def nearest_distance(A, B, chunk=512):
    """For each point of A, the distance to the nearest point of B."""
    if len(B) == 0:
        return np.full(len(A), np.inf)
    out = np.empty(len(A))
    for s in range(0, len(A), chunk):
        a = A[s:s + chunk]
        d = ((a[:, None, :] - B[None, :, :]) ** 2).sum(axis=2)
        out[s:s + chunk] = np.sqrt(d.min(axis=1))
    return out


def nearest_index(A, B, chunk=512):
    out = np.empty(len(A), dtype=np.int64)
    for s in range(0, len(A), chunk):
        a = A[s:s + chunk]
        d = ((a[:, None, :] - B[None, :, :]) ** 2).sum(axis=2)
        out[s:s + chunk] = d.argmin(axis=1)
    return out


class Chunk:
    """Triangles of one material, every corner its own vertex."""

    def __init__(self, mat):
        self.mat = mat
        self.P, self.N, self.UV, self.C = [], [], [], []

    def add(self, P, N, UV, C):
        """P, N: (k, 3, 3); UV: (k, 3, 2); C: (k, 3) or (k, 3, 3)."""
        if len(P) == 0:
            return
        C = np.asarray(C, dtype=np.float64)
        if C.ndim == 2:
            C = np.repeat(C[:, :, None], 3, axis=2)
        self.P.append(np.asarray(P, dtype=np.float64))
        self.N.append(np.asarray(N, dtype=np.float64))
        self.UV.append(np.asarray(UV, dtype=np.float64))
        self.C.append(C)

    def arrays(self):
        if not self.P:
            return None
        return [np.concatenate(x).reshape(-1, x[0].shape[-1]) for x in (self.P, self.N, self.UV, self.C)]

    def tris(self):
        return sum(len(p) for p in self.P)


def quads_to_tris(a, b, c, d):
    """Quads (a, b, c, d) as two triangles each: (k, 3, ...) stacked."""
    return np.concatenate([np.stack([a, b, c], axis=1), np.stack([a, c, d], axis=1)])


# ---------------------------------------------------------------- Houdini
class Houdini:
    def __init__(self):
        self.net = hou.node('/obj').createNode('geo', 'fracture')

    def stash(self, geo):
        n = self.net.createNode('stash')
        n.parm('stash').set(geo)
        return n

    def cooked(self, node):
        node.cook(force=True)
        g = hou.Geometry()
        g.merge(node.geometry())
        node.destroy()
        return g

    def load_obj(self, path, mesh, mat, piece, tol):
        f = self.net.createNode('file')
        f.parm('file').set(path.replace('\\', '/'))
        # the file reads uv and N onto its points, one point per corner; welded as they were, a point kept one
        # uv across a texture seam and one normal across a hard edge, and the paint smeared (39 in 100 of the
        # ball's triangles spanned two islands). On the corners they stay where the model put them.
        pro = self.net.createNode('attribpromote')
        pro.setFirstInput(f)
        pro.parm('inname').set('uv N')
        pro.parm('inclass').set('point')
        pro.parm('outclass').set('vertex')
        fu = self.net.createNode('fuse::2.0')
        fu.setFirstInput(pro)
        fu.parm('tol3d').set(tol)
        fu.cook(force=True)
        g = hou.Geometry()
        g.merge(fu.geometry())
        fu.destroy()
        pro.destroy()
        f.destroy()
        for name, value in (('mesh', mesh), ('mat', mat), ('piece', piece)):
            if g.findPrimAttrib(name) is None:
                g.addAttrib(hou.attribType.Prim, name, '')
            g.setPrimStringAttribValues(name, [value] * len(g.prims()))
        if g.findPointAttrib('rim') is None:
            g.addAttrib(hou.attribType.Point, 'rim', 0.0)
        return g

    def reduce(self, geo, percent):
        if percent >= 99.9:
            return geo
        s = self.stash(geo)
        r = self.net.createNode('polyreduce::2.0')
        r.setFirstInput(s)
        r.parm('target').set('poly_percent')
        r.parm('percentage').set(percent)
        r.parm('boundaryweight').set(4.0)
        out = self.cooked(r)
        s.destroy()
        return out

    def reduce_to(self, geo, count, lock_cell=None):
        """Reduced to about `count` triangles. Weighting alone let a small stub's whole tear collapse, and a
        tear with no rim left builds no inside; locking every rim point kept the tears as dense as the cutter
        made them, and the insides built from them ran far over budget. So one rim point in each `lock_cell`
        (file units) is locked: the tear stays, as coarse as the cut."""
        if len(geo.prims()) == 0:
            return geo
        g = hou.Geometry()
        g.merge(geo)
        # shatter leaves n-gons; triangulate first so polyreduce's poly_count is triangles, not n-gons
        div = hou.sopNodeTypeCategory().nodeVerb('divide')
        div.setParms({'convex': 1, 'usemaxsides': 1, 'numsides': 3})
        tri = hou.Geometry()
        div.execute(tri, [g])
        geo = tri
        locked = ''
        if lock_cell:
            group = geo.createPointGroup('tear_lock')
            seen = set()
            for p in geo.points():
                if p.attribValue('rim') > 0.99:
                    key = tuple(int(math.floor(c / lock_cell)) for c in p.position())
                    if key not in seen:
                        seen.add(key)
                        group.add(p)
            locked = 'tear_lock'
        s = self.stash(geo)
        r = self.net.createNode('polyreduce::2.0')
        r.setFirstInput(s)
        r.parm('target').set('poly_count')
        r.parm('finalcount').set(int(count))
        r.parm('boundaryweight').set(8.0)
        r.parm('hardfeaturepoints').set(locked)
        out = self.cooked(r)
        s.destroy()
        return out

    def shatter(self, geo, cutter):
        """geo cut by the closed cutter: (inside, outside), the seam's points marked rim = 1."""
        a = self.stash(geo)
        b = self.stash(cutter)
        n = self.net.createNode('boolean::2.0')
        n.setInput(0, a)
        n.setInput(1, b)
        n.parm('booleanop').set('shatter')
        n.parm('shatterchoices').set('apieces')
        n.parm('asurface').set('surface')
        n.parm('bsurface').set('solid')
        # a ship's meshes overlap themselves (panels laid on panels): resolving that would split them all over;
        # only the cut is wanted
        for name, value in (('resolvea', 0), ('resolveb', 0)):
            if n.parm(name) is not None:
                n.parm(name).set(value)
        for use, name, value in (('useainsideb', 'ainsideb', 'inB'), ('useaoutsideb', 'aoutsideb', 'outB'), ('useabseamedges', 'abseamedges', 'seam')):
            n.parm(use).set(1)
            n.parm(name).set(value)
        g = self.cooked(n)
        a.destroy()
        b.destroy()
        seam = g.findEdgeGroup('seam')
        if seam is not None:
            rim = g.findPointAttrib('rim')
            for e in seam.edges():
                for p in e.points():
                    p.setAttribValue(rim, 1.0)
        inside, outside = hou.Geometry(), hou.Geometry()
        inside.merge(g)
        outside.merge(g)
        gin = inside.findPrimGroup('inB')
        gout = outside.findPrimGroup('outB')
        ins = {p.number() for p in gin.prims()} if gin else set()
        outs = {p.number() for p in gout.prims()} if gout else {p.number() for p in outside.prims()}
        inside.deletePrims([p for p in inside.prims() if p.number() not in ins])
        outside.deletePrims([p for p in outside.prims() if p.number() not in outs])
        # drop Boolean's temporary groups so the next shatter() doesn't accumulate prior pieces into inB/outB
        for g_out in (inside, outside):
            for grp_name in ('inB', 'outB'):
                grp = g_out.findPrimGroup(grp_name)
                if grp is not None:
                    grp.destroy()
            eg = g_out.findEdgeGroup('seam')
            if eg is not None:
                eg.destroy()
        return inside, outside


def geo_from(P, T):
    g = hou.Geometry()
    pts = g.createPoints([tuple(map(float, p)) for p in P])
    g.createPolygons([tuple(pts[i] for i in t[::-1]) for t in T])
    # Houdini winds a polygon clockwise seen from its front: the numpy side keeps counter-clockwise
    return g


def split_by(geo, attrib, value):
    """(the prims whose attrib is value, the rest), as two geometries."""
    a, b = hou.Geometry(), hou.Geometry()
    a.merge(geo)
    b.merge(geo)
    a.deletePrims([p for p in a.prims() if p.attribValue(attrib) != value])
    b.deletePrims([p for p in b.prims() if p.attribValue(attrib) == value])
    return a, b


def merge(*geos):
    g = hou.Geometry()
    for x in geos:
        if x is not None and len(x.prims()):
            g.merge(x)
    return g


def set_prim(geo, attrib, value):
    geo.setPrimStringAttribValues(attrib, [value] * len(geo.prims()))


def arrays_of(geo):
    """A geometry's triangles as arrays: P (points), T, per corner uv and N, and per prim mesh, mat, piece."""
    if not len(geo.prims()):
        return None
    d = hou.Geometry()
    d.merge(geo)
    div = hou.sopNodeTypeCategory().nodeVerb('divide')
    div.setParms({'convex': 1, 'usemaxsides': 1, 'numsides': 3})
    out = hou.Geometry()
    div.execute(out, [d])
    P = np.array(out.pointFloatAttribValues('P')).reshape(-1, 3)
    tris, corners, prims = [], [], []
    for prim in out.prims():
        vs = prim.vertices()
        if len(vs) != 3:
            continue
        # clockwise in Houdini, counter-clockwise here (and in glTF)
        tris.append([v.point().number() for v in vs][::-1])
        corners.append([v.linearNumber() for v in vs][::-1])
        prims.append(prim.number())
    T = np.array(tris, dtype=np.int64)
    C = np.array(corners, dtype=np.int64)
    def corner(name, size):
        """A vertex attribute per corner; a point attribute taken at each corner's point; None."""
        if out.findVertexAttrib(name):
            return np.array(out.vertexFloatAttribValues(name)).reshape(-1, size)[C]
        if out.findPointAttrib(name):
            return np.array(out.pointFloatAttribValues(name)).reshape(-1, size)[T]
        return None

    uvc = corner('uv', 3)
    nc = corner('N', 3)
    rim = np.array(out.pointFloatAttribValues('rim')) if out.findPointAttrib('rim') else np.zeros(len(P))
    mesh = out.primStringAttribValues('mesh')
    mat = out.primStringAttribValues('mat')
    piece = out.primStringAttribValues('piece')
    return {
        'P': P, 'T': T, 'rim': rim,
        'uv': uvc[..., :2] if uvc is not None else np.zeros((len(T), 3, 2)),
        'N': nc,
        'mesh': np.array([mesh[i] for i in prims]),
        'mat': np.array([mat[i] for i in prims]),
        'piece': np.array([piece[i] for i in prims]),
    }


# ---------------------------------------------------------------- cutters
def box_cutter(lo, hi, cell, noise, amp, freq, ridge_amp, ridge_freq, faces='all'):
    """A closed box from lo to hi (file units), a grid of `cell`, its faces pushed along their normals by noise.
    faces: the faces that carry the noise, as ('x-', 'x+', ...) or 'all'."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.maximum(2, np.ceil((hi - lo) / cell).astype(int))
    pts, idx, quads = [], {}, []

    def pid(ijk):
        if ijk not in idx:
            idx[ijk] = len(pts)
            pts.append(lo + (hi - lo) * np.array(ijk) / n)
        return idx[ijk]

    for axis in range(3):
        u, v = [a for a in range(3) if a != axis]
        for side in (0, n[axis]):
            for i in range(n[u]):
                for j in range(n[v]):
                    c = []
                    for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        ijk = [0, 0, 0]
                        ijk[axis] = side
                        ijk[u] = i + di
                        ijk[v] = j + dj
                        c.append(pid(tuple(ijk)))
                    # outward winding
                    outward = (side > 0) == ((axis == 0 and (u, v) == (1, 2)) or (axis == 1 and (u, v) == (0, 2)) or (axis == 2 and (u, v) == (0, 1)))
                    flip = (axis == 1)
                    if outward ^ flip:
                        quads.append(c)
                    else:
                        quads.append(c[::-1])
    P = np.array(pts)
    T = np.array([[q[0], q[1], q[2]] for q in quads] + [[q[0], q[2], q[3]] for q in quads])
    # a consistent outward winding, checked against the box's middle
    mid = (lo + hi) / 2
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    inward = (fn * (P[T].mean(axis=1) - mid)).sum(axis=1) < 0
    T[inward] = T[inward][:, ::-1]
    N = normals_of(P, T)
    if faces == 'all':
        mask = np.ones(len(P))
    else:
        mask = np.zeros(len(P))
        for f in faces:
            a = 'xyz'.index(f[0])
            target = lo[a] if f[1] == '-' else hi[a]
            mask = np.maximum(mask, (np.abs(P[:, a] - target) < 1e-9).astype(float))
    d = amp * noise.fbm(P, freq) + ridge_amp * (noise.ridged(P, ridge_freq) - 0.5)
    return geo_from(P + N * (d * mask)[:, None], T)


def ball_cutter(centre, radius, cell, noise, amp, freq, ridge_amp, ridge_freq):
    """A closed noisy ball: an icosphere subdivided to about `cell`, pushed along its normals."""
    t = (1 + 5 ** 0.5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    P = [np.array(v, float) / np.linalg.norm(v) for v in V]
    T = list(F)
    edge = 1.05 * radius
    while edge > cell:
        cache = {}
        nt = []

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                m = P[a] + P[b]
                P.append(m / np.linalg.norm(m))
                cache[k] = len(P) - 1
            return cache[k]

        for a, b, c in T:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            nt += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        T = nt
        edge /= 2
    U = np.array(P)
    Pw = np.asarray(centre) + U * radius
    d = amp * noise.fbm(Pw, freq) + ridge_amp * (noise.ridged(Pw, ridge_freq) - 0.5)
    return geo_from(Pw + U * d[:, None], np.array(T))


# ---------------------------------------------------------------- the interior
class Interior:
    """What a tear shows, built round one piece's cut shell (file units; L the file units in a metre)."""

    def __init__(self, L, noise, rng, style, scale=1.0):
        self.L = L
        self.noise = noise
        self.rng = rng
        self.style = style  # {'skin': 'insulation' | 'plating', 'thick': m, 'frame': m, ...}
        self.scale = scale  # the cut's coarseness: 1 on Ultra, larger on the lighter cuts

    def m(self, metres):
        return metres * self.L

    # -- uv helpers
    def strip(self, name, u, t):
        """u (tiles, any), t in 0..1 across the strip: the sheet's uv (v measured from the top, as glTF)."""
        v0, v1 = TRIM[name]
        u = np.asarray(u, dtype=np.float64)
        t = np.broadcast_to(np.clip(t, 0.02, 0.98), u.shape)
        return np.stack([u, v0 + (v1 - v0) * t], axis=-1)

    def square(self, name, a, b):
        u0, v0, u1, v1 = TRIM[name]
        return np.stack([u0 + (u1 - u0) * a, v0 + (v1 - v0) * b], axis=-1)

    def build(self, P, T, rimmask, outN):
        """P, T: the cut shell (welded), rimmask: its points on a tear, outN: its point normals (outward).
        Returns ({mat: Chunk}, the rim points)."""
        chunks = {'interior': Chunk('interior')}
        edges, etri = boundary_edges(T)
        on_rim = rimmask[edges[:, 0]] & rimmask[edges[:, 1]]
        redges = edges[on_rim]
        rim_pts = np.unique(redges.reshape(-1)) if len(redges) else np.zeros(0, dtype=np.int64)
        if not len(redges):
            return chunks, np.zeros((0, 3))
        thick = self.m(self.style.get('thick', 0.025))
        self.rim_xyz = P[rim_pts]
        self.torn_rim(chunks['interior'], P, outN, redges, thick)
        skin_P, skin_T, skin_N = self.inner_skin(chunks['interior'], P, T, outN, rim_pts, thick)
        self.frames(chunks['interior'], skin_P, skin_T, skin_N, P[rim_pts])
        self.runs(chunks['interior'], skin_P, skin_T, skin_N, P[rim_pts])
        return chunks, P[rim_pts]

    def torn_rim(self, ch, P, N, redges, thick):
        L = self.L
        runs = chains([tuple(e) for e in redges])
        for run in runs:
            run = np.array(run)
            a = P[run]
            seg = np.linalg.norm(np.diff(a, axis=0), axis=1)
            s = np.concatenate([[0], np.cumsum(seg)]) / (STRIP_TILE_M * L)
            # thickness varies along the tear: the plate peeled and pinched
            jitter = 1.0 + 0.6 * self.noise.fbm(a, 30.0 / L)
            b = a - N[run] * (thick * np.clip(jitter, 0.35, 1.8))[:, None]
            i, j = slice(0, -1), slice(1, None)
            # quad (a_i, b_i, b_j, a_j): faces away from the shell it bounds
            q = [a[i], b[i], b[j], a[j]]
            uvq = [self.strip('torn', s[i], 0.0), self.strip('torn', s[i], 1.0), self.strip('torn', s[j], 1.0), self.strip('torn', s[j], 0.0)]
            tri = quads_to_tris(*q)
            uv = quads_to_tris(*uvq)
            fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
            soot = 0.35 + 0.25 * np.clip(self.noise.fbm(tri.reshape(-1, 3), 60.0 / L).reshape(-1, 3) + 0.5, 0, 1)
            ch.add(tri, np.repeat(fn[:, None, :], 3, axis=1), uv, soot)

    def inner_skin(self, ch, P, T, N, rim_pts, thick):
        """The shell's inside: offset in by the plate's thickness, turned to face in. Shredded near the rim."""
        L = self.L
        Q = P - N * thick
        d = nearest_distance(P, P[rim_pts])
        near = np.exp(-(d / self.m(0.12)) ** 2)
        shred = self.noise.ridged(P, 45.0 / L) * near
        Q = Q - N * (self.m(0.05) * shred)[:, None]
        # away from the tear the skin is only seen as dark padding: thinned by clustering its points on a grid,
        # the points near the rim kept where they are so the skin still meets the torn edge
        cell = self.m(0.035 * self.scale)
        keep = d < 2.5 * cell
        key = np.floor(Q / cell).astype(np.int64)
        key[keep] = np.stack([np.full(keep.sum(), -(1 << 40)), np.arange(keep.sum()), np.zeros(keep.sum(), np.int64)], axis=1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.reshape(-1)
        T = inv[T]
        T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
        P0, N0 = P, N
        Q, N, P = Q[first], N[first], P[first]
        # a part thinner than the plate (a window's bar, a gun's barrel): its skin, pushed in, came out of its far
        # side and showed the padding on the outside. A skin point is outside where the shell nearest it faces it.
        j = nearest_index(Q, P0)
        out = ((Q - P0[j]) * N0[j]).sum(axis=1) > 0
        T = T[~out[T].any(axis=1)]
        # the skin's own winding reversed: it faces into the hull
        Ti = T[:, ::-1]
        Ni = -normals_of(Q, T)
        tri = Q[Ti]
        nrm = Ni[Ti]
        # box projection: each triangle by the axis its normal is nearest, into the skin's square
        fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        axis = np.abs(fn).argmax(axis=1)
        a_idx = np.array([[1, 2], [0, 2], [0, 1]])[axis]
        span = SQUARE_M * L
        ab = np.stack([np.take_along_axis(tri, np.repeat(a_idx[:, None, k:k + 1], 3, axis=1), axis=2)[..., 0] for k in (0, 1)], axis=-1) / span
        cell = np.floor(ab.mean(axis=1, keepdims=True))
        ab = np.clip(ab - cell, -0.02, 1.02) * 0.92 + 0.04
        uv = self.square(self.style.get('skin', 'insulation'), ab[..., 0], ab[..., 1])
        dt = nearest_distance(tri.reshape(-1, 3), self.rim_xyz).reshape(-1, 3)
        soot = 1.0 - 0.6 * np.exp(-(dt / self.m(0.35)) ** 2)
        ch.add(tri, nrm, uv, soot)
        return Q, T, -N

    def frames(self, ch, P, T, N, rim):
        """Hoops across the piece's long axis and stringers along it: the inner skin met by rays from the axis,
        each run of hits a flanged bar standing in from it, ending where the skin does (at a tear)."""
        axis, centre = principal_axis(P)
        h, w = self.m(self.style.get('frame', 0.09)), self.m(0.022)
        spacing = self.m(self.style.get('spacing', 0.32) * max(1.0, self.scale ** 0.5))
        t = (P - centre) @ axis
        lo, hi = t.min(), t.max()
        e1, e2 = across(axis)
        tris = P[T]
        K = max(10, int(48 / self.scale ** 0.6))
        for k in np.arange(math.ceil(lo / spacing), math.floor(hi / spacing) + 1):
            o = centre + axis * (k * spacing)
            dirs = [math.cos(2 * math.pi * a / K) * e1 + math.sin(2 * math.pi * a / K) * e2 for a in range(K)]
            hits = [ray_hit(o, d, tris) for d in dirs]
            for idx in runs_of(hits, closed=True):
                A = np.array([hits[i] for i in idx])
                inward = np.array([-dirs[i] for i in idx])
                segs = np.stack([A[:-1], A[1:]], axis=1)
                self.bars(ch, segs, (inward[:-1] + inward[1:]) / 2, h, w, rim, 'flange', 'web', centre)
        # stringers: along the axis, between the hoops, at a few angles
        count = max(3, int(round(self.style.get('stringers', 6) / self.scale ** 0.5)))
        for seg, segn in self.longitudinal(P, T, axis, centre, count=count, offset=0.0):
            self.bars(ch, seg, segn, h * 0.7, w * 0.9, rim, 'web', 'flange', centre)

    def bars(self, ch, segs, segn, h, w, rim, side_strip, top_strip, centre):
        """A bar standing in from the skin along each segment (a, b), its normal n: two sides and a top."""
        L = self.L
        a, b = segs[:, 0], segs[:, 1]
        n = segn
        sd = np.cross(b - a, n)
        sd /= np.maximum(np.linalg.norm(sd, axis=1, keepdims=True), 1e-12)
        # torn where it meets a tear: bent and wrenched
        da = nearest_distance(a, rim)
        db = nearest_distance(b, rim)
        bend_a = np.exp(-(da / self.m(0.15)) ** 2)[:, None]
        bend_b = np.exp(-(db / self.m(0.15)) ** 2)[:, None]
        wa = self.noise.fbm(a, 20.0 / L)[:, None]
        wb = self.noise.fbm(b, 20.0 / L)[:, None]
        ha = n * h + (n * wa + sd * wa) * self.m(0.12) * bend_a
        hb = n * h + (n * wb + sd * wb) * self.m(0.12) * bend_b
        u0 = (np.linalg.norm(a - centre, axis=1) + (a @ np.array([0.37, 0.61, 0.71]))) / (STRIP_TILE_M * L)
        u1 = u0 + np.linalg.norm(b - a, axis=1) / (STRIP_TILE_M * L)
        soot = lambda p: 1.0 - 0.65 * np.exp(-(nearest_distance(p, rim) / self.m(0.4)) ** 2)
        for sgn in (1, -1):
            off = sd * (sgn * w / 2)
            q = [a + off, b + off, b + off + hb, a + off + ha] if sgn > 0 else [b + off, a + off, a + off + ha, b + off + hb]
            us = [u0, u1, u1, u0] if sgn > 0 else [u1, u0, u0, u1]
            ts = [0.0, 0.0, 1.0, 1.0]
            tri = quads_to_tris(*q)
            uv = quads_to_tris(*[self.strip(side_strip, uu, np.full_like(uu, tt)) for uu, tt in zip(us, ts)])
            nn = np.repeat(np.concatenate([sd * sgn, sd * sgn])[:, None, :], 3, axis=1)
            ch.add(tri, nn, uv, soot(tri.reshape(-1, 3)).reshape(-1, 3))
        q = [a - sd * w / 2 + ha, b - sd * w / 2 + hb, b + sd * w / 2 + hb, a + sd * w / 2 + ha]
        tri = quads_to_tris(*q)
        uv = quads_to_tris(self.strip(top_strip, u0, np.zeros_like(u0)), self.strip(top_strip, u1, np.zeros_like(u0)), self.strip(top_strip, u1, np.ones_like(u0)), self.strip(top_strip, u0, np.ones_like(u0)))
        fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        flip = (fn * np.concatenate([n, n])).sum(axis=1) < 0
        tri[flip] = tri[flip][:, ::-1]
        uv[flip] = uv[flip][:, ::-1]
        fn[flip] *= -1
        ch.add(tri, np.repeat(fn[:, None, :], 3, axis=1), uv, soot(tri.reshape(-1, 3)).reshape(-1, 3))

    def longitudinal(self, P, T, axis, centre, count, offset):
        """Runs along the axis at `count` angles: the inner skin met by rays from the axis. Yields (segs, inward)
        for each stretch the skin holds unbroken: segments (k, 2, 3) and the way in from the skin (k, 3)."""
        L = self.L
        t = (P - centre) @ axis
        lo, hi = t.min(), t.max()
        step = self.m(0.12 * self.scale ** 0.5)
        stations = np.arange(lo + step / 2, hi, step)
        ref = np.array([0.0, 1.0, 0.0]) if abs(axis[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        e1 = np.cross(axis, ref)
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(axis, e1)
        tris = P[T]
        for k in range(count):
            ang = 2 * math.pi * (k + 0.5 * offset + 0.13) / count
            d = math.cos(ang) * e1 + math.sin(ang) * e2
            hits = [ray_hit(centre + axis * s, d, tris) for s in stations]
            pts = []
            for hit in hits + [None]:
                if hit is None:
                    if len(pts) > 1:
                        A = np.array(pts)
                        segs = np.stack([A[:-1], A[1:]], axis=1)
                        yield segs, np.repeat(-d[None, :], len(segs), axis=0)
                    pts = []
                    continue
                pts.append(hit)

    def runs(self, ch, P, T, N, rim):
        """Ducts and cable runs along the axis, hung in from the skin, their cut ends hanging out of a tear."""
        L = self.L
        axis, centre = principal_axis(P)
        styles = self.style.get('runs', [('duct', 0.05, 1), ('cable', 0.014, 3), ('duct', 0.035, 1), ('cable', 0.011, 4)])
        # the lightest cut keeps the ducts and leaves the cables, too thin to read at its distance
        styles = [s for s in styles if self.scale <= 3 or s[0] != 'cable']
        sides = max(5, int(round(10 / self.scale ** 0.5)))
        for k, (kind, radius, count) in enumerate(styles):
            for segs, segn in self.longitudinal(P, T, axis, centre, count=len(styles) + 2, offset=k + 0.5):
                path = np.concatenate([segs[:, 0], segs[-1:, 1]])
                inward = segn[0]
                drop = self.m(0.10 + radius * 2.2 + 0.03 * k)
                path = path + inward * drop
                # where a run meets a tear, its end hangs out: a cut cable curls, a duct gapes
                path = self.dangle(path, rim, inward)
                for c in range(count):
                    off = (c - (count - 1) / 2) * self.m(radius * 2.15)
                    sidev = np.cross(axis, inward)
                    sidev /= max(np.linalg.norm(sidev), 1e-12)
                    self.tube(ch, path + sidev * off, self.m(radius), kind, rim, sides=sides)
                break

    def dangle(self, path, rim, inward):
        L = self.L
        if len(path) < 2:
            return path
        out = [path]
        for last, end, prev in ((True, path[-1], path[-2]), (False, path[0], path[1])):
            if nearest_distance(end[None, :], rim)[0] < self.m(0.35):
                d = end - prev
                d /= max(np.linalg.norm(d), 1e-12)
                pts = [end]
                for i in range(1, 4):
                    curl = self.noise.fbm(pts[-1][None, :], 13.0 / L)[0]
                    d = d * 0.7 + inward * (0.25 + 0.4 * curl) + np.cross(d, inward) * 0.35 * curl
                    d /= max(np.linalg.norm(d), 1e-12)
                    pts.append(pts[-1] + d * self.m(0.09))
                if last:
                    out.append(np.array(pts[1:]))
                else:
                    out.insert(0, np.array(pts[1:][::-1]))
        return np.concatenate(out)

    def tube(self, ch, path, r, kind, rim, sides=8):
        L = self.L
        if len(path) < 2:
            return
        tang = np.gradient(path, axis=0)
        tang /= np.maximum(np.linalg.norm(tang, axis=1, keepdims=True), 1e-12)
        # parallel transport of a frame along the path
        ref = np.array([0.0, 1.0, 0.0]) if abs(tang[0][1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        n0 = np.cross(tang[0], ref)
        n0 /= np.linalg.norm(n0)
        normals = [n0]
        for i in range(1, len(path)):
            n = normals[-1] - tang[i] * (normals[-1] @ tang[i])
            n /= max(np.linalg.norm(n), 1e-12)
            normals.append(n)
        normals = np.array(normals)
        binorm = np.cross(tang, normals)
        ang = np.linspace(0, 2 * math.pi, sides + 1)
        ring = np.cos(ang)[None, :, None] * normals[:, None, :] + np.sin(ang)[None, :, None] * binorm[:, None, :]
        V = path[:, None, :] + ring * r
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]) / (STRIP_TILE_M * L * (0.5 if kind == 'cable' else 1.0))
        i = slice(0, -1)
        j = slice(1, None)
        a, b, c, d = V[i, :-1], V[j, :-1], V[j, 1:], V[i, 1:]
        na, nb, nc, nd = ring[i, :-1], ring[j, :-1], ring[j, 1:], ring[i, 1:]
        t0 = np.broadcast_to(ang[None, :-1] / (2 * math.pi), a.shape[:2])
        t1 = np.broadcast_to(ang[None, 1:] / (2 * math.pi), a.shape[:2])
        u0 = np.broadcast_to(s[i, None], a.shape[:2])
        u1 = np.broadcast_to(s[j, None], a.shape[:2])
        flat = lambda x: x.reshape(-1, x.shape[-1]) if x.ndim == 3 else x.reshape(-1)
        tri = quads_to_tris(flat(a), flat(b), flat(c), flat(d))
        nrm = quads_to_tris(flat(na), flat(nb), flat(nc), flat(nd))
        uv = quads_to_tris(self.strip(kind, flat(u0), flat(t0)), self.strip(kind, flat(u1), flat(t0)), self.strip(kind, flat(u1), flat(t1)), self.strip(kind, flat(u0), flat(t1)))
        soot = 1.0 - 0.6 * np.exp(-(nearest_distance(tri.reshape(-1, 3), rim) / self.m(0.3)) ** 2)
        ch.add(tri, nrm, uv, soot.reshape(-1, 3))


def across(axis):
    """Two unit vectors square to the axis and to each other."""
    ref = np.array([0.0, 1.0, 0.0]) if abs(axis[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    e1 = np.cross(axis, ref)
    e1 /= np.linalg.norm(e1)
    return e1, np.cross(axis, e1)


def runs_of(hits, closed=False):
    """The indices of each unbroken run of hits (not None); round the ring when closed."""
    n = len(hits)
    ok = [h is not None for h in hits]
    if not any(ok):
        return []
    if closed and all(ok):
        return [list(range(n)) + [0]]
    start = ok.index(False) + 1 if closed else 0
    order = [(start + i) % n for i in range(n)] if closed else list(range(n))
    out, cur = [], []
    for i in order:
        if ok[i]:
            cur.append(i)
        else:
            if len(cur) > 1:
                out.append(cur)
            cur = []
    if len(cur) > 1:
        out.append(cur)
    return out


def principal_axis(P):
    c = P.mean(axis=0)
    w, v = np.linalg.eigh(np.cov((P - c).T))
    return v[:, -1], c


def slice_mesh(P, T, N, axis, origin):
    """Where the plane through origin across axis meets the mesh: segments (k, 2, 3) and their normals (k, 3)."""
    d = (P - origin) @ axis
    dt = d[T]
    s = np.sign(dt)
    cross = (s.max(axis=1) > 0) & (s.min(axis=1) < 0)
    segs, nrm = [], []
    for tri, dd in zip(T[cross], dt[cross]):
        pts, ns = [], []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            if (dd[i] > 0) != (dd[j] > 0):
                f = dd[i] / (dd[i] - dd[j])
                pts.append(P[tri[i]] + (P[tri[j]] - P[tri[i]]) * f)
                ns.append(N[tri[i]] + (N[tri[j]] - N[tri[i]]) * f)
        if len(pts) == 2:
            segs.append(pts)
            n = ns[0] + ns[1]
            nrm.append(n / max(np.linalg.norm(n), 1e-12))
    return np.array(segs), np.array(nrm)


def ray_hit(o, d, tris):
    """The nearest hit of the ray (o, d) on triangles (k, 3, 3), or None (MÃ¶llerâ€“Trumbore, vectorised)."""
    e1 = tris[:, 1] - tris[:, 0]
    e2 = tris[:, 2] - tris[:, 0]
    pv = np.cross(d, e2)
    det = (e1 * pv).sum(axis=1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    tv = o - tris[:, 0]
    u = (tv * pv).sum(axis=1) * inv
    qv = np.cross(tv, e1)
    v = (qv @ d) * inv
    t = (e2 * qv).sum(axis=1) * inv
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-9)
    if not hit.any():
        return None
    k = np.where(hit, t, np.inf).argmin()
    return o + d * t[k]


# ---------------------------------------------------------------- the run
def run(plan, work, cuts=None):
    """plan: the ship's plan (fracture_tie.py's PLAN); work: .work/<kind>."""
    ship = json.load(open(os.path.join(work, 'ship.json')))
    frame = ship['frame']
    mid = np.array(frame['mid'])
    length = frame['length']
    L = length / frame['metres']  # file units in a metre: the unit frame's 1 is `metres` metres
    U = lambda p: np.asarray(p, float) * length + mid
    hd = Houdini()
    noise = Noise(plan['seed'])
    rng = np.random.default_rng(plan['seed'])
    tol = 1e-5 * length
    source = {}
    split_x = set(plan.get('split_by_x', ()))
    for m in ship['meshes']:
        name = m['name']
        if plan['start'](name, None) is None:
            continue
        g = hd.load_obj(os.path.join(work, 'src', name + '.obj'), name, m['mat'], '', tol)
        if name in split_x:
            pos, neg = hou.Geometry(), hou.Geometry()
            pos.merge(g)
            neg.merge(g)
            pos.deletePrims([p for p in pos.prims() if sum(v.point().position()[0] for v in p.vertices()) / len(p.vertices()) < mid[0]])
            neg.deletePrims([p for p in neg.prims() if sum(v.point().position()[0] for v in p.vertices()) / len(p.vertices()) >= mid[0]])
            for suf, sub in (('_port', pos), ('_starboard', neg)):
                if len(sub.prims()):
                    set_prim(sub, 'mesh', name + suf)
                    source[name + suf] = sub
        else:
            source[name] = g

    def by_cut(value, cut):
        return value.get(cut, value.get('default')) if isinstance(value, dict) else value

    def share_of(share, name):
        return next((v for k, v in share.items() if k != 'default' and name.startswith(k)), share['default'])

    keep = {name for name, g in source.items() if len(g.prims()) <= plan.get('keep_under', 500)}

    def reduce_kept(geo, count, cut):
        """Reduced to about `count`, the small meshes left as they are, the tears kept at the cut's spacing."""
        small = hou.Geometry()
        small.merge(geo)
        small.deletePrims([p for p in small.prims() if p.attribValue('mesh') not in keep])
        rest = hou.Geometry()
        rest.merge(geo)
        rest.deletePrims([p for p in rest.prims() if p.attribValue('mesh') in keep])
        lock = plan.get('tear_lock', 0.05) * L * plan['scale'][cut]
        return merge(small, hd.reduce_to(rest, max(1, count - len(small.prims())), lock_cell=lock))

    out_dir = os.path.join(work, 'cuts')
    os.makedirs(out_dir, exist_ok=True)
    report = {}
    for cut, share in plan['cuts'].items():
        if cuts and cut not in cuts:
            continue
        parts = []
        for name, g in source.items():
            r = hou.Geometry()
            # a small mesh (a wing's flat panel, a lamp) is kept whole: a share of 24 triangles is none
            r.merge(g if name in keep else hd.reduce(g, share_of(share, name) * 100))
            set_prim(r, 'piece', plan['start'](name, cut))
            print('  ', cut, name, len(g.prims()), '->', len(r.prims()), 'prims', flush=True)
            parts.append(r)
        geo = merge(*parts)
        # the Boolean leaves the shell in n-gons round each cut: after the cuts it is brought back to its count
        target = 1.15 * sum(len(p.prims()) for p in parts)
        before_split = None
        for c in plan['steps']:
            if cut in c.get('skip', ()):
                continue
            if c.get('split'):
                before_split = hou.Geometry()
                before_split.merge(geo)
            lo = U(c['lo']) if 'lo' in c else None
            hi = U(c['hi']) if 'hi' in c else None
            cell = c.get('cell', 0.03) * L * plan['scale'][cut] ** 0.7
            amp, freq = c.get('amp', 0.06) * L, c.get('freq', 3.0) / L
            ramp, rfreq = c.get('ridge', 0.025) * L, c.get('ridgefreq', 14.0) / L
            if c['shape'] == 'box':
                lo_, hi_ = np.minimum(lo, hi), np.maximum(lo, hi)
                cutter = box_cutter(lo_, hi_, cell, noise, amp, freq, ramp, rfreq, faces=c.get('faces', 'all'))
            else:
                cutter = ball_cutter(U(c['centre']), c['radius'] * length, cell, noise, amp, freq, ramp, rfreq)
            take, rest = split_by_many(geo, by_cut(c['from'], cut), c.get('meshes'))
            if not len(take.prims()):
                continue
            inside, outside = hd.shatter(take, cutter)
            if c.get('to_inside'):
                set_prim(inside, 'piece', by_cut(c['to_inside'], cut))
            if c.get('to_outside'):
                set_prim(outside, 'piece', by_cut(c['to_outside'], cut))
            print('  ', cut, c.get('name', c['shape']), len(inside.prims()), 'in,', len(outside.prims()), 'out', flush=True)
            geo = merge(rest, inside, outside)
        pieces = {}
        whole = arrays_of(reduce_kept(before_split if before_split is not None else geo, target, cut))
        split = arrays_of(reduce_kept(geo, target * 1.05, cut))
        for pid in plan['pieces']:
            src = split if pid in plan.get('after_split', ()) else whole
            built = build_piece(src, pid, plan, L, noise, rng, plan['scale'][cut])
            if built:
                pieces[pid] = built
        report[cut] = write_cut(out_dir, cut, pieces, ship)
        print(cut, json.dumps(report[cut]['tris']))
    return report


def split_by_many(geo, pieces, meshes=None):
    take, rest = hou.Geometry(), hou.Geometry()
    take.merge(geo)
    rest.merge(geo)

    def wanted(p):
        if p.attribValue('piece') not in pieces:
            return False
        return meshes is None or any((p.attribValue('mesh') == m[1:]) if m.startswith('=') else p.attribValue('mesh').startswith(m) for m in meshes)

    take.deletePrims([p for p in take.prims() if not wanted(p)])
    rest.deletePrims([p for p in rest.prims() if wanted(p)])
    return take, rest


def build_piece(A, pid, plan, L, noise, rng, scale=1.0):
    """One piece: its own shell with its maps and scorch, and the inside its tears show."""
    sel = np.isin(A['piece'], plan['pieces'][pid].get('piece', [pid]))
    T = A['T'][sel]
    if not len(T):
        return {}
    P = A['P']
    uv = A['uv'][sel]
    Nc = A['N'][sel] if A['N'] is not None else None
    mats = A['mat'][sel]
    meshes = A['mesh'][sel]
    rim = A['rim'] > 0.99
    chunks = {}
    rim_points_all = []
    # the inside, round each cut shell (a mesh the plan says has an inside) that has a tear
    for group, style in plan['insides'].items():
        gsel = np.array([any((m == g[1:]) if g.startswith('=') else m.startswith(g) for g in group.split('|')) for m in meshes])
        if not gsel.any():
            continue
        Tg = T[gsel]
        used = np.unique(Tg)
        remap = -np.ones(len(P), dtype=np.int64)
        remap[used] = np.arange(len(used))
        Pg = P[used]
        Tl = remap[Tg]
        Pw, Tw = weld(Pg, Tl, 1e-5 * L)
        rimw = np.zeros(len(Pw), dtype=bool)
        np.logical_or.at(rimw, Tw.reshape(-1), rim[used][Tl].reshape(-1))
        Nw = normals_of(Pw, Tw)
        inside = Interior(L, noise, rng, style, scale)
        ch, rp = inside.build(Pw, Tw, rimw, Nw)
        for k, c in ch.items():
            chunks.setdefault(k, Chunk(k))
            chunks[k].P += c.P
            chunks[k].N += c.N
            chunks[k].UV += c.UV
            chunks[k].C += c.C
        if len(rp):
            rim_points_all.append(rp)
    rim_pts = np.concatenate(rim_points_all) if rim_points_all else np.zeros((0, 3))
    # the shell itself, in its own maps; scorched toward the tears
    tri = P[T]
    d = nearest_distance(tri.reshape(-1, 3), rim_pts).reshape(-1, 3) if len(rim_pts) else np.full(tri.shape[:2], np.inf)
    burn = np.exp(-(d / (0.45 * L)) ** 2) * (0.75 + 0.25 * noise.fbm(tri.reshape(-1, 3), 25.0 / L).reshape(-1, 3))
    soot = np.clip(1.0 - 0.85 * burn, 0.12, 1.0)
    for mat in np.unique(mats):
        k = mats == mat
        chunks.setdefault(mat, Chunk(mat))
        n = Nc[k] if Nc is not None else np.repeat(normals_of(P, T)[T[k]][:, :, :], 1, axis=0)
        chunks[mat].add(tri[k], n, uv[k], soot[k])
    return chunks


def write_cut(out_dir, cut, pieces, ship):
    meta = {'cut': cut, 'kind': ship['kind'], 'frame': ship['frame'], 'pieces': [], 'tris': {}}
    blobs = []
    offset = 0
    for pid, chunks in pieces.items():
        entry = {'id': pid, 'groups': []}
        total = 0
        for mat, ch in chunks.items():
            arr = ch.arrays()
            if arr is None:
                continue
            P, N, UV, C = arr
            UV = UV.copy()
            UV[:, 1] = UV[:, 1] if mat == 'interior' else 1.0 - UV[:, 1]  # back to glTF's v (the OBJ's was flipped)
            g = {'mat': mat, 'count': len(P)}
            for key, a in (('P', P), ('N', N), ('UV', UV), ('C', C)):
                b = a.astype(np.float32).tobytes()
                g[key] = [offset, len(b)]
                blobs.append(b)
                offset += len(b)
            entry['groups'].append(g)
            total += len(P) // 3
        entry['tris'] = total
        meta['pieces'].append(entry)
        meta['tris'][pid] = total
    with open(os.path.join(out_dir, cut + '.bin'), 'wb') as f:
        for b in blobs:
            f.write(b)
    with open(os.path.join(out_dir, cut + '.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    return meta
