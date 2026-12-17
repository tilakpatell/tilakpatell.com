"""Tests of the placement tools' pure parts (no Houdini, no land):

    python -m unittest scripts/houdini/world/placement/test_placement.py
"""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
import rockfall  # noqa: E402
import sizes  # noqa: E402
from apron import family_of_bed  # noqa: E402
from tile import Tile  # noqa: E402


class Sizes(unittest.TestCase):
    def test_power_law_fit_finds_its_exponent(self):
        rng = np.random.default_rng(1)
        d = sizes.power_law(rng, 20000, 0.1, 1e9, 1.8)
        b, dmin, n, se = sizes.fit_power(d, 0.1)
        self.assertAlmostEqual(b, 1.8, delta=4 * se)

    def test_lognormal_fit_finds_its_median(self):
        rng = np.random.default_rng(2)
        d = sizes.lognormal(rng, 20000, 0.005, 0.65)
        d50, sigma = sizes.fit_lognormal(d)
        self.assertAlmostEqual(d50, 0.005, delta=0.0002)
        self.assertAlmostEqual(sigma, 0.65, delta=0.02)


class Frames(unittest.TestCase):
    def test_turn_and_matrix_agree(self):
        rng = np.random.default_rng(3)
        q = frames.tumble(rng, 50, 30.0, 0.1)
        v = rng.normal(size=(50, 3))
        M = frames.quat_to_matrix(q)
        a = frames.quat_rotate(q, v)
        b = np.einsum('nij,nj->ni', M, v)
        np.testing.assert_allclose(a, b, atol=1e-9)

    def test_align_up_puts_up_on_the_normal(self):
        rng = np.random.default_rng(4)
        n = rng.normal(size=(20, 3))
        n[:, 1] = np.abs(n[:, 1]) + 1
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        q = frames.align_up(n, rng)
        up = frames.quat_rotate(q, np.broadcast_to([0, 1.0, 0], n.shape))
        np.testing.assert_allclose(up, n, atol=1e-6)


BEDS = [dict(index=1, name='lower shale', bottomM=-50, topM=-20, hardness=0.15),
        dict(index=3, name='lower ledge', bottomM=1, topM=8, hardness=0.75),
        dict(index=5, name='thin ledge', bottomM=8, topM=9, hardness=0.6),
        dict(index=11, name='caprock', bottomM=60, topM=75, hardness=0.95)]
P = dict(dmin=0.05, dmax=8.0, b=1.8, hardMin=0.5, layerMaxM=2.0, jointA=4.51, jointB=6.76,
         blockOverSpacing=1.4, weibullShape=1.6, fragmentShare=0.0, softMaxM=0.3, bedJointM=[0.8, 3.5])


class Beds(unittest.TestCase):
    def test_joint_spacing_matches_the_moenkopi_fit(self):
        self.assertAlmostEqual(rockfall.joint_spacing(0.5, P), 0.31, delta=0.01)
        self.assertAlmostEqual(rockfall.joint_spacing(2.0, P), 1.03, delta=0.01)

    def test_hard_beds_drop_blocks_of_their_layers_and_soft_ones_chips(self):
        info = rockfall.bed_blocks(BEDS, P)
        self.assertEqual(info[1], (False, 0.0))
        self.assertAlmostEqual(info[5][1], 1.4 * rockfall.joint_spacing(1.0, P))   # a 1 m bed
        self.assertAlmostEqual(info[11][1], 1.4 * rockfall.joint_spacing(2.0, P))  # 15 m unit, 2 m layers

    def test_weibull_has_its_median(self):
        d = rockfall.weibull(np.random.default_rng(6), 40000, 1.44, 1.6)
        self.assertAlmostEqual(np.median(d), 1.44, delta=0.03)

    def test_block_sizes_follow_the_bed(self):
        t = Tile(np.zeros((4, 4)), {}, 0, 0, 1.0, dict(beds=BEDS))
        rng = np.random.default_rng(7)
        soft = rockfall.block_sizes(t, np.full(5000, 1), rng, P)
        cap = rockfall.block_sizes(t, np.full(5000, 11), rng, P)
        self.assertLessEqual(soft.max(), 0.3)
        self.assertAlmostEqual(np.median(cap), 1.44, delta=0.08)

    def test_families(self):
        self.assertEqual([family_of_bed(b) for b in BEDS], ['shale', 'sandstone', 'sandstone', 'cap'])


