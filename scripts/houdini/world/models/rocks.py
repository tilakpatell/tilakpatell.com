"""Rocks broken out of their own beds, then worn as long as they have lain.

    hython -j 5 rocks.py [--recipe models.json] [--family cap,...] [--only N]
                         [--out <shared>/models] [--preview]

For each family in the recipe's `rocks.families`:

1. A block of the family's bed (`block`, metres) is cut by Houdini's Boolean
   Fracture along the bed's own planes: partings (horizontal, `partings`
   apart), two joint sets (`joints`: spacing, strikes, dips) and a few
   oblique fresh breaks (`obliques`). Each cutting plane is a grid roughened
   by Mountain (`relief`), so no face is a perfect plane. Every face keeps
   what made it as `kind`: 0 the block's outer faces, 1 a fresh break,
   2 a parting, 3 a joint; and `cutid`, which plane.
2. The pieces whose size fits the family (`size`) are kept, spread over its
   range, `count` of them.
3. Each piece becomes a signed distance field (VDB, `voxel` from the piece's
   size), rounded by an opening of `wear.round` metres (cobbles and gravel:
   `wear.tumble` of their thickness, the flood's work), then worn in VEX:
   grain on fresh faces, pits and laminae on old ones, drying cracks on marl,
   and chips taken off the edges where two cutting planes meet (`chips`,
   `chip_depth`: many small, few large, each a conchoidal scar).
4. The field becomes polygons again: the high model. Each point carries
   `fresh` (newly broken), `old` (weathered outer face), `joint` (a joint or
   parting face, stained), `chip` (a chip scar) and `bedh` (height in the
   bed, for the laminae's colour), packed as Cd = (fresh, joint, chip) and a
   second colour `wear` = (old, bedh fraction, cavity) for Blender.

Out, under <out>/<family>-<nn>/work/: `high.bgeo.sc`, `high.ply` and
`meta.json` (family, bed, size, sink, voxel, seeds). finish.py takes it from
there. The origin is on the ground under the piece's middle, y up.
"""

import argparse
import json
import math
import os
import random
import sys
import time

import hou

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.normpath(os.path.join(HERE, "..", "recipes", "tatooine", "models.json"))


def log(*a):
    print(time.strftime("[%H:%M:%S]"), *a, flush=True)


def parse():
    p = argparse.ArgumentParser()
    p.add_argument("--recipe", default=RECIPE)
    p.add_argument("--family", default="")
    p.add_argument("--only", type=int, default=0, help="at most this many pieces a family")
    p.add_argument("--out", default=None)
    p.add_argument("--preview", action="store_true", help="voxels twice as large, for a quick look")
    return p.parse_args()


def set_parms(node, **kw):
    for k, v in kw.items():
        p = node.parm(k) or node.parmTuple(k)
        if p is None:
            raise KeyError(f"{node.type().name()} has no parm {k}")
        p.set(v)


# ------------------------------------------------------------- the block and its planes

def plane_cutter(geo, name, normal, point, extent, relief, rows, seed, kind, cutid):
    """A grid through `point` facing `normal`, roughened, carrying kind and cutid."""
    g = geo.createNode("grid", name)
    set_parms(g, orient="xy", sizex=extent, sizey=extent, rows=rows, cols=rows)
    w = geo.createNode("attribwrangle", name + "_tag")
    w.setInput(0, g)
    set_parms(w, **{"class": 1})  # primitives
    w.parm("snippet").set(f"i@kind = {kind}; i@cutid = {cutid};")
    m = geo.createNode("mountain::2.0", name + "_relief")
    m.setInput(0, w)
    # a joint face is near flat over a metre and rough at a centimetre: the
    # cutter carries only the long warp, the grain is the wear step's
    set_parms(m, height=relief, elementsize=max(extent * 0.12, relief * 40), offsetx=seed * 1.7, offsety=seed * 0.37, offsetz=seed * 2.9)
    x = geo.createNode("xform", name + "_place")
    x.setInput(0, m)
    rot = hou.hmath.buildRotateZToAxis(hou.Vector3(normal)).extractRotates()
    set_parms(x, r=rot, t=point)
    return x


