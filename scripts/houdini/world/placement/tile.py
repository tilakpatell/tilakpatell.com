"""The land a placement stands on: heights and masks of one tile, sampled in
the region's frame (x east, z north, metres from the region's centre).

Two sources are read:

- the land lane's tile (`land/<tile>/`): `height.npy` and one `.npy` a mask,
  with `meta.json` (PLAN.md, "Masks the land gives to everyone");
- the stand-in, the old 2 km canyon tile (`height.exr` and 8-bit PNG masks,
  as `scripts/houdini/tatooine/hero_tile.py` wrote them), read until the
  land lane's tile exists. Its masks are mapped onto the new names.

Rows are stored south first here (row 0 is the south edge), so row grows with
z, as column grows with x. Pure numpy; runs in hython and in plain Python.
"""
import json
import os
import struct
import zlib

import numpy as np


def read_png(path):
    """An unfiltered 8-bit PNG, as terrain_lib writes."""
    with open(path, 'rb') as f:
        b = f.read()
    o, idat, w, h, kind = 8, b'', None, None, 0
    while o < len(b):
        n = struct.unpack('>I', b[o:o + 4])[0]
        t = b[o + 4:o + 8]
        d = b[o + 8:o + 8 + n]
        if t == b'IHDR':
            w, h, _, kind = struct.unpack('>IIBB', d[:10])
        elif t == b'IDAT':
            idat += d
        o += 12 + n
    ch = 3 if kind == 2 else 1
    raw = np.frombuffer(zlib.decompress(idat), np.uint8).reshape(h, w * ch + 1)
    assert (raw[:, 0] == 0).all(), 'only unfiltered PNGs (as terrain_lib writes)'
    return raw[:, 1:].reshape(h, w, ch).squeeze()


def read_exr(path):
    """The one-channel ZIP EXR terrain_lib writes."""
    with open(path, 'rb') as f:
        b = f.read()
    o = 8
    while True:
        e = b.index(b'\0', o); name = b[o:e]; o = e + 1
        if not name:
            break
        e = b.index(b'\0', o); o = e + 1
        size = struct.unpack('<i', b[o:o + 4])[0]; o += 4
        if name == b'dataWindow':
            x0, y0, x1, y1 = struct.unpack('<iiii', b[o:o + 16])
        o += size
    w, h = x1 - x0 + 1, y1 - y0 + 1
    blocks = (h + 15) // 16
    offs = struct.unpack(f'<{blocks}Q', b[o:o + 8 * blocks])
    out = np.empty((h, w), np.float32)
    for at in offs:
        y, size = struct.unpack('<ii', b[at:at + 8])
        d = np.frombuffer(zlib.decompress(b[at + 8:at + 8 + size]), np.uint8).astype(np.int64)
        t = np.empty(len(d), np.uint8)
        t[0] = d[0]
        t[1:] = (d[0] + np.cumsum(d[1:] - 128)) & 255
        half = (len(t) + 1) // 2
        raw = np.empty(len(t), np.uint8)
        raw[0::2] = t[:half]
        raw[1::2] = t[half:]
        rows = len(raw) // (4 * w)
        out[y:y + rows] = np.frombuffer(raw.tobytes(), '<f4').reshape(rows, w)
    return out


def load_ground(patch_dir):
    """The surfaces lane's ground patch: `height.npy` (row 0 north,
    corner-aligned; the land's height plus the surface's) with a json beside
    it giving `eastM`, `northM` (its south-west corner), `sizeM` and `cellM`.
    Returns (heights, east0, north0, size, cell)."""
    for f in sorted(os.listdir(patch_dir)):
        if f.endswith('.json'):
            d = json.load(open(os.path.join(patch_dir, f)))
            if isinstance(d, dict) and 'eastM' in d and 'northM' in d:
                return (np.load(os.path.join(patch_dir, 'height.npy'), mmap_mode='r'),
                        float(d['eastM']), float(d['northM']), float(d['sizeM']), float(d['cellM']))
    raise ValueError(f'{patch_dir}: no json with eastM and northM beside the height')


