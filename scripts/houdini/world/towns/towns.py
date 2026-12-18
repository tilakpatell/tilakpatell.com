"""Tatooine's other towns: a layout on flat ground and one USD per town, from recipes/tatooine/towns.json.

    python towns.py mos_espa [anchorhead ...]        (usd-core is enough: town/work/towns/venv)

Writes town/<id>/v00N/<id>.usd (ground, one PointInstancer of the kit, the gate camera), layout.json (every building
and prop, the streets, the crater and pits for the land lane), meta.json, then the pointer town/<id>/<id>.usd and
current.json. Frame: x east, z north (as planet/places.json and the placement lane), y up, metres, the town's centre
at the origin; tat-placement-region seats it at places.json's regionX/regionZ.

The kit is the Mos Eisley hero models (town/hero), the film models (models/), and the towns' own Meshy buildings
(town/kit, kit.py). Plastered models carry a 'tone' multiply: each town sets it to its own plaster, in a few variants,
so the same house reads peach in Mos Espa and white in Anchorhead.
"""
import datetime
import json
import math
import os
import sys

import numpy as np
from PIL import Image
from pxr import Gf, Kind, Sdf, Usd, UsdGeom, UsdShade, Vt

MASTER = 'C:/Users/tilak/tatooine-master'
HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'towns.json')
WORK = f'{MASTER}/town/work/towns'
F = Sdf.ValueTypeNames
RAWTEX = f'{MASTER}/models/_bucket/raw/textures/tatooine'


def current(folder):
    return json.load(open(f'{folder}/current.json'))['version']


def asset_file(name, spec):
    if spec['from'] == 'hero':
        return f'{MASTER}/town/hero/{current(MASTER + "/town/hero")}/{name}.usd'
    if spec['from'] == 'models':
        return f'{MASTER}/models/{name}/{name}.usd'
    return f'{MASTER}/town/kit/{name}/{name}.usd'


def asset_means(name, spec, path):
    """material name -> albedo linear mean, for the tone gain"""
    d = os.path.dirname(path)
    if spec['from'] == 'hero':
        m = json.load(open(f'{d}/meta.json'))['models'].get(name, {})
        return {k: v['mean'] for k, v in (m.get('tone') or {}).items()}
    if spec['from'] == 'kit':
        return json.load(open(f'{d}/{current(d)}/meta.json')).get('albedo_linear_mean', {})
    return {}


_bounds = None


def bounds(path):
    """(min xyz, max xyz) of the asset at its own origin, cached by file time"""
    global _bounds
    bf = f'{WORK}/bounds.json'
    if _bounds is None:
        _bounds = json.load(open(bf)) if os.path.exists(bf) else {}
    real = path
    if os.path.exists(os.path.join(os.path.dirname(path), 'current.json')):
        real = os.path.join(os.path.dirname(path), current(os.path.dirname(path)), os.path.basename(path))
    key = f'{path}|{os.path.getmtime(real) if os.path.exists(real) else 0}'
    if key not in _bounds:
        st = Usd.Stage.Open(path)
        bc = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render'], useExtentsHint=False)
        r = bc.ComputeWorldBound(st.GetDefaultPrim()).ComputeAlignedRange()
        _bounds[key] = [list(r.GetMin()), list(r.GetMax())]
        os.makedirs(WORK, exist_ok=True)
        json.dump(_bounds, open(bf, 'w'), indent=0)
    lo, hi = _bounds[key]
    return np.array(lo), np.array(hi)


def rot(yaw):
    """yaw in degrees about +Y; the model's +Z goes to bearing yaw (x east, z north)"""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    return c, s


