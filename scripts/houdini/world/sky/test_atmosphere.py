"""The atmosphere's tests: physics first, then what an Earth sky measures.

Run: <venv python> scripts/houdini/world/sky/test_atmosphere.py
Each check prints its number and fails loudly. The Earth case swaps in our own
sun and a clean desert-margin air, so the model is held to measured skies
before it draws another planet's.
"""
import copy
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import atmosphere as A  # noqa: E402

RECIPE = A.load_recipe(os.path.join(HERE, "..", "recipes", "tatooine", "sky.json"))
FAILS = []


def check(name, value, lo, hi):
    ok = lo <= value <= hi
    print(f"{'ok  ' if ok else 'FAIL'} {name}: {value:.4g} (want {lo:.4g} to {hi:.4g})")
    if not ok:
        FAILS.append(name)


def earth():
    r = copy.deepcopy(RECIPE)
    r["planet"]["radiusM"] = 6371000
    r["suns"] = [{"name": "Sun", "temperatureK": 5772, "angularRadiusDeg": 0.267, "illuminanceAboveAirLux": 128000}]
    r["air"]["dust"]["aod550"] = 0.10
    return r


def test_colour():
    # a 6504 K blackbody is close to D65's white: equal Rec.709 within a few per cent
    nm = np.arange(380, 781, 5.0)
    rgb = A.spectrum_to_rec709(A.planck(nm, 6504), nm)
    rgb = rgb / rgb[1]
    check("6504 K blackbody red/green", rgb[0], 0.93, 1.07)
    check("6504 K blackbody blue/green", rgb[2], 0.93, 1.1)
    # the coarse grid the dome uses gives the same colour as a fine one
    coarse = np.array(RECIPE["dome"]["wavelengthsNm"], dtype=float)
    a = A.spectrum_to_rec709(A.planck(coarse, 4600), coarse)
    b = A.spectrum_to_rec709(A.planck(nm, 4600), nm)
    check("4600 K on the dome's grid, red/blue against 5 nm", (a[0] / a[2]) / (b[0] / b[2]), 0.97, 1.03)


def test_columns():
    sky = A.Sky(RECIPE)
    # overhead: the analytic column of an exponential layer is its scale height
    cm, cd, co = A._lookup(sky.table, sky.geo, sky.geo[0], 1.0)
    check("molecule column overhead / scale height", cm / 8000, 0.99, 1.01)
    check("dust column overhead / scale height", cd / RECIPE["air"]["dust"]["scaleHeightM"], 0.99, 1.01)
    check("ozone column / half-width", co / RECIPE["air"]["ozone"]["halfWidthM"], 0.97, 1.03)
    # on the horizon, Chapman: sqrt(pi R / 2H) H
    R = sky.geo[0]
    cm, cd, co = A._lookup(sky.table, sky.geo, R, 0.0)
    want = math.sqrt(math.pi * R / (2 * 8000)) * 8000
    check("molecule column on the horizon / Chapman", cm / want, 0.97, 1.03)
    # the table read between its samples against the direct integral
    for mu in (0.02, 0.07, 0.3):
        got = A._lookup(sky.table, sky.geo, R + 300.0, mu)[1]
        ref = A._columns(R + 300.0, mu, sky.geo, 4096)[1]
        check(f"dust column at mu={mu} table/integral", got / ref, 0.99, 1.01)


def hemisphere(sky, suns, n_az=96, n_el=48, paths=192, height=0.0):
    """Sky illuminance on level ground (Rec.709, lux) and the zenith's radiance."""
    el = (np.arange(n_el) + 0.5) / n_el * (math.pi / 2)
    az = (np.arange(n_az) + 0.5) / n_az * 2 * math.pi
    AZ, EL = np.meshgrid(az, el)
    d = np.stack([np.sin(AZ) * np.cos(EL), np.sin(EL), -np.cos(AZ) * np.cos(EL)], -1).reshape(-1, 3)
    s, m = sky.radiance(d, suns, height=height, paths=paths)
    rgb = A.spectrum_to_rec709(s + m, sky.nm)
    dw = (math.pi / 2 / n_el) * (2 * math.pi / n_az) * np.cos(EL).reshape(-1)
    e = (rgb * (np.sin(EL).reshape(-1) * dw)[:, None]).sum(0)
    es = (A.spectrum_to_rec709(s, sky.nm) * (np.sin(EL).reshape(-1) * dw)[:, None]).sum(0)
    return e, es


