"""Generate 2 missing seamless 4K PBR texture sets for Tatooine W001 v003:
  1. saltcrust_4k       (Chott el Djerid polygonal evaporite crust, 4096^2, tileM=8.0)
  2. desiccated_silt_4k (Playa/wash curled mud-crack silt, 4096^2, tileM=4.0)

Both are fully periodic (seamless wrap on X & Y), calibrated to linear reflectance
(zero clipped white, zero pink cast), and emit albedo.png (sRGB), rough.png (raw),
normal.png (tangent OpenGL raw), height.png (uint16 linear), arm.png (R=h, G=rough, B=ao),
preview.jpg (1024px lit check), and surface.json.
"""
from __future__ import annotations

import hashlib
import json
import math
import time
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image

OUT_ROOT = Path(r"C:\Users\tilak\tatooine-master\work\agy-accel-v001\textures")


@njit(cache=True, inline="always")
def _hash2(ix: int, iy: int, seed: int) -> int:
    h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)) & 0xFFFFFFFF


@njit(cache=True, inline="always")
def _u01(h: int) -> float:
    return (h & 0xFFFFFF) / 16777216.0


@njit(cache=True, inline="always")
def _periodic_val(x: float, y: float, period: int, seed: int) -> float:
    xi = int(math.floor(x))
    yi = int(math.floor(y))
    xf = x - xi
    yf = y - yi
    u = xf * xf * (3.0 - 2.0 * xf)
    v = yf * yf * (3.0 - 2.0 * yf)
    x0 = xi % period
    y0 = yi % period
    x1 = (x0 + 1) % period
    y1 = (y0 + 1) % period
    v00 = _u01(_hash2(x0, y0, seed))
    v10 = _u01(_hash2(x1, y0, seed))
    v01 = _u01(_hash2(x0, y1, seed))
    v11 = _u01(_hash2(x1, y1, seed))
    a = v00 + (v10 - v00) * u
    b = v01 + (v11 - v01) * u
    return a + (b - a) * v


@njit(cache=True, inline="always")
def _periodic_fbm(u: float, v: float, base_p: int, octaves: int, seed: int) -> float:
    acc = 0.0
    amp = 0.5
    norm = 0.0
    p = base_p
    for o in range(octaves):
        acc += amp * (_periodic_val(u * p, v * p, p, seed + 31 * o) * 2.0 - 1.0)
        norm += amp
        amp *= 0.5
        p *= 2
    return acc / norm


@njit(cache=True, inline="always")
def _periodic_voronoi(u: float, v: float, cells: int, jitter: float, seed: int):
    x = u * cells
    y = v * cells
    xi = int(math.floor(x))
    yi = int(math.floor(y))
    d1 = 1e9
    d2 = 1e9
    cid = 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx = (xi + dx) % cells
            cy = (yi + dy) % cells
            h1 = _hash2(cx, cy, seed)
            h2 = _hash2(cx, cy, seed + 7919)
            px = (xi + dx) + 0.5 + jitter * (_u01(h1) - 0.5)
            py = (yi + dy) + 0.5 + jitter * (_u01(h2) - 0.5)
            dd = math.hypot(x - px, y - py)
            if dd < d1:
                d2 = d1
                d1 = dd
                cid = h1 ^ h2
            elif dd < d2:
                d2 = dd
    return d1, d2, d2 - d1, cid


@njit(cache=True, inline="always")
def _smoothstep(e0: float, e1: float, x: float) -> float:
    t = (x - e0) / (e1 - e0)
    if t < 0.0:
        t = 0.0
    elif t > 1.0:
        t = 1.0
    return t * t * (3.0 - 2.0 * t)


