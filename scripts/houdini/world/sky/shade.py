"""The land's shade in the air: which points of the air the first sun lights.

For a sun at elevation e toward the horizontal direction s, a point of air at height y over ground point x
is in the land's shadow when some ground along s rises above the sun's ray:

    shade_height(x) = max over t > 0 of  H(x + t s) - t tan(e)

and the point is lit when y > shade_height(x). The map is computed once per setting (numpy only, so
Houdini's Python can run it), on two grids: the mouth tile at 4 m and the region at 24 m, each marching
through the finest heights there are (the mouth tile where it reaches, the region's beyond). Tatoo II
stands 2.6 degrees from Tatoo I; its shadows are taken as Tatoo I's.

  python scripts/houdini/world/sky/shade.py --master C:/Users/tilak/tatooine-master --settings morning noon sunset
      (writes sky/<setting>/shade.npz; the region's heights are read once from the stand-in into sky/build/)
"""
import argparse
import json
import math
import os

import numpy as np

FINE_M = 4.0
COARSE_M = 24.0
REACH_M = 8000.0        # the longest shadow followed: 560 m of relief at 4 degrees
SOFT_M = 2.0            # the shadow's edge in height: the suns are discs, not points


class Heights:
    """The finest ground height at any (east, north): the mouth tile where it reaches, else the region."""

    def __init__(self, master, tile="mouth"):
        land = os.path.join(master, "land", tile)
        with open(os.path.join(land, "heights.json"), encoding="utf-8") as f:
            t = json.load(f)["tiles"][0]
        self.mouth = np.load(os.path.join(land, t["file"])).astype(np.float32)
        self.m_x0, self.m_n1, self.m_step = t["x0"], t["z0"] + t["size"], t["size"] / (t["samples"] - 1)
        self.region, self.r_x0, self.r_n1, self.r_step = load_region(master)

    @staticmethod
    def _sample(a, row, col):
        n0, n1 = a.shape
        r = np.clip(row, 0, n0 - 1.001)
        c = np.clip(col, 0, n1 - 1.001)
        r0, c0 = r.astype(np.int64), c.astype(np.int64)
        fr, fc = r - r0, c - c0
        return ((1 - fr) * ((1 - fc) * a[r0, c0] + fc * a[r0, c0 + 1]) + fr * ((1 - fc) * a[r0 + 1, c0] + fc * a[r0 + 1, c0 + 1]))

    def at(self, east, north, mouth=None):
        mr = (self.m_n1 - north) / self.m_step
        mc = (east - self.m_x0) / self.m_step
        inside = (mr >= 0) & (mr <= self.mouth.shape[0] - 1) & (mc >= 0) & (mc <= self.mouth.shape[1] - 1)
        out = self._sample(self.region, (self.r_n1 - north) / self.r_step, (east - self.r_x0) / self.r_step)
        m = mouth if mouth is not None else self.mouth
        if inside.any():
            out[inside] = self._sample(m, mr[inside], mc[inside])
        return out


def load_region(master):
    """The region stand-in's heights as a raster (rows north first), cached in sky/build/."""
    cache = os.path.join(master, "sky", "build", "region-height.npz")
    source = os.path.join(master, "stage", "standin", "land_region.usdc")
    stamp = os.path.getmtime(source)
    if os.path.exists(cache):
        z = np.load(cache)
        if "stamp" in z.files and float(z["stamp"]) == stamp:
            return z["height"], float(z["x0"]), float(z["n1"]), float(z["step"])
    from pxr import Usd, UsdGeom  # only Houdini's Python has it: run once under hython
    st = Usd.Stage.Open(source)
    mesh = next(UsdGeom.Mesh(p) for p in st.Traverse() if p.IsA(UsdGeom.Mesh))
    pts = np.array(mesh.GetPointsAttr().Get(), np.float64)
    xs, zs = np.unique(pts[:, 0]), np.unique(pts[:, 2])
    step = float(xs[1] - xs[0])
    grid = np.full((len(zs), len(xs)), np.nan, np.float32)
    ci = np.round((pts[:, 0] - xs[0]) / step).astype(int)
    # rows north first: USD z = -north, so the smallest z is the north edge
    ri = np.round((pts[:, 2] - zs[0]) / step).astype(int)
    grid[ri, ci] = pts[:, 1]
    x0, n1 = float(xs[0]), float(-zs[0])
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    np.savez_compressed(cache, height=grid, x0=x0, n1=n1, step=step, stamp=stamp, source="stage/standin/land_region.usdc")
    return grid, x0, n1, step


