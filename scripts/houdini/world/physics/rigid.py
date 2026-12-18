"""Rock and debris as rigid bodies: Bullet through the RBD Bullet Solver SOP, rockfall and settle tests, pair presets.

Run with hython:
    hython rigid.py calib       calibrate how Bullet combines friction, restitution and spin drag (writes calibration.json)
    hython rigid.py test        both tests and every output
    hython rigid.py rockfall    test A only        hython rigid.py settle    test B only

Bodies are the published rocks that have a collision proxy (physics/collision/v001/<name>/collision.usd, the 'hull'
mesh from collision.py). Mass is the published mass (volume x 2400 kg/m3, materials.json rock.density) times scale^3:
the per-body density is set to mass / hull volume. The sim moves the convex hulls; the render model follows by
transform (the USD instances models/<name>/<name>.usd with position = hull centre - R s com, orientation, scale).
Outputs: <TAT_SHARED>/physics/rigid/v001/{rockfall,settle}.usd, rest_rockfall.json, rest_settle.json, preview.png,
presets.json, calibration.json, and physics/rigid/current.json. SI units, +Y up.

Pair rules (presets.json, for Astra and for the sim): friction sqrt(f1 f2), restitution max(e1, e2), rolling max.
How they reach Bullet: Bullet multiplies the two bodies' friction (exactly: calibration.json) and combines bounce
non-linearly. Every rock gets friction sqrt(rock.f), so rock on rock = rock.f; a ground piece gets pair / sqrt(rock.f).
For restitution the body bounce values come from the measured table in calibration.json (effective e against the
product of the two bounce values), so that rock on rock = 0.35 and rock on a ground = max(e_rock, e_ground).
"""
import builtins
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
OUT = os.path.join(SHARED, "physics", "rigid", "v001")
FPS = 24.0
G = 9.80665
SUBSTEPS = 10
LIN_SLEEP, ANG_SLEEP, SLEEP_TIME = 0.1, 0.2, 0.5       # m/s, rad/s, s below both before Bullet deactivates a body
MARGIN = 0.01

# published rocks that have a collision proxy (collision.py)
ROCKS = ["sandstone-01", "cap-01", "namaqualand_boulder_02-limestone", "namaqualand_boulder_03-limestone",
         "namaqualand_boulder_04-limestone", "namaqualand_boulder_05-limestone", "namaqualand_boulder_06-limestone"]
SMALL_STONES = ["sandstone-01", "cap-01"]               # test B: shale-01 has no published model or proxy yet


def load_json(p):
    with open(p) as f:
        return json.load(f)


MATERIALS = load_json(os.path.join(HERE, "materials.json"))
RIGID = {k: v["rigid"] for k, v in MATERIALS["materials"].items()}
ROCK_DENSITY = MATERIALS["materials"]["rock"]["density"]


# ----------------------------------------------------------------------------- pair rules

def pair(m1, m2):
    """Friction sqrt(f1 f2), restitution max(e1, e2), rolling max of the two."""
    a, b = RIGID[m1], RIGID[m2]
    return {"friction": math.sqrt(a["friction"] * b["friction"]), "restitution": max(a["restitution"], b["restitution"]),
            "rolling": max(a["rolling"], b["rolling"])}


def calibration():
    p = os.path.join(OUT, "calibration.json")
    return load_json(p) if os.path.exists(p) else None


def bounce_product(e, table):
    """Product of two bodies' bounce values that gives an effective restitution e (inverse of the measured table)."""
    pe = sorted(zip(table["effective"], table["product"]))
    es = [x[0] for x in pe]
    ps = [x[1] for x in pe]
    return float(np.interp(e, es, ps))


def bullet_values(grounds, cal):
    """Body friction / bounce values that reproduce the pair rules in Bullet. Returns {"rock": {...}, ground: {...}}."""
    r = RIGID["rock"]
    fb = math.sqrt(r["friction"])
    tab = cal["restitution"]
    bb = math.sqrt(bounce_product(r["restitution"], tab))
    out = {"rock": {"friction": fb, "bounce": bb}}
    for g in grounds:
        p = pair("rock", g)
        out[g] = {"friction": p["friction"] / fb, "bounce": bounce_product(p["restitution"], tab) / bb}
    return out


# ----------------------------------------------------------------------------- rocks

def tet_volume_com(P, F):
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    v = np.einsum("ij,ij->i", a, np.cross(b, c)) / 6.0
    com = ((a + b + c) / 4.0 * v[:, None]).sum(0) / v.sum()
    return abs(float(v.sum())), com


def load_rock(name):
    from pxr import Usd, UsdGeom
    d = os.path.join(SHARED, "physics", "collision", "v001", name)
    st = Usd.Stage.Open(os.path.join(d, "collision.usd").replace("\\", "/"))
    m = UsdGeom.Mesh(st.GetPrimAtPath("/Collision/hull"))
    P = np.array(m.GetPointsAttr().Get(), float)
    F = np.array(m.GetFaceVertexIndicesAttr().Get(), np.int64).reshape(-1, 3)
    vol, com = tet_volume_com(P, F)
    meta = load_json(os.path.join(d, "meta.json"))
    return {"name": name, "P": P, "F": F, "hullVolume": vol, "com": com, "mass": meta["massKg"],
            "meshVolume": meta["volumeM3"], "usd": "models/%s/%s.usd" % (name, name),
            "bboxMin": meta["bboxMin"], "bboxMax": meta["bboxMax"]}


def load_rocks(names=ROCKS):
    return {n: load_rock(n) for n in names}


