"""Focused controls for the pinned sparse reader and radial diagnostics."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
import OpenEXR

import profile_w5_orbit as profile


class SparseOrbitProfileTest(unittest.TestCase):
    def test_sparse_multipart_rows_with_duplicate_witness(self):
        height, width = 32, 32
        plane = np.arange(height * width, dtype=np.float32).reshape(height, width)
        beauty = {key: plane + offset for offset, key in enumerate("ABGR")}
        depth = plane + 10_000
        compression = {"compression": OpenEXR.ZIP_COMPRESSION, "type": OpenEXR.scanlineimage}
        parts = [OpenEXR.Part(compression | {"oiio:ColorSpace": "lin_rec709"}, beauty.copy(), "C"),
                 OpenEXR.Part(compression | {"oiio:ColorSpace": "raw"}, {"depth.Z": depth}, "depth")]
        coordinates = [(17, 3), (17, 3), (27, 29), (0, 0)]
        with tempfile.TemporaryDirectory() as folder, patch.multiple(profile, HEIGHT=height, WIDTH=width):
            path = Path(folder) / "sparse.exr"
            OpenEXR.File(parts).write(str(path))
            result, chunks = profile.raw_sites(path, coordinates)
            self.assertEqual(chunks, 4)
            self.assertEqual(len(result), 3)
            for (x, y), labels in result.items():
                self.assertEqual(labels, [beauty[key][y, x] for key in "ABGR"] + [depth[y, x]])
            with self.assertRaisesRegex(ValueError, "Unexpected pinned EXR part"):
                with patch.object(profile, "WIDTH", width + 1):
                    profile.raw_sites(path, coordinates)

    def test_eclipse_interval_and_finite_disc_margin(self):
        towards_sun = np.array([1., 0., 0.])
        across = np.array([0., 1., 0.])
        start = np.array([-10., -4., 0.])
        self.assertEqual(profile.occulted_metres(start, across, 8, towards_sun, 2), 4)
        self.assertTrue(profile.disk_eclipsed(np.array([-10., 1., 0.]), towards_sun, 2))
        self.assertFalse(profile.disk_eclipsed(np.array([-10., 1.99, 0.]), towards_sun, 2))
        self.assertFalse(profile.disk_eclipsed(-start, towards_sun, 2))

    def test_independent_columns_use_metres_and_separate_ozone(self):
        altitude = 100.0
        radius = 1_000.0
        geo = (radius, radius + altitude, 8., 2., 25., 15.)
        bands = np.ones((3, 4))
        result = profile.independent_columns550(np.array([radius, 0., 0.]), np.array([1., 0., 0.]),
                                                altitude, geo, bands)
        self.assertAlmostEqual(result["rayleigh"], 8*(1-np.exp(-altitude/8)), places=6)
        self.assertAlmostEqual(result["dust_scatter"], 2*(1-np.exp(-altitude/2)), places=6)
        self.assertAlmostEqual(result["dust_absorb"], result["dust_scatter"], places=12)
        self.assertAlmostEqual(result["ozone"], 15., places=6)


if __name__ == "__main__":
    unittest.main()
