"""The causes of wear, worked out on samples of a surface. numpy only.

Every cause is one float per sample. The samples are points in metres in the
USD frame (east, up, -north), local to the thing (weather.py takes the
thing's centre off before it calls here, so float precision holds 5 km out).

Light and shelter come from depth maps: the surface (and what stands round
it) is projected along a direction, the nearest depth per cell is kept, and
a sample is open in that direction when nothing in its cell lies nearer.
Water runs over a voxel grid of the surface from voxel to lower voxel, so it
crosses from one scanned piece to the next as it would on a real wall.
Edges and hollows compare each sample to the mean surface round it at 1 cm,
10 cm and 1 m.
"""
import math
import time

import numpy as np

UP = np.array([0.0, 1.0, 0.0])


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}] weather:", *a, flush=True)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


# ---------------------------------------------------------------- stable chance

def _mix(h):
    h = h.astype(np.uint64)
    h ^= h >> np.uint64(33)
    h *= np.uint64(0xFF51AFD7ED558CCD)
    h ^= h >> np.uint64(33)
    h *= np.uint64(0xC4CEB9FE1A85EC53)
    h ^= h >> np.uint64(33)
    return h


def hash3(i, j, k, seed):
    with np.errstate(over="ignore"):
        h = (i.astype(np.int64).astype(np.uint64) * np.uint64(73856093)
             ^ j.astype(np.int64).astype(np.uint64) * np.uint64(19349663)
             ^ k.astype(np.int64).astype(np.uint64) * np.uint64(83492791)
             ^ np.uint64(seed) * np.uint64(2654435761))
        return (_mix(h) >> np.uint64(11)).astype(np.float64) / float(1 << 53)


def rand_at(P, seed, step=0.001):
    """0..1 from the place alone (1 mm cells), never from a row number."""
    q = np.floor(P / step).astype(np.int64)
    return hash3(q[:, 0], q[:, 1], q[:, 2], seed)


def value_noise(P, scale, seed, octaves=1):
    """Smooth -1..1 noise in space, lattice of `scale` metres."""
    out = np.zeros(len(P))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        x = P / scale
        b = np.floor(x)
        f = x - b
        f = f * f * (3 - 2 * f)
        b = b.astype(np.int64)
        acc = np.zeros(len(P))
        for dx in (0, 1):
            wx = f[:, 0] if dx else 1 - f[:, 0]
            for dy in (0, 1):
                wy = f[:, 1] if dy else 1 - f[:, 1]
                for dz in (0, 1):
                    wz = f[:, 2] if dz else 1 - f[:, 2]
                    acc += wx * wy * wz * hash3(b[:, 0] + dx, b[:, 1] + dy, b[:, 2] + dz, seed + o * 7919)
        out += amp * (acc * 2 - 1)
        tot += amp
        amp *= 0.5
        scale *= 0.5
    return out / tot


# ---------------------------------------------------------------- depth maps

