"""The TIE/ln's fracture: its own pieces along lib/combat/shipParts.js's row.

    hython scripts/houdini/ships/fracture_tie.py [ultra hq mid lo]

after `npx vite-node scripts/houdini/ships/fracture_extract.mjs -- tie` has
written its meshes. Every place is in the hull's unit frame (nose +z, port +x,
1 long: shipPartsFighters.js's `tie`); every size of noise and cell in metres.

Where each piece comes off is where the row says the part does:
- a wing at its root (x Â±0.422): the pylon's outer end, torn at x Â±0.40,
  goes with the wing, so the wing carries a ragged stub of strut;
- a pylon at the ball (x Â±0.161): the strut cut inside the ball at x Â±0.13,
  with the patch of ball skin it was welded to round its root (a ball of
  0.075 at the root), so the pylon takes a torn collar and the ball keeps a
  torn socket;
- the hatch: the top of the ball over the row's box (y over 0.125);
- an engine: the rear skin round lib/three/imperial.js's port (0.042 round
  it), the ruptured bell;
- the hull's seam, for a death that splits: the middle of the body's box
  along z (-0.0155), lib/combat/flight/breakup.js's `halves`.
Low cuts the same break in fewer, bigger pieces (fracture_lib.mjs's
piecesFor): each wing keeps its pylon, the engines stay on the ball, and a death
that splits throws the ball whole.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import fracture_core  # noqa: E402

PORT_X = 0.1215  # lib/three/imperial.js's TIE port, 0.751 of 6.18, in the unit frame
PORT_Z = -0.1286

SIDES = ((1, 'port'), (-1, 'starboard'))


def start(mesh, cut):
    """Which piece a mesh starts in, before any cut."""
    if mesh.startswith('Wings_Plane_001') or mesh.startswith('Plane_002'):
        return 'wing-port'
    if mesh.startswith('Wings_Plane_002') or mesh.startswith('Plane_000'):
        return 'wing-starboard'
    if mesh.startswith('WingsSuport_003'):
        return 'wing-port' if cut == 'lo' else 'pylon-port'
    if mesh.startswith('WingsSuport_002'):
        return 'wing-starboard' if cut == 'lo' else 'pylon-starboard'
    return 'body'


def box_x(s, x0, x1, y=0.14, z=0.105):
    a, b = s * x0, s * x1
    return {'lo': [min(a, b), -y, -z], 'hi': [max(a, b), y, z]}


STEPS = []
for s, side in SIDES:
    # the wing's root: the strut's outer end goes with the wing
    STEPS.append({'name': f'wing root {side}', 'shape': 'box', **box_x(s, 0.400, 0.47), 'faces': ['x-' if s > 0 else 'x+'],
                  'from': [f'pylon-{side}'], 'meshes': ['WingsSuport'], 'to_inside': f'wing-{side}', 'skip': ['lo'],
                  'cell': 0.025, 'amp': 0.05, 'ridge': 0.035})
    # the pylon's root, inside the ball: what is nearer the middle stays with the body
    STEPS.append({'name': f'pylon root {side}', 'shape': 'box', **box_x(s, 0.130, 0.47), 'faces': ['x-' if s > 0 else 'x+'],
                  'from': [f'pylon-{side}', f'wing-{side}'], 'meshes': ['WingsSuport'], 'to_outside': 'body',
                  'cell': 0.05, 'amp': 0.03, 'ridge': 0.02})
    # the ball's skin the pylon was welded to: a torn collar on the pylon, a socket in the ball
    STEPS.append({'name': f'socket {side}', 'shape': 'ball', 'centre': [s * 0.163, 0.0, -0.004], 'radius': 0.075,
                  'from': ['body'], 'meshes': ['Cockpit_001'], 'to_inside': {'default': f'pylon-{side}', 'lo': f'wing-{side}'},
                  'cell': 0.025, 'amp': 0.07, 'ridge': 0.045})
STEPS.append({'name': 'hatch', 'shape': 'box', 'lo': [-0.1, 0.125, -0.105], 'hi': [0.1, 0.26, 0.09],
              'from': ['body'], 'meshes': ['Cockpit_001'], 'to_inside': 'hatch',
              'cell': 0.025, 'amp': 0.05, 'ridge': 0.04})
for s, side in SIDES:
    STEPS.append({'name': f'engine {side}', 'shape': 'ball', 'centre': [s * PORT_X, 0.0, PORT_Z], 'radius': 0.042,
                  'from': ['body'], 'meshes': ['Cockpit_001'], 'to_inside': f'engine-{side}', 'skip': ['lo'],
                  'cell': 0.02, 'amp': 0.04, 'ridge': 0.035})
# the hull's seam, for a death that splits it in two
STEPS.append({'name': 'seam', 'shape': 'box', 'lo': [-0.2, -0.2, -0.2], 'hi': [0.2, 0.2, -0.0155], 'faces': ['z+'],
              'from': ['body'], 'to_inside': 'body-aft', 'to_outside': 'body-fore', 'split': True, 'skip': ['lo'],
              'cell': 0.04, 'amp': 0.09, 'ridge': 0.05})

PLAN = {
    'seed': 1977,
    'start': start,
    # each cut's share of the source triangles, by mesh (scripts/gen3d/budget.mjs's faces, the inside included)
    'cuts': {
        # what each cut keeps of the source before it is cut; the pieces drawn at once (every part
        # and the two halves, which the whole body reuses) stay inside scripts/gen3d/budget.mjs
        'ultra': {'default': 0.42, 'Wings_Plane': 0.33},
        'hq': {'default': 0.18, 'Wings_Plane': 0.12},
        'mid': {'default': 0.085, 'Wings_Plane': 0.06},
        'lo': {'default': 0.045, 'Wings_Plane': 0.035},
    },
    # how much coarser each cut's tears and insides are: the cutters' cells, the frames' rays, the skin's grid
    'scale': {'ultra': 1.4, 'hq': 2.6, 'mid': 4.0, 'lo': 6.0},
    'steps': STEPS,
    'pieces': {pid: {} for pid in ['wing-port', 'wing-starboard', 'pylon-port', 'pylon-starboard', 'hatch',
                                   'engine-port', 'engine-starboard', 'body', 'body-fore', 'body-aft']},
    'after_split': ['body-fore', 'body-aft'],
    # the shells that have an inside, and what it is: the ball padded and framed, the struts plated and carrying ducts
    'insides': {
        'Cockpit_001': {'skin': 'insulation', 'thick': 0.03, 'frame': 0.10, 'spacing': 0.30, 'stringers': 8},
        'WingsSuport': {'skin': 'plating', 'thick': 0.02, 'frame': 0.06, 'spacing': 0.22, 'stringers': 4,
                        'runs': [('duct', 0.045, 1), ('cable', 0.013, 3), ('cable', 0.010, 2)]},
    },
}

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    work = os.path.join(here, '.work', 'tie')
    cuts = [a for a in sys.argv[1:] if not a.startswith('-')] or None
    fracture_core.run(PLAN, work, cuts)
