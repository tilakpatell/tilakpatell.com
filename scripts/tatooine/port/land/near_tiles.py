"""The 0.25 m land near the cameras (land/mouth-v3/<version>/near) as two finer levels of the web land, with its light
and its masks.

    python scripts/tatooine/port/land/near_tiles.py [--land <web/land/<version>>] [--light <web/land-light/<version>>]
        [--near <land/mouth-v3/<version>/near>] [--no-publish]

Defaults: the land and land-light web/manifest.json names, and the near window of the mouth version that land was made
from. Writes a new version beside the base, <base>-near-<mouth version>, in web/land/ and web/land-light/: every file
of the base hard-linked, the new ones added, then publishes both (web.py).

    L8 (0.5 m, 128 m tiles) and L9 (0.25 m, 64 m tiles) over every tile the near window touches, the same format as
    land_tiles.py (h/<L>/<tx>_<ty>.u16, n/<L>/<tx>_<ty>.png). Outside the window a tile holds the 1 m level (L7) as
    the ground draws it (terrain.js: Catmull-Rom, clamped at each tile's edge), so the levels meet without a step;
    inside it the near land, feathered over its last FEATHER_M (the near land already eases into the 1 m tile over 16 m).
    Light (light_tiles.py's format): R sky visibility and B, A the bent normal from L7's light, read bilinearly (the
    horizons are hundreds of metres long and the 1 m bake ran 1 km past its edge); G the occlusion, ao2 baked on the
    level's own heights (radius 3 m, the same as at 1 m) times ao50 baked on L7's heights.
    Masks: m/near_{s0,s1,d}.png, the near window's at 0.25 m (2048^2), as mask_mosaics.near.
"""

import argparse
import hashlib
import json
import os
import sys
import time
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE.parents[3] / "houdini" / "tatooine"))
import light_data  # noqa: E402
import web  # noqa: E402
from land_tiles import MASKS, normals, smoothstep, tent  # noqa: E402

SHARED = web.SHARED
FEATHER_M = 8.0
COARSE = 7  # the 1 m level the near land sits in
LEVELS = ((9, 0.25), (8, 0.5))
PAD_M = 8.0  # round the tiles, for the 3 m occlusion
AO50_PAD_M = 80.0


def cr_weights(t):
    t2, t3 = t * t, t * t * t
    return (-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2)


def level_tiles(land: Path, man: dict, L: int):
    """{(tx, ty): 257^2 metres} of one level."""
    cells = man["tile_cells"]
    out = {}
    for k, (lo, hi) in man["tiles"].items():
        lv, rest = k.split("/")
        if int(lv) != L:
            continue
        tx, ty = (int(v) for v in rest.split("_"))
        v = np.fromfile(land / "h" / lv / f"{tx}_{ty}.u16", "<u2").reshape(cells + 1, cells + 1)
        out[(tx, ty)] = lo + v.astype(np.float64) / 65535 * (hi - lo)
    return out


def tile_of(root, cells, L, X, Z):
    """Each point's tile at level L and where it falls in it (u east, v south, in samples)."""
    step = root / (2 ** L * cells)
    tile_m = cells * step
    tx = np.floor((X + root / 2) / tile_m).astype(np.int64)
    ty = np.floor((root / 2 - Z) / tile_m).astype(np.int64)
    u = (X - (-root / 2 + tx * tile_m)) / step
    v = ((root / 2 - ty * tile_m) - Z) / step
    return tx, ty, u, v


def draw_at(tiles, root, cells, L, X, Z):
    """The level-L ground at chart points (x east, z north) as terrain.js draws it."""
    tx, ty, u, v = tile_of(root, cells, L, X, Z)
    out = np.full(X.shape, np.nan)
    key = tx * 100003 + ty
    for kk in np.unique(key):
        sel = key == kk
        i, j = int(tx[sel][0]), int(ty[sel][0])
        T = tiles.get((i, j))
        if T is None:
            continue
        uu, vv = u[sel], v[sel]
        c0 = np.clip(np.floor(uu), 0, cells - 1).astype(np.int64)
        r0 = np.clip(np.floor(vv), 0, cells - 1).astype(np.int64)
        wx, wz = cr_weights(uu - c0), cr_weights(vv - r0)
        acc = np.zeros(uu.shape)
        for b in range(4):
            r = np.clip(r0 + b - 1, 0, cells)
            row = np.zeros(uu.shape)
            for a in range(4):
                row += T[r, np.clip(c0 + a - 1, 0, cells)] * wx[a]
            acc += row * wz[b]
        out[sel] = acc
    return out


