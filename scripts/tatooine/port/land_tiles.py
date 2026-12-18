"""Land -> browser tiles: the heartland as a quadtree of 16-bit height tiles, their normals and the masks.

    python scripts/tatooine/port/land_tiles.py [--out <dir>] [--no-publish]  (default <shared>/web/land/<region>-<mouth>)
        [--region <land/region dir>] [--mouth <land/mouth-v3 dir>]

Reads the published pointers (current.json) of land/region and land/mouth-v3 in the shared folder, so a new version
of either is ported by running this again. The frame is the land's own (docs/worldmaking/port-to-web.md):
the chart about lat 33.6, lon 8.0 on the 5,232.5 km sphere, x east, z true north in metres of arc, heights radial in
metres over the datum, rows north first. Nothing here bends the land; the engine bends the chart onto the sphere
(site-terrain: src/tatooine/land/curve.js).

The quadtree. Root: a square of root_m metres centred on the chart's origin, the smallest power of two (1,024 m or
more) holding the region's window: 32,768 m for region v001 (24.6 km), 131,072 m for v002 (the heartland, 56 x 80 km).
Level L has 2^L tiles a side, each 256 cells (257 samples, the last row and column shared with the neighbour so tiles
agree on a seam to the bit): step = root_m / 256 / 2^L. The region's own step (4 m) and every coarser level are made over
the region's window, each a [1 2 1] low-pass of the next finer one. The 1 m windows (the canyon mouth, land/mouth-v3, and
the region's film places, land/region/<v>/places/<id>) add the 1 m and 2 m levels over their whole tiles, each brought to
the region at its border by a feather of FEATHER_M so the two never leave a step. The mouth's 0.25 m window near the
cameras (land/mouth-v3/<v>/near) adds the 0.25 m and 0.5 m levels the same way, feathered into the 1 m land.

    <out>/manifest.json            chart, root, levels, per-tile min/max, the windows, the measured seam steps
    <out>/files.json               the size and sha256 of every file
    <out>/h/<L>/<tx>_<ty>.u16      257*257 little-endian uint16: metres = lo + v * (hi - lo) / 65535 (lo, hi in the manifest)
    <out>/n/<L>/<tx>_<ty>.png      256 x 256 RGB normals (x east, y up, z north) packed (n + 1) / 2, texel k at sample k
    <out>/m/region_<set>.png       the region's masks over the square round its window, at 8 m (v001) or 16 m (v002)
    <out>/m/mouth_<set>.png        the mouth's masks at 1 m (2048^2); m/near_<set>.png the near window's at 0.25 m
    <out>/m/place-<id>_<set>.png   each film place's masks at 1 m (2048^2)
Four masks a PNG (RGBA), the sets in MASKS; manifest.mask_mosaics gives each mosaic's texels, step_m, x0 and north edge z1.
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
from scipy.ndimage import map_coordinates

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master"))
CELLS = 256
FEATHER_M = 48.0  # a 1 m window into the region
NEAR_FEATHER_M = 16.0  # the 0.25 m window into the 1 m land (its own last 16 m already ease into it)
MOSAIC_MAX = 5120  # texels a side of the region's mask mosaic
# the masks the ground's colour and relief are mixed from: R, G, B, A of each texture (0..1 as 8 bits)
MASKS = {
    "s0": ["rock", "pavement", "gravel", "sand"],
    "s1": ["silt", "talus", "ledge", "varnish"],
    "d": ["deposit", "fresh", "shelter", "bed"],  # bed: the rock bed's index / 16
    "s2": ["salt", "flow", "block", "wind"],
}


def pointer(d: Path) -> Path:
    cur = d / "current.json"
    if cur.exists():
        return d / json.loads(cur.read_text())["version"]
    return d


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def down2(g):
    """The next coarser level: a [1 2 1] / 4 low-pass each way, then every other sample (sample 0 is kept)."""
    p = np.pad(g, 1, mode="edge")
    h = (p[:, :-2] + 2 * p[:, 1:-1] + p[:, 2:]) * 0.25
    v = (h[:-2] + 2 * h[1:-1] + h[2:]) * 0.25
    return np.ascontiguousarray(v[::2, ::2], dtype=np.float32)


def normals(h, step):
    gy, gx = np.gradient(h, step)  # rows run south, so d/drow is minus d/dnorth
    n = np.stack([-gx, np.ones_like(h), gy], axis=-1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def mask_value(nm, v):
    v = v / 16.0 if nm == "bed" else v
    return np.round(np.clip(v, 0, 1) * 255).astype(np.uint8)


class Region:
    """land/region/<v>: nx x nz tiles of `samples` (corner-aligned, the last row and column shared), t_<i>_<k> with i west
    to east and k south to north, each row 0 north."""

    def __init__(self, path: Path, meta: dict):
        t = meta.get("tiles") if isinstance(meta.get("tiles"), dict) else {"nx": 3, "nz": 3, "samples": 2049}
        self.path, self.nx, self.nz, self.S = path, t["nx"], t["nz"], t["samples"]
        self.cell = float(meta["cell"])
        w = meta["window"]
        self.x0, self.z0 = float(w["x0"]), float(w["z0"])
        self.sx, self.sz = float(w.get("sizeX", w.get("size"))), float(w.get("sizeZ", w.get("size")))
        c = self.S - 1
        assert abs(c * self.cell * self.nx - self.sx) < 1e-6 and abs(c * self.cell * self.nz - self.sz) < 1e-6, "tiles do not fill the window"

    def tile(self, i, k, name):
        return self.path / "tiles" / f"t_{i}_{k}" / f"{name}.npy"

    def stitch(self, name, fill=0.0):
        c = self.S - 1
        full = np.full((self.nz * c + 1, self.nx * c + 1), fill, np.float32)
        for i in range(self.nx):
            for k in range(self.nz):
                f = self.tile(i, k, name)
                if f.exists():
                    r0, c0 = (self.nz - 1 - k) * c, i * c
                    full[r0:r0 + self.S, c0:c0 + self.S] = np.load(f, mmap_mode="r")
        return full

    def check_seams(self):
        worst = 0.0
        for i in range(self.nx):
            for k in range(self.nz):
                a = np.load(self.tile(i, k, "height"), mmap_mode="r")
                if k + 1 < self.nz:
                    worst = max(worst, float(np.abs(a[0] - np.load(self.tile(i, k + 1, "height"), mmap_mode="r")[-1]).max()))
                if i + 1 < self.nx:
                    worst = max(worst, float(np.abs(a[:, -1] - np.load(self.tile(i + 1, k, "height"), mmap_mode="r")[:, 0]).max()))
        assert worst < 1e-3, f"region tiles disagree across a seam by {worst} m"
        return worst


class Window:
    """A square window of finer land: <dir>/height.npy and its masks, row 0 north, corner-aligned."""

    def __init__(self, wid, path: Path, meta: dict):
        w = meta["window"]
        self.id, self.path = wid, path
        self.x0, self.z0, self.size, self.cell = float(w["x0"]), float(w["z0"]), float(w["size"]), float(meta["cell"])
        self.meta_window = w
        self._h = None

    @property
    def h(self):
        if self._h is None:
            self._h = np.load(self.path / "height.npy").astype(np.float32)
        return self._h

    def overlaps(self, x0, z0, x1, z1):
        return self.x0 < x1 and self.x0 + self.size > x0 and self.z0 < z1 and self.z0 + self.size > z0

    def blend(self, B, X, Z, feather):
        """Lays the window into B (sampled at X, Z), feathered over its last `feather` metres. Returns the disagreement
        with B along its edge, or None when it does not reach B."""
        n = self.h.shape[0]
        mc, mr = (X - self.x0) / self.cell, (self.z0 + self.size - Z) / self.cell
        inside = (mc >= 0) & (mc <= n - 1) & (mr >= 0) & (mr <= n - 1)
        if not inside.any():
            return None
        at = map_coordinates(self.h, [np.clip(mr, 0, n - 1), np.clip(mc, 0, n - 1)], order=1).astype(np.float32)
        edge = np.minimum.reduce([X - self.x0, self.x0 + self.size - X, Z - self.z0, self.z0 + self.size - Z])
        w = np.where(inside, smoothstep(edge / feather), 0.0).astype(np.float32)
        ring = np.abs(at - B)[inside & (edge < 2 * self.cell)]
        B *= 1 - w
        B += at * w
        return ring

    def masks(self, nm):
        f = self.path / f"{nm}.npy"
        n = self.h.shape[0] - 1
        a = np.load(f, mmap_mode="r") if f.exists() else None
        return a[:-1, :-1].astype(np.float32) if a is not None and a.shape == self.h.shape else np.zeros((n, n), np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=None, help="default: <shared>/web/land/<region version>-<mouth version>")
    ap.add_argument("--region", default=str(SHARED / "land" / "region"))
    ap.add_argument("--mouth", default=str(SHARED / "land" / "mouth-v3"))
    ap.add_argument("--no-publish", action="store_true", help="write the folder but leave web/manifest.json as it is")
    a = ap.parse_args()
    t_start = time.time()
    log = lambda *s: print(f"[{time.time() - t_start:6.0f}s]", *s, flush=True)
    region_dir, mouth_dir = pointer(Path(a.region)), pointer(Path(a.mouth))
    out = Path(a.out) if a.out else web.version_dir("land", f"{region_dir.name}-{mouth_dir.name}")
    rmeta = json.loads((region_dir / "meta.json").read_text())
    mmeta = json.loads((mouth_dir / "meta.json").read_text())
    reg = Region(region_dir, rmeta)
    mouth = Window("mouth", mouth_dir, mmeta)
    places = [Window(p["id"], region_dir / "places" / p["id"], p) for p in rmeta.get("places", [])
              if (region_dir / "places" / p["id"] / "height.npy").exists()]
    near = None
    if (mouth_dir / "near" / "meta.json").exists():
        near = Window("near", mouth_dir / "near", json.loads((mouth_dir / "near" / "meta.json").read_text()))
    fines = [mouth] + places
    for w in fines + ([near] if near else []):
        assert w.x0 == int(w.x0) and w.z0 == int(w.z0), f"{w.id} must sit on whole metres to line up with the 1 m grid"

    extent = max(abs(reg.x0), abs(reg.x0 + reg.sx), abs(reg.z0), abs(reg.z0 + reg.sz))
    root = 1024.0
    while root < 2 * extent:
        root *= 2
    level_of = lambda step: int(round(np.log2(root / (CELLS * step))))
    for s in (reg.cell, 1.0, 0.25):
        assert abs(root / (CELLS * 2 ** level_of(s)) - s) < 1e-9, f"{s} m is not a level of a {root} m root"
    log("region", region_dir, f"{reg.nx}x{reg.nz} tiles", "mouth", mouth_dir, "places", len(places), "near", bool(near), "root", root)
    log("region seams worst", reg.check_seams())

    manifest = {
        "id": f"tatooine-heartland-{rmeta['id']}+{mmeta['id']}",
        "chart": rmeta["chart"], "root_m": root, "tile_cells": CELLS, "samples": CELLS + 1,
        "row0": "north", "x": "east", "z": "north, metres of arc from the chart's origin",
        "region": {"version": region_dir.name, "window": {"x0": reg.x0, "z0": reg.z0, "sizeX": reg.sx, "sizeZ": reg.sz}, "cell_m": reg.cell},
        "mouth": {"version": mouth_dir.name, "window": mouth.meta_window},
        "places": {w.id: {"window": w.meta_window} for w in places},
        "near": {"window": near.meta_window, "cell_m": near.cell} if near else None,
        "bits": 16, "levels": [], "tiles": {}, "seams": {"feather_m": FEATHER_M, "near_feather_m": NEAR_FEATHER_M, "windows": {}},
        "files": "files.json",
        "normals": "texel k holds the normal at sample k: sample the mosaic at (p / step + 0.5) / texels",
    }
    files = {}
    lo_hi = [np.inf, -np.inf]

    def put(path: Path, data: bytes):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        files[str(path.relative_to(out)).replace("\\", "/")] = [len(data), hashlib.sha256(data).hexdigest()[:16]]

    def png(arr, mode=None):
        b = BytesIO()
        Image.fromarray(arr, mode).save(b, format="PNG", compress_level=6)
        return b.getvalue()

    def tiles_over(L, x0, z0, x1, z1):
        """Tiles of level L whose square overlaps the box (chart x, z north) inside."""
        tile_m = root / 2 ** L
        tx0, tx1 = int(np.floor((x0 + root / 2) / tile_m)), int(np.ceil((x1 + root / 2) / tile_m))
        ty0, ty1 = int(np.floor((root / 2 - z1) / tile_m)), int(np.ceil((root / 2 - z0) / tile_m))
        n = 2 ** L
        return [(tx, ty) for ty in range(max(ty0, 0), min(ty1, n)) for tx in range(max(tx0, 0), min(tx1, n))]

    def write_level(L, grid, x_first, z_first, tiles_xy):
        """grid: float raster whose sample (r, c) is at x = x_first + c*step, z = z_first - r*step (row 0 north). A tile
        past the raster's edge takes the edge's samples."""
        step = root / (CELLS * 2 ** L)
        H, W = grid.shape
        for tx, ty in tiles_xy:
            x0 = -root / 2 + tx * CELLS * step
            z1 = root / 2 - ty * CELLS * step
            c0, r0 = int(round((x0 - x_first) / step)), int(round((z_first - z1) / step))
            rows = np.clip(np.arange(r0 - 1, r0 + CELLS + 2), 0, H - 1)
            cols = np.clip(np.arange(c0 - 1, c0 + CELLS + 2), 0, W - 1)
            blk = grid[np.ix_(rows, cols)].astype(np.float64)  # a sample of margin all round, for the normals
            tile = blk[1:-1, 1:-1]
            lo, hi = float(tile.min()), float(tile.max())
            lo_hi[0], lo_hi[1] = min(lo_hi[0], lo), max(lo_hi[1], hi)
            q = np.round((tile - lo) / max(hi - lo, 1e-6) * 65535).astype("<u2")
            put(out / "h" / str(L) / f"{tx}_{ty}.u16", q.tobytes())
            nrm = np.round((normals(blk, step)[1:CELLS + 1, 1:CELLS + 1] * 0.5 + 0.5) * 255).astype(np.uint8)
            put(out / "n" / str(L) / f"{tx}_{ty}.png", png(nrm))
            manifest["tiles"][f"{L}/{tx}_{ty}"] = [round(lo, 4), round(hi, 4)]

    # the region: its own step and every coarser level, on a raster whose first sample sits on level 0's grid
    Lr = level_of(reg.cell)
    coarse = root / CELLS
    gx_first = np.floor((reg.x0 + root / 2) / coarse) * coarse - root / 2
    gz_first = root / 2 - np.floor((root / 2 - (reg.z0 + reg.sz)) / coarse) * coarse
    RH = reg.stitch("height")
    north = reg.z0 + reg.sz
    pad_c, pad_r = int(round((reg.x0 - gx_first) / reg.cell)), int(round((gz_first - north) / reg.cell))
    end_r = (-(RH.shape[0] + pad_r - 1)) % 2 ** Lr
    end_c = (-(RH.shape[1] + pad_c - 1)) % 2 ** Lr
    g = np.pad(RH, [(pad_r, end_r), (pad_c, end_c)], mode="edge")
    log("region raster", RH.shape, "padded", g.shape, "first sample", gx_first, gz_first)
    for L in range(Lr, -1, -1):
        tiles = tiles_over(L, reg.x0, reg.z0, reg.x0 + reg.sx, north)
        write_level(L, g, gx_first, gz_first, tiles)
        log("level", L, "step", root / (CELLS * 2 ** L), "tiles", len(tiles))
        if L:
            g = down2(g)
    del g

    def region_at(X, Z):
        """The region's land at chart points, cubic, from the part of its raster round them."""
        rr, cc = (north - Z) / reg.cell, (X - reg.x0) / reg.cell
        r0 = int(np.clip(np.floor(rr.min()) - 4, 0, RH.shape[0] - 1))
        r1 = int(np.clip(np.ceil(rr.max()) + 5, r0 + 1, RH.shape[0]))
        c0 = int(np.clip(np.floor(cc.min()) - 4, 0, RH.shape[1] - 1))
        c1 = int(np.clip(np.ceil(cc.max()) + 5, c0 + 1, RH.shape[1]))
        crop = np.ascontiguousarray(RH[r0:r1, c0:c1])
        return map_coordinates(crop, [rr - r0, cc - c0], order=3, mode="nearest").astype(np.float32)

    def window_raster(w, step, align):
        """The land at `step` over w's window grown to whole tiles of `align` metres: the region, then every 1 m window
        that reaches the box (so two boxes that share a tile agree on it), then w itself when it is finer."""
        bx0 = np.floor((w.x0 + root / 2) / align) * align - root / 2
        bx1 = np.ceil((w.x0 + w.size + root / 2) / align) * align - root / 2
        bz1 = root / 2 - np.floor((root / 2 - (w.z0 + w.size)) / align) * align
        bz0 = root / 2 - np.ceil((root / 2 - w.z0) / align) * align
        nx, nz = int(round((bx1 - bx0) / step)) + 1, int(round((bz1 - bz0) / step)) + 1
        X, Z = np.meshgrid(bx0 + np.arange(nx) * step, bz1 - np.arange(nz) * step)
        B = region_at(X, Z)
        for f in fines:
            if f.overlaps(bx0, bz0, bx1, bz1):
                ring = f.blend(B, X, Z, FEATHER_M)
                if f is w and ring is not None and ring.size:
                    manifest["seams"]["windows"][w.id] = {"vs": "region", "mean_m": round(float(ring.mean()), 4), "max_m": round(float(ring.max()), 4)}
        if w not in fines:
            ring = w.blend(B, X, Z, NEAR_FEATHER_M)
            if ring is not None and ring.size:
                manifest["seams"]["windows"][w.id] = {"vs": "1 m land", "mean_m": round(float(ring.mean()), 4), "max_m": round(float(ring.max()), 4)}
        return B, (bx0, bz0, bx1, bz1)

    # the 1 m windows: 1 m and 2 m levels over whole 2 m tiles
    L1 = level_of(1.0)
    for w in fines:
        B, box = window_raster(w, 1.0, CELLS * 2.0)
        (manifest["mouth"] if w is mouth else manifest["places"][w.id])["grid"] = list(box)
        write_level(L1, B, box[0], box[3], tiles_over(L1, *box))
        write_level(L1 - 1, down2(B), box[0], box[3], tiles_over(L1 - 1, *box))
        log("window", w.id, "box", box, "seam", manifest["seams"]["windows"].get(w.id))

    # the 0.25 m window near the cameras: 0.25 m and 0.5 m levels over whole 0.5 m tiles
    if near:
        Ln = level_of(0.25)
        B, box = window_raster(near, 0.25, CELLS * 0.5)
        manifest["near"]["grid"] = list(box)
        write_level(Ln, B, box[0], box[3], tiles_over(Ln, *box))
        write_level(Ln - 1, down2(B), box[0], box[3], tiles_over(Ln - 1, *box))
        log("near", "box", box, "seam", manifest["seams"]["windows"].get("near"))
    del RH

    counts = {}
    for k in manifest["tiles"]:
        L = int(k.split("/")[0])
        counts[L] = counts.get(L, 0) + 1
    manifest["levels"] = [{"level": L, "step_m": root / (CELLS * 2 ** L), "tile_m": root / 2 ** L, "tiles_per_side": 2 ** L, "count": counts[L]}
                          for L in sorted(counts)]
    manifest["height_range_m"] = [round(lo_hi[0], 3), round(lo_hi[1], 3)]

    # masks as mosaics: the region over the square round its window (edge values past it), every window at its own step
    f = 1
    side = max(reg.sx, reg.sz)
    while side / (reg.cell * f) > MOSAIC_MAX:
        f *= 2
    step_r = reg.cell * f
    texels = int(round(side / step_r))
    pc = int(round((side - reg.sx) / step_r))
    pr = int(round((side - reg.sz) / step_r))
    mos = {"region": {"texels": texels, "step_m": step_r, "x0": reg.x0 - (pc // 2) * step_r, "z1": north + (pr // 2) * step_r,
                      "window": {"x0": reg.x0, "z0": reg.z0, "sizeX": reg.sx, "sizeZ": reg.sz}}}
    for which, names in MASKS.items():
        chans = []
        for nm in names:
            first = region_dir / "tiles" / "t_0_0" / f"{nm}.npy"
            if first.exists() and np.load(first, mmap_mode="r").shape == (reg.S, reg.S):  # (v001's flow was two layers)
                full = reg.stitch(nm)[:-1, :-1]
                small = full.reshape(full.shape[0] // f, f, full.shape[1] // f, f).mean(axis=(1, 3))
                del full
            else:
                small = np.zeros((int(round(reg.sz / step_r)), int(round(reg.sx / step_r))), np.float32)
            small = np.pad(small, [(pr // 2, pr - pr // 2), (pc // 2, pc - pc // 2)], mode="edge")
            chans.append(mask_value(nm, small))
        put(out / "m" / f"region_{which}.png", png(np.stack(chans, -1), "RGBA"))
        log("masks region", which)
    for w in fines + ([near] if near else []):
        name = w.id if w.id in ("mouth", "near") else f"place-{w.id}"
        n = w.h.shape[0] - 1
        for which, names in MASKS.items():
            put(out / "m" / f"{name}_{which}.png", png(np.stack([mask_value(nm, w.masks(nm)) for nm in names], -1), "RGBA"))
        row = {"texels": n, "step_m": w.cell, "x0": w.x0, "z1": w.z0 + w.size}
        if w.id in ("mouth", "near"):
            mos[w.id] = row
        else:
            mos.setdefault("places", {})[w.id] = row
        w._h = None
    log("masks windows", len(fines) + bool(near))
    manifest["masks"] = MASKS
    manifest["mask_mosaics"] = mos

    (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
    (out / "files.json").write_text(json.dumps(files, indent=0))
    total = sum(v[0] for v in files.values())
    if not a.out and not a.no_publish:
        web.publish("land", out.name, {"manifest": "manifest.json", "tiles": len(manifest["tiles"]), "bytes": total,
                                       "region": region_dir.name, "mouth": mouth_dir.name})
    log(f"{len(manifest['tiles'])} tiles, {len(files)} files, {total / 1e6:.1f} MB under {out}")


if __name__ == "__main__":
    main()
