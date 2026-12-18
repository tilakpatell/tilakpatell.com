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

import math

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


def halo_index(N, nbr):
    """For a field on the cube's N-grid, the flat index each cell of a haloed copy (6, N + 2, N + 2) reads: the
    face's own cells inside, and round its edge the cells over the cube's edges (nbr, cube.neighbours(N); a corner
    takes the -s/+s side's), so a bilinear read near an edge interpolates between the cells on both sides of it."""
    idx = np.arange(6 * N * N).reshape(6, N, N)
    H = np.zeros((6, N + 2, N + 2), np.int64)
    H[:, 1:-1, 1:-1] = idx
    for sl, cells, k in (((slice(None), slice(1, -1), 0), idx[:, :, 0], 1), ((slice(None), slice(1, -1), -1), idx[:, :, -1], 0),
                         ((slice(None), 0, slice(1, -1)), idx[:, 0, :], 3), ((slice(None), -1, slice(1, -1)), idx[:, -1, :], 2)):
        m = nbr[cells, k]
        H[sl] = np.where(m >= 0, m, cells)
    H[:, 0, 0], H[:, 0, -1], H[:, -1, 0], H[:, -1, -1] = H[:, 1, 0], H[:, 1, -1], H[:, -2, 0], H[:, -2, -1]
    return H.reshape(-1).astype(np.int32)


def ghost_halo(N):
    """The haloed field (6, N + 2, N + 2) read where the neighbour faces' cells really are: each halo cell is the
    point one cell past its face's edge in the face's own equiangular coordinates, read bilinear on the face that
    point lies on; a face's own cells read themselves exactly. halo_index's copy of the cell over the edge puts it
    up to a fraction of a cell off along the edge (more toward the corners), and over the hops that left a jump at
    every cube edge: with smooth inputs and a solid-body wind 2.8 to 3.2 times a face's interior jump at the same
    slope (4.9 to 6.8 at the corners), wherever the edges lie (three cubes turned against the planet); read here,
    1.3 to 1.8 (corners 1.2 to 1.9), and a uniform field still stays exactly uniform.
    Returns (cells (6 (N + 2)^2, 4) int32, weights (same, 4) float32, ring: the haloed cells off the faces, int64),
    for haloed_read."""
    import cube
    c = cube.centres(N)
    e = 1.0 + 1.0 / N
    ext = np.concatenate([[-e], c, [e]])
    S, T = np.meshgrid(ext, ext)
    M = N + 2
    cells = np.zeros((6, M, M, 4), np.int32)  # filled a face at a time (float64 only per face: N = 2048 stays light)
    wts = np.zeros((6, M, M, 4), np.float32)
    own = np.arange(N * N, dtype=np.int64).reshape(N, N)
    for f in range(6):
        g, s2, t2 = cube.face_of(cube.dirs_of(f, S, T))
        fx = np.clip((s2 + 1) * 0.5 * N - 0.5, 0, N - 1)
        fy = np.clip((t2 + 1) * 0.5 * N - 0.5, 0, N - 1)
        i0 = np.minimum(np.floor(fx).astype(np.int64), N - 2)
        j0 = np.minimum(np.floor(fy).astype(np.int64), N - 2)
        ax, ay = fx - i0, fy - j0
        b = g.astype(np.int64) * N * N
        cells[f] = np.stack([b + j0 * N + i0, b + j0 * N + i0 + 1, b + (j0 + 1) * N + i0, b + (j0 + 1) * N + i0 + 1], -1)
        wts[f] = np.stack([(1 - ax) * (1 - ay), ax * (1 - ay), (1 - ax) * ay, ax * ay], -1)
        cells[f, 1:-1, 1:-1, :] = (f * N * N + own)[..., None]
        wts[f, 1:-1, 1:-1, :] = (1.0, 0.0, 0.0, 0.0)
    border = np.ones((6, M, M), bool)
    border[:, 1:-1, 1:-1] = False
    return cells.reshape(-1, 4), wts.reshape(-1, 4), np.nonzero(border.ravel())[0]