# ----------------------------------------------------------------------------- quaternions (x, y, z, w)

def quat_mul(a, b):
    x1, y1, z1, w1 = a
    x2, y2, z2, w2 = b
    return np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])


def quat_matrix(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def mat_to_quat(Rm):
    """Rotation matrix (v' = R v) to a unit quaternion (x, y, z, w); the matrix is first orthonormalised."""
    U, _, Vt = np.linalg.svd(Rm)
    Rm = U @ Vt
    if np.linalg.det(Rm) < 0:
        Rm = U @ np.diag([1, 1, -1]) @ Vt
    t = np.trace(Rm)
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        q = [(Rm[2, 1] - Rm[1, 2]) / s, (Rm[0, 2] - Rm[2, 0]) / s, (Rm[1, 0] - Rm[0, 1]) / s, 0.25 * s]
    elif Rm[0, 0] > Rm[1, 1] and Rm[0, 0] > Rm[2, 2]:
        s = math.sqrt(1.0 + Rm[0, 0] - Rm[1, 1] - Rm[2, 2]) * 2
        q = [0.25 * s, (Rm[0, 1] + Rm[1, 0]) / s, (Rm[0, 2] + Rm[2, 0]) / s, (Rm[2, 1] - Rm[1, 2]) / s]
    elif Rm[1, 1] > Rm[2, 2]:
        s = math.sqrt(1.0 + Rm[1, 1] - Rm[0, 0] - Rm[2, 2]) * 2
        q = [(Rm[0, 1] + Rm[1, 0]) / s, 0.25 * s, (Rm[1, 2] + Rm[2, 1]) / s, (Rm[0, 2] - Rm[2, 0]) / s]
    else:
        s = math.sqrt(1.0 + Rm[2, 2] - Rm[0, 0] - Rm[1, 1]) * 2
        q = [(Rm[0, 2] + Rm[2, 0]) / s, (Rm[1, 2] + Rm[2, 1]) / s, 0.25 * s, (Rm[1, 0] - Rm[0, 1]) / s]
    q = np.array(q)
    return q / np.linalg.norm(q)


def quat_axis_angle(axis, ang):
    a = np.asarray(axis, float) / np.linalg.norm(axis)
    return np.array([*(a * math.sin(ang / 2)), math.cos(ang / 2)])


def random_quat(rng):
    u = rng.random(3)
    return np.array([math.sqrt(1 - u[0]) * math.sin(2 * math.pi * u[1]), math.sqrt(1 - u[0]) * math.cos(2 * math.pi * u[1]),
                     math.sqrt(u[0]) * math.sin(2 * math.pi * u[2]), math.sqrt(u[0]) * math.cos(2 * math.pi * u[2])])


# ----------------------------------------------------------------------------- shapes

def box_solid(lo, hi):
    P = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], float)
    F = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4),
         (1, 5, 7), (1, 7, 3)]
    return P, np.array(F)


def prism_solid(poly, z0, z1):
    """Convex polygon in the (x, y) plane extruded along z (triangles; winding is not relied on)."""
    n = len(poly)
    P = np.array([[x, y, z0] for x, y in poly] + [[x, y, z1] for x, y in poly], float)
    F = []
    for i in range(1, n - 1):
        F += [(0, i + 1, i), (n, n + i, n + i + 1)]
    for i in range(n):
        j = (i + 1) % n
        F += [(i, j, n + j), (i, n + j, n + i)]
    return P, np.array(F)


def hull_for(rock, scale):
    """Rock hull scaled and recentred on its volume centre: (P, F)."""
    return (rock["P"] - rock["com"]) * scale, rock["F"]


def body_dict(name, hull, rock, scale, com_world, quat, bv, v=None, w=None):
    q = np.asarray(quat, float) / np.linalg.norm(quat)
    M = quat_matrix(q)
    m = [[M[0, 0], M[1, 0], M[2, 0], 0.0], [M[0, 1], M[1, 1], M[2, 1], 0.0], [M[0, 2], M[1, 2], M[2, 2], 0.0],
         [float(com_world[0]), float(com_world[1]), float(com_world[2]), 1.0]]
    P = (rock["P"] - rock["com"]) * scale
    dens = rock["mass"] / rock["hullVolume"] if rock.get("mass") else ROCK_DENSITY
    return {"name": name, "hull": hull, "matrix": m, "friction": float(bv["friction"]), "bounce": float(bv["bounce"]),
            "density": float(dens), "radius": float(np.linalg.norm(P, axis=1).max()), "rock": rock["name"],
            "scale": float(scale), "com": rock["com"].tolist(), "v": v, "w": w, "quat": q.tolist()}


# ----------------------------------------------------------------------------- the sim (RBD Bullet Solver SOP)

