"""One print in the ground: its pit, its walls and its rim, at true size.

    s = stamp(kind, walker, ground, age, X, Z, cx, cz, heading, side, key, seed)

X, Z are the sample positions in metres (any shape), (cx, cz) the print's
centre, heading the direction of travel in radians from +x (east) toward +z
(north), side +1 for a left foot and -1 for a right one. `walker` is the
recipe's row (traces.json, walkers), `ground` the mixed row of grounds under
the print, age 0 (just made) to 1 (nearly gone), with `age_rule` the
recipe's "age" row.

It returns, on the same samples:
    pit    metres below the ground the sole pressed to (>= 0)
    rim    metres the pushed-out sand stands above it (>= 0)
    inside 0..1, how much the sole owns the sample: a newer print replaces
           what was there inside it
    turned 0..1, ground turned over (pit walls and rim), for the colour

Every shape is a signed distance (metres, < 0 inside) built from ellipses
and capsules. The wall runs from the edge to full depth over a width set by
how well the ground holds a wall (`crisp`): about depth / tan 33 degrees in
loose sand, about a third of the depth in silt. The rim's volume is the
share `rim` of the pit's volume, worked out on the samples themselves, so
what is pressed out is what stands up, whatever the cell size.
"""
import math

import numpy as np

from field import noise, smoothstep, voronoi_edge

REPOSE = math.tan(math.radians(33.0))  # dry sand's angle of repose, ours (32-34 is usual)


def ellipse(u, v, cu, cv, ru, rv):
    """Signed distance to an ellipse, near enough at the edge."""
    du, dv = u - cu, v - cv
    k0 = np.hypot(du / ru, dv / rv)
    k1 = np.maximum(np.hypot(du / (ru * ru), dv / (rv * rv)), 1e-9)
    return k0 * (k0 - 1.0) / k1


def capsule(u, v, u0, v0, u1, v1, r):
    du, dv = u1 - u0, v1 - v0
    t = np.clip(((u - u0) * du + (v - v0) * dv) / (du * du + dv * dv), 0.0, 1.0)
    return np.hypot(u - u0 - t * du, v - v0 - t * dv) - r


