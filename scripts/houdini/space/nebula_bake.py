"""Bake one member of a nebula family in Houdini: build the SOP network,
cook it, and write the slice atlases the browser reads, a preview march
and the .hip to open in Houdini.

    hython scripts/houdini/space/nebula_bake.py --seed 1 --res 256 --out <dir>

Family `pillars` (M16's Pillars of Creation, lit by NGC 6611 above them):
  volume x4 (sdf, dust, gas, ion; the cloud's box, -1..1)
    -> merge
    -> shape (Volume Wrangle): the pillars as tapered, bent capsules on
       their spines, smooth-unioned with the cloud floor and the
       evaporating globules at their tips; the lookup carried back along
       a curl-noise flow (three steps), so edges stream like the gas does;
       Worley cells and fBm on the surface; dust from the distance.
    -> light (Volume Wrangle): each voxel's optical depth to the star
       through the dust, so a pillar shades itself and its neighbours;
       the ionised skin on the faces the star reaches (the bright rims),
       thin lit gas in the open cavity, and how ionised it is.
    -> OUT
Writes, under --out/pillars-<seed>/: atlas-<n>.png for n = res, res/2,
res/4 (lossless WebP is made from them by `cwebp -lossless`), meta.json,
preview-natural.png, preview-hubble.png and pillars-<seed>.hip.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nebula_lib as lib  # noqa: E402

import hou  # noqa: E402


def vex_vectors(items):
    return "array(" + ", ".join("{%r, %r, %r}" % tuple(v) for v in items) + ")"


def vex_floats(items):
    return "array(" + ", ".join("%r" % v for v in items) + ")"


SHAPE = r"""
// The pillars' shape. Injected: BASES, TOPS, BENDS, RADII, EGGS, SEED.
vector bases[] = %(bases)s;
vector tops[] = %(tops)s;
vector bends[] = %(bends)s;
float radii[] = %(radii)s;
vector eggs[] = %(eggs)s;
float eggr[] = %(eggr)s;
float seed = %(seed)r;

// The curl-noise flow: carry the lookup back three steps along it.
vector q = @P;
for (int i = 0; i < 3; i++) q += curlnoise(q * 1.15 + seed * 7.13) * 0.022;

float k = 0.09;                      // smooth-union width
float d = q.y + 0.86 + 0.16 * (noise(set(q.x * 2.3, seed, q.z * 2.3)) - 0.5) * 2;   // the floor, broken
for (int j = 0; j < len(bases); j++) {
    int N = 14;
    vector a = bases[j];
    for (int s = 1; s <= N; s++) {
        float t0 = float(s - 1) / N, t1 = float(s) / N;
        vector b = lerp(bases[j], tops[j], t1) + bends[j] * sin(PI * t1);
        vector ab = b - a;
        float h = clamp(dot(q - a, ab) / dot(ab, ab), 0, 1);
        float tt = lerp(t0, t1, h);
        // wide where it rises from the floor, a waist, a head at the top
        float r = radii[j] * (1.7 - 1.1 * sqrt(tt) + 0.55 * exp(-pow((tt - 0.9) / 0.09, 2)));
        float dj = length(q - (a + ab * h)) - r;
        float hk = clamp(0.5 + 0.5 * (dj - d) / k, 0, 1);   // polynomial smooth min
        d = lerp(dj, d, hk) - k * hk * (1 - hk);
        a = b;
    }
}
for (int e = 0; e < len(eggs); e++) {
    float de = length(q - eggs[e]) - eggr[e];
    float he = clamp(0.5 + 0.5 * (de - d) / 0.03, 0, 1);
    d = lerp(de, d, he) - 0.03 * he * (1 - he);
}

