"""Land -> browser tiles: the heartland as a quadtree of 16-bit height tiles, their normals and the masks.

    python scripts/tatooine/port/land_tiles.py [--out <dir>]  (default <shared>/web/land/<region>-<mouth>)
        [--region <land/region dir>] [--mouth <land/mouth-v3 dir>] [--wear <weathering/out/land/mouth-v3-vNNN>]

Reads the published pointers (current.json) of land/region and land/mouth-v3 in the shared folder, so a new version
of either is ported by running this again. The frame is the land's own (docs/worldmaking/port-to-web.md):
the chart about lat 33.6, lon 8.0 on the 5,232.5 km sphere, x east, z true north in metres of arc, heights radial in
metres over the datum, rows north first. Nothing here bends the land; the engine bends the chart onto the sphere
(site-terrain: src/tatooine/land/curve.js).

The quadtree. Root: a square of 32,768 m centred on the chart's origin. Level L has 2^L tiles a side, each
256 cells (257 samples, the last row and column shared with the neighbour so tiles agree on a seam to the bit):
step = 128 / 2^L metres: L5 4 m (the region's own), L7 1 m (the mouth's own), L0 128 m. Region levels are
L0..L5 over the region's window; the canyon mouth adds L6 (2 m) and L7 (1 m) over its window, brought to the
region at its border by a feather of FEATHER_M so the two datasets never leave a step.

    <out>/manifest.json            chart, root, levels, per-tile min/max, the measured seam steps, sha256 of every file
    <out>/h/<L>/<tx>_<ty>.u16      257*257 little-endian uint16: metres = lo + v * (hi - lo) / 65535 (lo, hi in the manifest)
    <out>/n/<L>/<tx>_<ty>.png      256 x 256 RGB normals (x east, y up, z north) packed (n + 1) / 2, texel k at sample k
    <out>/m/mouth_s0.png, _s1.png, _d.png     the mouth's masks at 1 m (2048^2): see MASKS
    <out>/m/region_s0.png, _s1.png, _d.png    the region's masks at 8 m (3072^2)
"""

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master"))
ROOT_M = 32768.0
CELLS = 256
FEATHER_M = 48.0
# the masks the ground's colour and relief are mixed from: R, G, B, A of each texture (0..1 as 8 bits)
MASKS = {
    "s0": ["rock", "pavement", "gravel", "sand"],
    "s1": ["silt", "talus", "ledge", "varnish"],
    "d": ["deposit", "fresh", "shelter", "bed"],  # bed: the rock bed's index / 16
}


def pointer(d: Path) -> Path:
    cur = d / "current.json"
    if cur.exists():
        return d / json.loads(cur.read_text())["version"]
    return d


def tent(a, s):
    """Separable tent of half-width s samples, edges extended (s = 1: the identity)."""
    if s == 1:
        return a
    k = np.concatenate([np.arange(1, s + 1), np.arange(s - 1, 0, -1)]).astype(np.float64)
    k /= k.sum()
    pad = s - 1
    out = a.astype(np.float64)
    for axis in (0, 1):
        p = np.pad(out, [(pad, pad) if i == axis else (0, 0) for i in range(2)], mode="edge")
        acc = np.zeros_like(out)
        for i, w in enumerate(k):
            sl = [slice(None), slice(None)]
            sl[axis] = slice(i, i + out.shape[axis])
            acc += w * p[tuple(sl)]
        out = acc
    return out


