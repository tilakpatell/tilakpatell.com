"""Vellum cloth for the Tusken robe and the Khetanna's sails, looping, with vertex animation textures.

Run with hython:
    hython cloth.py gate  [robe|sails]     10 coarse frames each, writes gate images (nothing long)
    hython cloth.py robe                    full robe sim and outputs
    hython cloth.py sails                   full sail sim and outputs
    hython cloth.py all

Fabric values: cloth.json (a copy of physics/cloth.json). Outputs: <TAT_SHARED>/physics/cloth/v001/<name>/.
The solver is Houdini's Vellum (vellumconstraints + vellumsolver SOPs), stepped frame by frame in hython.
Geometry that changes per frame (the skinned body, the leg capsules) is cooked outside Houdini with UsdSkel
and fed to a Python SOP that reads the frame from a cache file.
"""
import json
import math
import os
import struct
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
OUT_ROOT = os.path.join(SHARED, "physics", "cloth", "v001")
TMP = os.path.join(os.environ.get("TEMP", "."), "tat_cloth")
os.makedirs(TMP, exist_ok=True)

TUSKEN_USD = os.path.join(SHARED, "models", "tusken_raider", "tusken_raider.usd").replace("\\", "/")
KHETANNA_USD = os.path.join(SHARED, "models", "khetanna", "khetanna.usd").replace("\\", "/")

LEG_RADIUS = 0.09
BELT_Y = 1.0
SKIRT_EDGE = 0.015
PIN_RING = 0.06
CLIP_FPS = 30.0
THIGH_TRIM = 0.0


def load_json(p):
    with open(p) as f:
        return json.load(f)


FABRIC = load_json(os.path.join(HERE, "cloth.json"))


# ----------------------------------------------------------------------------- generic mesh helpers

def tri_normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    return n


def vertex_normals(P, T):
    n = tri_normals(P, T)
    vn = np.zeros_like(P)
    for k in range(3):
        np.add.at(vn, T[:, k], n)
    ln = np.linalg.norm(vn, axis=1, keepdims=True)
    return vn / np.maximum(ln, 1e-12)


def point_segment_dist(Q, A, B):
    """Distance from points Q (N,3) to segment AB."""
    ab = B - A
    t = np.clip(((Q - A) @ ab) / max(float(ab @ ab), 1e-12), 0.0, 1.0)
    return np.linalg.norm(Q - (A + t[:, None] * ab), axis=1)


# ----------------------------------------------------------------------------- software renderer (grey shaded splats)

def render_points(views, P, N, size=(480, 640), bodies=(), splat=2, title=None):
    """Render points with normals from one or more camera yaw/pitch views side by side.
    views: list of dict(yaw, pitch, centre, scale px/m, label). bodies: [(P, N, grey)] drawn first."""
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.load_default(size=14)
    W, H = size
    tiles = []
    for v in views:
        yaw, pitch = math.radians(v["yaw"]), math.radians(v.get("pitch", 0.0))
        cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
        Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
        Rp = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
        R = Rp @ Ry
        light = R @ (np.array([0.35, 0.6, 0.7]) / np.linalg.norm([0.35, 0.6, 0.7]))
        img = np.full((H, W, 3), (30, 32, 38), np.uint8)
        depth = np.full((H, W), -1e9)
        c = np.asarray(v["centre"], float)
        s = v["scale"]
        for (Pb, Nb, grey, rad) in list(bodies) + [(P, N, None, splat)]:
            if len(Pb) == 0:
                continue
            Q = (Pb - c) @ R.T
            Nq = Nb @ R.T
            sh = np.abs(Nq @ light) * 0.65 + 0.3 if grey is None else np.abs(Nq @ light) * 0.5 + 0.28
            col = (np.clip(sh, 0, 1) * (235 if grey is None else grey)).astype(np.uint8)
            px = (W / 2 + Q[:, 0] * s).astype(int)
            py = (H * 0.55 - Q[:, 1] * s).astype(int)
            z = Q[:, 2]
            order = np.argsort(z)                      # far first, near overwrite
            for dx in range(-rad, rad + 1):
                for dy in range(-rad, rad + 1):
                    if dx * dx + dy * dy > rad * rad + 1:
                        continue
                    xx, yy = px[order] + dx, py[order] + dy
                    ok = (xx >= 0) & (xx < W) & (yy >= 0) & (yy < H)
                    xx, yy, zz, cc = xx[ok], yy[ok], z[order][ok], col[order][ok]
                    near = zz > depth[yy, xx]
                    depth[yy[near], xx[near]] = zz[near]
                    if grey is None:
                        img[yy[near], xx[near]] = np.stack([cc[near]] * 3, 1)
                    else:
                        img[yy[near], xx[near]] = np.stack([cc[near] * 0.7, cc[near] * 0.85, cc[near]], 1).astype(np.uint8)
        im = Image.fromarray(img)
        ImageDraw.Draw(im).text((8, 6), v.get("label", ""), fill=(255, 255, 255), font=font)
        tiles.append(np.asarray(im))
    out = np.concatenate(tiles, axis=1)
    if title:
        im = Image.fromarray(out)
        ImageDraw.Draw(im).text((8, H - 20), title, fill=(255, 255, 255), font=font)
        out = np.asarray(im)
    return out


# ----------------------------------------------------------------------------- Tusken: skinned body per frame

def load_tusken(nframes=30):
    """Body, bandolier skinned frames, joint positions. Returns dict of numpy arrays (rest + walk frames)."""
    from pxr import Usd, UsdGeom, UsdSkel, Gf, Vt
    import collision as C
    stage = Usd.Stage.Open(TUSKEN_USD)
    root = next(p for p in stage.Traverse() if p.IsA(UsdSkel.Root))
    skel = next(p for p in stage.Traverse() if p.IsA(UsdSkel.Skeleton))
    sk = UsdSkel.Skeleton(skel)
    joints = [str(j) for j in sk.GetJointsAttr().Get()]
    names = [j.split("/")[-1] for j in joints]
    skcache = UsdSkel.Cache()
    skcache.Populate(UsdSkel.Root(root), Usd.PrimDefaultPredicate)
    skel_q = skcache.GetSkelQuery(sk)
    topo = skel_q.GetTopology()
    bind = sk.GetBindTransformsAttr().Get()
    walk = stage.GetPrimAtPath("/tusken_raider/Anims/walk")
    ts = UsdSkel.Animation(walk).GetTranslationsAttr().GetTimeSamples()
    assert len(ts) == nframes, len(ts)
    variants = [("rest", [Gf.Matrix4d(m) for m in sk.GetRestTransformsAttr().Get()])]
    for t in ts:
        variants.append(("walk", C._anim_local(skel_q, walk, t)))
    out = {"names": names, "meshes": {}}
    jpos = []
    skin_mats = []
    for vn, local in variants:
        xf = Vt.Matrix4dArray(len(local))
        UsdSkel.ConcatJointTransforms(topo, Vt.Matrix4dArray(local), xf)
        jpos.append(np.array([[xf[i].ExtractTranslation()[k] for k in range(3)] for i in range(len(local))]))
        skin_mats.append(Vt.Matrix4dArray([Gf.Matrix4d(bind[i]).GetInverse() * xf[i] for i in range(len(local))]))
    out["joints"] = np.array(jpos)                         # (31, J, 3): rest, then walk 1..30
    out["bindPos"] = np.array([[bind[i].ExtractTranslation()[k] for k in range(3)] for i in range(len(bind))])
    out["skin"] = np.array([[[[sm[j][r][c] for c in range(4)] for r in range(4)] for j in range(len(sm))]
                            for sm in skin_mats])                  # (31, J, 4, 4), USD row-vector: p' = p @ M
    for mn in ("body", "bandolier"):
        prim = stage.GetPrimAtPath("/tusken_raider/" + mn)
        m = UsdGeom.Mesh(prim)
        P = np.asarray(m.GetPointsAttr().Get(), float)
        T = C._tri_fan(m.GetFaceVertexCountsAttr().Get(), m.GetFaceVertexIndicesAttr().Get())
        sq = skcache.GetSkinningQuery(prim)
        frames = []
        for sm in skin_mats:
            pts = Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(P, np.float32))
            assert sq.ComputeSkinnedPoints(sm, pts)
            frames.append(np.asarray(pts, float))
        b = UsdSkel.BindingAPI(prim)
        ji = np.asarray(b.GetJointIndicesPrimvar().Get(), np.int64).reshape(len(P), -1)
        jw = np.asarray(b.GetJointWeightsPrimvar().Get(), float).reshape(len(P), -1)
        out["meshes"][mn] = {"P0": P, "T": T, "frames": np.array(frames), "jidx": ji, "jw": jw}   # frames[0] = rest pose
    return out


