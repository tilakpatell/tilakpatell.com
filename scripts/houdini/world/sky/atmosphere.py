"""A planet's sky, solved from its air: spectral, spherical, every order of scattering.

Reads a recipe (scripts/houdini/world/recipes/<planet>/sky.json) and gives:
- each sun's spectrum above the air and its colour and illuminance on the ground;
- the sky's radiance in every direction from a height, as a lat-long map in
  linear Rec.709, cd/m2 (the dome a renderer lights with).

Single scattering is marched along each view ray, each step integrated exactly
for its own extinction. Light scattered two or more times (by the air or off the
ground) is traced by Monte Carlo through the same air at a lower resolution: it
is smooth, and in dusty air it is most of the low sky, so it is solved, not
guessed. Lengths in metres, wavelengths in nm, spectral radiance W/m2/sr/nm
until the last step. Pure numpy and numba; no Houdini.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass

import numpy as np
from numba import njit, prange

from spectra import KM, XYZ_TO_REC709, cie_xyz, planck, spectrum_to_rec709, spectrum_to_xyz, xyz_to_rec709  # noqa: F401,E402

# ---------------------------------------------------------------------------
# The recipe's air, per wavelength.


def _interp_table(table, nm, log=False):
    pairs = sorted((float(k), float(v)) for k, v in table.items() if not k.startswith("_"))
    keys = np.array([p[0] for p in pairs])
    vals = np.array([p[1] for p in pairs])
    x = np.log(nm) if log else nm
    xk = np.log(keys) if log else keys
    return np.interp(x, xk, vals)


@dataclass
class Air:
    nm: np.ndarray
    radius: float
    top: float
    sigma_r: np.ndarray  # Rayleigh scattering per m at sea level
    h_r: float
    sigma_ds: np.ndarray  # dust scattering per m at the ground
    sigma_da: np.ndarray  # dust absorption per m at the ground
    g: np.ndarray  # dust asymmetry
    h_d: float
    sigma_o: np.ndarray  # ozone absorption per m at the layer's peak
    o_peak: float
    o_half: float
    albedo: np.ndarray

    @staticmethod
    def from_recipe(recipe, nm=None, aod=None):
        nm = np.asarray(nm if nm is not None else recipe["dome"]["wavelengthsNm"], dtype=np.float64)
        p = recipe["planet"]
        a = recipe["air"]
        r = a["rayleigh"]
        sigma_r = r["seaLevelPer550nmPerM"] * r.get("pressureScale", 1.0) * (550.0 / nm) ** r["spectralExponent"]
        d = a["dust"]
        tau = d["aod550"] if aod is None else aod
        ext = tau / d["scaleHeightM"] * (550.0 / nm) ** d["angstrom"]
        ssa = np.clip(_interp_table(d["singleScatteringAlbedo"], nm), 0.0, 1.0)
        g = _interp_table(d["asymmetry"], nm)
        o = a["ozone"]
        # Chappuis band: a smooth fit to the measured cross-section, cm2 per molecule
        xsec = 5.2e-21 * np.exp(-0.5 * ((nm - 602.0) / 52.0) ** 2) + 1.0e-22 * np.exp(-((nm - 340.0) / 25.0) ** 2)
        column = o["columnDobson"] * 2.6867e16  # molecules per cm2
        tau_o = xsec * column
        sigma_o = tau_o / o["halfWidthM"]  # the tent's column is peak x half-width
        alb = np.clip(_interp_table(a["groundAlbedo"], nm), 0.0, 1.0)
        return Air(nm, float(p["radiusM"]), float(p["radiusM"] + p["airTopM"]), sigma_r, float(r["scaleHeightM"]),
                   ext * ssa, ext * (1 - ssa), g, float(d["scaleHeightM"]), sigma_o, float(o["peakHeightM"]),
                   float(o["halfWidthM"]), alb)

    def pack(self):
        """Arrays for the numba kernels: per band [sigma_r, sigma_ds, sigma_da, sigma_o, g, albedo]."""
        bands = np.stack([self.sigma_r, self.sigma_ds, self.sigma_da, self.sigma_o, self.g, self.albedo], axis=1)
        geo = np.array([self.radius, self.top, self.h_r, self.h_d, self.o_peak, self.o_half])
        return np.ascontiguousarray(bands), geo


# ---------------------------------------------------------------------------
# Kernels.


@njit(cache=True, inline="always")
def _dens(h, geo):
    hh = max(h, 0.0)
    return math.exp(-hh / geo[2]), math.exp(-hh / geo[3]), max(0.0, 1.0 - abs(hh - geo[4]) / geo[5])


@njit(cache=True, inline="always")
def _ray_sphere(r, mu, R):
    """Distance along a ray from radius r at cosine mu to the sphere R, nearest positive, or -1."""
    disc = r * r * (mu * mu - 1.0) + R * R
    if disc < 0.0:
        return -1.0
    s = math.sqrt(disc)
    t0 = -r * mu - s
    t1 = -r * mu + s
    if t0 > 0.0:
        return t0
    if t1 > 0.0:
        return t1
    return -1.0


@njit(cache=True)
def _columns(r, mu, geo, steps):
    """Density columns (molecules, dust, ozone) from radius r toward mu to the top; -1 if the ground is in the way."""
    R, top = geo[0], geo[1]
    if mu < 0.0 and r * r * (mu * mu - 1.0) + R * R >= 0.0:
        return -1.0, -1.0, -1.0
    L = _ray_sphere(r, mu, top)
    if L <= 0.0:
        return 0.0, 0.0, 0.0
    cm = 0.0
    cd = 0.0
    co = 0.0
    for i in range(steps):
        a0 = L * (i / steps) ** 2
        a1 = L * ((i + 1) / steps) ** 2
        t = 0.5 * (a0 + a1)
        ds = a1 - a0
        h = math.sqrt(r * r + t * t + 2.0 * r * t * mu) - R
        m, d, o = _dens(h, geo)
        cm += m * ds
        cd += d * ds
        co += o * ds
    return cm, cd, co


# The columns toward a sun are read from a table over height and the cosine
# of the zenith angle: u = sqrt(h / H) and v from a map that crowds samples at
# the horizon, where they change fastest.
TABLE_H = 192
TABLE_M = 512


@njit(cache=True, inline="always")
def _mu_of_v(v):
    # v in [0,1]; mu in [-1,1] with fine steps near 0
    x = 2.0 * v - 1.0
    return x * abs(x)


@njit(cache=True, inline="always")
def _v_of_mu(mu):
    s = 1.0 if mu >= 0.0 else -1.0
    return 0.5 * (s * math.sqrt(abs(mu)) + 1.0)


@njit(cache=True, parallel=True)
def column_table(geo):
    out = np.zeros((TABLE_H, TABLE_M, 3))
    H = geo[1] - geo[0]
    for i in prange(TABLE_H):
        u = i / (TABLE_H - 1)
        h = H * u * u
        for j in range(TABLE_M):
            mu = _mu_of_v(j / (TABLE_M - 1))
            r = geo[0] + h
            # a ray into the ground holds the grazing ray's columns, so the table stays
            # smooth across the horizon; _lookup decides blocked rays by geometry
            mu_h = -math.sqrt(max(0.0, 1.0 - (geo[0] / r) ** 2))
            cm, cd, co = _columns(r, max(mu, mu_h + 1e-7), geo, 256)
            out[i, j, 0] = cm
            out[i, j, 1] = cd
            out[i, j, 2] = co
    return out


@njit(cache=True, inline="always")
def _lookup(table, geo, r, mu):
    """Columns from the table; -1 when the ground blocks the way (with the shadow's edge kept sharp)."""
    R = geo[0]
    if mu < 0.0 and r * r * (mu * mu - 1.0) + R * R >= 0.0:
        return -1.0, -1.0, -1.0
    H = geo[1] - R
    h = min(max(r - R, 0.0), H)
    fu = math.sqrt(h / H) * (TABLE_H - 1)
    fv = _v_of_mu(mu) * (TABLE_M - 1)
    i0 = min(int(fu), TABLE_H - 2)
    j0 = min(int(fv), TABLE_M - 2)
    a = fu - i0
    b = fv - j0
    res = [0.0, 0.0, 0.0]
    for k in range(3):
        c00 = table[i0, j0, k]
        c01 = table[i0, j0 + 1, k]
        c10 = table[i0 + 1, j0, k]
        c11 = table[i0 + 1, j0 + 1, k]
        # a neighbour inside the ground's shadow (-0 written as 0 for blocked) is never mixed in:
        # the table is computed only for rays that clear the planet, so blocked cells hold 0
        res[k] = (1 - a) * ((1 - b) * c00 + b * c01) + a * ((1 - b) * c10 + b * c11)
    return res[0], res[1], res[2]


@njit(cache=True, inline="always")
def _phase_r(c):
    return 3.0 / (16.0 * math.pi) * (1.0 + c * c)


@njit(cache=True, inline="always")
def _phase_cs(c, g):
    # Cornette-Shanks: Henyey-Greenstein with a Rayleigh-like (1 + c^2) term
    g2 = g * g
    return 3.0 * (1.0 - g2) * (1.0 + c * c) / (8.0 * math.pi * (2.0 + g2) * (1.0 + g2 - 2.0 * g * c) ** 1.5)


@njit(cache=True, inline="always")
def _phase_hg(c, g):
    g2 = g * g
    return (1.0 - g2) / (4.0 * math.pi * (1.0 + g2 - 2.0 * g * c) ** 1.5)


@njit(cache=True)
def _single(view, cam_r, suns_dir, suns_e, band, geo, table, steps):
    """Single scattering and the sunlit ground seen through the air, along one ray, one band."""
    sr, sds, sda, so, g, alb = band[0], band[1], band[2], band[3], band[4], band[5]
    R, top = geo[0], geo[1]
    mu = view[1]
    ground = mu < 0.0 and cam_r * cam_r * (mu * mu - 1.0) + R * R >= 0.0
    if ground:
        L = -cam_r * mu - math.sqrt(cam_r * cam_r * (mu * mu - 1.0) + R * R)
    else:
        L = _ray_sphere(cam_r, mu, top)
    if L <= 0.0:
        return 0.0
    out = 0.0
    dm = 0.0
    dd = 0.0
    do = 0.0
    for i in range(steps):
        a0 = L * (i / steps) ** 2
        a1 = L * ((i + 1) / steps) ** 2
        t = 0.5 * (a0 + a1)
        ds = a1 - a0
        px = view[0] * t
        py = cam_r + view[1] * t
        pz = view[2] * t
        rp = math.sqrt(px * px + py * py + pz * pz)
        m, d, o = _dens(rp - R, geo)
        src = 0.0
        for s in range(suns_dir.shape[0]):
            sx, sy, sz = suns_dir[s, 0], suns_dir[s, 1], suns_dir[s, 2]
            mus = (px * sx + py * sy + pz * sz) / rp
            cm, cd, co = _lookup(table, geo, rp, mus)
            if cm < 0.0:
                continue
            tr = math.exp(-(sr * cm + (sds + sda) * cd + so * co))
            c = view[0] * sx + view[1] * sy + view[2] * sz
            src += suns_e[s] * tr * (sr * m * _phase_r(c) + sds * d * _phase_cs(c, g))
        sigma = sr * m + (sds + sda) * d + so * o
        tc = math.exp(-(sr * dm + (sds + sda) * dd + so * do))
        within = (1.0 - math.exp(-sigma * ds)) / sigma if sigma > 0.0 else ds
        out += tc * src * within
        dm += m * ds
        dd += d * ds
        do += o * ds
    if ground:
        # the sunlit ground at the end of the ray, Lambertian, dimmed by the whole path
        px = view[0] * L
        py = cam_r + view[1] * L
        pz = view[2] * L
        rp = math.sqrt(px * px + py * py + pz * pz)
        nx, ny, nz = px / rp, py / rp, pz / rp
        e = 0.0
        for s in range(suns_dir.shape[0]):
            mus = nx * suns_dir[s, 0] + ny * suns_dir[s, 1] + nz * suns_dir[s, 2]
            if mus <= 0.0:
                continue
            cm, cd, co = _lookup(table, geo, R + 1.0, mus)
            if cm < 0.0:
                continue
            e += suns_e[s] * mus * math.exp(-(sr * cm + (sds + sda) * cd + so * co))
        tc = math.exp(-(sr * dm + (sds + sda) * dd + so * do))
        out += tc * e * alb / math.pi
    return out


@njit(cache=True, inline="always")
def _frame(dx, dy, dz):
    # an orthonormal frame round a unit vector
    if abs(dz) < 0.999:
        ax, ay, az = 0.0, 0.0, 1.0
    else:
        ax, ay, az = 1.0, 0.0, 0.0
    tx = ay * dz - az * dy
    ty = az * dx - ax * dz
    tz = ax * dy - ay * dx
    n = math.sqrt(tx * tx + ty * ty + tz * tz)
    tx, ty, tz = tx / n, ty / n, tz / n
    bx = dy * tz - dz * ty
    by = dz * tx - dx * tz
    bz = dx * ty - dy * tx
    return tx, ty, tz, bx, by, bz


@njit(cache=True, inline="always")
def _sample_hg(g, u):
    if abs(g) < 1e-3:
        return 1.0 - 2.0 * u
    s = (1.0 - g * g) / (1.0 - g + 2.0 * g * u)
    return (1.0 + g * g - s * s) / (2.0 * g)


@njit(cache=True, inline="always")
def _sample_rayleigh(u):
    # invert the CDF of (3/8)(1 + c^2) on [-1, 1]
    q = 4.0 * u - 2.0
    w = (-q + math.sqrt(q * q + 4.0)) / 2.0
    a = w ** (1.0 / 3.0)
    return 1.0 / a - a


@njit(cache=True)
def _multiple(view, cam_r, suns_dir, suns_e, band, geo, table, paths, seed):
    """Radiance from light scattered two or more times (air and ground), along one ray, one band: Monte Carlo."""
    sr, sds, sda, so, g, alb = band[0], band[1], band[2], band[3], band[4], band[5]
    R, top = geo[0], geo[1]
    smax = sr + sds + sda + so  # majorant: every density is at most 1
    np.random.seed(seed)
    total = 0.0
    nsun = suns_dir.shape[0]
    for _ in range(paths):
        px, py, pz = 0.0, cam_r, 0.0
        dx, dy, dz = view[0], view[1], view[2]
        w = 1.0
        order = 0  # interactions so far
        for bounce in range(64):
            # delta tracking to the next real collision, or the ground, or space
            r0 = math.sqrt(px * px + py * py + pz * pz)
            mu = (px * dx + py * dy + pz * dz) / r0
            tg = -1.0
            if mu < 0.0 and r0 * r0 * (mu * mu - 1.0) + R * R >= 0.0:
                tg = -r0 * mu - math.sqrt(r0 * r0 * (mu * mu - 1.0) + R * R)
            texit = _ray_sphere(r0, mu, top) if tg < 0.0 else tg
            if texit <= 0.0:
                break
            t = 0.0
            collided = False
            m = 0.0
            d = 0.0
            o = 0.0
            while True:
                t -= math.log(1.0 - np.random.random()) / smax
                if t >= texit:
                    break
                qx = px + dx * t
                qy = py + dy * t
                qz = pz + dz * t
                rq = math.sqrt(qx * qx + qy * qy + qz * qz)
                m, d, o = _dens(rq - R, geo)
                sig = sr * m + (sds + sda) * d + so * o
                if np.random.random() * smax < sig:
                    collided = True
                    px, py, pz = qx, qy, qz
                    break
            if not collided:
                if tg < 0.0:
                    break  # out to space
                # the ground: Lambertian
                px = px + dx * tg
                py = py + dy * tg
                pz = pz + dz * tg
                rg = math.sqrt(px * px + py * py + pz * pz)
                nx, ny, nz = px / rg, py / rg, pz / rg
                px, py, pz = nx * (R + 0.01), ny * (R + 0.01), nz * (R + 0.01)
                w *= alb
                order += 1
                if order >= 2:
                    for s in range(nsun):
                        mus = nx * suns_dir[s, 0] + ny * suns_dir[s, 1] + nz * suns_dir[s, 2]
                        if mus <= 0.0:
                            continue
                        cm, cd, co = _lookup(table, geo, R + 1.0, mus)
                        if cm < 0.0:
                            continue
                        total += w * suns_e[s] * mus / math.pi * math.exp(-(sr * cm + (sds + sda) * cd + so * co))
                # cosine-weighted new direction about the normal
                u1 = np.random.random()
                u2 = np.random.random()
                rr = math.sqrt(u1)
                ph = 2.0 * math.pi * u2
                tx, ty, tz, bx, by, bz = _frame(nx, ny, nz)
                lx = rr * math.cos(ph)
                ly = rr * math.sin(ph)
                lz = math.sqrt(max(0.0, 1.0 - u1))
                dx = tx * lx + bx * ly + nx * lz
                dy = ty * lx + by * ly + ny * lz
                dz = tz * lx + bz * ly + nz * lz
            else:
                ssr = sr * m
                ssd = sds * d
                sig = ssr + ssd + sda * d + so * o
                w *= (ssr + ssd) / sig
                order += 1
                if order >= 2:
                    rp = math.sqrt(px * px + py * py + pz * pz)
                    for s in range(nsun):
                        sx, sy, sz = suns_dir[s, 0], suns_dir[s, 1], suns_dir[s, 2]
                        mus = (px * sx + py * sy + pz * sz) / rp
                        cm, cd, co = _lookup(table, geo, rp, mus)
                        if cm < 0.0:
                            continue
                        c = dx * sx + dy * sy + dz * sz
                        ph = (ssr * _phase_r(c) + ssd * _phase_hg(c, g)) / (ssr + ssd)
                        total += w * suns_e[s] * ph * math.exp(-(sr * cm + (sds + sda) * cd + so * co))
                # a new direction from the scatterer's phase function
                if np.random.random() * (ssr + ssd) < ssr:
                    c = _sample_rayleigh(np.random.random())
                else:
                    c = _sample_hg(g, np.random.random())
                c = min(1.0, max(-1.0, c))
                sn = math.sqrt(max(0.0, 1.0 - c * c))
                ph = 2.0 * math.pi * np.random.random()
                tx, ty, tz, bx, by, bz = _frame(dx, dy, dz)
                ndx = tx * sn * math.cos(ph) + bx * sn * math.sin(ph) + dx * c
                ndy = ty * sn * math.cos(ph) + by * sn * math.sin(ph) + dy * c
                ndz = tz * sn * math.cos(ph) + bz * sn * math.sin(ph) + dz * c
                n = math.sqrt(ndx * ndx + ndy * ndy + ndz * ndz)
                dx, dy, dz = ndx / n, ndy / n, ndz / n
            if bounce > 6:
                q = min(0.95, w * 4.0)
                if np.random.random() > q:
                    break
                w /= q
    return total / paths


@njit(cache=True, parallel=True)
def _render_single(dirs, cam_r, suns_dir, suns_e, bands, geo, table, steps):
    n = dirs.shape[0]
    nb = bands.shape[0]
    out = np.zeros((n, nb))
    for i in prange(n):
        for b in range(nb):
            out[i, b] = _single(dirs[i], cam_r, suns_dir, suns_e[:, b], bands[b], geo, table, steps)
    return out


@njit(cache=True, parallel=True)
def _render_multiple(dirs, cam_r, suns_dir, suns_e, bands, geo, table, paths, seed):
    n = dirs.shape[0]
    nb = bands.shape[0]
    out = np.zeros((n, nb))
    for i in prange(n):
        for b in range(nb):
            out[i, b] = _multiple(dirs[i], cam_r, suns_dir, suns_e[:, b], bands[b], geo, table, paths, seed + i * 977 + b * 13)
    return out


# ---------------------------------------------------------------------------
# The suns.


def sun_direction(az_deg, el_deg):
    """World direction (x east, y up, z = -north) toward a sun at an azimuth from north (clockwise) and an elevation."""
    a = math.radians(az_deg)
    e = math.radians(el_deg)
    return np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])


