import os
import sys
import tempfile
import unittest

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import judge  # noqa: E402


class NeverEnlarged(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.small = os.path.join(self.dir, 'small.png')
        Image.new('RGB', (640, 360), (200, 150, 100)).save(self.small)

    def test_a_smaller_photograph_keeps_its_pixels(self):
        self.assertEqual(judge.load(self.small, 960).size, (640, 360))

    def test_a_wider_one_is_brought_down(self):
        self.assertEqual(judge.load(self.small, 320).size, (320, 180))


if __name__ == '__main__':
    unittest.main()