def leg_segments(jp, names):
    """Leg capsule axes (A, B) per side from joint positions jp (J,3)."""
    ix = {n: i for i, n in enumerate(names)}
    segs = []
    for side in ("L", "R"):
        chain = ["thigh_" + side, "shin_" + side, "foot_" + side, "toe_" + side]
        for a, b in zip(chain[:-1], chain[1:]):
            segs.append((jp[ix[a]], jp[ix[b]]))
    return segs


def dist_to_legs(Q, jp, names):
    d = np.full(len(Q), 1e9)
    for A, B in leg_segments(jp, names):
        d = np.minimum(d, point_segment_dist(Q, A, B))
    return d


# ----------------------------------------------------------------------------- connected components (numpy only)

def weld_ids(P, tol=1e-5):
    """Point index per position (points closer than tol share an id): UV seams split vertices."""
    _, inv = np.unique(np.round(P / tol).astype(np.int64), axis=0, return_inverse=True)
    return inv.ravel()


def face_components(T, mask, weld=None):
    """Label the faces in `mask` by connectivity through shared vertices. Returns labels (F,) with -1 outside."""
    idx = np.where(mask)[0]
    if len(idx) == 0:
        return -np.ones(len(T), np.int64)
    Tm = T[idx] if weld is None else weld[T[idx]]
    verts, inv = np.unique(Tm.ravel(), return_inverse=True)
    vi = inv.reshape(-1, 3)
    lab = np.arange(len(verts))
    while True:
        m = lab[vi].min(1)
        new = lab.copy()
        for k in range(3):
            np.minimum.at(new, vi[:, k], m)
        while True:                                       # pointer jumping
            nn = new[new]
            if (nn == new).all():
                break
            new = nn
        if (new == lab).all():
            break
        lab = new
    fl = lab[vi[:, 0]]
    out = -np.ones(len(T), np.int64)
    out[idx] = fl
    return out


def select_skirt(P, T, segs, thr=None, hem_floor=0.30):
    """Faces of the robe hanging free below the hips: centroid below the belt line (y < BELT_Y), above the boots
    (y > hem_floor), and outside the leg proxy (farther than its radius plus 5 mm from every leg capsule axis),
    largest connected piece (points welded by position, the mesh has UV seam splits)."""
    thr = LEG_RADIUS + 0.005 if thr is None else thr
    c = P[T].mean(1)
    d = np.full(len(c), 1e9)
    for A, B in segs:
        d = np.minimum(d, point_segment_dist(c, A, B))
    cand = (c[:, 1] < BELT_Y) & (c[:, 1] > hem_floor) & (d > thr)
    lab = face_components(T, cand, weld_ids(P))
    ids, cnt = np.unique(lab[lab >= 0], return_counts=True)
    keep = lab == ids[np.argmax(cnt)]
    return keep, {"candidateFaces": int(cand.sum()), "components": int(len(ids)),
                  "componentSizes": sorted(cnt.tolist())[::-1][:6], "faces": int(keep.sum()),
                  "yRangeM": [round(float(c[keep, 1].min()), 3), round(float(c[keep, 1].max()), 3)]}

# ----------------------------------------------------------------------------- leg proxies

def measure_leg_offsets(P_rest, jp, names):
    """The skeleton's legs are not where the mesh's legs are (joints at x +-0.10, mesh legs centred at x +-0.19,
    z -0.07). Offset per side, in the rest pose, from the centre of the leg mesh between y 0.12 and 0.26 (below the robe hem)
    to the foot joint. The capsules are the leg joints plus this fixed offset, so they ride on the joints and sit in the mesh legs."""
    ix = {n: i for i, n in enumerate(names)}
    off = {}
    for side, sg in (("L", 1), ("R", -1)):
        m = (P_rest[:, 1] > 0.12) & (P_rest[:, 1] < 0.26) & (sg * P_rest[:, 0] > 0.08)
        cx = (np.percentile(P_rest[m, 0], 2) + np.percentile(P_rest[m, 0], 98)) / 2
        cz = (np.percentile(P_rest[m, 2], 2) + np.percentile(P_rest[m, 2], 98)) / 2
        j = jp[ix["foot_" + side]]
        off[side] = np.array([cx - j[0], 0.0, cz - j[2]])
    return off


def leg_capsule_ends(td, off, pose_pos):
    """Capsule end points for the six leg segments at a pose.
    pose_pos: skinning matrices (J,4,4) for the pose. End point = (bind position of the joint + offset) carried by that joint.
    Returns list of (A, B) arrays."""
    names = td["names"]
    ix = {n: i for i, n in enumerate(names)}
    bp = td["bindPos"]
    segs = []
    for side in ("L", "R"):
        chain = ["thigh_" + side, "shin_" + side, "foot_" + side, "toe_" + side]
        pts = []
        for n in chain:
            j = ix[n]
            p = bp[j] + off[side]
            M = pose_pos[j]
            pts.append(p @ M[:3, :3] + M[3, :3])
        for k, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
            if k == 0 and THIGH_TRIM > 0:                      # the thigh capsule starts below the robe belt
                a = a + (b - a) * THIGH_TRIM
            segs.append((a, b))
    return segs


def capsule_mesh_axis(A, B, r, seg=12, rings=3):
    """Capsule between A and B as a triangle mesh with fixed topology (same vertex order every call)."""
    A, B = np.asarray(A, float), np.asarray(B, float)
    ax = B - A
    L = float(np.linalg.norm(ax))
    ax = ax / max(L, 1e-9)
    ref = np.array([1.0, 0.0, 0.0]) if abs(ax[0]) < 0.9 else np.array([0.0, 0.0, 1.0])
    u = np.cross(ax, ref)
    u /= np.linalg.norm(u)
    w = np.cross(ax, u)
    prof = []
    for k in range(rings + 1):                          # bottom hemisphere, pole first
        a = -math.pi / 2 + (math.pi / 2) * k / rings
        prof.append((r * math.cos(a), r * math.sin(a)))
    for k in range(rings + 1):                          # top hemisphere
        a = (math.pi / 2) * k / rings
        prof.append((r * math.cos(a), L + r * math.sin(a)))
    th = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    V, rows = [], []
    for rad, y in prof:
        if rad < 1e-9:
            rows.append((len(V), 1))
            V.append(A + ax * y)
        else:
            rows.append((len(V), seg))
            for t in th:
                V.append(A + ax * y + u * rad * math.cos(t) + w * rad * math.sin(t))
    F = []
    for (s0, n0), (s1, n1) in zip(rows[:-1], rows[1:]):
        for k in range(seg):
            k1 = (k + 1) % seg
            if n0 == 1:
                F.append([s0, s1 + k1, s1 + k])
            elif n1 == 1:
                F.append([s0 + k, s0 + k1, s1])
            else:
                F.append([s0 + k, s0 + k1, s1 + k])
                F.append([s0 + k1, s1 + k1, s1 + k])
    F = np.array(F)
    V = np.array(V)
    mid = (A + B) / 2
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if (np.einsum("ij,ij->i", n, V[F[:, 0]] - mid) < 0).mean() > 0.5:
        F = F[:, ::-1]
    return V, F


