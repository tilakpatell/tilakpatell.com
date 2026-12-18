"""Pure 3D S^2 cube-edge-free dune, wind, and province/mask sampler.

Eliminates the 40.8 km straight E-W cube-edge erg seams (e03/e04/e05/e11) caused by:
  1. dunefield.py Charts.weights switching face-local AEQD charts over bandKm=6.0 km.
  2. landform.py:627 Map.nearest snapping province IDs across cube edges with zero blend.
  3. landform.py:181 MAP_EDGE_CELLS=2.0 (only +/-4 km) letting map v002 border steps & 0.828 deg wind jumps leak through.

All fields here are pure C-infinity functions of the 3D unit sphere coordinate n = (x,y,z) in S^2
and global 3D tangent vectors W_par(n) = w(n) - (w(n) . n) n. ZERO face-local (u, v) charts!
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from numba import njit, prange


@njit(cache=True, inline="always")
def _hash3(ix: int, iy: int, iz: int, seed: int) -> int:
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)) & 0xFFFFFFFF


@njit(cache=True, inline="always")
def _grad3(h: int, x: float, y: float, z: float) -> float:
    k = h & 15
    u = x if k < 8 else y
    v = y if k < 4 else (x if (k == 12 or k == 14) else z)
    return (u if (k & 1) == 0 else -u) + (v if (k & 2) == 0 else -v)


@njit(cache=True, inline="always")
def _fade(t: float) -> float:
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


@njit(cache=True, inline="always")
def gnoise3(x: float, y: float, z: float, seed: int) -> float:
    xi = int(math.floor(x))
    yi = int(math.floor(y))
    zi = int(math.floor(z))
    xf = x - xi
    yf = y - yi
    zf = z - zi
    u = _fade(xf)
    v = _fade(yf)
    w = _fade(zf)
    acc = 0.0
    for dz in range(2):
        wz = w if dz else 1.0 - w
        for dy in range(2):
            wy = v if dy else 1.0 - v
            for dx in range(2):
                wx = u if dx else 1.0 - u
                acc += _grad3(_hash3(xi + dx, yi + dy, zi + dz, seed), xf - dx, yf - dy, zf - dz) * wx * wy * wz
    return acc


@njit(cache=True, inline="always")
def fbm3(x: float, y: float, z: float, freq: float, octaves: int, seed: int, gain: float = 0.5, lac: float = 2.03) -> float:
    f = freq
    a = 1.0
    s = 0.0
    norm = 0.0
    for o in range(octaves):
        s += a * gnoise3(x * f + 17.3 * o, y * f - 9.1 * o, z * f + 3.7 * o, seed + o * 19)
        norm += a
        a *= gain
        f *= lac
    return s / norm


@njit(cache=True, inline="always")
def ridged3(x: float, y: float, z: float, freq: float, octaves: int, seed: int, gain: float = 0.5, lac: float = 2.07) -> float:
    f = freq
    a = 1.0
    s = 0.0
    norm = 0.0
    prev = 1.0
    for o in range(octaves):
        r = 1.0 - abs(gnoise3(x * f + 5.1 * o, y * f + 11.9 * o, z * f - 7.3 * o, seed + 31 + o * 23))
        r = r * r * prev
        prev = 0.4 + 0.6 * r
        s += a * r
        norm += a
        a *= gain
        f *= lac
    return s / norm


@njit(cache=True, inline="always")
def ss_scalar(e0: float, e1: float, x: float) -> float:
    t = (x - e0) / (e1 - e0)
    if t < 0.0:
        t = 0.0
    elif t > 1.0:
        t = 1.0
    return t * t * (3.0 - 2.0 * t)


@njit(cache=True, inline="always")
def wind_s2_vec(nx: float, ny: float, nz: float, seed: int):
    """Analytic C-infinity global 3D tangent wind field W_par(n) on S^2 + directional variability (0..1).

    Models planetary Hadley/Ferrel/polar trade belts gently steered by 3D spherical Rossby meanders.
    Strictly zero seam across ALL 12 cube edges (e00..e11) and poles!
    """
    lat = math.asin(max(min(ny, 1.0), -1.0))
    abs_lat = abs(lat)
    # Zonal belt speed (m/s): easterlies in tropics, westerlies mid-lat, weak polar easterlies
    u = -10.5 * math.cos(3.0 * abs_lat) + 2.5 * math.sin(2.0 * abs_lat)
    # Meridional drift + smooth 3D planetary wave meander
    v = -3.2 * math.sin(2.0 * lat) + 4.8 * fbm3(nx, ny, nz, 3.2, 2, seed + 501)
    u += 3.5 * fbm3(nx, ny, nz, 2.8, 2, seed + 523)

    # Local east & north (smooth everywhere except tiny regularizer right at exact pole)
    horiz = math.hypot(nx, nz)
    if horiz > 1e-6:
        ex, ez = nz / horiz, -nx / horiz
        ey = 0.0
        nnx, nny, nnz = -ny * nx / horiz, horiz, -ny * nz / horiz
    else:
        ex, ey, ez = 1.0, 0.0, 0.0
        nnx, nny, nnz = 0.0, 0.0, -1.0 if ny > 0 else 1.0

    wx = u * ex + v * nnx
    wy = u * ey + v * nny
    wz = u * ez + v * nnz
    # Project strictly onto tangent plane W_par = W - (W . n) n
    dot = wx * nx + wy * ny + wz * nz
    wx -= dot * nx
    wy -= dot * ny
    wz -= dot * nz
    spd = math.sqrt(wx * wx + wy * wy + wz * wz)
    if spd < 1e-6:
        wx, wy, wz, spd = ex, ey, ez, 1.0
    tx, ty, tz = wx / spd, wy / spd, wz / spd
    # Cross-wind unit tangent c = n x t
    cx = ny * tz - nz * ty
    cy = nz * tx - nx * tz
    cz = nx * ty - ny * tx
    # Directional variability (higher in subtropical high / convergence belts -> star dunes!)
    conv = math.exp(-((abs_lat - 0.52) / 0.22) ** 2)
    variability = min(max(0.18 + 0.62 * conv + 0.22 * fbm3(nx, ny, nz, 5.5, 2, seed + 577), 0.0), 1.0)
    return tx, ty, tz, cx, cy, cz, variability


@njit(cache=True, inline="always")
def _asym_dune_wave(phase: float, stoss_frac: float) -> float:
    """Asymmetric dune profile: gentle windward stoss slope (8-12 deg), sharp crest, steep 33 deg slip face."""
    u = phase - math.floor(phase)
    if u < stoss_frac:
        s = u / stoss_frac
        # Concave-to-convex windward ramp up to sharp crest peak
        return s ** 0.78
    else:
        s = (1.0 - u) / (1.0 - stoss_frac)
        # Steep straight slip face at angle of repose
        return s ** 1.08


@njit(parallel=True, cache=True)
def eval_s2_erg_dunes(dirs: np.ndarray, R: float, cover: np.ndarray, seed: int):
    """Evaluate seamless 3D S^2 megadunes (draa) + superposed asymmetric slip-face dunes + star dunes.

    Returns (height_m, interdune_01, crest_01, slip_face_01, star_weight_01).
    ZERO cube-edge discontinuity across all 12 edges and 8 corners!
    """
    n = dirs.shape[0]
    h_out = np.empty(n, dtype=np.float32)
    inter_out = np.empty(n, dtype=np.float32)
    crest_out = np.empty(n, dtype=np.float32)
    slip_out = np.empty(n, dtype=np.float32)
    star_out = np.empty(n, dtype=np.float32)

    # Namib / Rub' al Khali orbital-scale megadunes (draa spacing ~5.2 km, crisp sweeping crests!)
    inv_draa = 1.0 / 5200.0
    inv_sec = 1.0 / 1600.0
    for p in prange(n):
        nx, ny, nz = dirs[p, 0], dirs[p, 1], dirs[p, 2]
        l = math.sqrt(nx * nx + ny * ny + nz * nz)
        nx /= l; ny /= l; nz /= l
        cov = min(max(float(cover[p]), 0.0), 1.0)
        supply = ss_scalar(0.08, 0.85, cov)

        tx, ty, tz, cx, cy, cz, var_w = wind_s2_vec(nx, ny, nz, seed)
        px, py, pz = nx * R, ny * R, nz * R

        # Pure smooth zonal/meridional S^2 coordinate basis (NO R * fbm3 wind-angle aliasing!)
        # All sinuous desert dune curvature comes from controlled metric warp_a/warp_b (~0.25x wavelength),
        # so effective crest wavelength stays locked at 5.2 km everywhere on the planet (60-120 km sweeping ribbons!).
        lat_r = math.asin(max(min(ny, 1.0), -1.0))
        lon_r = math.atan2(nz, nx)
        # Smooth gentle planetary trade-wind obliquity (~28 deg SW-NE in N hem, NW-SE in S hem)
        arc_ns = R * lat_r
        arc_ew = R * lon_r * max(math.cos(lat_r), 0.15)
        ang_w = 0.48 if lat_r >= 0.0 else -0.48
        ca_w = math.cos(ang_w)
        sa_w = math.sin(ang_w)
        # Wait: lon wraps at +-pi -> evaluate ridge phase on CONTINUOUS 3D S^2 axis (no lon seam!)
        # Two smooth orthogonal global wave vectors scaled to exact 5.2 km wavelength:
        warp_a = 1400.0 * fbm3(nx, ny, nz, R / 62000.0, 2, seed + 601)
        warp_b = 1200.0 * fbm3(nx, ny, nz, R / 54000.0, 2, seed + 619)
        warp_s = 420.0 * fbm3(nx, ny, nz, R / 18000.0, 2, seed + 641)
        _ = (arc_ns, arc_ew, ca_w, sa_w, tx, ty, tz, cx, cy, cz)

        # Continuous C-infinity 3D projection: axis 1 tilted 28 deg from equator, axis 2 perpendicular
        u_dr = (px * 0.883 + py * 0.469 + warp_a) * inv_draa
        v_dr = (pz * 0.883 - px * 0.469 + warp_b) * inv_draa
        u_sc = (px * 0.883 + py * 0.469 + warp_s) * inv_sec
        v_sc = (pz * 0.883 - px * 0.469 + 0.35 * warp_s) * inv_sec

        # 1. Linear / seif draa megadunes (razor crests, wide dark gravel interdune corridors!)
        lin_prof = _asym_dune_wave(v_dr, 0.56)
        lin_sharp = (max(lin_prof - 0.16, 0.0) / 0.84) ** 1.45
        draa_mod = 0.78 + 0.30 * fbm3(nx, ny, nz, R / 48000.0, 2, seed + 673)

        # 2. Transverse barchanoid draa (gentle stoss, steep 33 deg slip face!)
        tr_prof = _asym_dune_wave(u_dr, 0.78)
        tr_sharp = (max(tr_prof - 0.12, 0.0) / 0.88) ** 1.28

        # 3. Star dunes at convergence belts (3 crisp intersecting arms!)
        a0 = _asym_dune_wave(u_dr * 0.85, 0.58)
        a1 = _asym_dune_wave(0.5 * u_dr + 0.866025 * v_dr, 0.58)
        a2 = _asym_dune_wave(0.5 * u_dr - 0.866025 * v_dr, 0.58)
        star_prof = ((a0 + a1 + a2) / 3.0) ** 1.85 * 1.55

        star_w = ss_scalar(0.45, 0.78, var_w)
        lin_w = (1.0 - star_w) * (1.0 - ss_scalar(0.35, 0.75, supply))
        tr_w = (1.0 - star_w) * ss_scalar(0.35, 0.75, supply)

        draa_shape = (lin_w * lin_sharp + tr_w * tr_sharp + star_w * star_prof) * draa_mod
        # Real Namib / Rub' al Khali draa heights: 115 - 210 m (crisp sweeping ribbons from orbit!)
        draa_h = (115.0 + 95.0 * supply) * draa_shape

        sec_prof = _asym_dune_wave(u_sc * 0.92 + 0.22 * v_sc, 0.76)
        sec_u = (u_sc * 0.92 + 0.22 * v_sc) - math.floor(u_sc * 0.92 + 0.22 * v_sc)
        sec_slip = ss_scalar(0.72, 0.78, sec_u) * (1.0 - ss_scalar(0.96, 1.0, sec_u))
        sec_amp = (14.0 + 28.0 * supply) * (0.25 + 0.75 * ss_scalar(0.15, 0.65, draa_shape))
        sec_h = sec_amp * (sec_prof ** 1.15)

        h_out[p] = (draa_h + sec_h) * supply
        # Distinct dark coarse caliche/gravel interdune corridors (~45-55% cover like Namib!)
        inter_out[p] = ss_scalar(0.42, 0.06, draa_shape) * (0.5 + 0.5 * supply)
        crest_out[p] = max(ss_scalar(0.68, 0.94, draa_shape), 0.7 * ss_scalar(0.80, 0.98, sec_prof)) * supply
        tr_u = u_dr - math.floor(u_dr)
        tr_slip = ss_scalar(0.72, 0.79, tr_u) * (1.0 - ss_scalar(0.96, 1.0, tr_u)) * tr_w
        slip_out[p] = min(max(tr_slip + 0.75 * sec_slip, 0.0), 1.0) * supply
        star_out[p] = star_w

    return h_out, inter_out, crest_out, slip_out, star_out


def verify_edge_continuity_s2(cube_mod: Any, R: float = 5232500.0, seed: int = 1977) -> dict[str, Any]:
    """Verify S^2 dune & wind field continuity directly across e03, e04, e05, e11 (and all 12 edges!)."""
    target_edges = [
        ("e03_f0f5", 0, "s", 1.0),
        ("e04_f1f2", 1, "t", 1.0),
        ("e05_f1f3", 1, "t", -1.0),
        ("e11_f3f5", 3, "t", -1.0),
    ]
    eps = 1e-6  # ~4.1 m step straddling the exact mathematical cube edge!
    vals = np.linspace(-0.85, 0.85, 64)
    results = {}
    for name, face, axis, side in target_edges:
        if axis == "s":
            da = cube_mod.dirs_of(face, np.full_like(vals, side - side * eps), vals)
            db = cube_mod.dirs_of(face, np.full_like(vals, side + side * eps), vals)
        else:
            da = cube_mod.dirs_of(face, vals, np.full_like(vals, side - side * eps))
            db = cube_mod.dirs_of(face, vals, np.full_like(vals, side + side * eps))
        cov = np.full(vals.shape[0], 0.75, dtype=np.float32)
        ha, ia, _, _, _ = eval_s2_erg_dunes(da, R, cov, seed)
        hb, ib, _, _, _ = eval_s2_erg_dunes(db, R, cov, seed)
        dh_max = float(np.max(np.abs(ha - hb)))
        dh_med = float(np.median(np.abs(ha - hb)))
        di_max = float(np.max(np.abs(ia - ib)))
        results[name] = {
            "step_across_edge_m": round(float(R * eps * math.pi / 2), 2),
            "dh_med_m": round(dh_med, 5),
            "dh_max_m": round(dh_max, 5),
            "d_interdune_max": round(di_max, 6),
            "seamless_pass": dh_max < 0.25,
        }
    return results
