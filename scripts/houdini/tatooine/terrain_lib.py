"""Pure numpy helpers for the Houdini terrain bakes: noise, resampling,
blur, D8 drainage, and the file writers (32-bit ZIP EXR, 8-bit PNG).
No Houdini import here, so the pieces can be tested with plain Python.
"""
import heapq
import math
import struct
import zlib

import numpy as np


# ---------------------------------------------------------------- noise
def _hash(ix, iz, seed):
    h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return h ^ (h >> 16)


def perlin(x, z, seed):
    """Gradient noise in about [-1, 1] at lattice coordinates x, z."""
    x0 = np.floor(x)
    z0 = np.floor(z)
    fx = (x - x0).astype(np.float32)
    fz = (z - z0).astype(np.float32)
    ix = x0.astype(np.int64)
    iz = z0.astype(np.int64)

    def corner(dx, dz):
        a = (_hash(ix + dx, iz + dz, seed) & 1023).astype(np.float32) * np.float32(2 * math.pi / 1024)
        return np.cos(a) * (fx - dx) + np.sin(a) * (fz - dz)

    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    v = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
    n00, n10, n01, n11 = corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)
    a = n00 + u * (n10 - n00)
    b = n01 + u * (n11 - n01)
    return (a + v * (b - a)) * np.float32(1.414)


def fbm(X, Z, scale, octaves, seed, gain=0.5, lac=2.0, kind="plain"):
    """Fractal noise over world metres X, Z: features `scale` metres across.
    kind: plain, ridged (sharp crests, 0..1) or billow (0..1)."""
    total = np.zeros(X.shape, np.float32)
    amp, norm, f = 1.0, 0.0, 1.0 / scale
    for o in range(octaves):
        ang = 0.6 + 1.13 * o
        c, s = math.cos(ang), math.sin(ang)
        n = perlin((X * c - Z * s) * f + 17.3 * o, (X * s + Z * c) * f - 31.7 * o, seed + 101 * o)
        if kind == "ridged":
            n = (1 - np.abs(n)) ** 2
        elif kind == "billow":
            n = np.abs(n)
        total += np.float32(amp) * n
        norm += amp
        amp *= gain
        f *= lac
    return total / np.float32(norm)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------ resampling
def resize(a, n):
    """Corner-aligned bilinear resample of a square array to n x n."""
    m = a.shape[0]
    if m == n:
        return a.astype(np.float32)
    t = np.linspace(0, m - 1, n)
    i0 = np.clip(np.floor(t).astype(int), 0, m - 2)
    w = (t - i0).astype(np.float32)
    rows = a[i0, :] * (1 - w)[:, None] + a[i0 + 1, :] * w[:, None]
    return (rows[:, i0] * (1 - w)[None, :] + rows[:, i0 + 1] * w[None, :]).astype(np.float32)


def bilinear_at(a, rows, cols):
    """a read between its samples at fractional rows and cols, clamped to its edges."""
    n0, n1 = a.shape
    r = np.clip(rows, 0, n0 - 1.001)
    c = np.clip(cols, 0, n1 - 1.001)
    r0, c0 = np.floor(r).astype(np.int64), np.floor(c).astype(np.int64)
    fr, fc = (r - r0).astype(np.float32), (c - c0).astype(np.float32)
    return (a[r0, c0] * (1 - fr) * (1 - fc) + a[r0, c0 + 1] * (1 - fr) * fc
            + a[r0 + 1, c0] * fr * (1 - fc) + a[r0 + 1, c0 + 1] * fr * fc).astype(np.float32)


def blur(a, sigma):
    """Gaussian blur, sigma in pixels, edges clamped (padding), via FFT."""
    if sigma <= 0:
        return a
    pad = int(3 * sigma) + 1
    p = np.pad(a, pad, mode="edge").astype(np.float64)
    ky = np.fft.fftfreq(p.shape[0])[:, None]
    kx = np.fft.fftfreq(p.shape[1])[None, :]
    g = np.exp(-2 * (math.pi * sigma) ** 2 * (kx * kx + ky * ky))
    out = np.fft.ifft2(np.fft.fft2(p) * g).real
    return out[pad:-pad, pad:-pad].astype(np.float32)


def shift(a, dj, di, fill):
    out = np.full_like(a, fill)
    n0, n1 = a.shape
    out[max(dj, 0):n0 + min(dj, 0), max(di, 0):n1 + min(di, 0)] = a[max(-dj, 0):n0 + min(-dj, 0), max(-di, 0):n1 + min(-di, 0)]
    return out


def dilate_cone(v, step):
    """Grey dilation by a cone: v(p) = max over q of v(q) - step * dist(p, q),
    in pixels. Builds V-shaped valleys of a set side slope from their floors."""
    v = v.copy()
    d2 = step * math.sqrt(2)
    while True:
        best = v
        for dj, di, s in ((0, 1, step), (0, -1, step), (1, 0, step), (-1, 0, step), (1, 1, d2), (1, -1, d2), (-1, 1, d2), (-1, -1, d2)):
            best = np.maximum(best, shift(v, dj, di, -1e9) - s)
        if np.array_equal(best, v):
            return v
        v = best