def unit(v):
    l = math.sqrt(sum(c * c for c in v)) or 1.0
    return tuple(c / l for c in v)


def strike_dip_normal(strike, dip):
    """Normal of a plane whose strike is `strike` degrees from +x about +y and
    which dips `dip` degrees from level."""
    s, d = math.radians(strike), math.radians(dip)
    # horizontal direction across the strike, tipped up by (90 - dip)
    across = (math.cos(s + math.pi / 2), 0.0, -math.sin(s + math.pi / 2))
    return unit((across[0] * math.sin(d), math.cos(d), across[2] * math.sin(d)))


def build_block(geo, fam, rng):
    bw, bd, bh = fam["block"]
    box = geo.createNode("box", "block")
    set_parms(box, size=(bw, bh, bd), t=(0, bh / 2, 0), divrate=(4, 4, 4))
    tag = geo.createNode("attribwrangle", "block_tag")
    tag.setInput(0, box)
    set_parms(tag, **{"class": 1})
    tag.parm("snippet").set("i@kind = 0; i@cutid = 1000 + @primnum;")
    cutters = []
    extent = 2.2 * max(bw, bd, bh)
    rows = 48
    cid = 0
    relief = fam["relief"]
    # partings: level planes up the bed
    y = rng.uniform(*fam["partings"]) * 0.6
    while y < bh - 0.02:
        n = unit((rng.uniform(-0.03, 0.03), 1.0, rng.uniform(-0.03, 0.03)))
        cutters.append(plane_cutter(geo, f"parting{cid}", n, (0, y, 0), extent, relief * 0.5, rows, rng.random() * 100, 2, cid))
        cid += 1
        y += rng.uniform(*fam["partings"])
    # two joint sets
    # Each set has its own spacing (a list of two ranges), as in a real bed:
    # the wider set makes the blocks long, the closer one sets their width.
    sp = fam["joints"]["spacing"]
    sets = sp if isinstance(sp[0], list) else [sp] * len(fam["joints"]["strikes"])
    for strike, spacing in zip(fam["joints"]["strikes"], sets):
        n0 = strike_dip_normal(strike + rng.uniform(-6, 6), rng.uniform(*fam["joints"]["dip"]))
        reach = 0.5 * math.sqrt(bw * bw + bd * bd)
        t = -reach + rng.uniform(*spacing) * rng.random()
        while t < reach:
            n = strike_dip_normal(strike + rng.uniform(-5, 5), rng.uniform(*fam["joints"]["dip"]))
            p = (n0[0] * t, bh / 2, n0[2] * t)
            cutters.append(plane_cutter(geo, f"joint{cid}", n, p, extent, relief, rows, rng.random() * 100, 3, cid))
            cid += 1
            t += rng.uniform(*spacing)
    # fresh breaks: the fall and the floods
    for _ in range(fam["obliques"]):
        n = unit((rng.uniform(-1, 1), rng.uniform(-0.8, 0.8), rng.uniform(-1, 1)))
        p = (rng.uniform(-bw, bw) * 0.35, rng.uniform(0.2, 0.8) * bh, rng.uniform(-bd, bd) * 0.35)
        cutters.append(plane_cutter(geo, f"break{cid}", n, p, extent, relief * 1.4, rows, rng.random() * 100, 1, cid))
        cid += 1
    merge = geo.createNode("merge", "cutters")
    for i, c in enumerate(cutters):
        merge.setInput(i, c)
    frac = geo.createNode("booleanfracture", "fracture")
    frac.setInput(0, tag)
    frac.setInput(1, merge)
    for k, v in (("copycuttingsurfaceattribs", 1), ("primattributes", "kind cutid"), ("outputinteriorgroup", 1), ("interiorgroup", "inside"), ("outputexteriorgroup", 1), ("exteriorgroup", "outside")):
        p = frac.parm(k)
        if p is not None:
            p.set(v)
    return frac


