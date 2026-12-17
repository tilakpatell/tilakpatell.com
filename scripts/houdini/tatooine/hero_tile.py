"""A hero tile: 2048 m of the region at 1 m a sample, re-eroded in Houdini
at that scale, with the rocks to scatter on it.

    hython hero_tile.py REGION_DIR --cx 3750 --cz 3300 --out OUT [--size 2048] [--iters 12]

From the 6 m bake (bicubic, the land lane's own read), it adds what only 1 m
can hold: thin bedding ledges in the rock, braided washes on the floors,
then Houdini's erosion at 1 m (gullies, talus at repose, gravel bars).
Writes height.exr and masks as the region does, plus scatter.npz: every
boulder, block and stone (position, size, yaw, tilt, which scan).
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_views import Region, bilinear
from terrain_lib import blur, d8_area, fbm, fill_pits, resize, slope_deg, smoothstep, to8, write_exr, write_png
import tatooine_region as T

log = T.log


def houdini_thermal(h, cell, parms):
    import hou
    n = h.shape[0]
    geo = hou.node('/obj').createNode('geo')
    hf = geo.createNode('heightfield')
    hf.parm('sizex').set(n * cell); hf.parm('sizey').set(n * cell); hf.parm('gridspacing').set(cell)
    hou.session.tatooine = {'height': np.ascontiguousarray(h.T, np.float32).tobytes()}
    py = geo.createNode('python')
    py.setInput(0, hf)
    py.parm('python').set("import hou\ng = hou.pwd().geometry()\nfor p in g.prims():\n    if p.attribValue('name') in hou.session.tatooine:\n        p.setAllVoxelsFromString(hou.session.tatooine[p.attribValue('name')])\n")
    th = geo.createNode('heightfield_erode_thermal')
    th.setInput(0, py)
    for k, v in parms.items():
        th.parm(k).set(v)
    t0 = time.time()
    g = th.geometry()
    log(f"Houdini thermal erosion at {n}² in {time.time() - t0:.1f}s")
    out = {p.attribValue('name'): np.frombuffer(p.allVoxelsAsString(), np.float32).reshape(n, n).T.copy() for p in g.prims()}
    return out, hou.applicationVersionString()


def fine_beds(seed, lo, hi):
    """Thin beds inside the big ones: 0.6 to 2.5 m, alternately harder."""
    rng = np.random.default_rng(seed)
    beds, z, hard = [], lo, False
    while z < hi:
        t = float(rng.uniform(0.6, 1.4) if hard else rng.uniform(0.9, 2.5))
        beds.append((z, z + t, 0.8 if hard else 0.2))
        z += t
        hard = not hard
    return beds


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('region')
    ap.add_argument('--cx', type=float, required=True)
    ap.add_argument('--cz', type=float, required=True)
    ap.add_argument('--size', type=float, default=2048)
    ap.add_argument('--out', required=True)
    ap.add_argument('--iters', type=int, default=12)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    R = Region(a.region)
    n = int(a.size) + 1
    x0, z0 = a.cx - a.size / 2, a.cz - a.size / 2
    ax = (x0 + np.arange(n)).astype(np.float32)
    az = (z0 + np.arange(n)).astype(np.float32)
    X, Z = np.meshgrid(ax, az)                                   # rows south first, 1 m
    t0 = time.time()
    h = R.height(X, Z)
    m = lambda k: np.clip(R.mask(k, X, Z) / 255.0, 0, 1)
    bedrock, talus, wet, salt = m('bedrock'), m('talus'), m('wetness'), m('salt')
    sand = R.mask('sand', X, Z) * 0.25
    sl = slope_deg(h, 1.0)

    rock = np.maximum(bedrock, smoothstep(30, 50, sl))
    log(f"1 m resample in {time.time() - t0:.0f}s")

    # braided washes on the floors: channels where the 1 m water gathers
    t0 = time.time()
    fw = 1025
    area, _ = d8_area(fill_pits(resize(h, fw) + 0.3 * resize(fbm(X, Z, 40, 3, 505), fw), 1e-4))
    A = resize(np.log(area).astype(np.float32), n)
    floor = (1 - rock) * (1 - smoothstep(4, 12, sl))
    chan = smoothstep(6.0, 9.0, A + 1.2 * fbm(X, Z, 35, 3, 506)) * floor
    h = h - blur(chan, 1.5) * (0.8 + 1.4 * smoothstep(8, 11, A))
    log(f"washes in {time.time() - t0:.0f}s")

    # Houdini at 1 m. Heightfield Erode 3.0 diverges at this cell size (its hydraulic step blows up), so the
    # tile takes Houdini's dedicated thermal node: cliffs shed debris that settles as talus at repose.
    # The hydraulic shape comes from the region's bake (6 m) and the 1 m washes above.
    L, version = houdini_thermal(h.astype(np.float32), 1.0, dict(cutangle=60, reposeangle=34))
    H = L['height']
    d = H - h
    blown = ~np.isfinite(d) | (np.abs(d) > 40)
    if blown.mean() > 0.001:
        raise SystemExit(f"erosion diverged on {blown.mean() * 100:.2f}% of the tile")
    H = np.where(blown, h, H).astype(np.float32)
    h = H
    # thin bedding in the rock: ledges a metre or two apart
    sl = slope_deg(h, 1.0)
    rock = np.maximum(bedrock, smoothstep(30, 50, sl))
    te_lo, te_hi = float(h.min()) - 5, float(h.max()) + 5
    beds = fine_beds(1977, te_lo, te_hi)
    eT, ST, _ = T.strata_curve(beds, de=0.05)
    warp = 0.6 * fbm(X, Z, 60, 3, 501)
    stepped = np.interp(h + warp, eT, ST).astype(np.float32) - warp
    h = h + (stepped - h) * rock * 0.85
    # rock roughness the 6 m bake can't hold, and joints: blocks a few metres across
    h = h + rock * (1.2 * fbm(X, Z, 14, 4, 502) + 0.35 * fbm(X, Z, 3, 3, 503))
    h = h - rock * 0.9 * smoothstep(0.9, 0.98, fbm(X, Z, 9, 2, 504, kind='ridged'))

    # rills: runnels down every debris slope and soft bed, by streaking noise along the fall line (line-integral convolution)
    t1 = time.time()
    hs = blur(h, 3.0)
    gz, gx = np.gradient(hs, 1.0)
    g = np.hypot(gx, gz) + 1e-6
    dx, dz = -gx / g, -gz / g                                   # downslope
    noise = fbm(X, Z, 2.5, 2, 507)
    acc = noise.copy()
    rr, cc = np.mgrid[0:n, 0:n].astype(np.float32)
    for sgn in (1, -1):
        r_, c_ = rr.copy(), cc.copy()
        for _ in range(14):
            r_ += sgn * 1.5 * bilinear(dz, r_, c_)
            c_ += sgn * 1.5 * bilinear(dx, r_, c_)
            acc += bilinear(noise, r_, c_)
    rills = acc / 29.0
    rills = rills - blur(rills, 4.0)                              # keep the runnels, drop the broad swell
    slope_now = slope_deg(h, 1.0)
    on = smoothstep(12, 22, slope_now) * (1 - smoothstep(48, 60, slope_now)) * (1 - 0.6 * rock)
    h = h + on * 2.2 * np.clip(rills, -0.35, 0.35)
    # rubble: the talus is a heap of blocks, not a smooth cone
    tal_now = np.clip(np.maximum(talus, smoothstep(26, 34, slope_now) * (1 - rock)), 0, 1)
    h = h + tal_now * (0.45 * fbm(X, Z, 2.2, 3, 508, kind='billow') + 0.2 * fbm(X, Z, 0.7, 2, 509))
    # the floors: desert pavement micro-relief and gravel bars beside the washes
    h = h + floor * (0.05 * fbm(X, Z, 0.8, 3, 510) + 0.25 * blur(chan, 6.0) * smoothstep(0.1, 0.4, fbm(X, Z, 25, 2, 511)))
    log(f"rills, rubble and pavement in {time.time() - t1:.0f}s")

    H = h.astype(np.float32)
    debris = np.maximum(L.get('debris', np.zeros_like(H)), 0)
    sediment = np.maximum(L.get('sediment', np.zeros_like(H)), 0)
    sl = slope_deg(H, 1.0)
    talus = np.clip(np.maximum(talus, smoothstep(0.05, 0.5, debris) * smoothstep(15, 30, sl)), 0, 1)
    bedrock = np.clip(np.maximum(rock * (1 - smoothstep(0.1, 0.5, talus)), smoothstep(40, 55, sl)), 0, 1)
    deposit = np.clip(np.maximum(m('deposit'), smoothstep(0.02, 0.4, sediment)), 0, 1)
    deposit = np.maximum(deposit, chan * 0.8)

    log('NaN check: ' + ', '.join(f'{k} {int(np.isnan(v).sum())}' for k, v in dict(H=H, talus=talus, bedrock=bedrock, deposit=deposit, floor=floor, sl=sl, debris=debris).items()))
    # the scatter: blocks below the cliffs, boulders on the talus, stones on the floors
    t0 = time.time()
    rng = np.random.default_rng(1977)
    cliff = blur(smoothstep(50, 65, sl), 6.0)                              # near a cliff
    foot = cliff * (1 - smoothstep(30, 45, sl))
    kinds = []
    def drop(density, smin, smax, power, kind_ids, count_cap):
        p = np.clip(np.nan_to_num(density, nan=0.0), 0, None).ravel()
        tot = float(p.sum())
        k = int(min(count_cap, rng.poisson(tot)))
        if k == 0:
            return
        idx = rng.choice(p.size, size=k, p=p / tot)
        jj, ii = np.divmod(idx, n)
        x = ax[ii] + rng.uniform(-0.5, 0.5, k)
        z = az[jj] + rng.uniform(-0.5, 0.5, k)
        s = smin * (smax / smin) ** (rng.random(k) ** power)               # many small, few large
        kinds.append(dict(x=x, z=z, s=s, kind=rng.choice(kind_ids, k)))
    boulders = [0, 1, 2, 3, 4, 5]          # namaqualand_boulder_02..06, boulders_01
    small = [6, 7]                         # namaqualand_rocks_01, stones_01
    drop(foot * 0.08, 1.2, 7.0, 2.2, boulders, 200000)                      # fallen blocks below the cliffs
    drop(talus * 0.5, 0.3, 3.0, 2.2, boulders, 450000)                       # the talus: mostly covered in rock
    drop(bedrock * (1 - smoothstep(25, 40, sl)) * 0.04, 0.2, 1.5, 2.0, boulders, 100000)   # loose rock on benches
    drop(floor * (1 - salt) * 0.06 * (0.4 + deposit), 0.08, 0.7, 2.6, boulders, 250000)     # cobbles on the floors
    pts = {k: np.concatenate([d[k] for d in kinds]) for k in ('x', 'z', 's', 'kind')}
    N = pts['x'].size
    H_at = bilinear(H, pts['z'] - z0, pts['x'] - x0)
    pts['y'] = H_at - 0.18 * pts['s']                                       # sunk a little into the ground
    pts['yaw'] = rng.uniform(0, 360, N)
    pts['tilt'] = rng.normal(0, 12, N)
    np.savez_compressed(os.path.join(a.out, 'scatter.npz'), **pts)
    log(f"scatter: {N} rocks in {time.time() - t0:.0f}s")

    lo = float(H.min())
    up = lambda q: np.ascontiguousarray(q[::-1])
    write_exr(os.path.join(a.out, 'height.exr'), up(H - lo))
    write_png(os.path.join(a.out, 'talus.png'), up(to8(talus, 0, 1)))
    write_png(os.path.join(a.out, 'bedrock.png'), up(to8(bedrock, 0, 1)))
    write_png(os.path.join(a.out, 'deposit.png'), up(to8(deposit, 0, 1)))
    write_png(os.path.join(a.out, 'wetness.png'), up(to8(wet, 0, 1)))
    write_png(os.path.join(a.out, 'salt.png'), up(to8(salt, 0, 1)))
    write_png(os.path.join(a.out, 'sand.png'), up(np.clip(sand / 0.25 + 0.5, 0, 255).astype(np.uint8)))
    write_png(os.path.join(a.out, 'flow.png'), up(to8(A / math.log(fw * fw), 0, 1)))
    strata_src = R.mask('strata', X, Z, nearest=True)
    write_png(os.path.join(a.out, 'strata.png'), up(strata_src.astype(np.uint8)))
    write_png(os.path.join(a.out, 'class.png'), up(R.mask('class', X, Z, nearest=True).astype(np.uint8)))
    meta = dict(R.meta)
    meta.update({
        'id': f"tatooine-hero-{int(a.cx)}-{int(a.cz)}", 'kind': 'hero-tile', 'footprintKm': a.size / 1000, 'samples': n,
        'metresPerPixel': 1.0, 'reliefM': float(H.max() - lo), 'datumM': lo + R.meta['datumM'], 'offsetToRegionM': lo,
        'window': {'x0': x0, 'z0': z0, 'size': a.size, 'centre': [a.cx, a.cz]},
        'rows': 'row 0 is the north edge, column 0 the west edge',
        'heightUnit': "metres above the tile's lowest point (add datumM for the region's datum)",
        'script': 'scripts/houdini/tatooine/hero_tile.py', 'houdiniVersion': version,
        'erosion': {'node': 'heightfield_erode_thermal', 'parms': {'cutangle': 60, 'reposeangle': 34}, 'note': 'the region bake carries the hydraulic erosion (6 m); Erode 3.0 diverged at a 1 m cell'},
        'scatter': {'file': 'scatter.npz', 'count': int(N), 'fields': 'x, z (region frame), y (bake datum of this tile, before the -lo), s (size, m), yaw, tilt (deg), kind (0..7)',
                    'kinds': ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'namaqualand_boulder_06', 'namaqualand_boulders_01', 'namaqualand_rocks_01', 'namaqualand_stones_01'],
                    'source': 'Poly Haven, CC0'},
    })
    meta.pop('beds', None)
    json.dump(meta, open(os.path.join(a.out, 'meta.json'), 'w'), indent=1)
    log(f"done: {n}², relief {H.max() - lo:.0f} m, {N} rocks -> {a.out}")


if __name__ == '__main__':
    main()
