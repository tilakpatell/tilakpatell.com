"""The test strip: ripples, band masks, stamps baked at a time, and the displaced mesh.

Four 2.4 m bands from x = -6 (sand, mud, gravel, hardpan), sand beyond them. Outside the 14 x 8 m strip the
bands blend to sand over 1 m, and the same sand ripples carry on over a 2 cm ring of mesh to 12-16 m, fading to
flat over the last metre, so there is no edge to the strip.

heights_at(T, footsteps, hover, landings) -> node grids [iz, ix] (height, wet, disturbed, ...), the stamps baked
with physics/bake.py with every footstep whose contact time t <= T (each print is there from its own contact
time on). write_mesh() turns it into a USD layer: tiers of quads (5 mm within 1 m of the walk lane, 1 cm to
2.5 m, 2 cm further), the ripple ring, skirts that hide the cracks between pieces, primvars for the look, and a
flat outer ground to the horizon.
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


def band_weights_x(x):
    """Weights of sand, mud, gravel, hardpan along x (they sum to 1): 0.4 m soft blends at the band edges."""
    h = C.BLEND / 2.0
    e1, e2, e3, e4 = C.BANDS[1][1], C.BANDS[2][1], C.BANDS[3][1], C.BANDS[3][2]
    H = lambda b: smooth(b - h, b + h, x)                      # noqa: E731
    w_mud = H(e1) * (1.0 - H(e2))
    w_gravel = H(e2) * (1.0 - H(e3))
    w_hard = H(e3) * (1.0 - H(e4))
    return {"sand": 1.0 - w_mud - w_gravel - w_hard, "mud": w_mud, "gravel": w_gravel, "hardpan": w_hard}


def outside_blend(X, Z):
    """0 inside the strip, rising to 1 over 1 m outside it: the bands give way to sand."""
    dx = np.maximum(np.maximum(C.X0 - X, X - C.X1), 0.0)
    dz = np.maximum(np.maximum(C.Z0 - Z, Z - C.Z1), 0.0)
    return smooth(0.0, C.OUTER_BLEND, np.hypot(dx, dz))


def weights(X, Z):
    """The four band weights at (X, Z) (broadcast arrays), blended to sand outside the strip."""
    bw = band_weights_x(X)
    b = outside_blend(X, Z)
    w = {k: v * (1.0 - b) for k, v in bw.items() if k != "sand"}
    w["sand"] = 1.0 - w["mud"] - w["gravel"] - w["hardpan"]
    return w


def ripple(X, Z):
    """Sand ripples: 8 cm wavelength, 6 mm crest to trough, crests across X (they repeat along X)."""
    phase = 2 * math.pi * X / C.RIPPLE_WAVELENGTH + 1.4 * sc.value_noise(X, Z, 0.9, seed=21)
    amp = C.RIPPLE_AMPLITUDE * (1.0 + 0.25 * sc.value_noise(X, Z, 0.5, seed=22))
    return amp * np.sin(phase)


def ring_fade(X, Z):
    x0, x1, z0, z1 = C.RING
    return smooth(0.0, C.RING_FADE, np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Z - z0, z1 - Z)))


def relief_at(X, Z, w_sand=None):
    if w_sand is None:
        w_sand = weights(X, Z)["sand"]
    return ripple(X, Z) * w_sand * ring_fade(X, Z)


_RELIEF = {}


def relief():
    """Ripple relief of the strip's node grid [iz, ix]."""
    if "r" not in _RELIEF:
        X, Z = np.meshgrid(xs(), zs())
        _RELIEF["r"] = relief_at(X, Z)
    return _RELIEF["r"]


def heights_at(T, footsteps, hover, landings=None):
    """The strip at time T: prints and hover passes with t <= T baked, ripples removed where the ground is
    disturbed or flattened, splash decals added to the wet mask. All arrays [iz, ix] on the node grid."""
    rel = relief()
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

def _grid_mesh(xv, zv, Hs, pv):
    """A quad mesh over the node grid (xv along columns, zv along rows) with vertex normals, the four border rows
    dropped SKIRT as a skirt, and the primvar arrays pv {name: [nz, nx]}. Returns P, N, quads, pv (flat)."""
    nz_, nx_ = Hs.shape
    X, Z = np.meshgrid(xv, zv)
    gz, gx = np.gradient(Hs, zv, xv)
    N = np.stack([-gx, np.ones_like(Hs), -gz], axis=-1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    P = np.stack([X, Hs, Z], axis=-1)
    idx = np.arange(nz_ * nx_).reshape(nz_, nx_)
    # (z0,x0) (z1,x0) (z1,x1) (z0,x1): counter-clockwise seen from above, normal up
    quads = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], axis=-1).reshape(-1, 4)
    base = nz_ * nx_
    rim = [idx[0, :], idx[-1, :][::-1], idx[:, -1], idx[:, 0][::-1]]
    flatP, flatN = P.reshape(-1, 3), N.reshape(-1, 3)
    flatpv = {k: np.asarray(v).reshape(-1) for k, v in pv.items()}
    sk_pts, sk_nrm, sk_pv, sk_quads = [], [], {k: [] for k in pv}, []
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
    return (P_all.astype(np.float32), N_all.astype(np.float32), Q.astype(np.int32),
            {k: v.astype(np.float32) for k, v in pv_all.items()})


