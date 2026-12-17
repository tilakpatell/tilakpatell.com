import unittest

from assemble import choose, stage_usda


class Assemble(unittest.TestCase):
    def test_own_file_beats_the_stand_in(self):
        have = {'m/stage/cameras.usda', 'm/sky/sky.usd', 'm/stage/standin/sky.usda',
                'm/stage/standin/land_mouth.usdc', 'm/stage/standin/land_region.usdc'}
        layers = choose('m', 'mouth', exists=lambda p: p.replace('\\', '/') in have)
        self.assertEqual(layers, [
            ('cameras', 'stage/cameras.usda', 'own'),
            ('sky', 'sky/sky.usd', 'own'),
            ('land', 'stage/standin/land_mouth.usdc', 'stand-in'),
            ('land-region', 'stage/standin/land_region.usdc', 'stand-in'),
        ])

    def test_stand_in_rocks_leave_with_the_stand_in_land(self):
        have = {'m/land/mouth/land.usd', 'm/stage/standin/placed_mouth.usdc', 'm/stage/standin/land_region.usdc'}
        layers = choose('m', 'mouth', exists=lambda p: p.replace('\\', '/') in have)
        self.assertEqual([p for p, _, _ in layers], ['land', 'land-region'])
        self.assertEqual(layers[0], ('land', 'land/mouth/land.usd', 'own'))

    def test_paths_are_relative_to_the_stage_folder(self):
        text = stage_usda([('cameras', 'stage/cameras.usda', 'own'), ('land', 'land/mouth/land.usd', 'own')])
        self.assertIn('@./cameras.usda@', text)
        self.assertIn('@../land/mouth/land.usd@', text)
        self.assertIn('upAxis = "Y"', text)
        self.assertIn('land: own land/mouth/land.usd', text)


if __name__ == '__main__':
    unittest.main()
