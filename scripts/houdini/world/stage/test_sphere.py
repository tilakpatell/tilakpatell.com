import math
import unittest

import numpy as np

from sphere import R, bend, horizon_m, tilt


class Sphere(unittest.TestCase):
    def test_the_drop_is_d_squared_over_2r(self):
        p = bend(np.array([[2000.0, 0.0, 0.0], [0.0, 0.0, -37500.0]]))
        self.assertAlmostEqual(p[0, 1], -2000.0 ** 2 / (2 * R), places=2)
        self.assertAlmostEqual(p[1, 1], -134.4, delta=0.5)
        self.assertAlmostEqual(p[0, 0], 2000.0, delta=0.01)

    def test_up_turns_toward_the_bearing(self):
        x = 50000.0
        up = np.array([0.0, 1.0, 0.0]) @ tilt(x, 0.0)
        th = x / R
        self.assertTrue(np.allclose(up, [math.sin(th), math.cos(th), 0.0]))
        # the bent ground's normal there is the turned up
        a, b = bend(np.array([[x - 1, 0, 0], [x + 1, 0, 0]]))
        g = (b - a) / np.linalg.norm(b - a)
        self.assertAlmostEqual(float(g @ up), 0.0, places=6)

    def test_horizon(self):
        self.assertAlmostEqual(horizon_m(2.0)[0], 4575, delta=5)
        self.assertAlmostEqual(horizon_m(100.0)[0], 32350, delta=50)


if __name__ == '__main__':
    unittest.main()
