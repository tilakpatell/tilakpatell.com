"""A quick look at a height map: lit from a low sun, with cast shadows.

For the builder's own rounds between renders, never for judging: the frames
that are judged come from Karma through the PC's queue. Lambert light from
the sun plus a sky term, shadows cast along the sun's direction.

    img = shade(height, cell, albedo=None, sun_az=135, sun_el=12)  # uint8 RGB

sun_az in degrees from north toward east, as a compass; sun_el above the
horizon. Row 0 is north.
"""
import math

import numpy as np


def _shadow_x(h, cell, tan_el):
    """Lit = 1 where no sample toward -x (the sun is at -x) stands above the ray."""
    n = h.shape[1]
    x = np.arange(n) * cell * tan_el
    run = np.maximum.accumulate(h + x[None, :], axis=1)  # highest ray start so far
    # a sample is shadowed if something before it reaches over it
    prev = np.concatenate([np.full((h.shape[0], 1), -np.inf), run[:, :-1]], axis=1)
    return (prev <= h + x[None, :] + 1e-6).astype(np.float32)


def shade(h, cell, albedo=None, sun_az=135.0, sun_el=12.0, sky=0.18):
    h = h.astype(np.float64)
    gz, gx = np.gradient(h, cell)  # rows go south: d/drow = -d/dnorth
    nx, nz_north, ny = -gx, gz, np.ones_like(h)
    norm = np.sqrt(nx * nx + nz_north * nz_north + ny * ny)
    az, el = math.radians(sun_az), math.radians(sun_el)
    sx, sn, sy = math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)
    lam = np.clip((nx * sx + nz_north * sn + ny * sy) / norm, 0.0, None)
    # shadows: turn the map so the sun comes from the west (-x), march, turn back
    k = int(round(((sun_az - 270.0) % 360.0) / 90.0)) % 4
    hr = np.rot90(h, k)
    lit = np.rot90(_shadow_x(hr, cell, math.tan(el)), -k)
    up = ny / norm
    light = lam * lit + sky * (0.5 + 0.5 * up)
    if albedo is None:
        albedo = np.full(h.shape + (3,), (0.55, 0.43, 0.32))
    rgb = albedo * light[..., None] * 1.6
    rgb = np.clip(rgb, 0.0, 1.0) ** (1 / 2.2)
    return (rgb * 255 + 0.5).astype(np.uint8)


def scale_bar(img, cell, metres, at=(20, 20)):
    """A white bar `metres` long with a black edge, top-left."""
    n = max(1, int(round(metres / cell)))
    y, x = at
    img[y - 2:y + 8, x - 2:x + n + 2] = 0
    img[y:y + 6, x:x + n] = 255
    return img
