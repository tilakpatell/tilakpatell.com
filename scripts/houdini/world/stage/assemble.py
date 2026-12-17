"""The stage: one USD file that holds every part, sublayers only.

    python assemble.py --master C:/Users/tilak/tatooine-master
    python assemble.py --place mouth-v2          # a stage version of its own: stage/v2/
    python assemble.py --swap 2                  # publish it: stage/tatooine.usda points at v2

Writes `stage/tatooine.usda` (a later land: `stage/v<N>/tatooine.usda`). For each part it takes the part's own
published file where there is one, else the stand-in, and says which in
the file's doc string, so a render's settings record what it was made of.
Stronger layers first: cameras, sky, placement, the ground's binding,
surfaces, walls, town, land.

Tested by test_assemble.py.
"""
import argparse
import json
import os
import time

# (part, the part's own file under the master folder, the stand-ins under stage/)
PARTS = [
    ('cameras', '{sdir}/cameras.usda', []),            # each stage version has its own, on its land
    ('sky', 'sky/sky.usd', ['stage/standin/sky.usda']),
    # the stones made on an older land, carried onto this one by carry.py, until placement publishes its own
    ('placement', 'placement/{place}.usd', ['stage/standin/placed_{place}.usdc', '{sdir}/placed_carried.usdc']),
    ('scale', 'life/scale/stand_{place}.usda', []),
    # wear, dust and streaks over every real material: above surfaces, walls and town
    ('weathering', 'weathering/out/*.usd*', []),
    # the stage's own cuts: no displacement on a close patch already finer than 0.25 m (ground.py)
    ('cuts', '{sdir}/cuts.usda', []),
    # the real materials laid on the land by its masks (ground.py); never a flat stand-in colour
    ('surfaces-binding', 'surfaces/binding_{place}.usd', ['{ground}']),
    ('ground-patches', '{patches}/*/ground_*.usdc', []),   # 40 m of 2 cm ground by each low camera
    ('surfaces', 'surfaces/surfaces.usd', ['surfaces/surfaces.usda']),
    ('walls', 'walls/{place}/walls.usd', []),          # scanned rock over the cliffs
    ('town', 'town/street.usda', []),                  # Mos Eisley's first street, a place of its own
    ('land', 'land/{place}/land.usd', ['stage/standin/land_{place}.usdc']),
    ('land-region', 'land/region/land.usd', ['stage/standin/land_region.usdc']),
]


def patch_dir(place):
    """Surfaces' close ground patches for a land: surfaces/ground for the first
    tile, surfaces/ground-v2 for mouth-v2, and so on."""
    return 'surfaces/ground' if '-' not in place else f'surfaces/ground-{place.rsplit("-", 1)[1]}'


def stage_dir(place, version=None):
    """Where a stage's own files live: 'stage' for the first tile's shared stage, and a
    version folder, 'stage/v<N>', for each later one (land mouth-v2 gives stage/v2 unless
    a version is named), so nothing others read is overwritten."""
    if version is None:
        if '-v' not in place:
            return 'stage'
        version = int(place.rsplit('-v', 1)[1])
    return f'stage/v{int(version)}'


def ground_look(sdir, place):
    """The ground look ground.py writes for a stage."""
    return f'stage/ground_{place}.usda' if sdir == 'stage' else f'{sdir}/ground.usda'


def choose(master, place, exists=os.path.exists, find=None, log=None, version=None):
    """[(part, path relative to the master folder, 'own' | 'stand-in')] for what exists.
    A part's own path may be a pattern (weathering/out/*.usd*): every file it
    finds goes in, in name order. A part with nothing is skipped with a line in
    the log. The stand-in rocks sit on the stand-in land, so once the land is
    the land lane's own they are left out."""
    import glob
    find = find or (lambda pattern: sorted(os.path.relpath(p, master).replace('\\', '/')
                                           for p in glob.glob(os.path.join(master, pattern))
                                           if not p.endswith(('.new', '.tmp'))))
    log = log or (lambda line: None)
    land_own = exists(os.path.join(master, f'land/{place}/land.usd'))
    sdir = stage_dir(place, version)
    fmt = dict(place=place, patches=patch_dir(place), sdir=sdir, ground=ground_look(sdir, place))
    out = []
    for part, own, standins in PARTS:
        standins = [s.format(**fmt) for s in standins]
        if part == 'placement' and land_own:
            standins = [s for s in standins if not s.startswith('stage/standin/')]
        if part == 'surfaces-binding' and not land_own:
            standins = []           # the ground look reads the land lane's primvars
        own = own.format(**fmt)
        if '*' in own:
            found = find(own)
            out += [(part, p, 'own') for p in found]
            if not found:
                log(f'{part}: nothing in {own} yet, skipped')
            continue
        if exists(os.path.join(master, own)):
            out.append((part, own, 'own'))
            continue
        for s in standins:
            if exists(os.path.join(master, s)):
                out.append((part, s, 'stand-in'))
                break
        else:
            log(f'{part}: no {own} yet' + (', and no stand-in' if standins else '') + ', skipped')
    return out


