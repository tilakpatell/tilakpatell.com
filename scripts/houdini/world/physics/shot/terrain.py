"""The test strip: ripples, band masks, stamps baked at a time, and the displaced mesh.

heights_at(T, footsteps, hover, landings) -> dict of node grids [iz, ix] (height, wet, disturbed, ...), the
stamps baked with physics/bake.py, each print there from its own contact time on. write_mesh() turns it into
a USD layer: tiers of quads (5 mm near the walk lane, 10 mm, 20 mm further out), skirts that hide the cracks
between tiers, primvars for the look, and a flat outer ground to the horizon.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import bake  # noqa: E402
import config as C  # noqa: E402
import stamps_core as sc  # noqa: E402


def xs():
    return C.X0 + C.PX * np.arange(C.NX)


def zs():
    return C.Z0 + C.PX * np.arange(C.NZ)


def smooth(a, b, x):
    return sc.smoothstep(a, b, x)


def band_weights(x):
    """Weights of sand, mud, gravel, hardpan at x (they sum to 1): 0.4 m soft blends at -3, 0, 3 and 6."""
    h = C.BLEND / 2.0
    H = lambda b: smooth(b - h, b + h, x)                      # noqa: E731
    w_mud = H(-3.0) * (1.0 - H(0.0))
    w_gravel = H(0.0) * (1.0 - H(3.0))
    w_hard = H(3.0) * (1.0 - H(6.0))
    w_sand = 1.0 - w_mud - w_gravel - w_hard
    return {"sand": w_sand, "mud": w_mud, "gravel": w_gravel, "hardpan": w_hard}


def base_relief():
    """Sand ripples (8 cm, 6 mm crest to trough, crests across X: they repeat along X) on the sand weight,
    flat at the strip's border. Returns (relief[iz, ix], w_sand[ix], edge[iz, ix])."""
    x, z = xs(), zs()
    X, Z = np.meshgrid(x, z)
    phase = 2 * math.pi * X / C.RIPPLE_WAVELENGTH + 1.4 * sc.value_noise(X, Z, 0.9, seed=21)
    amp = C.RIPPLE_AMPLITUDE * (1.0 + 0.25 * sc.value_noise(X, Z, 0.5, seed=22))
    wsand = band_weights(x)["sand"]
    edge = smooth(0.0, C.EDGE_FADE, np.minimum(np.minimum(X - C.X0, C.X1 - X), np.minimum(Z - C.Z0, C.Z1 - Z)))
    return amp * np.sin(phase) * wsand[None, :] * edge, wsand, edge


_RELIEF = {}


def relief():
    if "r" not in _RELIEF:
        _RELIEF["r"] = base_relief()
    return _RELIEF["r"]


def heights_at(T, footsteps, hover, landings=None):
    """The strip at time T: prints and hover passes with t <= T baked, ripples removed where the ground is
    disturbed or flattened, splash decals added to the wet mask. All arrays [iz, ix] on the node grid."""
    rel, wsand, edge = relief()
    steps = [dict(f) for f in footsteps if f["t"] <= T] + [dict(f) for f in hover if f["t"] <= T]
    zero = np.zeros((C.NZ, C.NX))
    if steps:
        res = bake.apply_stamps(zero, (C.X0, C.Z0), C.PX, steps, C.STAMPS)
    else:
        res = {"heightDelta": zero, **{k: zero for k in bake.LAYERS}}
    wet = res["wet"].copy()
    if landings:
        x, z = xs(), zs()
        for lp in landings:
            if lp["t"] > T or lp["decalRadiusM"] <= 0.0:
                continue
            px_, pz_ = lp["p"][0], lp["p"][2]
            r = max(lp["decalRadiusM"], 0.01)
            i0, i1 = np.searchsorted(x, px_ - 3 * r), np.searchsorted(x, px_ + 3 * r)
            j0, j1 = np.searchsorted(z, pz_ - 3 * r), np.searchsorted(z, pz_ + 3 * r)
            if i1 <= i0 or j1 <= j0:
                continue
            X, Z = np.meshgrid(x[i0:i1], z[j0:j1])
            blob = np.exp(-((X - px_) ** 2 + (Z - pz_) ** 2) / (r * r))
            wet[j0:j1, i0:i1] = np.maximum(wet[j0:j1, i0:i1], blob)
    disturbed = np.maximum(res["disturbed"], res["flatten"])
    h = rel * (1.0 - np.clip(disturbed, 0.0, 1.0)) + res["heightDelta"]
    return {"height": h, "wet": wet, "disturbed": disturbed, "contact": res["contact"], "crack": res["crack"],
            "flatten": res["flatten"], "heightDelta": res["heightDelta"]}


# ------------------------------------------------------------------ mesh

