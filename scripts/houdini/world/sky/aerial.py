"""Aerial perspective from the same air the sky is solved from: what the air does between a camera and the land.

Run with the terrain venv's Python, after make_sky.py:
  python scripts/houdini/world/sky/aerial.py --recipe scripts/houdini/world/recipes/tatooine/sky.json \
      --build C:/Users/tilak/tatooine-master/sky/build --setting noon --height 1.7 --out <folder>

For a camera at a height above the ground it writes <out>/aerial-<setting>-<height>m.npz:
  inscatter   [rows, cols, distances, 3]  the light the air adds over that distance, linear Rec.709 cd/m2
  transmit    [rows, cols, distances, 3]  the share of the land's light that gets through
  distances   the distances in metres (0, then 10 m to 400 km, log-spaced)
Directions are the dome's lat-long (row 0 the zenith, column 0 north, clockwise).
apply_aerial.py looks a frame's pixels up in it by direction and depth: L = L_land T + L_air.

Single scattering is marched with the suns' light through the planet's shadow. Light scattered
more than once enters as an isotropic source, the mean radiance round a point at each height
(J(h), traced by Monte Carlo in atmosphere.py), so the air glows with the sky and the sand under it.
Its scale is set so that looking out to space the table gives the dome itself, so the far land
meets the sky's horizon without a step. Not held: the shade of the land on the air (a canyon's
shadowed air is lit as open air).
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from numba import njit, prange

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import atmosphere as A  # noqa: E402

J_HEIGHTS = np.array([0, 100, 250, 500, 1000, 2000, 3500, 6000, 10000, 16000, 25000, 40000, 100000], dtype=np.float64)


def mean_field(sky, suns, heights, n_az=32, n_el=16, paths=96):
    """J(h): the mean diffuse radiance round a point at each height, spectral (heights x bands)."""
    el = np.arcsin(np.linspace(-1 + 1 / n_el, 1 - 1 / n_el, n_el))  # equal solid angle in elevation
    az = (np.arange(n_az) + 0.5) / n_az * 2 * math.pi
    AZ, EL = np.meshgrid(az, el)
    d = np.stack([np.sin(AZ) * np.cos(EL), np.sin(EL), -np.cos(AZ) * np.cos(EL)], -1).reshape(-1, 3)
    out = []
    for h in heights:
        s, m = sky.radiance(d, suns, height=float(h), paths=paths, steps=48)
        out.append((s + m).mean(0))
    return np.array(out)


@njit(cache=True, inline="always")
def _j_at(h, jh, jv, b):
    n = jh.shape[0]
    if h <= jh[0]:
        return jv[0, b]
    for i in range(n - 1):
        if h < jh[i + 1]:
            t = (h - jh[i]) / (jh[i + 1] - jh[i])
            return jv[i, b] * (1 - t) + jv[i + 1, b] * t
    return jv[n - 1, b]


@njit(cache=True, parallel=True)
def _tables(dirs, dists, cam_r, suns_dir, suns_e, bands, geo, table, jh, jv, sub):
    n = dirs.shape[0]
    nd = dists.shape[0]
    nb = bands.shape[0]
    ins_single = np.zeros((n, nd, nb))
    ins_multi = np.zeros((n, nd, nb))
    trans = np.ones((n, nd, nb))
    R = geo[0]
    for i in prange(n):
        vx, vy, vz = dirs[i, 0], dirs[i, 1], dirs[i, 2]
        for b in range(nb):
            sr, sds, sda, so, g = bands[b, 0], bands[b, 1], bands[b, 2], bands[b, 3], bands[b, 4]
            od = 0.0
            acc_s = 0.0
            acc_m = 0.0
            for k in range(1, nd):
                a0 = dists[k - 1]
                a1 = dists[k]
                for q in range(sub):
                    t0 = a0 + (a1 - a0) * q / sub
                    t1 = a0 + (a1 - a0) * (q + 1) / sub
                    t = 0.5 * (t0 + t1)
                    ds = t1 - t0
                    px = vx * t
                    py = cam_r + vy * t
                    pz = vz * t
                    rp = math.sqrt(px * px + py * py + pz * pz)
                    h = rp - R
                    if h < 0.0:
                        h = 0.0
                    m = math.exp(-h / geo[2])
                    d = math.exp(-h / geo[3])
                    o = max(0.0, 1.0 - abs(h - geo[4]) / geo[5])
                    sun = 0.0
                    for s in range(suns_dir.shape[0]):
                        sx, sy, sz = suns_dir[s, 0], suns_dir[s, 1], suns_dir[s, 2]
                        mus = (px * sx + py * sy + pz * sz) / rp
                        cm, cd, co = A._lookup(table, geo, max(rp, R + 1.0), mus)
                        if cm < 0.0:
                            continue
                        tr = math.exp(-(sr * cm + (sds + sda) * cd + so * co))
                        c = vx * sx + vy * sy + vz * sz
                        sun += suns_e[s, b] * tr * (sr * m * A._phase_r(c) + sds * d * A._phase_cs(c, g))
                    multi = (sr * m + sds * d) * _j_at(h, jh, jv, b)
                    sigma = sr * m + (sds + sda) * d + so * o
                    tc = math.exp(-od)
                    within = (1.0 - math.exp(-sigma * ds)) / sigma if sigma > 0.0 else ds
                    acc_s += tc * sun * within
                    acc_m += tc * multi * within
                    od += sigma * ds
                ins_single[i, k, b] = acc_s
                ins_multi[i, k, b] = acc_m
                trans[i, k, b] = math.exp(-od)
    return ins_single, ins_multi, trans


def build(recipe, build_dir, setting, height, w=256, h=128, nd=72, far=400e3):
    weather = recipe["settings"][setting].get("weather")
    aod = recipe["weather"][weather]["aod550"] if weather else None
    sky = A.Sky(recipe, aod=aod)
    suns = A.setting_suns(recipe, setting)
    t0 = time.time()
    jv = mean_field(sky, suns, J_HEIGHTS)
    t1 = time.time()
    dists = np.concatenate([[0.0], np.geomspace(10.0, far, nd - 1)])
    dirs = A.latlong_dirs(w, h).reshape(-1, 3)
    cam_r = sky.geo[0] + max(height, 0.5)
    s_in, m_in, tr = _tables(np.ascontiguousarray(dirs), dists, cam_r, np.ascontiguousarray(suns), np.ascontiguousarray(sky.e0),
                             sky.bands, sky.geo, sky.table, J_HEIGHTS, jv, 8)
    t2 = time.time()
    # the dome, as solved, looking out: scale the isotropic higher orders so the table's far end
    # gives it, row by row (above the horizon), and keep the scale's row profile for the rows below
    dome = np.load(os.path.join(build_dir, setting, "dome.npy"))
    rows = np.linspace(0, dome.shape[0] - 1, h).astype(int)
    cols = np.linspace(0, dome.shape[1] - 1, w).astype(int)
    dome_s = dome[rows][:, cols]
    single_rgb = A.spectrum_to_rec709(s_in, sky.nm).reshape(h, w, nd, 3)
    multi_rgb = A.spectrum_to_rec709(m_in, sky.nm).reshape(h, w, nd, 3)
    up = A.latlong_dirs(w, h)[..., 1] > 0.02
    want = dome_s - single_rgb[:, :, -1]
    have = multi_rgb[:, :, -1]
    ratio = np.where(up[..., None], want / np.maximum(have, 1e-6), np.nan)
    row_scale = np.nanmedian(ratio, axis=1)  # h x 3
    last = np.where(~np.isnan(row_scale[:, 1]))[0].max()
    row_scale[last + 1:] = row_scale[last]
    row_scale = np.clip(np.nan_to_num(row_scale, nan=1.0), 0.3, 3.0)
    inscatter = single_rgb + multi_rgb * row_scale[:, None, None, :]
    # transmittance per channel, weighted by the light of sunlit sand (the suns' spectrum times its albedo)
    surf = (sky.e0.sum(0) * sky.air.albedo)
    tr = tr.reshape(h, w, nd, -1)
    t_rgb = A.spectrum_to_rec709(tr * surf, sky.nm) / A.spectrum_to_rec709(surf, sky.nm)
    info = {
        "setting": setting, "heightM": height, "aod550": aod, "rows": h, "cols": w, "distances": int(nd), "farM": far,
        "seconds": {"meanField": round(t1 - t0, 1), "tables": round(t2 - t1, 1)},
        "higherOrderScaleByRow": {"min": float(row_scale.min()), "max": float(row_scale.max()), "median": float(np.median(row_scale))},
        "meanFieldAtGroundCdm2": float(A.spectrum_to_xyz(jv[0], sky.nm)[1]),
    }
    # the single scattering of the suns kept apart: where the land shades the air, only it goes (apply_aerial)
    return inscatter.astype(np.float32), np.clip(t_rgb, 0, 1).astype(np.float32), dists.astype(np.float32), info, single_rgb.astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recipe", required=True)
    ap.add_argument("--build", required=True)
    ap.add_argument("--setting", required=True)
    ap.add_argument("--height", type=float, default=1.7)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    recipe = A.load_recipe(a.recipe)
    ins, tr, d, info, single = build(recipe, a.build, a.setting, a.height)
    os.makedirs(a.out, exist_ok=True)
    path = os.path.join(a.out, f"aerial-{a.setting}-{a.height:g}m.npz")
    tmp = path[:-4] + ".new.npz"  # written beside, then renamed over: a render may be reading the old one
    np.savez_compressed(tmp, inscatter=ins, single=single, transmit=tr, distances=d, info=json.dumps(info))
    os.replace(tmp, path)
    # what the air does at the distances the plan names, looking level, 90 degrees from Tatoo I
    sun_az = math.degrees(math.atan2(A.setting_suns(recipe, a.setting)[0][0], -A.setting_suns(recipe, a.setting)[0][2]))
    col = int(((sun_az + 90) % 360) / 360 * info["cols"])
    row = info["rows"] // 2 - 1
    for km in (1, 5, 20, 60):
        k = int(np.searchsorted(d, km * 1000))
        print(f"  level, {km} km: transmit {np.round(tr[row, col, k], 3)}  air adds {np.round(ins[row, col, k]).astype(int)} cd/m2")
    print(path, json.dumps(info))


if __name__ == "__main__":
    main()
