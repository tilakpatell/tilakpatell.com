"""Bake one member of a nebula family in Houdini: build the SOP network,
cook it, and write the slice atlases the browser reads, a preview march
and the .hip to open in Houdini.

    hython scripts/houdini/space/nebula_bake.py --family pillars --seed 1 --res 256 --out <dir>

The network, /obj/nebula_<family> (open the .hip to see it):
  volume x5 (sdf, dust, gas, ion over the cloud's box -1..1; vel, a vector)
    -> merge
    -> shape (Volume Wrangle): the family's form as a signed distance.
       pillars: tapered capsules on bent spines (wide from the floor, a
         waist, a head), fingers on the heads pointing at the star with a
         globule at each tip, a broken floor (M16).
       walls: the cloud outside the sphere of the cavity a cluster blew,
         its crests ridged into cliffs, towers standing out of it toward
         the cluster (Carina's Cosmic Cliffs, Mystic Mountain).
       Then fBm and Worley F1 billows, finer at the heads; dust from the
       distance, clumped.
    -> flow (Volume Wrangle): a divergence-free velocity, curl noise at two
       scales.
    -> advect_1 .. advect_N (Volume Wrangles): semi-Lagrangian advection of
       sdf and dust along the flow, RK2 backtrace each step (what Gas
       Advect does in a DOP), so the edges stream and tear as gas does.
    -> light (Volume Wrangle): optical depth to the star through the dust
       (a pillar shades itself and its neighbours), the ionised skin on the
       faces the star reaches, plumes off them, thin lit gas in the cavity,
       how ionised it is, and `lit` (the starlight left, for scattering).
    -> OUT
Writes under --out/<family>-<seed>/: atlas-<n>.png for n = res, res/2,
res/4 (lossless WebP is made from them with `cwebp -lossless`),
meta.json, preview-natural.png, preview-hubble.png and <family>-<seed>.hip.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nebula_lib as lib  # noqa: E402
import nebula_extent as extent  # noqa: E402
import nebula_pyro as pyro  # noqa: E402

import hou  # noqa: E402


def vex_vectors(items):
    return "array(" + ", ".join("{%r, %r, %r}" % tuple(v) for v in items) + ")" if items else "array()"


def vex_floats(items):
    return "array(" + ", ".join("%r" % v for v in items) + ")" if items else "array()"


BASE = {
    "pillars": r"""
float d = q.y + 0.66 + 0.16 * (noise(set(q.x * 2.3, seed, q.z * 2.3)) - 0.5) * 2;   // the floor, broken
""",
    # the solved massif's: the floor humps under the columns and falls away to the
    # sides and front and back, so the massif is a mound in the cloud, not a crate
    "mound": r"""
float d = q.y + 0.7 + 0.16 * (noise(set(q.x * 2.3, seed, q.z * 2.3)) - 0.5) * 2
        + 0.7 * max(abs(q.x) - 0.48, 0) + 0.7 * max(abs(q.z) - 0.3, 0);
""",
    "walls": r"""
