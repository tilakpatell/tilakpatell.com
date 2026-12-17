"""The galaxies' maps: a simulation's gas, clusters and patterns laid down as face-on layers.

Every layer is a surface density over the disc, [-EXTENT, EXTENT]^2 in the
disc's radii, rows by y and columns by x (row 0 at y = -EXTENT). The game
spreads each through its own height (galaxy_family.HEIGHTS) as it marches
the disc, so a layer is right from any side.

  old      the old thin disc: smooth, an exponential with the density wave's
           own gentle arms (the stars' response, a fifth or so) and a bar's stars
  young    clusters under 100 Myr old, blue, each where the simulation left it,
           spread as its association has drifted apart
  hii      ionised gas: each young cluster's ionising light spread over its
           Stromgren radius and lit where the simulated gas is
  dust     the gas column times its metals, as face-on optical depth in V,
           cleared round young clusters
  mid      clusters 100 Myr to 1 Gyr old, whiter and spread further
  thick    the thick disc and a bar's boxy body, drawn three times higher
  globular the halo's globular clusters, a projected (spherical) system of points

Detail is the simulation's: each gas particle is laid down with a kernel as
wide as its own neighbourhood (an SPH render), so the dense shocked lanes are
sharp to the pixel and the empty disc between them is smooth. No noise.

Pure numpy; Pillow only to write.
"""

from __future__ import annotations

import math

import numpy as np

EXTENT = 1.1
GAMMA = 2.6  # a map's value is (x / scale) ** (1 / GAMMA), so 8 bits hold 1e6 to 1 and the faint disc keeps its steps fine
LAYERS_A = ("old", "young", "hii")
LAYERS_B = ("dust", "mid", "thick")
SIM_MYR = 1.0 / 66.7


def coords(n, extent=EXTENT):
    c = (np.arange(n) + 0.5) / n * 2 * extent - extent
    x, y = np.meshgrid(c, c)
    return x, y


def blur(img, sigma):
    """A Gaussian blur of sigma pixels: narrow ones by a sampled kernel, wide ones by FFT (periodic, so a map keeps
    a black border). An FFT Gaussian narrower than about 2.5 pixels is cut off at the Nyquist frequency and rings
    along the axes: a dense point grew a cross."""
    if sigma <= 0.05:
        return img
    if sigma < 2.5:
        reach = int(math.ceil(4 * sigma))
        k = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
        k /= k.sum()
        out = np.zeros_like(img)
        for d, w in zip(range(-reach, reach + 1), k):
            out += w * np.roll(img, d, axis=1)
        img = out
        out = np.zeros_like(img)
        for d, w in zip(range(-reach, reach + 1), k):
            out += w * np.roll(img, d, axis=0)
        return out
    ny, nx = img.shape
    fy = np.fft.fftfreq(ny)[:, None]
    fx = np.fft.rfftfreq(nx)[None, :]
    kernel = np.exp(-2 * math.pi ** 2 * sigma ** 2 * (fx * fx + fy * fy))
    return np.fft.irfft2(np.fft.rfft2(img) * kernel, s=img.shape)


def deposit(x, y, w, n, extent=EXTENT):
    """Cloud in cell onto an n x n map."""
    cell = 2 * extent / n
    gx = (x + extent) / cell - 0.5
    gy = (y + extent) / cell - 0.5
    i0 = np.floor(gx).astype(np.int64)
    j0 = np.floor(gy).astype(np.int64)
    fx = gx - i0
    fy = gy - j0
    out = np.zeros(n * n)
    for di, wx in ((0, 1 - fx), (1, fx)):
        for dj, wy in ((0, 1 - fy), (1, fy)):
            i = i0 + di
            j = j0 + dj
            ok = (i >= 0) & (i < n) & (j >= 0) & (j < n)
            out += np.bincount(j[ok] * n + i[ok], weights=(w * wx * wy)[ok], minlength=n * n)
    return out.reshape(n, n)


def splat(x, y, w, sigma, n, extent=EXTENT, levels=None):
    """Each point as a Gaussian of its own sigma (pixels), grouped into sqrt(2) steps of width."""
    if levels is None:
        levels = 0.6 * np.sqrt(2.0) ** np.arange(13)  # 0.6 ... 38 px
    pick = np.clip(np.rint(np.log(np.maximum(sigma, 1e-6) / levels[0]) / math.log(math.sqrt(2.0))), 0, len(levels) - 1)
    out = np.zeros((n, n))
    for k, s in enumerate(levels):
        take = pick == k
        if take.any():
            # (cloud in cell already spreads a point by about half a pixel)
            out += blur(deposit(x[take], y[take], w[take], n, extent), math.sqrt(max(s * s - 0.25, 0.0)))
    # (the FFT leaves rounding of either sign where nothing lies: a density is never below zero)
    return np.maximum(out, 0.0)


