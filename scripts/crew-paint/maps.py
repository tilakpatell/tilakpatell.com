"""What the crew's bakers share: noise, slopes from heights, and the fine detail drawn into a map.

Imported by vader.py and paint.py; nothing here reads or writes a file but write_webp.
Needs numpy and opencv-python-headless.
"""
import os

import cv2
import numpy as np

LIMIT = 25 * 1024 * 1024          # one static file's most (docs/health/RULES.md)


def write_webp(path, im, quality, limit=LIMIT):
    """Writes a 0..1 map (grey or RGB); a file over the limit is written again, a little softer. Returns the quality kept."""
    im8 = (im.clip(0, 1) * 255 + 0.5).astype(np.uint8)
    im8 = im8[:, :, ::-1] if im8.ndim == 3 else im8
    q = quality
    while True:
        cv2.imwrite(path, im8, [cv2.IMWRITE_WEBP_QUALITY, q])
        if os.path.getsize(path) < limit or q <= 60:
            return q
        q -= 4


def noise(size, lo, hi, seed=0):
    """Band-passed noise in 0..1: features between lo and hi pixels across."""
    r = np.random.default_rng(seed).standard_normal((size, size)).astype(np.float32)
    f = np.fft.rfft2(r)
    ky = np.fft.fftfreq(size)[:, None].astype(np.float32)
    kx = np.fft.rfftfreq(size)[None, :].astype(np.float32)
    k = np.hypot(kx, ky)
    f *= np.exp(-(k * lo) ** 2 * 2) * (1 - np.exp(-(k * hi) ** 2 * 2))
    n = np.fft.irfft2(f, s=(size, size)).astype(np.float32)
    n = (n - n.mean()) / (n.std() + 1e-9)
    return (0.5 + 0.25 * n).clip(0, 1)


def smooth(v, a, b):
    t = ((v - a) / (b - a)).clip(0, 1)
    return t * t * (3 - 2 * t)


def to_vec(n):
    v = n * 2 - 1
    v[:, :, 2] = np.sqrt((1 - v[:, :, 0] ** 2 - v[:, :, 1] ** 2).clip(0.01, 1))
    return v


def from_height(h, strength):
    """A tangent-space slope (x, y) from a height map, glTF's way up."""
    dx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8
    dy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8
    return -dx * strength, dy * strength


def add_detail(base, dx, dy):
    v = base.copy()
    v[:, :, 0] += dx
    v[:, :, 1] += dy
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * 0.5 + 0.5


def edges(vec, size):
    """Where the sculpt turns outward (a raised edge, a rim): 0..1, from the normal map's own bend."""
    k = size / 4096
    n = cv2.GaussianBlur(vec[:, :, :2], (0, 0), 2.0 * k)
    div = cv2.Sobel(n[:, :, 0], cv2.CV_32F, 1, 0, ksize=3) - cv2.Sobel(n[:, :, 1], cv2.CV_32F, 0, 1, ksize=3)
    return smooth(div * 4096 / size * 6, 0.25, 1.0)


def weave(size, period, seed):
    """A twill: diagonal ribs crossed by the weft, with the yarn's own fuzz."""
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    wob = (noise(size, 6, 90, seed) - 0.5) * 2.4
    rib = 0.5 + 0.5 * np.sin(2 * np.pi * (x + y + wob * period * 0.35) / period)
    weft = 0.5 + 0.5 * np.sin(2 * np.pi * (x - y) / (period * 0.5))
    del x, y
    fuzz = noise(size, 1.2, 5, seed + 1)
    return 0.6 * rib ** 1.5 + 0.28 * rib * weft + 0.12 * fuzz


def grain(size, cell, seed):
    """Leather: pebbles parted by fine creases."""
    a = noise(size, cell * 0.45, cell * 2.2, seed)
    b = noise(size, cell * 0.18, cell * 0.8, seed + 1)
    return smooth(np.abs(a - 0.5) * 2, 0.0, 0.5) * 0.75 + 0.25 * b


def scratches(size, count, seed):
    """Hairline wipe marks, as a mask."""
    r = np.random.default_rng(seed)
    m = np.zeros((size, size), np.float32)
    for _ in range(count):
        x, y = r.uniform(0, size, 2)
        a = r.normal(0.4, 0.9)
        length = r.uniform(size * 0.004, size * 0.03)
        cv2.line(m, (int(x), int(y)), (int(x + np.cos(a) * length), int(y + np.sin(a) * length)), float(r.uniform(0.1, 0.6)), 1, cv2.LINE_AA)
    return cv2.GaussianBlur(m, (0, 0), 0.7 * size / 4096)
