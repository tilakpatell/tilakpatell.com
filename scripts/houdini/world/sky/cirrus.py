"""High thin cloud: a layer of ice at the recipe's height, drawn into each frame's sky pixel by pixel.

The cloud is worked out in the frame, not in the dome, so its fibres are as sharp as the frame is: the dome
(2048 across) is a sixth of what a 4K frame needs. It is thin (optical depth under about 0.35), so one
scattering of each sun's beam is most of it, with the light from the bright ground beneath added once.

Two parts:
  build (terrain venv, numba): python cirrus.py --recipe sky.json --master <master> --settings morning noon sunset
        writes sky/<setting>/cirrus.npz: each sun's light at the layer by its height in that sky, the air's
        transmission from the ground to the layer by elevation, the share of the sky's light that comes from
        above the layer, and the light the ground sends up
  apply (numpy only, Houdini's Python too): Cirrus(path, recipe).apply(rgb, depth, dirs, cam_pos)
        adds the cloud's light to each sky pixel and takes away the sky it hides

A sky pixel's light becomes L_sky (1 - f_above (1 - e^-tau/mu)) + T_below L_cloud, with
  L_cloud = sum over suns E (P(theta) / 4 pi) (single scattering through the layer) + E_up P_back tau/mu,
P a mix of two Henyey-Greenstein lobes for ice and the 22 degree halo, tau a field of fall streaks.
"""
import argparse
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

FIELD_SEED = {"morning": 11, "noon": 12, "sunset": 13}


# ---------- the field of optical depth ----------

def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF)


def _value_noise(x, y, seed):
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    ix, iy = ix.astype(np.int64), iy.astype(np.int64)
    a = _hash(ix, iy, seed)
    b = _hash(ix + 1, iy, seed)
    c = _hash(ix, iy + 1, seed)
    d = _hash(ix + 1, iy + 1, seed)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy


def _fbm(u, v, su, sv, octaves, seed, footprint=None):
    """Octaves of value noise, su metres along and sv across at the first. An octave finer than a pixel's
    footprint on the layer gives way to its mean, so the far cloud does not shimmer."""
    total, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        n = _value_noise(u / su, v / sv, seed + 17 * o)
        if footprint is not None:
            w = np.clip(2.0 - 4.0 * footprint / sv, 0.0, 1.0)
            n = 0.5 + (n - 0.5) * w
        total = total + amp * n
        norm += amp
        amp *= 0.5
        su, sv = su / 2, sv / 2
    return total / norm


class Field:
    """Optical depth of the layer at (east, north), in fall streaks along the upper wind."""

    def __init__(self, c, seed):
        self.c, self.seed = c, seed
        s = c["streak"]
        a = math.radians(s["alongDeg"])
        self.sa, self.ca = math.sin(a), math.cos(a)
        # the threshold for the cover and the scale for the median depth, from a fixed sample
        g = np.linspace(-200000, 200000, 600)
        E, N = np.meshgrid(g, g)
        big, fib = self._parts(E.ravel(), N.ravel(), None)
        self.t = float(np.quantile(big, 1 - c["cover"]))
        dens = self._density(big)
        raw = dens * (0.25 + 0.75 * fib * fib)
        inside = raw[dens > 0.2]
        self.k = c["opticalDepth"]["median"] / float(np.median(inside)) if inside.size else 0.0

    def _parts(self, e, n, fp):
        s = self.c["streak"]
        u = e * self.sa + n * self.ca
        v = e * self.ca - n * self.sa
        # bands wander across, as fall streaks do in shear
        v = v + 0.7 * s["acrossM"] * (_fbm(u, v, s["alongM"] * 0.6, s["acrossM"] * 3, 3, self.seed + 101, fp) - 0.5)
        big = _fbm(u, v, s["alongM"], s["acrossM"], 4, self.seed, fp)
        fib = _fbm(u, v, s["fibreM"] * 12, s["fibreM"], 4, self.seed + 211, fp)
        return big, fib

    def _density(self, big):
        x = np.clip((big - self.t) / 0.1, 0.0, 1.0)
        return x * x * (3 - 2 * x)

    def tau(self, e, n, fp=None):
        big, fib = self._parts(e, n, fp)
        raw = self._density(big) * (0.25 + 0.75 * fib * fib)
        return np.minimum(raw * self.k, self.c["opticalDepth"]["max"])


# ---------- the phase function of ice ----------

def phase(cos_t, ph):
    """Per steradian times 4 pi (1 for an even scatterer)."""
    def hg(g):
        return (1 - g * g) / np.power(1 + g * g - 2 * g * cos_t, 1.5)
    p = (1 - ph["backWeight"]) * hg(ph["forwardG"]) + ph["backWeight"] * hg(ph["backG"])
    th = np.degrees(np.arccos(np.clip(cos_t, -1, 1)))
    w = ph["haloWidthDeg"]
    ring = np.exp(-0.5 * ((th - ph["haloDeg"]) / w) ** 2)
    ring_norm = 2 * math.pi * math.sin(math.radians(ph["haloDeg"])) * math.radians(w) * math.sqrt(2 * math.pi)
    return (1 - ph["haloShare"]) * p + ph["haloShare"] * 4 * math.pi * ring / ring_norm


