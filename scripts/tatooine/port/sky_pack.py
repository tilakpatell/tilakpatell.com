"""Sky -> browser: the sourced suns, the sky's irradiance and the air tables of one published sky version.

    OMP_NUM_THREADS=4 nice -n 10 C:/Users/tilak/houdini-terrain/venv/Scripts/python.exe scripts/tatooine/port/sky_pack.py
        [--out public/tatooine/port/sky] [--sky <shared>/sky]

Reads sky/current.json's version (sky/<version>/<setting>/{suns.json, dome.exr, aerial-<setting>-<h>m.npz}) and writes
for each setting:

    <out>/<setting>/sky.json         suns (direction, angular radius, rgbLux), meter levels, the 9 SH coefficients of the dome's
                                     radiance (linear Rec.709 cd/m2 per sr), the table list and every layout
    <out>/<setting>/dome.f16         DOME_W x DOME_H x 4 half floats (RGB, 1): the dome lat-long, row 0 the zenith, column 0 north
                                     going clockwise (the convention of aerial.py and apply_aerial.py)
    <out>/<setting>/air-<h>m.f16     the air for a camera <h> metres over the ground, as apply_aerial.py reads it:
                                     inscatter  AZ x EL x D x 4 half floats (RGB, 0), the light the air adds (cd/m2)
                                     transmit   EL x D x 4 half floats (RGB, 1), the share of the land's light that gets through
                                     distances  D floats in metres
                                     (the tables are brought from 256 x 128 to AZ x EL; the transmit is averaged over azimuth,
                                     and its spread across azimuth is written in sky.json as transmitAzSpread)

The browser's twin of apply_aerial.apply is src/tatooine/port/air.js (site-light): L = L_land * T + L_air.
"""

import argparse
import json
import math
import os
from pathlib import Path

import sys

import numpy as np
import OpenEXR
from scipy.ndimage import zoom

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master"))
DOME_W, DOME_H = 512, 256
AZ, EL = 128, 128


def read_exr(path):
    f = OpenEXR.File(str(path))
    ch = f.channels()
    if "RGB" in ch:
        return np.asarray(ch["RGB"].pixels, np.float32)
    return np.stack([np.asarray(ch[c].pixels, np.float32) for c in "RGB"], -1)


def without_suns(a):
    """The dome as the sky alone: the suns' discs overflow the half-float EXR (inf) or burn far above the sky, and the browser
    lights with them as lamps. Those pixels (grown by a few) are filled along their own row of elevation, from the sky on
    either side of the patch (in log radiance): the sky changes least along a row, and a low sun's patch reaches the horizon,
    so a fill from all round (a window's mean, or Laplace) draws the dark ground up into the aureole and leaves a hole in it
    (morning v003's overflow is about 17 degrees across)."""
    from scipy.ndimage import binary_dilation

    finite = np.where(np.isfinite(a), a, 0).astype(np.float64)
    bad = ~np.isfinite(a).all(-1) | (finite.max(-1) > 40000)
    bad = binary_dilation(bad, iterations=8)
    w = bad.shape[1]
    for y in np.nonzero(bad.any(1))[0]:
        row, gap = finite[y], bad[y]
        if gap.all():
            continue
        shift = int(np.argmin(gap))  # roll a good pixel to the front, so the row's patches never wrap
        r, g = np.roll(row, -shift, 0), np.roll(gap, -shift)
        x = np.arange(w)
        xp = np.append(x[~g], w)  # the first pixel again, one turn on
        logs = np.log(np.maximum(r[~g], 1e-6))
        logs = np.vstack([logs, logs[:1]])
        r[g] = np.exp(np.stack([np.interp(x[g], xp, logs[:, c]) for c in range(r.shape[1])], -1))
        finite[y] = np.roll(r, shift, 0)
    return finite.astype(np.float32), int(bad.sum())


def dome_dirs(h, w):
    el = (0.5 - (np.arange(h) + 0.5) / h) * math.pi  # row 0 the zenith
    az = (np.arange(w) + 0.5) / w * 2 * math.pi
    EL_, AZ_ = np.meshgrid(el, az, indexing="ij")
    d = np.stack([np.sin(AZ_) * np.cos(EL_), np.sin(EL_), -np.cos(AZ_) * np.cos(EL_)], -1)  # x east, y up, z = -north
    dw = np.cos(EL_) * (math.pi / h) * (2 * math.pi / w)  # solid angle
    return d, dw


def sh9(rad, d, dw):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    basis = np.stack([
        0.282095 * np.ones_like(x), 0.488603 * y, 0.488603 * z, 0.488603 * x,
        1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y),
    ], -1)
    return np.einsum("hwc,hwk,hw->kc", rad, basis, dw)


HALF_MAX = 65504.0


