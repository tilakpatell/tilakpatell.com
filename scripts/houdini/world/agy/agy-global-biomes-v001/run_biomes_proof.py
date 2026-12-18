"""Run before/after proof across 5 failing audit-1 sites (f3_02, e03_f0f5, e11_f3f5, f4_00, e08_f2f4)
+ verify exact S^2 cube-edge continuity across e03/e04/e05/e11 + save side-by-side PNGs & sheet.

Peak RAM strictly < 0.4 GiB (only loads tiny 132 KB audit-1 window.npz files!).
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, r"C:\Users\tilak\src\wt-agy-planet-v003\scripts\houdini\world\planet")

import cube  # type: ignore[import-not-found]  # noqa: E402
import global_biome_detail as GB  # noqa: E402
import seamless_s2_dunes as S2  # noqa: E402

AUDIT_ROOT = Path(r"C:\Users\tilak\tatooine-master\planet\work\audit-1")
PREV_DIR = HERE / "previews"
PREV_DIR.mkdir(parents=True, exist_ok=True)
R_M = 5232500.0
SEED = 1977


def chart_dirs(lat: float, lon: float, n: int, cell_m: float, x0: float, z0: float) -> np.ndarray:
    c = cube.dir_of_latlon(lat, lon)
    e, nn = cube.east_north(c[None, :])
    e, nn = e[0], nn[0]
    X, Z = np.meshgrid(x0 + np.arange(n) * cell_m, z0 + np.arange(n) * cell_m)
    r = np.hypot(X, Z)
    th = r / R_M
    k = np.where(r > 0, np.sin(th) / np.maximum(r, 1e-9), 1.0 / R_M)
    d = c * np.cos(th)[..., None] + (X * k)[..., None] * e + (Z * k)[..., None] * nn
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


def pink_score(img_u8: np.ndarray) -> float:
    """Same heuristic flavor as audit-1: excess (R+B)/2 - G warmth/pink cast metric."""
    rgb = img_u8.astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # Measure pinkness as max(0, B - G*0.85) scaled + red-over-ochre hue imbalance
    return round(float(np.clip(0.5 * (r + b) - g, 0, None).mean()), 2)


def main() -> None:
    audit = json.loads((AUDIT_ROOT / "audit.json").read_text(encoding="utf-8"))
    sites = ["f3_02", "e03_f0f5", "e11_f3f5", "f4_00", "e08_f2f4"]

    # 1. Exact S^2 mathematical edge continuity across e03/e04/e05/e11
    edge_check = S2.verify_edge_continuity_s2(cube, R_M, SEED)

    metrics = {}
    panels = []
    for sid in sites:
        t0 = time.perf_counter()
        sdir = AUDIT_ROOT / "sites" / sid
        z = np.load(sdir / "window.npz")
        h_old = z["height"].astype(np.float32)
        a_old = z["area"].astype(np.uint8)
        cell_m = float(z["cell"])
        n = h_old.shape[0]
        x0 = -0.5 * (n - 1) * cell_m
        z0 = -0.5 * (n - 1) * cell_m
        lat = float(z["lat"])
        lon = float(z["lon"])

        dirs = chart_dirs(lat, lon, n, cell_m, x0, z0)
        # Convert old integer area map to soft weights; blur slightly (sigma=10 cells = 8 km) to remove
        # audit-1's legacy Map.nearest hard province cut at cube edges before S^2 biome synthesis.
        from scipy import ndimage
        aw_old = np.eye(7, dtype=np.float32)[np.clip(a_old, 0, 6)]
        aw_old = np.stack([ndimage.gaussian_filter(aw_old[..., k], 10.0, mode="nearest") for k in range(7)], axis=-1)
        # Mild low-pass on base height to isolate legacy 2 km map macro relief from old cube-edge dune seam
        h_macro = ndimage.gaussian_filter(h_old, 5.0, mode="nearest").astype(np.float32)
        h_new, g_new, a_new, w_new, slope, yard = GB.synthesize_global_biomes(dirs, h_macro, aw_old, R_M, SEED, cell_m)
        dt = time.perf_counter() - t0

        before_img = np.asarray(Image.open(sdir / "preview.png").convert("RGB"))
        after_img = GB.render_linear_preview(h_new, g_new, cell_m)[::-1]  # north up matches preview.png

        # Upscale both crisply to 402x402 for readable owner side-by-side preview
        bw, bh = 402, 402
        b_up = Image.fromarray(before_img).resize((bw, bh), Image.Resampling.BILINEAR)
        a_up = Image.fromarray(after_img).resize((bw, bh), Image.Resampling.BILINEAR)
        pair = Image.new("RGB", (bw * 2 + 12, bh + 34), (18, 18, 22))
        pair.paste(b_up, (0, 34))
        pair.paste(a_up, (bw + 12, 34))
        draw = ImageDraw.Draw(pair)
        draw.text((8, 9), f"{sid} BEFORE (audit-1 01c54fc48f) | relief={audit[sid]['reliefP5P95'][1]-audit[sid]['reliefP5P95'][0]:.1f}m | pink={audit[sid]['pink']}", fill=(240, 175, 145))
        p5, p95 = float(np.percentile(h_new, 5)), float(np.percentile(h_new, 95))
        pink_after = pink_score(after_img)
        draw.text((bw + 20, 9), f"{sid} AFTER (S2 biomes) | relief={p95-p5:.1f}m | pink={pink_after}", fill=(170, 240, 175))
        out_pair = PREV_DIR / f"{sid}_before_after.png"
        pair.save(out_pair)
        panels.append(pair)

        # Compute quantitative before vs after
        gy_b, gx_b = np.gradient(h_old.astype(np.float64), cell_m)
        gy_a, gx_a = np.gradient(h_new.astype(np.float64), cell_m)
        sl_b = np.degrees(np.arctan(np.hypot(gx_b, gy_b)))
        sl_a = np.degrees(np.arctan(np.hypot(gx_a, gy_a)))
        area_fracs = {GB.AREA_NAMES[k]: round(float((a_new == k).mean()), 3) for k in range(7)}
        metrics[sid] = {
            "seconds": round(dt, 3),
            "before": {
                "relief_p5_p95_m": round(float(audit[sid]["reliefP5P95"][1] - audit[sid]["reliefP5P95"][0]), 1),
                "slope_p95_deg": round(float(np.percentile(sl_b, 95)), 2),
                "flat_share": round(float(audit[sid]["flatShare"]), 3),
                "pink": float(audit[sid]["pink"]),
                "ruled_km": float(audit[sid]["ruledKm"]),
                "areas": audit[sid]["areas"],
            },
            "after": {
                "relief_p5_p95_m": round(p95 - p5, 1),
                "slope_p95_deg": round(float(np.percentile(sl_a, 95)), 2),
                "flat_share_lt_0_3deg": round(float((sl_a < 0.3).mean()), 3),
                "pink": pink_after,
                "areas_argmax": area_fracs,
                "ledge_mean": round(float(g_new[..., 10].mean()), 3),
                "salt_mean": round(float(g_new[..., 9].mean()), 3),
                "yardang_max": round(float(yard.max()), 3),
            },
            "preview_path": str(out_pair),
        }

    # Combine all 5 side-by-side pairs vertically into one review sheet
    pw, ph = panels[0].size
    sheet = Image.new("RGB", (pw, ph * len(panels) + 12 * (len(panels) - 1)), (12, 12, 14))
    for idx, im in enumerate(panels):
        sheet.paste(im, (0, idx * (ph + 12)))
    sheet_path = PREV_DIR / "global_biomes_sheet.png"
    sheet.save(sheet_path)

    report = {
        "schema": "world.global-biomes-proof.v1",
        "s2_cube_edge_continuity": edge_check,
        "sites": metrics,
        "sheet_path": str(sheet_path),
    }
    (HERE / "biomes-metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
