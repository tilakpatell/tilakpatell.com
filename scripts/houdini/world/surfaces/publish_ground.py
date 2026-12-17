"""Publish ground patches made into version folders: swap the pointers.

    hython publish_ground.py surfaces/ground-v2 v002 ground walk wall

For each shot, surfaces/ground-<v>/<shot>/<version>/ must hold a whole patch
(ground.py --out, then ground_usd.py). Then, each by writing beside and
os.replace, never touching a version folder:
- ground_<shot>.usdc: a small layer that sublayers <version>/ground_<shot>.usdc
  (the name the stage reads);
- height.npy and ground.json: hard links to the version's own (the ground
  that placement and the others stand on, and its window);
- current.json: {"version": ...}, which render.py follows to the version.
"""
import json
import os
import sys

SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))


def swap_link(src, dst):
    tmp = dst + '.swap'
    if os.path.exists(tmp):
        os.remove(tmp)
    os.link(src, tmp)
    os.replace(tmp, dst)


def publish(root, version, shot):
    from pxr import Sdf
    d = os.path.join(root, shot)
    v = os.path.join(d, version)
    for f in ('ground.json', 'height.npy', f'ground_{shot}.usdc', 'data.exr', 'albedo.png'):
        if not os.path.exists(os.path.join(v, f)):
            raise SystemExit(f'{v} has no {f}: not a whole patch')
    info = json.load(open(os.path.join(v, 'ground.json'), encoding='utf-8'))
    tmp = os.path.join(d, f'_ptr_{shot}.tmp.usdc')
    if os.path.exists(tmp):
        os.remove(tmp)
    lay = Sdf.Layer.CreateNew(tmp)
    lay.defaultPrim = 'World'
    lay.subLayerPaths.append(f'./{version}/ground_{shot}.usdc')
    lay.customLayerData = {'tat': {'what': f'pointer to the published version of the {shot} ground patch', 'version': version}}
    lay.Save()
    del lay
    os.replace(tmp, os.path.join(d, f'ground_{shot}.usdc'))
    swap_link(os.path.join(v, 'height.npy'), os.path.join(d, 'height.npy'))
    swap_link(os.path.join(v, 'ground.json'), os.path.join(d, 'ground.json'))
    cur = os.path.join(d, 'current.json')
    with open(cur + '.tmp', 'w', encoding='utf-8') as f:
        json.dump({'version': version, 'tile': info.get('tile'), 'meshCellM': info.get('meshCellM'),
                   'displacementBoundM': info.get('displacementBoundM')}, f, indent=1)
    os.replace(cur + '.tmp', cur)
    print(f'{shot}: {d} -> {version}', flush=True)


if __name__ == '__main__':
    root = sys.argv[1] if os.path.isabs(sys.argv[1]) else os.path.join(SHARED, *sys.argv[1].split('/'))
    for s in sys.argv[3:]:
        publish(root, sys.argv[2], s)