def pick_pieces(geo_node, fam, count, rng):
    g = geo_node.geometry()
    names = {}
    for prim in g.prims():
        names.setdefault(prim.attribValue("name"), []).append(prim)
    import numpy as np
    pieces = []
    lo, hi = fam["size"]
    thick = fam.get("thickness")
    for name, prims in names.items():
        P = np.array([v.point().position() for pr in prims for v in pr.vertices()], dtype=np.float64)
        # its own axes, not the world's: a joint block turned 30 degrees is no wider for it
        Q = P - P.mean(axis=0)
        _, vec = np.linalg.eigh(np.cov(Q.T))
        S = Q @ vec
        dims = sorted((S.max(axis=0) - S.min(axis=0)).tolist())
        c, b, a = dims
        if not (lo <= a <= hi):
            continue
        if thick and not (thick[0] <= c <= thick[1]):
            continue
        if fam["bed"] != "shale" and c < 0.12 * a:
            continue
        pieces.append((a, name, [c, b, a]))  # shortest first, as wear_piece reads it
    pieces.sort()
    if len(pieces) <= count:
        return pieces
    # Spread over the size range, one from each of `count` slices, and in each
    # slice the piece nearest a shape drawn round the measured middles (b/a
    # about 0.6 and c/b about 0.5 in cliff and talus counts): most typical,
    # a few near-cubes and long slabs.
    shape = fam.get("shape", {"b_over_a": [0.6, 0.15], "c_over_b": [0.5, 0.15]})
    out, used = [], set()
    for i in range(count):
        s0 = int(i * len(pieces) / count)
        s1 = max(s0 + 1, int((i + 1) * len(pieces) / count))
        want_ba = min(max(rng.gauss(*shape["b_over_a"]), 0.25), 1.0)
        want_cb = min(max(rng.gauss(*shape["c_over_b"]), 0.15), 1.0)
        best = min((k for k in range(max(0, s0 - 2), min(len(pieces), s1 + 2)) if k not in used),
                   key=lambda k: abs(math.log(pieces[k][2][1] / pieces[k][2][2] / want_ba))
                   + abs(math.log(pieces[k][2][0] / pieces[k][2][1] / want_cb)) + (0.0 if s0 <= k < s1 else 0.4),
                   default=None)
        if best is None:
            best = next(k for k in range(len(pieces)) if k not in used)
        used.add(best)
        out.append(pieces[best])
    return out


# ------------------------------------------------------------- wearing a piece

