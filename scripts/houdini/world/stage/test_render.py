import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render  # noqa: E402
import render_full as full


class World(unittest.TestCase):
    def test_world_is_one_bent_stage(self):
        rows = full.shot_list('world')
        self.assertEqual([r[0] for r in rows], ['world_high', 'world_town', 'world_street', 'world_dusk'])
        self.assertEqual(rows[0][1], rows[3][1])
        self.assertEqual(rows[3][2], 'sunset')
        for name, cam, _ in rows:
            self.assertIn(name, full.WIDE)
            self.assertEqual(full.renderer(name, 'auto'), 'BRAY_HdKarma')
            self.assertEqual(full.person_path(name), '/World/MosEisley/prop_00_person_farmer'
                             if name == 'world_street' else '/World/Scale/' + cam.split('/')[-1])

    def test_town_memory_and_device_failure(self):
        self.assertEqual(full.renderer('town_street', 'auto'), 'BRAY_HdKarma')
        self.assertEqual(full.renderer('walk', 'auto'), 'BRAY_HdKarmaXPU')
        self.assertEqual(full.renderer('world_high', 'xpu'), 'BRAY_HdKarmaXPU')
        for error in ('CUDA_ERROR_OUT_OF_MEMORY', 'cudaErrorMemoryAllocation'):
            self.assertIn(error, full.husk_error(0, True, f'registered a critical error "{error}"'))
        self.assertIsNone(full.husk_error(0, True, 'Saved Image'))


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