def smin(a, b, k):
    """Smooth union, blend width k metres."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


# ---------------------------------------------------------------- shapes
# Each returns (sd, pressure, detail): signed distance, the relative depth
# over the sole (1 = the walker's depth), and a sole pattern in [-1, 1]
# (lugs, an elephant's cracked pad) that stands up inside the pit.

def _boot(u, v, w, side, rounded=False):
    L, W, H = w["length"], w["width"], w["heel"]
    vm = v * side  # + toward the inside of the foot
    heel = ellipse(u, vm, -0.33 * L, -0.01 * W, 0.17 * L, 0.5 * H)
    fore = ellipse(u, vm, 0.16 * L, 0.04 * W, 0.34 * L, 0.5 * W)
    waist = capsule(u, vm, -0.3 * L, -0.02 * W, 0.1 * L, 0.0, 0.31 * W)
    sd = smin(smin(heel, fore, 0.02), waist, 0.03)
    t = u / L + 0.5
    # heel strike, a lighter arch, the ball, and the toe pushing off
    p = 0.55 + 0.6 * np.exp(-((t - 0.13) / 0.11) ** 2) + 0.45 * np.exp(-((t - 0.72) / 0.13) ** 2) \
        + 0.35 * np.exp(-((t - 0.92) / 0.06) ** 2)
    if not rounded:
        p = p - 0.25 * np.exp(-((t - 0.45) / 0.08) ** 2) * (vm > 0)  # the arch side of the waist
        # a lug sole: chevrons on the forefoot, bars on the heel block
        chev = np.cos(2 * math.pi * (u + 0.45 * np.abs(v)) / 0.016)
        bars = np.cos(2 * math.pi * u / 0.014)
        detail = np.where(t > 0.4, chev, np.where(t < 0.3, bars, 0.0))
    else:
        detail = 0.3 * np.cos(2 * math.pi * (u * 0.7 + v) / 0.03)  # wrapped cloth
    return sd, p, detail


def _bantha(u, v, w, side, hind):
    L = w["hind_length"] if hind else w["length"]
    W = w["hind_width"] if hind else w["width"]
    sd = ellipse(u, v, 0.0, 0.0, 0.5 * L, 0.5 * W)
    # toenails: four or five nicks round the front edge
    for k, a in enumerate((-0.9, -0.45, 0.0, 0.45, 0.9) if not hind else (-0.7, -0.23, 0.23, 0.7)):
        nu = 0.5 * L * math.cos(a * 0.9) * 0.95
        nv = 0.5 * W * math.sin(a * 0.9) * 0.95
        sd = smin(sd, ellipse(u, v, nu, nv, 0.035, 0.05), 0.012)
    r = np.hypot(u / (0.5 * L), v / (0.5 * W))
    p = 0.85 + 0.25 * r ** 2  # an elephant's pad is soft: the rim of the sole presses deeper
    e, _ = voronoi_edge(u, v, 0.045, 77, 0.85)
    detail = 1.0 - 2.0 * smoothstep(0.0, 0.006, e)  # the cracked pad stands up as a net
    return sd, p, detail


def _dewback(u, v, w, side):
    L, W = w["length"], w["width"]
    vm = v * side
    palm = ellipse(u, vm, -0.12 * L, 0.0, 0.3 * L, 0.36 * W)
    sd = palm
    # a lizard's five toes: the fourth longest, the first and fifth short and splayed
    for a_deg, reach_ in ((-62, 0.42), (-30, 0.68), (-5, 0.86), (20, 1.0), (58, 0.55)):
        a = math.radians(a_deg)
        u0, v0 = 0.08 * L, 0.1 * W * math.sin(a)
        u1, v1 = u0 + 0.5 * L * reach_ * math.cos(a), v0 + 0.5 * L * reach_ * math.sin(a) * 1.2
        sd = smin(sd, capsule(u, vm, u0, v0, u1, v1, 0.018 + 0.008 * reach_), 0.025)
        # the claw's own drag: a narrow deeper groove at the toe's tip
        sd = np.minimum(sd, capsule(u, vm, u1, v1, u1 + 0.05 * math.cos(a), v1 + 0.05 * math.sin(a), 0.006))
    p = 0.8 + 0.45 * smoothstep(0.0, 0.25 * L, u)  # claws dig in, the palm rests
    return sd, p, np.zeros_like(u)


def _ronto(u, v, w, side):
    L, W = w["length"], w["width"]
    sd = ellipse(u, v, -0.05 * L, 0.0, 0.45 * L, 0.5 * W)
    for k in range(w.get("toes", 3)):
        a = math.radians(-35 + 35 * k)
        sd = smin(sd, ellipse(u, v, 0.38 * L * math.cos(a), 0.4 * W * math.sin(a), 0.12 * L, 0.11 * W), 0.03)
    p = 0.9 + 0.3 * smoothstep(0.2 * L, 0.4 * L, u)
    return sd, p, np.zeros_like(u)


def _eopie(u, v, w, side):
    L, W = w["length"], w["width"]
    a = ellipse(u, v, 0.0, 0.25 * W, 0.5 * L, 0.24 * W)
    b = ellipse(u, v, 0.0, -0.25 * W, 0.5 * L, 0.24 * W)
    sd = np.minimum(a, b)
    p = 0.85 + 0.35 * smoothstep(0.1, 0.45, u / L)  # weight on the toes
    p = p + 0.4 * np.exp(-((u / L - 0.5) / 0.05) ** 2)  # nails at the tips
    return sd, p, np.zeros_like(u)


def shape(kind, u, v, w, side, hind=False):
    if kind in ("human_boot",):
        return _boot(u, v, w, side)
    if kind in ("jawa", "tusken"):
        return _boot(u, v, w, side, rounded=True)
    if kind == "bantha":
        return _bantha(u, v, w, side, hind)
    if kind == "dewback":
        return _dewback(u, v, w, side)
    if kind == "ronto":
        return _ronto(u, v, w, side)
    if kind == "eopie":
        return _eopie(u, v, w, side)
    raise KeyError(kind)


def reach(kind, w):
    """Half the size of the square a print and its rim can cover, metres."""
    L = max(w.get("length", 0.3), w.get("hind_length", 0.0))
    return 0.62 * L + 4.0 * w.get("depth", 0.02) + 0.03


def stamp(kind, w, ground, age, X, Z, cx, cz, heading, side, key, seed, age_rule, hind=False):
    c, s = math.cos(heading), math.sin(heading)
    dx, dz = X - cx, Z - cz
    u = dx * c + dz * s
    v = -dx * s + dz * c
    sd, p, detail = shape(kind, u, v, w, side, hind)
    # a ragged outline: grains fall in, pebbles hold it out
    rag = 0.003 + 0.006 * (1.0 - ground["crisp"])
    sd = sd + rag * noise(X, Z, 0.012, seed + 31) + 0.5 * rag * noise(X, Z, 0.004, seed + 32)

    depth = w["depth"] * ground["depth"]
    a = float(np.clip(age, 0.0, 1.0))
    fill = age_rule["fill"][0] + (age_rule["fill"][1] - age_rule["fill"][0]) * a
    rim_keep = 1.0 - (age_rule["rim_loss"][0] + (age_rule["rim_loss"][1] - age_rule["rim_loss"][0]) * a)
    soften = age_rule["soften"][0] + (age_rule["soften"][1] - age_rule["soften"][0]) * a

    crisp = ground["crisp"]
    run = max(depth * ((1.0 - crisp) / REPOSE + crisp * 0.3), 0.002) + soften
    inside = smoothstep(0.0, run, -sd)
    sole = inside > 0.5
    floor = depth * float(np.max(p[sole]) if sole.any() else 1.0) * (1.0 - fill)
    pit = np.minimum(depth * p * inside, floor)  # blown sand fills it from the floor up
    # the sole's pattern stands up from the pit floor, gone as sand fills it
    lug = min(0.0035, 0.3 * depth) * crisp * max(0.0, 1.0 - 2.0 * a)
    pit = np.maximum(pit - lug * 0.5 * (detail + 1.0) * smoothstep(0.004, 0.012, -sd), 0.0)

    # rim: a ridge just outside, larger ahead of the toe (push-off) and behind the heel
    wr = 2.5 * depth + 0.01 + soften
    o = np.maximum(sd, 0.0) / (wr / 3.0)
    bump = o * np.exp(1.0 - o) * (sd > -0.002)
    L = max(w.get("length", 0.3), 1e-3)
    ahead = 1.0 + 0.6 * smoothstep(0.2, 0.55, u / L) + 0.25 * smoothstep(0.2, 0.55, -u / L)
    # crumbs: the rim breaks into small avalanches and clods, at several sizes
    crumbs = 0.45 * noise(X, Z, 0.03, seed + 33) + 0.3 * noise(X, Z, 0.011, seed + 34) \
        + 0.2 * noise(X, Z, 0.004, seed + 35)
    bump = bump * ahead * np.clip(1.0 + crumbs, 0.2, None)
    vol_pit = float(pit.sum())
    vol_bump = float(bump.sum())
    rim = bump * (ground["rim"] * vol_pit / vol_bump) * rim_keep if vol_bump > 0 else bump * 0.0
    turned = np.clip(inside + 1.5 * bump / max(bump.max(), 1e-9), 0.0, 1.0) * (1.0 - 0.8 * a)
    return {"pit": pit, "rim": rim, "inside": inside, "turned": turned}
