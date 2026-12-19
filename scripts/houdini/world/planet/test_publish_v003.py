"""Checks of publish_v003.py: every channel round-trips through v003.py's codec, the categorical rule holds (a missing
class is refused, a coarse class is the 2 x 2 mode with ties to the lowest id), region v002's box mean and set-in
behave on a synthetic case, sand is never pink, and one real level-7 tile goes through the whole chain.

    python -m pytest scripts/houdini/world/planet/test_publish_v003.py -q

The last test reads map v002 and the planet's 2 km fields and is skipped without them (about 15 s).
"""
import json
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import publish_v003 as P  # noqa: E402
import v003  # noqa: E402
from backdrop import GROUND  # noqa: E402

T = v003.TILE
RNG = np.random.default_rng(1977)


def synthetic_channels():
    ch = {}
    for n in P.CHANNELS:
        if n == "height":
            ch[n] = RNG.uniform(-200, 3000, (T, T))
        elif n == "flow":
            ch[n] = 10 ** RNG.uniform(4.8, 11, (T, T))
        elif n.startswith("wind"):
            ch[n] = RNG.uniform(-20, 20, (T, T))
        elif n == "sand_depth":
            ch[n] = RNG.uniform(0, 200, (T, T))
        elif n in v003.CATEGORICAL:
            ch[n] = RNG.integers(0, len(v003.CATEGORICAL[n]), (T, T)).astype(np.int16)
        else:
            ch[n] = RNG.uniform(0, 1, (T, T))
    return ch


def test_every_channel_round_trips(tmp_path):
    ch = synthetic_channels()
    sha = P.write_tile(tmp_path, 7, 0, 3, 5, P.encode_tile(ch))
    assert set(sha) == set(v003.FILES)
    raw = P.read_raw(tmp_path, 7, 0, 3, 5)
    back = P.decode_raw(raw)
    tol = dict(height=v003.HEIGHT_STEP_M / 2 + 1e-9, sand_depth=v003.SAND_STEP_M / 2 + 1e-9)
    for n in P.CHANNELS:
        a, b = np.asarray(ch[n], np.float64), np.asarray(back[n], np.float64)
        if n in v003.CATEGORICAL:
            assert np.array_equal(a, b), n
        elif n.startswith("wind"):
            assert np.abs(a - b).max() <= v003.WIND_STEP_MS / 2 + 1e-9, n
        elif n == "flow":
            assert np.abs(np.log10(a) - np.log10(b)).max() <= v003.FLOW_LOG10_MAX / 510 + 1e-9, n
        elif n.startswith("albedo"):
            assert np.abs(a - b).max() < 0.01, n
        else:
            assert np.abs(a - b).max() <= tol.get(n, 1 / 510 + 1e-9), n
    # bytes again from the decoded values: the codec is a fixed point
    again = P.encode_tile(back)
    for kind, a in again.items():
        assert np.array_equal(np.asarray(a), np.asarray(raw[kind])), kind


def test_categorical_rule(tmp_path):
    ch = synthetic_channels()
    bad = dict(ch, physics=np.where(RNG.uniform(size=(T, T)) < 0.01, -1, ch["physics"]).astype(np.int16))
    with pytest.raises(v003.Invalid):
        P.encode_tile(bad)                                   # a missing class is never written
    # four children: area 2 / 6 in a checker (a 2-2 tie in every block: the lowest), physics all 3 but one 5 per block
    kids = []
    for a in (0, 1):
        row = []
        for b in (0, 1):
            c = dict(ch)
            jj, ii = np.mgrid[0:T, 0:T]
            c["area"] = np.where((ii + jj) % 2 == 0, 6, 2).astype(np.int16)
            c["physics"] = np.where((ii % 2 == 0) & (jj % 2 == 0), 5, 3).astype(np.int16)
            P.write_tile(tmp_path, 7, 0, a, b, P.encode_tile(c))
            row.append(P.read_raw(tmp_path, 7, 0, a, b))
        kids.append(row)
    coarse = P.decode_raw(P.coarsen(kids))
    assert np.all(coarse["area"] == 2)
    assert np.all(coarse["physics"] == 3)
    # continuous: the box mean of the decoded values
    h = np.concatenate([np.concatenate([P.decode_raw(kids[a][b])["height"] for b in (0, 1)], 1) for a in (0, 1)], 0)
    assert np.abs(coarse["height"] - v003.coarsen_mean(h)).max() <= v003.HEIGHT_STEP_M / 2 + 1e-9
    # a child byte 0 fails publication
    broken = [[dict(k) for k in r] for r in kids]
    e = broken[1][1]["e.png"].copy()
    e[0, 0, 3] = 0
    broken[1][1]["e.png"] = e
    with pytest.raises(v003.Invalid):
        P.coarsen(broken)


