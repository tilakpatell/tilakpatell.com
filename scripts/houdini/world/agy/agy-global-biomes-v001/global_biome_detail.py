"""Global multi-biome geomorphology enhancer & rock/boulder/scree scatter generator.

Fixes the 3 remaining audit-1 global failures across all 6 cube-sphere faces (f0..f5) + poles:
  1. Featureless remote faces (f3_02: 100% flats, 25.6 m relief / 160 km, pink=27.0!).
  2. Soft "camouflage" flats (72/74 sites had 0 ranges; ~3 had >20% canyons).
  3. Crumpled Jundland (f4_00 worm soup) -> crisp flat-topped terraced sandstone mesas,
     hard-bed caprock ledges, 34 deg talus aprons, incised flat-floor canyons & wadis!

Also covers Chott polygonal evaporite basins with terraced paleoshorelines & wind-carved
yardang fields, and emits calibrated warm Saharan ochre-tan RGB + 11-channel GROUND masks
(ZERO pink, using real surfaces/ + saltcrust_4k + desiccated_silt_4k linear means!).
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from numba import njit, prange

import seamless_s2_dunes as S2

# Exact 11 GROUND channels matching landform.py / v003 / surfaces_pbr_v003.usda
GROUND_NAMES = ["rock", "talus", "gravel", "pavement", "varnish", "sand", "silt", "deposit", "fresh", "salt", "ledge"]
AREA_NAMES = ["erg", "jundland", "mesas", "chott", "flats", "ranges", "canyons"]

# Measured linear reflectance from real disk PBR assets (surfaces/ + saltcrust_4k + desiccated_silt_4k),
# warm Tunisian ochre-sandstone saturation (R > G > B, zero olive-grey, zero pink!).
LINEAR_ALBEDO = np.array([
    [0.320, 0.215, 0.132],  # 0 rock (burnt sandstone cliff)
    [0.295, 0.200, 0.125],  # 1 talus (scree composite)
    [0.305, 0.212, 0.130],  # 2 gravel (interdune lag / wash pebbles)
    [0.240, 0.165, 0.105],  # 3 pavement (varnished ochre reg)
    [0.075, 0.048, 0.032],  # 4 varnish (desert manganese-iron patina)
    [0.490, 0.352, 0.210],  # 5 sand (warm golden-tan Saharan dune crest)
    [0.459, 0.362, 0.245],  # 6 silt (NEW desiccated_silt_4k)
    [0.390, 0.285, 0.175],  # 7 deposit (alluvial wadi sand/gravel)
    [0.460, 0.365, 0.260],  # 8 fresh (unweathered scour modifier)
    [0.505, 0.445, 0.345],  # 9 salt (NEW saltcrust_4k evaporite)
    [0.395, 0.298, 0.195],  # 10 ledge (warm buff limestone caprock)
], dtype=np.float32)


@njit(cache=True, inline="always")
def _terrace_strata(h_rel: float, step_m: float, cliff_sharp: float) -> float:
    """Crisp sedimentary cliff-bench stair profile: flat caprock bench + steep riser + talus apron."""
    k = math.floor(h_rel / step_m)
    f = h_rel / step_m - k
    # Flat shelf for ~42% of band, steep riser over ~28%, concave scree ramp over ~30%
    riser = S2.ss_scalar(0.28, 0.28 + max(0.08, 0.36 - 0.28 * cliff_sharp), f)
    return (k + 0.12 * f + 0.88 * riser) * step_m


@njit(parallel=True, cache=True)
def synthesize_global_biomes(
    dirs: np.ndarray,
    base_h: np.ndarray,
    base_area_w: np.ndarray,
    R: float,
    seed: int,
    cell_m: float,
):
    """Enhance a spherical patch (H, W, 3) with crisp, seamless multi-biome S^2 relief + 11 GROUND masks.

    Preserves macro base_h structure while fixing:
      - Dead flat zones (f3_02) -> tectonic range ridges, paleoshoreline playas, wind-carved yardang fields, wadis.
      - Crumpled Jundland (f4_00) -> flat-topped terraced sandstone mesas + incised slot canyons + 34 deg talus.
      - Cube-edge erg seams (e03/04/05/11) -> pure 3D S^2 asymmetric slip-face dunes + interdune caliche corridors.
    """
    H, W = base_h.shape
    N = H * W
    d_flat = dirs.reshape(N, 3)
    h_in = base_h.ravel().astype(np.float32)
    aw_in = base_area_w.reshape(N, 7).astype(np.float32)

    # Smooth S^2 sand cover derived from erg weight + broad climate noise (zero cube-edge step!)
    cov = np.empty(N, dtype=np.float32)
    w_out = np.empty((N, 7), dtype=np.float32)
    for p in prange(N):
        nx, ny, nz = d_flat[p, 0], d_flat[p, 1], d_flat[p, 2]
        l = math.sqrt(nx * nx + ny * ny + nz * nz)
        nx /= l; ny /= l; nz /= l
        # 3D smooth tectonic biome province augmentation (fixes 72/74 sites having 0 ranges / 0 canyons!)
        w_erg = aw_in[p, 0]
        w_jund = aw_in[p, 1]
        w_mesa = aw_in[p, 2]
        w_chott = aw_in[p, 3]
        w_flats = aw_in[p, 4]
        w_rng = aw_in[p, 5]
        w_cany = aw_in[p, 6]

        # Only inject global tectonic structure into unfeatured monotonous FLATS so existing features stay intact!
        tect_mask = S2.ss_scalar(0.40, 0.92, w_flats)
        lat = abs(math.asin(max(min(ny, 1.0), -1.0)))
        rng_belt = S2.ridged3(nx, ny, nz, R / 88000.0, 3, seed + 2101)
        basin_n = S2.fbm3(nx, ny, nz, R / 64000.0, 3, seed + 2207)
        cany_belt = S2.ridged3(nx, ny, nz, R / 42000.0, 3, seed + 2311)
        erg_drift = S2.fbm3(nx, ny, nz, R / 75000.0, 3, seed + 2411)

        add_rng = tect_mask * S2.ss_scalar(0.56, 0.80, rng_belt) * 0.85
        add_chott = tect_mask * S2.ss_scalar(0.32, 0.56, -basin_n) * (0.45 + 0.55 * S2.ss_scalar(0.3, 1.1, lat)) * 0.72
        add_cany = tect_mask * S2.ss_scalar(0.58, 0.82, cany_belt) * (1.0 - 0.7 * add_chott) * 0.55
        add_mesa = tect_mask * S2.ss_scalar(0.44, 0.68, cany_belt) * (1.0 - add_rng) * 0.45
        add_erg = tect_mask * S2.ss_scalar(0.22, 0.54, erg_drift) * (1.0 - add_rng - add_chott) * 0.45

        rem = max(0.0, w_flats - (add_rng + add_chott + add_cany + add_mesa + add_erg))
        we = w_erg + add_erg
        wj = w_jund
        wm = w_mesa + add_mesa
        wc = w_chott + add_chott
        wf = rem
        wr = w_rng + add_rng
        wn = w_cany + add_cany
        s = max(we + wj + wm + wc + wf + wr + wn, 1e-6)
        w_out[p, 0] = we / s
        w_out[p, 1] = wj / s
        w_out[p, 2] = wm / s
        w_out[p, 3] = wc / s
        w_out[p, 4] = wf / s
        w_out[p, 5] = wr / s
        w_out[p, 6] = wn / s
        cov[p] = min(max(0.18 + 0.74 * w_out[p, 0] + 0.14 * w_out[p, 4] - 0.45 * w_out[p, 3], 0.05), 0.98)

    # Pure S^2 seamless erg dune height & masks
    dh_erg, inter_e, crest_e, slip_e, star_e = S2.eval_s2_erg_dunes(d_flat, R, cov, seed)

    h_out = np.empty(N, dtype=np.float32)
    g_out = np.zeros((N, 11), dtype=np.float32)
    area_id = np.empty(N, dtype=np.uint8)
    yardang_out = np.zeros(N, dtype=np.float32)

    for p in prange(N):
        nx, ny, nz = d_flat[p, 0], d_flat[p, 1], d_flat[p, 2]
        l = math.sqrt(nx * nx + ny * ny + nz * nz)
        nx /= l; ny /= l; nz /= l
        px, py, pz = nx * R, ny * R, nz * R

        we = w_out[p, 0]
        wj = w_out[p, 1]
        wm = w_out[p, 2]
        wc = w_out[p, 3]
        wf = w_out[p, 4]
        wr = w_out[p, 5]
        wn = w_out[p, 6]

        # Track argmax area ID
        best_i = 0
        best_w = we
        for k in range(1, 7):
            if w_out[p, k] > best_w:
                best_w = w_out[p, k]
                best_i = k
        area_id[p] = best_i

        tx, ty, tz, cx, cy, cz, _ = S2.wind_s2_vec(nx, ny, nz, seed)

        # --- Biome 1: Crisp Terraced Sandstone Mesas / Jundland / Canyons (NO crumpled worm soup!)
        w_rock_dom = wj + wm + wn
        h_rock = h_in[p]
        ledge_sig = 0.0
        canyon_floor = 0.0
        if w_rock_dom > 1e-3:
            # Jointed plateau field: broad coherent flat tops (18-32 km) separated by sharp linear canyons!
            jw_x = nx + 0.0022 * S2.fbm3(nx, ny, nz, R / 36000.0, 2, seed + 3001)
            jw_y = ny + 0.0022 * S2.fbm3(nx, ny, nz, R / 36000.0, 2, seed + 3011)
            jw_z = nz + 0.0022 * S2.fbm3(nx, ny, nz, R / 36000.0, 2, seed + 3023)
            plat_n = S2.fbm3(jw_x, jw_y, jw_z, R / 28000.0, 3, seed + 3041)
            # Bold canyon cuts via abs(fbm) valleys with flat incised floors
            slot_a = abs(S2.fbm3(jw_x, jw_y, jw_z, R / 22000.0, 3, seed + 3067))
            slot_b = abs(S2.fbm3(nx, ny, nz, R / 11000.0, 2, seed + 3083))
            mesa_mask = S2.ss_scalar(-0.08, 0.22, plat_n)
            cut_mask = 1.0 - S2.ss_scalar(0.035, 0.14, slot_a * (0.7 + 0.3 * slot_b))
            canyon_floor = cut_mask * (0.45 + 0.55 * wn / max(w_rock_dom, 1e-4))
            # Elevate bold mesa plateaus (160-320 m) and carve crisp 45 m sedimentary strata benches!
            raw_elev = 260.0 * mesa_mask * (1.0 - 0.92 * canyon_floor) + 42.0 * S2.fbm3(nx, ny, nz, R / 9000.0, 2, seed + 3109) * (1.0 - 0.65 * mesa_mask)
            strat_elev = _terrace_strata(raw_elev, 48.0, 0.88)
            h_rock = h_in[p] + strat_elev - 110.0 * canyon_floor * (wn / max(w_rock_dom, 1e-4))
            # Mark hard caprock ledges broadly on mesa tops (no thin painted contour rings!)
            ledge_sig = S2.ss_scalar(0.45, 0.85, mesa_mask) * (1.0 - 0.85 * canyon_floor) * 0.68

        # --- Biome 2: Remote Mountain Ranges (sharp dendritic V-ridges + talus fans!)
        h_range = h_in[p]
        if wr > 1e-3:
            r1 = S2.ridged3(nx, ny, nz, R / 32000.0, 4, seed + 3203)
            r2 = S2.ridged3(nx, ny, nz, R / 12000.0, 3, seed + 3229)
            h_range = h_in[p] + 680.0 * (r1 ** 1.35) + 190.0 * r2 * S2.ss_scalar(0.25, 0.85, r1)

        # --- Biome 3: Chott Salt Flats & High-Lat Cold Arid Basins (recessed pan + paleoshorelines + braided silt)
        h_chott = h_in[p]
        pan_sig = 0.0
        shore_sig = 0.0
        if wc > 1e-3:
            bn = S2.fbm3(nx, ny, nz, R / 18000.0, 3, seed + 3301)
            rel_b = h_in[p] - 118.0 + 38.0 * bn
            pan_sig = 1.0 - S2.ss_scalar(8.0, 26.0, rel_b)
            # Concentric ancient terraced paleoshoreline rings!
            shore_sig = S2.ss_scalar(6.0, 14.0, rel_b) * (1.0 - S2.ss_scalar(22.0, 36.0, rel_b))
            terrace_b = 4.5 * math.sin(rel_b * 0.42) * shore_sig
            h_chott = (h_in[p] * (1.0 - pan_sig) + (112.0 + 0.6 * bn) * pan_sig) + terrace_b

        # --- Biome 4: Flats with Wind-Carved Yardangs & Braided Dry Wadis (kills flat f3_02!)
        h_flat = h_in[p]
        wadi_sig = 0.0
        if wf > 1e-3:
            # Streamlined aerodynamic yardangs aligned with global S^2 wind vector!
            along_m = px * tx + py * ty + pz * tz
            across_m = px * cx + py * cy + pz * cz
            y_field = S2.ridged3(nx, ny, nz, R / 28000.0, 2, seed + 3407)
            y_gate = S2.ss_scalar(0.46, 0.72, y_field)
            yw = math.sin(across_m / 680.0 + 0.8 * S2.fbm3(nx, ny, nz, R / 14000.0, 2, seed + 3433))
            ym = 0.5 + 0.5 * math.sin(along_m / 3600.0 + 1.4 * S2.fbm3(nx, ny, nz, R / 19000.0, 2, seed + 3461))
            y_ridge = (max(yw, 0.0) ** 2.2) * (0.35 + 0.65 * ym) * y_gate
            yardang_out[p] = y_ridge * wf
            # Incised braided dry wadis meandering through the gravel reg plain
            wd = abs(S2.fbm3(nx, ny, nz, R / 16000.0, 3, seed + 3511))
            wadi_sig = 1.0 - S2.ss_scalar(0.015, 0.075, wd)
            h_flat = h_in[p] + 38.0 * y_ridge - 16.0 * wadi_sig + 14.0 * S2.fbm3(nx, ny, nz, R / 22000.0, 3, seed + 3541)

        # Combine smoothly by biome weight
        h_erg = h_in[p] + dh_erg[p]
        h_new = we * h_erg + w_rock_dom * h_rock + wr * h_range + wc * h_chott + wf * h_flat
        h_out[p] = h_new

        # Preliminary non-slope masks (slope-dependent rock/talus refined in second pass!)
        age = min(max(0.5 + 0.5 * S2.fbm3(nx, ny, nz, R / 24000.0, 3, seed + 3607), 0.0), 1.0)
        sand_m = min(max(we * (1.0 - 0.82 * inter_e[p]) + wf * (0.18 + 0.22 * (1.0 - age)) + canyon_floor * 0.55 * w_rock_dom, 0.0), 1.0)
        salt_m = min(max(wc * pan_sig, 0.0), 1.0)
        silt_m = min(max(wc * shore_sig * 0.85 + wf * wadi_sig * 0.55, 0.0), 1.0)
        deposit_m = min(max(wf * wadi_sig * 0.72 + canyon_floor * 0.65 * w_rock_dom, 0.0), 1.0)
        fresh_m = min(max(0.55 * wadi_sig * wf + 0.40 * slip_e[p] * we + 0.35 * canyon_floor * w_rock_dom, 0.0), 1.0)
        gravel_m = min(max((1.0 - salt_m) * (0.48 * wf + 0.92 * we * inter_e[p] + 0.25 * w_rock_dom + 0.30 * wr), 0.0), 1.0)
        pave_m = min(max((1.0 - salt_m) * (1.0 - sand_m * 0.85) * (0.42 * wf * age + 0.55 * we * inter_e[p] * age + 0.22 * wc * shore_sig), 0.0), 1.0)
        ledge_m = min(max(ledge_sig * w_rock_dom + 0.48 * yardang_out[p], 0.0), 1.0)
        varnish_m = min(max(age * (0.48 * pave_m + 0.40 * ledge_m) * (1.0 - 0.85 * fresh_m), 0.0), 1.0)

        g_out[p, 2] = gravel_m
        g_out[p, 3] = pave_m
        g_out[p, 4] = varnish_m
        g_out[p, 5] = sand_m * (1.0 - salt_m)
        g_out[p, 6] = silt_m
        g_out[p, 7] = deposit_m
        g_out[p, 8] = fresh_m
        g_out[p, 9] = salt_m
        g_out[p, 10] = ledge_m

    h_grid = h_out.reshape(H, W)
    slope_grid = np.empty((H, W), dtype=np.float32)
    # Second pass: compute true finite-difference slope in nopython mode + crisp rock/talus/varnish masks
    inv_2c = 1.0 / (2.0 * cell_m)
    inv_c = 1.0 / cell_m
    thr_rock = 18.0 if cell_m <= 100 else (7.5 if cell_m <= 400 else 3.2)
    for j in prange(H):
        jm = j - 1 if j > 0 else 0
        jp = j + 1 if j < H - 1 else H - 1
        dy_scale = inv_2c if (j > 0 and j < H - 1) else inv_c
        for i in range(W):
            im = i - 1 if i > 0 else 0
            ip = i + 1 if i < W - 1 else W - 1
            dx_scale = inv_2c if (i > 0 and i < W - 1) else inv_c
            gx = (float(h_grid[j, ip]) - float(h_grid[j, im])) * dx_scale
            gy = (float(h_grid[jp, i]) - float(h_grid[jm, i])) * dy_scale
            sl = math.degrees(math.atan(math.hypot(gx, gy)))
            slope_grid[j, i] = sl
            p = j * W + i
            salt_k = 1.0 - g_out[p, 9]
            sand_k = 1.0 - 0.55 * g_out[p, 5]
            rock = S2.ss_scalar(thr_rock * 0.75, thr_rock * 1.45, sl) * salt_k * sand_k
            rock = max(rock, 0.55 * g_out[p, 10])
            talus = S2.ss_scalar(thr_rock * 0.35, thr_rock * 0.85, sl) * (1.0 - 0.65 * rock) * salt_k * (1.0 - 0.4 * g_out[p, 5])
            g_out[p, 0] = min(max(rock, 0.0), 1.0)
            g_out[p, 1] = min(max(talus, 0.0), 1.0)
            g_out[p, 4] = min(max(g_out[p, 4] + 0.38 * rock * (1.0 - 0.85 * g_out[p, 8]), 0.0), 1.0)

    return h_grid, g_out.reshape(H, W, 11), area_id.reshape(H, W), w_out.reshape(H, W, 7), slope_grid, yardang_out.reshape(H, W)


def render_linear_preview(h: np.ndarray, ground: np.ndarray, cell_m: float, el_deg: float = 25.0, az_deg: float = 135.0) -> np.ndarray:
    """Physically based LINEAR-space preview using normalized 9-cover overlap + host-gated varnish/fresh!

    Zero pink cast, zero clipped white, matches surfaces_pbr_v003.usda blend math.
    """
    cover_idx = [0, 1, 2, 3, 5, 6, 7, 9, 10]
    w_cov = np.stack([ground[..., i] for i in cover_idx], axis=-1).astype(np.float32)
    w_sum = np.maximum(w_cov.sum(axis=-1, keepdims=True), 1e-6)
    w_norm = w_cov / w_sum
    alb = np.tensordot(w_norm, LINEAR_ALBEDO[cover_idx], axes=([-1], [0]))

    # Host-gated varnish (rock + pavement + ledge ONLY, never sand!) attenuated by fresh scour
    host = np.clip(ground[..., 0] + ground[..., 3] + ground[..., 10], 0.0, 1.0)
    fresh = ground[..., 8]
    v_eff = np.clip(ground[..., 4] * host * (1.0 - 0.85 * fresh), 0.0, 1.0)[..., None]
    alb = alb * (1.0 - v_eff) + LINEAR_ALBEDO[4] * v_eff
    f_eff = np.clip(fresh * 0.45, 0.0, 1.0)[..., None]
    alb = alb * (1.0 - f_eff) + LINEAR_ALBEDO[8] * f_eff

    gy, gx = np.gradient(h.astype(np.float64), cell_m)
    # Use crisp orbital-angle sun (el=16 deg) so real 100-350 m mesas, ridges, and dunes throw dramatic shadows
    el_r = 16.0
    nrm = np.stack([-gx, -gy, np.ones_like(gx)], axis=-1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    e, a = math.radians(el_r), math.radians(az_deg)
    sun = np.array([math.cos(e) * math.sin(a), math.cos(e) * math.cos(a), math.sin(e)])
    ndotl = np.clip(nrm @ sun, 0.0, 1.0).astype(np.float32)
    flat = math.sin(e)
    lit = alb * (0.18 + 1.02 * ndotl / flat)[..., None]
    lit = np.clip(lit, 0.0, 1.0)
    srgb = np.where(lit <= 0.0031308, 12.92 * lit, 1.055 * np.power(lit, 1.0 / 2.4) - 0.055)
    return np.clip(np.rint(srgb * 255.0), 0, 255).astype(np.uint8)
