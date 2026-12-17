"""A shaded-relief picture of a baked region: ground coloured by its masks
(sand, gravel, layered sandstone, talus, salt, damp margin), lit by a low
sun with cast shadows and sky light.

    python3 relief.py OUT_DIR [--size 4096] [--sun-az 250 --sun-alt 28]
"""
import argparse
import json
import math
import os
import struct
import subprocess
import sys
import zlib

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from terrain_lib import blur, hillshade, resize, shift, smoothstep, write_png


def read_png(path):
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
        e = b.index(b'\0', o); typ = b[o:e]; o = e + 1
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
        t = np.empty(len(d), np.uint8)                     # undo the predictor
        t[0] = d[0]
        t[1:] = (d[0] + np.cumsum(d[1:] - 128)) & 255
        half = (len(t) + 1) // 2
        raw = np.empty(len(t), np.uint8)
        raw[0::2] = t[:half]
        raw[1::2] = t[half:]
        rows = len(raw) // (4 * w)
        out[y:y + rows] = np.frombuffer(raw.tobytes(), '<f4').reshape(rows, w)
    return out


def cast_shadow(h, cell, az, alt):
    """1 where the sun (azimuth az clockwise from north, altitude alt) is
    blocked by ground toward it. Rows run north first (as the files)."""
    n = h.shape[0]
    a = math.radians(az)
    dx, dz = math.sin(a), math.cos(a)        # toward the sun: east, north
    t = math.tan(math.radians(alt))
    lit = np.ones_like(h)
    best = np.full_like(h, -1e9)
    steps = int(min(n, 2500 / cell))         # look up to 2.5 km toward the sun
    k = 1
    while k < steps:
        di, dj = int(round(k * dx)), int(round(-k * dz))      # north is up (row decreases)
        src = shift(h, -dj, -di, -1e9)                         # no wrap at the edges
        best = np.maximum(best, src - k * cell * t)
        k = k + 1 if k < 32 else int(k * 1.04) + 1
    return (best > h + 0.3).astype(np.float32)


def palette(m, H):
    """Linear albedo (0..1 RGB) by the masks, the references' colours:
    Tozeur and Matmata sandstone, Namib sand, Chott el Djerid salt."""
    n = H.shape[0]
    rgb = np.zeros((n, n, 3), np.float32)

    def put(w, c):
        nonlocal rgb
        w = w[..., None]
        rgb = rgb * (1 - w) + np.array(c, np.float32) * w

    put(np.ones_like(H), (0.30, 0.23, 0.16))                                      # reg: varnished gravel (0.12-0.25 dark clasts on paler fines)
    band = 0.5 + 0.5 * np.sin(m['strata'] * 2.1)
    rock = np.stack([0.38 + 0.08 * band, 0.26 + 0.09 * band, 0.15 + 0.08 * band], -1)   # red to buff sandstone (0.30/0.18/0.10 .. 0.45/0.36/0.25)
    w = (m['bedrock'] / 255.0)[..., None]
    rgb = rgb * (1 - w) + rock * w                                               # layered sandstone, banded
    put(m['talus'] / 255.0, (0.40, 0.30, 0.21))                                  # talus
    put(np.clip(m['deposit'] / 255.0 * 1.5, 0, 1) * (1 - m['bedrock'] / 255.0), (0.48, 0.38, 0.28))   # fresh alluvium
    put(smoothstep(0.5, 6, m['sand'] * 0.25), (0.50, 0.37, 0.25))                # sand, iron-stained (dry sand 0.30-0.45)
    put(m['wetness'] / 255.0, (0.20, 0.16, 0.13))                                # damp margin
    put(m['salt'] / 255.0, (0.75, 0.72, 0.68))                                   # salt crust
    put((m['class'] == 7) * (1 - m['bedrock'] / 255.0), (0.45, 0.38, 0.36))      # mudstone badlands
    return rgb


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--size', type=int, default=4096)
    ap.add_argument('--sun-az', type=float, default=250)
    ap.add_argument('--sun-alt', type=float, default=26)
    a = ap.parse_args()
    meta = json.load(open(os.path.join(a.dir, 'meta.json')))
    H = read_exr(os.path.join(a.dir, 'height.exr'))
    n0 = H.shape[0]
    m = {k: read_png(os.path.join(a.dir, f'{k}.png')).astype(np.float32) for k in
         ('bedrock', 'talus', 'deposit', 'sand', 'wetness', 'salt', 'class', 'strata')}
    size = min(a.size, n0)
    if size != n0:
        H = resize(H, size)
        m = {k: resize(v, size) for k, v in m.items()}
    m['class'] = np.round(m['class'])
    cell = meta['footprintKm'] * 1000 / (size - 1)

    # shading is computed with rows south-first (terrain_lib's convention)
    Hs = H[::-1]
    sun = hillshade(Hs, cell, a.sun_az, a.sun_alt)[::-1]
    sky = 0.5 * (hillshade(Hs, cell, 0, 70) + hillshade(Hs, cell, 180, 70))[::-1]
    shadow = cast_shadow(H, cell, a.sun_az, a.sun_alt)
    shadow = np.clip(blur(shadow, 0.6), 0, 1)
    openness = np.clip(1 + (H - blur(H, 40 / cell * 6)) / 60, 0.55, 1.1)       # canyons see less sky
    albedo = palette(m, H)
    sun_c = np.array([1.0, 0.88, 0.72], np.float32) * 2.6
    sky_c = np.array([0.36, 0.47, 0.68], np.float32) * 0.42
    bounce = np.array([0.60, 0.42, 0.28], np.float32) * 0.16
    light = (sun * (1 - shadow))[..., None] * sun_c + (sky * openness)[..., None] * sky_c + openness[..., None] * bounce
    col = albedo * light
    col = 1 - np.exp(-1.15 * col)                             # filmic shoulder, keeps the salt off white
    col = np.clip(col, 0, 1) ** (1 / 2.2)
    img = (col * 255 + 0.5).astype(np.uint8)
    png = os.path.join(a.dir, 'relief.png')
    write_png(png, img)
    jpg = os.path.join(a.dir, 'relief.jpg')
    if sys.platform == 'darwin':
        subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '90', png, '--out', jpg], check=True, capture_output=True)
        os.remove(png)
    print(jpg if os.path.exists(jpg) else png)


if __name__ == '__main__':
    main()
