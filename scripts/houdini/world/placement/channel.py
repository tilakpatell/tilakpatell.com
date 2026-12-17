"""A wash as a line: its thalweg, and the frame along it.

The thalweg is traced down the land from a start point by steepest descent
(the land's `flow` map decides where washes are; the height decides where the
water goes), then smoothed. Along it each point has a distance s from the
top, a unit direction downstream, the unit left (across), and a curvature
(positive where the wash turns left). The inside of a bend is where the
curvature points: there the water slows and drops its gravel.

Pure numpy.
"""
import numpy as np


def trace(tile, x, z, length, step=0.5, smooth_m=6.0, hs=None):
    """The thalweg from (x, z) downstream for `length` metres. Steps follow
    the downhill gradient of the land blurred by `smooth_m`, with the flow
    map's gradient pulling it into the wash's line."""
    from rockfall import smooth
    H = smooth(tile.H, smooth_m / tile.cell / 3.0) if hs is None else hs
    F = smooth(tile.m['flow'], 1.0) if 'flow' in tile.m else np.zeros_like(H)
    pts = [(x, z)]
    d = None
    for _ in range(int(length / step) * 3):
        r, c = tile.rc(x, z)
        ri = int(np.clip(round(r), 1, tile.n - 2))
        ci = int(np.clip(round(c), 1, tile.n - 2))
        gx = (H[ri, ci + 1] - H[ri, ci - 1]) / (2 * tile.cell)
        gz = (H[ri + 1, ci] - H[ri - 1, ci]) / (2 * tile.cell)
        fx = (F[ri, ci + 1] - F[ri, ci - 1]) / (2 * tile.cell)
        fz = (F[ri + 1, ci] - F[ri - 1, ci]) / (2 * tile.cell)
        v = np.array([-gx, -gz])
        v = v / (np.linalg.norm(v) + 1e-9) + 4.0 * np.array([fx, fz])
        if d is not None:
            v = 0.6 * d + 0.4 * v / (np.linalg.norm(v) + 1e-9)
        d = v / (np.linalg.norm(v) + 1e-9)
        x, z = x + d[0] * step, z + d[1] * step
        pts.append((x, z))
        if (len(pts) - 1) * step >= length:
            break
    return np.array(pts)


def resample(P, step):
    seg = np.hypot(*np.diff(P, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], step)
    return np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], -1)


def smooth_line(P, passes=4):
    """Chaikin's corner cutting, ends held."""
    for _ in range(passes):
        Q = 0.75 * P[:-1] + 0.25 * P[1:]
        R = 0.25 * P[:-1] + 0.75 * P[1:]
        P = np.concatenate([P[:1], np.stack([Q, R], 1).reshape(-1, 2), P[-1:]])
    return P


class Channel:
    """The frame along a thalweg, sampled every `step` metres."""

    def __init__(self, P, step=0.25):
        self.P = resample(smooth_line(P), step)
        self.step = step
        d = np.gradient(self.P, axis=0)
        self.t = d / np.linalg.norm(d, axis=1, keepdims=True)
        self.left = np.stack([-self.t[:, 1], self.t[:, 0]], -1)
        dt = np.gradient(self.t, axis=0) / step
        self.k = np.einsum('ij,ij->i', dt, self.left)          # + where it turns left
        from rockfall import smooth
        self.k = np.convolve(self.k, np.ones(21) / 21, mode='same')
        self.s = np.arange(self.P.shape[0]) * step
        self.length = self.s[-1]

    def at(self, s, n):
        """World (x, z) at distance s along and n across (metres, + left)."""
        i = np.clip(np.round(np.asarray(s) / self.step).astype(int), 0, self.P.shape[0] - 1)
        return self.P[i] + self.left[i] * np.asarray(n)[..., None], i

    def project(self, X, Z):
        """(s, n, i) of world points: along, across (+ left), nearest sample."""
        from scipy.spatial import cKDTree
        tr = cKDTree(self.P)
        _, i = tr.query(np.stack([X, Z], -1))
        d = np.stack([X, Z], -1) - self.P[i]
        return self.s[i] + np.einsum('ij,ij->i', d, self.t[i]), np.einsum('ij,ij->i', d, self.left[i]), i


def carve(tile, ch, width, depth, bank_m=1.5):
    """A stand-in for the land lane's wash: a flat-bottomed channel of the
    given width and depth cut along the thalweg, with banks `bank_m` wide,
    and its floor falling evenly downstream. Changes tile.H in place; for
    the stand-in tile only (the land lane's tile has its own washes)."""
    r = np.arange(tile.n)
    X, Z = np.meshgrid(tile.x0 + r * tile.cell, tile.z0 + r * tile.cell)
    near = np.zeros_like(tile.H, bool)
    lo = ch.P.min(0) - width - 10
    hi = ch.P.max(0) + width + 10
    near = (X > lo[0]) & (X < hi[0]) & (Z > lo[1]) & (Z < hi[1])
    s, n, i = ch.project(X[near], Z[near])
    inside = (s >= -width) & (s <= ch.length + width)
    h_line = tile.height(ch.P[:, 0], ch.P[:, 1])
    # the floor: the land along the line, held to fall downstream and smoothed
    floor = np.minimum.accumulate(h_line) - depth
    floor = np.convolve(np.pad(floor, 20, mode='edge'), np.ones(41) / 41, mode='valid')
    a = np.abs(n)
    w2 = width / 2
    cut = np.clip((w2 + bank_m - a) / bank_m, 0, 1)
    cut = cut * cut * (3 - 2 * cut)
    cut = np.where(inside, cut, 0)
    H = tile.H[near]
    tile.H[near] = np.where(cut > 0, H * (1 - cut) + np.minimum(H, floor[i]) * cut, H)
    return floor
