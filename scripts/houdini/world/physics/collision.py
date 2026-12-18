"""Collision proxies and a ground-contact check for every published model.

Run with hython:  hython collision.py [--only name,name] [--out <dir>]
Reads  <TAT_SHARED>/models/<name>/<name>.usd (a pointer to the current version; folders starting with '_' are skipped)
       and life/scale/figure_neutral, life/scale/tusken_test_standin; physics/materials.json.
Writes <TAT_SHARED>/physics/collision/v001/<name>/{collision.usd, collision.glb, meta.json}, report.json, report.md,
       report.png, and physics/collision/current.json.

Per model: world points and triangles of every render mesh (point instancers expanded; skinned meshes in the
rest pose, and in frame 1 of the walk clip if there is one), the ground contact (lowest point, sole set within
2 cm, footprint hull), and proxies in metres in the model frame: hull (<= 256 verts), parts (<= 16 convex
hulls, Houdini's Convex Decomposition SOP, when hull volume / mesh volume > 1.5), and primitive (box, vertical
capsule or sphere, the smallest volume that holds 98% of the vertices).

Pure numpy for everything except the VDB volume and the decomposition (Houdini SOPs). scipy is not in hython,
so the 3D convex hull is a small incremental hull written here (hull3d); it is checked against scipy in test_hull().
"""
import json
import math
import os
import struct
import sys
import time
import traceback

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
OUT_VERSION = "v001"
SOLE_TOL = 0.02
FLOAT_TOL, SINK_TOL = 0.01, -0.02
HULL_MAX_VERTS = 256
PARTS_MAX = 16
CONCAVITY_LIMIT = 1.5
COVER = 0.98
ROCK_DENSITY_FALLBACK = 2400.0

ROCK_PREFIX = ("boulder", "sandstone", "shale", "marl", "cap-", "namaqualand_boulder")
CLUTTER_PREFIX = ("litter-", "brush-", "scrub-", "tuft-")
CREATURES = {"tusken_raider", "bf_gamorrean_guard", "bf_gonk", "bf_scurrier", "bf_treadwell", "figure_neutral",
             "tusken_test_standin"}
# a mass for a model comes from materials.json loads
LOAD_OF = {"tusken_raider": "tusken", "tusken_test_standin": "tusken", "figure_neutral": "person",
           "bf_sandcrawler": "sandcrawler", "khetanna": "khetanna"}


def kind_of(name):
    if name.startswith(CLUTTER_PREFIX):
        return "clutter"
    if name.startswith(ROCK_PREFIX):
        return "rock"
    if name in CREATURES:
        return "creature"
    return "structure"


# ----------------------------------------------------------------------------- model list

def model_list():
    items = []
    mroot = os.path.join(SHARED, "models")
    for n in sorted(os.listdir(mroot)):
        if n.startswith("_") or not os.path.isdir(os.path.join(mroot, n)):
            continue
        p = os.path.join(mroot, n, n + ".usd")
        if os.path.exists(p):
            items.append((n, p.replace("\\", "/")))
    for n in ("figure_neutral", "tusken_test_standin"):
        items.append((n, os.path.join(SHARED, "life", "scale", n + ".usd").replace("\\", "/")))
    return items


# ----------------------------------------------------------------------------- USD loading

def _tri_fan(counts, idx):
    counts = np.asarray(counts, np.int64)
    idx = np.asarray(idx, np.int64)
    if len(counts) == 0:
        return np.zeros((0, 3), np.int64)
    if (counts == 3).all():
        return idx.reshape(-1, 3)
    starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
    tris = []
    for k in range(3, counts.max() + 1):
        sel = np.where(counts >= k)[0]
        s = starts[sel]
        tris.append(np.stack([idx[s], idx[s + k - 2], idx[s + k - 1]], 1))
    t3 = np.where(counts == 3)[0]
    return np.concatenate(tris, 0) if tris else np.zeros((0, 3), np.int64)


def _mat(m):
    return np.array([[m[r][c] for c in range(4)] for r in range(4)], float)


def _xf_points(pts, m):
    """USD row-vector convention: p' = p * M."""
    return pts @ m[:3, :3] + m[3, :3]


class Loaded:
    def __init__(self):
        self.poses = {}          # name -> (points (N,3), tris (M,3))
        self.notes = []
        self.meshes = 0
        self.instances = 0


def _is_render(prim):
    from pxr import UsdGeom
    return UsdGeom.Imageable(prim).GetPurposeAttr().Get() in (None, "default", "render")


def _anim_local(skel_q, anim_prim, time_code):
    """Joint-local matrices in skeleton joint order from a UsdSkelAnimation at time_code (rest for missing joints)."""
    from pxr import UsdSkel, Vt, Gf
    sk = skel_q.GetSkeleton()
    joints = list(sk.GetJointsAttr().Get())
    rest = sk.GetRestTransformsAttr().Get()
    local = [Gf.Matrix4d(m) for m in rest]
    anim = UsdSkel.Animation(anim_prim)
    aj = list(anim.GetJointsAttr().Get())
    tr, ro, sc = anim.GetTranslationsAttr().Get(time_code), anim.GetRotationsAttr().Get(time_code), \
        anim.GetScalesAttr().Get(time_code)
    pos = {j: i for i, j in enumerate(joints)}
    for k, j in enumerate(aj):
        if j not in pos:
            continue
        r = ro[k]
        q = Gf.Quatf(float(r.GetReal()), Gf.Vec3f(*[float(c) for c in r.GetImaginary()]))
        m = Gf.Matrix4d(1.0)
        s = Gf.Matrix4d(1.0)
        s.SetScale(Gf.Vec3d(*[float(c) for c in sc[k]]))
        rm = Gf.Matrix4d(1.0)
        rm.SetRotate(Gf.Quatd(q))
        tm = Gf.Matrix4d(1.0)
        tm.SetTranslate(Gf.Vec3d(*[float(c) for c in tr[k]]))
        local[pos[j]] = s * rm * tm
    return local