# -------------------------------------------------------------- drainage
_N8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def fill_pits(h, eps=1e-3):
    """Priority-flood: raise every pit to its spill point (plus eps per step),
    so water runs off the edge from every cell."""
    n0, n1 = h.shape
    out = h.astype(np.float64).copy()
    seen = np.zeros(h.shape, bool)
    heap = []
    for j in range(n0):
        for i in (0, n1 - 1):
            heapq.heappush(heap, (out[j, i], j, i)); seen[j, i] = True
    for i in range(1, n1 - 1):
        for j in (0, n0 - 1):
            heapq.heappush(heap, (out[j, i], j, i)); seen[j, i] = True
    while heap:
        z, j, i = heapq.heappop(heap)
        for dj, di in _N8:
            a, b = j + dj, i + di
            if 0 <= a < n0 and 0 <= b < n1 and not seen[a, b]:
                seen[a, b] = True
                if out[a, b] <= z:
                    out[a, b] = z + eps
                heapq.heappush(heap, (out[a, b], a, b))
    return out.astype(np.float32)


def d8_area(h):
    """Drained area in cells (D8, steepest descent) and each cell's receiver."""
    n0, n1 = h.shape
    best = np.zeros(h.shape, np.float32)
    rec = np.arange(n0 * n1).reshape(h.shape)
    idx = rec.copy()
    for dj, di in _N8:
        nb = shift(h, -dj, -di, np.inf)
        drop = (h - nb) / math.hypot(dj, di)
        better = drop > best
        best = np.where(better, drop, best)
        rec = np.where(better, shift(idx, -dj, -di, 0), rec)
    recf = rec.ravel()
    area = np.ones(n0 * n1, np.float64)
    for k in np.argsort(-h, axis=None):
        r = recf[k]
        if r != k:
            area[r] += area[k]
    return area.reshape(h.shape), rec


# ---------------------------------------------------------------- writers
def write_exr(path, height):
    """A one-channel ('height', 32-bit float) scanline EXR, ZIP compressed,
    row 0 the first row of `height`."""
    h = np.ascontiguousarray(height, dtype="<f4")
    rows, cols = h.shape

    def attr(name, typ, data):
        return name.encode() + b"\0" + typ.encode() + b"\0" + struct.pack("<i", len(data)) + data

    chlist = b"height\0" + struct.pack("<iB3xii", 2, 0, 1, 1) + b"\0"
    box = struct.pack("<iiii", 0, 0, cols - 1, rows - 1)
    head = (struct.pack("<ii", 20000630, 2)
            + attr("channels", "chlist", chlist)
            + attr("compression", "compression", b"\x03")
            + attr("dataWindow", "box2i", box)
            + attr("displayWindow", "box2i", box)
            + attr("lineOrder", "lineOrder", b"\x00")
            + attr("pixelAspectRatio", "float", struct.pack("<f", 1.0))
            + attr("screenWindowCenter", "v2f", struct.pack("<ff", 0, 0))
            + attr("screenWindowWidth", "float", struct.pack("<f", 1.0))
            + b"\0")
    blocks = []
    for y in range(0, rows, 16):
        raw = np.frombuffer(h[y:y + 16].tobytes(), np.uint8)
        t = np.concatenate([raw[0::2], raw[1::2]]).astype(np.int16)
        d = np.empty_like(t)
        d[0] = t[0]
        d[1:] = (t[1:] - t[:-1] + 128) & 255
        blocks.append((y, zlib.compress(d.astype(np.uint8).tobytes(), 6)))
    offset = len(head) + 8 * len(blocks)
    table, body = [], []
    for y, data in blocks:
        table.append(struct.pack("<Q", offset))
        chunk = struct.pack("<ii", y, len(data)) + data
        body.append(chunk)
        offset += len(chunk)
    with open(path, "wb") as f:
        f.write(head + b"".join(table) + b"".join(body))


def write_png(path, img):
    """8-bit PNG: img is (h, w) grey or (h, w, 3) RGB, uint8."""
    img = np.ascontiguousarray(img, dtype=np.uint8)
    h, w = img.shape[:2]
    kind = 0 if img.ndim == 2 else 2
    rows = img.reshape(h, -1)
    raw = np.concatenate([np.zeros((h, 1), np.uint8), rows], axis=1).tobytes()

    def chunk(t, data):
        return struct.pack(">I", len(data)) + t + data + struct.pack(">I", zlib.crc32(t + data) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, kind, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))


def to8(a, lo=None, hi=None):
    lo = float(np.min(a)) if lo is None else lo
    hi = float(np.max(a)) if hi is None else hi
    return np.clip((a - lo) / max(hi - lo, 1e-9) * 255 + 0.5, 0, 255).astype(np.uint8)


def slope_deg(h, cell):
    gz, gx = np.gradient(h, cell)
    return np.degrees(np.arctan(np.hypot(gx, gz))).astype(np.float32)


def hillshade(h, cell, az=315.0, alt=40.0, zf=1.0):
    """Lambert shade from a sun at azimuth az (degrees clockwise from north)
    and altitude alt. Rows run south to north (row 0 south)."""
    gz, gx = np.gradient(h * zf, cell)
    nx, ny, nz = -gx, np.ones_like(gx), -gz
    k = 1 / np.sqrt(nx * nx + ny * ny + nz * nz)
    a, e = math.radians(az), math.radians(alt)
    lx, ly, lz = math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)
    return np.clip((nx * lx + ny * ly + nz * lz) * k, 0, 1).astype(np.float32)
