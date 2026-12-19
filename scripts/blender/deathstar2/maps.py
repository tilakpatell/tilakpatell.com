# The second Death Star's maps, painted from its shape (shape.py), seeded:
#
#   hull_{bc,n,orm,e}.png   the finished plating and the dish, equirect (u east,
#                           v south), at SIZE x SIZE/2 and every halving to 2048
#   frame_*.png, lit_*.png  the skeleton's two tiled sets: the girders and decks'
#                           gunmetal, and the decks' lit facades (rows of tiny
#                           windows); 2048 and 1024
#
#   python maps.py <out folder> [size=8192]
#
# The plating is no grid. The hull is cut into latitude zones and bands, every
# band into sectors of its own width at its own offset (so no meridian runs
# from band to band), and every sector split again and again at engineered
# fractions down to panels of a few centimetres a side on a hull of ten metres
# (each its own grey between #6e7378 and #969ca2, its own roughness and metal
# in 0.38-0.72, some of them raised blocks, recesses, vents, fine-tiled or lit
# city blocks), the seams deeper and wider the older the cut. The height those
# make is the normal map. The dish has its own plan: rings and sectors about
# its axis, dark radial ribs, its conduits, its eight tributary lenses.
#
# ORM's green is the roughness over 0.75, the factor galaxy/models.js clamps a
# non-`asMade` ship's roughness to (the file says 0.75, so the clamp is a no-op).
import math, os, sys, time
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape  # noqa: E402

R = shape.R
ROUGH_FACTOR = 0.75
LO = np.array([0x6e, 0x73, 0x78]) / 255.0
HI = np.array([0x96, 0x9c, 0xa2]) / 255.0
WARM = np.array([1.0, 0.58, 0.24])
COOL = np.array([0.80, 0.90, 1.0])


# ── hashing and noise (uint32, wrapping) ──
def h32(x):
    x = np.asarray(x, dtype=np.uint32).copy()
    x ^= x >> np.uint32(16)
    x *= np.uint32(0x7FEB352D)
    x ^= x >> np.uint32(15)
    x *= np.uint32(0x846CA68B)
    x ^= x >> np.uint32(16)
    return x


def hmix(a, b):
    return h32(np.asarray(a, dtype=np.uint32) * np.uint32(0x9E3779B1) + np.asarray(b, dtype=np.uint32))


def unitf(h):
    return (h & np.uint32(0xFFFFFF)).astype(np.float32) / np.float32(16777216.0)


def vnoise(x, y, seed, px=None):
    """Value noise on the integer lattice, smooth; periodic in x with period px."""
    xi = np.floor(x).astype(np.int64)
    yi = np.floor(y).astype(np.int64)
    fx = (x - xi).astype(np.float32)
    fy = (y - yi).astype(np.float32)
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)

    def g(i, j):
        if px is not None:
            i = np.mod(i, px)
        return unitf(hmix(hmix(i.astype(np.uint32), j.astype(np.uint32)), seed))

    a = g(xi, yi)
    b = g(xi + 1, yi)
    c = g(xi, yi + 1)
    d = g(xi + 1, yi + 1)
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ── the hull's latitude lines: zones of bands, mirrored but not alike ──
def latitude_lines(rng):
    rim = math.degrees(shape.TRENCH_HALF)
    north, south = [rim], [-rim]
    for side, out in ((1, north), (-1, south)):
        a = rim
        k = 0
        while a < 83.0:
            a = min(83.0, a + rng.uniform(1.9, 4.3))
            out.append(side * a)
            k += 1
        for c in (85.5, 87.6, 89.2):
            out.append(side * c)
    lines = sorted(set(np.round(north + south, 4)))
    # every third or fourth line a zone line (the strongest)
    zone = set()
    for side_lines in ([x for x in lines if x > 0], [x for x in lines if x < 0][::-1]):
        k = 0
        step = int(rng.integers(3, 5))
        for i, x in enumerate(side_lines):
            k += 1
            if k >= step:
                zone.add(x)
                k = 0
                step = int(rng.integers(3, 5))
    return lines, zone


# ── a band's panels: sectors, then split and split again ──
SPLITS = np.array([0.5, 0.5, 1 / 3, 2 / 3, 0.25, 0.75, 0.4, 0.6], dtype=np.float32)
P_STOP = [0.0, 0.0, 0.0, 0.04, 0.09, 0.16, 0.27, 0.42, 0.6, 1.0]
SEAM = {-2: (0.030, 0.014), -1: (0.022, 0.010), 0: (0.017, 0.008), 1: (0.013, 0.0065), 2: (0.011, 0.0055), 3: (0.009, 0.0045)}


def seam_of(level):
    return SEAM.get(int(level), (0.008, 0.0038))


SEAM_W = np.array([seam_of(l)[0] for l in range(-2, 10)], np.float32)
SEAM_D = np.array([seam_of(l)[1] for l in range(-2, 10)], np.float32)


