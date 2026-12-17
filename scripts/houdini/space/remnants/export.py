"""A solved remnant's shell -> the maps the site reads. Plain Python (numpy,
Pillow), no Houdini:

    python scripts/houdini/space/remnants/export.py <solve folder> <member folder> [--member remnant-1]

The shell is a sphere of six faces, n by n points each (n = 2^k + 1, so a
coarser level is every other point of the finer: the same sheet, fewer
triangles). Each map is an atlas of the six faces, three across and two
down, face f at column f % 3, row f // 3, n by n texels a face:

  shape-<n>-hi.webp, shape-<n>-lo.webp   where each point is: x, y, z in
      R, G, B as 16 bits split in two (hi * 256 + lo) over meta.json's
      `box`, so a point is placed to a 65,536th of the box
  light-<n>.webp   what the sheet gives off there (shell_light.py): R its
      brightness as sqrt(flux), G how fast its shock is (which lines it
      shines in), B how far its cooler lines lag behind the front

All lossless, alpha 255. meta.json: n per tier, box, the radiative edge, centre,
the reach (the sheet's mean radius, which the site scales to the cloud's).
"""
import argparse
import json
import os
import shutil
import subprocess

import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shell_light import light as light_of  # noqa: E402


def atlas(faces):
    """(6, n, n, c) -> (2n, 3n, c)"""
    n = faces.shape[1]
    out = np.zeros((2 * n, 3 * n) + faces.shape[3:], faces.dtype)
    for f in range(6):
        r, c = divmod(f, 3)
        out[r * n:(r + 1) * n, c * n:(c + 1) * n] = faces[f]
    return out


def soften(a, passes):
    """(6, n, n) -> the same, each face box-blurred `passes` times over 3 x 3 (edges held). A shock glows over its
    cooling region, wider than one of the grid's cells, so a piece's light is its neighbours' too; without this a
    piece whose shock is just radiative beside one just not draws its triangles in blocks of light and dark. A
    coarser tier blurs once a step it skips (its light the mean of what its points stand for, not a sample)."""
    for _ in range(passes):
        p = np.pad(a, ((0, 0), (1, 1), (1, 1)), mode="edge")
        a = sum(p[:, 1 + dj:p.shape[1] - 1 + dj, 1 + di:p.shape[2] - 1 + di] for dj in (-1, 0, 1) for di in (-1, 0, 1)) / 9.0
    return a


def save(path, rgb):
    rgba = np.dstack([rgb, np.full(rgb.shape[:2], 255, np.uint8)])
    png = path[:-5] + ".png"
    Image.fromarray(rgba, "RGBA").save(png)
    cwebp = shutil.which("cwebp")
    if cwebp:
        subprocess.run([cwebp, "-quiet", "-lossless", "-z", "9", "-exact", "-metadata", "none", png, "-o", path], check=True)
        os.remove(png)
    else:
        Image.fromarray(rgba, "RGBA").save(path, lossless=True, quality=100, method=6, exact=True)
        os.remove(png)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("solve")
    ap.add_argument("member")
    ap.add_argument("--member-name", default=None)
    ap.add_argument("--smallest", type=int, default=65)
    ap.add_argument("--edge", type=float, default=1e-4, help="the cooling time under which a shock shines (shell_light)")
    args = ap.parse_args()
    data = np.load(os.path.join(args.solve, "shell.npz"))
    with open(os.path.join(args.solve, "solve.json")) as f:
        solve = json.load(f)
    P, vs, rho = data["P"].astype(np.float64), np.maximum(data["vs"], 0).astype(np.float64), data["rho"].astype(np.float64)
    centre = data["centre"].astype(np.float64)
    n = P.shape[1]
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    pad = (hi - lo) * 1e-3
    lo, hi = lo - pad, hi + pad
    flux, fast, lag = light_of(vs, rho, edge=args.edge)
    flux, fast, lag = (soften(a, 1) for a in (flux, fast, lag))
    os.makedirs(args.member, exist_ok=True)
    tiers = []
    step = 1
    while True:
        m = (n - 1) // step + 1
        sl = (slice(None), slice(None, None, step), slice(None, None, step))
        q = np.round((P[sl] - lo) / (hi - lo) * 65535).clip(0, 65535).astype(np.uint16)
        save(os.path.join(args.member, "shape-%d-hi.webp" % m), atlas((q >> 8).astype(np.uint8)))
        save(os.path.join(args.member, "shape-%d-lo.webp" % m), atlas((q & 255).astype(np.uint8)))
        light = np.stack([np.sqrt(soften(flux, step)[sl]), soften(fast, step)[sl], soften(lag, step)[sl]], -1)
        save(os.path.join(args.member, "light-%d.webp" % m), atlas(np.round(light * 255).astype(np.uint8)))
        tiers.append({"n": m, "bytes": sum(os.path.getsize(os.path.join(args.member, "%s-%d%s.webp" % (k, m, s))) for k, s in (("shape", "-hi"), ("shape", "-lo"), ("light", "")))})
        if (m - 1) // 2 + 1 < args.smallest or (n - 1) % (step * 2):
            break
        step *= 2
    meta = {"family": "remnant", "member": args.member_name or os.path.basename(os.path.normpath(args.member)), "tiers": tiers,
            "faces": "3 x 2 atlas, face f at column f % 3, row f // 3; faces: +z,-z,+x,-x,+y,-y (shell_solve.FACES)",
            "box": [lo.tolist(), hi.tolist()], "edge": args.edge, "centre": centre.tolist(),
            "reach": float(solve["reach"]), "seed": solve["seed"], "solve": {k: solve[k] for k in ("n", "res", "frames", "seconds", "opts", "houdini")}}
    with open(os.path.join(args.member, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({"member": args.member, "tiers": tiers}))


main()
