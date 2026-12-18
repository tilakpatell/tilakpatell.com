"""The walker: models/tusken_raider and its walk clip, looped, root motion from the stride, and the footsteps
found from the foot joints.

The clip (models/tusken_raider/v001: Anims/walk) is one second at 30 fps, two steps, no root motion, the model
facing +Z with its left foot on +X. The root speed v is the speed at which a planted foot does not slide:
the median of -d(ankle z)/dt over the frames where the foot is on the ground. Walking +X the model is turned
90 deg about Y (heading pi/2, as bake.py): skeleton (x, y, z) -> world (x_root + z, y, -x), so the model's left
foot lands on -Z.

A contact is a run of times where the foot is lowest and slowest: sole height = min(toe y, ankle y - 0.095)
under 3 cm and the ankle's ground speed under 0.35 m/s. The print is at the middle of the ankle and toe
joints while it lasts, from the run's first instant, side from the joint's L or R.
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import config as C  # noqa: E402

MODEL = os.path.join(C.MASTER, "models", "tusken_raider", "v001", "tusken_raider.usd")
CLIP_FPS = 30.0
CLIP_FRAMES = 30
ANKLE_ABOVE_SOLE = 0.095


def _arr_q(q):
    return np.array([q.GetReal(), *q.GetImaginary()], float)


class Clip:
    def __init__(self, model=MODEL):
        from pxr import Usd, UsdSkel
        self.stage = Usd.Stage.Open(model)
        skel = UsdSkel.Skeleton(self.stage.GetPrimAtPath("/tusken_raider/Skel"))
        self.joints = [str(j) for j in skel.GetJointsAttr().Get()]
        names = [j.split("/")[-1] for j in self.joints]
        self.idx = {n: i for i, n in enumerate(names)}
        self.parent = [self.joints.index(j.rsplit("/", 1)[0]) if "/" in j else -1 for j in self.joints]
        anim = UsdSkel.Animation(self.stage.GetPrimAtPath("/tusken_raider/Anims/walk"))
        self.t = np.zeros((CLIP_FRAMES, len(self.joints), 3))
        self.r = np.zeros((CLIP_FRAMES, len(self.joints), 4))
        self.s = np.ones((CLIP_FRAMES, len(self.joints), 3))
        for f in range(CLIP_FRAMES):
            self.t[f] = np.array([list(v) for v in anim.GetTranslationsAttr().Get(float(f))], float)
            self.r[f] = np.array([_arr_q(q) for q in anim.GetRotationsAttr().Get(float(f))], float)
            self.s[f] = np.array([[float(c) for c in v] for v in anim.GetScalesAttr().Get(float(f))], float)

    def pose(self, u):
        """Interpolated (t, r, s) at clip frame u (a float, looped over the 30 frames)."""
        u = u % CLIP_FRAMES
        a = int(math.floor(u))
        b = (a + 1) % CLIP_FRAMES
        k = u - a
        t = self.t[a] * (1 - k) + self.t[b] * k
        s = self.s[a] * (1 - k) + self.s[b] * k
        rb = self.r[b] * np.sign((self.r[a] * self.r[b]).sum(-1, keepdims=True) + 1e-12)
        r = self.r[a] * (1 - k) + rb * k
        r /= np.linalg.norm(r, axis=-1, keepdims=True)
        return t, r, s

    def skel_positions(self, u, names):
        """Skeleton-space positions of the named joints at clip frame u."""
        t, r, s = self.pose(u)
        M = np.zeros((len(self.joints), 4, 4))
        for i in range(len(self.joints)):
            w, x, y, z = r[i]
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            L = np.eye(4)
            L[:3, :3] = R * s[i][None, :]
            L[:3, 3] = t[i]
            M[i] = L if self.parent[i] < 0 else M[self.parent[i]] @ L
        return {n: M[self.idx[n]][:3, 3].copy() for n in names}


def stride_speed(clip):
    """Root speed (m/s) at which the planted foot does not slide, from the clip's own stance frames."""
    sp = []
    dt = 1.0 / 240.0
    for side in ("L", "R"):
        for k in range(int(CLIP_FRAMES / CLIP_FPS / dt)):
            u0, u1 = k * dt * CLIP_FPS, (k + 1) * dt * CLIP_FPS
            p0 = clip.skel_positions(u0, ["foot_" + side, "toe_" + side])
            p1 = clip.skel_positions(u1, ["foot_" + side, "toe_" + side])
            sole = min(p0["toe_" + side][1], p0["foot_" + side][1] - ANKLE_ABOVE_SOLE)
            if sole < 0.02:
                sp.append(-(p1["foot_" + side][2] - p0["foot_" + side][2]) / dt)
    return float(np.median(sp)), len(sp)