def test_region_box_mean_and_set_in(tmp_path):
    # a one-tile region, 64 m at 4 m, its height the metres east: the box mean at a point is its x, exactly
    d = tmp_path / "region"
    t = d / "tiles" / "t_0_0"
    t.mkdir(parents=True)
    n = 17
    x0, z0 = -32.0, -32.0
    xs = x0 + 4.0 * np.arange(n)
    hx = np.broadcast_to(xs, (n, n)).astype(np.float32)
    np.save(t / "height.npy", hx)
    np.save(t / "bed.npy", np.ones((n, n), np.float32))
    meta = dict(cell=4.0, window=dict(x0=x0, z0=z0, sizeX=64.0, sizeZ=64.0), tiles=dict(core=64.0, nx=1, nz=1, samples=n),
                chart=dict(anchorLatDeg=33.6, anchorLonDeg=8.0))
    (d / "meta.json").write_text(json.dumps(meta))
    rb = P.RegionBox(d)
    px, pz = np.array([-10.0, 0.0, 7.5, 30.0]), np.array([0.0, -5.0, 12.0, 0.0])
    inside, v = rb.box_means(px, pz, np.full(4, 16.0), ["height"])
    assert list(inside) == [True, True, True, False]
    np.testing.assert_allclose(v["height"][:3], px[:3], atol=1e-4)
    # the set-in: a 100 m step on a 40 x 40 grid, the region a square in the middle, blended over 8 cells
    H = W = 40
    gen = np.zeros((H, W, 1 + len(GROUND)))
    gen[..., 1:] = 0.2
    reg = np.zeros_like(gen)
    reg[..., 0] = 100.0
    reg[..., 1:] = 0.8
    ins = np.zeros((H, W), bool)
    ins[14:26, 14:26] = True
    pub, source, dist = P.set_in(gen, reg, ins, 8.0)
    assert np.array_equal(pub[ins], reg[ins])                              # truth inside
    far = dist > 8
    np.testing.assert_allclose(pub[far], gen[far], atol=1e-9)              # untouched beyond the blend
    before = P.edge_steps(np.where(ins, reg[..., 0], gen[..., 0]), ins)
    after = P.edge_steps(pub[..., 0], ins)
    assert before.min() == 100.0 and after.max() < 15.0                    # the step is spread over the blend
    assert set(np.unique(source)) == {0, 1, 2}


def test_no_pink():
    K = P.load_recipe()["orbit"]["albedo"]
    shape = (5, 5)
    areas = np.zeros(shape + (7,))
    areas[..., P.ERG] = 1
    for mix in (dict(sand=1.0), dict(sand=0.8, gravel=0.2), dict(sand=0.7, pavement=0.3, varnish=0.3),
                dict(sand=0.6, silt=0.2, deposit=0.2), dict(sand=1.0, varnish=1.0)):
        g = np.zeros(shape + (len(GROUND),))
        for k, v in mix.items():
            g[..., GROUND.index(k)] = v
        for depth in (0.0, 60.0, 300.0):
            a = P.albedo_of(g, areas, np.zeros(shape), np.full(shape, depth), K)
            rb = a[..., 0] / a[..., 2]
            assert rb.min() > 1.6, (mix, depth, rb.min())
            hue = P.hue_deg(a.reshape(-1, 3))
            assert 15 < hue.min() and hue.max() < 60, (mix, hue.min())


needs_map = pytest.mark.skipif(not (P.MASTER / P.MAPDIR / "planet" / "height.npy").exists() or not (P.R4096 / "sand.npy").exists(),
                               reason="map v002 or the 2 km fields not on this machine")


@needs_map
def test_one_real_tile(tmp_path):
    recipe = P.load_recipe()
    P.stage_generate(tmp_path, recipe, only=[(0, 75, 112)])
    t = P.load_gen(tmp_path, 0, 75, 112)
    I = P.Inputs(recipe)
    ch = P.derive(t, I)
    c = (slice(P.HALO, -P.HALO), slice(P.HALO, -P.HALO))
    ch = {k: v[c] for k, v in ch.items()}
    P.write_tile(tmp_path / "out", 7, 0, 112, 75, P.encode_tile(ch))
    back = P.decode_raw(P.read_raw(tmp_path / "out", 7, 0, 112, 75))
    for n, a in back.items():
        assert np.all(np.isfinite(a)), n
    assert back["physics"].min() >= 0 and back["area"].min() >= 0
    assert np.abs(back["height"] - ch["height"]).max() <= v003.HEIGHT_STEP_M / 2 + 1e-6


def test_sand_read_ramps_across_a_cube_edge_and_is_face_bilinear_inside():
    """The 2 km sand field's faces disagree at their shared edges (r4096h/sand.npy, up to 2 km on face 1/2):
    face_blend carries one face into the next over landform.MAP_EDGE_CELLS cells, with no step at the edge, and
    reads exactly as face_bilinear where one face reads the point alone."""
    import cube
    import landform
    N = 64
    F = np.stack([np.full((N, N), 100.0 * f) for f in range(6)])
    for face in range(6):
        for along in ("s", "t"):
            u = np.linspace(0.6, 1.4, 4001)
            s, t = (u, np.full_like(u, 0.13)) if along == "s" else (np.full_like(u, -0.21), u)
            d = cube.dirs_of(face, s, t)
            d = d / np.linalg.norm(d, axis=-1, keepdims=True)
            hard = P.face_bilinear(F, d)
            soft = P.face_blend(F, d)
            jump = np.abs(np.diff(hard)).max()
            assert jump >= 100.0                                       # the edge is a step when read on one face
            assert np.abs(np.diff(soft)).max() < jump / 20.0           # ramped over the band
            cell = 2.0 / N
            far = np.abs(u - 1.0) > (landform.MAP_EDGE_CELLS + 1.0) * cell
            assert np.array_equal(soft[far], hard[far])               # bit for bit away from the band
            assert soft[0] == hard[0] and soft[-1] == hard[-1]
