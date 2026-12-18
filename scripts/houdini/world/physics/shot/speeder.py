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


GLB_DIR = os.path.join(C.MASTER, "models", "_bucket", "work", "dec", "glb", "models", "galaxy", "bf2017", "levels", "tatooine", "meshes")
GLB_NAME = "landspeeder_02_mesh.lod0.glb"      # the plain hull (landspeeder_03 has a second part and 2.5x the faces)


def glb_mesh(length=C.SPEEDER["size"][0], base=C.SPEEDER["hover"]):
    """The bucket's landspeeder_02 glb (KHR-quantised: its Node transform dequantises it) as world-metre points,
    turned so its length (the glb's Z, forward) runs along +X, scaled to `length`, its lowest point at `base`.
    Returns (P, N, counts, indices, meta) or None when the glb does not load."""
    from pxr import Gf, Usd, UsdGeom
    path = os.path.join(GLB_DIR, GLB_NAME)
    try:
        st = Usd.Stage.Open(path)
        meshes = [p for p in st.Traverse() if p.IsA(UsdGeom.Mesh)]
        P_all, idx_all, off = [], [], 0
        for pr in meshes:
            m = UsdGeom.Mesh(pr)
            M = UsdGeom.Xformable(pr).ComputeLocalToWorldTransform(0)
            P = np.array(m.GetPointsAttr().Get(), float)
            A = np.array([[M[r][c] for c in range(3)] for r in range(3)])      # row-vector convention: p' = p A + t
            t = np.array([M[3][c] for c in range(3)])
            W = P @ A + t
            fvc = np.array(m.GetFaceVertexCountsAttr().Get())
            assert (fvc == 3).all()
            P_all.append(W)
            idx_all.append(np.array(m.GetFaceVertexIndicesAttr().Get(), np.int64) + off)
            off += len(P)
        W = np.concatenate(P_all)
        I = np.concatenate(idx_all)
    except Exception as e:                                                       # noqa: BLE001
        print("speeder glb failed:", str(e)[:200])
        return None
    raw = W.max(0) - W.min(0)
    s = length / raw[2]
    W = W - np.array([(W[:, 0].min() + W[:, 0].max()) / 2, W[:, 1].min(), (W[:, 2].min() + W[:, 2].max()) / 2])
    W = W * s
    W = np.stack([W[:, 2], W[:, 1] + base, -W[:, 0]], axis=1)                    # +Z (forward) -> +X (travel)
    tri = I.reshape(-1, 3)
    fn = np.cross(W[tri[:, 1]] - W[tri[:, 0]], W[tri[:, 2]] - W[tri[:, 0]])
    N = np.zeros_like(W)
    for k in range(3):
        np.add.at(N, tri[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    ext = W.max(0) - W.min(0)
    meta = {"source": os.path.relpath(path, C.MASTER).replace("\\", "/"), "note": "bucket glb (not a published model); also tried landspeeder_03, which has a second part and 2.5x the faces",
            "rawExtentGlbUnits": [round(float(v), 3) for v in raw], "scaleToMetres": float(s), "lengthM": float(ext[0]),
            "widthM": float(ext[2]), "heightM": float(ext[1]), "baseOverGroundM": float(W[:, 1].min()), "faces": int(len(tri)),
            "axes": "glb +Z (forward) -> world +X, base at hover height", "look": "plain grey metal (the glb textures are not used)"}
    return W.astype(np.float32), N.astype(np.float32), np.full(len(tri), 3, np.int32), I.astype(np.int32), meta


def author(path, frames=C.FRAMES):
    """/World/Landspeeder from the bucket glb (meta.json beside the layer records its scale), or, if the glb does
    not load, /World/LandspeederProxy, the grey rounded box. Returns (prim path, meta dict)."""
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    g = glb_mesh()
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetTimeCodesPerSecond(C.FPS)
    st.SetStartTimeCode(1)
    st.SetEndTimeCode(frames)
    name = "/World/Landspeeder" if g is not None else "/World/LandspeederProxy"
    xf = UsdGeom.Xform.Define(st, name)
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    op = xf.AddTranslateOp()
    dy = 0.0 if g is not None else C.SPEEDER["hover"] + C.SPEEDER["size"][2] / 2.0
    for f in range(1, frames + 1):
        op.Set(Gf.Vec3d(x_at((f - 1) / C.FPS), dy, C.SPEEDER["z"]), float(f))
    if g is not None:
        P, N, counts, idx, meta = g
        m = UsdGeom.Mesh.Define(st, name + "/body")
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(counts))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(idx))
    else:
        P, N, Q = rounded_box((C.SPEEDER["size"][0], C.SPEEDER["size"][2], C.SPEEDER["size"][1]))
        m = UsdGeom.Mesh.Define(st, name + "/body")
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(Q), 4, np.int32)))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(Q.reshape(-1)))
        meta = {"source": "PROXY: grey rounded box, neither glb loaded", "lengthM": C.SPEEDER["size"][0]}
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N))
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    m.CreateSubdivisionSchemeAttr("none")
    m.CreateDoubleSidedAttr(True)
    st.GetRootLayer().Save()
    import json
    with open(os.path.join(os.path.dirname(path), "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    return name, meta
