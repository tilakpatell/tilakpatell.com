"""Wear on any land the land lane publishes, as masks the ground's material reads.

    hython landwear.py --land land/mouth-v3/v002 [--land land/mouth-v3/v002/near]
        [--version v001] [--primvars] [--publish]

For the canyon tops, the slopes and the whole region, where no one stands
close enough for geometry: the same causes as canyon.py, worked out on the
land's own raster (its height and masks, row 0 north, any cell size), so
every tile and the region get the same wear and meet without a seam.

  dust      fine dust on what is near level, sheltered and dry: the plateau
            tops and every ledge, not in the active channel, not on fresh
            breaks; uneven, in patches of tens of metres and of metres
  varnish   the dark coat of old, stable rock: steep faces of old age, and the
            stable pavements on the tops (desert pavement varnishes too)
  streak    where the rare storms' water ran down a cliff: steep rock under
            the land's drainage lines
  drift     blown sand lying in the lee (the drift envelope of canyon.py at
            the land's cell size), as cover 0..1

Out: <master>/weathering/out/land/<tile>/<version>/<mask>.npy and .exr (same
grid as the land, float32, 0..1), meta.json (what each is, the tints we
suggest: surfaces mixes them, the colour is theirs). With --primvars also
wear.usdc: the four as vertex primvars weather_<mask> on each land mesh whose
own masks match the raster point for point (checked against its rock
primvar), so the ground's material can read them as it reads the land's own
masks. --publish writes weathering/out/land/<tile>/current.json last.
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
import canyon as K  # noqa: E402
import causes as C  # noqa: E402

MASKS = ("dust", "varnish", "streak", "drift")


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}] landwear:", *a, flush=True)


def wear_tile(height, masks, x0, z0, cell, toward=None, seed=None, recipe=None):
    """THE ENTRY POINT for any tile on the planet (tat-planet's tile tool calls it).

    height  (rows, cols) float, metres; row 0 is the NORTH edge, column 0 the WEST
            edge, corner-aligned samples `cell` metres apart
    masks   dict of the land's 0..1 masks on the same grid, any missing is taken as
            0: rock, fresh, shelter, flow, varnish (age), pavement, sand, deposit, silt
    x0, z0  metres of the tile's south-west sample in the tile's own chart (east,
            north). The noise is taken from these, so neighbouring tiles of one chart
            agree at their seam; use the same chart for neighbours
    toward  bearing the sand-moving wind goes TO, degrees clockwise from north
            (default: planet/wind.json's region wind, toward 70); pass the planet
            map's local wind for tiles far from the heartland
    seed    the recipe's seed (default recipes/tatooine/weathering.json seed)
    recipe  the "land" section of the recipe (default: read from the file)

    Returns dict(dust, varnish, streak, drift): float32 (rows, cols) 0..1 on the same
    grid. Pure numpy, no Houdini, no files written. The same look as the heartland:
    landwear.py's own runs go through this function."""
    if recipe is None or seed is None or toward is None:
        R = json.load(open(K.RECIPE))
        recipe = recipe or R["land"]
        seed = int(R["seed"]) if seed is None else seed
        if toward is None:
            toward = float(json.load(open(R["wind"]["file"]))["region"]["toward"])
    h = np.asarray(height, np.float32)
    rows, cols = h.shape
    size_z = (rows - 1) * cell

    def get(name, default=0.0):
        a = masks.get(name)
        return np.full(h.shape, default, np.float32) if a is None else np.asarray(a, np.float32)
    return _wear(h, get, x0, z0, size_z, cell, recipe, toward, seed)


def wear(folder, rl, toward, seed):
    meta = json.load(open(os.path.join(folder, "meta.json")))
    n, cell = meta["samples"], float(meta["cell"]) if "cell" in meta else meta["window"]["size"] / (meta["samples"] - 1)
    x0, z0, size = meta["window"]["x0"], meta["window"]["z0"], meta["window"]["size"]

    def get(name, default=0.0):
        p = os.path.join(folder, f"{name}.npy")
        return np.load(p).astype(np.float32) if os.path.exists(p) else np.full((n, n), default, np.float32)
    out = _wear(get("height"), get, x0, z0, size, cell, rl, toward, seed)
    stats = {k: dict(mean=round(float(v.mean()), 4), share50=round(float((v > 0.5).mean()), 4)) for k, v in out.items()}
    return out, meta, stats


def _wear(h, get, x0, z0, size, cell, rl, toward, seed):
    n = h.shape[0]
    # rows north first: flip to south first for the shared drift tools, back at the end
    hs = h[::-1].copy()
    gz, gx = np.gradient(hs, cell)
    ny = 1.0 / np.sqrt(1 + gx * gx + gz * gz)
    ny = ny[::-1]
    xs = x0 + np.arange(h.shape[1]) * cell
    zs = z0 + size - np.arange(n) * cell
    X, Z = np.meshgrid(xs, zs)
    rock, fresh, shelter, flow = get("rock"), get("fresh"), get("shelter"), get("flow")
    var, pave, sand, dep, silt = get("varnish"), get("pavement"), get("sand"), get("deposit"), get("silt")
    flood = C.smoothstep(rl["floodFlow"][0], rl["floodFlow"][1], flow)
    big = 0.5 + 0.5 * K.place_noise(X, Z, rl["patchM"][1], seed + 41, 3)
    small = 0.5 + 0.5 * K.place_noise(X, Z, rl["patchM"][0], seed + 43, 2)
    flat = C.smoothstep(rl["dustNy"][0], rl["dustNy"][1], ny)
    dust = flat * (0.55 + 0.45 * np.clip(shelter, 0, 1)) * (1 - flood) * (1 - fresh)
    dust = np.clip(dust * C.smoothstep(0.2, 0.8, 0.65 * big + 0.35 * small) * 1.3, 0, 1)
    steep = 1 - C.smoothstep(0.45, 0.8, ny)
    varnish = np.clip(var * (1 - fresh) * (rock * steep + rl["pavementVarnish"] * pave * flat) * (0.6 + 0.4 * small), 0, 1)
    streak = np.clip(rock * steep * C.smoothstep(rl["streakFlow"][0], rl["streakFlow"][1], flow) * (1 - fresh), 0, 1)
    varnish = np.clip(varnish + 0.5 * streak, 0, 1)
    # drift: the lee envelope on the land's raster (south first)
    slope = math.tan(math.radians(rl["leeSlopeDeg"]))
    D = np.zeros_like(hs)
    for off, w in zip((-25.0, 0.0, 25.0), (0.25, 0.5, 0.25)):
        D += w * (K.envelope(hs, toward + off, cell, rl["reachM"], slope) - hs)
    D = D[::-1]
    supply = np.clip(sand + 0.15 * dep + 0.3 * silt, rl["supplyFloor"], 1)
    D = np.maximum(D - rl["minObstacleM"], 0) * supply * (1 - 0.8 * flood) * flat
    drift = np.clip(D / rl["fullCoverM"], 0, 1) * C.smoothstep(0.2, 0.6, big)
    return {k: np.asarray(v, np.float32) for k, v in dict(dust=dust, varnish=varnish, streak=streak, drift=drift).items()}


def write_exr(path, a):
    try:
        import OpenImageIO as oiio
    except ImportError:          # plain Python without Houdini: the .npy is the mask, the exr waits for a hython pass
        return
    spec = oiio.ImageSpec(a.shape[1], a.shape[0], 1, oiio.FLOAT)
    spec.attribute("compression", "zip")
    o = oiio.ImageOutput.create(path)
    o.open(path, spec)
    o.write_image(np.ascontiguousarray(a, np.float32).reshape(a.shape[0], a.shape[1], 1))
    o.close()


def primvar_layer(land_usd, masks_by_tile, path):
    """weather_<mask> on every land mesh whose rock primvar is the raster's, point for point."""
    from pxr import Usd, Sdf, Vt
    st = Usd.Stage.Open(land_usd)
    lay = Sdf.Layer.CreateNew(path)
    lay.defaultPrim = "World"
    lay.pseudoRoot.SetInfo("metersPerUnit", 1.0)
    lay.pseudoRoot.SetInfo("upAxis", "Y")
    done = []
    for prim in st.Traverse():
        if prim.GetTypeName() != "Mesh":
            continue
        rk = prim.GetAttribute("primvars:rock")
        v = rk.Get() if rk else None
        if v is None:
            continue
        v = np.asarray(v, np.float32)
        hit = None
        for tile, (masks, rock, win) in masks_by_tile.items():
            if v.size == rock.size and np.allclose(v, rock.ravel(), atol=1e-3):
                hit = (tile, {k: a.ravel() for k, a in masks.items()}, "points")
                break
        if hit is None:
            # the mesh's points are not the raster's: sample each mask at the points' place
            # (world x east, z north; rows north first), when nearly all of them lie on a tile
            from pxr import UsdGeom
            P = np.asarray(UsdGeom.Mesh(prim).GetPointsAttr().Get(), float)
            xf = np.array(UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(0), float)
            P = P @ xf[:3, :3] + xf[3, :3]
            x, z = P[:, 0], -P[:, 2]
            for tile, (masks, rock, win) in masks_by_tile.items():
                x0, z0, size = win["x0"], win["z0"], win["size"]
                inside = (x >= x0) & (x <= x0 + size) & (z >= z0) & (z <= z0 + size)
                if inside.mean() < 0.98:
                    continue
                cell = size / (rock.shape[0] - 1)
                r, c = (z0 + size - z) / cell, (x - x0) / cell
                hit = (tile, {k: K.bilinear(a, r, c) for k, a in masks.items()}, f"sampled ({inside.mean():.3f} inside)")
                break
        if hit is None:
            continue
        tile, vals, how = hit
        for anc in prim.GetPath().GetPrefixes():
            if not lay.GetPrimAtPath(anc):
                K._prim(lay, anc, spec="over")
        sp = lay.GetPrimAtPath(prim.GetPath())
        for k, a in vals.items():
            K._attr(sp, f"primvars:weather_{k}", Sdf.ValueTypeNames.FloatArray, Vt.FloatArray.FromNumpy(np.asarray(a, np.float32)), interp="vertex")
        done.append((str(prim.GetPath()), tile, how))
    lay.Save()
    return done


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", default=K.MASTER)
    ap.add_argument("--land", nargs="+", required=True, help="land folders with meta.json and the masks, relative to master")
    ap.add_argument("--usd", default=None, help="the land.usd whose meshes get the primvars")
    ap.add_argument("--version", default="v001")
    ap.add_argument("--primvars", action="store_true")
    ap.add_argument("--publish", action="store_true")
    a = ap.parse_args(argv)
    t0 = time.time()
    R = json.load(open(K.RECIPE))
    rl = R["land"]
    seed = int(R["seed"])
    wind = json.load(open(R["wind"]["file"]))
    toward = float(wind["region"]["toward"])
    name = a.land[0].replace("\\", "/").strip("/").replace("land/", "").replace("/", "-")
    out = os.path.join(a.master, "weathering", "out", "land", name, a.version)
    if os.path.exists(os.path.join(out, "meta.json")):
        raise SystemExit(f"{out} is published already: take the next version")
    os.makedirs(out, exist_ok=True)
    allmeta = dict(version=a.version, land=a.land, windToward=toward, recipe=rl, tiles={},
                   suggest=dict(varnishMultiply=R["canyon"]["walls"]["varnishTint"], dustColour=R["canyon"]["walls"]["dustColour"],
                                streakMultiply=[0.6, 0.55, 0.5], driftAlbedo="surfaces/wash_sand_rippled",
                                note="surfaces mixes these over its clean looks; the colours are suggestions, theirs to set"))
    by_tile = {}
    for k, folder in enumerate(a.land):
        masks, meta, stats = wear(os.path.join(a.master, folder), rl, toward, seed + 101 * k)
        sub = os.path.join(out, "near") if k else out
        os.makedirs(sub, exist_ok=True)
        for m, arr in masks.items():
            np.save(os.path.join(sub, f"{m}.npy"), arr.astype(np.float32))
            write_exr(os.path.join(sub, f"{m}.exr"), arr)
        allmeta["tiles"][folder] = dict(folder=os.path.relpath(sub, out).replace("\\", "/"), window=meta["window"], samples=meta["samples"],
                                        rows="row 0 north, column 0 west, corner-aligned (the land's own)", stats=stats)
        rock = np.load(os.path.join(a.master, folder, "rock.npy")).astype(np.float32)
        by_tile[folder] = (masks, rock, meta["window"])
        log(f"{folder}: {stats}")
    if a.primvars:
        usd = os.path.join(a.master, a.usd or os.path.join(a.land[0], "land.usd"))
        done = primvar_layer(usd, by_tile, os.path.join(out, "wear.usdc"))
        allmeta["primvars"] = dict(usd=os.path.relpath(usd, a.master).replace("\\", "/"), layer="wear.usdc", meshes=done)
        log(f"primvars on {done}")
    allmeta["seconds"] = round(time.time() - t0, 1)
    json.dump(allmeta, open(os.path.join(out, "meta.json"), "w"), indent=1)
    if a.publish:
        cj = os.path.join(a.master, "weathering", "out", "land", name, "current.json")
        with open(cj + ".new", "w") as f:
            json.dump({"version": a.version, "path": f"{a.version}/", "layer": f"{a.version}/wear.usdc" if a.primvars else None}, f)
        os.replace(cj + ".new", cj)
        log(f"published {cj}")
    log(f"done in {allmeta['seconds']} s -> {out}")


if __name__ == "__main__":
    main()
