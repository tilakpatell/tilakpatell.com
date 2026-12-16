"""Pure numpy helpers for the Houdini nebula bakes: the pillar layout a
seed gives, the slice atlas the browser reads, and a preview march with
the same emission and absorption the site's march uses. No Houdini import
here, so the pieces run (and are checked) with plain Python.

The atlas is the contract with `src/lib/three/sliceAtlas.js`: slice z of
an N-cube is the tile at column z % cols, row z // cols; inside a tile,
image row y is voxel row y and image column x is voxel x. Red is the
ionised gas, green the dust, blue how ionised the gas is (0 at a front,
1 in the open cavity), alpha is always 255 (a browser may premultiply a
pixel whose alpha is less, which would change its colour). Gas and dust
are stored as sqrt(value / max) so thin gas keeps its steps in 8 bits.
"""
import math
import struct
import zlib

import numpy as np


# ---------------------------------------------------------------- seeds
def rng(seed):
    return np.random.default_rng(np.uint64(seed) * np.uint64(0x9E3779B97F4A7C15) % np.uint64(2**63))


def pillar_layout(seed):
    """A seeded family member: 2 to 4 pillars rising from the cloud's
    floor towards the star, each leaning and bending, with a head and a
    few evaporating globules at its tip (M16's pillars, NGC 6611 above).
    Units are the cloud's own box, -1..1 on each axis; the star is up."""
    r = rng(seed)
    count = int(r.integers(2, 5))
    xs = np.sort(r.uniform(-0.62, 0.62, count))
    # keep pillars apart so each reads as its own column
    for i in range(1, count):
        xs[i] = max(xs[i], xs[i - 1] + 0.34)
    xs -= (xs[0] + xs[-1]) / 2
    pillars = []
    for i, x in enumerate(xs):
        height = r.uniform(0.75, 1.55) * (1.0 if i != count // 2 else 1.12)
        lean = r.uniform(-0.22, 0.22)
        base = (float(x), -0.95, float(r.uniform(-0.18, 0.18)))
        top = (float(x + lean), float(-0.95 + height), float(base[2] + r.uniform(-0.25, 0.25)))
        bend = (float(r.uniform(-0.12, 0.12)), 0.0, float(r.uniform(-0.1, 0.1)))
        radius = float(r.uniform(0.06, 0.09) * (1.2 if height > 1.3 else 1.0))
        eggs = []
        for _ in range(int(r.integers(2, 6))):
            off = r.normal(0, 1, 3)
            off = off / max(np.linalg.norm(off), 1e-6) * radius * r.uniform(0.9, 1.5)
            eggs.append((float(top[0] + off[0]), float(top[1] + abs(off[1]) * 0.6), float(top[2] + off[2]), float(radius * r.uniform(0.12, 0.24))))
        pillars.append({"base": base, "top": top, "bend": bend, "radius": radius, "eggs": eggs})
    # the ionising cluster: above, a little behind the pillars as seen from +z
    star = np.array([r.uniform(-0.25, 0.25), 1.0, r.uniform(-0.55, -0.2)])
    star = star / np.linalg.norm(star)
    return {"family": "pillars", "seed": int(seed), "pillars": pillars, "star": [float(v) for v in star]}


# ---------------------------------------------------------------- atlas
def atlas_grid(n):
    """Columns and rows of the atlas for an n-cube: columns a power of two
    at least sqrt(n), so a 128 cube is 16 x 8 tiles (2048 x 1024)."""
    cols = 1 << math.ceil(math.log2(math.sqrt(n)))
    return cols, math.ceil(n / cols)


def encode(field, top):
    """sqrt(value / top), 0..255; top <= 0 gives zeros."""
    if top <= 0:
        return np.zeros(field.shape, np.uint8)
    return np.clip(np.rint(np.sqrt(np.clip(field / top, 0, 1)) * 255), 0, 255).astype(np.uint8)


def decode(byte, top):
    return (byte.astype(np.float32) / 255) ** 2 * top


def pack_atlas(gas, dust, ion):
    """Three (z, y, x) cubes of the same size -> (h, w, 4) uint8 atlas and
    the scales to undo the encoding."""
    n = gas.shape[0]
    assert gas.shape == dust.shape == ion.shape == (n, n, n)
    cols, rows = atlas_grid(n)
    gas_top, dust_top = float(gas.max()), float(dust.max())
    channels = np.stack([encode(gas, gas_top), encode(dust, dust_top),
                         np.clip(np.rint(ion * 255), 0, 255).astype(np.uint8),
                         np.full(gas.shape, 255, np.uint8)], axis=-1)
    atlas = np.zeros((rows * n, cols * n, 4), np.uint8)
    for z in range(n):
        c, r = z % cols, z // cols
        atlas[r * n:(r + 1) * n, c * n:(c + 1) * n] = channels[z]
    return atlas, {"gasMax": gas_top, "dustMax": dust_top, "cols": cols, "rows": rows, "size": n}


def unpack_atlas(atlas, n):
    cols, _ = atlas_grid(n)
    cube = np.zeros((n, n, n, 4), np.uint8)
    for z in range(n):
        c, r = z % cols, z // cols
        cube[z] = atlas[r * n:(r + 1) * n, c * n:(c + 1) * n]
    return cube


def halve(cube):
    """Box-filter a (z, y, x) cube to half its size on every axis."""
    n = cube.shape[0] // 2
    return cube[:2 * n, :2 * n, :2 * n].reshape(n, 2, n, 2, n, 2).mean(axis=(1, 3, 5))


# ---------------------------------------------------------------- files
def write_png(path, rgba):
    """8-bit RGBA PNG, no dependencies."""
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 9)))
        f.write(chunk(b"IEND", b""))


