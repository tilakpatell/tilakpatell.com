"""Lay the scanned rock of walls/kit over the land's cliffs and publish walls/<place>/v0NN/.

    hython walls_lay.py [--recipe recipes/tatooine/walls.json] [--master C:/Users/tilak/tatooine-master] [--dry]

What it reads
  land/<tile>/walls/w*.usd   the land's wall meshes (0.2 m) with their per-point `bed`
  land/<tile>/height.npy     the 1 m land, for cliffs outside the wall meshes (recipe heightfield.box)
  land/<tile>/meta.json      the beds: name, hard or soft
  walls/kit/near.json, far.json and each piece's meta.json: true size, rock rectangle, bed lines

How
  1. Every face steeper than steepDeg becomes a sample, gathered into 1 m voxels: place, outward
     normal, area, bed.
  2. Seeds are taken nearest the cameras first. At each seed the wall's run is the mean normal
     around it; each piece of the seed's bed class is tried, largest first (near faces first
     within nearM of a camera). A piece fits when its rock rectangle, at its scanned size, finds
     wall in at least minCover of its 2 m bins and the wall's depth spread stays under
     max(spreadM, spreadShare x length).
  3. Its foot follows the bed: rows hang from the local top of a hard bed (the ledge), each
     row rowOverlap of the rock's height below the last; the lowest row sinks footSinkM under the
     lowest wall it covers. Its front stands proudM ahead of the land's face at the
     frontPercentile of depth, so the land's wall stays hidden behind it.
  4. The samples inside its rectangle are covered; the next uncovered seed goes on.

What it writes (never over a published version)
  walls/<place>/v0NN/walls.usd   /World/Walls/<place>/p0000..: instanceable references to
                                 classes under /_walls_kit, one per piece and level of detail,
                                 displacement off (the meshes are finer than 0.25 m: their normal
                                 maps carry the relief; PLAN, 11:56 note)
  walls/<place>/v0NN/layout.json every piece: id, lod, place, yaw, bed, fit
  walls/<place>/v0NN/meta.json   land version, counts, steep area covered, bounds, true sizes
  walls/<place>/v0NN/credit.json each scan's page, author, licence
  then walls/<place>/walls.usd and current.json, by os.replace
"""
import argparse
import datetime
import glob
import hashlib
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'walls.json')


def log(*a):
    print('[walls_lay]', *a, flush=True)


# ---------------------------------------------------------------- the kit

def front_depth(usd_path):
    """The scan's front: the median of the front-most z over 0.5 m cells of its rock (piece frame)."""
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(usd_path)
    pts = []
    for p in st.Traverse():
        if p.GetTypeName() == 'Mesh':
            pts.append(np.array(UsdGeom.Mesh(p).GetPointsAttr().Get(), dtype=np.float64))
    P = np.concatenate(pts)
    return P


def load_kit(master):
    kit = os.path.join(master, 'walls', 'kit')
    far = json.load(open(os.path.join(kit, 'far.json')))['walls']
    near = json.load(open(os.path.join(kit, 'near.json')))['pieces']
    pieces = {}
    for pid, w in far.items():
        ver = w['version']
        m = json.load(open(os.path.join(kit, pid, ver, 'meta.json')))
        x0, x1, y0, y1 = w['rock_rect']
        pieces[pid] = dict(id=pid, kind='long', version=ver, file=f'{pid}/{ver}/piece.usd', geo=f'{pid}/{ver}/mid.usdc',
                           lods=('mid', 'far'), look='rock_mid', rect=(x0, x1, y0, y1), beds=sorted(w['bed_lines_y']),
                           size=w['size_m'], bounds=m['bounds_mid'], rock=w['rock'], credit=dict(w['credit'], files=m['credit'].get('files')),
                           texel_m=w.get('texel_m_8k'))
    for pid, w in near.items():
        ver = w['version']
        r = w['rockRectM']
        pieces[pid] = dict(id=pid, kind='near', version=ver, file=f'{pid}/{ver}/piece.usda', geo=f'{pid}/{ver}/mid_geo.usda',
                           lods=('near', 'mid'), look='near', rect=(r['x0'], r['x1'], r['y0'], r['y1']), beds=sorted(w.get('bedLinesM', [])),
                           size=dict(long=w['sizeM']['width'], high=w['sizeM']['height'], deep=w['sizeM']['depth']),
                           bounds=w['boundsM'], rock=w['rock'], credit=w.get('credit'), texel_m=None)
    for pid, p in pieces.items():
        P = front_depth(os.path.join(kit, p['geo']))
        x0, x1, y0, y1 = p['rect']
        s = (P[:, 0] >= x0) & (P[:, 0] <= x1) & (P[:, 1] >= y0) & (P[:, 1] <= y1)
        Q = P[s]
        key = np.floor(Q[:, 0] / 0.5).astype(np.int64) * 100003 + np.floor(Q[:, 1] / 0.5).astype(np.int64)
        order = np.lexsort((-Q[:, 2], key))
        first = np.ones(len(order), bool)
        first[1:] = key[order][1:] != key[order][:-1]
        zf = Q[order][first][:, 2]
        p['front'] = dict(median=float(np.median(zf)), p10=float(np.percentile(zf, 10)), p90=float(np.percentile(zf, 90)))
        p['measured'] = [P.min(0).round(3).tolist(), P.max(0).round(3).tolist()]
    return pieces


