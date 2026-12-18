"""Check the additional acceptance gates on the production street."""

import unittest

import numpy as np

from w001_production_crowd import cross_road_clear, nearby_segments, screen_clear


class ProductionCrowdTests(unittest.TestCase):
    def test_crossing_street_rejects_actor_clear_of_its_own_centerline(self):
        roads = [
            {"id": "own", "line": [[0, 0], [30, 0]]},
            {"id": "crossing", "line": [[6, 10], [6, -10]]},
        ]
        segments = nearby_segments(roads, np.zeros(3))
        box = np.array([[5.9, 0.0, 2.0], [6.1, 1.0, 3.0]])
        self.assertFalse(cross_road_clear(segments, "own", box))
        self.assertTrue(cross_road_clear(segments, "own", box + [2.0, 0, 0]))

    def test_conservative_reframe_keeps_gap_and_frame_margin(self):
        previous = [np.array([[-0.2, -0.3], [0.1, 0.0]])]
        self.assertTrue(screen_clear(np.array([[0.15, -0.5], [0.25, -0.1]]), previous))
        self.assertFalse(screen_clear(np.array([[0.12, -0.5], [0.25, -0.1]]), previous))
        self.assertFalse(screen_clear(np.array([[0.80, -0.5], [0.98, -0.1]]), previous))


if __name__ == "__main__":
    unittest.main()
