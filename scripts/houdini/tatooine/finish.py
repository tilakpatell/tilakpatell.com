"""From eroded ground to what the game and the renders read: the sites set in,
the masks, the wind, meta.json (the layout of README.md, "Outputs").

    python finish.py DIR --out OUT --id tatooine-region-v2

Plain Python. DIR holds layout.npz and eroded.npz. A window of the land
(layout.py --window) comes out as a hero tile, with its place in the region.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from scipy.ndimage import gaussian_filter, uniform_filter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from layout import HALF, PAD, PIT, CHOTT, SIZE, _flood, _receivers, fbm, log
from terrain_lib import bilinear_at, slope_deg, smoothstep, to8, write_exr, write_png

WIND_TO = 20.0                   # the prevailing wind blows toward this bearing from east, degrees


def coarse(a, k):
    """Every k-th sample, averaged round each."""
    return uniform_filter(a, k)[::k, ::k] if k > 1 else a


def drainage(h, cell, seed):
    """Log drained area, 0..1, with the water spread over a few ways down so it does not run in eight directions."""
    k = max(1, (h.shape[0] - 1) // 4096)
    s = coarse(h, k)
    f, order = _flood(s.astype(np.float64), np.zeros(s.shape, bool), 1e-4)
    total = np.zeros(s.size)
    rng = np.random.default_rng(seed)
    for _ in range(4):
        rec, _ = _receivers(f, rng.uniform(0.55, 1.45, s.shape + (9,)).astype(np.float32), cell * k)
        total += _gather(rec, order)
    a = np.log(total / 4).reshape(s.shape).astype(np.float32) / math.log(s.size)
    n = h.shape[0]
    t = np.arange(n) / k
    return np.clip(bilinear_at(a, *np.meshgrid(t, t, indexing='ij')), 0, 1) if k > 1 else np.clip(a, 0, 1)


@L.njit(cache=True)
def _gather(rec, order):
    area = np.ones(rec.size)
    for q in range(order.size - 1, -1, -1):
        p = order[q]
        if rec[p] != p:
            area[rec[p]] += area[p]
    return area


def wind_field(h, cell):
    """The prevailing wind as the land steers it: along the foot of the big forms, slow in their lee. x east, z north, speed 0..1."""
    k = max(1, (h.shape[0] - 1) // 512)
    big = gaussian_filter(coarse(h, k), 200 / (cell * k))
    c = cell * k
    gz, gx = np.gradient(big, c)
    a = math.radians(WIND_TO)
    wx, wz = math.cos(a), math.sin(a)
    g = np.hypot(gx, gz) + 1e-9
    nx, nz = gx / g, gz / g
    along, steer = wx * nx + wz * nz, smoothstep(0.01, 0.12, g)
    vx, vz = wx - steer * along * nx, wz - steer * along * nz
    rows, cols = np.mgrid[0:big.shape[0], 0:big.shape[1]].astype(np.float32)
    lee = np.zeros_like(big)
    for m in range(1, 25):
        run = m * 48.0
        lee = np.maximum(lee, (bilinear_at(big, rows - wz * run / c, cols - wx * run / c) - big) / run)
    speed = (1 - 0.75 * smoothstep(0.02, 0.15, lee)) * (0.85 + 0.15 * smoothstep(0, 300, big - big.min()))
    m = np.hypot(vx, vz) + 1e-9
    t = np.arange(h.shape[0]) / k
    R, C = np.meshgrid(t, t, indexing='ij')
    return [bilinear_at(v.astype(np.float32), R, C) for v in (vx / m, vz / m, np.clip(speed, 0, 1), lee)]


def sites(h, X, Z, k):
    """The pan laid flat, Mos Eisley's pad levelled, the homestead's pit dug. Returns the height and the levels."""
    pan = 1 - smoothstep(0.965, 1.015, k['q'])
    low = float(np.percentile(h[k['q'] < 0.93], 3)) if (k['q'] < 0.93).any() else 0.0
    h = h * (1 - pan) + (low + 0.06 * fbm(X, Z, 260, 2, L.SEED + 31) + 0.02 * fbm(X, Z, 22, 2, L.SEED + 33)) * pan
    levels = {}
    r = np.hypot(X - PAD['cx'], Z - PAD['cz'])
    if (r < PAD['r']).any():
        levels['pad'] = float(np.median(h[r < PAD['r']]))
        w = 1 - smoothstep(PAD['r'], PAD['r'] + PAD['blend'], r)
        h = h * (1 - w) + (levels['pad'] + 0.15 * fbm(X, Z, 60, 2, L.SEED + 32)) * w
    r = np.hypot(X - PIT['cx'], Z - PIT['cz'])
    if (r < PIT['r'] * 3).any():
        levels['pit'] = float(np.median(h[r < PIT['r'] * 3]))
        rim = 0.8 * np.exp(-((r - PIT['r'] * 1.5) / (PIT['r'] * 0.5)) ** 2)
        hole = PIT['depth'] * (1 - smoothstep(PIT['r'] * 0.75, PIT['r'] * 1.05, r))
        w = 1 - smoothstep(PIT['r'] * 2.5, PIT['r'] * 4, r)
        h = h * (1 - w) + (levels['pit'] + rim - hole) * w
    return h.astype(np.float32), pan, levels


def needles(h, tall=15.0):
    """Samples that stand more than `tall` metres over all four neighbours: no rock does."""
    c = h[1:-1, 1:-1]
    return int((c - np.maximum.reduce([h[:-2, 1:-1], h[2:, 1:-1], h[1:-1, :-2], h[1:-1, 2:]]) > tall).sum())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--out', required=True)
    ap.add_argument('--id', required=True)
    ap.add_argument('--tile', help="also write the shared set (share.py) for this tile name into OUT/share")
    ap.add_argument('--wind-ms', type=float, default=6.0, help="near-ground wind at full speed, m/s (the recipe's windMs)")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    z = np.load(os.path.join(a.dir, 'layout.npz'))
    k = {q: z[q] for q in z.files}
    r = np.load(os.path.join(a.dir, 'eroded.npz'))
    t = np.load(os.path.join(a.dir, 'column.npz'))
    cell, x0, z0 = float(k['cell']), float(k['x0']), float(k['z0'])
    h, talus_m = r['height'], r['talus'] + np.maximum(r['debris'], 0)
    n = h.shape[0]
    region = abs((n - 1) * cell - SIZE) < 1
    X, Z = np.meshgrid((x0 + np.arange(n) * cell).astype(np.float32), (z0 + np.arange(n) * cell).astype(np.float32))
    h, pan, levels = sites(h, X, Z, k)
    lo = float(h.min())
    H = h - lo
    sl = slope_deg(H, cell)
    bed = h + k['tilt']
    hard = np.interp(bed, t['e'], t['hard']).astype(np.float32)
    rock = k['block'] * smoothstep(1, 6, h - k['B'])
    log(f'{n}², relief {H.max():.0f} m, {needles(H)} needles')

    flow = drainage(H, cell, L.SEED)
    vx, vz, speed, lee = wind_field(H, cell)
    log('drainage and wind')

    # scree lies where Houdini dropped it, and on every slope under a cliff that rests at its angle
    under = gaussian_filter(smoothstep(52, 66, sl).astype(np.float32), 18 / cell)
    talus = np.maximum(smoothstep(0.05, 1.0, talus_m) * (1 - smoothstep(40, 50, sl)),
                       smoothstep(0.02, 0.2, under) * smoothstep(18, 28, sl) * (1 - smoothstep(36, 45, sl))) * rock
    bare = np.maximum(smoothstep(38, 50, sl), smoothstep(0.5, 0.75, hard) * smoothstep(0.0, 0.3, rock) * (1 - 0.35 * k['flat']))
    bedrock = np.clip(np.maximum(bare * rock, smoothstep(34, 48, sl)) * (1 - 0.9 * talus), 0, 1)
    bedrock = np.maximum(bedrock, k['bad'] * smoothstep(14, 26, sl))
    salt = pan * (0.75 + 0.25 * smoothstep(0, 0.8, 1 - k['q'])) * smoothstep(-0.55, 0.1, fbm(X, Z, 700, 4, L.SEED + 34) + 1.2 * (1 - k['q']))
    margin = np.exp(-((k['q'] - 1.02) / 0.05) ** 2)
    wet = np.clip(np.maximum(margin * (0.7 + 0.3 * fbm(X, Z, 300, 3, L.SEED + 35)), 0.35 * k['wash'] * k['thread']), 0, 1)
    floor = k['floor'] * smoothstep(0, 1, 1 - smoothstep(6, 14, sl))
    deposit = np.clip(np.maximum.reduce([k['wash'], 0.75 * floor, 0.6 * smoothstep(0.1, 1.2, k['fan']), smoothstep(0.02, 0.4, np.maximum(r['sediment'], 0)) * (1 - rock)]), 0, 1)
    # sand: the sea's depth from nothing at its edge; thin sheets on the reg; drifts banked in the lee of rock
    sea = k['erg'] * (22 + 18 * fbm(X, Z, 2600, 3, L.SEED + 40)) * smoothstep(0.02, 0.6, k['erg'])
    sheet = np.clip(2.2 * fbm(X, Z, 900, 3, L.SEED + 41) - 0.1, 0, 2) * (1 - k['erg'])
    drift = 2.2 * smoothstep(0.03, 0.12, lee) * smoothstep(0.1, 0.6, fbm(X, Z, 240, 3, L.SEED + 42) + 0.35) * (1 - smoothstep(16, 28, sl))
    away = smoothstep(PAD['r'], PAD['r'] + 300, np.hypot(X - PAD['cx'], Z - PAD['cz'])) * smoothstep(60, 160, np.hypot(X - PIT['cx'], Z - PIT['cz']))
    sand = (sea + np.maximum(sheet * (1 - rock), drift) * (1 - smoothstep(10, 20, sl) * 0.8)) * (1 - pan) * (1 - bedrock) * (1 - 0.8 * k['wash']) * away
    strata = np.where((rock > 0.3) | (k['bad'] > 0.5), np.clip(np.searchsorted(np.cumsum([b[0] for b in L.COLUMN]) + L.BASE, bed), 0, len(L.COLUMN) - 1) + 1, 0).astype(np.uint8)

    cls = np.ones(H.shape, np.uint8)
    cls[deposit > 0.35] = 8
    cls[k['erg'] > 0.5] = 2
    cls[k['bad'] > 0.5] = 7
    cls[(bedrock > 0.5) & (k['bad'] <= 0.5)] = 3
    cls[talus > 0.45] = 4
    cls[wet > 0.6] = 6
    cls[pan > 0.5] = 5
    cls[np.hypot(X - PAD['cx'], Z - PAD['cz']) < PAD['r']] = 9
    cls[np.hypot(X - PIT['cx'], Z - PIT['cz']) < PIT['r'] * 1.1] = 10

    up = lambda q: np.ascontiguousarray(q[::-1])
    out = lambda f: os.path.join(a.out, f)
    write_exr(out('height.exr'), up(H))
    for name, v in dict(flow=flow, talus=talus, bedrock=bedrock, salt=salt, wetness=wet, deposit=deposit).items():
        write_png(out(f'{name}.png'), up(to8(v, 0, 1)))
    write_png(out('sand.png'), up(np.clip(sand / 0.25 + 0.5, 0, 255).astype(np.uint8)))
    write_png(out('strata.png'), up(strata))
    write_png(out('class.png'), up(cls))
    write_png(out('wind.png'), up(np.stack([to8(vx, -1, 1), to8(vz, -1, 1), to8(speed, 0, 1)], -1)))
    tops = np.cumsum([b[0] for b in L.COLUMN]) + L.BASE
    meta = {
        'id': a.id, 'kind': 'region' if region else 'hero-tile', 'body': 'tatooine', 'footprintKm': (n - 1) * cell / 1000, 'samples': n, 'cornerAligned': True,
        'metresPerPixel': cell, 'origin': 'centre of the region is (0, 0); x east, z north', 'northUp': True, 'rows': 'row 0 is the north edge, column 0 the west edge',
        'reliefM': float(H.max()), 'datumM': lo, 'heightUnit': "metres above this tile's lowest point (add datumM for the land's datum)", 'seed': L.SEED,
        'licence': 'Houdini Education, non-commercial', 'script': 'scripts/houdini/tatooine/{layout,erode,finish}.py', 'erosion': json.load(open(os.path.join(a.dir, 'erosion.json'))),
        'height': 'height.exr', 'masks': {q: f'{q}.png' for q in ('flow', 'talus', 'bedrock', 'salt', 'wetness', 'deposit', 'sand', 'strata', 'class', 'wind')},
        'maskNotes': {
            'flow': 'log drained area, 0..1', 'talus': 'scree, 0..1', 'bedrock': 'bare rock, 0..1', 'salt': 'salt crust, 0..1', 'wetness': 'damp ground, 0..1',
            'deposit': 'alluvium: washes, canyon floors, fans, 0..1', 'sand': 'sand depth, 0.25 m a step', 'strata': 'bed index + 1 (0 = no rock); see beds',
            'class': '1 reg, 2 sand sea, 3 rock, 4 talus, 5 salt pan, 6 damp margin, 7 badlands, 8 wash and fan, 9 Mos Eisley pad, 10 homestead pit',
            'wind': 'R, G = direction x (east), z (north) as (v + 1) / 2; B = speed 0..1'},
        'beds': [{'index': i + 1, 'name': b[3], 'bottomM': float(tops[i] - b[0] - lo), 'topM': float(tops[i] - lo), 'hardness': b[2], 'kind': 'hard' if b[2] > 0.5 else 'soft', 'standsAtDeg': b[1]} for i, b in enumerate(L.COLUMN)],
        'bedsNote': 'bed heights are before the dip; strata.png includes it',
        'sites': {'mosEisleyPad': {'x': PAD['cx'], 'z': PAD['cz'], 'radiusM': PAD['r'], 'levelM': levels.get('pad', lo) - lo},
                  'homesteadPit': {'x': PIT['cx'], 'z': PIT['cz'], 'radiusM': PIT['r'], 'depthM': PIT['depth']}, 'chott': CHOTT},
        'windToBearingDegFromEast': WIND_TO,
    }
    if not region:
        meta['window'] = {'x0': x0, 'z0': z0, 'size': (n - 1) * cell, 'centre': [x0 + (n - 1) * cell / 2, z0 + (n - 1) * cell / 2]}
    json.dump(meta, open(out('meta.json'), 'w'), indent=1)
    if a.tile:
        import share as S
        fields = dict(sl=sl, hard=hard, rock=rock, bedrock=bedrock, talus=talus, deposit=deposit, salt=salt, flow=flow, sandM=sand,
                      wash=k['wash'], thread=k['thread'], strata=strata, vx=vx, vz=vz, speed=speed)
        if 'crack' in k:
            fields['crack'] = k['crack']
        wpath = os.path.join(a.dir, 'walls.npz')
        if os.path.exists(wpath):              # walls.py made this land: its own masks are better than guesses from the slope
            w = np.load(wpath)
            if 'hardTop' in w.files:
                fields['hardTop'] = w['hardTop']
            fields.update({q: w[q] for q in w.files if q.startswith('allu_')})
            fields.update(talusW=w['talus'], blockW=w['block'], ledgeW=w['ledge'], freshW=w['fresh'], channel=w['channel'], bar=w['bar'], terrace=w['terrace'])
        S.share(os.path.join(a.out, 'share'), a.tile, h, fields, cell, x0, z0,
                {'id': a.id, 'beds': meta['beds'], 'seed': L.SEED, 'licence': meta['licence'], 'script': 'scripts/houdini/tatooine/{layout,detail,erode,finish,share}.py',
                 'erosion': meta['erosion']}, a.wind_ms)
        log('shared set written to', os.path.join(a.out, 'share'))
    share = {q: round(float((cls == i).mean()) * 100, 1) for i, q in enumerate(('reg', 'sand', 'rock', 'talus', 'salt', 'damp', 'badlands', 'wash', 'pad', 'pit'), 1)}
    log(f'{a.id} written; share of the ground, %: {share}')


if __name__ == '__main__':
    main()