def load_model(path):
    from pxr import Usd, UsdGeom, UsdSkel, Gf, Vt
    out = Loaded()
    stage = Usd.Stage.Open(path)
    cache = UsdGeom.XformCache(Usd.TimeCode.Default())
    # meshes that belong to a point instancer prototype or to a skeleton binding are handled apart
    inst_protos = set()
    instancers = []
    for p in stage.Traverse():
        if p.IsA(UsdGeom.PointInstancer):
            instancers.append(p)
            for t in UsdGeom.PointInstancer(p).GetPrototypesRel().GetTargets():
                inst_protos.add(str(t))

    def under_proto(prim):
        s = str(prim.GetPath())
        return any(s == q or s.startswith(q + "/") for q in inst_protos)

    static_pts, static_tris = [], []
    skinned = []
    n_pts = 0

    def add_static(P, T):
        nonlocal n_pts
        static_pts.append(P)
        static_tris.append(T + n_pts)
        n_pts += len(P)

    for prim in stage.Traverse():
        if not prim.IsA(UsdGeom.Mesh) or not _is_render(prim) or under_proto(prim):
            continue
        m = UsdGeom.Mesh(prim)
        P = np.asarray(m.GetPointsAttr().Get(), float)
        if len(P) == 0:
            continue
        out.meshes += 1
        T = _tri_fan(m.GetFaceVertexCountsAttr().Get(), m.GetFaceVertexIndicesAttr().Get())
        if prim.HasAPI(UsdSkel.BindingAPI) and prim.GetRelationship("skel:skeleton"):
            skinned.append((prim, P, T))
            continue
        # also a mesh below a SkelRoot inheriting the binding
        add_static(_xf_points(P, _mat(cache.GetLocalToWorldTransform(prim))), T)

    # point instancers
    for ip in instancers:
        pi = UsdGeom.PointInstancer(ip)
        protos = [stage.GetPrimAtPath(t) for t in pi.GetPrototypesRel().GetTargets()]
        tc = Usd.TimeCode.Default()
        xf = pi.ComputeInstanceTransformsAtTime(tc, tc)
        idxs = pi.GetProtoIndicesAttr().Get() or []
        if not xf or len(idxs) == 0:
            continue
        i2w = _mat(cache.GetLocalToWorldTransform(ip))
        for pk, proto in enumerate(protos):
            inst = [i for i, v in enumerate(idxs) if v == pk]
            if not inst:
                continue
            proot = _mat(cache.GetLocalToWorldTransform(proto))
            proot_inv = np.linalg.inv(proot)
            for mp in Usd.PrimRange(proto):
                if not mp.IsA(UsdGeom.Mesh) or not _is_render(mp):
                    continue
                m = UsdGeom.Mesh(mp)
                P = np.asarray(m.GetPointsAttr().Get(), float)
                T = _tri_fan(m.GetFaceVertexCountsAttr().Get(), m.GetFaceVertexIndicesAttr().Get())
                rel = _mat(cache.GetLocalToWorldTransform(mp)) @ proot_inv       # mesh -> prototype root space
                Pr = _xf_points(P, rel)
                out.meshes += 1
                for i in inst:
                    add_static(_xf_points(Pr, _mat(xf[i]) @ i2w), T)
                    out.instances += 1
    base_pts = np.concatenate(static_pts, 0) if static_pts else np.zeros((0, 3))
    base_tris = np.concatenate(static_tris, 0) if static_tris else np.zeros((0, 3), np.int64)
    out.poses["rest"] = (base_pts, base_tris)

    if skinned:
        # one skeleton cache; group meshes per skel root
        poses = {"rest": ([], [])}
        walk_prims = {}
        for prim, P, T in skinned:
            root = prim
            while root and not root.IsA(UsdSkel.Root):
                root = root.GetParent()
            skcache = UsdSkel.Cache()
            skcache.Populate(UsdSkel.Root(root), Usd.PrimDefaultPredicate)
            sq = skcache.GetSkinningQuery(prim)
            skel = UsdSkel.BindingAPI(prim).GetInheritedSkeleton()
            skel_q = skcache.GetSkelQuery(skel)
            topo = skel_q.GetTopology()
            bind = skel.GetBindTransformsAttr().Get()
            skel_w = _mat(cache.GetLocalToWorldTransform(skel.GetPrim()))
            variants = {}
            rest_local = skel.GetRestTransformsAttr().Get()
            variants["rest"] = [Gf.Matrix4d(m) for m in rest_local]
            anims = [c for c in root.GetChildren() if c.GetName() == "Anims"]
            walk = None
            if anims:
                for c in anims[0].GetChildren():
                    if c.GetName() == "walk" and c.IsA(UsdSkel.Animation):
                        walk = c
            if walk is not None:
                ts = UsdSkel.Animation(walk).GetTranslationsAttr().GetTimeSamples()
                tcode = ts[0] if ts else Usd.TimeCode.Default()
                variants["walk1"] = _anim_local(skel_q, walk, tcode)
                out.notes.append("walk frame 1 = time sample %s" % tcode)
            for vn, local in variants.items():
                xforms = Vt.Matrix4dArray(len(local))
                UsdSkel.ConcatJointTransforms(topo, Vt.Matrix4dArray(local), xforms)
                skin = Vt.Matrix4dArray([Gf.Matrix4d(bind[i]).GetInverse() * xforms[i] for i in range(len(local))])
                pts = Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(P, np.float32))
                if not sq.ComputeSkinnedPoints(skin, pts):
                    out.notes.append("ComputeSkinnedPoints failed on %s" % prim.GetPath())
                    continue
                Q = _xf_points(np.asarray(pts, float), skel_w)
                poses.setdefault(vn, ([], []))
                poses[vn][0].append(Q)
                poses[vn][1].append(T)
        for vn, (pl, tl) in poses.items():
            if not pl:
                continue
            cnt = 0
            tt = []
            for p_, t_ in zip(pl, tl):
                tt.append(t_ + cnt)
                cnt += len(p_)
            P_all = np.concatenate(pl, 0)
            T_all = np.concatenate(tt, 0)
            if vn == "rest" and len(base_pts):
                T_all = np.concatenate([base_tris, T_all + len(base_pts)], 0)
                P_all = np.concatenate([base_pts, P_all], 0)
            elif len(base_pts):
                T_all = np.concatenate([base_tris, T_all + len(base_pts)], 0)
                P_all = np.concatenate([base_pts, P_all], 0)
            out.poses[vn] = (P_all, T_all)
    return out