# ---------------------------------------------------------------- the land's cliffs

def land_version_dir(land):
    """The land's published version folder (current.json), where its walls, meta and bed live; else the land itself."""
    cj = os.path.join(land, 'current.json')
    if os.path.exists(cj):
        v = json.load(open(cj)).get('version')
        if v and os.path.isdir(os.path.join(land, v)):
            return os.path.join(land, v)
    return land


def wall_files(land):
    """Every wall mesh of the land: w* (the wall boxes) and f* (the fan and side walls), in its version folder."""
    for d in (land_version_dir(land), land):
        fs = sorted(glob.glob(os.path.join(d, 'walls', 'w*.usd')) + glob.glob(os.path.join(d, 'walls', 'f*.usd')))
        if fs:
            return fs
    return []


def wall_samples(land, steep_deg, voxel):
    """Steep faces of the wall meshes, gathered into voxels: (e, n, y), normal (e, n, up), area, bed."""
    from pxr import Usd, UsdGeom
    import glob
    cs, ns, as_, bs = [], [], [], []
    files = wall_files(land)
    for f in files:
        st = Usd.Stage.Open(f)
        for prim in st.Traverse():
            if prim.GetTypeName() != 'Mesh':
                continue
            m = UsdGeom.Mesh(prim)
            P = np.array(m.GetPointsAttr().Get(), dtype=np.float64)
            xf = np.array(UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(0), dtype=np.float64)
            P = P @ xf[:3, :3] + xf[3, :3]
            cnt = np.array(m.GetFaceVertexCountsAttr().Get())
            idx = np.array(m.GetFaceVertexIndicesAttr().Get())
            bed = np.array(UsdGeom.PrimvarsAPI(prim).GetPrimvar('bed').Get(), dtype=np.float64)
            off = np.concatenate([[0], np.cumsum(cnt)[:-1]])
            tris = []
            for k in range(3, int(cnt.max()) + 1):
                sel = off[cnt == k]
                for j in range(1, k - 1):
                    tris.append(np.stack([idx[sel], idx[sel + j], idx[sel + j + 1]], 1))
            T = np.concatenate(tris)
            a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
            n = np.cross(b - a, c - a)
            ar = np.linalg.norm(n, axis=1) / 2
            n = n / np.maximum(2 * ar, 1e-12)[:, None]
            if m.GetOrientationAttr().Get() == 'leftHanded':
                n = -n
            s = (np.abs(n[:, 1]) < math.cos(math.radians(steep_deg))) & (ar > 1e-6)
            cen = (a[s] + b[s] + c[s]) / 3
            # USD (x, y, z) = (east, up, -north)
            cs.append(np.stack([cen[:, 0], -cen[:, 2], cen[:, 1]], 1))
            ns.append(np.stack([n[s, 0], -n[s, 2], n[s, 1]], 1))
            as_.append(ar[s])
            bs.append(bed[T[s, 0]])
        log(f'{os.path.basename(f)}: {sum(len(x) for x in as_)} steep triangles so far')
    C, N, A, B = (np.concatenate(x) for x in (cs, ns, as_, bs))
    window = (C[:, 0].min(), C[:, 1].min(), C[:, 0].max(), C[:, 1].max())
    return voxelise(C, N, A, B, voxel), window


def tile_of(land, name=None):
    tiles = json.load(open(os.path.join(land, 'heights.json')))['tiles']
    return next((t for t in tiles if t.get('name') == name), tiles[0]) if name else tiles[0]


