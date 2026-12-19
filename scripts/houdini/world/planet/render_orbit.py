"""The planet from orbit, for judging the map beside a photograph of a real desert from orbit.

    python render_orbit.py <recipe planet.json> <map dir> <out.png> --shot <name> [--w 3840 --h 2160]
        [--stage albedo|sun|air] [--cache <dir>] [--aux]

The shot (the recipe's orbit.shots) names where the eye is (latitude, longitude, height), where it looks,
the lens, and where the suns stand (Tatoo I's sub-solar point; Tatoo II a few degrees from it). Each
pixel: the ray meets the air and the ground; the ground's albedo comes from the map's provinces
(orbit.albedo, linear: the land's own sets, albedo.py), with the sub-sample detail a 2 km map cannot hold.

The light and the air are the land's (orbit.light.from: the sky lane's recipe, sky.json, and its code,
sky/atmosphere.py), worked spectrally over its bands, so the planet from orbit and the ground under it are lit
by the same suns through the same air: molecules, desert dust by AERONET's numbers, ozone. Along the ray the
air scatters both suns toward the eye (single scattering); the ground is lit through it and seen through it,
the light each scatterer sends forward still counting as arriving (the two-stream total, orbit.light.twoStream),
as the sky's light on the ground does. An RGB albedo stands for the smoothest reflectance spectrum of its colour
(albedo_basis). Tone: the lane's one camera, scripts/houdini/world/sky/camera.py, metered as the land meters
(orbit.camera.meter "at": a level card where the camera looks, in the light there); orbit.camera.hazeOff is the
share of the molecules' haze over the ground its processing takes off (haze_off).

Measuring what each stage does to colour: --stage albedo (the albedo alone under the camera's white),
--stage sun (the suns with no air), --stage air (the whole, the default); --aux writes <out>.aux.npy (ground
hit, the cosines of the view and the first sun at the ground, the cloud share) to pick the land's pixels by.
--cache keeps the albedo map (a minute and a half at 4,096 a face) between frames that change only the light.
Writes the PNG, a .jpg copy (quality 92) and a JSON of its settings beside it.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.append(str(HERE.parent / "sky"))
import cube  # noqa: E402
from noise import gnoise  # noqa: E402
import atmosphere as atm  # noqa: E402  the sky lane's air: the land's and the orbit's are one
import camera  # noqa: E402  the lane's one camera
import spectra  # noqa: E402


def band_to_rec709(nm):
    """Each band's spectral radiance (W/m2/sr/nm) to linear Rec.709 cd/m2: the CIE 1931 observer over the band's width."""
    nm = np.asarray(nm, np.float64)
    return spectra.cie_xyz(nm) * np.gradient(nm)[:, None] * spectra.KM @ spectra.XYZ_TO_REC709.T


def albedo_basis(nm, wm, white_K=6504):
    """The reflectance spectrum an RGB albedo stands for, as a matrix (bands x 3): the smoothest spectrum (least
    curvature) whose colour under a white light (Planck at white_K, white to 1, as sky/spectra.py's
    reflectance_to_rec709) is that albedo. A flat albedo gives a flat spectrum; earth colours rise smoothly to the red,
    as the measured spectra of sand and rock do. So the ground's RGB albedo takes the air's spectral filtering."""
    e = spectra.planck(nm, white_K)
    M = (wm * e[:, None]).T
    M /= M.sum(1, keepdims=True)
    nb = len(nm)
    D = np.diff(np.eye(nb), 2, axis=0)
    Qi = np.linalg.inv(D.T @ D + 1e-6 * np.eye(nb))
    return Qi @ M.T @ np.linalg.inv(M @ Qi @ M.T)


def light_and_air(recipe, recipe_path, R, stage):
    """The suns above the air and the air, per band. With orbit.light.from (the land's sky recipe, sky.json) both
    are the land's: its suns, its air (molecules, dust by AERONET's desert numbers, ozone) at orbit.light.weather's
    dust load, so the planet from orbit is lit and seen through the same air as the ground. Without it, the
    recipe's own suns and orbit.air (a planet with no sky recipe yet), on the same bands. orbit.light.from is a path
    from the recipe's folder or from scripts/houdini/world/ (so a copy of the recipe elsewhere, as variants.py
    makes, still finds it)."""
    O = recipe["orbit"]
    lt = O.get("light") or {}
    if lt.get("from"):
        src = next(p for p in (Path(recipe_path).parent / lt["from"], HERE.parent / lt["from"], Path(lt["from"])) if p.exists())
        sky = json.loads(src.read_text(encoding="utf-8"))
        sky = {**sky, "planet": {**sky["planet"], "radiusM": R}}
        aod = sky["weather"][lt["weather"]]["aod550"] if lt.get("weather") else None
        air = atm.Air.from_recipe(sky, aod=aod)
        E0 = atm.sun_spectra(sky, air.nm)
        suns = [{"name": s_["name"], "temperatureK": s_["temperatureK"], "lux": s_["illuminanceAboveAirLux"]} for s_ in sky["suns"]]
        about = {"from": lt["from"], "weather": lt.get("weather"), "aod550": aod if aod is not None else sky["air"]["dust"]["aod550"]}
    else:
        g = recipe["body"]["gravityG"]
        A = {**O["air"], **{k: O["air"][k] / g for k in ("topM", "rayleighScaleM", "dustScaleM")}}
        nm = np.arange(380.0, 741.0, 20.0)
        z = np.zeros_like(nm)
        air = atm.Air(nm, R, R + A["topM"], A["rayleigh550"] * (550 / nm) ** 4.08, A["rayleighScaleM"],
                      A["aod"] * (1 - A["absorption"]) / A["dustScaleM"] * (550 / nm) ** 0.3,
                      A["aod"] * A["absorption"] / A["dustScaleM"] * (550 / nm) ** 2.6, z + A["g"], A["dustScaleM"],
                      z, 25000.0, 15000.0, z)
        suns = [{"name": s_["name"], "temperatureK": s_["temperatureK"], "lux": s_["illuminanceLux"]} for s_ in recipe["suns"]]
        E0 = []
        for s_ in suns:
            bb = spectra.planck(nm, s_["temperatureK"])
            E0.append(bb * s_["lux"] / spectra.spectrum_to_xyz(bb, nm)[1])
        E0 = np.stack(E0)
        about = {"from": "orbit.air", **A}
    if stage != "air":
        for k in ("sigma_r", "sigma_ds", "sigma_da", "sigma_o"):
            setattr(air, k, getattr(air, k) * 0.0)
    return air, np.ascontiguousarray(E0), suns, about


@njit(cache=True, inline="always")
def face_st(x, y, z):
    ax, ay, az = abs(x), abs(y), abs(z)
    if ax >= ay and ax >= az:
        if x >= 0:
            return 0, math.atan(-z / ax) * 4 / math.pi, math.atan(y / ax) * 4 / math.pi
        return 1, math.atan(z / ax) * 4 / math.pi, math.atan(y / ax) * 4 / math.pi
    if ay >= az:
        if y >= 0:
            return 2, math.atan(x / ay) * 4 / math.pi, math.atan(-z / ay) * 4 / math.pi
        return 3, math.atan(x / ay) * 4 / math.pi, math.atan(z / ay) * 4 / math.pi
    if z >= 0:
        return 4, math.atan(x / az) * 4 / math.pi, math.atan(y / az) * 4 / math.pi
    return 5, math.atan(-x / az) * 4 / math.pi, math.atan(y / az) * 4 / math.pi


@njit(cache=True, inline="always")
def bilin(F, f, s, t, N):
    fx = (s + 1) * 0.5 * N - 0.5
    fy = (t + 1) * 0.5 * N - 0.5
    i0 = int(math.floor(fx)); j0 = int(math.floor(fy))
    ax = fx - i0; ay = fy - j0
    i0c = min(max(i0, 0), N - 1); i1c = min(max(i0 + 1, 0), N - 1)
    j0c = min(max(j0, 0), N - 1); j1c = min(max(j0 + 1, 0), N - 1)
    return (F[f, j0c, i0c] * (1 - ax) * (1 - ay) + F[f, j0c, i1c] * ax * (1 - ay)
            + F[f, j1c, i0c] * (1 - ax) * ay + F[f, j1c, i1c] * ax * ay)


@njit(cache=True)
def sphere_hit(ox, oy, oz, dx, dy, dz, r):
    b = ox * dx + oy * dy + oz * dz
    c = ox * ox + oy * oy + oz * oz - r * r
    disc = b * b - c
    if disc < 0:
        return -1.0, -1.0
    sq = math.sqrt(disc)
    return -b - sq, -b + sq


@njit(cache=True, parallel=True)
def render(W, H, cam, fwd, right, upv, tanh, tanv, R, Rtop, geo, table, sig_r, sig_ds, sig_da, sig_o, gb,
           suns_dir, E0, WM, P, ALB, HGT, N, detail_amp, exag, ambient, WE, WN, THIN, streak_amp, streak_freq, streak_step,
           CLD, flat, white, two_stream):
    """Each pixel's light, spectrally (the bands of sig_*, E0, WM, P), in linear Rec.709 cd/m2.

    The air is the sky lane's (sky/atmosphere.py): molecules, dust and ozone by density over height, their
    columns toward a sun or the eye read from its table (geo, table), dust by the Cornette-Shanks phase. Along
    the ray each sample scatters both suns toward the eye (single scattering), each dimmed by its own columns
    to the sun and to the eye; the ground is lit by both suns through the air and seen through it. E0: each
    sun's spectral irradiance above the air; WM: a band's radiance to Rec.709 cd/m2; P: an RGB albedo to a
    reflectance spectrum (albedo_basis). flat 1: the albedo alone under white (Rec.709, cd/m2 x pi per unit
    albedo) at normal incidence, no air (the measuring stage 'albedo'). aux per pixel: ground hit, the cosine
    of the view's zenith angle at the ground, the first sun's, the cloud share."""
    img = np.zeros((H, W, 3), dtype=np.float32)
    clr = np.zeros((H, W, 3), dtype=np.float32)
    aux = np.zeros((H, W, 4), dtype=np.float32)
    nsun = suns_dir.shape[0]
    nb = sig_r.shape[0]
    for py in prange(H):
        L = np.zeros(nb)
        Lc = np.zeros(nb)
        E = np.zeros(nb)
        for px in range(W):
            u = (2 * (px + 0.5) / W - 1) * tanh
            v = (1 - 2 * (py + 0.5) / H) * tanv
            dx = fwd[0] + u * right[0] + v * upv[0]
            dy = fwd[1] + u * right[1] + v * upv[1]
            dz = fwd[2] + u * right[2] + v * upv[2]
            l = math.sqrt(dx * dx + dy * dy + dz * dz)
            dx /= l; dy /= l; dz /= l
            a0, a1 = sphere_hit(cam[0], cam[1], cam[2], dx, dy, dz, Rtop)
            if a1 <= 0:
                continue
            ta = max(a0, 0.0)
            g0, g1 = sphere_hit(cam[0], cam[1], cam[2], dx, dy, dz, R)
            hit_ground = g0 > 0
            tb = g0 if hit_ground else a1
            for b in range(nb):
                L[b] = 0.0
                Lc[b] = 0.0
            # the air along the ray: toward the ground the samples crowd at its end, where the dust is
            steps = 40 if hit_ground else 64
            span = tb - ta
            if flat == 0:
                for k in range(steps):
                    if hit_ground:
                        q0 = span * (k / steps) ** 2
                        q1 = span * ((k + 1) / steps) ** 2
                        t = tb - 0.5 * (q0 + q1)
                        ds = q1 - q0
                    else:
                        ds = span / steps
                        t = ta + (k + 0.5) * ds
                    qx = cam[0] + dx * t; qy = cam[1] + dy * t; qz = cam[2] + dz * t
                    rq = math.sqrt(qx * qx + qy * qy + qz * qz)
                    m, d, o = atm._dens(rq - R, geo)
                    if m < 1e-6:
                        continue
                    mue = -(dx * qx + dy * qy + dz * qz) / rq
                    ce_m, ce_d, ce_o = atm._lookup(table, geo, rq, mue)
                    if ce_m < 0:
                        continue
                    for s in range(nsun):
                        lx = suns_dir[s, 0]; ly = suns_dir[s, 1]; lz = suns_dir[s, 2]
                        mus = (lx * qx + ly * qy + lz * qz) / rq
                        cs_m, cs_d, cs_o = atm._lookup(table, geo, rq, mus)
                        if cs_m < 0:
                            continue
                        c = dx * lx + dy * ly + dz * lz
                        pr = atm._phase_r(c)
                        for b in range(nb):
                            sun_ext = sig_r[b] * cs_m + (sig_ds[b] + sig_da[b]) * cs_d + sig_o[b] * cs_o
                            eye_d = (sig_ds[b] + sig_da[b]) * ce_d
                            dust = sig_ds[b] * d * atm._phase_cs(c, gb[b])
                            L[b] += E0[s, b] * math.exp(-(sun_ext + eye_d + sig_r[b] * ce_m + sig_o[b] * ce_o)) * (sig_r[b] * m * pr + dust) * ds
                            # clear of the molecules between: the dust's light alone, on its way to the eye through dust alone
                            Lc[b] += E0[s, b] * math.exp(-(sun_ext + eye_d)) * dust * ds
            r_out = 0.0; g_out = 0.0; b_out = 0.0
            if hit_ground:
                gx = cam[0] + dx * tb; gy = cam[1] + dy * tb; gz = cam[2] + dz * tb
                nl = math.sqrt(gx * gx + gy * gy + gz * gz)
                ux = gx / nl; uy = gy / nl; uz = gz / nl
                f, s0, t0 = face_st(ux, uy, uz)
                alb0 = bilin(ALB[0], f, s0, t0, N)
                alb1 = bilin(ALB[1], f, s0, t0, N)
                alb2 = bilin(ALB[2], f, s0, t0, N)
                # the ground's slope, from the heights a cell either side (along s and along t)
                e = 1.0 / N
                h0 = bilin(HGT, f, s0, t0, N)
                hs = bilin(HGT, f, min(s0 + e, 1.0), t0, N)
                ht = bilin(HGT, f, s0, min(t0 + e, 1.0), N)
                cell = R * (math.pi / 2) / N
                # the face's u and v axes
                nn, uu, vv = FACE_AXES[f, 0], FACE_AXES[f, 1], FACE_AXES[f, 2]
                gsu = (hs - h0) / cell * exag
                gtv = (ht - h0) / cell * exag
                nx = ux - gsu * uu[0] - gtv * vv[0]
                ny = uy - gsu * uu[1] - gtv * vv[1]
                nz = uz - gsu * uu[2] - gtv * vv[2]
                ln = math.sqrt(nx * nx + ny * ny + nz * nz)
                nx /= ln; ny /= ln; nz /= ln
                # sub-cell detail: what a 2 km sample averages, laid back as noise in albedo
                dd = 1.0 + detail_amp * noise_at(ux, uy, uz)
                aux[py, px, 0] = 1.0
                aux[py, px, 1] = -(dx * ux + dy * uy + dz * uz)
                aux[py, px, 2] = suns_dir[0, 0] * ux + suns_dir[0, 1] * uy + suns_dir[0, 2] * uz
                aux[py, px, 3] = bilin(CLD, f, s0, t0, N)
                # streaks along the wind: noise averaged along it, so its marks run with the wind
                we = bilin(WE, f, s0, t0, N); wn = bilin(WN, f, s0, t0, N)
                nlx = -uy * ux; nly = 1.0 - uy * uy; nlz = -uy * uz
                lnn = math.sqrt(nlx * nlx + nly * nly + nlz * nlz) + 1e-9
                nlx /= lnn; nly /= lnn; nlz /= lnn
                elx = nly * uz - nlz * uy; ely = nlz * ux - nlx * uz; elz = nlx * uy - nly * ux
                wx = we * elx + wn * nlx; wy = we * ely + wn * nly; wz = we * elz + wn * nlz
                wl = math.sqrt(wx * wx + wy * wy + wz * wz)
                if wl > 0.5:
                    wx /= wl; wy /= wl; wz /= wl
                    acc = 0.0
                    for q in range(8):
                        off = (q - 3.5) * streak_step
                        acc += gnoise((ux + wx * off) * streak_freq, (uy + wy * off) * streak_freq, (uz + wz * off) * streak_freq, 979)
                    thin = bilin(THIN, f, s0, t0, N)
                    dd *= 1.0 + streak_amp * (0.35 + 0.65 * thin) * acc / 8.0 * 2.0
                if flat == 1:
                    img[py, px, 0] = alb0 * dd / math.pi * white[0]
                    img[py, px, 1] = alb1 * dd / math.pi * white[1]
                    img[py, px, 2] = alb2 * dd / math.pi * white[2]
                    continue
                for b in range(nb):
                    E[b] = 0.0
                fr = 0.5 if two_stream == 1 else 1.0
                for s in range(nsun):
                    lx = suns_dir[s, 0]; ly = suns_dir[s, 1]; lz = suns_dir[s, 2]
                    cosi = nx * lx + ny * ly + nz * lz
                    cosu = ux * lx + uy * ly + uz * lz
                    if cosi <= 0 or cosu <= -0.02:
                        continue
                    cs_m, cs_d, cs_o = atm._lookup(table, geo, R + 1.0, cosu)
                    if cs_m < 0:
                        continue
                    for b in range(nb):
                        E[b] += E0[s, b] * cosi * math.exp(-(sig_r[b] * cs_m * fr + (sig_ds[b] * bd(gb[b], two_stream) + sig_da[b]) * cs_d + sig_o[b] * cs_o))
                ce_m, ce_d, ce_o = atm._lookup(table, geo, R + 1.0, max(-(dx * ux + dy * uy + dz * uz), 0.0))
                if ce_m >= 0:
                    for b in range(nb):
                        # the reflectance spectrum the albedo stands for, lit by E (the sky's light in its two-stream
                        # share; ambient any further share of the suns'), seen through the air, and through the dust alone
                        rho = (alb0 * P[b, 0] + alb1 * P[b, 1] + alb2 * P[b, 2]) * dd
                        te_d = (sig_ds[b] * bd(gb[b], two_stream) + sig_da[b]) * ce_d
                        up = max(rho, 0.0) / math.pi * E[b] * (1 + ambient)
                        L[b] += up * math.exp(-(sig_r[b] * ce_m * fr + te_d + sig_o[b] * ce_o))
                        Lc[b] += up * math.exp(-te_d)
            for b in range(nb):
                r_out += L[b] * WM[b, 0]; g_out += L[b] * WM[b, 1]; b_out += L[b] * WM[b, 2]
            img[py, px, 0] = r_out; img[py, px, 1] = g_out; img[py, px, 2] = b_out
            if hit_ground:
                r_out = 0.0; g_out = 0.0; b_out = 0.0
                for b in range(nb):
                    r_out += Lc[b] * WM[b, 0]; g_out += Lc[b] * WM[b, 1]; b_out += Lc[b] * WM[b, 2]
            clr[py, px, 0] = r_out; clr[py, px, 1] = g_out; clr[py, px, 2] = b_out
    return img, clr, aux


FACE_AXES = cube.FACES.astype(np.float64)


@njit(cache=True, inline="always")
def bd(g, two_stream):
    """The share of the dust's scattering lost from a beam to the ground or from the ground: all of it with
    two_stream 0 (the direct beam alone); with 1, only what it sends back, (1 - g) / 2 (the two-stream
    hemispheric backscatter fraction, Coakley and Chylek 1975): what it sends forward still lands, as the
    molecules' forward half does (fr 0.5)."""
    return (1.0 - g) * 0.5 if two_stream == 1 else 1.0


