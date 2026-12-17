"""EXR to JPEG for looking at clay frames: exposure set so the frame's
log-average sits on middle grey, a filmic shoulder, sRGB.

    python tonemap.py FRAME.exr [FRAME.exr ...]
"""
import sys

import numpy as np
import OpenEXR
from PIL import Image


def read(path):
    f = OpenEXR.File(path)
    ch = f.channels()
    if 'RGBA' in ch or 'RGB' in ch:
        px = ch.get('RGBA', ch.get('RGB')).pixels[..., :3]
    else:
        px = np.stack([ch[c].pixels for c in ('R', 'G', 'B')], -1)
    return px.astype(np.float32)


def tonemap(px, key=0.18):
    lum = px @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    lit = lum[lum > 1e-3]                       # leave out the empty sky, which a clay frame does not draw
    k = float(np.exp(np.mean(np.log(lit + 1e-4)))) if lit.size else 1.0
    x = px * (key / max(k, 1e-6))
    a, b, c, d, e = 2.51, 0.03, 2.43, 0.59, 0.14         # Narkowicz's fit of the ACES curve
    y = np.clip((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1)
    return np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.power(y, 1 / 2.4) - 0.055)


if __name__ == '__main__':
    for p in sys.argv[1:]:
        out = p[:-4] + '.jpg'
        Image.fromarray((tonemap(read(p)) * 255 + 0.5).astype(np.uint8)).save(out, quality=93)
        print(out)
