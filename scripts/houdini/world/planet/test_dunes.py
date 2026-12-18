"""Checks of dunes.py: the tori wrap, dunes_at is a pure and continuous function of position, the kinds'
weights add up, and the transverse slip faces stand at the angle of repose.

    python -m pytest scripts/houdini/world/planet/test_dunes.py -q

Small tori (N = 128) are built into a temporary folder; the slip-face check reads the published fields
(planet/map/dunes/current.json) when they are there, else the small torus.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dunes as D  # noqa: E402

PUBLISHED = Path("C:/Users/tilak/tatooine-master/planet/map/dunes")


@pytest.fixture(scope="module")
def small_fields(tmp_path_factory):
    out = tmp_path_factory.mktemp("dunes")
    R = D.load_recipe()
    for name in D.SMALL + D.DRAA:
        K = dict(R["kinds"][name])
        D.build_kind(name, K, R["model"], R["readback"]["masks"], out, N=128, steps_scale=0.25)
    D.build_ripple(R["ripple"], out)
    D.write_meta(out, R)
    return D.Fields(out)


def published_fields():
    cur = PUBLISHED / "current.json"
    if not cur.exists():
        return None
    return D.Fields(PUBLISHED / json.loads(cur.read_text())["path"])


def test_werner_wraps():
    """Every index is taken mod N: the step across the torus's edge is like any step inside it, and a slab
    blown off the last column lands on the first ones."""
    h, info = D.werner(96, 2.0, [(70.0, 1.0)], 4.0, 60, seed=5, spread_deg=10)
    assert h.sum() == 96 * 96 * 4  # sand is conserved (it starts at floor(4 + U) = 4 slabs a cell)
    inner = np.abs(np.diff(h.astype(np.int64), axis=1)).max()
    edge = np.abs(h[:, 0].astype(np.int64) - h[:, -1]).max()
    assert edge <= inner
    inner_r = np.abs(np.diff(h.astype(np.int64), axis=0)).max()
    edge_r = np.abs(h[0].astype(np.int64) - h[-1]).max()
    assert edge_r <= inner_r
    # one slab on the last column, blown one cell toward +x and landing at once, comes down on the first
    nbr = np.array([1, -1, 0, 0, 1, 1, -1, -1], np.int64)
    nbc = np.array([0, 0, 1, -1, 1, -1, 1, -1], np.int64)
    nbt = 3.0 * np.hypot(nbr, nbc)
    off = np.array([], np.int64)
    moved = False
    for seed in range(1, 64):
        g = np.zeros((2, 2), np.int32)
        g[1, 1] = 1
        if D._blow(g, 1, seed, 1.0, 0.0, 0, 1.0, 0.0, 0.0, 1.0, 1.0, off, off, np.array([], np.float64), nbr, nbc, nbt):
            assert g.sum() == 1 and g[1, 0] == 1
            moved = True
            break
    assert moved


def test_shaping_is_periodic():
    """The smoothing and the stoss ramp commute with a shift of the torus."""
    rng = np.random.default_rng(3)
    h = np.maximum(rng.normal(0, 3, (64, 64)).cumsum(1) % 9 - 3, 0)
    a = D.stoss_ramp(D.keep_crests(h, 0.4, 0.7, 2.0), 2.0, 10.0)
    b = D.stoss_ramp(D.keep_crests(np.roll(h, (17, 41), (0, 1)), 0.4, 0.7, 2.0), 2.0, 10.0)
    assert np.allclose(np.roll(a, (17, 41), (0, 1)), b, atol=1e-9)


def mixed_inputs(X, Z):
    """Smooth inputs that vary over the window: every kind weighs somewhere, the wind turns."""
    r = 0.5 + 0.45 * np.sin(X / 3000.0) * np.cos(Z / 4100.0)
    sup = 0.55 + 0.45 * np.cos(X / 2500.0 + Z / 5200.0)
    erg = 0.5 + 0.5 * np.sin(Z / 3300.0)
    W = D.kind_weights(r, sup, erg, D.load_recipe()["weights"])
    tw = 70.0 + 25.0 * np.sin(X / 6000.0 + Z / 9000.0)
    return tw, W, sup


def test_dunes_at_is_pure_and_windows_agree(small_fields):
    F = small_fields
    cell = 1.0
    xs = 12345.0 + np.arange(200) * cell
    zs = -6789.0 + np.arange(150) * cell
    X, Z = np.meshgrid(xs, zs)
    tw, W, sup = mixed_inputs(X, Z)
    A = D.dunes_at(X, Z, cell, tw, W, sup, F)
    A2 = D.dunes_at(X, Z, cell, tw, W, sup, F)
    for k in A:
        assert np.array_equal(A[k], A2[k]), k
    # a second window, its own grid, overlapping the first by 120 x 90 samples
    X2, Z2 = np.meshgrid(12345.0 + (80 + np.arange(160)) * cell, -6789.0 + (60 + np.arange(140)) * cell)
    tw2, W2, sup2 = mixed_inputs(X2, Z2)
    B = D.dunes_at(X2, Z2, cell, tw2, W2, sup2, F)
    for k in A:
        assert np.array_equal(A[k][60:, 80:], B[k][:90, :120]), k
    assert np.ptp(A["h"]) > 1.0


def test_dunes_at_is_continuous_across_tiles(small_fields):
    """Along a line crossing many hex-tile edges (hexM a few hundred metres) at 5 cm steps, no jump: each
    step's rise stays under what the steepest sand (and the turning wind) allows."""
    F = small_fields
    step = 0.05
    s = np.arange(0, 6000.0, step)
    X = 1000.0 + s * 0.8
    Z = -2000.0 + s * 0.6
    tw, W, sup = mixed_inputs(X, Z)
    out = D.dunes_at(X, Z, step, tw, W, sup, F)
    dh = np.abs(np.diff(out["h"]))
    assert dh.max() < math.tan(math.radians(60.0)) * step, dh.max()
    for k in ("slip", "crest", "interdune"):
        assert np.abs(np.diff(out[k])).max() < 0.25, k


