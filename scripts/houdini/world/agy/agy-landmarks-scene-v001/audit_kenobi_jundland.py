"""Kenobi's House (131 km from Lars at 306 deg) Jundland Wastes rock-support audit.

Searches +/-8 km (and wider +/-25 km context) in planet/map/v002/near/{height,masks}.npy
(125.41 m native spacing, mmap read-only, <100 MiB RSS) to find true rocky mesa/bench
coordinates overlooking a canyon/sand transition.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import sys
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import numpy as np

MASTER = Path(r"C:\Users\tilak\tatooine-master")
OUT_DIR = MASTER / "work" / "agy-landmarks-scene-v001"
PLANET_SCRIPTS = Path(
    r"C:\Users\tilak\src\tilakpatell.com\.claude\worktrees\tatooine-world-assembly\scripts\houdini\world\planet"
)
sys.path.insert(0, str(PLANET_SCRIPTS))
import cube  # type: ignore
import geo  # type: ignore

R_M = 5_232_500.0
ANCHOR_LAT = 33.6
ANCHOR_LON = 8.0
NEAR_N = 65536
NEAR_I0 = 37120
NEAR_J0 = 56064
NEAR_SIZE = 2560
CELL_M = 125.41491363455653

PROV_NAMES = {
    1: "reg",
    2: "sand_sea",
    3: "bedded_rock",
    4: "mountains",
    5: "salt_pan",
    6: "escarpment_badlands",
    7: "old_sea_floor",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def latlon_to_near_ji(lat: float, lon: float) -> tuple[float, float]:
    d = cube.dir_of_latlon(lat, lon)
    f, s, t = cube.face_of(d)
    assert int(f) == 0, f"Expected face 0, got {f}"
    i = (float(s) + 1.0) * 0.5 * NEAR_N - 0.5 - NEAR_I0
    j = (float(t) + 1.0) * 0.5 * NEAR_N - 0.5 - NEAR_J0
    return j, i


def near_ji_to_latlon(j_arr, i_arr):
    s = -1.0 + (2.0 * (i_arr + NEAR_I0) + 1.0) / NEAR_N
    t = -1.0 + (2.0 * (j_arr + NEAR_J0) + 1.0) / NEAR_N
    dirs = cube.dirs_of(0, s, t)
    return cube.latlon_of_dirs(dirs)


def sample_point(h, m, lat: float, lon: float, lars_lat: float, lars_lon: float, label: str) -> dict:
    jf, if_ = latlon_to_near_ji(lat, lon)
    jr, ir = int(round(jf)), int(round(if_))
    inside = 0 <= jr < NEAR_SIZE and 0 <= ir < NEAR_SIZE
    dist_lars, brg_lars = geo.distance_bearing(lars_lat, lars_lon, lat, lon, R_M)
    e, n = geo.latlon_to_region(lat, lon, ANCHOR_LAT, ANCHOR_LON, R_M)
    if not inside:
        return {"label": label, "inside_near": False, "lat": lat, "lon": lon, "dist_from_lars_m": round(dist_lars, 1)}
    h_patch = np.asarray(h[max(0, jr - 4):min(NEAR_SIZE, jr + 5), max(0, ir - 4):min(NEAR_SIZE, ir + 5)], dtype=np.float64)
    m_patch = np.asarray(m[max(0, jr - 4):min(NEAR_SIZE, jr + 5), max(0, ir - 4):min(NEAR_SIZE, ir + 5)], dtype=np.uint8)
    gy, gx = np.gradient(h_patch, CELL_M)
    slope_pct = np.hypot(gx, gy) * 100.0
    ch = float(h[jr, ir])
    cm = m[jr, ir]
    cy = min(4, jr)
    cx = min(4, ir)
    return {
        "label": label,
        "inside_near": True,
        "lat_deg": round(lat, 8),
        "lon_deg": round(lon, 8),
        "usd_xz_m": [round(e, 2), round(-n, 2)],
        "near_global_ij": [int(NEAR_I0 + ir), int(NEAR_J0 + jr)],
        "dist_from_lars_m": round(dist_lars, 2),
        "bearing_from_lars_deg": round(brg_lars, 3),
        "height_m": round(ch, 3),
        "relief_1km_m": round(float(h_patch.max() - h_patch.min()), 3),
        "slope_pct": round(float(slope_pct[cy, cx]), 3),
        "slope_deg": round(math.degrees(math.atan(float(slope_pct[cy, cx]) / 100.0)), 3),
        "max_slope_1km_pct": round(float(slope_pct.max()), 3),
        "rock": round(float(cm[0]) / 255.0, 4),
        "sand_cover": round(float(cm[1]) / 255.0, 4),
        "salt": round(float(cm[2]) / 255.0, 4),
        "gravel": round(float(cm[3]) / 255.0, 4),
        "dunes": round(float(cm[4]) / 255.0, 4),
        "province": int(cm[7]),
        "province_name": PROV_NAMES.get(int(cm[7]), "unknown"),
        "patch_9x9_mean_rock": round(float(m_patch[:, :, 0].mean()) / 255.0, 4),
        "patch_9x9_mean_sand": round(float(m_patch[:, :, 1].mean()) / 255.0, 4),
        "patch_9x9_max_rock": round(float(m_patch[:, :, 0].max()) / 255.0, 4),
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    places = {p["id"]: p for p in json.loads((MASTER / "planet/places.json").read_text(encoding="utf-8"))["places"]}
    lars_lat, lars_lon = places["lars_homestead"]["lat"], places["lars_homestead"]["lon"]
    nom_lat, nom_lon = geo.destination(lars_lat, lars_lon, 306.0, 131_000.0, R_M)
    v4_lat, v4_lon = places["ben_kenobi_home"]["lat"], places["ben_kenobi_home"]["lon"]
    scarp_lat, scarp_lon = geo.destination(lars_lat, lars_lon, 306.0, 118_750.0, R_M)

    h = np.load(MASTER / "planet/map/v002/near/height.npy", mmap_mode="r")
    m = np.load(MASTER / "planet/map/v002/near/masks.npy", mmap_mode="r")

    # Search window: +/-24 km (192 cells) around nominal 131 km locus (for context), while reporting exact +/-8 km annulus
    jc_f, ic_f = latlon_to_near_ji(nom_lat, nom_lon)
    jc, ic = int(round(jc_f)), int(round(ic_f))
    pad_wide = 200  # ~25 km
    j0 = max(1, jc - pad_wide)
    j1 = min(NEAR_SIZE - 1, jc + pad_wide + 1)
    i0 = max(1, ic - pad_wide)
    i1 = min(NEAR_SIZE - 1, ic + pad_wide + 1)

    hw = np.asarray(h[j0 - 1:j1 + 1, i0 - 1:i1 + 1], dtype=np.float32)
    mw = np.asarray(m[j0:j1, i0:i1], dtype=np.uint8)
    hc = hw[1:-1, 1:-1]
    gy = (hw[2:, 1:-1] - hw[:-2, 1:-1]) / (2.0 * CELL_M)
    gx = (hw[1:-1, 2:] - hw[1:-1, :-2]) / (2.0 * CELL_M)
    slope_pct = np.hypot(gx, gy) * 100.0

    # Local 9x9 (~1.13 km) relief via numpy max/min sliding window
    from scipy.ndimage import maximum_filter, minimum_filter, distance_transform_edt
    rel_1km = maximum_filter(hc, size=9) - minimum_filter(hc, size=9)
    max_slope_5 = maximum_filter(slope_pct, size=5)
    # Height above local 1.1 km minimum (mesa/bluff prominence!)
    prom_1km = hc - minimum_filter(hc, size=9)
    # Distance to nearest sand-sea cell (sand_cover >= 0.5)
    sand_frac = mw[:, :, 1].astype(np.float32) / 255.0
    rock_frac = mw[:, :, 0].astype(np.float32) / 255.0
    gravel_frac = mw[:, :, 3].astype(np.float32) / 255.0
    salt_frac = mw[:, :, 2].astype(np.float32) / 255.0
    dunes_frac = mw[:, :, 4].astype(np.float32) / 255.0
    prov = mw[:, :, 7]

    dist_to_sand_m = distance_transform_edt(sand_frac < 0.5) * CELL_M
    dist_to_rock50_m = distance_transform_edt(rock_frac < 0.5) * CELL_M
    dist_to_rock20_m = distance_transform_edt(rock_frac < 0.2) * CELL_M

    # Approximate EN offset from nominal 131 km center using exact cube lat/lon grid
    jj, ii = np.meshgrid(np.arange(j0, j1), np.arange(i0, i1), indexing="ij")
    lats, lons = near_ji_to_latlon(jj, ii)
    # Vectorized haversine from nom and lars
    def haversine_vec(la1, lo1, la2, lo2):
        p1, p2 = math.radians(la1), np.radians(la2)
        dl = np.radians(lo2 - lo1)
        a = np.sin((p2 - p1) * 0.5) ** 2 + math.cos(p1) * np.cos(p2) * np.sin(dl * 0.5) ** 2
        return 2.0 * R_M * np.arcsin(np.minimum(1.0, np.sqrt(a)))

    dist_nom = haversine_vec(nom_lat, nom_lon, lats, lons)
    dist_lars = haversine_vec(lars_lat, lars_lon, lats, lons)

    def summarize(mask: np.ndarray, name: str) -> dict:
        n = int(mask.sum())
        if n == 0:
            return {"region": name, "cells": 0}
        pvals, pcnts = np.unique(prov[mask], return_counts=True)
        return {
            "region": name,
            "cells": n,
            "area_km2": round(n * (CELL_M ** 2) / 1e6, 2),
            "height_m_minmax_med": [round(float(hc[mask].min()), 2), round(float(hc[mask].max()), 2), round(float(np.median(hc[mask])), 2)],
            "slope_pct_med_p95_max": [round(float(np.median(slope_pct[mask])), 2), round(float(np.percentile(slope_pct[mask], 95)), 2), round(float(slope_pct[mask].max()), 2)],
            "relief_1km_med_p95_max": [round(float(np.median(rel_1km[mask])), 2), round(float(np.percentile(rel_1km[mask], 95)), 2), round(float(rel_1km[mask].max()), 2)],
            "rock_mean": round(float(rock_frac[mask].mean()), 4),
            "rock_max": round(float(rock_frac[mask].max()), 4),
            "rock_ge_0p5_share": round(float((rock_frac[mask] >= 0.5).mean()), 5),
            "rock_ge_0p25_share": round(float((rock_frac[mask] >= 0.25).mean()), 5),
            "rock_ge_0p10_share": round(float((rock_frac[mask] >= 0.10).mean()), 5),
            "sand_mean": round(float(sand_frac[mask].mean()), 4),
            "sand_ge_0p5_share": round(float((sand_frac[mask] >= 0.5).mean()), 5),
            "gravel_mean": round(float(gravel_frac[mask].mean()), 4),
            "salt_mean": round(float(salt_frac[mask].mean()), 4),
            "dunes_mean": round(float(dunes_frac[mask].mean()), 4),
            "province_shares": {PROV_NAMES.get(int(k), str(int(k))): round(float(c) / n, 5) for k, c in zip(pvals, pcnts)},
        }

    m_8km_disk = dist_nom <= 8000.0
    m_8km_annulus = (dist_lars >= 123_000.0) & (dist_lars <= 139_000.0) & (dist_nom <= 24_000.0)
    m_16km_disk = dist_nom <= 16_000.0
    m_24km_disk = dist_nom <= 24_000.0

    # Score rocky mesa/bench candidates overlooking canyon/sand transition
    def top_candidates(region_mask: np.ndarray, k: int = 8) -> list[dict]:
        # Require some rock OR steep escarpment relief; prefer rock>=0.5, bench slope<=15%, nearby relief>=20 m, sand transition <=1.5 km
        rock_score = np.clip(rock_frac, 0.0, 1.0)
        relief_score = np.clip(rel_1km / 45.0, 0.0, 1.5)
        prom_score = np.clip(prom_1km / 25.0, 0.0, 1.2)
        bench_score = np.exp(-((np.maximum(slope_pct - 6.0, 0.0)) / 12.0) ** 2)
        edge_score = np.exp(-((dist_to_sand_m) / 900.0) ** 2) * (dist_to_sand_m <= 3000.0)
        score = (3.0 * rock_score + 1.2 * relief_score + 1.0 * prom_score + 0.8 * edge_score) * (0.4 + 0.6 * bench_score)
        score = np.where(region_mask & (rock_frac >= 0.25), score, -1.0)
        flat_idx = np.argsort(score.ravel())[::-1]
        picked = []
        min_sep_px = 12  # ~1.5 km apart for diverse candidates
        for idx in flat_idx:
            if score.ravel()[idx] < 0:
                break
            ry, rx = divmod(int(idx), score.shape[1])
            if any(math.hypot(ry - p[0], rx - p[1]) < min_sep_px for p in picked):
                continue
            picked.append((ry, rx, float(score[ry, rx])))
            if len(picked) >= k:
                break
        out = []
        for ry, rx, sc in picked:
            la, lo = float(lats[ry, rx]), float(lons[ry, rx])
            dl, bl = geo.distance_bearing(lars_lat, lars_lon, la, lo, R_M)
            dn, bn = geo.distance_bearing(nom_lat, nom_lon, la, lo, R_M)
            e, n = geo.latlon_to_region(la, lo, ANCHOR_LAT, ANCHOR_LON, R_M)
            out.append({
                "score": round(sc, 3),
                "lat_deg": round(la, 7),
                "lon_deg": round(lo, 7),
                "usd_xz_m": [round(e, 1), round(-n, 1)],
                "near_global_ij": [int(NEAR_I0 + i0 + rx), int(NEAR_J0 + j0 + ry)],
                "dist_from_lars_km": round(dl / 1000.0, 3),
                "bearing_from_lars_deg": round(bl, 2),
                "offset_from_131km_nom_km": round(dn / 1000.0, 3),
                "height_m": round(float(hc[ry, rx]), 2),
                "relief_1km_m": round(float(rel_1km[ry, rx]), 2),
                "prominence_1km_m": round(float(prom_1km[ry, rx]), 2),
                "slope_pct": round(float(slope_pct[ry, rx]), 2),
                "slope_deg": round(math.degrees(math.atan(float(slope_pct[ry, rx]) / 100.0)), 2),
                "nearby_max_slope_pct": round(float(max_slope_5[ry, rx]), 2),
                "rock": round(float(rock_frac[ry, rx]), 4),
                "sand_cover": round(float(sand_frac[ry, rx]), 4),
                "gravel": round(float(gravel_frac[ry, rx]), 4),
                "dunes": round(float(dunes_frac[ry, rx]), 4),
                "province": int(prov[ry, rx]),
                "province_name": PROV_NAMES.get(int(prov[ry, rx]), "unknown"),
                "dist_to_sand_m": round(float(dist_to_sand_m[ry, rx]), 1),
            })
        return out

    # Also find nearest rock >= 0.5 and rock >= 0.25 to nominal 131 km point
    def nearest_rock(thresh: float) -> dict | None:
        rm = rock_frac >= thresh
        if not rm.any():
            return None
        d_masked = np.where(rm, dist_nom, np.inf)
        ry, rx = np.unravel_index(int(np.argmin(d_masked)), d_masked.shape)
        la, lo = float(lats[ry, rx]), float(lons[ry, rx])
        dl, bl = geo.distance_bearing(lars_lat, lars_lon, la, lo, R_M)
        dn, bn = geo.distance_bearing(nom_lat, nom_lon, la, lo, R_M)
        e, n = geo.latlon_to_region(la, lo, ANCHOR_LAT, ANCHOR_LON, R_M)
        return {
            "threshold": thresh,
            "lat_deg": round(la, 7),
            "lon_deg": round(lo, 7),
            "usd_xz_m": [round(e, 1), round(-n, 1)],
            "dist_from_131km_nom_m": round(dn, 1),
            "bearing_from_131km_nom_deg": round(bn, 2),
            "dist_from_lars_km": round(dl / 1000.0, 3),
            "bearing_from_lars_deg": round(bl, 2),
            "height_m": round(float(hc[ry, rx]), 2),
            "rock": round(float(rock_frac[ry, rx]), 4),
            "sand_cover": round(float(sand_frac[ry, rx]), 4),
            "slope_pct": round(float(slope_pct[ry, rx]), 2),
            "relief_1km_m": round(float(rel_1km[ry, rx]), 2),
            "province_name": PROV_NAMES.get(int(prov[ry, rx]), "unknown"),
        }

    # Also find top relief/bench candidates regardless of rock threshold inside +/-8 km disk (to characterize fallback!)
    score_any = (rel_1km / 45.0 + prom_1km / 25.0) * np.exp(-((np.maximum(slope_pct - 6.0, 0.0)) / 15.0) ** 2)
    score_any = np.where(m_8km_disk, score_any, -1.0)
    ay, ax = np.unravel_index(int(np.argmax(score_any)), score_any.shape)
    ala, alo = float(lats[ay, ax]), float(lons[ay, ax])

    audit = {
        "schema": "tatooine.kenobi-jundland-audit.v1",
        "source": "planet/map/v002/near/{height,masks}.npy (125.41 m native)",
        "inputsSha256": {
            "planet/places.json": sha256_file(MASTER / "planet/places.json"),
            "landmarks/work/mgr-landmarks/geography-v005/lock-v001/lock.json": sha256_file(
                MASTER / "landmarks/work/mgr-landmarks/geography-v005/lock-v001/lock.json"
            ),
            "landmarks/work/mgr-landmarks/geography-v005/kenobi-v001/intent.json": sha256_file(
                MASTER / "landmarks/work/mgr-landmarks/geography-v005/kenobi-v001/intent.json"
            ),
        },
        "reference_loci": {
            "nominal_131km_306deg": sample_point(h, m, nom_lat, nom_lon, lars_lat, lars_lon, "nominal_131km_306deg"),
            "v4_136km_306deg": sample_point(h, m, v4_lat, v4_lon, lars_lat, lars_lon, "v4_136km_306deg"),
            "scarp_control_118p75km": sample_point(h, m, scarp_lat, scarp_lon, lars_lat, lars_lon, "scarp_control_118p75km"),
            "highest_relief_bench_in_8km": sample_point(h, m, ala, alo, lars_lat, lars_lon, "highest_relief_bench_in_8km"),
        },
        "summaries": {
            "disk_8km_around_131km": summarize(m_8km_disk, "disk_8km_around_131km"),
            "annulus_123_to_139km_sector": summarize(m_8km_annulus, "annulus_123_to_139km_sector"),
            "disk_16km_around_131km": summarize(m_16km_disk, "disk_16km_around_131km"),
            "disk_24km_around_131km": summarize(m_24km_disk, "disk_24km_around_131km"),
        },
        "nearest_rock_to_131km": {
            "rock_ge_0p50": nearest_rock(0.50),
            "rock_ge_0p25": nearest_rock(0.25),
            "rock_ge_0p10": nearest_rock(0.10),
        },
        "candidates_rock_ge_0p25_in_8km": top_candidates(m_8km_disk, k=8),
        "candidates_rock_ge_0p25_in_16km": top_candidates(m_16km_disk, k=8),
        "candidates_rock_ge_0p25_in_24km": top_candidates(m_24km_disk, k=8),
        "recommendation": None,
    }

    c8 = audit["candidates_rock_ge_0p25_in_8km"]
    c16 = audit["candidates_rock_ge_0p25_in_16km"]
    c24 = audit["candidates_rock_ge_0p25_in_24km"]
    if c8:
        audit["recommendation"] = {"tier": "WITHIN_8KM_OF_131KM", "best": c8[0]}
    elif c16:
        audit["recommendation"] = {"tier": "RELOCATE_WITHIN_16KM_TO_ACTUAL_ROCK_BENCH", "best": c16[0]}
    elif c24:
        audit["recommendation"] = {"tier": "RELOCATE_WITHIN_24KM_TO_ACTUAL_ROCK_BENCH", "best": c24[0]}
    else:
        audit["recommendation"] = {"tier": "NO_NATIVE_ROCK_GE_0p25_WITHIN_24KM", "best": audit["reference_loci"]["highest_relief_bench_in_8km"]}

    out_path = OUT_DIR / "kenobi_jundland_audit.json"
    out_path.write_text(json.dumps(audit, indent=2), encoding="utf-8")
    print(f"WROTE {out_path} ({out_path.stat().st_size} B)")
    print(json.dumps({
        "nominal_131km": audit["reference_loci"]["nominal_131km_306deg"],
        "v4_136km": audit["reference_loci"]["v4_136km_306deg"],
        "disk_8km_rock_sand": {
            "rock_mean": audit["summaries"]["disk_8km_around_131km"]["rock_mean"],
            "rock_ge_0p5_share": audit["summaries"]["disk_8km_around_131km"]["rock_ge_0p5_share"],
            "sand_mean": audit["summaries"]["disk_8km_around_131km"]["sand_mean"],
            "province_shares": audit["summaries"]["disk_8km_around_131km"]["province_shares"],
        },
        "disk_24km_rock_ge_0p5_share": audit["summaries"]["disk_24km_around_131km"]["rock_ge_0p5_share"],
        "nearest_rock_0p50": audit["nearest_rock_to_131km"]["rock_ge_0p50"],
        "nearest_rock_0p25": audit["nearest_rock_to_131km"]["rock_ge_0p25"],
        "recommendation": audit["recommendation"],
    }, indent=2))


if __name__ == "__main__":
    main()