SRC_BODIES = '''
import hou, builtins
geo = hou.pwd().geometry()
S = builtins._RIGID[%(key)r]
geo.addAttrib(hou.attribType.Prim, "name", "")
for a, d in (("friction", 1.0), ("bounce", 0.5), ("density", 2400.0), ("active", 1), ("computecom", 0), ("rollrad", 0.1)):
    geo.addAttrib(hou.attribType.Point, a, d)           # RBD Bullet reads these from the packed points
geo.addAttrib(hou.attribType.Point, "w", (0.0, 0.0, 0.0))
geo.addAttrib(hou.attribType.Point, "v", (0.0, 0.0, 0.0))
geo.addAttrib(hou.attribType.Point, "orient", (0.0, 0.0, 0.0, 1.0))
for b in S["bodies"]:
    pk = geo.createPackedGeometry(S["hulls"][b["hull"]])
    pk.setTransform(hou.Matrix4(b["matrix"]))
    pk.setAttribValue("name", b["name"])
    pt = pk.points()[0]
    pt.setAttribValue("friction", float(b["friction"]))
    pt.setAttribValue("bounce", float(b["bounce"]))
    pt.setAttribValue("density", float(b["density"]))
    pt.setAttribValue("computecom", 0)                  # the hull is already centred on its volume centre
    pt.setAttribValue("rollrad", float(b["radius"]))    # for the rolling-resistance wrangle
    pt.setAttribValue("orient", tuple(b["quat"]))       # the start rotation, as the sim reads it
    if b.get("w") is not None:
        pt.setAttribValue("w", tuple(b["w"]))
    if b.get("v") is not None:
        pt.setAttribValue("v", tuple(b["v"]))
'''

SRC_STATIC = '''
import hou, builtins
geo = hou.pwd().geometry()
S = builtins._RIGID[%(key)r]
geo.addAttrib(hou.attribType.Prim, "name", "")
for a, d in (("friction", 1.0), ("bounce", 0.5), ("active", 0)):
    geo.addAttrib(hou.attribType.Point, a, d)
for s in S["statics"]:
    pk = geo.createPackedGeometry(s["geo"])
    pk.setAttribValue("name", s["name"])
    pt = pk.points()[0]
    pt.setAttribValue("friction", float(s["friction"]))
    pt.setAttribValue("bounce", float(s["bounce"]))
'''


def _poly_geo(hou, P, F):
    g = hou.Geometry()
    pts = g.createPoints([tuple(float(c) for c in p) for p in P])
    g.createPolygons([tuple(pts[int(i)] for i in f) for f in F])
    return g


class Sim:
    def __init__(self, tag, hulls, bodies, statics, substeps=SUBSTEPS, iters=10, lin_sleep=LIN_SLEEP,
                 ang_sleep=ANG_SLEEP, sleeptime=SLEEP_TIME, margin=MARGIN, spinresist=0.0, extra=None, rolling_vex=None):
        """hulls: {key: (P, F)} centred on the body origin; bodies: dicts from body_dict; statics: list of
        dict(name, P, F, friction, bounce) (static convex pieces)."""
        import hou
        self.hou = hou
        hou.setFps(FPS)
        hou.setFrame(1)
        self.tag, self.bodies = tag, bodies
        key = "sim_" + tag
        builtins.__dict__.setdefault("_RIGID", {})[key] = {
            "hulls": {k: _poly_geo(hou, P, F) for k, (P, F) in hulls.items()}, "bodies": bodies,
            "statics": [dict(s, geo=_poly_geo(hou, s["P"], s["F"])) for s in statics]}
        self.geo = hou.node("/obj").createNode("geo", key)
        sb = self.geo.createNode("python", "bodies")
        sb.parm("python").set(SRC_BODIES % {"key": key})
        sc = self.geo.createNode("python", "statics")
        sc.parm("python").set(SRC_STATIC % {"key": key})
        sol = self.geo.createNode("rbdbulletsolver", "solver")
        sol.setInput(0, sb)
        sol.setInput(3, sc)
        parms = {"substeps": substeps, "numiteration": iters, "sleepingtime": sleeptime,
                 "bullet_linear_sleep_threshold": lin_sleep, "bullet_angular_sleep_threshold": ang_sleep,
                 "margin": margin, "collision_margin": margin, "overwritefromsop": 1,
                 "overwriteattributes": "active animated deforming friction bounce density computecom rollrad",
                 "collision_overwritefromsop": 1, "collision_overwriteattributes": "active animated deforming friction bounce"}
        if spinresist:
            parms.update({"adddragspin": 1, "dragspin_spinresist": spinresist})
        parms.update(extra or {})
        for k, v in parms.items():
            if sol.parm(k) is None:
                raise KeyError("solver has no parm %s" % k)
            sol.parm(k).set(v)
        self.sol = sol
        if rolling_vex:
            # the solver's own spin drag is quadratic (it does not stop a slow roll); rolling resistance is an angular damping
            # per second, so a POP wrangle is spliced in after the spin-drag force inside the solver
            sol.parm("adddragspin").set(1)
            sol.parm("dragspin_spinresist").set(1e-5)
            sol.allowEditingOfContents()
            dn = sol.node("dopnet")
            wr = dn.createNode("popwrangle", "rolling")
            wr.setInput(0, dn.node("popdragspin"))
            wr.parm("snippet").set(rolling_vex)
            dn.node("switch_enable_dragspin").setInput(1, wr)
        imp = self.geo.createNode("dopimport", "sleep")
        imp.parm("doppath").set(sol.path() + "/dopnet")
        self.imp = imp
        self.params = {"substeps": substeps, "numiteration": iters, "linearSleepThresholdMs": lin_sleep,
                       "angularSleepThresholdRads": ang_sleep, "sleepingTimeS": sleeptime, "collisionMarginM": margin,
                       "dragSpinResist": spinresist}
        self.simSeconds = 0.0

    def run(self, nframes, every=24, tag=""):
        hou = self.hou
        N = len(self.bodies)
        idx = {b["name"]: i for i, b in enumerate(self.bodies)}
        pos = np.full((nframes, N, 3), np.nan)
        quat = np.full((nframes, N, 4), np.nan)
        vel = np.zeros((nframes, N, 3))
        angv = np.zeros((nframes, N, 3))
        sleeping = np.zeros((nframes, N), bool)
        t0 = time.time()
        for f in range(1, nframes + 1):
            hou.setFrame(f)
            g = self.sol.geometry(3)
            if g is None or g.findPointAttrib("name") is None:
                raise RuntimeError("frame %d: no output; %s" % (f, str(self.sol.errors())[:600]))
            nm = g.pointStringAttribValues("name")
            P = np.array(g.pointFloatAttribValues("P")).reshape(-1, 3)
            Q = np.array(g.pointFloatAttribValues("orient")).reshape(-1, 4)
            V = np.array(g.pointFloatAttribValues("v")).reshape(-1, 3)
            W = np.array(g.pointFloatAttribValues("w")).reshape(-1, 3)
            ii = np.array([idx.get(n, -1) for n in nm], dtype=int)
            ok = ii >= 0
            pos[f - 1, ii[ok]], quat[f - 1, ii[ok]], vel[f - 1, ii[ok]], angv[f - 1, ii[ok]] = P[ok], Q[ok], V[ok], W[ok]
            # The packed prims of output 0 carry the solved rotation (the 'orient' point attribute of output 3 is
            # not updated by the solver after frame 1); intrinsic 'transform' is the 3x3 in row-vector layout
            g0 = self.sol.geometry(0)
            if f == 1:
                for k, b in enumerate(self.bodies):
                    quat[0, k] = b["quat"]
            elif g0 is not None and g0.findPrimAttrib("name") is not None:
                pn = g0.primStringAttribValues("name")
                for pr, n in zip(g0.prims(), pn):
                    i = idx.get(n)
                    if i is not None:
                        quat[f - 1, i] = mat_to_quat(np.array(pr.intrinsicValue("transform")).reshape(3, 3).T)
            d = self.imp.geometry()
            if d is not None and d.findPointAttrib("bullet_sleeping") is not None:
                dn = d.pointStringAttribValues("name")
                sl = np.array(d.pointIntAttribValues("bullet_sleeping"))
                for n, s in zip(dn, sl):
                    if n in idx:
                        sleeping[f - 1, idx[n]] = bool(s)
            if every and (f % every == 0 or f == 1):
                print("  %s frame %d/%d  %.1fs" % (tag or self.tag, f, nframes, time.time() - t0), flush=True)
        self.simSeconds = round(time.time() - t0, 1)
        return {"names": [b["name"] for b in self.bodies], "pos": pos, "quat": quat, "vel": vel, "angvel": angv,
                "sleeping": sleeping}