def root_x(t, v, x0=C.WALKER["x0"]):
    return x0 + v * t


def to_world(p, x_root):
    return np.array([x_root + p[2], p[1], -p[0]])


def find_footsteps(clip, v, seconds=C.FRAMES / C.FPS, dt=1.0 / 240.0, x0=C.WALKER["x0"], z0=C.WALKER["z"]):
    """Contacts over the shot: [{"p","headingRad","load","material","side","t","tEnd"}]."""
    n = int(round(seconds / dt)) + 1
    out = []
    for side in ("L", "R"):
        fa, ft = "foot_" + side, "toe_" + side
        pos_a, pos_t, sole = [], [], []
        for k in range(n):
            t = k * dt
            p = clip.skel_positions(t * CLIP_FPS, [fa, ft])
            wa, wt = to_world(p[fa], root_x(t, v, x0)), to_world(p[ft], root_x(t, v, x0))
            pos_a.append(wa), pos_t.append(wt)
            sole.append(min(wt[1], wa[1] - ANKLE_ABOVE_SOLE))
        pos_a, pos_t, sole = np.array(pos_a), np.array(pos_t), np.array(sole)
        speed = np.zeros(n)
        speed[1:] = np.hypot(*(np.diff(pos_a[:, [0, 2]], axis=0).T)) / dt
        speed[0] = speed[1]
        contact = (sole < 0.03) & (speed < 0.35)
        # the speed of a planted foot wobbles round the threshold: close gaps shorter than 0.2 s
        gap = int(round(0.2 / dt))
        k = 0
        while k < n:
            if contact[k]:
                k += 1
                continue
            j = k
            while j < n and not contact[j]:
                j += 1
            if 0 < k and j < n and j - k <= gap:
                contact[k:j] = True
            k = j
        k = 0
        while k < n:
            if not contact[k]:
                k += 1
                continue
            j = k
            while j + 1 < n and contact[j + 1]:
                j += 1
            if j - k >= 6:                                      # a run of at least 25 ms
                mid = 0.5 * (pos_a[k:j + 1] + pos_t[k:j + 1])
                c = mid.mean(0)
                x = float(c[0])
                out.append({"p": [x, 0.0, float(c[2]) + z0], "headingRad": C.WALKER["heading"], "load": "tusken",
                            "material": C.band_of(x), "side": side, "t": k * dt, "tEnd": j * dt,
                            "tHeel": None})
            k = j + 1
    out.sort(key=lambda f: (f["t"], f["side"]))
    return out


def author(path, clip, v, frames=C.FRAMES, x0=C.WALKER["x0"], z0=C.WALKER["z"]):
    """/World/Tusken: the model (a reference), its skeleton driven by a looped copy of the walk clip at 24 fps
    (frame f at t = (f-1)/24), the whole thing walking +X at v."""
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdSkel, Vt
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetTimeCodesPerSecond(C.FPS)
    st.SetFramesPerSecond(C.FPS)
    st.SetStartTimeCode(1)
    st.SetEndTimeCode(frames)
    xf = UsdGeom.Xform.Define(st, "/World/Tusken")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    tr = xf.AddTranslateOp()
    xf.AddRotateYOp().Set(math.degrees(C.WALKER["heading"]))
    for f in range(1, frames + 1):
        tr.Set(Gf.Vec3d(root_x((f - 1) / C.FPS, v, x0), 0.0, z0), float(f))
    root = st.DefinePrim("/World/Tusken/model", "SkelRoot")
    root.GetReferences().AddReference(MODEL, "/tusken_raider")
    anim = UsdSkel.Animation.Define(st, "/World/Tusken/model/Anims/loop")
    anim.CreateJointsAttr(Vt.TokenArray(clip.joints))
    ta, ra, sa = anim.CreateTranslationsAttr(), anim.CreateRotationsAttr(), anim.CreateScalesAttr()
    for f in range(1, frames + 1):
        t, r, s = clip.pose((f - 1) / C.FPS * CLIP_FPS)
        ta.Set(Vt.Vec3fArray.FromNumpy(t.astype(np.float32)), float(f))
        ra.Set(Vt.QuatfArray([Gf.Quatf(float(q[0]), Gf.Vec3f(float(q[1]), float(q[2]), float(q[3]))) for q in r]), float(f))
        sa.Set(Vt.Vec3hArray([Gf.Vec3h(float(c[0]), float(c[1]), float(c[2])) for c in s]), float(f))
    skel = st.OverridePrim("/World/Tusken/model/Skel")
    UsdSkel.BindingAPI.Apply(skel)
    UsdSkel.BindingAPI(skel).CreateAnimationSourceRel().SetTargets([Sdf.Path("/World/Tusken/model/Anims/loop")])
    robe = author_robe(st, frames) if os.path.exists(ROBE) else None
    st.GetRootLayer().Save()
    return path, robe


