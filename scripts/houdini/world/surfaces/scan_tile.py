"""A surface tile straight from a photogrammetry scan: its own height, its own
grain-to-grain colour, at its scanned size, brought to the planet's palette.

    python scan_tile.py wash_gravel

The recipe (surfaces.json, `surfaces.<name>` with `"generator": "scan"`) names
the scan folder, its width in metres, the height its displacement map spans
and the palette colour. The scan is fitted a whole number of times across the
tile (Poly Haven scans tile), so the tile wraps. Colour: the scan's linear
albedo over its own mean (half luminance, half each channel), times the
palette: the scan keeps its stones, the planet its hue. Writes
surfaces/<name>/ as every other tile (height.png, albedo.png, rough.png,
surface.json, preview.png), published together.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

import lib

Image.MAX_IMAGE_PIXELS = None


def read(path, size, mode):
    im = Image.open(path)
    if mode == 'h':
        if im.mode in ('I;16', 'I;16B', 'I'):
            a = np.asarray(im, np.float32) / 65535.0
        else:
            a = np.asarray(im.convert('L'), np.float32) / 255.0
        return np.asarray(Image.fromarray(a, 'F').resize((size, size), Image.LANCZOS), np.float32)
    a = np.asarray(im.convert('RGB' if mode == 'c' else 'L').resize((size, size), Image.LANCZOS), np.float32) / 255.0
    return lib.srgb_to_linear(a) if mode == 'c' else a


def make(name, s, r):
    d_in = os.path.expanduser(s['scanDir'])
    width = s['widthM']
    reps = max(1, int(round(s.get('tileM', 4.0) / width)))
    tile = reps * width
    px1 = int(round(width * s['texelsPerM']))
    n = px1 * reps
    h = read(os.path.join(d_in, s['disp']), px1, 'h')
    h = (h - np.median(h)) * s['heightRangeM']
    c = read(os.path.join(d_in, 'diff.jpg'), px1, 'c')
    rough = read(os.path.join(d_in, 'rough.jpg'), px1, 'r')
    h, c, rough = (np.tile(a, (reps, reps) + (1,) * (a.ndim - 2)) for a in (h, c, rough))
    mean = c.reshape(-1, 3).mean(0)
    lum = lib.luminance(c) / (float(lib.luminance(mean[None, None])[0, 0]) + 1e-6)
    ratio = 0.5 * lum[..., None] + 0.5 * c / (mean[None, None] + 1e-6)
    alb = np.clip(np.array(s['palette'], np.float32)[None, None] * ratio, 0.01, 0.9)
    rr = s.get('scanRoughness', s['roughness'])
    rough = np.clip(rr[0] + (rr[1] - rr[0]) * rough, 0, 1)
    d = lib.out_dir(name)
    meta = {'name': name, 'what': s['what'], 'tileM': tile, 'texelsPerM': n / tile, 'px': n,
            'height': lib.write_height(d, h, 'metres; the scan\'s own displacement'),
            'albedo': lib.write_albedo(d, alb), 'rough': lib.write_rough(d, rough),
            'measured': {'reliefRangeCm': round(float(h.max() - h.min()) * 100, 2),
                         'meanAlbedo': [round(float(x), 3) for x in alb.reshape(-1, 3).mean(0, dtype=np.float64)]},
            'scans': [s['scan']], 'recipe': s}
    lib.write_meta(d, meta)
    lib.write_preview(d, alb, h, tile / n)
    print(f'{name}: {n}px over {tile:.2f} m from {s["scan"]}, relief {meta["measured"]["reliefRangeCm"]} cm', flush=True)


if __name__ == '__main__':
    r = lib.recipe()
    for nm in sys.argv[1:]:
        make(nm, r['surfaces'][nm], r)
