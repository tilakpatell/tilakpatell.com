"""Checks of landform.py: the detail agrees where windows overlap, the ground is sane, a chott's floor is flat, the
column's inverse run only climbs, and the windows are position-stable: per area, two overlapping windows of one
chart agree sample for sample (heights and every mask) at 250 m and at 4 m; a tile is the same whichever window
asked for it first; two 1 m windows of 2 km, 1 km apart, at the Lars homestead agree in their shared kilometre
(height within 0.01 m, masks within 1/255); and so do two 4 m windows across the front where jundland meets the
flats.

    python -m pytest scripts/houdini/world/planet/test_landform.py -q        (-s prints the differences)

The window tests read map v002 (C:/Users/tilak/tatooine-master/planet/map/v002) and are skipped without it.
"""
import copy
import os
import sys
from pathlib import Path

import numpy as np
import pytest
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
import landform as L  # noqa: E402

RECIPE = L.load_recipe()
R = RECIPE["body"]["radiusKm"] * 1000.0
SEED = 1977
MAP = L.MASTER / "planet" / "map" / "v002"
# a point well inside each area (the sheet's 4 m centres): its landform is in every window about it
AT = dict(erg=(33.877, 8.130), jundland=(33.585, 7.639), mesas=(37.295, -11.301), chott=(33.441, 8.306),
          flats=(32.947, 8.300), ranges=(12.940, 57.437), canyons=(39.528, -17.271))


def face_window(i0, j0, n, N):
    c = cube.centres(N)
    S, T = np.meshgrid(c[i0:i0 + n], c[j0:j0 + n])
    return cube.dirs_of(0, S, T)


def synthetic(dirs, cell, weights, height):
    H, W = dirs.shape[:2]
    masks = np.zeros((H, W, 8), np.float32)
    masks[..., 1] = 0.6
    masks[..., 4] = 0.6
    masks[..., 3] = 0.5
    masks[..., 5] = (128 + 16) / 255.0
    masks[..., 6] = 128 / 255.0
    areas = np.broadcast_to(np.asarray(weights, np.float32), (H, W, len(L.AREAS))).copy()
    return dict(height=height.astype(np.float32), masks=masks, wind_step=0.25), areas


def test_detail_agrees_where_windows_overlap():
    N = 1 << 17
    a = face_window(60000, 70000, 48, N)
    b = face_window(60020, 70010, 48, N)
    w = np.full((48, 48, len(L.AREAS)), 1.0 / len(L.AREAS), np.float32)
    cell = R * (np.pi / 2) / N
    for fine in (False, True):
        da = L.detail_of(a, cell, w, RECIPE, SEED, fine)
        db = L.detail_of(b, cell, w, RECIPE, SEED, fine)
        assert np.abs(da).max() > 0
        np.testing.assert_allclose(da[10:, 20:], db[:38, :28], rtol=0, atol=1e-5)