def lbs(P, jidx, jw, skin):
    """Linear blend skinning of rest points P with per-point joint indices/weights and skin matrices (J,4,4)."""
    out = np.zeros_like(P)
    for k in range(jidx.shape[1]):
        M = skin[jidx[:, k]]                            # (N,4,4)
        q = np.einsum("ni,nij->nj", P, M[:, :3, :3]) + M[:, 3, :3]
        out += jw[:, k:k + 1] * q
    return out


def closest_vertex(Q, P, chunk=400):
    """Index of the closest vertex of P for every point of Q (brute force, chunked)."""
    out = np.zeros(len(Q), np.int64)
    p2 = (P * P).sum(1)
    for s in range(0, len(Q), chunk):
        q = Q[s:s + chunk]
        d = (q * q).sum(1)[:, None] - 2 * q @ P.T + p2[None, :]
        out[s:s + chunk] = np.argmin(d, axis=1)
    return out


# ----------------------------------------------------------------------------- Houdini plumbing

def _hou():
    import hou
    return hou


def hou_geo_file(P, T, path):
    hou = _hou()
    g = hou.Geometry()
    g.createPoints([tuple(float(c) for c in x) for x in P])
    g.createPolygons([tuple(int(i) for i in r) for r in T])
    g.saveToFile(path)


def hou_remesh(P, T, edge, tmp=None):
    """Welded open mesh -> Remesh SOP at `edge` metres. Returns (P2, T2)."""
    hou = _hou()
    tmp = (tmp or os.path.join(TMP, "remesh_in.bgeo.sc")).replace("\\", "/")
    hou_geo_file(P, T, tmp)
    net = hou.node("/obj").createNode("geo", "remesh_tmp")
    try:
        f = net.createNode("file")
        f.parm("file").set(tmp)
        r = net.createNode("remesh")
        r.setInput(0, f)
        r.parm("targetsize").set(edge)
        r.parm("iterations").set(3)
        r.parm("smoothing").set(0.1)
        r.cook(force=True)
        g = r.geometry()
        P2 = np.array(g.pointFloatAttribValues("P")).reshape(-1, 3)
        T2 = np.array([[v.point().number() for v in pr.vertices()] for pr in g.prims()])
        return P2, T2
    finally:
        net.destroy()


def compact(P, T):
    """Drop unused points."""
    used = np.unique(T)
    remap = -np.ones(len(P), np.int64)
    remap[used] = np.arange(len(used))
    return P[used], remap[T]


def weld_mesh(P, T, tol=1e-5):
    w = weld_ids(P, tol)
    _, first = np.unique(w, return_index=True)
    order = np.argsort(w[first]) if False else None
    uid, first, inv = np.unique(w, return_index=True, return_inverse=True)
    Pw = P[first]
    Tw = inv.ravel()[T]
    good = (Tw[:, 0] != Tw[:, 1]) & (Tw[:, 1] != Tw[:, 2]) & (Tw[:, 0] != Tw[:, 2])
    return Pw, Tw[good]


class RT:
    """Runtime data the Python SOPs read (hython runs everything in one process)."""
    data = {}


sys.modules.setdefault("tat_cloth_rt", sys.modules[__name__])

SOP_CLOTH = '''
import hou, numpy as np, tat_cloth_rt as R
geo = hou.pwd().geometry()
d = R.RT.data[%(key)r]
f = int(round(hou.frame()))
P = d["cloth_pos"](f)
geo.setPointFloatAttribValues("P", P.astype(np.float32).ravel().tolist())
'''

SOP_COLLIDER = '''
import hou, numpy as np, tat_cloth_rt as R
geo = hou.pwd().geometry()
d = R.RT.data[%(key)r]
f = int(round(hou.frame()))
P = d["col_pos"](f)
geo.setPointFloatAttribValues("P", P.astype(np.float32).ravel().tolist())
if geo.findPointAttrib("v"):
    Pp = d["col_pos"](max(f - 1, 1))
    V = (P - Pp) * d["fps"]
    geo.setPointFloatAttribValues("v", V.astype(np.float32).ravel().tolist())
'''


def save_static_geo(path, P, T, attrs=None, groups=None):
    """Write a polygon mesh with float point attributes {name: array (N,) or (N,3)} and point groups {name: ids}."""
    hou = _hou()
    g = hou.Geometry()
    pts = g.createPoints([tuple(float(c) for c in x) for x in P])
    g.createPolygons([tuple(pts[int(i)] for i in r) for r in T])
    for an, arr in (attrs or {}).items():
        arr = np.asarray(arr, np.float32)
        g.addAttrib(hou.attribType.Point, an, tuple([0.0] * arr.shape[1]) if arr.ndim == 2 else 0.0)
        g.setPointFloatAttribValues(an, arr.ravel().tolist())
    for gn, ids in (groups or {}).items():
        gr = g.createPointGroup(gn)
        for i in ids:
            gr.add(pts[int(i)])
    g.saveToFile(path)


def _setparm(node, name, value):
    p = node.parm(name)
    if p is None:
        raise KeyError("%s has no parm %s" % (node.path(), name))
    if isinstance(value, str) and value.startswith("="):
        p.setExpression(value[1:], _hou().exprLanguage.Hscript)
    else:
        p.set(value)
    return p


class ClothSim:
    """One Vellum cloth sim in hython.

    cloth: dict(P rest points, T triangles, pin ids, friction), fabric: key into cloth.json,
    solver: dict from cloth.json, cloth_pos(frame) -> (N,3) positions the Python SOP sets (pinned points follow it with Match Animation),
    col: dict(P0, T, pos(frame)) the collision mesh, optional wind dict(vec, speedExpr)."""

    def __init__(self, name, cloth, fabric, solver, col=None, wind=None, fps=30.0, edge=0.015, pin_match_animation=True):
        hou = _hou()
        self.hou = hou
        self.name = name
        self.fps = fps
        self.log = {}
        fab = FABRIC["fabrics"][fabric]
        self.fab = fab
        hou.setFps(fps)
        hou.setFrame(1)
        self.geo = hou.node("/obj").createNode("geo", "sim_" + name)
        d = os.path.join(TMP, name)
        os.makedirs(d, exist_ok=True)
        cpath = os.path.join(d, "cloth.bgeo.sc").replace("\\", "/")
        save_static_geo(cpath, cloth["P"], cloth["T"], {"friction": np.full(len(cloth["P"]), fab["friction"])},
                        {"pin": cloth["pin"]})
        RT.data[name] = {"cloth_pos": cloth["pos"], "fps": fps}
        f = self.geo.createNode("file", "cloth_static")
        f.parm("file").set(cpath)
        pose = self.geo.createNode("python", "cloth_pose")
        pose.setInput(0, f)
        pose.parm("python").set(SOP_CLOTH % {"key": name})
        # cloth constraints: Cloth, then Pin to Target on the pin group (follows the animated input)
        vc = self.geo.createNode("vellumconstraints", "cloth_constraints")
        vc.setInput(0, pose)
        self.parms = {"vellumconstraints": {}, "vellumsolver": {}}
        v = {"constrainttype": "cloth", "domass": 1, "density": fab["areaDensityKgM2"], "dothickness": 1,
             "thickness": fab["thicknessM"], "stretchstiffness": fab["stretchStiffness"],
             "stretchstiffnessexp": fab["stretchStiffnessExp"], "bendstiffness": fab["bendStiffness"],
             "bendstiffnessexp": fab["bendStiffnessExp"], "stretchdampingratio": fab["damping"],
             "benddampingratio": fab["damping"]}
        if "dragnormal" in fab:
            v["dragnormal"] = fab["dragnormal"]
            v["dragtangent"] = fab["dragtangent"]
        for k, val in v.items():
            _setparm(vc, k, val)
            self.parms["vellumconstraints"][k] = val
        out_geo, out_con = vc, vc
        if len(cloth["pin"]):
            vp = self.geo.createNode("vellumconstraints", "pin_constraints")
            vp.setInput(0, vc, 0)
            vp.setInput(1, vc, 1)
            for k, val in {"constrainttype": "pin", "grouptype": "points", "group": "pin", "pintype": "hard",
                           "matchanimation": 1 if pin_match_animation else 0}.items():
                _setparm(vp, k, val)
            self.parms["vellumconstraints"].update({"pin: " + k: val for k, val in
                                                    {"constrainttype": "pin", "group": "pin", "pintype": "hard",
                                                     "matchanimation": int(pin_match_animation)}.items()})
            out_geo = out_con = vp
        sol = self.geo.createNode("vellumsolver", "solver")
        sol.setInput(0, out_geo, 0)
        sol.setInput(1, out_con, 1)
        if col is not None:
            cpath2 = os.path.join(d, "col.bgeo.sc").replace("\\", "/")
            save_static_geo(cpath2, col["P0"], col["T"], {"v": np.zeros((len(col["P0"]), 3))})
            RT.data[name]["col_pos"] = col["pos"]
            cf = self.geo.createNode("file", "collider_static")
            cf.parm("file").set(cpath2)
            cs = self.geo.createNode("python", "collider_pose")
            cs.setInput(0, cf)
            cs.parm("python").set(SOP_COLLIDER % {"key": name})
            sol.setInput(2, cs, 0)
            self.col_node = cs
        s = dict(solver)
        s["startframe"] = 1
        for k, val in s.items():
            _setparm(sol, k, val)
            self.parms["vellumsolver"][k] = val
        if wind:
            for k, val in wind.items():
                _setparm(sol, k, val)
                self.parms["vellumsolver"][k] = val
        _setparm(sol, "static_threshold", fab["friction"])
        self.parms["vellumsolver"]["static_threshold"] = fab["friction"]
        self.sol = sol
        self.out = self.geo.createNode("null", "OUT")
        self.out.setInput(0, sol, 0)
        self.nfaces = len(cloth["T"])

    def run(self, nframes, report_every=10, tag=""):
        hou = self.hou
        P_all, t0 = [], time.time()
        for f in range(1, nframes + 1):
            hou.setFrame(f)
            g = self.out.geometry()
            if g is None:
                raise RuntimeError("no geometry at frame %d: %s" % (f, self.sol.errors()))
            P = np.array(g.pointFloatAttribValues("P")).reshape(-1, 3)
            P_all.append(P)
            if f % report_every == 0 or f == 1:
                print("  %s frame %d/%d  %.1fs  max|P| %.2f" % (tag or self.name, f, nframes, time.time() - t0,
                                                              float(np.abs(P).max())), flush=True)
        self.log["simSeconds"] = round(time.time() - t0, 1)
        err = self.sol.errors() + self.out.errors()
        if err:
            self.log["errors"] = list(err)
        warn = self.sol.warnings()
        if warn:
            self.log["warnings"] = list(warn)
        return np.array(P_all)