# ----------------------------------------------------------------------------- convex hull (numpy)

def hull3d(P, seed=0):
    """Incremental 3D convex hull. Returns (verts (K,3), faces (F,3) outward CCW, volume).
    Candidates are the extreme points over many directions first (cheap for millions of points)."""
    P = np.asarray(P, float)
    if len(P) > 6000:
        P = _extreme_subset(P, 3000, seed)
    P = np.unique(np.round(P, 9), axis=0)
    scale = float(np.ptp(P, axis=0).max())
    eps = 1e-10 * max(scale, 1e-9)
    # initial tetrahedron
    i0 = int(np.argmin(P[:, 0]))
    i1 = int(np.argmax(np.linalg.norm(P - P[i0], axis=1)))
    d = P[i1] - P[i0]
    d /= np.linalg.norm(d)
    r = P - P[i0]
    i2 = int(np.argmax(np.linalg.norm(r - np.outer(r @ d, d), axis=1)))
    n = np.cross(P[i1] - P[i0], P[i2] - P[i0])
    n /= np.linalg.norm(n)
    i3 = int(np.argmax(np.abs((P - P[i0]) @ n)))
    if abs((P[i3] - P[i0]) @ n) < eps:
        raise ValueError("degenerate (flat) point set")
    cen = P[[i0, i1, i2, i3]].mean(0)
    cap = 64
    F = np.zeros((cap, 3), np.int64)
    N = np.zeros((cap, 3))
    D = np.zeros(cap)
    alive = np.zeros(cap, bool)
    nf = 0

    def add(a, b, c):
        nonlocal F, N, D, alive, nf, cap
        nn = np.cross(P[b] - P[a], P[c] - P[a])
        ln = np.linalg.norm(nn)
        if ln < 1e-300:
            return
        nn /= ln
        if nn @ (cen - P[a]) > 0:                       # flip to point away from the centre
            b, c = c, b
            nn = -nn
        if nf == cap:
            cap *= 2
            F = np.concatenate([F, np.zeros_like(F)])
            N = np.concatenate([N, np.zeros_like(N)])
            D = np.concatenate([D, np.zeros_like(D)])
            alive = np.concatenate([alive, np.zeros_like(alive)])
        F[nf] = (a, b, c)
        N[nf] = nn
        D[nf] = nn @ P[a]
        alive[nf] = True
        nf += 1

    for a, b, c in ((i0, i1, i2), (i0, i1, i3), (i0, i2, i3), (i1, i2, i3)):
        add(a, b, c)
    rng = np.random.default_rng(seed)
    used = {i0, i1, i2, i3}
    for i in rng.permutation(len(P)):
        if i in used:
            continue
        dist = N[:nf] @ P[i] - D[:nf]
        vis = alive[:nf] & (dist > eps)
        if not vis.any():
            continue
        vf = np.where(vis)[0]
        edges = set()
        for f in vf:
            a, b, c = F[f]
            edges.update(((a, b), (b, c), (c, a)))
        horizon = [(a, b) for (a, b) in edges if (b, a) not in edges]
        alive[vf] = False
        for a, b in horizon:
            add(a, b, i)
    fl = F[:nf][alive[:nf]]
    used = np.unique(fl)
    remap = -np.ones(len(P), np.int64)
    remap[used] = np.arange(len(used))
    V = P[used]
    Fr = remap[fl]
    vol = mesh_volume(V, Fr)
    return V, Fr, abs(vol)


def _extreme_subset(P, ndir, seed=0):
    rng = np.random.default_rng(seed)
    dirs = rng.normal(size=(ndir, 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    dirs = np.concatenate([dirs, np.eye(3), -np.eye(3)])
    keep = set()
    for s in range(0, len(P), 200000):
        chunk = P[s:s + 200000]
        keep.update((s + np.argmax(chunk @ dirs.T, axis=0)).tolist())
    # merge across chunks: re-evaluate winners globally
    cand = P[sorted(keep)]
    win = np.unique(np.argmax(cand @ dirs.T, axis=0))
    return cand[win]


def mesh_volume(P, T):
    """Signed volume by the divergence theorem (closed meshes)."""
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6.0)


def simplify_hull(V, maxv, seed=0):
    """Farthest-point selection of at most maxv hull vertices, re-hulled. Containment is not guaranteed."""
    if len(V) <= maxv:
        return None
    sel = [int(np.argmax(V[:, 0]))]
    dist = np.linalg.norm(V - V[sel[0]], axis=1)
    while len(sel) < maxv:
        j = int(np.argmax(dist))
        sel.append(j)
        dist = np.minimum(dist, np.linalg.norm(V - V[j], axis=1))
    return V[sel]


def hull_capped(P, maxv=HULL_MAX_VERTS, seed=0):
    V, F, vol = hull3d(P, seed)
    full = {"verts": len(V), "volume": vol}
    for _ in range(4):
        if len(V) <= maxv:
            break
        S = simplify_hull(V, maxv, seed)
        V, F, vol2 = hull3d(S, seed)
    vol = abs(mesh_volume(V, F))
    return V, F, vol, full


def hull2d(xz):
    """Andrew's monotone chain. Returns CCW polygon (K,2) and area."""
    pts = np.unique(np.round(xz, 9), axis=0)
    if len(pts) < 3:
        return pts, 0.0
    pts = pts[np.lexsort((pts[:, 1], pts[:, 0]))]

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in pts[::-1]:
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    poly = np.array(lo[:-1] + up[:-1])
    x, y = poly[:, 0], poly[:, 1]
    area = 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))
    return poly, area


def poly_centroid(poly):
    if len(poly) < 3:
        return poly.mean(0) if len(poly) else np.zeros(2)
    x, y = poly[:, 0], poly[:, 1]
    x1, y1 = np.roll(x, -1), np.roll(y, -1)
    cr = x * y1 - x1 * y
    a = cr.sum() / 2.0
    if abs(a) < 1e-12:
        return poly.mean(0)
    return np.array([((x + x1) * cr).sum(), ((y + y1) * cr).sum()]) / (6.0 * a)


