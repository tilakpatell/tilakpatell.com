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


if __name__ == '__main__':
    unittest.main()