# ----------------------------------------------------------------------------- calibration

def _cube_rock():
    cube = box_solid((-0.15,) * 3, (0.15,) * 3)
    return {"name": "cube", "P": cube[0], "F": cube[1], "com": np.zeros(3), "mass": None, "hullVolume": 0.027}


def calibrate():
    """How Bullet combines the two bodies' values, measured. Friction: a cube on a 45 deg plane (acceleration
    g (sin - mu cos)). Restitution: a cube dropped 4 m, the rebound apex from a parabola fit through the frames after
    the bounce. Spin drag: a cube spinning in the air."""
    rock = _cube_rock()
    hull = {"cube": hull_for(rock, 1.0)}
    rep = {"about": "measured Bullet behaviour of the RBD Bullet Solver SOP at 24 fps, 10 substeps"}
    th = math.radians(45)
    n = np.array([math.sin(th), math.cos(th), 0.0])
    t = np.array([math.cos(th), -math.sin(th), 0.0])
    plane = prism_solid([(-12, 12), (12, -12), (12, -13), (-12, -13)], -4, 4)
    fr = []
    for fb, fg in ((0.9, 0.4), (0.6, 1.0), (0.84, 0.84)):
        b = body_dict("b0", "cube", rock, 1.0, n * 0.15 - t * 3.0, quat_axis_angle([0, 0, 1], -th), {"friction": fb, "bounce": 0.0})
        sim = Sim("calf", hull, [b], [{"name": "g", "P": plane[0], "F": plane[1], "friction": fg, "bounce": 0.0}], margin=0.002)
        r = sim.run(49, every=0)
        d1 = float(np.linalg.norm(r["pos"][24] - r["pos"][0]))
        d2 = float(np.linalg.norm(r["pos"][48] - r["pos"][0]))
        mu1 = 1 - (2 * d1 / 1.0) / (G / math.sqrt(2))
        mu2 = 1 - (2 * d2 / 4.0) / (G / math.sqrt(2))
        fr.append({"bodyFriction": fb, "groundFriction": fg, "muMeasured": round((mu1 + mu2) / 2, 3),
                   "product": round(fb * fg, 3), "sqrt": round(math.sqrt(fb * fg), 3), "min": min(fb, fg)})
        print(fr[-1], flush=True)
    rep["frictionTest"] = fr
    ground = box_solid((-8, -1, -8), (8, 0, 8))
    prods, effs = [], []
    for bb in (1.0, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45):
        b = body_dict("b0", "cube", rock, 1.0, np.array([0, 4.15, 0.0]), [0, 0, 0, 1], {"friction": 0.5, "bounce": bb})
        sim = Sim("cale", hull, [b], [{"name": "g", "P": ground[0], "F": ground[1], "friction": 0.5, "bounce": bb}], margin=0.002)
        r = sim.run(90, every=0)
        y = r["pos"][:, 0, 1] - 0.15
        k = int(np.argmin(y[:60]))                              # contact frame
        ts = np.arange(k + 2, k + 9)
        ts = ts[(ts < 90)]
        yy = y[ts - 0]
        tt = (ts - ts[0]) / FPS
        A = np.stack([np.ones_like(tt), tt], 1)
        sol_, *_ = np.linalg.lstsq(A, yy + 0.5 * G * tt ** 2, rcond=None)
        apex = float(sol_[0] + sol_[1] ** 2 / (2 * G))
        e = math.sqrt(max(apex, 1e-9) / 4.0)
        prods.append(bb * bb)
        effs.append(round(min(e, 1.0), 4))
        print("bounce", bb, "product", bb * bb, "e_eff", effs[-1], flush=True)
    order = np.argsort(effs)
    eff_s = np.array(effs)[order]
    prod_s = np.array(prods)[order]
    # make the table monotonic
    eff_m = np.maximum.accumulate(eff_s)
    rep["restitution"] = {"product": [round(float(x), 4) for x in prod_s], "effective": [round(float(x), 4) for x in eff_m],
                          "note": "effective restitution of equal bodies against the product of their two bounce values"}
    airs = []
    cubeb = body_dict("b0", "cube", rock, 1.0, np.array([0, 300.0, 0.0]), [0, 0, 0, 1], {"friction": 0.5, "bounce": 0.0}, w=(0, 3.0, 0))
    for sr in (0.1, 0.3):
        sim = Sim("cald", hull, [cubeb], [{"name": "g", "P": ground[0], "F": ground[1], "friction": 0.5, "bounce": 0.0}], spinresist=sr)
        r = sim.run(25, every=0)
        airs.append({"spinresist": sr, "w_t0": round(float(r["angvel"][0, 0, 1]), 3), "w_t1s": round(float(r["angvel"][24, 0, 1]), 3)})
        print(airs[-1], flush=True)
    rep["spinDrag"] = airs
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "calibration.json"), "w") as f:
        json.dump(rep, f, indent=1)
    return rep