// The cluster blew a cavity; we look into it from the open side, and the
// cloud is its back wall: everything outside the cavity's sphere, lit from
// the cluster at the sphere's centre. Above the crest line the cloud is gone.
float d = %(reach)r - length(q - %(centre)s);
float ridge = 0, ra = 1, rn = 0;
vector rp = set(q.x, q.z * 0.6, seed) * %(crests)r;
for (int o = 0; o < 6; o++) { float n = 1 - abs((noise(rp) - 0.5) * 2); ridge += ra * n * n; rn += ra; ra *= 0.5; rp *= 2.07; }
ridge /= rn;
d = max(d, q.y - (%(crest)r + %(relief)r * (ridge - 0.45) * 2));
// the face carved the same way: buttresses and gullies under the crest
float face = 0, fa = 1, fn = 0;
// stretched upright: the light runs down the face, so its forms do too
vector fp = set(q.x, q.y * 0.42, q.z) * %(crests)r * 1.1 + seed;
for (int o = 0; o < 5; o++) { float n = 1 - abs((noise(fp) - 0.5) * 2); face += fa * n * n; fn += fa; fa *= 0.5; fp *= 2.11; }
d -= %(relief)r * 1.5 * (face / fn - 0.45);
""",
}

SHAPE = r"""
// Injected per family member: the towers or pillars, the globules, the seed.
vector bases[] = %(bases)s;
vector tops[] = %(tops)s;
vector bends[] = %(bends)s;
float radii[] = %(radii)s;
vector eggs[] = %(eggs)s;
float eggr[] = %(eggr)s;
float seed = %(seed)r;
vector q = @P;
%(base)s
float k = 0.09;                      // smooth-union width
float head = 0;                      // 1 near a head or finger tip: finer detail there
float nearest = 1e9, reach = 0.2;    // the radius of the nearest lobe (the solve's cores go by it)
for (int j = 0; j < len(bases); j++) {
    int N = 14;
    vector a = bases[j];
    float kj = min(k, radii[j] * 1.2);
    for (int s = 1; s <= N; s++) {
        float t0 = float(s - 1) / N, t1 = float(s) / N;
        vector b = lerp(bases[j], tops[j], t1) + bends[j] * sin(PI * t1);
        vector ab = b - a;
        float h = clamp(dot(q - a, ab) / dot(ab, ab), 0, 1);
        float tt = lerp(t0, t1, h);
        // wide where it rises, a waist, a head at the top
        float r = radii[j] * (1.7 - 1.1 * sqrt(tt) + %(head)r * exp(-pow((tt - 0.9) / 0.09, 2)));
        float dj = length(q - (a + ab * h)) - r;
        if (dj < nearest) { nearest = dj; reach = r; }
        head = max(head, exp(-pow((tt - 0.92) / 0.12, 2)) * exp(-max(dj, 0) / 0.08));
        float hk = clamp(0.5 + 0.5 * (dj - d) / kj, 0, 1);   // polynomial smooth min
        d = lerp(dj, d, hk) - kj * hk * (1 - hk);
        a = b;
    }
}
for (int e = 0; e < len(eggs); e++) {
    float de = length(q - eggs[e]) - eggr[e];
    if (de < nearest) { nearest = de; reach = eggr[e]; }
    float he = clamp(0.5 + 0.5 * (de - d) / 0.02, 0, 1);
    d = lerp(de, d, he) - 0.02 * he * (1 - he);
}

// The surface: fBm and Worley F1 billows, finer at the heads. For a solve they
// are drawn out along the light (`along`, the share of the star's axis taken
// out): what the light carves hangs in folds and ridges down a column, never
// cauliflower lumps; the drawn families keep them round (along 0).
vector sa = normalize(set(%(sx)r, %(sy)r, %(sz)r));
vector qa = q - sa * dot(q, sa) * %(along)r;
float f = 0, amp = 1, norm = 0;
vector p = qa * 3.2 + seed;
for (int o = 0; o < 5; o++) { f += amp * (noise(p) - 0.5) * 2; norm += amp; amp *= 0.52; p *= 2.03; }
f /= norm;
int cell; float f1, f2;
wnoise(qa * 5.0 + seed, cell, f1, f2);
float fine1, fine2;
wnoise(qa * 17.0 - seed, cell, fine1, fine2);
d += 0.05 * f + 0.045 * (sqrt(f1) - 0.55) + head * 0.022 * (sqrt(fine1) - 0.55);