# ----------------------------------------------------------------------------- the Tusken robe

HOLD_FRAMES, BLEND_FRAMES, LOOP_FRAMES, NLOOPS = 12, 12, 30, 3


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def pose_schedule(nsim, hold=HOLD_FRAMES, blend=BLEND_FRAMES, loop=LOOP_FRAMES):
    """Per simulated frame s (0-based): (pose a, pose b, weight). Pose 0 is the rest pose, poses 1..30 the walk
    frames. Hold the rest pose, blend rest -> walk frame 1, then loop the walk. The first walk frame is s = hold + blend."""
    out = []
    for s in range(nsim):
        if s < hold:
            out.append((0, 0, 0.0))
        elif s < hold + blend:
            out.append((0, 1, float(smoothstep((s - hold) / blend))))
        else:
            k = (s - hold - blend) % loop + 1
            out.append((k, k, 0.0))
    return out


def blend_pose(arr, sched, s):
    a, b, w = sched[s]
    return arr[a] if w == 0.0 else arr[a] * (1 - w) + arr[b] * w


def robe_prepare(edge=SKIRT_EDGE, td=None, nsim=None, hold=HOLD_FRAMES, blend=BLEND_FRAMES):
    td = td or load_tusken()
    body = td["meshes"]["body"]
    Pb, T, skin = body["frames"], body["T"], td["skin"]
    off = measure_leg_offsets(Pb[0], td["joints"][0], td["names"])
    segs0 = leg_capsule_ends(td, off, skin[0])
    keep, info = select_skirt(Pb[0], T, segs0)
    info["legOffsetsM"] = {k: np.round(v, 4).tolist() for k, v in off.items()}
    Pc, Tc = compact(Pb[0], T[keep])
    Pw, Tw = weld_mesh(Pc, Tc)
    Pw, Tw = compact(Pw, Tw)
    info["weldedVerts"], info["weldedFaces"] = int(len(Pw)), int(len(Tw))
    P2, T2 = hou_remesh(Pw, Tw, edge)
    P2, T2 = compact(P2, T2)
    info["remeshEdgeM"] = edge
    info["verts"], info["faces"] = int(len(P2)), int(len(T2))
    ytop = float(P2[:, 1].max())
    pin = np.where(P2[:, 1] > ytop - PIN_RING)[0]
    info["pinned"] = int(len(pin))
    # skin weights from the closest body vertex (rest pose), so the pinned ring follows the animated body
    cand = np.where(Pb[0][:, 1] > 0.25)[0]
    cv = cand[closest_vertex(P2, Pb[0][cand])]
    ji, jw = body["jidx"][cv], body["jw"][cv]
    lbs_all = np.array([lbs(P2, ji, jw, skin[p]) for p in range(skin.shape[0])])      # (31, Np, 3)
    # the collision mesh: body without the skirt, up to 1.35 m, plus the leg capsules
    c = Pb[0][T].mean(1)
    kf = (~keep) & (c[:, 1] < 1.35)
    used = np.unique(T[kf])
    vmap = used
    rem = -np.ones(len(Pb[0]), np.int64)
    rem[used] = np.arange(len(used))
    Tk = rem[T[kf]]
    capV, capF = [], []
    for p in range(skin.shape[0]):
        vs = []
        for A, B in leg_capsule_ends(td, off, skin[p]):
            V, F = capsule_mesh_axis(A, B, LEG_RADIUS)
            vs.append(V)
        capV.append(np.concatenate(vs))
    nb = len(vmap)
    F0 = []
    base = nb
    for A, B in leg_capsule_ends(td, off, skin[0]):
        V, F = capsule_mesh_axis(A, B, LEG_RADIUS)
        F0.append(F + base)
        base += len(V)
    col_T = np.concatenate([Tk] + F0)
    col_P = np.array([np.concatenate([Pb[p][vmap], capV[p]]) for p in range(skin.shape[0])])   # (31, Nc, 3)
    nsim = nsim or (hold + blend + LOOP_FRAMES * NLOOPS)
    sched = pose_schedule(nsim, hold, blend)
    rest_pos = P2

    def cloth_pos(f):
        s = min(max(f - 1, 0), nsim - 1)
        P = rest_pos.copy()
        P[pin] = blend_pose(lbs_all, sched, s)[pin]
        return P

    def col_pos(f):
        s = min(max(f - 1, 0), nsim - 1)
        return blend_pose(col_P, sched, s)

    # body for pictures: body without the skirt faces, at every pose
    vis_keep = ~keep
    vis_used = np.unique(T[vis_keep])
    return {"td": td, "info": info, "P": P2, "T": T2, "pin": pin, "cloth_pos": cloth_pos, "col_pos": col_pos,
            "col_T": col_T, "col_P0": col_P[0], "sched": sched, "nsim": nsim, "off": off, "skin": skin,
            "vis_body": (Pb, vis_used, T), "lbs_all": lbs_all, "colP": col_P, "vmap": vmap,
            "nb": nb, "skirt_keep": keep, "vis_T": T[vis_keep]}


