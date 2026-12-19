"""The causes that shape a dry planet's map and multi-scale landforms, on cube-sphere and 2D grids (numba O(n)/Jacobi).

Cube-sphere & 2D coupled geomorphology kernels (clean-room public literature):
  Column / lith_fields             dipping stratigraphic column K(p), W(p), p = z cos(dip) + q(x,y) (Forte 2016; Perne 2017)
  fill / fill_eps                  Priority-Flood + epsilon (Barnes et al. 2014) -> lakes become playas
  receivers / receivers_grid       stochastic D8 steepest descent among lower neighbours (dissolves 45 deg lattice lines)
  accumulate / accumulate_grid     upstream -> downstream drained area
  spl_implicit / spl_implicit_graph Braun & Willett (2013) O(n) implicit stream power dh/dt = -K(p) A^m S with Ac = Ac0 Kr^-1.5
  route_sediment / _graph          capacity-limited fluvial transport kc*A*S -> alluvial fans (Yuan et al. 2019)
  rock_failure / _graph            stratigraphic column run-integral failure W(p) -> hard beds shed talus, age resets (Schmidt 1989)
  weather / _graph                 bedrock -> regolith weathering w0 * Wmult(p) * exp(-T/h*)
  hillslope_diffusion_roering      nonlinear diffusive transport q = D S / (1 - (S/Sc)^2) (Roering, Kirchner & Dietrich 1999)
  talus_relax / _graph             Jacobi repose relaxation (32-36 deg per-cell, zero scan bias)
  braid_step / bank_collapse       Murray & Paola (1994) MFD braided wadis Qs ~ (Q S + C)^2.5, 28 deg bank collapse
  aeolian_shear / shadow_mask / aeolian_march / aniso_fracture
                                   Jackson-Hunt/Kroy Fourier shear, 15 deg shadows, yardang abrasion on anisotropic fractures
  sand_step / winds                planetary winds (climate/wind smoothing ONLY; never apply smooth/smooth_km to relief)
"""
import heapq
import math

import numpy as np
from numba import njit, prange

SQ2 = math.sqrt(2.0)
DJ = np.array([0, 0, 1, -1, 1, 1, -1, -1], np.int64)
DI = np.array([1, -1, 0, 0, 1, -1, 1, -1], np.int64)
DL = np.array([1.0, 1.0, 1.0, 1.0, SQ2, SQ2, SQ2, SQ2], np.float64)

# ----------------------------------------------------------------------------------------- canonical columns
# (thickness_m, stand_angle_deg, K_mult, weather_mult, colour_id, name)
TAMERZA_BEDS = [
    # Soft marl/shale beds stand at 33-37 deg; hard sandstone/limestone beds at 76-86 deg;
    # K and weathering contrasts 10-30x (Forte et al. 2016) -> sharp flat-topped mesas & stepped cliffs.
    (40.0, 34.0, 1.00, 1.00, 0, "lower green marl"),
    (12.0, 80.0, 0.07, 0.05, 1, "limestone ledge"),
    (25.0, 35.0, 1.00, 1.00, 2, "grey marl"),
    (6.0,  76.0, 0.12, 0.08, 3, "thin ledge"),
    (18.0, 37.0, 0.80, 0.90, 4, "banded gypsum marl"),
    (22.0, 84.0, 0.05, 0.03, 5, "massive sandstone cliff"),
    (10.0, 35.0, 0.90, 1.00, 6, "red shale"),
    (8.0,  78.0, 0.10, 0.06, 7, "red ledge"),
    (15.0, 33.0, 1.00, 1.00, 8, "red marl"),
    (30.0, 86.0, 0.04, 0.02, 9, "caprock limestone"),
]

# Calibrated to Jebel Orbata Copernicus GLO-30 benchmark (spec s3.1):
# soft metamorphic beds at 33-37 deg, hard quartzite/marble/dike at <= 60 deg, paired with
# Roering (1999) nonlinear hillslope diffusion so 30 m p90 <= 32 deg and p99 <= 46 deg.
RANGE_BEDS = [
    (60.0, 35.0, 1.00, 1.00, 10, "schist"),
    (14.0, 58.0, 0.18, 0.12, 11, "quartzite"),
    (40.0, 33.0, 0.95, 1.00, 12, "phyllite"),
    (22.0, 54.0, 0.28, 0.22, 13, "marble"),
    (50.0, 37.0, 0.75, 0.75, 14, "gneiss"),
    (8.0,  60.0, 0.12, 0.08, 15, "dike"),
]


class Column:
    """Periodic stratigraphic column along bed-normal coordinate p (m).

    beds: list of (thickness_m, stand_angle_deg, K_mult, weather_mult, colour_id, name)
    p(x, y, z) = z * cos(dip) - (x * cos az + y * sin az) * sin(dip) + offset
    """

    def __init__(self, beds, dip_deg=0.0, dip_az_deg=0.0, offset=0.0, dz=0.25):
        self.beds = list(beds)
        self.P = float(sum(b[0] for b in self.beds))
        e = np.arange(0.0, self.P + dz * 0.5, dz, dtype=np.float64)
        cot = np.empty(e.size, dtype=np.float64)
        K = np.empty(e.size, dtype=np.float64)
        Wm = np.empty(e.size, dtype=np.float64)
        col = np.empty(e.size, dtype=np.float64)
        hard = np.empty(e.size, dtype=np.float64)
        z = 0.0
        for b in self.beds:
            t, ang, km, wm, cid = float(b[0]), float(b[1]), float(b[2]), float(b[3]), float(b[4])
            m = (e >= z) & (e < z + t)
            cot[m] = 1.0 / math.tan(math.radians(ang))
            K[m] = km
            Wm[m] = wm
            col[m] = cid
            hard[m] = 1.0 / max(km, 1e-6)
            z += t
        cot[-1], K[-1], Wm[-1], col[-1], hard[-1] = cot[0], K[0], Wm[0], col[0], hard[0]
        Wc = np.concatenate([[0.0], np.cumsum(0.5 * (cot[1:] + cot[:-1]) * dz)])
        self.e, self.cot, self.Kt, self.Wmt, self.colt, self.hardt, self.Wt = e, cot, K, Wm, col, hard, Wc
        self.Wtot = float(Wc[-1])
        self.dz = float(dz)
        d = math.radians(dip_deg)
        a = math.radians(dip_az_deg)
        self.cd, self.sd = math.cos(d), math.sin(d)
        self.ax, self.ay = math.cos(a), math.sin(a)
        self.offset = float(offset)

    def q_of(self, X, Y):
        """Per-column shift: p = z * cos(dip) + q."""
        return -(X * self.ax + Y * self.ay) * self.sd + self.offset

    def arrays(self):
        return (self.e, self.cot, self.Kt, self.Wmt, self.colt, self.Wt, self.P, self.Wtot, self.dz, self.cd)