def test_hull():
    """Compare hull3d with scipy (system python) on random sets; run with plain python that has scipy."""
    from scipy.spatial import ConvexHull
    rng = np.random.default_rng(1)
    for n in (50, 500, 5000):
        P = rng.normal(size=(n, 3)) * [1, 2, 0.5]
        V, F, vol = hull3d(P)
        assert abs(vol - ConvexHull(P).volume) < 1e-6 * vol, (n, vol, ConvexHull(P).volume)
    print("hull3d ok")


# ----------------------------------------------------------------------------- primitives

def _coverage_box(P, lo, hi):
    return float(((P >= lo) & (P <= hi)).all(1).mean())


def fit_box(P):
    best = None
    for q in (0.0033, 0.002, 0.001, 0.0):
        lo, hi = np.quantile(P, q, axis=0), np.quantile(P, 1 - q, axis=0)
        for _ in range(40):
            if _coverage_box(P, lo, hi) >= COVER:
                break
            c, h = (lo + hi) / 2, (hi - lo) / 2 * 1.02
            lo, hi = c - h, c + h
        if _coverage_box(P, lo, hi) >= COVER:
            vol = float(np.prod(hi - lo))
            if best is None or vol < best["volume"]:
                best = {"kind": "box", "center": ((lo + hi) / 2).tolist(), "size": (hi - lo).tolist(), "volume": vol}
    return best


def fit_sphere(P):
    best = None
    for c in ((np.quantile(P, 0.01, axis=0) + np.quantile(P, 0.99, axis=0)) / 2, P.mean(0), np.median(P, axis=0)):
        r = float(np.quantile(np.linalg.norm(P - c, axis=1), COVER))
        vol = 4.0 / 3.0 * math.pi * r ** 3
        if best is None or vol < best["volume"]:
            best = {"kind": "sphere", "center": c.tolist(), "radius": r, "volume": vol}
    return best


def _capsule_cover(P, cx, cz, r, y0, y1):
    """Fraction of P inside a vertical capsule with end-cap extremes y0 (bottom) and y1 (top)."""
    rho2 = (P[:, 0] - cx) ** 2 + (P[:, 2] - cz) ** 2
    ylo, yhi = y0 + r, y1 - r
    if yhi < ylo:
        ylo = yhi = (y0 + y1) / 2
    dy = np.maximum(0.0, np.maximum(ylo - P[:, 1], P[:, 1] - yhi))
    return float((rho2 + dy ** 2 <= r * r).mean())


def fit_capsule(P):
    best = None
    ylo_all, yhi_all = float(P[:, 1].min()), float(P[:, 1].max())
    centres = [((P[:, 0].min() + P[:, 0].max()) / 2, (P[:, 2].min() + P[:, 2].max()) / 2),
               (float(np.median(P[:, 0])), float(np.median(P[:, 2]))),
               (float(P[:, 0].mean()), float(P[:, 2].mean()))]
    for cx, cz in centres:
        rho = np.sqrt((P[:, 0] - cx) ** 2 + (P[:, 2] - cz) ** 2)
        for qr in (0.9, 0.95, 0.98, 0.99, 1.0):
            r = float(np.quantile(rho, qr))
            for t in (0.0033, 0.001, 0.0):
                y0, y1 = float(np.quantile(P[:, 1], t)), float(np.quantile(P[:, 1], 1 - t))
                rr = max(r, 1e-3)
                for _ in range(200):
                    if _capsule_cover(P, cx, cz, rr, y0, y1) >= COVER:
                        break
                    rr *= 1.03
                    y0 = max(ylo_all, y0 - 0.005 * (yhi_all - ylo_all))      # the capsule never goes below the model
                    y1 = min(yhi_all, y1 + 0.005 * (yhi_all - ylo_all))
                if _capsule_cover(P, cx, cz, rr, y0, y1) < COVER:
                    continue
                h = max(y1 - y0 - 2 * rr, 0.0)
                vol = math.pi * rr * rr * h + 4.0 / 3.0 * math.pi * rr ** 3
                if best is None or vol < best["volume"]:
                    best = {"kind": "capsule", "center": [cx, (y0 + y1) / 2, cz], "radius": rr,
                            "height": h, "yBottom": y0, "yTop": y1, "volume": vol}
    return best


def best_primitive(P, kinds=("box", "capsule", "sphere"), max_pts=300000):
    if len(P) > max_pts:
        P = P[np.random.default_rng(0).choice(len(P), max_pts, replace=False)]
    fits = {"box": fit_box, "capsule": fit_capsule, "sphere": fit_sphere}
    cands = [fits[k](P) for k in kinds]
    cands = [c for c in cands if c]
    return min(cands, key=lambda c: c["volume"]), cands


# ----------------------------------------------------------------------------- Houdini: VDB volume, decomposition

def _hou_mesh_file(P, T, path):
    import hou
    g = hou.Geometry()
    g.createPoints([tuple(x) for x in P.tolist()])
    g.createPolygons([tuple(r) for r in T.tolist()])
    g.saveToFile(path)


def hou_closed_mesh(P, T, ext, nvox=80, tmp=None):
    """Mesh -> VDB (signed distance, interior filled) -> polygons. Returns (P2, T2, volume m3).
    The volume is the signed volume of the VDB isosurface; open meshes fill only where they enclose space."""
    import hou
    tmp = tmp or os.path.join(os.environ.get("TEMP", "."), "tat_collision_mesh.bgeo.sc")
    _hou_mesh_file(P, T, tmp)
    net = hou.node("/obj").createNode("geo", "collision_tmp")
    try:
        f = net.createNode("file")
        f.parm("file").set(tmp.replace("\\", "/"))
        v = net.createNode("vdbfrompolygons")
        v.setInput(0, f)
        v.parm("useworldspaceunits").set(1)
        v.parm("voxelsize").set(ext / nvox)
        v.parm("fillinterior").set(1)
        c = net.createNode("convertvdb")
        c.setInput(0, v)
        c.parm("conversion").set(2)                      # polygons
        c.cook(force=True)
        g = c.geometry()
        if not g.prims():
            return np.zeros((0, 3)), np.zeros((0, 3), np.int64), 0.0
        P2 = np.array(g.pointFloatAttribValues("P")).reshape(-1, 3)
        counts, idx = [], []
        for pr in g.prims():
            vs = [vx.point().number() for vx in pr.vertices()]
            counts.append(len(vs))
            idx.extend(vs)
        T2 = _tri_fan(counts, idx)
        return P2, T2, abs(mesh_volume(P2, T2))
    finally:
        net.destroy()


