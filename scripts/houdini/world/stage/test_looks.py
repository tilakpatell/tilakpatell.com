import unittest

from looks import GREY_SAT, saturation


class Looks(unittest.TestCase):
    def test_grey_is_clay_and_sand_is_not(self):
        self.assertLess(saturation((0.18, 0.18, 0.18)), GREY_SAT)
        self.assertGreater(saturation((0.35, 0.31, 0.26)), GREY_SAT)
        self.assertEqual(saturation((0, 0, 0)), 0.0)


if __name__ == '__main__':
    unittest.main()
