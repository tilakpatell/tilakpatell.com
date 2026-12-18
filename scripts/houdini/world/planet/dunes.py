"""Tatooine's dunes, read anywhere by chart position: Werner's slab model run once per kind on a periodic torus,
published, and read back turned to the local sand-moving wind.

    python dunes.py build --out DIR [--small-n 1024] [--draa-n 1024] [--steps-scale 1.0] [--kinds k1,k2]
    python dunes.py sheet --fields DIR --out DIR

WHAT
  1. werner(): Werner's (1995) slab model on an N x N periodic torus. A slab picked at random, unless it lies in a
     wind shadow (15 degrees behind a crest), is lifted and blown L cells downwind, hop after hop, until it
     lands (always in a shadow; else with probability ps on sand, pns on bare ground); a cell left too low or
     piled too high avalanches, one slab at a time, to the angle of repose. Several winds blow in seasons, each
     for a time in proportion to its share; a wind may blow at any angle (its hops and shadows follow a ray
     across the lattice). Every index is taken mod N, so the torus is periodic by construction.
  2. build: one torus per kind, wind toward +x (or resultant toward +x), written as float32 metres of sand over
     the kind's lowest ground:
       barchan_small, transverse_small, linear_small, star_small   dunes, cells of a few metres
       linear_draa, star_draa                                      megadunes (draa), cells of tens of metres
     and meta.json: per kind its cell, period, winds, supply, steps, seed, slab height, and what was measured
     (crest spacing by FFT, height p50/p99, slope p99, slip-face share), with the tables dunes_at() reads
     (height quantiles, the cover and interdune share a cut leaves), the hex tiling and the ripples.
  3. dunes_at(x, z, cell_m, toward_deg, weights, supply, fields): the dunes at chart points.
  4. kind_weights(rdp_over_dp, supply, erg): each kind's weight from Fryberger's directional variability.
     rdp_dp_from_seasons(): RDP/DP and the drift's bearing from the map's two seasonal winds.
  5. sheet: hillshades of every kind at 100 m, 1 km, 10 km and 400 km, and stats.json with a verdict per kind.

UNITS AND FRAMES
  Chart: x east, z north, metres. Bearings (toward_deg) clockwise from north: 90 is toward the east. A torus is
  an (N, N) array [row, col] = [y, x], cell metres a side, period N * cell; +x is the wind's way (bearing 90 in
  the torus frame) and +y lies to its left. Heights are metres; slopes degrees.

READ-BACK (dunes_at), a pure function of chart position, as site-planet repeats it on the GPU:
  - Hex tiling (Mikkelsen 2022, 'Practical real-time hex-tiling'): the chart is covered by a lattice of
    equilateral triangles, edge hexM (per kind, in meta). Each lattice vertex takes a random offset into the
    torus (a hash of its integer index and the kind). A point is read in the torus three times, once for each
    corner of its triangle: the point's offset from that corner turned so +x lies along toward_deg, plus the
    corner's offset; the three are blended by their barycentric weights raised to hexGain and leaned toward the
    highest (exp(hexLean * h / h99)). Turning about a nearby corner, not about the chart's origin, keeps the
    dunes undistorted where the wind's bearing changes (a turn about a far origin shears them by distance times
    the change of bearing), and the offsets hide the torus's period from orbit.
  - Prefilter: box mip levels of each torus (2 x 2 means, periodic), read trilinear at level log2(cell_m /
    torus cell), so a 250 m read shows the mean, not alias.
  - Supply (0..1): a small-dune field is cut at the height that leaves a share `supply` of the ground under sand
    (its height quantile table), max(h - cut, 0): low supply leaves dune tops on flat interdunes with their slip
    faces whole; at coarse reads the cut is applied as the mean of the cut field (its table), not to the mean.
  - Draa: the draa kinds' heights are added at their weights; the small dunes ride on them, full on the flanks
    and crests, a quarter in the troughs.
  - Grids at cells of 8 m or less (x, z a regular 2D grid): a few relaxation passes hold every slope to 34
    degrees, moving sand down (the only step that reads neighbours: within `passes` cells of a window's edge the
    result depends on the window).
  - Masks: slip (slope near repose), crest (a sharp convex break), interdune (low flat ground between dunes,
    dark coarse sand and gravel); at coarse reads each turns to the expected share of the ground.
"""
import argparse
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit

T0 = time.time()
REPOSE_DEG = 33.0      # the slab model's repose; slip faces come out 30 to 34 degrees once smoothed
SHADOW_DEG = 15.0      # Werner's shadow zone
LIMIT_DEG = 34.0       # the read-back never steeper
SMALL = ["barchan_small", "transverse_small", "linear_small", "star_small"]
DRAA = ["linear_draa", "star_draa"]
WEIGHT_KEYS = {"barchan": "barchan_small", "transverse": "transverse_small", "linear": "linear_small",
               "star": "star_small", "linear_draa": "linear_draa", "star_draa": "star_draa"}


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
def _blow(h, events, seed, L, dx, dy, spread, ps, pns, offr, offc, thr, nbr, nbc, nbt):
    """`events` slabs picked under one wind (unit (dx, dy) in (col, row)), each blown at a bearing wandering
    up to `spread` radians either side (the wind's gusts and its turn through a day); returns how many moved."""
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
        hx = L * (dx * ca - dy * sa)
        hy = L * (dx * sa + dy * ca)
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


def werner(N, cell_m, winds, supply_slabs, steps, seed, L=5, ps=0.6, pns=0.4, repose_slabs=3.0,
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
        _blow(h, int(round(st * N * N)), int(seeds[n] % (2 ** 31 - 1)), float(L), dx, dy,
              math.radians(spread_deg), ps, pns, offr, offc, thr, nbr, nbc, nbt)
        done += st
        if progress and (n % max(1, len(plan) // 20) == 0):
            progress(done / steps, h)
    info = {"cellM": cell_m, "N": N, "periodM": N * cell_m, "slabM": slab_m, "reposeSlabs": repose_slabs,
            "shadowSlabsPerCell": shadow, "L": L, "ps": ps, "pns": pns, "seasonSteps": season_steps,
            "spreadDeg": spread_deg}
    return h, info