def hou_decompose(P2, T2, ext, tmp=None):
    """Convex Decomposition SOP on a closed mesh; raises Max Concavity until at most PARTS_MAX pieces.
    Returns list of point arrays and the concavity used."""
    import hou
    tmp = tmp or os.path.join(os.environ.get("TEMP", "."), "tat_collision_dec.bgeo.sc")
    _hou_mesh_file(P2, T2, tmp)
    net = hou.node("/obj").createNode("geo", "collision_dec")
    try:
        f = net.createNode("file")
        f.parm("file").set(tmp.replace("\\", "/"))
        d = net.createNode("convexdecomposition")
        d.setInput(0, f)
        d.parm("usepieceattrib").set(0)
        for mc in (0.2, 0.3, 0.5, 0.8, 1.2, 2.0, 4.0, 8.0, 20.0, 100.0):
            d.parm("maxconcavity").set(mc)
            d.cook(force=True)
            g = d.geometry()
            seg = np.array(g.primIntAttribValues("segment"))
            n = len(set(seg.tolist()))
            if n <= PARTS_MAX:
                pos = np.array(g.pointFloatAttribValues("P")).reshape(-1, 3)
                prim_pts = []
                for pr in g.prims():
                    prim_pts.append([vx.point().number() for vx in pr.vertices()])
                pieces = []
                for s in sorted(set(seg.tolist())):
                    ids = sorted({p for k, ps in enumerate(prim_pts) if seg[k] == s for p in ps})
                    pieces.append(pos[ids])
                return pieces, mc
        return [], None
    finally:
        net.destroy()


# ----------------------------------------------------------------------------- analysis of one model