def robe_sim(prep, nframes=None, tag="robe"):
    sv = dict(FABRIC["solver"]["robe"])
    sol = {"substeps": sv["substeps"], "niter": sv["niter"], "smoothiter": sv["smoothiter"],
           "collisionsiter": sv["collisionsiter"], "postcollisioniter": sv["postcollisioniter"],
           "doselfcollisions": sv["doselfcollisions"], "thickness": sv["collisionThicknessM"]}
    sim = ClothSim("robe_" + tag, {"P": prep["P"], "T": prep["T"], "pin": prep["pin"], "pos": prep["cloth_pos"]},
                   "robe", sol, col={"P0": prep["col_P0"], "T": prep["col_T"], "pos": prep["col_pos"]}, fps=CLIP_FPS)
    P = sim.run(nframes or prep["nsim"], tag=tag)
    return sim, P


def robe_checks(prep, Pcloth, frames):
    """Per frame: the largest point move, points inside a leg capsule (r - 2 mm) and points behind the body surface
    (closest collision vertex, signed along its normal, < -5 mm). Returns dict of arrays and a summary."""
    colP = prep["col_pos"]
    nb = prep["nb"]
    Tcol = prep["col_T"]
    res = {"maxMove": [], "insideCapsule": [], "behindBody": [], "stretchMax": []}
    T = prep["T"]
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    rest_len = np.linalg.norm(Pcloth[0][E[:, 0]] - Pcloth[0][E[:, 1]], axis=1) if False else None
    p0 = prep["P"]
    rl = np.linalg.norm(p0[E[:, 0]] - p0[E[:, 1]], axis=1)
    prev = None
    for f in frames:
        P = Pcloth[f - 1]
        res["maxMove"].append(float(np.abs(P - prev).max()) if prev is not None else 0.0)
        prev = P
        Pc = colP(f)
        ins, depth = 0, 0.0
        free = np.ones(len(P), bool)
        free[prep["pin"]] = False
        for A, B in _caps_from_colP(prep, f):
            dd = point_segment_dist(P[free], A, B)
            ins += int((dd < LEG_RADIUS - 0.002).sum())
            depth = max(depth, float(LEG_RADIUS - dd.min()))
        res["insideCapsule"].append(ins)
        pi_ = 0
        for A, B in _caps_from_colP(prep, f):
            pi_ += int((point_segment_dist(P[prep["pin"]], A, B) < LEG_RADIUS - 0.002).sum())
        res.setdefault("pinnedInsideCapsule", []).append(pi_)
        res.setdefault("capsuleDepthM", []).append(depth)
        body = Pc[:nb]
        Nb = vertex_normals(body, Tcol[Tcol.max(1) < nb])
        cv = closest_vertex(P[::2], body, 500)
        q = P[::2] - body[cv]
        sd = np.einsum("ij,ij->i", q, Nb[cv])
        dist = np.linalg.norm(q, axis=1)
        res["behindBody"].append(int(((sd < -0.005) & (dist < 0.05)).sum()))
        le = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) / rl
        res["stretchMax"].append(float(le.max()))
    return res


def _caps_from_colP(prep, f):
    """Capsule axes at sim frame f (from the same blend as the collision mesh)."""
    td, off, skin = prep["td"], prep["off"], prep["skin"]
    s = min(max(f - 1, 0), prep["nsim"] - 1)
    a, b, w = prep["sched"][s]
    A_ = leg_capsule_ends(td, off, skin[a])
    if w == 0.0:
        return A_
    B_ = leg_capsule_ends(td, off, skin[b])
    return [(x[0] * (1 - w) + y[0] * w, x[1] * (1 - w) + y[1] * w) for x, y in zip(A_, B_)]


def sample_tris(P, T, n=3):
    """Points spread over the triangles (vertices, centroids and edge midpoints) with smooth vertex normals."""
    vn = vertex_normals(P, T)
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    na, nb_, nc = vn[T[:, 0]], vn[T[:, 1]], vn[T[:, 2]]
    pts, nrm = [P], [vn]
    for (wa, wb, wc) in ((1 / 3, 1 / 3, 1 / 3), (.5, .5, 0), (0, .5, .5), (.5, 0, .5), (2 / 3, 1 / 6, 1 / 6), (1 / 6, 2 / 3, 1 / 6), (1 / 6, 1 / 6, 2 / 3)):
        pts.append(a * wa + b * wb + c * wc)
        nrm.append(na * wa + nb_ * wb + nc * wc)
    N = np.concatenate(nrm)
    return np.concatenate(pts), N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def robe_gate_image(prep, Pcloth, picks, labels=None, size=(420, 560), scale=300, with_capsules=False):
    """Front and side views (shaded grey, body dim) for each sim frame in `picks` (1-based sim frames)."""
    from PIL import Image, ImageDraw, ImageFont
    td = prep["td"]
    Pb, vis_used, Tall = prep["vis_body"]
    Tv = prep["vis_T"]
    rows = []
    for k, f in enumerate(picks):
        s = min(max(f - 1, 0), prep["nsim"] - 1)
        body = blend_pose(Pb, prep["sched"], s)
        Nb = vertex_normals(body, Tv)
        sel = vis_used[body[vis_used][:, 1] < 1.25]
        cl0 = Pcloth[f - 1]
        cl, Nc = sample_tris(cl0, prep["T"])
        views = [dict(yaw=0, centre=[0, 0.62, 0], scale=scale, label="%s front" % ((labels or {}).get(f, "frame %d" % f))),
                 dict(yaw=90, centre=[0, 0.62, 0], scale=scale, label="side")]
        bodies = [(body[sel], Nb[sel], 120, 1)]
        if with_capsules:
            pass
        rows.append(render_points(views, cl, Nc, size=size, bodies=bodies, splat=2))
    return np.concatenate(rows, axis=0)


# ----------------------------------------------------------------------------- loops, VAT, USD

def make_loop(S, start, n, k):
    """Loop of n frames from sim frames S[start:start+n]. The last k frames are blended toward the k frames that
    precede `start`, so the last frame is the frame just before frame 0 and the loop closes with no pop:
        B[i] = S[start+i]                                                  i < n-k
        B[i] = lerp(S[start+i], S[start-k+(i-(n-k))], smoothstep((i-(n-k)+1)/k))   i >= n-k
    Returns (B, seam) with seam the largest point move across the loop seam / the largest move between neighbours."""
    A = S[start:start + n].copy()
    for i in range(n - k, n):
        w = float(smoothstep((i - (n - k) + 1) / k))
        A[i] = A[i] * (1 - w) + S[start - k + (i - (n - k))] * w
    step = np.abs(np.diff(A, axis=0)).max(axis=(1, 2))
    seam = float(np.abs(A[0] - A[-1]).max())
    return A, {"seamMaxMoveM": round(seam, 5), "neighbourMaxMoveM": round(float(step.max()), 5),
               "neighbourMedianMaxMoveM": round(float(np.median(step)), 5)}


def vat_layout(nverts, max_width=8192):
    w = nverts if nverts <= max_width else max_width
    return w, int(math.ceil(nverts / w))


def write_exr_half(path, arr, comment=""):
    """arr (H, W, 3) float -> half-float EXR via OpenImageIO."""
    import OpenImageIO as oiio
    h, w, _ = arr.shape
    spec = oiio.ImageSpec(w, h, 3, oiio.HALF)
    spec.channelnames = ("R", "G", "B")
    spec["compression"] = "zip"
    if comment:
        spec["ImageDescription"] = comment
    buf = oiio.ImageBuf(spec)
    buf.set_pixels(oiio.ROI(0, w, 0, h, 0, 1, 0, 3), np.ascontiguousarray(arr, np.float32))
    if not buf.write(path):
        raise RuntimeError("EXR write failed: %s: %s" % (path, buf.geterror()))


def read_exr(path):
    import OpenImageIO as oiio
    b = oiio.ImageBuf(path)
    return np.array(b.get_pixels(oiio.FLOAT))


