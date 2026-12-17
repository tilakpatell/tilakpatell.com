"""python -m unittest test_light_data: the light of shapes whose answer is known."""
import math
import os
import sys
import tempfile
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import light_data as L


class Light(unittest.TestCase):
    def test_level_ground_sees_all_the_sky(self):
        view, bent, hor, _ = L.sky(np.zeros((65, 65), np.float32), 2.0)
        self.assertTrue(np.allclose(view, 1, atol=1e-4))
        self.assertTrue(np.allclose(bent[2], 1, atol=1e-4))
        self.assertEqual(hor.max(), 0)

    def test_an_open_slope(self):
        b = math.radians(30)
        n = 401
        h = np.tile((np.arange(n) * math.tan(b)).astype(np.float32), (n, 1))        # climbs to the east
        view, bent, hor, _ = L.sky(h, 1.0)
        m = n // 2
        self.assertAlmostEqual(view[m, m], (1 + math.cos(b)) / 2, delta=0.01)
        self.assertAlmostEqual(hor[2][m, m], 30, delta=0.05)                        # h2 looks east
        self.assertEqual(hor[6][m, m], 0)
        self.assertLess(bent[0][m, m], -0.1)                                        # the open sky is to the west
        self.assertAlmostEqual(bent[1][m, m], 0, delta=0.01)

    def test_a_wall_to_the_north(self):
        n = 201
        h = np.zeros((n, n), np.float32)
        h[150:] = 40.0                                                              # rows run south to north
        _, _, hor, _ = L.sky(h, 1.0)
        self.assertAlmostEqual(hor[0][110, 100], 45, delta=0.05)                    # 40 m up, 40 m off
        self.assertEqual(hor[4][110, 100], 0)
        self.assertAlmostEqual(hor[1][110, 100], math.degrees(math.atan(1 / math.sqrt(2))), delta=0.05)

    def test_the_hull_is_the_brute_search(self):
        rng = np.random.default_rng(3)
        h = np.cumsum(rng.normal(0, 1, (40, 40)), 1).astype(np.float32)
        for di, dj in ((1, 0), (0, -1), (-1, 1), (2, 1), (-3, 2)):
            got = L.horizon_tan(h, di, dj, 2.0)
            for j, i in ((0, 0), (20, 20), (39, 5), (7, 33)):
                best, m = 0.0, 1
                while 0 <= j + m * dj < 40 and 0 <= i + m * di < 40:
                    best = max(best, (h[j + m * dj, i + m * di] - h[j, i]) / (m * math.hypot(di, dj) * 2.0))
                    m += 1
                self.assertAlmostEqual(float(got[j, i]), float(best), places=4)

    def test_occlusion_is_open_on_a_slope_and_dark_in_a_crease(self):
        n = 101
        dirs, _, w = L.directions()
        dis, djs = np.array([d[0] for d in dirs]), np.array([d[1] for d in dirs])

        def at_middle(profile):
            h = np.tile(profile.astype(np.float32), (n, 1))
            gz, gx = (g.astype(np.float32) for g in np.gradient(h, 1.0))
            return L.near_occlusion(h, gx, gz, dis, djs, w / w.sum(), 1.0, 20.0)[50, 50]

        self.assertAlmostEqual(at_middle(np.arange(n) * 0.6), 1, delta=1e-3)
        self.assertLess(at_middle(np.abs(np.arange(n) - 50.0)), 0.8)

    def test_the_exr_reads_back(self):
        import OpenEXR
        a = {f'h{k}': np.random.default_rng(k).uniform(0, 90, (37, 37)).astype(np.float32) for k in range(8)}
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'x.exr')
            L.write_exr_channels(p, a)
            with OpenEXR.File(p, separate_channels=True) as f:
                for k in a:
                    self.assertTrue(np.allclose(f.channels()[k].pixels, a[k], atol=0.05))


if __name__ == '__main__':
    unittest.main()