WEAR_VEX = r"""
// @surface: the piece's distance field (negative inside). Input 1: the piece's
// polygons, kind and cutid per face, chip arrays on the detail.
function float fbm(vector p; int oct) {
    float a = 1.0, t = 0.0, w = 0.0; vector x = p;
    for (int i = 0; i < oct; i++) { t += a * (noise(x) - 0.5); w += a; a *= 0.55; x *= 2.03; }
    return 2.0 * t / w;
}
function float ridge(vector p; int oct) {
    float a = 1.0, t = 0.0, w = 0.0; vector x = p;
    for (int i = 0; i < oct; i++) { t += a * (1.0 - abs(2.0 * noise(x) - 1.0)); w += a; a *= 0.5; x *= 2.1; }
    return t / w - 0.5;
}

float band = chf("band");
float s = @surface;
if (abs(s) > band) return;
vector P = @P;
float sd = chf("seed");
int cell = int(sd);
vector q = P + set(sd * 13.1, sd * 7.7, sd * 3.3);

int prim; vector uv;
xyzdist(1, P, prim, uv);
int kind = prim(1, "kind", prim);

float fresh_r = chf("fresh_rough"), old_r = chf("old_rough");
float d = 0;
if (kind == 1) {
    // a fresh break: granular, hackly, stepped where it crossed the laminae,
    // with the low swells of a conchoidal fracture
    d += fresh_r * ridge(q / 0.012, 4);
    d += 1.5 * fresh_r * ridge(q / 0.045, 3);
    d += 2.5 * fresh_r * fbm(q / 0.18, 3);
    float sp = chf("step_period");
    float t = (P.y + 0.5 * sp * fbm(q / (sp * 6), 2)) / sp;
    d += 2.0 * fresh_r * smooth(0.75, 1.0, frac(t)) * pow(rand(floor(t) + 0.53 * cell), 2.0);
} else if (kind == 2 || kind == 3) {
    // a joint or a parting: open for ages before the fall, smoothed and stained
    d += 0.7 * old_r * fbm(q / 0.02, 4);
    d += 2.0 * old_r * fbm(q / 0.35, 3);
} else {
    // the old outer face: sand-worn, pitted
    d += old_r * fbm(q / 0.015, 5);
    d += 2.0 * old_r * fbm(q / 0.4, 3);
    float pits = chf("pits");
    if (pits > 0) {
        float f1, f2;
        wnoise(q / chf("pit_cell"), cell, f1, f2);
        d += pits * chf("pit_depth") * (1.0 - smooth(0.0, 0.35, f1));
    }
}
// laminae: the softer ones weather back, mostly where the face is old
float lam = chf("laminae");
if (lam > 0) {
    float per = chf("lamina_period");
    // beds are not even: warp the height, and give each band its own
    // hardness, so a few weather back deeply and most hardly at all
    float h = P.y + 1.5 * per * fbm(q / (per * 6), 3);
    float band = floor(h / per);
    float hard = pow(rand(band + 0.37 * cell), 2.5);
    float wave = 0.5 + 0.5 * sin(6.2831853 * h / per);
    float m = kind == 1 ? 0.25 : 1.0;
    d += m * lam * hard * smooth(0.55, 1.0, wave) * (0.4 + 1.2 * noise(q / (per * 25)));
}
// drying cracks (marl)
float cr = chf("cracks");
if (cr > 0) {
    float f1, f2;
    int cell2 = cell + 7;
    wnoise(q / chf("crack_cell"), cell2, f1, f2);
    d += cr * (1.0 - smooth(0.0, 0.07, f2 - f1));
}
s += d;

// chips: a flake off an edge, a scar of depth dep and reach rad
vector cs[] = detail(1, "chip_c");
vector ms[] = detail(1, "chip_m");
float ds[] = detail(1, "chip_d");
float rs[] = detail(1, "chip_r");
int chipped = 0;
for (int k = 0; k < len(cs); k++) {
    vector c = cs[k];
    float rad = rs[k];
    if (distance(P, c) > rad * 1.3) continue;
    vector mm = ms[k];
    float dep = ds[k];
    vector c0 = c - mm * dep;
    float pl = dot(P - c0, mm) + 0.35 * dep * fbm((P - c) / (dep * 1.5) + k, 2);
    // a shallow cone: the scar deepens towards the edge
    pl += 0.25 * dep * (distance(P, c) / rad);
    float region = max(-pl, distance(P, c) - rad);
    if (-region > s) { s = -region; chipped = 1; }
}
@surface = s;
"""

