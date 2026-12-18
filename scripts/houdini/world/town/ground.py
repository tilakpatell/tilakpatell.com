"""The town's ground: tat-land's land/region (through its pointer, land/region/heights.json, 4 m),
with the sand's fine relief on it and the docking bays' pits cut into it.

The land gives the long shape (Mos Eisley sits on a playa at about 61.3 m, rising to 62-66 m at the
town's north-east edge and falling to 56.5 m to the south-west). On it, ours (after the flat sandy floors
of Ajim and the film's town): drifts of +-0.04 m over 17 m, lumps and wheel-worn hollows of +-0.03 m over
1 to 4 m. The relief stays under 0.07 m, so a house the placement lane seats on the bare land
(footings 0.3 m under its lowest ground) still meets this ground. Value noise from a fixed seed and the
place, so any patch agrees with its neighbour.

Heights are in the plan frame: metres above the land at the plan's origin (DATUM, the land's own height
there, about 61.28 m above the 5,232.5 km datum sphere). To set the town in the region, translate it by
(origin.region x, DATUM, -origin.region z); Ground(...).datum and town.usd's customData say the number.
Outside land/region (it ends 10.9 km west and 9.9 km north of the town) the ground eases from the region's
edge to its mean over 3 km: a stand-in for the horizon of the town's own frames only (the stage has the
planet).

Three grids, each near its own origin (a double3 translate puts it in place):
near  0.3 m over the first district, town 4 m over the town, far 200 m to 60 km.
"""
import json
import math
import os

import numpy as np

MASTER = os.environ.get('TATOOINE_MASTER', 'C:/Users/tilak/tatooine-master')
LAND = os.path.join(MASTER, 'land', 'region')
FINE_ONLY = 20.0          # relief bands of cells under this stay; the land gives the longer ones
EDGE_EASE = 3000.0        # outside the region: from its edge to its mean over this many metres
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


class RegionLand:
    """tat-land's land/region through its pointer: heights.json names the tiles (row 0 north, column 0
    west, samples over x0..x0+size and z0..z0+size, z true north). Bilinear; the first tile that holds a
    point wins."""

    def __init__(self, folder=LAND, version=None):
        """version: one version folder of land/region (v001, ...) in place of the pointer's (reland.py)."""
        meta = os.path.join(folder, version, 'heights.json') if version else os.path.join(folder, 'heights.json')
        with open(meta, encoding='utf-8') as f:
            self.meta = json.load(f)
        self.version = version or '?'
        if not version:
            try:
                with open(os.path.join(folder, 'current.json'), encoding='utf-8') as f:
                    self.version = json.load(f)['version']
            except OSError:
                pass

        def tile_file(t):
            # the pointer's heights.json names files from land/region, a version's own from its folder
            p = os.path.join(folder, t['file'])
            return p if os.path.exists(p) or not version else os.path.join(folder, version, t['file'])
        self.tiles = [(t, np.load(tile_file(t), mmap_mode='r')) for t in self.meta['tiles']]
        self.x0 = min(t['x0'] for t, _ in self.tiles)
        self.z0 = min(t['z0'] for t, _ in self.tiles)
        self.x1 = max(t['x0'] + t['size'] for t, _ in self.tiles)
        self.z1 = max(t['z0'] + t['size'] for t, _ in self.tiles)
        self.mean = float(np.mean([float(np.mean(a[::64, ::64])) for _, a in self.tiles]))

    def _inside(self, X, Z):
        out = np.full(X.shape, np.nan)
        for t, a in self.tiles:
            n = t['samples'] - 1
            tx0, tz0, size = t['x0'], t['z0'], t['size']
            m = (X >= tx0) & (X <= tx0 + size) & (Z >= tz0) & (Z <= tz0 + size) & np.isnan(out)
            if not m.any():
                continue
            c = (X[m] - tx0) / size * n
            r = (tz0 + size - Z[m]) / size * n
            i = np.clip(np.floor(c).astype(np.int64), 0, n - 1)
            j = np.clip(np.floor(r).astype(np.int64), 0, n - 1)
            fc, fr = c - i, r - j
            out[m] = ((a[j, i] * (1 - fc) + a[j, i + 1] * fc) * (1 - fr)
                      + (a[j + 1, i] * (1 - fc) + a[j + 1, i + 1] * fc) * fr)
        return out

    def height(self, X, Z):
        X, Z = np.broadcast_arrays(np.asarray(X, dtype=np.float64), np.asarray(Z, dtype=np.float64))
        shape = X.shape
        X, Z = X.reshape(-1), Z.reshape(-1)
        cx = np.clip(X, self.x0, self.x1)
        cz = np.clip(Z, self.z0, self.z1)
        y = self._inside(cx, cz)
        d = np.hypot(X - cx, Z - cz)
        y = y + (self.mean - y) * (1 - np.exp(-d / EDGE_EASE))
        return y.reshape(shape)


_LAND = None


def region_land():
    global _LAND
    if _LAND is None:
        _LAND = RegionLand()
    return _LAND


class Ground:
    def __init__(self, plan, bay_over=None):
        """bay_over: {bay id: (radius, depth)} for bays whose pit is the game's own piece (the pit is
        cut a little deeper than the piece's floor, so the piece's floor is what shows)."""
        self.plan = plan
        self.bays = [dict(b, radius=bay_over[b['id']][0], depth=bay_over[b['id']][1] + 0.4) if bay_over and b['id'] in bay_over else b
                     for b in plan.get('bays', [])]
        self.wreck = plan.get('wreck', {}).get('centre', [-230.0, 260.0])
        self.origin = plan.get('origin', {}).get('region', [0.0, 0.0])
        self.land = region_land()
        self.datum = float(self.land.height(np.array([self.origin[0]]), np.array([self.origin[1]]))[0])

    def base(self, x, z, fine=True):
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        X, Z = np.broadcast_arrays(x, z)
        y = self.land.height(X + self.origin[0], Z + self.origin[1]).reshape(X.shape) - self.datum
        for cell, amp, seed in BANDS:
            if cell >= FINE_ONLY or (not fine and cell < 4 * TOWN_STEP / 2):
                continue
            y = y + amp * value_noise(X, Z, cell, seed)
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
