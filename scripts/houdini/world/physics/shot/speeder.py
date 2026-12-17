"""The landspeeder of the test shot. No published landspeeder model exists (models/ and models/_bucket/ hold only
raw game extracts of it, not a model of ours), so this is a PROXY: a plain grey rounded box, 4.0 x 2.0 x 1.0 m
(length along the travel, +X), its underside 0.6 m over the ground, passing along z = +3 at 15 m/s.
It is at x = 0 at t = 3 s; it is in the +-30 m of the pass from t = 1 s to t = 5 s.
"""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import config as C  # noqa: E402


def rounded_box(size, radius=0.18, n=28):
    """Points (N,3), normals, quads of a box of `size` (x, y, z) centred on the origin with rounded edges."""
    half = np.array(size) / 2.0
    inner = half - radius
    pts, nrm, quads = [], [], []
    g = np.linspace(-1.0, 1.0, n + 1)
    base = 0
    for axis in range(3):
        for sgn in (-1.0, 1.0):
            a, b = [i for i in range(3) if i != axis]
            U, V = np.meshgrid(g, g)
            P = np.zeros((n + 1, n + 1, 3))
            P[..., axis] = sgn * half[axis]
            P[..., a] = U * half[a]
            P[..., b] = V * half[b]
            Q = np.clip(P, -inner, inner)
            d = P - Q
            ln = np.linalg.norm(d, axis=-1, keepdims=True)
            N = np.where(ln > 1e-9, d / np.maximum(ln, 1e-9), 0.0)
            N[..., axis] = np.where(ln[..., 0] > 1e-9, N[..., axis], sgn)
            P2 = Q + radius * N
            idx = np.arange((n + 1) ** 2).reshape(n + 1, n + 1) + base
            q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], axis=-1).reshape(-1, 4)
            # orient the quad's normal to point out
            p0, p1, p3 = P2.reshape(-1, 3)[q[:, 0] - base], P2.reshape(-1, 3)[q[:, 1] - base], P2.reshape(-1, 3)[q[:, 3] - base]
            flip = np.einsum("ij,ij->i", np.cross(p1 - p0, p3 - p0), N.reshape(-1, 3)[q[:, 0] - base]) < 0
            q[flip] = q[flip][:, ::-1]
            pts.append(P2.reshape(-1, 3))
            nrm.append(N.reshape(-1, 3))
            quads.append(q)
            base += (n + 1) ** 2
    return np.concatenate(pts).astype(np.float32), np.concatenate(nrm).astype(np.float32), np.concatenate(quads).astype(np.int32)


def x_at(t):
    return C.SPEEDER["v"] * (t - C.SPEEDER["tCentre"])


def hover_path(frames=C.FRAMES):
    """Hover samples for particles.emit and for the stamps' flatten: only while inside +-30 m."""
    out = []
    for f in range(1, frames + 1):
        t = (f - 1) / C.FPS
        x = x_at(t)
        if C.SPEEDER["xFrom"] <= x <= C.SPEEDER["xTo"]:
            out.append({"t": t, "p": [x, C.SPEEDER["hover"], C.SPEEDER["z"]], "v": [C.SPEEDER["v"], 0.0, 0.0],
                        "load": "landspeeder"})
    return out


def hover_stamps(frames=C.FRAMES):
    """The hover stamp of every frame of the pass (4 x 2 m footprint, material 'any'), for bake.py."""
    return [{"p": [h["p"][0], 0.0, h["p"][2]], "headingRad": C.WALKER["heading"], "load": "landspeeder",
             "material": "any", "side": "R", "t": h["t"]} for h in hover_path(frames)]


def author(path, frames=C.FRAMES):
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetTimeCodesPerSecond(C.FPS)
    st.SetStartTimeCode(1)
    st.SetEndTimeCode(frames)
    xf = UsdGeom.Xform.Define(st, "/World/LandspeederProxy")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    op = xf.AddTranslateOp()
    for f in range(1, frames + 1):
        op.Set(Gf.Vec3d(x_at((f - 1) / C.FPS), C.SPEEDER["hover"] + C.SPEEDER["size"][2] / 2.0, C.SPEEDER["z"]), float(f))
    P, N, Q = rounded_box((C.SPEEDER["size"][0], C.SPEEDER["size"][2], C.SPEEDER["size"][1]))
    m = UsdGeom.Mesh.Define(st, "/World/LandspeederProxy/body")
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(Q), 4, np.int32)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(Q.reshape(-1)))
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N))
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    m.CreateSubdivisionSchemeAttr("none")
    st.GetRootLayer().Save()
    return path
