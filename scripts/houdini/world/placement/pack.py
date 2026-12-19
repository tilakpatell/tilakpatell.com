"""Stones laid on the ground and on each other, before the rigid-body solve.

Each stone is set down where its cause left it, biggest first. It rests on
whatever is under its footprint: the ground, or stones already there. One
that would perch high on a single stone rolls on down the slope a step at a
time, so the small ones end in the gaps between the big ones and at their
feet. What this gives is a start for the solve with no two stones inside each
other, not the final pile: the solve decides how each leans and wedges.

A stone is a squat body: its plan is a disc of diameter D (the b axis) and its
height is `flat` times D (the c axis). The buffer is a height map of the tops
of stones on a fine grid.
"""
import math

import numpy as np

try:
    from numba import njit
except ImportError:  # hython has no numba: the plain loop is slower, not different
    def njit(*a, **k):
        return (lambda f: f) if not a or not callable(a[0]) else a[0]


@njit(cache=True)
def _lay(top, ground, gx, gz, x0, z0, cell, xs, zs, D, flat, perch, tries, out_y, out_x, out_z, out_ok):
    n = xs.size
    ny, nx = top.shape
    for k in range(n):
        x = xs[k]
        z = zs[k]
        r = 0.5 * D[k]
        t = flat[k] * D[k]
        ok = False
        base = 0.0
        for attempt in range(tries + 1):
            ci = (x - x0) / cell
            ri = (z - z0) / cell
            rc = r / cell
            c0 = max(int(ci - rc), 0)
            c1 = min(int(ci + rc) + 1, nx - 1)
            r0 = max(int(ri - rc), 0)
            r1 = min(int(ri + rc) + 1, ny - 1)
            if c1 <= c0 or r1 <= r0:
                break
            g = -1e9      # the highest ground under the footprint: on a slope the stone rests on its uphill side
            base = -1e9   # the highest ground or stone under it
            for rr in range(r0, r1 + 1):
                for cc in range(c0, c1 + 1):
                    d2 = ((cc - ci) ** 2 + (rr - ri) ** 2) / (rc * rc + 1e-9)
                    if d2 <= 0.64:  # the inner 80% of the footprint carries it
                        if top[rr, cc] > base:
                            base = top[rr, cc]
                        if ground[rr, cc] > g:
                            g = ground[rr, cc]
            if g < -1e8:
                g = ground[min(max(int(ri), 0), ny - 1), min(max(int(ci), 0), nx - 1)]
                base = max(base, g)
            if base - g <= perch * t + 1e-6:
                ok = True
                break
            # perched: it rolls on down the slope by its own radius
            sx = gx[min(max(int(ri), 0), ny - 1), min(max(int(ci), 0), nx - 1)]
            sz = gz[min(max(int(ri), 0), ny - 1), min(max(int(ci), 0), nx - 1)]
            l = math.sqrt(sx * sx + sz * sz)
            if l < 1e-6:
                # level ground: it slides off to a side
                a = (k * 2.399963 + attempt * 1.1) % 6.2831853
                sx, sz, l = math.cos(a), math.sin(a), 1.0
            x -= sx / l * r * 1.1
            z -= sz / l * r * 1.1
        out_ok[k] = ok
        out_x[k] = x
        out_z[k] = z
        out_y[k] = base
        if not ok:
            continue
        ci = (x - x0) / cell
        ri = (z - z0) / cell
        rc = r / cell
        c0 = max(int(ci - rc), 0)
        c1 = min(int(ci + rc) + 1, nx - 1)
        r0 = max(int(ri - rc), 0)
        r1 = min(int(ri + rc) + 1, ny - 1)
        for rr in range(r0, r1 + 1):
            for cc in range(c0, c1 + 1):
                d2 = ((cc - ci) ** 2 + (rr - ri) ** 2) / (rc * rc + 1e-9)
                if d2 < 1.0:
                    h = base + t * math.sqrt(1.0 - d2)
                    if h > top[rr, cc]:
                        top[rr, cc] = h


def lay(tile, x, z, D, flat, P, cell=0.05, area=None):
    """Lay stones biggest first. Returns (order, x, z, base, ok): the order
    they were laid in, where they ended, the height their base rests at, and
    whether they found a place (a stone that found none is left out).

    `area`: (x0, z0, x1, z1) of the buffer; by default the stones' extent."""
    order = np.argsort(-D, kind='stable')
    xs, zs, Ds, fl = x[order].astype(np.float64), z[order].astype(np.float64), D[order].astype(np.float64), flat[order].astype(np.float64)
    if area is None:
        pad = Ds.max() * 2 + 2
        area = (xs.min() - pad, zs.min() - pad, xs.max() + pad, zs.max() + pad)
    ax0, az0, ax1, az1 = area
    nx = int((ax1 - ax0) / cell) + 1
    nz = int((az1 - az0) / cell) + 1
    gxs = ax0 + np.arange(nx) * cell
    gzs = az0 + np.arange(nz) * cell
    GX, GZ = np.meshgrid(gxs, gzs)
    ground = tile.height(GX, GZ).astype(np.float64)
    gz_, gx_ = np.gradient(ground, cell)
    top = ground.copy()
    oy = np.zeros(xs.size)
    ox = np.zeros(xs.size)
    oz = np.zeros(xs.size)
    ok = np.zeros(xs.size, np.bool_)
    _lay(top, ground, gx_, gz_, ax0, az0, cell, xs, zs, Ds, fl, P['perch'], P['rollTries'], oy, ox, oz, ok)
    return order, ox, oz, oy, ok, top
