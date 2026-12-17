"""Where traces go, and why: the ways people, animals and machines take.

A way is a line on the ground in metres (x east, z north) with what uses it:

    {"name", "kind": footpath | street | track | crawler | none,
     "line": [[x, z], ...], "width": metres (streets: wall to wall),
     "walkers": [{"kind", "count", "age": [lo, hi], "single_file": bool,
                  "spread": metres}],
     "age": 0..1}

Across open land a way follows least effort: Tobler's hiking function
(Tobler 1993: speed 6 exp(-3.5 |slope + 0.05|) km/h) on the land's 1 m
heights, with scree and bare rock made dearer, the way people and pack
animals pick a line up a wash. A machine as large as a sandcrawler takes the
gentlest line and turns slowly (`gentle`, `turn`).

feet(way, walker, recipe, seed) puts each foot down along the line: step,
stride, step width, toe-out and a little wander, all from the walker's row
of traces.json, and every random number from the seed and the place.
"""
import heapq
import math

import numpy as np

from field import noise, rand


# ---------------------------------------------------------------- lines

def resample(line, step):
    """Points every `step` metres along a polyline, with their headings."""
    p = np.asarray(line, np.float64)
    seg = np.hypot(*(p[1:] - p[:-1]).T)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    if s[-1] <= 0:
        return p[:1], np.zeros(1), s[:1]
    t = np.arange(0.0, s[-1], step)
    x = np.interp(t, s, p[:, 0])
    z = np.interp(t, s, p[:, 1])
    hx = np.gradient(x)
    hz = np.gradient(z)
    return np.stack([x, z], 1), np.arctan2(hz, hx), t


def chaikin(line, rounds=3):
    p = np.asarray(line, np.float64)
    for _ in range(rounds):
        q = 0.75 * p[:-1] + 0.25 * p[1:]
        r = 0.25 * p[:-1] + 0.75 * p[1:]
        p = np.concatenate([p[:1], np.stack([q, r], 1).reshape(-1, 2), p[-1:]])
    return p


def length(line):
    p = np.asarray(line, np.float64)
    return float(np.hypot(*(p[1:] - p[:-1]).T).sum())


# ---------------------------------------------------------------- least effort

def tobler(slope):
    """Walking speed in m/s on a slope (rise over run, signed, uphill +)."""
    return 6.0 * np.exp(-3.5 * np.abs(slope + 0.05)) / 3.6


def route(height, x0, z1, cell, a, b, dear=None, gentle=1.0, step=2):
    """Least-time line from a to b over a height grid (row 0 north).

    height: 2-D metres; (x0, z1) the north-west corner sample; cell metres.
    dear: optional grid of extra cost factors (1 = none). gentle > 1 punishes
    slope harder (machines). step: work on every step-th sample."""
    h = height[::step, ::step]
    c = cell * step
    extra = None if dear is None else dear[::step, ::step]
    rows, cols = h.shape

    def rc(p):
        return (int(round((z1 - p[1]) / c)), int(round((p[0] - x0) / c)))

    start, goal = rc(a), rc(b)
    for r_, c_ in (start, goal):
        if not (0 <= r_ < rows and 0 <= c_ < cols):
            raise ValueError(f"route end outside the height window: {a} {b}")
    best = np.full(h.shape, np.inf)
    came = np.full(h.shape + (2,), -1, np.int32)
    best[start] = 0.0
    heap = [(0.0, start)]
    nbrs = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
    while heap:
        t, (r, q) = heapq.heappop(heap)
        if (r, q) == goal:
            break
        if t > best[r, q]:
            continue
        for dr, dq in nbrs:
            rr, qq = r + dr, q + dq
            if not (0 <= rr < rows and 0 <= qq < cols):
                continue
            run = c * (1.4142135 if dr and dq else 1.0)
            slope = (h[rr, qq] - h[r, q]) / run
            v = tobler(slope * gentle)
            cost = run / v
            if extra is not None:
                cost *= 0.5 * (extra[r, q] + extra[rr, qq])
            nt = t + cost
            if nt < best[rr, qq]:
                best[rr, qq] = nt
                came[rr, qq] = (r, q)
                heapq.heappush(heap, (nt, (rr, qq)))
    path = [goal]
    while path[-1] != start:
        r, q = came[path[-1]]
        if r < 0:
            raise ValueError("no route")
        path.append((int(r), int(q)))
    path.reverse()
    return [[x0 + q * c, z1 - r * c] for r, q in path]