@njit(cache=True, parallel=True)
def _halo_read(x, cells, wts):
    n = cells.shape[0]
    out = np.empty(n, dtype=x.dtype)
    for c in prange(n):
        out[c] = wts[c, 0] * x[cells[c, 0]] + wts[c, 1] * x[cells[c, 1]] + wts[c, 2] * x[cells[c, 2]] + wts[c, 3] * x[cells[c, 3]]
    return out


def haloed_read(x, halo):
    """The haloed copy of a field on the cube's N-grid: halo is halo_index's array or ghost_halo's (cells, weights)."""
    if isinstance(halo, tuple):
        cells, wts, ring = halo
        out = x[cells[:, 0]]  # a face's own cells read themselves (weight 1); only the ring off the faces mixes four
        out[ring] = _halo_read(x, cells[ring], wts[ring])
        return out
    return x[halo]


def sl_stencil(d, w, N, step_m, R):
    """The semi-Lagrangian hop's stencil: each cell's sand this hop is what the air held one step (step_m) upwind
    of it, read bilinear on the haloed grid (halo_index), so across a cube edge it interpolates between the cells on
    both sides: (idx (n, 4) into the haloed field, wt (n, 4)), weights summing to 1, so a uniform field stays
    exactly uniform wherever the cube's cells bend. Routing to neighbours by how well each lies downwind does not:
    across a cube edge the inflow it gives a cell spreads 0.79 to 1.24 (a face's interior 0.97 to 1.03), and over a
    thousand hops that channels the sand along the edges (a uniform wind: seam cells 0.2 to 49 times the interior);
    and a read clamped at the face's edge errs by up to a cell's change at every edge. A calm cell reads itself."""
    import cube
    wl = np.linalg.norm(w, axis=1)
    wh = w / np.maximum(wl, 1e-9)[:, None]
    th = step_m / R
    p = d * math.cos(th) - wh * math.sin(th)
    calm = wl < 1e-6
    p[calm] = d[calm]
    p /= np.linalg.norm(p, axis=1, keepdims=True)
    f, s, t = cube.face_of(p)
    fx = np.clip((s + 1) * 0.5 * N - 0.5, -0.5, N - 0.5) + 1.0      # haloed: 0.5 .. N + 0.5
    fy = np.clip((t + 1) * 0.5 * N - 0.5, -0.5, N - 0.5) + 1.0
    i0 = np.minimum(np.floor(fx).astype(np.int64), N)
    j0 = np.minimum(np.floor(fy).astype(np.int64), N)
    ax, ay = fx - i0, fy - j0
    M = N + 2
    b = f.astype(np.int64) * M * M
    idx = np.stack([b + j0 * M + i0, b + j0 * M + i0 + 1, b + (j0 + 1) * M + i0, b + (j0 + 1) * M + i0 + 1], 1).astype(np.int32)
    wt = np.stack([(1 - ax) * (1 - ay), ax * (1 - ay), (1 - ax) * ay, ax * ay], 1).astype(np.float32)
    return idx, wt


@njit(cache=True, parallel=True)
def _gather(carry, idx, wt):
    n = idx.shape[0]
    out = np.empty(n, dtype=carry.dtype)
    for c in prange(n):
        out[c] = (wt[c, 0] * carry[idx[c, 0]] + wt[c, 1] * carry[idx[c, 1]] + wt[c, 2] * carry[idx[c, 2]]
                  + wt[c, 3] * carry[idx[c, 3]])
    return out