CHIPS_VEX = r"""
// Chips along the piece's true edges: where faces of two different cutting
// planes meet. Many small, few large.
int seed = chi("seed");
float dlo = chf("depth_lo"), dhi = chf("depth_hi");
float rate = chf("rate");
vector cs[]; vector ms[]; float ds[]; float rs[];
int nv = nvertices(0);
for (int h = 0; h < nv; h++) {
    if (!hedge_isprimary(0, h)) continue;
    int h2 = hedge_nextequiv(0, h);
    if (h2 == h || h2 < 0) continue;
    int p1 = hedge_prim(0, h), p2 = hedge_prim(0, h2);
    int c1 = prim(0, "cutid", p1);
    int c2 = prim(0, "cutid", p2);
    if (c1 == c2) continue;
    vector n1 = prim_normal(0, p1, 0.5, 0.5), n2 = prim_normal(0, p2, 0.5, 0.5);
    if (dot(n1, n2) > 0.94) continue;
    vector a = point(0, "P", hedge_srcpoint(0, h));
    vector b = point(0, "P", hedge_dstpoint(0, h));
    float L = distance(a, b);
    // chips per metre of edge: enough that the larger ones touch
    float per_m = rate / (dhi * 2.5);
    float want = L * per_m;
    int n = int(want) + (rand(set(h, seed, 3)) < frac(want) ? 1 : 0);
    for (int k = 0; k < n; k++) {
        float t = rand(set(h, k, seed));
        vector c = lerp(a, b, t);
        vector jit = set(rand(set(h, k, seed + 1)), rand(set(h, k, seed + 2)), rand(set(h, k, seed + 3))) - 0.5;
        vector m = normalize(normalize(n1 + n2) + 0.5 * jit);
        float u = rand(set(h, k, seed + 4));
        float dep = lerp(dlo, dhi, pow(u, 3.0));
        append(cs, c); append(ms, m); append(ds, dep); append(rs, dep * lerp(2.2, 4.5, rand(set(h, k, seed + 5))));
    }
}
setdetailattrib(0, "chip_c", cs);
setdetailattrib(0, "chip_m", ms);
setdetailattrib(0, "chip_d", ds);
setdetailattrib(0, "chip_r", rs);
i@chips = len(cs);
"""

MARK_VEX = r"""
// What each point of the worn surface is: from the face it came from, and how
// far it now lies inside the unworn piece.
int prim; vector uv;
float dist = xyzdist(1, @P, prim, uv);
int kind = prim(1, "kind", prim);
vector pc = primuv(1, "P", prim, uv);
vector nn = prim_normal(1, prim, uv);
float inside = dot(pc - @P, nn);  // how far the wear has cut in
float chip = smooth(chf("chip_lo") * 0.6, chf("chip_lo") * 1.6, inside);
f@fresh = max(kind == 1 ? 1.0 : 0.0, chip);
f@joint = (kind == 2 || kind == 3) ? 1.0 - chip : 0.0;
f@old = kind == 0 ? 1.0 - chip : 0.0;
f@chip = chip;
f@bedh = @P.y;
f@cavity = clamp(inside / max(chf("chip_lo") * 4, 1e-4), 0, 1);
"""