class Land(unittest.TestCase):
    def test_against_land_compares_cells_with_blocks(self):
        H = np.zeros((40, 40))
        t = Tile(H, {'block': np.full((40, 40), 1.0)}, 0, 0, 1.0)
        rng = np.random.default_rng(5)
        x = rng.uniform(0, 9.9, 200)
        z = rng.uniform(0, 9.9, 200)
        land, ours = rockfall.against_land(t, x, z, np.full(200, 2.0))
        self.assertEqual(land.size, 1)
        self.assertAlmostEqual(land[0], 1.0)
        self.assertAlmostEqual(ours[0], 2.0)


class Scatter(unittest.TestCase):
    def test_counts_give_back_the_cover(self):
        import scatter
        k = 0.2
        q = 1.79 + 0.152 / k
        D = np.geomspace(0.05, 2.0, 4000)
        n = k * q * np.exp(-q * D) / (np.pi / 4 * D ** 2)
        cover = np.trapezoid(n * np.pi / 4 * D ** 2, D)
        self.assertAlmostEqual(cover, k * (np.exp(-q * 0.05) - np.exp(-q * 2.0)), delta=1e-3)
        self.assertGreater(scatter.number_above(0.2, 0.4, 2.0), scatter.number_above(0.2, 0.05, 2.0))

    def test_sizes_stay_in_range(self):
        import scatter
        d = scatter.sizes(np.random.default_rng(8), 5000, 0.2, 0.1, 2.0)
        self.assertGreaterEqual(d.min(), 0.2)
        self.assertLessEqual(d.max(), 2.0)


class Plants(unittest.TestCase):
    def test_no_two_closer_than_their_spacing(self):
        import plants
        from scipy.spatial import cKDTree
        n = 60
        t = Tile(np.zeros((n, n)), {'flow': np.full((n, n), 0.5, np.float32)}, 0, 0, 1.0)
        R = dict(plants=dict(perM2=0.5, overDraw=3, wetGain=1, flowDry=0.1, flowWet=0.4, hollowM=4, hollowDepthM=0.4,
                             pavementCut=0.9, ledgeShare=0.1, sandMoving=0.6, maxSlopeDeg=40, crownD50=0.3,
                             crownSigma=0.3, wetCrownGain=0.5, spacingCrowns=2.5))
        S, _ = plants.build(t, R, np.random.default_rng(9))
        d, j = cKDTree(np.c_[S['x'], S['z']]).query(np.c_[S['x'], S['z']], k=2)
        self.assertTrue(np.all(d[:, 1] >= 2.5 * np.minimum(S['D'], S['D'][j[:, 1]]) - 1e-9))
        self.assertGreater(S['x'].size, 100)


class Site(unittest.TestCase):
    def test_in_frame(self):
        import siting as ps
        cam = dict(eye=np.zeros(3), fwd=np.array([0, 0, 1.0]), up=np.array([0, 1.0, 0]), focal=28.0, aperture=36.0)
        self.assertTrue(ps.in_frame(cam, np.array([0, 0, 10.0])))
        self.assertFalse(ps.in_frame(cam, np.array([0, 0, -10.0])))
        self.assertFalse(ps.in_frame(cam, np.array([20, 0, 10.0])))

