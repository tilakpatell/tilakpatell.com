import json
import math
import os
import unittest

import numpy as np

import stamps

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = json.load(open(os.path.join(HERE, "..", "..", "recipes", "tatooine", "traces.json"), encoding="utf-8"))
SAND = RECIPE["grounds"]["sand"]
AGE = RECIPE["age"]
CELL = 0.002


def grid(half):
    n = int(round(2 * half / CELL)) + 1
    a = np.linspace(-half, half, n)
    return np.meshgrid(a, a[::-1])


def run(kind, age=0.0, heading=0.0, ground=SAND, hind=False):
    w = RECIPE["walkers"][kind]
    X, Z = grid(stamps.reach(kind, w))
    s = stamps.stamp(kind, w, ground, age, X, Z, 0.0, 0.0, heading, 1, 7, 1977, AGE, hind=hind)
    return w, X, Z, s


class StampTest(unittest.TestCase):
    def test_boot_true_length_and_width(self):
        w, X, Z, s = run("human_boot")
        inside = s["inside"] > 0.5
        xs = X[inside]
        zs = Z[inside]
        self.assertAlmostEqual(xs.max() - xs.min(), w["length"], delta=0.06 * w["length"])
        self.assertAlmostEqual(zs.max() - zs.min(), w["width"], delta=0.15 * w["width"])

    def test_heading_turns_the_print(self):
        w, X, Z, s = run("human_boot", heading=math.pi / 2)
        inside = s["inside"] > 0.5
        self.assertAlmostEqual(Z[inside].max() - Z[inside].min(), w["length"], delta=0.06 * w["length"])

    def test_depth_is_the_walkers(self):
        w, X, Z, s = run("human_boot")
        self.assertGreater(s["pit"].max(), 0.8 * w["depth"])
        self.assertLess(s["pit"].max(), 1.8 * w["depth"])

    def test_rim_holds_the_pushed_out_share(self):
        for kind in ("human_boot", "bantha", "dewback", "eopie", "ronto", "jawa"):
            w, X, Z, s = run(kind)
            self.assertAlmostEqual(s["rim"].sum() / s["pit"].sum(), SAND["rim"], places=3, msg=kind)

    def test_age_fills_and_blows_off(self):
        _, _, _, new = run("bantha")
        _, _, _, old = run("bantha", age=0.8)
        self.assertLess(old["pit"].max(), 0.4 * new["pit"].max())
        self.assertLess(old["rim"].max(), 0.4 * new["rim"].max())

    def test_silt_holds_a_steeper_wall(self):
        silt = RECIPE["grounds"]["silt"]
        _, _, _, a = run("human_boot", ground=SAND)
        _, _, _, b = run("human_boot", ground=silt)
        # share of the print's area that is wall (the sole's hold between 10% and 90%)
        def wall(s):
            p = s["inside"]
            return ((p > 0.1) & (p < 0.9)).sum() / (p > 0.1).sum()
        self.assertLess(wall(b), wall(a))


if __name__ == "__main__":
    unittest.main()