def stitched(tiles, cells, keys=None):
    """Tiles {(tx, ty): (cells+1)^2[...]} as one raster, row 0 north, and its first tile."""
    keys = list(keys or tiles)
    tx0, ty0 = min(k[0] for k in keys), min(k[1] for k in keys)
    tx1, ty1 = max(k[0] for k in keys), max(k[1] for k in keys)
    first = tiles[keys[0]]
    ras = np.full(((ty1 - ty0 + 1) * cells + 1, (tx1 - tx0 + 1) * cells + 1) + first.shape[2:], np.nan, np.float64)
    for (tx, ty) in keys:
        r0, c0 = (ty - ty0) * cells, (tx - tx0) * cells
        ras[r0:r0 + cells + 1, c0:c0 + cells + 1] = tiles[(tx, ty)]
    return ras, tx0, ty0


def occlusion(h_north_first, cell, radius, eight):
    """light_tiles.py's occlusion on a raster (row 0 north): within `radius`, over the 8 or the 32 directions."""
    h = np.ascontiguousarray(h_north_first[::-1]).astype(np.float32)
    dirs, _, w = light_data.directions()
    dis, djs = np.array([d[0] for d in dirs]), np.array([d[1] for d in dirs])
    gz, gx = (g.astype(np.float32) for g in np.gradient(h, cell))
    if eight:
        e = [i for i, d in enumerate(dirs) if max(abs(d[0]), abs(d[1])) == 1]
        ao = light_data.near_occlusion(h, gx, gz, dis[e], djs[e], np.full(8, 1 / 8), cell, radius)
    else:
        ao = light_data.near_occlusion(h, gx, gz, dis, djs, (w / w.sum()).astype(np.float64), cell, radius)
    return np.ascontiguousarray(ao[::-1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--land", default=None)
    ap.add_argument("--light", default=None)
    ap.add_argument("--near", default=None)
    ap.add_argument("--no-publish", action="store_true")
    a = ap.parse_args()
    log = lambda *s: print(*s, flush=True)
    wm = json.loads((web.WEB / "manifest.json").read_text())
    land = Path(a.land) if a.land else web.WEB / wm["parts"]["land"]["path"]
    light = Path(a.light) if a.light else web.WEB / wm["parts"]["land-light"]["path"]
    man = json.loads((land / "manifest.json").read_text())
    lman = json.loads((light / "manifest.json").read_text())
    mouth_version = man["mouth"]["version"]
    near = Path(a.near) if a.near else SHARED / "land" / "mouth-v3" / mouth_version / "near"
    nmeta = json.loads((near / "meta.json").read_text())
    nw = nmeta["window"]
    assert nmeta["cell"] == 0.25 and nmeta["samples"] == 2049, "the near window is 2049 samples at 0.25 m"
    root, cells = man["root_m"], man["tile_cells"]
    name = f"{land.name}-near-{near.parent.name}"
    out = web.WEB / "land" / name
    lout = web.WEB / "land-light" / name
    log("land", land, "light", light, "near", near, "->", name)

    # the new levels cover every L8 tile the window touches
    t8 = 128.0
    ax0 = np.floor((nw["x0"] + root / 2) / t8) * t8 - root / 2
    ax1 = np.ceil((nw["x0"] + nw["size"] + root / 2) / t8) * t8 - root / 2
    az0 = root / 2 - np.ceil((root / 2 - nw["z0"]) / t8) * t8
    az1 = root / 2 - np.floor((root / 2 - (nw["z0"] + nw["size"])) / t8) * t8
    log("area x", ax0, ax1, "north", az0, az1)

    coarse = level_tiles(land, man, COARSE)
    NH = np.load(near / "height.npy").astype(np.float64)
    nx1, nz1 = nw["x0"] + nw["size"], nw["z0"] + nw["size"]

    def grid(step, pad):
        xs = ax0 - pad + np.arange(int(round((ax1 - ax0 + 2 * pad) / step)) + 1) * step
        zs = az1 + pad - np.arange(int(round((az1 - az0 + 2 * pad) / step)) + 1) * step
        return np.meshgrid(xs, zs)

    # L9: the 1 m ground as drawn, the near land over it
    X, Z = grid(0.25, PAD_M)
    base9 = draw_at(coarse, root, cells, COARSE, X, Z)
    assert not np.isnan(base9).any(), "L7 does not cover the near window"
    c, r = (X - nw["x0"]) / 0.25, (nz1 - Z) / 0.25
    inside = (c >= 0) & (c <= 2048) & (r >= 0) & (r <= 2048)
    ci, ri = np.clip(np.round(c).astype(np.int64), 0, 2048), np.clip(np.round(r).astype(np.int64), 0, 2048)
    near_at = np.where(inside, NH[ri, ci], base9)
    edge = np.minimum.reduce([X - nw["x0"], nx1 - X, Z - nw["z0"], nz1 - Z])
    w = np.where(inside, smoothstep(edge / FEATHER_M), 0.0)
    R9 = base9 * (1 - w) + near_at * w
    d_edge = np.abs(near_at - base9)[inside & (edge < 1.0)]
    d_in = np.abs(near_at - base9)[inside]
    seam = {"near_vs_1m_at_the_window_edge_m": {"mean": round(float(d_edge.mean()), 4), "max": round(float(d_edge.max()), 4)},
            "near_vs_1m_inside_m": {"mean": round(float(d_in.mean()), 4), "p99": round(float(np.percentile(d_in, 99)), 4)},
            "feather_m": FEATHER_M}
    log("seam", seam)

    # L8: the near land's 0.5 m (a tent of the 0.25 m), the 1 m ground as drawn outside
    X8, Z8 = grid(0.5, PAD_M)
    base8 = draw_at(coarse, root, cells, COARSE, X8, Z8)
    near8 = tent(near_at, 2)[::2, ::2]
    w8 = w[::2, ::2]
    assert near8.shape == base8.shape
    R8 = base8 * (1 - w8) + near8 * w8
    rasters = {9: (R9, 0.25, X, Z), 8: (R8, 0.5, X8, Z8)}

    # the light: ao50 on L7's own heights, the sky and the bent normal from L7's light
    lt = {}
    for k in coarse:
        f = light / "l" / str(COARSE) / f"{k[0]}_{k[1]}.png"
        if f.exists():
            lt[k] = np.asarray(Image.open(f).convert("RGBA")).astype(np.float64) / 255
    Lras, ltx0, lty0 = stitched(lt, cells)
    step7 = root / (2 ** COARSE * cells)
    lx_first, lz_first = -root / 2 + ltx0 * cells * step7, root / 2 - lty0 * cells * step7
    need = [k for k in coarse
            if -root / 2 + k[0] * 256 * step7 < ax1 + AO50_PAD_M and -root / 2 + (k[0] + 1) * 256 * step7 > ax0 - AO50_PAD_M
            and root / 2 - k[1] * 256 * step7 > az0 - AO50_PAD_M and root / 2 - (k[1] + 1) * 256 * step7 < az1 + AO50_PAD_M]
    Hras, htx0, hty0 = stitched(coarse, cells, need)
    Hras = np.where(np.isnan(Hras), np.nanmean(Hras), Hras)
    ao50 = occlusion(Hras, step7, 75.0, eight=False)
    hx_first, hz_first = -root / 2 + htx0 * cells * step7, root / 2 - hty0 * cells * step7
    log("ao50 on L7", Hras.shape, f"mean {ao50.mean():.3f}")

    def bil(ras, x_first, z_first, step, Xq, Zq):
        return light_data.bilinear_at(np.nan_to_num(ras, nan=float(np.nanmean(ras))), (z_first - Zq) / step, (Xq - x_first) / step)

    # the new files: hard links to the base, the new tiles beside them
    new_man = json.loads(json.dumps(man))
    new_lman = json.loads(json.dumps(lman))
    for src, dst, files in ((land, out, man["files"]), (light, lout, None)):
        dst.mkdir(parents=True, exist_ok=True)
        rels = list(files) if files is not None else [str(p.relative_to(src)).replace("\\", "/") for p in src.rglob("*.png")]
        for rel in rels:
            t = dst / rel
            if t.exists():
                continue
            t.parent.mkdir(parents=True, exist_ok=True)
            os.link(src / rel, t)
    sha = hashlib.sha256

    def put(path: Path, data: bytes):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        new_man["files"][str(path.relative_to(out)).replace("\\", "/")] = [len(data), sha(data).hexdigest()[:16]]

    def png(arr, mode=None):
        b = BytesIO()
        Image.fromarray(arr, mode).save(b, format="PNG", optimize=True)
        return b.getvalue()

    for L, (R, step, Xs, Zs) in rasters.items():
        t0 = time.time()
        tile_m = cells * step
        pad = int(round(PAD_M / step))
        x_first, z_first = ax0 - PAD_M, az1 + PAD_M
        nrm = np.round((normals(R, step) * 0.5 + 0.5) * 255).astype(np.uint8)
        ao2 = occlusion(R, step, max(2.0, 1.5 * step) * 1.5, eight=True)
        sky = bil(Lras[..., 0], lx_first, lz_first, step7, Xs, Zs)
        be = bil(Lras[..., 2], lx_first, lz_first, step7, Xs, Zs) * 2 - 1
        bn = bil(Lras[..., 3], lx_first, lz_first, step7, Xs, Zs) * 2 - 1
        ao = ao2 * bil(ao50, hx_first, hz_first, step7, Xs, Zs)
        txs = range(int(np.floor((nw["x0"] + root / 2) / tile_m)), int(np.ceil((nx1 + root / 2) / tile_m)))
        tys = range(int(np.floor((root / 2 - nz1) / tile_m)), int(np.ceil((root / 2 - nw["z0"]) / tile_m)))
        n = 0
        for ty in tys:
            for tx in txs:
                c0 = int(round((-root / 2 + tx * tile_m - x_first) / step))
                r0 = int(round((z_first - (root / 2 - ty * tile_m)) / step))
                sl = (slice(r0, r0 + cells + 1), slice(c0, c0 + cells + 1))
                tile = R[sl]
                assert tile.shape == (cells + 1, cells + 1), (L, tx, ty, tile.shape)
                lo, hi = float(tile.min()), float(tile.max())
                q = np.round((tile - lo) / max(hi - lo, 1e-6) * 65535).astype("<u2")
                put(out / "h" / str(L) / f"{tx}_{ty}.u16", q.tobytes())
                put(out / "n" / str(L) / f"{tx}_{ty}.png", png(nrm[r0:r0 + cells, c0:c0 + cells]))
                new_man["tiles"][f"{L}/{tx}_{ty}"] = [round(lo, 4), round(hi, 4)]
                px = np.stack([light_data.to8(sky[sl], 0, 1), light_data.to8(ao[sl], 0, 1),
                               light_data.to8(be[sl], -1, 1), light_data.to8(bn[sl], -1, 1)], -1)
                f = lout / "l" / str(L) / f"{tx}_{ty}.png"
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(png(px, "RGBA"))
                new_lman["tiles"].append(f"{L}/{tx}_{ty}")
                n += 1
        new_man["levels"].append({"level": L, "step_m": step, "tile_m": tile_m, "tiles_per_side": 2 ** L, "count": n})
        new_lman["levels"][str(L)] = {"step_m": step, "tiles": n, "sky_mean": round(float(sky.mean()), 4),
                                      "ao_mean": round(float(ao.mean()), 4), "seconds": round(time.time() - t0, 1),
                                      "how": "sky and bent from L7's light (bilinear), ao2 on these heights x ao50 on L7's"}
        log("level", L, "step", step, "tiles", n, f"{time.time() - t0:.0f}s", f"ao {ao.mean():.3f}")

    # the near window's masks at 0.25 m
    def near_get(nm):
        f = near / f"{nm}.npy"
        return np.load(f)[:-1, :-1].astype(np.float32) if f.exists() else np.zeros((2048, 2048), np.float32)

    for which, names in MASKS.items():
        chans = [np.round(np.clip(near_get(nm) / (16.0 if nm == "bed" else 1.0), 0, 1) * 255).astype(np.uint8) for nm in names]
        put(out / "m" / f"near_{which}.png", png(np.stack(chans, -1), "RGBA"))
    new_man["mask_mosaics"]["near"] = {"texels": 2048, "step_m": 0.25, "x0": nw["x0"], "z1": nz1}
    new_man["id"] = f"{man['id']}+{nmeta['id']}"
    new_man["near"] = {"version": near.parent.name, "window": nw, "levels": [9, 8], "seams": seam,
                       "script": "scripts/tatooine/port/land/near_tiles.py", "base": land.name}
    (out / "manifest.json").write_text(json.dumps(new_man, indent=1))
    new_lman.update({"made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "land": str(out).replace("\\", "/"),
                     "land_id": new_man["id"]})
    (lout / "manifest.json").write_text(json.dumps(new_lman, indent=1))
    total = sum(v[0] for v in new_man["files"].values())
    log(f"{len(new_man['tiles'])} tiles, {total / 1e6:.1f} MB under {out}")
    if not a.no_publish:
        row = {k: v for k, v in wm["parts"]["land"].items() if k not in ("version", "path", "made")}
        row.update({"tiles": len(new_man["tiles"]), "bytes": total, "near": near.parent.name, "base": land.name})
        web.publish("land", name, row)
        web.publish("land-light", name, {"files": ["manifest.json", "l/<L>/<tx>_<ty>.png"], "for": f"land/{name}"})
        log("published land and land-light", name)


if __name__ == "__main__":
    main()