@njit(cache=True)
def _tab(e, t, P, dz, p):
    """Linear read of periodic table t over e = 0..P at step dz."""
    k = math.floor(p / P)
    u = p - k * P
    f = u / dz
    i = int(f)
    if i < 0:
        return t[0]
    if i >= e.size - 1:
        return t[e.size - 1]
    w = f - i
    return t[i] * (1.0 - w) + t[i + 1] * w


@njit(cache=True)
def _W(e, Wt, P, Wtot, dz, p):
    k = math.floor(p / P)
    return k * Wtot + _tab(e, Wt, P, dz, p - k * P)


@njit(cache=True)
def _Winv(e, Wt, P, Wtot, dz, w):
    k = math.floor(w / Wtot)
    u = w - k * Wtot
    lo, hi = 0, Wt.size - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if Wt[mid] <= u:
            lo = mid
        else:
            hi = mid
    den = Wt[hi] - Wt[lo]
    f = 0.0 if den <= 0.0 else (u - Wt[lo]) / den
    return k * P + (lo + f) * dz


# ----------------------------------------------------------------------------------------- drainage (cube-sphere + 2D)
@njit(cache=True)
def fill(h, nbr, eps, outlet):
    """Priority-Flood + epsilon (Barnes et al. 2014) on a cube-sphere flat graph."""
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
def fill_eps(h, outlet, eps):
    """Priority-Flood + epsilon (Barnes, Lehman & Mulla 2014) on a 2D regular grid."""
    H, W = h.shape
    out = h.copy()
    done = np.zeros((H, W), np.bool_)
    heap = [(0.0, np.int64(0))]
    heap.pop()
    for j in range(H):
        for i in range(W):
            if outlet[j, i]:
                heapq.heappush(heap, (out[j, i], np.int64(j * W + i)))
                done[j, i] = True
    while len(heap) > 0:
        z, c = heapq.heappop(heap)
        j = c // W
        i = c - j * W
        for k in range(8):
            jj = j + DJ[k]
            ii = i + DI[k]
            if jj < 0 or ii < 0 or jj >= H or ii >= W:
                continue
            if done[jj, ii]:
                continue
            done[jj, ii] = True
            if out[jj, ii] <= z + eps:
                out[jj, ii] = z + eps
            heapq.heappush(heap, (out[jj, ii], np.int64(jj * W + ii)))
    return out


@njit(cache=True)
def receivers(hf, nbr, dist, outlet, jit=0.0):
    """D8 steepest descent on a cube-sphere graph; jit > 0 adds stochastic slope jitter among lower neighbours."""
    n = hf.shape[0]
    rec = np.full(n, -1, dtype=np.int64)
    slope = np.zeros(n, dtype=np.float32)
    for c in range(n):
        if outlet[c]:
            continue
        best = 0.0
        best_true = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            s_true = (hf[c] - hf[m]) / dist[c, k]
            if s_true <= 0.0:
                continue
            s = s_true * (1.0 + jit * (2.0 * np.random.random() - 1.0)) if jit > 0.0 else s_true
            if s > best:
                best = s
                best_true = s_true
                rec[c] = m
        slope[c] = best_true
    return rec, slope


@njit(cache=True, parallel=True)
def receivers_grid(hf, dx, jit=0.0):
    """Stochastic D8 steepest descent on a 2D grid; only lower neighbours are candidates (acyclic)."""
    H, W = hf.shape
    rec = np.empty(H * W, np.int64)
    rd = np.ones(H * W, np.float64)
    for j in prange(H):
        for i in range(W):
            c = j * W + i
            best = 0.0
            r = c
            d = dx
            for k in range(8):
                jj = j + DJ[k]
                ii = i + DI[k]
                if jj < 0 or ii < 0 or jj >= H or ii >= W:
                    continue
                s = (hf[j, i] - hf[jj, ii]) / (DL[k] * dx)
                if s > 0.0 and jit > 0.0:
                    s *= 1.0 + jit * (2.0 * np.random.random() - 1.0)
                if s > best:
                    best = s
                    r = jj * W + ii
                    d = DL[k] * dx
            rec[c] = r
            rd[c] = d
    return rec, rd


@njit(cache=True)
def accumulate(order, rec, area):
    A = area.copy()
    for idx in range(order.shape[0]):
        c = order[idx]
        r = rec[c]
        if r >= 0 and r != c:
            A[r] += A[c]
    return A


@njit(cache=True)
def accumulate_grid(order_down, rec, w):
    A = w.copy()
    for q in range(order_down.size):
        c = order_down[q]
        r = rec[c]
        if r != c:
            A[r] += A[c]
    return A


def flow(hf, nbr, dist, area, outlet, jit=0.0):
    rec, slope = receivers(hf, nbr, dist, outlet, jit)
    order = np.argsort(-hf, kind="stable")
    return accumulate(order, rec, area.astype(np.float64)), rec, slope