def subdivide(fx, fy, wm, hm, seed_id, depth=9, min_size=0.032, calm=None):
    """Split the unit square again and again; per texel: leaf id, its rect, the
    level each of its four edges was cut at, the depth it stopped at."""
    shp = fx.shape
    x0 = np.zeros(shp, np.float32); x1 = np.ones(shp, np.float32)
    y0 = np.zeros(shp, np.float32); y1 = np.ones(shp, np.float32)
    lx0 = np.zeros(shp, np.int8); lx1 = np.zeros(shp, np.int8)
    ly0 = np.full(shp, -1, np.int8); ly1 = np.full(shp, -1, np.int8)
    ids = seed_id.astype(np.uint32)
    done = np.zeros(shp, bool)
    dep = np.zeros(shp, np.int8)
    for d in range(depth):
        w = (x1 - x0) * wm
        h = (y1 - y0) * hm
        r0 = unitf(hmix(ids, 11 + d))
        r1 = unitf(hmix(ids, 23 + d))
        r2 = hmix(ids, 37 + d)
        p = P_STOP[min(d, len(P_STOP) - 1)]
        if calm is not None:
            # a calm sector keeps big plates: it stops far sooner
            p = np.where(calm & (d >= 2), np.maximum(p, 0.5), p)
        stop = done | (np.maximum(w, h) < min_size * 2) | (r0 < p)
        # along the longer side mostly; a square goes either way
        along_x = np.where(w > h * 1.6, True, np.where(h > w * 1.6, False, r1 < 0.5))
        frac = SPLITS[(r2 % np.uint32(len(SPLITS))).astype(np.int64)]
        sx = x0 + frac * (x1 - x0)
        sy = y0 + frac * (y1 - y0)
        go = ~stop
        cx = go & along_x
        cy = go & ~along_x
        right = cx & (fx >= sx)
        left = cx & (fx < sx)
        up = cy & (fy >= sy)
        down = cy & (fy < sy)
        lv = np.int8(d + 1)
        x0 = np.where(right, sx, x0); lx0 = np.where(right, lv, lx0)
        x1 = np.where(left, sx, x1); lx1 = np.where(left, lv, lx1)
        y0 = np.where(up, sy, y0); ly0 = np.where(up, lv, ly0)
        y1 = np.where(down, sy, y1); ly1 = np.where(down, lv, ly1)
        child = (right | up).astype(np.uint32)
        ids = np.where(go, hmix(ids, child + np.uint32(2 * d + 101)), ids)
        dep = np.where(go, np.int8(d + 1), dep)
        done = stop
    return ids, (x0, x1, y0, y1), (lx0, lx1, ly0, ly1), dep


def seams(fx, fy, wm, hm, rect, levels):
    """Groove depth (units, positive), and how much of a seam (0..1) a texel is."""
    x0, x1, y0, y1 = rect
    depth = np.zeros(fx.shape, np.float32)
    amount = np.zeros(fx.shape, np.float32)
    for dist, lv in (((fx - x0) * wm, levels[0]), ((x1 - fx) * wm, levels[1]), ((fy - y0) * hm, levels[2]), ((y1 - fy) * hm, levels[3])):
        width = SEAM_W[np.clip(lv.astype(np.int64) + 2, 0, 11)]
        deep = SEAM_D[np.clip(lv.astype(np.int64) + 2, 0, 11)]
        k = 1 - smoothstep(0.0, width * 0.5, dist)
        depth = np.maximum(depth, deep * k)
        amount = np.maximum(amount, k * np.clip(deep / 0.01, 0.35, 1.2))
    return depth, np.clip(amount, 0, 1)


