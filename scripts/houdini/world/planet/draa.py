"""Tatooine's megadunes (draa) as phasor noise on the sphere: long ridges that run on unbroken for tens to hundreds
of kilometres, bend with the sand's drift and fork where two ridges meet, as the Namib's and the Rub' al Khali's
do from orbit. A pure function of the unit direction; no chart, so no seam.

    python draa.py sheet --out DIR [--px 640]      the Dune Sea and a far erg at 400 km, 100 km, 10 km and 2 km
Numbers: scripts/houdini/world/recipes/tatooine/dunes.json "draa". Checks: test_draa.py.

WHY
  dunes v001's draa are Werner tori (25.6 km periods) read hex-tiled, each hex (9 to 10 km) turned by its own
  jitter. Up close they are right; from orbit every ridge stops at a hex's edge, so a sand sea reads as speckle
  (M/planet/work/dunes-sheet-3/mixed-400km.png), where the Namib's linear draa run 100 km and more. Werner's
  model needs the whole field to grow ridges that long; phasor noise (Tricard, Efremov, Zanni, Neyret, Martinez
  and Lefebvre 2019, "Procedural phasor noise", ACM TOG 38(4)) gives them at once, from position.

THE FIELD
  P = R d (metres). Kernels: in each cell (i, j, k) of a cubic lattice of cellM (= cellShare x acrossM) one
  point q = cellM ((i, j, k) + u), u and a phase phi from an integer hash of (i, j, k, seed); only cells within
  reach of P count. With omega = (2 pi / lambda(P)) n(P), n a unit vector on the ground at P across the stripes
  and a(P) one along them, D = P - q:
        G(P) = sum_q exp(-pi ((a.D)^2 / alongM^2 + (|D|^2 - (a.D)^2) / acrossM^2)) exp(i (omega . D + phi))
  (3D distances: a shell of kernels about the sphere, so the surface sees them evenly). The window is longer
  along the stripes than across them, so a ridge runs on for several alongM before two cancel into a fork. The phase
  theta = arg G is a field of parallel stripes lambda apart across n, bending as n bends, broken only where
  |G| -> 0: there two ridges join (a Y) or one ends, as linear draa do. Each stripe profile is a function of theta:
        linear      tri = 1 - |theta| / pi; h = (max(tri - floor, 0) / (1 - floor))^sharp   crests along the drift
        transverse  u = (theta + pi) / 2 pi; up over stossShare, down over the rest; crests across the drift,
                    the steep side downwind
        star        three linear fields with n turned 0, 60 and 120 degrees: s = (tri1 + tri2 + tri3) / 3,
                    h = (max(s - floor, 0) / (1 - floor))^sharp: peaks where the three cross, arms between
  Near |G| = 0 the profile is eased to its mean (defectShare of the mean |G|), so a fork is a saddle, not a spike.
  Height: each kind's heightM x the kind's weight (dunes.kind_weights' draa kinds: Fryberger and Dean's regime x
  the sand's depth), so where the sand is shallow there are no draa; lambda = wavelengthM x (spacingFromSupply
  at supply 0 .. 1) x (1 + spacingWobble x fbm at wobbleM). Read finer than about a quarter wavelength the ridges
  are kept; coarser they fade to their mean (aliasM), so a far view is never a moire.

OUT (per point): h (metres over the floor), slope (tan of the steepest draa slope, for dunes_at's limit),
  bare (0..1: the corridor between ridges, dark lag and gravel), crest (0..1: near a ridge's top), weight (the
  draa kinds' weight, 0..1), href (the draa's P99 height there: dunes_at's ride scale, as a torus's h99M).
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cube  # noqa: E402

RECIPE = HERE.parent / "recipes" / "tatooine" / "dunes.json"
KINDS = ("linear_draa", "transverse_draa", "star_draa")


def log(*a):
    print(time.strftime("[%H:%M:%S]"), *a, flush=True)


def settings(recipe_dunes=None):
    if recipe_dunes is None:
        recipe_dunes = json.loads(RECIPE.read_text(encoding="utf-8"))
    return recipe_dunes["draa"]


@njit(inline="always")
def _mix(h):
    h = (h ^ (h >> 16)) & 0xFFFFFFFF
    h = (h * 0x7FEB352D) & 0xFFFFFFFF
    h = (h ^ (h >> 15)) & 0xFFFFFFFF
    h = (h * 0x846CA68B) & 0xFFFFFFFF
    return (h ^ (h >> 16)) & 0xFFFFFFFF


@njit(inline="always")
def _cellhash(i, j, k, s):
    h = ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (s * 2654435761)) & 0xFFFFFFFF
    return _mix(h)


@njit(parallel=True, cache=True)
def phasor(P, nvec, avec, lam, cellm, bpar, bperp, seed, out_re, out_im):
    """G(P) for points P (n, 3) metres, unit ground vectors nvec (n, 3) (across the stripes) and avec (n, 3)
    (along them) and wavelengths lam (n,): its real and imaginary parts. Kernels on a cubic lattice of cellm, one
    a cell; window exp(-pi (a.D^2 / bpar^2 + (|D|^2 - a.D^2) / bperp^2)), cut at 1.6 of each: elongated along the
    stripes, so a ridge runs on for several bpar before two cancel into a fork."""
    n = P.shape[0]
    for p in prange(n):
        px, py, pz = P[p, 0], P[p, 1], P[p, 2]
        w = 2.0 * math.pi / lam[p]
        ox, oy, oz = w * nvec[p, 0], w * nvec[p, 1], w * nvec[p, 2]
        ax, ay, az = avec[p, 0], avec[p, 1], avec[p, 2]
        d2 = bpar * bpar - bperp * bperp
        ex = 1.6 * math.sqrt(bperp * bperp + d2 * ax * ax)
        ey = 1.6 * math.sqrt(bperp * bperp + d2 * ay * ay)
        ez = 1.6 * math.sqrt(bperp * bperp + d2 * az * az)
        i0 = int(math.floor((px - ex) / cellm))
        i1 = int(math.floor((px + ex) / cellm))
        j0 = int(math.floor((py - ey) / cellm))
        j1 = int(math.floor((py + ey) / cellm))
        k0 = int(math.floor((pz - ez) / cellm))
        k1 = int(math.floor((pz + ez) / cellm))
        rpar2 = (1.6 * bpar) ** 2
        rperp2 = (1.6 * bperp) ** 2
        # the stripes' window reaches 1.6 bperp off the ground at most: skip lattice cells further off the sphere
        rr = math.sqrt(px * px + py * py + pz * pz)
        ux, uy, uz = px / rr, py / rr, pz / rr
        off = 1.6 * bperp + 0.87 * cellm
        re = 0.0
        im = 0.0
        for i in range(i0, i1 + 1):
            cx = (i + 0.5) * cellm - px
            for j in range(j0, j1 + 1):
                cy = (j + 0.5) * cellm - py
                for k in range(k0, k1 + 1):
                    cz = (k + 0.5) * cellm - pz
                    if abs(cx * ux + cy * uy + cz * uz) > off:
                        continue
                    h = _cellhash(i, j, k, seed)
                    qx = (i + _mix(h + 1) / 4294967296.0) * cellm
                    qy = (j + _mix(h + 2) / 4294967296.0) * cellm
                    qz = (k + _mix(h + 3) / 4294967296.0) * cellm
                    dx, dy, dz = px - qx, py - qy, pz - qz
                    dpar = dx * ax + dy * ay + dz * az
                    dp2 = dpar * dpar
                    if dp2 > rpar2:
                        continue
                    dq2 = dx * dx + dy * dy + dz * dz - dp2
                    if dq2 > rperp2:
                        continue
                    g = math.exp(-math.pi * (dp2 / (bpar * bpar) + dq2 / (bperp * bperp)))
                    ph = ox * dx + oy * dy + oz * dz + 2.0 * math.pi * (_mix(h + 4) / 4294967296.0)
                    re += g * math.cos(ph)
                    im += g * math.sin(ph)
        out_re[p] = re
        out_im[p] = im


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _ground_vecs(d, toward_deg):
    """Unit vectors on the ground at d: along the drift (t) and across it (c), from the true bearing."""
    E, N = cube.east_north(d)
    a = np.radians(toward_deg)[:, None]
    t = np.sin(a) * E + np.cos(a) * N
    c = np.cos(a) * E - np.sin(a) * N
    return t, c


def _turn(t, c, deg):
    a = math.radians(deg)
    return math.cos(a) * t + math.sin(a) * c


def field(d, cell, toward, weights, supply, R, S, noise_mod=None):
    """The draa at unit directions d (n, 3): dict(h, slope, bare, crest) (n,). toward: the drift's true bearing
    (degrees, n); weights: dunes.kind_weights' dict (its draa kinds used); supply: 0..1 (n); cell: the read's
    footprint in metres (scalar or n); S: settings() (dunes.json draa)."""
    d = np.ascontiguousarray(np.asarray(d, np.float64).reshape(-1, 3))
    n = d.shape[0]
    toward = np.broadcast_to(np.asarray(toward, np.float64), (n,))
    sup = np.clip(np.broadcast_to(np.asarray(supply, np.float64), (n,)), 0, 1)
    cell = np.broadcast_to(np.asarray(cell, np.float64), (n,))
    P = d * R
    t, c = _ground_vecs(d, toward)
    if noise_mod is None:
        import noise as noise_mod
    wob = noise_mod.fbm(d, R / S["wobbleM"], 3, S["seed"] + 7).astype(np.float64) / 0.29
    out_h = np.zeros(n)
    out_s = np.zeros(n)
    bare = np.zeros(n)
    crest = np.zeros(n)
    wsum = np.zeros(n)
    href = np.zeros(n)
    for kname in KINDS:
        K = S["kinds"][kname]
        w = np.asarray(weights.get(kname, 0.0), np.float64).reshape(-1) if np.ndim(weights.get(kname, 0.0)) else \
            np.full(n, float(weights.get(kname, 0.0)))
        w = np.broadcast_to(w, (n,))
        if not np.any(w > 1e-4):
            continue
        sp = K["spacingFromSupply"]
        lam = K["wavelengthM"] * (sp[0] + (sp[1] - sp[0]) * sup) * (1 + S["spacingWobble"] * np.clip(wob, -1, 1))
        bpar, bperp = K["alongM"], K["acrossM"]
        cellm = S["cellShare"] * bperp
        if kname == "star_draa":
            turns = (0.0, 60.0, 120.0)
        elif kname == "linear_draa":
            turns = (90.0,)
        else:
            turns = (0.0,)
        tris = []
        mags = []
        for m, deg in enumerate(turns):
            nv = np.ascontiguousarray(_turn(t, c, deg))
            av = np.ascontiguousarray(_turn(t, c, deg + 90.0))
            re, im = np.empty(n), np.empty(n)
            phasor(P, nv, av, lam, cellm, bpar, bperp, int(K["seed"]) + 101 * m, re, im)
            th = np.arctan2(im, re)
            mags.append(np.hypot(re, im))
            tris.append(th)
        fl, sh = K["floor"], K["sharp"]
        if kname == "transverse_draa":
            u = (tris[0] + np.pi) / (2 * np.pi)
            a = K["stossShare"]
            prof = np.where(u < a, u / a, (1 - u) / (1 - a))
            prof = ss(0, 1, prof)
        else:
            tri = sum(1 - np.abs(th) / np.pi for th in tris) / len(tris)
            prof = tri
        prof = (np.maximum(prof - fl, 0) / (1 - fl)) ** sh
        mean = float(K["profileMean"])
        mag = sum(mags) / len(mags)
        ease = ss(0, S["defectShare"] * S["meanMag"], mag)
        prof = mean + (prof - mean) * ease
        alias = ss(S["aliasFrom"] * lam, S["aliasTo"] * lam, cell)
        prof_a = prof + (mean - prof) * alias
        H = K["heightM"] * ss(*S["heightFromSupply"], sup)
        out_h += w * H * prof_a
        href += w * H * K["profileP99"]
        bare += w * ((1 - ss(0.02, K["bareBelow"], prof)) * (1 - alias) + K["bareMean"] * alias)
        crest += w * ss(0.75, 0.95, prof) * (1 - alias)
        # the steepest slope, for dunes_at's limit: H x |d prof / d x| at most, from the profile's own steepness
        out_s += w * (H / lam) * K["slopeK"] * (1 - alias)
        wsum += w
    has = wsum > 1e-9
    wn = np.where(has, wsum, 1.0)
    return {"h": out_h, "slope": out_s / wn * np.clip(wsum, 0, 1), "bare": np.where(has, bare / wn, 0.0),
            "crest": np.where(has, crest / wn, 0.0), "weight": np.clip(wsum, 0, 1),
            "href": np.where(has, href / wn, 1.0)}


# ------------------------------------------------------------------------------------------- the sheet
SITES = {"Dune Sea": (35.28912, 8.38646), "far erg": (39.719, 145.884)}
VIEWS = [(400000.0, "400 km"), (100000.0, "100 km"), (10000.0, "10 km"), (2000.0, "2 km")]


def picture(h, bare, crest, cell, sun_from_deg, sun_el_deg=12.0):
    """Low-sun look on a grid (row 0 south), as dunes.picture: sand, darker lag between the ridges, paler crests."""
    import dunes
    gz, gx = np.gradient(h, cell)
    a, e = math.radians(sun_from_deg), math.radians(sun_el_deg)
    L = np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
    nrm = np.stack([-gx, -gz, np.ones_like(h)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    lam = np.clip(nrm @ L, 0, 1)
    alb = dunes.SAND[None, None] * (1 - bare[..., None]) + dunes.LAG[None, None] * bare[..., None]
    alb = alb * (1 - 0.5 * crest[..., None]) + dunes.CREST[None, None] * 0.5 * crest[..., None]
    rgb = np.clip(alb * (0.22 + 1.9 * lam[..., None]), 0, 1) ** (1 / 2.2)
    return (rgb[::-1] * 255).astype(np.uint8)


def cmd_sheet(a):
    from PIL import Image
    import dunes
    import dunefield as DF
    S = settings()
    inputs = DF.PlanetInputs(input_band=DF.settings()["inputBandTexels"])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    stats = {"what": "draa.py sheet: phasor draa at four heights, low sun", "settings": S, "views": {}}
    rows = []
    for name, (lat, lon) in SITES.items():
        tiles = []
        for width, lab in VIEWS:
            t0 = time.time()
            dd, cell = DF.window(lat, lon, width, a.px, inputs.R)
            I = inputs.at_dirs(dd.reshape(-1, 3))
            D = field(dd.reshape(-1, 3), cell, I["toward"], I["weights"], I["supply"], inputs.R, S)
            h = D["h"].reshape(a.px, a.px)
            sun = (float(np.median(I["toward"])) + 220) % 360
            img = picture(h, D["bare"].reshape(h.shape), D["crest"].reshape(h.shape), cell, sun)
            gz, gx = np.gradient(h, cell)
            sl = np.degrees(np.arctan(np.hypot(gx, gz)))
            stats["views"][f"{name} {lab}"] = {"seconds": round(time.time() - t0, 1), "hP99": round(float(np.percentile(h, 99)), 1),
                                               "slopeP99Deg": round(float(np.percentile(sl, 99)), 1),
                                               "bare": round(float(D["bare"].mean()), 3),
                                               "draaWeight": round(float(D["weight"].mean()), 3),
                                               "towardDeg": round(float(np.median(I["toward"])), 1)}
            log(name, lab, stats["views"][f"{name} {lab}"])
            tiles.append(dunes.label(Image.fromarray(img), f"{name} {lab} phasor draa"))
        row = Image.new("RGB", (a.px * len(tiles) + 6 * (len(tiles) - 1), a.px), (255, 255, 255))
        for k, tl in enumerate(tiles):
            row.paste(tl, (k * (a.px + 6), 0))
        rows.append(row)
    sheet = Image.new("RGB", (rows[0].width, a.px * len(rows) + 6 * (len(rows) - 1)), (255, 255, 255))
    for k, r in enumerate(rows):
        sheet.paste(r, (0, k * (a.px + 6)))
    sheet.save(out / "sheet.png")
    (out / "stats.json").write_text(json.dumps(stats, indent=1), encoding="utf-8")
    log(f"sheet written to {out}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sheet")
    s.add_argument("--out", required=True)
    s.add_argument("--px", type=int, default=640)
    a = ap.parse_args()
    {"sheet": cmd_sheet}[a.cmd](a)


if __name__ == "__main__":
    main()