# ----------------------------------------------------------------------------------------- implicit SPL + sediment + failure + Roering + talus
@njit(cache=True)
def spl_implicit(h, order_down, rec, rd, A, K, m, dt):
    """Braun & Willett (2013) O(n) implicit stream power (n = 1), downstream first. Erosion only."""
    hn = h.copy()
    n = order_down.size
    for q in range(n - 1, -1, -1):
        c = order_down[q]
        r = rec[c]
        if r < 0 or r == c:
            continue
        F = K[c] * dt * (A[c] ** m) / rd[c]
        v = (h[c] + F * hn[r]) / (1.0 + F)
        if v < hn[c]:
            hn[c] = v
    return hn


@njit(cache=True)
def spl_implicit_graph(h, order_down, rec, dist_rec, A, K, m, dt, floor):
    """Braun & Willett (2013) O(n) implicit stream power on a cube-sphere graph with per-cell K(p) and base floor."""
    hn = h.astype(np.float64).copy()
    n = order_down.size
    for q in range(n - 1, -1, -1):
        c = order_down[q]
        r = rec[c]
        if r < 0 or r == c:
            continue
        d = dist_rec[c]
        if d <= 0.0:
            continue
        F = K[c] * dt * (A[c] ** m) / d
        v = (h[c] + F * hn[r]) / (1.0 + F)
        if v < floor[c]:
            v = floor[c]
        if v < hn[c]:
            hn[c] = v
    return hn


def incise_step(h, hf, A, rec, dist_rec, K, m_exp, n_exp, dt, floor, order_down=None):
    """Upgraded stream-power incision using Braun & Willett (2013) implicit solver (accepts scalar or per-cell K)."""
    if order_down is None:
        order_down = np.argsort(-hf, kind="stable")
    K_arr = np.broadcast_to(np.asarray(K, np.float64), h.shape)
    out = spl_implicit_graph(np.asarray(hf, np.float64), order_down, rec, np.asarray(dist_rec, np.float64),
                             np.asarray(A, np.float64), np.ascontiguousarray(K_arr), float(m_exp), float(dt),
                             np.asarray(floor, np.float64))
    return np.minimum(h.astype(np.float64), out).astype(h.dtype)


@njit(cache=True)
def route_sediment(hn, eroded, order_down, rec, rd, A, kc, smax, dx2, outlet_flat):
    """Capacity-limited fluvial transport (Yuan et al. 2019), upstream -> downstream O(n). Produces fans."""
    n = order_down.size
    Qs = np.zeros(n, np.float64)
    dep = np.zeros(n, np.float64)
    for q in range(n):
        c = order_down[q]
        Qs[c] += eroded[c] * dx2
        r = rec[c]
        if r < 0 or r == c or outlet_flat[c]:
            continue
        S = (hn[c] - hn[r]) / rd[c]
        if S < 0.0:
            S = 0.0
        cap = kc * A[c] * S
        if Qs[c] > cap:
            room = hn[r] + smax * rd[c] - hn[c]
            if room > 0.0:
                dz = min((Qs[c] - cap) / dx2, room)
                dep[c] = dz
                Qs[c] -= dz * dx2
        Qs[r] += Qs[c]
    return dep


@njit(cache=True)
def route_sediment_graph(hn, eroded, order_down, rec, dist_rec, A, kc, smax, area, outlet_flat):
    """Capacity-limited sediment transport on a cube-sphere flat graph (variable cell area)."""
    n = order_down.size
    Qs = np.zeros(n, np.float64)
    dep = np.zeros(n, np.float64)
    for q in range(n):
        c = order_down[q]
        Qs[c] += eroded[c] * area[c]
        r = rec[c]
        if r < 0 or r == c or outlet_flat[c]:
            continue
        d = dist_rec[c]
        if d <= 0.0:
            continue
        S = (hn[c] - hn[r]) / d
        if S < 0.0:
            S = 0.0
        cap = kc * A[c] * S
        if Qs[c] > cap:
            room = hn[r] + smax * d - hn[c]
            if room > 0.0:
                dz = min((Qs[c] - cap) / max(area[c], 1.0), room)
                dep[c] = dz
                Qs[c] -= dz * area[c]
        Qs[r] += Qs[c]
    return dep


@njit(cache=True, parallel=True)
def rock_failure(B, T, Q, e, cot, Wt, P, Wtot, dz, cd, dx, rate, age):
    """Stratigraphic column failure on a 2D grid: hard beds shed when run integral W(p) exceeds distance."""
    H, W = B.shape
    out = np.zeros((H, W), np.float64)
    for j in prange(H):
        for i in range(W):
            b = B[j, i]
            q = Q[j, i]
            pb = b * cd + q
            Wb = _W(e, Wt, P, Wtot, dz, pb)
            zmin = b
            for k in range(8):
                jj = j + DJ[k]
                ii = i + DI[k]
                if jj < 0 or ii < 0 or jj >= H or ii >= W:
                    continue
                hk = B[jj, ii] + T[jj, ii]
                if hk >= b:
                    continue
                d = DL[k] * dx
                pk = hk * cd + q
                Wk = _W(e, Wt, P, Wtot, dz, pk)
                need = (Wb - Wk) / cd
                if need > d:
                    ps = _Winv(e, Wt, P, Wtot, dz, Wk + d * cd)
                    zs = (ps - q) / cd
                    if zs < zmin:
                        zmin = zs
            if zmin < b:
                out[j, i] = rate * (b - zmin)
                age[j, i] = 0.0
    return out


@njit(cache=True, parallel=True)
def rock_failure_graph(B, T, Q, nbr, dist, e, Wt, P, Wtot, dz, cd, rate, age):
    """Stratigraphic column failure on a cube-sphere graph."""
    n = B.shape[0]
    out = np.zeros(n, np.float64)
    for c in prange(n):
        b = B[c]
        q = Q[c]
        pb = b * cd + q
        Wb = _W(e, Wt, P, Wtot, dz, pb)
        zmin = b
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            hk = B[m] + T[m]
            if hk >= b:
                continue
            d = dist[c, k]
            pk = hk * cd + q
            Wk = _W(e, Wt, P, Wtot, dz, pk)
            need = (Wb - Wk) / cd
            if need > d:
                ps = _Winv(e, Wt, P, Wtot, dz, Wk + d * cd)
                zs = (ps - q) / cd
                if zs < zmin:
                    zmin = zs
        if zmin < b:
            out[c] = rate * (b - zmin)
            age[c] = 0.0
    return out


