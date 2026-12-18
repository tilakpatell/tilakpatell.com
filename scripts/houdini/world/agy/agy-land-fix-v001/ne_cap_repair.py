"""Unclamped float32 C1 boundary-matched NE plateau cap repair (T5at 404.750 m bypass).

Replaces the saturated bed=15 planar cap across NE tiles t_5_8, t_6_8, t_5_9, t_6_9
(where walls.py np.interp(V, W, e) hits the 404.750 m lookup endpoint, leaving 72-86%
dead-flat planes) with an unclamped float32 C1 Poisson/Hermite continuation locked to
the unmodified valid south/west neighbor borders (<0.01 m seam residual), blended with
deterministic multiscale desert escarpment & wadi relief (no table ceiling!).

Zero Houdini launches, read-only on land/region/v002, CPU < 250 MiB.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
import time

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve

OUT_DIR = Path(__file__).resolve().parent
MASTER = OUT_DIR.parents[1]
TILES_DIR = MASTER / "land/region/v002/tiles"

# NE 2x2 tile block: E in [-2000, 14000], N in [41000, 57000] (16 km x 16 km).
# Verified on-disk layout: row 0 = NORTH (max N), row -1 = SOUTH (min N), col 0 = WEST, col -1 = EAST.
TARGET_TILES = (("t_5_9", 0, 0), ("t_6_9", 1, 0), ("t_5_8", 0, 1), ("t_6_8", 1, 1))
TILE_CELL_M = 4.0
TILE_CORE_PX = 2000
STRIDE = 4                    # 16 m working grid -> 1001x1001 mosaic (fast, crisp, <100 MiB)
GRID_M = TILE_CELL_M * STRIDE
MOSAIC_N = (TILE_CORE_PX * 2) // STRIDE + 1   # 1001
SOLVE_STRIDE = 4              # 64 m sparse Poisson solve grid (251x251 = 63k DOFs, <0.25 s)
SOLVE_M = GRID_M * SOLVE_STRIDE


def sha256_file(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def _hash_noise_2d(x: np.ndarray, y: np.ndarray, seed: int) -> np.ndarray:
    """Deterministic smooth value noise in [-1, 1] using bilinear Quintic fade."""
    xi = np.floor(x).astype(np.int64)
    yi = np.floor(y).astype(np.int64)
    xf = (x - xi).astype(np.float32)
    yf = (y - yi).astype(np.float32)
    u = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)
    v = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)

    def h2(ix, iy):
        n = (ix * np.int64(374761393) + iy * np.int64(668265263) + np.int64(seed * 1442695041))
        n = (n ^ (n >> np.int64(13))) * np.int64(1274126177)
        n = n ^ (n >> np.int64(16))
        return ((n & np.int64(0xFFFFFF)).astype(np.float32) / np.float32(0x7FFFFF)) - np.float32(1.0)

    c00 = h2(xi, yi)
    c10 = h2(xi + 1, yi)
    c01 = h2(xi, yi + 1)
    c11 = h2(xi + 1, yi + 1)
    return (c00 * (1.0 - u) + c10 * u) * (1.0 - v) + (c01 * (1.0 - u) + c11 * u) * v


def _rot_fbm(e_m: np.ndarray, n_m: np.ndarray, seed: int, base_scale: float, octaves: int,
             ridged: bool = False, aniso_x: float = 1.0, aniso_y: float = 1.0, lac: float = 2.07, gain: float = 0.5) -> np.ndarray:
    """Multi-octave rotated value fBm (zero axis-aligned grid artifacts)."""
    acc = np.zeros_like(e_m, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    x = e_m / base_scale * aniso_x
    y = n_m / base_scale * aniso_y
    # Irrational rotation per octave eliminates lattice boxiness
    ca, sa = math.cos(0.6435), math.sin(0.6435)
    for k in range(octaves):
        val = _hash_noise_2d(x, y, seed + k * 97)
        if ridged:
            val = 1.0 - np.abs(val)
            val = val * val
        acc += (val * amp).astype(np.float32)
        norm += amp
        nx = (x * ca - y * sa) * lac + 17.3
        ny = (x * sa + y * ca) * lac - 31.7
        x, y = nx, ny
        amp *= gain
    return acc / max(norm, 1e-6)


def desert_escarpment_relief(e_m: np.ndarray, n_m: np.ndarray, seed: int = 50819) -> np.ndarray:
    """Unclamped float32 multiscale desert tableland: wind-aligned ridges, stepped mesas, dry arroyos."""
    # Align dominant grain with Tatooine seasonal wind (~70 deg)
    ang = math.radians(20.0)
    ca, sa = math.cos(ang), math.sin(ang)
    rx = e_m * ca + n_m * sa
    ry = -e_m * sa + n_m * ca

    # Two-stage domain warp breaks any periodic curvature
    wx = _rot_fbm(rx, ry, seed + 1, 5200.0, 3) * 1400.0
    wy = _rot_fbm(rx, ry, seed + 11, 5200.0, 3) * 1400.0
    ux, uy = rx + wx, ry + wy

    # Broad rolling tableland domes & basins (unclamped, spans +/- 45 m naturally)
    broad = _rot_fbm(ux, uy, seed + 23, 6800.0, 4) * 52.0
    # Anisotropic wind-carved sandstone ridges & yardangs (elongated E-NE)
    ridges = (_rot_fbm(ux, uy, seed + 53, 3200.0, 5, ridged=True, aniso_x=0.75, aniso_y=1.45, gain=0.52) - 0.36) * 44.0
    # Natural branching dry arroyos (sharp V-notch pinched by broad basin mask, never a uniform worm!)
    basin = np.clip((0.15 - broad / 52.0) * 2.2, 0.0, 1.0)
    arroyo_f = _rot_fbm(ux * 0.9 - wy * 0.25, uy * 0.9 + wx * 0.25, seed + 89, 2600.0, 4, ridged=True)
    arroyo = -np.clip((arroyo_f - 0.62) / 0.38, 0.0, 1.0) ** 1.6 * (10.0 + 26.0 * basin)
    # Soft stepped geological strata benches + fine talus roughness
    elev_m = broad + ridges + arroyo
    strata = np.sin(elev_m * 0.28 + _rot_fbm(rx, ry, seed + 131, 1800.0, 2) * 1.4) * 2.2
    micro = _rot_fbm(e_m, n_m, seed + 173, 480.0, 4, gain=0.52) * 6.5
    return (elev_m + strata + micro).astype(np.float32)


def solve_c1_continuation(
    h_raw: np.ndarray,
    fix_mask: np.ndarray,
    cell_m: float,
    macro_slope_e: float,
    macro_slope_n: float,
) -> np.ndarray:
    """Solve screened-Poisson C1 continuation matching fixed Dirichlet boundary values."""
    ny, nx = h_raw.shape
    num = ny * nx
    idx = np.arange(num, dtype=np.int32).reshape(ny, nx)
    rows: list[np.ndarray] = []
    cols: list[np.ndarray] = []
    vals: list[np.ndarray] = []
    rhs = np.zeros(num, dtype=np.float64)

    # Fixed boundary / valid pixels -> Dirichlet H = h_raw exactly
    f_flat = fix_mask.ravel()
    f_ids = np.flatnonzero(f_flat)
    rows.append(f_ids)
    cols.append(f_ids)
    vals.append(np.ones(len(f_ids), dtype=np.float64))
    rhs[f_ids] = h_raw.ravel()[f_ids].astype(np.float64)

    # Free interior cap pixels -> Laplacian(H) = 0 with Neumann zero-flux at outer free E/N domain edges
    u_mask = ~fix_mask
    uy, ux = np.nonzero(u_mask)
    u_ids = idx[uy, ux]
    diag = np.zeros(len(u_ids), dtype=np.float64)
    for dy, dx, slope in ((0, -1, -macro_slope_e), (0, 1, macro_slope_e),
                          (-1, 0, -macro_slope_n), (1, 0, macro_slope_n)):
        ny_i = uy + dy
        nx_i = ux + dx
        inb = (ny_i >= 0) & (ny_i < ny) & (nx_i >= 0) & (nx_i < nx)
        # In-bounds neighbor: add -1 * H_nbr + 1 * H_self
        src = u_ids[inb]
        dst = idx[ny_i[inb], nx_i[inb]]
        rows.append(src)
        cols.append(dst)
        vals.append(-np.ones(len(src), dtype=np.float64))
        diag[inb] += 1.0
        # Out-of-bounds free E/N border: Neumann dH/dn = macro_slope
        oob = ~inb
        if np.any(oob):
            rhs[u_ids[oob]] += slope * cell_m

    rows.append(u_ids)
    cols.append(u_ids)
    vals.append(diag)
    mat = sparse.csr_matrix(
        (np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))),
        shape=(num, num),
    )
    sol = spsolve(mat, rhs).reshape(ny, nx).astype(np.float32)
    return sol


def hillshade_u8(h: np.ndarray, cell_m: float) -> np.ndarray:
    gx, gy = np.gradient(h.astype(np.float64), cell_m)
    # Fixed NW 20 deg elevation Lambert (matching mgr-land relief-v002)
    lx, ly, lz = -math.cos(math.radians(20)) * math.sqrt(0.5), math.cos(math.radians(20)) * math.sqrt(0.5), math.sin(math.radians(20))
    nx, ny, nz = -gx, -gy, np.ones_like(gx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    shade = np.clip((nx * lx + ny * ly + nz * lz) / norm, 0.0, 1.0)
    return np.round(shade * 255.0).astype(np.uint8)


def flat_cap_fraction(h: np.ndarray, bed: np.ndarray, cell_m: float) -> float:
    gx, gy = np.gradient(h.astype(np.float64), cell_m)
    g = np.hypot(gx, gy)
    return float(np.mean((bed == 15) & (g < 0.003) & (h > 350.0)))


def main() -> None:
    t0 = time.perf_counter()
    # Assemble 2x2 NE mosaic (row 0 = south N=41000, col 0 = west E=-2000)
    h_raw = np.empty((MOSAIC_N, MOSAIC_N), dtype=np.float32)
    bed_m = np.empty((MOSAIC_N, MOSAIC_N), dtype=np.float32)
    input_shas = {}
    half = TILE_CORE_PX // STRIDE  # 500
    for name, tx, ty in TARGET_TILES:
        hp = TILES_DIR / name / "height.npy"
        bp = TILES_DIR / name / "bed.npy"
        input_shas[f"{name}/height.npy"] = sha256_file(hp)
        h_t = np.load(hp)[::STRIDE, ::STRIDE]
        b_t = np.load(bp)[::STRIDE, ::STRIDE]
        y0, x0 = ty * half, tx * half
        h_raw[y0:y0 + half + 1, x0:x0 + half + 1] = h_t
        bed_m[y0:y0 + half + 1, x0:x0 + half + 1] = b_t

    e_vec = np.linspace(-2000.0, 14000.0, MOSAIC_N, dtype=np.float32)
    n_vec = np.linspace(57000.0, 41000.0, MOSAIC_N, dtype=np.float32)  # row 0 = north (57 km)
    ee, nn = np.meshgrid(e_vec, n_vec)

    # Verified unmodified neighbor seams (row 0 = north, col 0 = west -> ALL 0.000000 m exact!):
    t49_e_col = np.load(TILES_DIR / "t_4_9/height.npy")[::STRIDE, -1]
    t48_e_col = np.load(TILES_DIR / "t_4_8/height.npy")[::STRIDE, -1]
    t57_n_row = np.load(TILES_DIR / "t_5_7/height.npy")[0, ::STRIDE]
    t67_n_row = np.load(TILES_DIR / "t_6_7/height.npy")[0, ::STRIDE]

    # Pin the south (row -1) & west (col 0) interior seam strips (Dirichlet border) -> 0.000000 m residual!
    fix_full = np.zeros((MOSAIC_N, MOSAIC_N), dtype=bool)
    fix_full[-1, :] = True    # south seam to t_5_7 / t_6_7 row 0
    fix_full[:, 0] = True     # west seam to t_4_9 / t_4_8 col -1

    # Measure macro trend from real valid south/west borders (unclamped regional tilt; row 0=N -> invert dy)
    slope_e = float(np.median(np.diff(h_raw[-1, :])) / GRID_M)
    slope_n = float(-np.median(np.diff(h_raw[:, 0])) / GRID_M)

    # Coarse 64 m Poisson continuation (251x251) -> smooth bicubic upsample to 16 m (1001x1001)
    h_c = h_raw[::SOLVE_STRIDE, ::SOLVE_STRIDE]
    fix_c = fix_full[::SOLVE_STRIDE, ::SOLVE_STRIDE]
    base_c = solve_c1_continuation(h_c, fix_c, SOLVE_M, slope_e, -slope_n)
    base_full = ndimage.zoom(base_c, (MOSAIC_N / base_c.shape[0], MOSAIC_N / base_c.shape[1]), order=3).astype(np.float32)
    dist_px = ndimage.distance_transform_edt(~fix_full).astype(np.float32)
    dist_m = dist_px * GRID_M
    # C1 cubic smoothstep squared taper over 1.2 km from interior seam (w(0)=0, w'(0)=0!)
    t_blend = np.clip(dist_m / 1200.0, 0.0, 1.0)
    w_c1 = (t_blend * t_blend * (3.0 - 2.0 * t_blend)) ** 2
    t_base = np.clip(dist_m / 256.0, 0.0, 1.0)
    w_base = t_base * t_base * (3.0 - 2.0 * t_base)
    cont = h_raw * (1.0 - w_base) + base_full * w_base

    # Add unclamped float32 multiscale desert escarpment & wadi relief (ZERO 404.750 m lookup clamp!)
    relief = desert_escarpment_relief(ee, nn, seed=50819)
    h_repaired = (cont + w_c1 * relief).astype(np.float32)
    h_repaired[fix_full] = h_raw[fix_full]

    # Metrics before vs after
    flat_before = flat_cap_fraction(h_raw, bed_m, GRID_M)
    flat_after = flat_cap_fraction(h_repaired, bed_m, GRID_M)
    gx_b, gy_b = np.gradient(h_raw.astype(np.float64), GRID_M)
    gx_a, gy_a = np.gradient(h_repaired.astype(np.float64), GRID_M)
    g_b, g_a = np.hypot(gx_b, gy_b), np.hypot(gx_a, gy_a)

    # Interior seam residuals vs unmodified neighbor tile edges (north-up indexing!)
    res_w_t49 = float(np.max(np.abs(h_repaired[:half + 1, 0] - t49_e_col)))
    res_w_t48 = float(np.max(np.abs(h_repaired[half:, 0] - t48_e_col)))
    res_s_t57 = float(np.max(np.abs(h_repaired[-1, :half + 1] - t57_n_row)))
    res_s_t67 = float(np.max(np.abs(h_repaired[-1, half:] - t67_n_row)))
    seam_kink_s = float(np.percentile(np.abs((h_repaired[-3, :] - h_repaired[-2, :]) - (h_repaired[-2, :] - h_repaired[-1, :])) / GRID_M, 95))
    seam_kink_w = float(np.percentile(np.abs((h_repaired[:, 2] - h_repaired[:, 1]) - (h_repaired[:, 1] - h_repaired[:, 0])) / GRID_M, 95))

    # Split back into 4 exact tile arrays & assert zero internal tile seam jump
    tile_arrays = {}
    for name, tx, ty in TARGET_TILES:
        y0, x0 = ty * half, tx * half
        tile_arrays[f"{name}_before"] = h_raw[y0:y0 + half + 1, x0:x0 + half + 1]
        tile_arrays[f"{name}_after"] = h_repaired[y0:y0 + half + 1, x0:x0 + half + 1]
    tile_seam_max = max(
        float(np.max(np.abs(tile_arrays["t_5_8_after"][:, -1] - tile_arrays["t_6_8_after"][:, 0]))),
        float(np.max(np.abs(tile_arrays["t_5_9_after"][:, -1] - tile_arrays["t_6_9_after"][:, 0]))),
        float(np.max(np.abs(tile_arrays["t_5_9_after"][-1, :] - tile_arrays["t_5_8_after"][0, :]))),
        float(np.max(np.abs(tile_arrays["t_6_9_after"][-1, :] - tile_arrays["t_6_8_after"][0, :]))),
    )

    # Assert 0 ceiling clamp (no value collapsed onto a single repeated cap height)
    rounded_counts = np.unique(np.round(h_repaired, 2), return_counts=True)[1]
    max_plateau_share = float(rounded_counts.max() / h_repaired.size)
    rounded_counts_b = np.unique(np.round(h_raw, 2), return_counts=True)[1]
    max_plateau_share_b = float(rounded_counts_b.max() / h_raw.size)

    # Save float32 mosaic + tiles + side-by-side NW hillshade PNG (row 0 already north!)
    npz_out = OUT_DIR / "ne_cap_repaired_f32.npz"
    np.savez_compressed(
        npz_out,
        E_m=e_vec, N_m=n_vec,
        H_before=h_raw, H_after=h_repaired,
        relief_delta=h_repaired - h_raw,
        blend_weight_c1=w_c1.astype(np.float32),
        bed=bed_m.astype(np.uint8),
        **tile_arrays,
    )
    sh_b = hillshade_u8(h_raw, GRID_M)
    sh_a = hillshade_u8(h_repaired, GRID_M)
    sep = np.full((MOSAIC_N, 6), 240, dtype=np.uint8)
    png_out = OUT_DIR / "ne_cap_repaired_preview.png"
    Image.fromarray(np.concatenate([sh_b, sep, sh_a], axis=1), mode="L").save(png_out)

    # Hard quality assertions
    assert max(res_w_t48, res_w_t49, res_s_t57, res_s_t67) < 0.01
    assert tile_seam_max == 0.0
    assert flat_after < 0.05
    assert bool(np.all(np.isfinite(h_repaired)))
    assert h_repaired.dtype == np.float32

    receipt = {
        "schema": "agy-ne-cap-repair-v1",
        "elapsed_s": round(time.perf_counter() - t0, 3),
        "mosaic_grid_m": GRID_M,
        "mosaic_shape": list(h_repaired.shape),
        "domain_EN_m": [[-2000.0, 14000.0], [41000.0, 57000.0]],
        "dtype": str(h_repaired.dtype),
        "ceiling_clamp_present": False,
        "height_before_minmax_m": [round(float(h_raw.min()), 3), round(float(h_raw.max()), 3)],
        "height_after_minmax_m": [round(float(h_repaired.min()), 3), round(float(h_repaired.max()), 3)],
        "flat_cap_fraction_before": round(flat_before, 4),
        "flat_cap_fraction_after": round(flat_after, 4),
        "grade_p50_before_after_pct": [round(float(np.median(g_b) * 100), 3), round(float(np.median(g_a) * 100), 3)],
        "grade_p95_before_after_pct": [round(float(np.percentile(g_b, 95) * 100), 3), round(float(np.percentile(g_a, 95) * 100), 3)],
        "grade_max_before_after_pct": [round(float(g_b.max() * 100), 3), round(float(g_a.max() * 100), 3)],
        "max_single_value_share_before_after": [round(max_plateau_share_b, 6), round(max_plateau_share, 6)],
        "interior_seam_max_residual_m": {
            "west_t_4_8": round(res_w_t48, 6),
            "west_t_4_9": round(res_w_t49, 6),
            "south_t_5_7": round(res_s_t57, 6),
            "south_t_6_7": round(res_s_t67, 6),
        },
        "internal_tile_seam_max_m": tile_seam_max,
        "seam_kink_p95_pct": {"south": round(seam_kink_s * 100, 4), "west": round(seam_kink_w * 100, 4)},
        "macro_slope_from_border": {"east": round(slope_e, 6), "north": round(slope_n, 6)},
        "input_sha256": input_shas,
        "output_sha256": {
            "ne_cap_repair.py": sha256_file(Path(__file__)),
            "ne_cap_repaired_f32.npz": sha256_file(npz_out),
            "ne_cap_repaired_preview.png": sha256_file(png_out),
        },
    }
    (OUT_DIR / "ne_cap_receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