// The cloud ends inside its box: a rounded box (power-4 norm) the form never
// crosses, so in the sky a brick has no faces, only the cloud's own edge.
// A cloud ends ragged, not at its box: its density fades over a band whose
// reach wanders with a slow noise, so in the sky a brick has no faces.
float edge = pow(pow(abs(@P.x), 4) + pow(abs(@P.y), 4) + pow(abs(@P.z), 4), 0.25);
float env = 1 - smooth(0.55, 0.97, edge + 0.24 * (noise(@P * 1.7 + seed * 2.3) - 0.5) * 2 + 0.06 * f);
@sdf = d;
f@reach = reach;
float clump = 0.72 + 0.65 * (noise(q * 9.0 - seed) - 0.5) * 2;
@dust = ((1 - smooth(-0.05, 0.035, d)) * max(clump, 0.25) + 0.04 * (1 - smooth(0.0, 0.3, d))) * env;
"""

FLOW = r"""
// A divergence-free flow: curl noise at two scales.
float seed = %(seed)r;
v@vel = curlnoise(@P * 0.9 + seed * 3.7) * 0.55 + curlnoise(@P * 3.4 - seed * 1.9) * 0.22;
"""

ADVECT = r"""
// One step of semi-Lagrangian advection, RK2: where did this voxel's gas come from?
float dt = %(dt)r;
vector v1 = volumesamplev(0, "vel", @P);
vector v2 = volumesamplev(0, "vel", @P - v1 * dt * 0.5);
vector from = @P - v2 * dt;
@sdf = volumesample(0, "sdf", from);
@dust = volumesample(0, "dust", from);
"""

LIGHT = r"""
// The star's light through the dust, the ionised skin and the cavity.
vector star = normalize(set(%(sx)r, %(sy)r, %(sz)r));
float seed = %(seed)r;
float tau = 0;
int steps = 72;
float dl = 3.0 / steps;
for (int i = 1; i <= steps; i++) {
    vector s = @P + star * dl * i;
    if (abs(s.x) > 1 || abs(s.y) > 1 || abs(s.z) > 1) break;
    tau += volumesample(0, "dust", s) * dl * 14.0;
}
float lit = exp(-tau);
@lit = lit;
float d = @sdf;
// the normal over a stencil wider than the surface noise, so a rim is a rim
float e = 0.04;
vector g = set(volumesample(0, "sdf", @P + {1,0,0} * e) - volumesample(0, "sdf", @P - {1,0,0} * e),
               volumesample(0, "sdf", @P + {0,1,0} * e) - volumesample(0, "sdf", @P - {0,1,0} * e),
               volumesample(0, "sdf", @P + {0,0,1} * e) - volumesample(0, "sdf", @P - {0,0,1} * e));
