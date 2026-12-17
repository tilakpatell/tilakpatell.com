"""walls/kit/near.json: for each near piece its size, its rock, the rectangle
that is rock from edge to edge (seen from the front, in the piece's metres),
and the heights of its bed lines (above the foot), read from the front relief:
a bed line is a row where the surface steps in or out along most of the width.

    python -I nearjson.py
"""
import json
import os
import sys

import numpy as np
from scipy import ndimage, signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import near_raster as raster  # noqa: E402

MASTER = 'C:/Users/tilak/tatooine-master'
PIECES = {'namaqualand_cliff_02': ('limestone', 'the pale limestone cap: blocky, jointed'),
          'rock_face_01': ('sandstone', 'sandstone ledges: thin level beds'),
          'rock_face_02': ('sandstone', 'sandstone ledges: thin level beds'),
          'mountainside': ('sandstone', 'broken sandstone: beds turned level')}
PX = 0.01


def largest_rectangle(mask):
    H, W = mask.shape
    h = np.zeros(W, int)
    best = (0, None)
    for r in range(H):
        h = np.where(mask[r], h + 1, 0)
        st = []
        for c in range(W + 1):
            cur = h[c] if c < W else 0
            start = c
            while st and st[-1][1] >= cur:
                s, hh = st.pop()
                area = hh * (c - s)
                if area > best[0]:
                    best = (area, (r - hh + 1, s, r, c - 1))
                start = s
            st.append((start, cur))
    return best[1]


def beds(depth, ok, rect):
    r0, c0, r1, c1 = rect
    d = np.where(ok, depth, np.nan)[r0:r1 + 1, c0:c1 + 1]
    d = np.where(np.isfinite(d), d, np.nanmedian(d))
    hp = d - ndimage.gaussian_filter(d, 0.6 / PX)
    gy = np.abs(ndimage.sobel(ndimage.gaussian_filter(hp, 1.5), 0))
    gx = np.abs(ndimage.sobel(ndimage.gaussian_filter(hp, 1.5), 1))
    # share of the width where the row steps more than it slopes sideways
    step = (gy > 2 * gx) & (gy > np.percentile(gy, 75))
    prof = ndimage.gaussian_filter1d(step.mean(1), 1.5)
    pk, props = signal.find_peaks(prof, distance=int(0.12 / PX), prominence=0.04)
    rows = r0 + pk
    return rows, prof[pk]


def main():
    out = {}
    for sid, (rock, what) in PIECES.items():
        kit = os.path.join(MASTER, 'walls', 'kit', sid)
        ver = json.load(open(os.path.join(kit, 'current.json')))['version']
        meta = json.load(open(os.path.join(kit, ver, 'meta.json')))
        z = np.load(os.path.join(MASTER, 'walls', 'work', 'near', f'{sid}_prep.npz'))
        P, T = z['P'], z['T']
        r = raster.ortho(P, T, (1, 0, 0), (0, 1, 0), (0, 0, 1), PX)
        ok = r['tri'] >= 0
        okc = ndimage.binary_closing(ok, iterations=2) & ndimage.binary_fill_holes(ok)
        rect = largest_rectangle(ndimage.binary_erosion(okc, iterations=2))
        r0, c0, r1, c1 = rect
        x = lambda c: r['u0'] + c * PX
        y = lambda rr: r['v1'] - rr * PX
        rows, strength = beds(r['depth'], ok, rect)
        p = meta['prep']
        out[sid] = dict(
            file=f'walls/kit/{sid}/piece.usd', version=ver, rock=rock, what=what,
            sizeM=p['sizeM'], boundsM=p['boundsM'],
            rockRectM=dict(x0=round(x(c0), 3), x1=round(x(c1), 3), y0=round(y(r1), 3), y1=round(y(r0), 3),
                           note='front view: rock edge to edge, no gaps, in the piece frame (x right, y up)'),
            bedLinesM=[round(y(rr), 3) for rr in rows], bedStrength=[round(float(s), 3) for s in strength],
            turnedDeg=dict(yaw=p['yawDeg'], pitch=p['pitchDeg'], roll=p['rollDeg'],
                           note='from the scan: the face stood up (pitch about x keeps level lines level), beds levelled (roll about z)'),
            lods=dict(near=meta['near'], mid=meta['mid']),
            credit=json.load(open(os.path.join(kit, ver, 'credit.json'))),
        )
        print(sid, out[sid]['rockRectM'], out[sid]['bedLinesM'])
    doc = dict(frame='metres, y up, front +z, origin the middle of the foot; USD (east, up, -north) once placed',
               lods='variant set lod on /piece: near (whole scan, 8K maps, close-up layer with true displacement: scan relief under 12 cm + 5 mm detail) and mid (~40,000 faces, 4K maps, no displacement)',
               detail='walls/kit/detail/v001: Poly Haven cliff_side 16K (CC0) halved to 8K, 1.83 m a tile, triplanar in the piece frame',
               pieces=out)
    tmp = os.path.join(MASTER, 'walls', 'kit', 'near.json.new')
    json.dump(doc, open(tmp, 'w'), indent=1)
    os.replace(tmp, os.path.join(MASTER, 'walls', 'kit', 'near.json'))


if __name__ == '__main__':
    main()
