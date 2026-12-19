"""Wall volumes for every wall of a tile, not only those near the cameras (land v3 v002).

    python wallboxes.py WORK SHARE --out DIR --taken X0,Z0,X1,Z1 [--taken ...] --recipe land.json [--near-voxel 0.4 --far-voxel 0.5]

The tile is cut into 120 m cells on the grid of the boxes already made (`--taken`, which keep theirs). A cell gets a
volume when its land has at least `--min-m2` square metres steeper than 50 degrees: a height field draws such ground
as vertical curtains, a volume draws it as rock with its beds, joints and ledges (walls3d.py, with form13's shapes).
A cell that a taken box covers in part is cut to what is left, when that is a strip across the whole cell.
Writes DIR/f<i>.npz and DIR/boxes.txt, the list for `hython wallmesh.py DIR/boxes.txt --list`.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('share')
    ap.add_argument('--out', required=True)
    ap.add_argument('--taken', action='append', default=[])
    ap.add_argument('--recipe')
    ap.add_argument('--cell-m', type=float, default=120.0)
    ap.add_argument('--origin', default='5220,1480', help='a corner of the grid of boxes')
    ap.add_argument('--min-m2', type=float, default=150.0)
    ap.add_argument('--near-voxel', type=float, default=0.4)
    ap.add_argument('--far-voxel', type=float, default=0.5)
    ap.add_argument('--near', default='5300,1600,600', help='x,z,r: within r metres of here the finer voxel')
    ap.add_argument('--prim', default='/World/Land/mouth_walls/f')
    ap.add_argument('--only', type=int, nargs=2, help='do boxes [a, b) only (a job under 45 minutes)')
    a = ap.parse_args()
    m = json.load(open(os.path.join(a.share, 'meta.json')))
    W = m['window']
    H = np.load(os.path.join(a.share, 'height.npy'))       # row 0 north, 1 m
    cell = m['cell']
    gy, gx = np.gradient(H, cell)
    steep = np.degrees(np.arctan(np.hypot(gx, gy))) > 50
    taken = [tuple(float(v) for v in t.split(',')) for t in a.taken]
    ox, oz = (float(v) for v in a.origin.split(','))
    C = a.cell_m
    i0, i1 = int(np.floor((W['x0'] - ox) / C)), int(np.ceil((W['x0'] + W['size'] - ox) / C))
    k0, k1 = int(np.floor((W['z0'] - oz) / C)), int(np.ceil((W['z0'] + W['size'] - oz) / C))
    nx_, nz_, nr = (float(v) for v in a.near.split(','))
    boxes = []
    for k in range(k0, k1):
        for i in range(i0, i1):
            x0, x1 = max(ox + i * C, W['x0']), min(ox + (i + 1) * C, W['x0'] + W['size'])
            z0, z1 = max(oz + k * C, W['z0']), min(oz + (k + 1) * C, W['z0'] + W['size'])
            parts = [(x0, z0, x1, z1)]
            for (tx0, tz0, tx1, tz1) in taken:
                nxt = []
                for (bx0, bz0, bx1, bz1) in parts:
                    if tx1 <= bx0 or tx0 >= bx1 or tz1 <= bz0 or tz0 >= bz1:
                        nxt.append((bx0, bz0, bx1, bz1))
                        continue
                    if tx0 <= bx0 and tx1 >= bx1:           # the taken box spans the cell east to west: keep the strips north and south
                        if tz0 > bz0:
                            nxt.append((bx0, bz0, bx1, tz0))
                        if tz1 < bz1:
                            nxt.append((bx0, tz1, bx1, bz1))
                    elif tz0 <= bz0 and tz1 >= bz1:
                        if tx0 > bx0:
                            nxt.append((bx0, bz0, tx0, bz1))
                        if tx1 < bx1:
                            nxt.append((tx1, bz0, bx1, bz1))
                parts = nxt
            for (bx0, bz0, bx1, bz1) in parts:
                if bx1 - bx0 < 8 or bz1 - bz0 < 8:
                    continue
                r0, r1 = int(W['z0'] + W['size'] - bz1), int(W['z0'] + W['size'] - bz0)
                c0, c1 = int(bx0 - W['x0']), int(bx1 - W['x0'])
                if steep[r0:r1, c0:c1].sum() * cell * cell >= a.min_m2:
                    d = np.hypot((bx0 + bx1) / 2 - nx_, (bz0 + bz1) / 2 - nz_)
                    boxes.append((bx0, bz0, bx1, bz1, a.near_voxel if d < nr else a.far_voxel))
    os.makedirs(a.out, exist_ok=True)
    print(f'{len(boxes)} boxes with walls', flush=True)
    json.dump([dict(i=i, box=b[:4], voxel=b[4]) for i, b in enumerate(boxes)], open(os.path.join(a.out, 'boxes.json'), 'w'), indent=0)
    import walls3d
    lo, hi = a.only if a.only else (0, len(boxes))
    lines = []
    for i in range(lo, min(hi, len(boxes))):
        bx0, bz0, bx1, bz1, v = boxes[i]
        out = os.path.join(a.out, f'f{i}.npz')
        lines.append(f'{out} {os.path.join(a.out, f"f{i}.usd")} {a.prim}{i}')
        if os.path.exists(os.path.join(a.out, f'f{i}.usd')):
            continue
        t0 = time.time()
        sys.argv = ['walls3d.py', a.work, '--box', f'{bx0:g},{bz0:g},{bx1:g},{bz1:g}', '--voxel', str(v), '--out', out] + (['--recipe', a.recipe] if a.recipe else [])
        walls3d.main()
        print(f'f{i} {bx1 - bx0:g} x {bz1 - bz0:g} m at {v} m in {time.time() - t0:.0f}s', flush=True)
    with open(os.path.join(a.out, f'boxes-{lo}.txt'), 'w') as f:
        f.write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
