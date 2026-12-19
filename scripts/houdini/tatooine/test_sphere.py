"""python -m unittest test_sphere: the heartland's chart lies on the 5,232.5 km sphere."""
import math
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sphere as S


class Sphere(unittest.TestCase):
    def test_a_tiles_corners_are_their_great_circle_distance_from_the_anchor(self):
        # the heartland's north-west tile, the furthest from the anchor (about 60 km)
        r = S.check_tile(-42000.0, 49000.0, 8000.0)
        self.assertTrue(r['passes'], r)
        for e in r['edges']:                                    # the chart is true to about 1 in 50,000 across the heartland
            self.assertLess(abs(e['chartM'] - e['greatCircleM']) / e['chartM'], 1 / 20000)

    def test_mos_eisley_is_where_places_json_puts_it(self):
        lat, lon = S.to_latlon(-1600.0, 2600.0)
        self.assertAlmostEqual(float(lat), 33.62847, places=4)
        self.assertAlmostEqual(float(lon), 7.97896, places=4)

    def test_north_is_up_the_chart(self):
        lat, lon = S.to_latlon(0.0, 1000.0)
        self.assertAlmostEqual(float(lon), 8.0, places=9)
        self.assertAlmostEqual(float(lat) - 33.6, math.degrees(1000.0 / S.RADIUS_M), places=9)


if __name__ == '__main__':
    unittest.main()
