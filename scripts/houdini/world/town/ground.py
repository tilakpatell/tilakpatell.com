"""The town's stand-in ground, until tat-land makes the valley: a plane that
falls 1 in 200 to the north-west (ours) with sand relief, and the docking bays'
pits cut into it.

Relief (ours, after the flat sandy floors of Ajim and the film's town): long
swells of +-0.35 m over 100 to 300 m, drifts of +-0.10 m over 10 to 40 m, lumps
and wheel-worn hollows of +-0.03 m over 1 to 4 m. Value noise from a fixed seed
and the place, so any patch agrees with its neighbour.

Three grids, each near its own origin (a double3 translate puts it in place):
near  0.3 m over the first district, town 4 m over the town, far 100 m to 15 km.
"""
import math

import numpy as np

FALL = 1 / 200.0
NEAR = (-140.0, -120.0, 140.0, 140.0)
NEAR_STEP = 0.3
TOWN_STEP = 4.0
FAR_STEP = 200.0
FAR_R = 60000.0          # past the horizon from 120 m up (39 km)


def _hash(ix, iz, seed):
    h = (ix * 374761393 + iz * 668265263 + seed * 2246822519) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0 * 2 - 1


def value_noise(x, z, cell, seed):
    gx, gz = x / cell, z / cell
    ix, iz = np.floor(gx).astype(np.int64), np.floor(gz).astype(np.int64)
    fx, fz = gx - ix, gz - iz
    sx, sz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    v00, v10 = _hash(ix, iz, seed), _hash(ix + 1, iz, seed)
    v01, v11 = _hash(ix, iz + 1, seed), _hash(ix + 1, iz + 1, seed)
    return (v00 * (1 - sx) + v10 * sx) * (1 - sz) + (v01 * (1 - sx) + v11 * sx) * sz


BANDS = [  # (cell m, amplitude m, seed)
    (240.0, 0.22, 11), (130.0, 0.13, 12),
    (36.0, 0.06, 21), (17.0, 0.04, 22),
    (4.2, 0.016, 31), (1.9, 0.011, 32), (0.9, 0.006, 33),
]


class Ground:
    def __init__(self, plan, bay_over=None):
        """bay_over: {bay id: (radius, depth)} for bays whose pit is the game's own piece (the pit is
        cut a little deeper than the piece's floor, so the piece's floor is what shows)."""
        self.plan = plan
        self.bays = [dict(b, radius=bay_over[b['id']][0], depth=bay_over[b['id']][1] + 0.4) if bay_over and b['id'] in bay_over else b
                     for b in plan.get('bays', [])]
        self.wreck = plan.get('wreck', {}).get('centre', [-230.0, 260.0])

    def base(self, x, z, fine=True):
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        u = (x - z) * math.sqrt(0.5)
        y = FALL * 3000.0 * np.tanh(u / 3000.0)        # the fall eases out beyond 3 km, so the far plain stays level
        for cell, amp, seed in BANDS:
            if not fine and cell < 4 * TOWN_STEP / 2:
                continue
            y = y + amp * value_noise(x, z, cell, seed)
        return y

    def height(self, x, z, fine=True):
        y = self.base(x, z, fine)
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        for b in self.bays:
            cx, cz = b['centre']
            d = np.hypot(x - cx, z - cz)
            if np.min(d) > b['radius'] + 1:
                continue
            floor = float(self.base(cx, cz)) - b['depth']
            y = np.where(d < b['radius'] + 0.2, floor + 0.02 * value_noise(x, z, 1.5, 41), y)
        return float(y) if np.ndim(y) == 0 else y

    def grid(self, x0, z0, x1, z1, step, fine, hole=None):
        nx = int(round((x1 - x0) / step)) + 1
        nz = int(round((z1 - z0) / step)) + 1
        xs = x0 + np.arange(nx) * step
        zs = z0 + np.arange(nz) * step
        X, Z = np.meshgrid(xs, zs)                   # rows: north
        Y = self.height(X, Z, fine)
        gz, gx = np.gradient(Y, step, step)
        N = np.stack([-gx, np.ones_like(Y), gz], -1)  # USD z = -north
        N /= np.linalg.norm(N, axis=-1, keepdims=True)
        P = np.stack([X - x0, Y, -(Z - z0)], -1).reshape(-1, 3)
        i = np.arange(nx - 1)
        j = np.arange(nz - 1)
        I, J = np.meshgrid(i, j)
        a = J * nx + I
        quads = np.stack([a, a + 1, a + nx + 1, a + nx], -1).reshape(-1, 4)
        if hole is not None:
            hx0, hz0, hx1, hz1 = hole
            cx = (xs[:-1] + step / 2)[I].reshape(-1)
            cz = (zs[:-1] + step / 2)[J].reshape(-1)
            keep = ~((cx > hx0) & (cx < hx1) & (cz > hz0) & (cz < hz1))
            quads = quads[keep]
        counts = np.full(len(quads), 4, dtype=np.int32)
        return P, counts, quads.reshape(-1), N.reshape(-1, 3), (float(x0), 0.0, float(-z0))

    def meshes(self):
        wx, wz = self.wreck
        s = TOWN_STEP
        f = FAR_STEP
        tx0, tz0 = math.floor((wx - 900) / f) * f, math.floor((wz - 900) / f) * f    # on both grids' steps
        tx1, tz1 = tx0 + 2000, tz0 + 2000
        fx0, fz0 = math.floor((wx - FAR_R) / f) * f, math.floor((wz - FAR_R) / f) * f
        return {
            'near': self.grid(*NEAR, NEAR_STEP, True),
            'town': self.grid(tx0, tz0, tx1, tz1, s, False, hole=NEAR),
            'far': self.grid(fx0, fz0, fx0 + 2 * FAR_R, fz0 + 2 * FAR_R, f, False, hole=(tx0, tz0, tx1, tz1)),
        }
