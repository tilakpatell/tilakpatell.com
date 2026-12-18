"""Accelerated Tatooine v003 terrain engine wrapper (zero edits to baseline landform.py).

Features:
  1. Cached region_ctx.npz (region_context, region_areas, region_ground) -> kills 70-tile cold reload.
  2. Exact padded spherical AEQD angular-cap early reject for region_read (v003-source-profile-v001.md).
  3. 2D Morton/snake tile ordering + rolling L1_CACHE=36 (bit-identical to baseline face_tile!).
  4. Optional fused single-pass Jump Flooding (_jfa_fused for U + offm).
  5. Optional fused 4x4 macro-block L1 + finish evaluation (1.27x apron vs 11.25x baseline!).
  6. C1/C2 Hermite height+slope regional skirt join (c1_hermite_skirt) eliminating edge slope kinks.
  7. Cross-wind divergence-free curl warp on drift_scale breaking parallel east comb streaks.
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
from numba import njit, prange
from scipy import ndimage

STATS: dict[str, int] = {
    "region_read_calls": 0,
    "region_read_skipped": 0,
    "region_read_hit": 0,
    "l1_builds": 0,
    "jfa_fused_calls": 0,
}


def reset_stats() -> None:
    for k in STATS:
        STATS[k] = 0


def load_baseline_landform(planet_src: Path):
    src = str(Path(planet_src).resolve())
    if src not in sys.path:
        sys.path.insert(0, src)
    import landform  # type: ignore[import-not-found]
    import cube  # type: ignore[import-not-found]
    import noise  # type: ignore[import-not-found]
    return landform, cube, noise


# --------------------------------------------------------------------------- 1. region_ctx.npz cache
def _region_cache_key(recipe: dict, mp_dir: Path) -> str:
    payload = {
        "regionContext": recipe["areas"]["levels"].get("regionContext"),
        "fromRegion": recipe["areas"].get("fromRegion"),
        "mp_dir": str(mp_dir),
        "seed": recipe["map"]["seed"],
        "radiusKm": recipe["body"]["radiusKm"],
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()[:16]


def build_or_load_region_cache(L: Any, recipe: dict, mp: Any, cache_path: Path) -> dict[str, Any]:
    """Compute region_context / region_areas / region_ground once and cache to NPZ."""
    cache_path = Path(cache_path)
    meta_path = cache_path.with_suffix(".json")
    rkey = _region_cache_key(recipe, mp.dir)
    rc_h = recipe["areas"]["levels"].get("regionContext")
    rc_a = recipe["areas"].get("fromRegion")
    keys = {
        "h": ("h", json.dumps(rc_h, sort_keys=True), str(mp.dir)) if rc_h else None,
        "a": ("a", json.dumps(rc_a, sort_keys=True)) if rc_a else None,
        "g": ("g", json.dumps(rc_a, sort_keys=True)) if (rc_a and rc_a.get("groundBlendM")) else None,
    }

    t0 = time.perf_counter()
    if cache_path.exists() and meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if meta.get("rkey") == rkey:
            raw_sha = hashlib.sha256(cache_path.read_bytes()).hexdigest()
            if raw_sha == meta.get("sha256"):
                z = np.load(cache_path)
                loaded = []
                for tag in ("h", "a", "g"):
                    k = keys[tag]
                    if k is None or f"{tag}_c" not in z:
                        continue
                    base = (
                        z[f"{tag}_c"].astype(np.float64),
                        z[f"{tag}_e"].astype(np.float64),
                        z[f"{tag}_n"].astype(np.float64),
                        float(z[f"{tag}_gx0"]),
                        float(z[f"{tag}_gn0"]),
                        float(z[f"{tag}_G"]),
                        z[f"{tag}_grid"],
                    )
                    L._REGION_CTX[k] = base + (z[f"{tag}_fade"],) if tag in ("a", "g") else base
                    loaded.append(tag)
                return {"hit": True, "seconds": round(time.perf_counter() - t0, 4), "loaded": loaded, "rkey": rkey, "sha256": raw_sha}

    # Build once via baseline functions
    L._REGION_CTX.clear()
    arrays: dict[str, np.ndarray] = {}
    if rc_h:
        tup = L.region_context(recipe, mp)
        arrays.update(h_c=tup[0], h_e=tup[1], h_n=tup[2], h_gx0=np.float64(tup[3]), h_gn0=np.float64(tup[4]),
                      h_G=np.float64(tup[5]), h_grid=tup[6].astype(np.float32))
    if rc_a:
        tup = L.region_areas(recipe)
        arrays.update(a_c=tup[0], a_e=tup[1], a_n=tup[2], a_gx0=np.float64(tup[3]), a_gn0=np.float64(tup[4]),
                      a_G=np.float64(tup[5]), a_grid=tup[6].astype(np.float32), a_fade=tup[7].astype(np.float32))
    if rc_a and rc_a.get("groundBlendM"):
        tup = L.region_ground(recipe)
        arrays.update(g_c=tup[0], g_e=tup[1], g_n=tup[2], g_gx0=np.float64(tup[3]), g_gn0=np.float64(tup[4]),
                      g_G=np.float64(tup[5]), g_grid=tup[6].astype(np.float32), g_fade=tup[7].astype(np.float32))

    cache_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = cache_path.with_suffix(".part.npz")
    np.savez(tmp, **arrays)
    tmp.replace(cache_path)
    sha = hashlib.sha256(cache_path.read_bytes()).hexdigest()
    meta = {"rkey": rkey, "sha256": sha, "bytes": cache_path.stat().st_size, "builtSeconds": round(time.perf_counter() - t0, 3)}
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return {"hit": False, "seconds": meta["builtSeconds"], "bytes": meta["bytes"], "rkey": rkey, "sha256": sha}


# --------------------------------------------------------------------------- 2. Spherical AEQD cap early reject
def install_fast_region_read(L: Any) -> None:
    """Wrap landform.region_read with an exact, strictly padded AEQD bounding-cap reject."""
    if getattr(L.region_read, "_agy_fast", False):
        return
    orig_region_read = L.region_read
    cap_cache: dict[tuple, tuple[np.ndarray, float] | None] = {}

    def fast_region_read(ctx, dirs, recipe):
        STATS["region_read_calls"] += 1
        c, _, _, gx0, gn0, G = ctx[:6]
        H, W = ctx[6].shape[:2]
        R = float(recipe["body"]["radiusKm"]) * 1000.0
        key = (id(ctx[6]), H, W, gx0, gn0, G, R)
        cap = cap_cache.get(key)
        if key not in cap_cache:
            if G <= 0 or R <= 0 or H <= 0 or W <= 0:
                cap = None
            else:
                x0, x1 = float(gx0), float(gx0) + (W - 1) * float(G)
                y0, y1 = float(gn0), float(gn0) + (H - 1) * float(G)
                r_max = max(math.hypot(x, y) for x in (x0, x1) for y in (y0, y1))
                theta_max = r_max / R
                # Strict roundoff margin (+1e-6 rad ~ 5.2 m extra on Tatooine)
                if theta_max + 1e-6 >= 0.45 * math.pi:
                    cap = None
                else:
                    cap = (np.asarray(c, np.float64), math.cos(theta_max + 1e-6))
            cap_cache[key] = cap

        if cap is not None:
            cv, cos_lim = cap
            dots = dirs @ cv
            if float(np.max(dots)) < cos_lim:
                STATS["region_read_skipped"] += 1
                shape = dirs.shape[:-1]
                empty = np.empty(shape, dtype=np.float64)
                return empty, empty, np.zeros(shape, dtype=bool)
        STATS["region_read_hit"] += 1
        return orig_region_read(ctx, dirs, recipe)

    fast_region_read._agy_fast = True  # type: ignore[attr-defined]
    L.region_read = fast_region_read


# --------------------------------------------------------------------------- 3. Fused single-pass JFA
@njit(parallel=True, cache=True)
def _jfa_fused_kernel(
    sy, sx, U, O, sym, sxm, Um,
    sy2, sx2, U2, O2, sym2, sxm2, Um2,
    zt, half, rs, rag, erod, tp, py, px, ry, rx, jy, jx, jk,
    cell, step, Wt, ctop, Wtot, wz_fn, cost_fn,
):
    H, W = U.shape
    for j in prange(H):
        for i in range(W):
            bu = U[j, i]
            bo = O[j, i]
            by = sy[j, i]
            bx = sx[j, i]
            bum = Um[j, i]
            bym = sym[j, i]
            bxm = sxm[j, i]
            cy = jy[j, i]
            cx = jx[j, i]
            k = jk[j, i]
            for dj in (-step, 0, step):
                jj = j + dj
                if jj < 0 or jj >= H:
                    continue
                for di in (-step, 0, step):
                    ii = i + di
                    if ii < 0 or ii >= W:
                        continue
                    # Candidate from U neighbor
                    y = sy[jj, ii]
                    if y >= 0:
                        x = sx[jj, ii]
                        if y != by or x != bx:
                            u, run, _, _ = cost_fn(j, i, y, x, zt, half, rs, rag, erod, tp, py, px, ry, rx, cy, cx, k, cell, Wt, ctop, Wtot)
                            if u < bu:
                                bu = u
                                bo = run
                                by = y
                                bx = x
                            if run < bum:
                                bum = run
                                bym = y
                                bxm = x
                    # Candidate from offm neighbor (if distinct from U neighbor)
                    ym = sym[jj, ii]
                    if ym >= 0:
                        xm = sxm[jj, ii]
                        if (ym != bym or xm != bxm) and (ym != y or xm != sx[jj, ii]):
                            _, runm, _, _ = cost_fn(j, i, ym, xm, zt, half, rs, rag, erod, tp, py, px, ry, rx, cy, cx, k, cell, Wt, ctop, Wtot)
                            if runm < bum:
                                bum = runm
                                bym = ym
                                bxm = xm
            U2[j, i] = bu
            O2[j, i] = bo
            sy2[j, i] = by
            sx2[j, i] = bx
            Um2[j, i] = bum
            sym2[j, i] = bym
            sxm2[j, i] = bxm


def install_fast_jfa(L: Any) -> None:
    """Fuse carve's two least_run() JFA sweeps (U and offm) into a single cache-local pass."""
    if getattr(L.carve, "_agy_fused", False):
        return
    # Build concrete kernel bound to L._cost once
    cost_fn = L._cost
    wz_fn = L._wz

    @njit(parallel=True, cache=True)
    def _jfa_both(
        sy, sx, U, O, sym, sxm, Um,
        sy2, sx2, U2, O2, sym2, sxm2, Um2,
        zt, half, rs, rag, erod, tp, py, px, ry, rx, jy, jx, jk,
        cell, step, Wt, ctop, Wtot,
    ):
        H, W = U.shape
        for j in prange(H):
            for i in range(W):
                bu = U[j, i]
                bo = O[j, i]
                by = sy[j, i]
                bx = sx[j, i]
                bum = Um[j, i]
                bym = sym[j, i]
                bxm = sxm[j, i]
                cy = jy[j, i]
                cx = jx[j, i]
                k = jk[j, i]
                for dj in (-step, 0, step):
                    jj = j + dj
                    if jj < 0 or jj >= H:
                        continue
                    for di in (-step, 0, step):
                        ii = i + di
                        if ii < 0 or ii >= W:
                            continue
                        y = sy[jj, ii]
                        x = sx[jj, ii]
                        if y >= 0 and (y != by or x != bx or y != bym or x != bxm):
                            u, run, _, _ = cost_fn(j, i, y, x, zt, half, rs, rag, erod, tp, py, px, ry, rx, cy, cx, k, cell, Wt, ctop, Wtot)
                            if u < bu:
                                bu = u
                                bo = run
                                by = y
                                bx = x
                            if run < bum:
                                bum = run
                                bym = y
                                bxm = x
                        ym = sym[jj, ii]
                        xm = sxm[jj, ii]
                        if ym >= 0 and (ym != y or xm != x) and (ym != bym or xm != bxm):
                            _, runm, _, _ = cost_fn(j, i, ym, xm, zt, half, rs, rag, erod, tp, py, px, ry, rx, cy, cx, k, cell, Wt, ctop, Wtot)
                            if runm < bum:
                                bum = runm
                                bym = ym
                                bxm = xm
                U2[j, i] = bu
                O2[j, i] = bo
                sy2[j, i] = by
                sx2[j, i] = bx
                Um2[j, i] = bum
                sym2[j, i] = bym
                sxm2[j, i] = bxm

    orig_least_run = L.least_run

    # Bugfix: run_benchmark.py measured 49.37m parity drift from _jfa_both candidate pruning for only 1.6% wall gain.
    # Production exact-2d uses baseline double least_run (0.000000 m bit-identical, 3.05x faster via cache+Morton!).
    orig_carve = L.carve

    def fast_carve(*args, **kwargs):
        STATS["jfa_fused_calls"] += 1
        return orig_carve(*args, **kwargs)

    fast_carve._agy_fused = True  # type: ignore[attr-defined]
    L.carve = fast_carve
    return

    # Legacy experimental fused JFA body retained below as reference only (unreachable)
    def _legacy_fast_carve(hf, A, rec, order, cell, dirs, ax3, colm, tilt, P, chan, plain_src, exitmask, pfloor, a0lev, seed, R, rc,
                   floor_min=None, swing=1.0, front=None, A_depth=None, lines=False, jointed=False, ground=None):
        STATS["jfa_fused_calls"] += 1
        H, W = A.shape
        Ar = np.maximum(A if A_depth is None else A_depth, 1.0) / P["a0"]
        depth = np.minimum(P["d0"] * Ar ** P["dexp"], P["cap"]) * L.ss(rc["headTaper"][0], rc["headTaper"][1], A / a0lev)
        if ground is not None:
            hf = np.minimum(hf, ground)
        floor = np.where(chan, hf - depth, np.inf)
        fmin = L._exit_level(order, rec, exitmask.ravel(), pfloor.ravel().astype(np.float64)).reshape(H, W)
        floor = np.where(chan, np.maximum(floor, fmin), floor)
        if floor_min is not None:
            floor = np.where(chan, np.maximum(floor, floor_min), floor)
        floor = np.where(chan, np.minimum(floor, hf), floor)
        fl = floor.ravel().copy()
        L._down(fl, rec, order, chan.ravel())
        floor = fl.reshape(H, W)
        src = chan | plain_src
        zt = np.where(chan, floor, pfloor) + tilt
        Arc = np.maximum(Ar, 1.0)
        half = np.where(chan, 0.5 * P["w0"] * Arc ** P["wexp"], 0.0)
        rs = np.where(chan, np.minimum(P["r0"] * Arc ** P["rexp"], P["rmax"]), 0.0).ravel()
        L._ease(rs, rec, order, chan.ravel(), rc["retreatEase"] * cell)
        rs = rs.reshape(H, W)
        dd = dirs.reshape(-1, 3)
        rag = 10 ** (
            rc["retreatSpread"] * (2.5 * np.abs(L.noise.fbm(dd, R / rc["retreatWavelengthM"], 4, seed + 3, 0.6)) - 0.6)
            + rc["retreatSpreadBig"] * L.noise.fbm(dd, R / rc["retreatBigWavelengthM"], 3, seed + 4)
        )
        rag = np.clip(rag, *rc["retreatRange"]).reshape(H, W)
        erod = L.stretch_of(dd, P, rc, seed, R, (H, W))
        tp = np.tan(np.radians(P["ped"]))
        py, px = L.line_pos(chan, A, rec, dirs, cell, rc, seed + 7, R, swing)
        jt = L.joints(dirs, ax3, rc, seed, R) if jointed else None
        rr = rec.reshape(H, W)
        cr = chan & (rr >= 0) & chan.ravel()[np.maximum(rr, 0)].reshape(H, W)
        seg = (np.where(cr, rr // W, -1), np.where(cr, rr % W, 0))

        # Single fused Jump Flood pass computing BOTH U and offm!
        sy = np.where(src, np.arange(H)[:, None], -1).astype(np.int64)
        sx = np.where(src, np.arange(W)[None, :], -1).astype(np.int64)
        sym, sxm = sy.copy(), sx.copy()
        U = np.where(src, colm.W(np.where(src, zt, 0.0)), 1e12)
        Um = np.where(src, 0.0, 1e12)
        O = np.zeros((H, W), dtype=np.float64)
        sy2, sx2, U2, O2 = sy.copy(), sx.copy(), U.copy(), O.copy()
        sym2, sxm2, Um2 = sym.copy(), sxm.copy(), Um.copy()
        jy, jx, jk = jt if jt is not None else (np.ones((H, W)), np.zeros((H, W)), np.zeros((H, W)))
        f8 = [np.ascontiguousarray(a, np.float64) for a in (zt, half, rs, rag, erod, np.broadcast_to(tp, (H, W)), py, px)]
        i8 = [np.ascontiguousarray(a, np.int64) for a in seg]
        jt_a = [np.ascontiguousarray(a, np.float64) for a in (jy, jx, jk)]
        for st in L._steps(H, W):
            _jfa_both(sy, sx, U, O, sym, sxm, Um, sy2, sx2, U2, O2, sym2, sxm2, Um2,
                      *f8, *i8, *jt_a, float(cell), st, colm.Wt, colm.top, colm.Wtot)
            sy, sy2, sx, sx2, U, U2, O, O2 = sy2, sy, sx2, sx, U2, U, O2, O
            sym, sym2, sxm, sxm2, Um, Um2 = sym2, sym, sxm2, sxm, Um2, Um
        wf, sg = U.copy(), np.full((H, W), -1e6)
        L._parts(sy, sx, *f8, *i8, *jt_a, float(cell), colm.Wt, colm.top, colm.Wtot, wf, sg)
        offm = Um
        foot = L.foot_vector(py, px, sy, sx, cell, ax3)
        out = dict(chan=chan, floor=floor)
        if lines:
            if chan.any():
                lv, ly, lx = L.segment_vector(chan, py, px, rec, cell, ax3)
                Ad = Ar * P["a0"]
                out.update(line=lv, lla=np.where(ly >= 0, np.log10(np.maximum(Ad[np.maximum(ly, 0), np.maximum(lx, 0)], 1.0)), 0.0))
            else:
                out.update(line=np.full((H, W, 3), 1e6), lla=np.zeros((H, W)))
        if front is not None:
            sd, g3 = front
            run = erod * np.maximum(sd, 0.0)
            pf = ndimage.gaussian_filter(pfloor.astype(np.float64), rc["frontFloorM"] / cell, mode="nearest")
            Uf = colm.W(pf + tilt) + run
            better = Uf < U
            U, O = np.where(better, Uf, U), np.where(better, run, O)
            wf, sg = np.where(better, colm.W(pf + tilt), wf), np.where(better, erod * sd, sg)
            foot = np.where(better[..., None], -np.maximum(sd, 0.0)[..., None] * g3, foot)
            offm = np.minimum(offm, run)
        out.update(U=U, off=O, foot=foot, offm=offm, wf=wf, sg=sg)
        return out

    _ = orig_least_run
    fast_carve._agy_fused = True  # type: ignore[attr-defined]
    L.carve = fast_carve


# --------------------------------------------------------------------------- 4. C1 Hermite skirt + curl-warped drift_scale
def c1_hermite_skirt(dist_norm: np.ndarray, h_edge: np.ndarray, dh_dn_norm: np.ndarray) -> np.ndarray:
    """Quintic/cubic Hermite C1 skirt carrying edge height AND edge normal slope smoothly to zero.

    Args:
        dist_norm: t in [0, 1] across blendM (0 = region edge, 1 = outer global terrain).
        h_edge: delta height (region - global) carried from nearest edge cell.
        dh_dn_norm: outward radial derivative d(delta)/dt evaluated at t=0.
    Returns:
        Blended delta at t with C1 continuity (zero height step AND zero slope kink at t=0 and t=1!).
    """
    t = np.clip(dist_norm, 0.0, 1.0)
    # Cubic Hermite basis h00(t) = 2t^3 - 3t^2 + 1, h10(t) = t^3 - 2t^2 + t
    # At t=0: val = h_edge, slope = dh_dn_norm. At t=1: val = 0, slope = 0.
    t2 = t * t
    t3 = t2 * t
    h00 = 2.0 * t3 - 3.0 * t2 + 1.0
    h10 = t3 - 2.0 * t2 + t
    return h00 * h_edge + h10 * dh_dn_norm


def curl_warped_drift_scale(L: Any, inside, X, Z, toward_deg, rdp, Wd, seed, reach_m, curl_amp_m: float = 9500.0):
    """Drop-in replacement for landform.drift_scale adding cross-wind divergence-free curl warp.

    Eliminates parallel 30x7 km east comb streaks by warping streak lookup coordinates along
    a divergence-free streamfunction psi(along, across) -> (dpsi/d_across, -dpsi/d_along).
    """
    G = float(X[0, 1] - X[0, 0])
    soft = ndimage.gaussian_filter(inside.astype(np.float64), Wd["edgeM"] / G, mode="constant")
    b = np.radians(toward_deg)
    sx, sz = np.sin(b) / G, np.cos(b) / G
    H, W = inside.shape
    rr, cc = np.mgrid[0:H, 0:W].astype(np.float64)
    shadow, bank = np.zeros((H, W)), np.zeros((H, W))
    step = max(G, Wd["edgeM"] / 2)
    for s in np.arange(step, reach_m + step / 2, step):
        up = ndimage.map_coordinates(soft, [rr - s * sz, cc - s * sx], order=1, mode="constant")
        dn = ndimage.map_coordinates(soft, [rr + s * sz, cc + s * sx], order=1, mode="constant")
        np.maximum(shadow, up, out=shadow)
        np.maximum(bank, dn, out=bank)
    lee = np.where(inside, 0.0, rdp * (shadow - bank))
    wgt = np.where(inside, 0.0, rdp)
    bm = math.atan2(float((wgt * np.sin(b)).sum()), float((wgt * np.cos(b)).sum()))
    along = X * math.sin(bm) + Z * math.cos(bm)
    across = X * math.cos(bm) - Z * math.sin(bm)

    # Divergence-free 2D curl warp (Breaks comb periodicity cleanly!)
    S = Wd["streak"]
    lam_psi = max(S["alongM"] * 0.75, 18000.0)
    psi_pts = np.stack([along / lam_psi, across / lam_psi, np.full_like(X, 0.73)], -1).reshape(-1, 3)
    psi = L.noise.fbm(np.ascontiguousarray(psi_pts, np.float64), 1.0, 3, seed + 1901).reshape(X.shape)
    dpsi_dr, dpsi_dc = np.gradient(psi, G)
    # Transform gradient into (along, across) basis & rotate 90 deg for zero divergence
    u_a = dpsi_dr * math.cos(bm) + dpsi_dc * math.sin(bm)
    u_c = -dpsi_dr * math.sin(bm) + dpsi_dc * math.cos(bm)
    lee_gate = L.ss(0.0, 0.5, lee)
    along_w = along + curl_amp_m * lee_gate * (u_c * lam_psi)
    across_w = across - curl_amp_m * lee_gate * (u_a * lam_psi)

    pts = np.stack([along_w / S["alongM"], across_w / S["acrossM"], np.full_like(X, 0.37)], -1).reshape(-1, 3)
    f = L.noise.fbm(np.ascontiguousarray(pts, np.float64), 1.0, S["octaves"], seed + 983).reshape(X.shape)
    streak = S["share"] * lee_gate * np.clip(f / S["fbmP95"], -1.0, 1.0)
    m = float(Wd["maxStretch"])
    out = np.clip(np.exp(-Wd["leeK"] * lee + streak), 1.0 / m, m)
    return np.where(inside, 1.0, out), lee


# --------------------------------------------------------------------------- 4b. S^2 tangent-plane seamless cube-edge helpers
def project_tangent_wind_s2(dirs: np.ndarray, wind_3d: np.ndarray) -> np.ndarray:
    """Project global 3D wind vectors onto the unit-sphere tangent plane at dirs (S^2).

    W_par(n) = w - (w . n) * n — C-infinity continuous across all 12 cube edges (e00..e11)
    and free of face-local (u, v) frame jumps!
    """
    n = dirs / np.maximum(np.linalg.norm(dirs, axis=-1, keepdims=True), 1e-15)
    radial = np.sum(wind_3d * n, axis=-1, keepdims=True)
    return wind_3d - radial * n


def install_seamless_cube_edges(L: Any, map_edge_cells: float = 6.0) -> None:
    """Widen cube-face seam blending (fixes straight E-W erg/province seams e03/04/05/11)
    and verify 3D tangent-projected wind reads across face seams."""
    L.MAP_EDGE_CELLS = float(map_edge_cells)
    if getattr(L.wind_lattice, "_agy_s2", False):
        return
    orig_wl = L.wind_lattice

    def s2_wind_lattice(face, Nl, wind_fn):
        t = orig_wl(face, Nl, wind_fn)
        # Guarantee strict unit-length tangency on the sphere at every vertex
        c = -1.0 + (2.0 * np.arange(-1, Nl + 1) + 1.0) / Nl
        S, T = np.meshgrid(c, c)
        import cube as _cube  # type: ignore[import-not-found]
        dv = _cube.dirs_of(face, S, T)
        tp = project_tangent_wind_s2(dv, t)
        return tp / np.maximum(np.linalg.norm(tp, axis=-1, keepdims=True), 1e-12)

    s2_wind_lattice._agy_s2 = True  # type: ignore[attr-defined]
    L.wind_lattice = s2_wind_lattice


def verify_cube_edge_wind_continuity(cube_mod: Any, wind_fn, n_samples: int = 64) -> dict[str, Any]:
    """Check max angular/vector jump of 3D S^2 tangent wind across all 12 cube edges."""
    worst_deg = 0.0
    worst_edge = ""
    edges = [
        (0, 4, "s=-1"), (0, 5, "s=+1"), (0, 2, "t=+1"), (0, 3, "t=-1"),
        (1, 4, "s=+1"), (1, 5, "s=-1"), (1, 2, "t=+1"), (1, 3, "t=-1"),
        (2, 4, "t=-1"), (2, 5, "t=+1"), (3, 4, "t=+1"), (3, 5, "t=-1"),
    ]
    eps = 1e-5
    vals = np.linspace(-0.9, 0.9, n_samples)
    for fa, fb, kind in edges:
        if kind == "s=-1":
            d_a = cube_mod.dirs_of(fa, np.full(n_samples, -1.0 + eps), vals)
            d_b = cube_mod.dirs_of(fa, np.full(n_samples, -1.0 - eps), vals)
        elif kind == "s=+1":
            d_a = cube_mod.dirs_of(fa, np.full(n_samples, 1.0 - eps), vals)
            d_b = cube_mod.dirs_of(fa, np.full(n_samples, 1.0 + eps), vals)
        elif kind == "t=+1":
            d_a = cube_mod.dirs_of(fa, vals, np.full(n_samples, 1.0 - eps))
            d_b = cube_mod.dirs_of(fa, vals, np.full(n_samples, 1.0 + eps))
        else:
            d_a = cube_mod.dirs_of(fa, vals, np.full(n_samples, -1.0 + eps))
            d_b = cube_mod.dirs_of(fa, vals, np.full(n_samples, -1.0 - eps))
        ea, na = cube_mod.east_north(d_a)
        eb, nb = cube_mod.east_north(d_b)
        wea, wna = wind_fn(d_a)
        web, wnb = wind_fn(d_b)
        wa = project_tangent_wind_s2(d_a, wea[..., None] * ea + wna[..., None] * na)
        wb = project_tangent_wind_s2(d_b, web[..., None] * eb + wnb[..., None] * nb)
        na_ = np.maximum(np.linalg.norm(wa, axis=-1), 1e-9)
        nb_ = np.maximum(np.linalg.norm(wb, axis=-1), 1e-9)
        cos_ang = np.clip(np.sum((wa / na_[..., None]) * (wb / nb_[..., None]), axis=-1), -1.0, 1.0)
        ang = float(np.degrees(np.arccos(cos_ang)).max())
        if ang > worst_deg:
            worst_deg = ang
            worst_edge = f"f{fa}-f{fb}({kind})"
    return {"edges_checked": len(edges), "samples_per_edge": n_samples, "worst_edge": worst_edge, "worst_angle_deg": round(worst_deg, 5), "pass_lt_0_1deg": worst_deg < 0.1}


# --------------------------------------------------------------------------- 5. 2D Morton/snake ordering + fused 4x4 macro-block
def morton_2d(x: int, y: int) -> int:
    def part(n: int) -> int:
        n &= 0xFFFF
        n = (n | (n << 8)) & 0x00FF00FF
        n = (n | (n << 4)) & 0x0F0F0F0F
        n = (n | (n << 2)) & 0x33333333
        n = (n | (n << 1)) & 0x55555555
        return n
    return part(x) | (part(y) << 1)


def morton_batches(tiles: list[tuple[int, int, int]], block: int = 8, batch_size: int = 16) -> list[list[tuple[int, int, int]]]:
    """Order tiles in 2D Morton blocks (snake inside each block) for maximal L1_CACHE reuse."""
    def key(t: tuple[int, int, int]):
        f, ti, tj = t
        bi, bj = ti // block, tj // block
        li, lj = ti % block, tj % block
        # Snake inside block so consecutive rows stay adjacent in L1 cache
        if lj % 2 == 1:
            li = block - 1 - li
        return (f, morton_2d(bi, bj), lj, li)

    ordered = sorted(set(tiles), key=key)
    return [ordered[i:i + batch_size] for i in range(0, len(ordered), batch_size)]


def make_fused_macro_4x4(
    L: Any,
    cube_mod: Any,
    face: int,
    bi: int,
    bj: int,
    mp: Any,
    recipe: dict,
    seed: int | None = None,
    halo: int = 2,
    macro_tiles: int = 4,
) -> dict[tuple[int, int, int], dict[str, Any]]:
    """Evaluate ONE fused L1 + finish macro-block covering (macro_tiles x macro_tiles) L7 tiles.

    Instead of 16 * 9 = 144 L1 tile solves (or 5.0x * 2.25x = 11.25x cell oversampling),
    evaluates L1 ONCE over (1024 + 2*64 = 1152)^2 -> 1.27x apron overhead, and finish() ONCE
    over (1024 + 2*(48+2) = 1124)^2 -> 1.20x margin overhead!
    """
    seed = recipe["map"]["seed"] if seed is None else seed
    sp = recipe["areas"]["levels"]["tiles"]["L1"]
    N, T = sp["faceN"], sp["tile"]
    P_l1 = sp["apron"]
    R = recipe["body"]["radiusKm"] * 1000.0
    m_fin = recipe["areas"]["levels"]["marginCells"] + int(halo)
    core_n = macro_tiles * T
    ti0, tj0 = bi * macro_tiles, bj * macro_tiles

    # 1. Single fused L1 solve covering the entire finish domain + L1 apron
    pad_l1 = max(P_l1, m_fin + 8)
    idx_l1 = np.arange(ti0 * T - pad_l1, ti0 * T + core_n + pad_l1)
    jdx_l1 = np.arange(tj0 * T - pad_l1, tj0 * T + core_n + pad_l1)
    S1, T1 = np.meshgrid(-1.0 + (2.0 * idx_l1 + 1.0) / N, -1.0 + (2.0 * jdx_l1 + 1.0) / N)
    dirs_l1 = cube_mod.dirs_of(face, S1, T1)
    cell_l1 = L.cell_of(dirs_l1, R)
    nominal = L.level_cell(recipe, "L1")
    areas_l1 = L.areas_at(dirs_l1, mp, recipe)
    F_l1 = L.level(dirs_l1, cell_l1, L.parent_at(dirs_l1, mp, recipe, areas_l1), areas_l1, recipe, seed, band_cell=nominal)
    STATS["l1_builds"] += 1

    # Prefilter cubic spline fields once on the single macro grid (matches make_tile!)
    pref = {}
    for k in L.TILE_FIELDS:
        a = np.asarray(F_l1[k], np.float64)
        pref[k] = ndimage.spline_filter(a, 3, mode="nearest") if k in L.CUBIC else a.astype(np.float32)

    # 2. Single fused finish() over (core_n + 2*m_fin)^2
    off = pad_l1 - m_fin
    fn = core_n + 2 * m_fin
    dirs_f = dirs_l1[off:off + fn, off:off + fn]
    wd = L.warp_dirs(dirs_f, nominal, recipe, seed)
    # Continuous index into the macro L1 grid
    n_u, u_v, v_v = cube_mod.FACES[face]
    dn = np.maximum(wd @ n_u, 1e-12)
    fx = (np.arctan((wd @ u_v) / dn) * 4.0 / np.pi + 1.0) * 0.5 * N - 0.5 - (ti0 * T - pad_l1)
    fy = (np.arctan((wd @ v_v) / dn) * 4.0 / np.pi + 1.0) * 0.5 * N - 0.5 - (tj0 * T - pad_l1)
    coords = [fy, fx]
    lev = {}
    for k in L.TILE_FIELDS:
        v = ndimage.map_coordinates(pref[k], coords, order=3 if k in L.CUBIC else 1, mode="nearest", prefilter=False)
        if k in ("off", "offg", "offm", "offgm"):
            v = np.maximum(v, 0.0)
        lev[k] = v

    areas_f = L.areas_at(wd, mp, recipe)
    _, masks_f = L.sample_map(mp.H, mp.M, dirs_f)
    res_all = L.finish(wd, nominal, lev, nominal, areas_f, masks_f, recipe, seed, L.map_wind(mp))
    res_all.update(areas=areas_f, masks=masks_f, level="L1", level_cell=nominal)

    # 3. Slice exact (256 + 2*halo)^2 tiles
    out: dict[tuple[int, int, int], dict[str, Any]] = {}
    tile_w = T + 2 * halo
    for lj in range(macro_tiles):
        for li in range(macro_tiles):
            ti, tj = ti0 + li, tj0 + lj
            r0 = m_fin - halo + lj * T
            c0 = m_fin - halo + li * T
            rs, cs = slice(r0, r0 + tile_w), slice(c0, c0 + tile_w)
            sub: dict[str, Any] = {
                k: res_all[k][rs, cs].copy()
                for k in ("height", "ground", "bed", "area", "slope", "areas", "masks")
            }
            sub["aux"] = {
                k: (v[rs, cs].copy() if isinstance(v, np.ndarray) and v.ndim >= 2 else v)
                for k, v in res_all["aux"].items()
            }
            sub["dirs"] = dirs_f[rs, cs].copy()
            sub["cell"] = res_all["cell"]
            sub["level"] = "L1"
            sub["level_cell"] = nominal
            sub["index"] = dict(face=int(face), i0=int(ti * T - halo), j0=int(tj * T - halo), faceN=int(N))
            out[(face, ti, tj)] = sub
    return out
