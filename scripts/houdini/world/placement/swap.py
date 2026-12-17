"""Swap scanned models in for the stand-in blocks near the cameras, at their
true size.

    python swap.py MERGED_DIR PROTOS_DIR OUT_DIR --model MODELS/<name> [--model ...]
                   [--min 0.8] [--max-over-b 1.5] [--near 40]

A scan is never scaled: a scanned boulder takes the place of a placed block
whose b axis is between `--min` and `--max-over-b` times its own, within
`--near` metres (horizontally) of a stage camera, at scale 1. Blocks
outside that range keep their model until a scan of their size exists. With
several scans, each block takes the one nearest its size.

Each swapped block keeps where it settled: its base stays, its sink keeps
the same share of the new stone's height, and it is turned about its own up
axis by a random angle, so that one scan does not repeat. Each scan enters
twice, as its models-lane `meta.json` asks: the full model within its
`use_within_m` of a camera, the light one beyond.

Writes OUT_DIR/protos/protos.json (the old models, then the scans) and
OUT_DIR/placed.npz, instances.bin and instances.json, for usd.py.
"""
import argparse
import json
import os
import shutil
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
from scatter import cameras  # noqa: E402


def scan_protos(model_dir):
    """The scan's two entries (full, light) in protos.json's form."""
    meta = json.load(open(os.path.join(model_dir, 'meta.json')))
    ax = meta['axes']
    out = []
    for kind in ('full', 'light'):
        f = os.path.join(model_dir, meta[kind]['file']).replace('\\', '/')
        out.append(dict(name=f"{meta['name']}{'' if kind == 'full' else '_light'}", file=f, upAxis='Y',
                        a=ax['a'], b=ax['b'], c=ax['c'], box=meta['bounds'], origin=[0.0, 0.0, 0.0],
                        family=meta.get('family', meta.get('bed')), bed=meta.get('bed'), ownProxy=True,
                        scan=True, lod=kind, useWithinM=meta['full'].get('use_within_m', 10)))
    return out


def yaw(R, ang):
    """Turn each 3x3 frame (columns x, y, z; y its up) about its own up axis."""
    c, s = np.cos(ang), np.sin(ang)
    Ry = np.zeros((ang.size, 3, 3))
    Ry[:, 0, 0] = c
    Ry[:, 0, 2] = s
    Ry[:, 1, 1] = 1
    Ry[:, 2, 0] = -s
    Ry[:, 2, 2] = c
    return R @ Ry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('merged')
    ap.add_argument('protos')
    ap.add_argument('out')
    ap.add_argument('--model', action='append', required=True)
    ap.add_argument('--min', type=float, default=0.8)
    ap.add_argument('--max-over-b', type=float, default=1.5)
    ap.add_argument('--near', type=float, default=40.0)
    ap.add_argument('--seed', type=int, default=2)
    ap.add_argument('--sink-extra', type=float, default=0.0,
                    help='metres more to sink every scan, e.g. while a scan still has a flap of scanned ground at its foot')
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    old = json.load(open(os.path.join(a.protos, 'protos.json')))
    protos = list(old['protos'])
    d = np.load(os.path.join(a.merged, 'placed.npz'))
    S = {k: d[k].copy() for k in d.files if k != 'models'}
    models = [str(v) for v in d['models']]
    B = np.fromfile(os.path.join(a.merged, 'instances.bin'), '<f4').reshape(-1, 11).copy()
    x, z = S['P'][:, 0], -S['P'][:, 2]
    cams = np.array(list(cameras().values()))
    dist = np.min(np.hypot(x[:, None] - cams[None, :, 0], z[:, None] - cams[None, :, 1]), axis=1)
    # every scan's two entries, and which block takes which scan
    scans = []
    for m in a.model:
        full, light = scan_protos(m)
        scans.append((len(protos), len(protos) + 1, full))
        protos += [full, light]
        models += [full['name'], light['name']]
    bs = np.array([s[2]['b'] for s in scans])
    cand = (S['D'] >= a.min) & (dist <= a.near) & (S['D'] <= a.max_over_b * bs.max())
    pick = np.nonzero(cand)[0]
    best = np.argmin(np.abs(np.log(S['D'][pick][:, None] / bs[None, :])), axis=1)
    ok = S['D'][pick] <= a.max_over_b * bs[best]
    pick, best = pick[ok], best[ok]
    report = {}
    pc_c = np.array([p['c'] for p in old['protos']])
    for j, (i_full, i_light, meta) in enumerate(scans):
        sel = pick[best == j]
        if sel.size == 0:
            continue
        old_h = pc_c[S['proto'][sel]] * S['scale'][sel]
        share = np.clip(S['sink'][sel] / np.maximum(old_h, 1e-6), 0, 0.9)
        new_sink = share * meta['c'] + a.sink_extra
        dy = S['sink'][sel] - new_sink                 # the base stays; the stone rises or falls by the change in sink
        S['P'][sel, 1] += dy
        S['sink'][sel] = new_sink
        S['R'][sel] = yaw(S['R'][sel], rng.uniform(0, 2 * np.pi, sel.size))
        S['proto'][sel] = np.where(dist[sel] <= meta['useWithinM'], i_full, i_light)
        report[meta['name']] = dict(blocks=int(sel.size), full=int((dist[sel] <= meta['useWithinM']).sum()),
                                    sizesWereM=[round(float(v), 2) for v in np.percentile(S['D'][sel], [0, 50, 100])],
                                    nowM=meta['b'])
        S['D'][sel] = meta['b']
        S['scale'][sel] = 1.0
        lift = B[sel, 3] + dy
        B[sel] = frames.instance_records(S['proto'][sel], S['P'][sel], S['R'][sel], S['scale'][sel], lift)
    left = (S['D'] >= a.min) & (dist <= a.near) & ~np.isin(np.arange(S['D'].size), pick)
    os.makedirs(os.path.join(a.out, 'protos'), exist_ok=True)
    for f in os.listdir(a.protos):
        if f != 'protos.json':
            shutil.copy2(os.path.join(a.protos, f), os.path.join(a.out, 'protos', f))
    json.dump(dict(old, protos=protos), open(os.path.join(a.out, 'protos', 'protos.json'), 'w'), indent=1)
    np.savez(os.path.join(a.out, 'placed.npz'), **S, models=np.array(models))
    B.astype('<f4').tofile(os.path.join(a.out, 'instances.bin'))
    info = json.load(open(os.path.join(a.merged, 'instances.json')))
    info.update(models=models, swapped=report, notSwappedNearM=dict(
        blocks=int(left.sum()), why=f'no scan within {a.max_over_b} times their size',
        sizesM=[round(float(v), 2) for v in np.percentile(S['D'][left], [0, 50, 100])] if left.any() else []))
    json.dump(info, open(os.path.join(a.out, 'instances.json'), 'w'), indent=1)
    print(json.dumps(dict(swapped=report, notSwappedNearM=info['notSwappedNearM'])))


if __name__ == '__main__':
    main()