def sky_direction(lat_deg, dec_deg, hour_rad):
    """As suns.js: a direction on the sky from a declination and hour angle at a latitude, (east, up, -north)."""
    lat = math.radians(lat_deg)
    dec = math.radians(dec_deg)
    east = -math.cos(dec) * math.sin(hour_rad)
    north = math.cos(lat) * math.sin(dec) - math.sin(lat) * math.cos(dec) * math.cos(hour_rad)
    up = math.sin(lat) * math.sin(dec) + math.cos(lat) * math.cos(dec) * math.cos(hour_rad)
    return np.array([east, up, -north])


def setting_suns(recipe, setting):
    """Both suns' directions for a setting: Tatoo I at the setting's elevation on the declination's path, Tatoo II beside it."""
    p = recipe["planet"]
    s = recipe["settings"][setting]
    dec = recipe["declinationDeg"]
    target = math.radians(s["sunElevationDeg"])
    morning = s["side"] == "east"
    # find the hour angle that puts Tatoo I at the elevation (morning: negative hour angle)
    lo, hi = (0.0, math.pi) if not morning else (-math.pi, 0.0)
    for _ in range(80):
        mid = 0.5 * (lo + hi)
        up = sky_direction(p["latitudeDeg"], dec, mid)[1]
        if morning:
            # elevation rises with the hour angle toward 0
            lo, hi = (mid, hi) if up < math.sin(target) else (lo, mid)
        else:
            lo, hi = (lo, mid) if up < math.sin(target) else (mid, hi)
    hour = 0.5 * (lo + hi)
    if s["side"] == "south":
        hour = 0.0
        # at noon the elevation is set by the declination: 90 - lat + dec
    d1 = sky_direction(p["latitudeDeg"], dec, hour)
    if len(recipe["suns"]) < 2:
        return d1[None, :]
    sep = math.radians(recipe["binary"]["separationDeg"])
    pa = math.radians(recipe["binary"]["positionAngleDeg"])
    dec2 = dec + math.degrees(sep * math.sin(pa))
    hour2 = hour + sep * math.cos(pa) / math.cos(math.radians(dec))
    d1 = sky_direction(p["latitudeDeg"], dec, hour)
    d2 = sky_direction(p["latitudeDeg"], dec2, hour2)
    return np.stack([d1, d2])