# ----------------------------------------------------------------------------- results, USD, JSON, preview

def final_checks(res, bodies, ground_h, hulls, skip_frames=0):
    """Per body: lowest hull vertex relative to the ground under it at the last frame, speed, asleep."""
    last = -1
    out = []
    for i, b in enumerate(bodies):
        P = hulls[b["hull"]][0]
        R = quat_matrix(res["quat"][last, i])
        W = P @ R.T + res["pos"][last, i]
        d = W[:, 1] - ground_h(W[:, 0], W[:, 2])
        k = int(np.argmin(d))
        out.append({"name": b["name"], "rock": b["rock"], "scale": b["scale"], "minHeightAboveGroundM": float(d[k]),
                    "speedMs": float(np.linalg.norm(res["vel"][last, i])), "spinRads": float(np.linalg.norm(res["angvel"][last, i])),
                    "asleep": bool(res["sleeping"][last, i])})
    return out


def model_transform(b, pos, quat):
    """Placement of the render model (origin at the rock's base): position, quaternion (x y z w), scale."""
    R = quat_matrix(quat)
    s = b["scale"]
    p = np.asarray(pos) - R @ (s * np.asarray(b["com"]))
    return p, np.asarray(quat) / np.linalg.norm(quat), s


def write_rest(path, tag, res, bodies, checks, extra):
    last = -1
    items = []
    for i, b in enumerate(bodies):
        p, q, s = model_transform(b, res["pos"][last, i], res["quat"][last, i])
        items.append({"name": b["name"], "model": b["rock"], "usd": "models/%s/%s.usd" % (b["rock"], b["rock"]), "scale": s,
                      "hullCentre": np.round(res["pos"][last, i], 5).tolist(), "orientationXYZW": np.round(res["quat"][last, i], 6).tolist(),
                      "modelPosition": np.round(p, 5).tolist(), "asleep": bool(res["sleeping"][last, i]),
                      "massKg": round(b["scale"] ** 3 * extra["rockMass"][b["rock"]], 3)})
    d = {"about": "final transforms of the rigid bodies. modelPosition / orientationXYZW / scale place models/<model>/<model>.usd "
                  "(origin at the base of the rock); hullCentre is the simulated hull centre. +Y up, metres.",
         "test": tag, "frame": int(res["pos"].shape[0]), "bodies": items, "checks": checks}
    with open(path, "w") as f:
        json.dump(d, f, indent=1)