def field_samples(land, box, steep_deg, skips, tile=None):
    """Steep cells of the land's height map inside box ('tile': all of it), outside every box in skips
    (the wall meshes' window, tiles dressed already)."""
    hj = tile_of(land, tile)
    H = np.load(os.path.join(land, hj['file']), mmap_mode='r')
    bp = os.path.join(land_version_dir(land), 'bed.npy')
    bed = np.load(bp, mmap_mode='r') if os.path.exists(bp) and tile is None else np.zeros(H.shape, np.float32)
    step = hj['size'] / (hj['samples'] - 1)
    e0, n0, e1, n1 = box if box != 'tile' else (hj['x0'], hj['z0'], hj['x0'] + hj['size'], hj['z0'] + hj['size'])
    c0, c1 = max(int((e0 - hj['x0']) / step), 0), min(int((e1 - hj['x0']) / step), hj['samples'] - 2)
    r0, r1 = max(int((hj['z0'] + hj['size'] - n1) / step), 0), min(int((hj['z0'] + hj['size'] - n0) / step), hj['samples'] - 2)
    h = np.array(H[r0:r1 + 1, c0:c1 + 1], dtype=np.float64)
    b = np.array(bed[r0:r1 + 1, c0:c1 + 1], dtype=np.float64)
    dn, de = np.gradient(h, step)          # rows run south: d/d(row) = -d/dnorth
    dn = -dn
    slope = np.degrees(np.arctan(np.hypot(de, dn)))
    E = hj['x0'] + (c0 + np.arange(h.shape[1])) * step
    Nn = hj['z0'] + hj['size'] - (r0 + np.arange(h.shape[0])) * step
    EE, NN = np.meshgrid(E, Nn)
    inside = np.zeros(EE.shape, bool)
    for skip in skips:
        if skip is not None:
            inside |= (EE >= skip[0]) & (EE <= skip[2]) & (NN >= skip[1]) & (NN <= skip[3])
    s = (slope > steep_deg) & ~inside
    nrm = np.stack([-de[s], -dn[s], np.ones(s.sum())], 1)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    area = step * step / np.maximum(nrm[:, 2], 0.05)
    C = np.stack([EE[s], NN[s], h[s]], 1)
    return dict(C=C, N=nrm, A=area, B=b[s])


def land_sampler(land, tile=None):
    if tile == 'all':
        tiles = json.load(open(os.path.join(land, 'heights.json')))['tiles']
        fs = [(t, land_sampler(land, t['name'])) for t in tiles]

        def hall(e, nn):
            e, nn = np.asarray(e, float), np.asarray(nn, float)
            out = np.zeros(e.shape)
            done = np.zeros(e.shape, bool)
            for t, f in fs:   # fine tiles come first in heights.json: the first tile that holds a point wins
                m = ~done & (e >= t['x0']) & (e <= t['x0'] + t['size']) & (nn >= t['z0']) & (nn <= t['z0'] + t['size'])
                if m.any():
                    out[m] = f(e[m], nn[m])
                    done |= m
            return out
        return hall
    return land_sampler_one(land, tile)


def land_sampler_one(land, tile=None):
    """Height of the land at (east, north) arrays, nearest sample, clipped to the tile."""
    hj = tile_of(land, tile)
    H = np.load(os.path.join(land, hj['file']))
    step = hj['size'] / (hj['samples'] - 1)
    n = hj['samples'] - 1

    def h(e, nn):
        c = np.clip(np.rint((np.asarray(e) - hj['x0']) / step).astype(int), 0, n)
        r = np.clip(np.rint((hj['z0'] + hj['size'] - np.asarray(nn)) / step).astype(int), 0, n)
        return H[r, c]
    return h


def voxelise(C, N, A, B, v):
    key = np.floor(C / v).astype(np.int64)
    k = (key[:, 0] * 73856093) ^ (key[:, 1] * 19349663) ^ (key[:, 2] * 83492791)
    _, inv = np.unique(k, return_inverse=True)
    m = inv.max() + 1
    w = np.bincount(inv, A, m)
    out = dict(A=w)
    out['C'] = np.stack([np.bincount(inv, C[:, i] * A, m) for i in range(3)], 1) / w[:, None]
    nn = np.stack([np.bincount(inv, N[:, i] * A, m) for i in range(3)], 1)
    out['N'] = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    out['B'] = np.bincount(inv, B * A, m) / w
    return out


# ---------------------------------------------------------------- laying

def rng_for(seed, *xs):
    h = hashlib.sha1(('%d|' % seed + '|'.join('%.1f' % x for x in xs)).encode()).digest()
    return np.random.default_rng(int.from_bytes(h[:8], 'little'))


