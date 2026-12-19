"""Hold a height field against real ground: the same numbers for ours and for lidar.

    python measure.py HEIGHT.npy --cell C [--mask M.npy] [--name NAME] [--json OUT]

  relief(L)    the RMS of h(x) - (h(x - d) + h(x + d)) / 2 with |d| = L / 2, over four directions:
               the relief a scale holds with the slope taken out (a plane scores 0)
  slope        the share of ground in bands of slope, and its 50th, 90th and 99th percentiles
  needles      samples standing more than 15 m over all four neighbours a metre away
  grid bias    ridges and valleys by direction (the Hessian's principal axes, weighted by curvature):
               the weight within 2 degrees of the grid's axes and diagonals over the weight elsewhere; 1 is none
  drainage     channel length per area, km per km², channels draining more than 2,000 m²
  spectrum     the slope of the power spectrum's log against wavelength's, between 4 m and 128 m
"""
import argparse
import json
import math

import numpy as np
from scipy.ndimage import gaussian_filter, shift as nd_shift


def relief(h, cell, L, valid):
    d = L / 2 / cell
    if d < 1:
        return None
    out = []
    for dx, dz in ((1, 0), (0, 1), (math.sqrt(0.5), math.sqrt(0.5)), (math.sqrt(0.5), -math.sqrt(0.5))):
        a = nd_shift(h, (dz * d, dx * d), order=1, mode='nearest')
        b = nd_shift(h, (-dz * d, -dx * d), order=1, mode='nearest')
        r = h - 0.5 * (a + b)
        m = valid.copy()
        k = int(math.ceil(d)) + 1
        m[:k], m[-k:], m[:, :k], m[:, -k:] = False, False, False, False
        out.append(np.sqrt(np.mean(r[m] ** 2)))
    return float(np.mean(out))


def slopes(h, cell, valid):
    gz, gx = np.gradient(h, cell)
    s = np.degrees(np.arctan(np.hypot(gx, gz)))[valid]
    bands = [0, 5, 15, 25, 32, 37, 45, 60, 75, 90]
    hist = np.histogram(s, bands)[0] / s.size
    return {'p50': float(np.percentile(s, 50)), 'p90': float(np.percentile(s, 90)), 'p99': float(np.percentile(s, 99)),
            'bands': {f'{a}-{b}': round(float(v), 4) for a, b, v in zip(bands[:-1], bands[1:], hist)}}


def needles(h, cell, tall=15.0):
    k = max(1, int(round(1 / cell)))
    c = h[k:-k, k:-k]
    return int((c - np.maximum.reduce([h[:-2 * k, k:-k], h[2 * k:, k:-k], h[k:-k, :-2 * k], h[k:-k, 2 * k:]]) > tall).sum())


def grid_bias(h, cell, valid, sigma_m=2.0):
    g = gaussian_filter(h, max(0.7, sigma_m / cell))
    hz, hx = np.gradient(g, cell)
    hzz, hzx = np.gradient(hz, cell)
    hxz, hxx = np.gradient(hx, cell)
    hxz = 0.5 * (hxz + hzx)
    # the principal axis of the Hessian: the direction across a ridge or valley
    ang = 0.5 * np.degrees(np.arctan2(2 * hxz, hxx - hzz))
    tr = 0.5 * (hxx + hzz)
    k1 = np.abs(tr) + np.sqrt(((hxx - hzz) / 2) ** 2 + hxz ** 2)
    w = (k1 * valid).ravel()
    a = np.mod(ang.ravel(), 180.0)
    hist = np.histogram(a, 180, (0, 180), weights=w)[0]
    near = np.zeros(180, bool)
    for c in (0, 45, 90, 135, 180):
        for k in range(-2, 2):
            near[(c + k) % 180] = True
    bias = float(hist[near].mean() / max(hist[~near].mean(), 1e-12))
    return bias, hist


def drainage_density(h, cell, valid, area_m2=2000.0):
    import os, sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from layout import _flood, _receivers
    k = max(1, int(round(1.0 / cell)))                         # at 1 m
    s = h[::k, ::k].astype(np.float64)
    c = cell * k
    f, order = _flood(s, np.zeros(s.shape, bool), 1e-4)
    rec, dist = _receivers(f, np.random.default_rng(1).uniform(0.6, 1.4, s.shape + (9,)).astype(np.float32), c)
    area = np.ones(s.size)
    for p in order[::-1]:
        if rec[p] != p:
            area[rec[p]] += area[p]
    ch = (area * c * c > area_m2).reshape(s.shape) & valid[::k, ::k]
    length = float(dist.reshape(s.shape)[ch].sum())
    return length / 1000 / (valid[::k, ::k].sum() * c * c / 1e6)


def spectrum(h, cell, lo=4.0, hi=128.0):
    n = min(h.shape)
    a = h[:n, :n] - h[:n, :n].mean()
    y, x = np.mgrid[0:n, 0:n]
    a = a - np.polyval(np.polyfit(x.ravel(), a.ravel(), 1), x) * 0
    win = np.outer(np.hanning(n), np.hanning(n))
    P = np.abs(np.fft.fftshift(np.fft.fft2(a * win))) ** 2
    f = np.hypot(*(np.mgrid[0:n, 0:n] - n // 2)) / (n * cell)
    wl = 1 / np.maximum(f, 1e-9)
    m = (wl >= lo) & (wl <= hi)
    b = np.polyfit(np.log(wl[m]), np.log(P[m] + 1e-30), 1)
    return float(b[0])


def measure(h, cell, valid=None, name=''):
    h = h.astype(np.float64)
    valid = np.isfinite(h) if valid is None else (valid & np.isfinite(h))
    h = np.where(np.isfinite(h), h, np.nanmean(h))
    out = {'name': name, 'cell': cell, 'samples': int(valid.sum())}
    out['relief'] = {f'{L}m': (None if (r := relief(h, cell, L, valid)) is None else round(r, 4)) for L in (1, 2, 8, 64, 512) if L <= 0.4 * min(h.shape) * cell}
    out['slope'] = slopes(h, cell, valid)
    out['needles'] = needles(h, cell)
    b, _ = grid_bias(h, cell, valid)
    out['gridBias'] = round(b, 3)
    try:
        out['drainageKmPerKm2'] = round(drainage_density(h, cell, valid), 2)
    except Exception as e:      # noqa: BLE001
        out['drainageKmPerKm2'] = str(e)
    out['spectrumSlope'] = round(spectrum(h, cell), 2)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('height')
    ap.add_argument('--cell', type=float, required=True)
    ap.add_argument('--mask')
    ap.add_argument('--window', help='r0,c0,size in samples')
    ap.add_argument('--name', default='')
    ap.add_argument('--json')
    a = ap.parse_args()
    h = np.load(a.height, mmap_mode='r')
    if a.window:
        r0, c0, s = (int(v) for v in a.window.split(','))
        h = h[r0:r0 + s, c0:c0 + s]
    h = np.array(h, np.float64)
    valid = np.load(a.mask) > 0.5 if a.mask else None
    m = measure(h, a.cell, valid, a.name)
    print(json.dumps(m, indent=1))
    if a.json:
        json.dump(m, open(a.json, 'w'), indent=1)


if __name__ == '__main__':
    main()