def wear_piece(geo, frac, fam, piece_name, dims, idx, preview):
    w = fam["wear"]
    big, small = dims[2], dims[0]
    vlo, vhi = fam["voxel"]
    voxel = min(max(big / 700.0, vlo), vhi) * (2.0 if preview else 1.0)
    tag = f"p{idx}"
    blast = geo.createNode("blast", tag + "_keep")
    blast.setInput(0, frac)
    set_parms(blast, group=f'@name="{piece_name}"', negate=1)
    try:
        set_menu(blast, "grouptype", "prims")
    except KeyError as e:
        log("  ", e)
    chips = geo.createNode("attribwrangle", tag + "_chips")
    chips.setInput(0, blast)
    set_parms(chips, **{"class": 0})  # detail
    chips.parm("snippet").set(CHIPS_VEX)
    for k, v in (("seed", fam["seed"] * 131 + idx), ("depth_lo", w["chip_depth"][0]), ("depth_hi", w["chip_depth"][1]), ("rate", w["chips"])):
        add_spare(chips, k, v)

    tumble = w.get("tumble", 0.0) * small
    round_r = max(w["round"], tumble)
    maxdisp = 3.0 * max(w["fresh_rough"], w["old_rough"]) + w.get("laminae", 0) + w.get("cracks", 0) + w["chip_depth"][1] + 0.02 * big
    band_vox = int(math.ceil(max(maxdisp, round_r) / voxel)) + 4

    vdb = geo.createNode("vdbfrompolygons", tag + "_sdf")
    vdb.setInput(0, blast)
    # a narrow band, not a filled interior: the wear only reads near the surface
    set_parms(vdb, voxelsize=voxel, exteriorbandvoxels=band_vox, interiorbandvoxels=band_vox, fillinterior=0)
    last = vdb
    if round_r > voxel * 1.5:
        rs = geo.createNode("vdbreshapesdf", tag + "_round")
        rs.setInput(0, last)
        set_menu(rs, "operation", "open")
        set_parms(rs, voxeloffset=round_r / voxel)
        last = rs
        if tumble:
            sm = geo.createNode("vdbsmoothsdf", tag + "_soften")
            sm.setInput(0, last)
            set_parms(sm, iterations=3)
            last = sm
    wr = geo.createNode("volumewrangle", tag + "_wear")
    wr.setInput(0, last)
    wr.setInput(1, chips)
    wr.parm("snippet").set(WEAR_VEX)
    for k, v in (
        ("band", band_vox * voxel * 0.9), ("seed", float(fam["seed"] + idx)),
        ("fresh_rough", w["fresh_rough"]), ("old_rough", w["old_rough"]),
        ("pits", w.get("pits", 0.0)), ("pit_cell", max(0.02, big * 0.04)), ("pit_depth", max(w["old_rough"] * 3, 0.002)),
        ("laminae", w.get("laminae", 0.0)), ("lamina_period", w.get("lamina_period", 0.02)),
        ("step_period", w.get("step_period", 3 * w.get("lamina_period", 0.02))),
        ("cracks", w.get("cracks", 0.0)), ("crack_cell", w.get("crack_cell", 0.05)),
    ):
        add_spare(wr, k, v)
    fin = geo.createNode("vdbsmoothsdf", tag + "_settle")
    fin.setInput(0, wr)
    set_parms(fin, iterations=1)
    mesh = geo.createNode("convertvdb", tag + "_mesh")
    mesh.setInput(0, fin)
    set_menu(mesh, "conversion", "poly")
    set_parms(mesh, adaptivity=0.0)
    mark = geo.createNode("attribwrangle", tag + "_mark")
    mark.setInput(0, mesh)
    mark.setInput(1, blast)
    mark.parm("snippet").set(MARK_VEX)
    add_spare(mark, "chip_lo", w["chip_depth"][0])
    return mark, chips, voxel


def add_spare(node, name, value):
    tg = node.parmTemplateGroup()
    if isinstance(value, int):
        tg.append(hou.IntParmTemplate(name, name, 1))
    else:
        tg.append(hou.FloatParmTemplate(name, name, 1))
    node.setParmTemplateGroup(tg)
    node.parm(name).set(value)


def set_menu(node, name, token):
    p = node.parm(name)
    items = p.menuItems()
    if token in items:
        p.set(items.index(token) if p.parmTemplate().type() == hou.parmTemplateType.Int else token)
        return
    raise KeyError(f"{node.type().name()}.{name} has no item {token}: {items}")


# ------------------------------------------------------------- writing

WEAR_ATTRS = ("fresh", "joint", "old", "chip", "bedh", "cavity")


