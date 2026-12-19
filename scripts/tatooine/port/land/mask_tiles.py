"""Land masks -> per-tile mask images: one small mask PNG beside each height tile, so the browser can keep the masks
in a texture array next to the heights instead of reading the big mosaics.

    python scripts/tatooine/port/land/mask_tiles.py [--land <dir>] [--force]  (default <shared>/web/land/v002-v003)

Reads an export made by land_tiles.py: its manifest (the tiles, the mask sets, the mask mosaics and their frames,
the seam feathers) and the mosaic PNGs in m/. For every height tile it samples the masks on a grid of 129 x 129 points,
two height cells apart, so texel 0 and texel 128 sit on the tile's two edges and neighbouring tiles agree on the
shared edge. The value at a point layers the mosaics coarse to fine: the region first, then each film place, then
the canyon mouth, then the near window. Each finer window replaces what is under it with a smoothstep weight that
rises from 0 at its edge to 1 at the seam feather inside it (48 m, or 16 m for the near window). The region clamps
to its edge value outside its square. Each mosaic is read bilinearly at point samples; where the tile's mask spacing
is coarser than a mosaic's step, a box-filtered level of that mosaic is read instead, so far tiles do not alias.

    <land>/mt/<L>/<tx>_<ty>.png    129 x 516 RGBA, the sets s0, s1, d, s2 as four 129 x 129 blocks stacked top to
                                   bottom; texel (r, c) of a block holds the masks at x = x0 + 2c*step,
                                   z = north - 2r*step (x0, north: the tile's west and north edges)
    <land>/manifest.json           gains "mask_tiles", describing the above
    <land>/files.json              gains the size and sha256 of every new file
"""

import argparse
import hashlib
import json
import math
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

SETS = ["s0", "s1", "d", "s2"]
N = 129  # samples a side of a mask tile
DEFAULT_LAND = Path.home() / "tatooine-master/web/land/v002-v003"


class Mosaic:
    """One mask mosaic (16 channels: 4 sets x RGBA) with a lazily built box pyramid."""

    def __init__(self, name, files, texels, step, x0, z1, feather, clamp):
        self.name, self.files, self.texels = name, files, texels
        self.step, self.x0, self.z1 = step, x0, z1
        self.feather, self.clamp = feather, clamp
        self.levels = None  # list of (array C,H,W, step, x0, z1)

    # the window's square, in metres
    def bounds(self):
        side = (self.texels - 1) * self.step
        return self.x0, self.x0 + side, self.z1 - side, self.z1

    def load(self):
        if self.levels is not None:
            return
        base = np.zeros((16, self.texels, self.texels), np.uint8)
        for i, f in enumerate(self.files):
            if f.exists():
                a = np.asarray(Image.open(f).convert("RGBA"))
                assert a.shape[:2] == (self.texels, self.texels), (f, a.shape)
                base[4 * i:4 * i + 4] = a.transpose(2, 0, 1)
        self.levels = [(base, self.step, self.x0, self.z1)]
        prev = base
        step, x0, z1 = self.step, self.x0, self.z1
        while min(prev.shape[1:]) >= 2:
            h, w = prev.shape[1] // 2 * 2, prev.shape[2] // 2 * 2
            p = prev[:, :h, :w].astype(np.float32)
            nxt = 0.25 * (p[:, 0::2, 0::2] + p[:, 1::2, 0::2] + p[:, 0::2, 1::2] + p[:, 1::2, 1::2])
            x0, z1 = x0 + step / 2, z1 - step / 2
            step = step * 2
            self.levels.append((nxt, step, x0, z1))
            prev = nxt

    def sample(self, X, Z, spacing):
        """Bilinear read (16, *X.shape) float32 at chart points X, Z, from the level fitting the spacing."""
        self.load()
        k = int(math.floor(math.log2(spacing / self.step))) if spacing > self.step else 0
        k = max(0, min(k, len(self.levels) - 1))
        arr, s, x0, z1 = self.levels[k]
        r = (z1 - Z) / s
        c = (X - x0) / s
        H, W = arr.shape[1:]
        # crop to the needed texels (keeps map_coordinates from copying the whole mosaic)
        r0 = int(max(0, min(H - 1, math.floor(r.min()) - 1)))
        r1 = int(max(0, min(H - 1, math.ceil(r.max()) + 1)))
        c0 = int(max(0, min(W - 1, math.floor(c.min()) - 1)))
        c1 = int(max(0, min(W - 1, math.ceil(c.max()) + 1)))
        sub = arr[:, r0:r1 + 1, c0:c1 + 1].astype(np.float32)
        rr = np.clip(r - r0, 0, sub.shape[1] - 1)
        cc = np.clip(c - c0, 0, sub.shape[2] - 1)
        out = np.empty((16,) + X.shape, np.float32)
        for ch in range(16):
            out[ch] = map_coordinates(sub[ch], [rr, cc], order=1, mode="nearest")
        return out

    def weight(self, X, Z):
        xa, xb, za, zb = self.bounds()
        e = np.minimum(np.minimum(X - xa, xb - X), np.minimum(Z - za, zb - Z))
        t = np.clip(e / self.feather, 0.0, 1.0)
        return (t * t * (3 - 2 * t)).astype(np.float32)

    def overlaps(self, xa, xb, za, zb):
        wa, wb, wza, wzb = self.bounds()
        return xb > wa and xa < wb and zb > wza and za < wzb


