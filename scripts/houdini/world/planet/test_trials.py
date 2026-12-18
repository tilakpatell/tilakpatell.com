"""trials.py: a trial changes nothing outside its window; its front passes crestS at the anchor's line; only rock
rises; spared floors keep their height; a box trial's canyon floor keeps the ground's height and an apron takes the
dunes off its core."""
import copy
import math

import numpy as np

import cube
import landform as L
import trials

RECIPE = L.load_recipe()


def _recipe():
    r = copy.deepcopy(RECIPE)
    ts = r["areas"].get("trials") or []
    assert ts, "the recipe holds a trial"
    return r, ts[0]


def _dirs_st(T, s, t, R):
    """Directions at frame coordinates s, t (metres) of trial T: the exponential map at its anchor."""
    c = cube.dir_of_latlon(*T["anchor"])
    e, n = cube.east_north(c[None, :])
    e, n = e[0], n[0]
    a = math.radians(T["sAzimuthDeg"])
    x = s * math.sin(a) + t * math.cos(a)
    z = s * math.cos(a) - t * math.sin(a)
    th = np.hypot(x, z) / R
    v = (x[..., None] * e + z[..., None] * n) / np.maximum(np.hypot(x, z), 1e-12)[..., None]
    return np.cos(th)[..., None] * c + np.sin(th)[..., None] * v


def test_frame_round_trips_and_outside_the_window_is_exactly_zero():
    r, T = _recipe()
    R = r["body"]["radiusKm"] * 1000.0
    s = np.linspace(T["s"][0] - 3000, T["s"][1] + 3000, 61)
    t = np.linspace(T["t"][0] - 3000, T["t"][1] + 3000, 61)
    S, Tt = np.meshgrid(s, t)
    d = _dirs_st(T, S, Tt, R)
    s2, t2, ok = trials._frame(d, T, R)
    assert np.allclose(s2.reshape(S.shape), S, atol=0.05) and np.allclose(t2.reshape(S.shape), Tt, atol=0.05)
    dz = trials.delta(d, r)
    out = ~ok.reshape(S.shape)
    assert out.any() and np.all(dz[out] == 0.0)
    assert np.abs(dz[~out]).max() > 0.5 * T["upliftM"]


def test_crest_passes_crestS_at_the_anchor_line():
    r, T = _recipe()
    c = trials._crest(np.array([0.0, 1000.0, -4000.0]), T, r["map"]["seed"])
    assert abs(c[0] - T["crestS"]) < 1e-9
    assert np.all(np.abs(c - T["crestS"]) <= T["raggedM"] + 1e-9)


def test_only_rock_rises_and_spared_floors_keep_their_height():
    r, T = _recipe()
    R = r["body"]["radiusKm"] * 1000.0
    s = np.array([-5000.0, -2000.0])
    t = np.zeros(2)
    d = _dirs_st(T, s, t, R)
    full = trials.delta(d, r, rock=np.ones(2), offm=np.full(2, 1e4))
    assert np.allclose(full, T["upliftM"], atol=0.5)
    assert np.allclose(trials.delta(d, r, rock=np.zeros(2), offm=np.full(2, 1e4)), 0.0)
    if T.get("spareFloorsRunM"):
        assert np.allclose(trials.delta(d, r, rock=np.ones(2), offm=np.zeros(2)), 0.0)


def _box_trial(r, what):
    for T in r["areas"]["trials"]:
        if T["kind"] == "box" and any(P["what"] == what for P in T["parts"]):
            return T
    raise AssertionError(f"no box trial with a {what}")


def _box_dirs(r, T, x, z):
    from backdrop import Chart
    rg = r["region"]
    ch = Chart(rg["centreLatDeg"], rg["centreLonDeg"], r["body"]["radiusKm"] * 1000.0)
    return ch.dirs(T["centreEN"][0] + np.asarray(x, float), T["centreEN"][1] + np.asarray(z, float))


def test_a_box_trial_is_zero_outside_its_box_and_its_canyon_floor_keeps_the_ground():
    r = copy.deepcopy(RECIPE)
    T = _box_trial(r, "canyon")
    b = T["box"]
    x = np.linspace(b[0] - 400, b[2] + 400, 81)
    z = np.linspace(b[1] - 400, b[3] + 400, 81)
    X, Z = np.meshgrid(x, z)
    d = _box_dirs(r, T, X, Z)
    dz = trials.delta(d, r)
    off = trials.dunes_off(d, r)
    out = (X < b[0]) | (X > b[2]) | (Z < b[1]) | (Z > b[3])
    assert np.all(dz[out] == 0.0) and np.all(off[out] == 0.0)
    for w, _, _ in trials.ground_parts(d, r):
        assert np.all(w.reshape(X.shape)[out] == 0.0)
    rock = [P for P in T["parts"] if P["what"] == "rock"][0]
    canyon = [P for P in T["parts"] if P["what"] == "canyon"][0]
    mid = lambda P: (0.5 * (P["from"][0] + P["to"][0]), 0.5 * (P["from"][1] + P["to"][1]))
    pts = np.array([mid(rock), mid(canyon)])
    dd = trials.delta(_box_dirs(r, T, pts[:, 0], pts[:, 1]), r)
    assert dd[0] > 0.8 * rock["upliftM"]
    assert abs(dd[1]) < 0.05 * rock["upliftM"]


def test_an_apron_takes_the_dunes_off_its_core():
    r = copy.deepcopy(RECIPE)
    T = [t for t in r["areas"]["trials"] if t["kind"] == "box" and all(P["what"] == "apron" for P in t["parts"])][0]
    d = _box_dirs(r, T, np.array([0.0, 400.0, 900.0]), np.array([0.0, -400.0, 0.0]))
    off = trials.dunes_off(d, r)
    assert off[0] > 0.99 and off[1] > 0.5 and off[2] == 0.0
