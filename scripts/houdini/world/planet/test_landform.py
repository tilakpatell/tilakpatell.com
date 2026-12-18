"""Checks of landform.py on small grids: the detail agrees where windows overlap, the ground is sane, a
chott's floor is flat and the column's inverse run only climbs.

    python -m pytest scripts/houdini/world/planet/test_landform.py -q
"""
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
import landform as L  # noqa: E402

RECIPE = L.load_recipe()
R = RECIPE["body"]["radiusKm"] * 1000.0
SEED = 1977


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
