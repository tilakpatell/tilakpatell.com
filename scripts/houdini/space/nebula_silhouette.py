"""The silhouette of a bake: its dust in black on a flat glow, seen along the
site's front camera (+z) and from its side camera (55 degrees round), so a
form is judged by its outline alone before any light is drawn on it.

    py -3.12 scripts/houdini/space/nebula_silhouette.py <bake folder> [<more>...] --out <png>

Each folder is one bake (<out>/<family>-<seed>, as nebula_bake.py writes it);
each becomes a row of two panels, front and side, in one PNG.
"""
import argparse
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nebula_lib as lib  # noqa: E402


def read_png(path):
    from PIL import Image  # (only here: the bake itself runs in hython, which has no PIL)
    return np.asarray(Image.open(path).convert("RGBA"))


def dust_of(folder):
    meta = json.load(open(os.path.join(folder, "meta.json")))
    tier = meta["tiers"][0]
    n = tier["size"]
    cube = lib.unpack_atlas(read_png(os.path.join(folder, tier["file"])), n)  # (z, y, x)
    return lib.decode(cube[..., 1], tier["dustMax"]), meta


def turned(dust, degrees):
    """The cube turned about y (the site's up) so the camera looks along +z."""
    if not degrees:
        return dust
    n = dust.shape[0]
    c = (n - 1) / 2
    a = math.radians(degrees)
    z, y, x = np.meshgrid(np.arange(n), np.arange(n), np.arange(n), indexing="ij")
    xs = c + (x - c) * math.cos(a) - (z - c) * math.sin(a)
    zs = c + (x - c) * math.sin(a) + (z - c) * math.cos(a)
    xi, zi = np.clip(np.rint(xs).astype(int), 0, n - 1), np.clip(np.rint(zs).astype(int), 0, n - 1)
    out = dust[zi, y, xi]
    out[(xs < 0) | (xs > n - 1) | (zs < 0) | (zs > n - 1)] = 0
    return out


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def panel(dust, top, tune=(420, 170, 3, 1.85)):
    """The dust's shadow as the site's march takes it (brick.js: solid above a
    narrow threshold on sqrt(dust / top), the thin dust round it as its square),
    through the brick at BRICK_TUNE's opacity and fill."""
    n = dust.shape[0]
    g = np.sqrt(np.clip(dust / top, 0, 1))
    solid = smoothstep(0.29, 0.35, g)
    opacity = tune[1] * (solid * (0.5 + 0.8 * g) + 0.22 * g * g * (1 - solid))
    tau = opacity.sum(axis=0) * (2.0 / n) / tune[3]  # (y, x): the path in the cloud's radii
    shade = np.exp(-tau)
    glow = np.array([0.45, 0.72, 0.70])  # (a flat cavity glow: only the outline speaks)
    img = shade[..., None] * glow[None, None, :]
    return (np.clip(img, 0, 1)[::-1] * 255).astype(np.uint8)  # (y up)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folders", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--side", type=float, default=55.0)
    args = ap.parse_args()
    rows = []
    for folder in args.folders:
        dust, meta = dust_of(folder)
        top = meta["tiers"][0]["dustMax"]
        rows.append(np.concatenate([panel(dust, top), np.zeros((dust.shape[0], 4, 3), np.uint8), panel(turned(dust, args.side), top)], axis=1))
    width = max(r.shape[1] for r in rows)
    img = np.concatenate([np.pad(r, ((0, 4), (0, width - r.shape[1]), (0, 0))) for r in rows], axis=0)
    from PIL import Image
    Image.fromarray(img).resize((img.shape[1] * 3, img.shape[0] * 3), Image.NEAREST).save(args.out)
    print(args.out, img.shape)


if __name__ == "__main__":
    main()
