"""landwear.wear_tile: same grid in and out, 0..1, stable, and seamless between neighbours.

    python -m pytest scripts/houdini/world/weathering/test_landwear.py
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import landwear  # noqa: E402

REC = dict(dustNy=[0.82, 0.97], patchM=[6.0, 45.0], pavementVarnish=0.7, streakFlow=[0.2, 0.45], floodFlow=[0.72, 0.9],
           leeSlopeDeg=13, reachM=64, minObstacleM=0.3, supplyFloor=0.08, fullCoverM=0.15)


def land(n=65, cell=4.0, x0=0.0):
    x = x0 + np.arange(n) * cell
    h = np.tile(10 * np.sin(x / 40.0), (n, 1)).astype(np.float32)
    h[20:30, 20:30] += 6.0                      # a butte, for a lee
    masks = dict(rock=(h > 12).astype(np.float32), sand=np.full(h.shape, 0.5, np.float32), varnish=np.full(h.shape, 0.6, np.float32))
    return h, masks


def test_shape_range_and_stable():
    h, m = land()
    a = landwear.wear_tile(h, m, 0.0, 0.0, 4.0, toward=70.0, seed=1977, recipe=REC)
    b = landwear.wear_tile(h, m, 0.0, 0.0, 4.0, toward=70.0, seed=1977, recipe=REC)
    assert set(a) == {"dust", "varnish", "streak", "drift"}
    for k, v in a.items():
        assert v.shape == h.shape and v.dtype == np.float32
        assert 0.0 <= v.min() and v.max() <= 1.0
        assert np.array_equal(v, b[k])
    assert a["drift"].max() > 0                  # the butte's lee holds sand


def test_noise_agrees_at_a_seam():
    # dust depends on the place only, so two tiles of one chart agree where they share a column
    n, cell = 65, 4.0
    h = np.zeros((n, n), np.float32)
    m = dict(sand=np.full((n, n), 0.5, np.float32))
    left = landwear.wear_tile(h, m, 0.0, 0.0, cell, toward=70.0, seed=1977, recipe=REC)
    right = landwear.wear_tile(h, m, (n - 1) * cell, 0.0, cell, toward=70.0, seed=1977, recipe=REC)
    assert np.allclose(left["dust"][:, -1], right["dust"][:, 0], atol=1e-5)