def sand_step_sl(B, Q, cap, idx, wt, rate, halo):
    """One hop of the blown sand, semi-Lagrangian: settle or lift as sand_step, then each cell takes what the air
    held one step upwind (sl_stencil on the haloed field, halo = ghost_halo or halo_index), and the carried total is held to
    what it was before the hop (a gather does not conserve by itself where the wind converges or parts), so sand is
    conserved to float32 rounding."""
    carry = _settle(B, Q, cap, rate)
    out = _gather(haloed_read(carry, halo), idx, wt)
    t0 = float(np.sum(carry, dtype=np.float64))
    t1 = float(np.sum(out, dtype=np.float64))
    if t1 > 0:
        out *= np.float32(t0 / t1)
    return out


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
    # clamp the position first: clamping the index alone made the first f/2 cells of every s- and t- edge
    # 0.375 X0 + 0.625 X1 (f = 4), a step at half the cube's edges in every field smooth_km makes
    c = np.clip((np.arange(N) + 0.5) / f - 0.5, 0, n - 1)
    i0 = np.floor(c).astype(np.int64)
    i1 = np.minimum(i0 + 1, n - 1)
    a = (c - i0).astype(np.float32)
    rows = X[:, i0, :] * (1 - a)[None, :, None] + X[:, i1, :] * a[None, :, None]
    out = rows[:, :, i0] * (1 - a)[None, None, :] + rows[:, :, i1] * a[None, None, :]
    return out.reshape(-1).astype(np.float32)


def upsample_cube(xc, N, f, nbr_c):
    """Bilinear from a face grid of n = N/f back to N on the whole cube: each coarse face is given a one-cell halo
    from its neighbours across the cube's edges (nbr_c, cube.neighbours(n)), so a fine cell near an edge reads the
    coarse cell over the edge, and both sides of the edge interpolate between the same cells. upsample clamps each
    face at its edge, so the last f/2 cells of each face stood at its own edge value: smooth_km's fields stepped at
    every cube edge, the more the wider the smoothing (1.9 times a face's own step at 300 km, 6.8 at 1500 km), and
    sand trapped by the lowness and the sand sheet stepped with them."""
    n = N // f
    X = xc.reshape(6, n, n).astype(np.float64)
    flat = xc.reshape(-1).astype(np.float64)
    Hh = np.zeros((6, n + 2, n + 2))
    Hh[:, 1:-1, 1:-1] = X
    idx = np.arange(6 * n * n).reshape(6, n, n)
    for sl, slot in (((slice(None), slice(1, -1), 0), (idx[:, :, 0], 1)),        # i = -1: -s neighbour of i = 0
                     ((slice(None), slice(1, -1), -1), (idx[:, :, -1], 0)),      # i = n: +s neighbour of i = n-1
                     ((slice(None), 0, slice(1, -1)), (idx[:, 0, :], 3)),        # j = -1: -t neighbour of j = 0
                     ((slice(None), -1, slice(1, -1)), (idx[:, -1, :], 2))):     # j = n: +t neighbour of j = n-1
        cells, k = slot
        m = nbr_c[cells, k]
        Hh[sl] = np.where(m >= 0, flat[np.maximum(m, 0)], flat[cells])
    for j, i, a, b in ((0, 0, (0, 1), (1, 0)), (0, -1, (0, -2), (1, -1)), (-1, 0, (-1, 1), (-2, 0)), (-1, -1, (-1, -2), (-2, -1))):
        Hh[:, j, i] = 0.5 * (Hh[:, a[0], a[1]] + Hh[:, b[0], b[1]])
    c = (np.arange(N) + 0.5) / f - 0.5 + 1.0          # in the haloed grid: 0.5 .. n + 0.5
    i0 = np.floor(c).astype(np.int64)
    a = c - i0
    rows = Hh[:, i0, :] * (1 - a)[None, :, None] + Hh[:, i0 + 1, :] * a[None, :, None]
    out = rows[:, :, i0] * (1 - a)[None, None, :] + rows[:, :, i0 + 1] * a[None, None, :]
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
    return upsample_cube(xc, N, f, _NBR_CACHE[n])
