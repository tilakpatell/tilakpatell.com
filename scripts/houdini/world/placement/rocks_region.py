"""Rocks and plants across the whole region, by the rules of placement/mouth.usd.

    python rocks_region.py PROTOS_DIR OUT_DIR [--land DIR]

The same laws as scatter.py and plants.py: the share of ground covered by stones of size D or more is
k exp(-(1.79 + 0.152/k) D) (Golombek and Rapp 1997), k from `kFan` on fans to `kRubble` on rubble; plants
as the photograph of refs/walk counts them (0.21 a square metre of gravel fan, thicker where water lingers,
spaced by roots). What changes is how small a thing is worth making: 24,576 m across cannot hold every
15 mm stone, so a stone is laid only if it is at least `pxM` metres a metre of distance from the nearest
place a camera can stand (2 pixels at 4K and 28 mm is about 0.0007), never under `dminM` and never over
`dmaxM` to make: the smallest stones near the cameras, the large ones everywhere. Plants likewise within
`plantReachM`. No stones inside the town's box, the mouth tile (placement/mouth.usd lays that) or the
homestead's yard.

The land: `--land DIR` reads a land lane tile with its masks (tile.py). Until land/region is published the
masks are derived from the stand-in region's height: rock and talus from slope, salt on the flat low floor
(the dried sea), sand from the Dune Sea's edge in the north, gravel on the rest. Writes OUT_DIR/rocks.npz,
plants.npz and region.json.
"""
import argparse
import json
import os
import sys
import time

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
import plants as PL  # noqa: E402
import scatter as SC  # noqa: E402
from ground import STANDIN, ROOT  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')
PX_M = 0.0007
DMIN_M = 0.08
DMAX_M = 4.0
PLANT_REACH_M = 400.0
MOUTH_BOX = (3976.0, 776.0, 2048.0)


def smoothstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def derived_tile():
    """The region's height at 4 m from land/region when it is published (else the stand-in), masks derived."""
    from ground import Ground
    G = Ground(['land/region'], standin=False)
    if G.tiles:
        cell = 4.0
        n = 6145
        x0 = z0 = -12288.0
        H = np.empty((n, n), np.float32)
        X = x0 + np.arange(n) * cell
        for r0 in range(0, n, 512):
            Z = z0 + np.arange(r0, min(r0 + 512, n)) * cell
            XX, ZZ = np.meshgrid(X, Z)
            H[r0:r0 + len(Z)] = G.h(XX, ZZ)
        H = np.nan_to_num(H, nan=float(np.nanmin(H)))
        src = 'land/region (heights only: masks derived)'
    else:
        H = np.load(STANDIN['file'])[::-1].astype(np.float32)      # south first
        cell = STANDIN['size'] / (STANDIN['samples'] - 1)
        n = H.shape[0]
        x0, z0 = STANDIN['x0'], STANDIN['z0']
        src = 'stage/standin/region_height.npy, masks derived'
    gz, gx = np.gradient(H, cell)
    s = np.degrees(np.arctan(np.hypot(gx, gz))).astype(np.float32)
    zc = (z0 + np.arange(n) * cell)[:, None].astype(np.float32)
    rock = smoothstep(s, 30, 42)
    talus = smoothstep(s, 16, 26) * (1 - rock)
    salt = ((H < 3.0) & (s < 1.0)).astype(np.float32)
    sand = (smoothstep(zc, 8000, 11500) * 1.2 * (1 - rock)).astype(np.float32) * np.ones_like(H)
    gravel = (1 - smoothstep(s, 8, 18)) * (1 - np.clip(sand / 0.5, 0, 1)) * (1 - salt)
    masks = dict(rock=rock, talus=talus, salt=salt, sand=sand, gravel=gravel.astype(np.float32),
                 deposit=(0.6 * gravel).astype(np.float32))
    return Tile(H, masks, x0, z0, cell, dict(source=src))


def derived_masks(H, cell, z0):
    gz, gx = np.gradient(H, cell)
    s = np.degrees(np.arctan(np.hypot(gx, gz))).astype(np.float32)
    zc = (z0 + np.arange(H.shape[0]) * cell)[:, None].astype(np.float32)
    rock = smoothstep(s, 30, 42)
    talus = smoothstep(s, 16, 26) * (1 - rock)
    salt = ((H < 3.0) & (s < 1.0)).astype(np.float32)
    sand = (smoothstep(zc, 8000, 11500) * 1.2 * (1 - rock)).astype(np.float32) * np.ones_like(H)
    gravel = (1 - smoothstep(s, 8, 18)) * (1 - np.clip(sand / 0.5, 0, 1)) * (1 - salt)
    return dict(rock=rock, talus=talus, salt=salt, sand=sand, gravel=gravel.astype(np.float32),
                deposit=(0.6 * gravel).astype(np.float32))