# ---------------------------------------------------------------- feet

def feet(way, walker_use, walkers, seed, key=0):
    """Every print one kind of walker leaves along a way.

    Returns a list of dicts: x, z, heading, side, age, hind, kind."""
    kind = walker_use["kind"]
    w = walkers[kind]
    out = []
    count = int(walker_use.get("count", 1))
    lo, hi = walker_use.get("age", [0.0, 0.0])
    spread = float(walker_use.get("spread", 0.0))
    single = bool(walker_use.get("single_file", False))
    line = way["line"]
    for n in range(count):
        r = rand(key * 1000 + n, seed, 8)
        age = lo + (hi - lo) * (n / max(count - 1, 1) if count > 1 else r[0])
        # each walker keeps a lane across the way; single file keeps them on one
        lane = 0.0 if single else (r[1] - 0.5) * spread
        back = r[2] < 0.5 and not walker_use.get("one_way", False)
        pts = line[::-1] if back else line
        if kind in ("human_boot", "jawa", "tusken"):
            out += _biped(pts, w, kind, lane, age, seed + 17 * n + key, r)
        else:
            out += _quadruped(pts, w, kind, lane, age, seed + 17 * n + key, r)
    return out


def _biped(line, w, kind, lane, age, seed, r):
    step = w["step"] * (0.94 + 0.08 * r[3])
    pts, head, s = resample(line, step)
    prints = []
    side = 1 if r[4] < 0.5 else -1
    for i, ((x, z), hd) in enumerate(zip(pts, head)):
        wander = 0.35 * noise(np.array(s[i]), np.array(seed * 0.37), 6.0, seed)
        off = lane + float(wander) + side * 0.5 * w["step_width"]
        nx, nz = -math.sin(hd), math.cos(hd)  # left of travel
        j = rand(i, seed, 3)
        prints.append({
            "kind": kind, "x": x + nx * off + (j[0] - 0.5) * w["jitter"],
            "z": z + nz * off + (j[1] - 0.5) * w["jitter"],
            "heading": hd + side * math.radians(w["toe_out"]) + (j[2] - 0.5) * 0.12,
            "side": side, "age": age, "hind": False})
        side = -side
    return prints


def _quadruped(line, w, kind, lane, age, seed, r):
    """A walk: each side's hind foot falls on or just behind its forefoot."""
    stride = w["stride"] * (0.93 + 0.1 * r[3])
    pts, head, s = resample(line, stride / 2.0)
    prints = []
    side = 1 if r[4] < 0.5 else -1
    gauge = w["gauge"]
    toe_in = math.radians(-8.0) if kind == "dewback" else 0.0
    for i, ((x, z), hd) in enumerate(zip(pts, head)):
        wander = 0.25 * noise(np.array(s[i]), np.array(seed * 0.29), 8.0, seed)
        nx, nz = -math.sin(hd), math.cos(hd)
        for hind, back in ((False, 0.0), (True, 0.12 * stride)):
            j = rand(i * 2 + hind, seed, 3)
            off = lane + float(wander) + side * 0.5 * gauge * (0.9 if hind else 1.0)
            prints.append({
                "kind": kind,
                "x": x + nx * off - math.cos(hd) * back + (j[0] - 0.5) * w["jitter"],
                "z": z + nz * off - math.sin(hd) * back + (j[1] - 0.5) * w["jitter"],
                "heading": hd + side * toe_in + (j[2] - 0.5) * 0.15,
                "side": side, "age": age, "hind": hind and kind == "bantha"})
        side = -side
    return prints
