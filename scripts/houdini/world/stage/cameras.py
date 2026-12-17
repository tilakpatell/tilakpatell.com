"""The five cameras of a world's first place, written as USD text.

    python cameras.py --master C:/Users/tilak/tatooine-master [--recipe ...]

Reads the shots from the recipe (`recipes/<world>/stage.json`: eye and look
as east, north, metres above the land) and the land's heights, and writes
`stage/cameras.usda`: /World/Cameras/<shot>, one Camera each, 36 mm sensor,
16:9. The land's heights come from the land lane's tiles where it has
published them (`land/<tile>/heights.json`), else from the stand-in's
(`stage/standin/heights.json`). Plain Python and numpy: no Houdini.

Tested by test_cameras.py.
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from frame import look_at, pitch_deg, to_usd, vertical_aperture_mm  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json')


class Heights:
    """Bilinear heights over tiles listed in a heights.json; the first tile
    that holds a point wins, so list fine tiles before coarse ones."""

    def __init__(self, tiles):
        self.tiles = tiles

    @classmethod
    def load(cls, *jsons):
        tiles = []
        for path in jsons:
            if not path or not os.path.exists(path):
                continue
            d = os.path.dirname(path)
            for t in json.load(open(path))['tiles']:
                tiles.append(dict(t, H=np.load(os.path.join(d, t['file']), mmap_mode='r')))
        return cls(tiles)

    def __call__(self, east, north):
        for t in self.tiles:
            step = t['size'] / (t['samples'] - 1)
            c = (east - t['x0']) / step
            r = (t['z0'] + t['size'] - north) / step
            n = t['samples']
            if 0 <= c <= n - 1 and 0 <= r <= n - 1:
                c0, r0 = min(int(c), n - 2), min(int(r), n - 2)
                fc, fr = c - c0, r - r0
                H = t['H']
                return float(H[r0, c0] * (1 - fr) * (1 - fc) + H[r0, c0 + 1] * (1 - fr) * fc
                             + H[r0 + 1, c0] * fr * (1 - fc) + H[r0 + 1, c0 + 1] * fr * fc)
        raise ValueError(f'no land under ({east}, {north})')


def place(shot, heights):
    """A shot's eye and target in USD's frame, standing on the land."""
    ex, ez, eup = shot['eye']
    lx, lz, lup = shot['look']
    eye = to_usd(ex, ez, heights(ex, ez) + eup)
    target = to_usd(lx, lz, heights(lx, lz) + lup)
    return eye, target


def camera_usda(name, shot, eye, target, width=3840, height=2160):
    m = look_at(eye, target)
    rows = ', '.join('(' + ', '.join(f'{v:.6f}' for v in row) + ')' for row in m)
    near = 0.05 if shot['eye'][2] < 1 else 0.1
    return '\n'.join([
        f'        def Camera "{name}" (',
        f'            doc = "{shot["what"]}; pitch {pitch_deg(eye, target):.1f} deg"',
        '        )',
        '        {',
        f'            float focalLength = {float(shot["focal"]):.3f}',
        '            float horizontalAperture = 36',
        f'            float verticalAperture = {vertical_aperture_mm(width, height):.4f}',
        f'            float2 clippingRange = ({near}, 200000)',
        '            float fStop = 0',
        f'            matrix4d xformOp:transform = ({rows})',
        '            uniform token[] xformOpOrder = ["xformOp:transform"]',
        '        }',
    ])


def cameras_usda(recipe, heights):
    out = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '',
           'def Xform "World"', '{', '    def Scope "Cameras"', '    {']
    for name, shot in recipe['shots'].items():
        eye, target = place(shot, heights)
        out.append(camera_usda(name, shot, eye, target))
    out += ['    }', '}', '']
    return '\n'.join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--recipe', default=RECIPE)
    ap.add_argument('--place', default=None, help="a land version (mouth-v2): cameras in its stage version, stage/v2/cameras.usda")
    ap.add_argument('--version', type=int, default=None, help='the stage version folder, stage/v<N>')
    a = ap.parse_args()
    recipe = json.load(open(a.recipe))
    place_name = a.place or recipe['place']['name']
    heights = Heights.load(os.path.join(a.master, 'land', place_name, 'heights.json'),
                           os.path.join(a.master, 'land', 'region', 'heights.json'),
                           os.path.join(a.master, 'stage', 'standin', 'heights.json'))
    text = cameras_usda(recipe, heights)
    import assemble
    path = os.path.join(a.master, *assemble.stage_dir(place_name, a.version).split('/'), 'cameras.usda')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.new.usda'
    with open(tmp, 'w', newline='\n') as f:
        f.write(text)
    os.replace(tmp, path)
    for name, shot in recipe['shots'].items():
        eye, target = place(shot, heights)
        print(f'{name:7s} eye {tuple(round(v, 1) for v in eye)} pitch {pitch_deg(eye, target):+.1f} focal {shot["focal"]}')
    print(path)


if __name__ == '__main__':
    main()