def write_vat(outdir, prefix, rest, T, frames, fps, extra=None):
    """frames (F, N, 3) positions; EXRs hold rest-relative offsets (metres, float16) and unit normals (float16).
    Pixel for vertex i of frame f: x = i % W, y = f * R + i // W."""
    F, N, _ = frames.shape
    W, R = vat_layout(N)
    off = frames - rest[None]
    nor = np.array([vertex_normals(frames[f], T) for f in range(F)])
    pos_img = np.zeros((F * R, W, 3), np.float32)
    nor_img = np.zeros((F * R, W, 3), np.float32)
    for f in range(F):
        o = np.zeros((R * W, 3), np.float32)
        o[:N] = off[f]
        pos_img[f * R:(f + 1) * R] = o.reshape(R, W, 3)
        o = np.zeros((R * W, 3), np.float32)
        o[:N] = nor[f]
        nor_img[f * R:(f + 1) * R] = o.reshape(R, W, 3)
    pp = os.path.join(outdir, prefix + "_vat_pos.exr")
    pn = os.path.join(outdir, prefix + "_vat_nor.exr")
    write_exr_half(pp, pos_img, "rest-relative position offsets in metres, model frame, float16")
    write_exr_half(pn, nor_img, "unit vertex normals, model frame, float16")
    back = read_exr(pp)
    err = float(np.abs(back[:, :, :3] - pos_img).max())
    meta = {"frames": int(F), "fps": fps, "loop": True, "verts": int(N), "width": int(W), "height": int(F * R),
            "rowsPerFrame": int(R),
            "layout": "vertex i of frame f is the pixel x = i % width, y = f * rowsPerFrame + i // width; rows from the top of the file",
            "vertexOrder": "the points of the rest mesh in the .usd (same index order, same triangles)",
            "positionEXR": os.path.basename(pp), "normalEXR": os.path.basename(pn),
            "positionEncoding": "RGB = (x, y, z) offset from the rest mesh point, metres, half float, no normalisation; world position = rest + offset",
            "normalEncoding": "RGB = unit vertex normal (x, y, z), -1..1, half float, no remap",
            "offsetMin": np.round(off.reshape(-1, 3).min(0), 5).tolist(),
            "offsetMax": np.round(off.reshape(-1, 3).max(0), 5).tolist(),
            "normalMin": [-1.0, -1.0, -1.0], "normalMax": [1.0, 1.0, 1.0],
            "halfFloatReadBackMaxErrorM": err, "units": "metres", "upAxis": "Y"}
    meta.update(extra or {})
    with open(os.path.join(outdir, "vat.json"), "w") as f:
        json.dump(meta, f, indent=1)
    return meta


def write_cloth_usd(path, name, rest, T, frames, fps_clip, tc_step, prim_extra=None, instances=None):
    """Time-sampled mesh. rest = default points, frames (F,N,3) time samples at k * tc_step time codes.
    tc_step = timeCodesPerSecond / fps of the clip (the model's walk clip is 30 fps on a 24 tc/s stage: 0.8)."""
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.SetTimeCodesPerSecond(24.0)
    stage.SetFramesPerSecond(24.0)
    F = len(frames)
    stage.SetStartTimeCode(0.0)
    stage.SetEndTimeCode((F - 1) * tc_step)
    root = UsdGeom.Xform.Define(stage, "/" + name)
    stage.SetDefaultPrim(root.GetPrim())
    root.GetPrim().SetCustomDataByKey("tat:loop", True)
    root.GetPrim().SetCustomDataByKey("tat:clipFps", fps_clip)
    for k, v in (prim_extra or {}).items():
        root.GetPrim().SetCustomDataByKey(k, v)
    targets = instances or [("cloth", None)]
    for nm, xf in targets:
        m = UsdGeom.Mesh.Define(stage, "/%s/%s" % (name, nm))
        m.CreateSubdivisionSchemeAttr("none")
        m.CreateFaceVertexCountsAttr(Vt.IntArray([3] * len(T)))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.ascontiguousarray(T.ravel(), np.int32)))
        m.CreatePointsAttr().Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(rest, np.float32)))
        pa = m.GetPointsAttr()
        na = m.CreateNormalsAttr()
        m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        for i in range(F):
            tcode = i * tc_step
            pa.Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(frames[i], np.float32)), tcode)
            na.Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(vertex_normals(frames[i], T), np.float32)), tcode)
        m.CreateDoubleSidedAttr(True)
        lo, hi = frames.reshape(-1, 3).min(0), frames.reshape(-1, 3).max(0)
        m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*lo.tolist()), Gf.Vec3f(*hi.tolist())]))
        if xf is not None:
            UsdGeom.Xformable(m).AddTranslateOp().Set(Gf.Vec3d(*xf))
    stage.GetRootLayer().Save()



# ----------------------------------------------------------------------------- robe driver

def _save_png(arr, path):
    from PIL import Image
    Image.fromarray(arr).save(path)


def gate_ok(r, n=None):
    """Automatic gate: no NaN/explosion, no deep tunnelling. Returns (ok, why)."""
    mm = max(r["maxMove"])
    depth = max(r["capsuleDepthM"])
    ok = mm < 0.4 and depth < 0.09
    return ok, "max move per frame %.3f m, deepest free point in a leg capsule %.3f m" % (mm, depth)


def run_robe(out=None, edge=SKIRT_EDGE, gate_only=False, full=True):
    out = out or os.path.join(OUT_ROOT, "tusken_robe")
    os.makedirs(out, exist_ok=True)
    td = load_tusken()
    log = {"fabric": "robe"}
    # ---- gate 1: 10 coarse frames (3 cm edges), then a coarse run of the real schedule
    t0 = time.time()
    prep = robe_prepare(edge=0.03, td=td, nsim=10, hold=2, blend=4)
    sim, P = robe_sim(prep, 10, "gate10")
    r = robe_checks(prep, P, range(1, 11))
    ok, why = gate_ok(r)
    print("GATE robe 10 coarse frames:", ok, why, flush=True)
    _save_png(robe_gate_image(prep, P, [1, 10]), os.path.join(out, "gate_coarse_10.png"))
    log["gate10"] = {"ok": ok, "why": why, "seconds": round(time.time() - t0, 1),
                     "maxStretchRatio": round(max(r["stretchMax"]), 2), "freeInsideCapsule": r["insideCapsule"]}
    if not ok:
        raise SystemExit("robe gate failed: " + why)
    nco = HOLD_FRAMES + BLEND_FRAMES + 24
    prepc = robe_prepare(edge=0.03, td=td, nsim=nco)
    simc, Pc = robe_sim(prepc, nco, "gate48")
    rc = robe_checks(prepc, Pc, range(1, nco + 1))
    okc, whyc = gate_ok(rc)
    print("GATE robe %d coarse frames of the real schedule:" % nco, okc, whyc, flush=True)
    _save_png(robe_gate_image(prepc, Pc, [1, HOLD_FRAMES + BLEND_FRAMES, nco]), os.path.join(out, "gate_coarse_long.png"))
    log["gateLong"] = {"ok": okc, "why": whyc, "frames": nco, "simSeconds": simc.log["simSeconds"],
                       "maxStretchRatio": round(max(rc["stretchMax"]), 2)}
    if not okc:
        raise SystemExit("robe long gate failed: " + whyc)
    if gate_only or not full:
        return log
    # ---- full run
    t0 = time.time()
    prep = robe_prepare(edge=edge, td=td)
    log["skirt"] = prep["info"]
    sim, S = robe_sim(prep, prep["nsim"], "full")
    log["simSeconds"] = sim.log["simSeconds"]
    log["solverParms"] = sim.parms
    s0 = HOLD_FRAMES + BLEND_FRAMES                          # sim index of walk frame 1
    n = LOOP_FRAMES
    start = s0 + LOOP_FRAMES * (NLOOPS - 1)                  # the last loop: walk frames 61-90
    blendk = 10
    B, seam = make_loop(S, start, n, blendk)
    log["loop"] = dict(seam, blendFrames=blendk, keptSimFrames=[start - s0 + 1, start - s0 + n])
    r = robe_checks(prep, S, [start + 1 + i for i in range(0, n, 3)])
    log["checks"] = {"frames": [start - s0 + 1 + i for i in range(0, n, 3)],
                     "freeInsideLegCapsule": r["insideCapsule"], "deepestInsideCapsuleM": round(max(r["capsuleDepthM"]), 4),
                     "pointsBehindBodySurface": r["behindBody"], "maxEdgeStretchRatio": round(max(r["stretchMax"]), 2)}
    rest = prep["P"]
    write_cloth_usd(os.path.join(out, "robe.usd"), "Robe", rest, prep["T"], B, CLIP_FPS, 0.8,
                    prim_extra={"tat:fabric": "robe", "tat:note": "skirt of the Tusken robe, model frame, same sampling as the walk clip"},
                    instances=[("skirt", None)])
    vat = write_vat(out, "robe", rest, prep["T"], B, CLIP_FPS,
                    {"timeCodesPerSecond": 24.0, "timeCodeStep": 0.8, "clip": "walk, 30 frames at 30 fps"})
    log["vat"] = {k: vat[k] for k in ("frames", "verts", "width", "height", "offsetMin", "offsetMax", "halfFloatReadBackMaxErrorM")}
    with open(os.path.join(out, "skirt_faces_removed.json"), "w") as f:
        json.dump({"about": "indices of the faces of /tusken_raider/body (triangulated in file order) that the cloth skirt replaces",
                   "count": int(prep["skirt_keep"].sum()), "faces": np.where(prep["skirt_keep"])[0].tolist()}, f)
    picks = [s0 + 1, s0 + 75, s0 + 85]
    img = robe_gate_image(prep, S, picks, labels={s0 + 1: "frame 1", s0 + 75: "frame 75", s0 + 85: "frame 85"})
    _save_png(img, os.path.join(out, "gate.png"))
    log["totalSeconds"] = round(time.time() - t0, 1)
    with open(os.path.join(out, "meta.json"), "w") as f:
        json.dump(log, f, indent=1)
    np.save(os.path.join(TMP, "robe_sim_full.npy"), S.astype(np.float32))
    return log



