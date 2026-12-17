"""The stage: one USD file that holds every part, sublayers only.

    python assemble.py --master C:/Users/tilak/tatooine-master

Writes `stage/tatooine.usda`. For each part it takes the part's own
published file where there is one, else the stand-in, and says which in
the file's doc string, so a render's settings record what it was made of.
Stronger layers first: cameras, sky, placement, the ground's binding,
surfaces, walls, town, land.

Tested by test_assemble.py.
"""
import argparse
import json
import os

# (part, the part's own file under the master folder, the stand-ins under stage/)
PARTS = [
    ('cameras', 'stage/{cameras}', ['stage/cameras.usda']),   # a land version's own, else the shared
    ('sky', 'sky/sky.usd', ['stage/standin/sky.usda']),
    ('placement', 'placement/{place}.usd', ['stage/standin/placed_{place}.usdc']),
    ('scale', 'life/scale/stand_{place}.usda', []),
    # wear, dust and streaks over every real material: above surfaces, walls and town
    ('weathering', 'weathering/out/*.usd*', []),
    # the real materials laid on the land by its masks (ground.py); never a flat stand-in colour
    ('surfaces-binding', 'surfaces/binding_{place}.usd', ['stage/ground_{place}.usda']),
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


def stage_name(place):
    """The shared stage for the first tile; a land version's own beside it, so nothing published is overwritten."""
    return 'tatooine.usda' if place == 'mouth' else f'tatooine_{place}.usda'


def choose(master, place, exists=os.path.exists, find=None, log=None):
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
    out = []
    for part, own, standins in PARTS:
        if part == 'placement' and land_own:
            standins = []
        if part == 'surfaces-binding' and not land_own:
            standins = []           # the ground look reads the land lane's primvars
        own = own.format(place=place, patches=patch_dir(place),
                         cameras='cameras.usda' if place == 'mouth' else f'cameras_{place}.usda')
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
            s = s.format(place=place)
            if exists(os.path.join(master, s)):
                out.append((part, s, 'stand-in'))
                break
        else:
            log(f'{part}: no {own} yet' + (', and no stand-in' if standins else '') + ', skipped')
    return out


def rel_to_stage(path):
    p = path.replace('\\', '/')
    return p[len('stage/'):] if p.startswith('stage/') else '../' + p


def stage_usda(layers):
    doc = '; '.join(f'{part}: {kind} {path}' for part, path, kind in layers)
    subs = ',\n        '.join(f'@./{rel_to_stage(p)}@' if not rel_to_stage(p).startswith('../') else f'@{rel_to_stage(p)}@'
                               for _, p, _ in layers)
    return '\n'.join(['#usda 1.0', '(', f'    doc = "{doc}"', '    defaultPrim = "World"', '    metersPerUnit = 1',
                      '    upAxis = "Y"', '    subLayers = [', f'        {subs}', '    ]', ')', ''])


def publish(master, place):
    """Write stage/tatooine.usda and stage/layers.json together, from what exists now."""
    layers = choose(master, place, log=lambda line: print('assemble: ' + line, flush=True))
    path = os.path.join(master, 'stage', stage_name(place))
    tmp = path + '.new.usda'
    with open(tmp, 'w', newline='\n') as f:
        f.write(stage_usda(layers))
    os.replace(tmp, path)
    lj = os.path.join(master, 'stage', 'layers.json' if place == 'mouth' else f'layers_{place}.json')
    with open(lj + '.new', 'w') as f:
        json.dump([dict(part=p, path=q, kind=k) for p, q, k in layers], f, indent=1)
    os.replace(lj + '.new', lj)
    return layers


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth')
    a = ap.parse_args()
    layers = publish(a.master, a.place)
    for part, p, kind in layers:
        print(f'{part:12s} {kind:9s} {p}')


if __name__ == '__main__':
    main()
