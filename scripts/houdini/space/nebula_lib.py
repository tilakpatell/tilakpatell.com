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
    return np.random.default_rng((int(seed) * 0x9E3779B97F4A7C15) % 2**63)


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
        base = (float(x), -0.75, float(r.uniform(-0.18, 0.18)))
        top = (float(x + lean), float(-0.75 + height * 0.92), float(base[2] + r.uniform(-0.25, 0.25)))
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
    pillars += fingers(r, pillars, star)
    return {"family": "pillars", "seed": int(seed), "pillars": pillars, "star": [float(v) for v in star]}


def fingers(r, pillars, star, most=4):
    """The small fingers on a head, pointing at the star, each with a
    globule at its tip (M16's EGGs): drawn as short, thin pillars."""
    out = []
    for p in list(pillars):
        top, radius = np.array(p["top"]), p["radius"]
        for _ in range(int(r.integers(1, most + 1))):
            side = r.normal(0, 1, 3)
            side -= star * np.dot(side, star)
            side /= max(np.linalg.norm(side), 1e-6)
            base = top + side * radius * r.uniform(0.6, 1.1) - star * radius * 0.3
            length = radius * r.uniform(0.9, 2.2)
            tip = base + (star * 0.8 + side * 0.35 + r.normal(0, 0.12, 3)) / 1.2 * length
            thin = radius * r.uniform(0.18, 0.3)
            out.append({"base": [float(v) for v in base], "top": [float(v) for v in tip],
                        "bend": [float(v) for v in r.normal(0, 0.15, 3) * length * 0.2], "radius": float(thin),
                        "eggs": [(float(tip[0]), float(tip[1]), float(tip[2]), float(thin * r.uniform(0.9, 1.4)))]})
    return out


def walls_layout(seed):
    """The back wall of a cavity a cluster's light and winds blew in a
    molecular cloud, seen from inside the cavity, lit from its centre: the
    face is the lit one, and its top is a ragged crest with towers standing
    out of it (Carina: the Cosmic Cliffs of NGC 3324, Mystic Mountain).
    The cloud is what lies outside the cavity's sphere, below the crest."""
    r = rng(seed + 7919)
    centre = np.array([r.uniform(-0.3, 0.3), r.uniform(0.25, 0.45), r.uniform(0.95, 1.2)])
    reach = float(centre[2] + r.uniform(0.15, 0.35))  # the back wall at z about -0.2 to -0.35
    crest = float(r.uniform(0.0, 0.3))
    towers = []
    for x in np.sort(r.uniform(-0.65, 0.65, int(r.integers(1, 4)))):
        z = r.uniform(-0.35, -0.1)
        height = r.uniform(0.2, 0.5)
        radius = float(r.uniform(0.04, 0.07))
        base = (float(x), float(crest - 0.2), float(z))
        top = (float(x + r.uniform(-0.12, 0.12)), float(crest + height), float(z + r.uniform(0.0, 0.12)))
        towers.append({"base": base, "top": top, "bend": (float(r.uniform(-0.08, 0.08)), 0.0, 0.0), "radius": radius, "eggs": []})
    # the cluster stands above the frame, over the cavity: its light rakes down the face
    star = np.array([r.uniform(-0.3, 0.3), 1.0, r.uniform(0.35, 0.6)])
    star = star / np.linalg.norm(star)
    towers += fingers(r, towers, star, most=2)
    return {"family": "walls", "seed": int(seed), "pillars": towers, "star": [float(v) for v in star],
            "cavity": {"centre": [float(v) for v in centre], "radius": reach, "crest": crest,
                       "relief": float(r.uniform(0.14, 0.22)), "crests": float(r.uniform(1.8, 2.6))}}


