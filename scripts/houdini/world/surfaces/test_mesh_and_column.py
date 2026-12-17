"""Tests for the 0.25 m patch mesh (ground_usd.py) and the rock column (binding.py).

    python test_mesh_and_column.py
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import binding  # noqa: E402
import ground_usd  # noqa: E402


def test_mesh_holds_form_and_rest_holds_detail():
    n, step = 201, 50
    y, x = np.mgrid[0:n, 0:n] * 0.005
    form = 0.3 * np.sin(x / 0.7) + 0.2 * y                        # metres over a metre: the mesh's
    ripple = 0.0015 * np.sin(2 * np.pi * x / 0.077)               # 3 mm on 7.7 cm: the displacement's
    h = (form + ripple).astype(np.float32)
    m = ground_usd.cell_means(h, step)
    assert m.shape == (5, 5)
    rest = h - ground_usd.upsample(m, n, step)
    form_rest = form - ground_usd.upsample(ground_usd.cell_means(form.astype(np.float32), step), n, step)
    assert np.abs(rest).max() < 0.01                              # the form stays in the mesh, edges too
    assert abs(np.ptp((rest - form_rest)[100]) - 0.003) < 0.0005  # the ripples, whole, in the rest
    assert np.allclose(h, rest + ground_usd.upsample(m, n, step), atol=1e-6)


def test_resample_is_bilinear():
    a = np.stack(np.meshgrid(np.arange(11.0), np.arange(11.0) * 2), -1)
    q = np.array([0, 2.5, 10])
    r = binding.np.asarray(ground_usd.resample(a, q))
    assert np.allclose(r[1, 1], [2.5, 5.0]) and np.allclose(r[2, 2], [10, 20])


def test_column_follows_beds():
    beds = [dict(index=1, name='grey marl', bottomM=0.0, topM=10.0, hardness=0.2, kind='soft'),
            dict(index=2, name='caprock', bottomM=10.0, topM=20.0, hardness=0.95, kind='hard')]
    z0, col, lam = binding.column(beds, binding.recipe())
    assert len(np.unique(lam[:, 0])) > 20                         # each lamina its own shift
    z = z0 + np.arange(len(col)) * binding.COLUMN_CELL_M
    cap = col[(z > 10.5) & (z < 19.5)]
    assert np.allclose(cap[:, :3].mean(0), [0.347, 0.309, 0.262], atol=0.02)
    assert (cap[:, 3] == 0.95).all() and (col[z < 9.5, 3] == 0.2).all()
    assert cap[:, 0].std() > 0.003                                # laminae, not one flat colour


def test_fit_datum():
    beds = [dict(index=1, bottomM=0.0, topM=10.0), dict(index=2, bottomM=10.0, topM=30.0)]
    y = np.linspace(76, 104, 3000)
    bed = np.where(y < 85, 1, 2).astype(float)
    pts = np.stack([np.zeros_like(y), y, np.zeros_like(y)], -1)
    d, agree = binding.fit_datum([(pts, bed)], beds)
    assert agree > 0.99 and 74.5 < d < 75.5 + 0.3


if __name__ == '__main__':
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            f()
            print('ok', k)
