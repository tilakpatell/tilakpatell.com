"""Bake galaxy family members: simulate each, lay down its maps, pack the game's atlases.

  python -I scripts/houdini/space/galaxies/galaxy_bake.py
      [--members spiral:1,barred:1,lenticular:1,elliptical:1] [--count 2000000] [--mesh 512]
      [--t-end 12] [--dt 0.004] [--size 4096] [--out C:/houdini-space/galaxies] [--preview 768] [--jobs 4]
      [--maps-only]  (the maps laid again from each member's saved sim.npz, no simulation)

Writes, under --out:
  <kind>-<seed>/layers.npz   every layer as float32 (the high-dynamic-range masters), and member.json
  <kind>-<seed>/sim.npz      the simulation's last state (gas and clusters)
  publish/atlas-a-<N>.webp   2 x 2 tiles of --size (N = 2 x size), lossless: old, young, hii
  publish/atlas-b-<N>.webp   the same tiles: dust, mid, thick
  publish/atlas-*-<N/2>.webp the same, half the size, for Mid and Low
  publish/meta.json          what the game reads: each member's tile, decode scales, heights, bulge, globulars
  wip/<kind>-<seed>-<view>.jpg  offline looks at 0, 60 and 88 degrees (working notes, never the result)

Tiles: 0 spiral, 1 barred, 2 lenticular, 3 the globular clusters (R: an elliptical's rich system, G: a
lenticular's, B: a spiral's). An elliptical has no disc tile: the game draws its spheroid from numbers.
A small --count and --size make a quick check; the bake's own counts take minutes a member on one core.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from galaxy_family import member, sim_setup  # noqa: E402
from galaxy_maps import EXTENT, GAMMA, LAYERS_A, LAYERS_B, downsample, encode, globulars, layers, sersic_unit_light  # noqa: E402
from galaxy_sim import Result, simulate  # noqa: E402

TILE = {"spiral": 0, "barred": 1, "lenticular": 2}
GLOBULAR_TILE = 3
GLOBULAR_CHANNEL = {"elliptical": 0, "lenticular": 1, "spiral": 2, "barred": 2}
GLOBULAR_COUNTS = (4500, 1300, 280)
GLOBULAR_LIGHT = 2e-6  # one globular cluster's light, a share of its galaxy's (1e5 of 5e10 suns)
TYPICAL_DISC = 2 * math.pi * 0.28 ** 2  # an exponential disc's light with a central brightness of 1


def spheroid_numbers(m, disc_light):
    b = dict(m["bulge"])
    if m["kind"] == "elliptical":
        light = 2.2 * TYPICAL_DISC
        squash = m["axes"][1] * m["axes"][2]
    else:
        light = b["share"] / (1 - b["share"]) * disc_light
        squash = b["q"]
    b["ie"] = light / (squash * sersic_unit_light(b["n"], b["re"]))
    b["light"] = light
    return b


def bake_member(kind, seed, args, out):
    m = member(kind, seed)
    folder = out / f"{kind}-{seed}"
    folder.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    setup = sim_setup(m, args.count)
    maps = {}
    disc_light = 0.0
    if setup:
        disc, gas, stars = setup
        last = [0.0]

        def progress(step, steps, clusters):
            if time.time() - last[0] > 20 or step == steps:
                last[0] = time.time()
                print(f"  {kind}-{seed}: step {step}/{steps}, {clusters} clusters, {time.time() - t0:.0f} s", flush=True)

        saved = folder / "sim.npz"
        if getattr(args, "maps_only", False) and saved.exists():
            # the maps laid again from the simulation as it was saved, its numbers from member.json
            d = np.load(saved)
            old = json.loads((folder / "member.json").read_text())
            res = Result(gas={k[4:]: d[k].astype(np.float64) for k in d.files if k.startswith("gas_")},
                         clusters={k[3:]: d[k].astype(np.float64) for k in d.files if k.startswith("cl_")},
                         time=float(d["time"]) if "time" in d.files else args.t_end, disc=disc, extent=EXTENT,
                         gas_mass_each=gas.mass / d["gas_x"].size, log=old.get("sim_log", []))
        else:
            res = simulate(disc, gas, stars, seed=seed, t_end=args.t_end, dt=args.dt, mesh=args.mesh, extent=EXTENT,
                           progress=progress)
            np.savez_compressed(saved, time=np.float64(res.time),
                                **{f"gas_{k}": v.astype(np.float32) for k, v in res.gas.items()},
                                **{f"cl_{k}": v.astype(np.float32) for k, v in res.clusters.items()})
        sim_s = time.time() - t0
        maps = layers(m, res, args.size, disc.patterns)
        disc_light = float(np.sum(maps["old"]) + np.sum(maps["thick"])) * (2 * EXTENT / args.size) ** 2
        m["clusters"] = int(res.clusters["x"].size)
        m["sim_log"] = res.log
    else:
        sim_s = 0.0
    m["bulge"] = spheroid_numbers(m, disc_light)
    m["disc_light"] = disc_light
    m["globular_light"] = GLOBULAR_LIGHT * (disc_light + m["bulge"]["light"])
    m["seconds"] = {"simulation": round(sim_s, 1), "maps": round(time.time() - t0 - sim_s, 1)}
    if maps:
        np.savez_compressed(folder / "layers.npz", **{k: v.astype(np.float32) for k, v in maps.items()})
    (folder / "member.json").write_text(json.dumps(m, indent=1))
    print(f"{kind}-{seed}: {m['seconds']}", flush=True)
    return m, maps


def write_webp(rgb, path):
    from PIL import Image

    Image.fromarray(rgb, "RGB").save(path, "WEBP", lossless=True, quality=100, method=4)


def pack(members, out, size):
    """The two atlases at 2 x size and at size, and the meta the game reads."""
    pub = out / "publish"
    pub.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(7)
    gc_maps = [globulars(c, size, rng)[0] for c in GLOBULAR_COUNTS]
    meta = {"version": 1, "gamma": GAMMA, "extent": EXTENT, "tile": size, "globularTile": GLOBULAR_TILE,
            "globularCounts": list(GLOBULAR_COUNTS), "members": []}
    for half in (False, True):
        n = size // 2 if half else size
        atlas = {"a": np.zeros((2 * n, 2 * n, 3), np.uint8), "b": np.zeros((2 * n, 2 * n, 3), np.uint8)}
        scales = {}

        def put(which, tile, channel, img, key):
            data, scale = encode(downsample(img) if half else img)
            r, c = divmod(tile, 2)
            atlas[which][r * n:(r + 1) * n, c * n:(c + 1) * n, channel] = data
            scales[key] = scale

        for m, maps in members:
            if m["kind"] in TILE:
                for ch, name in enumerate(LAYERS_A):
                    put("a", TILE[m["kind"]], ch, maps[name], (m["kind"], name))
                for ch, name in enumerate(LAYERS_B):
                    put("b", TILE[m["kind"]], ch, maps[name], (m["kind"], name))
        for ch, img in enumerate(gc_maps):
            # a cluster's mean light is 1 in the decoded map, whatever the map's size
            put("a", GLOBULAR_TILE, ch, img / float(np.sum(img)) * GLOBULAR_COUNTS[ch] / ((2 * EXTENT / size) ** 2), ("globular", ch))
        for which in ("a", "b"):
            path = pub / f"atlas-{which}-{2 * n}.webp"
            write_webp(atlas[which], path)
            print(f"{path.name}: {path.stat().st_size / 1e6:.1f} MB", flush=True)
        if not half:
            meta["globularScales"] = [scales[("globular", ch)] for ch in range(3)]
            for m, _ in members:
                row = {"kind": m["kind"], "seed": m["seed"], "tile": TILE.get(m["kind"], -1), "heights": m["heights"],
                       "bulge": {k: m["bulge"][k] for k in ("re", "n", "q", "ie")}, "axes": m.get("axes", [1, 1, m["bulge"]["q"]]),
                       "globular": {"channel": GLOBULAR_CHANNEL[m["kind"]], "light": m["globular_light"]}}
                if m["kind"] in TILE:
                    row["scaleA"] = [scales[(m["kind"], k)] for k in LAYERS_A]
                    row["scaleB"] = [scales[(m["kind"], k)] for k in LAYERS_B]
                meta["members"].append(row)
        else:
            meta["sizes"] = [2 * size, size]
    (pub / "meta.json").write_text(json.dumps(meta, indent=1))
    return meta


def previews(members, out, size):
    from PIL import Image

    from galaxy_maps import downsample as down
    from galaxy_preview import render, to_srgb8

    wip = out / "wip"
    wip.mkdir(parents=True, exist_ok=True)
    for m, maps in members:
        small = {k: v for k, v in maps.items()}
        while small and next(iter(small.values())).shape[0] > size:
            small = {k: down(v) for k, v in small.items()}
        for view in (0, 60, 88):
            img = render(small, m, view, size=size, steps=96)
            path = wip / f"{m['kind']}-{m['seed']}-{view}.jpg"
            Image.fromarray(to_srgb8(img, 1.2)).save(path, quality=92)
            path.with_suffix(".txt").write_text(f"offline (numpy march of the baked layers), {m['kind']} seed {m['seed']} at {view} degrees. Not a frame from the game.\n")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--members", default="spiral:1,barred:1,lenticular:1,elliptical:1")
    ap.add_argument("--count", type=int, default=2_000_000)
    ap.add_argument("--mesh", type=int, default=512)
    ap.add_argument("--t-end", type=float, default=12.0)
    ap.add_argument("--dt", type=float, default=0.004)
    ap.add_argument("--size", type=int, default=4096)
    ap.add_argument("--out", default="C:/houdini-space/galaxies")
    ap.add_argument("--preview", type=int, default=768)
    ap.add_argument("--jobs", type=int, default=1, help="members simulated at once, a process each")
    ap.add_argument("--maps-only", action="store_true", help="lay the maps again from each member's saved sim.npz")
    args = ap.parse_args(argv)
    out = Path(args.out)
    todo = [(kind, int(seed)) for kind, seed in (item.split(":") for item in args.members.split(","))]
    if args.jobs > 1 and len(todo) > 1:
        from concurrent.futures import ProcessPoolExecutor

        with ProcessPoolExecutor(max_workers=min(args.jobs, len(todo))) as pool:
            members = list(pool.map(bake_member, [k for k, _ in todo], [s for _, s in todo], [args] * len(todo),
                                    [out] * len(todo)))
    else:
        members = [bake_member(kind, seed, args, out) for kind, seed in todo]
    meta = pack(members, out, args.size)
    if args.preview:
        previews(members, out, args.preview)
    return meta


if __name__ == "__main__":
    main()
