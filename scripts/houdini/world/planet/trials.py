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


def _log_map(dirs, lat, lon, R):
    """Metres (east, north) of arc on the azimuthal equidistant chart about lat, lon in cube.py's frame (the same
    chart as landform.chart_xy and backdrop.Chart), and whether each direction is in the near hemisphere."""
    c = cube.dir_of_latlon(lat, lon)                       # cube.py's frame: +Y the north pole
    e, n = cube.east_north(c[None, :])
    e, n = e[0], n[0]
    d = dirs.reshape(-1, 3)
    cs = np.clip(d @ c, -1, 1)
    th = np.arccos(cs)
    tv = d - cs[:, None] * c
    tl = np.maximum(np.linalg.norm(tv, axis=-1), 1e-15)
    return R * th * (tv @ e) / tl, R * th * (tv @ n) / tl, cs > 0


def _frame(dirs, T, R):
    x, z, near = _log_map(dirs, T["anchor"][0], T["anchor"][1], R)
    a = math.radians(T["sAzimuthDeg"])
    s = x * math.sin(a) + z * math.cos(a)
    t = x * math.cos(a) - z * math.sin(a)
    ok = near & (s >= T["s"][0]) & (s <= T["s"][1]) & (t >= T["t"][0]) & (t <= T["t"][1])
    return s, t, ok


def _box(dirs, T, recipe, R):
    """A 'box' trial's local metres (east, north) from its centre on the land lane's chart (recipe region: native
    E, N as Landmarks gives them), and whether each direction is inside its box."""
    rg = recipe["region"]
    E, N, near = _log_map(dirs, rg["centreLatDeg"], rg["centreLonDeg"], R)
    x, z = E - T["centreEN"][0], N - T["centreEN"][1]
    b = T["box"]
    ok = near & (x >= b[0]) & (x <= b[2]) & (z >= b[1]) & (z <= b[3])
    return x, z, ok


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


def _taper(x, z, T):
    """1 from outerBlendM inside the box's edges, 0 at them (smootherstep): the box's changes end inside it."""
    b, m = T["box"], float(T["outerBlendM"])
    inside = np.minimum(np.minimum(x - b[0], b[2] - x), np.minimum(z - b[1], b[3] - z))
    return _ss5(inside / m)


def _capsule(x, z, P, seed):
    """A ragged band along the segment P.from -> P.to, halfWidthM wide either side, its edge edgeM wide and moved
    in and out by raggedM x fbm at raggedWavelengthM: 1 inside, 0 outside."""
    ax, az = P["from"]
    bx, bz = P["to"]
    vx, vz = bx - ax, bz - az
    L2 = max(vx * vx + vz * vz, 1e-9)
    u = np.clip(((x - ax) * vx + (z - az) * vz) / L2, 0.0, 1.0)
    d = np.hypot(x - (ax + u * vx), z - (az + u * vz))
    wl = float(P.get("raggedWavelengthM", 400.0))
    pts = np.stack([x / wl, z / wl, np.full_like(x, 0.53)], -1)
    f = noise.fbm(np.ascontiguousarray(pts, np.float64), 1.0, int(P.get("raggedOctaves", 4)), seed)
    edge = float(P.get("edgeM", 60.0))
    r = P["halfWidthM"] + float(P.get("raggedM", 0.0)) * np.clip(f / 0.29, -1.0, 1.0)
    return 1.0 - _ss5((d - r + 0.5 * edge) / edge)


def _rect(x, z, P):
    """A rectangle (local E0, N0, E1, N1) with a blendM edge inside it: 1 in its core, 0 at and past its sides."""
    b, m = P["rect"], float(P["blendM"])
    inside = np.minimum(np.minimum(x - b[0], b[2] - x), np.minimum(z - b[1], b[3] - z))
    return _ss5(inside / m)


