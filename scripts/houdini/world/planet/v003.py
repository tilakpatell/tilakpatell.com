"""Map v003's tile codec: how every channel is written, read and coarsened, and the fixtures that pin it.

    python v003.py fixtures --out <master>/planet/map/v003-fixtures.json
    python v003.py check                         (round-trips and the rules below, exit 1 on a failure)

The schema is planet/map/v003-schema.md; this file is its executable form. Ground (Houdini), the site's worker
and mgr-planet's audit decode the same bytes with the same rules, so the rules live in one place.

DATA IMAGES. Every .png is RGBA8 data, never a picture: written with no gAMA, sRGB, iCCP or cHRM chunk, read as
raw unpremultiplied bytes with no colour conversion and no premultiplied alpha. Albedo alone carries a transfer
function: linear reflectance stored with the sRGB encoding curve (decode with srgb_to_linear, explicitly).

CATEGORICAL CHANNELS (orchestrator's board rule, 18 Dec 07:40 UTC). Physics class (e.png alpha) and area id
(a.png alpha) are stored as id + 1, so the byte 0 means missing. Physics ids 0..6 are tat-physics' MATERIALS order
(sand, dune_sand, gravel, hardpan, salt_crust, mud, rock); area ids 0..6 are AREAS below. A byte of 0 or above 7 is
rejected (decode raises). They are never interpolated, filtered or averaged: a reader takes the nearest sample.
A coarser level takes the 2 x 2 mode of its children; a tie goes to the lowest valid id; a missing or unknown child
fails publication (coarsen raises). Continuous channels are coarsened on their own (box mean of the decoded values:
metres, 0..1 fractions, linear albedo, m/s), never with the categorical ones.

LEVELS. Level L has 256 * 2^L samples a face in tiles of 256 x 256. A coarse tile's 2 x 2 children are tiles
(2tj..2tj+1, 2ti..2ti+1) of the same face at L + 1: a coarse sample never mixes faces. Sample (i, j) of a level
is cell-centred: s = -1 + (2i + 1)/N, t = -1 + (2j + 1)/N, row 0 at t = -1 (cube.py).
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402

TILE = 256
HEIGHT_MIN_M = -1000.0
HEIGHT_STEP_M = 0.1
WIND_STEP_MS = 0.25
SAND_STEP_M = 1.0
FLOW_LOG10_MAX = 12.0
BED_P_MIN_M = -1000.0
BED_P_STEP_M = 0.05
COVER_T_STEP_M = 0.05
AGE_LOG10_MIN = 1.0
AGE_LOG10_MAX = 6.0
PHYSICS = ["sand", "dune_sand", "gravel", "hardpan", "salt_crust", "mud", "rock"]   # tat-physics MATERIALS
AREAS = ["erg", "jundland", "mesas", "chott", "flats", "ranges", "canyons"]          # landform.py's areas
FILES = {
    "h.bin": ["height"],
    "m.png": ["rock", "sand", "salt", "gravel"],
    "n.png": ["talus", "pavement", "silt", "deposit"],
    "v.png": ["varnish", "fresh", "ledge", "flow"],
    "w.png": ["wind1_east", "wind1_north", "wind2_east", "wind2_north"],
    "a.png": ["albedo_r", "albedo_g", "albedo_b", "area"],
    "e.png": ["wear_dust", "wear_streak", "wear_drift", "physics"],
    "x.png": ["sand_depth", "stones", "boulders", "plants"],
}
GEOMORPH_FILES = {
    "p.bin": ["bed_p"],
    "g.png": ["cover_t", "fluvial_fl", "exposure_age", "drained_a"],
}
CATEGORICAL = {"area": AREAS, "physics": PHYSICS}


class Invalid(ValueError):
    """A byte or a child that the rules refuse: publication must stop."""


# ---------------------------------------------------------------- continuous channels

def encode_height(h):
    v = np.rint((np.asarray(h, np.float64) - HEIGHT_MIN_M) / HEIGHT_STEP_M)
    if not np.all(np.isfinite(v)) or v.min() < 0 or v.max() > 65535:
        raise Invalid("height outside the uint16 range or not finite")
    return v.astype("<u2")


def decode_height(v):
    return HEIGHT_MIN_M + np.asarray(v, np.float64) * HEIGHT_STEP_M


def encode_unit(x):
    x = np.asarray(x, np.float64)
    if not np.all(np.isfinite(x)):
        raise Invalid("fraction not finite")
    return np.rint(np.clip(x, 0.0, 1.0) * 255.0).astype(np.uint8)


def decode_unit(v):
    return np.asarray(v, np.float64) / 255.0


def encode_wind(ms):
    return np.clip(np.rint(np.asarray(ms, np.float64) / WIND_STEP_MS) + 128, 0, 255).astype(np.uint8)


def decode_wind(v):
    return (np.asarray(v, np.float64) - 128.0) * WIND_STEP_MS


def encode_flow(area_m2):
    return encode_unit(np.log10(np.maximum(np.asarray(area_m2, np.float64), 1.0)) / FLOW_LOG10_MAX)


def decode_flow(v):
    return 10.0 ** (decode_unit(v) * FLOW_LOG10_MAX)


def encode_sand(m):
    return np.clip(np.rint(np.asarray(m, np.float64) / SAND_STEP_M), 0, 255).astype(np.uint8)


def decode_sand(v):
    return np.asarray(v, np.float64) * SAND_STEP_M


def encode_bed_p(p):
    """Bed coordinate p = z*cos(dip) + q(x,y) as uint16 at 0.05 m quantum (-1000..+2276.75 m)."""
    p = np.asarray(p, np.float64)
    if not np.all(np.isfinite(p)):
        raise Invalid("bed_p not finite")
    v = np.clip(np.rint((p - BED_P_MIN_M) / BED_P_STEP_M), 0, 65535)
    return v.astype("<u2")


def decode_bed_p(v):
    return BED_P_MIN_M + np.asarray(v, np.float64) * BED_P_STEP_M


def encode_cover_t(t):
    """Loose regolith/talus/alluvium cover thickness T as uint8 at 0.05 m quantum (0..12.75 m)."""
    t = np.asarray(t, np.float64)
    if not np.all(np.isfinite(t)):
        raise Invalid("cover_t not finite")
    return np.clip(np.rint(t / COVER_T_STEP_M), 0, 255).astype(np.uint8)


def decode_cover_t(v):
    return np.asarray(v, np.float64) * COVER_T_STEP_M


def encode_age(age_yr):
    """Surface exposure age (years) as log10 uint8 over [10^1 .. 10^6 yr]."""
    a = np.asarray(age_yr, np.float64)
    if not np.all(np.isfinite(a)):
        raise Invalid("exposure_age not finite")
    u = (np.log10(np.maximum(a, 10.0 ** AGE_LOG10_MIN)) - AGE_LOG10_MIN) / (AGE_LOG10_MAX - AGE_LOG10_MIN)
    return encode_unit(u)


def decode_age(v):
    return 10.0 ** (AGE_LOG10_MIN + decode_unit(v) * (AGE_LOG10_MAX - AGE_LOG10_MIN))


def linear_to_srgb(x):
    x = np.clip(np.asarray(x, np.float64), 0.0, 1.0)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def srgb_to_linear(y):
    y = np.asarray(y, np.float64)
    return np.where(y <= 0.04045, y / 12.92, np.power((y + 0.055) / 1.055, 2.4))


def encode_albedo(lin):
    return encode_unit(linear_to_srgb(lin))


def decode_albedo(v):
    return srgb_to_linear(decode_unit(v))


# ---------------------------------------------------------------- categorical channels

def encode_class(ids, n):
    """ids 0..n-1 (int), -1 for missing -> bytes id + 1, 0 for missing."""
    ids = np.asarray(ids)
    if ids.dtype.kind not in "iu":
        raise Invalid("class ids must be integers")
    if np.any((ids < -1) | (ids >= n)):
        raise Invalid(f"class id outside -1..{n - 1}")
    return (ids + 1).astype(np.uint8)


def decode_class(v, n, allow_missing=False):
    """bytes -> ids 0..n-1. A 0 (missing) raises unless allow_missing (then -1); above n always raises."""
    v = np.asarray(v)
    if np.any(v > n):
        raise Invalid(f"class byte above {n}")
    if np.any(v == 0) and not allow_missing:
        raise Invalid("class byte 0 (missing)")
    return v.astype(np.int16) - 1


def coarsen_class(v, n):
    """(2H, 2W) bytes 1..n -> (H, W) bytes: the 2 x 2 mode, a tie to the lowest id; any 0 or > n raises."""
    v = np.asarray(v)
    if v.ndim != 2 or v.shape[0] % 2 or v.shape[1] % 2:
        raise Invalid("coarsen needs an even 2-D array")
    if np.any((v == 0) | (v > n)):
        raise Invalid("a missing or unknown child: publication fails")
    H, W = v.shape[0] // 2, v.shape[1] // 2
    q = v.reshape(H, 2, W, 2).transpose(0, 2, 1, 3).reshape(H, W, 4)
    counts = np.stack([(q == k).sum(-1) for k in range(1, n + 1)], -1)     # (H, W, n), index k-1
    return (np.argmax(counts, -1) + 1).astype(np.uint8)                      # argmax takes the first (lowest) on ties


def coarsen_mean(x):
    x = np.asarray(x, np.float64)
    H, W = x.shape[0] // 2, x.shape[1] // 2
    return x[:2 * H, :2 * W].reshape(H, 2, W, 2, *x.shape[2:]).mean(axis=(1, 3))


# ---------------------------------------------------------------- tiles

def write_png(path, rgba):
    from PIL import Image
    a = np.ascontiguousarray(np.asarray(rgba, np.uint8))
    if a.shape != (TILE, TILE, 4):
        raise Invalid(f"tile must be {TILE}x{TILE}x4")
    Image.fromarray(a, "RGBA").save(path, optimize=False)                     # PIL writes no colour chunks here


def read_png(path):
    from PIL import Image
    im = Image.open(path)
    if im.mode != "RGBA":
        raise Invalid(f"{path}: mode {im.mode}, want RGBA")
    for k in ("gamma", "srgb", "icc_profile", "chromaticity"):
        if k in im.info:
            raise Invalid(f"{path}: colour chunk {k}")
    return np.asarray(im, np.uint8)


def tile_name(L, face, tj, ti, kind):
    return f"tiles/{L}/{face}/{tj}_{ti}.{kind}"


def children(L, face, tj, ti):
    return [(L + 1, face, 2 * tj + a, 2 * ti + b) for a in (0, 1) for b in (0, 1)]


# ---------------------------------------------------------------- fixtures

def fixtures():
    out = {"what": "map v003 codec fixtures (scripts/houdini/world/planet/v003.py): readers must reproduce every case",
           "rules": __doc__.split("CATEGORICAL CHANNELS")[1].split("LEVELS.")[0].strip(),
           "constants": dict(TILE=TILE, HEIGHT_MIN_M=HEIGHT_MIN_M, HEIGHT_STEP_M=HEIGHT_STEP_M, WIND_STEP_MS=WIND_STEP_MS,
                             SAND_STEP_M=SAND_STEP_M, FLOW_LOG10_MAX=FLOW_LOG10_MAX, PHYSICS=PHYSICS, AREAS=AREAS, FILES=FILES)}
    n = len(PHYSICS)
    cases = []
    for name, block in [("all one", [[3, 3], [3, 3]]), ("three to one", [[5, 5], [5, 2]]), ("two-two tie -> lowest", [[7, 2], [2, 7]]),
                        ("four different -> lowest", [[6, 4], [1, 7]]), ("two-one-one", [[4, 6], [6, 1]]),
                        ("tie of rock and sand -> sand", [[7, 1], [7, 1]])]:
        cases.append(dict(case=name, children=block, coarse=int(coarsen_class(np.array(block, np.uint8), n)[0, 0])))
    for name, block in [("missing child", [[3, 0], [3, 3]]), ("unknown child", [[3, 8], [3, 3]])]:
        try:
            coarsen_class(np.array(block, np.uint8), n)
            res = "accepted (wrong)"
        except Invalid:
            res = "fail publication"
        cases.append(dict(case=name, children=block, coarse=res))
    out["coarsenClass"] = cases
    out["decodeClass"] = [dict(byte=b, id=(b - 1 if 1 <= b <= n else "reject")) for b in (0, 1, 2, 7, 8, 255)]
    out["encodeClass"] = [dict(id=i, byte=int(encode_class(np.array([i]), n)[0])) for i in (-1, 0, 6)]
    hs = [-1000.0, -0.05, 0.0, 74.04, 1374.26, 5553.5]
    out["height"] = [dict(m=h, u16=int(encode_height([h])[0]), back=round(float(decode_height(encode_height([h]))[0]), 4)) for h in hs]
    out["wind"] = [dict(ms=w, byte=int(encode_wind([w])[0]), back=float(decode_wind(encode_wind([w]))[0])) for w in (-32.0, -6.8, 0.0, 6.0, 31.75, 40.0)]
    out["albedo"] = [dict(linear=a, byte=int(encode_albedo([a])[0]), back=round(float(decode_albedo(encode_albedo([a]))[0]), 6))
                     for a in (0.0, 0.0031308, 0.05, 0.18, 0.37, 0.5, 1.0)]
    out["flow"] = [dict(m2=a, byte=int(encode_flow([a])[0])) for a in (1.0, 62500.0, 1e8, 1e12)]
    # cube boundaries: for every edge, the last cell of a face and the cell across, at L7, with their directions
    N = TILE * 2 ** 7
    c0 = cube.centres(N)
    edge = []
    for f in range(6):
        for (name, i, j) in (("s=+1 edge", N - 1, N // 2), ("s=-1 edge", 0, N // 2), ("t=+1 edge", N // 2, N - 1), ("t=-1 edge", N // 2, 0)):
            d = cube.dirs_of(f, np.array([c0[i]]), np.array([c0[j]]))
            step = {"s=+1 edge": (2.0 / N, 0), "s=-1 edge": (-2.0 / N, 0), "t=+1 edge": (0, 2.0 / N), "t=-1 edge": (0, -2.0 / N)}[name]
            d2 = cube.dirs_of(f, np.array([c0[i] + step[0]]), np.array([c0[j] + step[1]]))
            g2 = int(cube.index_of(d2, N)[0])
            f2, r = divmod(g2, N * N)
            j2, i2 = divmod(r, N)
            la, lo = (float(np.ravel(v)[0]) for v in cube.latlon_of_dirs(d))
            la2, lo2 = (float(np.ravel(v)[0]) for v in cube.latlon_of_dirs(cube.dirs_of(f2, np.array([c0[i2]]), np.array([c0[j2]]))))
            edge.append(dict(level=7, face=f, i=int(i), j=int(j), edge=name, lat=round(la, 6), lon=round(lo, 6),
                             across=dict(face=int(f2), i=int(i2), j=int(j2), lat=round(la2, 6), lon=round(lo2, 6)),
                             tile=tile_name(7, f, j // TILE, i // TILE, "h.bin"), tileAcross=tile_name(7, int(f2), j2 // TILE, i2 // TILE, "h.bin")))
    out["cubeEdges"] = edge
    out["children"] = dict(of=[3, 0, 5, 9], are=[list(c) for c in children(3, 0, 5, 9)])
    return out


def check():
    n = len(PHYSICS)
    rng = np.random.default_rng(1977)
    ids = rng.integers(-1, n, (TILE, TILE))
    assert np.array_equal(decode_class(encode_class(ids, n), n, allow_missing=True), ids)
    for bad in (0, 8):
        try:
            decode_class(np.array([bad], np.uint8), n)
            raise AssertionError(f"byte {bad} accepted")
        except Invalid:
            pass
    assert coarsen_class(np.array([[7, 2], [2, 7]], np.uint8), n)[0, 0] == 2
    assert coarsen_class(np.array([[6, 4], [1, 7]], np.uint8), n)[0, 0] == 1
    h = rng.uniform(-999, 5553, 1000)
    assert np.max(np.abs(decode_height(encode_height(h)) - h)) <= HEIGHT_STEP_M / 2 + 1e-9
    bp = rng.uniform(-500, 1800, 1000)
    assert np.max(np.abs(decode_bed_p(encode_bed_p(bp)) - bp)) <= BED_P_STEP_M / 2 + 1e-9
    ct = rng.uniform(0, 12.7, 1000)
    assert np.max(np.abs(decode_cover_t(encode_cover_t(ct)) - ct)) <= COVER_T_STEP_M / 2 + 1e-9
    ag = 10.0 ** rng.uniform(AGE_LOG10_MIN, AGE_LOG10_MAX, 1000)
    assert np.max(np.abs(np.log10(decode_age(encode_age(ag))) - np.log10(ag))) <= (AGE_LOG10_MAX - AGE_LOG10_MIN) / 510 + 1e-9
    a = rng.uniform(0, 1, 1000)
    assert np.max(np.abs(decode_albedo(encode_albedo(a)) - a)) < 0.01
    import tempfile
    import os
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "t.png")
        px = rng.integers(0, 256, (TILE, TILE, 4)).astype(np.uint8)
        px[..., 3] = 0                                                           # alpha 0 must survive raw (no premultiply)
        write_png(p, px)
        assert np.array_equal(read_png(p), px)
    print("v003 codec: all checks pass")


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    f = sp.add_parser("fixtures")
    f.add_argument("--out", required=True)
    sp.add_parser("check")
    a = ap.parse_args()
    if a.cmd == "check":
        check()
    else:
        Path(a.out).write_text(json.dumps(fixtures(), indent=1) + "\n", encoding="utf-8")
        print("wrote", a.out)


if __name__ == "__main__":
    main()
