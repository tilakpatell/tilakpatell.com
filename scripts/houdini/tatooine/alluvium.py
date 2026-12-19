"""Fans and washes at a metre: what water leaves where the canyons open onto the plain.

Real fans (Death Valley's, the Atacama's, southern Tunisia's) are not smooth cones. They are a patchwork of
surfaces of different ages: the active belt, where the last floods ran, braided into threads round gravel bars
with boulder levees at their sides; younger lobes beside it, their bars and swales still sharp; older surfaces
standing a metre or two higher near the apex, flattened into desert pavement and darkened by varnish, their
edges cut by small rills. The active belt runs in a trench at the fan's head and comes out onto the surface
further down, where the surfaces converge.

Everything here is worked in coordinates that follow the water: on a fan, the distance from the apex and the
arc across it; in a wash, the distance along its line and across it. On a fan the arc is read in radial bands,
each with its own noise, so a thread keeps its width as it runs out and threads part and join from one band to
the next, never spokes from the apex.

    shape(X, Z, cell, mouths, lines, wash, open_, seed, R) -> dh, fields

`mouths` are (x, z, L, axis x, axis z): a fan's apex, its length scale (m) and the way it opens. `lines` are the
washes' lines of (x, z, half width) from layout.washes. `wash` is the active belt (0..1) and `open_` where the plain
is (0..1). Returns the height to add (m) and the fields: age (0 active .. 1 oldest), thread (active and young
channels), bar, swale (abandoned channels and the lows between bars, where silt lies), levee, boulderM (size of
the stones in a boulder train, m).
"""
import math

import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

from layout import fbm
from terrain_lib import smoothstep

DEFAULT = {
    'youngBeltShare': [1.3, 2.6],      # the young lobes reach this many half-widths of the active belt from its line
    'riseM': [0.35, 1.0, 1.9],         # young, middle and old surfaces stand this high over the active belt at the apex
    'riseFar': 0.3,                    # ... and this share of it two fan lengths out, where the surfaces converge
    'scarpM': 6.0,                     # an old surface's edge falls over about this width
    'threadM': 9.0,                    # threads are about this far across, and run out five times as far
    'threadDepthM': [0.45, 0.25],      # in the active belt, in the young lobes
    'barM': [14.0, 0.3],               # bars: across, height
    'leveeM': 0.35,                    # boulder levees beside the threads near the apex
    'boulderM': [0.3, 1.2],            # the stones in them, toe to apex
    'rillM': [18.0, 0.45],             # rills on the old surfaces: spacing, depth at the edge
    'rillReachM': 60.0,                # how far in from an old surface's edge they cut
    'microM': [0.03, 0.012],           # cobble roughness of the young surfaces, of the pavement (RMS, m)
    'fabricM': [0.55, 0.2],             # the bar-and-swale fabric left on a surface, young and old (RMS, m)
}


def _bands(r):
    """Weights of the radial bands at r (m): centres 40 m to 2.5 km, a factor of two apart, triangles in log r."""
    centres = 40.0 * 2.0 ** np.arange(7)
    lr = np.log2(np.maximum(r, 1.0) / 40.0)
    out = []
    for i, c in enumerate(centres):
        w = np.clip(1 - np.abs(lr - i), 0, 1)
        if i == 0:
            w = np.where(lr < 0, 1.0, w)
        if i == len(centres) - 1:
            w = np.where(lr > i, 1.0, w)
        out.append((c, w.astype(np.float32)))
    return out


class FanFrame:
    """Polar coordinates about the fans' apexes. r, L (and so r / L) are the nearest fan's by distance over its length;
    the noise is every near fan's, weighted by how near, so no seam runs where the nearest fan changes."""

    def __init__(self, X, Z, mouths, soft=0.25):
        qs, self.polar = [], []
        for k, (mx, mz, L, ax, az) in enumerate(mouths):
            dx, dz = X - mx, Z - mz
            r = np.hypot(dx, dz).astype(np.float32)
            q = r / L
            if q.min() > 4:
                continue
            # the angle from the fan's axis, so the cut at +-pi lies behind the apex, in the rock
            t = np.arctan2(dx * az - dz * ax, dx * ax + dz * az).astype(np.float32)
            qs.append(q)
            self.polar.append((k, r, t, np.float32(L)))
        if not qs:
            raise ValueError('no fan near the window')
        Q = np.stack(qs)
        near = np.argmin(Q, 0)
        self.r = np.choose(near, [p[1] for p in self.polar]).astype(np.float32)
        self.L = np.choose(near, [np.full(X.shape, p[3], np.float32) for p in self.polar])
        wts = np.exp(-(Q - Q.min(0)) / soft)
        self.wts = (wts / wts.sum(0)).astype(np.float32)

    def noise(self, lam, elong, octaves, seed, kind='plain'):
        """Noise `lam` metres across the flow and elong times that along it."""
        out = np.zeros(self.r.shape, np.float32)
        for (k, r, t, L), wk in zip(self.polar, self.wts):
            if wk.max() < 1e-3:
                continue
            for i, (c, w) in enumerate(_bands(r)):
                ww = w * wk
                if ww.max() < 1e-3:
                    continue
                # each fan its own offset, each band its own seed
                out += ww * fbm(t * c + 9173.0 * k, r / elong, lam, octaves, seed + 31 * i, kind)
        return out


