"""Carry the stones placed on one land onto the next, until placement sets them again.

    hython carry.py --from mouth --to mouth-v2          # -> stage/v2/placed_carried.usdc

Placement's stones (placement/<from>.usd) sit on the ground they were set on: surfaces'
close patch where it reaches (surfaces/ground/<shot>/height.npy), the land beyond it. On a
new land that ground has moved. Each stone is moved up or down by how far the ground under
it moved, so it rests as it did. Where the ground also changed its shape under the stone
(the change differs by more than MAX_TILT across a metre), or moved more than MAX_MOVE, or
the new ground is not known, the stone is hidden: there it would lie wrong, and placement's
own setting on the new land is needed. It is a stand-in, called one in the stage's
layers.json, and leaves the moment placement/<to>.usd is there.

The layer sublayers placement's file and writes only `positions` and `invisibleIds` over it.
Tested by test_carry.py (the sampling and the rule).
"""
import argparse
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

MAX_TILT = 0.05     # m of change in the land's move across 1 m: about 3 degrees of new slope
MAX_MOVE = 40.0     # m: a floor lifted by more than this is not the same floor
RESTS = (-0.6, 0.25)  # m from the old ground a stone's origin may lie and still have rested on it (sunk, or proud)
PROBE = 1.0         # m each side of the stone where the land's move is read again (one land sample)


class Ground:
    """The ground things stand on (NEWS 11:17): a close patch where it reaches, the land beyond."""

    def __init__(self, master, place, patch_dir):
        hj = json.load(open(os.path.join(master, 'land', place, 'heights.json')))
        self.tiles = []
        for t in hj['tiles']:
            f = t['file'] if os.path.isabs(t['file']) else os.path.join(master, 'land', place, t['file'])
            self.tiles.append((t['x0'], t['z0'], t['size'], np.load(f, mmap_mode='r')))
        self.patches = []
        root = os.path.join(master, *patch_dir.split('/'))
        for shot in sorted(os.listdir(root)) if os.path.isdir(root) else []:
            d = os.path.join(root, shot)
            cur = os.path.join(d, 'current.json')
            if os.path.exists(cur):          # the published version, never a stale copy beside the pointer
                try:
                    c = json.load(open(cur))
                    v = c.get('version') or c.get('current')
                    if v and os.path.isdir(os.path.join(d, v)):
                        d = os.path.join(d, v)
                except (OSError, ValueError):
                    pass
            gj = os.path.join(d, 'ground.json')
            hp = os.path.join(d, 'height.npy')
            if not (os.path.exists(gj) and os.path.exists(hp)):
                continue
            g = json.load(open(gj))
            if g.get('tile') != place:
                continue            # made on another land: not this land's ground
            self.patches.append((g['eastM'], g['northM'], g['sizeM'], np.load(hp, mmap_mode='r')))

    @staticmethod
    def bilinear(a, x0, z0, size, east, north):
        """Heights of a corner-aligned grid, rows north first; nan outside."""
        k = a.shape[0] - 1
        u = (east - x0) / size * k
        v = (z0 + size - north) / size * k
        ok = (u >= 0) & (u <= k) & (v >= 0) & (v <= k)
        out = np.full(east.shape, np.nan)
        if not ok.any():
            return out
        uu, vv = u[ok], v[ok]
        i0 = np.clip(np.floor(vv).astype(np.int64), 0, k - 1)
        j0 = np.clip(np.floor(uu).astype(np.int64), 0, k - 1)
        fv, fu = vv - i0, uu - j0
        h00, h01 = a[i0, j0], a[i0, j0 + 1]
        h10, h11 = a[i0 + 1, j0], a[i0 + 1, j0 + 1]
        out[ok] = (h00 * (1 - fu) + h01 * fu) * (1 - fv) + (h10 * (1 - fu) + h11 * fu) * fv
        return out

    def __call__(self, east, north, land_only=False):
        east, north = np.asarray(east, float), np.asarray(north, float)
        h = np.full(east.shape, np.nan)
        for x0, z0, size, a in self.tiles:
            v = self.bilinear(a, x0, z0, size, east, north)
            h = np.where(np.isnan(h), v, h)
        if land_only:
            return h
        for x0, z0, size, a in self.patches:
            v = self.bilinear(a, x0, z0, size, east, north)
            h = np.where(np.isnan(v), h, v)
        return h


