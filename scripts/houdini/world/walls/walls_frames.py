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
    ap.add_argument('--collect', default=None, help='also copy the frame (.jpg, .png) and its settings into this folder under the master')
    a = ap.parse_args(argv)

    sys.path.insert(0, TOOLS)
    import render
    recipe = json.load(open(render.RECIPE))
    cliff = None
    if a.shot == 'cliff':
        cliff = cliff_shot(a.master, a.land, a.walls)
        recipe['shots']['cliff'] = cliff
        rp = os.path.join(a.master, 'walls', 'work', 'frames', f'stage_{a.land}.json')
        os.makedirs(os.path.dirname(rp), exist_ok=True)
        json.dump(recipe, open(rp, 'w'), indent=1)
        render.RECIPE = rp
    cams_rel = f'walls/work/frames/cameras_{a.land}.usda'
    eyes = cameras_layer(a.master, a.land, recipe, os.path.join(a.master, *cams_rel.split('/')))
    print('cameras on', a.land, json.dumps(eyes), flush=True)

    ex = lambda rel: os.path.exists(os.path.join(a.master, *rel.split('/')))
    surfaces = 'surfaces/surfaces.usd' if ex('surfaces/surfaces.usd') else 'surfaces/surfaces.usda'
    region = 'land/region/land.usd' if ex('land/region/land.usd') else 'stage/standin/land_region.usdc'
    # surfaces' own binding for this land when there is one, else its newest (the prim paths are the
    # same on every land version); the stage's stand-in under it binds what the newer one leaves out (w9)
    binding = [b for b in (f'surfaces/binding_{a.land}.usd', 'surfaces/binding_mouth-v2.usd') if ex(b)][:1]
    layers = [('cameras', cams_rel, 'walls: written again on ' + a.land),
              ('sky', 'sky/sky.usd', 'own'),
              ('walls', a.walls, 'own')]
    layers += [('surfaces-binding', b, 'own') for b in binding]
    if ex(f'stage/ground_{a.land}.usda'):
        layers.append(('surfaces-binding', f'stage/ground_{a.land}.usda', 'stand-in'))
    layers += [('surfaces', surfaces, 'own' if surfaces.endswith('.usd') else 'stand-in'),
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
             walls=a.walls, wallsCurrent=json.load(open(os.path.join(a.master, os.path.dirname(a.walls), 'current.json'))),
             cliffShot=cliff)
    if cliff:
        s['leftOut'] = [x for x in s['leftOut']]
    json.dump(s, open(sp, 'w'), indent=1)
    if a.collect:
        from PIL import Image
        cd = os.path.join(a.master, *a.collect.split('/'))
        os.makedirs(cd, exist_ok=True)
        stem = f'{a.shot}-{a.light}'
        Image.open(os.path.join(out, 'frame.png')).convert('RGB').save(os.path.join(cd, stem + '.jpg'), quality=92)
        import shutil
        shutil.copy2(os.path.join(out, 'frame.png'), os.path.join(cd, stem + '.png'))
        json.dump(dict(s, frameFolder=os.path.relpath(out, a.master).replace('\\', '/')), open(os.path.join(cd, stem + '.settings.json'), 'w'), indent=1)
    print(out, flush=True)


def cliff_shot(master, land, walls):
    """A camera 20 m in front of a dressed cliff, 1.7 m over level ground, on this land: the piece
    nearest the canyon mouth that faces the suns (east to south-west), with level, open ground in front."""
    import math
    cur = json.load(open(os.path.join(master, os.path.dirname(walls), 'current.json')))
    vdir = os.path.dirname(os.path.normpath(os.path.join(master, os.path.dirname(walls), cur['path'])))
    placed = json.load(open(os.path.join(vdir, 'layout.json')))['pieces']
    hj = json.load(open(os.path.join(master, 'land', land, 'heights.json')))['tiles'][0]
    H = np.load(os.path.join(master, 'land', land, hj['file']), mmap_mode='r')
    step = hj['size'] / (hj['samples'] - 1)
    last = hj['samples'] - 1
    h = lambda e, n: float(H[min(max(int(round((hj['z0'] + hj['size'] - n) / step)), 0), last),
                             min(max(int(round((e - hj['x0']) / step)), 0), last)])
    mouth = (5305.0, 1551.0)
    P = np.array([[p['east'], p['north']] for p in placed])
    best = None
    for q in placed:
        az = q['yawDeg'] % 360                    # rotateY: front +z turned to (sin, -cos) in (east, north) = azimuth 180 - yaw
        facing = (180.0 - az) % 360
        # the morning suns stand at azimuth 105: a face turned to 80-150 is lit in the morning and at noon
        if not (80 <= facing <= 150) or q['up'] > h(q['east'], q['north']) + 25:
            continue
        fe, fn = math.sin(math.radians(facing)), math.cos(math.radians(facing))
        ce, cn = q['east'] + 20 * fe, q['north'] + 20 * fn
        line = [h(q['east'] + k * fe, q['north'] + k * fn) for k in range(4, 31, 2)]
        if max(line) - min(line) > 2.5 or abs(h(ce, cn) - q['up']) > 6:
            continue
        # nothing else laid between the camera and the face, nor just behind the camera
        rel = P - np.array([q['east'], q['north']])
        along = rel @ np.array([fe, fn])
        across = np.abs(rel @ np.array([-fn, fe]))
        if ((along > 3) & (along < 26) & (across < 12)).any():
            continue
        dist = math.hypot(q['east'] - mouth[0], q['north'] - mouth[1])
        if best is None or dist < best[0]:
            best = (dist, q, (ce, cn))
    if best is None:
        raise SystemExit('no dressed cliff with level ground 20 m in front')
    _, q, (ce, cn) = best
    face_mid = q['up'] + 5.0 - h(q['east'], q['north'])
    return dict(what=f'20 m in front of {q["id"]} at ({q["east"]:.0f}, {q["north"]:.0f}), the cliff face: beds, joints, rock (tat-walls test camera)',
                eye=[round(ce, 2), round(cn, 2), 1.7], look=[q['east'], q['north'], round(face_mid, 2)], focal=35)


if __name__ == '__main__':
    main()
