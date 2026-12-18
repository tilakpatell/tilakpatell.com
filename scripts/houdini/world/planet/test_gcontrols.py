"""Ground G's two controls (astra-orch 19:30): keep_texture (A) and drained_relief (B)."""
import numpy as np
from scipy import ndimage

import causes
import landform
from backdrop import GROUND

K = {"share": 1.0, "fixed": ["rock", "ledge", "salt"], "edgeM": 3000}
RF = {"minSlope": 0.004, "maxSlope": 0.08, "wavelengthM": 4000, "octaves": 4, "fbmP95": 0.29, "ampK": 0.15,
      "valleyK": 0.6, "valleyLenM": 1500, "areaKm2": [0.0, 1.5], "basinM": 0.5, "edgeM": 3000}


def test_keep_texture_keeps_the_fixed_shares_and_the_carried_sum_and_never_goes_negative():
    rng = np.random.default_rng(1)
    base = rng.uniform(0, 1, (500, 11))
    dv = rng.normal(0, 0.5, (500, 11))
    w = rng.uniform(0, 1, 500)
    out = landform.keep_texture(base, dv, w, K)
    fx = [GROUND.index(g) for g in K["fixed"]]
    mv = [i for i in range(len(GROUND)) if i not in fx]
    assert np.array_equal(out[:, fx], base[:, fx])
    assert (out >= 0).all()
    assert (out <= 1).all()
    o = out[:, mv]
    room = ((o > 0) & (o < 1 - 1e-12)).any(1)          # conserved wherever a share it holds is not yet full
    np.testing.assert_allclose(o[room].sum(1), base[room][:, mv].sum(1), rtol=1e-9)
    assert room.mean() > 0.95
    assert ((o[~room] == 0) | (o[~room] >= 1 - 1e-12)).all()
    assert np.array_equal(landform.keep_texture(base, dv, np.zeros(500), K), base)


def _ramp(H=140, G=500.0):
    inside = np.zeros((H, H), bool)
    inside[50:90, 50:90] = True
    d = ndimage.distance_transform_edt(~inside) * G
    grid = np.where(inside, 300.0, 300.0 * np.clip(1 - d / 30000.0, 0, None))
    mh = np.zeros((H, H))
    yy, xx = np.mgrid[0:H, 0:H]
    mh -= 6.0 * np.exp(-((yy - 15) ** 2 + (xx - 120) ** 2) / 20.0)          # a real basin of the map's own, far out
    R = 5232500.0
    X, Z = (xx - H / 2) * G, (yy - H / 2) * G
    dirs = np.stack([X / R, Z / R, np.ones_like(X)], -1)
    dirs /= np.linalg.norm(dirs, axis=-1, keepdims=True)
    return grid, mh, inside, G, dirs, d


def test_drained_relief_is_zero_inside_and_beyond_the_ramp_and_makes_no_enclosed_pits():
    grid, mh, inside, G, dirs, d = _ramp()
    recipe = {"body": {"radiusKm": 5232.5}, "map": {"seed": 7}}
    out = landform.drained_relief(grid, mh, inside, G, dirs, RF, recipe)
    rel = out - grid
    assert np.array_equal(out[inside], grid[inside])
    assert np.abs(rel[d > 30000 + 5 * G]).max() == 0.0
    assert np.abs(rel[(d > 0) & (d < 600)]).max() < 2.0                      # the owner edge stands
    on = (d > 4000) & (d < 25000)
    assert rel[on].std() > 1.5                                               # the ramp has relief now
    T = mh + out
    H, W = T.shape
    nbr, dist, edge, area = landform.graph(H, W, G)
    T0 = mh + grid
    nat = causes.fill(T0.ravel(), nbr, 0.0, edge).reshape(H, W) - T0
    outlet = edge.reshape(H, W) | (nat > RF["basinM"])
    lower = np.ones((H, W), bool)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy or dx:
                lower &= T < np.roll(np.roll(T, dy, 0), dx, 1) - 1e-6     # a pit deeper than a micron
    lower[0, :] = lower[-1, :] = lower[:, 0] = lower[:, -1] = False
    assert int((lower & ~outlet & ~inside).sum()) == 0
