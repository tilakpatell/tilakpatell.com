import unittest

import numpy as np

from carry import Ground, carry


class Carry(unittest.TestCase):
    def test_bilinear_reads_rows_north_first_and_nan_outside(self):
        a = np.array([[2.0, 2.0], [0.0, 0.0]])          # row 0 is the north edge
        h = Ground.bilinear(a, 10.0, 20.0, 1.0, np.array([10.5, 10.5, 9.0]), np.array([20.0, 20.75, 20.5]))
        self.assertAlmostEqual(h[0], 0.0)
        self.assertAlmostEqual(h[1], 1.5)
        self.assertTrue(np.isnan(h[2]))

    def test_a_lifted_floor_carries_its_stones_and_a_new_slope_hides_them(self):
        old = lambda e, n, land_only=False: np.zeros_like(e)
        new = lambda e, n, land_only=False: np.where(e < 100, 22.0, 22.0 + (e - 100) * 0.5)   # lifted; past 100 m a new slope
        move, kept = carry(np.array([50.0, 150.0]), np.array([0.0, 0.0]), old, new)
        self.assertAlmostEqual(move[0], 22.0)
        self.assertTrue(kept[0])
        self.assertFalse(kept[1])

    def test_a_stone_that_never_rested_on_the_old_ground_hides(self):
        flat = lambda e, n, land_only=False: np.zeros_like(e)
        move, kept = carry(np.array([1.0, 2.0, 3.0]), np.zeros(3), flat, flat, y=np.array([-0.1, 14.0, -30.0]))
        self.assertEqual(kept.tolist(), [True, False, False])

    def test_unknown_ground_hides(self):
        old = lambda e, n, land_only=False: np.zeros_like(e)
        new = lambda e, n, land_only=False: np.full_like(e, np.nan)
        move, kept = carry(np.array([1.0]), np.array([1.0]), old, new)
        self.assertFalse(kept[0])
        self.assertEqual(move[0], 0.0)


if __name__ == '__main__':
    unittest.main()