class Tile:
    """Heights (metres, in the region's datum) and masks on a square grid.

    x0, z0: the region coordinates of the south-west sample; cell: metres a
    step. `H` and every mask are float32, rows south first."""

    def __init__(self, H, masks, x0, z0, cell, meta=None):
        self.H = H.astype(np.float32)
        self.m = {k: v.astype(np.float32) for k, v in masks.items()}
        self.x0, self.z0, self.cell = float(x0), float(z0), float(cell)
        self.n = H.shape[0]
        self.meta = meta or {}
        self.fine = None  # the surfaces lane's ground patches, when laid in (attach_ground, with_ground)

    # ---------------------------------------------------------- loading
    @classmethod
    def load(cls, d):
        meta = json.load(open(os.path.join(d, 'meta.json')))
        if os.path.exists(os.path.join(d, 'height.npy')):
            return cls._load_land(d, meta)
        return cls._load_standin(d, meta)

    @classmethod
    def _load_land(cls, d, meta):
        """The land lane's tile: rows north first in its files (the README's
        convention), turned south first here."""
        H = np.load(os.path.join(d, 'height.npy'))[::-1]
        masks = {}
        for k in ('rock', 'talus', 'gravel', 'sand', 'silt', 'pavement', 'salt', 'ledge', 'flow',
                  'deposit', 'varnish', 'fresh', 'shelter', 'bed', 'block', 'wind'):
            p = os.path.join(d, k + '.npy')
            if os.path.exists(p):
                a = np.load(p, mmap_mode='r')
                if a.ndim == 3 and a.shape[0] == 2:      # wind: [2, n, n], x east and z north
                    a = np.moveaxis(a, 0, -1)
                masks[k] = np.ascontiguousarray(a[::-1])
        cell = meta.get('cell', meta.get('step', 1.0))
        n = H.shape[0]
        if 'window' in meta:
            x0, z0 = meta['window']['x0'], meta['window']['z0']
        else:
            cx, cz = meta['centre']
            x0 = cx - cell * (n - 1) / 2
            z0 = cz - cell * (n - 1) / 2
        # heights are in the region's datum already (land's notes); a tile that says otherwise gives datumM
        return cls(H + meta.get('datumM', 0.0), masks, x0, z0, cell, meta)

    @classmethod
    def _load_standin(cls, d, meta):
        """The old canyon tile: an EXR height and PNG masks, rows north first.
        Its masks become the new names as well as they can: `rock` from
        bedrock, `talus`, `deposit`, `sand` (depth, m), `flow`, `bed` from
        strata, `wind` (x, z, speed in m/s at 12 m/s full scale). There is no
        `block` map: it is estimated from the bed's hardness in `blocks.py`."""
        # metres above the region's lowest point, as render_views.py stands the tile in the region
        H = read_exr(os.path.join(d, 'height.exr'))[::-1] + meta.get('offsetToRegionM', 0.0)
        png = lambda k: read_png(os.path.join(d, k + '.png'))[::-1].astype(np.float32)
        masks = {
            'rock': png('bedrock') / 255.0,
            'talus': png('talus') / 255.0,
            'deposit': png('deposit') / 255.0,
            'sand': png('sand') * 0.25,
            'flow': png('flow') / 255.0,
            'salt': png('salt') / 255.0,
            'bed': png('strata'),
            'class': png('class'),
        }
        wpath = os.path.join(d, 'wind.png')
        if os.path.exists(wpath):
            w = read_png(wpath)[::-1].astype(np.float32) / 255.0
            sp = w[..., 2] * 12.0
            masks['wind'] = np.stack([(w[..., 0] * 2 - 1) * sp, (w[..., 1] * 2 - 1) * sp], -1)
        else:
            # one wind for the tile, from the meta's bearing (degrees from east), 7 m/s
            a = np.radians(meta.get('windToBearingDegFromEast', 20.0))
            n = H.shape[0]
            masks['wind'] = np.broadcast_to(np.array([np.cos(a) * 7.0, np.sin(a) * 7.0], np.float32),
                                            (n, n, 2)).copy()
        win = meta['window']
        cell = meta.get('metresPerPixel', 1.0)
        return cls(H, masks, win['x0'], win['z0'], cell, meta)

    # ---------------------------------------------------------- sampling
    def rc(self, X, Z):
        return (np.asarray(Z) - self.z0) / self.cell, (np.asarray(X) - self.x0) / self.cell

    def _bilinear(self, a, X, Z):
        r, c = self.rc(X, Z)
        n = a.shape[0]
        r = np.clip(r, 0, n - 1.001)
        c = np.clip(c, 0, a.shape[1] - 1.001)
        r0 = np.floor(r).astype(np.int64)
        c0 = np.floor(c).astype(np.int64)
        fr = r - r0
        fc = c - c0
        if a.ndim == 3:
            fr = fr[..., None]
            fc = fc[..., None]
        return (a[r0, c0] * (1 - fr) * (1 - fc) + a[r0, c0 + 1] * (1 - fr) * fc
                + a[r0 + 1, c0] * fr * (1 - fc) + a[r0 + 1, c0 + 1] * fr * fc)

    def height(self, X, Z):
        h = self._bilinear(self.H, X, Z)
        return self._fine(X, Z, h) if self.fine else h

    def mask(self, k, X, Z):
        return self._bilinear(self.m[k], X, Z)

    def nearest(self, k, X, Z):
        r, c = self.rc(X, Z)
        a = self.m[k]
        return a[np.clip(np.round(r).astype(int), 0, a.shape[0] - 1), np.clip(np.round(c).astype(int), 0, a.shape[1] - 1)]

    def gradient(self, X, Z, e=None):
        """dh/dx, dh/dz at the points."""
        e = e or self.cell
        gx = (self.height(X + e, Z) - self.height(X - e, Z)) / (2 * e)
        gz = (self.height(X, Z + e) - self.height(X, Z - e)) / (2 * e)
        return gx, gz

    def normal(self, X, Z, e=None):
        """The ground's unit normal as (east, north, up)."""
        gx, gz = self.gradient(X, Z, e)
        n = np.stack([-gx, -gz, np.ones_like(gx)], -1)
        return n / np.linalg.norm(n, axis=-1, keepdims=True)

    def slope_deg(self, X, Z, e=None):
        gx, gz = self.gradient(X, Z, e)
        return np.degrees(np.arctan(np.hypot(gx, gz)))

    def grid_slope(self):
        """Slope in degrees at every sample."""
        gz, gx = np.gradient(self.H, self.cell)
        return np.degrees(np.arctan(np.hypot(gx, gz)))

    def attach_ground(self, patch_dir):
        """Lay the surfaces lane's ground patch into this tile in place: from
        now on `height` reads the patch inside its window (crops carry it).
        Call it once for each patch; where two overlap, the later wins."""
        self.fine = (self.fine or []) + [load_ground(patch_dir)]
        self.meta = dict(self.meta, ground=self.meta.get('ground', []) + [patch_dir])
        return self

    def with_ground(self, patch_dir=None, cell=0.1, window=None):
        """This land with the surfaces lane's near-ground patch laid in, over
        `window` (x0, z0, size; the patch's own when None) on a grid of `cell`
        metres. Inside the patch `height` reads the patch itself at its full
        resolution (the land's height plus the surface's, the file the
        material uses), so stones settle and sink into the ground that is
        drawn; outside it, the land. Masks are this tile's, resampled. The
        patch's form is in `load_ground`."""
        fine = [load_ground(patch_dir)] if patch_dir else self.fine
        if not fine:
            raise ValueError('no ground patch: give patch_dir, or attach_ground first')
        x0, z0, size = window if window else (fine[0][1], fine[0][2], fine[0][3])
        n = int(round(size / cell)) + 1
        X, Z = np.meshgrid(x0 + np.arange(n) * cell, z0 + np.arange(n) * cell)
        masks = {k: self._bilinear(a, X, Z) for k, a in self.m.items()}
        g = Tile(self.height(X, Z), masks, x0, z0, cell, dict(self.meta, ground=[patch_dir] if patch_dir else self.meta.get('ground')))
        g.fine = fine
        g.H = g.height(X, Z).astype(np.float32)
        return g

    def _fine(self, X, Z, h):
        """Where the points fall in a ground patch, its height in place of h."""
        X = np.asarray(X, np.float64)
        Z = np.asarray(Z, np.float64)
        for p in self.fine:
            h = self._one_patch(p, X, Z, h)
        return h

    @staticmethod
    def _one_patch(p, X, Z, h):
        Hp, e0, n0, size, c = p
        inside = (X >= e0) & (X <= e0 + size) & (Z >= n0) & (Z <= n0 + size)
        if not np.any(inside):
            return h
        r = (n0 + size - Z[inside]) / c
        cc = (X[inside] - e0) / c
        m = Hp.shape[0]
        r = np.clip(r, 0, m - 1.001)
        cc = np.clip(cc, 0, Hp.shape[1] - 1.001)
        r0 = np.floor(r).astype(np.int64)
        c0 = np.floor(cc).astype(np.int64)
        fr = r - r0
        fc = cc - c0
        v = (Hp[r0, c0] * (1 - fr) * (1 - fc) + Hp[r0, c0 + 1] * (1 - fr) * fc
             + Hp[r0 + 1, c0] * fr * (1 - fc) + Hp[r0 + 1, c0 + 1] * fr * fc)
        h = np.array(h, np.float64, copy=True)
        h[inside] = v
        return h
    def crop(self, x0, z0, size):
        """A new Tile, the square from (x0, z0) of `size` metres (snapped to
        samples), sharing nothing with this one."""
        c0 = int(round((x0 - self.x0) / self.cell))
        r0 = int(round((z0 - self.z0) / self.cell))
        k = int(round(size / self.cell)) + 1
        sl = (slice(r0, r0 + k), slice(c0, c0 + k))
        t = Tile(self.H[sl].copy(), {n: a[sl].copy() for n, a in self.m.items()},
                 self.x0 + c0 * self.cell, self.z0 + r0 * self.cell, self.cell, dict(self.meta))
        t.fine = getattr(self, 'fine', None)
        return t