def basis(d):
    d = unit(d)
    a = np.array([0.0, 1.0, 0.0]) if abs(d[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = unit(np.cross(a, d))
    v = np.cross(d, u)
    return u, v, d


class Occluders:
    """What can cast a shadow: point sets, each with the cell it needs."""

    def __init__(self):
        self.sets = []  # (P (m,3) float32, cell)

    def add(self, P, cell):
        if len(P):
            self.sets.append((np.asarray(P, np.float32), float(cell)))


def visible(P, N, occ, d, max_cells=4096, bias_cells=0.6):
    """1 where a sample sees along unit direction d (toward the light),
    0 where something nearer the light covers its cell. Faces turned away
    count as unseen. Each occluder set gets its own map at its own cell."""
    u, v, d = basis(d)
    cosn = N @ d
    lit = cosn > 0.0
    tan_t = np.sqrt(np.clip(1.0 - cosn * cosn, 0, 1)) / np.clip(cosn, 0.08, 1.0)
    idx_r = np.nonzero(lit)[0]
    if not len(idx_r):
        return lit.astype(np.float32)
    Pr = P[idx_r]
    ru, rv, rt = Pr @ u, Pr @ v, Pr @ d
    keep = np.ones(len(idx_r), bool)
    for Po, cell in occ.sets:
        ou, ov, ot = Po @ u, Po @ v, Po @ d
        u0, v0 = min(ou.min(), ru.min()), min(ov.min(), rv.min())
        nu = int((max(ou.max(), ru.max()) - u0) / cell) + 2
        nv = int((max(ov.max(), rv.max()) - v0) / cell) + 2
        c = cell
        if max(nu, nv) > max_cells:
            c = cell * max(nu, nv) / max_cells
            nu = int((max(ou.max(), ru.max()) - u0) / c) + 2
            nv = int((max(ov.max(), rv.max()) - v0) / c) + 2
        iu = ((ou - u0) / c).astype(np.int64)
        iv = ((ov - v0) / c).astype(np.int64)
        depth = np.full(nu * nv, -np.inf, np.float32)
        np.maximum.at(depth, iu * nv + iv, ot.astype(np.float32))
        depth = depth.reshape(nu, nv)
        # close one-cell holes between occluder samples
        hole = ~np.isfinite(depth)
        if hole.any():
            pad = np.pad(depth, 1, constant_values=-np.inf)
            nb = np.full_like(depth, -np.inf)
            cnt = np.zeros(depth.shape, np.int8)
            for a in (0, 1, 2):
                for b in (0, 1, 2):
                    if a == 1 and b == 1:
                        continue
                    s = pad[a:a + nu, b:b + nv]
                    f = np.isfinite(s)
                    cnt += f
                    nb = np.maximum(nb, s)
            fill = hole & (cnt >= 3)
            depth[fill] = nb[fill]
        jr = ((ru - u0) / c).astype(np.int64)
        kr = ((rv - v0) / c).astype(np.int64)
        dm = depth[jr, kr]
        bias = c * (bias_cells + 1.5 * np.minimum(tan_t[idx_r], 4.0)) + 0.002
        keep &= rt >= dm - bias
    out = np.zeros(len(P), np.float32)
    out[idx_r[keep]] = 1.0
    return out


# ---------------------------------------------------------------- the sun

def sun_dir(lat_deg, dec_deg, hour_angle_deg):
    """Unit vector to a sun, USD frame (east, up, -north)."""
    f, dl, h = (math.radians(x) for x in (lat_deg, dec_deg, hour_angle_deg))
    east = -math.cos(dl) * math.sin(h)
    north = math.cos(f) * math.sin(dl) - math.sin(f) * math.cos(dl) * math.cos(h)
    up = math.sin(f) * math.sin(dl) + math.cos(f) * math.cos(dl) * math.cos(h)
    return np.array([east, up, -north])


def sun(P, N, occ, rs, max_cells):
    """Hours of direct light a day from each sun, and the dose of light."""
    lat = rs["place"]["latDeg"]
    S = rs["suns"]
    steps, day = S["stepsPerDay"], S["dayHours"]
    dt = day / steps
    lead, w2 = S["tatoo2LeadDeg"], S["tatoo2Weight"]
    hours = [np.zeros(len(P), np.float32), np.zeros(len(P), np.float32)]
    dose = np.zeros(len(P), np.float32)
    dose_flat = 0.0
    min_el = math.sin(math.radians(S["minElevationDeg"]))
    n_maps = 0
    for dec in S["declinationsDeg"]:
        for s in range(steps):
            h = -180.0 + (s + 0.5) * 360.0 / steps
            for k, (off, w) in enumerate(((0.0, 1.0), (lead, w2))):
                d = sun_dir(lat, dec, h + off)
                if d[1] < min_el:
                    continue
                lit = visible(P, N, occ, d, max_cells)
                n_maps += 1
                hours[k] += lit * dt
                dose += w * lit * np.clip(N @ d, 0, None) * dt
                dose_flat += w * d[1] * dt
    nd = len(S["declinationsDeg"])
    log(f"sun: {n_maps} maps")
    return hours[0] / nd, hours[1] / nd, np.clip(dose / max(dose_flat, 1e-9), 0, 1)


# ---------------------------------------------------------------- wind and sky

def wind_dirs(wind_from, rs):
    W = rs["wind"]
    out = []
    for tilt in W["tiltsDeg"]:
        for da in (-W["azimuthSpreadDeg"], 0.0, W["azimuthSpreadDeg"]):
            a = math.radians(da)
            wf = np.array([wind_from[0] * math.cos(a) - wind_from[2] * math.sin(a), 0.0,
                           wind_from[0] * math.sin(a) + wind_from[2] * math.cos(a)])
            t = math.radians(tilt)
            out.append((tilt, unit(wf * math.cos(t) + UP * math.sin(t))))
    return out


def wind_and_blast(P, N, occ, wind_from, foot, rs, max_cells):
    """wind: facing the wind, with shelter. open: unsheltered at all.
    blast: blown sand, near the ground on the windy side."""
    wind = np.zeros(len(P), np.float32)
    opn = np.zeros(len(P), np.float32)
    low = np.zeros(len(P), np.float32)
    nlow = 0
    dirs = wind_dirs(wind_from, rs)
    for tilt, d in dirs:
        # a face is open to the wind when nothing upwind covers it; pass
        # faces turned away by giving every sample the wind's own normal
        lit_any = visible(P, np.tile(d, (len(P), 1)), occ, d, max_cells)
        face = np.clip(N @ d, 0, None)
        wind += lit_any * face
        opn += lit_any
        if tilt <= 10:
            low += lit_any * face
            nlow += 1
    wind /= len(dirs)
    opn /= len(dirs)
    low /= max(nlow, 1)
    B = rs["blast"]
    h = foot
    prof = np.exp(-np.clip(h - 0.1, 0, None) / 0.4) * (1 - smoothstep(B["goneAboveM"] - 0.4, B["goneAboveM"], h))
    prof[h < -0.05] = 0.0
    # 1 = a face square to the wind with nothing upwind: the mean cosine of
    # the wind's own directions to the wind's mean (not the thing's own
    # most windy face, so a sheltered thing stays sheltered)
    mean_d = unit(np.mean([d for _, d in dirs], 0))
    full = float(np.mean([d @ mean_d for _, d in dirs]))
    lowd = [d for t, d in dirs if t <= 10]
    mean_l = unit(np.mean(lowd, 0))
    full_l = float(np.mean([d @ mean_l for d in lowd]))
    blast = np.clip(low / full_l, 0, 1) * prof
    return np.clip(wind / full, 0, 1), opn, np.clip(blast, 0, 1)


def sky_dirs():
    out = [(UP, 1.0)]
    for zen, n in ((30.0, 6), (60.0, 8), (80.0, 8)):
        z = math.radians(zen)
        for i in range(n):
            a = 2 * math.pi * (i + 0.5 * (zen == 60.0)) / n
            out.append((np.array([math.sin(z) * math.cos(a), math.cos(z), math.sin(z) * math.sin(a)]), 1.0))
    return out


def sky(P, N, occ, max_cells):
    """Share of the sky a sample sees (cosine weighted, 1 = open flat ground),
    and open_above: nothing over it straight up."""
    num = np.zeros(len(P), np.float32)
    den_flat = 0.0
    above = None
    for d, w in sky_dirs():
        lit = visible(P, N, occ, d, max_cells)
        num += w * lit * np.clip(N @ d, 0, None)
        den_flat += w * d[1]
        if above is None:
            above = visible(P, np.tile(d, (len(P), 1)), occ, d, max_cells)
    return np.clip(num / den_flat, 0, 1), above


# ---------------------------------------------------------------- voxels

class Voxels:
    """The samples binned in cubes of `cell` metres, with the area-weighted
    centroid and normal of each cube, the 26 neighbours of each, and the
    weights that take a value per cube back to every sample (trilinear)."""

    OFF = 1 << 20

    def __init__(self, P, N, area, cell):
        self.cell = cell
        self.o = P.min(0) - cell
        g = np.floor((P - self.o) / cell).astype(np.int64)
        key = self._key(g[:, 0], g[:, 1], g[:, 2])
        self.keys, inv = np.unique(key, return_inverse=True)
        self.inv = inv.ravel()
        V = len(self.keys)
        a = area.astype(np.float64)
        self.area = np.bincount(self.inv, a, V)
        self.C = np.stack([np.bincount(self.inv, a * P[:, i], V) for i in range(3)], 1) / self.area[:, None]
        n = np.stack([np.bincount(self.inv, a * N[:, i], V) for i in range(3)], 1)
        self.N = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        self.g = np.stack(self._unkey(self.keys), 1)
        self._nb = None
        self._interp = None
        self.P = P

    def _key(self, i, j, k):
        O = self.OFF
        return ((i + O) << 42) | ((j + O) << 21) | (k + O)

    def _unkey(self, key):
        O, M = self.OFF, (1 << 21) - 1
        return (key >> 42) - O, ((key >> 21) & M) - O, (key & M) - O

    def find(self, i, j, k):
        key = self._key(i, j, k)
        pos = np.searchsorted(self.keys, key)
        pos = np.minimum(pos, len(self.keys) - 1)
        return np.where(self.keys[pos] == key, pos, -1)

    def neighbours(self):
        if self._nb is None:
            offs = [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) != (0, 0, 0)]
            self.offs = np.array(offs)
            self._nb = np.stack([self.find(self.g[:, 0] + a, self.g[:, 1] + b, self.g[:, 2] + c) for a, b, c in offs], 1)
        return self._nb

    def box_mean(self, values, weights=None):
        """Mean over the cube and its 26 neighbours, weighted by area."""
        w = self.area if weights is None else weights
        nb = self.neighbours()
        vw = values * (w[:, None] if values.ndim == 2 else w)
        s = vw.copy()
        ws = w.copy()
        for k in range(nb.shape[1]):
            j = nb[:, k]
            m = j >= 0
            s[m] += vw[j[m]]
            ws[m] += w[j[m]]
        return s / (ws[:, None] if values.ndim == 2 else ws)

    def to_samples(self, values):
        """A value per cube, read back at every sample by trilinear weights
        between cube centres, skipping empty cubes."""
        if self._interp is None:
            x = (self.P - self.o) / self.cell - 0.5
            b = np.floor(x).astype(np.int64)
            f = x - b
            idx, wts = [], []
            for dx in (0, 1):
                wx = f[:, 0] if dx else 1 - f[:, 0]
                for dy in (0, 1):
                    wy = f[:, 1] if dy else 1 - f[:, 1]
                    for dz in (0, 1):
                        wz = f[:, 2] if dz else 1 - f[:, 2]
                        j = self.find(b[:, 0] + dx, b[:, 1] + dy, b[:, 2] + dz)
                        idx.append(j)
                        wts.append(np.where(j >= 0, wx * wy * wz, 0.0))
            self._interp = (np.stack(idx, 1), np.stack(wts, 1))
            self.P = None
        idx, wts = self._interp
        v = values[np.maximum(idx, 0)]
        ws = wts.sum(1)
        own = values[self.inv]
        out = (v * wts).sum(1) / np.maximum(ws, 1e-9)
        return np.where(ws > 1e-6, out, own)


# ---------------------------------------------------------------- edge and hollow

def curvature(P, N, area, scale, spacing):
    """Signed convexity at a size: + on an edge, - in a hollow, -1..1.
    Below twice the sample spacing a size cannot be seen and is measured
    at twice the spacing."""
    s = max(scale, 2.0 * spacing)
    vx = Voxels(P, N, area, s / 2.0)
    mean = vx.box_mean(vx.C)
    m = vx.to_samples(mean[:, 0]), vx.to_samples(mean[:, 1]), vx.to_samples(mean[:, 2])
    m = np.stack(m, 1)
    c = np.einsum("ij,ij->i", P - m, N) / (0.18 * s)
    return np.clip(c, -1, 1).astype(np.float32), s


# ---------------------------------------------------------------- water

def rain(P, N, area, sky_above, wind_from, cell, rs):
    """Rain on every sample, the water that runs down from it, where it
    leaves a ledge, where it drips, and where it stays."""
    R = rs["rain"]
    wdir = unit(UP + R["windDrivenShare"] * np.asarray(wind_from))
    catch = sky_above * (0.7 * np.clip(N[:, 1], 0, None) + 0.3 * np.clip(N @ wdir, 0, None))
    vx = Voxels(P, N, area, cell)
    V = len(vx.keys)
    nb = vx.neighbours()
    C = vx.C
    vc = np.bincount(vx.inv, catch * area, V)
    # steepest way down to a neighbour cube
    best = np.full(V, -1, np.int64)
    best_s = np.zeros(V)
    for k in range(nb.shape[1]):
        j = nb[:, k]
        m = j >= 0
        jj = np.where(m, j, 0)
        dy = C[:, 1] - C[jj, 1]
        dist = np.linalg.norm(C[jj] - C, axis=1) + 1e-9
        s = np.where(m & (dy > 1e-4), dy / dist, 0.0)
        better = s > best_s
        best[better] = j[better]
        best_s[better] = s[better]
    ny = vx.N[:, 1]
    under = ny < -0.3          # an underside: water drops off here
    down = np.where(under, -1, best)
    flow = vc.copy()
    order = np.argsort(-C[:, 1], kind="stable")
    fl = flow.tolist()
    dn = down.tolist()
    for i in order.tolist():
        d = dn[i]
        if d >= 0:
            fl[d] += fl[i]
    flow = np.array(fl)
    # spread a streak to about three cubes, as water does on a face
    flow_s = vx.box_mean(flow, np.ones(V))
    flow_s = np.maximum(flow, flow_s)
    sat = R["flowSaturationM2"]
    a0 = 0.01  # m2: a streak shows once 10 x 10 cm drain through (ours)
    fnorm = np.clip(np.log1p(flow_s / a0) / math.log1p(sat / a0), 0, 1)
    # a lip: the water leaves a ledge top and goes down a face
    dsafe = np.maximum(down, 0)
    # 1 where some water (10 x 10 cm of catchment or more) goes over an edge
    some = np.clip(fnorm / 0.15, 0, 1)
    lip = np.where((down >= 0) & (ny > 0.55) & (vx.N[dsafe, 1] < 0.45), some, 0.0)
    lipv = np.zeros(V)
    np.maximum.at(lipv, dsafe[down >= 0], lip[down >= 0])
    lipv = np.maximum(lipv, vx.box_mean(lipv, np.ones(V)))
    drip = np.where(under | ((down < 0) & (ny < 0.3)), some, 0.0)
    pool = np.where((best < 0) & (ny > 0.5), fnorm, 0.0)
    out = {
        "rain_catch": np.clip(catch, 0, 1),
        "rain_flow": vx.to_samples(fnorm),
        "rain_lip": np.clip(vx.to_samples(lipv), 0, 1),
        "drip": vx.to_samples(drip),
        "_pool": vx.to_samples(pool),
    }
    return out


# ---------------------------------------------------------------- touch

def touch(P, src, radius):
    """0..1, 1 on a touched part, falling to 0 a radius away (exp)."""
    out = np.zeros(len(P), np.float32)
    if not src.any():
        return out
    S = P[src]
    lo, hi = S.min(0) - 3 * radius, S.max(0) + 3 * radius
    near = np.all((P >= lo) & (P <= hi), 1)
    cell = radius
    g0 = np.floor((S - lo) / cell).astype(np.int64)
    # centroids of touched cubes, then the nearest within two cubes
    key = (g0[:, 0] << 40) | (g0[:, 1] << 20) | g0[:, 2]
    keys, inv = np.unique(key, return_inverse=True)
    inv = inv.ravel()
    cnt = np.bincount(inv)
    Cs = np.stack([np.bincount(inv, S[:, i]) for i in range(3)], 1) / cnt[:, None]
    idx = np.nonzero(near)[0]
    Q = P[idx]
    gq = np.floor((Q - lo) / cell).astype(np.int64)
    best = np.full(len(idx), np.inf)
    for a in range(-3, 4):
        for b in range(-3, 4):
            for c in range(-3, 4):
                k = ((gq[:, 0] + a) << 40) | ((gq[:, 1] + b) << 20) | (gq[:, 2] + c)
                pos = np.minimum(np.searchsorted(keys, k), len(keys) - 1)
                hit = keys[pos] == k
                d = np.linalg.norm(Q - Cs[pos], axis=1)
                best = np.where(hit, np.minimum(best, d), best)
    v = np.exp(-np.maximum(best - 0.5 * cell, 0) / radius)
    out[idx] = v
    out[src] = 1.0
    return out


# ---------------------------------------------------------------- all of it

def ground_height(P, ground_pts, cell=0.1):
    """Height of the ground under each sample, from ground samples (max per
    cell seen from above); NaN where there is none."""
    lo = np.minimum(P[:, [0, 2]].min(0), ground_pts[:, [0, 2]].min(0)) - cell
    gi = np.floor((ground_pts[:, [0, 2]] - lo) / cell).astype(np.int64)
    n = gi.max(0) + 2
    n = np.maximum(n, np.floor((P[:, [0, 2]] - lo) / cell).astype(np.int64).max(0) + 2)
    hmap = np.full(n[0] * n[1], -np.inf)
    np.maximum.at(hmap, gi[:, 0] * n[1] + gi[:, 1], ground_pts[:, 1])
    hmap = hmap.reshape(n)
    for _ in range(4):
        hole = ~np.isfinite(hmap)
        if not hole.any():
            break
        pad = np.pad(hmap, 1, constant_values=-np.inf)
        nb = np.max(np.stack([pad[a:a + n[0], b:b + n[1]] for a in (0, 1, 2) for b in (0, 1, 2)]), 0)
        hmap[hole] = nb[hole]
    pi = np.floor((P[:, [0, 2]] - lo) / cell).astype(np.int64)
    h = hmap[pi[:, 0], pi[:, 1]]
    return np.where(np.isfinite(h), h, np.nan)


def compute(S, rs, wind_from, fineness, ground=None, ground_y=None, touch_src=None,
            around=None, max_cells=4096):
    """All causes for samples S (dict with P, N, area, spacing). Returns a
    dict of float32 arrays and a dict of notes."""
    P, N, area, spacing = S["P"], S["N"], S["area"], S["spacing"]
    notes = {}
    t0 = time.time()
    occ = Occluders()
    occ_cell = max(1.5 * spacing, fineness)
    occ.add(P, occ_cell)
    if around is not None:
        for Pa, cell in around:
            occ.add(Pa, cell)
    out = {}
    # foot: height over the ground below
    if ground is not None and len(ground):
        gh = ground_height(P, ground)
        base = np.nanmin(P[:, 1]) if np.all(np.isnan(gh)) else None
        foot = P[:, 1] - np.where(np.isnan(gh), P[:, 1].min() if base is None else base, gh)
    else:
        gy = P[:, 1].min() if ground_y is None else ground_y
        foot = P[:, 1] - gy
        notes["ground"] = f"flat ground at y = {gy:.3f} m (local)"
    out["foot"] = foot.astype(np.float32)
    log(f"foot done {time.time() - t0:.0f}s")

    s1, s2, dose = sun(P, N, occ, rs, max_cells)
    out["sun_hours"], out["sun2_hours"], out["sun_dose"] = s1, s2, dose
    log(f"sun done {time.time() - t0:.0f}s")

    w, opn, blast = wind_and_blast(P, N, occ, wind_from, foot, rs, max_cells)
    out["wind"], out["blast"] = w, blast
    log(f"wind done {time.time() - t0:.0f}s")

    sk, above = sky(P, N, occ, max_cells)
    out["sky"] = sk
    log(f"sky done {time.time() - t0:.0f}s")

    for name, s in (("1cm", 0.01), ("10cm", 0.1), ("1m", 1.0)):
        c, used = curvature(P, N, area, s, spacing)
        out["edge_" + name] = np.clip(c, 0, 1)
        out["hollow_" + name] = np.clip(-c, 0, 1)
        notes["edge_" + name] = f"measured at {used:.3f} m"
    log(f"edges done {time.time() - t0:.0f}s")

    rain_cell = max(2.0 * spacing, fineness)
    r = rain(P, N, area, above, wind_from, rain_cell, rs)
    pool = r.pop("_pool")
    out.update(r)
    log(f"rain done {time.time() - t0:.0f}s")

    # where water stays: pools on ledges, hollows that hold it, the foot of
    # a wall where salts rise, all drying slower out of the sun
    up = smoothstep(0.3, 0.8, N[:, 1])
    wet = np.maximum(pool, out["rain_flow"] * up * np.maximum(out["hollow_10cm"], out["hollow_1m"]))
    wet = np.maximum(wet, 0.6 * out["drip"])
    wet = np.maximum(wet, 0.5 * (1 - smoothstep(0.0, 0.4, foot)) * (foot > -0.05))
    out["wet"] = np.clip(wet * (1 - 0.6 * dose), 0, 1).astype(np.float32)

    # where dust rests
    St = rs["settle"]
    flat = smoothstep(St["noneBelowNy"], St["fullAboveNy"], N[:, 1])
    lodge = smoothstep(0.0, 0.5, N[:, 1]) * np.clip(out["hollow_10cm"] + out["hollow_1m"], 0, 1)
    settle = np.maximum(flat, 0.8 * lodge) * above * (1 - 0.65 * opn) * (1 - 0.6 * out["rain_flow"])
    settle = settle + 0.25 * (1 - opn) * smoothstep(-0.2, 0.3, N[:, 1]) * above
    out["settle"] = np.clip(settle, 0, 1).astype(np.float32)

    src = np.zeros(len(P), bool) if touch_src is None else touch_src
    out["touch"] = touch(P, src, rs["touch"]["radiusM"])
    log(f"all causes {time.time() - t0:.0f}s")
    return {k: np.asarray(v, np.float32) for k, v in out.items()}, notes