@njit(cache=True)
def noise_at(x, y, z):
    # two octaves of the planet's own noise at 1 to 4 km
    s = gnoise(x * 2600.0, y * 2600.0, z * 2600.0, 977) * 0.6
    s += gnoise(x * 5300.0, y * 5300.0, z * 5300.0, 978) * 0.4
    return s


@njit(cache=True, parallel=True)
def streak_field(d, w, freq, step, nsteps, seed):
    """Noise averaged along the wind at each map sample: marks that run with the wind, as the
    Sahara's streaks behind every rise and its dune corridors do."""
    n = d.shape[0]
    out = np.zeros(n, dtype=np.float32)
    for k in prange(n):
        wl = math.sqrt(w[k, 0] ** 2 + w[k, 1] ** 2 + w[k, 2] ** 2)
        if wl < 0.3:
            out[k] = gnoise(d[k, 0] * freq, d[k, 1] * freq, d[k, 2] * freq, seed)
            continue
        acc = 0.0
        for q in range(nsteps):
            off = (q - (nsteps - 1) * 0.5) * step
            acc += gnoise((d[k, 0] + w[k, 0] / wl * off) * freq, (d[k, 1] + w[k, 1] / wl * off) * freq,
                          (d[k, 2] + w[k, 2] / wl * off) * freq, seed)
        out[k] = acc / nsteps * 2.2
    return out


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def albedo_map(mapdir, recipe):
    """The ground's linear albedo per map sample, mixed by cause, never by a hard class edge (the
    recipe's orbit.albedo). Each surface has a share from what made it, and each share's edge is
    ragged by noise at several scales, as a sand sheet thins over gravel or a caprock breaks into mesas:
      sand by its depth; rock by the bedded share and its slope; the ranges by their mask; salt by the
      pan; the old sea floor where the sea was and no sand lies; the rest reg. Rock is banded by bed,
      sand deep cores older and redder, wadis paler, high old surfaces varnished."""
    A = recipe["orbit"]["albedo"]
    L = lambda f: np.load(mapdir / f"{f}.npy")  # noqa: E731
    sand, salt, rock, ranges = L("sand"), L("salt"), L("rock"), L("ranges")
    bed, flow, h, slope = L("bed").astype(np.int32), L("flow"), L("height"), L("slope")
    N = sand.shape[1]
    d = cube.grid_dirs(N, np.float32).reshape(-1, 3)
    import noise as nz
    n1 = nz.fbm(d, 60.0, 5, 501).reshape(sand.shape)
    n2 = nz.fbm(d, 240.0, 4, 502).reshape(sand.shape)
    n3 = nz.fbm(d, 15.0, 4, 503).reshape(sand.shape)
    rag = 0.55 * n1 + 0.3 * n2 + 0.15 * n3  # about -0.5..0.5
    east, north = cube.east_north(d.astype(np.float64))
    w3 = (east * L("wind_east").reshape(-1, 1) + north * L("wind_north").reshape(-1, 1)).astype(np.float32)
    S = A["streaks"]
    km = recipe["body"]["radiusKm"]
    stk = streak_field(d, w3, km / S["sizeKm"], S["stepKm"] / km, 9, 611).reshape(sand.shape)
    stk2 = streak_field(d, w3, km / (S["sizeKm"] * 0.3), S["stepKm"] * 0.3 / km, 9, 612).reshape(sand.shape)
    c = lambda k: np.array(A[k], np.float32)  # noqa: E731
    # shares, each with a ragged edge
    f_sand = ss(-0.3, 1.3, (np.log1p(np.maximum(sand, 0)) - np.log1p(3.0)) / (np.log1p(60.0) - np.log1p(3.0)) + 0.7 * rag)
    f_rock = ss(0.25, 0.75, rock + 0.8 * rag) * (1 - 0.7 * f_sand)
    f_mtn = ss(0.2, 0.7, ranges + 0.6 * rag) * (1 - 0.5 * f_sand)
    # a pan's edge wanders with the basin's floor: ragged at every scale, never a drawn outline
    f_salt = ss(0.3, 0.7, salt + 0.35 * n2 + 0.45 * rag) * (1 - f_sand)
    f_sea = ss(0.0, 1.0, L("sea_depth") / A["seaFloorFullM"] + 0.8 * rag) * (1 - f_sand) * (1 - f_salt)
    # rock: banded by bed, light and dark sandstone and shale, and darker where it stands as caprock
    band = (np.sin(bed * 2.399) * 0.5 + 0.5).astype(np.float32)
    rock_c = c("rock")[None, None, None, :] * (1 - A["bedContrast"] + 2 * A["bedContrast"] * band)[..., None]
    rock_c = rock_c * (1 - 0.25 * ss(1.0, 6.0, slope))[..., None] + c("badlands") * (0.25 * ss(1.0, 6.0, slope))[..., None]
    deep = ss(20.0, 150.0, sand + 60 * n1)[..., None]
    sand_c = c("sand") * (1 - deep) + c("oldSand") * deep
    # inside an erg: dune corridors and their troughs along the wind
    sand_c = sand_c * (1 + 0.10 * n1 + A["ergStreak"] * stk2)[..., None]
    # reg: varnished hammada darker, gravel serir lighter, in patches at every scale
    # hammada (varnished rock pavement) on the high flats; serir (gravel) and alluvium on the plains below
    hm = ss(-0.3, 0.5, L("relief") / A["hammadaReliefM"] + 0.35 * n1 + 0.15 * n2)[..., None]
    reg_c = c("serir") * (1 - hm) + c("hammada") * hm
    reg_c = reg_c * (1 + 0.15 * rag + A["regStreak"] * stk * (1 - 0.6 * hm[..., 0]))[..., None]
    wadi = ss(A["wadiLog10"], A["wadiLog10"] + 2.5, flow + 0.6 * n2)[..., None] * 0.6
    reg_c = reg_c * (1 - wadi) + c("alluvium") * wadi
    rock_c = rock_c * (1 - wadi) + c("alluvium") * wadi
    hi = ss(np.quantile(h, 0.6), np.quantile(h, 0.6) + 1500, h)[..., None]
    reg_c = reg_c * (1 - A["varnish"] * hi)
    rock_c = rock_c * (1 - A["varnish"] * hi)
    sea_c = c("seaFloor") * (1 + 0.12 * n1 + 0.1 * n3)[..., None]
    f_bas = ss(0.3, 0.8, L("basalt") + 0.5 * rag) * (1 - 0.8 * f_sand)
    # the uplands: the old high ground, bare rock under desert varnish, dark. Its edge follows the
    # relief's own contours, so it is crisp and intricate, as a plateau's rim is (the canon look from
    # orbit: dark mauve highlands against pale sand basins)
    U = A["uplandsShape"]
    bare = sand < U["sandBelowM"]
    lvl = float(np.quantile(h[bare], 1 - U["share"])) if bare.any() else float(h.max())
    # the uplands are told by the height of the land round a sample, not the sample's own: a canyon a
    # sample or two wide cut into a plateau is still the plateau seen from orbit (one-sample pale threads
    # across the dark uplands, 17 December)
    from scipy.ndimage import uniform_filter
    h_up = np.stack([uniform_filter(h[f], U.get("acrossSamples", 5), mode="nearest") for f in range(h.shape[0])])
    f_up = ss(-1.0, 1.0, (h_up - lvl) / U["edgeM"] + U["edgeNoise"] * rag) * (1 - f_sand)
    up_c = c("uplands")[None, None, None, :] * (1 + U["bandContrast"] * (band - 0.5) + 0.15 * n1)[..., None]
    alb = reg_c
    for f, col in ((f_bas, c("basalt") * (1 + 0.25 * n1)[..., None]), (f_sea, sea_c), (f_rock, rock_c), (f_mtn, c("mountains") * (1 + 0.2 * n1)[..., None]), (f_up, up_c), (f_sand, sand_c), (f_salt, c("salt") * (1 + 0.05 * n1)[..., None])):
        alb = alb * (1 - f[..., None]) + col * f[..., None]
    # mottling: the pale basins are not one colour. Older, redder sand and lag gravel lie in drifts and
    # streaks along the wind, at the scale of tens to hundreds of km (the canon's orange-brown streaks)
    Mo = A["mottleShape"]
    mf = ss(Mo["from"], Mo["to"], 0.6 * n1 + 0.4 * n3 + Mo["streak"] * stk)[..., None] * Mo["amount"] * (1 - f_up[..., None]) * (1 - f_salt[..., None])
    alb = alb * (1 - mf) + c("mottle") * mf
    # thin cloud: a few per cent of the sky in wisps drawn out along the wind, low enough over the
    # ground at this scale to be laid on it (no shadow, no parallax from orbit)
    C = A["clouds"]
    # clustered: a broad field says where the weather is, fine detail breaks it into flecks and wisps
    cl = (nz.fbm(d, C["clusterFreq"], 3, 622) + C["detail"] * nz.fbm(nz.warp(d, C["freq"] * 0.5, C["warp"], 623), C["freq"], C["octaves"], 621)).reshape(sand.shape) + C["streak"] * stk2
    lvlc = float(np.quantile(cl, 1 - C["cover"]))
    f_cl = (C["opacity"] * ss(lvlc - C["soft"], lvlc + C["soft"], cl))[..., None]
    alb = alb * (1 - f_cl) + C["albedo"] * f_cl
    alb = np.clip(alb, 0.02, 0.9).astype(np.float32)
    thin = (1 - ss(10.0, 60.0, sand)).astype(np.float32)  # where streaks show: thin sand over other ground
    return np.ascontiguousarray(np.moveaxis(alb, -1, 0)), thin, np.ascontiguousarray(f_cl[..., 0], dtype=np.float32)