def _back_mean(ph):
    """The phase averaged over light rising from the ground and sent back down: for the ground's light on the cloud."""
    mu = np.linspace(0.005, 0.995, 200)
    # straight down to a viewer under the layer: the angle between rising light and the falling ray is 180 - zenith
    return float(np.mean(phase(-mu, ph)))


# ---------- applying it to a frame ----------

class Cirrus:
    def __init__(self, path, recipe):
        z = np.load(path)
        self.info = json.loads(str(z["info"]))
        self.c = recipe["cirrus"]
        self.R = float(recipe["planet"]["radiusM"])
        self.H = float(self.c["altitudeM"])
        self.mu_grid = z["muGrid"]
        self.sun_e = z["sunAtLayerRgb"]          # suns x mu x 3
        self.sun_dirs = z["sunDirs"]
        self.el_grid = z["elevationGrid"]
        self.t_below = z["transmitBelowRgb"]     # elevation x 3
        self.f_above = z["aboveShareRgb"]        # rows (elevation, zenith first) x cols (azimuth from north) x 3
        self.e_up = z["groundUpRgb"]             # 3: the ground's radiance rising toward the layer
        self.field = Field(self.c, int(self.info["seed"]))
        self.back = _back_mean(self.c["phase"])

    def _interp_el(self, table, el):
        out = np.empty(el.shape + (3,))
        for c in range(3):
            out[..., c] = np.interp(el, self.el_grid, table[:, c])
        return out

    def apply(self, rgb, depth, dirs, cam_pos, pixel_rad, render_scale=1.0):
        """rgb in cd/m2 (as render.read_frame gives it; render_scale for other units), depth inf where the sky is;
        dirs per pixel (x east, y up, z -north)."""
        out = rgb.copy()
        sky = ~np.isfinite(depth) & (dirs[..., 1] > 0.002)
        if not sky.any():
            return out, {"skyPixels": 0}
        d = dirs[sky].astype(np.float64)
        rc = self.R + max(float(cam_pos[1]), 0.0)
        top = self.R + self.H
        b = rc * d[:, 1]
        s = -b + np.sqrt(b * b - rc * rc + top * top)
        mu_l = (rc * d[:, 1] + s) / top
        east = cam_pos[0] + s * d[:, 0]
        north = -(cam_pos[2] + s * d[:, 2])
        fp = s * pixel_rad / np.maximum(mu_l, 0.05)
        tau = self.field.tau(east, north, fp)
        ts = tau / mu_l
        # each sun's single scattering through the layer, seen from beneath
        pos = np.stack([cam_pos[0] + s * d[:, 0], rc + s * d[:, 1], cam_pos[2] + s * d[:, 2]], -1) / top
        light = np.zeros((d.shape[0], 3))
        for i, sd in enumerate(self.sun_dirs):
            mu0 = pos @ sd
            e = np.stack([np.interp(mu0, self.mu_grid, self.sun_e[i, :, c]) for c in range(3)], -1)
            p = phase(d @ sd, self.c["phase"])
            k = 1 / np.maximum(mu0, 1e-3) - 1 / mu_l
            small = np.abs(k * tau) < 1e-4
            frac = np.where(small, tau, (1 - np.exp(-k * tau)) / np.where(small, 1.0, k))
            single = np.exp(-ts) * frac / mu_l
            light += e * (p * single * (mu0 > 0))[:, None] / (4 * math.pi)
        # the ground's light, rising through the layer and sent back down
        light += self.e_up[None, :] * (self.back * 0.5 * ts * np.exp(-ts))[:, None]
        el = np.degrees(np.arcsin(np.clip(d[:, 1], -1, 1)))
        t_below = self._interp_el(self.t_below, el)
        h, w = self.f_above.shape[:2]
        row = np.clip(((90 - el) / 90 * h).astype(int), 0, h - 1)
        az = (np.degrees(np.arctan2(d[:, 0], -d[:, 2])) + 360) % 360
        col = np.clip((az / 360 * w).astype(int), 0, w - 1)
        f_above = self.f_above[row, col]
        hidden = f_above * (1 - np.exp(-ts))[:, None]
        L = rgb[sky].astype(np.float64)
        out[sky] = (L * (1 - hidden) + t_below * light * render_scale).astype(rgb.dtype)
        return out, {"skyPixels": int(sky.sum()), "tauMedianInCloud": float(np.median(tau[tau > 0.01])) if (tau > 0.01).any() else 0.0,
                     "cloudCover": float((tau > 0.01).mean())}