def test_kind_weights_sum():
    rng = np.random.default_rng(0)
    r, s, e = rng.random(10000), rng.random(10000), rng.random(10000)
    W = D.kind_weights(r, s, e, D.load_recipe()["weights"])
    small = sum(W[k] for k in D.SMALL)
    draa = sum(W[k] for k in D.DRAA)
    assert np.allclose(small, 1.0, atol=1e-9)
    assert np.allclose(draa, e, atol=1e-9)
    assert all((W[k] >= 0).all() for k in W)
    # one wind, little sand: barchans; one wind, plenty: transverse; low RDP/DP: star
    one = D.kind_weights(np.array([0.95, 0.95, 0.1, 0.55]), np.array([0.1, 1.0, 1.0, 1.0]), np.zeros(4),
                         D.load_recipe()["weights"])
    assert one["barchan_small"][0] == 1 and one["transverse_small"][1] == 1 and one["star_small"][2] == 1
    assert one["linear_small"][3] == 1


def test_rdp_dp_from_seasons():
    # one wind both seasons: RDP/DP 1, drift its way; two equal opposite winds: 0
    r, tw, dp = D.rdp_dp_from_seasons(8.0, 0.0, 8.0, 0.0)
    assert r == pytest.approx(1.0) and tw == pytest.approx(90.0)
    r, tw, dp = D.rdp_dp_from_seasons(8.0, 0.0, -8.0, 0.0)
    assert r == pytest.approx(0.0, abs=1e-9)
    # two equal winds 120 degrees apart: cos(60) = 0.5, drift between them
    a, b = math.radians(30), math.radians(150)
    r, tw, dp = D.rdp_dp_from_seasons(9 * math.sin(a), 9 * math.cos(a), 9 * math.sin(b), 9 * math.cos(b))
    assert r == pytest.approx(0.5) and tw == pytest.approx(90.0)


def test_a_soft_threshold_makes_the_bearing_continuous_where_both_seasons_fall_under_it():
    # season 1 at 3.2 m/s toward 270, season 2 crossing 5 m/s toward 225: the hard threshold jumps from the mean
    # wind's bearing to season 2's; eased by 0.25 m/s the bearing moves smoothly, and well over Vt is unchanged
    v2 = np.linspace(4.0, 6.0, 401)
    a1, a2 = math.radians(270), math.radians(225)
    args = (np.full_like(v2, 3.2 * math.sin(a1)), np.full_like(v2, 3.2 * math.cos(a1)), v2 * math.sin(a2), v2 * math.cos(a2))
    _, hard, _ = D.rdp_dp_from_seasons(*args)
    _, soft, _ = D.rdp_dp_from_seasons(*args, soft_ms=0.25)
    assert np.max(np.abs(np.diff(hard))) > 10
    assert np.max(np.abs(np.diff(soft))) < 0.5
    r0, t0, d0 = D.rdp_dp_from_seasons(9.0, 0.0, 0.0, 9.0)
    r1, t1, d1 = D.rdp_dp_from_seasons(9.0, 0.0, 0.0, 9.0, soft_ms=0.25)
    assert r1 == pytest.approx(r0, rel=1e-6) and t1 == pytest.approx(t0, abs=1e-6) and d1 == pytest.approx(d0, rel=1e-6)


def test_transverse_slip_faces_at_repose(small_fields):
    """Slip faces of the transverse dunes, read back on a 1 m grid: their slope's 99th percentile 28-36."""
    F = published_fields() or small_fields
    cell = 1.0
    X, Z = np.meshgrid(500.0 + np.arange(600) * cell, 900.0 + np.arange(600) * cell)
    out = D.dunes_at(X, Z, cell, 70.0, {"transverse_small": 1.0}, 1.0, F)
    gz, gx = np.gradient(out["h"], cell)
    sl = np.degrees(np.arctan(np.hypot(gx, gz)))
    slip = sl[sl > 20]
    assert slip.size > 1000
    p99 = np.percentile(slip, 99)
    assert 28.0 <= p99 <= 36.0, p99


def test_published_fixtures_hold():
    """The published fixtures.json is what dunes_at gives today, sample for sample (skipped until published)."""
    cur = PUBLISHED / "current.json"
    if not cur.exists():
        pytest.skip("no published dunes")
    folder = PUBLISHED / json.loads(cur.read_text())["path"]
    if not (folder / "fixtures.json").exists():
        pytest.skip("no fixtures")
    F = D.Fields(folder)
    fx = json.loads((folder / "fixtures.json").read_text())
    pts = fx["points"]
    X = np.array([p["x"] for p in pts])
    Z = np.array([p["z"] for p in pts])
    C = np.array([p["cell_m"] for p in pts])
    T = np.array([p["toward_deg"] for p in pts])
    S = np.array([p["supply"] for p in pts])
    W = {k: np.array([p["weights"][k] for p in pts]) for k in D.SMALL + D.DRAA}
    out = D.dunes_at(X, Z, C, T, W, S, F)
    for k in out:
        want = np.array([p["expect"][k] for p in pts])
        assert np.allclose(out[k], want, rtol=0, atol=1e-9), k
