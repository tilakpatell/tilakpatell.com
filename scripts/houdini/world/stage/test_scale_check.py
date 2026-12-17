import unittest

from scale_check import judge, measured, norm, rows


class ScaleCheck(unittest.TestCase):
    def test_names_match_their_rows(self):
        self.assertEqual(norm('namaqualand_boulder_02-limestone'), 'namaqualand_boulder')
        self.assertEqual(norm('vaporator'), 'vaporator')
        self.assertIn('vaporator', rows({'machines': {'vaporator': {'height': 2.7}}}))

    def test_five_percent_or_the_range(self):
        self.assertIsNone(judge((2.8, 2.8), {'height': 2.7}))
        self.assertIsNotNone(judge((3.5, 3.5), {'height': 2.7}))
        self.assertIsNone(judge((1.95, 1.95), {'height': 1.85, 'range': [1.8, 2.0]}))
        self.assertIsNotNone(judge((2.5, 2.5), {'height': 1.85, 'range': [1.8, 2.0]}))

    def test_measured_reads_bounds_y_up(self):
        self.assertEqual(measured({'bounds': [2.4, 1.4, 3.1]}), (1.4, 3.1))
        self.assertIsNone(measured({}))


if __name__ == '__main__':
    unittest.main()
