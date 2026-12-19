"""A bake's true size: its box across in light-years, from the real height of
the tallest thing in it (houdiniShape.js's extentOf reads it; the site stands
the brick at that size on the map's ruler, sizes.js's betweenSystems).

    py -3.12 nebula_extent.py <bake>/<member> [--tallest LY] [--source TEXT]

measure(dust) is what nebula_bake.py calls on its own dust cube. From the
command line it reads the bake's largest atlas and writes meta.json's extent.
"""

import argparse
import json
import os
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# the real height of each family's tallest column, in light-years, and where that is from
TALLEST = {
    "pillars": (4.0, "NASA/ESA Hubble, Pillars of Creation (2015): the tallest pillar is about four light-years tall"),
}
# (dust below this, of the cube's most, is the thin veil round a column, not the column)
FLOOR = 0.05


def measure(dust, tallest, source):
    """dust (z, y, x), the box -1..1 → the extent: the dust's height in box
    units (top of the tallest column to the foot of the massif) set to the
    real height, so the box's width in light-years."""
    n = dust.shape[1]
    rows = np.nonzero((dust > FLOOR * dust.max()).any(axis=(0, 2)))[0]
    if rows.size == 0:
        raise SystemExit("no dust to measure")
    height = (rows[-1] + 1 - rows[0]) * 2 / n
    box = lambda i: round(float(-1 + (i + .5) * 2 / n), 4)  # noqa: E731 (a voxel's middle, in the box)
    # (the tallest tip: the middle of the dust in its top voxel row; and the dust's middle, for the cameras)
    top = dust[:, rows[-1], :] > FLOOR * dust.max()
    zs, xs = np.nonzero(top)
    return {"unit": "ly", "box": round(2 * tallest / height, 4), "tallest": tallest,
            "tallestBox": round(height, 4), "source": source,
            "tip": [box(xs.mean()), box(rows[-1]), box(zs.mean())],
            "middle": box((rows[0] + rows[-1]) / 2)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("member", help="the bake's member folder, with meta.json and its atlases")
    ap.add_argument("--tallest", type=float, help="the real height in light-years (else the family's)")
    ap.add_argument("--source", help="where that height is from")
    args = ap.parse_args()
    from nebula_sparse import read_cube
    meta_path = os.path.join(args.member, "meta.json")
    meta = json.load(open(meta_path))
    tallest, source = TALLEST.get(meta.get("family"), (None, None))
    tallest, source = args.tallest or tallest, args.source or source
    if not tallest or not source:
        raise SystemExit("give --tallest and --source for a family with no known height")
    sizes = sorted(int(m.group(1)) for f in os.listdir(args.member) if (m := re.match(r"atlas-(\d+)\.(png|webp)$", f)))
    n = sizes[-1]
    name = next(f for f in ("atlas-%d.png" % n, "atlas-%d.webp" % n) if os.path.exists(os.path.join(args.member, f)))
    # (the atlas holds the square root of the dust: squared back before the floor)
    dust = (read_cube(os.path.join(args.member, name), n)[..., 1].astype(np.float32) / 255) ** 2
    meta["extent"] = measure(dust, tallest, source)
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps(meta["extent"]))


if __name__ == "__main__":
    main()
