"""causes.sand_step on the cube's own graph: sand is conserved exactly, and a uniform wind over a uniform supply
leaves the sand as even at a cube edge as inside a face (map v002 piled it along the edges that run with the
wind: 7.7 times the interior on an equatorial edge row); the ghost halo reads across an edge as well as inside a face."""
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


def _run(w, nbr, e, hops=200, sl=True, d=None, ghost=False):
    n = len(nbr)
    B = np.ones(n, np.float32)
    Q = np.zeros(n, np.float32)
    cap = np.full(n, 0.5, np.float32)
    before = causes.sand_total(B, Q)
    if sl:
        R = 5232500.0
        idx, wt = causes.sl_stencil(d, w, N, R * (np.pi / 2) / N, R)
        halo = causes.ghost_halo(N) if ghost else causes.halo_index(N, nbr)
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
    for ghost in (False, True):
        B, Q, before = _run(10.0 * east, nbr, e, d=d, ghost=ghost)
        S = B + Q
        band = np.abs(lat) < 55
        ref = np.median(S[band & ~seam])
        r = S[band & seam] / ref
        assert 0.8 < np.percentile(r, 1) and np.percentile(r, 99) < 1.25, (ghost, np.percentile(r, [1, 50, 99]), ref)
        assert abs(causes.sand_total(B, Q) - before) < 1e-4 * before


def _solid_body(d):
    ax = np.array([0.3, 0.9, 0.2]) / np.linalg.norm([0.3, 0.9, 0.2])
    return 10.0 * np.cross(ax, d)


def test_the_ghost_halo_reads_a_faces_own_cells_exactly():
    cells, wts, ring = causes.ghost_halo(N)
    M = N + 2
    own = np.arange(6 * M * M).reshape(6, M, M)[:, 1:-1, 1:-1].ravel()
    assert len(ring) + len(own) == 6 * M * M and not np.isin(ring, own).any()
    x = np.random.default_rng(3).random(6 * N * N).astype(np.float32)
    assert np.array_equal(causes.haloed_read(x, (cells, wts, ring)), causes._halo_read(x, cells, wts))
    assert np.array_equal(cells[own, 0], np.arange(6 * N * N)) and np.all(wts[own, 0] == 1) and np.all(wts[own, 1:] == 0)
    assert np.allclose(wts.sum(1), 1, atol=1e-6) and cells.min() >= 0 and cells.max() < 6 * N * N


def test_a_uniform_field_stays_uniform_with_the_ghost_halo():
    d, nbr, e, east, lat, seam = _graph()
    R = 5232500.0
    idx, wt = causes.sl_stencil(d, _solid_body(d), N, R * (np.pi / 2) / N, R)
    halo = causes.ghost_halo(N)
    x = np.ones(len(d), np.float32)
    for _ in range(50):
        x = causes._gather(causes.haloed_read(x, halo), idx, wt)
    assert np.abs(x - 1).max() < 1e-5


def test_the_ghost_halo_reads_a_smooth_field_across_cube_edges_as_well_as_inside_a_face():
    """One hop is a bilinear read at the departure points: across an edge the copied halo cell sits off along the edge
    and the read errs most there; the ghost halo's error at an edge is a face's own."""
    d, nbr, e, east, lat, seam = _graph()
    R = 5232500.0
    step = 0.6 * R * (np.pi / 2) / N
    w = _solid_body(d)
    idx, wt = causes.sl_stencil(d, w, N, step, R)
    wh = w / np.linalg.norm(w, axis=1, keepdims=True)
    p = d * np.cos(step / R) - wh * np.sin(step / R)
    p /= np.linalg.norm(p, axis=1, keepdims=True)
    f = lambda q: 1 + 0.5 * q[:, 0] + 0.3 * q[:, 1] * q[:, 2] + 0.2 * q[:, 2] ** 2
    x = f(d).astype(np.float32)
    M = N + 2
    rc = idx % (M * M)
    touches = np.any((rc // M == 0) | (rc // M == M - 1) | (rc % M == 0) | (rc % M == M - 1), axis=1)
    err = {}
    for name, halo in (("copy", causes.halo_index(N, nbr)), ("ghost", causes.ghost_halo(N))):
        out = causes._gather(causes.haloed_read(x, halo), idx, wt)
        err[name] = np.abs(out - f(p))
    inside = np.percentile(err["ghost"][~touches], 99)
    edge_ghost = np.percentile(err["ghost"][touches], 99)
    edge_copy = np.percentile(err["copy"][touches], 99)
    assert edge_ghost < 2.0 * inside, (edge_ghost, inside, edge_copy)
    assert edge_copy > 2.0 * edge_ghost, (edge_ghost, inside, edge_copy)