def shade_map(heights, east0, north0, size, cell, sun_dir):
    """shade_height over a square grid (rows north first), marching toward the sun through `heights`."""
    n = int(size / cell) + 1
    north = north0 + size - np.arange(n)[:, None] * cell
    east = east0 + np.arange(n)[None, :] * cell
    east, north = np.broadcast_to(east, (n, n)).copy(), np.broadcast_to(north, (n, n)).copy()
    horiz = math.hypot(sun_dir[0], sun_dir[2])
    se, sn = sun_dir[0] / horiz, -sun_dir[2] / horiz
    tan_e = sun_dir[1] / horiz
    out = np.full((n, n), -1e9, np.float32)
    step = cell
    t = step
    reach = min(REACH_M, 600.0 / max(tan_e, 1e-3))
    while t <= reach:
        h = heights.at(east + t * se, north + t * sn) - t * tan_e
        np.maximum(out, h, out=out)
        t += step
        step = min(step * 1.02, 4 * cell)
    return out


def build(master, setting, tile="mouth", out=None, fine_m=FINE_M, suns=None):
    """One setting's map over a land tile. out: the file (default sky/<setting>/shade.npz, the unversioned
    layout of 17 December); suns: that setting's suns.json (default sky/<setting>/suns.json)."""
    suns = suns or os.path.join(master, "sky", setting, "suns.json")
    with open(suns, encoding="utf-8") as f:
        sun = np.array(json.load(f)["suns"][0]["direction"], np.float64)
    hs = Heights(master, tile)
    fine = shade_map(hs, hs.m_x0, hs.m_n1 - (hs.mouth.shape[0] - 1) * hs.m_step, (hs.mouth.shape[0] - 1) * hs.m_step, fine_m, sun)
    rsize = (hs.region.shape[0] - 1) * hs.r_step
    coarse = shade_map(hs, hs.r_x0, hs.r_n1 - rsize, rsize, COARSE_M, sun)
    path = out or os.path.join(master, "sky", setting, "shade.npz")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.savez_compressed(path, fine=fine, fine_x0=hs.m_x0, fine_n1=hs.m_n1, fine_step=fine_m,
                        coarse=coarse, coarse_x0=hs.r_x0, coarse_n1=hs.r_n1, coarse_step=COARSE_M,
                        sun=sun, soft=SOFT_M, tile=tile)
    return path


class Shade:
    """Reads a setting's shade.npz: lit(east, north, y) is 0 in the land's shadow, 1 in the sun."""

    def __init__(self, path):
        z = np.load(path)
        self.fine, self.coarse = z["fine"], z["coarse"]
        self.f = (float(z["fine_x0"]), float(z["fine_n1"]), float(z["fine_step"]))
        self.c = (float(z["coarse_x0"]), float(z["coarse_n1"]), float(z["coarse_step"]))
        self.soft = float(z["soft"])

    def height(self, east, north):
        x0, n1, st = self.c
        out = Heights._sample(self.coarse, (n1 - north) / st, (east - x0) / st)
        x0, n1, st = self.f
        r, c = (n1 - north) / st, (east - x0) / st
        inside = (r >= 0) & (r <= self.fine.shape[0] - 1) & (c >= 0) & (c <= self.fine.shape[1] - 1)
        if inside.any():
            out[inside] = Heights._sample(self.fine, r[inside], c[inside])
        return out

    def lit(self, east, north, y):
        return np.clip((y - self.height(east, north)) / self.soft + 0.5, 0.0, 1.0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", required=True)
    ap.add_argument("--settings", nargs="+", default=["morning", "noon", "sunset"])
    ap.add_argument("--tile", default="mouth", help="the land version under land/ (mouth-v2)")
    ap.add_argument("--fine", type=float, default=FINE_M, help="metres a cell over the tile")
    ap.add_argument("--out", default=None, help="a folder: writes <out>/<setting>/shade-<tile>.npz")
    a = ap.parse_args()
    for s in a.settings:
        out = os.path.join(a.out, s, f"shade-{a.tile}.npz") if a.out else None
        print(build(a.master, s, a.tile, out, a.fine))


if __name__ == "__main__":
    main()