def sun_spectra(recipe, nm):
    """Each sun's spectral irradiance above the air (W/m2/nm), a blackbody scaled to its illuminance."""
    out = []
    for s in recipe["suns"]:
        b = planck(nm, s["temperatureK"])
        y = spectrum_to_xyz(b, nm)[1]
        out.append(b * s["illuminanceAboveAirLux"] / y)
    return np.stack(out)


# ---------------------------------------------------------------------------
# What the renderer needs.


class Sky:
    def __init__(self, recipe, aod=None):
        self.recipe = recipe
        self.air = Air.from_recipe(recipe, aod=aod)
        self.bands, self.geo = self.air.pack()
        self.table = column_table(self.geo)
        self.nm = self.air.nm
        self.e0 = sun_spectra(recipe, self.nm)

    def transmittance(self, height, mu):
        cm, cd, co = _lookup(self.table, self.geo, self.geo[0] + height, mu)
        if cm < 0:
            return np.zeros_like(self.nm)
        a = self.air
        return np.exp(-(a.sigma_r * cm + (a.sigma_ds + a.sigma_da) * cd + a.sigma_o * co))

    def sun_at_ground(self, suns_dir, height=0.0):
        """Each sun's direct spectral irradiance normal to its beam at a height, and its Rec.709 colour and lux."""
        res = []
        for i, d in enumerate(suns_dir):
            spec = self.e0[i] * self.transmittance(height, float(d[1]))
            rgb = spectrum_to_rec709(spec, self.nm)
            lux = spectrum_to_xyz(spec, self.nm)[1]
            res.append({"spectrum": spec, "rgb": rgb, "lux": float(lux)})
        return res

    def radiance(self, dirs, suns_dir, height=0.0, steps=64, paths=256, multiple=True, seed=1):
        """Spectral radiance toward each direction (N x bands): single + higher orders."""
        dirs = np.ascontiguousarray(dirs, dtype=np.float64)
        suns_dir = np.ascontiguousarray(suns_dir, dtype=np.float64)
        e = np.ascontiguousarray(self.e0)
        cam_r = self.geo[0] + max(height, 0.5)
        single = _render_single(dirs, cam_r, suns_dir, e, self.bands, self.geo, self.table, steps)
        if not multiple:
            return single, np.zeros_like(single)
        mult = _render_multiple(dirs, cam_r, suns_dir, e, self.bands, self.geo, self.table, paths, seed)
        return single, mult


def latlong_dirs(w, h):
    """Directions of a lat-long map's pixel centres: row 0 the zenith, column u from azimuth 0 (north) clockwise.

    The dome's own convention is set where it is written (sky_usd.py); here x east, y up, z = -north.
    """
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h
    az = 2 * np.pi * u
    el = np.pi / 2 - np.pi * v
    AZ, EL = np.meshgrid(az, el)
    d = np.stack([np.sin(AZ) * np.cos(EL), np.sin(EL), -np.cos(AZ) * np.cos(EL)], axis=-1)
    return d


def load_recipe(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)