@njit(cache=True, parallel=True)
def weather(B, T, Q, e, Wmt, P, dz, cd, w0, hstar, dt):
    """Bedrock -> regolith weathering rate: w0 * Wmult(p) * exp(-T/h*) * dt."""
    H, W = B.shape
    out = np.zeros((H, W), np.float64)
    for j in prange(H):
        for i in range(W):
            p = B[j, i] * cd + Q[j, i]
            out[j, i] = w0 * _tab(e, Wmt, P, dz, p) * math.exp(-T[j, i] / hstar) * dt
    return out


@njit(cache=True, parallel=True)
def weather_graph(B, T, Q, e, Wmt, P, dz, cd, w0, hstar, dt):
    n = B.shape[0]
    out = np.zeros(n, np.float64)
    for c in prange(n):
        p = B[c] * cd + Q[c]
        out[c] = w0 * _tab(e, Wmt, P, dz, p) * math.exp(-T[c] / hstar) * dt
    return out


@njit(cache=True, parallel=True)
def hillslope_diffusion_roering(B, T, fl, dx, D, Sc, dt, outlet, substeps=4, rock_share=0.15):
    """Nonlinear hillslope sediment transport (Roering, Kirchner & Dietrich 1999):
        q = D * S / (1 - (S / Sc)^2)
    Diffuses soil/regolith cover T (and gently rounds weathered rock crests by rock_share on sub-critical
    slopes) so range hillslopes stay well below critical gradient Sc while sharpening near threshold crests.
    Flux-limited and sub-stepped for unconditional stability without clamping fine-scale cliffs."""
    H, W = B.shape
    Bn = B.copy()
    Tn = T.copy()
    if D <= 0.0 or dt <= 0.0:
        return Bn, Tn
    dt_sub = dt / float(max(substeps, 1))
    inv_sc2 = 1.0 / max(Sc * Sc, 1e-6)
    inv_dx = 1.0 / dx
    # Effective stability cap per substep: max 0.18 of height difference moved across any single face
    for _ in range(substeps):
        h = Bn + Tn
        dT = np.zeros((H, W), np.float64)
        dB = np.zeros((H, W), np.float64)
        for j in prange(H):
            for i in range(W):
                if outlet[j, i]:
                    continue
                hc = h[j, i]
                tc = Tn[j, i]
                net_t = 0.0
                net_b = 0.0
                for k in range(4):  # 4-neighbour conservative finite volume
                    jj = j + DJ[k]
                    ii = i + DI[k]
                    if jj < 0 or ii < 0 or jj >= H or ii >= W:
                        continue
                    dh = h[jj, ii] - hc  # positive = inflow from neighbour
                    S = abs(dh) * inv_dx
                    # Only apply soil-mantled diffusion below cliff threshold (~60 deg) so cliffs stay sharp
                    if S > 1.75:
                        continue
                    r2 = min(S * S * inv_sc2, 0.88)
                    # Nonlinear diffusivity D_eff = D / (1 - (S/Sc)^2)
                    cfl = min(D * dt_sub * inv_dx * inv_dx / (1.0 - r2), 0.18)
                    flux = cfl * dh
                    if flux > 0.0:
                        # inflow from neighbour's cover (or soft crest weathering)
                        avail_t = Tn[jj, ii] * 0.22
                        ft = min(flux, avail_t)
                        fb = (flux - ft) * rock_share
                        net_t += ft
                        net_b += fb
                    elif flux < 0.0:
                        out_f = -flux
                        avail_t = tc * 0.22
                        ft = min(out_f, avail_t)
                        fb = (out_f - ft) * rock_share
                        net_t -= ft
                        net_b -= fb
                dT[j, i] = net_t
                dB[j, i] = net_b
        for j in prange(H):
            for i in range(W):
                if not outlet[j, i]:
                    tn = Tn[j, i] + dT[j, i]
                    Tn[j, i] = tn if tn > 0.0 else 0.0
                    Bn[j, i] = Bn[j, i] + dB[j, i]
    return Bn, Tn


@njit(cache=True, parallel=True)
def talus_relax(B, T, fl, tanR, dx, frac, send, outlet):
    """One Jacobi pass on a 2D grid: loose cover above per-cell repose (32-36 deg) moves to all lower neighbours."""
    H, W = B.shape
    for j in prange(H):
        for i in range(W):
            for k in range(8):
                send[j, i, k] = 0.0
            t = T[j, i]
            if t <= 1e-6:
                continue
            hc = B[j, i] + t
            tot = 0.0
            mx = 0.0
            for k in range(8):
                jj = j + DJ[k]
                ii = i + DI[k]
                if jj < 0 or ii < 0 or jj >= H or ii >= W:
                    continue
                ex = hc - (B[jj, ii] + T[jj, ii]) - tanR[j, i] * DL[k] * dx
                if ex > 0.0:
                    send[j, i, k] = ex
                    tot += ex
                    if ex > mx:
                        mx = ex
            if tot <= 0.0:
                continue
            amt = min(t, frac * mx)
            for k in range(8):
                send[j, i, k] = send[j, i, k] / tot * amt
    Tn = T.copy()
    fln = fl.copy()
    for j in prange(H):
        for i in range(W):
            outv = 0.0
            for k in range(8):
                outv += send[j, i, k]
            inv = 0.0
            inf = 0.0
            for k in range(8):
                jj = j - DJ[k]
                ii = i - DI[k]
                if jj < 0 or ii < 0 or jj >= H or ii >= W:
                    continue
                s = send[jj, ii, k]
                if s > 0.0:
                    inv += s
                    inf += s * fl[jj, ii]
            keep = T[j, i] - outv
            tn = keep + inv
            if outlet[j, i]:
                tn = keep
                inv = 0.0
                inf = 0.0
            Tn[j, i] = tn
            if tn > 1e-9:
                fln[j, i] = (keep * fl[j, i] + inf) / tn
    return Tn, fln