def build_mosaics(D, man):
    mm = man["mask_mosaics"]
    F = float(man["seams"]["feather_m"])
    Fn = float(man["seams"]["near_feather_m"])

    def mk(name, prefix, spec, feather, clamp=False):
        files = [D / "m" / f"{prefix}_{s}.png" for s in SETS]
        return Mosaic(name, files, int(spec["texels"]), float(spec["step_m"]), float(spec["x0"]), float(spec["z1"]),
                      feather, clamp)

    region = mk("region", "region", mm["region"], F, clamp=True)
    windows = [mk(pid, f"place-{pid}", spec, F) for pid, spec in mm.get("places", {}).items()]
    if "mouth" in mm:
        windows.append(mk("mouth", "mouth", mm["mouth"], F))
    if "near" in mm:
        windows.append(mk("near", "near", mm["near"], Fn))
    return region, windows


def tile_frame(key, root):
    L, rest = key.split("/")
    tx, ty = map(int, rest.split("_"))
    L = int(L)
    step = root / (256 * 2 ** L)
    x0 = -root / 2 + tx * 256 * step
    zN = root / 2 - ty * 256 * step
    return L, tx, ty, step, x0, zN


def tile_points(step, x0, zN):
    k = np.arange(N, dtype=np.float64) * 2 * step
    X = np.broadcast_to(x0 + k[None, :], (N, N))
    Z = np.broadcast_to(zN - k[:, None], (N, N))
    return X, Z


def tile_masks(key, root, region, windows):
    L, tx, ty, step, x0, zN = tile_frame(key, root)
    X, Z = tile_points(step, x0, zN)
    sp = 2 * step
    v = region.sample(X, Z, sp)
    xb, za = x0 + 256 * step, zN - 256 * step
    for w in windows:
        if not w.overlaps(x0, xb, za, zN):
            continue
        wt = w.weight(X, Z)
        if not wt.any():
            continue
        v = v + (w.sample(X, Z, sp) - v) * wt[None]
    return np.clip(np.rint(v), 0, 255).astype(np.uint8)  # (16, 129, 129)


def to_image(m):
    blocks = [m[4 * i:4 * i + 4].transpose(1, 2, 0) for i in range(4)]
    return Image.fromarray(np.ascontiguousarray(np.concatenate(blocks, axis=0)), "RGBA")