def lay(S, pieces, beds, recipe, cams, hland=None):
    fit = fit_far = recipe['fit']
    fit_near = dict(fit_far, **recipe.get('nearFit', {}))
    C0, N0, A0 = S['C'], S['N'], S['A']
    Bi0 = np.rint(S['B']).astype(int)
    hard = {b['index'] for b in beds if b['kind'] == 'hard'}
    nh0 = N0[:, :2] / np.maximum(np.linalg.norm(N0[:, :2], axis=1, keepdims=True), 1e-9)
    dcam = np.min([np.hypot(C0[:, 0] - e, C0[:, 1] - n) for e, n in cams.values()], axis=0)
    order = np.argsort(dcam)
    covered = np.zeros(len(A0), bool)
    tried = np.zeros(len(A0), bool)
    placed = []
    cls = recipe['beds']
    # a scan more than maxAspect times as long as it is thin reads as a plank or a splinter: never laid
    maxa = fit.get('maxAspect', 1e9)
    thin = {pid for pid, p in pieces.items()
            if max(p['size'].values()) / max(min(p['size'].values()), 1e-6) > maxa}
    if thin:
        log('too thin to lay (long/short > %g): %s' % (maxa, ', '.join(sorted(thin))))
    sc0, sc1 = fit.get('scaleRange', (1.0, 1.0))
    # a grid over (east, north), so each seed looks only at the samples around it
    G = 16.0
    gk = np.floor(C0[:, :2] / G).astype(np.int64)
    keys = gk[:, 0] * 1000003 + gk[:, 1]
    korder = np.argsort(keys, kind='stable')
    uk, start, cnt = np.unique(keys[korder], return_index=True, return_counts=True)
    cells = {int(k): korder[a:a + c] for k, a, c in zip(uk, start, cnt)}

    def around(s, R):
        out = []
        for i in range(int(math.floor((s[0] - R) / G)), int(math.floor((s[0] + R) / G)) + 1):
            for j in range(int(math.floor((s[1] - R) / G)), int(math.floor((s[1] + R) / G)) + 1):
                c = cells.get(i * 1000003 + j)
                if c is not None:
                    out.append(c)
        return np.concatenate(out) if out else np.zeros(0, np.int64)

    for count, si in enumerate(order):
        if covered[si] or tried[si]:
            continue
        s = C0[si]
        near_cam = dcam[si] < recipe['nearM']
        # by a camera the scans stand in front of every bump of the land's own face (nearFit), so no smooth land shows through
        fit = fit_near if near_cam else fit_far
        rg = rng_for(recipe['seed'], s[0], s[1], s[2])
        I = around(s, 60.0)
        C, A, Bi, nh = C0[I], A0[I], Bi0[I], nh0[I]
        # the wall's run around the seed
        loc = np.abs(C[:, 0] - s[0]) < 8
        loc &= np.abs(C[:, 1] - s[1]) < 8
        loc &= np.abs(C[:, 2] - s[2]) < 6
        nm = (nh[loc] * A[loc, None]).sum(0)
        if np.linalg.norm(nm) < 1e-6:
            tried[si] = True
            continue
        nm /= np.linalg.norm(nm)
        bed = Bi0[si]
        if bed in hard:
            names = list(cls['hard'])
        else:
            names = list(cls['soft'])
        # the bed's local top and bottom (it dips: read it from the samples near the seed)
        sb = (Bi == bed) & (np.hypot(C[:, 0] - s[0], C[:, 1] - s[1]) < 30)
        btop = float(np.percentile(C[sb, 2], 98)) if sb.sum() > 5 else s[2] + 4
        bbot = float(np.percentile(C[sb, 2], 2)) if sb.sum() > 5 else s[2] - 4
        span = np.hypot(C[:, 0] - s[0], C[:, 1] - s[1]) < 40
        face_h = float(C[span, 2].max() - C[span, 2].min())
        if face_h >= cls['tallMinM']:
            names = list(cls['tall']) + names
            I = around(s, 170.0)
            C, A, Bi, nh = C0[I], A0[I], Bi0[I], nh0[I]
        # near faces first by a camera, the long cliffs first elsewhere; shuffled within each group
        drop = next(t['drop'] for t in recipe['tiers'] if dcam[si] < t['untilM'])
        names = [p for p in names if p not in drop and p not in thin]
        if fit.get('gapShare', 0) and rg.random() < fit['gapShare']:
            # leave the land's own strata bare here
            g = (np.hypot(C[:, 0] - s[0], C[:, 1] - s[1]) < fit.get('gapM', 6.0)) & (np.abs(C[:, 2] - s[2]) < fit.get('gapM', 6.0))
            tried[I[g]] = True
            tried[si] = True
            continue
        nears = [p for p in names if pieces[p]['kind'] == 'near']
        longs = [p for p in names if pieces[p]['kind'] == 'long']
        rg.shuffle(nears)
        rg.shuffle(longs)
        longs.sort(key=lambda p: -(pieces[p]['rect'][1] - pieces[p]['rect'][0]) if p in cls['tall'] else 0)
        if fit.get('bandM'):
            # each height band of the cliff leads with its own scan, so the bands differ as beds do
            k = int(math.floor(s[2] / fit['bandM'])) % max(len(longs), 1)
            rest = [p for p in longs if p not in cls['tall']]
            k = k % max(len(rest), 1)
            longs = [p for p in longs if p in cls['tall']] + rest[k:] + rest[:k]
        cand = nears + longs if near_cam else longs + nears
        best = None
        nm_seed = nm.copy()
        for pid in cand:
            nm = nm_seed.copy()
            p = pieces[pid]
            x0, x1, y0, y1 = p['rect']
            # mirror half the pieces (x -> -x) and slide each along the wall, so rows of one scan do not repeat
            mirror = bool(rg.random() < fit['mirrorShare'])
            if mirror:
                x0, x1 = -x1, -x0
            sc = float(rg.uniform(sc0, sc1))
            x0, x1, y0, y1 = x0 * sc, x1 * sc, y0 * sc, y1 * sc
            roll = float(rg.uniform(-1, 1)) * fit.get('rollDeg', 0.0)
            jit = float(rg.uniform(-1, 1)) * fit.get('rowJitter', 0.0)
            L, Hh = x1 - x0, y1 - y0
            room = max(0.0, L / 2 - 1.0)
            slide = float(rg.uniform(-1, 1)) * min(room, fit['slideShare'] * L)
            for _ in range(2):                 # fit, then fit again on the window's own normal
                t = np.array([-nm[1], nm[0]])
                rel = C[:, :2] - s[:2]
                u = rel @ t
                d = rel @ nm
                # rows hang from the ledge: top bed line of the scan at the bed's top
                top_line = (p['beds'][-1] * sc if p['beds'] else y1)
                if bed in hard:
                    k = max(0, math.floor((btop - s[2]) / (Hh * fit['rowOverlap'])))
                    foot = btop - top_line - k * Hh * fit['rowOverlap']
                    if not (foot + y0 - 0.5 <= s[2] <= foot + y1 + 0.5):
                        foot = s[2] - (y0 + y1) / 2
                else:
                    foot = s[2] - (y0 + y1) / 2
                foot += jit * (y1 - y0)       # break the rows
                # centre the rock rectangle on the seed along the wall
                uc = -(x0 + x1) / 2 + slide
                w = (u >= uc + x0) & (u <= uc + x1) & (C[:, 2] >= foot + y0) & (C[:, 2] <= foot + y1)
                w &= np.abs(d) <= fit['depthWindowM']
                w &= (nh @ nm) > fit['normalAgree']
                if w.sum() < 3:
                    break
                nn = (nh[w] * A[w, None]).sum(0)
                if np.linalg.norm(nn) < 1e-6:
                    break
                nm = nn / np.linalg.norm(nn)
            if w.sum() < 3:
                continue
            if float(nm @ nm_seed) < math.cos(math.radians(fit.get('edgeOnDeg', 90.0))):
                continue                       # turned edge-on to the wall
            nb = max(1, int(L / fit['binM']))
            bins = np.clip(((u[w] - (uc + x0)) / L * nb).astype(int), 0, nb - 1)
            cover = len(np.unique(bins)) / nb
            dd = d[w]
            spread = float(np.percentile(dd, 90) - np.percentile(dd, 10))
            limit = max(fit['spreadM'], fit['spreadShare'] * L)
            if fit.get('offFaceM'):
                # the face may not fall away more than offFaceM behind the piece's front over many bins
                d0f = float(np.percentile(dd, fit['frontPercentile']))
                med = np.array([np.median(dd[bins == b]) for b in np.unique(bins)])
                if (med < d0f - fit['offFaceM']).mean() > fit.get('offFaceShare', 0.2):
                    continue
            # the scan's rock may not stand above the cliff it dresses
            wu = (u >= uc + x0) & (u <= uc + x1) & (np.abs(d) <= fit['depthWindowM'] * 2)
            high_ok = foot + y1 <= float(C[wu, 2].max()) + fit['topOverM']
            # and the whole scan, its top included, no higher than the land behind its face
            if high_ok and hland is not None:
                d0 = float(np.percentile(dd, fit['frontPercentile']))
                us = np.linspace(uc + x0, uc + x1, 9)
                ds = np.linspace(d0 - fit['behindM'], d0, 6)
                UU, DD = np.meshgrid(us, ds)
                pe = s[0] + UU * t[0] + DD * nm[0]
                pn = s[1] + UU * t[1] + DD * nm[1]
                behind = float(np.max(hland(pe.ravel(), pn.ravel())))
                high_ok = foot + p['size']['high'] * sc <= behind + fit['topOverM']
            if cover >= fit['minCover'] and spread <= limit and high_ok:
                best = (pid, nm.copy(), t, u, d, w, foot, uc, cover, spread, mirror, (x0, x1, y0, y1), sc, roll)
                break
        if best is None:
            tried[si] = True
            continue
        pid, nm, t, u, d, w, foot, uc, cover, spread, mirror, (x0, x1, y0, y1), sc, roll = best
        p = pieces[pid]
        # the lowest row reaches under the lowest wall it covers
        low = float(C[w, 2].min())
        if foot + y0 > low - 0.2 and foot + y0 - low < 3.0:
            foot = low - y0 - fit['footSinkM']
        d0 = float(np.percentile(d[w], fit['frontPercentile']))
        ahead = d0 + fit['proudM'] - p['front']['median'] * sc
        origin = s[:2] + t * uc + nm * ahead
        yaw = math.degrees(math.atan2(nm[0], -nm[1])) + float(rg.uniform(-1, 1)) * fit['yawJitterDeg']
        sh = fit['coverShrinkM']
        inside = (u >= uc + x0 + sh) & (u <= uc + x1 - sh) & (C[:, 2] >= foot + y0 + sh) & (C[:, 2] <= foot + y1 - sh)
        inside &= (d <= d0 + fit['coverBehindM']) & (d >= -fit['depthWindowM'] * 2)
        covered[I[inside]] = True
        covered[si] = True
        dist = float(min(math.hypot(origin[0] - e, origin[1] - n) for e, n in cams.values()))
        if p['kind'] == 'near':
            lod = 'near' if dist < recipe['nearLodM'] else 'mid'
        else:
            lod = 'mid' if dist < recipe['farLodM'] else 'far'
        placed.append(dict(id=pid, lod=lod, east=round(float(origin[0]), 3), north=round(float(origin[1]), 3),
                           up=round(float(foot), 3), yawDeg=round(yaw, 3), mirror=mirror, bed=int(bed), cover=round(cover, 3),
                           spreadM=round(spread, 2), camM=round(dist, 1), scale=round(sc, 3), rollDeg=round(roll, 2)))
        if len(placed) % 25 == 0:
            log(f'{len(placed)} pieces, {A0[covered].sum():.0f} of {A0.sum():.0f} m2 covered, seed {count}/{len(order)}')
    return placed, covered