@njit(cache=True, parallel=True)
def synth_saltcrust(n: int):
    """4096^2 Chott el Djerid evaporite polygonal crust."""
    alb = np.empty((n, n, 3), dtype=np.float32)
    hgt = np.empty((n, n), dtype=np.float32)
    rgh = np.empty((n, n), dtype=np.float32)
    ao = np.empty((n, n), dtype=np.float32)
    inv_n = 1.0 / n
    for j in prange(n):
        v = j * inv_n
        for i in range(n):
            u = i * inv_n
            # Stronger organic multi-scale domain warp + patchy sand/silt cover breaking cellular regularity
            wu = u + 0.055 * _periodic_fbm(u, v, 4, 5, 101)
            wv = v + 0.055 * _periodic_fbm(u, v, 4, 5, 211)
            d1_a, _, edge_a, cid_a = _periodic_voronoi(wu, wv, 6, 0.92, 307)
            wu2 = u + 0.025 * _periodic_fbm(u, v, 12, 4, 401)
            wv2 = v + 0.025 * _periodic_fbm(u, v, 12, 4, 509)
            _, _, edge_b, _ = _periodic_voronoi(wu2, wv2, 19, 0.90, 613)

            # High-frequency crystalline micro-facets + macro evaporite/sand-drift blotches
            micro = _periodic_fbm(u, v, 64, 4, 733)
            macro = _periodic_fbm(u, v, 2, 4, 769)
            patch = _smoothstep(-0.22, 0.35, _periodic_fbm(u, v, 3, 4, 823))
            grain = _u01(_hash2(i, j, 911)) * 2.0 - 1.0
            cell_var = _u01(cid_a) * 2.0 - 1.0

            # Primary raised halite ridge suppressed where buried by sand/silt drift patches
            bury = _smoothstep(0.35, 0.92, patch)
            ridge_a = (1.0 - _smoothstep(0.0, 0.11, edge_a)) * (1.0 - 0.72 * bury)
            ridge_a = ridge_a * ridge_a * (0.65 + 0.65 * (0.5 + 0.5 * micro))
            ridge_b = (1.0 - _smoothstep(0.0, 0.09, edge_b)) * 0.38 * (1.0 - 0.80 * bury)
            crack_a = (1.0 - _smoothstep(0.0, 0.020, edge_a)) * (1.0 - 0.85 * bury)

            h = (
                0.023 * ridge_a
                + 0.006 * ridge_b
                - 0.005 * crack_a
                + 0.0035 * micro
                + 0.006 * macro
                + 0.0012 * grain
                + 0.0015 * cell_var * (1.0 - ridge_a)
            )
            hgt[j, i] = h

            # Realistic Tunisian Chott color blotches: chalky gypsum, ochre sand drift, slightly damp clay hollows
            dust = _smoothstep(-0.10, 0.75, patch * 1.15 - 0.50 * ridge_a + 0.25 * (1.0 - _smoothstep(0.0, 0.32, d1_a)))
            damp = _smoothstep(0.20, 0.70, -macro) * (1.0 - ridge_a)
            ridge_w = _smoothstep(0.18, 0.88, ridge_a + 0.35 * ridge_b)

            cr = 0.50 + 0.045 * macro + 0.03 * cell_var + 0.025 * micro
            cg = 0.44 + 0.038 * macro + 0.026 * cell_var + 0.022 * micro
            cb = 0.355 + 0.030 * macro + 0.020 * cell_var + 0.018 * micro
            r = cr * (1.0 - ridge_w) + (0.58 + 0.025 * grain) * ridge_w
            g = cg * (1.0 - ridge_w) + (0.54 + 0.023 * grain) * ridge_w
            b = cb * (1.0 - ridge_w) + (0.46 + 0.020 * grain) * ridge_w
            r = r * (1.0 - 0.65 * dust) + 0.415 * (0.65 * dust)
            g = g * (1.0 - 0.65 * dust) + 0.335 * (0.65 * dust)
            b = b * (1.0 - 0.65 * dust) + 0.242 * (0.65 * dust)
            r *= 1.0 - 0.22 * damp - 0.26 * crack_a
            g *= 1.0 - 0.23 * damp - 0.28 * crack_a
            b *= 1.0 - 0.24 * damp - 0.30 * crack_a
            alb[j, i, 0] = min(max(r, 0.02), 0.70)
            alb[j, i, 1] = min(max(g, 0.02), 0.65)
            alb[j, i, 2] = min(max(b, 0.02), 0.56)

            rv = 0.76 - 0.22 * ridge_w + 0.16 * dust - 0.18 * damp + 0.05 * micro + 0.03 * grain
            rgh[j, i] = min(max(rv, 0.44), 0.96)
            ao[j, i] = min(max(1.0 - 0.30 * crack_a - 0.14 * (1.0 - ridge_w) * max(-micro, 0.0), 0.48), 1.0)
    return alb, hgt, rgh, ao


