import unittest

import numpy as np

from cameras import Heights, cameras_usda, place


def ramp_tile(x0, z0, size, n, base, slope_east=0.0):
    east = x0 + np.arange(n) * size / (n - 1)
    H = np.tile(base + slope_east * (east - x0), (n, 1)).astype(np.float32)
    return dict(name='t', x0=x0, z0=z0, size=size, samples=n, H=H)


class Cameras(unittest.TestCase):
    def test_heights_bilinear_and_rows_north_first(self):
        n = 5
        H = np.zeros((n, n), np.float32)
        H[0, :] = 10.0                     # the north edge is high
        h = Heights([dict(name='t', x0=0, z0=0, size=4, samples=n, H=H)])
        self.assertAlmostEqual(h(2, 4), 10.0)
        self.assertAlmostEqual(h(2, 0), 0.0)
        self.assertAlmostEqual(h(2, 3.5), 5.0)

    def test_first_tile_that_holds_the_point_wins(self):
        fine = ramp_tile(100, 100, 10, 11, 50.0)
        coarse = ramp_tile(0, 0, 1000, 11, 7.0)
        h = Heights([fine, coarse])
        self.assertAlmostEqual(h(105, 105), 50.0)
        self.assertAlmostEqual(h(500, 500), 7.0)
        with self.assertRaises(ValueError):
            h(2000, 0)

    def test_a_camera_stands_on_the_land(self):
        h = Heights([ramp_tile(0, 0, 100, 101, 20.0, slope_east=0.5)])
        shot = dict(what='x', eye=[10, 50, 1.7], look=[30, 50, 0.0], focal=28)
        eye, target = place(shot, h)
        self.assertAlmostEqual(eye[1], 20 + 5 + 1.7, places=5)
        self.assertAlmostEqual(eye[2], -50)
        self.assertAlmostEqual(target[1], 20 + 15, places=5)

    def test_usda_names_every_shot(self):
        h = Heights([ramp_tile(0, 0, 100, 11, 0.0)])
        recipe = dict(shots={k: dict(what=k, eye=[10, 10, 1.7], look=[50, 60, 2], focal=35) for k in ('walk', 'far')})
        text = cameras_usda(recipe, h)
        self.assertIn('def Camera "walk"', text)
        self.assertIn('def Camera "far"', text)
        self.assertIn('float verticalAperture = 20.2500', text)
        self.assertTrue(text.startswith('#usda 1.0'))


if __name__ == '__main__':
    unittest.main()