def checks(D, man, region, windows, keys, root):
    out = {}
    tiles = set(keys)
    out["written"] = sum(1 for k in keys if (D / "mt" / f"{k}.png").exists())
    out["tiles"] = len(keys)

    def read_s0(k):
        a = np.asarray(Image.open(D / "mt" / f"{k}.png"))
        return a[:N].astype(np.float32).transpose(2, 0, 1)

    def finest(X, Z, step):
        xa, xb, za, zb = X.min(), X.max(), Z.min(), Z.max()
        best = region
        for w in windows:
            wa, wb, wza, wzb = w.bounds()
            if xa >= wa and xb <= wb and za >= wza and zb <= wzb:
                best = w if w.step <= best.step else best
        return best

    def direct(k):
        L, tx, ty, step, x0, zN = tile_frame(k, root)
        X, Z = tile_points(step, x0, zN)
        m = finest(X, Z, step)
        return m.name, m.sample(X, Z, 0.0)[:4]  # spacing 0 -> level 0

    me = next(w for w in windows if w.name == "mos_eisley")
    wa, wb, wza, wzb = me.bounds()
    deep = []
    for k in sorted(tiles):
        L, tx, ty, step, x0, zN = tile_frame(k, root)
        if L == 9 and x0 >= wa + 100 and x0 + 256 * step <= wb - 100 and zN - 256 * step >= wza + 100 and zN <= wzb - 100:
            deep.append(k)
    pick9 = [deep[i] for i in np.linspace(0, len(deep) - 1, 3).astype(int)] if deep else []
    l7 = sorted(k for k in tiles if k.startswith("7/"))
    pick7 = [l7[i] for i in np.linspace(0, len(l7) - 1, 3).astype(int)]
    res = []
    for k in pick9 + pick7:
        name, d = direct(k)
        res.append((k, name, float(np.abs(read_s0(k) - d).mean())))
    out["direct"] = res

    edge = None
    for k in l7:
        L, tx, ty, *_ = tile_frame(k, root)
        e = f"7/{tx + 1}_{ty}"
        if e in tiles:
            a = np.asarray(Image.open(D / "mt" / f"{k}.png")).astype(int)
            b = np.asarray(Image.open(D / "mt" / f"{e}.png")).astype(int)
            edge = (k, e, int(np.abs(a[:, -1] - b[:, 0]).max()))
            if int(np.abs(a[:, -1].astype(int)).sum()) > 0:
                break
    out["edge"] = edge
    out["bytes"] = sum(p.stat().st_size for p in (D / "mt").rglob("*.png"))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--land", default=DEFAULT_LAND)
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    D = Path(a.land)
    t0 = time.time()
    man = json.loads((D / "manifest.json").read_text())
    root = float(man["root_m"])
    assert int(man["tile_cells"]) == 256
    region, windows = build_mosaics(D, man)
    keys = list(man["tiles"].keys())
    # coarse levels first so the big region pyramid is built once, early
    keys_sorted = sorted(keys, key=lambda k: (int(k.split("/")[0]), k))
    new = []
    for i, k in enumerate(keys_sorted):
        p = D / "mt" / f"{k}.png"
        if p.exists() and not a.force:
            continue
        p.parent.mkdir(parents=True, exist_ok=True)
        to_image(tile_masks(k, root, region, windows)).save(p, compress_level=6)
        new.append(k)
        if len(new) % 500 == 0:
            print(f"{len(new)} tiles ({i + 1}/{len(keys)}) {time.time() - t0:.0f}s", flush=True)
    print(f"wrote {len(new)} tiles in {time.time() - t0:.0f}s", flush=True)

    man["mask_tiles"] = {
        "path": "mt/<L>/<tx>_<ty>.png", "samples": N, "sets": SETS,
        "layout": "129 x 516 RGBA: s0, s1, d, s2 stacked top to bottom; texel (r, c) at x = x0 + 2c*step, z = north - 2r*step",
    }
    (D / "manifest.json").write_text(json.dumps(man, indent=1))
    files = json.loads((D / "files.json").read_text())
    for k in keys:
        p = D / "mt" / f"{k}.png"
        b = p.read_bytes()
        files[f"mt/{k}.png"] = [len(b), hashlib.sha256(b).hexdigest()[:16]]
    (D / "files.json").write_text(json.dumps(files, indent=0))
    wall = time.time() - t0

    c = checks(D, man, region, windows, keys, root)
    print(f"check 1: written {c['written']} of {c['tiles']} manifest tiles")
    for k, name, d in c["direct"]:
        print(f"check 2: {k} vs {name}: mean |diff| s0 = {d:.3f}")
    print(f"check 3: edge {c['edge']}")
    print(f"check 4: mt/ {c['bytes']} bytes, wall {wall:.0f}s (export), {time.time() - t0:.0f}s with checks")


if __name__ == "__main__":
    main()
