"""Mos Eisley's street ground made ready for convert.mjs (hython: it needs OpenImageIO for the EXRs).

    hython scripts/tatooine/port/surfaces/street_src.py [OUT=C:/Users/tilak/tatooine-master/web/surfaces] [VERSION=v001]

The town's five Poly Haven scans (town/ground/scans, as street_ground.py lays them) become source maps
under OUT/_src/<scan>/ (color.png as scanned, height.png 16-bit over the scan's own p1..p99, normal.png
from the displacement at the scan's true relief and width, OpenGL green, arm.png: occlusion from the
height's cavities, roughness as scanned, no metal) and a src.json with the width in metres.
The street's masks (town/ground/street/<current>/masks.exr: trodden, wall, hollow, stony at 5 cm, rows
north first) become OUT/VERSION/street/masks.png, padded square, and street.json gives their grid in the
stage frame (the town's region origin from stage/full's town.usda) and street_ground.py's numbers.
"""
import json
import os
import sys

import numpy as np
import OpenImageIO as oiio

MASTER = 'C:/Users/tilak/tatooine-master'
SCANS = f'{MASTER}/town/ground/scans'
OUT = sys.argv[1] if len(sys.argv) > 1 else f'{MASTER}/web/surfaces'
VERSION = sys.argv[2] if len(sys.argv) > 2 else 'v001'
# street_ground.py's LAYERS: scanned width m, relief p1..p99 m, displacement file
LAYERS = {
    'baseball_playground': (3.0, 0.018, 'disp'),
    'sand_01': (1.5, 0.014, 'dispY'),
    'park_sand': (2.0, 0.045, 'disp'),
    'dry_ground_01': (4.0, 0.022, 'dispY'),
    'sandy_gravel_02': (2.53, 0.035, 'disp'),
}
# street_ground.py's weights: the mask channel each scan follows (None: everywhere, at BASE)
MASK_OF = {'baseball_playground': None, 'sand_01': 'trodden', 'park_sand': 'wall', 'dry_ground_01': 'hollow', 'sandy_gravel_02': 'stony'}
BASE = 0.3
TOWN_ORIGIN = (-1370.0, 2340.0)  # stage/full/v003/town.usda: x east, north


def read(path):
    buf = oiio.ImageBuf(path)
    if buf.has_error:
        raise RuntimeError(f'{path}: {buf.geterror()}')
    return buf.get_pixels(oiio.FLOAT)


def write(path, arr, fmt):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    buf = oiio.ImageBuf(np.ascontiguousarray(arr))
    if not buf.write(path, fmt):
        raise RuntimeError(f'{path}: {buf.geterror()}')


def box_blur(a, r):
    """A wrapped box blur of radius r texels (the scans tile)."""
    k = 2 * r + 1
    s = np.cumsum(np.concatenate([a[:, -r - 1:], a, a[:, :r]], 1), 1)
    a = (s[:, k:] - s[:, :-k]) / k
    s = np.cumsum(np.concatenate([a[-r - 1:], a, a[:r]], 0), 0)
    return (s[k:] - s[:-k]) / k