float facing = length(g) > 0 ? clamp(dot(normalize(g), star), 0, 1) : 0;
// the photoevaporating skin: thin outside the surface, thinner inside it
float skin = d > 0 ? exp(-d / 0.02) : exp(d / 0.008);
float open = smooth(0.0, 0.4, d);
float turb = 0;
float amp = 1, norm = 0;
vector p = @P * 2.4 - seed;
for (int o = 0; o < 4; o++) { turb += amp * noise(p); norm += amp; amp *= 0.5; p *= 2.1; }
turb /= norm;
// gas boiled off the lit faces streams toward the star (the plumes over the heads)
float behind = volumesample(0, "sdf", @P - star * 0.06);
float plume = (d > 0 && behind < 0.015) ? exp(-d / 0.06) * (0.6 + 0.8 * turb) : 0;
float edge = pow(pow(abs(@P.x), 4) + pow(abs(@P.y), 4) + pow(abs(@P.z), 4), 0.25);
float env = 1 - smooth(0.55, 0.97, edge + 0.24 * (noise(@P * 1.7 + seed * 2.3) - 0.5) * 2);
@gas = env * lit * (skin * (0.04 + 2.2 * facing * facing) + 0.4 * plume * facing + 0.016 * open * (0.4 + 1.2 * turb));
@ion = lit * smooth(0.0, 0.32, d);
"""


def volume(geo, name, res, rank="scalar"):
    node = geo.createNode("volume", name)
    node.parm("name").set(name)
    node.parm("rank").set(rank)
    for axis in "xyz":
        node.parm("size" + axis).set(2.0)
    menu = node.parm("uniformsamples")
    pick = next((i for i in menu.menuItems() if "max" in i.lower()), None)
    if pick is None:
        raise RuntimeError("volume SOP: no max-axis sampling in %r" % (menu.menuItems(),))
    menu.set(pick)
    node.parm("samplediv").set(res)
    return node


def wrangle(geo, name, upstream, code):
    node = geo.createNode("volumewrangle", name)
    node.setInput(0, upstream)
    node.parm("snippet").set(code)
    return node


# The solved cloud on the bake's cube: its dust; the hot gas that left it,
# glowing as its density squared (recombination) and only where the surface it
# left is turned to the cluster, for that is where the light is spent (a front
# is bright on the lit side and dark on the other); and the light left there.
# The massif's foot thins away into the cloud it stands in: it has no underside.
SETTLE = r"""
vector star = normalize(set(%(x)r, %(y)r, %(z)r));
float seed = %(seed)r;
float e = 0.03;
vector g = 0;
for (int s = 1; s <= 2; s++) {
    float r = e * s;
    g += set(volumesample(1, "density", @P + {1,0,0} * r) - volumesample(1, "density", @P - {1,0,0} * r),
             volumesample(1, "density", @P + {0,1,0} * r) - volumesample(1, "density", @P - {0,1,0} * r),
             volumesample(1, "density", @P + {0,0,1} * r) - volumesample(1, "density", @P - {0,0,1} * r)) / s;
}
float turned = length(g) > 1e-4 ? dot(-normalize(g), star) : 0;
// (only the faces turned to the cluster: a front is bright on its lit side and dark on the other)
float facing = smooth(0.05, 0.9, turned);
float n = volumesample(1, "density", @P);
float hot = max(volumesample(1, "temperature", @P), 0);
float lit = volumesample(1, "lit", @P);
float edge = pow(pow(abs(@P.x), 4) + pow(abs(@P.y), 4) + pow(abs(@P.z), 4), 0.25);
float env = 1 - smooth(0.8, 0.98, edge);
float torn = 0, amp = 1;
vector p = @P * {5, 2.2, 5} + seed;
for (int o = 0; o < 4; o++) { torn += amp * (noise(p) - 0.5) * 2; amp *= 0.55; p *= 2.07; }
// (only at the box's floor: the columns grow out of one solid cloud that runs on
// below them, and the cloud's own gas takes over where the brick ends)
float foot = smooth(-1.0, -0.82, @P.y + 0.12 * torn);
@dust = max(n, 0) * env * foot;
@lit = lit;
// the skin on the lit faces, and the faint streamers leaving it while the light still reaches them;
// none on a shadowed side
@gas = env * foot * hot * hot * smooth(0.04, 0.5, lit) * (0.012 + facing * facing);
@ion = lit;
"""


def build(layout, res, steps, solve="advect", opts=None):
    family = layout["family"]
    obj = hou.node("/obj")
    old = obj.node("nebula_" + family)
    if old:
        old.destroy()
    geo = obj.createNode("geo", "nebula_" + family)
    merge = geo.createNode("merge", "fields")
    for i, name in enumerate(("sdf", "dust", "gas", "ion", "lit", "reach")):
        merge.setInput(i, volume(geo, name, res))
    merge.setInput(6, volume(geo, "vel", res, rank="vector"))

    towers = layout["pillars"]
    eggs = [e for p in towers for e in p["eggs"]]
    base = BASE[layout.get("floor", family)]
    if family == "walls":
        c = layout["cavity"]
        base = base % {"reach": c["radius"], "centre": "{%r, %r, %r}" % tuple(c["centre"]),
                       "relief": c["relief"], "crests": c["crests"], "crest": c["crest"]}
    node = wrangle(geo, "shape", merge, SHAPE % {
        "bases": vex_vectors([p["base"] for p in towers]), "tops": vex_vectors([p["top"] for p in towers]),
        "bends": vex_vectors([p["bend"] for p in towers]), "radii": vex_floats([p["radius"] for p in towers]),
        "eggs": vex_vectors([e[:3] for e in eggs]), "eggr": vex_floats([e[3] for e in eggs]),
        "seed": float(layout["seed"]), "base": base, "head": float(layout.get("head", 0.55)),
        "sx": layout["star"][0], "sy": layout["star"][1], "sz": layout["star"][2],
        "along": float(opts["along"]) if solve == "pyro" else 0.0,
    })
    if solve == "pyro":
        rho = volume(geo, "density", res)
        both = geo.createNode("merge", "with_density")
        both.setInput(0, node)
        both.setInput(1, rho)
        cloud = wrangle(geo, "cloud", both, pyro.CLOUD % dict(opts, seed=float(layout["seed"]), x=layout["star"][0], y=layout["star"][1], z=layout["star"][2]))
        keep = geo.createNode("blast", "only_density")
        keep.setInput(0, cloud)
        keep.parm("group").set("@name=density")
        keep.parm("negate").set(1)
        net = pyro.build(geo, keep, layout["star"], res, opts)
        fields_ = pyro.last_frame(geo, net)
        node = wrangle(geo, "settle", node, SETTLE % {"x": layout["star"][0], "y": layout["star"][1], "z": layout["star"][2], "seed": float(layout["seed"])})
        node.setInput(1, fields_)
        # (how far the solve carried the gas, on the bake's own cube: the solver's box is padded)
        moved = wrangle(geo, "carried", volume(geo, "moved", res, rank="vector"), "v@moved = volumesamplev(1, \"rest\", @P) - @P;")
        moved.setInput(1, fields_)
    else:
        node = wrangle(geo, "flow", node, FLOW % {"seed": float(layout["seed"])})
        for i in range(steps):
            node = wrangle(geo, "advect_%d" % (i + 1), node, ADVECT % {"dt": 0.11 / steps})
        sx, sy, sz = layout["star"]
        node = wrangle(geo, "light", node, LIGHT % {"sx": sx, "sy": sy, "sz": sz, "seed": float(layout["seed"])})
    out = geo.createNode("null", "OUT")
    out.setInput(0, node)
    out.setDisplayFlag(True)
    out.setRenderFlag(True)
    geo.layoutChildren()
    return out


def fields(out, res):
    found = {prim.attribValue("name"): prim for prim in out.geometry().prims()}
    cubes = {}
    for name in ("gas", "dust", "ion", "lit"):
        prim = found[name]
        if tuple(prim.resolution()) != (res, res, res):
            raise RuntimeError("%s is %r, not %d cubed" % (name, prim.resolution(), res))
        cube = np.array(prim.allVoxels(), np.float32).reshape(res, res, res)  # (z, y, x): x varies fastest
        x, y, z = 3, res // 2, res - 5
        if abs(cube[z, y, x] - prim.voxel((x, y, z))) > 1e-5:
            raise RuntimeError("voxel order is not z, y, x")
        cubes[name] = cube
    return cubes


REST_RANGE = 0.25  # (the box's units: how far the gas may have moved and still be told apart)
REST_SIZE = 128  # (the flow is smooth: a few voxels of the fine tier a texel)


def rest_moved(node, res):
    """How far the solve carried each voxel's gas from where it started (rest - P,
    build()'s `moved`), as a (z, y, x, 3) cube, or None without it."""
    prims = sorted((p for p in node.geometry().prims() if str(p.attribValue("name")).startswith("moved")), key=lambda p: str(p.attribValue("name")))
    if len(prims) != 3 or any(tuple(p.resolution()) != (res, res, res) for p in prims):
        return None
    return np.stack([np.array(p.allVoxels(), np.float32).reshape(res, res, res) for p in prims], -1)  # moved.x, .y, .z