@njit(cache=True, parallel=True)
def talus_relax_graph(B, T, fl, tanR, nbr, rev, dist, frac, outlet):
    """One Jacobi repose pass on a cube-sphere graph (zero scan bias)."""
    n = B.shape[0]
    send = np.zeros((n, 8), np.float64)
    for c in prange(n):
        t = T[c]
        if t <= 1e-6:
            continue
        hc = B[c] + t
        tot = 0.0
        mx = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            ex = hc - (B[m] + T[m]) - tanR[c] * dist[c, k]
            if ex > 0.0:
                send[c, k] = ex
                tot += ex
                if ex > mx:
                    mx = ex
        if tot <= 0.0:
            continue
        amt = min(t, frac * mx)
        for k in range(8):
            send[c, k] = send[c, k] / tot * amt
    Tn = T.copy()
    fln = fl.copy()
    for c in prange(n):
        outv = 0.0
        for k in range(8):
            outv += send[c, k]
        inv = 0.0
        inf = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            q = rev[c, k]
            if q >= 0:
                s = send[m, q]
                if s > 0.0:
                    inv += s
                    inf += s * fl[m]
        keep = T[c] - outv
        tn = keep if outlet[c] else (keep + inv)
        Tn[c] = tn
        if tn > 1e-9:
            fln[c] = (keep * fl[c] + (0.0 if outlet[c] else inf)) / tn
    return Tn, fln


@njit(cache=True, parallel=True)
def lith_fields(B, Q, e, Kt, colt, P, dz, cd):
    H, W = B.shape
    K = np.empty((H, W), np.float64)
    C = np.empty((H, W), np.float64)
    for j in prange(H):
        for i in range(W):
            p = B[j, i] * cd + Q[j, i]
            K[j, i] = _tab(e, Kt, P, dz, p)
            C[j, i] = p
    return K, C


@njit(cache=True, parallel=True)
def lith_fields_graph(B, Q, e, Kt, P, dz, cd):
    n = B.shape[0]
    K = np.empty(n, np.float64)
    p_out = np.empty(n, np.float64)
    for c in prange(n):
        p = B[c] * cd + Q[c]
        K[c] = _tab(e, Kt, P, dz, p)
        p_out[c] = p
    return K, p_out


class Model:
    """Coupled multi-physics layered landscape model on a 2D regular grid:
    uplift -> Priority-Flood+eps -> stochastic D8 -> Ac = Ac0*Kr^-1.5 -> implicit SPL K(p)
    -> capacity-limited sediment routing -> weathering -> rock failure -> Roering diffusion -> Jacobi talus."""

    def __init__(self, B0, dx, col, outlet, uplift, K0, m=0.5, Ksed_mult=6.0, kc=0.02, smax=0.08,
                 w0=2e-5, hstar=0.5, fail_rate=0.5, repose=(32.0, 36.0), runoff=1.0, seed=1, T0=None, Ac0=300.0,
                 jit=0.35, roering_D=0.0, roering_Sc=0.90, roering_rock_share=0.15):
        self.B = B0.astype(np.float64).copy()
        H, W = B0.shape
        self.T = np.zeros_like(self.B) if T0 is None else T0.astype(np.float64).copy()
        self.fl = np.zeros_like(self.B)
        self.age = np.zeros_like(self.B)
        self.dx = float(dx)
        self.col = col
        self.outlet = outlet.astype(np.bool_)
        self.U = np.broadcast_to(uplift, B0.shape).astype(np.float64).copy()
        self.U[self.outlet] = 0.0
        self.K0 = K0
        self.m = float(m)
        self.Ksed = K0 * Ksed_mult
        self.kc, self.smax, self.w0, self.hstar, self.fail_rate = kc, smax, w0, hstar, fail_rate
        self.Ac0 = float(Ac0)
        self.jit = float(jit)
        self.roering_D = float(roering_D)
        self.roering_Sc = float(roering_Sc)
        self.roering_rock_share = float(roering_rock_share)
        rng = np.random.default_rng(seed)
        ang = rng.uniform(repose[0], repose[1], B0.shape)
        self.tanR = np.tan(np.radians(ang))
        X, Y = np.meshgrid(np.arange(W) * dx, np.arange(H) * dx)
        self.Q = col.q_of(X, Y)
        self.send = np.zeros((H, W, 8), np.float64)
        self.runoff = float(runoff)
        self.t = 0.0
        self.A = np.full(H * W, dx * dx, np.float64)

    @property
    def h(self):
        return self.B + self.T

    def step(self, dt, talus_passes=12, do_fluvial=True):
        e, cot, Kt, Wmt, colt, Wt, P, Wtot, dz, cd = self.col.arrays()
        H, W = self.B.shape
        dx2 = self.dx * self.dx
        # 1. Tectonic uplift
        self.B += self.U * dt
        self.age += dt
        if do_fluvial:
            # 2. Priority-Flood + eps drainage; lakes become playas
            h = self.B + self.T
            hf = fill_eps(h, self.outlet, 1e-4)
            lake = hf - h
            self.T += lake
            self.fl = np.where(lake > 1e-3, 1.0, self.fl)
            rec, rd = receivers_grid(hf, self.dx, self.jit)
            order = np.argsort(-hf.ravel(), kind="stable")
            A = accumulate_grid(order, rec, np.full(H * W, dx2 * self.runoff, np.float64))
            self.A = A
            # 3. Layered-erodibility implicit stream power with channel-head threshold Ac = Ac0 * Kr^-1.5
            Kr, _ = lith_fields(self.B, self.Q, e, Kt, colt, P, dz, cd)
            Ac = self.Ac0 * np.maximum(Kr, 1e-3) ** -1.5
            Ah = A.reshape(H, W)
            gate = np.clip((Ah - Ac) / Ac, 0.0, 1.0)
            K = (np.where(self.T > 0.5, self.Ksed, self.K0 * Kr) * gate).ravel()
            hv = hf.ravel()
            hn = spl_implicit(hv, order, rec, rd, A, K, self.m, dt)
            E = hv - hn
            # 4. Capacity-limited sediment routing (fans)
            dep = route_sediment(hn, E, order, rec, rd, A, self.kc, self.smax, dx2, self.outlet.ravel())
            E2 = E.reshape(H, W)
            fromT = np.minimum(E2, self.T)
            self.T -= fromT
            self.B -= (E2 - fromT)
            D2 = dep.reshape(H, W)
            tn = self.T + D2
            self.fl = np.where(tn > 1e-9, (self.T * self.fl + D2) / np.maximum(tn, 1e-9), self.fl)
            self.T = tn
        # 5. Weathering of exposed bedrock
        wv = weather(self.B, self.T, self.Q, e, Wmt, P, dz, cd, self.w0, self.hstar, dt)
        self.B -= wv
        self.fl = np.where(self.T + wv > 1e-9, self.T * self.fl / np.maximum(self.T + wv, 1e-9), self.fl)
        self.T += wv * 1.2
        # 6. Stratigraphic rock failure -> talus + age reset
        f = rock_failure(self.B, self.T, self.Q, e, cot, Wt, P, Wtot, dz, cd, self.dx, self.fail_rate, self.age)
        self.B -= f
        self.fl = np.where(self.T + f > 1e-9, self.T * self.fl / np.maximum(self.T + f, 1e-9), self.fl)
        self.T += f * 1.3
        # 7. Nonlinear hillslope diffusion (Roering 1999) when enabled (ranges / soil-mantled slopes)
        if self.roering_D > 0.0:
            self.B, self.T = hillslope_diffusion_roering(
                self.B, self.T, self.fl, self.dx, self.roering_D, self.roering_Sc, dt, self.outlet,
                substeps=4, rock_share=self.roering_rock_share,
            )
        # 8. Jacobi talus relaxation (32-36 deg repose)
        for _ in range(talus_passes):
            self.T, self.fl = talus_relax(self.B, self.T, self.fl, self.tanR, self.dx, 0.5, self.send, self.outlet)
        self.T[self.outlet] = 0.0
        self.t += dt

    def lithology(self):
        e, cot, Kt, Wmt, colt, Wt, P, Wtot, dz, cd = self.col.arrays()
        p = self.B * self.col.cd + self.Q
        k = np.floor(p / P)
        u = p - k * P
        idx = np.clip((u / dz).astype(np.int64), 0, e.size - 1)
        return p, colt[idx], 1.0 / Kt[idx]


