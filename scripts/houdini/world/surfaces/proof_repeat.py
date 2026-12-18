"""Proof that a ground patch does not repeat: the autocorrelation of its 40 m
top view.

    python proof_repeat.py ground walk wall      (or a patch's folder)

For each shot's patch (surfaces/ground/<shot>/), at 2 cm a sample:
- the surfaces' own relief (surfaces.npy: the patch with the land taken off)
  in two bands, the texture (under about 30 cm: a Gaussian of 10 cm taken
  off) and the forms (30 cm to 3 m: Gaussians of 10 cm and 1 m), each judged
  on its own, as a swell that repeats hides under the texture's variance and
  a texture that repeats under the swell's; and the albedo's luminance;
- their autocorrelation over the whole 40 m (FFT, zero-padded, a Hann window
  so the patch's edges add nothing, divided by the window's own overlap);
- a repeat is a peak that stands above the other lags at the same distance:
  the excess, correlation less the mean of its ring of lags, beyond 0.5 m.
  Ripples and joint sets are long and parallel, so they spread correlation
  over a whole band of the ring, and a few lags do stand above the ring's mean;
  a tile laid plainly puts a sharp peak of nearly its full height at each tile
  vector (4 m along both axes for the 4 m tiles).
- Passes when no excess beyond 0.5 m is over 0.25 and the excess at the
  tiles' own lags is under 0.1.

Writes repeat.json and repeat.png (the autocorrelations, lag 0 in the middle,
+-20 m: texture, forms, albedo) beside the patch.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

import lib

Image.MAX_IMAGE_PIXELS = None
STEP = 4                                                 # 5 mm -> 2 cm
PASS_EXCESS = 0.25
PASS_AT_TILE = 0.1


def acf(a):
    a = a - a.mean()
    n = a.shape[0]
    w = np.hanning(n).astype(np.float32)
    w2 = np.outer(w, w)
    F = np.fft.rfft2(a * w2, s=(2 * n, 2 * n))         # zero-padded: no wrap
    c = np.fft.fftshift(np.fft.irfft2(np.abs(F) ** 2, s=(2 * n, 2 * n)))
    ww = np.fft.fftshift(np.fft.irfft2(np.abs(np.fft.rfft2(w2, s=(2 * n, 2 * n))) ** 2, s=(2 * n, 2 * n)))
    c = c / np.maximum(ww, ww.max() * 1e-3)              # unbiased by the overlap
    c = c / c[n, n]
    return c[n // 2:n // 2 + n, n // 2:n // 2 + n]       # lags -n/2 .. n/2


def ring_excess(c, cell):
    m = c.shape[0] // 2
    yy, xx = np.mgrid[-m:c.shape[0] - m, -m:c.shape[1] - m]
    rb = np.rint(np.hypot(xx, yy)).astype(np.int64)
    mean = ndimage.mean(c, rb, np.arange(rb.max() + 1))
    return c - mean[rb], rb * cell, m


def measure(a, cell, tiles):
    c = acf(a)
    ex, lag, m = ring_excess(c, cell)
    far = (lag > 0.5) & (lag < 15)                       # past 15 m too few pairs overlap to judge
    k = np.unravel_index(np.argmax(np.where(far, ex, -9)), ex.shape)
    at = {}
    for t in tiles:
        for nm, (dy, dx) in {'east': (0, 1), 'north': (1, 0), 'diagonal': (1, 1)}.items():
            cy, cx = int(round(m - dy * t / cell)), int(round(m + dx * t / cell))
            r = max(3, int(0.15 / cell))                 # a laid tile is bent up to 0.25 m: look near
            at[f'{t:g} m {nm}'] = round(float(ex[cy - r:cy + r + 1, cx - r:cx + r + 1].max()), 3)
    worst_tile = max(at.values()) if at else 0.0
    return c, {'highestExcessBeyond0_5m': round(float(ex[k]), 3),
               'atLagM': {'east': round(float((k[1] - m) * cell), 2), 'north': round(float((m - k[0]) * cell), 2)},
               'atTileLags': at, 'worstAtTileLag': round(worst_tile, 3),
               'passes': bool(ex[k] < PASS_EXCESS and worst_tile < PASS_AT_TILE)}


def main():
    for shot in sys.argv[1:]:
        d = shot if os.path.isdir(shot) else os.path.join(lib.SHARED, 'surfaces', 'ground', shot)
        info = json.load(open(os.path.join(d, 'ground.json'), encoding='utf-8'))
        shot = info['shot']
        cell = info['cellM'] * STEP
        tiles = sorted({float(json.load(open(os.path.join(lib.SHARED, 'surfaces', s['name'], 'surface.json'), encoding='utf-8'))['tileM'])
                        for s in info['surfaces']})
        h = np.load(os.path.join(d, 'surfaces.npy'), mmap_mode='r')[::STEP, ::STEP].astype(np.float32)
        alb = np.asarray(Image.open(os.path.join(d, 'albedo.png')).convert('L').reduce(STEP), np.float32)
        n = min(h.shape[0], alb.shape[0])
        out = {'shot': shot, 'cellM': cell, 'sizeM': info['sizeM'], 'tilesM': tiles,
               'pass': f'excess over the ring beyond 0.5 m under {PASS_EXCESS}, at the tiles\' lags under {PASS_AT_TILE}'}
        pics = []
        h = h[:n, :n]
        g1 = ndimage.gaussian_filter(h, 0.1 / cell)
        bands = (('texture', h - g1), ('forms', g1 - ndimage.gaussian_filter(h, 1.0 / cell)), ('albedo', alb[:n, :n]))
        del g1
        for name, a in bands:
            c, r = measure(a, cell, tiles)
            out[name] = r
            pics.append(c)
        out['passes'] = all(out[k]['passes'] for k in ('texture', 'forms', 'albedo'))
        json.dump(out, open(os.path.join(d, 'repeat.json'), 'w', encoding='utf-8'), indent=1)
        im = np.concatenate([np.clip(0.5 + 0.5 * c / 0.3, 0, 1) for c in pics], 1)          # texture, forms, albedo
        Image.fromarray((im * 255).astype(np.uint8)).save(os.path.join(d, 'repeat.png'))
        print(shot, 'passes' if out['passes'] else 'FAILS',
              {k: (out[k]['highestExcessBeyond0_5m'], out[k]['atLagM'], out[k]['worstAtTileLag']) for k in ('texture', 'forms', 'albedo')}, flush=True)


if __name__ == '__main__':
    main()
