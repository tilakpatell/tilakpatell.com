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


SKIP = ('old', 'mouth', 'mouth-v2')


def discover():
    """Every land/<name>/ with a heights.json (the heartland, its 1 m place windows, mouth-v3): the finest tile wins."""
    d = os.path.join(ROOT, 'land')
    return ['land/' + n for n in sorted(os.listdir(d)) if n not in SKIP and os.path.exists(os.path.join(d, n, 'heights.json'))]


class Ground:
    def __init__(self, lands=None, standin=True):
        self.tiles = []
        self.sources = []
        lands = lands if lands is not None else discover()
        for d in lands:
            p = os.path.join(ROOT, d, 'heights.json')
            if not os.path.exists(p):
                continue
            for t in json.load(open(p))['tiles']:
                f = t['file'] if os.path.isabs(t['file']) else os.path.join(ROOT, d, t['file'])
                self._add(dict(t, file=f, land=d))
            self.sources.append(d)
        self.tiles.sort(key=lambda s: s[2])           # the finest tile that holds a point wins
        if standin:
            self._add(dict(STANDIN, land='stage/standin'))
            self.sources.append('stage/standin')

    def covered(self, x, z):
        """True where a land tile (not the stand-in) holds the point."""
        return any(t['land'] != 'stage/standin' and t['x0'] <= x <= t['x0'] + t['size'] and t['z0'] <= z <= t['z0'] + t['size']
                   for t, a, c in self.tiles)

    def _add(self, t):
        a = np.load(t['file'], mmap_mode='r')
        self.tiles.append((t, a, t['size'] / (t['samples'] - 1)))

    def h(self, X, Z):
        """Height at the points (arrays or scalars), the strongest tile that holds each."""
        return self._sample(X, Z, None)

    def has(self, name):
        "True when every land tile carries the mask `name` beside its heights."
        return bool(self.tiles) and all(os.path.exists(os.path.join(os.path.dirname(t['file']), name + '.npy'))
                                        for t, a, c in self.tiles if t['land'] != 'stage/standin')

    def mask(self, name, X, Z):
        """The land's own mask `name` (rock, sand, ...) at the points, from the tile that gives the height."""
        return self._sample(X, Z, name)

    def _array(self, t, a, name):
        if name is None:
            return a
        cache = self.__dict__.setdefault('_masks', {})
        key = (t['file'], name)
        if key not in cache:
            p = os.path.join(os.path.dirname(t['file']), name + '.npy')
            cache[key] = np.load(p, mmap_mode='r') if os.path.exists(p) else None
        return cache[key]

    def _sample(self, X, Z, name):
        X = np.asarray(X, float)
        Z = np.asarray(Z, float)
        out = np.full(X.shape, np.nan)
        for t, a0, cell in self.tiles:
            a = self._array(t, a0, name)
            if a is None:
                continue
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