class Ground(unittest.TestCase):
    def test_patch_is_laid_in_north_first(self):
        import json as _json
        import tempfile
        n = 41
        land = Tile(np.zeros((60, 60)), {'flow': np.linspace(0, 1, 60)[None, :].repeat(60, 0).astype(np.float32)}, 0, 0, 1.0)
        with tempfile.TemporaryDirectory() as d:
            # 4 m at 0.1 m, south-west corner (10, 20); height rises northward: north = northM + sizeM - r * cellM
            r = np.arange(n)[:, None].repeat(n, 1)
            north = 20 + 4 - r * 0.1
            np.save(os.path.join(d, 'height.npy'), (north * 0.5).astype(np.float32))
            _json.dump(dict(eastM=10, northM=20, sizeM=4, cellM=0.1, samples=n), open(os.path.join(d, 'ground.json'), 'w'))
            g = land.with_ground(d, cell=0.5)
            g.fine = [(np.array(g.fine[0][0]),) + g.fine[0][1:]]
            w = land.with_ground(d, cell=0.5, window=(5, 15, 15))
            w.fine = [(np.array(w.fine[0][0]),) + w.fine[0][1:]]
        self.assertEqual((g.x0, g.z0, g.cell), (10, 20, 0.5))
        self.assertAlmostEqual(float(g.height(11.0, 21.0)), 21.0 * 0.5, places=4)
        self.assertAlmostEqual(float(g.height(13.0, 23.5)), 23.5 * 0.5, places=4)
        self.assertAlmostEqual(float(g.height(12.03, 21.07)), 21.07 * 0.5, places=4)  # between grid cells: the patch itself
        self.assertAlmostEqual(float(w.height(7.0, 17.0)), 0.0, places=4)  # outside the patch: the land
        self.assertAlmostEqual(float(w.height(12.03, 21.07)), 21.07 * 0.5, places=4)
        self.assertIsNotNone(g.crop(10, 20, 2).fine)
        self.assertAlmostEqual(float(g.mask('flow', 12.0, 22.0)), float(land.mask('flow', 12.0, 22.0)), places=5)

class Wash(unittest.TestCase):
    def test_clusters_scour_and_fading_ends(self):
        import json as _json
        from types import SimpleNamespace
        import wash
        W = _json.load(open(wash.RECIPE))['wash']
        step = 0.5
        s = np.arange(0, 120, step)
        ch = SimpleNamespace(s=s, k=np.zeros_like(s), step=step)
        o = wash.place(ch, W, np.random.default_rng(3), 100.0)
        kind = o[:, 3]
        fine = np.isin(kind, [wash.KIND['bed']])
        # the gravel thins out toward the ends rather than stopping on a line
        first = np.sum(fine & (o[:, 0] < 2))
        middle = np.sum(fine & (o[:, 0] > 49) & (o[:, 0] < 51))
        self.assertLess(first, 0.2 * middle)
        self.assertTrue(np.all(o[fine, 0] >= 0) and np.all(o[fine, 0] <= 100))
        ks = o[kind == wash.KIND['keystone']]
        lee = o[kind == wash.KIND['lee']]
        self.assertGreater(len(ks), 5)
        # every lee stone lies downstream of some keystone, within its tail
        for x, n in lee[:, :2]:
            d = x - ks[:, 0]
            near = (d > 0) & (d < W['keystone']['tailHeights'] * 0.6 * ks[:, 2] + 0.5 * ks[:, 2] + 1e-6)
            self.assertTrue(np.any(near))
        # stoss stones: one to three a keystone, not a ring
        self.assertLessEqual(np.sum(kind == wash.KIND['stoss']), 3 * len(ks))

class Swap(unittest.TestCase):
    def test_turn_keeps_up_and_scans_are_true_size(self):
        import json as _json
        import tempfile
        import swap
        rng = np.random.default_rng(4)
        q, _ = np.linalg.qr(rng.normal(size=(5, 3, 3)))
        R = swap.yaw(q, rng.uniform(0, 6.3, 5))
        self.assertTrue(np.allclose(R[:, :, 1], q[:, :, 1]))
        self.assertTrue(np.allclose(np.einsum('nji,njk->nik', R, R), np.eye(3), atol=1e-9))
        with tempfile.TemporaryDirectory() as d:
            _json.dump(dict(name='b', bed='limestone', bounds=[2.5, 0.9, 1.2], axes=dict(a=2.5, b=1.2, c=0.9),
                            full=dict(file='b.usd', use_within_m=10), light=dict(file='b_light.usd')),
                       open(os.path.join(d, 'meta.json'), 'w'))
            full, light = swap.scan_protos(d)
        self.assertEqual((full['b'], full['origin'], light['name']), (1.2, [0.0, 0.0, 0.0], 'b_light'))

if __name__ == '__main__':
    unittest.main()