# ----------------------------------------------------------------------------- Khetanna sails

DECK_Y = 1.0           # proto-frame height of the deck (the rig unit stands on the hull top, instance origin at y = 5)
SAIL_DROP = 0.70       # the sail reaches 70% of the way from the yard to the deck
SAIL_PANELS = [("fore", -7.3, -0.9), ("aft", 0.9, 8.5)]      # z spans either side of the mast (the baked sails are about -7.5..-0.6 and 0.5..8.6)
MAST = {"x": 0.15, "z": 0.0, "r": 0.55, "y0": DECK_Y, "y1": 14.8}


def rig_mesh():
    """The rig_unit proto mesh in the model frame (one fused mesh: mast, yard, battens, ropes, baked sails)."""
    import collision as C
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(KHETANNA_USD)
    prim = st.GetPrimAtPath("/khetanna/rig_unit/Proto/mesh")
    m = UsdGeom.Mesh(prim)
    P = np.asarray(m.GetPointsAttr().Get(), float)
    T = C._tri_fan(m.GetFaceVertexCountsAttr().Get(), m.GetFaceVertexIndicesAttr().Get())
    pi = UsdGeom.PointInstancer(st.GetPrimAtPath("/khetanna/rig_unit"))
    inst = [tuple(float(c) for c in p) for p in pi.GetPositionsAttr().Get()]
    names = [str(c.GetPath()) for c in Usd.PrimRange(st.GetPrimAtPath("/khetanna")) if c.IsA(UsdGeom.Mesh)]
    return P, T, inst, names


def fit_yard(P):
    """Yard axis from the mesh: the highest surface in 0.5 m z-bins away from the mast, fitted y_top = a + b z.
    The yard radius is taken as 0.12 m (the top points spread over x 0.22..0.47 in the far bins)."""
    zs, ys, xs = [], [], []
    for z0 in np.arange(-10.0, 10.0, 0.5):
        if abs(z0 + 0.25) < 2.0:
            continue
        m = (P[:, 2] >= z0) & (P[:, 2] < z0 + 0.5)
        q = P[m]
        if len(q) == 0:
            continue
        yt = q[:, 1].max()
        t = q[q[:, 1] > yt - 0.15]
        zs.append(z0 + 0.25)
        ys.append(yt)
        xs.append(np.median(t[:, 0]))
    b, a = np.polyfit(zs, ys, 1)
    return {"slope": float(b), "y0": float(a - 0.12), "x": float(np.median(xs)), "radiusM": 0.12}


def sail_grid(z0, z1, yard, edge):
    """A rectangle (parallelogram: top edge on the sloped yard, vertical sides) with triangles of `edge` metres."""
    zmid = 0.5 * (z0 + z1)
    ymid = yard["y0"] + yard["slope"] * zmid
    drop = SAIL_DROP * (ymid - DECK_Y)
    nx = max(2, int(round((z1 - z0) / edge)) + 1)
    ny = max(2, int(round(drop / edge)) + 1)
    zz = np.linspace(z0, z1, nx)
    tt = np.linspace(0.0, 1.0, ny)
    Z, Tt = np.meshgrid(zz, tt)                          # rows go down
    Y = yard["y0"] + yard["slope"] * Z - Tt * drop
    X = np.full_like(Z, yard["x"])
    P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    tri = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            b, c, d = a + 1, a + nx, a + nx + 1
            if (i + j) % 2 == 0:
                tri += [[a, c, b], [b, c, d]]
            else:
                tri += [[a, c, d], [a, d, b]]
    pin = np.arange(nx)                                  # the top row: pinned to the yard
    # the sheets: a loose-footed sail blown at 10 m/s streams out horizontally like a flag (first run: 8 m of displacement),
    # so the two bottom corners (3 points each, about 3 edges wide) are held at rest, as a sail's sheet and tack hold them
    base = (ny - 1) * nx
    corners = np.concatenate([base + np.arange(3), base + nx - 1 - np.arange(3)])
    pin = np.concatenate([pin, corners])
    return P, np.array(tri), pin, {"widthM": round(z1 - z0, 3), "dropM": round(drop, 3), "nx": nx, "ny": ny,
                                    "pinnedTopPoints": int(nx), "pinnedCornerPoints": int(len(corners))}


def mast_mesh(seg=24, rings=12):
    """The mast as a closed cylinder (collision), x/z centre and radius from MAST."""
    th = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    ys = np.linspace(MAST["y0"], MAST["y1"], rings + 1)
    V = []
    for y in ys:
        for t in th:
            V.append([MAST["x"] + MAST["r"] * math.cos(t), y, MAST["z"] + MAST["r"] * math.sin(t)])
    V.append([MAST["x"], MAST["y0"], MAST["z"]])
    V.append([MAST["x"], MAST["y1"], MAST["z"]])
    F = []
    for k in range(rings):
        for i in range(seg):
            a, b = k * seg + i, k * seg + (i + 1) % seg
            c, d = a + seg, b + seg
            F += [[a, b, c], [b, d, c]]
    lo, hi = len(V) - 2, len(V) - 1
    for i in range(seg):
        F.append([lo, (i + 1) % seg, i])
        F.append([hi, rings * seg + i, rings * seg + (i + 1) % seg])
    return np.array(V), np.array(F)


def sails_prepare(edge=0.05):
    P, T, inst, names = rig_mesh()
    yard = fit_yard(P)
    Ps, Ts, pins, panels, off = [], [], [], [], 0
    for name, z0, z1 in SAIL_PANELS:
        Pp, Tp, pin, inf = sail_grid(z0, z1, yard, edge)
        Ps.append(Pp)
        Ts.append(Tp + off)
        pins.append(pin + off)
        inf["name"] = name
        inf["vertOffset"] = off
        panels.append(inf)
        off += len(Pp)
    Pc, Tc, pin = np.concatenate(Ps), np.concatenate(Ts), np.concatenate(pins)
    Vm, Fm = mast_mesh()
    return {"P": Pc, "T": Tc, "pin": pin, "yard": yard, "panels": panels, "inst": inst, "names": names,
            "col_P": Vm, "col_T": Fm, "rig": (P, T), "edge": edge}