# ---------------------------------------------------------------- preview
NATURAL = {  # emission colour, linear: H-alpha deep red, [O III] teal
    "front": np.array([1.0, 0.16, 0.22]),
    "open": np.array([0.18, 0.75, 0.70]),
}
HUBBLE = {  # the SHO palette Hubble's 1995 and 2014 M16 plates use
    "front": np.array([1.0, 0.55, 0.12]),
    "open": np.array([0.10, 0.45, 1.0]),
}


def march(gas, dust, ion, palette=NATURAL, dust_k=16.0, gas_k=5.0, back=0.5, exposure=1.5):
    """Front-to-back emission and absorption along -z (the eye at +z),
    the model the site's march integrates: each step adds its glow times
    the light still coming through, then dims what is behind by the dust.
    Behind the cloud, the far wall of the H II region glows at `back`
    (M16's pillars are seen against it). Returns an sRGB (y, x, 3) image,
    y up."""
    n = gas.shape[0]
    dz = 2.0 / n
    colour = np.zeros((n, n, 3), np.float64)
    through = np.ones((n, n), np.float64)
    for z in range(n - 1, -1, -1):  # z = n-1 is nearest the eye
        g, d, i = gas[z], dust[z], ion[z]
        glow = (palette["front"][None, None] * (1 - i)[..., None] + palette["open"][None, None] * i[..., None]) * g[..., None]
        colour += through[..., None] * glow * gas_k * dz
        through *= np.exp(-d * dust_k * dz)
    # the far wall: brighter toward the star (up), its ionised gas in slow folds
    yy, xx = np.mgrid[0:n, 0:n] / n
    folds = 0.5 + 0.25 * np.sin(xx * 7.1 + 2.0 * np.sin(yy * 5.3)) * np.sin(yy * 4.2 + 1.3 * np.cos(xx * 6.1))
    lift = (0.45 + 0.75 * yy) * folds
    wall = palette["open"][None, None] * (0.35 + 0.65 * yy)[..., None] + palette["front"][None, None] * (0.65 - 0.5 * yy)[..., None]
    colour += through[..., None] * wall * (back * lift)[..., None]
    mapped = 1 - np.exp(-colour * exposure)
    srgb = np.where(mapped <= 0.0031308, mapped * 12.92, 1.055 * np.power(np.clip(mapped, 0, None), 1 / 2.4) - 0.055)
    return np.clip(srgb[::-1] * 255, 0, 255).astype(np.uint8)  # image row 0 is the top