def massif_layout(seed):
    """The pillars as a solve wants them (`--solve pyro`): a cloud to be
    eaten, not a form to be drawn. Two to four broad columns on one massif,
    the tallest to one side (M16's column 1), each a few overlapping lobes so
    it has shoulders and ledges, a dense head, and arms that reach toward the
    light. The light cuts the rest."""
    r = rng(seed + 104729)
    # (the knots above the tips from a stream of their own: the columns stay where a seed put them)
    loose = rng(seed + 7919)
    count = int(r.integers(3, 5))
    # (the cluster above and behind the columns, as NGC 6611 is behind M16's: the site's
    # cameras look in from -z, so the faces they see are the shaded ones, rimmed with light)
    star = np.array([r.uniform(-0.3, 0.3), 1.0, r.uniform(0.3, 0.55)])
    star = star / np.linalg.norm(star)
    order = list(np.sort(r.uniform(0.8, 1.45, count))[::-1])
    if r.random() < 0.5:
        order.reverse()
    xs = np.linspace(-0.56, 0.56, count) + r.uniform(-0.07, 0.07, count)
    lobes = []
    for x, height in zip(xs, order):
        z = r.uniform(-0.15, 0.15)
        wide = r.uniform(0.05, 0.075) * (1.2 if height > 1.2 else 1.0)
        # (a column is the shadow its head casts: it runs from the head away from
        # the cluster, so it leans along the light, and the solve's shadow keeps it whole)
        foot = np.array([x * 0.85, -0.8, z - star[2] / star[1] * height * 0.5])
        head = foot + star / star[1] * height + np.array([r.uniform(-0.12, 0.12), 0.0, 0.0])
        bend = np.array([r.uniform(-0.1, 0.1), 0.0, r.uniform(-0.08, 0.08)])
        # the head: not a ball but a ragged cap, broad across the light and
        # flat toward it, its lumps off to the sides and up toward the star
        across = np.cross(star, [0.0, 0.0, 1.0])
        across /= max(np.linalg.norm(across), 1e-6)
        eggs = []
        for _ in range(int(r.integers(2, 5))):
            off = across * r.uniform(-1.3, 1.3) + star * r.uniform(0.1, 0.6) + r.normal(0, 0.25, 3)
            eggs.append(tuple(float(v) for v in head + off * wide) + (float(wide * r.uniform(0.18, 0.32)),))
        # and the tip broken, not a thumb: small knots standing clear above the
        # cap, up the light, which the solve leaves as globules whose tails
        # point back at the head (Hubble's plate: the cap hard, specks over it)
        for _ in range(int(loose.integers(2, 5))):
            off = across * loose.uniform(-1.0, 1.0) + star * loose.uniform(0.9, 1.9) + loose.normal(0, 0.15, 3)
            eggs.append(tuple(float(v) for v in head + off * wide) + (float(wide * loose.uniform(0.12, 0.25)),))
        lobes.append({"base": foot, "top": head, "bend": bend, "radius": wide, "eggs": eggs})
        # shoulders: shorter lobes growing out of the column, rooted inside it
        # as thick as it is, so the light cannot cut one loose
        for _ in range(int(r.integers(0, 3))):
            t = r.uniform(0.25, 0.65)
            at = foot + (head - foot) * t + bend * np.sin(np.pi * t)
            side = np.array([r.choice([-1.0, 1.0]) * r.uniform(0.5, 1.0), 0.0, r.uniform(-0.5, 0.5)])
            reach = wide * r.uniform(1.0, 1.8)
            lobes.append({"base": at - side * wide * 0.4, "top": at + side * reach * 0.45 + star * reach * r.uniform(0.7, 1.2),
                          "bend": side * 0.02, "radius": wide * r.uniform(0.55, 0.75), "eggs": []})
    # the massif they stand on: low, thick, overlapping ridges
    for _ in range(4):
        x = r.uniform(-0.45, 0.45)
        lobes.append({"base": np.array([x, -0.95, r.uniform(-0.25, 0.25)]), "top": np.array([x + r.uniform(-0.2, 0.2), r.uniform(-0.55, -0.25), r.uniform(-0.2, 0.2)]),
                      "bend": np.zeros(3), "radius": r.uniform(0.11, 0.17), "eggs": []})
    plain = [{"base": tuple(map(float, p["base"])), "top": tuple(map(float, p["top"])), "bend": tuple(map(float, p["bend"])), "radius": float(p["radius"]), "eggs": p["eggs"]} for p in lobes]
    plain += fingers(r, [p for p in plain if p["eggs"]], star, most=5)
    # (head: the swell drawn at a column's top, nebula_bake.py's SHAPE; the eggs make the rest)
    # (floor "mound": the massif humps under the columns and falls away to the sides, no crate)
    return {"family": "pillars", "seed": int(seed), "pillars": plain, "star": [float(v) for v in star], "head": 0.2, "floor": "mound"}