def test_earth():
    r = earth()
    sky = A.Sky(r)
    sun = A.sun_direction(180, 60)[None, :]
    direct = sky.sun_at_ground(sun)[0]
    # measured direct normal illuminance at 60 degrees in clean air: about 95 to 105 klux
    # (Darula and Kittler, CIE 110-1994 and the ISO 15469 clear skies)
    check("Earth, sun at 60 deg: direct normal klux", direct["lux"] / 1000, 90, 110)
    e, es = hemisphere(sky, sun)
    # diffuse horizontal illuminance on a clear day, sun 60 deg, Linke turbidity 3 to 4: 12 to 20 klux
    check("Earth, sun at 60 deg: diffuse horizontal klux", e[1] / 1000, 11, 22)
    check("Earth: higher orders' share of the diffuse light", 1 - es[1] / e[1], 0.2, 0.6)
    # the clear sky's light is blue: more blue than red
    # dusty desert air (AOD 0.12, AERONET dust absorbing in the blue): the research's model gives B/R 1.1 at
    # 30 deg from a 60 deg sun with AOD 0.12 and 3.2 in clean air (sources/light-and-colour.json)
    check("Earth: sky light blue/red", e[2] / e[0], 1.1, 3.0)
    # the air takes blue out of the beam: at 60 degrees (air mass 1.15) the blue/red of the
    # sun against its blackbody is exp(-1.15 x (tau440 - tau680)), tau the Rayleigh and dust
    # depths, 0.268 + 0.108 against 0.045 + 0.093: about 0.76 at those two lines, a little
    # nearer 1 in the broad Rec.709 channels
    bb = A.spectrum_to_rec709(sky.e0[0], sky.nm)
    c = direct["rgb"]
    check("Earth: the sun at 60 deg, blue/red against its blackbody", (c[2] / c[0]) / (bb[2] / bb[0]), 0.74, 0.86)
    # zenith luminance of a clear sky, sun 60 deg: 3 to 8 kcd/m2 (CIE 110)
    zen_s, zen_m = sky.radiance(np.array([[0.0, 1.0, 0.0]]), sun, paths=4096)
    zen = A.spectrum_to_xyz(zen_s + zen_m, sky.nm)[0, 1]
    check("Earth: zenith kcd/m2", zen / 1000, 2, 8)
    # a low sun reddens: at 4 degrees (air mass 12.4, Kasten and Young 1989) the same
    # difference gives exp(-12.4 x 0.238) = 0.05, so red/blue about 20 times its blackbody's
    low = sky.sun_at_ground(A.sun_direction(270, 4)[None, :])[0]["rgb"]
    check("Earth: the sun at 4 deg, red/blue against its blackbody", (low[0] / low[2]) / (bb[0] / bb[2]), 9, 30)


def test_tatooine():
    sky = A.Sky(RECIPE)
    for name in ("morning", "noon", "sunset"):
        suns = A.setting_suns(RECIPE, name)
        el = [math.degrees(math.asin(d[1])) for d in suns]
        want = RECIPE["settings"][name]["sunElevationDeg"]
        check(f"{name}: Tatoo I elevation", el[0], want - 0.5, want + 0.5)
        sep = math.degrees(math.acos(float(np.clip(suns[0] @ suns[1], -1, 1))))
        want = RECIPE["binary"]["separationDeg"]
        check(f"{name}: the suns apart, deg", sep, want - 0.1, want + 0.1)
        if name == "sunset":
            check("sunset: Tatoo II lower than Tatoo I", el[0] - el[1], 0.3, 3.0)


if __name__ == "__main__":
    test_colour()
    test_columns()
    test_tatooine()
    test_earth()
    if FAILS:
        print(f"{len(FAILS)} failed: {FAILS}")
        sys.exit(1)
    print("all passed")