def _tier(H, layers, z_lo, z_hi, step):
    z = zs()
    iz = np.where((z >= z_lo - 1e-9) & (z <= z_hi + 1e-9))[0]
    iz = iz[(iz - iz[0]) % step == 0]
    ix = np.arange(0, C.NX, step)
    if abs(z[iz[-1]] - z_hi) > 1e-6:                          # the tier's last row must reach z_hi exactly
        iz = np.append(iz, np.where(np.abs(z - z_hi) < 1e-6)[0][0])
    sub = np.ix_(iz, ix)
    return _grid_mesh(xs()[ix], z[iz], H[sub], {k: v[sub] for k, v in layers.items()})


def _define_mesh(stage, path, P, N, Q, pv):
    from pxr import Gf, Sdf, UsdGeom, Vt
    m = UsdGeom.Mesh.Define(stage, path)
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
        api.CreatePrimvar(k, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(v))


def write_mesh(path, grids):
    """USD layer /World/Strip: the strip's tiers, the ripple ring and the outer ground. Primvars on every mesh:
    w_sand, w_mud, w_gravel, w_hard (the bands), wet, disturbed."""
    from pxr import Sdf, Usd, UsdGeom, Vt
    H = grids["height"]
    X, Z = np.meshgrid(xs(), zs())
    w = weights(X, Z)
    layers = {"w_sand": w["sand"], "w_mud": w["mud"], "w_gravel": w["gravel"], "w_hard": w["hardpan"],
              "wet": grids["wet"], "disturbed": grids["disturbed"]}
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.Xform.Define(stage, "/World/Strip")
    stage.SetDefaultPrim(stage.GetPrimAtPath("/World"))
    sizes = {}
    for ti, (a, b, step) in enumerate(C.TIERS):
        for side, (lo, hi) in (("n", (-b, -a)), ("p", (a, b))):
            P, N, Q, pv = _tier(H, layers, lo, hi, step)
            _define_mesh(stage, "/World/Strip/tier%d%s" % (ti, side), P, N, Q, pv)
            sizes["tier%d%s" % (ti, side)] = {"points": int(len(P)), "quads": int(len(Q)), "stepM": step * C.PX}
    # the ripple ring: four rectangles at 2 cm round the strip (their node rows line up with the strip's 2 cm tier)
    rx0, rx1, rz0, rz1 = C.RING
    tiles = {"ring_w": (rx0, C.X0, rz0, rz1), "ring_e": (C.X1, rx1, rz0, rz1),
             "ring_s": (C.X0, C.X1, rz0, C.Z0), "ring_n": (C.X0, C.X1, C.Z1, rz1)}
    for nm, (xa, xb, za, zb) in tiles.items():
        xv = xa + C.RING_PX * np.arange(int(round((xb - xa) / C.RING_PX)) + 1)
        zv = za + C.RING_PX * np.arange(int(round((zb - za) / C.RING_PX)) + 1)
        XX, ZZ = np.meshgrid(xv, zv)
        ww = weights(XX, ZZ)
        Hs = relief_at(XX, ZZ, ww["sand"])
        zero = np.zeros_like(Hs)
        pv = {"w_sand": ww["sand"], "w_mud": ww["mud"], "w_gravel": ww["gravel"], "w_hard": ww["hardpan"],
              "wet": zero, "disturbed": zero}
        P, N, Q, pvf = _grid_mesh(xv, zv, Hs, pv)
        _define_mesh(stage, "/World/Strip/" + nm, P, N, Q, pvf)
        sizes[nm] = {"points": int(len(P)), "quads": int(len(Q)), "stepM": C.RING_PX}
    # flat sand all the way to the horizon beyond the ring
    R = 600.0
    rects = {"far_w": (-R, rx0, -R, R), "far_e": (rx1, R, -R, R), "far_s": (rx0, rx1, -R, rz0), "far_n": (rx0, rx1, rz1, R)}
    for nm, (xa, xb, za, zb) in rects.items():
        P = np.array([[xa, 0, za], [xa, 0, zb], [xb, 0, zb], [xb, 0, za]], np.float32)
        N = np.tile(np.array([[0, 1, 0]], np.float32), (4, 1))
        m = UsdGeom.Mesh.Define(stage, "/World/Strip/" + nm)
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        m.CreateFaceVertexCountsAttr([4])
        m.CreateFaceVertexIndicesAttr([0, 1, 2, 3])
        m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N))
        m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        m.CreateSubdivisionSchemeAttr("none")
        m.CreateDoubleSidedAttr(True)
        api = UsdGeom.PrimvarsAPI(m)
        for k, v in (("w_sand", 1.0), ("w_mud", 0.0), ("w_gravel", 0.0), ("w_hard", 0.0), ("wet", 0.0), ("disturbed", 0.0)):
            api.CreatePrimvar(k, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.constant).Set(Vt.FloatArray([v]))
    stage.GetRootLayer().Save()
    return sizes