class Grid:
    """1 m occupancy over the town: streets and things kept apart"""

    def __init__(self, ext, res=1.0):
        self.x0, self.z0, self.x1, self.z1 = ext
        self.r = res
        self.nx, self.nz = int((self.x1 - self.x0) / res) + 1, int((self.z1 - self.z0) / res) + 1
        self.street = np.zeros((self.nz, self.nx), bool)
        self.occ = np.zeros((self.nz, self.nx), bool)
        xs = self.x0 + (np.arange(self.nx) + 0.5) * res
        zs = self.z0 + (np.arange(self.nz) + 0.5) * res
        self.xs, self.zs = xs, zs

    def window(self, xa, za, xb, zb):
        i0 = max(0, int((xa - self.x0) / self.r)); i1 = min(self.nx, int((xb - self.x0) / self.r) + 2)
        j0 = max(0, int((za - self.z0) / self.r)); j1 = min(self.nz, int((zb - self.z0) / self.r) + 2)
        return i0, i1, j0, j1

    def rect(self, x, z, yaw, lo, hi, m):
        c, s = rot(yaw)
        cx = [lo[0] - m, hi[0] + m]; cz = [lo[2] - m, hi[2] + m]
        corners = [(x + a * c + b * s, z - a * s + b * c) for a in cx for b in cz]
        X = [p[0] for p in corners]; Z = [p[1] for p in corners]
        i0, i1, j0, j1 = self.window(min(X), min(Z), max(X), max(Z))
        if i0 >= i1 or j0 >= j1:
            return None
        gx, gz = np.meshgrid(self.xs[i0:i1] - x, self.zs[j0:j1] - z)
        lx = gx * c - gz * s
        lz = gx * s + gz * c
        msk = (lx >= cx[0]) & (lx <= cx[1]) & (lz >= cz[0]) & (lz <= cz[1])
        return (j0, j1, i0, i1), msk

    def inside(self, x, z, yaw, lo, hi):
        c, s = rot(yaw)
        for a in (lo[0], hi[0]):
            for b in (lo[2], hi[2]):
                px, pz = x + a * c + b * s, z - a * s + b * c
                if not (self.x0 <= px <= self.x1 and self.z0 <= pz <= self.z1):
                    return False
        return True

    def free(self, x, z, yaw, lo, hi, m, streets=True):
        if not self.inside(x, z, yaw, lo, hi):
            return False
        r = self.rect(x, z, yaw, lo, hi, m)
        if r is None:
            return False
        (j0, j1, i0, i1), msk = r
        bad = self.occ[j0:j1, i0:i1]
        if streets:
            bad = bad | self.street[j0:j1, i0:i1]
        return not (bad & msk).any()

    def stamp(self, x, z, yaw, lo, hi, m=0.0):
        r = self.rect(x, z, yaw, lo, hi, m)
        if r is not None:
            (j0, j1, i0, i1), msk = r
            self.occ[j0:j1, i0:i1] |= msk

    def stamp_line(self, pts, w):
        for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
            i0, i1, j0, j1 = self.window(min(ax, bx) - w, min(az, bz) - w, max(ax, bx) + w, max(az, bz) + w)
            if i0 >= i1 or j0 >= j1:
                continue
            gx, gz = np.meshgrid(self.xs[i0:i1], self.zs[j0:j1])
            dx, dz = bx - ax, bz - az
            L2 = max(dx * dx + dz * dz, 1e-9)
            t = np.clip(((gx - ax) * dx + (gz - az) * dz) / L2, 0, 1)
            d = np.hypot(gx - (ax + t * dx), gz - (az + t * dz))
            self.street[j0:j1, i0:i1] |= d <= w / 2

    def stamp_disc(self, cx, cz, r):
        i0, i1, j0, j1 = self.window(cx - r, cz - r, cx + r, cz + r)
        gx, gz = np.meshgrid(self.xs[i0:i1], self.zs[j0:j1])
        self.street[j0:j1, i0:i1] |= np.hypot(gx - cx, gz - cz) <= r


def street_polylines(T):
    out = []
    for s in T.get('streets', []):
        if 'ring' in s:
            cx, cz, r = s['ring']
            n = max(24, int(2 * math.pi * r / 3))
            pts = [(cx + r * math.sin(a), cz + r * math.cos(a)) for a in np.linspace(0, 2 * math.pi, n + 1)]
            out.append(dict(s, pts=pts))
        elif 'radial' in s:
            cx, cz = s['radial']
            for b in s['bearings']:
                sb, cb = math.sin(math.radians(b)), math.cos(math.radians(b))
                out.append(dict(s, pts=[(cx + s['r'][0] * sb, cz + s['r'][0] * cb), (cx + s['r'][1] * sb, cz + s['r'][1] * cb)], bearing=b))
        else:
            out.append(dict(s, pts=[tuple(p) for p in s['pts']]))
    return out