// The surface: fBm and Worley cells (clumps and the cauliflower edge).
float f = 0, amp = 1, norm = 0;
vector p = q * 3.2 + seed;
for (int o = 0; o < 4; o++) { f += amp * (noise(p) - 0.5) * 2; norm += amp; amp *= 0.5; p *= 2.03; }
f /= norm;
int cell; float f1, f2;
wnoise(q * 5.0 + seed, cell, f1, f2);
// Worley F1 as billows: each cell a rounded lump (the cauliflower edge)
d += 0.055 * f + 0.05 * (sqrt(f1) - 0.55);

@sdf = d;
float clump = 0.7 + 0.6 * (noise(q * 9.0 - seed) - 0.5) * 2;
@dust = (1 - smooth(-0.06, 0.05, d)) * max(clump, 0.2) + 0.05 * (1 - smooth(0.0, 0.3, d));
"""

LIGHT = r"""
// The star's light through the dust, the ionised skin and the cavity.
vector star = normalize(set(%(sx)r, %(sy)r, %(sz)r));
float seed = %(seed)r;
float tau = 0;
int steps = 56;
float dl = 2.6 / steps;
for (int i = 1; i <= steps; i++) {
    vector s = @P + star * dl * i;
    if (abs(s.x) > 1 || abs(s.y) > 1 || abs(s.z) > 1) break;
    tau += volumesample(0, "dust", s) * dl * 11.0;
}
float lit = exp(-tau);
float d = @sdf;
// the normal over a stencil wider than the surface noise, so a rim is a rim
float e = 0.045;
vector g = set(volumesample(0, "sdf", @P + {1,0,0} * e) - volumesample(0, "sdf", @P - {1,0,0} * e),
               volumesample(0, "sdf", @P + {0,1,0} * e) - volumesample(0, "sdf", @P - {0,1,0} * e),
               volumesample(0, "sdf", @P + {0,0,1} * e) - volumesample(0, "sdf", @P - {0,0,1} * e));
