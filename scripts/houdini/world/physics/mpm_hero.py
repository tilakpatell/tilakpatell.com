"""MPM hero footprints: a person's right boot pressed into a bed of sand or mud with
Houdini 22's SOP MPM nodes (mpmsource, mpmcontainer, mpmcollider, mpmsolver, mpmsurface),
then compared with the closed-form stamp (stamps_core / bake).

Run with hython, in the background:
  hython mpm_hero.py --material sand --sep 0.003
  hython mpm_hero.py --material mud  --sep 0.003 [--mud-mode native|sandy]
Outputs (default <TAT_SHARED>/physics/mpm/v001/<material>/): surface.bgeo.sc and surface.usd (the
final frame), surface.$F4.bgeo.sc every 4th frame, heights.npy (final, against the settled bed),
heights_pressed.npy (deepest pressed frame), compare.json, compare.png, run.json, boot.bgeo.sc.

Timeline (24 fps): frames 1-24 the bed settles under gravity with the boot hovering 6 cm above it
(no contact); the step runs frames 25-48 (step frame 1 = sim frame 25). Heights are measured
against the settled bed (frame 24).

Frame: metres, Y up, bed top at y = 0, foot facing +Z. The boot is the RIGHT foot of the stamp body
frame (stamp +X = the body's right = world -X when facing +Z, as in bake.py); its sole plan is the
contour of the stamp's contact channel, mirrored in X.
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
STAMPS = os.path.join(PHYS, "stamps", "v001")
FPS = 24
SETTLE = 24                                          # frames of gravity-only settling before the step
STEP = 24                                            # frames of the step itself
BED_X, BED_Z = 0.6, 0.4
FOOT_H = 0.08
PX = 0.002                                           # heights / compare grid
WALL = 0.01                                          # container margin round the bed (walls hold the bed edge)


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ---------------------------------------------------------------- foot outline from the stamp
def marching_squares(mask, x0, z0, px):
    """Closed contour(s) of a boolean mask at the half level (linear on the 0/1 samples), as a list
    of (n,2) arrays of (x, z) metres; mask[iz, ix] is sampled at (x0 + ix*px, z0 + iz*px)."""
    m = np.pad(mask.astype(np.float64), 1)
    nz, nx = m.shape
    ox, oz = x0 - px, z0 - px
    segs = {}
    sad = lambda i, j: m[j:j + 2, i:i + 2].mean() >= 0.5                       # noqa: E731
    table = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 6: [(0, 2)], 7: [(3, 2)], 8: [(2, 3)],
             9: [(0, 2)], 11: [(1, 2)], 12: [(1, 3)], 13: [(0, 1)], 14: [(3, 0)]}
    for j in range(nz - 1):
        for i in range(nx - 1):
            v = (m[j, i], m[j, i + 1], m[j + 1, i + 1], m[j + 1, i])
            case = sum(1 << k for k in range(4) if v[k] >= 0.5)
            if case in (0, 15):
                continue
            if case == 5:
                pairs = [(0, 1), (2, 3)] if sad(i, j) else [(3, 0), (1, 2)]
            elif case == 10:
                pairs = [(3, 0), (1, 2)] if sad(i, j) else [(0, 1), (2, 3)]
            else:
                pairs = table[case]
            edge = {0: ("h", i, j), 1: ("v", i + 1, j), 2: ("h", i, j + 1), 3: ("v", i, j)}
            for a, b in pairs:
                ea, eb = edge[a], edge[b]
                segs.setdefault(ea, []).append(eb)
                segs.setdefault(eb, []).append(ea)

    def pos(e):
        k, i, j = e
        return (ox + (i + 0.5) * px, oz + j * px) if k == "h" else (ox + i * px, oz + (j + 0.5) * px)

    loops, seen = [], set()
    for start in list(segs):
        if start in seen:
            continue
        loop, prev, cur = [], None, start
        while cur not in seen:
            seen.add(cur)
            loop.append(pos(cur))
            nxt = [e for e in segs[cur] if e != prev and e not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
        if len(loop) > 8:
            loops.append(np.array(loop))
    return loops


def signed_area(p):
    x, z = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(z, -1) - np.roll(x, -1) * z))


def ear_clip(poly):
    """Triangulate a simple CCW polygon (n,2): list of index triples."""
    idx = list(range(len(poly)))
    tris = []

    def cross(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def inside(p, a, b, c):
        return cross(a, b, p) >= -1e-15 and cross(b, c, p) >= -1e-15 and cross(c, a, p) >= -1e-15

    guard = 0
    while len(idx) > 3 and guard < 100000:
        guard += 1
        n = len(idx)
        clipped = False
        for k in range(n):
            ia, ib, ic = idx[k - 1], idx[k], idx[(k + 1) % n]
            a, b, c = poly[ia], poly[ib], poly[ic]
            if cross(a, b, c) <= 1e-14:
                continue                                   # reflex or degenerate
            if any(inside(poly[j], a, b, c) for j in idx if j not in (ia, ib, ic)):
                continue
            tris.append((ia, ib, ic))
            del idx[k]
            clipped = True
            break
        if not clipped:                                    # degenerate sliver: drop a vertex
            del idx[0]
    if len(idx) == 3:
        tris.append(tuple(idx))
    return tris


def foot_plan(material):
    """Sole plan from the stamp's contact channel: (n,2) CCW world (x, z) with x mirrored for the
    right foot, vertex spacing about 2 mm. Also returns (plan in the stamp frame, meta, mask)."""
    d = os.path.join(STAMPS, "person", material)
    meta = json.load(open(os.path.join(d, "meta.json")))
    ch = np.load(os.path.join(d, "channels.npz"))["contact"]
    mask = ch >= 0.5
    loops = marching_squares(mask, meta["x0M"], meta["z0M"], meta["pixelM"])
    loop = max(loops, key=lambda p: abs(signed_area(p)))
    assert len(loops) == 1, "contact mask has %d contours" % len(loops)
    for _ in range(2):                                     # 3-point smoothing: take the pixel stair-steps off
        loop = (np.roll(loop, 1, axis=0) + 2 * loop + np.roll(loop, -1, axis=0)) / 4.0
    seg = np.hypot(*(np.roll(loop, -1, axis=0) - loop).T)
    assert seg.max() <= 0.004, "contour spacing %.4f m is coarser than 4 mm" % seg.max()
    stamp_plan = loop
    world = np.stack([-loop[:, 0], loop[:, 1]], axis=1)    # right foot facing +Z: stamp +X is world -X
    if signed_area(world) < 0:
        world = world[::-1]
    return world, stamp_plan, meta, mask


def point_in_poly(px_, pz_, poly):
    """Even-odd test of points (arrays) against a polygon (n,2)."""
    inside = np.zeros(px_.shape, bool)
    n = len(poly)
    for k in range(n):
        x1, z1 = poly[k]
        x2, z2 = poly[(k + 1) % n]
        if z1 == z2:
            continue
        cond = (z1 > pz_) != (z2 > pz_)
        xint = x1 + (pz_ - z1) * (x2 - x1) / (z2 - z1)
        inside ^= cond & (px_ < xint)
    return inside


def plan_iou(world, meta, mask):
    """IoU between the collider's plan (mirrored back to the stamp frame) and the stamp's contact mask."""
    stamp_poly = np.stack([-world[:, 0], world[:, 1]], axis=1)
    nz, nx = mask.shape
    X, Z = np.meshgrid(meta["x0M"] + meta["pixelM"] * np.arange(nx), meta["z0M"] + meta["pixelM"] * np.arange(nz))
    poly_mask = point_in_poly(X, Z, stamp_poly)
    inter = float((poly_mask & mask).sum())
    union = float((poly_mask | mask).sum())
    return inter / union


def foot_geometry(path, world, height=FOOT_H):
    """Closed triangulated prism over the plan (sole at y = 0, top at y = height), saved to `path`."""
    import hou
    n = len(world)
    tris = ear_clip(world)
    g = hou.Geometry()
    bot = [g.createPoint() for _ in range(n)]
    top = [g.createPoint() for _ in range(n)]
    for i, (x, z) in enumerate(world):
        bot[i].setPosition((x, 0.0, z))
        top[i].setPosition((x, height, z))

    def poly(pts, want):
        p = [np.array(q.position()) for q in pts]
        nrm = np.cross(p[1] - p[0], p[2] - p[0])
        order = pts if np.dot(nrm, want) > 0 else pts[::-1]
        pr = g.createPolygon()
        for q in order:
            pr.addVertex(q)

    for a, b, c in tris:
        poly([bot[a], bot[b], bot[c]], (0, -1, 0))
        poly([top[a], top[b], top[c]], (0, 1, 0))
    for i in range(n):                                    # CCW plan: the outward normal of an edge is (dz, -dx)
        j = (i + 1) % n
        dx, dz = world[j] - world[i]
        out = (dz, 0.0, -dx)
        poly([bot[i], bot[j], top[j]], out)
        poly([bot[i], top[j], top[i]], out)
    g.saveToFile(path)
    return len(tris)


# ---------------------------------------------------------------- foot motion
def foot_poses(world, z_press, z_toe, hover=0.06):
    """Poses for sim frames 1..SETTLE+STEP as (theta_deg about +X, pivot P, world pivot W).
    Frames 1-24: the boot hovers `hover` above the bed. Then (step frame = f - 24): 1-4 heel-first
    approach, 4-10 flat and pressed to z_press, hold to 14, heel lifts about the ball (25 deg) with the
    toe pressing to z_toe by 19, then the toe lifts straight up 0.1 m with only 0.02 m forward by 24."""
    s = lambda u: u * u * (3 - 2 * u)                                      # noqa: E731
    H = np.array([world[world[:, 1].argmin(), 0], 0.0, world[:, 1].min() + 0.004])   # rear of the heel
    B = np.array([0.0, 0.0, 0.06])                                         # ball of the foot
    Tz = world[:, 1].max() - 0.01
    th_max = 25.0
    b19 = -z_toe + (Tz - B[2]) * math.sin(math.radians(th_max))
    poses = {}
    for f in range(1, SETTLE + STEP + 1):
        k = f - SETTLE                                                     # step frame
        if k <= 1:
            th, P, W = -18.0, H, np.array([H[0], hover, H[2]])
        elif k <= 4:
            u = s((k - 1) / 3.0)
            th, P, W = -18.0, H, np.array([H[0], hover + (0.003 - hover) * u, H[2]])
        elif k <= 10:
            u = s((k - 4) / 6.0)
            th = -18.0 * (1 - u)
            P, W = H, np.array([H[0], 0.003 + (-z_press - 0.003) * u, H[2]])
        elif k <= 14:
            th, P, W = 0.0, B, np.array([B[0], -z_press, B[2]])
        elif k <= 19:
            u = s((k - 14) / 5.0)
            th, P = th_max * u, B
            W = np.array([B[0], -z_press + (b19 + z_press) * u, B[2]])
        else:
            u = s((k - 19) / 5.0)
            th, P = th_max, B
            W = np.array([B[0], b19 + 0.1 * u, B[2] + 0.02 * u])
        poses[f] = (th, P, W)
    return poses


def rot_x(th_deg, p):
    t = math.radians(th_deg)
    return np.array([p[0], p[1] * math.cos(t) - p[2] * math.sin(t), p[1] * math.sin(t) + p[2] * math.cos(t)])


def lowest_point(world, pose):
    th, P, W = pose
    best = 1e9
    for x, z in world[::6]:
        best = min(best, (rot_x(th, np.array([x, 0.0, z]) - P) + W)[1])
    return best


# ---------------------------------------------------------------- network
def set_parms(node, d, applied):
    for k, v in d.items():
        node.parm(k).set(v)
        applied.append("%s.%s = %s" % (node.name(), k, v))


def split_e(e):
    """Stiffness as (mantissa, exponent) for the 'e' x 10^'eexp' parms."""
    exp = int(math.floor(math.log10(e)))
    return e / 10 ** exp, exp


def build(material, sep, mats, foot_path, poses, applied, e_scale, mud_mode, args):
    import hou
    m = mats["materials"][material]
    thick = {"sand": 0.12, "mud": m.get("layerDepthM", 0.10)}[material]
    geo = hou.node("/obj").createNode("geo", "mpm_" + material)
    cont = geo.createNode("mpmcontainer", "container")
    top_y, bot_y = 0.35, -thick                         # the closed -Y wall of the container is the floor
    set_parms(cont, {
        "particlesep": sep,
        "sizex": BED_X + 2 * WALL, "sizey": top_y - bot_y, "sizez": BED_Z + 2 * WALL,
        "centerx": 0.0, "centery": (top_y + bot_y) / 2, "centerz": 0.0,
        "xpos": "closed", "xneg": "closed", "zpos": "closed", "zneg": "closed",
        "yneg": "closed", "ypos": "opened", "friction": 1.0}, applied)
    if getattr(args, "cont", None):
        set_parms(cont, args.cont, applied)

    bed = geo.createNode("box", "bed")
    bed.parm("type").set(1)                                   # polygon mesh
    for k, v in (("sizex", BED_X), ("sizey", thick), ("sizez", BED_Z), ("ty", -thick / 2)):
        bed.parm(k).set(v)
    src = geo.createNode("mpmsource", "source")
    src.setInput(0, bed)
    src.setInput(1, cont)
    mp = m["mpm"]
    native = material == "mud" and mud_mode == "native"
    hou.data.applyNodePresetRecipe("sidefx::recipe::sop/mpmsource::material_" + material, src)
    applied.append("source: preset material_%s" % material)
    base = {"particlesepoverride": 1, "particlesep": sep, "jitterscale": 0.0}
    base.update(getattr(args, "src", None) or {})
    if native:
        # Houdini's own mud: viscous material type with its own stiffness, viscosity, poisson; only density is set
        set_parms(src, dict(base, density=float(m["density"])), applied)
        applied.append("source (preset values kept): " + ", ".join(
            "%s = %s" % (k, src.parm(k).evalAsString() if k == "materialtype" else src.parm(k).eval())
            for k in ("materialtype", "e", "eexp", "nu", "k", "kexp", "gamma", "viscosity", "viscokappa",
                      "compressionhardening")))
    else:
        e_full = mp["E"] * e_scale
        mant, eexp = split_e(e_full)
        set_parms(src, dict(base, **{
            "materialtype": "sandy",                          # friction angle and cohesion act only on 'sandy'
            "density": float(m["density"]),
            "sandfrictionangle": float(mp["frictionDeg"]),
            "sandcohesion": float(mp["cohesion"]),
            "e": mant, "eexp": eexp,                          # stiffness = e x 10^eexp = E x e_scale
            "nu": float(mp["nu"])}), applied)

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

    solver = geo.createNode("mpmsolver", "solver")
    solver.setInput(0, src)
    solver.setInput(1, col_foot)
    solver.setInput(2, cont)
    sp = {"groundactive": 0}                                  # the floor is the collider box
    if args.cfl is not None:
        sp["cflcondition"] = args.cfl
    if args.substeps:
        sp["doglobalsubsteps"] = 1
        sp["globalsubsteps"] = args.substeps
    sp.update(getattr(args, "solv", None) or {})
    set_parms(solver, sp, applied)

    # surface: a VDB of the particles (radius x 1.5), smoothed, then polygons from the SDF: the
    # winding is then consistent (outward), unlike mpmsurface's own polygon output
    surf = geo.createNode("mpmsurface", "surface")
    surf.setInput(0, solver)
    set_parms(surf, {"outputtype": "surface", "surfacepscalemult": 1.5,
                     "enablesmooth": 1, "iterations": args.smooth}, applied)
    conv = geo.createNode("convertvdb", "surface_poly")
    conv.setInput(0, surf)
    set_parms(conv, {"conversion": "poly", "adaptivity": 0.0}, applied)
    rev = geo.createNode("reverse", "outward")              # convertvdb winds the SDF surface inward: flip it
    rev.setInput(0, conv)
    return geo, solver, rev, thick, xf


# ---------------------------------------------------------------- heights
def surface_triangles(geo):
    P = np.array(geo.pointFloatAttribValues("P")).reshape(-1, 3)
    tris = []
    for pr in geo.prims():
        v = [x.point().number() for x in pr.vertices()]
        for k in range(1, len(v) - 1):
            tris.append((v[0], v[k], v[k + 1]))
    return P, np.array(tris, dtype=np.int64)


def up_fraction(P, tris):
    """Share of the (non-vertical) triangles that face up among those above the bed's mid depth."""
    A, B, C = P[tris[:, 0]], P[tris[:, 1]], P[tris[:, 2]]
    n = np.cross(B - A, C - A)
    top = (A[:, 1] + B[:, 1] + C[:, 1]) / 3 > -0.03
    flat = np.abs(n[:, 1]) > 0.5 * np.linalg.norm(n, axis=1)
    sel = top & flat
    return float((n[sel, 1] > 0).mean()) if sel.any() else float("nan")