def neighbourhood(x, y, n, extent=EXTENT, coarse=8, eta=1.1):
    """Each particle's kernel width in map pixels: eta over the root of how many particles share a pixel near it."""
    m = max(8, n // coarse)
    counts = blur(deposit(x, y, np.ones(x.size), m, extent), 1.0)
    cell = 2 * extent / m
    gx = np.clip(((x + extent) / cell - 0.5).astype(int), 0, m - 1)
    gy = np.clip(((y + extent) / cell - 0.5).astype(int), 0, m - 1)
    per_px = np.maximum(counts[gy, gx], 1e-3) / (n / m) ** 2
    return np.clip(eta / np.sqrt(per_px), 0.6, 38.0)


def cluster_light(age, mass):
    """A cluster's light (V-ish) and how much of it is blue, by its age (simulation units)."""
    myr = np.maximum(age / SIM_MYR, 0.0)
    light = mass * np.minimum(1.0, (np.maximum(myr, 3.0) / 3.0) ** -0.8)
    blue = np.exp(-myr / 80.0)
    ionising = mass * np.where(myr < 20.0, np.exp(-myr / 5.0), 0.0)
    return light, blue, ionising


def streaks(cl, take, light, n, extent, rng, most=12):
    """A cluster as the stars it sheds: points strewn along its orbit, as an association is sheared out by the
    disc's differential rotation, further with age (and a little across it). A heavy cluster sheds more points.

    Returns x, y, light, sigma (pixels) for splat. Spread isotropically by age, an old heavy cluster was a round
    blob; sheared, it is an arc along its arm, as in M51 and M74."""
    x, y, vx, vy = (cl[k][take] for k in ("x", "y", "vx", "vy"))
    age = cl["age"][take]
    mass = cl["mass"][take]
    k = np.clip(np.rint(np.sqrt(mass / max(float(mass.min()), 1e-30)) * 1.5), 1, most).astype(np.int64)
    rep = np.repeat(np.arange(x.size), k)
    sp = np.maximum(np.hypot(vx, vy), 1e-6)
    ux, uy = vx / sp, vy / sp
    # along the orbit 0.02 of the radius a unit of time (an association's ~3 km/s spread, sheared), across a third of it
    along = 0.0015 + 0.02 * age
    across = 0.0008 + 0.006 * age
    a = rng.normal(0, 1, rep.size) * along[rep]
    c = rng.normal(0, 1, rep.size) * across[rep]
    px = x[rep] + a * ux[rep] - c * uy[rep]
    py = y[rep] + a * uy[rep] + c * ux[rep]
    w = light[rep] / k[rep]
    sigma = np.full(rep.size, max(0.7 * n / 4096.0, 0.6))
    return px, py, w, sigma


def sersic_b(n):
    return 2 * n - 1 / 3 + 0.009876 / n


def sersic_unit_light(n, re):
    """The total light of a projected Sersic profile with I_e = 1."""
    b = sersic_b(n)
    return 2 * math.pi * n * re * re * math.exp(b) * b ** (-2 * n) * math.gamma(2 * n)


def old_disc(m, n, sim_time, patterns, extent=EXTENT):
    """The old thin disc and the thick layer (a bar's body), analytic: they are smooth, as old stars are."""
    x, y = coords(n, extent)
    r = np.hypot(x, y)
    phi = np.arctan2(y, x)
    rd = m["disc_scale"]
    edge = np.clip((1.02 - r) / 0.12, 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    arms = np.ones_like(r)
    for p in patterns:
        if p.kind == "spiral":
            # the stars' own response to the wave: the potential's trough is their crest
            amp = -p.amplitude(r) / max(p.eps, 1e-9)
            arms += m.get("arm_contrast", 0.0) * amp * np.cos(p.angle(r, phi, sim_time))
    old = np.exp(-r / rd) * arms * edge
    thick = 0.12 * np.exp(-r / (rd * 1.25)) * edge
    for p in patterns:
        if p.kind == "bar" and "bar_axes" in m:
            a, b = m["bar_axes"]
            ang = p.omega * sim_time + p.phase
            xb = x * math.cos(ang) + y * math.sin(ang)
            yb = -x * math.sin(ang) + y * math.cos(ang)
            f = np.clip(1 - (xb / a) ** 2 - (yb / b) ** 2, 0, None) ** 2  # a Ferrers n = 2 bar, seen face on
            share = 0.22 * float(np.sum(old))  # its light, a share of the disc's
            body = f / max(float(np.sum(f)), 1e-12) * share
            old = old + 0.35 * body
            thick = thick + 0.65 * body
    return old, thick


def layers(m, result, n, patterns, extent=EXTENT):
    """Every face-on layer of a simulated member, float64, n x n, before encoding."""
    old, thick = old_disc(m, n, result.time, patterns, extent)
    px_area = (2 * extent / n) ** 2
    disc_light = float(np.sum(old))
    g = result.gas
    gx, gy = g["x"], g["y"]
    gas = splat(gx, gy, np.full(gx.size, result.gas_mass_each), neighbourhood(gx, gy, n, extent), n, extent) / px_area
    cl = result.clusters
    young = mid = hii = np.zeros((n, n))
    if cl["x"].size:
        light, blue, ion = cluster_light(cl["age"], cl["mass"])
        myr = cl["age"] / SIM_MYR
        rng = np.random.default_rng(int(m.get("seed", 0)) + 101)
        y_take = myr < 150
        young = splat(*streaks(cl, y_take, (light * blue)[y_take], n, extent, rng), n, extent)
        m_take = (myr > 20) & (myr < 1000)
        mid = splat(*streaks(cl, m_take, (light * (1 - blue))[m_take], n, extent, rng), n, extent)
        i_take = ion > 0
        if i_take.any():
            # a Stromgren radius grows as the cube root of the ionising light: 3 px (at 4096) for the median source
            med = float(np.median(ion[i_take]))
            rs = np.clip(3.0 * (ion[i_take] / med) ** (1 / 3), 1.2, 18.0) * (n / 4096.0)
            sources = splat(cl["x"][i_take], cl["y"][i_take], ion[i_take], np.maximum(rs, 0.6), n, extent)
            lit = (gas / max(float(np.mean(gas[gas > 0])), 1e-30)) ** 0.7
            hii = sources * lit
    x, y = coords(n, extent)
    r = np.hypot(x, y)
    metals = np.exp(-r / 0.7)
    clear = np.clip(hii / max(float(np.percentile(hii, 99.5)), 1e-30), 0, 1) if hii.any() else 0.0
    dust = gas * metals * (1 - 0.75 * clear)
    out = {"old": old, "thick": thick, "young": young, "mid": mid, "hii": hii, "dust": dust, "gas": gas}
    # the populations' shares of the disc's light, as real discs of the type have them
    shares = {"spiral": (0.28, 0.2, 0.05), "barred": (0.24, 0.2, 0.045), "lenticular": (0.02, 0.08, 0.004)}[m["kind"]]
    for name, share in zip(("young", "mid", "hii"), shares):
        total = float(np.sum(out[name]))
        out[name] = out[name] * (share * disc_light / total) if total > 0 else out[name]
    # dust as V-band optical depth face on: the densest lanes (the 99.5th percentile) at tau_dust
    top = float(np.percentile(dust[dust > 0], 99.5)) if dust.any() else 1.0
    out["dust"] = dust * (m.get("tau", 3.0) / top)
    return out


def globulars(count, n, rng, extent=EXTENT, core=0.08, slope=1.25):
    """A spherical system of globular clusters seen from anywhere: a projected King-like cloud of points.

    Returns an n x n map and the points' radii; each cluster a lognormal light (the luminosity function's 0.4 dex)."""
    u = rng.random(count)
    rmax = extent * 0.98
    # Sigma ~ (1 + (R / core)^2)^-slope: invert its cumulative within rmax
    a = 1 - slope
    top = (1 + (rmax / core) ** 2) ** a - 1
    radius = core * np.sqrt((1 + u * top) ** (1 / a) - 1)
    radius = np.minimum(radius, rmax)
    ang = rng.uniform(0, 2 * math.pi, count)
    light = 10 ** rng.normal(0, 0.4, count)
    img = splat(radius * np.cos(ang), radius * np.sin(ang), light, np.full(count, 0.75 * n / 4096.0 + 0.3), n, extent)
    return img, radius


def encode(img, scale=None):
    """float -> uint8 by the map's power curve; returns (bytes, scale)."""
    img = np.maximum(img, 0.0)
    if scale is None:
        scale = float(img.max()) or 1.0
    v = np.clip(img / scale, 0, 1) ** (1 / GAMMA)
    return np.rint(v * 255).astype(np.uint8), scale


def decode(v, scale):
    return (v.astype(np.float64) / 255.0) ** GAMMA * scale


def downsample(img, k=2):
    n = img.shape[0] // k
    return img[: n * k, : n * k].reshape(n, k, n, k).mean(axis=(1, 3))