def albedo_cached(mapdir, recipe, cache):
    """albedo_map, kept in a cache folder by what it is made from (the map's meta, the recipe's orbit.albedo and
    radius, this function's source), so frames that change only the light or the air do not remake it."""
    if not cache:
        return albedo_map(mapdir, recipe)
    import hashlib
    import inspect
    key = hashlib.sha1(json.dumps([str(Path(mapdir).resolve()), (Path(mapdir) / "meta.json").read_text(encoding="utf-8"),
                                   recipe["orbit"]["albedo"], recipe["body"]["radiusKm"], inspect.getsource(albedo_map)],
                                  sort_keys=True).encode()).hexdigest()[:16]
    f = Path(cache) / f"albedo-{key}.npz"
    if f.exists():
        z = np.load(f)
        return tuple(np.ascontiguousarray(z[k], dtype=np.float32) for k in ("alb", "thin", "cloud"))
    out = albedo_map(mapdir, recipe)
    Path(cache).mkdir(parents=True, exist_ok=True)
    np.savez(f, alb=out[0].astype(np.float16), thin=out[1].astype(np.float16), cloud=out[2].astype(np.float16))
    return out


def meter_lux(air, E0, table, geo, suns_dir, at, two_stream):
    """The land's meter (sky/camera.py): a level card on the ground at the point the camera looks at, in the light
    there, the suns through the air and the sky's (the two-stream total, which the sky lane's solved sky gives within
    a few per cent: at 45 degrees, 0.79 against 0.82 of the light above the air at 440 nm, 0.95 against 0.97 at
    680), in lux. Without air, the suns' own light on the card."""
    up = at / np.linalg.norm(at)
    fr, bdust = (0.5, (1 - air.g) * 0.5) if two_stream else (1.0, 1.0)
    E = np.zeros_like(air.nm)
    for s_, e0 in zip(suns_dir, E0):
        mu = float(up @ s_)
        if mu <= 0:
            continue
        cm, cd, co = atm._lookup(table, geo, geo[0] + 1.0, mu)
        if cm < 0:
            continue
        E += e0 * mu * np.exp(-(air.sigma_r * cm * fr + (air.sigma_ds * bdust + air.sigma_da) * cd + air.sigma_o * co))
    return float(spectra.spectrum_to_xyz(E, air.nm)[1])


