"""Mos Eisley set on the land: houses, things and people from town/plan.json, things.json, people.json.

    python town.py OUT_DIR

Plan frame (x east, n north from the middle of the first district) goes to the region by plan.origin.
Every house is set at its true plan footprint and height; its floor is the highest ground under its
footprint less 0.1 m, so nothing floats, and a footing box runs from just under the floor down to the
lowest ground under it less 0.3 m, so nothing hangs. The model houses of town/houses (359 of 3,893) are
kept as the town lane made them; the rest are proxies in the footprint's true size (an oriented
rectangle when the plan is near one, the exact extruded footprint when it is not). Writes
OUT_DIR/town.npz and town.json for town_usd.py. Heights come from ground.py: re-run when land/region lands.
"""
import json
import os
import re
import sys

import numpy as np
from scipy.spatial import ConvexHull

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ground import Ground, ROOT  # noqa: E402

TOWN = os.path.join(ROOT, 'town')
SEED = 1977 + 505


def area(poly):
    p = np.asarray(poly)
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def min_rect(poly):
    """(cx, cy, w, d, theta): the least-area rectangle round the polygon; w along theta from east, d across."""
    p = np.asarray(poly, float)
    h = p[ConvexHull(p).vertices]
    best = None
    for i in range(len(h)):
        e = h[(i + 1) % len(h)] - h[i]
        th = np.arctan2(e[1], e[0])
        c, s = np.cos(th), np.sin(th)
        u = (h - h[0]) @ np.array([c, s])
        v = (h - h[0]) @ np.array([-s, c])
        a = (u.max() - u.min()) * (v.max() - v.min())
        if best is None or a < best[0]:
            best = (a, th, u, v, c, s)
    a, th, u, v, c, s = best
    uc, vc = (u.max() + u.min()) / 2, (v.max() + v.min()) / 2
    cx = h[0, 0] + uc * c - vc * s
    cy = h[0, 1] + uc * s + vc * c
    return cx, cy, u.max() - u.min(), v.max() - v.min(), th


def town_models():
    """name -> (x, n): the translates of town/town.usd (plan frame; its z is -north)."""
    txt = open(os.path.join(TOWN, 'town.usd')).read()
    out = {}
    for m in re.finditer(r'def Xform "(\w+)" \(\s*prepend references = @houses/(\w+)/.*?xformOp:translate = \(([^)]*)\)', txt, re.S):
        x, y, z = [float(v) for v in m.group(3).split(',')]
        out[m.group(2)] = (x, -z)
    return out


