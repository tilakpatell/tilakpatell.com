"""A working look at a solved shell, on the processor (offline, never a
picture of the site): each quad of the sheet splatted where it falls, as
bright as a thin glowing sheet seen at its angle (its area over |cos|, so a
sheet seen edge on is a thread), coloured by its lines: oxygen's teal where
the shock is fast, hydrogen's red and sulphur's amber where it is slow.

    python scripts/houdini/space/remnants/preview.py <solve folder> <out.png> [--size 1024] [--eye 2.6,0,0] [--look 0,0,0]
"""
import argparse
import os

import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shell_light import light as light_of  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("solve")
    ap.add_argument("out")
    ap.add_argument("--size", type=int, default=1024)
    ap.add_argument("--eye", default="2.6,0,0")
    ap.add_argument("--look", default="0,0,0")
    ap.add_argument("--fov", type=float, default=50)
    ap.add_argument("--gain", type=float, default=1.0)
    ap.add_argument("--sub", type=int, default=3, help="splats a quad's side")
    ap.add_argument("--share", type=float, default=0.3)
    args = ap.parse_args()
    d = np.load(os.path.join(args.solve, "shell.npz"))
    P, vs, rho = d["P"].astype(np.float64), np.maximum(d["vs"], 0), d["rho"]
    c = d["centre"].astype(np.float64)
    P = (P - c) / 0.86
    n = P.shape[1]
    flux, fast, lag = light_of(vs, rho, share=args.share)
    eye = np.array([float(x) for x in args.eye.split(",")])
    look = np.array([float(x) for x in args.look.split(",")])
    fwd = look - eye
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    W = args.size
    Hh = W * 9 // 16
    f = 0.5 * Hh / np.tan(np.radians(args.fov) / 2)
    img = np.zeros((Hh, W, 3))
    s = args.sub
    for face in range(6):
        p = P[face]
        # quads' corners, subdivided bilinearly into s x s splats
        a, b, cc, dd = p[:-1, :-1], p[:-1, 1:], p[1:, 1:], p[1:, :-1]
        q = np.cross(cc - a, dd - b) * 0.5  # area-weighted normal of each quad
        area = np.linalg.norm(q, axis=-1) + 1e-12
        nrm = q / area[..., None]
        light = 0.25 * (flux[face][:-1, :-1] + flux[face][:-1, 1:] + flux[face][1:, 1:] + flux[face][1:, :-1])
        speed = 0.25 * (fast[face][:-1, :-1] + fast[face][:-1, 1:] + fast[face][1:, 1:] + fast[face][1:, :-1])
        colour = speed[..., None] * np.array([0.1, 0.8, 0.85]) + (1 - speed[..., None]) * np.array([1.0, 0.28, 0.18])
        for u in (np.arange(s) + 0.5) / s:
            for v in (np.arange(s) + 0.5) / s:
                x = (1 - u) * (1 - v) * a + u * (1 - v) * b + u * v * cc + (1 - u) * v * dd
                rel = x - eye
                z = rel @ fwd
                ok = z > 0.01
                view = rel / np.linalg.norm(rel, axis=-1, keepdims=True)
                cos = np.abs(np.sum(view * nrm, -1))
                # a quad's share of its pixels: its area projected, over the pixel's area at that depth
                px = f * (rel @ right) / np.maximum(z, 1e-6) + W / 2
                py = -f * (rel @ up) / np.maximum(z, 1e-6) + Hh / 2
                ok &= (px >= 0) & (px < W - 1) & (py >= 0) & (py < Hh - 1)
                # (a thin sheet's light reaching the eye is its own light times its area over the distance squared, whatever
                # its angle: seen edge on, the same light falls in fewer pixels, and that is its thread)
                weight = light * (area / (s * s)) * (f / np.maximum(z, 1e-6)) ** 2 * 1e-3
                xi, yi = px[ok].astype(int), py[ok].astype(int)
                for ch in range(3):
                    np.add.at(img[..., ch], (yi, xi), (weight * colour[..., ch])[ok])
    img = img * args.gain * 40
    out = (np.clip(1 - np.exp(-img), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    Image.fromarray(out).save(args.out)
    print(args.out)


main()