def alleys(Z, rng):
    """the zone's own lanes: for round zones, broken rings and radial links; for boxes, a turned, broken grid. Points
    are jittered so no lane is ruler-straight; 'breaks' is the share of lane pieces left out (closed blocks, yards)."""
    A = Z['alleys']
    out = []
    jit = A.get('jitter', 2.5)
    wid = lambda: float(rng.uniform(*A['w']))

    def keep(x, z):
        return in_zone(Z, x, z) and rng.random() > A.get('breaks', 0.25) * (1 + A.get('ragged', 0) * edge(x, z))

    def edge(x, z):
        c = Z.get('circle', Z.get('annulus'))
        if c is None:
            return 0.0
        return max(0.0, (math.hypot(x - c[0], z - c[1]) - 0.6 * c[-1]) / (0.4 * c[-1]))
    if 'box' not in Z:
        c = Z.get('circle', Z.get('annulus'))
        cx, cz = c[0], c[1]
        r0 = c[2] if 'annulus' in Z else 30.0
        r1 = c[-1]
        r = r0 + rng.uniform(*A['pitch']) / 2
        while r < r1:
            n = max(12, int(2 * math.pi * r / 6))
            a0 = rng.uniform(0, 2 * math.pi)
            ang = a0 + np.linspace(0, 2 * math.pi, n + 1)
            rr = r + np.cumsum(rng.normal(0, 0.6, n + 1))
            pts = [(cx + q * math.sin(a), cz + q * math.cos(a)) for a, q in zip(ang, rr)]
            piece = int(rng.uniform(5, 12))
            for i in range(0, n, piece):
                seg = pts[i:i + piece + 1]
                if len(seg) > 1 and keep(*seg[len(seg) // 2]):
                    out.append(dict(kind='alley', w=wid(), pts=seg))
            # radial links out to the next ring
            p = rng.uniform(*A['pitch'])
            k = int(2 * math.pi * r / rng.uniform(*A['pitch']))
            for a in a0 + np.sort(rng.uniform(0, 2 * math.pi, k)):
                q = [(cx + (r + t) * math.sin(a + rng.normal(0, 0.01)) + rng.normal(0, jit / 3), cz + (r + t) * math.cos(a) + rng.normal(0, jit / 3)) for t in np.linspace(0, p, 4)]
                if keep(*q[1]):
                    out.append(dict(kind='alley', w=wid(), pts=q))
            r += p
    else:
        x0, z0, x1, z1 = Z['box']
        th = math.radians(Z.get('angle', 0))
        c, s = math.cos(th), math.sin(th)
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        h = max(x1 - x0, z1 - z0)
        for axis in (0, 1):
            t = -h / 2 + rng.uniform(0, 10)
            while t < h / 2:
                us = np.linspace(-h / 2, h / 2, int(h / 8) + 1)
                off = t + np.cumsum(rng.normal(0, 0.5, len(us)))
                pts = [((u, o) if axis == 0 else (o, u)) for u, o in zip(us, off)]
                pts = [(cx + a * c + b * s, cz - a * s + b * c) for a, b in pts]
                piece = int(rng.uniform(4, 9))
                for i in range(0, len(pts) - 1, piece):
                    seg = pts[i:i + piece + 1]
                    if len(seg) > 1 and keep(*seg[len(seg) // 2]):
                        out.append(dict(kind='alley', w=wid(), pts=seg))
                t += rng.uniform(*A['pitch'])
    return out


def walk(pts, step_fn, rng):
    """yield (point, unit tangent) along a polyline, advancing by step_fn()"""
    seg = [(np.array(a, float), np.array(b, float)) for a, b in zip(pts[:-1], pts[1:])]
    lens = [np.linalg.norm(b - a) for a, b in seg]
    total = sum(lens)
    s = rng.uniform(0, 4)
    while s < total:
        acc = 0
        for (a, b), L in zip(seg, lens):
            if acc + L >= s:
                t = (b - a) / max(L, 1e-9)
                yield a + t * (s - acc), t
                break
            acc += L
        s += step_fn()


def in_zone(z, x, y):
    if 'circle' in z:
        cx, cz, r = z['circle']
        return math.hypot(x - cx, y - cz) <= r
    if 'annulus' in z:
        cx, cz, r0, r1 = z['annulus']
        return r0 <= math.hypot(x - cx, y - cz) <= r1
    x0, z0, x1, z1 = z['box']
    return x0 <= x <= x1 and z0 <= y <= z1


def zone_area(z):
    if 'circle' in z:
        return math.pi * z['circle'][2] ** 2
    if 'annulus' in z:
        return math.pi * (z['annulus'][3] ** 2 - z['annulus'][2] ** 2)
    x0, z0, x1, z1 = z['box']
    return (x1 - x0) * (z1 - z0)


def zone_box(z):
    if 'circle' in z:
        cx, cz, r = z['circle']
        return cx - r, cz - r, cx + r, cz + r
    if 'annulus' in z:
        cx, cz, _, r = z['annulus']
        return cx - r, cz - r, cx + r, cz + r
    return tuple(z['box'])


def pick(mix, rng):
    ks = list(mix)
    w = np.array([mix[k] for k in ks], float)
    return ks[int(rng.choice(len(ks), p=w / w.sum()))]


def layout(tid, T, A, rng):
    G = Grid(T['extent'])
    streets = street_polylines(T)
    for Z in T.get('zones', []):
        if 'alleys' in Z:
            la = alleys(Z, rng)
            for s in la:
                s['zone'] = Z['name']
            streets += la
    for s in streets:
        G.stamp_line(s['pts'], s['w'])
    for cx, cz, r in T.get('plazas', []):
        G.stamp_disc(cx, cz, r)
    placed = []
    bnd = {n: bounds(A[n]['file']) for n in A}
    caps = T.get('caps', {})
    n_of = {}

    def put(asset, x, z, yaw, role, m=0.6, streets_ok=False, force=False):
        lo, hi = bnd[asset]
        if not force and n_of.get(asset, 0) >= caps.get(asset, 10 ** 9):
            return False
        n_of[asset] = n_of.get(asset, 0) + 1 if force else n_of.get(asset, 0)
        if not force and not G.free(x, z, yaw, lo, hi, m, streets=not streets_ok):
            return False
        G.stamp(x, z, yaw, lo, hi, 0.3)
        if not force:
            n_of[asset] = n_of.get(asset, 0) + 1
        placed.append(dict(asset=asset, x=round(float(x), 3), z=round(float(z), 3), yaw=round(float(yaw) % 360, 2), role=role))
        return True

    for L in T.get('landmarks', []):
        if not put(L['asset'], *L['at'], L['facing'], 'landmark', m=0.0, force=True):
            print('landmark not placed', L, flush=True)
    for B in T.get('builders', []):
        k = B['kind']
        if k == 'bays':
            for x, z in B['at']:
                put(B['asset'], x, z, rng.uniform(0, 360), 'docking bay', force=True)
        elif k == 'arena':
            cx, cz = B['centre']
            Lh, tw = B['length'] / 2, B['track_w']
            G.stamp_line([(cx - Lh - 80, cz), (cx + Lh + 80, cz)], tw)
            lo, hi = bnd['arena_stand']
            sw, sd = hi[0] - lo[0], hi[2] - lo[2]
            n = int(B['length'] // sw)
            for i in range(n):
                x = cx - Lh + (i + 0.5) * sw
                put('arena_stand', x, cz + tw / 2 + hi[2], 180, 'arena north stand', force=True)
                put('arena_stand', x, cz - tw / 2 - hi[2], 0, 'arena south stand', force=True)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    put('arena_tower', cx + sx * (Lh + 7), cz + sz * (tw / 2 + 7), 0, 'arena viewing tower', force=True)
            put('arena_bridge', cx + Lh * 0.35, cz, 90, 'arena start and finish bridge', force=True)
            hl, hh = bnd['pit_hangar']
            hw = hh[0] - hl[0]
            for i in range(20):
                x = cx - Lh + 20 + i * (hw + 8)
                if x > cx + Lh:
                    break
                put('pit_hangar', x, cz - tw / 2 - sd - 12 - hh[2], 0, 'arena pit hangar', force=True)
        elif k == 'rows':
            x0, z0, x1, z1 = B['box']
            px, pz = B['pitch']
            for z in np.arange(z0 + pz / 2, z1, pz):
                for x in np.arange(x0 + px / 2, x1, px):
                    j = B.get('jitter', 0)
                    put(B['asset'], x + rng.uniform(-j, j), z + rng.uniform(-j, j), B['facing'] + rng.choice([0, 180]) + rng.uniform(-3, 3), 'slave quarters row', m=0.3)
        elif k == 'wall_ring':
            cx, cz = B['centre']
            lo, hi = bnd[B['asset']]
            seg = hi[0] - lo[0]
            n = int(2 * math.pi * B['r'] / seg)
            gb, gw = B.get('gate', [None, 0])
            for i in range(n):
                b = 360.0 * (i + 0.5) / n
                if gb is not None and abs(((b - gb + 180) % 360) - 180) * math.pi / 180 * B['r'] < gw / 2 + seg / 2:
                    continue
                x, z = cx + B['r'] * math.sin(math.radians(b)), cz + B['r'] * math.cos(math.radians(b))
                put(B['asset'], x, z, b, 'town wall', force=True)
        elif k == 'ring_scatter':
            c = 0
            for _ in range(B['count'] * 20):
                if c >= B['count']:
                    break
                r = rng.uniform(*B['r'])
                a = rng.uniform(0, 2 * math.pi)
                c += put(pick(B['mix'], rng), r * math.sin(a), r * math.cos(a), rng.uniform(0, 360), 'vaporator', m=1.0)
    # houses: first along the streets (front lots facing them), then the blocks behind
    for Z in T.get('zones', []):
        area = zone_area(Z)
        used, count = 0.0, 0
        cap = Z.get('max', 10 ** 9)

        def add(asset, x, z, yaw):
            nonlocal used, count
            lo, hi = bnd[asset]
            if count >= cap or not in_zone(Z, x, z):
                return False
            if put(asset, x, z, yaw, Z['name'], m=rng.uniform(0.15, 0.8)):
                used += (hi[0] - lo[0]) * (hi[2] - lo[2])
                count += 1
                return True
            return False
        if Z.get('front'):
            cands = []
            order = [s for s in streets if not s.get('no_front')]
            order = [order[i] for i in rng.permutation(len(order))]
            for s in order:
                for side in rng.permutation([-1, 1]):
                    nxt = [pick(Z['mix'], rng)]

                    def step():
                        lo, hi = bnd[nxt[0]]
                        w = hi[0] - lo[0]
                        nxt[0] = pick(Z['mix'], rng)
                        return w + rng.uniform(0.1, 2.0)
                    for p, t in walk(s['pts'], step, rng):
                        asset = nxt[0]
                        lo, hi = bnd[asset]
                        nrm = np.array([-t[1], t[0]]) * side       # toward this side
                        f = -nrm                                    # the house faces the street
                        yaw = math.degrees(math.atan2(f[0], f[1])) + rng.uniform(-4, 4)
                        cands.append((asset, p, t, nrm, yaw, s['w']))
            # nearest the centre first (with some scatter), so a capped town gathers round its middle
            key = [math.hypot(*c[1]) + rng.uniform(0, 80) for c in cands]
            for i in np.argsort(key):
                asset, p, t, nrm, yaw, sw = cands[i]
                hi = bnd[asset][1]
                for k in range(3):
                    o = p + nrm * (sw / 2 + rng.uniform(*Z['setback']) * (1 - k / 3) + hi[2]) + t * rng.uniform(-1.5, 1.5) * k
                    if add(asset, o[0], o[1], yaw):
                        break
        x0, z0, x1, z1 = zone_box(Z)
        tries = 0
        while used < Z['cover'] * area and count < cap and tries < 250000:
            tries += 1
            x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
            if not in_zone(Z, x, z):
                continue
            if 'box' in Z:
                yaw = rng.choice([0, 90, 180, 270]) + rng.uniform(-6, 6)
            else:
                c = Z.get('circle', Z.get('annulus'))
                yaw = math.degrees(math.atan2(x - c[0], z - c[1])) + rng.choice([0, 180, 90, -90]) + rng.uniform(-8, 8)
            add(pick(Z['mix'], rng), x, z, yaw)
        print(f'{tid} zone {Z["name"]}: {count} buildings, cover {used / area:.2f}', flush=True)
    # street things, in the street's edge, kept off each other only
    for P in T.get('street_props', []):
        for s in streets:
            if s['kind'] != P['on']:
                continue
            for side in (-1, 1):
                for p, t in walk(s['pts'], lambda: rng.uniform(*P['every']), rng):
                    asset = pick(P['mix'], rng)
                    lo, hi = bnd[asset]
                    nrm = np.array([-t[1], t[0]]) * side
                    yaw = math.degrees(math.atan2(-nrm[0], -nrm[1])) + rng.uniform(-10, 10)
                    o = p + nrm * (s['w'] / 2 - P['offset'] - hi[2])
                    put(asset, o[0], o[1], yaw, 'street ' + s['kind'], m=0.5, streets_ok=True)
    return placed, streets


def tone_target(T, k):
    rg, bg = T['plaster']['chroma']
    g = T['plaster']['lum'] / (0.2126 * rg + 0.7152 + 0.0722 * bg)
    v = T['variants'][k]
    return np.array([rg * g * v[0], g * v[1], bg * g * v[2]])


def ground_maps(setname):
    d = f'{MASTER}/town/kit/_ground/{setname}'
    if not os.path.exists(f'{d}/orm.png'):
        os.makedirs(d, exist_ok=True)
        Image.open(f'{RAWTEX}/{setname}/color.webp').convert('RGB').save(f'{d}/albedo.jpg', quality=95, subsampling=0)
        Image.open(f'{RAWTEX}/{setname}/normal.webp').convert('RGB').save(f'{d}/normal.png', compress_level=3)
        Image.open(f'{RAWTEX}/{setname}/arm.webp').convert('RGB').save(f'{d}/orm.png', compress_level=3)
    return d


def write_ground(st, path, T, out):
    g = T['ground']
    d = ground_maps(g['set'])
    rel = os.path.relpath(d, out).replace('\\', '/')
    h = g['size_m'] / 2
    n = 64
    xs = np.linspace(-h, h, n + 1)
    X, Z = np.meshgrid(xs, xs)
    P = np.stack([X.ravel(), np.zeros(X.size), Z.ravel()], 1).astype(np.float32)
    idx = []
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            idx += [a, a + n + 1, a + n + 2, a + 1]
    me = UsdGeom.Mesh.Define(st, path)
    me.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    me.CreateFaceVertexCountsAttr(Vt.IntArray([4] * (n * n)))
    me.CreateFaceVertexIndicesAttr(Vt.IntArray(idx))
    me.CreateSubdivisionSchemeAttr('none')
    me.CreateExtentAttr([Gf.Vec3f(-h, 0, -h), Gf.Vec3f(h, 0, h)])
    uv = (P[:, [0, 2]] / g['tile_m']).astype(np.float32)
    UsdGeom.PrimvarsAPI(me).CreatePrimvar('st', F.TexCoord2fArray, 'vertex').Set(Vt.Vec2fArray.FromNumpy(uv))
    me.GetPrim().SetCustomDataByKey('tat', dict(standIn='flat stand-in ground for the gate frame; tat-placement-region seats the town on the land and leaves this out'))
    mp = path + '_look'
    M = UsdShade.Material.Define(st, mp)
    ss = UsdShade.Shader.Define(st, mp + '/surface')
    ss.SetShaderId('ND_standard_surface_surfaceshader')
    ss.CreateInput('base', F.Float).Set(1.0)

    def img(nm, fn, id_, cs):
        s = UsdShade.Shader.Define(st, f'{mp}/{nm}')
        s.SetShaderId(id_)
        a = s.CreateInput('file', F.Asset)
        a.Set(Sdf.AssetPath(f'{rel}/{fn}'))
        a.GetAttr().SetColorSpace(cs)
        u = UsdShade.Shader.Define(st, f'{mp}/{nm}_uv')
        u.SetShaderId('ND_geompropvalue_vector2')
        u.CreateInput('geomprop', F.String).Set('st')
        s.CreateInput('texcoord', F.Float2).ConnectToSource(u.ConnectableAPI(), 'out')
        return s
    a = img('albedo', 'albedo.jpg', 'ND_image_color3', 'sRGB')
    ss.CreateInput('base_color', F.Color3f).ConnectToSource(a.ConnectableAPI(), 'out')
    o = img('orm', 'orm.png', 'ND_image_color3', 'raw')
    sp = UsdShade.Shader.Define(st, mp + '/orm_split')
    sp.SetShaderId('ND_separate3_color3')
    sp.CreateInput('in', F.Color3f).ConnectToSource(o.ConnectableAPI(), 'out')
    ss.CreateInput('specular_roughness', F.Float).ConnectToSource(sp.ConnectableAPI(), 'outg')
    ss.CreateInput('metalness', F.Float).Set(0.0)
    nn_ = img('normal', 'normal.png', 'ND_image_vector3', 'raw')
    nm = UsdShade.Shader.Define(st, mp + '/normalmap')
    nm.SetShaderId('ND_normalmap')
    nm.CreateInput('in', F.Float3).ConnectToSource(nn_.ConnectableAPI(), 'out')
    ss.CreateInput('normal', F.Float3).ConnectToSource(nm.ConnectableAPI(), 'out')
    M.CreateSurfaceOutput('mtlx').ConnectToSource(ss.ConnectableAPI(), 'out')
    ps = UsdShade.Shader.Define(st, mp + '/preview')
    ps.CreateIdAttr('UsdPreviewSurface')
    rd = UsdShade.Shader.Define(st, mp + '/pv_uv')
    rd.CreateIdAttr('UsdPrimvarReader_float2')
    rd.CreateInput('varname', F.Token).Set('st')
    t = UsdShade.Shader.Define(st, mp + '/pv_albedo')
    t.CreateIdAttr('UsdUVTexture')
    t.CreateInput('file', F.Asset).Set(Sdf.AssetPath(f'{rel}/albedo.jpg'))
    t.CreateInput('st', F.Float2).ConnectToSource(rd.ConnectableAPI(), 'result')
    ps.CreateInput('diffuseColor', F.Color3f).ConnectToSource(t.ConnectableAPI(), 'rgb')
    ps.CreateInput('roughness', F.Float).Set(0.9)
    M.CreateSurfaceOutput().ConnectToSource(ps.ConnectableAPI(), 'surface')
    UsdShade.MaterialBindingAPI.Apply(me.GetPrim()).Bind(M)


def write_camera(st, path, C):
    cam = UsdGeom.Camera.Define(st, path)
    eye, look = np.array(C['eye'], float), np.array(C['look'], float)
    f = look - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    M = Gf.Matrix4d(r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, -f[0], -f[1], -f[2], 0, eye[0], eye[1], eye[2], 1)
    cam.AddTransformOp().Set(M)
    cam.CreateFocalLengthAttr(C['mm'])
    cam.CreateHorizontalApertureAttr(36.0)
    cam.CreateVerticalApertureAttr(36.0 * 9 / 16)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 30000))
    cam.GetPrim().SetCustomDataByKey('tat', dict(eye=C['eye'], look=C['look'], mm=C['mm']))


def next_version(folder):
    os.makedirs(folder, exist_ok=True)
    vs = sorted(d for d in os.listdir(folder) if d.startswith('v') and d[1:].isdigit())
    return 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))


def build(tid, R, seed=7):
    T = R['towns'][tid]
    rng = np.random.default_rng(seed)
    used = set(L['asset'] for L in T.get('landmarks', []))
    for B in T.get('builders', []):
        used |= {B['asset']} if 'asset' in B else set(B.get('mix', {}))
        if B['kind'] == 'arena':
            used |= {'arena_stand', 'arena_tower', 'arena_bridge', 'pit_hangar'}
    for Z in T.get('zones', []) + T.get('street_props', []):
        used |= set(Z['mix'])
    A, missing = {}, []
    for n in sorted(used):
        f = asset_file(n, R['assets'][n])
        if os.path.exists(f):
            A[n] = dict(R['assets'][n], file=f)
        else:
            missing.append(n)
    if missing:
        print(tid, 'kit not ready, left out:', missing, flush=True)
    T = prune(T, set(A))
    placed, streets = layout(tid, T, A, rng)
    folder = f'{MASTER}/town/{tid}'
    v = next_version(folder)
    out = f'{folder}/{v}'
    os.makedirs(out, exist_ok=True)
    usd = f'{out}/{tid}.usd'
    st = Usd.Stage.CreateNew(usd)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    world = UsdGeom.Xform.Define(st, '/World')
    st.SetDefaultPrim(world.GetPrim())
    places = {p['id']: p for p in json.load(open(f'{MASTER}/planet/places.json'))['places']}
    pl = places.get(T['place'], {})
    root = UsdGeom.Xform.Define(st, f'/World/{tid}')
    Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.assembly)
    cd = dict(town=T['name'], place=T['place'], regionX=pl.get('regionX'), regionZ=pl.get('regionZ'),
              frame='x east, z north, y up, metres; the town centre at the origin', layout='layout.json')
    root.GetPrim().SetCustomDataByKey('tat', {k: v for k, v in cd.items() if v is not None})
    write_ground(st, f'/World/{tid}/Ground', T, out)
    # the kit: one PointInstancer, prototypes per (asset, plaster variant)
    pi = UsdGeom.PointInstancer.Define(st, f'/World/{tid}/Kit')
    UsdGeom.Scope.Define(st, f'/World/{tid}/Kit/Prototypes')
    protos, index = [], {}
    nvar = len(T['variants'])
    for p in placed:
        means = A[p['asset']].setdefault('means', asset_means(p['asset'], A[p['asset']], A[p['asset']]['file']))
        k = int(rng.integers(nvar)) if means else 0
        p['variant'] = k
        key = (p['asset'], k)
        if key not in index:
            pp = f'/World/{tid}/Kit/Prototypes/{p["asset"]}_{k}'
            pr = st.DefinePrim(pp, 'Xform')
            pr.GetReferences().AddReference(os.path.relpath(A[p['asset']]['file'], out).replace('\\', '/'))
            index[key] = len(protos)
            protos.append(pp)
            if means:
                tgt = tone_target(T, k)
                for prim in Usd.PrimRange(pr):
                    if prim.GetName() == 'tone' and prim.GetTypeName() == 'Shader':
                        mat = prim.GetParent().GetName()
                        if mat not in means:
                            continue
                        gain = np.clip(tgt / np.maximum(np.array(means[mat]), 1e-4), 0.25, 4.0)
                        UsdShade.Shader(prim).GetInput('in2').Set(Gf.Vec3f(*[float(x) for x in gain]))
                        pv = UsdShade.Shader(prim.GetParent().GetChild('pv_albedo'))
                        if pv:
                            pv.CreateInput('scale', F.Float4).Set(Gf.Vec4f(*[float(x) for x in gain], 1.0))
                        dust = UsdShade.Shader(prim.GetParent().GetChild('dust'))
                        if dust:
                            dust.GetInput('fg').Set(Gf.Vec3f(*T['dust']))
        p['proto'] = index[key]
    pi.CreatePrototypesRel().SetTargets([Sdf.Path(x) for x in protos])
    pi.CreateProtoIndicesAttr(Vt.IntArray([p['proto'] for p in placed]))
    pi.CreatePositionsAttr(Vt.Vec3fArray([Gf.Vec3f(p['x'], 0.0, p['z']) for p in placed]))
    pi.CreateOrientationsAttr(Vt.QuathArray([Gf.Quath(math.cos(math.radians(p['yaw']) / 2), 0, math.sin(math.radians(p['yaw']) / 2), 0) for p in placed]))
    write_camera(st, '/World/Cameras/gate', T['camera'])
    st.GetRootLayer().Save()
    counts = {}
    for p in placed:
        counts[p['asset']] = counts.get(p['asset'], 0) + 1
    lay = dict(town=tid, name=T['name'], place=T['place'], regionX=pl.get('regionX'), regionZ=pl.get('regionZ'),
               frame='x east, z north, y up, metres; centre at the origin; yaw in degrees about +Y, the model\'s +Z to that bearing',
               extent=T['extent'], character=T['character'], sources=T['sources'], notes=T.get('notes', []),
               streets=[dict(kind=s['kind'], w=s['w'], pts=[[round(float(a), 2), round(float(b), 2)] for a, b in s['pts']]) for s in streets],
               plazas=T.get('plazas', []), counts=counts, missing_kit=missing,
               things=[{k: p[k] for k in ('asset', 'variant', 'x', 'z', 'yaw', 'role')} for p in placed],
               files={n: os.path.relpath(A[n]['file'], MASTER).replace('\\', '/') for n in A})
    json.dump(lay, open(f'{out}/layout.json', 'w'), indent=0)
    meta = dict(town=tid, version=v, usd=f'{tid}.usd', made=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
                things=len(placed), counts=counts, prototypes=len(protos), missing_kit=missing, seed=seed,
                tool='scripts/houdini/world/towns/towns.py with recipes/tatooine/towns.json', plaster=T['plaster'])
    json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1)
    ptr = f'{folder}/{tid}.usd'
    with open(ptr + '.tmp', 'w', newline='\n') as f:
        f.write(f'#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [@./{v}/{tid}.usd@]\n)\n')
    os.replace(ptr + '.tmp', ptr)
    json.dump(dict(version=v, path=f'{v}/'), open(f'{folder}/current.json.tmp', 'w'), indent=1)
    os.replace(f'{folder}/current.json.tmp', f'{folder}/current.json')
    print(tid, v, len(placed), 'things', counts, flush=True)
    return out


def prune(T, have):
    """the recipe without what the kit lacks yet"""
    T = json.loads(json.dumps(T))
    T['landmarks'] = [L for L in T.get('landmarks', []) if L['asset'] in have]
    bs = []
    for B in T.get('builders', []):
        if B['kind'] == 'arena' and not {'arena_stand', 'arena_tower', 'arena_bridge', 'pit_hangar'} <= have:
            continue
        if 'asset' in B and B['asset'] not in have:
            continue
        if 'mix' in B:
            B['mix'] = {k: w for k, w in B['mix'].items() if k in have}
            if not B['mix']:
                continue
        bs.append(B)
    T['builders'] = bs
    for key in ('zones', 'street_props'):
        keep = []
        for Z in T.get(key, []):
            Z['mix'] = {k: w for k, w in Z['mix'].items() if k in have}
            if Z['mix']:
                keep.append(Z)
        T[key] = keep
    return T


if __name__ == '__main__':
    R = json.load(open(RECIPE, encoding='utf-8'))
    for t in sys.argv[1:]:
        build(t, R)