LAND_MASKS = ('rock', 'talus', 'gravel', 'sand', 'silt', 'pavement', 'salt', 'ledge', 'flow', 'deposit')


def windows(G, win_m, cell=4.0, margin=8):
    """Yield (tile, core box) over every land tile at once, one win_m square at a time, so a region
    of any size never holds more than one window's grid. The tile carries `margin` cells round its core
    for the slope and hollow filters; the caller keeps only what falls in the core box."""
    x_lo = min(t['x0'] for t, a, c in G.tiles)
    z_lo = min(t['z0'] for t, a, c in G.tiles)
    x_hi = max(t['x0'] + t['size'] for t, a, c in G.tiles)
    z_hi = max(t['z0'] + t['size'] for t, a, c in G.tiles)
    for wz in np.arange(z_lo, z_hi, win_m):
        for wx in np.arange(x_lo, x_hi, win_m):
            cx0, cz0, cx1, cz1 = float(wx), float(wz), float(min(wx + win_m, x_hi)), float(min(wz + win_m, z_hi))
            x0, z0 = cx0 - margin * cell, cz0 - margin * cell
            nx = int(round((cx1 - cx0) / cell)) + 1 + 2 * margin
            nz = int(round((cz1 - cz0) / cell)) + 1 + 2 * margin
            n = max(nx, nz)
            X = x0 + np.arange(n) * cell
            H = np.empty((n, n), np.float32)
            for r0 in range(0, n, 512):
                Z = z0 + np.arange(r0, min(r0 + 512, n)) * cell
                XX, ZZ = np.meshgrid(X, Z)
                H[r0:r0 + len(Z)] = G.h(XX, ZZ)
            if np.isnan(H).all():
                continue
            H = np.nan_to_num(H, nan=float(np.nanmin(H)))
            own = [k for k in LAND_MASKS if G.has(k)]
            if own:
                XX, ZZ = np.meshgrid(X, z0 + np.arange(n) * cell)
                masks = {k: np.nan_to_num(G.mask(k, XX, ZZ), nan=0.0).astype(np.float32) for k in own}
                src = 'windowed, the land\'s own masks'
            else:
                masks = derived_masks(H, cell, z0)
                src = 'windowed, masks derived from height'
            yield Tile(H, masks, x0, z0, cell, dict(source=src)), (cx0, cz0, cx1, cz1)


def anchors(G=None):
    "The places, the town and the cameras: within the 24 km region, or on any land tile of G when given."
    pl = json.load(open(os.path.join(ROOT, 'planet/places.json')))
    half = pl['region']['sizeM'] / 2
    pts = [(p['regionX'], p['regionZ']) for p in pl['places']
           if (G.covered(p['regionX'], p['regionZ']) if G is not None else abs(p['regionX']) <= half and abs(p['regionZ']) <= half)]
    if G is not None:
        for f in os.listdir(os.path.join(ROOT, 'sources')):
            if f.endswith('.json'):
                try:
                    st = json.load(open(os.path.join(ROOT, 'sources', f), encoding='utf-8')).get('stands')
                    x, z = float(st['x_east_m']), float(st['z_north_m'])
                except Exception:
                    continue
                if G.covered(x, z):
                    pts.append((x, z))
    plan = json.load(open(os.path.join(ROOT, 'town/plan.json')))
    ox, on = plan['origin']['region']
    pts.append((ox, on))
    pts += [tuple(v) for v in SC.cameras().values()]
    return np.array(sorted(set(pts)), float)


def town_box():
    plan = json.load(open(os.path.join(ROOT, 'town/plan.json')))
    ox, on = plan['origin']['region']
    p = np.array([pt for h in plan['houses'] for pt in h['footprint']]) + [ox, on]
    return p[:, 0].min() - 25, p[:, 1].min() - 25, p[:, 0].max() + 25, p[:, 1].max() + 25


def lod_bins():
    return np.geomspace(DMIN_M, 1.6, 14)


