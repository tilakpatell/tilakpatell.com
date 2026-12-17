import math
import unittest

import scale


class Scale(unittest.TestCase):
    def test_ahead_and_to_the_right(self):
        e, n = scale.stand_point([0, 0, 1.7], [0, 100, 0], (10.0, 2.0))   # looking north
        self.assertAlmostEqual(e, 2.0)          # right of a camera looking north is east
        self.assertAlmostEqual(n, 10.0)

    def test_on_the_target_when_far(self):
        self.assertEqual(scale.stand_point([0, 0, 2000], [500, 700, 0], None), (500, 700))

    def test_faces_the_camera(self):
        # person at the origin, camera due south: USD +z is south, so no turn
        self.assertAlmostEqual(scale.facing_deg((0, 0), (0, -10), turn=0), 0.0)
        # camera due east: +z must turn to +x, +90 degrees about y
        self.assertAlmostEqual(scale.facing_deg((0, 0), (10, 0), turn=0), 90.0)
        # and the turned +z really points at the eye
        yaw = math.radians(scale.facing_deg((3, 4), (-5, 9), turn=0))
        fx, fz = math.sin(yaw), math.cos(yaw)
        dx, dz = -5 - 3, -(9 - 4)
        self.assertAlmostEqual(fx * dz - fz * dx, 0.0, places=9)
        self.assertGreater(fx * dx + fz * dz, 0)

    def test_layer_references_the_person_on_the_land(self):
        text = scale.stand_usda([('walk', 10.0, 20.0, 115.5, 30.0)])
        self.assertIn('prepend references = @person.usd@', text)
        self.assertIn('xformOp:translate = (10.000, 115.480, -20.000)', text)


if __name__ == '__main__':
    unittest.main()