def f16(a):
    """Half floats, clipped to the largest finite half (a low sun's inscatter near the sun overflows it: inf on the page)."""
    return np.ascontiguousarray(np.clip(a, -HALF_MAX, HALF_MAX).astype("<f2")).tobytes()


def over_half(a):
    return int((np.abs(a) > HALF_MAX).sum())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=None, help="default: <shared>/web/sky/<sky version>")
    ap.add_argument("--sky", default=str(SHARED / "sky"))
    a = ap.parse_args()
    sky = Path(a.sky)
    cur = json.loads((sky / "current.json").read_text())
    root = sky / cur["version"]
    out = Path(a.out) if a.out else web.version_dir("sky", cur["version"])
    meta = json.loads((root / "meta.json").read_text())
    index = {"version": cur["version"], "settings": {}}
    for setting in meta["settings"]:
        src = root / setting
        o = out / setting
        o.mkdir(parents=True, exist_ok=True)
        suns = json.loads((src / "suns.json").read_text())
        dome, n_sun_px = without_suns(read_exr(src / "dome.exr"))
        h, w = dome.shape[:2]
        small = zoom(dome, (DOME_H / h, DOME_W / w, 1), order=1) if (h, w) != (DOME_H, DOME_W) else dome
        d, dw = dome_dirs(h, w)
        coeff = sh9(dome, d, dw)
        rgba = np.concatenate([small, np.ones((DOME_H, DOME_W, 1), np.float32)], -1)
        (o / "dome.f16").write_bytes(f16(rgba))
        tables = {}
        for npz in sorted(src.glob(f"aerial-{setting}-*m.npz")):
            hm = npz.stem[len(f"aerial-{setting}-"):-1]
            z = np.load(npz)
            ins, tr, dist = z["inscatter"], z["transmit"], z["distances"]
            insz = zoom(ins, (EL / ins.shape[0], AZ / ins.shape[1], 1, 1), order=1)  # [EL, AZ, D, 3]
            insz = np.transpose(insz, (1, 0, 2, 3))  # [AZ, EL, D, 3]
            spread = float(np.abs(tr - tr.mean(1, keepdims=True)).max())
            trz = zoom(tr.mean(1), (EL / tr.shape[0], 1, 1), order=1)  # [EL, D, 3]
            blob = (f16(np.concatenate([insz, np.zeros(insz.shape[:-1] + (1,), np.float32)], -1))
                    + f16(np.concatenate([trz, np.ones(trz.shape[:-1] + (1,), np.float32)], -1))
                    + np.asarray(dist, "<f4").tobytes())
            (o / f"air-{hm}m.f16").write_bytes(blob)
            tables[hm] = {"heightM": float(hm), "file": f"air-{hm}m.f16", "distances": int(len(dist)), "farM": float(dist[-1]),
                          "transmitAzSpread": spread, "bytes": len(blob), "inscatterClippedToHalf": over_half(insz)}
        doc = {
            "version": cur["version"], "setting": setting, "suns": suns["suns"], "levelLux": meta["settings"][setting]["levelLux"],
            "skyOnLevelLux": suns.get("skyOnLevelLux"), "sunsOnLevelLux": suns.get("sunsOnLevelLux"), "meterEvComp": suns.get("meterEvComp"),
            "aod550": suns.get("aod550"), "weather": suns.get("weather"),
            "dome": {"file": "dome.f16", "w": DOME_W, "h": DOME_H, "layout": "RGBA half, row 0 zenith, column 0 north, clockwise",
                     "maxCdm2": float(dome.max()), "meanCdm2": float(dome.mean()), "sunPixelsFilled": n_sun_px},
            "sh9": coeff.tolist(), "sh9layout": "radiance cd/m2 per sr, x east, y up, z = -north; real SH l,m = 00, 1-1, 10, 11, 2-2, 2-1, 20, 21, 22 (y, z, x order of the usual graphics basis)",
            "air": {"layout": {"az": AZ, "el": EL, "d": 72}, "order": "inscatter[AZ][EL][D] rgba, transmit[EL][D] rgba, distances[D] float32", "tables": tables},
            "camera": {"whiteBalanceK": 5500},
        }
        (o / "sky.json").write_text(json.dumps(doc, indent=1))
        index["settings"][setting] = {"tables": sorted(tables), "sunsElevationDeg": [s["elevationDeg"] for s in suns["suns"]]}
        print(setting, "tables", sorted(tables), "dome max", float(dome.max()), "az spread", {k: round(v["transmitAzSpread"], 4) for k, v in tables.items()})
    (out / "index.json").write_text(json.dumps(index, indent=1))
    if not a.out:
        web.publish("sky", cur["version"], {"settings": sorted(index["settings"]), "index": "index.json"})


if __name__ == "__main__":
    main()