def ground_contact(P):
    ymin = float(P[:, 1].min())
    sole = P[P[:, 1] <= ymin + SOLE_TOL]
    poly, area = hull2d(sole[:, [0, 2]])
    cen = poly_centroid(poly) if area > 0 else sole[:, [0, 2]].mean(0)
    flag = "FLOAT" if ymin > FLOAT_TOL else ("SINK" if ymin < SINK_TOL else "OK")
    return {"yMin": round(ymin, 4), "flag": flag, "soleVerts": int(len(sole)),
            "footprintAreaM2": round(float(area), 5),
            "contactCentreOffsetM": [round(float(cen[0]), 4), round(float(cen[1]), 4)],
            "footprintHull": np.round(poly, 4).tolist() if len(poly) <= 64 else np.round(poly[:: max(1, len(poly) // 64)], 4).tolist()}


def analyse(name, path, materials):
    t0 = time.time()
    L = load_model(path)
    P, T = L.poses["rest"]
    if len(P) == 0:
        raise ValueError("no render meshes")
    kind = kind_of(name)
    ext = float(np.ptp(P, axis=0).max())
    meta = {"name": name, "kind": kind, "source": path, "meshes": L.meshes, "instances": L.instances,
            "vertsIn": int(len(P)), "trisIn": int(len(T)), "notes": list(L.notes),
            "bboxMin": np.round(P.min(0), 4).tolist(), "bboxMax": np.round(P.max(0), 4).tolist()}
    meta["contact"] = ground_contact(P)
    meta["yMin"] = meta["contact"]["yMin"]
    flags = [meta["contact"]["flag"]]
    meta["poses"] = {"rest": {"yMin": meta["yMin"], "flag": meta["contact"]["flag"]}}
    for pn, (Pp, Tp) in L.poses.items():
        if pn == "rest":
            continue
        c = ground_contact(Pp)
        meta["poses"][pn] = {"yMin": c["yMin"], "flag": c["flag"], "footprintAreaM2": c["footprintAreaM2"]}
        flags.append(c["flag"])
    meta["flag"] = meta["contact"]["flag"]
    meta["flagAnyPose"] = next((f for f in ("SINK", "FLOAT") if f in flags), "OK")

    # hull
    Vh, Fh, hvol, full = hull_capped(P)
    # volume and concavity from a VDB of the mesh
    P2, T2, vol = hou_closed_mesh(P, T, ext, nvox=80)
    ratio = (full["volume"] / vol) if vol > 0 else float("inf")
    meta["volumeM3"] = round(vol, 5)
    meta["hullVolumeM3"] = round(full["volume"], 5)
    meta["concavityRatio"] = round(ratio, 3) if math.isfinite(ratio) else None
    meta["hullFullVerts"] = full["verts"]
    proxies = {"hull": {"verts": Vh, "faces": Fh}}
    meta["hull"] = {"verts": int(len(Vh)), "faces": int(len(Fh)), "volumeM3": round(hvol, 5)}

    # parts
    parts = None
    if kind in ("structure", "creature") and ratio > CONCAVITY_LIMIT and len(P2):
        pieces, mc = hou_decompose(P2, T2, ext)
        if pieces:
            parts = []
            for pc in pieces:
                if len(pc) < 4:
                    continue
                try:
                    V, F, vl, _ = hull_capped(pc, 64)
                    parts.append({"verts": V, "faces": F, "volume": vl})
                except ValueError:
                    pass
            proxies["parts"] = parts
            meta["parts"] = {"method": "Houdini convexdecomposition SOP on a VDB isosurface (voxel ext/80)",
                             "maxConcavity": mc, "count": len(parts),
                             "vertsPerPart": [int(len(p["verts"])) for p in parts],
                             "volumeSumM3": round(sum(p["volume"] for p in parts), 5)}
    # primitive
    if kind == "creature":
        prim, cands = best_primitive(P, ("capsule",))
    elif kind == "clutter":
        prim, cands = best_primitive(P, ("sphere", "box"))
    else:
        prim, cands = best_primitive(P)
    meta["primitive"] = {k: (round(v, 5) if isinstance(v, float) else ([round(x, 5) for x in v] if isinstance(v, list) else v))
                         for k, v in prim.items()}
    meta["primitiveCandidates"] = {c["kind"]: round(c["volume"], 5) for c in cands}
    proxies["primitive"] = prim

    # primary proxy, mass, material
    rock = materials["materials"]["rock"]
    if kind == "rock":
        primary = "hull"
    elif kind == "creature":
        primary = "primitive"
    elif kind == "clutter":
        primary = "primitive"
    else:
        primary = "parts" if parts else "hull"
    meta["primaryProxy"] = primary
    meta["noCollideForWalkers"] = kind == "clutter"
    mass, msrc = None, None
    if kind == "rock":
        mass = round(vol * rock["density"], 2)
        msrc = "volume %.4g m3 (VDB) x %g kg/m3 (materials.json rock.density)" % (vol, rock["density"])
    elif name in LOAD_OF:
        ld = LOAD_OF[name]
        mass = materials["loads"][ld]["massKg"]
        msrc = "materials.json loads.%s.massKg" % ld
    meta["massKg"] = mass
    meta["massSource"] = msrc
    if kind == "rock":
        meta["material"] = {"name": "rock", "friction": rock["rigid"]["friction"],
                            "restitution": rock["rigid"]["restitution"], "src": "materials.json rock.rigid"}
    else:
        meta["material"] = {"name": "default", "friction": 0.6, "restitution": 0.2, "src": "default 0.6 / 0.2"}
    meta["timeS"] = round(time.time() - t0, 2)
    return meta, proxies, L


# ----------------------------------------------------------------------------- tessellation, USD, GLB

def box_mesh(c, s):
    c, s = np.asarray(c, float), np.asarray(s, float) / 2
    V = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * s + c
    F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1],
                  [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    # fix winding to outward
    ctr = V.mean(0)
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    flip = np.einsum("ij,ij->i", n, V[F[:, 0]] - ctr) < 0
    F[flip] = F[flip][:, ::-1]
    return V, F


def capsule_mesh(c, r, h, seg=20, rings=8):
    """Vertical capsule: cylinder of length h between two hemispheres of radius r, centred on c."""
    th = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    rows = []
    for k in range(rings + 1):                         # top cap, pole to equator
        a = (math.pi / 2) * (1 - k / rings)
        rows.append((r * math.cos(a), r * math.sin(a) + h / 2))
    for k in range(rings + 1):                         # bottom cap, equator to pole
        a = -(math.pi / 2) * (k / rings)
        rows.append((r * math.cos(a), r * math.sin(a) - h / 2))
    V, F = [], []
    for i, (rad, y) in enumerate(rows):
        if rad < 1e-9:
            V.append([0.0, y, 0.0])
        else:
            for t in th:
                V.append([rad * math.cos(t), y, rad * math.sin(t)])
    idx = []
    pos = 0
    for rad, y in rows:
        if rad < 1e-9:
            idx.append((pos, 1))
            pos += 1
        else:
            idx.append((pos, seg))
            pos += seg
    for (s0, n0), (s1, n1) in zip(idx[:-1], idx[1:]):
        if n0 == 1:
            for k in range(seg):
                F.append([s0, s1 + (k + 1) % seg, s1 + k])
        elif n1 == 1:
            for k in range(seg):
                F.append([s0 + k, s0 + (k + 1) % seg, s1])
        else:
            for k in range(seg):
                a, b = s0 + k, s0 + (k + 1) % seg
                c_, d = s1 + k, s1 + (k + 1) % seg
                F.append([a, b, c_])
                F.append([b, d, c_])
    V, F = np.array(V) + np.asarray(c, float), np.array(F)
    ctr = np.asarray(c, float)
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    flip = np.einsum("ij,ij->i", n, V[F[:, 0]] - ctr) < 0
    if flip.mean() > 0.5:
        F = F[:, ::-1]
    return V, F


def sphere_mesh(c, r, seg=20, rings=12):
    return capsule_mesh(c, r, 0.0, seg, rings)


def primitive_mesh(p):
    if p["kind"] == "box":
        return box_mesh(p["center"], p["size"])
    if p["kind"] == "sphere":
        return sphere_mesh(p["center"], p["radius"])
    return capsule_mesh(p["center"], p["radius"], p["height"])


def write_glb(path, meshes):
    """meshes: list of (name, V, F, extras). One node per proxy."""
    bin_ = bytearray()
    views, accs, ms, nodes = [], [], [], []
    for name, V, F, extras in meshes:
        V32 = np.ascontiguousarray(V, np.float32)
        F32 = np.ascontiguousarray(F, np.uint32)
        for arr, tgt in ((V32, 34962), (F32, 34963)):
            off = len(bin_)
            bin_ += arr.tobytes()
            while len(bin_) % 4:
                bin_ += b"\0"
            views.append({"buffer": 0, "byteOffset": off, "byteLength": arr.nbytes, "target": tgt})
        va = len(accs)
        accs.append({"bufferView": len(views) - 2, "componentType": 5126, "count": len(V32), "type": "VEC3",
                     "min": V32.min(0).tolist(), "max": V32.max(0).tolist()})
        accs.append({"bufferView": len(views) - 1, "componentType": 5125, "count": F32.size, "type": "SCALAR"})
        ms.append({"name": name, "primitives": [{"attributes": {"POSITION": va}, "indices": va + 1, "mode": 4}]})
        nodes.append({"name": name, "mesh": len(ms) - 1, "extras": extras})
    js = {"asset": {"version": "2.0", "generator": "tat physics collision.py"},
          "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": ms,
          "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(bin_)}]}
    jb = json.dumps(js, separators=(",", ":")).encode()
    while len(jb) % 4:
        jb += b" "
    total = 12 + 8 + len(jb) + 8 + len(bin_)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<I4s", len(jb), b"JSON") + jb)
        f.write(struct.pack("<I4s", len(bin_), b"BIN\0") + bytes(bin_))


def write_usd(path, meta, proxies):
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdPhysics, UsdShade, Vt
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, "/Collision")
    stage.SetDefaultPrim(root.GetPrim())
    rp = root.GetPrim()
    rp.SetCustomDataByKey("tat:model", meta["name"])
    rp.SetCustomDataByKey("tat:primaryProxy", meta["primaryProxy"])
    rp.SetCustomDataByKey("tat:noCollideForWalkers", bool(meta["noCollideForWalkers"]))
    if meta["massKg"]:
        UsdPhysics.RigidBodyAPI.Apply(rp)
        UsdPhysics.MassAPI.Apply(rp).CreateMassAttr(float(meta["massKg"]))
    mt = meta["material"]
    UsdGeom.Scope.Define(stage, "/Collision/Materials")
    mat = UsdShade.Material.Define(stage, "/Collision/Materials/%s" % mt["name"])
    ma = UsdPhysics.MaterialAPI.Apply(mat.GetPrim())
    ma.CreateStaticFrictionAttr(float(mt["friction"]))
    ma.CreateDynamicFrictionAttr(float(mt["friction"]))
    ma.CreateRestitutionAttr(float(mt["restitution"]))
    if meta["massKg"] and meta["material"]["name"] == "rock":
        UsdPhysics.MaterialAPI(mat.GetPrim()).CreateDensityAttr(2400.0)

    def finish(prim, name, kind):
        UsdPhysics.CollisionAPI.Apply(prim)
        UsdPhysics.CollisionAPI(prim).CreateCollisionEnabledAttr(name == meta["primaryProxy"] or name.startswith(
            meta["primaryProxy"] + "/"))
        UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat, UsdShade.Tokens.weakerThanDescendants, "physics")
        prim.SetCustomDataByKey("tat:proxy", kind)

    def mesh(path, V, F, name, kind):
        m = UsdGeom.Mesh.Define(stage, path)
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(V, np.float32)))
        m.CreateFaceVertexCountsAttr(Vt.IntArray([3] * len(F)))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.ascontiguousarray(F.ravel(), np.int32)))
        m.CreateSubdivisionSchemeAttr("none")
        m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*V.min(0).tolist()), Gf.Vec3f(*V.max(0).tolist())]))
        UsdGeom.Imageable(m).CreatePurposeAttr("guide")
        finish(m.GetPrim(), name, kind)
        UsdPhysics.MeshCollisionAPI.Apply(m.GetPrim()).CreateApproximationAttr("convexHull")

    h = proxies["hull"]
    mesh("/Collision/hull", h["verts"], h["faces"], "hull", "hull")
    if proxies.get("parts"):
        UsdGeom.Scope.Define(stage, "/Collision/parts")
        for i, pc in enumerate(proxies["parts"]):
            mesh("/Collision/parts/part_%02d" % i, pc["verts"], pc["faces"], "parts/part_%02d" % i, "part")
    p = proxies["primitive"]
    if p["kind"] == "box":
        g = UsdGeom.Cube.Define(stage, "/Collision/primitive")
        g.CreateSizeAttr(1.0)
        g.AddTranslateOp().Set(Gf.Vec3d(*p["center"]))
        g.AddScaleOp().Set(Gf.Vec3f(*p["size"]))
    elif p["kind"] == "sphere":
        g = UsdGeom.Sphere.Define(stage, "/Collision/primitive")
        g.CreateRadiusAttr(float(p["radius"]))
        g.AddTranslateOp().Set(Gf.Vec3d(*p["center"]))
    else:
        g = UsdGeom.Capsule.Define(stage, "/Collision/primitive")
        g.CreateAxisAttr("Y")
        g.CreateRadiusAttr(float(p["radius"]))
        g.CreateHeightAttr(float(p["height"]))
        g.AddTranslateOp().Set(Gf.Vec3d(*p["center"]))
    UsdGeom.Imageable(g).CreatePurposeAttr("guide")
    finish(g.GetPrim(), "primitive", p["kind"])
    stage.GetRootLayer().Save()


