"""Physics layer for any tile on the planet: the ground material under each cell, and what it does.

Entry point for tat-planet's tile tool (and the heartland):

    from tile_physics import physics_layer
    layer = physics_layer(heights, cell_m, masks, area=None, materials=None)

heights  2-D float array, metres (radial, any datum); only used for slope.
cell_m   cell size in metres (the tile's resolution: 2000, 125, 4, 1 ...).
masks    dict name -> 2-D float array 0..1, same shape. Known names are those of
         materials.json surfaceMap.masks (sand, silt, pavement, gravel, deposit, fresh, rock,
         ledge, talus, salt, dunes, sand_cover, wet). Unknown names are ignored; missing ones are 0.
area     optional 2-D int/str province map or None (not needed: masks carry it).
materials optional parsed materials.json; default physics/materials.json under TAT_SHARED.

Returns a dict of 2-D arrays, same shape:
  material   uint8 index into MATERIALS (the order is fixed; see layer['materials'])
  friction, restitution, rolling   rigid physics material per cell (for RBD and Astra)
  sinkPersonM  Bekker sinkage of a walking 80 kg person (0 where a crust holds or rock)
  dust, scatter, splash   emission strengths 0..1 (physics/particles presets scale by these)
plus 'materials' (the name list) and 'version'.

Pure numpy, deterministic, no Houdini: the same call works in hython, plain python and
offline for Astra's tiles. Slope over reposeDeg + 10 turns loose ground to rock (nothing loose
stays on a cliff). Mud rings round vaporators are laid separately (stamps), not here.
"""
import json
import os

import numpy as np

MATERIALS = ["sand", "dune_sand", "gravel", "hardpan", "salt_crust", "mud", "rock"]
SHARED = os.environ.get("TAT_SHARED", r"C:/Users/tilak/tatooine-master")


def _load(materials):
    if materials is None:
        with open(os.path.join(SHARED, "physics", "materials.json"), encoding="utf-8") as f:
            materials = json.load(f)
    return materials


def _sink_person(mat, loads):
    b = mat.get("bekker")
    if not b:
        return 0.0
    L = loads["person"]
    p = L["massKg"] * 9.81 * L["peakFactor"] / L["contacts"] / L["contactAreaM2"] / 1000.0
    crust = mat.get("crust")
    if crust and p < crust["breakKPa"]:
        return 0.0
    z = (p / (b["kc"] / L["bM"] + b["kphi"])) ** (1.0 / b["n"])
    z = min(z, mat.get("layerDepthM", 1e9))
    return float(min(z, 0.5))


def physics_layer(heights, cell_m, masks, area=None, materials=None):
    M = _load(materials)
    mats, smap = M["materials"], M["surfaceMap"]
    h = np.asarray(heights, dtype=np.float64)
    shape = h.shape
    # winner per cell: largest mask weight, ties to higher priority (priority * 1e-3 breaks ties)
    best = np.full(shape, -1.0)
    idx = np.full(shape, MATERIALS.index(smap.get("default", "sand")), dtype=np.uint8)
    for name, spec in smap["masks"].items():
        m = masks.get(name)
        if m is None:
            continue
        score = np.asarray(m, dtype=np.float64) + spec["priority"] * 1e-3
        score = np.where(np.asarray(m) > 0.05, score, -1.0)
        win = score > best
        best = np.where(win, score, best)
        idx = np.where(win, MATERIALS.index(spec["material"]), idx).astype(np.uint8)
    # slope: loose ground does not stay steeper than repose + 10 deg
    gy, gx = np.gradient(h, cell_m)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    rock = MATERIALS.index("rock")
    for k, name in enumerate(MATERIALS):
        if name == "rock":
            continue
        idx = np.where((idx == k) & (slope > mats[name]["reposeDeg"] + 10), rock, idx).astype(np.uint8)
    out = {"materials": MATERIALS, "version": M.get("version", "v001"), "material": idx}
    tables = {
        "friction": [mats[n]["rigid"]["friction"] for n in MATERIALS],
        "restitution": [mats[n]["rigid"]["restitution"] for n in MATERIALS],
        "rolling": [mats[n]["rigid"]["rolling"] for n in MATERIALS],
        "sinkPersonM": [_sink_person(mats[n], M["loads"]) for n in MATERIALS],
        "dust": [mats[n]["emit"].get("dust", 0.0) for n in MATERIALS],
        "scatter": [mats[n]["emit"].get("scatter", 0.0) for n in MATERIALS],
        "splash": [mats[n]["emit"].get("splash", 0.0) for n in MATERIALS],
    }
    for key, vals in tables.items():
        out[key] = np.asarray(vals, dtype=np.float32)[idx]
    return out


def main():
    import argparse
    ap = argparse.ArgumentParser(description="physics layer for one tile: heights.npy + mask .npy files -> layer .npy files")
    ap.add_argument("--heights", required=True)
    ap.add_argument("--cell", type=float, required=True)
    ap.add_argument("--masks", required=True, help="folder of <mask>.npy")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    h = np.load(a.heights)
    masks = {os.path.splitext(f)[0]: np.load(os.path.join(a.masks, f))
             for f in os.listdir(a.masks) if f.endswith(".npy") and f != os.path.basename(a.heights)}
    masks = {k: v for k, v in masks.items() if getattr(v, "shape", None) == h.shape}
    L = physics_layer(h, a.cell, masks)
    os.makedirs(a.out, exist_ok=True)
    for k, v in L.items():
        if isinstance(v, np.ndarray):
            np.save(os.path.join(a.out, "physics_%s.npy" % k), v)
    with open(os.path.join(a.out, "physics.json"), "w") as f:
        json.dump({"materials": L["materials"], "version": L["version"], "cellM": a.cell,
                   "counts": {n: int((L["material"] == i).sum()) for i, n in enumerate(L["materials"])}}, f, indent=1)
    print("physics layer:", a.out)


if __name__ == "__main__":
    main()
