"""The site's own texture sets (textures/tatooine/ on the R2 bucket, fetched by
models/_bucket/tools/fetch.py into models/_bucket/raw/textures/tatooine/) laid
out as scans, so binding.py and scan_tile.py read them as any other scan:

    python bucket_sets.py [set ...]

Each set goes to SCANS/tat_<set>/: diff.jpg (the 8K colour where the bucket
has one), nor_gl.jpg (OpenGL normal, as three.js reads them), rough.jpg (the
green of arm), ao.jpg (its red), disp.png (16-bit: the 16-bit height where the
bucket has one, else the 8-bit height widened) and credit.json (the scan it was
made from and its width in metres, from public/textures/tatooine/index.json).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
SCANS = os.environ.get('TAT_SCANS', os.path.expanduser('~/houdini-terrain/scans'))
RAW = os.path.join(SHARED, 'models', '_bucket', 'raw', 'textures', 'tatooine')
INDEX = os.path.join(HERE, '..', '..', '..', '..', 'public', 'textures', 'tatooine', 'index.json')
TOWN = ('adobe', 'stucco', 'paintedmetal', 'baremetal')


def first(d, *names):
    for n in names:
        p = os.path.join(d, n)
        if os.path.exists(p):
            return p
    return None


def convert(name, info):
    src = os.path.join(RAW, name)
    out = os.path.join(SCANS, f'tat_{name}')
    os.makedirs(out, exist_ok=True)
    col = first(src, 'color.8k.webp', 'color.webp')
    Image.open(col).convert('RGB').save(os.path.join(out, 'diff.jpg'), quality=95)
    Image.open(first(src, 'normal.8k.webp', 'normal.webp')).convert('RGB').save(os.path.join(out, 'nor_gl.jpg'), quality=95)
    arm = Image.open(os.path.join(src, 'arm.webp')).convert('RGB')
    r, g, _ = arm.split()
    g.save(os.path.join(out, 'rough.jpg'), quality=95)
    r.save(os.path.join(out, 'ao.jpg'), quality=95)
    h16 = first(src, 'height.16.png')
    if h16:
        h = Image.open(h16)
        a = np.asarray(h, np.uint16) if h.mode.startswith('I') else (np.asarray(h.convert('L'), np.uint16) * 257)
    else:
        a = np.asarray(Image.open(os.path.join(src, 'height.webp')).convert('L'), np.uint16) * 257
    Image.fromarray(a.astype(np.uint16)).save(os.path.join(out, 'disp.png'))
    small = np.asarray(Image.open(col).convert('RGB').resize((256, 256), Image.BOX), np.float32) / 255.0
    lin = np.where(small <= 0.04045, small / 12.92, ((small + 0.055) / 1.055) ** 2.4)
    mean = lin.reshape(-1, 3).mean(0)
    credit = {'set': name, 'from': f'textures/tatooine/{name}/ (the site\'s R2 bucket)', 'scan': info.get('scan'),
              'url': info.get('url'), 'authors': info.get('authors'), 'licence': info.get('licence'),
              'widthM': info.get('metres'), 'role': info.get('role'), 'toned': info.get('toned'),
              'colourPx': Image.open(col).size[0], 'height16': bool(h16),
              'meanLinear': [round(float(x), 4) for x in mean]}
    json.dump(credit, open(os.path.join(out, 'credit.json'), 'w', encoding='utf-8'), indent=1)
    print(name, credit['colourPx'], 'px', 'h16' if h16 else 'h8', credit['widthM'], 'm', credit['meanLinear'], flush=True)


if __name__ == '__main__':
    index = json.load(open(INDEX, encoding='utf-8'))
    names = sys.argv[1:] or [n for n in sorted(os.listdir(RAW)) if n not in TOWN]
    for n in names:
        convert(n, index.get(n, {}))