float facing = length(g) > 0 ? clamp(dot(normalize(g), star), 0, 1) : 0;
// the photoevaporating skin: thin outside the surface, thinner inside it
float skin = d > 0 ? exp(-d / 0.03) : exp(d / 0.012);
float open = smooth(0.0, 0.4, d);
float turb = 0;
float amp = 1, norm = 0;
vector p = @P * 2.4 - seed;
for (int o = 0; o < 4; o++) { turb += amp * noise(p); norm += amp; amp *= 0.5; p *= 2.1; }
turb /= norm;
// gas boiled off the lit faces streams toward the star (the plumes over the heads)
float behind = volumesample(0, "sdf", @P - star * 0.07);
float plume = (d > 0 && behind < 0.02) ? exp(-d / 0.07) : 0;
@gas = lit * (skin * (0.06 + 1.6 * facing * facing) + 0.45 * plume * facing + 0.016 * open * (0.4 + 1.2 * turb));
@ion = lit * smooth(0.0, 0.32, d);
"""


def volume(geo, name, res):
    node = geo.createNode("volume", name)
    node.parm("name").set(name)
    for axis in "xyz":
        node.parm("size" + axis).set(2.0)
    menu = node.parm("uniformsamples")
    items = menu.menuItems()
    pick = next((i for i in items if "max" in i.lower()), None)
    if pick is None:
        raise RuntimeError("volume SOP: no max-axis sampling in %r" % (items,))
    menu.set(pick)
    node.parm("samplediv").set(res)
    return node


def build(layout, res):
    obj = hou.node("/obj")
    old = obj.node("nebula_pillars")
    if old:
        old.destroy()
    geo = obj.createNode("geo", "nebula_pillars")
    merge = geo.createNode("merge", "fields")
    for i, name in enumerate(("sdf", "dust", "gas", "ion")):
        merge.setInput(i, volume(geo, name, res))
    pillars = layout["pillars"]
    eggs = [e for p in pillars for e in p["eggs"]]
    shape = geo.createNode("volumewrangle", "shape")
    shape.setInput(0, merge)
    shape.parm("snippet").set(SHAPE % {
        "bases": vex_vectors([p["base"] for p in pillars]),
        "tops": vex_vectors([p["top"] for p in pillars]),
        "bends": vex_vectors([p["bend"] for p in pillars]),
        "radii": vex_floats([p["radius"] for p in pillars]),
        "eggs": vex_vectors([e[:3] for e in eggs]),
        "eggr": vex_floats([e[3] for e in eggs]),
        "seed": float(layout["seed"]),
    })
    light = geo.createNode("volumewrangle", "light")
    light.setInput(0, shape)
    sx, sy, sz = layout["star"]
    light.parm("snippet").set(LIGHT % {"sx": sx, "sy": sy, "sz": sz, "seed": float(layout["seed"])})
    out = geo.createNode("null", "OUT")
    out.setInput(0, light)
    out.setDisplayFlag(True)
    out.setRenderFlag(True)
    geo.layoutChildren()
    return out


def fields(out, res):
    geo = out.geometry()
    found = {}
    for prim in geo.prims():
        name = prim.attribValue("name")
        found[name] = prim
    cubes = {}
    for name in ("gas", "dust", "ion"):
        prim = found[name]
        if tuple(prim.resolution()) != (res, res, res):
            raise RuntimeError("%s is %r, not %d cubed" % (name, prim.resolution(), res))
        cube = np.array(prim.allVoxels(), np.float32).reshape(res, res, res)  # (z, y, x): x varies fastest
        # check the order against one voxel the API indexes itself
        x, y, z = 3, res // 2, res - 5
        if abs(cube[z, y, x] - prim.voxel((x, y, z))) > 1e-5:
            raise RuntimeError("voxel order is not z, y, x")
        cubes[name] = cube
    return cubes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--res", type=int, default=128)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    layout = lib.pillar_layout(args.seed)
    folder = os.path.join(args.out, "pillars-%d" % args.seed)
    os.makedirs(folder, exist_ok=True)

    started = time.time()
    out = build(layout, args.res)
    out.cook(force=True)
    cooked = time.time() - started
    cubes = fields(out, args.res)
    hou.hipFile.save(os.path.join(folder, "pillars-%d.hip" % args.seed))

    gas, dust, ion = cubes["gas"], np.maximum(cubes["dust"], 0), np.clip(cubes["ion"], 0, 1)
    gas = np.maximum(gas, 0)
    tiers = []
    n = args.res
    while n >= 64:
        atlas, scale = lib.pack_atlas(gas, dust, ion)
        name = "atlas-%d.png" % n
        lib.write_png(os.path.join(folder, name), atlas)
        tiers.append(dict(scale, file=name))
        if n == args.res:
            for tag, palette in (("natural", lib.NATURAL), ("hubble", lib.HUBBLE)):
                # the preview reads the atlas back, so it shows what the browser gets
                cube = lib.unpack_atlas(atlas, n)
                g = lib.decode(cube[..., 0], scale["gasMax"]) / max(scale["gasMax"], 1e-9)
                d = lib.decode(cube[..., 1], scale["dustMax"])
                i = cube[..., 2].astype(np.float32) / 255
                lib.write_png(os.path.join(folder, "preview-%s.png" % tag), np.dstack([lib.march(g, d, i, palette), np.full((n, n), 255, np.uint8)]))
        gas, dust, ion, n = lib.halve(gas), lib.halve(dust), lib.halve(ion), n // 2

    meta = {
        "family": "pillars", "seed": args.seed, "layout": layout,
        "channels": {"r": "gas", "g": "dust", "b": "ion", "a": "255"},
        "encode": "r and g are sqrt(value / max); b is linear 0..1",
        "box": [-1, 1], "tiers": tiers,
        "houdini": hou.applicationVersionString(), "cookSeconds": round(cooked, 1),
    }
    with open(os.path.join(folder, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({"folder": folder, "cookSeconds": round(cooked, 1), "tiers": [t["file"] for t in tiers]}))


main()