def build_rocks(T, protos, R, rng, A, excl):
    P = R['scatter']
    n = T.n
    ks = np.linspace(0.0, P['kRubble'], 41)
    bins = lod_bins()
    per = np.array([[SC.number_above(b, kv, DMAX_M) for kv in ks] for b in bins])
    out = {k: [] for k in ('x', 'z', 'D', 'proto', 'kk')}
    tree = cKDTree(A)
    step = 192
    for r0 in range(0, n, step):
        sl = slice(r0, min(r0 + step, n))
        rows = np.arange(sl.start, sl.stop)
        X = np.broadcast_to(T.x0 + np.arange(n) * T.cell, (len(rows), n))
        Z = np.broadcast_to((T.z0 + rows * T.cell)[:, None], (len(rows), n))
        d, _ = tree.query(np.stack([X.ravel(), Z.ravel()], -1))
        d = d.reshape(X.shape)
        dmin = np.clip(PX_M * d, DMIN_M, 1.6)
        sub = Tile.__new__(Tile)
        sub.H = T.H[sl]
        sub.m = {k: v[sl] for k, v in T.m.items()}
        k = SC.cover_k(sub, P)
        for x0, z0, x1, z1 in excl:
            k = np.where((X >= x0) & (X <= x1) & (Z >= z0) & (Z <= z1), 0, k)
        r, c = np.nonzero(k > 1e-3)
        if not r.size:
            continue
        kk, dm = k[r, c], dmin[r, c]
        bi = np.clip(np.searchsorted(bins, dm), 0, len(bins) - 1)
        ki = np.clip(kk / P['kRubble'] * 40, 0, 40)
        lo = np.floor(ki).astype(int)
        hi = np.minimum(lo + 1, 40)
        f = ki - lo
        lam = (per[bi, lo] * (1 - f) + per[bi, hi] * f) * T.cell ** 2
        cnt = rng.poisson(lam)
        idx = np.repeat(np.arange(r.size), cnt)
        if not idx.size:
            continue
        x = X[r, c][idx] + rng.uniform(-0.5, 0.5, idx.size) * T.cell
        z = Z[r, c][idx] + rng.uniform(-0.5, 0.5, idx.size) * T.cell
        D = np.empty(idx.size)
        kb = np.clip(np.round(kk[idx] / P['kRubble'] * 40).astype(int), 1, 40)
        key = bi[idx] * 64 + kb
        for u in np.unique(key):
            s = key == u
            D[s] = SC.sizes(rng, int(s.sum()), bins[u // 64], ks[u % 64], DMAX_M)
        out['x'].append(x)
        out['z'].append(z)
        out['D'].append(D)
        out['kk'].append(kk[idx])
        out['proto'].append(rng.integers(0, len(protos), idx.size))
    return {k: np.concatenate(v) if v else np.zeros(0) for k, v in out.items()}


def finish_rocks(T, protos, R, rng, S):
    x, z, D = S['x'], S['z'], S['D']
    proto = S['proto'].astype(int)
    pb = np.array([p['b'] for p in protos])
    pc = np.array([p['c'] for p in protos])
    scale = D / pb[proto]
    nrm = T.normal(x, z)
    n_h = np.stack([nrm[:, 0], nrm[:, 2], -nrm[:, 1]], -1)
    a = rng.uniform(0, 2 * np.pi, x.size)
    t = np.radians(np.abs(rng.normal(0, R['scatter']['tiltSdDeg'], x.size)))
    axis = np.stack([np.cos(a), np.zeros(x.size), np.sin(a)], -1)
    q = frames.align_up(frames.quat_rotate(frames.quat_axis_angle(axis, t), n_h), rng)
    height = pc[proto] * scale
    g = lambda k: T.mask(k, x, z) if k in T.m else np.zeros(x.size)  # noqa: E731
    E = R['embed']
    w = {'sand': np.clip(g('sand') / E['sandFullM'], 0, 1), 'rock': g('rock'), 'talus': g('talus')}
    w['gravel'] = np.clip(1 - w['sand'] - w['rock'] - w['talus'], 0.05, 1)
    tot = sum(w.values())
    frac = sum(w[k] * E[k] for k in ('sand', 'rock', 'talus', 'gravel')) / tot
    sink = frac * height
    base = T.height(x, z)
    return dict(x=x, z=z, base=base, orient=q, scale=scale, proto=proto, D=D, sink=sink)


def build_plants(T, R, rng, A, excl, n_protos=1):
    P = R['plants']
    wet = PL.wetness(T, P)
    dens = PL.density(T, P, wet)
    n = T.n
    tree = cKDTree(A)
    X = T.x0 + np.arange(n) * T.cell
    Z = T.z0 + np.arange(n) * T.cell
    keep = np.zeros((n, n), bool)
    # only the cells within the reach of a camera's place: the part of the grid near an anchor
    for ax, az in A:
        c0, c1 = int((ax - PLANT_REACH_M - T.x0) / T.cell), int((ax + PLANT_REACH_M - T.x0) / T.cell) + 1
        r0, r1 = int((az - PLANT_REACH_M - T.z0) / T.cell), int((az + PLANT_REACH_M - T.z0) / T.cell) + 1
        c0, r0, c1, r1 = max(c0, 0), max(r0, 0), max(c1, 0), max(r1, 0)
        keep[r0:r1, c0:c1] = True
    for x0, z0, x1, z1 in excl:
        keep[:, (X >= x0) & (X <= x1)] &= ~((Z >= z0) & (Z <= z1))[:, None]
    dens = np.where(keep, dens, 0)
    lam = dens * P['overDraw'] * T.cell ** 2
    cnt = rng.poisson(lam)
    r, c = np.nonzero(cnt)
    idx = np.repeat(np.arange(r.size), cnt[r, c])
    x = T.x0 + (c[idx] + rng.uniform(-0.5, 0.5, idx.size)) * T.cell
    z = T.z0 + (r[idx] + rng.uniform(-0.5, 0.5, idx.size)) * T.cell
    w = wet[r[idx], c[idx]]
    D = P['crownD50'] * np.exp(rng.normal(0, P['crownSigma'], idx.size)) * (1 + P['wetCrownGain'] * w)
    d, _ = tree.query(np.stack([x, z], -1))
    ok = D >= 1.5 * np.clip(PX_M * d, DMIN_M, 1.6)     # a crown under a pixel's worth is not worth a model
    x, z, D, w = x[ok], z[ok], D[ok], w[ok]
    order = np.argsort(-D)
    taken = np.zeros(x.size, bool)
    kept = np.zeros(x.size, bool)
    tr = cKDTree(np.c_[x, z])
    for i in order:
        if taken[i]:
            continue
        kept[i] = True
        for j in tr.query_ball_point((x[i], z[i]), P['spacingCrowns'] * D[i]):
            taken[j] = True
    x, z, D, w = x[kept], z[kept], D[kept], w[kept]
    q = frames.align_up(np.ascontiguousarray(np.broadcast_to([0, 1.0, 0], (x.size, 3))), rng)
    return dict(x=x, z=z, base=T.height(x, z), orient=q, proto=rng.integers(0, n_protos, x.size), D=D, wet=w)


def outside(S, excl):
    "Drop what a cell's jitter carried into an excluded box."
    ok = np.ones(S['x'].size, bool)
    for x0, z0, x1, z1 in excl:
        ok &= ~((S['x'] >= x0) & (S['x'] <= x1) & (S['z'] >= z0) & (S['z'] <= z1))
    return {k: v[ok] for k, v in S.items()}


def built_boxes(pad=15.0):
    "A box round each built place heartland.py laid (placement/sites/<id>.json, placed): no stones under its houses."
    out = []
    d = os.path.join(ROOT, 'placement/work/region/heartland')
    if not os.path.isdir(d):
        return out
    for f in os.listdir(d):
        if not f.endswith('.json'):
            continue
        j = json.load(open(os.path.join(d, f)))
        it = [i for i in j.get('items', []) if i.get('kind') in ('house', 'box', 'drum', 'hut')]
        if not it:
            continue
        x = np.array([i['x'] for i in it])
        z = np.array([i['z'] for i in it])
        r = max(max(i['w'], i['d']) for i in it) / 2 + pad
        out.append((x.min() - r, z.min() - r, x.max() + r, z.max() + r))
    return out


def inside(S, box, G):
    "Keep what lies in the window's core (half-open, so two windows never both take a point) and on land."
    x0, z0, x1, z1 = box
    ok = (S['x'] >= x0) & (S['x'] < x1 + 1e-6) & (S['z'] >= z0) & (S['z'] < z1 + 1e-6)
    ok &= ~np.isnan(G.h(S['x'], S['z']))
    return {k: v[ok] for k, v in S.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('protos')
    ap.add_argument('out')
    ap.add_argument('--land')
    ap.add_argument('--lands', nargs='+', help='land folders (land/region land/heartland): windowed run, masks derived')
    ap.add_argument('--window', type=float, default=8192.0, help='metres per window in a windowed run')
    a = ap.parse_args()
    R = json.load(open(RECIPE))
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    A = anchors()
    tb = town_box()
    plan = json.load(open(os.path.join(ROOT, 'planet/places.json')))
    hs = next(p for p in plan['places'] if p['id'] == 'lars_homestead')
    excl = [(MOUTH_BOX[0], MOUTH_BOX[1], MOUTH_BOX[0] + MOUTH_BOX[2], MOUTH_BOX[1] + MOUTH_BOX[2]), tb,
            (hs['regionX'] - 80, hs['regionZ'] - 80, hs['regionX'] + 80, hs['regionZ'] + 80)]
    rng = np.random.default_rng(R['seed'] + 211)
    os.makedirs(a.out, exist_ok=True)
    t0 = time.time()
    if a.lands:
        from ground import Ground
        G = Ground(a.lands, standin=False)
        if not G.tiles:
            raise SystemExit('no land tiles in ' + ' '.join(a.lands))
        A = anchors(G)
        excl += built_boxes()
        rl, pl = [], []
        for T, box in windows(G, a.window):
            S = outside(build_rocks(T, protos, R, rng, A, excl), excl)
            S = inside(S, box, G)
            if S['x'].size:
                rl.append(finish_rocks(T, protos, R, rng, S))
            P_ = inside(outside(build_plants(T, R, rng, A, excl), excl), box, G)
            if P_['x'].size:
                pl.append(P_)
            print(f'window {box[0]:.0f},{box[1]:.0f}: stones {S["x"].size} plants {P_["x"].size}', flush=True)
        rocks = {k: np.concatenate([r[k] for r in rl]) for k in rl[0]}
        rocks['base'] = G.h(rocks['x'], rocks['z'])          # the drawn ground (the 1 m place tiles too), not the 4 m window
        n_rocks = int(rocks['x'].size)
        if n_rocks > 6_000_000:
            raise SystemExit(f'{n_rocks} stones: too many, raise PX_M')
        np.savez(os.path.join(a.out, 'rocks.npz'), **rocks)
        t1 = time.time()
        plants = {k: np.concatenate([r[k] for r in pl]) for k in pl[0]}
        order = np.argsort(-plants['D'])
        tr = cKDTree(np.c_[plants['x'], plants['z']])
        taken = np.zeros(plants['x'].size, bool)
        kept = np.zeros(plants['x'].size, bool)
        for i in order:
            if taken[i]:
                continue
            kept[i] = True
            for j in tr.query_ball_point((plants['x'][i], plants['z'][i]), R['plants']['spacingCrowns'] * plants['D'][i]):
                taken[j] = True
        plants = {k: v[kept] for k, v in plants.items()}
        plants['base'] = G.h(plants['x'], plants['z'])
        np.savez(os.path.join(a.out, 'plants.npz'), **plants)
        T = Tile(np.zeros((2, 2), np.float32), {}, 0, 0, 4.0, dict(source=' + '.join(a.lands) + ' (windowed, heights only: masks derived)'))
    else:
        T = Tile.load(a.land) if a.land else derived_tile()
        S = build_rocks(T, protos, R, rng, A, excl)
        S = outside(S, excl)
        n_rocks = int(S['x'].size)
        if n_rocks > 6_000_000:
            raise SystemExit(f'{n_rocks} stones: too many, raise PX_M')
        rocks = finish_rocks(T, protos, R, rng, S)
        np.savez(os.path.join(a.out, 'rocks.npz'), **rocks)
        t1 = time.time()
        plants = outside(build_plants(T, R, rng, A, excl), excl)
        np.savez(os.path.join(a.out, 'plants.npz'), **plants)
    D = rocks['D']
    meta = dict(land=T.meta.get('source', a.land), cellM=T.cell, anchors=A.tolist(), exclude=excl,
                rule=dict(pxM=PX_M, dminM=DMIN_M, dmaxM=DMAX_M, plantReachM=PLANT_REACH_M),
                rocks=n_rocks, plants=int(plants['x'].size),
                rocksBySize={f'{lo}-{hi} m': int(((D >= lo) & (D < hi)).sum()) for lo, hi in ((0.05, 0.2), (0.2, 0.5), (0.5, 1), (1, 2), (2, 8))},
                masks={k: round(float(v.mean()), 4) for k, v in T.m.items()},
                seconds=dict(rocks=round(t1 - t0), plants=round(time.time() - t1)))
    json.dump(meta, open(os.path.join(a.out, 'region.json'), 'w'), indent=1)
    print(json.dumps({k: meta[k] for k in ('rocks', 'plants', 'rocksBySize', 'seconds', 'masks')}))


if __name__ == '__main__':
    main()