def write_usd(g, path):
    """The high model as a USD mesh, y up, metres, its wear as primvars."""
    import numpy as np
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt

    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, "/rock")
    stage.SetDefaultPrim(root.GetPrim())
    mesh = UsdGeom.Mesh.Define(stage, "/rock/high")
    P = np.asarray(g.pointFloatAttribValues("P"), dtype=np.float32).reshape(-1, 3)
    counts, idx = [], []
    for pr in g.prims():
        vs = pr.vertices()
        counts.append(len(vs))
        # Houdini winds clockwise seen from outside; USD's default is the other way
        idx.extend(v.point().number() for v in reversed(vs))
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray(counts))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray(idx))
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    lo, hi = P.min(axis=0), P.max(axis=0)
    mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, lo)), Gf.Vec3f(*map(float, hi))]))
    pv = UsdGeom.PrimvarsAPI(mesh)
    for name in WEAR_ATTRS:
        if g.findPointAttrib(name) is None:
            continue
        a = pv.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex)
        a.Set(Vt.FloatArray.FromNumpy(np.asarray(g.pointFloatAttribValues(name), dtype=np.float32)))
    stage.GetRootLayer().Save()

def rest_down(P, rng, coarse=3000, fine=600):
    """The way down a piece comes to rest: the unit direction d (in its own
    frame, about its centre) for which its centre stands lowest over its
    support, min over d of max(P . d). That is the bottom of its potential:
    a fallen block lies on a broad face, never on a point."""
    import numpy as np

    def best(D):
        h = np.empty(len(D))
        for i in range(0, len(D), 256):
            h[i:i + 256] = (P @ D[i:i + 256].T).max(axis=0)
        k = int(np.argmin(h))
        return D[k], h[k]

    D = rng_normal(rng, (coarse, 3))
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    d, h = best(D)
    for spread in (0.12, 0.03):  # refine round the best, about 7 then 2 degrees
        D = d + spread * rng_normal(rng, (fine, 3))
        D /= np.linalg.norm(D, axis=1, keepdims=True)
        d2, h2 = best(np.vstack([D, d[None]]))
        if h2 <= h:
            d, h = d2, h2
    return d


def rng_normal(rng, shape):
    import numpy as np
    return np.random.default_rng(rng.randrange(1 << 30)).standard_normal(shape)


def rotation_to(a, b):
    """The rotation (3x3, row-vector convention: p' = p @ R) that turns unit a onto unit b."""
    import numpy as np
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else np.diag([1.0, -1.0, -1.0]) if abs(a[0]) < 0.9 else np.diag([-1.0, -1.0, 1.0])
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    M = np.eye(3) + vx + vx @ vx / (1 + c)  # column convention: b = M @ a
    return M.T


def rest(g, rng):
    """Turn a piece to lie as a fallen one does: on the face where its centre
    stands lowest, its long side along x, at one of two headings."""
    import numpy as np
    P = np.asarray(g.pointFloatAttribValues("P"), dtype=np.float64).reshape(-1, 3)
    c = P.mean(axis=0)
    Q = P - c
    if len(Q) > 20000:
        Q = Q[np.random.default_rng(1).choice(len(Q), 20000, replace=False)]
    d = rest_down(Q, rng)
    R1 = rotation_to(d, np.array([0.0, -1.0, 0.0]))
    S = Q @ R1
    # the long side along x: the main axis of the footprint
    w, v = np.linalg.eigh(np.cov(S[:, [0, 2]].T))
    ax = v[:, 1]
    ang = math.atan2(ax[1], ax[0]) + (math.pi if rng.random() < 0.5 else 0.0)
    ca, sa = math.cos(ang), math.sin(ang)
    R2 = np.array([[ca, 0, -sa], [0, 1, 0], [sa, 0, ca]])  # about y, row convention
    R = np.eye(4)
    R[:3, :3] = R1 @ R2
    g.transform(hou.hmath.buildTranslate(*(-c)) * hou.Matrix4(R.tolist()))


