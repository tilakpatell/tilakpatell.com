"""The galaxy in three dimensions, made by Houdini from a simulated member (run by hython).

A member's simulation (galaxy_sim.py) and its face-on layers (galaxy_maps.py) are flat. Here Houdini stands the
galaxy up at its real size, in light-years (docs/health/SCALE.md: a galaxy, like a nebula, is a distance; +Y up,
the disc in the XZ plane turning counter-clockwise seen from +Y, the origin at its heart):

  old, thick   star particles drawn from the face-on layers, each lifted through its own sech^2 height
  bulge        a spheroid in shells: r from the Einasto profile of the member's Sersic index, flattened by q
  young, mid   the simulation's clusters where it left them, shed along their orbits as the maps shed them,
               lifted by age: a population's height grows as its stars are heated (h ~ sqrt(1 + age / 150 Myr))
  gas          the simulation's gas, in the dust's thin layer
  globular     the halo's clusters, a spherical system
  dust         a VDB: the gas particles rasterised by Houdini's Volume Rasterize Attributes, as V-band extinction

Every particle carries its population, its light (the same units as the layers, so the model's face-on light is
the maps'), its colour, its age and its share of the galaxy's stars. Writes, under --out:

  stars.bgeo.sc   the star particles          dust.vdb   the dust          galaxy.hipnc   the network that made them
  galaxy3d.json   what it spans, in light-years and map units, and where each number came from

  hython scripts/houdini/space/galaxies/galaxy_houdini.py --member C:/houdini-space/galaxies/full/spiral-1
    [--radius-ly 55802] [--old 3000000] [--voxel 80] [--out <member>/3d]

The face-on layers stay what the game marches from far off; this model is what they are checked against from any
side, inside included (galaxy_karma.py renders it), and what the system generator's density is read from.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from galaxy_maps import EXTENT, SIM_MYR, cluster_light, streaks  # noqa: E402
from galaxy_preview import COLOURS  # noqa: E402

POPS = ("old", "thick", "bulge", "young", "mid", "gas", "globular")


def sech2_heights(rng, n, h):
    """z for n points spread as sech^2(z / h): the inverse of its cumulative, (1 + tanh(z / h)) / 2."""
    u = rng.uniform(1e-9, 1 - 1e-9, n)
    return h * np.arctanh(2 * u - 1)


def from_layer(img, n, rng, extent=EXTENT):
    """n points (disc radii) drawn from a face-on layer as a density, anywhere inside their pixels."""
    p = np.maximum(img, 0).ravel().astype(np.float64)
    total = p.sum()
    if n <= 0 or total <= 0:
        return np.zeros(0), np.zeros(0), 0.0
    idx = rng.choice(p.size, n, p=p / total)
    m = img.shape[0]
    j, i = np.divmod(idx, m)
    cell = 2 * extent / m
    return (i + rng.random(n)) * cell - extent, (j + rng.random(n)) * cell - extent, total * cell * cell


def einasto_radii(rng, n, re, sersic_n):
    """Radii of a spheroid whose density falls as exp(-b (r / re)^(1 / n)): with s = b (r / re)^(1 / n), the mass
    in r^2 dr goes as s^(3n - 1) e^-s ds, a gamma of shape 3n. (Einasto's profile with the Sersic index is close to
    the deprojected Sersic one.)"""
    b = 2 * sersic_n - 1 / 3 + 0.009876 / sersic_n
    s = rng.gamma(3 * sersic_n, 1.0, n)
    return re * (s / b) ** sersic_n


def directions(rng, n):
    v = rng.normal(0, 1, (n, 3))
    return v / np.linalg.norm(v, axis=1, keepdims=True)


def build(member_dir, *, counts, seed=0):
    """The populations as numpy arrays, in disc radii, the disc in the xy plane (the simulation's frame)."""
    m = json.load(open(os.path.join(member_dir, "member.json")))
    lay = np.load(os.path.join(member_dir, "layers.npz"))
    rng = np.random.default_rng(int(m.get("seed", 0)) * 7919 + seed)
    h = m["heights"]
    pops = {}

    def put(name, x, y, z, light, colour, age=None, extra=None):
        k = x.size
        pops[name] = {
            "x": x, "y": y, "z": z, "light": light,
            "colour": np.broadcast_to(np.asarray(colour, np.float32), (k, 3)) if np.ndim(colour) == 1 else colour,
            "age": np.zeros(k) if age is None else age,
        }
        if extra:
            pops[name].update(extra)

    for name, key in (("old", "old"), ("thick", "thick")):
        x, y, total = from_layer(lay[name], counts[name], rng)
        put(name, x, y, sech2_heights(rng, x.size, h[key]), np.full(x.size, total / max(x.size, 1)), COLOURS[name],
            np.full(x.size, 8000.0 if name == "old" else 10000.0))

    b = m.get("bulge") or {}
    if b.get("re") and counts["bulge"] > 0:
        r = einasto_radii(rng, counts["bulge"], b["re"], b["n"])
        r = r[r < EXTENT]
        d = directions(rng, r.size)
        light = float(m.get("disc_light", 1.0)) * float(b.get("share", 0.0)) / max(1.0 - float(b.get("share", 0.0)), 1e-6)
        put("bulge", r * d[:, 0], r * d[:, 1], r * d[:, 2] * b.get("q", 1.0), np.full(r.size, light / max(r.size, 1)),
            COLOURS.get("spheroid", COLOURS["old"]), np.full(r.size, 10000.0))

    sim = np.load(os.path.join(member_dir, "sim.npz"))
    if "cl_x" in sim.files and sim["cl_x"].size:
        cl = {k: sim["cl_" + k].astype(np.float64) for k in ("x", "y", "vx", "vy", "mass", "age")}
        light, blue, _ = cluster_light(cl["age"], cl["mass"])
        myr = cl["age"] / SIM_MYR
        for name, take, part in (("young", myr < 150, blue), ("mid", (myr > 20) & (myr < 1000), 1 - blue)):
            px, py, w, _ = streaks(cl, take, (light * part)[take], 4096, EXTENT, rng)
            # each shed point's age is its cluster's (streaks repeats the clusters in order)
            k = np.clip(np.rint(np.sqrt(cl["mass"][take] / max(float(cl["mass"][take].min()), 1e-30)) * 1.5), 1, 12).astype(np.int64)
            age = np.repeat(myr[take], k)
            # heated with age: sqrt(1 + age / 150 Myr) times the young layer's height, no thicker than the old disc
            hz = np.minimum(h["young"] * np.sqrt(1 + age / 150.0), h["old"])
            # the population's light as the layers have it (its share of the disc), spread as the clusters' own
            share = float(lay[name].sum()) * (2 * EXTENT / lay[name].shape[0]) ** 2
            w = w * (share / max(float(w.sum()), 1e-30))
            mix = np.clip(np.exp(-age / 80.0), 0, 1)[:, None]
            colour = (mix * np.array(COLOURS["young"]) + (1 - mix) * np.array(COLOURS["mid"])).astype(np.float32)
            put(name, px, py, sech2_heights(rng, px.size, 1.0) * hz, w, colour, age)
    gx, gy = sim["gas_x"].astype(np.float64), sim["gas_y"].astype(np.float64)
    put("gas", gx, gy, sech2_heights(rng, gx.size, h["dust"]), np.zeros(gx.size), (0.0, 0.0, 0.0), None)

    n_gc = int(m.get("globulars", 0))
    if n_gc:
        # a halo system: density ~ (1 + (r / 0.08)^2)^-1.75 out to the disc's edge, by inverting its cumulative
        # numerically on a fine grid of radii
        rr = np.linspace(0, EXTENT * 0.98, 4096)
        cdf = np.cumsum(rr * rr * (1 + (rr / 0.08) ** 2) ** -1.75)
        r = np.interp(rng.random(n_gc) * cdf[-1], cdf, rr)
        d = directions(rng, n_gc)
        put("globular", r * d[:, 0], r * d[:, 1], r * d[:, 2],
            np.full(n_gc, float(m.get("globular_light", 0.0)) / n_gc) * 10 ** rng.normal(0, 0.4, n_gc),
            COLOURS.get("globular", COLOURS["old"]), np.full(n_gc, 12000.0))
    return m, pops


def to_houdini_frame(x, y, z, radius_ly):
    """Disc radii in the simulation's frame (disc in xy, turning counter-clockwise seen from +z) to light-years in
    Houdini's (+Y up): X = x, Y = z, Z = -y, a rotation (no mirror), so it still turns counter-clockwise from +Y."""
    return np.stack([x, z, -y], axis=1) * radius_ly


def write(member_dir, out, *, radius_ly, counts, voxel_ly, source):
    import hou  # only under hython

    t0 = time.time()
    m, pops = build(member_dir, counts=counts)
    os.makedirs(out, exist_ok=True)
    hou.hipFile.clear(suppress_save_prompt=True)
    obj = hou.node("/obj").createNode("geo", "galaxy")
    for c in obj.children():
        c.destroy()

    # the star particles, laid in a geometry once, written as a file a File SOP reads back
    geo = hou.Geometry()
    geo.addAttrib(hou.attribType.Point, "pop", 0)
    geo.addAttrib(hou.attribType.Point, "light", 0.0)
    geo.addAttrib(hou.attribType.Point, "age", 0.0)
    geo.addAttrib(hou.attribType.Point, "Cd", (1.0, 1.0, 1.0))
    geo.addAttrib(hou.attribType.Point, "pscale", 1.0)
    stars = [p for p in POPS if p != "gas" and p in pops]
    P = np.concatenate([to_houdini_frame(pops[p]["x"], pops[p]["y"], pops[p]["z"], radius_ly) for p in stars]).astype(np.float32)
    # (createPoints takes lists, not an array: made at the origin, then every position set at once, 1.5 s a million)
    geo.createPoints([[0.0, 0.0, 0.0]] * P.shape[0])
    geo.setPointFloatAttribValuesFromString("P", P.tobytes())
    geo.setPointIntAttribValuesFromString("pop", np.concatenate([np.full(pops[p]["x"].size, POPS.index(p), np.int32) for p in stars]).tobytes())
    geo.setPointFloatAttribValuesFromString("light", np.concatenate([pops[p]["light"] for p in stars]).astype(np.float32).tobytes())
    geo.setPointFloatAttribValuesFromString("age", np.concatenate([pops[p]["age"] for p in stars]).astype(np.float32).tobytes())
    geo.setPointFloatAttribValuesFromString("Cd", np.concatenate([np.asarray(pops[p]["colour"], np.float32) for p in stars]).tobytes())
    # a particle's size for drawing: the mean spacing of its population where it lies is not known here, so a
    # tenth of the old disc's height, the scale the eye resolves inside the galaxy
    geo.setPointFloatAttribValuesFromString("pscale", np.full(P.shape[0], 0.1 * m["heights"]["old"] * radius_ly, np.float32).tobytes())
    stars_file = os.path.join(out, "stars.bgeo.sc").replace("\\", "/")
    geo.saveToFile(stars_file)

    # the gas, the dust's source: each particle's dust mass is its share of the gas times its metals (falling
    # outward as exp(-r / 0.7 R), as the maps' dust does), its size its spacing in the thin layer
    g = pops["gas"]
    r = np.hypot(g["x"], g["y"])
    gas = hou.Geometry()
    gas.addAttrib(hou.attribType.Point, "density", 0.0)
    gas.addAttrib(hou.attribType.Point, "pscale", 1.0)
    G = to_houdini_frame(g["x"], g["y"], g["z"], radius_ly).astype(np.float32)
    gas.createPoints([[0.0, 0.0, 0.0]] * G.shape[0])
    gas.setPointFloatAttribValuesFromString("P", G.tobytes())
    gas.setPointFloatAttribValuesFromString("density", np.exp(-r / 0.7).astype(np.float32).tobytes())
    gas.setPointFloatAttribValuesFromString("pscale", np.full(G.shape[0], 2.0 * voxel_ly, np.float32).tobytes())
    gas_file = os.path.join(out, "gas.bgeo.sc").replace("\\", "/")
    gas.saveToFile(gas_file)

    # the network: read the gas, rasterise it into a fog volume, make it a VDB, write it; read the stars beside it
    read_stars = obj.createNode("file", "stars")
    read_stars.parm("file").set(stars_file)
    read_gas = obj.createNode("file", "gas")
    read_gas.parm("file").set(gas_file)
    raster = obj.createNode("volumerasterizeattributes", "dust_raster")
    raster.setInput(0, read_gas)
    raster.parm("attributes").set("density")
    raster.parm("voxelsize").set(voxel_ly)
    vdb = obj.createNode("convertvdb", "dust_vdb")
    vdb.setInput(0, raster)
    vdb.parm("conversion").set("vdb")
    rop = obj.createNode("rop_geometry", "write_dust")
    rop.setInput(0, vdb)
    dust_file = os.path.join(out, "dust.vdb").replace("\\", "/")
    rop.parm("sopoutput").set(dust_file)
    rop.parm("trange").set(0)
    merge = obj.createNode("merge", "galaxy")
    merge.setInput(0, read_stars)
    merge.setInput(1, vdb)
    merge.setDisplayFlag(True)
    obj.layoutChildren()
    rop.render()
    hip = os.path.join(out, "galaxy.hipnc").replace("\\", "/")
    hou.hipFile.save(hip)

    vol = vdb.geometry().prims()
    dust_bounds = vdb.geometry().boundingBox() if vol else None
    counts_out = {p: int(pops[p]["x"].size) for p in pops}
    star_bounds = [P.min(axis=0).tolist(), P.max(axis=0).tolist()]
    meta = {
        "units": "light-years (docs/health/SCALE.md: a galaxy's extent is a distance), +Y up, origin at the heart",
        "radius_ly": radius_ly,
        "radius_source": source,
        "kind": m["kind"],
        "seed": m.get("seed"),
        "heights_ly": {k: v * radius_ly for k, v in m["heights"].items()},
        "counts": counts_out,
        "stars_bounds_ly": star_bounds,
        "dust_bounds_ly": [list(dust_bounds.minvec()), list(dust_bounds.maxvec())] if dust_bounds else None,
        "voxel_ly": voxel_ly,
        "files": {"stars": "stars.bgeo.sc", "dust": "dust.vdb", "hip": "galaxy.hipnc"},
        "seconds": round(time.time() - t0, 1),
    }
    json.dump(meta, open(os.path.join(out, "galaxy3d.json"), "w"), indent=1)
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--member", required=True)
    ap.add_argument("--out", default=None)
    ap.add_argument("--radius-ly", type=float, default=55802.0, help="M51: the site's catalogue's axis at its measured distance (galaxy_flow_stars.radius_ly)")
    ap.add_argument("--source", default="the reference galaxy of its type, to be checked against the site's OpenNGC catalogue")
    ap.add_argument("--old", type=int, default=3_000_000)
    ap.add_argument("--thick", type=int, default=600_000)
    ap.add_argument("--bulge", type=int, default=600_000)
    ap.add_argument("--voxel", type=float, default=80.0, help="the dust volume's voxel, light-years")
    a = ap.parse_args()
    out = a.out or os.path.join(a.member, "3d")
    meta = write(a.member, out, radius_ly=a.radius_ly, counts={"old": a.old, "thick": a.thick, "bulge": a.bulge},
                 voxel_ly=a.voxel, source=a.source)
    print(json.dumps({k: meta[k] for k in ("radius_ly", "counts", "stars_bounds_ly", "dust_bounds_ly", "seconds")}))


if __name__ == "__main__":
    main()
