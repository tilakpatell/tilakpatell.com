"""python -m unittest test_form13: the shapes of 1 to 3 m keep to their causes."""
import math
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import form13 as F
import walls3d


class Form13(unittest.TestCase):
    R = dict(F.DEFAULT)

    def test_the_hash_is_the_same_in_numpy_and_numba(self):
        # the stair in the height field and in the wall meshes must pick the same steps
        for i, j, k, s in [(1, 2, 3, 4), (40000, 39999, 2, 2093), (7, 0, 18, 1977)]:
            self.assertAlmostEqual(float(F.ihash(i, j, k, s)), walls3d.ihash(i, j, k, s), places=12)

    def test_the_lamina_joints_are_one_to_three_metres_apart(self):
        lines = F.lamina_lines(self.R, 11, 12288.0)
        for ln, J in zip(lines, self.R['joints']):
            gaps = np.diff(ln)
            self.assertTrue(abs(np.median(gaps) - J['meanM']) < 0.3 * J['meanM'])
            self.assertTrue(0.8 < np.percentile(gaps, 25) and np.percentile(gaps, 75) < 3.5)

    def test_the_stair_steps_down_toward_the_face(self):
        rel = np.linspace(-2, 12, 400).astype(np.float32)
        E = [np.full(rel.shape, 6.0, np.float32), np.full(rel.shape, 3.5, np.float32), np.full(rel.shape, 1.0, np.float32)]
        C = np.array([0.5, 1.1, 1.6], np.float32)
        lower = F.stepped_lowering(rel, E, C)
        self.assertTrue(np.all(np.diff(lower) <= 0))                    # never climbs toward the face
        self.assertTrue(np.allclose(np.unique(lower), [0.0, 0.5, 1.1, 1.6], atol=1e-6))

    def test_interbeds_keep_the_slope_going_down(self):
        s = np.linspace(100, 60, 2000)[None, :].astype(np.float32)
        ids = np.zeros(s.shape, np.int64)
        f, riser = F.interbed_steps(s, 33.0, ids, ids, self.R, 5)
        self.assertTrue(np.all(np.diff(f[0]) <= 1e-5))                  # no hollow made: the land still falls
        self.assertTrue(abs(float(f.max() - s.max())) < 0.7 and abs(float(f.min() - s.min())) < 0.7)

    def test_fallen_blocks_sit_in_their_aprons_and_grow_toward_the_toe(self):
        n = 400
        u = np.tile(np.linspace(0, 1, n, dtype=np.float32), (n, 1))     # the apron runs east, wall at the west edge
        size = (2.0 * (0.03 + 0.37 * u ** 1.5) * 5).astype(np.float32)
        B = F.fallen_blocks(0.0, 0.0, n, 1.0, u, size, np.zeros_like(u), self.R, 3)
        self.assertGreater(B.shape[0], 100)
        self.assertTrue(np.all(B[:, 2] >= self.R['fallen']['sizeM'][0]) and np.all(B[:, 2] <= self.R['fallen']['sizeM'][1]))
        near, far = B[B[:, 0] < n / 2], B[B[:, 0] >= n / 2]
        self.assertGreater(far.shape[0], near.shape[0])
        self.assertGreater(np.median(far[:, 2]), np.median(near[:, 2]))
        # set on level land, each stands out of it by less than its height and is part buried
        hs = np.zeros((n, n), np.float32)
        placed = F.place_blocks(B, hs, 0.0, 0.0, 1.0)
        out, over = F.raster_blocks(hs, np.ascontiguousarray(placed), 0.0, 0.0, 1.0)
        self.assertTrue(float(over.max()) <= float((2 * placed[:, 4]).max()) + 0.6)
        self.assertTrue(np.all(placed[:, 1] - placed[:, 4] < 0))       # the bottom is under the ground

    def test_the_block_axes_are_a_rotation(self):
        R = F.rotation(1.1, 0.2, -0.1)
        self.assertTrue(np.allclose(R.T @ R, np.eye(3), atol=1e-12))
        self.assertAlmostEqual(np.linalg.det(R), 1.0, places=12)


if __name__ == '__main__':
    unittest.main()