def _tier(H, layers, z_lo, z_hi, step):
    """One tier: node grid ix = 0..NX-1 step, iz from z_lo to z_hi (metres, |z| range handled by caller)."""
    z = zs()
    iz = np.where((z >= z_lo - 1e-9) & (z <= z_hi + 1e-9))[0]
    iz = iz[(iz - iz[0]) % step == 0]
    ix = np.arange(0, C.NX, step)
    # the tier's last node row must reach z_hi exactly
    if abs(z[iz[-1]] - z_hi) > 1e-6:
        iz = np.append(iz, np.where(np.abs(z - z_hi) < 1e-6)[0][0])
    sub = np.ix_(iz, ix)
    Hs = H[sub]
    X, Z = np.meshgrid(xs()[ix], z[iz])
    nz_, nx_ = Hs.shape
    gz, gx = np.gradient(Hs, z[iz], xs()[ix])
    N = np.stack([-gx, np.ones_like(Hs), -gz], axis=-1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    P = np.stack([X, Hs, Z], axis=-1)
    pv = {k: v[sub] for k, v in layers.items()}
    # quads: (i,j) (i,j+1) (i+1,j+1) (i+1,j): counter-clockwise seen from above, normal up
    idx = np.arange(nz_ * nx_).reshape(nz_, nx_)
    quads = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], axis=-1).reshape(-1, 4)
    # skirts: the four border rows, a quad down to SKIRT lower
    base = nz_ * nx_
    rim = [idx[0, :], idx[-1, :][::-1], idx[:, -1], idx[:, 0][::-1]]
    sk_pts, sk_nrm, sk_pv, sk_quads = [], [], {k: [] for k in pv}, []
    flatP, flatN = P.reshape(-1, 3), N.reshape(-1, 3)
    flatpv = {k: v.reshape(-1) for k, v in pv.items()}
    off = base
    for border in rim:
        n = len(border)
        sk_pts.append(flatP[border] - np.array([0, C.SKIRT, 0]))
        sk_nrm.append(flatN[border])
        for k in pv:
            sk_pv[k].append(flatpv[k][border])
        top, low = border, off + np.arange(n)
        sk_quads.append(np.stack([top[:-1], low[:-1], low[1:], top[1:]], axis=-1))
        off += n
    P_all = np.concatenate([flatP] + sk_pts)
    N_all = np.concatenate([flatN] + sk_nrm)
    pv_all = {k: np.concatenate([flatpv[k]] + sk_pv[k]) for k in pv}
    Q = np.concatenate([quads] + sk_quads)
    return P_all.astype(np.float32), N_all.astype(np.float32), Q.astype(np.int32), {k: v.astype(np.float32) for k, v in pv_all.items()}


def write_mesh(path, grids, name="strip"):
    """USD layer /World/Strip with a mesh per tier (a tier below and above z = 0 each) and the outer ground.
    Primvars on the strip: w_sand, w_mud, w_gravel, w_hard (the bands), wet, disturbed."""
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt
    H = grids["height"]
    x = xs()
    bw = band_weights(x)
    wb = {"w_sand": bw["sand"], "w_mud": bw["mud"], "w_gravel": bw["gravel"], "w_hard": bw["hardpan"]}
    layers = {k: np.broadcast_to(v[None, :], (C.NZ, C.NX)) for k, v in wb.items()}
    layers["wet"] = grids["wet"]
    layers["disturbed"] = grids["disturbed"]
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, "/World/Strip")
    stage.SetDefaultPrim(stage.GetPrimAtPath("/World"))
    sizes = {}
    for ti, (a, b, step) in enumerate(C.TIERS):
        for side, (lo, hi) in (("n", (-b, -a)), ("p", (a, b))):
            if b - a <= 0:
                continue
            P, N, Q, pv = _tier(H, layers, lo, hi, step)
            m = UsdGeom.Mesh.Define(stage, "/World/Strip/tier%d%s" % (ti, side))
            m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
            m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(Q), 4, np.int32)))
            m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(Q.reshape(-1)))
            m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N))
            m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
            m.CreateSubdivisionSchemeAttr("none")
            m.CreateDoubleSidedAttr(True)
            m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*[float(c) for c in P.min(0)]), Gf.Vec3f(*[float(c) for c in P.max(0)])]))
            api = UsdGeom.PrimvarsAPI(m)
            for k, v in pv.items():
                pvar = api.CreatePrimvar(k, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex)
                pvar.Set(Vt.FloatArray.FromNumpy(v))
            sizes["tier%d%s" % (ti, side)] = {"points": int(len(P)), "quads": int(len(Q)), "stepM": step * C.PX}
    # the outer ground: four flat rectangles round the strip, to 600 m, sand all over
    R = 600.0
    rects = {"west": (-R, C.X0, -R, R), "east": (C.X1, R, -R, R), "south": (C.X0, C.X1, -R, C.Z0), "north": (C.X0, C.X1, C.Z1, R)}
    for nm, (xa, xb, za, zb) in rects.items():
        m = UsdGeom.Mesh.Define(stage, "/World/Strip/outer_" + nm)
        P = np.array([[xa, 0, za], [xa, 0, zb], [xb, 0, zb], [xb, 0, za]], np.float32)
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        m.CreateFaceVertexCountsAttr([4])
        m.CreateFaceVertexIndicesAttr([0, 1, 2, 3])
        m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(np.tile(np.array([[0, 1, 0]], np.float32), (4, 1))))
        m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        m.CreateSubdivisionSchemeAttr("none")
        m.CreateDoubleSidedAttr(True)
        api = UsdGeom.PrimvarsAPI(m)
        for k, v in (("w_sand", 1.0), ("w_mud", 0.0), ("w_gravel", 0.0), ("w_hard", 0.0), ("wet", 0.0), ("disturbed", 0.0)):
            pvar = api.CreatePrimvar(k, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.constant)
            pvar.Set(Vt.FloatArray([v]))
    stage.GetRootLayer().Save()
    return sizes
