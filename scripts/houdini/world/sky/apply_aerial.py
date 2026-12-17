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
    out = {"inscatter": z["inscatter"], "transmit": z["transmit"], "distances": z["distances"], "info": json.loads(str(z["info"]))}
    if "single" in z.files:
        out["single"] = z["single"]
    return out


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


def apply(rgb, depth, dirs, cos_axis, table, cam_pos=None, shade=None, chunk=65536):
    """The air added to every pixel that shows land. With `shade` (shade.Shade) and the table's single
    scattering, the suns' share of the air is taken out wherever the land shades it, step by step along the
    ray: the air in a canyon's shadow is lit by the sky alone."""
    if depth is None:
        return rgb
    hit = np.isfinite(depth)
    out = rgb.copy()
    if not hit.any():
        return out
    d_all = dirs[hit]
    dist_all = depth[hit] / np.maximum(cos_axis[hit], 1e-6)
    ds = table["distances"]
    mids = 0.5 * (ds[:-1] + ds[1:])
    shaded = shade is not None and cam_pos is not None and "single" in table
    res = np.empty((len(dist_all), 3), np.float32)
    T_all = np.empty((len(dist_all), 3), np.float32)
    for s in range(0, len(dist_all), chunk):
        d, dist = d_all[s:s + chunk], dist_all[s:s + chunk]
        az = (np.arctan2(d[:, 0], -d[:, 2]) / (2 * math.pi)) % 1.0
        el = np.arcsin(np.clip(d[:, 1], -1, 1))
        v = (math.pi / 2 - el) / math.pi
        ins = _bilinear(table["inscatter"], az, v)  # n x D x 3
        tr = _bilinear(table["transmit"], az, v)
        k = np.clip(np.searchsorted(ds, dist) - 1, 0, len(ds) - 2)
        t = np.clip((dist - ds[k]) / (ds[k + 1] - ds[k]), 0, 1)[:, None]
        idx = np.arange(len(dist))
        L = ins[idx, k] * (1 - t) + ins[idx, k + 1] * t
        T = tr[idx, k] * (1 - t) + tr[idx, k + 1] * t
        if shaded:
            sgl = _bilinear(table["single"], az, v)
            # each whole step before the land: its share of the suns' light, lost where the land shades it
            p = np.asarray(cam_pos)[None, None, :] + d[:, None, :] * mids[None, :, None]
            lit = shade.lit(p[..., 0], -p[..., 2], p[..., 1])
            whole = np.arange(len(mids))[None, :] < k[:, None]
            loss = (((1 - lit) * whole)[..., None] * (sgl[:, 1:] - sgl[:, :-1])).sum(1)
            # and the part step up to the land
            last = np.asarray(cam_pos)[None, :] + d * (0.5 * (ds[k] + dist))[:, None]
            lit_last = shade.lit(last[:, 0], -last[:, 2], last[:, 1])
            s_end = sgl[idx, k] * (1 - t) + sgl[idx, k + 1] * t
            loss += (1 - lit_last)[:, None] * (s_end - sgl[idx, k])
            L = L - loss
        res[s:s + chunk] = L
        T_all[s:s + chunk] = T
    out[hit] = rgb[hit] * T_all + res
    return out