def write_rest(folder, moved):
    """rest-<n>.png: the gas's displacement, rgb = moved / REST_RANGE * .5 + .5, at REST_SIZE or less."""
    while moved.shape[0] > REST_SIZE:
        moved = np.stack([lib.halve(moved[..., k]) for k in range(3)], -1)
    n = moved.shape[0]
    rgb = np.clip(np.rint((np.clip(moved / REST_RANGE, -1, 1) * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)
    cols, rows = lib.atlas_grid(n)
    img = np.zeros((rows * n, cols * n, 4), np.uint8)
    img[..., 3] = 255
    for z in range(n):
        r, c = divmod(z, cols)
        img[r * n:(r + 1) * n, c * n:(c + 1) * n, :3] = rgb[z]
    name = "rest-%d.png" % n
    lib.write_png(os.path.join(folder, name), img)
    return {"size": n, "range": REST_RANGE, "file": name.replace(".png", ".webp"),
            "moved": round(float(np.abs(moved).max()), 4)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--family", choices=sorted(lib.LAYOUTS), default="pillars")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--res", type=int, default=128)
    ap.add_argument("--steps", type=int, default=5, help="advection steps (each resample blurs a little)")
    ap.add_argument("--solve", choices=("advect", "pyro"), default="advect", help="pyro: the photoevaporation solve (nebula_pyro.py)")
    ap.add_argument("--set", action="append", default=[], metavar="NAME=VALUE", help="one of the solve's settings (nebula_pyro.DEFAULTS)")
    ap.add_argument("--tune", help="the look the site gives this bake, gas,dust,face,size (meta.json's tune; brick.js's BRICK_TUNE without it)")
    ap.add_argument("--vdb", action="store_true", help="also write the fields as a VDB, for the Karma reference")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    solved = args.solve == "pyro"
    layout = (lib.SOLVED if solved else lib.LAYOUTS)[args.family](args.seed)
    opts = dict(pyro.DEFAULTS, **{k: float(v) for k, v in (pair.split("=") for pair in args.set)})
    tag = "%s-%d" % (args.family, args.seed)
    folder = os.path.join(args.out, tag)
    os.makedirs(folder, exist_ok=True)

    started = time.time()
    out = build(layout, args.res, args.steps, args.solve, opts)
    if solved:
        last = int(opts["frames"])
        hou.setFps(24)
        hou.playbar.setFrameRange(1, last)
        for f in range(1, last + 1):
            hou.setFrame(f)
            out.parent().node("solved").cook(force=True)
            if f % 12 == 0:
                print("frame %d of %d, %.0f s" % (f, last, time.time() - started), flush=True)
    out.cook(force=True)
    cooked = time.time() - started
    cubes = fields(out, args.res)
    moved = rest_moved(out.parent().node("carried"), args.res) if solved else None
    hou.hipFile.save(os.path.join(folder, tag + ".hip"))

    if args.vdb:
        to = out.parent().createNode("convertvdb", "to_vdb")
        to.setInput(0, out)
        to.parm("conversion").set("vdb")
        to.geometry().saveToFile(os.path.join(folder, tag + ".vdb"))
    gas, dust = np.maximum(cubes["gas"], 0), np.maximum(cubes["dust"], 0)
    if solved:  # (a few voxels of a knot or a shock would otherwise take all 255 steps)
        gas = np.minimum(gas, np.percentile(gas[gas > 1e-5], 99.8))
        dust = np.minimum(dust, np.percentile(dust[dust > 0.05], 99.0))
    ion, lit = np.clip(cubes["ion"], 0, 1), np.clip(cubes["lit"], 0, 1)
    np.save(os.path.join(folder, "lit-%d.npy" % args.res), lit.astype(np.float16))  # preview only; the site's march works it out itself
    # (its true size: the dust's height set to the real column's, nebula_extent.py;
    # measured at the bake's own size, before the tiers halve it)
    size = extent.measure(dust, *extent.TALLEST[args.family]) if args.family in extent.TALLEST else None
    tiers = []
    n = args.res
    while n >= 64:
        atlas, scale = lib.pack_atlas(gas, dust, ion)
        name = "atlas-%d.png" % n
        lib.write_png(os.path.join(folder, name), atlas)
        tiers.append(dict(scale, file=name))
        if n == args.res:
            cube = lib.unpack_atlas(atlas, n)  # the preview reads the atlas back: what the browser gets
            g = lib.decode(cube[..., 0], scale["gasMax"]) / max(scale["gasMax"], 1e-9)
            d = lib.decode(cube[..., 1], scale["dustMax"])
            i = cube[..., 2].astype(np.float32) / 255
            for name_, palette in (("natural", lib.NATURAL), ("hubble", lib.HUBBLE)):
                img = lib.march(g, d, i, lit, palette, star=layout["star"])
                lib.write_png(os.path.join(folder, "preview-%s.png" % name_), np.dstack([img, np.full((n, n), 255, np.uint8)]))
        gas, dust, ion, lit, n = lib.halve(gas), lib.halve(dust), lib.halve(ion), lib.halve(lit), n // 2

    meta = {
        "family": args.family, "seed": args.seed, "layout": layout,
        "channels": {"r": "gas", "g": "dust", "b": "ion", "a": "255"},
        "encode": "r and g are sqrt(value / max); b is linear 0..1",
        "box": [-1, 1], "solve": dict(opts, scheme="photoevaporation in Houdini Pyro (OpenCL)") if solved else {"steps": args.steps, "scheme": "semi-Lagrangian RK2"}, "tiers": tiers,
        "houdini": hou.applicationVersionString(), "cookSeconds": round(cooked, 1),
    }
    if size is not None:
        meta["extent"] = size
    if moved is not None:
        # (only where there is gas or dust: the open box's rest means nothing, and
        # filtered across a column's edge it would bend the grain there)
        held = (cubes["dust"] > 1e-3) | (cubes["gas"] > 1e-6)
        meta["rest"] = write_rest(folder, moved * held[..., None])
    if args.tune:
        tune = [float(v) for v in args.tune.split(",")]
        if len(tune) != 4:
            raise SystemExit("--tune takes four numbers: gas,dust,face,size")
        meta["tune"] = tune
    with open(os.path.join(folder, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({"folder": folder, "cookSeconds": round(cooked, 1), "tiers": [t["file"] for t in tiers]}))


main()
