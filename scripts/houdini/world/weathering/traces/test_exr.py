"""python -I -m unittest discover -s scripts/houdini/world/weathering/traces"""
import os
import tempfile
import unittest

import numpy as np

import exr


class ExrTest(unittest.TestCase):
    def round_trip(self, h, w, half):
        rng = np.random.default_rng(3)
        a = (rng.standard_normal((h, w)) * 0.01).astype(np.float32)
        b = np.zeros((h, w), np.float32)
        b[h // 3:, : w // 2] = 1.0
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "t.exr")
            exr.write(p, {"R": a, "A": b}, half=half)
            back = exr.read(p)
        self.assertEqual(sorted(back), ["A", "R"])
        tol = 1e-5 if half else 0
        np.testing.assert_allclose(back["R"], a, atol=tol, rtol=1e-3 if half else 0)
        np.testing.assert_array_equal(back["A"], b)

    def test_half_odd_size(self):
        self.round_trip(37, 53, True)

    def test_float(self):
        self.round_trip(16, 8, False)

    def test_bands(self):
        """Rows written in uneven bands come back in order."""
        img = np.arange(41 * 7, dtype=np.float32).reshape(41, 7) / 300.0
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "b.exr")
            w = exr.Writer(p, 7, 41, ("Y",), half=False)
            for s, e in ((0, 5), (5, 30), (30, 41)):
                w.write_rows(img[s:e, :, None])
            w.close()
            np.testing.assert_array_equal(exr.read(p)["Y"], img)


if __name__ == "__main__":
    unittest.main()
