import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render  # noqa: E402


class TopLayer(unittest.TestCase):
    def test_each_prim_is_declared_once(self):
        # a second spec of the same prim in one text layer stops USD from opening it
        text = render.top_layer('stage.usda', 'walk', 'morning', 1920, 1080, seed=2)
        top = re.findall(r'^(?:def|over) \w* ?"(\w+)"', text, re.M)
        self.assertEqual(sorted(top), ['Render', 'World'])

    def test_depth_is_written_beside_the_beauty(self):
        text = render.top_layer('stage.usda', 'walk', 'morning', 960, 540)
        self.assertIn('rel products = </Render/frame/product>', text)
        self.assertIn('def RenderVar "depth"', text)
        self.assertIn('int karma:global:randomseed = 1', text)


if __name__ == '__main__':
    unittest.main()
