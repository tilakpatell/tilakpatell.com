"""causes.sand_step on the cube's own graph: sand is conserved exactly, and a uniform wind over a uniform supply
leaves the sand as even at a cube edge as inside a face (map v002 piled it along the edges that run with the
wind: 7.7 times the interior on an equatorial edge row)."""
import numpy as np

import causes
import cube

N = 32


def _graph():
    d = cube.grid_dirs(N, np.float64).reshape(-1, 3)
    nbr = cube.neighbours(N)
    e = causes.tangents(d.astype(np.float32), nbr)
    east, north = cube.east_north(d)
    lat, _ = cube.latlon_of_dirs(d)
    face = np.arange(len(d)) // (N * N)
    seam = np.any((nbr >= 0) & (nbr // (N * N) != face[:, None]), axis=1)
    return d, nbr, e, east, lat, seam


def _run(w, nbr, e, hops=200, sl=True, d=None):
    n = len(nbr)
    B = np.ones(n, np.float32)
    Q = np.zeros(n, np.float32)
    cap = np.full(n, 0.5, np.float32)
    before = causes.sand_total(B, Q)
    if sl:
        R = 5232500.0
        idx, wt = causes.sl_stencil(d, w, N, R * (np.pi / 2) / N, R)
        halo = causes.halo_index(N, nbr)
        for _ in range(hops):
            Q = causes.sand_step_sl(B, Q, cap, idx, wt, np.float32(0.3), halo)
    else:
        wts = causes.route_weights(w.astype(np.float32), e, nbr, 2.0)
        for _ in range(hops):
            Q = causes.sand_step(B, Q, cap, wts, nbr, np.float32(0.3))
    return B, Q, before


def test_sand_is_conserved_exactly_across_cube_edges():
    d, nbr, e, east, lat, seam = _graph()
    for sl in (True, False):
        B, Q, before = _run(10.0 * east, nbr, e, sl=sl, d=d)
        assert abs(causes.sand_total(B, Q) - before) < 1e-4 * before


def test_a_uniform_wind_leaves_no_pile_at_a_cube_edge():
    d, nbr, e, east, lat, seam = _graph()
    B, Q, _ = _run(10.0 * east, nbr, e, d=d)
    S = B + Q
    band = np.abs(lat) < 55
    ref = np.median(S[band & ~seam])
    r = S[band & seam] / ref
    assert 0.8 < np.percentile(r, 1) and np.percentile(r, 99) < 1.25, (np.percentile(r, [1, 50, 99]), ref)
