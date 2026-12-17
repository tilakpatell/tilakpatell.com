"""MPM hero footprints: a person's right boot pressed into a bed of sand or mud with
Houdini 22's SOP MPM nodes (mpmsource, mpmcontainer, mpmcollider, mpmsolver, mpmsurface),
then compared with the closed-form stamp (stamps_core / bake).

Run with hython, in the background (it can take an hour at 3 mm):
  hython mpm_hero.py --material sand --sep 0.006 --out <dir>
  hython mpm_hero.py --material mud  --sep 0.003
Outputs (default <TAT_SHARED>/physics/mpm/v001/<material>/): surface.bgeo.sc, surface.usd,
surface.$F4.bgeo.sc every 4th frame, heights.npy, compare.json, compare.png, run.json.

Frame: metres, Y up, bed top at y = 0, foot facing +Z. The boot is the RIGHT foot of the stamp
body frame (stamp +X = the body's right = world -X when facing +Z, as in bake.py), so the
outline is mirrored in X and the stamp it is compared with is baked with bake.apply_stamps.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bake  # noqa: E402
import stamps_core as sc  # noqa: E402

SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
PHYS = os.path.join(SHARED, "physics")
FPS = 24
BED_X, BED_Z = 0.6, 0.4
FOOT_H = 0.08
PX = 0.002                                           # heights / compare grid
PRESET = {"sand": "sand", "mud": "mud"}              # sidefx::recipe::sop/mpmsource::material_<name>
FLOOR_T = 0.02
WALL = 0.01                                          # container margin round the bed (walls hold the bed edge)


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ---------------------------------------------------------------- foot
def foot_outline(n=240):
    """Contour of the boot (the stamp's own sdf, mirrored for the right foot), star-shaped about
    the origin, as (n, 2) array of world (x, z) in metres."""
    r = np.arange(0.0, 0.30, 0.0005)
    pts = []
    for a in np.linspace(0, 2 * math.pi, n, endpoint=False):
        x, z = r * math.cos(a), r * math.sin(a)
        s = sc.shape_boot(x, z)[0]
        inside = s < 0
        cross = np.nonzero(inside[:-1] & ~inside[1:])[0]
        assert inside[0] and len(cross) == 1 and not inside[cross[0] + 1:].any(), "outline not star-shaped"
        i = cross[0]
        t = s[i] / (s[i] - s[i + 1])
        rr = r[i] + t * (r[i + 1] - r[i])
        pts.append((-rr * math.cos(a), rr * math.sin(a)))     # x mirrored: a right foot facing +Z
    return np.array(pts)


def foot_geometry(path, outline, height=FOOT_H):
    """Closed triangulated prism, sole at y = 0, top at y = height; saved to `path`."""
    import hou
    g = hou.Geometry()
    n = len(outline)
    bot = [g.createPoint() for _ in range(n)]
    top = [g.createPoint() for _ in range(n)]
    cb, ct = g.createPoint(), g.createPoint()
    for i, (x, z) in enumerate(outline):
        bot[i].setPosition((x, 0.0, z))
        top[i].setPosition((x, height, z))
    cb.setPosition((0, 0, 0))
    ct.setPosition((0, height, 0))

    def poly(pts, want):
        p = [np.array(q.position()) for q in pts]
        nrm = np.cross(p[1] - p[0], p[2] - p[0])
        order = pts if np.dot(nrm, want) > 0 else pts[::-1]
        pr = g.createPolygon()
        for q in order:
            pr.addVertex(q)

    for i in range(n):
        j = (i + 1) % n
        poly([cb, bot[i], bot[j]], (0, -1, 0))
        poly([ct, top[i], top[j]], (0, 1, 0))
        mid = (np.array(bot[i].position()) + np.array(bot[j].position())) / 2.0
        out = (mid[0], 0.0, mid[2])
        poly([bot[i], bot[j], top[j]], out)
        poly([bot[i], top[j], top[i]], out)
    g.saveToFile(path)


def foot_poses(outline, z_press, z_toe, nf=FPS):
    """Per frame (theta_deg about +X, pivot P (local), world pivot W). Heel-first contact, flat,
    pressed to z_press by frame 10, hold to 14, roll about the ball (heel up 25 deg) to 19 with the
    toe at z_toe, lift 0.1 m up and 0.1 m forward by 24."""
    s = lambda u: u * u * (3 - 2 * u)                                      # noqa: E731
    zi = outline[:, 1].argmin()
    H = np.array([outline[zi, 0], 0.0, outline[:, 1].min() + 0.004])      # rear of the heel
    B = np.array([0.0, 0.0, 0.06])                                         # ball of the foot
    Tz = outline[:, 1].max() - 0.01
    th_max = 25.0
    b19 = -z_toe + (Tz - B[2]) * math.sin(math.radians(th_max))
    poses = {}
    for f in range(1, nf + 1):
        if f <= 4:
            th, P, W = -18.0, H, np.array([H[0], [0.06, 0.04, 0.02, 0.003][f - 1], H[2]])
        elif f <= 10:
            u = s((f - 4) / 6.0)
            th = -18.0 * (1 - u)
            P, W = H, np.array([H[0], 0.003 + (-z_press - 0.003) * u, H[2]])
        elif f <= 14:
            th, P, W = 0.0, B, np.array([B[0], -z_press, B[2]])
        elif f <= 19:
            u = s((f - 14) / 5.0)
            th, P = th_max * u, B
            W = np.array([B[0], -z_press + (b19 + z_press) * u, B[2]])
        else:
            u = s((f - 19) / 5.0)
            th, P = th_max, B
            W = np.array([B[0], b19 + 0.1 * u, B[2] + 0.1 * u])
        poses[f] = (th, P, W)
    return poses


def rot_x(th_deg, p):
    t = math.radians(th_deg)
    return np.array([p[0], p[1] * math.cos(t) - p[2] * math.sin(t), p[1] * math.sin(t) + p[2] * math.cos(t)])


def lowest_point(outline, pose):
    th, P, W = pose
    best = 1e9
    for x, z in outline[::6]:
        best = min(best, (rot_x(th, np.array([x, 0.0, z]) - P) + W)[1])
    return best


# ---------------------------------------------------------------- network
def set_parms(node, d, applied):
    for k, v in d.items():
        node.parm(k).set(v)
        applied.append("%s.%s = %s" % (node.name(), k, v))


def build(material, sep, mats, foot_path, poses, applied):
    import hou
    m = mats["materials"][material]
    thick = {"sand": 0.12, "mud": m.get("layerDepthM", 0.10)}[material]
    geo = hou.node("/obj").createNode("geo", "mpm_" + material)
    cont = geo.createNode("mpmcontainer", "container")
    top_y, bot_y = 0.35, -(thick + FLOOR_T)
    set_parms(cont, {
        "particlesep": sep,
        "sizex": BED_X + 2 * WALL, "sizey": top_y - bot_y, "sizez": BED_Z + 2 * WALL,
        "centerx": 0.0, "centery": (top_y + bot_y) / 2, "centerz": 0.0,
        "xpos": "closed", "xneg": "closed", "zpos": "closed", "zneg": "closed",
        "yneg": "closed", "ypos": "opened", "friction": 1.0}, applied)

    bed = geo.createNode("box", "bed")
    bed.parm("type").set(1)                                   # polygon mesh
    for k, v in (("sizex", BED_X), ("sizey", thick), ("sizez", BED_Z), ("ty", -thick / 2)):
        bed.parm(k).set(v)
    src = geo.createNode("mpmsource", "source")
    src.setInput(0, bed)
    src.setInput(1, cont)
    hou.data.applyNodePresetRecipe("sidefx::recipe::sop/mpmsource::material_" + PRESET[material], src)
    applied.append("source: preset material_%s, then:" % PRESET[material])
    mp = m["mpm"]
    e_scaled = mp["E"] * 0.1                                  # MPM stability: E x 0.1
    eexp = int(math.floor(math.log10(e_scaled)))
    set_parms(src, {
        "materialtype": "sandy",                              # friction angle and cohesion act only on 'sandy'
        "density": float(m["density"]),
        "sandfrictionangle": float(mp["frictionDeg"]),
        "sandcohesion": float(mp["cohesion"]),
        "e": e_scaled / 10 ** eexp, "eexp": eexp,             # stiffness = e x 10^eexp = E * 0.1
        "nu": float(mp["nu"]),
        "particlesepoverride": 1, "particlesep": sep, "jitterscale": 0.3}, applied)

    floor = geo.createNode("box", "floor_geo")
    floor.parm("type").set(1)
    for k, v in (("sizex", BED_X + 0.1), ("sizey", FLOOR_T), ("sizez", BED_Z + 0.1), ("ty", -thick - FLOOR_T / 2)):
        floor.parm(k).set(v)
    col_floor = geo.createNode("mpmcollider", "collider_floor")
    col_floor.setInput(0, floor)
    col_floor.setInput(1, cont)
    set_parms(col_floor, {"type": 0, "segmentation": "none", "friction": 1.0}, applied)

    foot = geo.createNode("file", "boot")
    foot.parm("file").set(foot_path.replace("\\", "/"))
    xf = geo.createNode("xform", "boot_move")
    xf.setInput(0, foot)
    for f, (th, P, W) in poses.items():
        T = W - P
        for name, val in (("rx", th), ("px", P[0]), ("py", P[1]), ("pz", P[2]),
                          ("tx", T[0]), ("ty", T[1]), ("tz", T[2])):
            kf = hou.Keyframe()
            kf.setFrame(f)
            kf.setValue(float(val))
            kf.setExpression("linear()", hou.exprLanguage.Hscript)
            xf.parm(name).setKeyframe(kf)
    col_foot = geo.createNode("mpmcollider", "collider_boot")
    col_foot.setInput(0, xf)
    col_foot.setInput(1, cont)
    set_parms(col_foot, {"type": 2, "segmentation": "none", "friction": float(m["rigid"]["friction"])}, applied)

    cols = geo.createNode("merge", "colliders")
    cols.setInput(0, col_floor)
    cols.setInput(1, col_foot)
    solver = geo.createNode("mpmsolver", "solver")
    solver.setInput(0, src)
    solver.setInput(1, cols)
    solver.setInput(2, cont)
    set_parms(solver, {"groundactive": 0}, applied)           # the floor is the collider box
    surf = geo.createNode("mpmsurface", "surface")
    surf.setInput(0, solver)
    set_parms(surf, {"outputtype": "polygonmesh", "converttopolysoup": 0,
                     "enablesmooth": 1, "iterations": 6}, applied)      # smooth the particle-scale bumps
    return geo, solver, surf, xf, thick


# ---------------------------------------------------------------- heights
def surface_triangles(geo):
    P = np.array(geo.pointFloatAttribValues("P")).reshape(-1, 3)
    tris = []
    for pr in geo.prims():
        v = [x.point().number() for x in pr.vertices()]
        for k in range(1, len(v) - 1):
            tris.append((v[0], v[k], v[k + 1]))
    return P, np.array(tris, dtype=np.int64)


def raster_top(P, tris, x0, z0, nx, nz, px):
    """Highest surface point above each cell centre: grid[iz, ix], NaN where bare. The mpmsurface
    polygons are not consistently wound (about half face down), so facing is ignored: the top of
    the bed is simply the highest triangle over the cell."""
    h = np.full((nz, nx), -np.inf)
    A, B, C = P[tris[:, 0]], P[tris[:, 1]], P[tris[:, 2]]
    nrm = np.cross(B - A, C - A)
    ok_tri = np.abs(nrm[:, 1]) > 1e-12                   # skip vertical walls
    for a, b, c in zip(A[ok_tri], B[ok_tri], C[ok_tri]):
        xs = (a[0], b[0], c[0])
        zs = (a[2], b[2], c[2])
        i0 = max(int(math.floor((min(xs) - x0) / px)), 0)
        i1 = min(int(math.ceil((max(xs) - x0) / px)), nx - 1)
        j0 = max(int(math.floor((min(zs) - z0) / px)), 0)
        j1 = min(int(math.ceil((max(zs) - z0) / px)), nz - 1)
        if i1 < i0 or j1 < j0:
            continue
        X, Z = np.meshgrid(x0 + px * np.arange(i0, i1 + 1), z0 + px * np.arange(j0, j1 + 1))
        d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(d) < 1e-14:
            continue
        w1 = ((b[2] - c[2]) * (X - c[0]) + (c[0] - b[0]) * (Z - c[2])) / d
        w2 = ((c[2] - a[2]) * (X - c[0]) + (a[0] - c[0]) * (Z - c[2])) / d
        w3 = 1 - w1 - w2
        ok = (w1 >= -1e-9) & (w2 >= -1e-9) & (w3 >= -1e-9)
        y = w1 * a[1] + w2 * b[1] + w3 * c[1]
        sub = h[j0:j1 + 1, i0:i1 + 1]
        np.maximum(sub, np.where(ok, y, -np.inf), out=sub)
    h[~np.isfinite(h)] = np.nan
    return h


def grid_cells():
    nx, nz = int(round(BED_X / PX)), int(round(BED_Z / PX))
    return -BED_X / 2 + PX / 2, -BED_Z / 2 + PX / 2, nx, nz


def stats(d, px=PX):
    d = np.nan_to_num(d)
    return {"maxDepthM": float(max(-d.min(), 0.0)), "rimPeakM": float(max(d.max(), 0.0)),
            "printVolM3": float(-d[d < 0].sum() * px * px), "rimVolM3": float(d[d > 0].sum() * px * px)}


def compare(material, h_mpm, out):
    from PIL import Image, ImageDraw, ImageFont
    x0, z0, nx, nz = grid_cells()
    stamp = bake.apply_stamps(np.zeros((nz, nx)), (x0, z0), PX,
                              [{"p": [0, 0, 0], "headingRad": 0.0, "load": "person", "material": material,
                                "side": "R"}], os.path.join(PHYS, "stamps", "v001"))["height"]
    meta = json.load(open(os.path.join(PHYS, "stamps", "v001", "person", material, "meta.json")))
    hx = int(meta["sizePx"][0] * meta["pixelM"] / 2 / PX)
    hz = int(meta["sizePx"][1] * meta["pixelM"] / 2 / PX)
    ci, cj = nx // 2, nz // 2
    m = int(0.02 / PX)                                      # stay 2 cm off the container walls
    sl = (slice(max(cj - hz, m), min(cj + hz, nz - m)), slice(max(ci - hx, m), min(ci + hx, nx - m)))
    a, b = stats(h_mpm[sl]), stats(stamp[sl])
    ratio = {k: (a[k] / b[k] if b[k] else None) for k in a}
    cmp = {"material": material, "cropM": [(sl[1].stop - sl[1].start) * PX, (sl[0].stop - sl[0].start) * PX],
           "mpm": a, "stamp": b, "ratioMpmOverStamp": ratio}
    json.dump(cmp, open(os.path.join(out, "compare.json"), "w"), indent=1)
    font = ImageFont.load_default(size=14)
    tiles = []
    for name, hh in (("MPM", h_mpm[sl]), ("stamp", stamp[sl])):
        s = sc.hillshade(np.nan_to_num(hh), PX, 2.0)
        im = Image.fromarray((np.stack([s * 0.93, s * 0.86, s * 0.7], -1) * 255).astype(np.uint8))
        im = im.resize((im.width * 2, im.height * 2), Image.BILINEAR)
        ImageDraw.Draw(im).text((6, 4), "%s %s  depth %.1f cm  rim %.1f cm" % (
            name, material, (a if name == "MPM" else b)["maxDepthM"] * 100,
            (a if name == "MPM" else b)["rimPeakM"] * 100), fill=(255, 255, 255), font=font)
        tiles.append(np.asarray(im))
    Image.fromarray(np.concatenate(tiles, axis=1)).save(os.path.join(out, "compare.png"))
    return cmp


# ---------------------------------------------------------------- run
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--material", required=True, choices=["sand", "mud"])
    ap.add_argument("--sep", type=float, required=True, help="particle separation in metres")
    ap.add_argument("--frames", type=int, default=FPS)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    import hou
    out = a.out or os.path.join(PHYS, "mpm", "v001", a.material)
    os.makedirs(out, exist_ok=True)
    mats = json.load(open(os.path.join(PHYS, "materials.json")))
    sink = json.load(open(os.path.join(PHYS, "sinkage.json")))["table"]["person"][a.material]
    z = sink["z"]
    outline = foot_outline()
    thick = {"sand": 0.12, "mud": mats["materials"]["mud"].get("layerDepthM", 0.10)}[a.material]
    cap = thick - 0.003                                     # never push the sole into the floor
    z_press, z_toe = min(z, cap), min(1.1 * z, cap)
    poses = foot_poses(outline, z_press, z_toe, a.frames)
    foot_path = os.path.join(out, "boot.bgeo.sc")
    foot_geometry(foot_path, outline)
    applied = []
    hou.setFrame(1)
    geo, solver, surf, xf, thick = build(a.material, a.sep, mats, foot_path, poses, applied)
    log("material", a.material, "sep", a.sep, "z", z, "press", z_press, "toe", z_toe, "thick", thick)
    for line in applied:
        log("  set", line)
    low = {f: round(lowest_point(outline, poses[f]), 4) for f in poses}
    log("boot sole lowest y per frame", low)

    x0, z0, nx, nz = grid_cells()
    want = sorted({1, a.frames} | set(range(4, a.frames + 1, 4)))
    heights = {}
    times, counts = [], []
    t_all = time.time()
    for f in range(1, a.frames + 1):
        hou.setFrame(f)
        t0 = time.time()
        sg = solver.geometry()
        n = len(sg.points())
        dt = time.time() - t0
        times.append(dt)
        counts.append(n)
        log("frame %d: %.1f s, %d particles" % (f, dt, n))
        if f in want:
            t1 = time.time()
            sf = surf.geometry()
            sf.saveToFile(os.path.join(out, "surface.%04d.bgeo.sc" % f))
            P, tris = surface_triangles(sf)
            heights[f] = raster_top(P, tris, x0, z0, nx, nz, PX)
            log("  surface frame %d: %d tris, %.1f s" % (f, len(tris), time.time() - t1))
            if f == a.frames:
                sf.saveToFile(os.path.join(out, "surface.bgeo.sc"))
                try:
                    sf.saveToFile(os.path.join(out, "surface.usd"))
                except Exception as e:                      # noqa: BLE001
                    log("surface.usd failed:", e)
    total = time.time() - t_all
    base, fin = heights[1], heights[a.frames]
    cover = float(np.isfinite(fin).mean())
    d = np.nan_to_num(fin - base)
    # the whole loose bed settles a little under gravity: take the far-field median out, so the
    # print is measured against the bed beside it (the offset is reported)
    X, Z = np.meshgrid(x0 + PX * np.arange(nx), z0 + PX * np.arange(nz))
    far = np.hypot(X, Z) > 0.17
    far &= (np.abs(X) < BED_X / 2 - 0.03) & (np.abs(Z) < BED_Z / 2 - 0.03)
    settle = float(np.median(d[far]))
    d = d - settle
    np.save(os.path.join(out, "heights.npy"), d.astype(np.float32))
    cmp = compare(a.material, d, out)
    run = {"material": a.material, "sepM": a.sep, "frames": a.frames, "totalSimSeconds": total,
           "secondsPerFrame": times, "particles": counts[-1], "coverage": cover,
           "eScale": "E x 0.1 (stability): stiffness set = mpm.E * 0.1", "parmsSet": applied,
           "zPress": z_press, "zToe": z_toe, "sinkageZ": z, "farFieldSettleM": settle, "heightsGridM": PX,
           "gridOrigin": [x0, z0], "gridShape": [nz, nx]}
    json.dump(run, open(os.path.join(out, "run.json"), "w"), indent=1)
    log("done: %.1f s total, %d particles, coverage %.3f" % (total, counts[-1], cover))
    log("compare", json.dumps(cmp["ratioMpmOverStamp"]), "mpm", cmp["mpm"], "stamp", cmp["stamp"])


if __name__ == "__main__":
    main()