# ----------------------------------------------------------------------------------------- Murray-Paola braided wadis
@njit(cache=True)
def braid_step(B, T, src_q, src_s, rain, dx, Kq, m, C, capmax, dzmax, dt, order, outlet, mobile):
    """Murray & Paola (1994) cellular braided river model generalized to MFD in elevation order."""
    H, W = B.shape
    n = H * W
    Q = np.zeros(n, np.float64)
    Qs = np.zeros(n, np.float64)
    dh = np.zeros(n, np.float64)
    for q in range(n):
        c = order[q]
        j = c // W
        i = c - j * W
        Q[c] += rain + src_q[j, i]
        Qs[c] += src_s[j, i]
        if outlet[j, i]:
            continue
        hc = B[j, i] + T[j, i]
        wsum = 0.0
        s_k = np.zeros(8, np.float64)
        for k in range(8):
            jj = j + DJ[k]
            ii = i + DI[k]
            if jj < 0 or ii < 0 or jj >= H or ii >= W:
                continue
            s = (hc - B[jj, ii] - T[jj, ii]) / (DL[k] * dx)
            if s > 0.0:
                s_k[k] = s
                wsum += math.sqrt(s)
        if wsum <= 0.0:
            if mobile[j, i]:
                dh[c] += min(Qs[c] * dt / (dx * dx), dzmax)
            continue
        out_s = 0.0
        mob = mobile[j, i]
        avail = T[j, i] * dx * dx / dt
        for k in range(8):
            if s_k[k] <= 0.0:
                continue
            f = math.sqrt(s_k[k]) / wsum
            qk = Q[c] * f
            jj = j + DJ[k]
            ii = i + DI[k]
            r = jj * W + ii
            Q[r] += qk
            give = Qs[c] * f
            if mob:
                x = qk * s_k[k] + C
                cap = Kq * x * x * math.sqrt(x) if m == 2.5 else Kq * (x ** m)
                if cap > capmax:
                    cap = capmax
                d = (cap - give) * 0.5
                if d > 0.0:
                    d = min(d, avail * f)
                give = give + d
                if give < 0.0:
                    give = 0.0
            Qs[r] += give
            out_s += give
        if mob:
            dz = (Qs[c] - out_s) * dt / (dx * dx)
            if dz > dzmax:
                dz = dzmax
            if dz < -dzmax:
                dz = -dzmax
            if T[j, i] + dz < 0.0:
                dz = -T[j, i]
            dh[c] += dz
    return dh, Q