def raster_top(P, tris, x0, z0, nx, nz, px):
    """Highest surface point above each cell centre: grid[iz, ix], NaN where bare (facing ignored)."""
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


def crop_slices(material):
    x0, z0, nx, nz = grid_cells()
    meta = json.load(open(os.path.join(STAMPS, "person", material, "meta.json")))
    hx = int(meta["sizePx"][0] * meta["pixelM"] / 2 / PX)
    hz = int(meta["sizePx"][1] * meta["pixelM"] / 2 / PX)
    ci, cj = nx // 2, nz // 2
    m = int(0.02 / PX)                                      # stay 2 cm off the container walls
    return (slice(max(cj - hz, m), min(cj + hz, nz - m)), slice(max(ci - hx, m), min(ci + hx, nx - m)))


def stamp_heights(material):
    x0, z0, nx, nz = grid_cells()
    return bake.apply_stamps(np.zeros((nz, nx)), (x0, z0), PX,
                             [{"p": [0, 0, 0], "headingRad": 0.0, "load": "person", "material": material,
                               "side": "R"}], STAMPS)["height"]


def compare(material, d_final, d_pressed, out, extra):
    from PIL import Image, ImageDraw, ImageFont
    stamp = stamp_heights(material)
    sl = crop_slices(material)
    fin, prs, st = stats(d_final[sl]), stats(d_pressed[sl]), stats(stamp[sl])
    ratio = lambda a: {k: (a[k] / st[k] if st[k] else None) for k in a}               # noqa: E731
    cmp = {"material": material, "cropM": [(sl[1].stop - sl[1].start) * PX, (sl[0].stop - sl[0].start) * PX],
           "mpmFinal": fin, "mpmPressed": prs, "stamp": st,
           "ratioFinalOverStamp": ratio(fin), "ratioPressedOverStamp": ratio(prs),
           "rebound": {"maxDepthPressedM": prs["maxDepthM"], "maxDepthFinalM": fin["maxDepthM"],
                       "recoveredFraction": 1.0 - fin["maxDepthM"] / prs["maxDepthM"] if prs["maxDepthM"] else None}}
    cmp.update(extra)
    json.dump(cmp, open(os.path.join(out, "compare.json"), "w"), indent=1)
    font = ImageFont.load_default(size=14)
    tiles = []
    for name, hh, s_ in (("MPM final", d_final[sl], fin), ("MPM pressed", d_pressed[sl], prs), ("stamp", stamp[sl], st)):
        sh = sc.hillshade(np.nan_to_num(hh), PX, 2.0)
        im = Image.fromarray((np.stack([sh * 0.93, sh * 0.86, sh * 0.7], -1) * 255).astype(np.uint8))
        im = im.resize((im.width * 2, im.height * 2), Image.BILINEAR)
        ImageDraw.Draw(im).text((6, 4), "%s %s  depth %.1f cm  rim %.1f cm" % (
            name, material, s_["maxDepthM"] * 100, s_["rimPeakM"] * 100), fill=(255, 255, 255), font=font)
        tiles.append(np.asarray(im))
    Image.fromarray(np.concatenate(tiles, axis=1)).save(os.path.join(out, "compare.png"))
    return cmp


