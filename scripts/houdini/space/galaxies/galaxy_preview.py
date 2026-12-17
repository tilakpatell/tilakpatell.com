"""An offline look at a baked member: the same march the game's shader makes, in numpy.

For working notes only (the owner's rule: a picture is a frame from the
game). It renders a member's layers at an inclination, orthographic, with the
same heights, colours, extinction and bulge as
src/components/universe/sky/bakedGalaxyShader.js, so a bake can be looked at
before the card is free, and the tests can hold the march to the maps (a face-on
ray through a layer gives back the layer's own value).

render(layers, m, inclination_deg, size=512, steps=160) -> float (size, size, 3) linear light
to_srgb8(img, exposure) -> uint8 (size, size, 3)
"""

from __future__ import annotations

import math

import numpy as np

from galaxy_maps import EXTENT, sersic_b

# linear colours of the populations' integrated light (old K giants; young B and A stars; A to F stars; the
# Balmer lines with [N II] and [O III] in a broadband picture), the same numbers as the shader's
COLOURS = {
    "old": (1.0, 0.78, 0.55),
    "thick": (1.0, 0.74, 0.5),
    "young": (0.6, 0.74, 1.0),
    "mid": (0.96, 0.93, 0.87),
    "hii": (1.0, 0.32, 0.52),
}
# dust's extinction in R, G, B over V's (a Milky Way law, R_V = 3.1)
REDDEN = (0.78, 1.0, 1.3)
SPHEROID = (1.0, 0.76, 0.52)


def _sech2(z, h):
    c = np.cosh(np.clip(z / h, -40, 40))
    return 1.0 / (2.0 * h * c * c)


def _bilinear(img, x, y, extent=EXTENT):
    n = img.shape[0]
    gx = (x + extent) / (2 * extent) * n - 0.5
    gy = (y + extent) / (2 * extent) * n - 0.5
    i0 = np.clip(np.floor(gx).astype(int), 0, n - 2)
    j0 = np.clip(np.floor(gy).astype(int), 0, n - 2)
    fx = np.clip(gx - i0, 0, 1)
    fy = np.clip(gy - j0, 0, 1)
    v = (img[j0, i0] * (1 - fx) * (1 - fy) + img[j0, i0 + 1] * fx * (1 - fy)
         + img[j0 + 1, i0] * (1 - fx) * fy + img[j0 + 1, i0 + 1] * fx * fy)
    inside = (np.abs(x) < extent) & (np.abs(y) < extent)
    return np.where(inside, v, 0.0)


def spheroid(m, e, d):
    """The bulge's (or an elliptical's) column of light along rays from e in d, and where each passes nearest."""
    b = m["bulge"]
    axes = m.get("axes", [1.0, 1.0, b["q"]])
    s = np.array([1 / axes[0], 1 / axes[1], 1 / axes[2]])
    es = e * s
    ds = d * s
    dl = np.linalg.norm(ds, axis=-1)
    t = -np.sum(es * ds, axis=-1) / (dl * dl)
    near = np.linalg.norm(es + ds * t[..., None], axis=-1)
    n = b["n"]
    col = b["ie"] * np.exp(-sersic_b(n) * ((np.maximum(near, 1e-4) / b["re"]) ** (1 / n) - 1)) / dl
    return col, t


def render(layers, m, inclination, size=512, steps=160, slab=0.13):
    i = math.radians(inclination)
    right = np.array([1.0, 0.0, 0.0])
    up = np.array([0.0, math.cos(i), math.sin(i)])
    fwd = np.array([0.0, math.sin(i), -math.cos(i)])
    c = (np.arange(size) + 0.5) / size * 2 * EXTENT - EXTENT
    X, Y = np.meshgrid(c, -c)
    e = X[..., None] * right + Y[..., None] * up - 3.0 * fwd
    d = np.broadcast_to(fwd, e.shape)
    out = np.zeros((size, size, 3))
    # the span of each ray inside the slab |z| < slab
    if abs(fwd[2]) > 1e-6:
        ta = (slab - e[..., 2]) / fwd[2]
        tb = (-slab - e[..., 2]) / fwd[2]
        t0, t1 = np.minimum(ta, tb), np.maximum(ta, tb)
    else:
        inside = np.abs(e[..., 2]) < slab
        t0 = np.where(inside, 3.0 - 1.6, 0.0)
        t1 = np.where(inside, 3.0 + 1.6, 0.0)
    t0 = np.maximum(t0, 3.0 - 1.6)
    t1 = np.minimum(t1, 3.0 + 1.6)
    h = m["heights"]
    glow = np.zeros((size, size, 3))
    trans = np.ones((size, size, 3))
    bulge_t = np.ones((size, size, 3))
    col, tc = (spheroid(m, e, d) if "bulge" in m and "ie" in m["bulge"] else (np.zeros((size, size)), np.zeros((size, size))))
    passed = np.zeros((size, size), bool)
    span = np.maximum(t1 - t0, 0.0)
    dt = span / steps
    for k in range(steps):
        t = t0 + (k + 0.5) * dt
        p = e + d * t[..., None]
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        emit = np.zeros((size, size, 3))
        for name, hkey in (("old", "old"), ("thick", "thick"), ("young", "young"), ("mid", "young"), ("hii", "young")):
            if name in layers:
                emit += (_bilinear(layers[name], x, y) * _sech2(z, h[hkey]))[..., None] * np.array(COLOURS[name])
        tau = (_bilinear(layers["dust"], x, y) * _sech2(z, h["dust"]) * dt)[..., None] * np.array(REDDEN) if "dust" in layers else np.zeros_like(emit)
        through = np.exp(-tau)
        # the light made inside a step, dimmed by the step's own dust on its way out
        frac = np.where(tau > 1e-6, (1 - through) / np.maximum(tau, 1e-9), 1.0)
        glow += trans * emit * dt[..., None] * frac
        trans *= through
        now = (t >= tc) & ~passed
        bulge_t[now] = trans[now]
        passed |= now
    bulge_t[~passed] = trans[~passed]
    bulge_t = np.where((tc < t0)[..., None], 1.0, bulge_t)
    out = glow + col[..., None] * np.array(SPHEROID) * bulge_t
    return out


def to_srgb8(img, exposure=1.0):
    v = 1 - np.exp(-np.maximum(img, 0) * exposure)
    v = np.where(v <= 0.0031308, 12.92 * v, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    return np.clip(np.rint(v * 255), 0, 255).astype(np.uint8)
