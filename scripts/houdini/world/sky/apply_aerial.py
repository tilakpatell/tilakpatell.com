"""Add the air between the camera and the land to a rendered frame: L = L_land T + L_air.

  apply(rgb, depth, cam, table) -> rgb with the air

rgb: the beauty in cd/m2; depth: Karma's camera depth (inf where the sky shows, left as the dome
drew it); cam: render.camera_info; table: aerial.py's npz for the setting and the camera's height.
Each pixel's direction picks the table's lat-long cell (bilinear) and its distance the step along
it (linear between log-spaced distances). Pure numpy.
"""
import json
import math

import numpy as np


def load(path):
    z = np.load(path)
    return {"inscatter": z["inscatter"], "transmit": z["transmit"], "distances": z["distances"], "info": json.loads(str(z["info"]))}


def _bilinear(table, u, v):
    """table [rows, cols, ...] sampled at u (0..1 round the azimuth, wrapping) and v (0..1 down from the zenith)."""
    h, w = table.shape[:2]
    x = u * w - 0.5
    y = np.clip(v * h - 0.5, 0, h - 1)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx = (x - x0)[..., None, None]
    fy = (y - y0)[..., None, None]
    x0w, x1w = x0 % w, (x0 + 1) % w
    y1 = np.minimum(y0 + 1, h - 1)
    return ((1 - fx) * (1 - fy) * table[y0, x0w] + fx * (1 - fy) * table[y0, x1w]
            + (1 - fx) * fy * table[y1, x0w] + fx * fy * table[y1, x1w])


def apply(rgb, depth, dirs, cos_axis, table):
    if depth is None:
        return rgb
    hit = np.isfinite(depth)
    out = rgb.copy()
    if not hit.any():
        return out
    d = dirs[hit]
    dist = depth[hit] / np.maximum(cos_axis[hit], 1e-6)
    az = (np.arctan2(d[:, 0], -d[:, 2]) / (2 * math.pi)) % 1.0
    el = np.arcsin(np.clip(d[:, 1], -1, 1))
    v = (math.pi / 2 - el) / math.pi
    ins = _bilinear(table["inscatter"], az, v)  # n x D x 3
    tr = _bilinear(table["transmit"], az, v)
    ds = table["distances"]
    k = np.clip(np.searchsorted(ds, dist) - 1, 0, len(ds) - 2)
    t = np.clip((dist - ds[k]) / (ds[k + 1] - ds[k]), 0, 1)[:, None]
    idx = np.arange(len(dist))
    L = ins[idx, k] * (1 - t) + ins[idx, k + 1] * t
    T = tr[idx, k] * (1 - t) + tr[idx, k + 1] * t
    out[hit] = rgb[hit] * T + L
    return out