class WashFrame:
    """Distance along each wash's line (s) and across it (n, signed), from the lines laid every 2 m."""

    def __init__(self, X, Z, lines, reach=900.0, workers=4):
        P, T, S, W = [], [], [], []
        for k, L in enumerate(lines):
            xy = L[:, :2].astype(np.float64)
            seg = np.hypot(*np.diff(xy, axis=0).T)
            cum = np.concatenate([[0.0], np.cumsum(seg)])
            s = np.arange(0.0, cum[-1], 2.0)
            x, z, w = np.interp(s, cum, xy[:, 0]), np.interp(s, cum, xy[:, 1]), np.interp(s, cum, L[:, 2])
            x, z = gaussian_filter(x, 4, mode='nearest'), gaussian_filter(z, 4, mode='nearest')
            dx, dz = np.gradient(x), np.gradient(z)
            l = np.hypot(dx, dz) + 1e-9
            P.append(np.stack([x, z], 1)); T.append(np.stack([dx / l, dz / l], 1)); S.append(s + 1e5 * k); W.append(w)
        if not P:
            self.d = np.full(X.shape, np.inf, np.float32)
            return
        P, T, S, W = np.concatenate(P), np.concatenate(T), np.concatenate(S), np.concatenate(W)
        q = np.stack([X.ravel(), Z.ravel()], 1)
        d, i = cKDTree(P).query(q, distance_upper_bound=reach, workers=workers)
        far = ~np.isfinite(d)
        i = np.where(far, 0, i)
        ex, ez = q[:, 0] - P[i, 0], q[:, 1] - P[i, 1]
        tx, tz = T[i, 0], T[i, 1]
        self.n = np.where(far, 1e4, ex * -tz + ez * tx).reshape(X.shape).astype(np.float32)
        self.s = (S[i] + ex * tx + ez * tz).reshape(X.shape).astype(np.float32)
        self.d = np.abs(self.n)
        self.w = gaussian_filter(W[i].reshape(X.shape).astype(np.float32), 3)

    def noise(self, lam, elong, octaves, seed, kind='plain'):
        return fbm(self.n, self.s / elong, lam, octaves, seed, kind)