def rel_to_stage(path, sdir='stage'):
    rel = os.path.relpath(path.replace('\\', '/'), sdir).replace('\\', '/')
    return rel if rel.startswith('../') else './' + rel


def stage_usda(layers, sdir='stage'):
    doc = '; '.join(f'{part}: {kind} {path}' for part, path, kind in layers)
    subs = ',\n        '.join(f'@{rel_to_stage(p, sdir)}@' for _, p, _ in layers)
    return '\n'.join(['#usda 1.0', '(', f'    doc = "{doc}"', '    defaultPrim = "World"', '    metersPerUnit = 1',
                      '    upAxis = "Y"', '    subLayers = [', f'        {subs}', '    ]', ')', ''])


def write_atomic(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.new'
    with open(tmp, 'w', newline='\n') as f:
        f.write(text)
    for k in range(30):             # a render holding the file open: Windows says access denied
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if k == 29:
                raise
            time.sleep(2)


def publish(master, place, version=None):
    """Write the stage's tatooine.usda and layers.json together, from what exists now:
    stage/ for the first tile, stage/v<N>/ for a stage version. A version folder that has
    been published (its PUBLISHED file, written by swap) is never written again, nor the
    shared stage once it has become a pointer (stage/current.json): the layers are still
    returned, and a render writes them into its own stage.usda."""
    layers = choose(master, place, log=lambda line: print('assemble: ' + line, flush=True), version=version)
    sdir = stage_dir(place, version)
    root = os.path.join(master, *sdir.split('/'))
    frozen = os.path.exists(os.path.join(root, 'PUBLISHED')) or (
        sdir == 'stage' and os.path.exists(os.path.join(root, 'current.json')))
    if frozen:
        print(f'assemble: {sdir} is published and is not written again', flush=True)
        return layers
    write_atomic(os.path.join(root, 'tatooine.usda'), stage_usda(layers, sdir))
    write_atomic(os.path.join(root, 'layers.json'),
                 json.dumps([dict(part=p, path=q, kind=k) for p, q, k in layers], indent=1))
    return layers


def pointer_usda(target):
    return '\n'.join(['#usda 1.0', '(', f'    doc = "the shared stage: points at {target}"', '    defaultPrim = "World"',
                      '    metersPerUnit = 1', '    upAxis = "Y"', f'    subLayers = [@./{target}@]', ')', ''])


def swap(master, version):
    """Publish a stage version: stage/tatooine.usda becomes a pointer at stage/v<N>/tatooine.usda,
    stage/current.json names it, and the version folder is marked PUBLISHED. The first time, the
    shared stage as it stood is kept as stage/v1/ (its paths written from there), so nothing is lost."""
    stage = os.path.join(master, 'stage')
    target = os.path.join(stage, f'v{int(version)}', 'tatooine.usda')
    if not os.path.exists(target):
        raise SystemExit(f'no {target}: assemble it first')
    v1 = os.path.join(stage, 'v1')
    if not os.path.exists(os.path.join(stage, 'current.json')) and not os.path.exists(os.path.join(v1, 'tatooine.usda')):
        old = json.load(open(os.path.join(stage, 'layers.json')))
        layers = [(l['part'], l['path'], l['kind']) for l in old]
        write_atomic(os.path.join(v1, 'tatooine.usda'), stage_usda(layers, 'stage/v1'))
        write_atomic(os.path.join(v1, 'layers.json'), json.dumps(old, indent=1))
        write_atomic(os.path.join(v1, 'PUBLISHED'), 'the shared stage as it stood before the first swap\n')
    vdir = os.path.dirname(target)
    write_atomic(os.path.join(vdir, 'PUBLISHED'), time.strftime('%Y-%m-%d %H:%M UTC\n', time.gmtime()))
    write_atomic(os.path.join(stage, 'tatooine.usda'), pointer_usda(f'v{int(version)}/tatooine.usda'))
    write_atomic(os.path.join(stage, 'layers.json'), open(os.path.join(vdir, 'layers.json')).read())
    write_atomic(os.path.join(stage, 'current.json'),
                 json.dumps(dict(version=f'v{int(version)}', path=f'v{int(version)}/tatooine.usda',
                                 swapped=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())), indent=1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth')
    ap.add_argument('--version', type=int, default=None, help='the stage version folder, stage/v<N> (default: the land version)')
    ap.add_argument('--swap', type=int, default=None, help='publish stage/v<N>: the shared stage points at it')
    a = ap.parse_args()
    if a.swap:
        swap(a.master, a.swap)
        print(f'stage/tatooine.usda -> v{a.swap}/tatooine.usda')
        return
    layers = publish(a.master, a.place, a.version)
    for part, p, kind in layers:
        print(f'{part:12s} {kind:9s} {p}')


if __name__ == '__main__':
    main()
