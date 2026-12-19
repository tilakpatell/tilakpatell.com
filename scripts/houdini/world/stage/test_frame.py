import math
import unittest

from frame import (distant_light_rotate_xyz, from_usd, horizontal_fov_deg, look_at, pitch_deg,
                   rotate_xyz_apply, sun_direction, to_usd, vertical_aperture_mm)


def close(a, b, tol=1e-9):
    return all(abs(p - q) < tol for p, q in zip(a, b))


class Frame(unittest.TestCase):
    def test_round_trip(self):
        self.assertEqual(to_usd(3750, 3300, 112), (3750.0, 112.0, -3300.0))
        self.assertEqual(from_usd(*to_usd(1, 2, 3)), (1.0, 2.0, 3.0))

    def test_sun_direction_matches_the_weather_lane(self):
        # sky/build-quick/morning/suns.json, Tatoo I: az 105.365, el 18.0
        d = sun_direction(105.36532221202629, 17.99999999999999)
        self.assertTrue(close(d, (0.9170619077103441, 0.30901699437494723, 0.2520038781728133), 1e-9))

    def test_sun_due_south_at_noon(self):
        d = sun_direction(180, 60)
        self.assertTrue(close(d, (0.0, math.sin(math.radians(60)), 0.5), 1e-12))

    def test_distant_light_shines_away_from_the_sun(self):
        for az, el in ((105, 18), (180, 60), (261.6, 4), (0, 45), (300, 30)):
            rx, ry, rz = distant_light_rotate_xyz(az, el)
            travel = rotate_xyz_apply(rx, ry, rz, (0, 0, -1))
            toward = sun_direction(az, el)
            self.assertTrue(close(travel, tuple(-p for p in toward), 1e-9), (az, el, travel, toward))

    def test_look_at_points_minus_z_at_the_target(self):
        eye, target = (10.0, 2.0, -5.0), (40.0, 7.0, -80.0)
        m = look_at(eye, target)
        fwd = tuple(-p for p in m[2][:3])
        want = [t - e for t, e in zip(target, eye)]
        n = math.sqrt(sum(p * p for p in want))
        self.assertTrue(close(fwd, [p / n for p in want], 1e-12))
        self.assertTrue(close(m[3][:3], eye))
        self.assertAlmostEqual(m[0][1], 0.0)          # no roll: right stays level
        self.assertGreater(m[1][1], 0.0)               # up stays up

    def test_lens(self):
        self.assertAlmostEqual(horizontal_fov_deg(28), 65.4704, places=3)
        self.assertAlmostEqual(horizontal_fov_deg(50), 39.5978, places=3)
        self.assertAlmostEqual(vertical_aperture_mm(3840, 2160), 20.25)

    def test_pitch(self):
        self.assertAlmostEqual(pitch_deg((0, 0.3, 0), (0, 0, -6)), -2.862405, places=5)


if __name__ == '__main__':
    unittest.main()
