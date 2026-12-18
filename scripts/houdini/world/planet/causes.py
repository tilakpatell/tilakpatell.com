"""The causes that shape a dry planet's map, on the cube-sphere grid (cube.py), every step numba.

  fill(h, nbr)                      depressions filled to their spill level (priority flood)
  flow(hf, nbr, dist, area)         drained area by steepest descent (D8 over the cube's 8 neighbours)
  incise(h, A, nbr, dist, ...)      stream-power erosion: dh = -K A^m S^n (the wet past's canyons)
  grad(h, d, nbr, dist)             the height's gradient on the tangent plane, as 3D vectors
  winds(...)                        a season's wind near the ground: the belts of a dry world, steered by the land
  sand(...)                         sand blown downwind until its supply meets the wind's capacity: the ergs
  dilate_max / smooth               neighbourhood operations across face edges

Every array is flat over the whole planet: index face * N * N + j * N + i (cube.py).
"""
import heapq

import numpy as np
from numba import njit, prange


@njit(cache=True)
def fill(h, nbr, eps, outlet):
    """Priority flood (Barnes et al. 2014): every cell raised to the lowest level from which water could
    leave it, plus eps a step so a flat drains. Water leaves at the outlet cells (a sea); with none, at the
    global minimum, the one lake every depression of a closed planet spills into at last."""
    n = h.shape[0]
    out = h.copy()
    done = np.zeros(n, dtype=np.bool_)
    heap = [(h[0], 0)]
    heap.pop()
    any_outlet = False
    for c in range(n):
        if outlet[c]:
            heapq.heappush(heap, (h[c], c))
            done[c] = True
            any_outlet = True
    if not any_outlet:
        seed = np.argmin(h)
        heapq.heappush(heap, (h[seed], seed))
        done[seed] = True
    while len(heap) > 0:
        z, c = heapq.heappop(heap)
        for k in range(8):
            m = nbr[c, k]
            if m < 0 or done[m]:
                continue
            done[m] = True
            if out[m] <= z + eps:
                out[m] = z + eps
            heapq.heappush(heap, (out[m], m))
    return out


@njit(cache=True)
def receivers(hf, nbr, dist, outlet):
    n = hf.shape[0]
    rec = np.full(n, -1, dtype=np.int64)
    slope = np.zeros(n, dtype=np.float32)
    for c in range(n):
        if outlet[c]:
            continue
        best = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            s = (hf[c] - hf[m]) / dist[c, k]
            if s > best:
                best = s
                rec[c] = m
        slope[c] = best
    return rec, slope


@njit(cache=True)
def accumulate(order, rec, area):
    A = area.copy()
    for idx in range(order.shape[0]):
        c = order[idx]
        r = rec[c]
        if r >= 0:
            A[r] += A[c]
    return A


def flow(hf, nbr, dist, area, outlet):
    rec, slope = receivers(hf, nbr, dist, outlet)
    order = np.argsort(-hf, kind="stable")
    return accumulate(order, rec, area.astype(np.float64)), rec, slope


@njit(cache=True, parallel=True)
def incise_step(h, hf, A, rec, dist_rec, K, m_exp, n_exp, dt, floor):
    n = h.shape[0]
    out = h.copy()
    for c in prange(n):
        r = rec[c]
        if r < 0:
            continue
        s = (hf[c] - hf[r]) / dist_rec[c]
        if s <= 0:
            continue
        e = K * (A[c] ** m_exp) * (s ** n_exp) * dt
        out[c] = max(h[c] - e, max(floor[c], hf[r]))
    return out


@njit(cache=True, parallel=True)
def neighbour_mean(x, nbr, w_self):
    n = x.shape[0]
    out = np.empty_like(x)
    for c in prange(n):
        s = x[c] * w_self
        wsum = w_self
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            w = 1.0 if k < 4 else 0.7071
            s += x[m] * w
            wsum += w
        out[c] = s / wsum
    return out


def smooth(x, nbr, passes, w_self=2.0):
    for _ in range(passes):
        x = neighbour_mean(x, nbr, w_self)
    return x


@njit(cache=True, parallel=True)
def neighbour_max(x, nbr):
    n = x.shape[0]
    out = x.copy()
    for c in prange(n):
        for k in range(8):
            m = nbr[c, k]
            if m >= 0 and x[m] > out[c]:
                out[c] = x[m]
    return out


