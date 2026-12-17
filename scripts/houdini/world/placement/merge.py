"""Join finished placements (each finish.py's out folder) into one: the
tile's whole placement, for usd.py and the site.

    python merge.py OUT_DIR PART_OUT [PART_OUT ...]

The distance rule holds for every part: within the recipe's `scatter.nearM`
of a stage camera stones of `nearDmin` and over are kept, beyond it only
`farDmin` and over (a smaller one is under a pixel there).

Every part must use the same models in the same order (the same protos
folder); a part laid over another (two boxes that overlap) keeps both, so
give parts boxes that do not. Writes OUT_DIR/placed.npz, instances.bin and
instances.json with each part's count beside the whole.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scatter import RECIPE, cameras  # noqa: E402


def main():
    out, parts = sys.argv[1], sys.argv[2:]
    P = json.load(open(RECIPE))['scatter']
    cp = np.array(list(cameras().values()))
    S, B, models, counts, dropped = [], [], None, {}, {}
    for p in parts:
        d = np.load(os.path.join(p, 'placed.npz'))
        m = [str(v) for v in d['models']]
        if models is None:
            models = m
        elif m != models:
            raise SystemExit(f'{p}: its models {m} are not {models}')
        x, z = d['P'][:, 0], -d['P'][:, 2]
        near = np.zeros(x.size, bool)
        for cx, cz in cp:
            near |= np.hypot(x - cx, z - cz) <= P['nearM']
        keep = d['D'] >= np.where(near, P['nearDmin'], P['farDmin'])
        S.append({k: d[k][keep] for k in d.files if k != 'models'})
        B.append(np.fromfile(os.path.join(p, 'instances.bin'), '<f4').reshape(-1, 11)[keep])
        name = os.path.basename(os.path.dirname(os.path.normpath(p))) or p
        counts[name] = int(keep.sum())
        dropped[name] = int((~keep).sum())
    keys = set(S[0])
    for s in S[1:]:
        keys &= set(s)
    M = {k: np.concatenate([s[k] for s in S]) for k in sorted(keys)}
    os.makedirs(out, exist_ok=True)
    np.savez(os.path.join(out, 'placed.npz'), **M, models=np.array(models))
    np.concatenate(B).astype('<f4').tofile(os.path.join(out, 'instances.bin'))
    D = M['D']
    info = dict(models=models, count=int(D.size), parts=counts, droppedByDistance=dropped,
                record='eleven little-endian float32: model, x, y, lift, front xyz, up xyz, scale (src/tatooine/land/instances.js); x east, y north, z up, region coordinates',
                bySize={f'{lo}-{hi} m': int(((D >= lo) & (D < hi)).sum()) for lo, hi in
                        ((0.005, 0.015), (0.015, 0.05), (0.05, 0.2), (0.2, 0.5), (0.5, 1), (1, 2), (2, 8))})
    json.dump(info, open(os.path.join(out, 'instances.json'), 'w'), indent=1)
    print(json.dumps({k: v for k, v in info.items() if k != 'record'}))


if __name__ == '__main__':
    main()