@njit(cache=True, parallel=True)
def bank_collapse(B, T, dx, tanb, iters):
    """Jacobi bank collapse at angle tanb (typically 28 deg) so braided bars shed symmetrically."""
    H, W = B.shape
    cur = T.copy()
    send = np.zeros((H, W, 8), np.float64)
    for _ in range(iters):
        for j in prange(H):
            for i in range(W):
                for k in range(8):
                    send[j, i, k] = 0.0
                t = cur[j, i]
                if t <= 1e-6:
                    continue
                hc = B[j, i] + t
                tot = 0.0
                mx = 0.0
                for k in range(8):
                    jj = j + DJ[k]
                    ii = i + DI[k]
                    if jj < 0 or ii < 0 or jj >= H or ii >= W:
                        continue
                    ex = hc - (B[jj, ii] + cur[jj, ii]) - tanb * DL[k] * dx
                    if ex > 0.0:
                        send[j, i, k] = ex
                        tot += ex
                        if ex > mx:
                            mx = ex
                if tot > 0.0:
                    amt = min(t, 0.25 * mx)
                    for k in range(8):
                        send[j, i, k] = send[j, i, k] / tot * amt
        nxt = cur.copy()
        for j in prange(H):
            for i in range(W):
                outv = 0.0
                inv = 0.0
                for k in range(8):
                    outv += send[j, i, k]
                    jj = j - DJ[k]
                    ii = i - DI[k]
                    if 0 <= jj < H and 0 <= ii < W:
                        inv += send[jj, ii, k]
                nxt[j, i] = max(cur[j, i] - outv + inv, 0.0)
        cur = nxt
    return cur


# ----------------------------------------------------------------------------------------- aeolian shear, shadow & yardang abrasion
def aeolian_shear(h, dx, A=3.0, Bc=1.0, smooth_m=8.0):
    """Jackson-Hunt / Kroy Fourier relative wind shear-stress perturbation tau' over relief h (wind along +x)."""
    H, W = h.shape
    hp = h - h.mean()
    Hh = np.fft.rfft2(hp)
    ky = np.fft.fftfreq(H, dx)[:, None] * 2.0 * np.pi
    kx = np.fft.rfftfreq(W, dx)[None, :] * 2.0 * np.pi
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1.0
    ker = A * (kx * kx / k + 1j * Bc * kx) * np.exp(-((k * smooth_m) ** 2) * 0.5)
    ker[0, 0] = 0.0
    return np.fft.irfft2(ker * Hh, s=(H, W))


@njit(cache=True, parallel=True)
def shadow_mask(h, dx, tan_s):
    """15-degree downwind aerodynamic shadow mask (Werner 1995), wind along +x."""
    H, W = h.shape
    out = np.zeros((H, W), np.float64)
    for j in prange(H):
        line = -1e9
        for i in range(W):
            line = line - tan_s * dx
            depth = line - h[j, i]
            if depth > 0.0:
                out[j, i] = min(depth / 0.5, 1.0)
            if h[j, i] > line:
                line = h[j, i]
    return out


def aniso_fracture(H, W, dx, along_m=140.0, across_m=22.0, seed=11):
    """Anisotropic fracture erodibility field stretched along-wind (140 m along x 22 m across) for yardangs."""
    rng = np.random.default_rng(seed)
    ky = np.fft.fftfreq(H, dx)[:, None]
    kx = np.fft.rfftfreq(W, dx)[None, :]
    amp = np.exp(-((kx * along_m) ** 2 + (ky * across_m) ** 2) * 2.0)
    amp[0, 0] = 0.0
    f = np.fft.irfft2(amp * (rng.normal(size=amp.shape) + 1j * rng.normal(size=amp.shape)), s=(H, W))
    return (f - f.mean()) / (f.std() + 1e-12)


@njit(cache=True)
def aeolian_march(h, hs, tau, sh, erod, dx, q0=0.6, ls=6.0, tau_t=0.6, cab=0.045, gamma=6.0, lat=1.2, defl=0.004, kap=0.08):
    """Downwind saltation march with lateral trough funnelling and yardang bedrock abrasion E = cab*q*(tau-tau_t)."""
    H, W = h.shape
    q = np.full(H, q0, np.float64)
    E = np.zeros((H, W), np.float64)
    Q = np.zeros((H, W), np.float64)
    tmp = np.zeros(H, np.float64)
    for i in range(1, W):
        for j in range(H):
            tmp[j] = q[j]
        for j in range(H):
            jn = (j + 1) % H
            js = (j - 1) % H
            out = 0.0
            dn = hs[j, i] - hs[jn, i]
            ds = hs[j, i] - hs[js, i]
            if dn > 0.0:
                out += min(lat * dn / dx, 0.25)
            if ds > 0.0:
                out += min(lat * ds / dx, 0.25)
            mv = tmp[j] * out * 0.5
            q[j] -= mv * 2.0
            if dn > 0.0 and ds > 0.0:
                q[jn] += mv * (dn / (dn + ds)) * 2.0
                q[js] += mv * (ds / (dn + ds)) * 2.0
            elif dn > 0.0:
                q[jn] += mv * 2.0
            elif ds > 0.0:
                q[js] += mv * 2.0
            else:
                q[j] += mv * 2.0
        for j in range(H):
            tmp[j] = q[j]
        for j in range(H):
            q[j] = tmp[j] + kap * (tmp[(j + 1) % H] + tmp[(j - 1) % H] - 2.0 * tmp[j])
        for j in range(H):
            t = tau[j, i]
            qs = max(t - tau_t, 0.0) ** 1.5
            qs *= (1.0 - sh[j, i])
            q[j] += (qs - q[j]) * min(dx / ls, 1.0)
            if q[j] < 0.0:
                q[j] = 0.0
            slope = (h[j, i] - h[j, i - 1]) / dx
            wind_face = 1.0 + gamma * max(slope, 0.0)
            e = (cab * q[j] * wind_face + defl * max(t - tau_t, 0.0)) * erod[j, i] * (1.0 - sh[j, i])
            E[j, i] = e
            Q[j, i] = q[j]
    return E, Q


