"""The ground a region placement stands on: the best height that exists, sampled anywhere.

Heights come from tile indexes, strongest first: each `land/<name>/heights.json` (the land lane's index:
`tiles` with name, file, x0, z0, size, samples, rows north first, the first tile that holds a point wins),
then the stand-in region (`stage/standin/region_height.npy`, 24,576 m, 4,097 samples, rows north first)
until `land/region` is published. Pure numpy. Region coordinates: x east, z north, metres from the centre.
"""
import json
import os

import numpy as np

ROOT = r'C:/Users/tilak/tatooine-master'
STANDIN = dict(name='standin-region', file=os.path.join(ROOT, 'stage/standin/region_height.npy'),
               x0=-12288.0, z0=-12288.0, size=24576.0, samples=4097)


class Ground:
    def __init__(self, lands=('land/region', 'land/mouth-v3'), standin=True):
        self.tiles = []
        self.sources = []
        for d in lands:
            p = os.path.join(ROOT, d, 'heights.json')
            if not os.path.exists(p):
                continue
            for t in json.load(open(p))['tiles']:
                f = t['file'] if os.path.isabs(t['file']) else os.path.join(ROOT, d, t['file'])
                self._add(dict(t, file=f, land=d))
            self.sources.append(d)
        if standin:
            self._add(dict(STANDIN, land='stage/standin'))
            self.sources.append('stage/standin')

    def _add(self, t):
        a = np.load(t['file'], mmap_mode='r')
        self.tiles.append((t, a, t['size'] / (t['samples'] - 1)))

    def h(self, X, Z):
        """Height at the points (arrays or scalars), the strongest tile that holds each."""
        X = np.asarray(X, float)
        Z = np.asarray(Z, float)
        out = np.full(X.shape, np.nan)
        for t, a, cell in self.tiles:
            m = np.isnan(out) & (X >= t['x0']) & (X <= t['x0'] + t['size']) & (Z >= t['z0']) & (Z <= t['z0'] + t['size'])
            if not m.any():
                continue
            n = a.shape[0]
            r = np.clip((t['z0'] + t['size'] - Z[m]) / cell, 0, n - 1.001)
            c = np.clip((X[m] - t['x0']) / cell, 0, n - 1.001)
            r0, c0 = np.floor(r).astype(int), np.floor(c).astype(int)
            fr, fc = r - r0, c - c0
            v = (a[r0, c0] * (1 - fr) * (1 - fc) + a[r0, c0 + 1] * (1 - fr) * fc
                 + a[r0 + 1, c0] * fr * (1 - fc) + a[r0 + 1, c0 + 1] * fr * fc)
            out[m] = v
        return out

    def source_at(self, x, z):
        for t, a, cell in self.tiles:
            if t['x0'] <= x <= t['x0'] + t['size'] and t['z0'] <= z <= t['z0'] + t['size']:
                return t['name']
        return None

    def slope_deg(self, x, z, e=3.0):
        gx = (self.h(x + e, z) - self.h(x - e, z)) / (2 * e)
        gz = (self.h(x, z + e) - self.h(x, z - e)) / (2 * e)
        return np.degrees(np.arctan(np.hypot(gx, gz)))