def sails_sim(prep, nframes, tag="sails", fps=24.0):
    w = FABRIC["wind"]["sails"]
    sv = FABRIC["solver"]["sails"]
    sol = {"substeps": sv["substeps"], "niter": sv["niter"], "smoothiter": sv["smoothiter"],
           "collisionsiter": sv["collisionsiter"], "postcollisioniter": sv["postcollisioniter"],
           "doselfcollisions": sv["doselfcollisions"], "thickness": 0.002}
    # apparent wind: 6 m/s across the beam (+X) and the barge's 8 m/s forward (+Z) seen as air moving toward -Z
    wind = {"windx": w["crossBeamMs"], "windy": 0.0, "windz": -w["bargeForwardMs"],
            "windspeed": "=1+%g*sin(2*3.14159265*%g*($F-1)/%g)" % (w["gustAmplitude"], w["gustHz"], fps)}
    P0 = prep["P"]
    sim = ClothSim("sails_" + tag, {"P": P0, "T": prep["T"], "pin": prep["pin"], "pos": lambda f: P0}, "sail", sol,
                   col={"P0": prep["col_P"], "T": prep["col_T"], "pos": lambda f, V=prep["col_P"]: V}, wind=wind, fps=fps)
    P = sim.run(nframes, report_every=12, tag=tag)
    return sim, P


def sails_checks(prep, S, frames):
    T = prep["T"]
    E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0)
    p0 = prep["P"]
    rl = np.linalg.norm(p0[E[:, 0]] - p0[E[:, 1]], axis=1)
    res = {"maxMove": [], "stretchP99": [], "stretchMax": [], "insideMast": [], "maxDisplacementM": [], "belowDeck": []}
    prev = None
    for f in frames:
        P = S[f - 1]
        res["maxMove"].append(float(np.abs(P - prev).max()) if prev is not None else 0.0)
        prev = P
        l = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) / rl
        res["stretchP99"].append(float(np.percentile(l, 99)))
        res["stretchMax"].append(float(l.max()))
        r = np.hypot(P[:, 0] - MAST["x"], P[:, 2] - MAST["z"])
        res["insideMast"].append(int(((r < MAST["r"] - 0.01) & (P[:, 1] > MAST["y0"]) & (P[:, 1] < MAST["y1"])).sum()))
        res["maxDisplacementM"].append(float(np.linalg.norm(P - p0, axis=1).max()))
        res["belowDeck"].append(int((P[:, 1] < DECK_Y).sum()))
    return res


def sails_gate_image(prep, S, picks, labels=None, size=(640, 640), scale=17):
    rigP, rigT = prep["rig"]
    keep = ~((rigP[:, 0] > 0.55) & (np.abs(rigP[:, 2]) > 0.8) & (rigP[:, 1] > 2.5))     # leave out the baked sails
    sub = np.where(keep)[0][::3]
    Nr = vertex_normals(rigP, rigT)
    rows = []
    for f in picks:
        P = S[f - 1]
        cl, Nc = sample_tris(P, prep["T"])
        views = [dict(yaw=-50, pitch=12, centre=[0.3, 7.0, 0], scale=scale, label="%s  3/4 from the port side" % (labels or {}).get(f, "frame %d" % f)),
                 dict(yaw=-120, pitch=12, centre=[0.3, 7.0, 0], scale=scale, label="from the stern")]
        rows.append(render_points(views, cl, Nc, size=size, bodies=[(rigP[sub], Nr[sub], 110, 1)], splat=1))
    return np.concatenate(rows, axis=0)


def run_sails(out=None, edge=0.05, gate_only=False, full=True):
    out = out or os.path.join(OUT_ROOT, "khetanna_sails")
    os.makedirs(out, exist_ok=True)
    log = {"fabric": "sail"}
    t0 = time.time()
    prep = sails_prepare(edge=0.2)
    log["gate"] = {"verts": int(len(prep["P"])), "edgeM": 0.2}
    sim, S = sails_sim(prep, 10, "gate10")
    r = sails_checks(prep, S, range(1, 11))
    ok = max(r["maxMove"]) < 2.0 and max(r["maxDisplacementM"]) < 12.0 and all(np.isfinite(S).ravel())
    print("GATE sails 10 coarse frames:", ok, {k: np.round(v, 2).tolist() for k, v in r.items()}, flush=True)
    _save_png(sails_gate_image(prep, S, [1, 10]), os.path.join(out, "gate_coarse_10.png"))
    log["gate"].update({"ok": bool(ok), "seconds": round(time.time() - t0, 1), "maxDisplacementM": round(max(r["maxDisplacementM"]), 2),
                        "maxStretch": round(max(r["stretchMax"]), 2), "insideMast": r["insideMast"]})
    if not ok:
        raise SystemExit("sails gate failed")
    if gate_only or not full:
        return log
    # ---- full run
    t0 = time.time()
    prep = sails_prepare(edge=edge)
    log["yard"] = prep["yard"]
    log["panels"] = prep["panels"]
    log["verts"], log["faces"], log["pinned"] = int(len(prep["P"])), int(len(prep["T"])), int(len(prep["pin"]))
    pre, keep_n, blendk = 48, 72, 24
    sim, S = sails_sim(prep, pre + keep_n, "full")
    log["simSeconds"] = sim.log["simSeconds"]
    log["solverParms"] = sim.parms
    B, seam = make_loop(S, pre, keep_n, blendk)
    log["loop"] = dict(seam, preroll=pre, kept=keep_n, blendFrames=blendk)
    r = sails_checks(prep, S, list(range(pre + 1, pre + keep_n + 1, 4)))
    log["checks"] = {"insideMast": r["insideMast"], "maxEdgeStretchRatio": round(max(r["stretchMax"]), 2),
                     "stretchP99": round(float(np.max(r["stretchP99"])), 3), "maxDisplacementM": round(max(r["maxDisplacementM"]), 2),
                     "belowDeck": max(r["belowDeck"])}
    rest = prep["P"]
    inst = [("rig_unit_%d" % i, p) for i, p in enumerate(
        [(p[0], p[1], p[2]) for p in [(0.0, 5.0, 9.0), (0.0, 5.0, -9.0)]])]
    write_cloth_usd(os.path.join(out, "sails.usd"), "Sails", rest, prep["T"], B, 24.0, 1.0,
                    prim_extra={"tat:fabric": "sail", "tat:note": "both sail panels of a rig unit in the rig unit's frame; instanced at the two rig positions"},
                    instances=inst)
    vat = write_vat(out, "sails", rest, prep["T"], B, 24.0,
                    {"timeCodesPerSecond": 24.0, "timeCodeStep": 1.0, "instanceOffsets": [[0.0, 5.0, 9.0], [0.0, 5.0, -9.0]],
                     "note": "one VAT for both rig units: the two units are instances of the same rig_unit prototype and share this animation"})
    log["vat"] = {k: vat[k] for k in ("frames", "verts", "width", "height", "offsetMin", "offsetMax", "halfFloatReadBackMaxErrorM")}
    picks = [pre + 1, pre + 48]
    _save_png(sails_gate_image(prep, S, picks, labels={pre + 1: "frame 1", pre + 48: "frame 48"}), os.path.join(out, "gate.png"))
    log["totalSeconds"] = round(time.time() - t0, 1)
    with open(os.path.join(out, "meta.json"), "w") as f:
        json.dump(log, f, indent=1)
    return log


def main():
    a = sys.argv[1:] or ["all"]
    what = a[0]
    if what == "gate":
        which = a[1] if len(a) > 1 else "robe"
        if which in ("robe", "all"):
            print(json.dumps(run_robe(gate_only=True), indent=1))
        if which in ("sails", "all"):
            print(json.dumps(run_sails(gate_only=True), indent=1))
        return
    if what in ("robe", "all"):
        print(json.dumps(run_robe(), indent=1))
    if what in ("sails", "all"):
        print(json.dumps(run_sails(), indent=1))
    if what == "all":
        cur = os.path.join(SHARED, "physics", "cloth", "current.json")
        with open(cur, "w") as f:
            json.dump({"version": "v001", "path": "v001"}, f)


if __name__ == "__main__":
    main()