@njit(cache=True, parallel=True)
def synth_desiccated_silt(n: int):
    """4096^2 arid wash / playa curled mud-crack silt skin."""
    alb = np.empty((n, n, 3), dtype=np.float32)
    hgt = np.empty((n, n), dtype=np.float32)
    rgh = np.empty((n, n), dtype=np.float32)
    ao = np.empty((n, n), dtype=np.float32)
    inv_n = 1.0 / n
    for j in prange(n):
        v = j * inv_n
        for i in range(n):
            u = i * inv_n
            # Stronger organic warp + wind-swept dust patches burying portions of mud plates
            wu = u + 0.042 * _periodic_fbm(u, v, 5, 5, 1013)
            wv = v + 0.042 * _periodic_fbm(u, v, 5, 5, 1109)
            d1_a, _, edge_a, cid_a = _periodic_voronoi(wu, wv, 11, 0.94, 1201)
            wu2 = u + 0.020 * _periodic_fbm(u, v, 16, 4, 1307)
            wv2 = v + 0.020 * _periodic_fbm(u, v, 16, 4, 1409)
            _, _, edge_b, _ = _periodic_voronoi(wu2, wv2, 31, 0.90, 1511)

            micro = _periodic_fbm(u, v, 64, 4, 1607)
            macro = _periodic_fbm(u, v, 2, 4, 1657)
            dust_cover = _smoothstep(0.05, 0.55, _periodic_fbm(u, v, 3, 4, 1693))
            grain = _u01(_hash2(i, j, 1709)) * 2.0 - 1.0
            cell_var = _u01(cid_a) * 2.0 - 1.0

            # Primary deep mud fissures variably infilled by blown sand + curled polygon rims
            crack_a = (1.0 - _smoothstep(0.010, 0.064, edge_a)) * (1.0 - 0.78 * dust_cover)
            crack_b = (1.0 - _smoothstep(0.004, 0.030, edge_b)) * 0.48 * (1.0 - 0.85 * dust_cover)
            curl = _smoothstep(0.050, 0.13, edge_a) * (1.0 - _smoothstep(0.13, 0.40, edge_a)) * (1.0 - 0.75 * dust_cover)

            h = (
                0.005 * curl
                - 0.017 * crack_a
                - 0.005 * crack_b
                + 0.0022 * micro
                + 0.005 * macro
                + 0.0007 * grain
                + 0.0014 * cell_var
            )
            hgt[j, i] = h

            r = 0.45 + 0.042 * macro + 0.038 * cell_var + 0.025 * micro + 0.04 * curl
            g = 0.365 + 0.034 * macro + 0.030 * cell_var + 0.020 * micro + 0.035 * curl
            b = 0.268 + 0.025 * macro + 0.022 * cell_var + 0.015 * micro + 0.028 * curl
            r = r * (1.0 - 0.60 * dust_cover) + 0.425 * (0.60 * dust_cover)
            g = g * (1.0 - 0.60 * dust_cover) + 0.342 * (0.60 * dust_cover)
            b = b * (1.0 - 0.60 * dust_cover) + 0.248 * (0.60 * dust_cover)
            cf = min(1.0, crack_a + 0.45 * crack_b)
            r = r * (1.0 - 0.50 * cf) + 0.25 * (0.50 * cf)
            g = g * (1.0 - 0.52 * cf) + 0.195 * (0.52 * cf)
            b = b * (1.0 - 0.54 * cf) + 0.138 * (0.54 * cf)
            alb[j, i, 0] = min(max(r, 0.02), 0.65)
            alb[j, i, 1] = min(max(g, 0.02), 0.56)
            alb[j, i, 2] = min(max(b, 0.02), 0.44)

            rv = 0.84 + 0.09 * cf + 0.08 * dust_cover - 0.04 * curl + 0.04 * micro + 0.02 * grain
            rgh[j, i] = min(max(rv, 0.72), 0.97)
            ao[j, i] = min(max(1.0 - 0.55 * crack_a - 0.24 * crack_b, 0.34), 1.0)
    return alb, hgt, rgh, ao


def linear_to_srgb(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1.0 / 2.4) - 0.055)


