import unittest

import numpy as np

import metrics


def grey(y):
    return np.repeat(np.asarray(y, np.float64)[..., None], 3, -1)


class Metrics(unittest.TestCase):
    def setUp(self):
        self.rng = np.random.default_rng(3)

    def test_histogram_and_percentiles(self):
        r = metrics.luma_histogram(grey(np.full((64, 64), 0.5)))
        self.assertAlmostEqual(r['p50'], 0.5)
        self.assertAlmostEqual(sum(r['hist']), 1.0)

    def test_saturation_of_grey_and_of_red(self):
        self.assertEqual(metrics.saturation(grey(np.full((8, 8), 0.4)))['median'], 0.0)
        red = np.zeros((8, 8, 3))
        red[..., 0] = 0.8
        self.assertAlmostEqual(metrics.saturation(red)['median'], 1.0)

    def test_smooth_falls_steeper_than_rough(self):
        n = 256
        white = self.rng.random((n, n))
        from scipy.ndimage import gaussian_filter
        smooth = gaussian_filter(white, 6)
        smooth = (smooth - smooth.min()) / np.ptp(smooth)
        s_white = metrics.spectrum(grey(white))['slope']
        s_smooth = metrics.spectrum(grey(smooth))['slope']
        self.assertGreater(s_white, -0.6)           # white noise is flat
        self.assertLess(s_smooth, s_white - 2)        # blur kills the fine detail

    def test_a_tiled_texture_repeats_and_noise_does_not(self):
        tile = self.rng.random((32, 32))
        tiled = np.tile(tile, (8, 8))
        noise = self.rng.random((256, 256))
        r_tiled = metrics.repeats(grey(tiled), n=256)
        r_noise = metrics.repeats(grey(noise), n=256)
        self.assertGreater(r_tiled['peak'], 0.9)
        self.assertIn(32, [abs(v) for v in r_tiled['at']])
        self.assertLess(r_noise['peak'], 0.2)

    def test_clark_evans_tells_even_from_random(self):
        g = np.stack(np.meshgrid(np.arange(10, 300, 20), np.arange(10, 300, 20)), -1).reshape(-1, 2).astype(float)
        rnd = self.rng.random((len(g), 2)) * 300
        self.assertGreater(metrics.clark_evans(g, 300 * 300), 1.6)
        self.assertLess(abs(metrics.clark_evans(rnd, 300 * 300) - 1.0), 0.25)

    def test_all_numbers_runs_on_a_frame(self):
        r = metrics.all_numbers(self.rng.random((120, 200, 3)))
        self.assertEqual(set(r), {'luma', 'saturation', 'spectrum', 'repeats', 'spacing'})


if __name__ == '__main__':
    unittest.main()