def normals(h, step):
    gy, gx = np.gradient(h, step)  # rows run south, so d/drow is minus d/dnorth
    n = np.stack([-gx, np.ones_like(h), gy], axis=-1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def stitch(region: Path, name: str, fill=0.0):
    """The nine 2049^2 tiles as one 6145^2 raster, row 0 north, tile (i, k): i west to east, k south to north."""
    full = np.full((6145, 6145), fill, np.float32)
    for i in range(3):
        for k in range(3):
            a = np.load(region / "tiles" / f"t_{i}_{k}" / f"{name}.npy", mmap_mode="r")
            r0, c0 = (2 - k) * 2048, i * 2048
            full[r0:r0 + 2049, c0:c0 + 2049] = a
    return full


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=None, help="default: <shared>/web/land/<region version>-<mouth version>")
    ap.add_argument("--region", default=str(SHARED / "land" / "region"))
    ap.add_argument("--mouth", default=str(SHARED / "land" / "mouth-v3"))
    ap.add_argument("--wear", default=None)
    a = ap.parse_args()
    region, mouth = pointer(Path(a.region)), pointer(Path(a.mouth))
    out = Path(a.out) if a.out else web.version_dir("land", f"{region.name}-{mouth.name}")
    rmeta = json.loads((region / "meta.json").read_text())
    mmeta = json.loads((mouth / "meta.json").read_text())
    rw, mw = rmeta["window"], mmeta["window"]
    assert rw["sizeX"] == 24576.0 and rw["x0"] == -12288.0 and rmeta["cell"] == 4.0
    assert mw["x0"] == int(mw["x0"]) and mmeta["cell"] == 1.0, "the mouth must sit on whole metres to line up with the 1 m grid"
    log = lambda *s: print(*s, flush=True)

    log("region", region, "mouth", mouth)
    RH = stitch(region, "height")
    # tiles agree on their seams (a south tile's top row is the north tile's bottom row)
    for k in range(2):
        for i in range(3):
            lo = np.load(region / "tiles" / f"t_{i}_{k}" / "height.npy", mmap_mode="r")[0]
            hi = np.load(region / "tiles" / f"t_{i}_{k + 1}" / "height.npy", mmap_mode="r")[-1]
            assert np.abs(lo - hi).max() < 1e-3, "region tiles disagree across a seam"
    MH = np.load(mouth / "height.npy").astype(np.float32)
    n_m = MH.shape[0]

    # the mouth's window in the 1 m grid and a raster of it with a margin to the next whole L6 tile
    tile1 = CELLS * 2.0  # the L6 tile (512 m): both mouth levels then start on a tile line
    gx0 = np.floor((mw["x0"] + ROOT_M / 2) / tile1) * tile1 - ROOT_M / 2
    gz1 = np.ceil((mw["z0"] + mw["size"] + ROOT_M / 2) / tile1) * tile1 - ROOT_M / 2
    gx1 = np.ceil((mw["x0"] + mw["size"] + ROOT_M / 2) / tile1) * tile1 - ROOT_M / 2
    gz0 = np.floor((mw["z0"] + ROOT_M / 2) / tile1) * tile1 - ROOT_M / 2
    nx, nz = int(gx1 - gx0) + 1, int(gz1 - gz0) + 1
    xs = gx0 + np.arange(nx)
    zs = gz1 - np.arange(nz)  # row 0 north
    X, Z = np.meshgrid(xs, zs)
    # region at (x, z): row = (12288 - z) / 4 from the north edge, col = (x + 12288) / 4
    reg_up = map_coordinates(RH, [(12288 - Z) / 4, (X + 12288) / 4], order=3, mode="nearest").astype(np.float32)
    mc, mr = X - mw["x0"], (mw["z0"] + mw["size"]) - Z
    inside = (mc >= 0) & (mc <= mw["size"]) & (mr >= 0) & (mr <= mw["size"])
    mouth_at = map_coordinates(MH, [np.clip(mr, 0, n_m - 1), np.clip(mc, 0, n_m - 1)], order=1).astype(np.float32)
    edge = np.minimum.reduce([mc, mw["size"] - mc, mr, mw["size"] - mr])
    w = np.where(inside, smoothstep(edge / FEATHER_M), 0.0).astype(np.float32)
    B = reg_up * (1 - w) + mouth_at * w
    step_in = np.abs(mouth_at - reg_up)[inside & (edge < 2)]
    seam = {"mouth_vs_region_at_the_window_edge_m": {"mean": float(step_in.mean()), "max": float(step_in.max())},
            "feather_m": FEATHER_M}
    log("mouth window", gx0, gz0, gx1, gz1, "edge disagreement m", seam["mouth_vs_region_at_the_window_edge_m"])

    allh = [float(RH.min()), float(RH.max()), float(B.min()), float(B.max())]
    manifest = {
        "id": f"tatooine-heartland-{rmeta['id']}+{mmeta['id']}",
        "chart": rmeta["chart"], "root_m": ROOT_M, "tile_cells": CELLS, "samples": CELLS + 1,
        "row0": "north", "x": "east", "z": "north, metres of arc from the chart's origin",
        "region": {"version": region.name, "window": rw}, "mouth": {"version": mouth.name, "window": mw, "grid": [gx0, gz0, gx1, gz1]},
        "height_range_m": [min(allh), max(allh)], "bits": 16, "levels": [], "tiles": {}, "seams": seam, "files": {},
        "normals": "texel k holds the normal at sample k: sample the mosaic at (p / step + 0.5) / texels",
    }
    sha = hashlib.sha256

    def put(path: Path, data: bytes):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        manifest["files"][str(path.relative_to(out)).replace("\\", "/")] = [len(data), sha(data).hexdigest()[:16]]

    def write_level(L, grid, x_first, z_first, step, tiles_xy):
        """grid: float raster whose sample (r, c) is at x = x_first + c*step, z = z_first - r*step (row 0 north)."""
        nrm = np.round((normals(grid, step) * 0.5 + 0.5) * 255).astype(np.uint8)
        tile_m = CELLS * step
        n_tiles = 2 ** L
        for tx, ty in tiles_xy:
            x0 = -ROOT_M / 2 + tx * tile_m
            z1 = ROOT_M / 2 - ty * tile_m
            c0, r0 = int(round((x0 - x_first) / step)), int(round((z_first - z1) / step))
            tile = grid[r0:r0 + CELLS + 1, c0:c0 + CELLS + 1]
            if tile.shape != (CELLS + 1, CELLS + 1):  # at the raster's edge: the last sample goes on
                tile = np.pad(tile, [(0, CELLS + 1 - tile.shape[0]), (0, CELLS + 1 - tile.shape[1])], mode="edge")
            lo, hi = float(tile.min()), float(tile.max())
            q = np.round((tile - lo) / max(hi - lo, 1e-6) * 65535).astype("<u2")
            put(out / "h" / str(L) / f"{tx}_{ty}.u16", q.tobytes())
            ntile = nrm[r0:r0 + CELLS, c0:c0 + CELLS]
            if ntile.shape[:2] != (CELLS, CELLS):
                ntile = np.pad(ntile, [(0, CELLS - ntile.shape[0]), (0, CELLS - ntile.shape[1]), (0, 0)], mode="edge")
            from io import BytesIO
            b = BytesIO()
            Image.fromarray(ntile).save(b, format="PNG", optimize=True)
            put(out / "n" / str(L) / f"{tx}_{ty}.png", b.getvalue())
            manifest["tiles"][f"{L}/{tx}_{ty}"] = [round(lo, 4), round(hi, 4)]
        manifest["levels"].append({"level": L, "step_m": step, "tile_m": tile_m, "tiles_per_side": n_tiles, "count": len(tiles_xy)})

    # region levels: L5 4 m (the region's own) and every tent-filtered level above it
    for L in range(5, -1, -1):
        stride = 2 ** (5 - L)
        step = 4.0 * stride
        g = (tent(RH, stride) if stride > 1 else RH)[::stride, ::stride] if stride > 1 else RH
        # region window starts at x = -12288, z = 12288
        tiles = [(tx, ty) for ty in range(2 ** L) for tx in range(2 ** L)
                 if -ROOT_M / 2 + tx * CELLS * step < 12288 and -ROOT_M / 2 + (tx + 1) * CELLS * step > -12288
                 and ROOT_M / 2 - ty * CELLS * step > -12288 and ROOT_M / 2 - (ty + 1) * CELLS * step < 12288]
        # the region does not start on a tile line at the coarse levels: pad the raster with its edge
        gx_first, gz_first = -12288.0, 12288.0
        pad_c = int(round((gx_first - (-ROOT_M / 2)) / step)) % CELLS
        pad_r = int(round(((ROOT_M / 2) - gz_first) / step)) % CELLS
        if pad_c or pad_r:
            g = np.pad(g, [(pad_r, CELLS + 1), (pad_c, CELLS + 1)], mode="edge")
            gx_first -= pad_c * step
            gz_first += pad_r * step
        else:
            g = np.pad(g, [(0, CELLS + 1), (0, CELLS + 1)], mode="edge")
        write_level(L, g, gx_first, gz_first, step, tiles)
        log("level", L, "step", step, "tiles", len(tiles))

    # the mouth's levels: L7 (1 m), L6 (2 m), over its whole-tile window
    for L, stride in ((7, 1), (6, 2)):
        step = float(stride)
        g = (tent(B, stride)[::stride, ::stride] if stride > 1 else B)
        tile_m = CELLS * step
        txs = range(int((gx0 + ROOT_M / 2) // tile_m), int(np.ceil((gx1 + ROOT_M / 2) / tile_m)))
        tys = range(int((ROOT_M / 2 - gz1) // tile_m), int(np.ceil((ROOT_M / 2 - gz0) / tile_m)))
        g = np.pad(g, [(0, CELLS + 1), (0, CELLS + 1)], mode="edge")
        write_level(L, g, gx0, gz1, step, [(tx, ty) for ty in tys for tx in txs])
        log("level", L, "step", step, "tiles", len(manifest["tiles"]))

    # masks as mosaics: the mouth at 1 m, the region at 8 m (3072^2)
    wear = {}
    if a.wear:
        for nm in ("dust", "drift", "streak"):
            f = Path(a.wear) / f"{nm}.npy"
            if f.exists():
                wear[nm] = f
    def pack(get, size, which):
        names = MASKS[which]
        chans = []
        for nm in names:
            v = get(nm)
            if nm == "bed":
                v = v / 16.0
            chans.append(np.round(np.clip(v, 0, 1) * 255).astype(np.uint8))
        return np.stack(chans, axis=-1)

    def mouth_get(nm):
        f = mouth / f"{nm}.npy"
        return np.load(f)[:-1, :-1].astype(np.float32) if f.exists() else np.zeros((n_m - 1, n_m - 1), np.float32)

    def region_get(nm):
        f = region / "tiles" / "t_0_0" / f"{nm}.npy"
        if not f.exists():
            return np.zeros((3072, 3072), np.float32)
        full = stitch(region, nm)[:-1, :-1]
        return full.reshape(3072, 2, 3072, 2).mean(axis=(1, 3))

    from io import BytesIO
    for place, get in (("mouth", mouth_get), ("region", region_get)):
        for which in MASKS:
            arr = pack(get, None, which)
            b = BytesIO()
            Image.fromarray(arr, "RGBA").save(b, format="PNG", optimize=True)
            put(out / "m" / f"{place}_{which}.png", b.getvalue())
        log("masks", place)
    manifest["masks"] = MASKS
    manifest["mask_mosaics"] = {"mouth": {"texels": n_m - 1, "step_m": 1.0, "x0": mw["x0"], "z1": mw["z0"] + mw["size"]},
                                "region": {"texels": 3072, "step_m": 8.0, "x0": -12288.0, "z1": 12288.0}}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
    total = sum(v[0] for v in manifest["files"].values())
    if not a.out:
        web.publish("land", out.name, {"manifest": "manifest.json", "tiles": len(manifest["tiles"]), "bytes": total, "region": region.name, "mouth": mouth.name})
    log(f"{len(manifest['tiles'])} tiles, {len(manifest['files'])} files, {total / 1e6:.1f} MB under {out}")


if __name__ == "__main__":
    main()
