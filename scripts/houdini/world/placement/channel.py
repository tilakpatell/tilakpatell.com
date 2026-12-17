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


def trace(tile, x, z, length, step=0.5, smooth_m=6.0):
    """The thalweg from (x, z) downstream for `length` metres: from cell to
    cell down the drainage map (`flow`, which grows downstream), each step to
    the neighbour that drains the most, never back; where the map is flat,
    down the land. The grid's staircase is then blurred by `smooth_m`."""
    from rockfall import smooth
    F = tile.m['flow'] if 'flow' in tile.m else -tile.H
    H = smooth(tile.H, smooth_m / tile.cell)   # the fall of the wash over metres, not the pits of its grid
    r, c = (int(round(v)) for v in tile.rc(x, z))
    seen = {(r, c)}
    cells = [(r, c)]
    nb = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    for _ in range(int(3 * length / tile.cell)):
        cand = [(r + dr, c + dc) for dr, dc in nb
                if 0 <= r + dr < tile.n and 0 <= c + dc < tile.n and (r + dr, c + dc) not in seen]
        if not cand:
            break
        # in the groove (the most-drained neighbours, give or take an 8-bit map's step), the lowest
        top = max(F[q] for q in cand)
        groove = [q for q in cand if F[q] >= top - 2.5 / 255]
        best = min(groove, key=lambda q: H[q])
        r, c = best
        seen.add(best)
        cells.append(best)
        if len(cells) * tile.cell > 2 * length:
            break
    pts = np.array([(tile.x0 + cc * tile.cell, tile.z0 + rr * tile.cell) for rr, cc in cells])
    P = resample(blur_line(pts, smooth_m, 1.0), step)
    return P[:int(length / step) + 1]


def meander(P, wavelength, amplitude, phase=0.0):
    """A stand-in's thalweg bent into meanders: the traced line moved across
    itself by amplitude * sin(2 pi s / wavelength). Real washes bend at a
    wavelength of about 10 to 14 widths (Leopold and Wolman); the land
    lane's washes carry their own bends, and need none of this."""
    P = resample(P, 0.25)
    d = np.gradient(P, axis=0)
    t = d / np.linalg.norm(d, axis=1, keepdims=True)
    left = np.stack([-t[:, 1], t[:, 0]], -1)
    s = np.arange(P.shape[0]) * 0.25
    return P + left * (amplitude * np.sin(2 * np.pi * s / wavelength + phase))[:, None]


def resample(P, step):
    seg = np.hypot(*np.diff(P, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], step)
    return np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], -1)


def blur_line(P, sigma_m, step):
    """The line resampled every `step` metres and blurred along itself by a
    Gaussian of sigma_m (its ends reflected, so they stay put)."""
    P = resample(smooth_line(P), step)
    sig = sigma_m / step
    r = min(int(3 * sig), P.shape[0] - 1)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2)
    k /= k.sum()
    pad = np.pad(P, ((r, r), (0, 0)), mode='reflect', reflect_type='odd')
    return np.stack([np.convolve(pad[:, 0], k, 'valid'), np.convolve(pad[:, 1], k, 'valid')], -1)


def smooth_line(P, passes=4):
    """Chaikin's corner cutting, ends held."""
    for _ in range(passes):
        Q = 0.75 * P[:-1] + 0.25 * P[1:]
        R = 0.25 * P[:-1] + 0.75 * P[1:]
        P = np.concatenate([P[:1], np.stack([Q, R], 1).reshape(-1, 2), P[-1:]])
    return P


class Channel:
    """The frame along a thalweg, sampled every `step` metres."""

    def __init__(self, P, step=0.25, smooth_m=4.0):
        """smooth_m: the line is blurred along itself by this (a Gaussian's
        sigma, metres), so a 1 m grid's kinks do not read as bends."""
        sig = smooth_m / step
        self.P = blur_line(P, smooth_m, step)
        self.step = step
        d = np.gradient(self.P, axis=0)
        self.t = d / np.linalg.norm(d, axis=1, keepdims=True)
        self.left = np.stack([-self.t[:, 1], self.t[:, 0]], -1)
        dt = np.gradient(self.t, axis=0) / step
        self.k = np.einsum('ij,ij->i', dt, self.left)          # + where it turns left
        end = int(3 * sig)                                     # the blur's ends bend falsely: hold them straight
        self.k[:end] = 0
        self.k[-end:] = 0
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
    h_line = tile.height(ch.P[:, 0], ch.P[:, 1])
    # the floor: the land along the line, held to fall downstream and smoothed
    floor = np.minimum.accumulate(h_line) - depth
    floor = np.convolve(np.pad(floor, 20, mode='edge'), np.ones(41) / 41, mode='valid')
    a = np.abs(n)
    w2 = width / 2
    cut = np.clip((w2 + bank_m - a) / bank_m, 0, 1)
    cut = cut * cut * (3 - 2 * cut)
    # fade in and out over the first and last 10 m, so the cut has no square ends
    fade = np.clip(np.minimum(s, ch.length - s) / 10.0, 0, 1)
    cut = cut * fade * fade * (3 - 2 * fade)
    H = tile.H[near]
    tile.H[near] = np.where(cut > 0, H * (1 - cut) + np.minimum(H, floor[i]) * cut, H)
    return floor
