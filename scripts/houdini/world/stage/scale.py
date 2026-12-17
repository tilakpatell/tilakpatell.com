"""A 1.8 m person in every shot, for scale: the owner, 17 December, “make
sure … that things are to scale”. One layer, life/scale/stand_<place>.usda,
holding /World/Scale/<shot>, each a reference to life/scale/person.usd set on
the land in front of its camera and turned to it. Leave the layer out (render.py
--no-person) and the people are gone.

    python scale.py [--master C:\\Users\\tilak\\tatooine-master] [--place mouth]

Tested by test_scale.py.
"""
import argparse
import json
import math
import os

import cameras

RECIPE = os.path.join(os.path.dirname(__file__), '..', 'recipes', 'tatooine', 'stage.json')

# metres ahead of the camera along its view (east, north), metres to its right;
# None stands the person on the point the camera looks at
WHERE = {
    'walk': (7.0, 1.5),
    'ground': (7.0, 2.0),
    'wall': (12.0, 3.0),
    'over': None,
    'far': None,
    'people': (12.0, -1.5),
    'ship': (30.0, 4.0),
}
SINK = 0.02     # m the soles go into the drawn ground, so they touch it and never hover
TURN = 35.0     # degrees off facing the camera straight, so the form reads


def stand_point(eye, look, where):
    """(east, north) where the person stands for a camera at eye looking at look."""
    if where is None:
        return look[0], look[1]
    ahead, right = where
    de, dn = look[0] - eye[0], look[1] - eye[1]
    d = math.hypot(de, dn) or 1.0
    fe, fn = de / d, dn / d
    re, rn = fn, -fe            # the camera's right, seen from above
    return eye[0] + fe * ahead + re * right, eye[1] + fn * ahead + rn * right


def facing_deg(pos, eye, turn=TURN):
    """Rotation about +y (degrees) that turns the person's +z towards the eye.
    In USD's frame, +z is south: (east, north) maps to (x, z) = (east, -north)."""
    dx, dz = eye[0] - pos[0], -(eye[1] - pos[1])
    return math.degrees(math.atan2(dx, dz)) + turn


def stand_usda(rows, person_rel='person.usd'):
    """rows: [(shot, east, north, height, yaw)] -> the layer's text."""
    out = ['#usda 1.0', '(', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '', 'over "World"', '{',
           '    def Xform "Scale" (', '        doc = "1.8 m people for scale, one before each camera; drop this layer to hide them"', '    )', '    {']
    for shot, e, n, h, yaw in rows:
        # the figure is a child, so its own root transform (a file's up-axis turn) is kept, not replaced by ours
        out += [f'        def Xform "{shot}"', '        {',
                f'            double3 xformOp:translate = ({e:.3f}, {h - SINK:.3f}, {-n:.3f})',
                f'            float xformOp:rotateY = {yaw:.2f}',
                '            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]',
                '            def Xform "figure" (', f'                prepend references = @{person_rel}@', '            )', '            {', '            }',
                '        }']
    out += ['    }', '}', '']
    return '\n'.join(out)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth')
    a = ap.parse_args(argv)
    recipe = json.load(open(RECIPE))
    hs = cameras.Heights.load(os.path.join(a.master, 'land', a.place, 'heights.json'),
                              os.path.join(a.master, 'land', 'region', 'heights.json'),
                              os.path.join(a.master, 'stage', 'standin', 'heights.json'))
    # the one ground things stand on (NEWS 11:17): the close patch of this land where it reaches
    import assemble
    import carry
    drawn = carry.Ground(a.master, a.place, assemble.patch_dir(a.place))
    rows = []
    for shot, s in recipe['shots'].items():
        e, n = stand_point(s['eye'], s['look'], WHERE.get(shot, (12.0, 0.0)))
        h = float(drawn(e, n))
        rows.append((shot, e, n, h if h == h else hs(e, n), facing_deg((e, n), s['eye'])))
        print(f'{shot:7s} person at east {e:.1f} north {n:.1f}, ground {rows[-1][3]:.2f} m')
    p = os.path.join(a.master, 'life', 'scale', f'stand_{a.place}.usda')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    # no game or film figures (the coordinator's rule, 17 December): our own neutral figure (figure.py)
    figure = 'figure_neutral.usd' if os.path.exists(os.path.join(os.path.dirname(p), 'figure_neutral.usd')) else 'person.usd'
    print(f'figure: {figure}')
    with open(p + '.new', 'w', newline='\n') as f:
        f.write(stand_usda(rows, figure))
    os.replace(p + '.new', p)
    print(p)


if __name__ == '__main__':
    main()