def leaf_look(ids, fx, fy, rect, wm, hm, X, Y, seed):
    """A leaf panel's kind and what it adds: tone, height, roughness, metal, lights."""
    x0, x1, y0, y1 = rect
    kind = unitf(hmix(ids, 501 + seed))
    tone = unitf(hmix(ids, 502 + seed)) - 0.5
    rough = 0.55 + (unitf(hmix(ids, 503 + seed)) - 0.5) * 0.24
    metal = 0.52 + (unitf(hmix(ids, 504 + seed)) - 0.5) * 0.22
    lift = np.zeros(fx.shape, np.float32)
    emis = np.zeros(fx.shape + (3,), np.float32)
    dark = np.zeros(fx.shape, np.float32)
    # local metric coordinates inside the leaf
    lx = (fx - x0) * wm
    ly = (fy - y0) * hm
    lw = (x1 - x0) * wm
    lh = (y1 - y0) * hm
    small = np.minimum(lw, lh)
    raised = (kind < 0.08) & (small > 0.06)
    recess = (kind >= 0.08) & (kind < 0.14)
    fine = (kind >= 0.14) & (kind < 0.30)
    city = (kind >= 0.30) & (kind < 0.345) & (small > 0.05)
    vent = (kind >= 0.345) & (kind < 0.37)
    lift += np.where(raised, 0.008, 0.0) - np.where(recess, 0.009, 0.0)
    dark += np.where(recess, 0.12, 0.0)
    rough = rough + np.where(recess, 0.08, 0.0)
    # fine-tiled: a small grid of its own inside the panel
    period = 0.035 + 0.04 * unitf(hmix(ids, 505 + seed))
    gx = np.abs(((lx / period) % 1.0) - 0.5) * period
    gy = np.abs(((ly / (period * 0.8)) % 1.0) - 0.5) * period * 0.8
    g = np.minimum(period * 0.5 - gx, period * 0.4 - gy)
    tile = 1 - smoothstep(0.0, 0.004, g)
    sub = unitf(hmix(hmix(ids, np.floor(lx / period).astype(np.uint32)), np.floor(ly / (period * 0.8)).astype(np.uint32))) - 0.5
    lift -= np.where(fine, tile * 0.0025, 0)
    tone = tone + np.where(fine, sub * 0.35 - 0.12, 0)
    # vents: parallel slots along the panel's long side
    slot = np.where(lw > lh, np.abs(((ly / 0.018) % 1.0) - 0.5), np.abs(((lx / 0.018) % 1.0) - 0.5))
    lift -= np.where(vent, smoothstep(0.25, 0.1, slot) * 0.004, 0)
    dark += np.where(vent, 0.1, 0)
    # city blocks: rows of tiny windows, some lit, in runs
    wx, wy = 0.026, 0.021
    cxi = np.floor(lx / wx).astype(np.int64)
    cyi = np.floor(ly / wy).astype(np.int64)
    ox = (lx / wx) % 1.0
    oy = (ly / wy) % 1.0
    win = (np.abs(ox - 0.5) < 0.24) & (np.abs(oy - 0.5) < 0.2)
    run = unitf(hmix(hmix(ids, (cxi // 5).astype(np.uint32)), cyi.astype(np.uint32)))
    each = unitf(hmix(hmix(ids, cxi.astype(np.uint32) + np.uint32(7)), cyi.astype(np.uint32)))
    lit = city & win & (run < 0.42) & (each < 0.82)
    warm = unitf(hmix(hmix(ids, (cxi // 5).astype(np.uint32)), cyi.astype(np.uint32) + np.uint32(99))) < 0.55
    bright = 0.55 + 0.45 * each
    col = np.where(warm[..., None], WARM, COOL) * bright[..., None]
    emis += np.where(lit[..., None], col, 0)
    dark += np.where(city & win, 0.25, 0)
    lift -= np.where(city & win, 0.002, 0)
    # greebles: tiny raised blocks of many sizes, scattered (no grid of them)
    for gq, dens, hgt in ((0.05, 0.10, 0.0026), (0.028, 0.07, 0.0018)):
        gxi = np.floor(lx / gq).astype(np.int64)
        gyi = np.floor(ly / gq).astype(np.int64)
        gh = hmix(hmix(ids, gxi.astype(np.uint32) + np.uint32(int(gq * 1000))), gyi.astype(np.uint32))
        cx_ = 0.2 + 0.6 * unitf(hmix(gh, 2))
        cy_ = 0.2 + 0.6 * unitf(hmix(gh, 3))
        hw = 0.08 + 0.3 * unitf(hmix(gh, 4))
        hh_ = 0.06 + 0.25 * unitf(hmix(gh, 5))
        gin = (np.abs((lx / gq) % 1.0 - cx_) < hw) & (np.abs((ly / gq) % 1.0 - cy_) < hh_)
        bump = gin & (unitf(gh) < dens) & ~city
        lift += np.where(bump, hgt, 0)
        tone = tone + np.where(bump, (unitf(hmix(gh, 1)) - 0.5) * 0.22, 0)
    return tone, lift, dark, rough, metal, emis


def paint_band(lat_a, lat_b, level, rows, W, H, rng_band, mask_info, seed):
    """Paint the rows of one band (lat_a..lat_b, degrees) at width W."""
    lat = np.radians(0.5 * 180 - (rows + 0.5) * 180 / H)  # row centres
    lon = np.radians(-180 + (np.arange(W) + 0.5) * 360 / W)
    LAT = lat[:, None] * np.ones((1, W), np.float32)
    LON = lon[None, :] * np.ones((len(rows), 1), np.float32)
    cosl = np.maximum(np.cos(LAT), 0.02)
    a, b = math.radians(lat_a), math.radians(lat_b)
    hm = R * (b - a)
    fy = ((LAT - a) / (b - a)).astype(np.float32)
    polar = abs(lat_a) > 84.9 or abs(lat_b) > 84.9
    # sectors, each band its own count, widths and offset
    mid = 0.5 * (a + b)
    target = rng_band.uniform(1.3, 3.1) if not polar else 1.0
    n = max(6, int(round(2 * math.pi * R * math.cos(mid) / target)))
    weights = rng_band.uniform(0.55, 1.45, n)
    bounds = np.concatenate([[0], np.cumsum(weights) / weights.sum()]) * 2 * math.pi
    off = rng_band.uniform(0, 2 * math.pi)
    lam = np.mod(LON - off, 2 * math.pi)
    k = np.clip(np.searchsorted(bounds, lam, side='right') - 1, 0, n - 1)
    s0 = bounds[k]
    s1 = bounds[k + 1]
    fx = ((lam - s0) / (s1 - s0)).astype(np.float32)
    wm = ((s1 - s0) * R * cosl).astype(np.float32)
    band_id = hmix(np.uint32(int(abs(lat_a) * 1000) + (0 if lat_a > 0 else 77777)), np.uint32(seed))
    sid = hmix(band_id, k.astype(np.uint32))
    calm = unitf(hmix(sid, 77)) < 0.22
    ids, rect, levels, dep = subdivide(fx, fy, wm, np.float32(hm), sid, calm=calm)
    # the band's own top and bottom edges are latitude lines: zone or band
    lv_a = -2 if level[0] else -1
    lv_b = -2 if level[1] else -1
    levels = (levels[0], levels[1], np.where(rect[2] == 0, np.int8(lv_a), levels[2]), np.where(rect[3] == 1, np.int8(lv_b), levels[3]))
    groove, seam_amt = seams(fx, fy, wm, np.float32(hm), rect, levels)
    X = LON * R * cosl
    Y = LAT * R
    tone, lift, dark, rough, metal, emis = leaf_look(ids, fx, fy, rect, wm, np.float32(hm), X, Y, seed)
    sector_tone = unitf(hmix(sid, 9)) - 0.5
    band_tone = unitf(hmix(band_id, 5)) - 0.5
    return dict(occl=np.zeros(LAT.shape, np.float32), LAT=LAT, LON=LON, X=X, Y=Y, ids=ids, tone=tone * 0.17 + sector_tone * 0.26 + band_tone * 0.14, lift=lift - groove, dark=dark, seam=seam_amt,
                rough=rough, metal=metal, emis=emis, cosl=cosl)


def dish_overlay(LAT, LON, out, seed):
    """The superlaser's bowl and lip, painted in place (texels whose direction
    is inside the rim): rings and sectors about its axis, its ribs, conduits,
    lenses; the rim-plane projection build.py gives the bowl's UVs."""
    e1, e2, d = shape.dish_frame()
    v = shape.dir_of(LAT.astype(np.float64), LON.astype(np.float64))
    cosa = v @ d
    ang = np.arccos(np.clip(cosa, -1, 1))
    rho, lip = shape.DISH_RHO, shape.DISH_LIP
    near = ang < rho + lip + math.radians(3.0)
    if not near.any():
        return
    a_rim = R * math.sin(rho)
    s = np.tan(np.minimum(ang, 1.2)) / math.tan(rho)
    th = np.arctan2(v @ e2, v @ e1)
    bowl = ang < rho
    lipz = (ang >= rho) & (ang < rho + lip)
    ring = (ang >= rho + lip) & near
    # rings of the bowl
    edges = np.array([0, 0.10, 0.16, 0.26, 0.37, 0.48, 0.59, 0.70, 0.80, 0.89, 0.96, 1.0])
    ri = np.clip(np.searchsorted(edges, s, side='right') - 1, 0, len(edges) - 2)
    per = np.array([8, 8, 16, 16, 24, 24, 32, 32, 40, 40, 48])[ri]
    tf = np.mod(th / (2 * np.pi) + 0.5, 1.0)
    si = np.floor(tf * per).astype(np.int64)
    fx = (tf * per - si).astype(np.float32)
    fy = ((s - edges[ri]) / (edges[ri + 1] - edges[ri])).astype(np.float32)
    wm = (2 * np.pi * a_rim * s / per).astype(np.float32)
    hm = ((edges[ri + 1] - edges[ri]) * a_rim).astype(np.float32)
    sid = hmix(hmix(ri.astype(np.uint32), si.astype(np.uint32)), np.uint32(seed + 4242))
    ids, rect, levels, dep = subdivide(fx, fy, np.maximum(wm, 0.01), hm, sid, depth=4, min_size=0.07)
    groove, seam_amt = seams(fx, fy, np.maximum(wm, 0.01), hm, rect, levels)
    tone = (unitf(hmix(ids, 3)) - 0.5) * 0.5 - 0.22
    rough = 0.48 + (unitf(hmix(ids, 4)) - 0.5) * 0.2
    metal = 0.62 + (unitf(hmix(ids, 6)) - 0.5) * 0.16
    lift = -groove
    emis = np.zeros(LAT.shape + (3,), np.float32)
    dark = np.zeros(LAT.shape, np.float32)
    r_m = a_rim * s  # metres out from the axis on the rim plane
    # the eight radial ribs (geometry; their tops read these texels) and sixteen minor ones
    for count, width, amount in ((8, 0.075, 0.30), (16, 0.03, 0.18)):
        dth = np.abs(np.mod(th * count / (2 * np.pi) + 0.5, 1.0) - 0.5) * (2 * np.pi / count)
        rib = (1 - smoothstep(width * 0.4, width * 0.6, dth * r_m)) * ((s > 0.17) & (s < 0.975))
        dark = np.maximum(dark, rib * amount)
        lift += rib * 0.004 * (amount > 0.4)
    # conduits: concentric rings
    for sc in (0.33, 0.52, 0.74, 0.93):
        dist = np.abs(s - sc) * a_rim
        c = 1 - smoothstep(0.018, 0.03, dist)
        dark = np.maximum(dark, c * 0.32)
        lift += c * 0.003
        # their small lights
        lit = (c > 0.5) & (unitf(hmix(np.floor(th * 600).astype(np.int64).astype(np.uint32), np.uint32(int(sc * 100)))) < 0.035)
        emis += np.where(lit[..., None], COOL * 0.35, 0)
    # the eight tributary lenses, between the ribs
    for k in range(8):
        tk = (k + 0.5) * 2 * np.pi / 8 - np.pi
        px = 0.62 * a_rim * math.cos(tk)
        py = 0.62 * a_rim * math.sin(tk)
        dx = r_m * np.cos(th) - px
        dy = r_m * np.sin(th) - py
        rr = np.sqrt(dx * dx + dy * dy)
        lens = 1 - smoothstep(0.09, 0.11, rr)
        rim_ = (1 - smoothstep(0.012, 0.02, np.abs(rr - 0.13)))
        dark = np.maximum(dark, lens * 0.5 + rim_ * 0.22)
    # the focusing lens at the middle
    cen = 1 - smoothstep(0.08, 0.1, s)
    dark = np.maximum(dark, cen * 0.6 * (1 - smoothstep(0.03, 0.05, s)))
    dark = np.maximum(dark, (1 - smoothstep(0.01, 0.02, np.abs(s - 0.115) * a_rim)) * 0.5)
    # the lip: radial blocks, light, a lit ring of small lights at its foot
    lip_th = np.floor(tf * 144)
    lip_tone = unitf(hmix(lip_th.astype(np.uint32), np.uint32(77))) - 0.5
    lip_seam = 1 - smoothstep(0.0, 0.08, np.abs((tf * 144) % 1.0 - 0.5) * -1 + 0.5)
    # the concentric plating round the dish
    rr2 = (ang - rho - lip) / math.radians(3.0)
    ring_k = np.floor(rr2 * 4)
    ring_th = np.floor(tf * (96 + 24 * ring_k))
    ring_id = hmix(ring_k.astype(np.int64).astype(np.uint32), ring_th.astype(np.uint32))
    ring_tone = unitf(hmix(ring_id, 3)) - 0.5
    ring_line = np.maximum(1 - smoothstep(0.0, 0.07, np.abs((rr2 * 4) % 1.0 - 0.5) * -1 + 0.5), 1 - smoothstep(0.0, 0.06, np.abs((tf * (96 + 24 * ring_k)) % 1.0 - 0.5) * -1 + 0.5))
    # write it in
    def put(mask, key, val):
        out[key] = np.where(mask, val, out[key])

    put(bowl, 'tone', tone)
    put(bowl, 'lift', lift)
    put(bowl, 'rough', rough)
    put(bowl, 'metal', metal)
    put(bowl, 'dark', dark)
    put(bowl, 'seam', seam_amt)
    put(bowl, 'occl', 0.38 * (1 - np.clip(s, 0, 1)) ** 1.3 + 0.12)
    out['emis'] = np.where(bowl[..., None], emis, out['emis'])
    put(lipz, 'tone', lip_tone * 0.4 + 0.1)
    put(lipz, 'lift', -lip_seam * 0.006)
    put(lipz, 'seam', lip_seam * 0.6)
    put(lipz, 'dark', np.zeros_like(dark))
    out['emis'] = np.where(lipz[..., None], 0, out['emis'])
    put(ring, 'tone', ring_tone * 0.45)
    put(ring, 'lift', -ring_line * 0.004)
    put(ring, 'seam', ring_line * 0.5)
    put(ring, 'dark', np.zeros_like(dark))
    out['emis'] = np.where(ring[..., None], 0, out['emis'])


def hull_maps(W, seed=1983):
    H = W // 2
    t0 = time.time()
    rng = np.random.default_rng(seed)
    lines, zone = latitude_lines(rng)
    m = shape.masks()
    # (cells to the open, on the finished plating: its edge is worked on)
    to_gap = shape.distance_cells(m['gap'], 12)
    tone = np.zeros((H, W), np.float32)
    lift = np.zeros((H, W), np.float32)
    dark = np.zeros((H, W), np.float32)
    seam = np.zeros((H, W), np.float32)
    occl = np.zeros((H, W), np.float32)
    rough = np.zeros((H, W), np.float32)
    metal = np.zeros((H, W), np.float32)
    emis = np.zeros((H, W, 3), np.float32)
    lat_rows = 90 - (np.arange(H) + 0.5) * 180 / H
    trench_deg = math.degrees(shape.TRENCH_HALF)
    bands = [(-90.0, lines[0])] + list(zip(lines[:-1], lines[1:])) + [(lines[-1], 90.0)]
    for i, (a, b) in enumerate(bands):
        rows = np.nonzero((lat_rows >= a) & (lat_rows < b))[0]
        if not len(rows):
            continue
        if a < 0 < b:  # the trench's rows: plain dark metal (build.py lights its walls)
            tone[rows] = -0.6
            rough[rows] = 0.6
            metal[rows] = 0.55
            continue
        for r0 in range(0, len(rows), 96):
            rr = rows[r0:r0 + 96]
            # (every chunk of a band cuts its sectors alike: the same rng, afresh)
            o = paint_band(a, b, (a in zone, b in zone), rr, W, H, np.random.default_rng(seed * 1000 + i), m, seed)
            dish_overlay(o['LAT'], o['LON'], o, seed)
            tone[rr], lift[rr], dark[rr], seam[rr] = o['tone'], o['lift'], o['dark'], o['seam']
            rough[rr], metal[rr], emis[rr], occl[rr] = o['rough'], o['metal'], o['emis'], o['occl']
        print(f'  band {i + 1}/{len(bands)} {a:.1f}..{b:.1f}  {time.time() - t0:.0f}s', flush=True)
    # ── weathering, lights, the worked edge ──
    lat = np.radians(lat_rows)[:, None]
    lon = np.radians(-180 + (np.arange(W) + 0.5) * 360 / W)[None, :]
    cosl = np.maximum(np.cos(lat), 0.05)
    Xc = (lon / (2 * np.pi) + 0.5)  # 0..1 round
    big = vnoise(Xc * 40, lat * R / 1.6, 11, px=40)
    mid = vnoise(Xc * 160, lat * R / 0.4, 12, px=160)
    streak = vnoise(Xc * 900, lat * R / 1.2, 13, px=900)
    weather = (big - 0.5) * 0.10 + (mid - 0.5) * 0.06 + (streak - 0.5) * 0.05
    # where the plating meets the open: the cell each texel is in
    ci = np.clip(((lat_rows + 90) / shape.CELL).astype(int), 0, shape.NLAT - 1)
    cj = np.clip(((np.degrees(lon[0]) + 180) / shape.CELL).astype(int), 0, shape.NLON - 1)
    edge = to_gap[ci][:, cj].astype(np.float32)
    worked = np.clip(1 - edge / 4.0, 0, 1)  # 1 at the edge, 0 four cells in
    # scattered lights, in clusters: thousands of points, none of them big
    clus = vnoise(Xc * 70, lat * R / 0.9, 21, px=70)
    clus = smoothstep(0.55, 0.95, clus) ** 2
    yy, xx = np.mgrid[0:H, 0:W]
    hh = unitf(hmix(hmix(xx.astype(np.uint32), yy.astype(np.uint32)), np.uint32(seed)))
    p = 0.0016 * clus + 0.00006 + 0.004 * worked * (edge > 0)
    p *= (np.abs(lat_rows)[:, None] < 86)
    pt = hh < p
    warm = unitf(hmix(hmix(xx.astype(np.uint32), yy.astype(np.uint32)), np.uint32(seed + 5))) < np.where(worked > 0.2, 0.25, 0.6)
    lum = 0.5 + 0.5 * unitf(hmix(hmix(xx.astype(np.uint32), yy.astype(np.uint32)), np.uint32(seed + 6)))
    emis += np.where(pt[..., None], np.where(warm[..., None], WARM, COOL) * lum[..., None], 0)
    # the trench's rims: a row of small lights along each lip
    for rim in (trench_deg, -trench_deg):
        rr = np.abs(lat_rows - rim * 1.35) < (180 / H) * 0.6
        dots = (np.mod(np.arange(W), 7) == 0) & (unitf(h32(np.arange(W).astype(np.uint32) + np.uint32(9 if rim > 0 else 19))) < 0.7)
        emis[rr] += np.where(dots[None, :, None], WARM * 0.8, 0)
    del xx, yy, hh
    # ── colour ──
    t = np.clip(0.5 + tone + weather, 0, 1)
    base = LO[None, None, :] + (HI - LO)[None, None, :] * t[..., None]
    hue = (unitf(hmix(np.floor(Xc * 300).astype(np.int64).astype(np.uint32), np.floor(lat * R / 0.5 + 400).astype(np.int64).astype(np.uint32))) - 0.5)
    base[..., 0] += hue * 0.012
    base[..., 2] -= hue * 0.012
    shade = 1 - 0.42 * seam - dark - 0.12 * worked * (edge > 0)
    bc = np.clip(base * shade[..., None], 0, 1)
    # ── ORM ──
    ao = np.clip(1 - 0.45 * seam - 0.3 * dark - 0.1 * worked * (edge > 0) - occl, 0.2, 1)
    rgh = np.clip(rough + 0.12 * seam + weather * 0.4, 0.38, 0.72)
    met = np.clip(metal - 0.1 * seam, 0.38, 0.72)
    orm = np.stack([ao, rgh / ROUGH_FACTOR, met], axis=-1)
    print(f'  hull painted {time.time() - t0:.0f}s', flush=True)
    return bc, lift + weather * 0.0006, orm, np.clip(emis, 0, 1), cosl


def normal_from_height(h, cosl, scale=1.0, strength=1.0):
    """Tangent-space normal (glTF: x east, y north) from a height field in units."""
    H, W = h.shape
    tw = np.maximum(2 * np.pi * R * cosl / W, np.pi * R / H * 0.15)
    th = np.pi * R / H
    gx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) / (2 * tw)
    up = np.vstack([h[:1], h[:-1]])
    dn = np.vstack([h[1:], h[-1:]])
    gy = (up - dn) / (2 * th)
    n = np.stack([-gx * strength, -gy * strength, np.ones_like(h)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def to_img(a, srgb_in=True):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def down_emis(e, f):
    H, W, _ = e.shape
    b = e.reshape(H // f, f, W // f, f, 3)
    return 0.45 * b.mean(axis=(1, 3)) * (f * 0.7) + 0.55 * b.max(axis=(1, 3))


def write_hull(out, W):
    bc, height, orm, emis, cosl = hull_maps(W)
    sizes = [W]
    while sizes[-1] > 2048:
        sizes.append(sizes[-1] // 2)
    for s in sizes:
        f = W // s
        if f == 1:
            b, o, e, hh, cl = bc, orm, emis, height, cosl
        else:
            b = bc.reshape(s // 2, f, s, f, 3).mean(axis=(1, 3))
            o = orm.reshape(s // 2, f, s, f, 3).mean(axis=(1, 3))
            e = np.clip(down_emis(emis, f), 0, 1)
            hh = height.reshape(s // 2, f, s, f).mean(axis=(1, 3))
            cl = np.maximum(np.cos(np.radians(90 - (np.arange(s // 2) + 0.5) * 180 / (s // 2))), 0.05)[:, None]
        n = normal_from_height(hh, cl, strength=1.0)
        to_img(b).save(os.path.join(out, f'hull_bc_{s}.png'))
        to_img(n).save(os.path.join(out, f'hull_n_{s}.png'))
        to_img(o).save(os.path.join(out, f'hull_orm_{s}.png'))
        to_img(e).save(os.path.join(out, f'hull_e_{s}.png'))
        print(f'  wrote hull maps at {s}', flush=True)


# ── the skeleton's tiled sets ──
def tiled_frame(S, seed=7):
    """Gunmetal for the girders, decks and terraces: 2 x 2 units a tile."""
    span = 2.0
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    X = (xx + 0.5) / S * span
    Y = (yy + 0.5) / S * span
    cell = 0.5
    ci = np.floor(X / cell).astype(np.int64)
    cj = np.floor(Y / cell).astype(np.int64)
    fx = (X / cell - ci).astype(np.float32)
    fy = (Y / cell - cj).astype(np.float32)
    sid = hmix(hmix(ci.astype(np.uint32), cj.astype(np.uint32)), np.uint32(seed))
    ids, rect, levels, dep = subdivide(fx, fy, np.float32(cell), np.float32(cell), sid, depth=6, min_size=0.03)
    groove, seam_amt = seams(fx, fy, np.float32(cell), np.float32(cell), rect, levels)
    tone = (unitf(hmix(ids, 3)) - 0.5)
    kind = unitf(hmix(ids, 4))
    lift = -groove * 0.45 + np.where(kind < 0.12, 0.004, 0) - np.where((kind > 0.12) & (kind < 0.2), 0.004, 0)
    # pipes across
    pipe = 1 - smoothstep(0.003, 0.006, np.abs(((Y / 0.11) % 1.0) - 0.5) * 0.11)
    pipe *= (vnoise(X / 0.3, np.floor(Y / 0.11), 5, px=int(span / 0.3 + 0.5)) > 0.55)
    lift += pipe * 0.003
    noise = vnoise(X / 0.15, Y / 0.15, 9, px=int(span / 0.15 + 0.5)) - 0.5
    g = 0.40 + tone * 0.10 + noise * 0.05
    bc = np.stack([g * 0.97, g * 0.99, g * 1.03], axis=-1) * (1 - 0.25 * seam_amt[..., None])
    bc[pipe > 0.5] *= 0.8
    rough = np.clip(0.62 + (unitf(hmix(ids, 5)) - 0.5) * 0.2 + 0.1 * seam_amt, 0.38, 0.85)
    metal = np.clip(0.5 + (unitf(hmix(ids, 6)) - 0.5) * 0.16, 0.38, 0.72)
    ao = np.clip(1 - 0.5 * seam_amt, 0.3, 1)
    orm = np.stack([ao, rough / ROUGH_FACTOR, metal], axis=-1)
    h = unitf(hmix(hmix(xx.astype(np.uint32), yy.astype(np.uint32)), np.uint32(seed + 1)))
    work = h < 0.00012 * (2048 / S) ** 2
    warm = unitf(hmix(hmix(xx.astype(np.uint32), yy.astype(np.uint32)), np.uint32(seed + 2))) < 0.6
    e = np.where(work[..., None], np.where(warm[..., None], WARM, COOL), 0).astype(np.float32)
    e = np.maximum(e, np.roll(e, 1, 0))
    e = np.maximum(e, np.roll(e, 1, 1))
    n = tiled_normal(lift, span / S)
    return bc, n, orm, e


def tiled_lit(S, seed=8):
    """The decks' facades: 1 x 1 unit a tile; rows of tiny windows, lit in runs."""
    span = 1.0
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    X = (xx + 0.5) / S * span
    Y = (yy + 0.5) / S * span
    wx, wy = 0.021, 0.03
    ci = np.floor(X / wx).astype(np.int64)
    cj = np.floor(Y / wy).astype(np.int64)
    ox = X / wx - ci
    oy = Y / wy - cj
    nx = int(round(span / wx))
    ci = np.mod(ci, nx)
    win = (np.abs(ox - 0.5) < 0.3) & (np.abs(oy - 0.55) < 0.17)
    runlen = 4 + (unitf(hmix(cj.astype(np.uint32), np.uint32(seed))) * 9).astype(np.int64)
    run = np.floor_divide(ci, runlen)
    r_on = unitf(hmix(hmix(run.astype(np.uint32), cj.astype(np.uint32)), np.uint32(seed + 1)))
    zone = vnoise(X / 0.25, Y / 0.4, seed + 3, px=4)
    lit = win & (r_on < 0.22 + 0.45 * zone) & (unitf(hmix(hmix(ci.astype(np.uint32), cj.astype(np.uint32)), np.uint32(seed + 2))) < 0.85)
    warm = unitf(hmix(hmix(run.astype(np.uint32), cj.astype(np.uint32)), np.uint32(seed + 4))) < 0.58
    lum = 0.45 + 0.55 * unitf(hmix(hmix(ci.astype(np.uint32), cj.astype(np.uint32)), np.uint32(seed + 5)))
    e = np.where(lit[..., None], np.where(warm[..., None], WARM, COOL) * lum[..., None], 0)
    # a bay here and there: a wider slot of light
    bay = (unitf(hmix(hmix((ci // 6).astype(np.uint32), (cj // 2).astype(np.uint32)), np.uint32(seed + 6))) < 0.025) & (np.abs(oy - 0.5) < 0.32)
    e = np.where(bay[..., None], WARM * 1.0, e)
    # pilasters and ledges
    pil = 1 - smoothstep(0.002, 0.004, np.abs(((X / 0.105) % 1.0) - 0.5) * 0.105 - 0.048)
    ledge = 1 - smoothstep(0.002, 0.004, np.abs(oy - 0.04) * wy)
    lift = -win.astype(np.float32) * 0.003 + pil * 0.002 + ledge * 0.002
    g = 0.16 + (vnoise(X / 0.2, Y / 0.2, seed + 7, px=5) - 0.5) * 0.06 + pil * 0.05 + ledge * 0.04
    bc = np.stack([g, g * 1.01, g * 1.04], axis=-1)
    bc = np.where(win[..., None], 0.06, bc)
    rough = np.where(win, 0.3, 0.6)
    metal = np.where(win, 0.2, 0.6)
    orm = np.stack([np.clip(1 - 0.3 * win.astype(np.float32), 0, 1), rough / ROUGH_FACTOR, metal], axis=-1)
    n = tiled_normal(lift.astype(np.float32), span / S)
    return bc, n, orm, np.clip(e, 0, 1)


def tiled_normal(h, texel):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * texel)
    gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * texel)
    n = np.stack([-gx, -gy, np.ones_like(h)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def write_tiled(out):
    for S in (2048, 1024):
        for name, fn in (('frame', tiled_frame), ('lit', tiled_lit)):
            bc, n, orm, e = fn(S)
            to_img(bc).save(os.path.join(out, f'{name}_bc_{S}.png'))
            to_img(n).save(os.path.join(out, f'{name}_n_{S}.png'))
            to_img(orm).save(os.path.join(out, f'{name}_orm_{S}.png'))
            to_img(e).save(os.path.join(out, f'{name}_e_{S}.png'))
        print(f'  wrote tiled sets at {S}', flush=True)


if __name__ == '__main__':
    out = sys.argv[1]
    W = int(sys.argv[2]) if len(sys.argv) > 2 else 8192
    what = sys.argv[3] if len(sys.argv) > 3 else 'all'
    os.makedirs(out, exist_ok=True)
    t = time.time()
    if what in ('all', 'tiled'):
        write_tiled(out)
    if what in ('all', 'hull'):
        write_hull(out, W)
    print(f'done {time.time() - t:.0f}s')
