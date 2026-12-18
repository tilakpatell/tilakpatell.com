import unittest

import numpy as np

import metrics


def grey(y):
    return np.repeat(np.asarray(y, np.float64)[..., None], 3, -1)


class Metrics(unittest.TestCase):
    def setUp(self):
        self.rng = np.random.default_rng(3)

    def desert(self, h=272, w=480, sky_rows=96, rough=True):
        """A blue sky over sandy ground, the ground grainy or smooth."""
        from scipy.ndimage import gaussian_filter
        img = np.zeros((h, w, 3))
        img[:sky_rows] = (0.55, 0.65, 0.85)
        g = self.rng.random((h - sky_rows, w))
        g = gaussian_filter(g, 0.6 if rough else 16.0)
        g = 0.5 + (g - g.mean()) / (g.std() + 1e-9) * 0.08
        img[sky_rows:] = np.stack([g * 1.1, g * 0.85, g * 0.6], -1)
        return np.clip(img, 0, 1)

    def test_the_sky_is_not_counted_as_flat_ground(self):
        r = metrics.flat_share(self.desert(rough=True))
        self.assertEqual(r['verdict'], 'pass')
        self.assertLess(r['share'], 0.05)
        n = 480 // metrics.TILES_ACROSS
        self.assertEqual(r['tiles'], (272 // n - 96 // n) * (480 // n))

    def test_smooth_ground_fails_flat(self):
        r = metrics.flat_share(self.desert(rough=False))
        self.assertEqual(r['verdict'], 'FAIL: FLAT')
        self.assertGreater(r['share'], 0.9)

    def test_noise_on_smooth_ground_still_fails_flat_with_a_pair(self):
        base = self.desert(rough=False)
        a = np.clip(base + self.rng.normal(0, 0.03, base.shape), 0, 1)
        b = np.clip(base + self.rng.normal(0, 0.03, base.shape), 0, 1)
        self.assertEqual(metrics.flat_share(a)['verdict'], 'pass')          # one noisy render fools it
        self.assertEqual(metrics.flat_share(a, b)['verdict'], 'FAIL: FLAT')  # the pair does not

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

    def test_the_gate_fails_a_blurred_copy_of_a_photograph(self):
        from scipy.ndimage import gaussian_filter
        n = 256
        rough = gaussian_filter(self.rng.random((n, n)), 0.7)
        soft = gaussian_filter(rough, 2.0)
        s_rough = metrics.spectrum(grey(rough))['fineShare']
        s_soft = metrics.spectrum(grey(soft))['fineShare']
        self.assertEqual(metrics.smooth_gate(s_rough, [s_rough])['verdict'], 'pass')
        self.assertEqual(metrics.smooth_gate(s_soft, [s_rough, s_rough * 1.1])['verdict'], 'FAIL: SMOOTH')

    def test_render_noise_is_not_taken_for_detail(self):
        from scipy.ndimage import gaussian_filter
        n = 256
        soft = gaussian_filter(self.rng.random((n, n)), 3.0)
        soft = (soft - soft.min()) / np.ptp(soft)
        a = soft + self.rng.normal(0, 0.05, soft.shape)
        b = soft + self.rng.normal(0, 0.05, soft.shape)
        rough = gaussian_filter(self.rng.random((n, n)), 0.7)
        one = metrics.spectrum(grey(a))['fineShare']
        pair = metrics.cross_fine_share(grey(a), grey(b))
        clean = metrics.spectrum(grey(soft))['fineShare']
        real = metrics.spectrum(grey(rough))['fineShare']
        self.assertGreater(one, 1000 * clean)               # one noisy render looks detailed
        self.assertLess(pair, one / 20)                     # the pair takes nineteen-twentieths of that away
        self.assertLess(pair, real / 100)                   # and what is left is far under real detail

    def test_the_gate_ignores_brightness_and_contrast(self):
        img = self.rng.random((128, 128))
        a = metrics.spectrum(grey(img))['fineShare']
        b = metrics.spectrum(grey(0.2 + 0.3 * img))['fineShare']
        self.assertAlmostEqual(a, b, places=9)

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