def dilate_max(x, nbr, passes):
    for _ in range(passes):
        x = neighbour_max(x, nbr)
    return x


@njit(cache=True, parallel=True)
def tangents(d, nbr):
    """For each cell and each neighbour, the unit tangent from the cell toward it."""
    n = d.shape[0]
    e = np.zeros((n, 8, 3), dtype=np.float32)
    for c in prange(n):
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            dot = d[c, 0] * d[m, 0] + d[c, 1] * d[m, 1] + d[c, 2] * d[m, 2]
            tx = d[m, 0] - dot * d[c, 0]
            ty = d[m, 1] - dot * d[c, 1]
            tz = d[m, 2] - dot * d[c, 2]
            l = np.sqrt(tx * tx + ty * ty + tz * tz)
            if l > 0:
                e[c, k, 0] = tx / l; e[c, k, 1] = ty / l; e[c, k, 2] = tz / l
    return e


@njit(cache=True, parallel=True)
def grad(h, nbr, dist, e):
    """The gradient on the tangent plane (metres a metre), from the four axis neighbours."""
    n = h.shape[0]
    g = np.zeros((n, 3), dtype=np.float32)
    for c in prange(n):
        gx = 0.0; gy = 0.0; gz = 0.0
        for k in range(4):
            m = nbr[c, k]
            if m < 0:
                continue
            s = (h[m] - h[c]) / dist[c, k]
            gx += s * e[c, k, 0]; gy += s * e[c, k, 1]; gz += s * e[c, k, 2]
        g[c, 0] = gx * 0.5; g[c, 1] = gy * 0.5; g[c, 2] = gz * 0.5
    return g


def belt_wind(lat, edge, polar, trade, wester, merid):
    """The zonal and meridional wind (m/s; + is east and north) of a dry world's three cells by latitude.
    edge: the Hadley cell's poleward edge (degrees); polar: the polar front."""
    a = np.abs(lat)
    sgn = np.sign(lat)
    # easterlies in the Hadley cell, strongest at mid-cell; calm at its edge (the subtropical high)
    u_h = -trade * np.sin(np.pi * np.clip(a / edge, 0, 1)) ** 0.8
    v_h = -sgn * merid * np.sin(np.pi * np.clip(a / edge, 0, 1))
    # westerlies in the Ferrel cell
    f = np.clip((a - edge) / (polar - edge), 0, 1)
    u_f = wester * np.sin(np.pi * f)
    v_f = sgn * 0.5 * merid * np.sin(np.pi * f)
    # polar easterlies
    p = np.clip((a - polar) / (90 - polar), 0, 1)
    u_p = -0.5 * trade * np.sin(np.pi * p)
    v_p = -sgn * 0.3 * merid * np.sin(np.pi * p)
    return u_h + u_f + u_p, v_h + v_f + v_p


def winds(d, east, north, lat, g, belts, steer):
    """A season's wind near the ground as 3D tangent vectors (m/s): the belts, turned along the land where
    it rises (air goes round a range more than over it) and slowed going uphill."""
    u, v = belt_wind(lat, **belts)
    w = east * u[:, None] + north * v[:, None]
    gl = np.linalg.norm(g, axis=1, keepdims=True)
    gh = g / np.maximum(gl, 1e-9)
    up = np.sum(w * gh, axis=1, keepdims=True)  # + going uphill
    k = np.clip(gl / steer["slope"], 0, 1)
    w = w - k * np.maximum(up, 0) * gh * steer["turn"]
    return w.astype(np.float32)


@njit(cache=True, parallel=True)
def route_weights(w, e, nbr, power):
    """How a cell's blown sand splits among its neighbours: by how well each lies downwind. A neighbour listed in
    two slots (two steps landing in one cell across a cube edge) takes its share once."""
    n = w.shape[0]
    out = np.zeros((n, 8), dtype=np.float32)
    for c in prange(n):
        wl = np.sqrt(w[c, 0] ** 2 + w[c, 1] ** 2 + w[c, 2] ** 2)
        if wl < 1e-6:
            continue
        s = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            dup = False
            for j in range(k):
                if nbr[c, j] == m:
                    dup = True
            if dup:
                continue
            dd = (w[c, 0] * e[c, k, 0] + w[c, 1] * e[c, k, 1] + w[c, 2] * e[c, k, 2]) / wl
            if dd > 0:
                v = dd ** power
                out[c, k] = v
                s += v
        if s > 0:
            for k in range(8):
                out[c, k] /= s
    return out