def shape(X, Z, cell, mouths, lines, wash, open_, seed, R=None):
    R = dict(DEFAULT, **(R or {}))
    try:
        fan = FanFrame(X, Z, mouths) if mouths else None
    except ValueError:
        fan = None
    wf = WashFrame(X, Z, lines)
    w = wf.w if np.isfinite(wf.d).any() else np.full(X.shape, 20.0, np.float32)
    d = np.minimum(wf.d, 1e4)
    r = fan.r if fan else np.full(X.shape, 1e4, np.float32)
    Lf = fan.L if fan else np.full(X.shape, 300.0, np.float32)
    # near a wash the water runs along its line; out on a fan, away from the apex
    near = (1 - smoothstep(1.5, 3.5, d / np.maximum(w, 1))).astype(np.float32)
    noise = lambda lam, elong, octv, s, kind='plain': (near * wf.noise(lam, elong, octv, s, kind) + (1 - near) * fan.noise(lam, elong, octv, s, kind)
                                                        if fan else wf.noise(lam, elong, octv, s, kind))

    # ages: the active belt, the young lobes either side of it, older surfaces in patches beyond
    y0, y1 = R['youngBeltShare']
    reach = w * (y0 + (y1 - y0) * (0.5 + 0.5 * fbm(X, Z, 500, 2, seed + 1)))
    young = 1 - smoothstep(-4, 4, d + 0.35 * w * fbm(X, Z, 120, 2, seed + 2) - reach)
    patch = fbm(X, Z, 380, 3, seed + 3) + 0.25 * fbm(X, Z, 90, 2, seed + 4)
    old = smoothstep(-0.02, 0.04, patch) * (1 - young)
    act = np.clip(wash, 0, 1)
    age = np.clip((1 - act) * (0.33 + 0.33 * (1 - young) + 0.34 * old), 0, 1).astype(np.float32)

    # each surface stands over the active belt by its age, most at the apex, converging down the fan
    taper = 1 - (1 - R['riseFar']) * smoothstep(0, 2.0, r / Lf)
    ry, rm, ro = R['riseM']
    level = (1 - act) * (ry * young + rm * (1 - young) * (1 - old) + ro * old)
    # the scarps: the level eased over the scarp's width so a surface's edge falls at a gravel's angle, not a step
    level = gaussian_filter(level.astype(np.float32), max(0.5, R['scarpM'] / 3 / cell))
    dh = taper * level

    # threads and bars in the active belt and the young lobes
    lam, elong = R['threadM'], 5.0
    g = noise(lam * 3.0, elong, 2, seed + 10) + 0.35 * noise(lam, elong, 2, seed + 11)
    thread = (1 - smoothstep(0.03, 0.2, np.abs(g))) ** 1.5
    # the young lobes keep their threads only in patches; between them the bars have merged into one surface
    thread = (thread * np.maximum(act, smoothstep(-0.15, 0.2, fbm(X, Z, 160, 2, seed + 9)))).astype(np.float32)
    td_a, td_y = R['threadDepthM']
    live = np.maximum(act, young * (1 - act))
    depth = act * td_a + (1 - act) * young * td_y
    dh = dh - thread * depth
    bw, bh = R['barM']
    bar = (smoothstep(0.3, 0.5, noise(bw, 3.0, 2, seed + 12, 'billow')) * (1 - thread) * live).astype(np.float32)
    dh = dh + bar * bh
    # boulder levees beside the threads near the apex, where debris flows dropped their stones
    head = 1 - smoothstep(0.2, 1.0, r / Lf)
    levee = (np.exp(-((np.abs(g) - 0.24) / 0.06) ** 2) * live * head * smoothstep(-0.2, 0.3, fbm(X, Z, 70, 2, seed + 13))).astype(np.float32)
    dh = dh + levee * R['leveeM']
    b0, b1 = R['boulderM']
    boulder = (levee > 0.3) * (b0 + (b1 - b0) * head)

    # the old surfaces' edges cut by rills running down the fan
    oldm = old > 0.5
    edge = distance_transform_edt(oldm, sampling=cell).astype(np.float32)
    rs, rd = R['rillM']
    rill = (1 - smoothstep(0.0, 0.3, np.abs(noise(rs * 1.5, 4.0, 2, seed + 14)))) ** 2 * (1 - smoothstep(0.3, 1.0, edge / R['rillReachM']))
    dh = dh - rill * rd * old * taper
    # abandoned threads on the middle and old surfaces, filled with silt: shallow, soft-edged
    ghost = gaussian_filter(thread, max(0.5, 1.5 / cell)) * (1 - live)
    dh = dh - 0.12 * ghost

    # every surface keeps the bars and swales it was laid with, softened the older it is
    fy, fo = R['fabricM']
    fabric = (noise(R['barM'][0] * 1.3, 3.0, 3, seed + 17, 'billow') - 0.25) / 0.115      # billow noise: mean 0.25, spread 0.115
    dh = dh + (fy * (1 - age) + fo * age) * fabric * (1 - act)
    # what lies on each: cobbles on the young, pavement on the old
    my, mo = R['microM']
    dh = dh + ((my * (1 - age) + mo * age) * fbm(X, Z, 2.5, 2, seed + 15) + 0.08 * fbm(X, Z, 35, 2, seed + 16) * (1 - act)) / 0.227   # plain noise: spread 0.227

    low = gaussian_filter(dh.astype(np.float32), max(1.0, 6 / cell)) - dh
    swale = np.clip(np.maximum(0.8 * smoothstep(0.35, 0.8, ghost), live * (1 - bar) * smoothstep(0.08, 0.3, low)), 0, 1).astype(np.float32)
    o = open_.astype(np.float32)
    fields = dict(open=o, age=age * o, thread=thread * live * o, bar=bar * o, swale=swale * o, levee=levee * o,
                  boulderM=(boulder * o).astype(np.float32))
    return (dh * o).astype(np.float32), fields