# ---------- building the tables (terrain venv) ----------

def build(recipe_path, master, setting):
    import atmosphere as A
    from spectra import spectrum_to_rec709
    recipe = A.load_recipe(recipe_path)
    c = recipe["cirrus"]
    H = float(c["altitudeM"])
    weather = recipe["settings"][setting].get("weather")
    aod = recipe["weather"][weather]["aod550"] if weather else None
    sky = A.Sky(recipe, aod=aod)
    suns = A.setting_suns(recipe, setting)
    with open(os.path.join(master, "sky", setting, "suns.json"), encoding="utf-8") as f:
        info = json.load(f)
    flat = np.ones_like(sky.nm)
    white = spectrum_to_rec709(flat, sky.nm)

    def rgb_factor(spec_factor):
        return spectrum_to_rec709(spec_factor, sky.nm) / white

    # each sun at the layer, by the cosine of its height there
    mu_grid = np.linspace(-0.05, 1.0, 106)
    sun_e = np.zeros((len(suns), mu_grid.size, 3))
    for i in range(len(suns)):
        for j, mu in enumerate(mu_grid):
            spec = sky.e0[i] * sky.transmittance(H, float(mu))
            sun_e[i, j] = spectrum_to_rec709(spec, sky.nm)
    # the air between the ground and the layer, by elevation: all the way up, over the part above the layer
    R = float(recipe["planet"]["radiusM"])
    el_grid = np.linspace(0.1, 90, 180)
    t_below = np.zeros((el_grid.size, 3))
    for j, el in enumerate(el_grid):
        mu = math.sin(math.radians(el))
        b = R * mu
        s = -b + math.sqrt(b * b + (R + H) ** 2 - R * R)
        mu_l = (R * mu + s) / (R + H)
        t_all = sky.transmittance(0.0, mu)
        t_up = sky.transmittance(H, mu_l)
        t_below[j] = rgb_factor(np.where(t_up > 0, t_all / np.maximum(t_up, 1e-12), 0.0))
    # the share of the sky's light that is scattered above the layer: the sky seen from the layer, carried
    # down through the air below, against the dome solved at the ground
    rows, cols = 32, 128
    dirs = A.latlong_dirs(cols, rows * 2)[:rows].reshape(-1, 3)
    above, _ = sky.radiance(dirs, suns, height=H, multiple=False)
    above_rgb = spectrum_to_rec709(above, sky.nm).reshape(rows, cols, 3) / max(1e-6, 1 - info["higherOrdersShare"])
    dome = np.load(os.path.join(master, "sky", "build", setting, "dome.npy"))
    dh, dw = dome.shape[:2]
    rr = ((np.arange(rows) + 0.5) / (rows * 2) * dh).astype(int)
    cc = ((np.arange(cols) + 0.5) / cols * dw).astype(int)
    ground_dome = dome[rr][:, cc]
    el_rows = 90 - (np.arange(rows) + 0.5) / rows * 90
    tb = np.stack([np.interp(el_rows, el_grid, t_below[:, k]) for k in range(3)], -1)[:, None, :]
    f_above = np.clip(above_rgb * tb / np.maximum(ground_dome, 1e-6), 0.0, 1.0)
    # the ground's light rising to the layer: the level light on the sand times its albedo over pi, through the air
    level = np.array(info["skyOnLevelRgbLux"]) + sum(np.array(s["rgbLux"]) * max(0.0, s["direction"][1]) for s in info["suns"])
    alb = rgb_factor(sky.air.albedo)
    e_up = alb * level / math.pi * t_below[-1]
    seed = FIELD_SEED.get(setting, 10)
    out = os.path.join(master, "sky", setting, "cirrus.npz")
    tmp = out[:-4] + ".new.npz"
    meta = {"setting": setting, "altitudeM": H, "seed": seed, "groundUpCdm2": float(0.2126 * e_up[0] + 0.7152 * e_up[1] + 0.0722 * e_up[2]),
            "aboveShareMedian": [float(np.median(f_above[..., k])) for k in range(3)], "recipe": "cirrus"}
    np.savez_compressed(tmp, muGrid=mu_grid, sunAtLayerRgb=sun_e, sunDirs=np.asarray(suns, np.float64), elevationGrid=el_grid,
                        transmitBelowRgb=t_below, aboveShareRgb=f_above, groundUpRgb=e_up, info=json.dumps(meta))
    os.replace(tmp, out)
    return out, meta


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--recipe", required=True)
    ap.add_argument("--master", required=True)
    ap.add_argument("--settings", nargs="+", default=["morning", "noon", "sunset"])
    a = ap.parse_args()
    for s in a.settings:
        path, meta = build(a.recipe, a.master, s)
        print(path, json.dumps(meta))
