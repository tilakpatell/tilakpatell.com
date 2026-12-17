"""Add the air between the camera and the land to a rendered frame: L = L_land T + L_air.

  apply(rgb, depth, cam, table) -> rgb with the air

rgb: the beauty in cd/m2; depth: Karma's camera depth (inf where the sky shows, left as the dome
drew it); cam: render.camera_info; table: aerial.py's npz for the setting and the camera's height.
Each pixel's direction picks the table's lat-long cell (bilinear) and its distance the step along
it (linear between log-spaced distances). Pure numpy.
"""
import glob
import json
import math
import os
import sys

import numpy as np


def load(path):
    z = np.load(path)
    out = {"inscatter": z["inscatter"], "transmit": z["transmit"], "distances": z["distances"], "info": json.loads(str(z["info"]))}
    if "single" in z.files:
        out["single"] = z["single"]
    return out


def sky_dir(master, setting):
    """The setting's folder in the published sky: sky/<version>/<setting> as sky/current.json names it, or
    the unversioned sky/<setting> of 17 December."""
    sky = os.path.join(master, "sky")
    cur = os.path.join(sky, "current.json")
    if os.path.exists(cur):
        with open(cur, encoding="utf-8") as f:
            d = os.path.join(sky, json.load(f)["version"], setting)
        if os.path.isdir(d):
            return d
    return os.path.join(sky, setting)


def for_frame(master, setting, height):
    """What a frame needs from the sky: (table, shade, where). The table is the setting's at the camera height
    nearest this one (in log); shade is the land's shade in the air over the land version the sky was published
    for (None in the unversioned layout without one). Then: apply(rgb, depth, dirs, cos, table, cam_pos=eye, shade=shade)."""
    d = sky_dir(master, setting)
    best = None
    for p in glob.glob(os.path.join(d, f"aerial-{setting}-*m.npz")):
        try:
            hm = float(os.path.basename(p)[len(f"aerial-{setting}-"):-len("m.npz")])
        except ValueError:
            continue
        k = abs(math.log(max(hm, 0.01)) - math.log(max(height, 0.01)))
        if best is None or k < best[0]:
            best = (k, p)
    if best is None:
        return None, None, {"dir": d}
    shades = sorted(glob.glob(os.path.join(d, "shade-*.npz"))) or [p for p in [os.path.join(d, "shade.npz")] if os.path.exists(p)]
    shade = None
    if shades:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import shade as SH
        shade = SH.Shade(shades[0])
    return load(best[1]), shade, {"dir": d, "table": best[1], "shade": shades[0] if shades else None}


def lit_at(shade, cam_pos):
    """How much of the first sun reaches the camera itself (1 without a shade map): for camera.meter_lux."""
    if shade is None:
        return 1.0
    x, y, z = cam_pos
    return float(shade.lit(np.array([x], float), np.array([-z], float), np.array([y], float))[0])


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