def write_usd(path, tag, res, bodies, statics_desc):
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt
    st = Usd.Stage.CreateNew(path.replace("\\", "/"))
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetTimeCodesPerSecond(FPS)
    st.SetFramesPerSecond(FPS)
    F = res["pos"].shape[0]
    st.SetStartTimeCode(1)
    st.SetEndTimeCode(F)
    root = UsdGeom.Xform.Define(st, "/Rigid")
    st.SetDefaultPrim(root.GetPrim())
    root.GetPrim().SetCustomDataByKey("tat:test", tag)
    pi = UsdGeom.PointInstancer.Define(st, "/Rigid/rocks")
    names = sorted({b["rock"] for b in bodies})
    rel = os.path.relpath(os.path.join(SHARED, "models"), os.path.dirname(path)).replace("\\", "/")
    for n in names:
        pr = UsdGeom.Xform.Define(st, "/Rigid/rocks/Prototypes/%s" % n.replace("-", "_"))
        pr.GetPrim().GetReferences().AddReference("%s/%s/%s.usd" % (rel, n, n))
        pi.GetPrototypesRel().AddTarget(pr.GetPath())
    idx = [names.index(b["rock"]) for b in bodies]
    pi.CreateProtoIndicesAttr(Vt.IntArray(idx))
    pa, oa, sa = pi.CreatePositionsAttr(), pi.CreateOrientationsAttr(), pi.CreateScalesAttr()
    for f in range(F):
        P, Q, S = [], [], []
        for i, b in enumerate(bodies):
            p, q, s = model_transform(b, res["pos"][f, i], res["quat"][f, i])
            P.append(Gf.Vec3f(*[float(c) for c in p]))
            Q.append(Gf.Quath(float(q[3]), float(q[0]), float(q[1]), float(q[2])))
            S.append(Gf.Vec3f(s, s, s))
        pa.Set(Vt.Vec3fArray(P), f + 1)
        oa.Set(Vt.QuathArray(Q), f + 1)
        sa.Set(Vt.Vec3fArray(S), f + 1)
    for sd in statics_desc:
        m = UsdGeom.Mesh.Define(st, "/Rigid/ground/%s" % sd["name"])
        m.CreatePointsAttr(Vt.Vec3fArray([Gf.Vec3f(*[float(c) for c in p]) for p in sd["P"]]))
        m.CreateFaceVertexCountsAttr(Vt.IntArray([3] * len(sd["F"])))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray([int(i) for f_ in sd["F"] for i in f_]))
        m.GetPrim().SetCustomDataByKey("tat:material", sd["material"])
    st.GetRootLayer().Save()


def render_frames(path, res, bodies, hulls, statics, frames, size=(900, 560), view=None, title=""):
    """Flat-shaded software render of the hull proxies (no GL context in hython): side-on and a little from above."""
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.load_default(size=15)
    yaw, pitch = math.radians(view.get("yaw", -35)), math.radians(view.get("pitch", 22))
    cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rp = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    Rv = Rp @ Ry
    cen, sc = np.array(view["centre"], float), view["scale"]
    W, H = size
    light = Rv @ (np.array([0.4, 0.8, 0.5]) / np.linalg.norm([0.4, 0.8, 0.5]))
    tiles = []
    for f in frames:
        tris = []
        def add(P, F, col):
            Q = (P - cen) @ Rv.T
            n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
            ln = np.linalg.norm(n, axis=1, keepdims=True)
            n = n / np.maximum(ln, 1e-12)
            sh = 0.35 + 0.65 * np.abs(n @ light)
            z = Q[F].mean(1)[:, 2]
            for k in range(len(F)):
                tris.append((z[k], Q[F[k], :2], np.array(col) * sh[k]))
        for s in statics:
            add(s["P"], s["F"], s["color"])
        for i, b in enumerate(bodies):
            P = hulls[b["hull"]][0] @ quat_matrix(res["quat"][f - 1, i]).T + res["pos"][f - 1, i]
            add(P, hulls[b["hull"]][1], b.get("color", (205, 190, 165)))
        tris.sort(key=lambda t: t[0])
        im = Image.new("RGB", (W, H), (30, 33, 40))
        dr = ImageDraw.Draw(im)
        for z, q, c in tris:
            pts = [(W / 2 + p[0] * sc, H * 0.62 - p[1] * sc) for p in q]
            dr.polygon(pts, fill=tuple(int(max(0, min(255, v))) for v in c))
        dr.text((10, 8), "%s  frame %d  (t = %.2f s)" % (title, f, (f - 1) / FPS), fill=(255, 255, 255), font=font)
        dr.line([(10, H - 20), (10 + sc, H - 20)], fill=(255, 255, 255), width=3)
        dr.text((16 + sc, H - 30), "1 m", fill=(255, 255, 255), font=font)
        tiles.append(np.asarray(im))
    Image.fromarray(np.concatenate(tiles, axis=0)).save(path)


# ----------------------------------------------------------------------------- scenes

SPIN_RESIST_PER_ROLLING = 0.13 / 0.30        # calibration.json spinDrag: spinresist 0.13 loses about 30% of a 3 rad/s spin per second


def build_rockfall(rocks, bv, seed=7, n=40):
    rng = np.random.default_rng(seed)
    H, ang = 8.0, math.radians(35.0)
    L = H / math.tan(ang)
    slope = prism_solid([(-6, H), (0, H), (L, 0), (L, -2), (-6, -2)], -90, 90)
    flat = box_solid((L, -2, -90), (L + 200, 0, 90))
    statics = [{"name": "talus_gravel", "P": slope[0], "F": slope[1], "friction": bv["gravel"]["friction"],
                "bounce": bv["gravel"]["bounce"], "material": "gravel", "color": (150, 138, 122)},
               {"name": "flat_sand", "P": flat[0], "F": flat[1], "friction": bv["sand"]["friction"],
                "bounce": bv["sand"]["bounce"], "material": "sand", "color": (205, 180, 135)}]

    def ground_h(x, z):
        x = np.asarray(x, float)
        return np.where(x < 0, H, np.where(x < L, H - x * math.tan(ang), 0.0))

    cols, rows = 4, 10
    slots = [(1.2 + 3.0 * c + rng.uniform(-0.2, 0.2), -14.4 + 3.2 * r + rng.uniform(-0.2, 0.2)) for c in range(cols) for r in range(rows)]
    rng.shuffle(slots)
    names = list(rocks)
    bodies, hulls = [], {}
    for i in range(n):
        rk = rocks[names[int(rng.integers(len(names)))]]
        s = float(rng.uniform(0.3, 1.0))
        q = random_quat(rng)
        x, z = slots[i]
        hp = (rk["P"] - rk["com"]) * s
        low = (hp @ quat_matrix(q).T)[:, 1].min()
        y = float(ground_h(x, z)) + 6.0 + rng.uniform(0.0, 0.4) - low   # lowest point 6 m (+ up to 0.4 m) above the slope surface
        nm = "rock_%02d" % i
        hulls[nm] = hull_for(rk, s)
        b = body_dict(nm, nm, rk, s, np.array([x, y, z]), q, bv["rock"])
        b["color"] = (196, 182, 160)
        bodies.append(b)
    return {"bodies": bodies, "hulls": hulls, "statics": statics, "ground_h": ground_h, "L": L, "H": H}