def write_model(out_dir, meta, proxies):
    os.makedirs(out_dir, exist_ok=True)
    write_usd(os.path.join(out_dir, "collision.usd"), meta, proxies)
    ms = [("hull", proxies["hull"]["verts"], proxies["hull"]["faces"], {"kind": "hull"})]
    for i, pc in enumerate(proxies.get("parts") or []):
        ms.append(("part_%02d" % i, pc["verts"], pc["faces"], {"kind": "part"}))
    V, F = primitive_mesh(proxies["primitive"])
    ms.append(("primitive_" + proxies["primitive"]["kind"], V, F, {"kind": proxies["primitive"]["kind"]}))
    ms = [(n, V_, F_, dict(ex, primary=(ex["kind"] == meta["primaryProxy"] or
                                         (meta["primaryProxy"] == "primitive" and n.startswith("primitive")) or
                                         (meta["primaryProxy"] == "parts" and n.startswith("part")))))
          for n, V_, F_, ex in ms]
    write_glb(os.path.join(out_dir, "collision.glb"), ms)
    with open(os.path.join(out_dir, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)


# ----------------------------------------------------------------------------- reports

def proxy_summary(meta):
    s = ["hull %d" % meta["hull"]["verts"]]
    if meta.get("parts"):
        s.append("parts %d (%d verts)" % (meta["parts"]["count"], sum(meta["parts"]["vertsPerPart"])))
    s.append("primitive %s" % meta["primitive"]["kind"])
    return ", ".join(s)


def write_reports(root, metas, failures):
    rows = []
    for m in metas:
        rows.append({"name": m["name"], "kind": m["kind"], "yMin": m["yMin"], "flag": m["flag"],
                     "poses": m["poses"], "primaryProxy": m["primaryProxy"], "proxies": proxy_summary(m),
                     "hullVerts": m["hull"]["verts"], "partsCount": (m.get("parts") or {}).get("count", 0),
                     "primitive": m["primitive"]["kind"], "massKg": m["massKg"],
                     "concavityRatio": m["concavityRatio"], "footprintAreaM2": m["contact"]["footprintAreaM2"],
                     "noCollideForWalkers": m["noCollideForWalkers"]})
    with open(os.path.join(root, "report.json"), "w") as f:
        json.dump({"version": OUT_VERSION, "models": rows, "failures": failures}, f, indent=1)
    lines = ["# Collision proxies v001", "",
             "y_min is the lowest point of the model in its own frame (origin = ground contact). OK: -0.02 <= y_min <= 0.01 m; "
             "FLOAT: y_min > +0.01; SINK: y_min < -0.02. Pose column: other poses (walk frame 1) when the model has a skeleton.", "",
             "| model | kind | y_min m | flag | other poses | footprint m2 | concavity | proxies | primary | mass kg |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        op = "; ".join("%s %.3f %s" % (k, v["yMin"], v["flag"]) for k, v in r["poses"].items() if k != "rest") or "-"
        lines.append("| %s | %s | %.3f | %s | %s | %s | %s | %s | %s | %s |" % (
            r["name"], r["kind"], r["yMin"], r["flag"], op, r["footprintAreaM2"],
            r["concavityRatio"], r["proxies"], r["primaryProxy"],
            ("%g" % r["massKg"]) if r["massKg"] else "-"))
    if failures:
        lines += ["", "Failed to load or process:", ""] + ["- %s: %s" % (k, v) for k, v in failures.items()]
    with open(os.path.join(root, "report.md"), "w") as f:
        f.write("\n".join(lines) + "\n")


def contact_sheet(path, metas, loads, cols=6, tw=320, th=300):
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.load_default(size=13)
    rows = (len(metas) + cols - 1) // cols
    im = Image.new("RGB", (cols * tw, rows * th), (24, 26, 32))
    dr = ImageDraw.Draw(im)
    for i, m in enumerate(metas):
        P = loads[m["name"]]
        ox, oy = (i % cols) * tw, (i // cols) * th
        x, y = P[:, 0], P[:, 1]
        pr = m["primitive"]
        xs0, xs1, ys0, ys1 = float(x.min()), float(x.max()), float(min(y.min(), 0.0)), float(y.max())
        ext = max(xs1 - xs0, ys1 - ys0, 1e-3)
        pad = 24
        s = (min(tw, th - 22) - 2 * pad) / ext
        ax = ox + tw / 2 - (xs0 + xs1) / 2 * s
        gy = oy + th - 14 - pad - (0 - ys0) * s
        # silhouette: splat the points
        sel = P if len(P) <= 150000 else P[np.random.default_rng(0).choice(len(P), 150000, replace=False)]
        px = np.clip((sel[:, 0] * s + ax - ox).astype(int), 0, tw - 1)
        py = np.clip((gy - sel[:, 1] * s - oy).astype(int), 0, th - 1)
        tile = np.zeros((th, tw), bool)
        tile[py, px] = True
        # thicken one pixel
        t2 = tile.copy()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            t2 |= np.roll(np.roll(tile, dx, 1), dy, 0)
        arr = np.asarray(im.crop((ox, oy, ox + tw, oy + th))).copy()
        arr[t2] = (150, 154, 164)
        im.paste(Image.fromarray(arr), (ox, oy))
        dr = ImageDraw.Draw(im)
        dr.line([ox + 4, gy, ox + tw - 4, gy], fill=(60, 220, 90), width=1)
        red = (235, 50, 50)
        if pr["kind"] == "box":
            cx, cy = pr["center"][0], pr["center"][1]
            sx, sy = pr["size"][0], pr["size"][1]
            dr.rectangle([ax + (cx - sx / 2) * s, gy - (cy + sy / 2) * s, ax + (cx + sx / 2) * s, gy - (cy - sy / 2) * s],
                         outline=red, width=2)
        elif pr["kind"] == "sphere":
            cx, cy, r = pr["center"][0], pr["center"][1], pr["radius"]
            dr.ellipse([ax + (cx - r) * s, gy - (cy + r) * s, ax + (cx + r) * s, gy - (cy - r) * s], outline=red, width=2)
        else:
            cx, r, h = pr["center"][0], pr["radius"], pr["height"]
            cy = pr["center"][1]
            top, bot = cy + h / 2, cy - h / 2
            pts = []
            for a in np.linspace(0, math.pi, 17):
                pts.append((ax + (cx + r * math.cos(a)) * s, gy - (top + r * math.sin(a)) * s))
            for a in np.linspace(math.pi, 2 * math.pi, 17):
                pts.append((ax + (cx + r * math.cos(a)) * s, gy - (bot + r * math.sin(a)) * s))
            dr.polygon(pts, outline=red, width=2)
        fc = {"OK": (200, 200, 200), "FLOAT": (255, 190, 60), "SINK": (255, 90, 90)}[m["flag"]]
        dr.text((ox + 6, oy + 4), m["name"], fill=(255, 255, 255), font=font)
        dr.text((ox + 6, oy + 20), "y_min %.3f  %s  %.1f m" % (m["yMin"], m["flag"], ext), fill=fc, font=font)
        dr.rectangle([ox, oy, ox + tw - 1, oy + th - 1], outline=(60, 62, 70))
    im.save(path)


# ----------------------------------------------------------------------------- main

def main():
    only = None
    out = os.path.join(SHARED, "physics", "collision", OUT_VERSION)
    a = sys.argv[1:]
    while a:
        k = a.pop(0)
        if k == "--only":
            only = set(a.pop(0).split(","))
        elif k == "--out":
            out = a.pop(0)
    materials = json.load(open(os.path.join(HERE, "materials.json")))
    os.makedirs(out, exist_ok=True)
    metas, failures, pts = [], {}, {}
    for name, path in model_list():
        if only and name not in only:
            continue
        t = time.time()
        try:
            meta, proxies, L = analyse(name, path, materials)
            write_model(os.path.join(out, name), meta, proxies)
            metas.append(meta)
            pts[name] = L.poses["rest"][0]
            print("OK %-34s y_min %8.3f %-5s %-9s %s mass %s  %.1fs" % (
                name, meta["yMin"], meta["flag"], meta["kind"], proxy_summary(meta), meta["massKg"], time.time() - t),
                flush=True)
        except Exception as e:
            failures[name] = "%s: %s" % (type(e).__name__, e)
            print("FAIL", name, failures[name], flush=True)
            traceback.print_exc()
    if not only:
        write_reports(out, metas, failures)
        contact_sheet(os.path.join(out, "report.png"), metas, pts)
        cur = os.path.join(os.path.dirname(out), "current.json")
        with open(cur, "w") as f:
            json.dump({"version": OUT_VERSION, "path": OUT_VERSION}, f)
    print("done: %d models, %d failures" % (len(metas), len(failures)))


if __name__ == "__main__":
    main()