def main(out):
    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(SEED)
    G = Ground()
    plan = json.load(open(os.path.join(TOWN, 'plan.json')))
    ox, on = plan['origin']['region']
    models = town_models()
    have = {m for m in models if os.path.exists(os.path.join(TOWN, 'houses', m, m + '.usd'))}
    houses = plan['houses']

    def reg(pts):
        p = np.asarray(pts, float)
        return p + np.array([ox, on])

    def floor_of(poly):
        p = reg(poly)
        c = p.mean(0)
        s = np.vstack([p, c, (p + np.roll(p, -1, 0)) / 2])
        g = G.h(s[:, 0], s[:, 1])
        return float(g.max()) - 0.1, float(g.min())

    rec = []     # every house: id, model dir or None, rect, floor, low, height, eaves, roof
    for h in houses:
        pid = h['id']
        mdir = pid.replace('-', '_')
        mdir = mdir if mdir in have else ('cantina' if pid.startswith('cantina-') and 'cantina' in have else None)
        fp = reg(h['footprint'])
        cx, cy, w, d, th = min_rect(fp)
        fl, lo = floor_of(h['footprint'])
        a = abs(area(fp))
        rec.append(dict(id=pid, model=mdir, cx=cx, cz=cy, w=w, d=d, th=th, floor=fl, low=lo, height=h['height'],
                        eaves=h['eaves'], roof=h['roof'], fill=a / max(w * d, 1e-6), district=h['district'], fp=fp))

    # footings under every house
    foot = []
    for r in rec:
        k = 0.74 if r['roof'] == 'dome' else 1.0
        w, d = max(r['w'] * k - 0.4, 0.5), max(r['d'] * k - 0.4, 0.5)
        top = r['floor'] - 0.05
        foot.append((r['cx'], r['cz'], r['th'], w, d, top, top - (r['low'] - 0.3)))
    foot = np.array(foot)

    # model houses: the town lane's own, at the translate of town/town.usd, floor from the footprint
    mrec = []
    for name in sorted(have):
        x, n = models[name]
        ids = [r for r in rec if r['model'] == name]
        if not ids:
            continue
        allp = np.vstack([r['fp'] for r in ids])
        g = G.h(allp[:, 0], allp[:, 1])
        mrec.append((name, x + ox, n + on, float(g.max()) - 0.1, float(g.min())))

    # the rest: proxies. rectangle when it fits, the exact footprint when it does not
    rect, irr = [], []
    for r in rec:
        if r['model']:
            continue
        round_ = r['roof'] == 'dome'
        if r['fill'] >= (0.68 if round_ else 0.82):
            rect.append(r)
        else:
            irr.append(r)
    kinds = {}
    prox = []
    for r in rect:
        ratio = round(min(r['eaves'] / r['height'], 1.0) * 10) / 10 if r['roof'] != 'flat' else 1.0
        key = f"{r['roof']}_{int(ratio * 10):02d}"
        kinds.setdefault(key, len(kinds))
        prox.append((kinds[key], r['cx'], r['floor'], r['cz'], r['th'], r['w'], r['height'], r['d']))
    prox = np.array(prox)
    pol, poff, pmeta = [], [0], []
    for r in irr:
        fp = r['fp'] if area(r['fp']) > 0 else r['fp'][::-1]
        pol.append(fp)
        poff.append(poff[-1] + len(fp))
        pmeta.append((r['floor'], r['height']))
    pol = np.vstack(pol) if pol else np.zeros((0, 2))

    # first-district houses carry doors, roofs and walls for the things
    first = [(h, r) for h, r in zip(houses, rec) if h['district'] == 'first']

    def door_spot(k):
        cands = [(h, r, d) for h, r in first for d in h.get('doors', [])]
        h, r, dr = cands[int(rng.integers(len(cands)))]
        fp = r['fp']
        i = dr['edge'] % len(fp)
        a, b = fp[i], fp[(i + 1) % len(fp)]
        e = (b - a) / np.linalg.norm(b - a)
        p = a + e * min(dr['at'], np.linalg.norm(b - a))
        nrm = np.array([e[1], -e[0]])                       # outward: footprints run counter-clockwise
        p = p + nrm * 0.25
        return p, float(np.degrees(np.arctan2(nrm[0], nrm[1])) % 360), r['floor'] - 0.0, 0.0

    def wall_spot(k):
        h, r = first[int(rng.integers(len(first)))]
        fp = r['fp']
        i = int(rng.integers(len(fp)))
        a, b = fp[i], fp[(i + 1) % len(fp)]
        t = rng.uniform(0.2, 0.8)
        e = (b - a) / max(np.linalg.norm(b - a), 1e-6)
        nrm = np.array([e[1], -e[0]])
        return a + (b - a) * t + nrm * 0.1, float(np.degrees(np.arctan2(nrm[0], nrm[1])) % 360), r['floor'], float(rng.uniform(1.6, 2.8))

    def roof_spot(k):
        cands = [(h, r) for h, r in first if r['roof'] in ('flat', 'terrace') and r['w'] > 4 and r['d'] > 4]
        h, r = cands[int(rng.integers(len(cands)))]
        c, s = np.cos(r['th']), np.sin(r['th'])
        u, v = rng.uniform(-0.3, 0.3) * r['w'], rng.uniform(-0.3, 0.3) * r['d']
        p = np.array([r['cx'] + u * c - v * s, r['cz'] + u * s + v * c])
        return p, float(rng.uniform(0, 360)), r['floor'], float(r['eaves'])

    def yard_spot(k):
        h, r = first[int(rng.integers(len(first)))]
        fp = r['fp']
        i = int(rng.integers(len(fp)))
        a, b = fp[i], fp[(i + 1) % len(fp)]
        e = (b - a) / max(np.linalg.norm(b - a), 1e-6)
        nrm = np.array([e[1], -e[0]])
        p = (a + b) / 2 + nrm * 2.5
        return p, float(rng.uniform(0, 360)), None, 0.0

    # named places in the plan frame (x east, n north). plan.places gives ten; the rest are placed from the
    # plan's own streets, squares and bays or inside the cantina's dome, and are ours (tat-town gave names only)
    A = {p['name']: (np.array(p['at'], float), p['facing']) for p in plan['places']}
    bay = next(b for b in plan['bays'] if b['id'] == 'bay-94')
    dome = next(h for h in houses if h['id'] == 'cantina-dome')
    dc = np.asarray(dome['footprint'], float).mean(0)
    dr = float(np.sqrt(abs(area(dome['footprint'])) / np.pi))
    main = next(s for s in plan['streets'] if s['id'] == 'main')['line']
    ms = np.asarray(next(s for s in plan['squares'] if s['name'] == 'market')['outline'], float).mean(0)

    def pol_(c, r, bearing):
        b = np.radians(bearing)
        return np.array(c, float) + r * np.array([np.sin(b), np.cos(b)])
    A.update({
        'market': (ms, 270.0),
        'main street': (np.array(main[1], float), 0.0),
        'crew way': (np.array(main[2], float), 0.0),
        'bay 94 floor': (np.array(bay['centre'], float), 0.0),
        'bay 94 ramp foot': (np.array([-33.0, 44.0]), 210.0),
        'bay 94 stairs top': (np.array(bay['centre'], float) + [4.0, 0.0], 90.0),
        'bay 94 stairs foot': (np.array([-33.0, 44.0]), 90.0),
        'cantina band': (pol_(dc, 0.55 * dr, 300), 120.0),
        'cantina bar': (pol_(dc, 0.35 * dr, 90), 180.0),
        'cantina booth': (pol_(dc, 0.70 * dr, 270), 90.0),
        'cantina tables': (pol_(dc, 0.40 * dr, 200), 0.0),
        'garindan corner': (np.array([22.0, 44.0]), 90.0),
        'ronto lane': (np.array([-20.0, 60.0]), 0.0),
        'garage': (np.array([-52.0, 30.0]), 90.0),
        'water seller': (ms + [6.0, -5.0], 270.0),
        'speeder lot': (np.array([-6.0, 40.0]), 270.0),
        'shade wall': (np.array([14.0, -30.0]), 90.0),
    })

    def anchor_spot(name):
        def f(k):
            p, fc = A[name]
            return p + rng.normal(0, 1.4, 2), fc, None, 0.0
        return f
    SPOT = {'every house front': door_spot, 'house fronts': door_spot, 'house doors': door_spot, 'door steps': door_spot,
            'house walls': wall_spot, 'cantina': wall_spot, 'roofs': roof_spot, 'yards': yard_spot,
            'back lanes': yard_spot, 'between houses': yard_spot}
    HOUSE = (door_spot, wall_spot, roof_spot, yard_spot)
    SKIP = {'held by the people'}

    props = os.path.join(TOWN, 'props')
    PROP = {'jar_clay': ['ceramic_pot', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'antique_ceramic_vase_01'],
            'crate_metal': ['old_military_crate', 'ammo_box'], 'drum': ['Barrel_01', 'barrel_03'],
            'vent_box': ['exterior_aircon_unit'],
            'wall_box': ['utility_box_01', 'utility_box_02', 'power_box_01'], 'brooms': ['wooden_broom'],
            'pots_metal': ['brass_pot_01', 'metal_jug'], 'baskets': ['wicker_basket_02'], 'jerrycan': ['metal_jerrycan'],
            'bin': ['metal_trash_can'], 'stools_street': ['metal_stool_02'], 'cantina_stools_tables': ['metal_stool_02'],
            'pipe_wall': ['modular_industrial_pipes_01'], 'bay94_fittings': ['old_military_compressor']}

    things = []
    for t in json.load(open(os.path.join(TOWN, 'things.json'))):
        wh = [w for w in t['where'] if w not in SKIP]
        if not wh or t['id'] in ('falcon', 'drinks', 'blasters', 'band_instruments'):
            continue
        cands = [s for s in PROP.get(t['id'], []) if os.path.exists(os.path.join(props, s, s + '.usd'))]
        for i in range(t['count']):
            w = wh[i % len(wh)]
            fn = SPOT.get(w) or (anchor_spot(w) if w in A else None)
            if fn is None:
                continue
            p, fc, fl, up = fn(i)
            o = np.zeros(2) if fn in HOUSE else np.array([ox, on])      # house spots are in the region already
            things.append(dict(id=t['id'], i=i, x=float(p[0] + o[0]), z=float(p[1] + o[1]), facing=fc, floor=fl, up=up,
                               size=t['size'], prop=(cands[i % len(cands)] if cands else None), where=w))
    # a vaporator on a roof stands at the filmed 2.7 m
    for t in things:
        if t['id'] == 'vaporator':
            t['size'] = [0.6, 2.7, 0.6]

    people = []
    cnt = {}
    for q in json.load(open(os.path.join(TOWN, 'people.json'))):
        if not q.get('height') or q['at'] not in A:
            continue
        p, fc = A[q['at']]
        k = cnt.get(q['at'], 0)
        cnt[q['at']] = k + 1
        ang = k * 2.4
        off = 1.1 * np.sqrt(k) * np.array([np.sin(ang), np.cos(ang)])
        people.append(dict(id=q['id'], x=float(p[0] + off[0] + ox), z=float(p[1] + off[1] + on), facing=float(q['facing']),
                           height=float(q['height']), at=q['at']))
    pos = {p['id']: p for p in people}
    for p in people:
        p['up'] = 0.0
        if p['id'].startswith('dewback_rider_'):
            d = pos.get('dewback_' + p['id'][-1])
            if d:
                p['x'], p['z'], p['up'] = d['x'], d['z'], 1.2
        if p['id'].startswith('jawa_rider_'):
            p['up'] = 3.0
    # ground for things and people
    for lst, key in ((things, 'floor'), (people, 'floor')):
        for it in lst:
            g = float(G.h(it['x'], it['z']))
            it['ground'] = g
            if it.get(key) is None:
                it[key] = g

    np.savez(os.path.join(out, 'town.npz'), foot=foot, prox=prox, pol=pol, poff=np.array(poff),
             pmeta=np.array(pmeta).reshape(-1, 2))
    meta = dict(origin=[ox, on], ground=G.sources, kinds=kinds, models=mrec, things=things, people=people,
                counts=dict(houses=len(rec), models=len(mrec), rect=len(rect), irregular=len(irr), footings=len(foot),
                            things=len(things), people=len(people)),
                footing=dict(deepestM=float(foot[:, 6].max()), meanM=float(foot[:, 6].mean())),
                note='heights from ' + ', '.join(G.sources))
    json.dump(meta, open(os.path.join(out, 'town.json'), 'w'), indent=1)
    print(json.dumps(meta['counts']), meta['footing'])


if __name__ == '__main__':
    main(sys.argv[1])