def test_heights_finite_and_ground_in_range():
    cell = 250.0
    _, dirs, _ = L.chart_grid(33.6, 8.0, 63 * cell, cell, R)
    H, W = dirs.shape[:2]
    jj, ii = np.mgrid[0:H, 0:W]
    height = 300 + 200 * np.sin(ii / 9.0) * np.cos(jj / 13.0) + 2.0 * ii
    parent, _ = synthetic(dirs, cell, np.ones(7) / 7, height)
    areas = np.zeros((H, W, 7), np.float32)
    for k in range(7):
        areas[..., k] = ndimage.gaussian_filter(((ii * 7) // W == k).astype(np.float32), 3)
    areas /= areas.sum(-1, keepdims=True)
    res = L.generate(dirs, cell, parent, areas, RECIPE, SEED)
    assert np.isfinite(res["height"]).all()
    assert res["ground"].shape == (H, W, len(L.GROUND))
    assert res["ground"].min() >= 0 and res["ground"].max() <= 1
    assert res["bed"].dtype == np.uint8 and res["area"].max() <= 6


def test_chott_floor_is_flat():
    cell = 125.0
    _, dirs, _ = L.chart_grid(33.25, 8.73, 63 * cell, cell, R)
    H, W = dirs.shape[:2]
    jj, ii = np.mgrid[0:H, 0:W]
    r = np.hypot(ii - W / 2, jj - H / 2) * cell
    height = -10 + (r / 1000.0) ** 2 * 3
    weights = np.zeros(7)
    weights[L.CHOTT] = 1
    parent, areas = synthetic(dirs, cell, weights, height)
    res = L.generate(dirs, cell, parent, areas, RECIPE, SEED)
    floor = res["aux"]["chott_floor"]
    pan = res["height"] < floor + 0.5
    inner = ndimage.binary_erosion(pan, iterations=1)
    assert inner.sum() > 50
    assert float(res["height"][inner].std()) < 0.1


def test_column_inverse_climbs():
    col = L.Column(RECIPE["areas"]["column"])
    w = np.linspace(-3 * col.Wtot, 3 * col.Wtot, 20001)
    z = col.Winv(w)
    assert (np.diff(z) >= -1e-9).all()
    np.testing.assert_allclose(col.W(z), w, atol=0.5)
    zz = np.linspace(-500, 1500, 4001)
    assert (np.diff(col.W(zz)) > 0).all()


# ------------------------------------------------------------------------------------------- seams
needs_map = pytest.mark.skipif(not (MAP / "planet" / "height.npy").exists(), reason="map v002 not on this machine")
# the 1 m windows need about 1.5 GB: run them only when asked (TAT_HEAVY_TESTS=1), never under a lane's tight cap
heavy = pytest.mark.skipif(os.environ.get("TAT_HEAVY_TESTS") != "1", reason="heavy (about 1.5 GB): set TAT_HEAVY_TESTS=1")


@pytest.fixture(autouse=True)
def _fresh_tiles():
    """Every test starts and ends with an empty, small tile cache, so a process's memory is one test's (about 0.5 GB),
    not the suite's."""
    L.TILE_CACHE.update(L1=4, L2=16)
    L.clear_tiles()
    yield
    L.clear_tiles()


HEIGHT_TOL = 0.01         # metres
MASK_TOL = 1.0 / 255.0    # a mask's quantum as written (uint8)
# the Lars homestead: places' lars_homestead, x 3000 m east, z -3600 m north on the land chart about 33.6 N 8.0 E
LAND = (33.6, 8.0)
LARS = (3000.0, -3600.0)
# a line from the Jundland's heart out past its south-west edge (the canon ellipse is rock whatever the map); the
# front is found on it (front_of), since the edge's place follows the recipe's warps
FRONT_LINE = ((33.585, 7.639), (32.79, 5.92))


def windows(chart, size_km, cell, at_a, at_b, cold=False, recipe=None):
    """Two make_window calls on one chart, centred at at_a and at_b (metres east, north); cold: every tile made
    again for the second."""
    RECIPE = recipe or globals()["RECIPE"]
    mp = L.Map(MAP)
    L.QUIET["on"] = True
    try:
        L.clear_tiles()
        ra = L.make_window(0.0, 0.0, size_km, cell, mp, RECIPE, SEED, chart=chart, at=at_a)
        if cold:
            L.clear_tiles()
        rb = L.make_window(0.0, 0.0, size_km, cell, mp, RECIPE, SEED, chart=chart, at=at_b)
    finally:
        L.QUIET["on"] = False
    return ra, rb


def differences(ra, rb):
    """Every field of two windows of one chart and cell at the samples they share: per field the max and the 99th
    percentile of |a - b| (the masks by name), the shared samples' count and the heights' range there."""
    cell = ra["cell"]
    i = int(round((rb["x0"] - ra["x0"]) / cell))
    j = int(round((rb["z0"] - ra["z0"]) / cell))
    n = ra["height"].shape[0]
    assert 0 <= i < n and 0 <= j < n

    def pair(a, b):
        return a[j:, i:].astype(np.float64), b[:n - j, :n - i].astype(np.float64)

    fields = dict(height=(ra["height"], rb["height"]), slope=(ra["slope"], rb["slope"]), bed=(ra["bed"], rb["bed"]),
                  area=(ra["area"], rb["area"]))
    for k, g in enumerate(L.GROUND):
        fields[g] = (ra["ground"][..., k], rb["ground"][..., k])
    out = {}
    for name, (a, b) in fields.items():
        a, b = pair(a, b)
        d = np.abs(a - b)
        out[name] = dict(max=float(d.max()), p99=float(np.percentile(d, 99)))
    out["shared"] = int((n - j) * (n - i))
    out["heightPtp"] = float(np.ptp(pair(ra["height"], rb["height"])[0]))
    return out


def report(name, d):
    print(f"\n{name}: shared {d['shared']} samples, height range {d['heightPtp']:.2f} m")
    for k, v in d.items():
        if isinstance(v, dict):
            print(f"  {k:9s} max {v['max']:.3g}  p99 {v['p99']:.3g}")


def agree(d, height_tol=HEIGHT_TOL, mask_tol=MASK_TOL):
    assert d["height"]["max"] <= height_tol, d["height"]
    for g in L.GROUND:
        assert d[g]["max"] <= mask_tol, (g, d[g])
    assert d["bed"]["max"] == 0 and d["area"]["max"] == 0


def seam(area, cell, n, shift, cold=False):
    """Two windows of n cells on one chart about an area's point, the second `shift` cells (east, north) on."""
    chart = L.Chart(*AT[area], R)
    size_km = (n - 1) * cell / 1000.0
    return differences(*windows(chart, size_km, cell, (0.0, 0.0), (shift[0] * cell, shift[1] * cell), cold))


@needs_map
@pytest.mark.parametrize("area", L.AREAS)
def test_windows_agree_at_250m(area):
    d = seam(area, 250.0, 41, (17, 11))
    report(f"{area} 250 m", d)
    assert d["heightPtp"] > 0.5
    agree(d)


@needs_map
@pytest.mark.parametrize("area", L.AREAS)
def test_windows_agree_at_4m(area):
    d = seam(area, 4.0, 161, (70, 45))
    report(f"{area} 4 m", d)
    assert d["heightPtp"] > 0.05
    agree(d)


@needs_map
def test_tiles_do_not_depend_on_the_window_that_asked():
    d = seam("jundland", 4.0, 121, (90, 60), cold=True)
    report("jundland 4 m, tiles made again", d)
    agree(d)


@needs_map
@heavy
def test_lars_1m_windows_agree():
    """Two 1 m windows of 2 km on the land chart, centred 500 m west and east of the Lars homestead: every field
    in their shared 1 x 2 km."""
    chart = L.Chart(*LAND, R)
    ra, rb = windows(chart, 2.0, 1.0, (LARS[0] - 500.0, LARS[1]), (LARS[0] + 500.0, LARS[1]))
    d = differences(ra, rb)
    report("Lars homestead 1 m", d)
    assert d["shared"] == 1001 * 2001
    agree(d)


def front_of(rec):
    """The first place on FRONT_LINE (4001 points, about 40 m apart, read as the 4 m windows read) where jundland gives way to the flats."""
    (a0, o0), (a1, o1) = FRONT_LINE
    t = np.linspace(0.0, 1.0, 4001)
    lat, lon = a0 + t * (a1 - a0), o0 + t * (o1 - o0)
    d = np.stack([cube.dir_of_latlon(a, o) for a, o in zip(lat, lon)])[None]
    a = L.areas_at(L.warp_dirs(d, 4.0, rec, rec["map"]["seed"]), L.Map(MAP), rec).argmax(-1)[0]
    k = np.where((a[:-1] == L.JUND) & (a[1:] == L.FLATS))[0]
    assert k.size, "no jundland-to-flats front on FRONT_LINE"
    return float(lat[k[0]]), float(lon[k[0]])


@needs_map
def test_windows_agree_across_jundland_to_flats():
    """Two 4 m windows of 1.6 km over the front where jundland's rock meets the flats: both areas in the overlap,
    and the overlap the same in both. On the map's own areas (no region carried out), though the front lies far
    from region v002."""
    rec = copy.deepcopy(RECIPE)
    rec["areas"].pop("fromRegion", None)
    chart = L.Chart(*front_of(rec), R)
    ra, rb = windows(chart, 1.6, 4.0, (0.0, 0.0), (480.0, 320.0), recipe=rec)
    d = differences(ra, rb)
    report("jundland to flats 4 m", d)
    area = ra["area"][80:, 120:]
    assert (area == L.JUND).mean() > 0.1 and (area == L.FLATS).mean() > 0.1
    agree(d)


@needs_map
def test_levels_blend_across_a_cube_edge():
    """L1 read along a parallel across the +X/+Z cube edge (longitude 45 W) in mesas country at 125 m steps: the
    step at the edge is no bigger than the steps away from it (a level read on its own face only stepped 103 m and
    142 m here)."""
    mp = L.Map(MAP)
    L.QUIET["on"] = True
    try:
        for lat in (9.57, 9.60):
            dl = np.degrees(125.0 / (R * np.cos(np.radians(lat))))
            lons = -45.0 + dl * (np.arange(-80, 81) + 0.37)
            d = np.stack([cube.dir_of_latlon(lat, lo) for lo in lons])[None]
            F, _ = L.sample_level(d, "L1", mp, RECIPE, SEED, fields=["h"])
            st = np.abs(np.diff(F["h"][0]))
            k = int(np.nonzero(np.diff(cube.face_of(d[0])[0]))[0][0])
            away = np.r_[st[:k - 20], st[k + 20:]]
            print(f"\nlat {lat}: edge step {st[k - 1:k + 2].max():.2f} m, away max {away.max():.2f} m")
            assert st[k - 1:k + 2].max() <= away.max()
    finally:
        L.QUIET["on"] = False


@needs_map
def test_p0b_blocks_agree_at_common_nodes():
    """mgr-planet's P0b seam case: face 5 blocks (tj 57, ti 15) and (57, 16), core 256 and halo 64 on the 32768
    lattice, each made with every tile made again: their 384 x 128 common nodes agree in every field (the
    landform at af4f9ffd4b differed there by 58.8 m P95, 239 m max)."""
    mp = L.Map(MAP)
    L.QUIET["on"] = True
    try:
        L.clear_tiles()
        a = L.face_tile(5, 15, 57, mp, RECIPE, SEED, halo=64)
        L.clear_tiles()
        b = L.face_tile(5, 16, 57, mp, RECIPE, SEED, halo=64)
    finally:
        L.QUIET["on"] = False
    assert a["index"]["i0"] == 3776 and b["index"]["i0"] == 4032 and a["height"].shape == (384, 384)
    sa, sb = np.s_[:, 256:], np.s_[:, :128]
    dh = np.abs(a["height"][sa].astype(np.float64) - b["height"][sb])
    dg = np.abs(a["ground"][sa].astype(np.float64) - b["ground"][sb])
    print(f"\nP0b f5 c57 15/16: height ptp {np.ptp(a['height'][sa]):.1f} m, |dh| max {dh.max():.3g} m, "
          f"ground max {dg.max():.3g}, bed diff {(a['bed'][sa] != b['bed'][sb]).sum()}")
    assert np.ptp(a["height"][sa]) > 1.0
    assert dh.max() <= HEIGHT_TOL and dg.max() <= MASK_TOL
    assert (a["bed"][sa] == b["bed"][sb]).all() and (a["area"][sa] == b["area"][sb]).all()


@needs_map
def test_areas_do_not_depend_on_the_window_face():
    """Two grids straddling the +X/+Z cube edge (45 W, 9.6 N), one centred on each face, overlapping: the area
    weights at their shared points are the same (they were read on the face under the window's centre)."""
    mp = L.Map(MAP)
    lat = np.linspace(9.45, 9.75, 31)
    lon_a = np.linspace(-45.30, -44.94, 37)
    lon_b = np.linspace(-45.06, -44.70, 37)
    da = np.stack([[cube.dir_of_latlon(a, o) for o in lon_a] for a in lat])
    db = np.stack([[cube.dir_of_latlon(a, o) for o in lon_b] for a in lat])
    assert cube.face_of(da[15, 18])[0] != cube.face_of(db[15, 18])[0]
    wa, wb = L.areas_at(da, mp, RECIPE), L.areas_at(db, mp, RECIPE)
    d = np.abs(wa[:, 24:].astype(np.float64) - wb[:, :13])
    print(f"\nareas across the cube edge: max |dw| {d.max():.3g}")
    assert d.max() < 1e-6


@needs_map
def test_area_borders_do_not_follow_the_map_grid():
    """Face 2, L1 tile 64_101's east edge (face i 26112, a 2 km map cell line): read in place, map v002's province
    put a straight 12.75 km jundland|mesa border on that column (rows 200-250 all changed area across it; the v003
    bake's verify flagged it as a seam). Read at province_warp's places the border wanders: no run of more than
    20 rows (5 km) changes area across that one column."""
    mp = L.Map(MAP)
    N, T = RECIPE["areas"]["levels"]["tiles"]["L1"]["faceN"], 256
    idx, jdx = np.arange(102 * T - 24, 102 * T + 24), np.arange(64 * T, 65 * T)
    S, Tt = np.meshgrid(-1.0 + (2.0 * idx + 1.0) / N, -1.0 + (2.0 * jdx + 1.0) / N)
    wd = L.warp_dirs(cube.dirs_of(2, S, Tt), L.level_cell(RECIPE, "L1"), RECIPE, RECIPE["map"]["seed"])
    a = L.areas_at(wd, mp, RECIPE).argmax(-1)
    c = np.concatenate([[0], (a[:, 23] != a[:, 24]).astype(np.int8), [0]])
    starts, ends = np.where(np.diff(c) == 1)[0], np.where(np.diff(c) == -1)[0]
    run = int((ends - starts).max()) if starts.size else 0
    print(f"\nlongest run of rows changing area across face 2 i 26112: {run} (was 51)")
    assert run <= 20


@pytest.mark.skipif(not (L.MASTER / "land" / "region" / "v002" / "meta.json").exists(), reason="no region v002")
def test_region_fades_end_inside_their_grid_and_not_in_a_ruled_line():
    """mgr-land 18 Dec 16:24: the region's carried fields (heights 30 km, kinds, ground) faded by plain distance from
    its rectangle, so each ended in a line parallel to its sides, and the ground's fade was cut at 7.5 km (its grid
    was widened by the kinds' blend) with weight 0.011 still to go. Every fade must reach 0 on its own grid, and at
    one distance out its weight must vary along the side."""
    for ctx, rc in ((L.region_areas(RECIPE), RECIPE["areas"]["fromRegion"]),
                    (L.region_ground(RECIPE), RECIPE["areas"]["fromRegion"])):
        fade = ctx[7]
        ring = np.concatenate([fade[0], fade[-1], fade[:, 0], fade[:, -1]])
        assert float(ring.max()) == 0.0
        G = ctx[5]
        H, W = fade.shape
        inside = fade >= 1.0 - 1e-9
        rows = np.nonzero(inside.any(1))[0]
        cols = np.nonzero(inside.any(0))[0]
        r0 = rows[0] - int(round(3000 / G))          # 3 km south of the region's south side
        line = fade[r0, cols[0] + 10:cols[-1] - 10]
        assert float(line.max() - line.min()) > 0.2, (rc["blendM"], line.min(), line.max())
    g = L.region_context(RECIPE, L.Map(MAP))[6]
    assert float(np.abs(np.concatenate([g[0], g[-1], g[:, 0], g[:, -1]])).max()) == 0.0


@pytest.mark.skipif(not (L.MASTER / "land" / "region" / "v002" / "meta.json").exists(), reason="no region v002")
def test_region_fields_from_the_disk_cache_are_the_same_bytes_and_keyed_on_the_recipe(tmp_path, monkeypatch):
    """The region's fields take ~10 s a process to make (agy-orch Package A measured 348x faster reloaded); the
    disk cache (LANDFORM_REGION_CACHE) must give the same bytes, and a recipe change must miss it."""
    import copy
    monkeypatch.setenv("LANDFORM_REGION_CACHE", str(tmp_path))
    L._REGION_CTX.clear()
    a = L.region_ground(RECIPE)
    files = sorted(tmp_path.glob("region-g-*.npz"))
    assert len(files) == 1
    L._REGION_CTX.clear()
    b = L.region_ground(RECIPE)
    assert len(a) == len(b)
    for x, y in zip(a, b):
        assert np.array_equal(np.asarray(x), np.asarray(y))
    r2 = copy.deepcopy(RECIPE)
    r2["areas"]["fromRegion"]["groundBlendM"] = float(r2["areas"]["fromRegion"]["groundBlendM"]) + 1.0
    key = ("g", __import__("json").dumps(r2["areas"]["fromRegion"], sort_keys=True))
    assert L._region_disk(key, r2, None) != files[0]
    L._REGION_CTX.clear()


def test_drift_scale_runs_the_fade_on_downwind_and_cuts_it_short_upwind():
    """astra-orch 18 Dec 16:44: the erg's front ran parallel to the region's east side (FAIL). The sand blows east
    there (drift toward 95-110 deg, RDP/DP 0.9): the erg's upwind margin lies downwind of the region's bare ground
    and its fade must run farther there, broken along the wind; upwind of the region the erg banks close; beside it
    (the shadow's sides lie along the wind) the scale is about 1. Inside the region it is 1."""
    G = 500.0
    H, W = 200, 240
    X, Z = np.meshgrid((np.arange(W) - W / 2) * G, (np.arange(H) - H / 2) * G)
    inside = (np.abs(X) < 15000) & (np.abs(Z) < 20000)
    Wd = {"leeK": 0.9, "edgeM": 3000, "maxStretch": 3.0,
          "streak": {"alongM": 20000, "acrossM": 2500, "octaves": 3, "share": 0.8, "fbmP95": 0.29}}
    s, lee = L.drift_scale(inside, X, Z, np.full((H, W), 90.0), np.full((H, W), 0.9), Wd, 7, 60000.0)
    assert np.all(s[inside] == 1.0)
    rows = np.abs(Z[:, 0]) < 15000
    east = (X[0] > 20000) & (X[0] < 40000)
    west = (X[0] < -20000) & (X[0] > -40000)
    north = Z[:, 0] > 30000
    assert float(lee[np.ix_(rows, east)].mean()) > 0.8 and float(lee[np.ix_(rows, west)].mean()) < -0.8
    assert float(np.exp(np.log(s[np.ix_(rows, east)]).mean())) < 0.6          # the fade runs ~2x farther downwind
    assert float(s[np.ix_(rows, west)].min()) > 2.0                           # and is cut short upwind
    assert abs(float(np.log(s[np.ix_(north, np.abs(X[0]) < 10000)]).mean())) < 0.05
    e = np.log(s[np.ix_(rows, east)])
    assert float(e.std(axis=0).mean()) > 1.4 * float(e.std(axis=1).mean())  # streaks: steadier along the wind (a row)
    assert np.all((s >= 1 / 3.0 - 1e-12) & (s <= 3.0 + 1e-12))