def build_settle(rocks, bv, seed=11, n=200):
    rng = np.random.default_rng(seed)
    t = math.tan(math.radians(15.0))
    slope = prism_solid([(-4, 4 * t), (30, -30 * t), (30, -34), (-4, -34)], -8, 8)
    statics = [{"name": "sand_slope", "P": slope[0], "F": slope[1], "friction": bv["sand"]["friction"],
                "bounce": bv["sand"]["bounce"], "material": "sand", "color": (205, 180, 135)}]

    def ground_h(x, z):
        return -np.asarray(x, float) * t

    bodies, hulls = [], {}
    for i in range(n):
        rk = rocks[SMALL_STONES[int(rng.integers(len(SMALL_STONES)))]]
        s = float(rng.uniform(0.05, 0.2))
        q = random_quat(rng)
        c, r = i % 20, i // 20
        x, z = 0.3 + 0.5 * c + rng.uniform(-0.05, 0.05), -2.25 + 0.5 * r + rng.uniform(-0.05, 0.05)
        hp = (rk["P"] - rk["com"]) * s
        low = (hp @ quat_matrix(q).T)[:, 1].min()
        y = float(ground_h(x, z)) + 0.3 - low                      # lowest point 0.3 m above the slope surface
        nm = "stone_%03d" % i
        hulls[nm] = hull_for(rk, s)
        b = body_dict(nm, nm, rk, s, np.array([x, y, z]), q, bv["rock"])
        b["color"] = (196, 182, 160)
        bodies.append(b)
    return {"bodies": bodies, "hulls": hulls, "statics": statics, "ground_h": ground_h}


def rolling_snippet(h_expr, x_split, roll_before, roll_after):
    """POP wrangle: rolling resistance (materials.json rigid.rolling, a coefficient) as an angular damping on the body
    while it is within about a body radius of the ground: the spin loses r g / rad rad/s per second, the torque that a
    rolling-resistance coefficient r gives a rolling body of radius rad (0.7 x the hull's largest radius). The material changes at x_split."""
    return ("float h = %s;\n"
            "float rad = 0.7 * f@rollrad;\n"
            "float r = @P.x < %g ? %g : %g;\n"
            "float wm = length(v@w);\n"
            "if (@P.y - h < 1.45 * rad + 0.03 && wm > 1e-6) v@w *= max(wm - r * 9.80665 / rad / 24.0, 0.0) / wm;\n"
            % (h_expr, x_split, roll_before, roll_after))


def run_test(tag, scene, nframes, rolling_vex):
    sim = Sim(tag, scene["hulls"], scene["bodies"], scene["statics"], rolling_vex=rolling_vex)
    res = sim.run(nframes, every=24, tag=tag)
    return sim, res


def summarize(tag, sim, res, scene, rocks, speed_eps=0.05):
    ck = final_checks(res, scene["bodies"], scene["ground_h"], scene["hulls"])
    mins = [c["minHeightAboveGroundM"] for c in ck]
    s = {"test": tag, "bodies": len(ck), "frames": int(res["pos"].shape[0]), "simSeconds": sim.simSeconds,
         "lowestHullPointRelativeToGroundM": round(min(mins), 4),
         "sinkCheck": {"limitM": -0.01, "pass": bool(min(mins) >= -0.01), "worstRock": ck[int(np.argmin(mins))]["name"],
                       "countBelowLimit": int(sum(m < -0.01 for m in mins))},
         "asleepAtEnd": int(sum(c["asleep"] for c in ck)), "asleepFractionAtEnd": round(sum(c["asleep"] for c in ck) / len(ck), 4),
         "speedAtEndMaxMs": round(max(c["speedMs"] for c in ck), 4), "solver": sim.params}
    sl = res["sleeping"]
    allsleep = np.where(sl.all(axis=1))[0]
    s["allAsleepFromFrame"] = int(allsleep[0]) + 1 if len(allsleep) else None
    sp = np.linalg.norm(res["vel"], axis=2)
    for f in (60, 120):
        if f <= res["pos"].shape[0]:
            s["movingFractionFrame%d" % f] = round(float((sp[f - 1] > speed_eps).mean()), 4)
            s["notAsleepFractionFrame%d" % f] = round(float((~sl[f - 1]).mean()), 4)
    s["movingThresholdMs"] = speed_eps
    s["rockMass"] = {k: v["mass"] for k, v in rocks.items()}
    return s, ck