ROBE = os.path.join(C.MASTER, "physics", "cloth", "v001", "tusken_robe", "robe.usd")
ROBE_REMOVED = os.path.join(os.path.dirname(ROBE), "skirt_faces_removed.json")


def author_robe(st, frames):
    """The published cloth robe in place of the body's skirt: the body's skirt faces (skirt_faces_removed.json) are
    dropped from the body mesh (all its primvars are per vertex, so dropping faces is safe), and the robe's
    points, sampled from its 1 s loop at the walk clip's time (shot frame f -> robe time (f-1) mod 24, the clip
    being 30 frames at 30 fps and the robe layer 24 time codes a second), are written per frame as
    /World/Tusken/robe/skirt with vertex normals. The robe is in the model frame, so it rides /World/Tusken."""
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt
    rs = Usd.Stage.Open(ROBE)
    rm = UsdGeom.Mesh(rs.GetPrimAtPath("/Robe/skirt"))
    counts = np.array(rm.GetFaceVertexCountsAttr().Get(), np.int32)
    idx = np.array(rm.GetFaceVertexIndicesAttr().Get(), np.int32)
    assert (counts == 3).all()
    tri = idx.reshape(-1, 3)
    # the body: drop the skirt faces
    ms = Usd.Stage.Open(MODEL)
    bm = UsdGeom.Mesh(ms.GetPrimAtPath("/tusken_raider/body"))
    bidx = np.array(bm.GetFaceVertexIndicesAttr().Get(), np.int32).reshape(-1, 3)
    drop = np.array(json.load(open(ROBE_REMOVED))["faces"], np.int64)
    keep = np.ones(len(bidx), bool)
    keep[drop] = False
    body = UsdGeom.Mesh(st.OverridePrim("/World/Tusken/model/body"))
    body.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(int(keep.sum()), 3, np.int32)))
    body.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.ascontiguousarray(bidx[keep].reshape(-1))))
    UsdGeom.Xform.Define(st, "/World/Tusken/robe")
    m = UsdGeom.Mesh.Define(st, "/World/Tusken/robe/skirt")
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(counts))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(idx))
    m.CreateSubdivisionSchemeAttr("none")
    m.CreateDoubleSidedAttr(True)
    pa, na = m.CreatePointsAttr(), m.CreateNormalsAttr()
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    src = rm.GetPointsAttr()
    for f in range(1, frames + 1):
        P = np.array(src.Get(float((f - 1) % 24)), np.float64)
        fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, tri[:, k], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        pa.Set(Vt.Vec3fArray.FromNumpy(P.astype(np.float32)), float(f))
        na.Set(Vt.Vec3fArray.FromNumpy(N.astype(np.float32)), float(f))
    return {"robe": os.path.relpath(ROBE, C.MASTER).replace("\\", "/"), "bodyFacesDropped": int(len(drop)),
            "bodyFacesKept": int(keep.sum()), "robeFaces": int(len(tri)), "robeTime": "(frame-1) mod 24"}


def run(out_dir, frames=C.FRAMES):
    os.makedirs(out_dir, exist_ok=True)
    clip = Clip()
    v, n = stride_speed(clip)
    fs = find_footsteps(clip, v, frames / C.FPS)
    with open(os.path.join(out_dir, "footsteps.json"), "w") as f:
        json.dump(fs, f, indent=1)
    author(os.path.join(out_dir, "walker.usda"), clip, v, frames)
    return v, fs


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(C.MASTER, "physics", "shot")
    v, fs = run(out)
    print("speed %.3f m/s, %d footsteps" % (v, len(fs)))
    for f in fs:
        print("  t=%.2f-%.2f %s x=%.2f z=%.3f %s" % (f["t"], f["tEnd"], f["side"], f["p"][0], f["p"][2], f["material"]))