def haze_off(img, clr, aux, share):
    """What the camera's processing takes off: a share of the molecules' haze over the ground (their own light
    and their dimming of the ground's light on its way up), as the true-colour pictures of the Earth from orbit
    are made (NASA's Corrected Reflectance: molecular scattering and ozone taken off, the dust left). The ground
    keeps the light it truly gets, the suns through the whole air and the sky's: the land as it stands, seen
    clear of the molecules between. Where the view grazes the ground (its zenith cosine under 0.35, past about
    70 degrees, where those products stop correcting) the share falls to nothing, so the haze at the limb is
    the air's own and joins the sky past the edge."""
    if share <= 0:
        return img
    mu = aux[..., 1]
    t = np.clip(mu / 0.35, 0, 1)
    w = (share * t * t * (3 - 2 * t) * (aux[..., 0] > 0.5))[..., None]
    return (img * (1 - w) + clr * w).astype(np.float32)


def look(cam, target, roll_up):
    fwd = target - cam
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, roll_up)
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    return fwd, right, up


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("map")
    ap.add_argument("out")
    ap.add_argument("--shot", required=True)
    ap.add_argument("--w", type=int, default=3840)
    ap.add_argument("--h", type=int, default=2160)
    ap.add_argument("--stage", choices=("albedo", "sun", "air"), default="air",
                    help="for measuring what each stage does to colour: the albedo alone under the camera's white at "
                         "normal incidence; the suns with no air; the whole (default)")
    ap.add_argument("--cache", default="", help="a folder to keep the ground's albedo map in between frames")
    ap.add_argument("--aux", action="store_true", help="also write <out>.aux.npy: ground hit, view and sun cosines, cloud share")
    a = ap.parse_args()
    t0 = time.time()
    recipe = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    O = recipe["orbit"]
    shot = O["shots"][a.shot]
    R = recipe["body"]["radiusKm"] * 1000.0
    mapdir = Path(a.map)
    meta = json.loads((mapdir / "meta.json").read_text())
    N = meta["faceSamples"]
    HGT = np.load(mapdir / "height.npy").astype(np.float32)
    ALB, THIN, CLD = albedo_cached(mapdir, recipe, a.cache)
    WE = np.load(mapdir / "wind_east.npy").astype(np.float32)
    WN = np.load(mapdir / "wind_north.npy").astype(np.float32)
    st = O["streaks"]

    # the eye: over (lat, lon) at a height, looking at a point on the ground (lat, lon)
    eye_dir = cube.dir_of_latlon(*shot["eye"][:2])
    cam = eye_dir * (R + shot["eye"][2] * 1000.0)
    target = cube.dir_of_latlon(*shot["at"]) * R
    _, north = cube.east_north(eye_dir[None, :])
    # far off, north up; in a low orbit, the sky up
    fwd, right, up = look(cam, target, north[0] if shot["eye"][2] > 5000 else eye_dir)
    tanh = math.tan(math.radians(shot["hfovDeg"]) / 2)
    tanv = tanh * a.h / a.w

    # the suns: Tatoo I over its sub-solar point, Tatoo II a few degrees from it (the recipe's suns)
    s1 = cube.dir_of_latlon(*shot["subSolar"])
    e1, n1 = cube.east_north(s1[None, :])
    sep = math.radians(shot["sunSeparationDeg"])
    s2 = s1 * math.cos(sep) + e1[0] * math.sin(sep)
    suns_dir = np.array([s1, s2])
    air, E0, suns, about = light_and_air(recipe, a.recipe, R, a.stage)
    lux = np.array([s_["lux"] for s_ in suns])
    bands, geo = air.pack()
    table = atm.column_table(geo)
    wm = band_to_rec709(air.nm)
    P = albedo_basis(air.nm, wm)
    # the camera's own white (what its white balance makes neutral), at the suns' summed illuminance: the light of
    # the measuring stage 'albedo'
    white = np.linalg.solve(camera.white_balance_matrix(O.get("whiteBalanceK", 5500)), np.ones(3))
    white = white / (0.2126 * white[0] + 0.7152 * white[1] + 0.0722 * white[2]) * lux.sum()
    img, clr, aux = render(a.w, a.h, cam, fwd, right, up, tanh, tanv, R, geo[1], geo, table,
                      air.sigma_r, air.sigma_ds, air.sigma_da, air.sigma_o, air.g, suns_dir, E0, wm, P,
                      ALB, HGT, N, O["detailAmp"], O["reliefExag"], O["ambient"],
                      WE, WN, THIN, st["amp"], R / (st["sizeKm"] * 1000.0), st["stepKm"] * 1000.0 / R, CLD,
                      1 if a.stage == "albedo" else 0, white, 1 if (O.get("light") or {}).get("twoStream") else 0)
    img = haze_off(img, clr, aux, (O.get("camera") or {}).get("hazeOff", 0.0) if a.stage == "air" else 0.0)
    # the lane's one camera (sky/camera.py): Daylight white balance, an incident meter for a level card in both
    # suns' light above the air, its tone, sRGB. img is cd/m2
    meter = shot.get("meter", (O.get("camera") or {}).get("meter", "above")) if a.stage != "albedo" else "above"
    level = meter_lux(air, E0, table, geo, suns_dir, cube.dir_of_latlon(*shot["at"]), (O.get("light") or {}).get("twoStream")) \
        if meter == "at" else float(lux.sum())
    srgb, cam_info = camera.develop(img.astype(np.float32), level, white_K=O.get("whiteBalanceK", 5500),
                                    ev_comp=shot.get("evComp", O.get("evComp", 0.0)))
    cam_info.update(meter=meter, levelLux=round(level, 1))
    out = Path(a.out)
    if a.aux:
        np.save(out.with_suffix(".aux.npy"), aux)
    Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(out)
    Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(out.with_suffix(".jpg"), quality=92)
    info = {"shot": a.shot, "stage": a.stage, **shot, "size": [a.w, a.h], "map": str(mapdir.as_posix()), "mapFaceSamples": N, "camera": cam_info,
            "air": about, "suns": suns,
            "seconds": round(time.time() - t0, 1)}
    out.with_suffix(".json").write_text(json.dumps(info, indent=1), encoding="utf-8")
    print(out, f"{time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