@njit(cache=True)
def reverse_slots(nbr):
    """rev[c, k]: which of neighbour nbr[c, k]'s slots points back at c (-1 if none)."""
    n = nbr.shape[0]
    rev = np.full((n, 8), -1, dtype=np.int8)
    for c in range(n):
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            for q in range(8):
                if nbr[m, q] == c:
                    rev[c, k] = q
                    break
    return rev


@njit(cache=True, parallel=True)
def _settle(B, Q, cap, rate):
    """What each cell carries on after this hop's settling or lifting (B changed in place)."""
    n = B.shape[0]
    carry = np.empty_like(Q)
    for c in prange(n):
        q = Q[c]
        if q > cap[c]:
            dep = (q - cap[c]) * rate
            B[c] += dep
            q -= dep
        else:
            lift = min(B[c], (cap[c] - q) * rate)
            B[c] -= lift
            q += lift
        carry[c] = q
    return carry


@njit(cache=True)
def _push(B, carry, wts, nbr):
    n = B.shape[0]
    out = np.zeros_like(carry)
    for c in range(n):
        t = 0.0
        for k in range(8):
            t += wts[c, k]
        if t == 0.0:
            # a cell with no downwind neighbour (a calm) keeps what it carried, on its bed
            B[c] += carry[c]
            continue
        for k in range(8):
            if wts[c, k] > 0.0:
                out[nbr[c, k]] += carry[c] * wts[c, k]
    return out


def sand_step(B, Q, cap, wts, nbr, rate):
    """One hop of the blown sand. Q is what arrives in each cell this hop. Where it is more than the wind
    there can carry, the rest settles on the bed; where it is less, the wind lifts bed sand up to it.
    Then what is carried is pushed to the downwind neighbours by the cell's own weights. Sand is conserved
    exactly, across cube edges too: pulled through each neighbour's slot back (reverse_slots), a neighbour
    listed twice across an edge was counted twice and one that did not list its sender lost its sand, which
    piled sand along the edges that run with the wind (18 Dec: 7.7 times the interior on an equatorial edge
    row under a uniform wind)."""
    return _push(B, _settle(B, Q, cap, rate), wts, nbr)


def sand_total(B, Q):
    """The sand in the system, on beds and carried (for the conservation check)."""
    return float(np.sum(B, dtype=np.float64) + np.sum(Q, dtype=np.float64))


def coarse(x, N, f):
    """Block mean of a flat field over f x f cells of each face: (6 N^2,) -> (6 (N/f)^2,)."""
    n = N // f
    return x.reshape(6, n, f, n, f).mean(axis=(2, 4)).reshape(-1).astype(np.float32)


def upsample(xc, N, f):
    """Bilinear from a face grid of N/f back to N, cell centres aligned, clamped at the face edge."""
    n = N // f
    X = xc.reshape(6, n, n)
    c = (np.arange(N) + 0.5) / f - 0.5
    i0 = np.clip(np.floor(c).astype(np.int64), 0, n - 1)
    i1 = np.clip(i0 + 1, 0, n - 1)
    a = np.clip(c - np.floor(c), 0, 1).astype(np.float32)
    rows = X[:, i0, :] * (1 - a)[None, :, None] + X[:, i1, :] * a[None, :, None]
    out = rows[:, :, i0] * (1 - a)[None, None, :] + rows[:, :, i1] * a[None, None, :]
    return out.reshape(-1).astype(np.float32)


_NBR_CACHE = {}


def smooth_km(x, N, cell_km, km, nbr_full):
    """Smoothing over a radius of `km`, on the coarsest grid that still holds it: a few passes there,
    then back up. Over a few cells, at full size."""
    radius_cells = km / cell_km
    f = 1
    while radius_cells / (f * 2) >= 4 and N % (f * 2) == 0 and N // (f * 2) >= 16:
        f *= 2
    if f == 1:
        return smooth(x, nbr_full, max(1, int(radius_cells ** 2)))
    n = N // f
    if n not in _NBR_CACHE:
        import cube
        _NBR_CACHE[n] = cube.neighbours(n)
    xc = smooth(coarse(x, N, f), _NBR_CACHE[n], max(1, int((radius_cells / f) ** 2)))
    return upsample(xc, N, f)
