"""Bounded, detached terrain trials (recipe areas.trials): design tests that change the planet only inside a frame
of their own and are exactly zero outside it, for Landmarks' and Land's geography scope (landmarks
geography-v005/lock-v001, T78). Each trial is a spherical tangent frame at an anchor (the azimuthal equidistant
log map: +s along sAzimuthDeg, +t 90 degrees clockwise) with a window [s0, s1] x [t0, t1] that holds every change,
taper included. landform adds delta() to a level's heights after the levels are read (with_trials: so the map's
drainage and carving stay its own, and nothing outside the window changes) and blends ground() into finish's ground.

kind "front": a rock front carried out to a crest near the anchor. The rock between the taper's start (sTaper)
and the crest is raised by upliftM (smootherstep over sTaper, laterally full within tFlatM and tapered to zero by
the window's t edges); at the crest, ragged in plan (crestS + raggedM x fbm along t at raggedWavelengthM, raggedOctaves
octaves, passing crestS at t = 0), it ends in a face faceM wide; past the face a lee apron of sand leans on the toe (apronM high, falling over
apronFallM, ended by apronEndS) with the ground's sand share apronSand. Only rock rises: the uplift is weighted by
the rock family's share where landform draws rock (rock), so where the map's sand or flats already reach into the
window the front ends at their own edge, not in a line across them; and with spareFloorsRunM the floors keep their
own height (the uplift weighted by smootherstep(offm / spareFloorsRunM), offm the least run above any floor), so
every valley the map drains through the block still runs out through the face to the sand: the front is dissected
by the map's own drainage, its receivers kept, no notch drawn."""
import math

import numpy as np

import cube
import noise


def _ss5(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * x * (x * (6 * x - 15) + 10)


def _frame(dirs, T, R):
    c = cube.dir_of_latlon(*T["anchor"])                  # cube.py's frame: +Y the north pole
    e, n = cube.east_north(c[None, :])
    e, n = e[0], n[0]
    d = dirs.reshape(-1, 3)
    cs = np.clip(d @ c, -1, 1)
    th = np.arccos(cs)
    tv = d - cs[:, None] * c
    tl = np.maximum(np.linalg.norm(tv, axis=-1), 1e-15)
    x, z = R * th * (tv @ e) / tl, R * th * (tv @ n) / tl
    a = math.radians(T["sAzimuthDeg"])
    s = x * math.sin(a) + z * math.cos(a)
    t = x * math.cos(a) - z * math.sin(a)
    ok = (cs > 0) & (s >= T["s"][0]) & (s <= T["s"][1]) & (t >= T["t"][0]) & (t <= T["t"][1])
    return s, t, ok


def _lateral(t, T):
    tf = float(T["tFlatM"])
    lo, hi = T["t"]
    return np.where(t < -tf, _ss5((t - lo) / max(-tf - lo, 1e-9)), np.where(t > tf, _ss5((hi - t) / max(hi - tf, 1e-9)), 1.0))


def _crest(t, T, seed):
    """The crest's s at each t: crestS + raggedM x the fbm along t, less its value at t = 0, so the crest passes
    crestS at the anchor's own line whatever the noise does elsewhere."""
    t = np.asarray(t, np.float64)
    tt = np.concatenate([[0.0], t.reshape(-1)])
    pts = np.stack([tt / T["raggedWavelengthM"], np.full_like(tt, 0.37), np.full_like(tt, 0.71)], -1)
    f = noise.fbm(np.ascontiguousarray(pts, np.float64), 1.0, int(T.get("raggedOctaves", 3)), seed + int(T.get("seed", 0)))
    return (T["crestS"] + T["raggedM"] * np.clip((f[1:] - f[0]) / 0.29, -1.0, 1.0)).reshape(t.shape)


def _front(s, t, T, seed, rock=None, offm=None):
    """(delta m, sand share weight) of a 'front' trial at frame coordinates s, t (all inside its window). rock: the
    rock family's share at each sample (1 if None); offm: the least run above any floor (floors not spared if None)."""
    lat = _lateral(t, T)
    sc = _crest(t, T, seed)
    rise = _ss5((s - T["sTaper"][0]) / (T["sTaper"][1] - T["sTaper"][0]))
    face = 1.0 - _ss5((s - sc) / T["faceM"])
    up = T["upliftM"] * rise * face
    if rock is not None:
        up = up * np.clip(rock, 0.0, 1.0)
    if offm is not None and T.get("spareFloorsRunM"):
        up = up * _ss5(np.asarray(offm, np.float64) / float(T["spareFloorsRunM"]))
    toe = sc + T["faceM"]
    past = np.maximum(s - toe, 0.0)
    endw = 1.0 - _ss5((s - T["apronEndS"][0]) / (T["apronEndS"][1] - T["apronEndS"][0]))
    lee = _ss5((s - sc) / T["faceM"]) * endw
    apron = T["apronM"] * np.exp(-past / T["apronFallM"]) * lee
    sand = T["apronSand"] * lee * np.clip(np.exp(-past / (3 * T["apronFallM"])) + 0.5, 0, 1)
    return (up + apron) * lat, sand * lat


def _each(recipe):
    for T in recipe["areas"].get("trials") or []:
        if T.get("active", True):
            yield T


def touches(dirs, recipe):
    """Whether any of dirs lies in an active trial's window."""
    R = recipe["body"]["radiusKm"] * 1000.0
    return any(_frame(dirs, T, R)[2].any() for T in _each(recipe))


def delta(dirs, recipe, rock=None, offm=None):
    """Every trial's signed radial delta (m) at dirs; exactly 0 outside each trial's window. rock, offm: per sample
    (dirs' shape without its last axis), as _front takes them."""
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"]
    out = np.zeros(dirs.shape[:-1]).reshape(-1)
    rk = None if rock is None else np.asarray(rock, np.float64).reshape(-1)
    om = None if offm is None else np.asarray(offm, np.float64).reshape(-1)
    for T in _each(recipe):
        s, t, ok = _frame(dirs, T, R)
        if ok.any() and T["kind"] == "front":
            out[ok] += _front(s[ok], t[ok], T, seed, None if rk is None else rk[ok], None if om is None else om[ok])[0]
    return out.reshape(dirs.shape[:-1])


def ground(dirs, recipe):
    """Every trial's sand share weight (0..1) at dirs, for finish to blend sand into its ground; 0 outside."""
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"]
    out = np.zeros(dirs.shape[:-1]).reshape(-1)
    for T in _each(recipe):
        s, t, ok = _frame(dirs, T, R)
        if ok.any() and T["kind"] == "front":
            out[ok] = np.maximum(out[ok], _front(s[ok], t[ok], T, seed)[1])
    return out.reshape(dirs.shape[:-1])
