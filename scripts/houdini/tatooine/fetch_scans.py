"""Fetch the CC0 scans the Tatooine renders use, from Poly Haven, checked by MD5.

    python fetch_scans.py [--dest ~/houdini-terrain] [--res 4k]

Textures (diffuse, normal GL, roughness, displacement) go to DEST/textures/<asset>/,
the rock models (USD, with their textures) to DEST/rocks/<asset>/. About 650 MB at 4K.
All CC0: https://polyhaven.com/license
"""
import argparse
import hashlib
import json
import os
import urllib.request

TEXTURES = ['cliff_side', 'rock_06', 'sandy_gravel_02', 'gravelly_sand', 'dense_sand', 'dry_ground_01']
ROCKS = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05',
         'namaqualand_boulder_06', 'namaqualand_boulders_01', 'namaqualand_rocks_01', 'namaqualand_stones_01',
         # the stones of orders 1 to 3 (comment 7801819927 on issue 3001); the models lane's 8K copies
         # come from scripts/houdini/world/models/polyhaven.py
         'boulder_01', 'sand_rocks_small_01', 'coast_rocks_05']
MAPS = (('Diffuse', 'diff'), ('nor_gl', 'nor_gl'), ('Rough', 'rough'), ('Displacement', 'disp'))
UA = {'User-Agent': 'terrain-tool/1.0'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r:
        return r.read()


def save(url, md5, path):
    if os.path.exists(path) and hashlib.md5(open(path, 'rb').read()).hexdigest() == md5:
        return 'have'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    if hashlib.md5(data).hexdigest() != md5:
        raise SystemExit(f'checksum mismatch: {url}')
    open(path, 'wb').write(data)
    return 'got'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dest', default=os.path.expanduser('~/houdini-terrain'))
    ap.add_argument('--res', default='4k')
    a = ap.parse_args()
    for asset in TEXTURES:
        files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
        for key, short in MAPS:
            f = files[key][a.res].get('jpg') or files[key][a.res]['png']
            ext = 'jpg' if 'jpg' in files[key][a.res] else 'png'
            print(save(f['url'], f['md5'], os.path.join(a.dest, 'textures', asset, f'{short}.{ext}')), asset, short)
    for asset in ROCKS:
        u = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))['usd'][a.res]['usd']
        print(save(u['url'], u['md5'], os.path.join(a.dest, 'rocks', asset, f'{asset}.usdc')), asset)
        for rel, x in u.get('include', {}).items():
            save(x['url'], x['md5'], os.path.join(a.dest, 'rocks', asset, rel))


if __name__ == '__main__':
    main()
