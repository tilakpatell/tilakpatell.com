"""Independent small controls for orbital first hits and filtered edge rays."""

import math
import unittest

import numpy as np

from orbit_intersections import OrbitSurface, surface_hits


EYE = np.zeros(3)
FRAME = np.eye(3)
APERTURE = (1.0, 1.0)


def plane(x0, x1, *, slope=0.0, depth=5.0, back=False):
    # Counterclockwise from the camera, with plane equation z = slope*x - depth.
    points = np.array([[x, y, slope*x - depth]
                       for x, y in ((x0, -4), (x1, -4), (x1, 4), (x0, 4))])
    face = np.array([[0, 1, 2, 3]], dtype=np.int32)
    normal = np.array([-slope, 0.0, 1.0])
    return OrbitSurface(points, face[:, ::-1].copy() if back else face,
                        np.broadcast_to(normal if not back else -normal, points.shape).copy())


class OrbitIntersections(unittest.TestCase):
    def test_range_and_nearest_oriented_surface(self):
        front, back, farther = plane(-4, 4, slope=0.2), plane(-4, 4, depth=3, back=True), plane(-4, 4, depth=7)
        geometry = OrbitSurface(np.vstack((farther.points, back.points, front.points)),
                                np.vstack((farther.quads, back.quads + 4, front.quads + 8)),
                                np.vstack((farther.normals, back.normals, front.normals)))
        d, n, hit = surface_hits(EYE, FRAME, APERTURE, 5, 5, 2, 1, geometry)
        self.assertTrue(hit[0, 3])
        # The pixel center's unnormalized ray is (0.4, 0, -1). Solve against the plane.
        self.assertAlmostEqual(d[0, 3], 5 * math.hypot(1.0, 0.4) / (1 + 0.2 * 0.4))
        np.testing.assert_allclose(n[0, 3], [-0.2 / math.hypot(1.0, 0.2), 0, 1 / math.hypot(1.0, 0.2)])
        self.assertFalse(hit[0, 0])
        self.assertEqual(d[0, 0], 0)

    def test_fractional_edges_search_both_sides_and_leave_zero_coverage_clear(self):
        for left in (0.2, -0.2):
            with self.subTest(left=left):
                geometry = plane(left, 4)
                alpha = np.array([[0., 0., .5, 0., 0.]])
                d, _, hit, covered, sky, sky_available = surface_hits(
                    EYE, FRAME, APERTURE, 5, 5, 2, 1, geometry, alpha,
                    return_offsets=True, return_sky=True)
                self.assertTrue(hit[0, 2])
                self.assertTrue(sky_available[0, 2])
                self.assertEqual(np.count_nonzero(hit), 1)
                dx, dy = covered[0, 2]
                miss_dx, _ = sky[0, 2]
                # Compare sample ray endpoints to the analytic world-space edge x=left.
                x_per_pixel = 2.0
                self.assertGreaterEqual(dx * x_per_pixel, left)
                self.assertLess(miss_dx * x_per_pixel, left)
                self.assertAlmostEqual(d[0, 2], 5 * math.sqrt(1 + (dx*.4)**2 + (dy*.4)**2))

    def test_full_coverage_does_not_snap_and_invalid_alpha_rejected(self):
        geometry = plane(0.2, 4.0)
        _, _, hit = surface_hits(EYE, FRAME, APERTURE, 5, 5, 2, 1, geometry)
        self.assertFalse(hit[0, 2])
        with self.assertRaisesRegex(ValueError, "alpha"):
            surface_hits(EYE, FRAME, APERTURE, 5, 5, 2, 1, geometry, np.full((1, 5), np.nan))

    def test_zero_coverage_never_returns_ground_at_a_geometric_fringe(self):
        geometry = plane(-0.2, 4.0)
        alpha = np.zeros((1, 5))
        d, _, hit, sky, sky_available = surface_hits(
            EYE, FRAME, APERTURE, 5, 5, 2, 1, geometry, alpha, return_sky=True)
        self.assertFalse(hit.any())
        self.assertFalse(d.any())
        self.assertTrue(sky_available[0, 2])
        self.assertLess(sky[0, 2, 0] * 2, -0.2)


if __name__ == "__main__":
    unittest.main()