def write_piece(mark, out_dir, meta, rng):
    g = mark.geometry().freeze()
    rest(g, rng)
    bb = g.boundingBox()
    cx, cz, y0 = bb.center()[0], bb.center()[2], bb.minvec()[1]
    xf = hou.hmath.buildTranslate(-cx, -y0, -cz)
    g.transform(xf)
    # bed height as a fraction of the block, for the laminae's colour
    if g.findPointAttrib("Cd") is None:
        g.addAttrib(hou.attribType.Point, "Cd", (1.0, 1.0, 1.0))
    if g.findPointAttrib("wear") is None:
        g.addAttrib(hou.attribType.Point, "wear", (0.0, 0.0, 0.0))
    import numpy as np
    bh = meta["block"][1]
    col = lambda name: np.asarray(g.pointFloatAttribValues(name), dtype=np.float32)
    cd = np.stack([col("fresh"), col("joint"), col("chip")], axis=1)
    wr = np.stack([col("old"), np.clip(col("bedh") / bh, 0.0, 1.0), col("cavity")], axis=1)
    g.setPointFloatAttribValues("Cd", cd.ravel().tolist())
    g.setPointFloatAttribValues("wear", wr.ravel().tolist())
    os.makedirs(out_dir, exist_ok=True)
    g.saveToFile(os.path.join(out_dir, "high.bgeo.sc"))
    write_usd(g, os.path.join(out_dir, "high.usdc"))
    try:
        g.saveToFile(os.path.join(out_dir, "high.ply"))
    except hou.OperationFailed as e:
        log("  no ply:", e)
    bb = g.boundingBox()
    meta.update(
        size=[round(bb.sizevec()[0], 4), round(bb.sizevec()[1], 4), round(bb.sizevec()[2], 4)],
        triangles=len(g.prims()),
        points=len(g.points()),
        sink=round(0.08 * bb.sizevec()[1], 4),
    )
    with open(os.path.join(out_dir, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    return meta


def main():
    a = parse()
    with open(a.recipe) as f:
        recipe = json.load(f)
    out_root = a.out or os.path.join(recipe["shared"], "models")
    only = set(x for x in a.family.split(",") if x)
    hou.hipFile.clear(suppress_save_prompt=True)
    for fam in recipe["rocks"]["families"]:
        if only and fam["name"] not in only:
            continue
        t0 = time.time()
        rng = random.Random(fam["seed"])
        geo = hou.node("/obj").createNode("geo", fam["name"])
        frac = build_block(geo, fam, rng)
        frac.cook(force=True)
        count = a.only or fam["count"]
        pieces = pick_pieces(frac, fam, count, rng)
        log(f"{fam['name']}: {len({p.attribValue('name') for p in frac.geometry().prims()})} pieces from the block, {len(pieces)} kept")
        for i, (big, name, dims) in enumerate(pieces):
            t1 = time.time()
            mark, chips, voxel = wear_piece(geo, frac, fam, name, dims, i, a.preview)
            try:
                mark.cook(force=True)
            except hou.OperationFailed:
                for n in geo.children():
                    if n.errors():
                        log("  ", n.name(), n.errors())
                raise
            log(f"  cooked in {time.time() - t1:.0f} s")
            rid = f"{fam['name']}-{i + 1:02d}"
            meta = write_piece(mark, os.path.join(out_root, rid, "work"), {
                "name": rid, "family": fam["name"], "bed": fam["bed"], "what": fam["what"],
                "piece": name, "block": [fam["block"][0], fam["block"][2], fam["block"][1]],
                "voxel": voxel, "chips": chips.geometry().attribValue("chips"), "seed": fam["seed"], "index": i,
                "recipe": os.path.relpath(a.recipe, HERE).replace("\\", "/"), "houdini": hou.applicationVersionString(),
                "preview": a.preview,
            }, rng)
            log(f"  {rid}: {meta['size']} m, {meta['triangles']} triangles, {meta['chips']} chips, voxel {voxel * 1000:.1f} mm, {time.time() - t1:.0f} s")
        hou.hipFile.save(os.path.join(out_root, f"_{fam['name']}.hip"))
        log(f"{fam['name']} done in {time.time() - t0:.0f} s")


main()
