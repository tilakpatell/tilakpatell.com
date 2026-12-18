"""Checks of dunefield.py: the heartland is dunes v001's, the planet's dunes are a pure function of position, the
charts' seams do not step, and far from the heartland the dunes stand turned to the true wind, unstretched.

    python -m pytest scripts/houdini/world/planet/test_dunefield.py -q

Reads the published dunes (planet/map/dunes/current.json), map v002's masks and work/r4096h's sand and winds;
skipped where they are absent.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
import dunes  # noqa: E402
import dunefield as DF  # noqa: E402
from backdrop import Chart  # noqa: E402

pytestmark = pytest.mark.skipif(
    not ((DF.DUNES / "current.json").exists() and (DF.MAP / "planet" / "masks.npy").exists()
         and (DF.WORK / "sand.npy").exists()), reason="no published dunes or map data")

FAR = (39.719, 145.884)        # an erg (sand over 60 m for 50 km round) on face 2, 8,000 km from the heartland, 50.3 degrees
                                # from the face's centre (its chart stretches the ground 1.14 across the radius there)
DUNE_SEA = (28812.0, 154312.0)  # heartland chart metres: the Dune Sea's middle (dunes.sheet_mixed's centre)


@pytest.fixture(scope="module")
def env():
    F = DF.published(keep=3)
    I = DF.PlanetInputs()
    return F, I, DF.Charts.of(I)


def lattice(lat, lon, cell, i0, i1, j0, j1, R):
    """Directions of a lattice on a local chart about (lat, lon): column i at x = i cell, row j at z = j cell, so
    two windows of one lattice hold the same floats at the same (i, j)."""
    X, Z = np.meshgrid(np.arange(i0, i1) * cell, np.arange(j0, j1) * cell)
    return Chart(lat, lon, R).dirs(X, Z)


# ------------------------------------------------------------------------------------------- a. the heartland
@pytest.mark.parametrize("x0, z0, cell, nx, nz", [(-74312.0, -45688.0, 1.0, 300, 200), (DUNE_SEA[0], DUNE_SEA[1], 2.0, 300, 200),
                                                  (180000.0, -65000.0, 250.0, 160, 120)])
def test_heartland_is_dunes_v001(env, x0, z0, cell, nx, nz):
    """Inside landKm, away from its band and from the cube's edges, dunefield gives dunes_at read with MapInputs
    at the same ground (the same chart metres), every output."""
    F, I, C = env
    X, Z = np.meshgrid(x0 + np.arange(nx) * cell, z0 + np.arange(nz) * cell)
    M = I.at(X, Z)
    d = I.dirs(X, Z)
    flat = {"toward": M["toward"].ravel(), "supply": M["supply"].ravel(), "weights": {k: np.ravel(v) for k, v in M["weights"].items()}}
    dr = DF.draa_override(d.reshape(-1, 3), np.full(X.size, cell), flat, I.R)   # draa.py's draa when dunes.json asks
    dr = None if dr is None else {k: v.reshape(X.shape) for k, v in dr.items()}
    ref = dunes.dunes_at(X, Z, cell, M["toward"], M["weights"], M["supply"], F, dr)
    assert (C.weights(d)[..., 0] == 1).all()
    got = DF.field_at(d, cell, F, I, charts=C)
    tol = 1e-9 if dr is None else 1e-6   # draa.py's numpy transcendentals may differ in the last bit with the batch
    for k in ref:
        assert np.abs(got[k] - ref[k]).max() < tol, (k, np.abs(got[k] - ref[k]).max())
    assert np.ptp(got["h"]) > 1.0


def test_published_fixtures_read_back(env):
    """dunes v001's fixtures read back through dunes_at, and through the faces' affine read with the identity
    (so _hex_read_affine is dunes._hex_read with the offset taken to ground metres, nothing else)."""
    F, I, C = env
    fx = json.loads((F.dir / "fixtures.json").read_text())
    pts = fx["points"]
    X = np.array([p["x"] for p in pts])
    Z = np.array([p["z"] for p in pts])
    Cm = np.array([p["cell_m"] for p in pts])
    T = np.array([p["toward_deg"] for p in pts])
    S = np.array([p["supply"] for p in pts])
    W = {k: np.array([p["weights"][k] for p in pts]) for k in dunes.SMALL + dunes.DRAA}
    eye = np.tile([1.0, 0.0, 0.0, 1.0], (len(pts), 1))
    for fields in (F, DF.ChartFields(F, eye)):
        out = dunes.dunes_at(X, Z, Cm, T, W, S, fields)
        for k in out:
            want = np.array([p["expect"][k] for p in pts])
            assert np.allclose(out[k], want, rtol=0, atol=1e-9), k


def test_jacobian_closed_form(env):
    """The charts' closed-form Jacobian is chart metres a few metres east and north, and its determinant is
    theta / sin(theta)."""
    F, I, C = env
    rng = np.random.default_rng(4)
    d = rng.normal(size=(400, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    E, N = cube.east_north(d)
    h = 3.0
    for k in range(7):
        J, det = C.jacobian(k, d)
        cols = []
        for g in (E, N):
            p = d + g * (h / C.R)
            m = d - g * (h / C.R)
            p /= np.linalg.norm(p, axis=1, keepdims=True)
            m /= np.linalg.norm(m, axis=1, keepdims=True)
            xp, zp = C.xy(k, p)
            xm, zm = C.xy(k, m)
            # the step's own length on the sphere: 2 R asin(|p - m| / 2) over 2 h (it is a chord of an arc)
            arc = 2 * C.R * np.arcsin(np.linalg.norm(p - m, axis=1) / 2) / (2 * h)
            cols.append(np.stack([(xp - xm) / (2 * h), (zp - zm) / (2 * h)], -1) / arc[:, None])
        Jn = np.stack(cols, -1)
        ok = np.arccos(np.clip(DF.dot3(d, C.frames[k][0]), -1, 1)) < np.radians(120)  # away from the antipode
        assert np.abs(Jn - J)[ok].max() < 1e-5, k
        th = np.arctan2(np.linalg.norm(np.cross(C.frames[k][0], d), axis=1), DF.dot3(d, C.frames[k][0]))
        assert np.allclose(det, th / np.sin(th), rtol=1e-12)
        assert np.allclose(np.linalg.det(J), det, rtol=1e-9)


def test_inputs_are_mapinputs_inside_a_face_and_cross_at_edges(env):
    F, I, C = env
    X, Z = np.meshgrid(np.linspace(-90000, 90000, 40), np.linspace(-60000, 200000, 40))
    M = I.at(X, Z)
    P = I.at_dirs(I.dirs(X, Z))
    for k in ("supply", "sand", "rdp", "toward"):
        assert np.array_equal(M[k], P[k]), k
    # across the edge of faces 2 and 5 at 2 km a step (a texel), 50 m apart: the bearing never steps
    p = cube.dir_of_latlon(35.896, 46.367)
    nf, ng = cube.FACES[2][0], cube.FACES[5][0]
    m = (nf - ng) / math.sqrt(2)
    mt = m - (m @ p) * p
    mt /= np.linalg.norm(mt)
    s = np.arange(-8000.0, 8000.0, 50.0) / C.R
    d = p[None] * np.cos(s)[:, None] + mt[None] * np.sin(s)[:, None]
    Pd = I.at_dirs(d)
    tw = np.unwrap(np.radians(Pd["toward"]))
    assert np.abs(np.diff(np.degrees(tw))).max() < 0.5
    assert np.abs(np.diff(Pd["sand"])).max() < 2.0


# ------------------------------------------------------------------------------------------- b. position-stable
@pytest.mark.parametrize("lat, lon, cell, why", [(35.896, 46.367, 8.0, "across the edge of faces 2 and 5"),
                                                 (FAR[0], FAR[1], 2.0, "inside face 2"),
                                                 (13.309, 17.057, 8.0, "across the landKm circle")])
def test_windows_agree(env, lat, lon, cell, why):
    """Two overlapping windows of one lattice, each read on its own, agree sample for sample where they overlap."""
    F, I, C = env
    A = lattice(lat, lon, cell, -260, 140, -150, 100, I.R)
    B = lattice(lat, lon, cell, -123, 277, -59, 191, I.R)
    DA = DF.field_at(A, cell, F, I, charts=C)
    DB = DF.field_at(B, cell, F, I, charts=C)
    # shared: i in [-123, 140), j in [-59, 100)
    sa = (slice(-59 + 150, 100 + 150), slice(-123 + 260, 140 + 260))
    sb = (slice(0, 159), slice(0, 263))
    assert np.array_equal(A[sa], B[sb])
    for k in DA:
        assert np.array_equal(DA[k][sa], DB[k][sb]), (why, k)
    W = C.weights(A)
    nread = (W > 0).sum(-1)
    if "inside" in why:
        assert (nread == 1).all()
    else:
        assert (nread >= 2).mean() > 0.2, why  # the band is in the windows: the blend path is what agrees


# ------------------------------------------------------------------------------------------- c. no seams
def profile(I, p, m, half_m, step):
    """Directions along the great circle through p toward the tangent m, from -half_m to half_m."""
    mt = m - (m @ p) * p
    mt /= np.linalg.norm(mt)
    s = np.arange(-half_m, half_m + step / 2, step)
    a = s / I.R
    return s, p[None] * np.cos(a)[:, None] + mt[None] * np.sin(a)[:, None]


def seam_steps(F, I, C, d, s, cell):
    D = DF.field_at(d, cell, F, I, charts=C)
    dh = np.abs(np.diff(D["h"]))
    mid = 0.5 * (s[1:] + s[:-1])
    band = np.abs(mid) <= C.B / 2 + cell
    return D, dh[band].max(), dh[~band].max(), np.ptp(D["h"][np.abs(s) <= C.B / 2]), np.ptp(D["h"][np.abs(s) > C.B / 2])


def test_no_seam_at_landkm(env):
    """A profile at 25 m across the landKm circle in erg (azimuth 155.75 from the heartland's centre): the steps
    within the band no bigger than the biggest away from it, or than a slip face's (tan 34 x 25 m); the band's
    relief not flattened."""
    F, I, C = env
    c, e, n = C.frames[0]
    az, th = math.radians(155.75), C.L / C.R
    p = c * math.cos(th) + math.sin(th) * (math.cos(az) * n + math.sin(az) * e)
    radial = -c * math.sin(th) + math.cos(th) * (math.cos(az) * n + math.sin(az) * e)
    assert I.at_dirs(p[None])["erg"][0] > 0.9
    across = np.cross(c * 0 + p, radial)
    rbs, ras = [], []
    for off in (0.0, 700.0, 1400.0):    # three profiles 700 m apart: one may run down a draa's corridor (flat)
        q = p * math.cos(off / I.R) + across * math.sin(off / I.R)
        s, d = profile(I, q, radial, 15000.0, 25.0)
        W = C.weights(d)
        assert W[0, 0] == 1 and W[-1, 0] == 0 and ((W[:, 0] > 0) & (W[:, 0] < 1)).any()
        D, band, away, rb, ra = seam_steps(F, I, C, d, s, 25.0)
        assert band <= max(away, math.tan(math.radians(34)) * 25.0), (band, away)
        # the charts blend only what is read on them: the small dunes (h less draa; draa.py's draa need no chart)
        sm = D["h"] - D["draa"]
        rbs.append(np.ptp(sm[np.abs(s) <= C.B / 2]))
        ras.append(np.ptp(sm[np.abs(s) > C.B / 2]))
    assert max(rbs) >= 0.5 * max(ras), (rbs, ras)


def test_no_seam_at_a_cube_edge(env):
    F, I, C = env
    p = cube.dir_of_latlon(35.896, 46.367)
    nf, ng = cube.FACES[2][0], cube.FACES[5][0]
    assert I.at_dirs(p[None])["erg"][0] > 0.9
    s, d = profile(I, p, (nf - ng) / math.sqrt(2), 15000.0, 25.0)
    W = C.weights(d)
    assert W[0, 6] == 1 and W[-1, 3] == 1
    D, band, away, rb, ra = seam_steps(F, I, C, d, s, 25.0)
    assert band <= max(away, math.tan(math.radians(34)) * 25.0), (band, away)
    assert rb >= 0.5 * ra, (rb, ra)


# ------------------------------------------------------------------------------------------- d. turned right far away
def spacing(h, cell):
    """Crest spacing (m): the power-weighted mean wavenumber about the radial spectrum's peak (Hann windowed)."""
    n = h.shape[0]
    w = np.hanning(n)
    P = np.abs(np.fft.fft2((h - h.mean()) * w[:, None] * w[None, :])) ** 2
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n)))
    kb = np.round(k * n).astype(np.int64)
    Pr = np.bincount(kb.ravel(), P.ravel(), minlength=n)[: n // 2]
    Pr[:3] = 0
    kp = int(np.argmax(np.convolve(Pr, np.ones(3) / 3, mode="same")))
    band = np.arange(max(3, kp // 2), min(n // 2, 2 * kp + 1))
    kbar = np.sum(Pr[band] * band) / np.sum(Pr[band])
    return n * cell / kbar


def test_far_erg_turned_right_and_unstretched(env):
    """At an erg 8,000 km away on face 2 (its chart stretches the ground across the radius by 1.14 there): the
    slip faces of a 2 km window at 2 m face the true drift, and the transverse dunes' spacing is the heartland's."""
    F, I, C = env
    import landform
    rec = landform.load_recipe()
    g = lattice(FAR[0], FAR[1], 500.0, -2, 3, -2, 3, I.R)
    w = landform.areas_at(g, DF.MAP, rec)
    assert w[..., landform.ERG].min() > 0.5
    h = np.empty((1000, 1000))
    st = np.zeros(2)
    for j0 in range(-500, 500, 250):  # in blocks of rows: the RAM rule
        d = lattice(FAR[0], FAR[1], 2.0, -500, 500, j0, j0 + 250, I.R)
        assert (C.weights(d)[..., 3] == 1).all()  # face 2's chart alone
        h[j0 + 500:j0 + 750] = DF.field_at(d, 2.0, F, I, charts=C)["h"]
        tw = np.radians(I.at_dirs(d[::10, ::10])["toward"])
        st += [np.sin(tw).sum(), np.cos(tw).sum()]
    mean_tw = math.degrees(math.atan2(st[0], st[1]))
    J, det = C.jacobian(3, lattice(FAR[0], FAR[1], 1.0, 0, 1, 0, 1, I.R)[0])
    assert det[0] > 1.13
    gz, gx = np.gradient(h, 2.0)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    lee = slope > 28.0
    assert lee.mean() > 0.003, lee.mean()
    asp = np.arctan2(-gx[lee], -gz[lee])
    mean_asp = math.degrees(math.atan2(np.sin(asp).sum(), np.cos(asp).sum()))
    off = abs((mean_asp - mean_tw + 180) % 360 - 180)
    assert off < 35.0, (mean_asp, mean_tw)
    del h, gz, gx, slope, lee, asp
    # the same kind, the same wind and sand, far away and in the heartland: one spacing
    one = {k: (1.0 if k == "transverse_small" else 0.0) for k in dunes.SMALL + dunes.DRAA}
    sp = {}
    for name, (lat, lon) in (("far", FAR), ("heart", tuple(float(v[0]) for v in cube.latlon_of_dirs(I.dirs(np.array([DUNE_SEA[0]]), np.array([DUNE_SEA[1]])))))):
        dd = lattice(lat, lon, 8.0, -320, 320, -320, 320, I.R)
        Io = {"supply": 1.0, "toward": mean_tw % 360, "weights": one}
        sp[name] = spacing(DF.field_at(dd, 8.0, F, I, I=Io, charts=C)["h"], 8.0)
        del dd
    assert abs(sp["far"] / sp["heart"] - 1) < 0.15, sp


def test_erg_relief_at_contract(env):
    """erg_relief_at: shapes, and level + dunes is the field read at the window's cell."""
    F, I, C = env
    d = lattice(FAR[0], FAR[1], 4.0, -60, 60, -40, 40, I.R).reshape(-1, 3)
    rd, idr = DF.erg_relief_at(d, I.l1_cell(), None, None, 0, "draa", F, I)
    rf, idf = DF.erg_relief_at(d, 4.0, None, None, 0, "dunes", F, I)
    assert rd.shape == idr.shape == rf.shape == idf.shape == (d.shape[0],)
    full = DF.field_at(d, 4.0, F, I, charts=C)
    assert np.allclose(rd + rf, full["h"], atol=1e-9)
    assert 0 <= idf.min() and idf.max() <= 1
    cover = np.full(d.shape[0], 0.2)
    rc, _ = DF.erg_relief_at(d, 4.0, cover, None, 0, "dunes", F, I)
    assert np.abs(rc - rf).max() > 0.5  # the caller's cover is the supply