# ---------------------------------------------------------------- writing

def usda(placed, pieces, place, kit_rel, info):
    used = sorted({(q['id'], q['lod']) for q in placed})
    out = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"',
           '    doc = "%s"' % info.replace('"', "'"), ')', '', 'class "_walls_kit"', '{']
    for pid, lod in used:
        p = pieces[pid]
        out += [f'    def Xform "{pid}_{lod}" (',
                f'        prepend references = @{kit_rel}/{p["file"]}@',
                f'        variants = {{', f'            string lod = "{lod}"', '        }', '    )', '    {']
        if p['kind'] == 'near' and lod == 'near':
            out += ['        over "rock"', '        {',
                    '            int primvars:karma:object:truedisplace = 0 (', '                interpolation = "constant"', '            )',
                    '        }']
        if (p['kind'] == 'near' and lod == 'near') or (p['kind'] == 'long' and lod == 'mid'):
            out += ['        over "Looks"', '        {', f'            over "{p["look"]}"', '            {',
                    '                token outputs:mtlx:displacement.connect = None', '            }', '        }']
        out += ['    }']
    out += ['}', '', 'def Xform "World"', '{', '    def Xform "Walls"', '    {', f'        def Xform "{place}" (', '            kind = "group"', '        )', '        {']
    for i, q in enumerate(placed):
        out += [f'            def Xform "p{i:04d}" (', '                instanceable = true',
                f'                prepend references = </_walls_kit/{q["id"]}_{q["lod"]}>',
                '                customData = {', f'                    int bed = {q["bed"]}', f'                    string piece = "{q["id"]}"',
                '                }', '            )', '            {',
                f'                double3 xformOp:translate = ({q["east"]:.3f}, {q["up"]:.3f}, {-q["north"]:.3f})',
                f'                float xformOp:rotateY = {q["yawDeg"]:.3f}',
                f'                float xformOp:rotateZ = {q.get("rollDeg", 0.0):.3f}',
                f'                float3 xformOp:scale = ({(-1 if q.get("mirror") else 1) * q.get("scale", 1.0):.4f}, {q.get("scale", 1.0):.4f}, {q.get("scale", 1.0):.4f})',
                '                uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY", "xformOp:rotateZ", "xformOp:scale"]',
                '            }']
    out += ['        }', '    }', '}', '']
    return '\n'.join(out)


