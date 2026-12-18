"""The land's baked light, tile for tile with the height tiles: sky visibility, ambient occlusion and the bent normal.

    python scripts/tatooine/port/land/light_tiles.py [--land <web/land/<version>>] [--out <dir>] [--levels 7,6,5,...]

Reads the height tiles web-port's land_tiles.py wrote (manifest.json, h/<L>/<tx>_<ty>.u16) and bakes each level on
the very heights the ground draws, so the shading sits where the ground is. The bake is the height-field one the hero
patch's maps came from (scripts/houdini/tatooine/light_data.py: exact horizons along 32 grid directions, the sky view
factor of Dozier and Frew, the bent normal as the open sky's mean direction, and occlusion within 2 m and 50 m above
the tangent plane). A level finer than the region's 4 m gets 1,000 m of the region's land round it, so its horizons
run past its own edge.

    <out>/manifest.json         which tiles, the channels and how they were made
    <out>/l/<L>/<tx>_<ty>.png   257 x 257 RGBA8, sample k at texel k (the height tile's own grid):
                                R sky visibility, G ambient occlusion (ao2 x ao50),
                                B, A the bent normal's east and north parts as (v + 1) / 2 (up = sqrt(1 - e^2 - n^2))

Default out: <shared>/web/land-light/<the land's version>/, then a row in web/manifest.json.
"""

import argparse
import json
import os
import sys
import time
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[3] / "houdini" / "tatooine"))
import light_data  # noqa: E402

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master"))
PAD_M = 1000.0


def clusters(keys):
    """A level's tiles in groups that touch (8 neighbours), so windows far apart (the heartland's film places) are baked
    one by one and never as one raster over the whole region."""
    from scipy.ndimage import label

    txy = np.array([[int(v) for v in k.split("/")[1].split("_")] for k in keys])
    lo = txy.min(0)
    grid = np.zeros(tuple(txy.max(0) - lo + 1), bool)
    grid[txy[:, 0] - lo[0], txy[:, 1] - lo[1]] = True
    lab, n = label(grid, structure=np.ones((3, 3)))
    ids = lab[txy[:, 0] - lo[0], txy[:, 1] - lo[1]]
    return [[k for k, i in zip(keys, ids) if i == j] for j in range(1, n + 1)]


def load_level(land: Path, man: dict, L: int, keys=None):
    """The level's tiles (or the given ones) as one raster, row 0 north, and where its first sample sits (x west edge,
    z north edge)."""
    root, cells = man["root_m"], man["tile_cells"]
    keys = keys if keys is not None else [k for k in man["tiles"] if int(k.split("/")[0]) == L]
    if not keys:
        return None
    txy = np.array([[int(v) for v in k.split("/")[1].split("_")] for k in keys])
    tx0, ty0 = txy.min(0)
    tx1, ty1 = txy.max(0)
    step = root / (2 ** L * cells)
    ras = np.full(((ty1 - ty0 + 1) * cells + 1, (tx1 - tx0 + 1) * cells + 1), np.nan, np.float32)
    for k, (tx, ty) in zip(keys, txy):
        lo, hi = man["tiles"][k]
        v = np.fromfile(land / "h" / str(L) / f"{tx}_{ty}.u16", "<u2").reshape(cells + 1, cells + 1)
        r0, c0 = (ty - ty0) * cells, (tx - tx0) * cells
        ras[r0:r0 + cells + 1, c0:c0 + cells + 1] = lo + v.astype(np.float32) / 65535 * (hi - lo)
    x_first = -root / 2 + tx0 * cells * step
    z_first = root / 2 - ty0 * cells * step
    return ras, x_first, z_first, step, keys, (tx0, ty0)


def read_at(src, x, z):
    """Bilinear read of a level raster at chart points (x east, z north), clamped to its edge."""
    ras, x_first, z_first, step = src[:4]
    return light_data.bilinear_at(np.nan_to_num(ras, nan=float(np.nanmean(ras))), (z_first - z) / step, (x - x_first) / step)