def compute_normal_periodic(h: np.ndarray, tile_m: float) -> np.ndarray:
    n = h.shape[0]
    dx = tile_m / n
    gx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) / (2.0 * dx)
    gy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) / (2.0 * dx)
    nx = -gx
    ny = gy  # OpenGL tangent Y+ up (image row 0 top)
    nz = np.ones_like(h)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([nx * inv_l, ny * inv_l, nz * inv_l], axis=-1)
    return np.clip(np.rint((nrm * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def write_set(name: str, what: str, tile_m: float, alb: np.ndarray, hgt: np.ndarray, rgh: np.ndarray, ao: np.ndarray) -> dict:
    t0 = time.perf_counter()
    out = OUT_ROOT / name
    out.mkdir(parents=True, exist_ok=True)
    n = hgt.shape[0]
    h_min = float(hgt.min())
    h_max = float(hgt.max())
    h_norm = (hgt - h_min) / max(h_max - h_min, 1e-9)

    alb_u8 = np.clip(np.rint(linear_to_srgb(alb) * 255.0), 0, 255).astype(np.uint8)
    rgh_u8 = np.clip(np.rint(rgh * 255.0), 0, 255).astype(np.uint8)
    ao_u8 = np.clip(np.rint(ao * 255.0), 0, 255).astype(np.uint8)
    h16 = np.clip(np.rint(h_norm * 65535.0), 0, 65535).astype(np.uint16)
    h8 = np.clip(np.rint(h_norm * 255.0), 0, 255).astype(np.uint8)
    nrm_u8 = compute_normal_periodic(hgt, tile_m)
    arm_u8 = np.stack([h8, rgh_u8, ao_u8, np.full_like(h8, 255)], axis=-1)

    Image.fromarray(alb_u8, "RGB").save(out / "albedo.png")
    Image.fromarray(rgh_u8, "L").save(out / "rough.png")
    Image.fromarray(nrm_u8, "RGB").save(out / "normal.png")
    Image.fromarray(h16).save(out / "height.png")
    Image.fromarray(arm_u8, "RGBA").save(out / "arm.png")

    # Quick lit 1024px preview for visual verification (low sun 25 deg SE)
    k = max(1, n // 1024)
    nrm_s = (nrm_u8[::k, ::k].astype(np.float32) / 255.0) * 2.0 - 1.0
    sun = np.array([math.cos(math.radians(25)) * 0.707, math.cos(math.radians(25)) * -0.707, math.sin(math.radians(25))], np.float32)
    diff = np.clip((nrm_s * sun).sum(-1), 0.0, 1.0)
    prev_lin = alb[::k, ::k] * (0.28 + 1.55 * diff / math.sin(math.radians(25)))[..., None] * ao[::k, ::k, None]
    prev_u8 = np.clip(np.rint(linear_to_srgb(prev_lin) * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(prev_u8, "RGB").save(out / "preview.jpg", quality=92)

    edge_step_mm = float(np.abs(hgt[:, 0] - hgt[:, -1]).mean() * 1000.0)
    inner_step_mm = float(np.abs(hgt[:, 1:] - hgt[:, :-1]).mean() * 1000.0)
    meta = {
        "name": name,
        "what": what,
        "generator": "procedural_periodic_voronoi_4k",
        "tileM": tile_m,
        "texelsPerM": round(n / tile_m, 2),
        "px": n,
        "height": {"file": "height.png", "minM": round(h_min, 6), "maxM": round(h_max, 6), "edgeStepMm": round(edge_step_mm, 4), "innerStepMm": round(inner_step_mm, 4)},
        "albedo": {"file": "albedo.png", "colourspace": "sRGB", "meanLinear": [round(float(alb[..., c].mean()), 4) for c in range(3)]},
        "rough": {"file": "rough.png", "colourspace": "raw", "mean": round(float(rgh.mean()), 4), "range": [round(float(rgh.min()), 4), round(float(rgh.max()), 4)]},
        "normal": {"file": "normal.png", "colourspace": "raw", "convention": "tangent_opengl_y_up"},
        "arm": {"file": "arm.png", "colourspace": "raw", "packing": "R=height_norm,G=roughness,B=ao,A=1"},
        "sha256": {fn: sha256_file(out / fn) for fn in ("albedo.png", "rough.png", "normal.png", "height.png", "arm.png")},
        "writeSeconds": round(time.perf_counter() - t0, 2),
    }
    (out / "surface.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def main() -> None:
    N = 4096
    print(f"Synthesizing saltcrust_4k ({N}x{N})...")
    t0 = time.perf_counter()
    alb, hgt, rgh, ao = synth_saltcrust(N)
    m1 = write_set("saltcrust_4k", "Chott el Djerid polygonal evaporite halite/gypsum crust with silt-dusted flats.", 8.0, alb, hgt, rgh, ao)
    print(f"  done in {time.perf_counter() - t0:.1f}s meanLinear={m1['albedo']['meanLinear']} edge={m1['height']['edgeStepMm']}mm")
    del alb, hgt, rgh, ao

    print(f"Synthesizing desiccated_silt_4k ({N}x{N})...")
    t0 = time.perf_counter()
    alb, hgt, rgh, ao = synth_desiccated_silt(N)
    m2 = write_set("desiccated_silt_4k", "Playa/wash curled desiccated mud-crack silt skin with fine sand-filled fissures.", 4.0, alb, hgt, rgh, ao)
    print(f"  done in {time.perf_counter() - t0:.1f}s meanLinear={m2['albedo']['meanLinear']} edge={m2['height']['edgeStepMm']}mm")


if __name__ == "__main__":
    main()