def _box_parts(x, z, T, seed):
    """A 'box' trial's parts at local x, z (all inside its box): (dz m, [(mask, what, part)]) with every mask and
    dz tapered to zero at the box's edges. Parts, in order: 'rock' (raised by upliftM over a ragged band; overlapping
    rock takes the highest), 'canyon' (a ragged band whose floor goes back to the ground's own height: the rock's
    uplift taken out), 'apron' (a rectangle of sand)."""
    tp = _taper(x, z, T)
    rock = np.zeros_like(x)
    out = []
    for k, P in enumerate(T["parts"]):
        sd = seed + int(T.get("seed", 0)) + 17 * k
        if P["what"] == "rock":
            m = _capsule(x, z, P, sd) * tp
            rock = np.maximum(rock, P["upliftM"] * m)
        elif P["what"] == "canyon":
            m = _capsule(x, z, P, sd) * tp
            rock = rock * (1.0 - m)
        elif P["what"] == "apron":
            m = _rect(x, z, P) * tp
        else:
            raise ValueError(f"trial {T['id']}: unknown part {P['what']}")
        out.append((m, P["what"], P))
    return rock, out


def _each(recipe):
    for T in recipe["areas"].get("trials") or []:
        if T.get("active", True):
            yield T


def _where(dirs, T, recipe, R):
    if T["kind"] == "front":
        return _frame(dirs, T, R)
    if T["kind"] == "box":
        return _box(dirs, T, recipe, R)
    raise ValueError(f"trial {T['id']}: unknown kind {T['kind']}")


def touches(dirs, recipe):
    """Whether any of dirs lies in an active trial's window."""
    R = recipe["body"]["radiusKm"] * 1000.0
    return any(_where(dirs, T, recipe, R)[2].any() for T in _each(recipe))


def delta(dirs, recipe, rock=None, offm=None):
    """Every trial's signed radial delta (m) at dirs; exactly 0 outside each trial's window. rock, offm: per sample
    (dirs' shape without its last axis), as _front takes them (box trials do not use them)."""
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"]
    out = np.zeros(dirs.shape[:-1]).reshape(-1)
    rk = None if rock is None else np.asarray(rock, np.float64).reshape(-1)
    om = None if offm is None else np.asarray(offm, np.float64).reshape(-1)
    for T in _each(recipe):
        a, b, ok = _where(dirs, T, recipe, R)
        if not ok.any():
            continue
        if T["kind"] == "front":
            out[ok] += _front(a[ok], b[ok], T, seed, None if rk is None else rk[ok], None if om is None else om[ok])[0]
        else:
            out[ok] += _box_parts(a[ok], b[ok], T, seed)[0]
    return out.reshape(dirs.shape[:-1])


def dunes_off(dirs, recipe):
    """Every trial's share (0..1) of the erg moved to the flats at dirs, so its dunes give way to the ground's own
    surface: a box trial's rock (no dunes on a spur), canyon floor and apron. 0 outside every window."""
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"]
    out = np.zeros(dirs.shape[:-1]).reshape(-1)
    for T in _each(recipe):
        if T["kind"] != "box":
            continue
        x, z, ok = _box(dirs, T, recipe, R)
        if ok.any():
            for m, _, P in _box_parts(x[ok], z[ok], T, seed)[1]:
                if P.get("dunesOff", True):
                    out[ok] = np.maximum(out[ok], m)
    return out.reshape(dirs.shape[:-1])


def ground_parts(dirs, recipe):
    """The trials' ground, as a list of (weight (M,), what, shares) to blend in order over finish's ground: what
    'shares' blends toward the named shares (dict name -> share, summing to 1); 'rock' toward bare rock by slope
    (finish knows the slope). M = dirs' samples; weights 0 outside every window."""
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"]
    n = int(np.prod(dirs.shape[:-1]))
    out = []
    for T in _each(recipe):
        a, b, ok = _where(dirs, T, recipe, R)
        if not ok.any():
            continue
        if T["kind"] == "front":
            w = np.zeros(n)
            w[ok] = _front(a[ok], b[ok], T, seed)[1]
            out.append((w, "shares", {"sand": 1.0}))
            continue
        for m, what, P in _box_parts(a[ok], b[ok], T, seed)[1]:
            w = np.zeros(n)
            if what == "rock":
                w[ok] = m * float(P.get("rockShare", 1.0))
                out.append((w, "rock", None))
            elif P.get("ground"):
                g = P["ground"]
                tot = float(sum(g.values()))
                w[ok] = m * min(tot, 1.0)
                out.append((w, "shares", {k: v / tot for k, v in g.items()}))
    return out