def bake(h_north_first, cell, keep=None):
    """sky, ao and bent on a raster (row 0 north). keep: (r0, r1, c0, c1) of the part to return."""
    h = np.ascontiguousarray(h_north_first[::-1]).astype(np.float32)  # light_data reads rows south first
    n0, n1 = h.shape
    k = None
    if keep:
        r0, r1, c0, c1 = keep
        k = (slice(n0 - r1, n0 - r0), slice(c0, c1))
    view, bent, _, _ = light_data.sky(h, cell, k)
    dirs, _, w = light_data.directions()
    dis, djs = np.array([d[0] for d in dirs]), np.array([d[1] for d in dirs])
    share = (w / w.sum()).astype(np.float64)
    r2 = max(2.0, 1.5 * cell) * 1.5
    eight = [i for i, d in enumerate(dirs) if max(abs(d[0]), abs(d[1])) == 1]
    # the occlusion only needs its own radius round the kept part
    m = int(np.ceil(75.0 / cell)) + 2
    if k:
        a0, a1 = max(k[0].start - m, 0), min(k[0].stop + m, n0)
        b0, b1 = max(k[1].start - m, 0), min(k[1].stop + m, n1)
    else:
        a0, a1, b0, b1 = 0, n0, 0, n1
    hs = np.ascontiguousarray(h[a0:a1, b0:b1])
    gz, gx = (g.astype(np.float32) for g in np.gradient(hs, cell))
    ao2 = light_data.near_occlusion(hs, gx, gz, dis[eight], djs[eight], np.full(8, 1 / 8), cell, r2)
    ao50 = light_data.near_occlusion(hs, gx, gz, dis, djs, share, cell, 75.0)
    if k:
        sl = (slice(k[0].start - a0, k[0].stop - a0), slice(k[1].start - b0, k[1].stop - b0))
        ao2, ao50 = ao2[sl], ao50[sl]
    flip = lambda q: np.ascontiguousarray(q[::-1])
    return flip(view), flip(ao2 * ao50), flip(bent[0]), flip(bent[1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--land", default=None, help="a web/land/<version> folder (default: web/manifest.json's land)")
    ap.add_argument("--out", default=None)
    ap.add_argument("--levels", default=None, help="comma list (default: every level)")
    a = ap.parse_args()
    if a.land:
        land = Path(a.land)
    else:
        wm = json.loads((SHARED / "web" / "manifest.json").read_text())
        land = SHARED / "web" / wm["parts"]["land"]["path"]
    man = json.loads((land / "manifest.json").read_text())
    out = Path(a.out) if a.out else SHARED / "web" / "land-light" / land.name
    cells = man["tile_cells"]
    levels = sorted({int(k.split("/")[0]) for k in man["tiles"]}, reverse=True)
    if a.levels:
        levels = [int(v) for v in a.levels.split(",")]
    region_L = min((lv["level"] for lv in man["levels"] if lv["step_m"] == 4.0), default=None)
    region = load_level(land, man, region_L) if region_L is not None else None
    log = lambda *s: print(*s, flush=True)
    made = {"made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "land": str(land).replace("\\", "/"),
            "land_id": man.get("id"), "script": "scripts/tatooine/port/land/light_tiles.py (light_data.py's bake)",
            "png": "257 x 257 RGBA8, sample k at texel k: R sky visibility, G occlusion (ao2 x ao50), B bent east, A bent north ((v + 1) / 2)",
            "frame": "the chart's: x east, z north; rows north first", "tiles": [], "levels": {}}
    for L in levels:
        t0 = time.time()
        level_keys = [k for k in man["tiles"] if int(k.split("/")[0]) == L]
        if not level_keys:
            continue
        stats = []
        for group in clusters(level_keys):
            stats.append(bake_group(land, man, L, group, region, cells, out, made))
        n = sum(s[0] for s in stats)
        made["levels"][str(L)] = {"step_m": man["root_m"] / (2 ** L * cells), "tiles": n, "groups": len(stats),
                                  "sky_mean": round(sum(s[0] * s[1] for s in stats) / n, 4),
                                  "ao_mean": round(sum(s[0] * s[2] for s in stats) / n, 4), "seconds": round(time.time() - t0, 1)}
        log("level", L, "tiles", n, "groups", len(stats), f"{time.time() - t0:.0f}s", made["levels"][str(L)])
    out.mkdir(parents=True, exist_ok=True)
    (out / "manifest.json").write_text(json.dumps(made, indent=1))
    if not a.out:
        wm_path = SHARED / "web" / "manifest.json"
        wm = json.loads(wm_path.read_text())
        wm["parts"]["land-light"] = {"version": land.name, "path": f"land-light/{land.name}", "made": made["made"],
                                     "files": ["manifest.json", "l/<L>/<tx>_<ty>.png"], "for": f"land/{land.name}"}
        tmp = wm_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(wm, indent=1))
        os.replace(tmp, wm_path)
    log(f"{len(made['tiles'])} light tiles under {out}")


def bake_group(land, man, L, group, region, cells, out, made):
    """Bakes one group of a level's tiles and writes their light tiles. Returns (tiles, sky mean, ao mean)."""
    ras, x_first, z_first, step, keys, (tx0, ty0) = load_level(land, man, L, group)
    keep = None
    if region is not None and step < 4.0:
        p = int(PAD_M / step)
        n0, n1 = ras.shape
        xs = x_first + (np.arange(-p, n1 + p)) * step
        zs = z_first - (np.arange(-p, n0 + p)) * step
        X, Z = np.meshgrid(xs, zs)
        big = read_at(region, X, Z).astype(np.float32)
        inner = big[p:p + n0, p:p + n1]
        big[p:p + n0, p:p + n1] = np.where(np.isnan(ras), inner, ras)
        ras, keep = big, (p, p + n0, p, p + n1)
    else:
        ras = np.where(np.isnan(ras), np.nanmean(ras), ras).astype(np.float32)
    view, ao, be, bn = bake(ras, step, keep)
    for k in keys:
        tx, ty = (int(v) for v in k.split("/")[1].split("_"))
        r0, c0 = (ty - ty0) * cells, (tx - tx0) * cells
        sl = (slice(r0, r0 + cells + 1), slice(c0, c0 + cells + 1))
        px = np.stack([light_data.to8(view[sl], 0, 1), light_data.to8(ao[sl], 0, 1),
                       light_data.to8(be[sl], -1, 1), light_data.to8(bn[sl], -1, 1)], -1)
        f = out / "l" / str(L) / f"{tx}_{ty}.png"
        f.parent.mkdir(parents=True, exist_ok=True)
        b = BytesIO()
        Image.fromarray(px, "RGBA").save(b, format="PNG", optimize=True)
        f.write_bytes(b.getvalue())
        made["tiles"].append(k)
    return len(keys), float(view.mean()), float(ao.mean())


if __name__ == "__main__":
    main()
