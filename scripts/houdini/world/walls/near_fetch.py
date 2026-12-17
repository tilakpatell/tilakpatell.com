"""Download the near-rock scans from Poly Haven (CC0) into walls/scans/<id>/,
each into its own folder, with credit.json (page, author, licence, real size).

    python -I fetch.py [--master C:/Users/tilak/tatooine-master]

Models: the 8K glTF (mesh, diffuse, arm, nor_gl) plus the 8K displacement EXR
where the scan has one. Close-up layer: the 16K textures of cliff_side.
Nothing in a download is ever run.
"""
import argparse
import json
import os
import sys
import urllib.request

UA = {'User-Agent': 'asset-list/1.0'}
MODELS = {
    # id: rock it stands for (sizes are Poly Haven's own, in metres: width, depth, height)
    'namaqualand_cliff_02': 'limestone cap',
    'rock_face_01': 'sandstone ledge',
    'rock_face_02': 'sandstone ledge',
    'mountainside': 'broken sandstone',
}
DETAIL = {'cliff_side': '16k'}


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def download(url, path, size=None):
    if os.path.exists(path) and (size is None or os.path.getsize(path) == size):
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.part'
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(tmp, 'wb') as f:
        while True:
            b = r.read(1 << 22)
            if not b:
                break
            f.write(b)
    os.replace(tmp, path)
    return True


def credit(folder, aid, info, what, files):
    d = info.get('dimensions')  # millimetres: x (width), y (depth), z (height) as Poly Haven lists them
    size = None
    if d and len(d) == 3:
        size = {'widthM': round(d[0] / 1000, 3), 'depthM': round(d[1] / 1000, 3), 'heightM': round(d[2] / 1000, 3)}
    elif d:
        size = {'tileM': round(d[0] / 1000, 3)}
    json.dump({'page': f'https://polyhaven.com/a/{aid}', 'author': info.get('authors'),
               'licence': 'CC0 1.0', 'realSize': size, 'realSizeSource': 'Poly Haven, dimensions (mm)',
               'for': what, 'files': files},
              open(os.path.join(folder, 'credit.json'), 'w'), indent=1)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default='C:/Users/tilak/tatooine-master')
    a = ap.parse_args(argv)
    scans = os.path.join(a.master, 'walls', 'scans')
    for aid, what in list(MODELS.items()) + [(k, 'close-up layer') for k in DETAIL]:
        info = get_json(f'https://api.polyhaven.com/info/{aid}')
        files = get_json(f'https://api.polyhaven.com/files/{aid}')
        folder = os.path.join(scans, aid)
        got = []
        if aid in MODELS:
            g = files['gltf']['8k']['gltf']
            todo = [(g['url'], os.path.basename(g['url']), g['size'])]
            todo += [(v['url'], k, v['size']) for k, v in g.get('include', {}).items()]
            if 'Displacement' in files:
                e = files['Displacement']['8k']['exr']
                todo.append((e['url'], 'textures/' + os.path.basename(e['url']), e['size']))
        else:
            r = DETAIL[aid]
            todo = []
            for m, fmt in (('Diffuse', 'jpg'), ('nor_gl', 'jpg'), ('Rough', 'jpg'), ('Displacement', 'exr')):
                e = files[m][r][fmt]
                todo.append((e['url'], os.path.basename(e['url']), e['size']))
        for url, rel, size in todo:
            p = os.path.join(folder, rel)
            new = download(url, p, size)
            got.append(rel)
            print(aid, rel, size, 'new' if new else 'had', flush=True)
        credit(folder, aid, info, what, got)
    print('done')


if __name__ == '__main__':
    sys.exit(main())
