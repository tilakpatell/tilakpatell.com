"""What a seed gives each solved family: where the cloud is denser before
the light or the blast arrives, never the form itself (the solve cuts that).
Pure numpy, no Houdini, so `check.py` runs it with plain Python.

Units are the brick's box, -1..1 on each axis, y up; the eye of the preview
march is at +z. `star` is the direction toward the light that cuts the cloud.
`tune` is the look the site starts a member with: gas, dust, face, size
(houdiniShape.js's uShapeTune).

  walls     the ionised cliffs of a cavity's wall (Carina, NGC 3324: Webb's
            Cosmic Cliffs, weic2205a): a thick slab whose top and front the
            cluster above eats, dense cores left standing as peaks, thin
            pockets eaten into bays; its foot thins into the cloud below.
  globules  a handful of small dense cores in a thin cloud the light clears
            (IC 2944, Thackeray's globules): what each core shades is left
            as its tail.
  shells    a supernova's blast running into uneven gas (the Veil, heic1520a):
            the gas's density, a gradient toward a denser cloud on one side,
            cloudlets that dent the front, and how far the blast has run.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from nebula_lib import rng  # noqa: E402

FAMILIES = ("walls", "globules", "shells")
TUNE = {"walls": [420, 170, 3, 1.85], "globules": [420, 200, 3, 1.85], "shells": [520, 60, 1, 1.85]}


def unit(v):
    v = np.asarray(v, np.float64)
    return v / np.linalg.norm(v)


def floats(v):
    return [float(x) for x in v]


def walls_layout(seed):
    """The slab is y below the crest line and z behind the front face. The
    cluster stands above the cavity and in front of the wall, so its light
    falls on the crest and rakes down the face the eye sees."""
    r = rng(seed + 15485863)
    star = unit([r.uniform(-0.35, 0.35), 1.0, r.uniform(0.3, 0.55)])
    crest = float(r.uniform(-0.02, 0.14))
    peaks = []
    for x in np.sort(r.uniform(-0.7, 0.7, int(r.integers(3, 7)))):
        z = r.uniform(-0.35, 0.2)
        rise = r.uniform(0.12, 0.42)
        lean = r.uniform(-0.1, 0.1)
        peaks.append({"base": floats([x, crest - 0.35, z]), "top": floats([x + lean, crest + rise, z + r.uniform(-0.05, 0.12)]),
                      "radius": float(r.uniform(0.05, 0.11)), "dense": float(r.uniform(1.6, 3.2))})
    bays = []
    for _ in range(int(r.integers(1, 4))):
        bays.append({"at": floats([r.uniform(-0.65, 0.65), crest + r.uniform(-0.15, 0.05), r.uniform(-0.2, 0.3)]),
                     "radius": float(r.uniform(0.14, 0.3)), "thin": float(r.uniform(0.5, 0.85))})
    return {"family": "walls", "seed": int(seed), "star": floats(star), "crest": crest,
            "relief": float(r.uniform(0.16, 0.26)), "tilt": float(r.uniform(-0.18, 0.18)),
            "front": float(r.uniform(0.2, 0.4)), "peaks": peaks, "bays": bays, "tune": TUNE["walls"]}


def globules_layout(seed):
    """Three to seven cores, one larger, in a thin cloud that fills the
    middle of the box. The light comes from a side, a little from above;
    each core sits so that its shade (its tail to be) stays in the box."""
    r = rng(seed + 32452843)
    side = 1.0 if r.random() < 0.5 else -1.0
    star = unit([side * r.uniform(0.7, 1.0), r.uniform(0.25, 0.7), r.uniform(-0.45, 0.15)])
    cores = []
    for i in range(int(r.integers(3, 8))):
        big = i == 0
        radius = r.uniform(0.11, 0.16) if big else r.uniform(0.035, 0.09)
        for _ in range(60):
            at = np.array([r.uniform(-0.55, 0.55), r.uniform(-0.5, 0.5), r.uniform(-0.3, 0.3)]) + star * 0.25
            tail = at - star * 0.55  # its shade runs away from the light
            apart = all(np.linalg.norm(at - np.array(c["at"])) > radius + c["radius"] + 0.12 for c in cores)
            if np.all(np.abs(at) < 0.72) and np.all(np.abs(tail) < 0.85) and apart:
                break
        cores.append({"at": floats(at), "radius": float(radius), "axis": floats(unit(r.normal(0, 1, 3))),
                      "stretch": float(r.uniform(1.0, 1.7)), "dense": float(r.uniform(3.0, 5.0) if big else r.uniform(2.2, 4.0))})
    return {"family": "globules", "seed": int(seed), "star": floats(star), "cores": cores,
            "ambient": float(r.uniform(0.22, 0.34)), "reach": float(r.uniform(0.72, 0.85)), "tune": TUNE["globules"]}


def shells_layout(seed):
    """The blast went off near the box's middle and has run to about
    `radius`. The gas it runs into thickens along `gradient` (the Veil's
    bright eastern arc is where it meets a denser cloud), cloudlets near
    the front dent it, and on one side the gas may thin to let it bulge.
    `star` is only the site's light direction: a shell is lit by its shock."""
    r = rng(seed + 49979687)
    centre = r.uniform(-0.1, 0.1, 3)
    radius = float(r.uniform(0.56, 0.68))
    gradient = unit(r.normal(0, 1, 3))
    clouds = []
    for _ in range(int(r.integers(2, 6))):
        u = unit(gradient * 0.8 + r.normal(0, 1, 3))
        clouds.append({"at": floats(centre + u * radius * r.uniform(0.9, 1.15)), "radius": float(r.uniform(0.07, 0.16)),
                       "dense": float(r.uniform(2.5, 6.0))})
    thin = None
    if r.random() < 0.7:
        thin = {"toward": floats(unit(-gradient + r.normal(0, 0.6, 3))), "width": float(r.uniform(0.35, 0.6)), "by": float(r.uniform(0.2, 0.4))}
    return {"family": "shells", "seed": int(seed), "star": [0.0, 1.0, 0.0], "centre": floats(centre), "radius": radius,
            "gradient": floats(gradient), "rise": float(r.uniform(0.25, 0.6)), "clouds": clouds, "thin": thin, "tune": TUNE["shells"]}


LAYOUTS = {"walls": walls_layout, "globules": globules_layout, "shells": shells_layout}
