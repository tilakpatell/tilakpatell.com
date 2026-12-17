"""Small test frames of the dressed cliffs on a land version, through the stage's own render tool.

    hython walls_frames.py wall morning --walls walls/mouth/walls.usd [--size 960x540] [--spp 64] [--label walls-v001]

Run it inside one place of the queue (take_place.py ... solve -- hython walls_frames.py ...): it
passes --held to render.py, which then runs husk itself (--frame 1 --frame-count 1,
KARMA_XPU_DISABLE_EMBREE_DEVICE=1) and develops the frame through tat-weather's camera.py and
apply_aerial.py. The render tool is tat-scene's render.py from origin/claude/tatooine-stage-2,
copied with tat-weather's two files into walls/work/frames-tools/ (from.json says which commits).

What differs from the shared stage, and why
  cameras   stage/cameras.usda stands on land v0 (walk's eye is 21 m under land v2), so the
            recipe's cameras are written again on land v2, the eye on the ground patch of
            surfaces/ground-v2/<shot>/height.npy where it reaches, into walls/work/frames/.
  layers    cameras (ours), sky, walls, the ground binding (stage/ground_mouth.usda: it binds
            /World/Land/mouth and /World/Land/mouth_walls, the same paths in land v2),
            surfaces, land v2, region. Left out: placement and the people for scale (laid on
            land v1), the 2 cm ground patches (their displacement filled the card, NEWS 11:56).
Nothing is written into stage/ or another lane's folder; the frame goes to renders/<date>-<shot>-<light>-<label>/.
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np

MASTER = r'C:\Users\tilak\tatooine-master'
TOOLS = os.path.join(MASTER, 'walls', 'work', 'frames-tools', 'scripts', 'houdini', 'world', 'stage')
HERE = os.path.dirname(os.path.abspath(__file__))


class PatchHeights:
    """The ground things stand on: surfaces' patch where it reaches, the land beyond it."""

    def __init__(self, land_heights, patch_dir):
        self.land = land_heights
        self.patches = []
        if os.path.isdir(patch_dir):
            for shot in os.listdir(patch_dir):
                gj = os.path.join(patch_dir, shot, 'ground.json')
                hp = os.path.join(patch_dir, shot, 'height.npy')
                if os.path.exists(gj) and os.path.exists(hp):
                    g = json.load(open(gj))
                    self.patches.append(dict(g, H=np.load(hp, mmap_mode='r')))

    def __call__(self, east, north):
        for g in self.patches:
            # eastM, northM: the patch's south-west corner; rows north first, corner-aligned
            c = (east - g['eastM']) / g['cellM']
            r = (g['northM'] + g['sizeM'] - north) / g['cellM']
            n = g['samples']
            if 0 <= c <= n - 1 and 0 <= r <= n - 1:
                return float(g['H'][int(round(r)), int(round(c))])
        return self.land(east, north)


def cameras_layer(master, land, recipe, out):
    sys.path.insert(0, TOOLS)
    import cameras
    hs = cameras.Heights.load(os.path.join(master, 'land', land, 'heights.json'),
                              os.path.join(master, 'land', 'region', 'heights.json'),
                              os.path.join(master, 'stage', 'standin', 'heights.json'))
    suffix = land.rsplit('-', 1)[1] if '-' in land else ''
    ph = PatchHeights(hs, os.path.join(master, 'surfaces', f'ground-{suffix}' if suffix else 'ground'))
    text = cameras.cameras_usda(recipe, ph)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out + '.new', 'w', newline='\n') as f:
        f.write(text)
    os.replace(out + '.new', out)
    report = {}
    for name in ('walk', 'wall'):
        e, n, up = recipe['shots'][name]['eye']
        report[name] = dict(land=round(hs(e, n), 3), ground=round(ph(e, n), 3), eyeUp=round(ph(e, n) + up, 3))
    return report


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('shot')
    ap.add_argument('light')
    ap.add_argument('--walls', default='walls/mouth/walls.usd', help='relative to the master folder')
    ap.add_argument('--land', default='mouth-v2')
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--label', default='walls')
    ap.add_argument('--timeout', type=float, default=25)
    ap.add_argument('--master', default=MASTER)
    a = ap.parse_args(argv)

    sys.path.insert(0, TOOLS)
    import render
    recipe = json.load(open(render.RECIPE))
    cams_rel = f'walls/work/frames/cameras_{a.land}.usda'
    eyes = cameras_layer(a.master, a.land, recipe, os.path.join(a.master, *cams_rel.split('/')))
    print('cameras on', a.land, json.dumps(eyes), flush=True)

    ex = lambda rel: os.path.exists(os.path.join(a.master, *rel.split('/')))
    surfaces = 'surfaces/surfaces.usd' if ex('surfaces/surfaces.usd') else 'surfaces/surfaces.usda'
    region = 'land/region/land.usd' if ex('land/region/land.usd') else 'stage/standin/land_region.usdc'
    layers = [('cameras', cams_rel, 'walls: written again on ' + a.land),
              ('sky', 'sky/sky.usd', 'own'),
              ('walls', a.walls, 'own'),
              ('surfaces-binding', 'stage/ground_mouth.usda', 'stand-in'),
              ('surfaces', surfaces, 'own' if surfaces.endswith('.usd') else 'stand-in'),
              ('land', f'land/{a.land}/land.usd', 'own'),
              ('land-region', region, 'own' if region.startswith('land/') else 'stand-in')]
    for _, rel, _ in layers:
        if not ex(rel):
            raise SystemExit(f'missing layer {rel}')
    render.assemble.publish = lambda master, place: list(layers)    # read the scene, never write stage/

    out = render.main([a.shot, a.light, '--size', a.size, '--spp', str(a.spp), '--label', a.label, '--place', a.land,
                       '--held', '--timeout', str(a.timeout), '--master', a.master])
    sp = os.path.join(out, 'settings.json')
    s = json.load(open(sp))
    try:
        commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=HERE, text=True).strip()
    except Exception:
        commit = None
    tools = json.load(open(os.path.join(a.master, 'walls', 'work', 'frames-tools', 'from.json')))
    s.update(by='tat-walls', wallsCommit=commit, wrapper='scripts/houdini/world/walls/walls_frames.py',
             command=' '.join(sys.argv), renderTool=tools.get('scripts/houdini/world/stage/render.py'),
             weatherTools={k: v for k, v in tools.items() if '/sky/' in k}, eyes=eyes,
             leftOut=['placement (land v1)', 'life/scale people (land v1)', 'ground patches (2 cm meshes with displacement fill the card; NEWS 11:56)'],
             walls=a.walls, wallsCurrent=json.load(open(os.path.join(a.master, os.path.dirname(a.walls), 'current.json'))))
    json.dump(s, open(sp, 'w'), indent=1)
    print(out, flush=True)


if __name__ == '__main__':
    main()