def next_version(folder):
    os.makedirs(folder, exist_ok=True)
    vs = [int(n[1:]) for n in os.listdir(folder) if n.startswith('v') and n[1:].isdigit()]
    return 'v%03d' % (max(vs, default=0) + 1)


def replace_retry(src, dst):
    import time
    for _ in range(60):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            time.sleep(1)
    os.replace(src, dst)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--recipe', default=RECIPE)
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--dry', action='store_true', help='lay and report; publish nothing')
    ap.add_argument('--cache', action='store_true', help='reuse the steep samples of an earlier run on the same land (walls/work/lay_samples_*.npz)')
    ap.add_argument('--land', default=None, help='land folder under the master (else the recipe one)')
    ap.add_argument('--tile', default=None, help='which tile of the land''s heights.json (else the first)')
    ap.add_argument('--out', default=None, help='walls/<place> to publish into (else the recipe one)')
    ap.add_argument('--version', default=None, help='the version folder name (else the next free one); never one that exists')
    ap.add_argument('--point', action='append', default=[], help='another walls/<place> whose pointer and current.json are set to this version too')
    a = ap.parse_args(argv)
    r = json.load(open(a.recipe))
    r['land'] = a.land or r['land']
    r['out'] = a.out or r['out']
    r['tile'] = a.tile or r.get('tile')
    land = os.path.join(a.master, *r['land'].split('/'))
    mp = os.path.join(land_version_dir(land), 'meta.json')
    meta = json.load(open(mp)) if os.path.exists(mp) else {}
    tile = r.get('tile')
    stage = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json'))) if os.path.exists(
        os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json')) else json.load(
        open(os.path.join(a.master, 'walls', 'work', 'recipes', 'tatooine', 'stage.json')))
    cams = {k: tuple(stage['shots'][k]['eye'][:2]) for k in r.get('cameras', [])}
    if r.get('seedsFrom') == 'places':
        # a region: seeds nearest the named places first (planet/places.json, region metres)
        ts = json.load(open(os.path.join(land, 'heights.json')))['tiles']
        for q in json.load(open(os.path.join(a.master, 'planet', 'places.json')))['places']:
            if 'regionX' in q and any(t['x0'] <= q['regionX'] <= t['x0'] + t['size'] and t['z0'] <= q['regionZ'] <= t['z0'] + t['size'] for t in ts):
                cams[q['id']] = (q['regionX'], q['regionZ'])

    pieces = load_kit(a.master)
    for pid, p in pieces.items():
        log(f'{pid}: {p["kind"]}, rock {p["rect"]}, front z median {p["front"]["median"]:.2f} (p10 {p["front"]["p10"]:.2f}, p90 {p["front"]["p90"]:.2f})')
    cache = os.path.join(a.master, 'walls', 'work', f'lay_samples_{os.path.basename(land)}{"_" + tile if tile else ""}_{r["steepDeg"]}.npz')
    if a.cache and os.path.exists(cache):
        z = np.load(cache)
        S = {k: z[k] for k in ('C', 'N', 'A', 'B')}
        src = z['src']
    else:
        if wall_files(land):
            W, window = wall_samples(land, r['steepDeg'], r['voxelM'])
        else:
            W, window = dict(C=np.zeros((0, 3)), N=np.zeros((0, 3)), A=np.zeros(0), B=np.zeros(0)), None
        skips = [window] + r['heightfield'].get('skip', [])
        if tile == 'all':
            parts, held = [], []
            for t in json.load(open(os.path.join(land, 'heights.json')))['tiles']:
                # the first tile that holds a point wins, so each tile leaves out the ones before it
                parts.append(field_samples(land, 'tile', r['steepDeg'], skips + held, t['name']))
                held.append([t['x0'], t['z0'], t['x0'] + t['size'], t['z0'] + t['size']])
                log(f'{t["name"]}: {len(parts[-1]["A"])} steep samples')
            F = {k: np.concatenate([p[k] for p in parts]) for k in ('C', 'N', 'A', 'B')}
        else:
            F = field_samples(land, r['heightfield']['box'], r['steepDeg'], skips, tile)
        S = {k: np.concatenate([W[k], F[k]]) for k in ('C', 'N', 'A', 'B')}
        src = np.concatenate([np.zeros(len(W['A']), int), np.ones(len(F['A']), int)])
        np.savez(cache, src=src, **S)
    W = {'A': S['A'][src == 0]}
    F = {'A': S['A'][src == 1]}
    log(f'steep samples: walls {len(W["A"])} ({W["A"].sum():.0f} m2), 1 m land {len(F["A"])} ({F["A"].sum():.0f} m2)')
    placed, covered = lay(S, pieces, meta.get('beds', []), r, cams, land_sampler(land, tile))
    np.savez(os.path.join(a.master, 'walls', 'work', 'lay_result.npz'), covered=covered, C=S['C'], A=S['A'], src=src)
    json.dump(placed, open(os.path.join(a.master, 'walls', 'work', 'lay_result.json'), 'w'))
    share = float(S['A'][covered].sum() / S['A'].sum())
    by_src = {name: float(S['A'][covered & (src == i)].sum() / max(S['A'][src == i].sum(), 1e-9)) for i, name in enumerate(('walls', 'land'))}
    near = {k: float(S['A'][covered & (np.hypot(S['C'][:, 0] - e, S['C'][:, 1] - n) < 150)].sum() /
                     max(S['A'][np.hypot(S['C'][:, 0] - e, S['C'][:, 1] - n) < 150].sum(), 1e-9)) for k, (e, n) in cams.items()}
    counts = {}
    for q in placed:
        counts[f'{q["id"]} {q["lod"]}'] = counts.get(f'{q["id"]} {q["lod"]}', 0) + 1
    log(f'{len(placed)} pieces; steep area covered {share:.1%} (walls {by_src["walls"]:.1%}, 1 m land {by_src["land"]:.1%}); within 150 m: ' +
        ', '.join(f'{k} {v:.1%}' for k, v in near.items()))
    log(json.dumps(counts))
    if a.dry:
        return

    out_root = os.path.join(a.master, *r['out'].split('/'))
    ver = a.version or next_version(out_root)
    if os.path.exists(os.path.join(out_root, ver)):
        raise SystemExit(f'{out_root}/{ver} is published already')
    vdir = os.path.join(out_root, ver)
    os.makedirs(vdir)
    place = os.path.basename(out_root).replace('-', '_')
    kit_rel = os.path.relpath(os.path.join(a.master, 'walls', 'kit'), vdir).replace('\\', '/')
    info = f'scanned rock laid over {r["land"]} by walls_lay.py; {len(placed)} pieces; steep area covered {share:.1%}'
    with open(os.path.join(vdir, 'walls.usd'), 'w', newline='\n') as f:
        f.write(usda(placed, pieces, place, kit_rel, info))
    with open(os.path.join(vdir, 'layout.json'), 'w') as f:
        json.dump(dict(frame='east, north, up (foot) in metres, region frame; yaw about up, degrees, the piece front (+z) turned to the wall\'s outward normal',
                       pieces=placed), f, indent=0)
    ext = np.array([[q['east'], q['north'], q['up']] for q in placed])
    used = sorted({q['id'] for q in placed})
    m = dict(id=f'walls-{place}', version=ver, made=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
             land=r['land'], landId=meta.get('id'), script='scripts/houdini/world/walls/walls_lay.py',
             recipe='scripts/houdini/world/recipes/tatooine/walls.json', recipeValues=r,
             pieces=len(placed), counts=counts, steepAreaM2=round(float(S['A'].sum())), coveredShare=round(share, 4),
             coveredBySource=by_src, coveredWithin150mOfCamera=near,
             placesBounds=dict(east=[float(ext[:, 0].min()), float(ext[:, 0].max())], north=[float(ext[:, 1].min()), float(ext[:, 1].max())],
                               up=[float(ext[:, 2].min()), float(ext[:, 2].max())]),
             kit={pid: dict(version=pieces[pid]['version'], file='walls/kit/' + pieces[pid]['file'], rock=pieces[pid]['rock'],
                            trueSizeM=pieces[pid]['size'], measuredBoundsM=pieces[pid]['measured'], rockRectM=pieces[pid]['rect'],
                            frontZ=pieces[pid]['front']) for pid in used},
             scale='every piece at its scanned size (scale 1); sizes are the scans\' own, measured in walls/kit/<id>/<v>/meta.json',
             displacement='off on every piece (their meshes are finer than 0.25 m); relief from their normal maps',
             missing='land v2 wall meshes carry no bedHeight or jointDistance: rows follow the beds read from the per-point bed index, pieces end where the wall turns')
    json.dump(m, open(os.path.join(vdir, 'meta.json'), 'w'), indent=1)
    json.dump({pid: pieces[pid]['credit'] for pid in used}, open(os.path.join(vdir, 'credit.json'), 'w'), indent=1)
    ptr = os.path.join(out_root, 'walls.usd')
    with open(ptr + '.new', 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n'
                f'        @./{ver}/walls.usd@\n    ]\n)\n')
    replace_retry(ptr + '.new', ptr)
    cur = os.path.join(out_root, 'current.json')
    with open(cur + '.new', 'w') as f:
        json.dump(dict(version=ver, path=f'{ver}/walls.usd', land=r['land']), f)
    replace_retry(cur + '.new', cur)
    for other in a.point:
        od = os.path.join(a.master, *other.split('/'))
        os.makedirs(od, exist_ok=True)
        rel = os.path.relpath(os.path.join(vdir, 'walls.usd'), od).replace('\\', '/')
        with open(os.path.join(od, 'walls.usd.new'), 'w', newline='\n') as f:
            f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n'
                    f'        @./{rel}@\n    ]\n)\n')
        replace_retry(os.path.join(od, 'walls.usd.new'), os.path.join(od, 'walls.usd'))
        with open(os.path.join(od, 'current.json.new'), 'w') as f:
            json.dump(dict(version=ver, path=rel, land=r['land'], placedFor=r['out']), f)
        replace_retry(os.path.join(od, 'current.json.new'), os.path.join(od, 'current.json'))
        log(f'{other} points at {rel}')
    log(f'published {vdir}')


if __name__ == '__main__':
    main()