# ---------------------------------------------------------------- run
def main():
    global SETTLE
    ap = argparse.ArgumentParser()
    ap.add_argument("--material", required=True, choices=["sand", "mud"])
    ap.add_argument("--sep", type=float, required=True, help="particle separation in metres")
    ap.add_argument("--e-scale", type=float, default=1.0, help="stiffness factor on materials.json E (1 = full)")
    ap.add_argument("--mud-mode", default="native", choices=["native", "sandy"])
    ap.add_argument("--cfl", type=float, default=None)
    ap.add_argument("--substeps", type=int, default=0, help="global substeps per frame (0 = automatic)")
    for nm in ("src", "cont", "solv"):
        ap.add_argument("--" + nm, action="append", default=[], metavar="PARM=VALUE",
                        help="extra parm on the mpmsource / mpmcontainer / mpmsolver (repeatable)")
    ap.add_argument("--settle", type=int, default=SETTLE, help="settle frames before the step")
    ap.add_argument("--smooth", type=int, default=6, help="mpmsurface smoothing iterations")
    ap.add_argument("--frames", type=int, default=None)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    SETTLE = a.settle
    a.frames = a.frames or SETTLE + STEP
    def parse_kv(items):
        out_ = {}
        for it in items:
            k, v = it.split("=", 1)
            try:
                v = float(v) if ("." in v or "e" in v.lower()) else int(v)
            except ValueError:
                pass
            out_[k] = v
        return out_
    a.src, a.cont, a.solv = parse_kv(a.src), parse_kv(a.cont), parse_kv(a.solv)
    import hou
    out = a.out or os.path.join(PHYS, "mpm", "v001", a.material)
    os.makedirs(out, exist_ok=True)
    mats = json.load(open(os.path.join(PHYS, "materials.json")))
    sink = json.load(open(os.path.join(PHYS, "sinkage.json")))["table"]["person"][a.material]
    z = sink["z"]
    world, stamp_plan, smeta, smask = foot_plan(a.material)
    iou = plan_iou(world, smeta, smask)
    log("collider plan: %d vertices, max spacing %.4f m, IoU vs stamp contact mask %.4f" % (
        len(world), float(np.hypot(*(np.roll(world, -1, axis=0) - world).T).max()), iou))
    assert iou > 0.95, "collider plan does not match the stamp contact mask (IoU %.3f)" % iou
    thick = {"sand": 0.12, "mud": mats["materials"]["mud"].get("layerDepthM", 0.10)}[a.material]
    cap = thick - 0.003                                     # never push the sole into the floor
    z_press, z_toe = min(z, cap), min(1.1 * z, cap)
    poses = foot_poses(world, z_press, z_toe)
    foot_path = os.path.join(out, "boot.bgeo.sc")
    ntri = foot_geometry(foot_path, world)
    applied = []
    hou.setFrame(1)
    geo, solver, surfpoly, thick, xf = build(a.material, a.sep, mats, foot_path, poses, applied,
                                         a.e_scale, a.mud_mode, a)
    log("material", a.material, "mode", a.mud_mode if a.material == "mud" else "sandy", "sep", a.sep,
        "E scale", a.e_scale, "z", z, "press", z_press, "toe", z_toe, "thick", thick, "boot tris", ntri)
    for line in applied:
        log("  set", line)
    low = {f: round(float(lowest_point(world, poses[f])), 4) for f in poses}
    log("boot sole lowest y per frame", low)

    x0, z0, nx, nz = grid_cells()
    last = a.frames
    pressed_f = SETTLE + 14                                 # end of the hold, flat and pressed
    toe_f = SETTLE + 19                                     # heel up, toe pressing
    save_f = sorted({1, SETTLE, pressed_f, toe_f, last} | set(range(4, last + 1, 4)))
    raster_f = {SETTLE, pressed_f, toe_f, last}
    heights, times, counts, health = {}, [], [], {}
    settled_top = 0.0
    t_all = time.time()
    for f in range(1, last + 1):
        hou.setFrame(f)
        t0 = time.time()
        sg = solver.geometry()
        n = len(sg.points())
        dt = time.time() - t0
        times.append(dt)
        counts.append(n)
        if f in (1, SETTLE, pressed_f, toe_f, last) or f % 6 == 0:
            P = np.array(sg.pointFloatAttribValues("P")).reshape(-1, 3)
            v = np.array(sg.pointFloatAttribValues("v")).reshape(-1, 3)
            sp = np.linalg.norm(v, axis=1)
            health[f] = {"finite": bool(np.isfinite(P).all() and np.isfinite(v).all()),
                         "maxSpeed": float(np.nanmax(sp)), "yMin": float(P[:, 1].min()), "yMax": float(P[:, 1].max())}
        log("frame %d: %.1f s, %d particles %s" % (f, dt, n, health.get(f, "")))
        if f in save_f:
            t1 = time.time()
            sf = surfpoly.geometry()
            sf.saveToFile(os.path.join(out, "surface.%04d.bgeo.sc" % f))
            if f in raster_f or f == SETTLE:
                P, tris = surface_triangles(sf)
                heights[f] = raster_top(P, tris, x0, z0, nx, nz, PX)
                health.setdefault("surfaceUpFraction", {})[f] = up_fraction(P, tris)
                log("  surface frame %d: %d tris, up-facing share of the top %.3f, %.1f s" % (
                    f, len(tris), health["surfaceUpFraction"][f], time.time() - t1))
            if f == SETTLE:
                # the loose bed has settled under gravity: press the boot to the sinkage depth below the
                # SETTLED surface (re-key the step poses by that level)
                settled_top = float(np.nanmedian(heights[SETTLE][crop_slices(a.material)]))
                for ff in range(SETTLE + 1, last + 1):
                    th_, P_, W_ = poses[ff]
                    kf = hou.Keyframe()
                    kf.setFrame(ff)
                    kf.setValue(float(W_[1] + settled_top - P_[1]))
                    kf.setExpression("linear()", hou.exprLanguage.Hscript)
                    xf.parm("ty").setKeyframe(kf)
                log("  settled bed top %.4f m: step poses shifted by that" % settled_top)
            if f == last:
                sf.saveToFile(os.path.join(out, "surface.bgeo.sc"))
                try:
                    sf.saveToFile(os.path.join(out, "surface.usd"))
                except Exception as e:                      # noqa: BLE001
                    log("surface.usd failed:", e)
    total = time.time() - t_all
    base = heights[SETTLE]
    cover = float(np.isfinite(heights[last]).mean())
    X, Z = np.meshgrid(x0 + PX * np.arange(nx), z0 + PX * np.arange(nz))
    far = (np.hypot(X, Z) > 0.17) & (np.abs(X) < BED_X / 2 - 0.03) & (np.abs(Z) < BED_Z / 2 - 0.03)
    d = {f: np.nan_to_num(heights[f] - base) for f in (pressed_f, toe_f, last)}
    sl = crop_slices(a.material)
    deepest = max((pressed_f, toe_f), key=lambda f: stats(d[f][sl])["maxDepthM"])
    np.save(os.path.join(out, "heights.npy"), d[last].astype(np.float32))
    np.save(os.path.join(out, "heights_pressed.npy"), d[deepest].astype(np.float32))
    extra = {"pressedFrame": deepest, "finalFrame": last, "settledFrame": SETTLE,
             "planIoU": iou, "farFieldDriftFinalM": float(np.median(d[last][far])),
             "settleOfBedM": float(np.nanmean(heights[SETTLE]) - np.nanmean(heights[1])) if 1 in heights else None}
    cmp = compare(a.material, d[last], d[deepest], out, extra)
    run = {"material": a.material, "mudMode": a.mud_mode if a.material == "mud" else None, "sepM": a.sep,
           "frames": last, "totalSimSeconds": total, "secondsPerFrame": times, "particles": counts[-1],
           "coverage": cover, "eScale": a.e_scale, "cfl": a.cfl, "substeps": a.substeps,
           "parmsSet": applied, "health": health, "zPress": z_press, "zToe": z_toe, "sinkageZ": z,
           "heightsGridM": PX, "gridOrigin": [x0, z0], "gridShape": [nz, nx], "planIoU": iou,
           "settledBedTopM": settled_top, "bootTriangles": ntri}
    json.dump(run, open(os.path.join(out, "run.json"), "w"), indent=1, default=float)
    log("done: %.1f s total, %d particles, coverage %.3f" % (total, counts[-1], cover))
    log("ratios final/stamp", json.dumps(cmp["ratioFinalOverStamp"]))
    log("ratios pressed/stamp", json.dumps(cmp["ratioPressedOverStamp"]))
    log("rebound", json.dumps(cmp["rebound"]))


if __name__ == "__main__":
    main()
