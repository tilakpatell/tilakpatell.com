"""A look at a planet map: python preview.py <map dir> <out.png> [--w 2048] [--places places.json] [--box lat0 lat1 lon0 lon1]

Equirectangular (or a box of it): provinces in flat colours with a hillshade, the sand seas by depth,
the named places as dots. For checking the map's form, not a picture of the planet (render_orbit.py is).
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402

COL = {1: (150, 128, 105), 2: (222, 178, 120), 3: (165, 110, 75), 4: (95, 80, 70), 5: (240, 236, 225), 6: (125, 85, 60), 7: (190, 175, 150)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("map")
    ap.add_argument("out")
    ap.add_argument("--w", type=int, default=2048)
    ap.add_argument("--places")
    ap.add_argument("--box", type=float, nargs=4)
    a = ap.parse_args()
    m = Path(a.map)
    meta = json.loads((m / "meta.json").read_text())
    N = meta["faceSamples"]
    h = np.load(m / "height.npy").reshape(-1)
    prov = np.load(m / "province.npy").reshape(-1)
    sand = np.load(m / "sand.npy").reshape(-1)
    lat0, lat1, lon0, lon1 = a.box if a.box else (-90, 90, -180, 180)
    W = a.w
    H = int(round(W * (lat1 - lat0) / (lon1 - lon0)))
    lats = np.linspace(lat1, lat0, H)
    lons = np.linspace(lon0, lon1, W)
    LO, LA = np.meshgrid(lons, lats)
    d = cube.dir_of_latlon(LA, LO)
    idx = cube.index_of(d, N)
    hh = h[idx]
    pp = prov[idx]
    ss = sand[idx]
    rgb = np.zeros((H, W, 3), np.float32)
    for k, c in COL.items():
        rgb[pp == k] = c
    sea_tone = np.clip(ss / 120.0, 0, 1)[..., None]
    rgb = np.where((pp == 2)[..., None], rgb * (1.05 - 0.2 * sea_tone), rgb)
    # hillshade from the north-west, exaggerated to read at this scale
    R = meta["radiusM"]
    dy = (lat1 - lat0) / H * np.pi / 180 * R
    dx = (lon1 - lon0) / W * np.pi / 180 * R * np.cos(np.radians(LA))
    gy, gx = np.gradient(hh)
    gx = gx / np.maximum(dx, 1)
    gy = -gy / dy
    ex = 25.0
    nx, ny = -gx * ex, -gy * ex
    nz = 1.0
    l = np.array([-0.5, 0.5, 0.7])
    l /= np.linalg.norm(l)
    shade = (nx * l[0] + ny * l[1] + nz * l[2]) / np.sqrt(nx * nx + ny * ny + 1)
    rgb *= np.clip(0.55 + 0.6 * shade, 0.2, 1.3)[..., None]
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    if a.places:
        dr = ImageDraw.Draw(img)
        for p in json.loads(Path(a.places).read_text(encoding="utf-8"))["places"]:
            x = (p["lon"] - lon0) / (lon1 - lon0) * W
            y = (lat1 - p["lat"]) / (lat1 - lat0) * H
            if 0 <= x < W and 0 <= y < H:
                dr.ellipse([x - 3, y - 3, x + 3, y + 3], outline=(20, 20, 160), width=2)
                dr.text((x + 5, y - 6), p["id"], fill=(20, 20, 120))
    img.save(a.out)
    print(a.out, img.size)


if __name__ == "__main__":
    main()