def carry(east, north, old, new, y=None):
    """(the move in metres, kept) for stones at (east, north), grounds old and new. With the
    stones' heights y, a stone that did not rest on the old ground either (more than RESTS
    above it or below it: set on another land) is hidden too."""
    # the stone follows the drawn ground (the patch where it reaches); whether the shape changed is read
    # on the land alone, since two patches' millimetre relief differs grain by grain and says nothing of it
    move = new(east, north) - old(east, north)
    land = lambda e, n: new(e, n, land_only=True) - old(e, n, land_only=True)
    centre = land(east, north)
    tilt = np.where(np.isfinite(centre), 0.0, np.nan)
    for de, dn in ((PROBE, 0), (-PROBE, 0), (0, PROBE), (0, -PROBE)):
        tilt = np.maximum(tilt, np.abs(land(east + de, north + dn) - centre) / PROBE)
    kept = np.isfinite(move) & np.isfinite(tilt) & (tilt <= MAX_TILT) & (np.abs(move) <= MAX_MOVE)
    if y is not None:
        rest = np.asarray(y, float) - old(east, north)
        kept &= np.isfinite(rest) & (rest >= RESTS[0]) & (rest <= RESTS[1])
    return np.where(np.isfinite(move), move, 0.0), kept


def main(argv=None):
    from pxr import Sdf, Usd, UsdGeom, Vt
    import assemble
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--from', dest='src', default='mouth')
    ap.add_argument('--to', dest='dst', default='mouth-v2')
    ap.add_argument('--version', type=int, default=None)
    a = ap.parse_args(argv)
    m = a.master
    src_usd = os.path.join(m, 'placement', f'{a.src}.usd')
    old = Ground(m, a.src, assemble.patch_dir(a.src))
    new = Ground(m, a.dst, assemble.patch_dir(a.dst))
    sdir = os.path.join(m, *assemble.stage_dir(a.dst, a.version).split('/'))
    os.makedirs(sdir, exist_ok=True)
    out = os.path.join(sdir, 'placed_carried.usdc')
    st = Usd.Stage.Open(src_usd)
    lay = Sdf.Layer.CreateAnonymous('carried.usdc')
    lay.subLayerPaths.append(os.path.relpath(src_usd, sdir).replace('\\', '/'))
    lay.defaultPrim = 'World'
    report = {}
    for p in st.Traverse():
        if not p.IsA(UsdGeom.PointInstancer):
            continue
        pi = UsdGeom.PointInstancer(p)
        pos = np.asarray(pi.GetPositionsAttr().Get(), dtype=np.float64)
        if pos.size == 0:
            continue
        move, kept = carry(pos[:, 0], -pos[:, 2], old, new, pos[:, 1])
        pos[:, 1] += move
        for anc in p.GetPath().GetPrefixes():
            spec = Sdf.CreatePrimInLayer(lay, anc)
            spec.specifier = Sdf.SpecifierOver
        spec = lay.GetPrimAtPath(p.GetPath())
        Sdf.AttributeSpec(spec, 'positions', Sdf.ValueTypeNames.Point3fArray).default = Vt.Vec3fArray.FromNumpy(pos.astype(np.float32))
        ids = pi.GetIdsAttr().Get()
        hidden = np.flatnonzero(~kept)
        hidden_ids = np.asarray(ids, dtype=np.int64)[hidden] if ids else hidden
        Sdf.AttributeSpec(spec, 'invisibleIds', Sdf.ValueTypeNames.Int64Array).default = Vt.Int64Array.FromNumpy(hidden_ids.astype(np.int64))
        report[p.GetName()] = dict(stones=int(len(pos)), kept=int(kept.sum()),
                                   moveM=[round(float(np.percentile(move[kept], q)), 3) for q in (1, 50, 99)] if kept.any() else None)
        print(p.GetName(), report[p.GetName()], flush=True)
    lay.customLayerData = {'tat': {'what': f'placement/{a.src}.usd carried onto land {a.dst} by carry.py: a stand-in until placement/{a.dst}.usd',
                                   'source': os.path.relpath(src_usd, m).replace('\\', '/'),
                                   'sourceModified': os.path.getmtime(src_usd), 'maxTiltMPerM': MAX_TILT, 'report': json.dumps(report)}}
    lay.Export(out + '.new.usdc')
    os.replace(out + '.new.usdc', out)
    with open(os.path.join(sdir, 'placed_carried.json'), 'w') as f:
        json.dump(dict(source=f'placement/{a.src}.usd', to=a.dst, maxTiltMPerM=MAX_TILT, maxMoveM=MAX_MOVE, report=report), f, indent=1)
    print(out)


if __name__ == '__main__':
    main()