# ----------------------------------------------------------------------------------------- cube-sphere climate / wind / sand helpers
# NOTE: smooth() and smooth_km() are for CLIMATE / WIND / SAND-SHEET ENVELOPES ONLY.
# Never apply smooth() or smooth_km() to topographic relief!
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
    """Smoothing for climate, wind and supply-envelope fields ONLY (stripped from relief)."""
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
    """The gradient on the tangent plane (metres per metre), from the four axis neighbours."""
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
    """The zonal and meridional wind (m/s; + is east and north) of a dry world's three cells by latitude."""
    a = np.abs(lat)
    sgn = np.sign(lat)
    u_h = -trade * np.sin(np.pi * np.clip(a / edge, 0, 1)) ** 0.8
    v_h = -sgn * merid * np.sin(np.pi * np.clip(a / edge, 0, 1))
    f = np.clip((a - edge) / (polar - edge), 0, 1)
    u_f = wester * np.sin(np.pi * f)
    v_f = sgn * 0.5 * merid * np.sin(np.pi * f)
    p = np.clip((a - polar) / (90 - polar), 0, 1)
    u_p = -0.5 * trade * np.sin(np.pi * p)
    v_p = -sgn * 0.3 * merid * np.sin(np.pi * p)
    return u_h + u_f + u_p, v_h + v_f + v_p


def winds(d, east, north, lat, g, belts, steer):
    """A season's wind near the ground as 3D tangent vectors (m/s), steered by terrain."""
    u, v = belt_wind(lat, **belts)
    w = east * u[:, None] + north * v[:, None]
    gl = np.linalg.norm(g, axis=1, keepdims=True)
    gh = g / np.maximum(gl, 1e-9)
    up = np.sum(w * gh, axis=1, keepdims=True)
    k = np.clip(gl / steer["slope"], 0, 1)
    w = w - k * np.maximum(up, 0) * gh * steer["turn"]
    return w.astype(np.float32)


@njit(cache=True, parallel=True)
def route_weights(w, e, nbr, power):
    """How a cell's blown sand splits among its neighbours: by how well each lies downwind."""
    n = w.shape[0]
    out = np.zeros((n, 8), dtype=np.float32)
    for c in prange(n):
        wl = np.sqrt(w[c, 0] ** 2 + w[c, 1] ** 2 + w[c, 2] ** 2)
        if wl < 1e-6:
            continue
        s = 0.0
        for k in range(8):
            if nbr[c, k] < 0:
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
def sphere_wind_shear_shadow(h, w, nbr, dist, e, tan_shadow):
    """Cube-sphere topographic shear perturbation (1 + tau') and 15-degree lee shadow factor (0..1) per cell."""
    n = h.shape[0]
    tau_mult = np.ones(n, dtype=np.float32)
    shadow = np.zeros(n, dtype=np.float32)
    for c in prange(n):
        wl = np.sqrt(w[c, 0] ** 2 + w[c, 1] ** 2 + w[c, 2] ** 2)
        if wl < 1e-6:
            continue
        wx, wy, wz = w[c, 0] / wl, w[c, 1] / wl, w[c, 2] / wl
        up_slope = 0.0
        max_shadow = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            # e[c, k] points from c toward m; upwind neighbour has e . w < 0
            dot = e[c, k, 0] * wx + e[c, k, 1] * wy + e[c, k, 2] * wz
            sl = (h[m] - h[c]) / dist[c, k]
            if dot < -0.35:
                # Upwind crest rising above c casts a 15 deg aerodynamic shadow
                if sl > tan_shadow:
                    sh = min((sl - tan_shadow) / tan_shadow, 1.0)
                    if sh > max_shadow:
                        max_shadow = sh
                # Windward face (h[c] > h[m]) speeds up shear (Jackson-Hunt speed-up)
                up_slope += (-sl) * (-dot)
        # Clamp shear perturbation to physical speed-up range [0.35, 2.2]
        tm = 1.0 + 2.5 * up_slope
        if tm < 0.35:
            tm = 0.35
        elif tm > 2.2:
            tm = 2.2
        tau_mult[c] = tm
        shadow[c] = max_shadow
    return tau_mult, shadow


@njit(cache=True, parallel=True)
def sand_step(B, Q, cap, wts, nbr, rev, rate, tau_mult=None, shadow=None, bedrock=None, erod=None, cab=0.0):
    """One hop of blown sand with optional topographic shear (1+tau'), 15-deg shadow zeroing,
    and yardang bedrock abrasion E = cab * q * max(tau_mult - 0.6, 0) * erod on bare rock."""
    n = B.shape[0]
    out = np.empty_like(Q)
    carry = np.empty_like(Q)
    has_tau = tau_mult is not None
    has_sh = shadow is not None
    has_abr = bedrock is not None and erod is not None and cab > 0.0
    for c in prange(n):
        q = Q[c]
        c_eff = cap[c]
        if has_tau:
            c_eff *= tau_mult[c]
        sh = shadow[c] if has_sh else 0.0
        c_eff *= (1.0 - sh)
        if q > c_eff:
            dep = (q - c_eff) * rate
            B[c] += dep
            q -= dep
        else:
            lift = min(B[c], (c_eff - q) * rate)
            B[c] -= lift
            q += lift
        # Yardang abrasion on bare exposed bedrock (B < 0.2 m) outside lee shadows
        if has_abr and B[c] < 0.2 and sh < 0.9:
            tm = tau_mult[c] if has_tau else 1.0
            if tm > 0.6:
                bedrock[c] -= cab * q * (tm - 0.6) * erod[c] * (1.0 - sh)
        carry[c] = q
    for c in prange(n):
        s = 0.0
        for k in range(8):
            m = nbr[c, k]
            if m < 0:
                continue
            q = rev[c, k]
            if q >= 0:
                s += carry[m] * wts[m, q]
        out[c] = s
    for c in prange(n):
        t = 0.0
        for k in range(8):
            t += wts[c, k]
        if t == 0.0:
            B[c] += carry[c]
    return out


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
    """Smoothing over radius `km` for climate, wind and broad basin-envelope fields ONLY (never relief)."""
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


def slope_deg(h, dx):
    gy, gx = np.gradient(h, dx)
    return np.degrees(np.arctan(np.hypot(gx, gy)))
