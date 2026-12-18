"""Fetch the photogrammetry scans a planet's surfaces name, from Poly Haven
(CC0), checked by MD5, with their true width written beside them.

    python fetch_scans.py [--planet tatooine] [--res 8k] [--only a,b]

Each scan goes to SCANS/<asset>/ (default ~/houdini-terrain/scans, outside
git): diff.jpg (colour), disp.png (16-bit height), rough.jpg, nor_gl.jpg and
credit.json (source, author, licence, width in metres from Poly Haven's
`dimensions`, which are millimetres). About 270 MB a scan at 8K.
Licence: https://polyhaven.com/license (CC0).
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import SCANS, recipe

MAPS = (('Diffuse', 'diff', 'jpg'), ('Displacement', 'disp', 'png'), ('Rough', 'rough', 'jpg'), ('nor_gl', 'nor_gl', 'jpg'))
UA = {'User-Agent': 'terrain-tool/1.0'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r:
        return r.read()


def save(url, md5, path):
    if os.path.exists(path) and hashlib.md5(open(path, 'rb').read()).hexdigest() == md5:
        return 'have'
    data = get(url)
    if hashlib.md5(data).hexdigest() != md5:
        raise SystemExit(f'checksum mismatch: {url}')
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)
    return 'got'


def assets(r):
    out = []
    for s in r['surfaces'].values():
        for a in s.get('scans', []) + ([s['silt']] if 'silt' in s else []):
            if a not in out:
                out.append(a)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--planet', default='tatooine')
    ap.add_argument('--res', default='8k')
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    names = a.only.split(',') if a.only else assets(recipe(a.planet))
    for asset in names:
        d = os.path.join(SCANS, asset)
        os.makedirs(d, exist_ok=True)
        info = json.loads(get(f'https://api.polyhaven.com/info/{asset}'))
        files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
        res = a.res if a.res in files['Diffuse'] else sorted(files['Diffuse'], key=lambda k: int(k[:-1]))[-1]
        for key, short, ext in MAPS:
            f = files[key][res][ext]
            print(save(f['url'], f['md5'], os.path.join(d, f'{short}.{ext}')), asset, short, res, flush=True)
        credit = {
            'asset': asset, 'source': f'https://polyhaven.com/a/{asset}', 'licence': 'CC0',
            'authors': list(info.get('authors', {}).keys()), 'widthM': info['dimensions'][0] / 1000.0,
            'heightM': info['dimensions'][1] / 1000.0, 'res': res,
        }
        with open(os.path.join(d, 'credit.json'), 'w', encoding='utf-8') as fh:
            json.dump(credit, fh, indent=1)


if __name__ == '__main__':
    main()