def scan(name, stats):
    size, relief, dsuf = LAYERS[name]
    d = f'{SCANS}/{name}/{name}'
    col = read(f'{d}_diff_4k.jpg')[..., :3]
    disp = read(f'{d}_{dsuf}_4k.exr')
    disp = disp[..., 0] if disp.ndim == 3 else disp
    rough = read(f'{d}_rough_4k.jpg')
    rough = rough[..., 0] if rough.ndim == 3 else rough
    s = stats[name]
    hn = np.clip((disp - s['p1']) / (s['p99'] - s['p1']), 0, 1)
    h_m = hn * relief
    t = size / hn.shape[1]
    # OpenGL normal: x right, y toward the image's top (row 0)
    dx = (np.roll(h_m, -1, 1) - np.roll(h_m, 1, 1)) / (2 * t)
    dy_up = (np.roll(h_m, 1, 0) - np.roll(h_m, -1, 0)) / (2 * t)
    n = np.stack([-dx, -dy_up, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # occlusion: how far a texel sits below its 2 cm neighbourhood, against half the relief
    r = max(1, int(round(0.02 / t)))
    cav = np.clip(box_blur(h_m, r) - h_m, 0, None)
    ao = np.clip(1 - cav / (0.5 * relief), 0.35, 1)
    arm = np.stack([ao, rough, np.zeros_like(ao)], -1)
    o = f'{OUT}/_src/{name}'
    write(f'{o}/color.png', np.clip(col * 255 + 0.5, 0, 255).astype(np.uint8), oiio.UINT8)
    write(f'{o}/height.png', (hn * 65535 + 0.5).astype(np.uint16), oiio.UINT16)
    write(f'{o}/normal.png', np.clip((n * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8), oiio.UINT8)
    write(f'{o}/arm.png', np.clip(arm * 255 + 0.5, 0, 255).astype(np.uint8), oiio.UINT8)
    json.dump({'set': name, 'metres': size, 'reliefM': relief, 'scan': f'Poly Haven {name} (CC0, 4K), town/ground/scans/{name}',
               'licence': 'CC0', 'aoMean': float(ao.mean())}, open(f'{o}/src.json', 'w'), indent=1)
    print(name, 'ok', round(float(ao.mean()), 3))


def masks():
    ver = json.load(open(f'{MASTER}/town/ground/street/current.json'))['version']
    vdir = f'{MASTER}/town/ground/street/{ver}'
    meta = json.load(open(f'{vdir}/meta.json'))
    mj = meta['masks']
    m = read(f'{vdir}/masks.exr')
    rows, cols = m.shape[:2]
    cell = mj['cell']
    x0, z0, x1, z1 = mj['box']
    assert (rows, cols) == (round((z1 - z0) / cell), round((x1 - x0) / cell)), (rows, cols)
    n = max(rows, cols)
    px, pz = (n - cols) // 2, (n - rows) // 2
    sq = np.zeros((n, n, 4), np.float32)
    sq[pz:pz + rows, px:px + cols] = m[..., :4]
    odir = f'{OUT}/{VERSION}/street'
    write(f'{odir}/masks.png', np.clip(sq * 255 + 0.5, 0, 255).astype(np.uint8), oiio.UINT8)
    ox, on = TOWN_ORIGIN
    info = {
        'what': "Mos Eisley's street ground: the masks street_ground.py lays its five scans by, and its numbers",
        'from': f'town/ground/street/{ver} (scripts/houdini/world/town/street_ground.py, ground_masks.py on claude/tatooine-town)',
        # gridMasks' frame: texel k centred at x0 + k step; row 0 the north, centred at north1
        'grid': {'x0': ox + x0 - px * cell + cell / 2, 'north1': on + z1 + pz * cell - cell / 2, 'step': cell, 'texels': n,
                 'file': 'street/masks.png', 'channels': [mj['channels'][c] for c in 'RGBA']},
        'box': {'x0': ox + x0, 'x1': ox + x1, 'north0': on + z0, 'north1': on + z1},
        'scans': {k: {'mask': MASK_OF[k], 'metres': v[0], 'reliefM': v[1]} for k, v in LAYERS.items()},
        'base': BASE,
        'colour': meta['colour'],
        'blend': 'w = (mask (0.9 h + 0.1))^2, normalised; the base scan at 0.3 everywhere',
    }
    json.dump(info, open(f'{odir}/street.json', 'w'), indent=1)
    print('masks', n, info['grid'])


if __name__ == '__main__':
    stats = json.load(open(f'{SCANS}/disp_stats.json'))
    only = os.environ.get('STREET_ONLY')
    if only != 'masks':
        for name in LAYERS:
            if not only or only == name:
                scan(name, stats)
    masks()
