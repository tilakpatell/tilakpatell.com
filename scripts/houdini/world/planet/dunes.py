"""Tatooine's dunes, read anywhere by chart position: Werner's slab model run once per kind on a periodic torus,
published, and read back turned to the local sand-moving wind.

    python dunes.py build   --out DIR [--small-n N] [--draa-n N] [--steps-scale 1.0] [--kinds k1,k2]
    python dunes.py meta    --fields DIR                       (meta.json again from the kinds' own json)
    python dunes.py sheet   --fields DIR --out DIR [--map planet/map/v002 --work planet/work/r4096h]
    python dunes.py publish --fields DIR --root planet/map/dunes
Numbers: scripts/houdini/world/recipes/tatooine/dunes.json. Checks: test_dunes.py.

WHAT
  1. werner(): Werner's (1995) slab model on an N x N periodic torus. A slab picked at random, unless it lies in a
     wind shadow (15 degrees behind a crest), is lifted and blown L cells downwind, hop after hop, until it
     lands (always in a shadow; else with probability ps on sand, pns on bare ground); a cell left too low or
     piled too high avalanches, one slab at a time, to the angle of repose. Several winds blow in seasons, each
     for a time in proportion to its share; a wind may blow at any angle (its hops and shadows follow a ray
     across the lattice). Every index is taken mod N, so the torus is periodic by construction.
  2. Shaping (build_kind): the slab heights in metres; keep_crests() smooths the lattice's steps on flanks and
     slip faces (2 cells) and keeps the crests sharp (a soft maximum with the field smoothed 0.7 cells); a
     floor of loose sand in transit is taken off; for the one-wind kinds stoss_ramp() lays the stoss at
     stossDeg (10): the slab model leaves it near 22 degrees (Momiji et al. 2000), so each crest throws an
     exact cone upwind and the field is raised to it, lee faces untouched; draa are lowered by heightGain
     so their flanks are gentler than repose and the dunes riding on them carry the slip faces.
  3. build: one torus per kind, wind toward +x (or resultant toward +x), metres of sand over the kind's
     lowest ground, stored uint16 with a slope/slip/crest mask:
       barchan_small, transverse_small, linear_small, star_small   dunes, cells of 2 to 2.5 m
       transverse_draa, linear_draa, star_draa                     megadunes (draa), cells of 25 to 30 m
       ripple                                                      wind ripples, 1 cm cells
     and meta.json: per kind its cell, period, winds, supply, steps, seed, slab height, what was measured
     (crest spacing by FFT, heights, lee and stoss slopes, bare share) with a verdict against the recipe's
     expected ranges, and the tables dunes_at() reads (per supply: the cut, the sand kept, bare, slip and
     crest shares), the hex tiling, the blend and the hash.
  4. dunes_at(x, z, cell_m, toward_deg, weights, supply, fields): the dunes at chart points.
  5. kind_weights(rdp_over_dp, supply, erg): each kind's weight from Fryberger's directional variability.
     rdp_dp_from_seasons(): RDP/DP and the drift's bearing from the map's two seasonal winds.
  6. sheet: low-sun pictures of every kind at 100 m, 1 km, 10 km and 400 km, the Dune Sea read back with the
     map's own inputs, and stats.json with a verdict per kind.

UNITS AND FRAMES
  Chart: x east, z north, metres. Bearings (toward_deg) clockwise from north: 90 is toward the east. A torus is
  an (N, N) array [row, col] = [y, x], cell metres a side, period N * cell; +x is the wind's way (bearing 90 in
  the torus frame) and +y lies to its left. Heights are metres; slopes degrees.

READ-BACK (dunes_at), a pure function of chart position, as site-planet repeats it on the GPU (_hex_read is
written as the shader would be, one point at a time):
  - Hex tiling (Mikkelsen 2022, 'Practical real-time hex-tiling'): the chart is covered by a lattice of
    equilateral triangles, edge hexM (per kind). Each lattice vertex takes a random offset into the torus and
    a small turn (lowbias32 hashes of its integer index and the kind's salt). A point is read three times,
    once for each corner of its triangle: its offset from that corner turned so +x lies along toward_deg
    (plus the corner's turn), plus the corner's offset. Turning about a nearby corner, not about the chart's
    origin, keeps the dunes undistorted where the wind's bearing changes, and the offsets hide the period.
  - Blend: the barycentric weights raised to hexGain, then a log-sum-exp of the three heights with sharpness
    hexLean / h99: it leans to the highest, so the hex seams read as dunes crossing, and (being a soft
    maximum) it is never steeper than its parts. Masks take the same softmax weights.
  - Prefilter: box mip levels of each torus (2 x 2 means, periodic), read at level log2(cell_m / cellM),
    cubic B-spline within a level and linear between levels, so a 250 m read shows the mean, not alias, and a
    1 m grid sees smooth normals.
  - Supply (0..1): a small-dune field is cut at the height that leaves a share `supply` of the ground under
    sand (its table), max(h - cut, 0): low supply leaves dune tops on bare interdunes with their slip faces
    whole. At coarse reads (from fineToLevel to coarseLevel, by the crest spacing) the cut fades to the
    table's mean (h times the share kept), so a far view's sand is the mean of the near view's.
  - Draa: the draa kinds' heights are added at their weights; the small dunes ride on them, full on flanks
    and crests, at troughAmplitude and troughSupply in the troughs, and lowered where the draa's slope would
    make their slip faces steeper than limitDeg (k = (tan limit - draa slope) / tan repose).
  - Ripples: the ripple torus read the same way at its 1 cm cell, faded out by cell_m 4 to 8 cm and on slip
    faces.
  - Masks: slip (slope near repose), crest (a sharp convex break), interdune (bare ground between dunes, dark
    coarse sand and gravel); at coarse reads each turns to the expected share of the ground.
  - hold_repose() is a separate, optional relaxation for a grid (window-dependent near its edges): not part
    of dunes_at.
"""
import argparse
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange

sys.path.insert(0, str(Path(__file__).resolve().parent))  # so numba's cache finds this module as `dunes`, run as a script or imported
T0 = time.time()
REPOSE_DEG = 33.0      # the slab model's repose; slip faces come out 30 to 34 degrees once smoothed
SHADOW_DEG = 15.0      # Werner's shadow zone
LIMIT_DEG = 34.0       # the read-back never steeper
CALIBRATED_CELL_M = 4.52   # Grand Erg Oriental GLO-30 calibration: ~420 m crest spacing, ~34 m p5-p95 relief
DRAA_SPACING_M = 2458.0    # Grand Erg Oriental GLO-30 draa wavelength (strike offset ~16 deg)
SMALL = ["barchan_small", "transverse_small", "linear_small", "star_small"]
DRAA = ["transverse_draa", "linear_draa", "star_draa"]
WEIGHT_KEYS = {"barchan": "barchan_small", "transverse": "transverse_small", "linear": "linear_small",
               "star": "star_small", "transverse_draa": "transverse_draa", "linear_draa": "linear_draa",
               "star_draa": "star_draa"}


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def ss(e0, e1, x):
    t = np.clip((np.asarray(x, np.float64) - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------ 1. the slab model
@njit(cache=True)
def _shadowed(h, r, c, offr, offc, thr):
    N = h.shape[0]
    hc = h[r, c]
    for k in range(offr.shape[0]):
        if h[(r + offr[k]) % N, (c + offc[k]) % N] - hc >= thr[k]:
            return True
    return False


@njit(cache=True)
def _slide_down(h, r, c, nbr, nbc, nbt):
    """A slab piled too high at (r, c) rolls to its steepest lower neighbour, and on, until it rests."""
    N = h.shape[0]
    while True:
        best = 0.0
        bk = -1
        for k in range(8):
            ex = h[r, c] - h[(r + nbr[k]) % N, (c + nbc[k]) % N] - nbt[k]
            if ex > best:
                best = ex
                bk = k
        if bk < 0:
            return
        h[r, c] -= 1
        r = (r + nbr[bk]) % N
        c = (c + nbc[bk]) % N
        h[r, c] += 1


@njit(cache=True)
def _slide_up(h, r, c, nbr, nbc, nbt):
    """A hole at (r, c) is filled from its steepest higher neighbour, and that one's, until the slope holds."""
    N = h.shape[0]
    while True:
        best = 0.0
        bk = -1
        for k in range(8):
            ex = h[(r + nbr[k]) % N, (c + nbc[k]) % N] - h[r, c] - nbt[k]
            if ex > best:
                best = ex
                bk = k
        if bk < 0:
            return
        r2 = (r + nbr[bk]) % N
        c2 = (c + nbc[bk]) % N
        h[r2, c2] -= 1
        h[r, c] += 1
        r = r2
        c = c2


@njit(cache=True)
def _blow(h, events, seed, L, beta, floor, dx, dy, spread, ps, pns, offr, offc, thr, nbr, nbc, nbt):
    """`events` slabs picked under one wind (unit (dx, dy) in (col, row)), each blown at a bearing wandering
    up to `spread` radians either side (the wind's gusts and its turn through a day); returns how many moved.
    A slab lifted from a cell h slabs over the torus's lowest (floor) hops L + beta * h cells (the wind speeds up over a dune: Momiji
    et al. 2000), so the stoss is eroded the harder the higher it stands and stays gentle."""
    np.random.seed(seed)
    N = h.shape[0]
    moved = 0
    for e in range(events):
        r = np.random.randint(0, N)
        c = np.random.randint(0, N)
        if h[r, c] <= 0 or _shadowed(h, r, c, offr, offc, thr):
            continue
        h[r, c] -= 1
        _slide_up(h, r, c, nbr, nbc, nbt)
        a = (2.0 * np.random.random() - 1.0) * spread
        ca = math.cos(a)
        sa = math.sin(a)
        Lh = L + beta * max(h[r, c] - floor, 0)
        hx = Lh * (dx * ca - dy * sa)
        hy = Lh * (dx * sa + dy * ca)
        fr = r + 0.5
        fc = c + 0.5
        rr = r
        cc = c
        for hop in range(4 * N):
            fr = (fr + hy) % N
            fc = (fc + hx) % N
            rr = int(fr) % N
            cc = int(fc) % N
            if _shadowed(h, rr, cc, offr, offc, thr):
                break
            if np.random.random() < (ps if h[rr, cc] > 0 else pns):
                break
        h[rr, cc] += 1
        _slide_down(h, rr, cc, nbr, nbc, nbt)
        moved += 1
    return moved


def _rays(toward_deg, kmax, shadow):
    """Upwind ray of a wind toward a bearing (torus frame: +x is 90): integer offsets and shadow thresholds."""
    b = math.radians(toward_deg)
    dx, dy = math.sin(b), math.cos(b)
    k = np.arange(1, kmax + 1)
    offc = np.round(-k * dx).astype(np.int64)
    offr = np.round(-k * dy).astype(np.int64)
    keep = np.ones(len(k), bool)
    keep[1:] = (np.diff(offc) != 0) | (np.diff(offr) != 0)
    offc, offr = offc[keep], offr[keep]
    thr = np.hypot(offc, offr) * shadow
    return dx, dy, offr, offc, thr


def season_plan(winds, steps, season_steps):
    """The order the winds blow in: a cycle of seasons, each wind for season_steps * share * n_winds, repeated.
    Returns [(wind index, steps)] whose steps sum to `steps`."""
    shares = np.array([s for _, s in winds], np.float64)
    shares = shares / shares.sum()
    cycle = [(i, season_steps * shares[i] * len(winds)) for i in range(len(winds))]
    plan, done = [], 0.0
    while done < steps - 1e-9:
        for i, st in cycle:
            st = min(st, steps - done)
            if st > 1e-9:
                plan.append((i, st))
                done += st
    return plan


def werner(N, cell_m, winds, supply_slabs, steps, seed, L=5, beta=0.0, ps=0.6, pns=0.4, repose_slabs=3.0,
           season_steps=0.5, spread_deg=0.0, kmax=None, h0=None, progress=None):
    """Werner's slab model on an N x N periodic torus.

    winds         [(toward_deg, share)], bearings in the torus frame (+x is 90, +y is 0)
    supply_slabs  mean depth of loose sand at the start, in slabs (spread at random)
    steps         slab picks per cell (one step is N * N picks)
    repose_slabs  height difference between neighbours (slabs per cell) that avalanches: tan(33) * cell / slab
    season_steps  steps each wind blows before the next (times its share and the number of winds)
    spread_deg    each slab's hops wander up to this either side of the wind's bearing
    Returns (h, info): h the (N, N) int32 slab heights, info the scales (slab metres, cell, period)."""
    slab_m = cell_m * math.tan(math.radians(REPOSE_DEG)) / repose_slabs
    shadow = repose_slabs * math.tan(math.radians(SHADOW_DEG)) / math.tan(math.radians(REPOSE_DEG))
    rng = np.random.default_rng(seed)
    if h0 is None:
        h = np.floor(supply_slabs + rng.random((N, N))).astype(np.int32)
    else:
        h = h0.astype(np.int32).copy()
    nbr = np.array([1, -1, 0, 0, 1, 1, -1, -1], np.int64)
    nbc = np.array([0, 0, 1, -1, 1, -1, 1, -1], np.int64)
    nbt = repose_slabs * np.hypot(nbr, nbc)
    kmax = kmax or N // 2
    plan = season_plan(winds, steps, season_steps)
    ss_ = np.random.SeedSequence(seed)
    seeds = ss_.generate_state(len(plan) + 1, dtype=np.uint32)
    done = 0.0
    for n, (wi, st) in enumerate(plan):
        relief = int(h.max() - h.min())
        reach = int(min(kmax, math.ceil(relief / max(shadow, 1e-6)) + 2))
        dx, dy, offr, offc, thr = _rays(winds[wi][0], max(reach, 2), shadow)
        _blow(h, int(round(st * N * N)), int(seeds[n] % (2 ** 31 - 1)), float(L), float(beta), int(h.min()), dx, dy,
              math.radians(spread_deg), ps, pns, offr, offc, thr, nbr, nbc, nbt)
        done += st
        if progress and (n % max(1, len(plan) // 20) == 0):
            progress(done / steps, h)
    info = {"cellM": cell_m, "N": N, "periodM": N * cell_m, "slabM": slab_m, "reposeSlabs": repose_slabs,
            "shadowSlabsPerCell": shadow, "L": L, "beta": beta, "ps": ps, "pns": pns, "seasonSteps": season_steps,
            "spreadDeg": spread_deg}
    return h, info


# ------------------------------------------------------------------------------------- 1b. obstacle-aware & bimodal Werner
@njit(cache=True)
def _xorshift64(st):
    st ^= (st << np.uint64(13)) & np.uint64(0xFFFFFFFFFFFFFFFF)
    st ^= st >> np.uint64(7)
    st ^= (st << np.uint64(17)) & np.uint64(0xFFFFFFFFFFFFFFFF)
    return st


@njit(cache=True)
def _avalanche_bedrock(b, s, j, i, dx, tanr, slab, H, W):
    """Downslope sand avalanche over non-erodible bedrock b: total surface b+s relaxes to repose tanr."""
    for _ in range(64):
        hc = b[j, i] + s[j, i]
        if s[j, i] < slab * 0.5:
            return
        best = 0.0
        bj, bi = -1, -1
        for k in range(8):
            if k == 0:
                dj, di, dist = 0, 1, 1.0
            elif k == 1:
                dj, di, dist = 0, -1, 1.0
            elif k == 2:
                dj, di, dist = 1, 0, 1.0
            elif k == 3:
                dj, di, dist = -1, 0, 1.0
            elif k == 4:
                dj, di, dist = 1, 1, 1.4142135623730951
            elif k == 5:
                dj, di, dist = 1, -1, 1.4142135623730951
            elif k == 6:
                dj, di, dist = -1, 1, 1.4142135623730951
            else:
                dj, di, dist = -1, -1, 1.4142135623730951
            jj = (j + dj) % H
            ii = (i + di) % W
            drop = hc - (b[jj, ii] + s[jj, ii]) - tanr * dx * dist
            if drop > best:
                best = drop
                bj, bi = jj, ii
        if bj < 0:
            return
        mv = min(slab, s[j, i])
        s[j, i] -= mv
        s[bj, bi] += mv
        j, i = bj, bi


@njit(cache=True)
def _uphill_bedrock(b, s, j, i, dx, tanr, slab, H, W):
    """Uphill sand collapse into a vacated cell over non-erodible bedrock b."""
    for _ in range(64):
        hc = b[j, i] + s[j, i]
        best = 0.0
        bj, bi = -1, -1
        for k in range(8):
            if k == 0:
                dj, di, dist = 0, 1, 1.0
            elif k == 1:
                dj, di, dist = 0, -1, 1.0
            elif k == 2:
                dj, di, dist = 1, 0, 1.0
            elif k == 3:
                dj, di, dist = -1, 0, 1.0
            elif k == 4:
                dj, di, dist = 1, 1, 1.4142135623730951
            elif k == 5:
                dj, di, dist = 1, -1, 1.4142135623730951
            elif k == 6:
                dj, di, dist = -1, 1, 1.4142135623730951
            else:
                dj, di, dist = -1, -1, 1.4142135623730951
            jj = (j + dj) % H
            ii = (i + di) % W
            if s[jj, ii] < slab * 0.5:
                continue
            drop = (b[jj, ii] + s[jj, ii]) - hc - tanr * dx * dist
            if drop > best:
                best = drop
                bj, bi = jj, ii
        if bj < 0:
            return
        mv = min(slab, s[bj, bi])
        s[bj, bi] -= mv
        s[j, i] += mv
        j, i = bj, bi


@njit(cache=True)
def _shadow_total(b, s, j, i, offr, offc, thr):
    H, W = b.shape
    hc = b[j, i] + s[j, i]
    for k in range(offr.shape[0]):
        jj = (j + offr[k]) % H
        ii = (i + offc[k]) % W
        if (b[jj, ii] + s[jj, ii]) - hc >= thr[k]:
            return True
    return False


@njit(cache=True)
def _werner_obstacles_blow(b, s, dx, slab, L, ps, pns, wdx, wdy, spread, tan_repose, offr, offc, thr, picks, inflow, seed):
    """Single wind phase of obstacle-aware Werner slab transport over non-erodible bedrock b.
    Both b and s cast 15 deg wind shadows and participate in 33 deg sand avalanching, creating lee sand shadows
    (nebkhas) behind obstacles > 5 m and windward echo dunes."""
    H, W = b.shape
    st = np.uint64(seed * 2654435761 + 1)
    moved = 0
    inflow_every = max(1, picks // max(inflow, 1)) if inflow > 0 else picks + 1
    for p in range(picks):
        if inflow > 0 and p % inflow_every == 0:
            st = _xorshift64(st)
            jj = np.int64(st % np.uint64(H))
            st = _xorshift64(st)
            ii = np.int64(st % np.uint64(min(8, W)))
            s[jj, ii] += slab
        st = _xorshift64(st)
        j = np.int64(st % np.uint64(H))
        st = _xorshift64(st)
        i = np.int64(st % np.uint64(W))
        if s[j, i] < slab * 0.5 or _shadow_total(b, s, j, i, offr, offc, thr):
            continue
        mv = min(slab, s[j, i])
        s[j, i] -= mv
        _uphill_bedrock(b, s, j, i, dx, tan_repose, slab, H, W)
        st = _xorshift64(st)
        u_ang = (st % np.uint64(1000000)) / 1e6
        ang = (2.0 * u_ang - 1.0) * spread
        ca = math.cos(ang)
        sa = math.sin(ang)
        hx = L * (wdx * ca - wdy * sa)
        hy = L * (wdx * sa + wdy * ca)
        fr = j + 0.5
        fc = i + 0.5
        jj, ii = j, i
        max_hops = max(4 * max(H, W) // max(int(L), 1), 16)
        for _ in range(max_hops):
            fr = (fr + hy) % H
            fc = (fc + hx) % W
            jj = int(fr) % H
            ii = int(fc) % W
            if _shadow_total(b, s, jj, ii, offr, offc, thr):
                break
            st = _xorshift64(st)
            u = (st % np.uint64(1000000)) / 1e6
            if u < (ps if s[jj, ii] >= slab * 0.5 else pns):
                break
        s[jj, ii] += mv
        _avalanche_bedrock(b, s, jj, ii, dx, tan_repose, slab, H, W)
        moved += 1
    return moved


def werner_with_obstacles(bedrock, sand0, cell_m=CALIBRATED_CELL_M, winds=((90.0, 1.0),), sweeps=200.0,
                          seed=1977, L=5.0, ps=0.6, pns=0.4, repose_deg=REPOSE_DEG, shadow_deg=SHADOW_DEG,
                          season_steps=10.0, spread_deg=12.0, inflow=0, smooth_sigma=0.25):
    """Obstacle-aware Werner slab transport on an (H, W) grid with non-erodible bedrock obstacles.
    Supports arbitrary seasonal / bimodal winds `[(toward_deg, share), ...]`.
    Bedrock participates in both 15 deg wind shadows and 33 deg avalanches, producing authentic lee sand shadows
    (nebkhas) behind obstacles > 5 m and windward echo dunes.
    Returns (sand_m, info)."""
    from scipy import ndimage
    b = np.ascontiguousarray(bedrock, np.float64)
    H, W = b.shape
    tan_r = math.tan(math.radians(repose_deg))
    tan_s = math.tan(math.radians(shadow_deg))
    slab_m = tan_r * cell_m / 2.0
    if np.ndim(sand0) == 0:
        rng = np.random.default_rng(seed)
        s = rng.poisson(max(float(sand0) / max(slab_m, 1e-6), 0.0), size=(H, W)).astype(np.float64) * slab_m
    else:
        s = np.ascontiguousarray(sand0, np.float64).copy()
    plan = season_plan(winds, float(sweeps), float(season_steps))
    ss_seq = np.random.SeedSequence(seed).generate_state(len(plan) + 1, dtype=np.uint32)
    kmax = max(H, W) // 2
    total_moved = 0
    for idx, (wi, st_sw) in enumerate(plan):
        relief = float((b + s).max() - (b + s).min())
        reach = int(min(kmax, max(4, math.ceil(relief / max(tan_s * cell_m, 1e-6)) + 3)))
        wdx, wdy, offr, offc, thr = _rays(winds[wi][0], reach, tan_s * cell_m)
        picks = int(round(st_sw * H * W))
        inflow_n = int(round(inflow * st_sw)) if inflow > 0 else 0
        total_moved += _werner_obstacles_blow(
            b, s, float(cell_m), float(slab_m), float(L), float(ps), float(pns),
            float(wdx), float(wdy), math.radians(spread_deg), float(tan_r),
            offr, offc, thr, picks, inflow_n, int(ss_seq[idx] % (2 ** 31 - 1)),
        )
    if smooth_sigma > 0:
        tot = b + s
        sm = ndimage.gaussian_filter(tot, smooth_sigma, mode="wrap")
        tot2 = np.maximum(sm, ndimage.gaussian_filter(tot, max(0.45, 0.5 * smooth_sigma), mode="wrap") - 0.25 * slab_m)
        s = np.clip(tot2 - b, 0.0, None) * (s > 0.05 * slab_m)
    info = dict(cellM=float(cell_m), slabM=float(slab_m), sweeps=float(sweeps), moved=int(total_moved),
                winds=[list(w) for w in winds], reposeDeg=float(repose_deg), shadowDeg=float(shadow_deg))
    return s, info


def werner_bimodal(N, cell_m=CALIBRATED_CELL_M, angle_a_deg=45.0, angle_b_deg=145.0, share_a=0.55,
                   supply_m=5.0, sweeps=240.0, seed=1977, bedrock=None, season_steps=12.0, spread_deg=10.0):
    """Bimodal-wind Werner run producing elongating linear / seif dunes (Gadal et al. 2019/2020; arXiv 1912.02722).
    With `bedrock` provided, obstacles simultaneously cast lee sand shadows."""
    b = np.zeros((N, N), np.float64) if bedrock is None else np.asarray(bedrock, np.float64)
    winds = [(float(angle_a_deg), float(share_a)), (float(angle_b_deg), float(1.0 - share_a))]
    return werner_with_obstacles(b, supply_m, cell_m=cell_m, winds=winds, sweeps=sweeps, seed=seed,
                                 season_steps=season_steps, spread_deg=spread_deg)


def aeolian_run(bedrock, cell_m=CALIBRATED_CELL_M, winds=((90.0, 0.72), (140.0, 0.28)),
                supply_m=7.5, abr_iters=80, werner_sweeps=220.0, seed=1977, hard_mask=None,
                erod_mult=None, feather_m=120.0, L=5.0, season_steps=80.0, smooth_sigma=0.22):
    """Coupled aeolian terrain stage (Jackson-Hunt/Kroy shear + 15 deg shadows + yardang abrasion + obstacle-aware
    Werner dunes + lee shadows + upwind feathering). Replaces non-physical periodic erg_relief.
    Returns (bedrock_abraded, sand_m, info)."""
    import causes
    from scipy import ndimage
    b = np.asarray(bedrock, np.float64).copy()
    H, W = b.shape
    tan_s = math.tan(math.radians(SHADOW_DEG))
    frac = causes.aniso_fracture(H, W, cell_m, along_m=max(140.0, 12.0 * cell_m), across_m=max(22.0, 3.0 * cell_m), seed=seed + 5)
    frac = np.clip(0.75 + 0.55 * frac, 0.25, 1.8)
    hm = np.zeros((H, W), bool) if hard_mask is None else np.asarray(hard_mask, bool)
    em = np.ones((H, W), np.float64) if erod_mult is None else np.asarray(erod_mult, np.float64)
    abr_total = np.zeros((H, W), np.float64)
    for _ in range(int(abr_iters)):
        tau = 1.0 + causes.aeolian_shear(b, cell_m)
        sh = causes.shadow_mask(b, cell_m, tan_s)
        erod = np.where(hm, 0.01, em * frac)
        hs = ndimage.gaussian_filter1d(b, max(1.0, 6.0 / cell_m), axis=0, mode="wrap")
        E, _ = causes.aeolian_march(b, hs, tau, sh, erod, cell_m, q0=0.6, ls=max(6.0, 2.0 * cell_m),
                                    tau_t=0.6, cab=0.035, gamma=5.0, lat=1.1, defl=0.003, kap=0.08)
        b -= E
        abr_total += E
    rng = np.random.default_rng(seed + 21)
    # spatially varying supply with pink-spectrum (k^-2.4) draa undulation (organic, no periodic torus barcode)
    ky = np.fft.fftfreq(H)[:, None]
    kx = np.fft.rfftfreq(W)[None, :]
    k = np.hypot(kx, ky)
    k[0, 0] = 1.0
    amp = k ** -1.25
    amp[0, 0] = 0.0
    sup_n = np.fft.irfft2(amp * (rng.normal(size=amp.shape) + 1j * rng.normal(size=amp.shape)), s=(H, W))
    sup_n = (sup_n - sup_n.mean()) / (sup_n.std() + 1e-12)
    sup_field = np.maximum(supply_m * np.clip(1.0 + 0.65 * sup_n, 0.12, 2.5), 0.0)
    slab_m = math.tan(math.radians(REPOSE_DEG)) * cell_m / 2.0
    s0 = rng.poisson(sup_field / max(slab_m, 1e-6)).astype(np.float64) * slab_m
    s, winfo = werner_with_obstacles(b, s0, cell_m=cell_m, winds=winds, sweeps=werner_sweeps, seed=seed + 31,
                                     L=float(L), spread_deg=14.0, season_steps=float(season_steps),
                                     smooth_sigma=float(smooth_sigma))
    # Reinforce lee sand shadows (nebkhas) behind any rock obstacle > 5 m tall
    obs_h = b - ndimage.percentile_filter(b, 15, size=max(5, int(round(60.0 / cell_m))), mode="nearest")
    sh_obs = causes.shadow_mask(b, cell_m, tan_s)
    lee_boost = np.where((obs_h < 2.0) & (sh_obs > 0.05), 0.55 * sh_obs * slab_m * 3.0, 0.0)
    s = np.maximum(s, lee_boost)
    if feather_m > 0:
        fw = max(2, int(round(feather_m / cell_m)))
        fe = np.clip(np.arange(W, dtype=np.float64) / fw, 0.0, 1.0)
        fe = fe * fe * (3.0 - 2.0 * fe)
        s = s * fe[None, :]
    winfo["abrMeanM"] = float(abr_total.mean())
    winfo["abrMaxM"] = float(abr_total.max())
    return b, s, winfo


def gao_phase_weights(supply, rdp_over_dp, erg=0.0):
    """Gao et al. (2015) sand-supply x wind-directional-variability (RDP/DP) dune phase diagram.
    Smoothly partitions sand cover into barchan (low supply, high RDP/DP), crescentic/barchanoid
    (intermediate supply), transverse (high supply, high RDP/DP), linear/seif (bimodal / mid RDP/DP),
    and star (low RDP/DP / multidirectional) regimes, plus draa weights scaled by `erg`."""
    r = np.clip(np.asarray(rdp_over_dp, np.float64), 0.0, 1.0)
    s = np.clip(np.asarray(supply, np.float64), 0.0, 1.0)
    e = np.clip(np.asarray(erg, np.float64), 0.0, 1.0)
    uni = ss(0.55, 0.85, r)
    star = 1.0 - ss(0.15, 0.42, r)
    lin = np.clip(1.0 - uni - star, 0.0, 1.0)
    w_barchan = uni * (1.0 - ss(0.18, 0.45, s))
    w_cresc = uni * ss(0.18, 0.45, s) * (1.0 - ss(0.55, 0.82, s))
    w_trans = uni * ss(0.55, 0.82, s)
    tot = np.maximum(w_barchan + w_cresc + w_trans + lin + star, 1e-12)
    return {
        "barchan_small": w_barchan / tot,
        "crescentic_small": w_cresc / tot,
        "transverse_small": w_trans / tot,
        "linear_small": lin / tot,
        "star_small": star / tot,
        "transverse_draa": e * uni,
        "linear_draa": e * lin,
        "star_draa": e * star,
    }


def draa_population_2d(x, z, toward_deg, supply, rdp_over_dp=0.65, seed=1977):
    """Second, slower megadune (draa) bedform population calibrated to Grand Erg Oriental GLO-30:
    ~2.46 km draa wavelength, ~16 deg strike offset, domain-warped multi-band superposition so radial
    power spectral peak stays <= 2.0x background (zero periodic barcode stripes)."""
    x = np.asarray(x, np.float64)
    z = np.asarray(z, np.float64)
    sup = ss(0.10, 0.85, np.asarray(supply, np.float64))
    a = np.radians(np.asarray(toward_deg, np.float64) + 16.0)
    u = x * np.sin(a) + z * np.cos(a)
    v = -x * np.cos(a) + z * np.sin(a)
    # Multi-scale organic domain warp breaks periodic FFT spikes
    rng_s = float(seed % 997)
    w1 = 780.0 * np.sin(u / 4100.0 + 0.7 * np.cos(v / 3700.0 + rng_s))
    w2 = 520.0 * np.cos(v / 3200.0 - 0.6 * np.sin(u / 2900.0 - rng_s))
    w3 = 290.0 * np.sin((u + v) / 1850.0 + 1.1 * np.cos((u - v) / 1600.0))
    # Superpose 3 incommensurate oblique draa wavelets around DRAA_SPACING_M (2458 m) with phase jitter
    ph1 = (v + w1 + 0.4 * w3) / DRAA_SPACING_M
    ph2 = (0.86 * v + 0.51 * u + w2 - 0.35 * w3) / (DRAA_SPACING_M * 0.83)
    ph3 = (0.88 * u - 0.47 * v + 0.7 * w1 + 0.5 * w2) / (DRAA_SPACING_M * 1.19)
    f1 = 1.0 - np.abs(2.0 * (ph1 - np.floor(ph1)) - 1.0)
    f2 = 1.0 - np.abs(2.0 * (ph2 - np.floor(ph2)) - 1.0)
    f3 = 1.0 - np.abs(2.0 * (ph3 - np.floor(ph3)) - 1.0)
    # Asymmetric slip-face sharpening on primary wave
    q1 = ph1 - np.floor(ph1)
    asym = np.where(q1 < 0.74, (q1 / 0.74) ** 0.85, ((1.0 - q1) / 0.26) ** 1.1)
    r = np.clip(np.asarray(rdp_over_dp, np.float64), 0.0, 1.0)
    shape = (0.50 * asym + 0.30 * (f2 ** 1.35) + 0.20 * (1.0 - r) * (f3 ** 1.4))
    env = 0.65 + 0.35 * np.sin(u / 9300.0 + 0.4 * np.cos(v / 8100.0))
    return sup * (18.0 + 36.0 * sup) * shape * env


# ------------------------------------------------------------------------------------- 2. shaping and measures
@njit(parallel=True, cache=True)
def _stoss_ramp(h, t, oc, orr, od):
    """h raised to the ramp each crest throws upwind at a rise of t a cell: R(p) = max over q = p + o (o in
    oc, orr: offsets downwind within 75 degrees of the wind, +x, sorted by length od) of h(q) - t |o|, an
    exact cone, so a barchan's back is round, not faceted. The slab model leaves stoss slopes near 22 degrees
    (Momiji et al. 2000); the ramp lays them at the stoss angle and leaves the lee faces as they are."""
    N = h.shape[0]
    R = h.copy()
    hmax = h.max()
    for r in prange(N):
        for c in range(N):
            h0 = h[r, c]
            best = h0
            for k in range(od.shape[0]):
                d = t * od[k]
                if hmax - d <= best:
                    break
                v = h[(r + orr[k]) % N, (c + oc[k]) % N] - d
                if v > best:
                    best = v
            R[r, c] = best
    return R


def stoss_ramp(h, cell, stoss_deg, blur_cells=2.5, half_angle_deg=75.0, lateral=1.0):
    """_stoss_ramp with its offsets, then the sand it adds smoothed (the envelope of cones from a ragged crest
    leaves creases along the wind) while what was there stays as it was. lateral > 1 makes the cone an
    elliptic one, steeper across the wind by that factor: a barchan's back long and its flanks steeper."""
    from scipy import ndimage
    t = math.tan(math.radians(stoss_deg)) * cell
    rmax = int(math.ceil((h.max() - h.min()) / max(t, 1e-9))) + 1
    rmax = min(rmax, h.shape[0] // 2 - 1)
    dy, dx = np.mgrid[-rmax:rmax + 1, 1:rmax + 1]
    dist = np.hypot(dx, lateral * dy)
    keep = (dist <= rmax) & (np.abs(dy) <= np.tan(np.radians(half_angle_deg)) * dx)
    order = np.argsort(dist[keep], kind="stable")
    oc = dx[keep][order].astype(np.int64)
    orr = dy[keep][order].astype(np.int64)
    od = dist[keep][order].astype(np.float64)
    R = _stoss_ramp(h, t, oc, orr, od)
    add = ndimage.gaussian_filter(R - h, blur_cells, mode="wrap")
    return h + add


def keep_crests(h, slab, sigma, flank_sigma):
    """Smooth what the slab lattice makes blocky and keep the crests sharp: the soft maximum of the field
    smoothed flank_sigma cells (flanks, slip faces and troughs) and smoothed sigma cells less 0.6 slab (it
    stands higher only at a convex break, a crest, where the wide smoothing would round it)."""
    from scipy import ndimage
    a = ndimage.gaussian_filter(h, flank_sigma, mode="wrap")
    if flank_sigma <= sigma:
        return a
    b = ndimage.gaussian_filter(h, sigma, mode="wrap") - 0.6 * slab
    tau = 0.15 * slab
    m = np.maximum(a, b)
    return m + tau * np.log(np.exp((a - m) / tau) + np.exp((b - m) / tau))


def grad(h, cell):
    """Periodic central differences: (d/dx along columns, d/dy along rows)."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * cell)
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * cell)
    return gx, gy


def spectrum(h, cell):
    """Crest spacing (m) at the peak of the radial power spectrum, the power's anisotropy (0 none, 1 one way)
    and the angle between the crest lines and the torus's wind (+x), degrees 0..90."""
    N = h.shape[0]
    F = np.abs(np.fft.fft2(h - h.mean())) ** 2
    kx, ky = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N))
    k = np.hypot(kx, ky)
    kb = np.round(k * N).astype(np.int64)
    P = np.bincount(kb.ravel(), F.ravel(), minlength=N)[: N // 2]
    P[:2] = 0
    Ps = np.convolve(P, np.ones(3) / 3, mode="same")
    kp = int(np.argmax(Ps[: N // 2]))
    band = (kb >= max(2, kp // 2)) & (kb <= 2 * kp)
    phi = np.arctan2(ky, kx)
    A = np.sum(F[band] * np.exp(2j * phi[band])) / max(np.sum(F[band]), 1e-12)
    wave = math.degrees(np.angle(A) / 2)                      # the wave vector's angle from +x
    crest_to_wind = abs(((wave + 90) + 90) % 180 - 90)         # crests run across the wave vector
    return N / max(kp, 1) * cell, float(abs(A)), float(crest_to_wind)


def masks_of(h, cell, M):
    """(slope_hold degrees, slip 0..1, crest 0..1) of a torus. slope_hold is the 3 x 3 max of the slope smoothed
    1.5 cells: the slope a dune riding on this one must allow for. crest is a sharp convex break: the cell
    standing over its eight neighbours' mean by crestFrom..crestTo of a cell's width."""
    from scipy import ndimage
    gx, gy = grad(h, cell)
    tan = np.hypot(gx, gy)
    slope = np.degrees(np.arctan(tan))
    hold = ndimage.gaussian_filter(ndimage.maximum_filter(tan, 3, mode="wrap"), 1.5, mode="wrap")
    slip = ss(M["slipFromDeg"], M["slipToDeg"], slope)
    mean8 = sum(np.roll(np.roll(h, dr, 0), dc, 1) for dr in (-1, 0, 1) for dc in (-1, 0, 1) if dr or dc) / 8.0
    crest = ss(M["crestFrom"], M["crestTo"], (h - mean8) / cell)
    return np.degrees(np.arctan(hold)), slip, crest, slope


def measure(h, cell, K, slope, band):
    """What a torus measures: crest spacing, heights, slopes of lee and stoss, bare share."""
    gx, gy = grad(h, cell)
    g = np.hypot(gx, gy) + 1e-12
    sand = h > band
    spacing, aniso, c2w = spectrum(h, cell)
    out = {"spacingM": round(spacing, 1), "anisotropy": round(aniso, 3), "crestToWindDeg": round(c2w, 1),
           "heightP50M": round(float(np.percentile(h[sand], 50)) if sand.any() else 0.0, 2),
           "heightP99M": round(float(np.percentile(h, 99)), 2), "heightMaxM": round(float(h.max()), 2),
           "bareShare": round(float(1 - sand.mean()), 3),
           "slopeP99Deg": round(float(np.percentile(slope[sand], 99)), 1) if sand.any() else 0.0,
           "slipShare": round(float((slope[sand] > 28).mean()), 3) if sand.any() else 0.0}
    lee = sand & (-gx / g > 0.5) & (slope > 8)
    stoss = sand & (gx / g > 0.5) & (slope > 2)
    if lee.any():
        out["leeP99Deg"] = round(float(np.percentile(slope[lee], 99)), 1)
        out["leeP90Deg"] = round(float(np.percentile(slope[lee], 90)), 1)
    if stoss.any():
        out["stossP50Deg"] = round(float(np.percentile(slope[stoss], 50)), 1)
    return out


def verdict(meas, expect):
    """Each expected range against what was measured: {name: [lo, hi, value, ok]}, and all of them ok."""
    rows, ok = {}, True
    for k, (lo, hi) in expect.items():
        v = meas.get(k)
        good = v is not None and lo <= v <= hi
        rows[k] = [lo, hi, v, bool(good)]
        ok &= bool(good)
    return rows, ok


def tables(h, slip, crest, band, Q=65):
    """Per supply s (0..1, Q steps): the cut leaving a share s of the ground under sand, the share of the sand
    the cut keeps, the bare share, and the shares of slip and crest left standing (dunes_at's coarse reads)."""
    S = np.linspace(0, 1, Q)
    flat = np.sort(h.ravel())
    cover0 = float((h > band).mean())
    mean0 = float(h.mean())
    out = {"supply": S.round(5).tolist(), "cut": [], "kept": [], "bare": [], "slipKept": [], "crestKept": []}
    ssum, csum = float(slip.sum()) + 1e-12, float(crest.sum()) + 1e-12
    for s in S:
        cut = 0.0 if s >= cover0 else float(flat[min(len(flat) - 1, int(round((1 - s) * (len(flat) - 1))))])
        r = h - cut
        keep = r > band
        out["cut"].append(round(cut, 4))
        out["kept"].append(round(float(np.maximum(r, 0).mean()) / max(mean0, 1e-12), 5))
        out["bare"].append(round(float(1 - keep.mean()), 5))
        out["slipKept"].append(round(float((slip * keep).sum()) / ssum, 5))
        out["crestKept"].append(round(float((crest * keep).sum()) / csum, 5))
    return out


def ripple_torus(R):
    """A periodic patch of wind ripples: `cycles` crests across +x, wandering by a periodic noise, stoss over
    (1 - leeShare) of each wavelength and lee over the rest, 0..heightM."""
    N = R["N"]
    rng = np.random.default_rng(R["seed"])
    F = np.zeros((N, N), np.complex128)
    for (a, b) in [(i, j) for i in range(-3, 4) for j in range(-3, 4) if (i, j) != (0, 0)]:
        F[a % N, b % N] = rng.normal() + 1j * rng.normal()
    w = np.real(np.fft.ifft2(F))
    w = w / (np.abs(w).max() + 1e-12) * R["wobbleCycles"]
    yy, xx = np.mgrid[0:N, 0:N]
    ph = (R["cycles"] * (xx + 0.5) / N + w) % 1.0
    a = 1.0 - R["leeShare"]
    prof = np.where(ph < a, ph / a, (1.0 - ph) / (1.0 - a))
    prof = prof * prof * (3 - 2 * prof)
    return (prof * R["heightM"]).astype(np.float32)


# ------------------------------------------------------------------------------------- 3. build
HERE = Path(__file__).resolve().parent
RECIPE = HERE.parent / "recipes" / "tatooine" / "dunes.json"


def load_recipe(path=None):
    return json.loads(Path(path or RECIPE).read_text(encoding="utf-8"))


def build_kind(name, K, model, M, out, N=None, steps_scale=1.0, reuse=False):
    """One kind's torus: run, smooth, lay the stoss, encode; masks and tables from the encoded heights."""
    from scipy import ndimage
    global REPOSE_DEG, SHADOW_DEG
    REPOSE_DEG, SHADOW_DEG = K.get("reposeDeg", model["reposeDeg"]), model["shadowDeg"]
    N = N or K["N"]
    steps = K["steps"] * steps_scale
    t0 = time.time()

    def prog(f, h):
        log(f"{name}: {f * 100:3.0f}%  relief {int(h.max() - h.min())} slabs, bare {(h <= 0).mean():.2f}")

    raw = out / f"{name}_slabs.npz"
    run = dict(N=N, cell=K["cellM"], winds=K["winds"], supply=K["supplySlabs"], steps=steps, seed=K["seed"], L=K["L"],
               ps=K["ps"], pns=K["pns"], repose=K["reposeSlabs"], season=K["seasonSteps"], spread=K["spreadDeg"],
               reposeDeg=REPOSE_DEG, shadowDeg=SHADOW_DEG)
    if reuse and raw.exists() and json.loads(str(np.load(raw)["run"])) == run:
        z = np.load(raw)
        hs, info = z["h"], json.loads(str(z["info"]))
        log(f"{name}: the slab run reused from {raw.name}")
    else:
        hs, info = werner(N, K["cellM"], [tuple(w) for w in K["winds"]], K["supplySlabs"], steps, K["seed"],
                          L=K["L"], ps=K["ps"], pns=K["pns"], repose_slabs=K["reposeSlabs"],
                          season_steps=K["seasonSteps"], spread_deg=K["spreadDeg"], progress=prog)
        np.savez_compressed(raw, h=hs, info=json.dumps(info), run=json.dumps(run))
    cell = K["cellM"]
    h = keep_crests(hs.astype(np.float64) * info["slabM"], info["slabM"], K["smoothCells"], K.get("flankCells", K["smoothCells"]))
    h = np.maximum(h - h.min() - K.get("floorM", 0.0), 0.0)
    if K.get("stossDeg"):
        h = stoss_ramp(h, cell, K["stossDeg"], half_angle_deg=K.get("stossHalfAngleDeg", 75.0),
                       lateral=K.get("stossLateral", 1.0))
    h = (h - h.min()) * K["heightGain"]
    step = K["heightStepM"]
    q = np.clip(np.round(h / step), 0, 65535).astype(np.uint16)
    h = q.astype(np.float64) * step
    hold, slip, crest, slope = masks_of(h, cell, M)
    mq = np.stack([np.clip(np.round(hold / 0.25), 0, 255), np.clip(np.round(slip * 255), 0, 255),
                   np.clip(np.round(crest * 255), 0, 255)], -1).astype(np.uint8)
    slip, crest = mq[..., 1] / 255.0, mq[..., 2] / 255.0
    meas = measure(h, cell, K, slope, K["bandM"])
    rows, ok = verdict(meas, K.get("expect", {}))
    np.save(out / f"{name}.npy", q)
    np.save(out / f"{name}_masks.npy", mq)
    spacing = meas["spacingM"]
    kmeta = {"kind": name, "N": N, "cellM": cell, "reposeDeg": REPOSE_DEG, "periodM": N * cell, "slabM": info["slabM"],
             "heightStepM": step, "heightGain": K["heightGain"], "bandM": K["bandM"],
             "winds": K["winds"], "spreadDeg": K["spreadDeg"], "supplySlabs": K["supplySlabs"], "steps": steps,
             "seed": K["seed"], "L": K["L"], "ps": K["ps"], "pns": K["pns"], "reposeSlabs": K["reposeSlabs"],
             "seasonSteps": K["seasonSteps"], "smoothCells": K["smoothCells"], "flankCells": K.get("flankCells", K["smoothCells"]), "floorM": K.get("floorM", 0.0), "stossDeg": K.get("stossDeg"),
             "stossHalfAngleDeg": K.get("stossHalfAngleDeg", 75.0), "stossLateral": K.get("stossLateral", 1.0),
             "hexM": K["hexM"], "jitterDeg": K["jitterDeg"], "salt": K["salt"],
             "h99M": float(np.percentile(h, 99)), "meanM": float(h.mean()),
             "levels": int(math.log2(N)) + 1,
             "fineToLevel": round(max(0.0, math.log2(spacing / cell) - 3.0), 3),
             "coarseLevel": round(max(1.0, math.log2(spacing / cell)), 3),
             "measured": meas, "verdict": {"ok": ok, "rows": rows},
             "tables": tables(h, slip, crest, K["bandM"]),
             "seconds": round(time.time() - t0, 1)}
    (out / f"{name}.json").write_text(json.dumps(kmeta, indent=1), encoding="utf-8")
    log(f"{name}: done in {kmeta['seconds']} s; {json.dumps(meas)}; verdict {'ok' if ok else 'FAILS'}")
    return kmeta


def build_ripple(R, out):
    r = ripple_torus(R)
    q = np.round(r / 1e-5).astype(np.uint16)
    np.save(out / "ripple.npy", q)
    z = np.zeros(r.shape + (3,), np.uint8)
    np.save(out / "ripple_masks.npy", z)
    rm = {"kind": "ripple", "N": R["N"], "cellM": R["cellM"], "periodM": R["N"] * R["cellM"], "heightStepM": 1e-5,
          "hexM": R["hexM"], "jitterDeg": R["jitterDeg"], "salt": R["salt"], "levels": int(math.log2(R["N"])) + 1,
          "h99M": float(np.percentile(q * 1e-5, 99)), "meanM": float((q * 1e-5).mean()),
          "wavelengthM": R["N"] * R["cellM"] / R["cycles"], "heightM": R["heightM"]}
    (out / "ripple.json").write_text(json.dumps(rm, indent=1), encoding="utf-8")
    return rm


def write_meta(out, recipe):
    """meta.json from every kind's own json in the folder: all dunes_at needs."""
    kinds = {}
    for k in SMALL + DRAA + ["ripple"]:
        p = out / f"{k}.json"
        if p.exists():
            kinds[k] = json.loads(p.read_text(encoding="utf-8"))
            src = recipe["ripple"] if k == "ripple" else recipe["kinds"].get(k, {})
            for key in ("hexM", "jitterDeg", "salt"):  # read-back numbers: the recipe's, whenever meta is written
                if key in src:
                    kinds[k][key] = src[key]
    meta = {
        "what": "Tatooine's dune fields: Werner's slab model once per kind on a periodic torus, read anywhere by dunes_at() (scripts/houdini/world/planet/dunes.py)",
        "by": "tat-planet",
        "written": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "recipe": "scripts/houdini/world/recipes/tatooine/dunes.json",
        "files": {
            "<kind>.npy": "uint16 (N, N) [row = torus y (left of the wind), col = torus x (downwind)]: metres = v * heightStepM",
            "<kind>_masks.npy": "uint8 (N, N, 3): slope_hold degrees = v * 0.25 (3 x 3 max of the slope, smoothed 1.5 cells); slip = v / 255; crest = v / 255",
        },
        "frames": "chart x east, z north, metres; bearings clockwise from north (toward 90 = east). In a torus +x (columns) is the way the sand goes (toward_deg) and +y (rows) lies to its left",
        "chart": "dunes_at is a pure function of planar chart position. The planet's chart is the land's region chart (scripts/houdini/world/planet/backdrop.py Chart, the site's sphere.js): azimuthal equidistant about the region's centre (planet.json region.centreLatDeg 33.6, centreLonDeg 8.0), x metres of arc east, z north. Any caller passes the same (x, z) for the same ground",
        "units": {"x, z": "metres (chart)", "cell_m": "metres: the read's footprint (grid cell or pixel); sets the mip level", "toward_deg": "degrees clockwise from north, the way the sand goes (drift bearing, not where the wind comes from)", "weights": "0..1 per kind (small kinds sum to 1, draa kinds sum to erg)", "supply": "0..1, share of the ground under sand (the map's sand cover)", "h, draa, small, ripple": "metres over the bare ground", "slip, crest, interdune": "0..1"},
        "wrap": "every torus index is taken mod N (and mod N >> l in level l): a torus is periodic, period N * cellM metres; torus metres (U, V) may be any real number",
        "read": {
            "mips": "level 0 the torus; level l+1 the 2 x 2 means of level l, periodic (N a power of two). Upload them explicitly: a GPU's own mips may not be box means",
            "level": "lev = clamp(log2(cell_m / cellM), 0, levels - 1); linear between floor(lev) and floor(lev) + 1; in a level the cubic B-spline of the 4 x 4 texels round the point (uniform B-spline weights of the fraction), with wrap, texel centres at (i + 0.5) * cellM * 2^l",
            "channels": "[h metres, tan(slope_hold), slip, crest, bare]: bare = 1 where h <= bandM at level 0 (made at load from the heights, then mipped like the rest)",
            "hex": "lattice of equilateral triangles of edge hexM: skewed coords sx = X/hexM - Z/(hexM sqrt3), sz = 2 Z/(hexM sqrt3); base (floor sx, floor sz), f = fraction; lower triangle if fx + fz < 1 (vertices (0,0),(1,0),(0,1), weights 1-fx-fz, fx, fz) else upper ((1,1),(0,1),(1,0); fx+fz-1, 1-fx, 1-fz); vertex (i, j) at chart ((i + j/2) hexM, j sqrt3/2 hexM)",
            "hash": "lowbias32: x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; x ^= x >> 16 (uint32). Vertex seed = H(uint(i) ^ H(uint(j) ^ H(salt))); offsets ou = H(seed ^ 0x68bc21eb) / 2^32, ov = H(seed ^ 0x02e5be93) / 2^32; jitter = (H(seed ^ 0x1b873593) / 2^32 - 0.5) * 2 * jitterDeg",
            "corner": "a = radians(toward_deg + jitter); d = (x - vx, z - vz); u = d.x sin a + d.z cos a (downwind), v = -d.x cos a + d.z sin a (left); torus metres (u + ou * periodM, v + ov * periodM)",
            "blend": "beta_k = b_k^hexGain / sum; m = max h_k; lam = hexLean / h99M; E_k = beta_k exp(lam (h_k - m)); h = m + ln(sum E) / lam; other channels sum (E_k / sum E) * c_k",
            "signature": "dunes_at(x, z, cell_m, toward_deg, weights, supply, fields) -> {h, draa, small, ripple, slip, crest, interdune}; weights from kind_weights(rdp_over_dp, supply, erg), erg = ss(ergFromM, ergToM, sand metres), toward_deg and rdp_over_dp from rdp_dp_from_seasons(wind1, wind2, thresholdMS, spread 25)",
            "combine": [
                "t_k = ss(fineToLevel, coarseLevel, lev_k) for each kind (0 near, 1 far)",
                "draa d: s = read(d); hd += w_d s.h; sd += w_d s.slopeTan; wd += w_d; rel += w_d ss(0, rideFromShare h99M_d, s.h); bd += w_d s.bare; then rel /= wd, bd /= wd (rel = 1, bd = 0 where wd = 0)",
                "amp = 1 + clamp(wd) (troughAmplitude + (1 - troughAmplitude) rel - 1); supplyEff = supply (1 + clamp(wd) (troughSupply + (1 - troughSupply) rel - 1)); k = clamp((tan limitDeg - sd) / tan reposeDeg, 0, 1)",
                "small k: s = read(k); cut = table(cut, supplyEff); fine = max(s.h - cut, 0); coarse = s.h table(kept, supplyEff); hs += w (fine + (coarse - fine) t); bareF = 1 - ss(0, bandM, s.h - cut); bare += w (bareF (1 - t) + table(bare) t); slip += w s.slip ((1 - bareF)(1 - t) + table(slipKept) t); crest likewise with crestKept; ws += w; bare /= ws",
                "small = hs amp k; interdune = bare (1 - clamp(wd) (1 - bd))",
                "ripple (only where cell_m < 0.08): (read(ripple).h - meanM) (1 - ss(0.04, 0.08, cell_m)) (1 - slip) (0.4 + 0.6 (1 - interdune))",
                "h = hd + small + ripple; table(name, s) is linear interpolation in kinds[k].tables[name] over tables.supply; ss is smoothstep",
            ],
        },
        "model": recipe["model"],
        "readback": recipe["readback"],
        "weights": recipe["weights"],
        "small": SMALL, "draa": DRAA,
        "kinds": kinds,
    }
    tmp = out / "meta.json.tmp"
    tmp.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    os.replace(tmp, out / "meta.json")
    return meta


def cmd_build(a):
    recipe = load_recipe(a.recipe)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    names = a.kinds.split(",") if a.kinds else SMALL + DRAA
    for name in names:
        if name == "ripple":
            build_ripple(recipe["ripple"], out)
            continue
        K = recipe["kinds"][name]
        N = a.small_n if name in SMALL else a.draa_n
        build_kind(name, K, recipe["model"], recipe["readback"]["masks"], out, N=N, steps_scale=a.steps_scale,
                   reuse=a.reuse)
    if not (out / "ripple.json").exists():
        build_ripple(recipe["ripple"], out)
    write_meta(out, recipe)
    log("meta written")


# ------------------------------------------------------------------------------------- 4. read-back
@njit(cache=True)
def _mul32(x, c):
    lo = x * (c & 0xFFFF)
    hi = ((x * (c >> 16)) & 0xFFFF) << 16
    return (lo + hi) & 0xFFFFFFFF


@njit(cache=True)
def _h32(x):
    """lowbias32 (C. Wellons): a uint32 hash, as GLSL does it on uint."""
    x = x & 0xFFFFFFFF
    x ^= x >> 16
    x = _mul32(x, 0x7FEB352D)
    x ^= x >> 15
    x = _mul32(x, 0x846CA68B)
    x ^= x >> 16
    return x


@njit(cache=True)
def _bsw(a):
    """The uniform cubic B-spline's four weights at fraction a."""
    w = np.empty(4)
    a2 = a * a
    a3 = a2 * a
    w[0] = (1 - a) ** 3 / 6.0
    w[1] = (3 * a3 - 6 * a2 + 4) / 6.0
    w[2] = (-3 * a3 + 3 * a2 + 3 * a + 1) / 6.0
    w[3] = a3 / 6.0
    return w


@njit(cache=True)
def _bspline(buf, off, n, U, V, s, ch, out):
    """Channel values of one mip level (n x n texels of s metres from buf[off]) at torus metres (U, V), wrapped,
    by the cubic B-spline through the 4 x 4 texels round the point (texel centres at (i + 0.5) s): smooth
    normals where a grid is finer than the torus (a GPU does it in four bilinear fetches)."""
    fu = U / s - 0.5
    fv = V / s - 0.5
    i0 = math.floor(fu)
    j0 = math.floor(fv)
    au = fu - i0
    av = fv - j0
    wu = _bsw(au)
    wv = _bsw(av)
    for c in range(ch):
        out[c] = 0.0
    for jj in range(4):
        j = (int(j0) - 1 + jj) % n
        for ii in range(4):
            i = (int(i0) - 1 + ii) % n
            w = wu[ii] * wv[jj]
            for c in range(ch):
                out[c] += w * buf[off + j * n + i, c]


@njit(parallel=True, cache=True)
def _hex_read(x, z, cellm, toward, buf, offs, sizes, nlev, cell, hexm, jitter, salt, lam, gain, out):
    """A torus read anywhere on the chart, as dunes_at's GPU twin does it: three reads, one about each corner of
    the point's hex-lattice triangle (turned to toward about that corner, offset by the corner's hash),
    cubic B-spline in a level and linear between the box mips at cell_m, blended by log-sum-exp of the gain-sharpened barycentrics.
    out (n, C): h, tan(slope_hold), slip, crest, bare (C = buf's channels)."""
    n = x.shape[0]
    C = buf.shape[1]
    period = cell * sizes[0]
    s3 = math.sqrt(3.0)
    hs = _h32(salt)
    for p in prange(n):
        lev = math.log2(max(cellm[p], 1e-12) / cell)
        if lev < 0.0:
            lev = 0.0
        if lev > nlev - 1:
            lev = nlev - 1.0
        l0 = int(math.floor(lev))
        tl = lev - l0
        if l0 >= nlev - 1:
            l0 = nlev - 1
            tl = 0.0
        sx = x[p] / hexm - z[p] / (hexm * s3)
        sz = 2.0 * z[p] / (hexm * s3)
        bi = math.floor(sx)
        bj = math.floor(sz)
        fx = sx - bi
        fz = sz - bj
        vi = np.empty(3, np.int64)
        vj = np.empty(3, np.int64)
        b = np.empty(3)
        bi = int(bi)
        bj = int(bj)
        if fx + fz < 1.0:
            vi[0], vj[0], b[0] = bi, bj, 1.0 - fx - fz
            vi[1], vj[1], b[1] = bi + 1, bj, fx
            vi[2], vj[2], b[2] = bi, bj + 1, fz
        else:
            vi[0], vj[0], b[0] = bi + 1, bj + 1, fx + fz - 1.0
            vi[1], vj[1], b[1] = bi, bj + 1, 1.0 - fx
            vi[2], vj[2], b[2] = bi + 1, bj, 1.0 - fz
        th = math.radians(toward[p])
        smp = np.zeros((3, C))
        tmp = np.zeros(C)
        wsum = 0.0
        for k in range(3):
            seed = _h32((vi[k] & 0xFFFFFFFF) ^ _h32((vj[k] & 0xFFFFFFFF) ^ hs))
            ou = _h32(seed ^ 0x68BC21EB) / 4294967296.0
            ov = _h32(seed ^ 0x02E5BE93) / 4294967296.0
            jt = (_h32(seed ^ 0x1B873593) / 4294967296.0 - 0.5) * 2.0 * jitter
            vx = (vi[k] + 0.5 * vj[k]) * hexm
            vz = vj[k] * s3 * 0.5 * hexm
            a = th + jt
            sa = math.sin(a)
            ca = math.cos(a)
            dx = x[p] - vx
            dz = z[p] - vz
            U = dx * sa + dz * ca + ou * period
            V = -dx * ca + dz * sa + ov * period
            _bspline(buf, offs[l0], sizes[l0], U, V, cell * 2.0 ** l0, C, tmp)
            for c in range(C):
                smp[k, c] = tmp[c]
            if tl > 0.0:
                _bspline(buf, offs[l0 + 1], sizes[l0 + 1], U, V, cell * 2.0 ** (l0 + 1), C, tmp)
                for c in range(C):
                    smp[k, c] = smp[k, c] * (1.0 - tl) + tmp[c] * tl
            b[k] = max(b[k], 0.0) ** gain
            wsum += b[k]
        m = max(smp[0, 0], max(smp[1, 0], smp[2, 0]))
        E = np.empty(3)
        es = 0.0
        for k in range(3):
            E[k] = b[k] / wsum * math.exp(lam * (smp[k, 0] - m))
            es += E[k]
        out[p, 0] = m + math.log(es) / lam
        for c in range(1, C):
            acc = 0.0
            for k in range(3):
                acc += E[k] / es * smp[k, c]
            out[p, c] = acc


class Fields:
    """The published tori with their mips, packed for _hex_read, and meta.json."""

    def __init__(self, folder):
        self.dir = Path(folder)
        self.meta = json.loads((self.dir / "meta.json").read_text(encoding="utf-8"))
        self.kinds = {}
        for name, km in self.meta["kinds"].items():
            q = np.load(self.dir / f"{name}.npy")
            mq = np.load(self.dir / f"{name}_masks.npy")
            h = q.astype(np.float64) * km["heightStepM"]
            bare = (h <= km.get("bandM", 0.0)).astype(np.float64)
            lev0 = np.stack([h, np.tan(np.radians(mq[..., 0] * 0.25)), mq[..., 1] / 255.0, mq[..., 2] / 255.0, bare], -1)
            levels = [lev0]
            while levels[-1].shape[0] > 1:
                a = levels[-1]
                levels.append(0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]))
            sizes = np.array([l.shape[0] for l in levels], np.int64)
            offs = np.concatenate([[0], np.cumsum(sizes ** 2)[:-1]]).astype(np.int64)
            buf = np.concatenate([l.reshape(-1, l.shape[-1]) for l in levels]).astype(np.float64)
            self.kinds[name] = (km, buf, offs, sizes)

    def read(self, name, x, z, cell_m, toward):
        km, buf, offs, sizes = self.kinds[name]
        R = self.meta["readback"]
        out = np.zeros((x.size, buf.shape[1]))
        _hex_read(x.ravel(), z.ravel(), cell_m.ravel(), toward.ravel(), buf, offs, sizes, len(sizes),
                  float(km["cellM"]), float(km["hexM"]), math.radians(km["jitterDeg"]), int(km["salt"]),
                  float(R["hexLean"]) / max(km["h99M"], 1e-9), float(R["hexGain"]), out)
        return out.reshape(x.shape + (buf.shape[1],))

    def level(self, name, cell_m):
        km = self.kinds[name][0]
        return np.clip(np.log2(np.maximum(cell_m, 1e-12) / km["cellM"]), 0, km["levels"] - 1)


def _table(km, key, s):
    T = km["tables"]
    return np.interp(np.clip(s, 0, 1), T["supply"], T[key])


def dunes_at(x, z, cell_m, toward_deg, weights, supply, fields):
    """The dunes at chart points (x east, z north, metres), a pure function of position (and of the inputs
    there, themselves functions of position). cell_m: the read's footprint (the grid's cell or the pixel),
    toward_deg: the sand's drift bearing (rdp_dp_from_seasons), weights: {kind: weight} (kind_weights),
    supply: 0..1 the share of the ground under sand (the map's sand cover). Returns a dict of arrays:
    h (metres over the ground: draa + dunes + ripples), draa, small, ripple, slip, crest, interdune."""
    x = np.asarray(x, np.float64)
    z = np.asarray(z, np.float64)
    shape = np.broadcast(x, z).shape
    x, z = np.broadcast_to(x, shape), np.broadcast_to(z, shape)
    cm = np.broadcast_to(np.asarray(cell_m, np.float64), shape)
    tw = np.broadcast_to(np.asarray(toward_deg, np.float64), shape)
    sup = np.broadcast_to(np.asarray(supply, np.float64), shape)
    W = {k: np.broadcast_to(np.asarray(weights.get(k, 0.0), np.float64), shape) for k in SMALL + DRAA}
    R = fields.meta["readback"]
    Dr = R["draa"]
    Mo = fields.meta["model"]
    zero = np.zeros(shape)
    hd, sd, wd, rel, bd = zero.copy(), zero.copy(), zero.copy(), zero.copy(), zero.copy()
    for k in DRAA:
        w = W[k]
        if k not in fields.kinds or not np.any(w > 0):
            continue
        km = fields.kinds[k][0]
        s = fields.read(k, x, z, cm, tw)
        bare = s[..., 4]
        hd += w * s[..., 0]
        sd += w * s[..., 1]
        wd += w
        rel += w * ss(0, Dr["rideFromShare"] * km["h99M"], s[..., 0])
        bd += w * bare
    rel = np.where(wd > 0, rel / np.maximum(wd, 1e-9), 1.0)
    bd = np.where(wd > 0, bd / np.maximum(wd, 1e-9), 0.0)
    wdc = np.clip(wd, 0, 1)
    amp = 1 + wdc * (Dr["troughAmplitude"] + (1 - Dr["troughAmplitude"]) * rel - 1)
    sup_eff = sup * (1 + wdc * (Dr["troughSupply"] + (1 - Dr["troughSupply"]) * rel - 1))
    klim = np.clip((math.tan(math.radians(Mo["limitDeg"])) - sd) / math.tan(math.radians(Mo["reposeDeg"])), 0, 1)
    hs, slip, crest, bare_s, ws = zero.copy(), zero.copy(), zero.copy(), zero.copy(), zero.copy()
    for k in SMALL:
        w = W[k]
        if k not in fields.kinds or not np.any(w > 0):
            continue
        km = fields.kinds[k][0]
        s = fields.read(k, x, z, cm, tw)
        t = ss(km["fineToLevel"], km["coarseLevel"], fields.level(k, cm))
        cut = _table(km, "cut", sup_eff)
        fine = np.maximum(s[..., 0] - cut, 0)
        coarse = s[..., 0] * _table(km, "kept", sup_eff)
        bare_f = 1 - ss(0, km["bandM"], s[..., 0] - cut)
        hs += w * (fine + (coarse - fine) * t)
        bare_s += w * (bare_f * (1 - t) + _table(km, "bare", sup_eff) * t)
        slip += w * s[..., 2] * ((1 - bare_f) * (1 - t) + _table(km, "slipKept", sup_eff) * t)
        crest += w * s[..., 3] * ((1 - bare_f) * (1 - t) + _table(km, "crestKept", sup_eff) * t)
        ws += w
    bare_s = np.where(ws > 0, bare_s / np.maximum(ws, 1e-9), 1.0)
    small = hs * amp * klim
    interdune = bare_s * (1 - wdc * (1 - bd))
    ripple = zero.copy()
    if "ripple" in fields.kinds and np.any(cm < 0.08):
        km = fields.kinds["ripple"][0]
        r = fields.read("ripple", x, z, cm, tw)[..., 0] - km["meanM"]
        sandy = np.clip(1 - interdune, 0, 1) * 0.6 + 0.4
        ripple = r * (1 - ss(0.04, 0.08, cm)) * (1 - slip) * sandy
    return {"h": hd + small + ripple, "draa": hd, "small": small, "ripple": ripple,
            "slip": np.clip(slip, 0, 1), "crest": np.clip(crest, 0, 1), "interdune": np.clip(interdune, 0, 1)}


def hold_repose(h, cell, deg=34.0, passes=4):
    """Optional, for a grid (not part of dunes_at, and window-dependent within `passes` cells of its edge):
    sand steeper than deg between neighbours moves a quarter of its excess downhill, pass after pass."""
    h = h.astype(np.float64).copy()
    t = math.tan(math.radians(deg)) * cell
    H, W = h.shape
    for _ in range(passes):
        for dj, di, d in ((0, 1, 1.0), (1, 0, 1.0), (1, 1, math.sqrt(2)), (1, -1, math.sqrt(2))):
            j0, j1 = 0, H - dj
            i0, i1 = max(0, -di), W - max(0, di)
            a = h[j0:j1, i0:i1]
            b = h[j0 + dj:j1 + dj, i0 + di:i1 + di]
            ex = a - b
            m = np.clip(np.abs(ex) - t * d, 0, None) * 0.25 * np.sign(ex)
            h[j0:j1, i0:i1] -= m
            h[j0 + dj:j1 + dj, i0 + di:i1 + di] += m
    return h


# ------------------------------------------------------------------------------------- 5. which dunes where
def rdp_dp_from_seasons(w1e, w1n, w2e, w2n, threshold_ms=5.0, shares=(0.5, 0.5), spread_deg=0.0):
    """Fryberger's resultant over total drift potential and the drift's bearing from the map's two seasonal
    winds (m/s east and north; make_map.py's wind1_*, wind2_*). Drift potential of a wind V over the
    threshold Vt: V^2 (V - Vt) (Fryberger and Dean 1979). Each season's wind wandering uniformly +-spread_deg
    through a day shortens its resultant by sin(spread)/spread. Returns (rdp/dp 0..1, toward_deg, dp)."""
    sinc = 1.0 if spread_deg <= 0 else math.sin(math.radians(spread_deg)) / math.radians(spread_deg)
    RE = RN = DP = 0.0
    for (we, wn), sh in zip(((w1e, w1n), (w2e, w2n)), shares):
        we = np.asarray(we, np.float64)
        wn = np.asarray(wn, np.float64)
        V = np.hypot(we, wn)
        dp = sh * V ** 2 * np.maximum(V - threshold_ms, 0)
        RE = RE + dp * sinc * we / np.maximum(V, 1e-9)
        RN = RN + dp * sinc * wn / np.maximum(V, 1e-9)
        DP = DP + dp
    rdp = np.hypot(RE, RN)
    ratio = np.where(DP > 0, rdp / np.maximum(DP, 1e-12), 1.0)
    me = np.asarray(w1e, np.float64) + np.asarray(w2e, np.float64)
    mn = np.asarray(w1n, np.float64) + np.asarray(w2n, np.float64)
    toward = np.degrees(np.where(rdp > 0, np.arctan2(RE, RN), np.arctan2(me, mn))) % 360.0
    return ratio, toward, DP


def kind_weights(rdp_over_dp, supply, erg, Wt):
    """Each kind's weight (Fryberger and Dean 1979): the small kinds sum to 1 (barchan and transverse share the
    one-wind part by supply, linear the middle, star the low RDP/DP); the draa kinds sum to erg (0..1: how
    deep the sand is, ss(ergFromM, ergToM, sand metres)) and are added under them."""
    r = np.asarray(rdp_over_dp, np.float64)
    s = np.asarray(supply, np.float64)
    e = np.clip(np.asarray(erg, np.float64), 0, 1)
    uni = ss(Wt["uniFrom"], Wt["uniTo"], r)
    star = 1 - ss(Wt["starFrom"], Wt["starTo"], r)
    lin = np.clip(1 - uni - star, 0, 1)
    thick = ss(Wt["barchanSupplyFrom"], Wt["barchanSupplyTo"], s)
    dstar = 1 - ss(Wt["draaStarFrom"], Wt["draaStarTo"], r)
    dlin = np.clip(1 - uni - dstar, 0, 1)
    return {"barchan_small": uni * (1 - thick), "transverse_small": uni * thick, "linear_small": lin,
            "star_small": star, "transverse_draa": e * uni, "linear_draa": e * dlin, "star_draa": e * dstar}


def erg_of(sand_m, Wt):
    return ss(Wt["ergFromM"], Wt["ergToM"], sand_m)


# ------------------------------------------------------------------------------------- 6. the sheet
SAND = np.array([0.80, 0.62, 0.42])
LAG = np.array([0.52, 0.42, 0.33])
CREST = np.array([0.88, 0.72, 0.52])


def picture(D, cell, sun_from_deg, sun_el_deg=12.0):
    """A low-sun picture of dunes_at's output on a grid (row 0 south): hillshade on sand, darker coarse lag on
    the interdunes, crests a step paler. Returns uint8 RGB (row 0 north)."""
    h = D["h"]
    gz, gx = np.gradient(h, cell)
    a, e = math.radians(sun_from_deg), math.radians(sun_el_deg)
    L = np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
    n = np.stack([-gx, -gz, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lam = np.clip(n @ L, 0, 1)
    alb = SAND[None, None] * (1 - D["interdune"][..., None]) + LAG[None, None] * D["interdune"][..., None]
    alb = alb * (1 - 0.5 * D["crest"][..., None]) + CREST[None, None] * 0.5 * D["crest"][..., None]
    rgb = alb * (0.22 + 1.9 * lam[..., None])
    rgb = np.clip(rgb, 0, 1) ** (1 / 2.2)
    return (rgb[::-1] * 255).astype(np.uint8)


def grid(cx, cz, width, px):
    c = (np.arange(px) + 0.5) / px * width - width / 2
    X, Z = np.meshgrid(cx + c, cz + c)
    return X, Z, width / px


def label(img, text):
    from PIL import ImageDraw
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 8 + 6 * len(text), 14], fill=(0, 0, 0))
    d.text((4, 2), text, fill=(255, 255, 255))
    return img


def slope_stats(D, cell):
    gz, gx = np.gradient(D["h"], cell)
    sl = np.degrees(np.arctan(np.hypot(gx, gz)))
    sand = D["h"] > 0.15
    return {"slopeP99Deg": round(float(np.percentile(sl[sand], 99)), 1) if sand.any() else 0.0,
            "slopeMaxDeg": round(float(sl.max()), 1), "hP99M": round(float(np.percentile(D["h"], 99)), 2)}


VIEWS = [(100.0, "100 m"), (1000.0, "1 km"), (10000.0, "10 km"), (400000.0, "400 km")]


def sheet_kind(F, name, out, px, toward=70.0, cx=3170.0, cz=-2210.0):
    from PIL import Image
    W = {name: 1.0}
    tiles, st = [], {}
    sun = (toward + 180 + 40) % 360
    for width, lab in VIEWS:
        X, Z, cell = grid(cx, cz, width, px)
        D = dunes_at(X, Z, cell, toward, W, 1.0, F)
        if name in DRAA:
            D = dict(D)
        tiles.append(label(Image.fromarray(picture(D, cell, sun)), f"{name}  {lab}  sun from {sun:.0f}"))
        st[lab] = slope_stats(D, cell)
    sheet = Image.new("RGB", (px * len(tiles) + 6 * (len(tiles) - 1), px), (255, 255, 255))
    for k, t in enumerate(tiles):
        sheet.paste(t, (k * (px + 6), 0))
    sheet.save(out / f"{name}.png")
    log(f"sheet {name}: {st}")
    return st


class MapInputs:
    """The planet map's inputs to dunes_at at chart points round the region: supply (sand cover), the sand's
    depth (erg), RDP/DP and the drift's bearing from the two seasons' winds."""

    def __init__(self, mapdir, workdir, recipe_planet, Wt):
        import cube
        self.cube = cube
        P = json.loads(Path(recipe_planet).read_text(encoding="utf-8"))
        self.R = P["body"]["radiusKm"] * 1000.0
        reg = P["region"]
        self.c = cube.dir_of_latlon(reg["centreLatDeg"], reg["centreLonDeg"])
        e, n = cube.east_north(self.c[None, :])
        self.e, self.n = e[0], n[0]
        self.M = np.load(Path(mapdir) / "planet" / "masks.npy", mmap_mode="r")
        self.F = {k: np.load(Path(workdir) / f"{k}.npy", mmap_mode="r") for k in
                  ("sand", "wind1_east", "wind1_north", "wind2_east", "wind2_north")}
        self.Wt = Wt
        self.spread = 25.0

    def dirs(self, x, z):
        d = np.hypot(x, z)
        th = d / self.R
        k = np.where(d > 0, np.sin(th) / np.maximum(d, 1e-9), 1.0 / self.R)
        return self.c * np.cos(th)[..., None] + (x * k)[..., None] * self.e + (z * k)[..., None] * self.n

    def _bil(self, G, face, fy, fx):
        N = G.shape[1]
        x0 = np.clip(np.floor(fx).astype(np.int64), 0, N - 2)
        y0 = np.clip(np.floor(fy).astype(np.int64), 0, N - 2)
        ax = np.clip(fx - x0, 0, 1)
        ay = np.clip(fy - y0, 0, 1)
        if G.ndim == 4:
            ax, ay = ax[..., None], ay[..., None]
        g = lambda a, b: np.asarray(G[face, a, b], np.float64)
        return g(y0, x0) * (1 - ax) * (1 - ay) + g(y0, x0 + 1) * ax * (1 - ay) + g(y0 + 1, x0) * (1 - ax) * ay + g(y0 + 1, x0 + 1) * ax * ay

    def at(self, x, z):
        d = self.dirs(x, z)
        f, s, t = self.cube.face_of(d)
        N = self.M.shape[1]
        fx = (s + 1) * 0.5 * N - 0.5
        fy = (t + 1) * 0.5 * N - 0.5
        out = {k: np.zeros(x.shape) for k in ("supply", "sand", "w1e", "w1n", "w2e", "w2n")}
        for face in np.unique(f):
            k = f == face
            # the masks round a 2 km sample are read with a 3 x 3 box so a 1 m grid sees no texel steps
            out["supply"][k] = self._bil(self.M[..., 1], face, fy[k], fx[k]) / 255.0
            out["sand"][k] = self._bil(self.F["sand"], face, fy[k], fx[k])
            for a, b in (("w1e", "wind1_east"), ("w1n", "wind1_north"), ("w2e", "wind2_east"), ("w2n", "wind2_north")):
                out[a][k] = self._bil(self.F[b], face, fy[k], fx[k])
        r, tw, dp = rdp_dp_from_seasons(out["w1e"], out["w1n"], out["w2e"], out["w2n"], self.Wt["thresholdMS"],
                                        spread_deg=self.spread)
        out["rdp"], out["toward"] = r, tw
        out["erg"] = erg_of(out["sand"], self.Wt)
        out["weights"] = kind_weights(r, out["supply"], out["erg"], self.Wt)
        return out


def sheet_mixed(F, out, px, mapdir, workdir, recipe_planet, centre=(28500.0, 154000.0)):
    """The Dune Sea read back with the map's own inputs: 400 km round its middle, then 10 km, 1 km and 100 m
    round chosen spots (deep erg, a margin with little sand, the linear belt)."""
    from PIL import Image
    MI = MapInputs(mapdir, workdir, recipe_planet, F.meta["weights"])
    X, Z, cell = grid(centre[0], centre[1], 400000.0, px)
    I = MI.at(X, Z)
    D = dunes_at(X, Z, cell, I["toward"], I["weights"], I["supply"], F)
    st = {"400 km": slope_stats(D, cell)}
    sun = 300.0
    big = label(Image.fromarray(picture(D, cell, sun)), "Dune Sea 400 km, the map's inputs")
    big.save(out / "mixed-400km.png")
    # spots: the deepest erg, a thin-sand margin, and where linear weighs most
    Wk = I["weights"]
    sand_cov = I["supply"]
    spots = {"centre": (px // 2, px // 2)}
    ij = np.unravel_index(np.argmax(I["erg"] * (sand_cov > 0.5) * (Wk["linear_draa"] + Wk["star_draa"])), X.shape)
    spots["erg"] = ij
    m = (sand_cov > 0.15) & (sand_cov < 0.45) & (Wk["barchan_small"] > 0.3)
    if m.any():
        spots["margin"] = np.unravel_index(np.argmax(m * Wk["barchan_small"]), X.shape)
    m = Wk["linear_small"] * (sand_cov > 0.5)
    if m.max() > 0.3:
        spots["linear"] = np.unravel_index(np.argmax(m), X.shape)
    m = Wk["star_small"] * (sand_cov > 0.5)
    if m.max() > 0.3:
        spots["star"] = np.unravel_index(np.argmax(m), X.shape)
    m = Wk["transverse_small"] * (sand_cov > 0.6) * (1 - I["erg"])
    if m.max() > 0.3:
        spots["transverse"] = np.unravel_index(np.argmax(m), X.shape)
    info = {}
    rows = []
    for name, (j, i) in spots.items():
        sx, sz = float(X[j, i]), float(Z[j, i])
        tiles = []
        for width, lab in VIEWS[:3][::-1]:
            Xs, Zs, c = grid(sx, sz, width, px)
            Is = MI.at(Xs, Zs)
            Ds = dunes_at(Xs, Zs, c, Is["toward"], Is["weights"], Is["supply"], F)
            st[f"{name} {lab}"] = slope_stats(Ds, c)
            tiles.append(label(Image.fromarray(picture(Ds, c, sun)), f"{name} {lab}"))
        w = {k: round(float(v[j, i]), 2) for k, v in Wk.items()}
        info[name] = {"x": round(sx), "z": round(sz), "supply": round(float(sand_cov[j, i]), 2),
                      "sandM": round(float(I["sand"][j, i]), 1), "rdpDp": round(float(I["rdp"][j, i]), 2),
                      "towardDeg": round(float(I["toward"][j, i]), 1), "weights": w}
        row = Image.new("RGB", (px * 3 + 12, px), (255, 255, 255))
        for k, t in enumerate(tiles):
            row.paste(t, (k * (px + 6), 0))
        row.save(out / f"mixed-{name}.png")
        rows.append(row)
        log(f"mixed {name}: {info[name]}")
    # where the 400 km view's kinds are
    share = {k: round(float(np.mean(v * (sand_cov > 0.2))), 3) for k, v in Wk.items()}
    return st, info, share


def cmd_sheet(a):
    F = Fields(a.fields)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    stats = {"fields": str(Path(a.fields).as_posix()), "kinds": {}, "readback": {}}
    for name in SMALL + DRAA:
        if name not in F.kinds:
            continue
        km = F.kinds[name][0]
        stats["kinds"][name] = {"measured": km["measured"], "verdict": km["verdict"]}
        stats["readback"][name] = sheet_kind(F, name, out, a.px)
    if "transverse_small" in F.kinds and "ripple" in F.kinds:
        from PIL import Image
        tiles = []
        for width in (10.0, 30.0):
            X, Z, cell = grid(3170.0, -2210.0, width, a.px)
            Dd = dunes_at(X, Z, cell, 70.0, {"transverse_small": 1.0}, 1.0, F)
            tiles.append(label(Image.fromarray(picture(Dd, cell, 290.0, 20.0)), f"ripples on transverse_small, {width:.0f} m"))
            stats["readback"][f"ripples {width:.0f} m"] = {"rippleP99M": round(float(np.percentile(np.abs(Dd["ripple"]), 99)), 4)}
        row = Image.new("RGB", (a.px * 2 + 6, a.px), (255, 255, 255))
        for k, t in enumerate(tiles):
            row.paste(t, (k * (a.px + 6), 0))
        row.save(out / "ripples.png")
    if a.map:
        st, info, share = sheet_mixed(F, out, a.px, a.map, a.work, a.planet_recipe)
        stats["mixed"] = {"slopes": st, "spots": info, "kindShareOnSand400km": share}
    stats["ok"] = all(v["verdict"]["ok"] for v in stats["kinds"].values())
    (out / "stats.json").write_text(json.dumps(stats, indent=1), encoding="utf-8")
    log(f"sheet written to {out}; all kinds ok: {stats['ok']}")


# ------------------------------------------------------------------------------------- 7. fixtures
def corners(x, z, toward, km):
    """The three corners of a point's hex triangle as _hex_read takes them: (i, j, barycentric, U, V) with
    U, V the torus metres wrapped to [0, period)."""
    hexm = km["hexM"]
    s3 = math.sqrt(3.0)
    period = km["cellM"] * km["N"]
    sx = x / hexm - z / (hexm * s3)
    sz = 2.0 * z / (hexm * s3)
    bi, bj = math.floor(sx), math.floor(sz)
    fx, fz = sx - bi, sz - bj
    if fx + fz < 1.0:
        V3 = [(bi, bj, 1 - fx - fz), (bi + 1, bj, fx), (bi, bj + 1, fz)]
    else:
        V3 = [(bi + 1, bj + 1, fx + fz - 1), (bi, bj + 1, 1 - fx), (bi + 1, bj, 1 - fz)]
    hs = _h32(int(km["salt"]))
    out = []
    for vi, vj, b in V3:
        seed = _h32((vi & 0xFFFFFFFF) ^ _h32((vj & 0xFFFFFFFF) ^ hs))
        ou = _h32(seed ^ 0x68BC21EB) / 4294967296.0
        ov = _h32(seed ^ 0x02E5BE93) / 4294967296.0
        jt = (_h32(seed ^ 0x1B873593) / 4294967296.0 - 0.5) * 2.0 * math.radians(km["jitterDeg"])
        vx, vz = (vi + 0.5 * vj) * hexm, vj * s3 * 0.5 * hexm
        a = math.radians(toward) + jt
        dx, dz = x - vx, z - vz
        U = dx * math.sin(a) + dz * math.cos(a) + ou * period
        V = -dx * math.cos(a) + dz * math.sin(a) + ov * period
        out.append((vi, vj, b, U % period, V % period))
    return out


def fixtures(F, seed=2026):
    """Exact read-back cases for site-planet's port: chart points with their inputs and dunes_at's outputs
    (and each kind's raw hex read), covering points inside a period, across a torus's wrap (both sides),
    on and across hex-lattice vertices and edges, neighbours whose toward_deg differs, and two overlapping
    windows sampled at the same positions."""
    rng = np.random.default_rng(seed)
    kinds = [k for k in SMALL + DRAA if k in F.kinds]
    Wt = F.meta["weights"]
    pts = []

    def add(tag, x, z, cell_m, toward, weights, supply):
        pts.append({"tag": tag, "x": float(x), "z": float(z), "cell_m": float(cell_m), "toward_deg": float(toward),
                    "weights": {k: float(weights.get(k, 0.0)) for k in SMALL + DRAA}, "supply": float(supply)})

    def mixed(x, z):
        r = 0.5 + 0.45 * math.sin(x / 3000.0) * math.cos(z / 4100.0)
        sup = 0.55 + 0.45 * math.cos(x / 2500.0 + z / 5200.0)
        erg = 0.5 + 0.5 * math.sin(z / 3300.0)
        W = kind_weights(np.array([r]), np.array([sup]), np.array([erg]), Wt)
        return {k: float(v[0]) for k, v in W.items()}, sup

    # 1. inside a period: random points, every footprint from 0.02 m to 2 km, mixed inputs
    for n in range(40):
        x, z = rng.uniform(-60000, 60000, 2)
        cm = float(rng.choice([0.02, 0.05, 0.5, 2.0, 8.0, 30.0, 250.0, 2000.0]))
        W, sup = mixed(x, z)
        add("inside", x, z, cm, rng.uniform(0, 360), W, sup)
    # each kind alone at a few points
    for k in kinds:
        for n in range(3):
            x, z = rng.uniform(-20000, 20000, 2)
            add(f"kind {k}", x, z, float(rng.choice([1.0, 4.0, 64.0])), 70.0, {k: 1.0}, 1.0)
    # 2. across the wrap: walk a line until one corner's U (then V) passes the period's edge; both sides
    for k in ("transverse_small", "linear_draa"):
        if k not in F.kinds:
            continue
        km = F.kinds[k][0]
        cell, period = km["cellM"], km["cellM"] * km["N"]
        for axis in (3, 4):
            found = 0
            x0, z0 = rng.uniform(-5000, 5000, 2)
            step = cell * 0.25
            prev = corners(x0, z0, 70.0, km)
            for n in range(1, 400000):
                x = x0 + n * step * (0.6 if axis == 3 else 0.2)
                z = z0 + n * step * (0.2 if axis == 3 else 0.6)
                cur = corners(x, z, 70.0, km)
                for c0, c1 in zip(prev, cur):
                    if (c0[0], c0[1]) == (c1[0], c1[1]) and abs(c1[axis] - c0[axis]) > period / 2 and c1[2] > 0.2:
                        xp = x - step * (0.6 if axis == 3 else 0.2)
                        zp = z - step * (0.6 if axis == 4 else 0.2)
                        add(f"wrap {k} {'U' if axis == 3 else 'V'} before", xp, zp, 0.5, 70.0, {k: 1.0}, 1.0)
                        add(f"wrap {k} {'U' if axis == 3 else 'V'} after", x, z, 0.5, 70.0, {k: 1.0}, 1.0)
                        found += 1
                        break
                prev = cur
                if found >= 2:
                    break
    # 3. on and across the hex lattice: a vertex, and both sides of each of a triangle's three edges
    s3 = math.sqrt(3.0)
    for k in ("transverse_small", "star_draa"):
        if k not in F.kinds:
            continue
        hm = F.kinds[k][0]["hexM"]
        i, j = int(rng.integers(-50, 50)), int(rng.integers(-50, 50))
        vx, vz = (i + 0.5 * j) * hm, j * s3 * 0.5 * hm
        add(f"hex {k} vertex", vx, vz, 1.0, 70.0, {k: 1.0}, 1.0)
        for e, (ex, ez, nx, nz) in enumerate([(0.5, 0.0, 0.0, 1.0), (0.75, s3 / 4, s3 / 2, 0.5), (0.25, s3 / 4, -s3 / 2, 0.5)]):
            for side in (-1, 1):
                d = 0.01 * side
                add(f"hex {k} edge {e} side {side}", vx + ex * hm + d * nx, vz + ez * hm + d * nz, 1.0, 70.0, {k: 1.0}, 1.0)
        for side in (-1, 1):
            add(f"hex {k} near vertex {side}", vx + 0.003 * side, vz - 0.002 * side, 1.0, 70.0, {k: 1.0}, 1.0)
    # 4. neighbours whose toward_deg differs (the wind turns between two samples 0.5 m apart)
    for n in range(6):
        x, z = rng.uniform(-30000, 30000, 2)
        W, sup = mixed(x, z)
        t = rng.uniform(0, 360)
        add("toward pair a", x, z, 0.5, t, W, sup)
        add("toward pair b", x + 0.5, z, 0.5, t + 3.0, W, sup)
    # 5. two overlapping windows (8 x 8 at 1 m; the second 3 east and 5 north): the 5 x 3 shared samples agree
    x0, z0 = 4321.0, -1234.0
    for tag, ox, oz in (("window A", 0, 0), ("window B", 3, 5)):
        for jj in range(8):
            for ii in range(8):
                x, z = x0 + (ox + ii) * 1.0, z0 + (oz + jj) * 1.0
                W, sup = mixed(x, z)
                add(tag, x, z, 1.0, 70.0 + 10.0 * math.sin(x / 50.0), W, sup)
    # outputs
    X = np.array([p["x"] for p in pts])
    Z = np.array([p["z"] for p in pts])
    C = np.array([p["cell_m"] for p in pts])
    T = np.array([p["toward_deg"] for p in pts])
    S = np.array([p["supply"] for p in pts])
    Wa = {k: np.array([p["weights"][k] for p in pts]) for k in SMALL + DRAA}
    out = dunes_at(X, Z, C, T, Wa, S, F)
    raw = {k: F.read(k, X, Z, C, T) for k in list(F.kinds)}
    for n, p in enumerate(pts):
        p["expect"] = {k: float(v[n]) for k, v in out.items()}
        p["read"] = {k: [float(c) for c in raw[k][n]] for k in raw if k == "ripple" and C[n] < 0.08
                     or p["weights"].get(k, 0) > 0}
    # the overlap check, stated
    A = {(p["x"], p["z"]): p["expect"] for p in pts if p["tag"] == "window A"}
    shared = [p for p in pts if p["tag"] == "window B" and (p["x"], p["z"]) in A]
    assert shared and all(A[(p["x"], p["z"])] == p["expect"] for p in shared)
    return {"what": "exact read-back cases of dunes_at for site-planet's port (float64 here; a float32 GPU agrees to about 1e-3 of h99M in h and 1e-3 in the masks)",
            "inputs": "x, z chart metres (meta.chart); cell_m metres; toward_deg clockwise from north, the way the sand goes; weights per kind; supply 0..1",
            "expect": "dunes_at's outputs: h, draa, small, ripple (metres), slip, crest, interdune (0..1)",
            "read": "each weighted kind's raw hex read at the point: [h metres, tan(slope_hold), slip, crest, bare] (meta.read)",
            "tags": "inside, kind <k>, wrap <k> U|V before|after, hex <k> vertex|edge e side s|near vertex, toward pair a|b, window A|B (the 15 positions both windows hold agree exactly)",
            "count": len(pts), "sharedWindowSamples": len(shared), "points": pts}


# ------------------------------------------------------------------------------------- 8. publish
def cmd_publish(a):
    import shutil
    src = Path(a.fields)
    root = Path(a.root)
    root.mkdir(parents=True, exist_ok=True)
    have = sorted(int(p.name[1:]) for p in root.glob("v[0-9][0-9][0-9]") if p.is_dir())
    ver = f"v{(have[-1] + 1) if have else 1:03d}"
    dst = root / ver
    if dst.exists():
        raise SystemExit(f"{dst} exists: a published version is never overwritten")
    dst.mkdir()
    meta = json.loads((src / "meta.json").read_text(encoding="utf-8"))
    for k in meta["kinds"]:
        for suf in (".npy", "_masks.npy"):
            shutil.copy2(src / f"{k}{suf}", dst / f"{k}{suf}")
    meta["version"] = ver
    meta["published"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    meta["fixtures"] = "fixtures.json: chart points with their inputs and dunes_at's outputs, for the port's tests"
    (dst / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    fx = fixtures(Fields(dst))
    (dst / "fixtures.json").write_text(json.dumps(fx, indent=1), encoding="utf-8")
    log(f"fixtures: {fx['count']} points, {fx['sharedWindowSamples']} shared by the two windows")
    cur = {"version": ver, "path": ver, "meta": f"{ver}/meta.json", "written": meta["published"]}
    tmp = root / "current.json.tmp"
    tmp.write_text(json.dumps(cur, indent=1), encoding="utf-8")
    os.replace(tmp, root / "current.json")
    log(f"published {dst}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("--out", required=True)
    b.add_argument("--recipe", default=None)
    b.add_argument("--small-n", type=int, default=None)
    b.add_argument("--draa-n", type=int, default=None)
    b.add_argument("--steps-scale", type=float, default=1.0)
    b.add_argument("--kinds", default=None)
    b.add_argument("--reuse", action="store_true", help="reuse <kind>_slabs.npz when its run's numbers match (reshape only)")
    m = sub.add_parser("meta")
    m.add_argument("--fields", required=True)
    m.add_argument("--recipe", default=None)
    s = sub.add_parser("sheet")
    s.add_argument("--fields", required=True)
    s.add_argument("--out", required=True)
    s.add_argument("--px", type=int, default=640)
    s.add_argument("--map", default=None, help="planet/map/vNNN, for the mixed read-back of the Dune Sea")
    s.add_argument("--work", default=None, help="make_map's folder with sand.npy and the seasons' winds")
    s.add_argument("--planet-recipe", default=str(HERE.parent / "recipes" / "tatooine" / "planet.json"))
    f = sub.add_parser("fixtures")
    f.add_argument("--fields", required=True)
    f.add_argument("--out", required=True)
    p = sub.add_parser("publish")
    p.add_argument("--fields", required=True)
    p.add_argument("--root", required=True, help="planet/map/dunes")
    a = ap.parse_args()
    if a.cmd == "build":
        cmd_build(a)
    elif a.cmd == "meta":
        write_meta(Path(a.fields), load_recipe(a.recipe))
    elif a.cmd == "sheet":
        cmd_sheet(a)
    elif a.cmd == "fixtures":
        fx = fixtures(Fields(a.fields))
        Path(a.out).write_text(json.dumps(fx, indent=1), encoding="utf-8")
        log(f"fixtures: {fx['count']} points")
    elif a.cmd == "publish":
        cmd_publish(a)


if __name__ == "__main__":
    import dunes  # noqa: E402  the module as `dunes`, never `__main__`, so numba's cached kernels load either way
    dunes.main()
