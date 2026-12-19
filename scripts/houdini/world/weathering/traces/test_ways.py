import json
import math
import os
import unittest

import numpy as np

import ways

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = json.load(open(os.path.join(HERE, "..", "..", "recipes", "tatooine", "traces.json"), encoding="utf-8"))


class WaysTest(unittest.TestCase):
    def test_tobler(self):
        self.assertAlmostEqual(float(ways.tobler(-0.05)) * 3.6, 6.0, places=6)  # fastest a little downhill
        self.assertAlmostEqual(float(ways.tobler(0.0)) * 3.6, 5.04, places=2)
        self.assertLess(float(ways.tobler(0.3)), float(ways.tobler(0.0)) / 2)

    def test_route_goes_round_a_wall(self):
        h = np.zeros((101, 101))
        h[20:80, 50] = 30.0  # a wall from row 20 to 79 down the middle
        line = ways.route(h, 0.0, 100.0, 1.0, (10.0, 50.0), (90.0, 50.0), step=1)
        zs = [p[1] for p in line]
        xs = [p[0] for p in line]
        at_wall = [z for x, z in zip(xs, zs) if abs(x - 50.0) < 0.5]
        self.assertTrue(all(z >= 80.0 or z <= 20.0 for z in at_wall), at_wall)

    def test_boot_steps_alternate_at_the_walkers_step(self):
        way = {"line": [[0.0, 0.0], [20.0, 0.0]]}
        use = {"kind": "human_boot", "count": 1, "age": [0.0, 0.0], "one_way": True}
        p = ways.feet(way, use, RECIPE["walkers"], 1977)
        sides = [q["side"] for q in p]
        self.assertTrue(all(a == -b for a, b in zip(sides, sides[1:])))
        xs = np.array([q["x"] for q in p])
        step = np.median(np.diff(xs))
        self.assertAlmostEqual(step, RECIPE["walkers"]["human_boot"]["step"], delta=0.06)
        lefts = np.array([q["z"] for q in p if q["side"] == 1])
        rights = np.array([q["z"] for q in p if q["side"] == -1])
        self.assertAlmostEqual(np.mean(lefts) - np.mean(rights), RECIPE["walkers"]["human_boot"]["step_width"], delta=0.05)

    def test_same_seed_same_prints(self):
        way = {"line": [[0.0, 0.0], [5.0, 3.0], [9.0, 9.0]]}
        use = {"kind": "bantha", "count": 2, "age": [0.2, 0.6], "single_file": True}
        a = ways.feet(way, use, RECIPE["walkers"], 5)
        b = ways.feet(way, use, RECIPE["walkers"], 5)
        self.assertEqual(a, b)


if __name__ == "__main__":
    unittest.main()