def write_presets(path, cal, bv):
    mats = list(RIGID)
    pairs = {}
    for a in mats:
        for b in mats:
            if a <= b:
                p = pair(a, b)
                pairs["%s|%s" % (a, b)] = {"friction": round(p["friction"], 4), "restitution": round(p["restitution"], 4),
                                           "rolling": round(p["rolling"], 4)}
    d = {"about": "Rigid body presets for rocks and debris (rigid.py). Pair rules: friction sqrt(f1 f2), restitution max(e1, e2), "
                  "rolling max, from materials.json rigid. 'pairs' is keyed 'a|b' with a <= b alphabetically; use it directly in the engine "
                  "(set the engine's combine modes to geometric mean for friction and maximum for restitution, or look the pair up). "
                  "'bullet' holds the per-body values the Houdini sim uses to reproduce the pair rules in Bullet (product rule for friction, "
                  "a measured table for restitution).",
         "version": "v001", "materialsVersion": MATERIALS.get("version"), "materials": {m: RIGID[m] for m in mats}, "pairs": pairs,
         "rock": {"densityKgM3": ROCK_DENSITY, "massRule": "published mass (collision proxy meta massKg) x scale^3", "collisionShape": "convex hull proxy (physics/collision)"},
         "damping": {"rollingAsAngularDamping": "materials rigid.rolling is the fraction of angular velocity lost per second at 3 rad/s: "
                     "angular drag coefficient (Houdini popdragspin spinresist) = rolling x %.3f; sim angular velocity decays w' = -k w^2 with k = spinresist x 1.0 "
                     "(measured, calibration.json spinDrag). Angular damping for a game engine: use rolling directly as 1/s on the ground contact." % SPIN_RESIST_PER_ROLLING,
                     "spinresistSandRolling030": round(0.30 * SPIN_RESIST_PER_ROLLING, 4), "linearDamping": 0.0},
         "sleep": {"linearThresholdMs": LIN_SLEEP, "angularThresholdRads": ANG_SLEEP, "timeBelowThresholdS": SLEEP_TIME},
         "solver": {"engine": "Bullet (Houdini RBD Bullet Solver SOP)", "fps": FPS, "substeps": SUBSTEPS, "constraintIterations": 10,
                    "collisionMarginM": MARGIN, "shape": "convex hull"},
         "bullet": {"bodyValues": bv, "restitutionTable": cal["restitution"],
                    "frictionCheck": cal["frictionTest"]},
         "tests": {"rockfall": "rockfall.usd, rest_rockfall.json", "settle": "settle.usd, rest_settle.json"}}
    with open(path, "w") as f:
        json.dump(d, f, indent=1)


def run_all(which):
    os.makedirs(OUT, exist_ok=True)
    cal = calibration() or calibrate()
    rocks = load_rocks()
    bv = bullet_values(["gravel", "sand"], cal)
    summary = {}
    t0 = time.time()
    if which in ("test", "rockfall"):
        sc = build_rockfall(rocks, bv)
        rs = rolling_snippet("(@P.x < 0.0) ? %g : ((@P.x < %g) ? %g - @P.x * %g : 0.0)" % (sc["H"], sc["L"], sc["H"], math.tan(math.radians(35))),
                             sc["L"], RIGID["gravel"]["rolling"], RIGID["sand"]["rolling"])
        sim, res = run_test("rockfall", sc, 240, rs)
        s, ck = summarize("rockfall", sim, res, sc, rocks)
        s["setup"] = {"rocks": 40, "scaleRange": [0.3, 1.0], "dropHeightAboveSlopeM": "6 to 6.4", "slopeDeg": 35,
                      "slopeMaterial": "gravel", "flatMaterial": "sand", "rollingDamping": "gravel 0.06 on the talus, sand 0.30 on the flat, as angular damping per second near the ground"}
        summary["rockfall"] = s
        write_rest(os.path.join(OUT, "rest_rockfall.json"), "rockfall", res, sc["bodies"], {"summary": s, "perBody": ck}, {"rockMass": s["rockMass"]})
        write_usd(os.path.join(OUT, "rockfall.usd"), "rockfall", res, sc["bodies"], sc["statics"])
        render_frames(os.path.join(OUT, "preview.png"), res, sc["bodies"], sc["hulls"], sc["statics"], [1, 60, 240],
                      view={"yaw": -28, "pitch": 18, "centre": [14, 3.5, 0], "scale": 26}, size=(1000, 430), title="rockfall")
        print(json.dumps(s, indent=1), flush=True)
    if which in ("test", "settle"):
        sc = build_settle(rocks, bv)
        rs = rolling_snippet("-@P.x * %g" % math.tan(math.radians(15)), 1e9, RIGID["sand"]["rolling"], RIGID["sand"]["rolling"])
        sim, res = run_test("settle", sc, 240, rs)
        s, ck = summarize("settle", sim, res, sc, rocks)
        s["setup"] = {"stones": 200, "scaleRange": [0.05, 0.2], "models": SMALL_STONES, "dropHeightM": 0.3, "slopeDeg": 15, "material": "sand",
                      "note": "shale-01 has no published model or collision proxy, so cap-01 is the second stone"}
        summary["settle"] = s
        write_rest(os.path.join(OUT, "rest_settle.json"), "settle", res, sc["bodies"], {"summary": s, "perBody": ck}, {"rockMass": s["rockMass"]})
        write_usd(os.path.join(OUT, "settle.usd"), "settle", res, sc["bodies"], sc["statics"])
        print(json.dumps(s, indent=1), flush=True)
    if which == "test":
        write_presets(os.path.join(OUT, "presets.json"), cal, bv)
        with open(os.path.join(SHARED, "physics", "rigid", "current.json"), "w") as f:
            json.dump({"version": "v001", "path": "v001"}, f)
    with open(os.path.join(OUT, "summary_%s.json" % which), "w") as f:
        json.dump(summary, f, indent=1)
    print("total %.1fs" % (time.time() - t0))


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "test"
    if what == "calib":
        print(json.dumps(calibrate(), indent=1))
    else:
        run_all(what)


if __name__ == "__main__":
    main()
