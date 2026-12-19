"""Erode a layout in Houdini, on the GPU: running water, rockfall and debris.

    hython erode.py DIR [--rounds 8] [--ledges 0.9]

DIR holds layout.npy and layout.npz (layout.py); this writes eroded.npz beside
them: height, debris, sediment, flow, how much was cut and how much laid down.

Heightfield Erode 3.0 runs a round at a time. Between rounds each point reads
the column again at the height it now stands at, so a gully that cuts through
a soft bed slows on the hard one below it and the caprock keeps its brink.
That bed sets three things through masks: how fast it wears, how steep it can
stand, and how steep a bank may be. (The masks go in on the node's second
input: hf.py.)

Afterwards the ledges the 3 m erosion rounds away are cut back in from the
same column, then Houdini's thermal erosion and a granular slump bring down
what no rock would hold and heap it at the foot.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hf

PARMS = dict(cutangle=86.0, reposeangle=33.0, bankangle=60.0, weathering=0.12, removal=0.02, erosionscale=6.0)


class Ground:
    def __init__(self, d):
        self.h = np.load(os.path.join(d, 'layout.npy')).astype(np.float32)
        z = np.load(os.path.join(d, 'layout.npz'))
        self.k = {k: z[k] for k in z.files}
        self.cell = float(self.k['cell'])
        t = np.load(os.path.join(d, 'column.npz'))
        self.e, self.W, self.hard = t['e'], t['W'], t['hard']

    def bed(self, h):
        return np.interp(h + self.k['tilt'], self.e, self.hard).astype(np.float32)

    def masks(self, h):
        """What the surface is made of at height h: wear, and the share of 86 degrees it can stand at."""
        k = self.k
        hard, rock = self.bed(h), k['block'] & (h > k['B'] + 2)
        soft = np.clip((0.97 - hard) / 0.82, 0, 1) ** 2 * 0.995 + 0.005
        wear = np.where(rock, np.clip(soft * k['vary'], 0.003, 1), 0.05 + 0.06 * k['fan'])
        wear = wear * (1 - 0.9 * k['erg']) * np.clip((k['q'] - 0.95) / 0.12, 0, 1)      # the sand and the salt keep their own forms
        wear = wear * (1 - k['bad']) + 0.55 * k['bad']
        stand = np.where(rock, np.where(hard > 0.5, 1.0, 40 / 86), 34 / 86)
        stand = stand * (1 - k['bad']) + (46 / 86) * k['bad']
        return wear.astype(np.float32), stand.astype(np.float32), rock


def ledges(g, h, share):
    """Cut the column's own steps back into the slopes: a hard bed steepens, the bench above it eases. Nothing moves by more than a bed."""
    e = g.e
    rate = np.where(g.hard > 0.5, 2.6, 0.72)
    S = np.cumsum(rate) * (e[1] - e[0])
    # the step is taken out again over 60 m of beds, so the column neither grows nor shrinks
    w = int(60 / (e[1] - e[0]))
    pad = np.pad(S - (e - e[0]), w, mode='edge')
    slow = np.convolve(pad, np.ones(2 * w + 1) / (2 * w + 1), 'valid')
    step = (S - (e - e[0])) - slow
    z = h + g.k['tilt']
    gz, gx = np.gradient(h, g.cell)
    slope = np.hypot(gx, gz)
    on = g.k['block'] * np.clip((slope - 0.25) / 0.3, 0, 1) * np.clip((h - g.k['B'] - 4) / 12, 0, 1)
    # the slope map runs the other way: z is where the point was, so its new height is z less the step there
    return (h - share * on * np.interp(z, e, step)).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--rounds', type=int, default=8)
    ap.add_argument('--ledges', type=float, default=0.9)
    a = ap.parse_args()
    t0 = time.time()
    g = Ground(a.dir)
    h, one = g.h.copy(), np.ones_like(g.h)
    debris, sediment, flow = (np.zeros_like(h) for _ in range(3))
    for k in range(a.rounds):
        wear, stand, _ = g.masks(h)
        f = hf.field(dict(height=h, mask=one, debris=debris, sediment=sediment, wear=wear, stand=stand), g.cell)
        r = hf.cook(hf.then(f, 'heightfield_erode::3.0', iterations=1, seed=0.11 + k, erodability_by='wear', cutangle_by='stand', bankangle_by='stand', **PARMS), f'erode, round {k + 1} of {a.rounds}')
        new = r['height']
        bad = ~np.isfinite(new) | (np.abs(new - h) > 90)
        if bad.mean() > 1e-3:
            raise SystemExit(f'the erosion diverged on {bad.mean():.2%} of the ground')
        h = np.where(bad, h, new)
        debris, sediment, flow = r['debris'], r['sediment'], r['flow']
        hf.clear()
    if a.ledges:
        h = ledges(g, h, a.ledges)
    # rockfall, and the fallen rock settling at the angle it holds
    wear, stand, rock = g.masks(h)
    fall = np.where(rock, np.clip(1.15 - g.bed(h), 0.15, 1), 0.0).astype(np.float32)
    f = hf.field(dict(height=h, mask=one, debris=np.zeros_like(h), wear=fall, stand=stand), g.cell)
    r = hf.cook(hf.then(f, 'heightfield_erode_thermal', iterations=24, erodability_by='wear', cutangle=86.0, cutangle_by='stand', reposeangle=33.0), 'rockfall')
    talus = r['debris']
    h = r['height']
    hf.clear()
    rock[0, 0] = True
    print(f"   rock lowered {np.mean((g.h - h)[rock]):.1f} m on average, {np.max(g.h - h):.0f} m at most; talus {talus.mean():.3f} m, {talus.max():.1f} m at most")
    np.savez(os.path.join(a.dir, 'eroded.npz'), height=h, debris=debris, sediment=sediment, flow=flow, talus=talus)
    np.save(os.path.join(a.dir, 'eroded.npy'), h)
    json.dump(dict(node='heightfield_erode::3.0', rounds=a.rounds, parms=PARMS, ledges=a.ledges, then='heightfield_erode_thermal', houdini=hf.hou.applicationVersionString(), seconds=round(time.time() - t0)),
              open(os.path.join(a.dir, 'erosion.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
