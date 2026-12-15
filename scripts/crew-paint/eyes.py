"""Draws the heroes' eye maps: an iris of each one's own colour on a shaded white.

    python scripts/crew-paint/eyes.py <out>

    out  where the maps go: <iris>.<1k|512>.webp, a colour map each

The 2017 game's heroes share one 256 map, a grey iris on a flat white, and the
game's shader tints it; the site has no such shader, so every hero had the same
grey doll's eye. These are drawn, not enlarged: the eye mesh maps its front face
onto the map as a disc about its middle (0.46 of the map to the eyeball's edge),
turned differently on each eye, so everything here is round about the centre. The
iris is 0.19 of the map across its radius, as the game's is. The white darkens and
reddens toward the lids, which is what stops an eye from staring; the glint is
left to the material's clear coat (crewPaint.js), so none is painted in.
"""
import os
import sys

import cv2
import numpy as np

from maps import noise, smooth, write_webp

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

# iris: (inner colour by the pupil, outer colour, the ring round it), sRGB 0..1
IRISES = {
    'blue': ((0.44, 0.58, 0.72), (0.16, 0.30, 0.48), (0.05, 0.09, 0.15)),
    'steel': ((0.55, 0.62, 0.66), (0.27, 0.36, 0.44), (0.08, 0.11, 0.14)),
    'hazel': ((0.44, 0.33, 0.17), (0.24, 0.21, 0.12), (0.08, 0.06, 0.04)),
    'brown': ((0.46, 0.28, 0.14), (0.24, 0.13, 0.07), (0.07, 0.04, 0.03)),
    'dark': ((0.26, 0.15, 0.08), (0.12, 0.07, 0.04), (0.03, 0.02, 0.02)),
    'sith': ((0.95, 0.74, 0.20), (0.80, 0.36, 0.08), (0.42, 0.06, 0.03)),
}
IRIS = 0.19          # the iris's radius, of the map
PUPIL = 0.062


def eye(name, S):
    inner, outer, ring = (np.array(c, np.float32) for c in IRISES[name])
    seed = sum(map(ord, name))
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    dx, dy = (x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5
    r = np.hypot(dx, dy)
    a = np.arctan2(dy, dx)
    # the white: warm, darker and pinker toward the lids, with a few veins from the edge
    white = np.array((0.70, 0.68, 0.65), np.float32)       # (a white that is lit, not one that glows)
    edge = smooth(r, 0.17, 0.36)                      # (the lids' shade begins at the iris: an open eye shows little past 0.33)
    col = white[None, None] * (1 - 0.58 * edge[:, :, None])
    col[:, :, 1] *= 1 - 0.16 * edge
    col[:, :, 2] *= 1 - 0.20 * edge
    rng = np.random.default_rng(seed)
    veins = np.zeros((S, S), np.float32)
    for _ in range(26):
        t = rng.uniform(0, 2 * np.pi)
        p = np.array((0.5 + 0.47 * np.cos(t), 0.5 + 0.47 * np.sin(t))) * S
        heading = t + np.pi + rng.normal(0, 0.3)
        pts = [p.copy()]
        for _ in range(int(rng.uniform(8, 20))):
            heading += rng.normal(0, 0.35)
            p = p + np.array((np.cos(heading), np.sin(heading))) * S * 0.012
            pts.append(p.copy())
        cv2.polylines(veins, [np.array(pts, np.int32)], False, float(rng.uniform(0.3, 0.9)), max(1, S // 700), cv2.LINE_AA)
    veins = cv2.GaussianBlur(veins, (0, 0), S / 900) * smooth(r, 0.24, 0.40)
    col[:, :, 1] *= 1 - 0.45 * veins
    col[:, :, 2] *= 1 - 0.50 * veins
    # the iris: fibres out from the pupil, a paler collar by it, a dark ring at its rim
    t = (r / IRIS).clip(0, 1)
    fibre = noise(S, S / 16, S / 5, seed)                        # (broad blotches)
    spokes = 0.5 + 0.5 * np.sin(a * 46 + 6 * noise(S, S / 40, S / 10, seed + 1))
    fine = 0.5 + 0.5 * np.sin(a * 130 + 9 * noise(S, S / 60, S / 16, seed + 2))
    streak = 0.55 * spokes + 0.45 * fine
    base = inner[None, None] * (1 - t[:, :, None]) + outer[None, None] * t[:, :, None]
    iris = base * (0.56 + 0.40 * streak + 0.16 * (fibre - 0.5))[:, :, None]
    collar = np.exp(-(((r - PUPIL * 1.45) / (PUPIL * 0.45)) ** 2))
    iris = iris * (1 + 0.35 * collar[:, :, None])
    rim = smooth(t, 0.72, 1.0)
    iris = iris * (1 - rim[:, :, None]) + ring[None, None] * rim[:, :, None]
    m = 1 - smooth(r, IRIS * 0.96, IRIS * 1.06)       # (a soft limbus, never a hard line)
    col = col * (1 - m[:, :, None]) + iris * m[:, :, None]
    pupil = 1 - smooth(r, PUPIL * 0.92, PUPIL * 1.08)
    col = col * (1 - pupil[:, :, None]) + np.array((0.012, 0.010, 0.010), np.float32)[None, None] * pupil[:, :, None]
    return col.clip(0, 1)


for name in IRISES:
    big = eye(name, 2048)                             # (drawn at twice the largest cut, then reduced)
    for size, cut in ((1024, '1k'), (512, '512')):
        path = os.path.join(OUT, f'{name}.{cut}.webp')
        q = write_webp(path, cv2.resize(big, (size, size), interpolation=cv2.INTER_AREA), 92)
        print(f'{os.path.basename(path)} {size} q{q} {os.path.getsize(path) / 1024:.0f} KiB', flush=True)