LAYOUTS = {"pillars": pillar_layout, "walls": walls_layout}
# what a family's solve starts from, where it isn't the drawn form
SOLVED = {"pillars": massif_layout, "walls": walls_layout}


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
# Linear sRGB colours of the lines, for a picture in natural colour: H-alpha
# (656 nm) and [S II] (672 nm) deep red at the fronts, [O III] (501 nm) with
# H-beta teal in the open, highly ionised gas. The cluster's light is an O
# star's, blue-white. Hubble's SHO palette maps [S II], H-alpha and [O III]
# to red, green and blue (its 1995 and 2014 M16 plates).
NATURAL = {"front": np.array([1.0, 0.13, 0.17]), "open": np.array([0.10, 0.78, 0.62]), "star": np.array([0.78, 0.86, 1.0])}
HUBBLE = {"front": np.array([1.0, 0.55, 0.12]), "open": np.array([0.10, 0.45, 1.0]), "star": np.array([0.85, 0.9, 1.0])}
# Dust dims blue more than red (R_V about 3.1): optical depth per channel,
# relative to green. So light that went deep into a pillar comes out red.
REDDEN = np.array([0.78, 1.0, 1.32])


def aces(x):
    """Narkowicz's fit of the ACES film curve."""
    return np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)


def march(gas, dust, ion, lit=None, palette=NATURAL, star=(0, 1, 0), dust_k=18.0, gas_k=5.0,
          albedo=0.6, g=0.55, back=0.42, exposure=1.25):
    """Front-to-back along -z, the eye at +z, as the site's march integrates:
    each step adds its line glow, and the starlight its dust scatters toward
    the eye (single scattering, Henyey-Greenstein phase, the light reddened
    by the dust it came through: lit ** REDDEN), times the light still
    coming through; then dims what is behind it per channel. Behind the
    cloud, the far wall of the H II region glows at `back`. Returns sRGB
    (y, x, 3) bytes, image row 0 the top."""
    n = gas.shape[0]
    dz = 2.0 / n
    star = np.asarray(star, np.float64) / np.linalg.norm(star)
    cos = -star[2]  # light travels -star; the eye looks back along +z
    phase = (1 - g * g) / (4 * np.pi * (1 + g * g - 2 * g * cos) ** 1.5) * 4 * np.pi
    colour = np.zeros((n, n, 3), np.float64)
    through = np.ones((n, n, 3), np.float64)
    for z in range(n - 1, -1, -1):
        gz, dzv, iz = gas[z], dust[z], ion[z]
        glow = (palette["front"] * (1 - iz)[..., None] + palette["open"] * iz[..., None]) * gz[..., None] * gas_k
        if lit is not None:
            reddened = np.power(np.clip(lit[z], 1e-6, 1)[..., None], REDDEN)
            glow = glow + palette["star"] * reddened * (dzv * dust_k * albedo * phase * 0.16)[..., None]
        colour += through * glow * dz
        through *= np.exp(-(dzv * dust_k * dz)[..., None] * REDDEN)
    yy, xx = np.mgrid[0:n, 0:n] / n
    folds = 0.5 + 0.25 * np.sin(xx * 7.1 + 2.0 * np.sin(yy * 5.3)) * np.sin(yy * 4.2 + 1.3 * np.cos(xx * 6.1))
    wall = palette["open"] * (0.35 + 0.65 * yy)[..., None] + palette["front"] * (0.65 - 0.5 * yy)[..., None]
    colour += through * wall * (back * (0.45 + 0.75 * yy) * folds)[..., None]
    mapped = aces(colour * exposure)
    srgb = np.where(mapped <= 0.0031308, mapped * 12.92, 1.055 * np.power(mapped, 1 / 2.4) - 0.055)
    return np.clip(srgb[::-1] * 255, 0, 255).astype(np.uint8)
