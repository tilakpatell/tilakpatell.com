"""The film places of the heartland, set on the land at the true sizes of sources/: Mos Espa, Anchorhead,
Tosche Station, Jabba's palace, the Great Pit of Carkoon, the krayt skeleton, the escape pod, the Tusken camp.

    python heartland.py OUT_DIR [--only ID ...] [--flat-test]

Each place reads `sources/<id>.json`: `stands` (the place's x east and z north in the region frame, facing) and `parts`
(name, size_m [wide, high, deep], count). A part is laid at its source size, never scaled: a model of the bucket or
models/ where one exists (bf_vaporator_01), a primitive of exactly that size where none does (kind: box, house, drum,
hut, bone, disc), marked `standin`. Where the parts stand is ours (sources give sizes and counts, not plans): the
centre parts at a table of offsets from the centre in the place's own frame (forward = its facing), the many in
scatter by dart throwing so that no two bounding circles meet, on ground under SLOPE_MAX degrees, with a footing under
each from its floor down to 0.3 m below the lowest ground under it.

A place with no land under its centre is NOT placed (a place on the stand-in's edge or beyond has no ground to stand
on); its record says so. `--flat-test` lays it on a flat datum into OUT_DIR/test only, to check the pipeline.
Writes OUT_DIR/<id>.npz and <id>.json for heartland_usd.py.
"""
import argparse
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ground import Ground, ROOT  # noqa: E402

SRC = os.path.join(ROOT, 'sources')
SLOPE_MAX = 14.0
VAP = os.path.join(ROOT, 'models/bf_vaporator_01/v001/bf_vaporator_01.usd')

# per place: file, radius of the scatter (m), then rules (first substring of the part's name that matches wins):
# (substring, kind, zone, extra)   zone: ('at', fwd, right) | ('disc', R) | ('gauss', sigma) | ('ring', R0, R1) | ('roof',)
# | ('edge', R0, R1) | ('line', length)
PLACES = {
    'mos_espa': dict(file='mos_espa', rules=[
        ('small domed house', 'house', ('gauss', 700), dict(e=0.62)),
        ('house with a dome and an annex', 'house', ('gauss', 450), dict(e=0.55)),
        ('large compound block', 'box', ('gauss', 450), {}),
        ('tall round tower', 'drum', ('gauss', 450), {}),
        ("Watto's shop", 'house', ('at', 60, 30), dict(e=0.6)),
        ('market stall', 'box', ('disc', 70, 40, -30), {}),
        ("Garsa's Sanctuary", 'box', ('at', -80, 140), {}),
        ('Mos Espa City Hall', 'box', ('at', 90, -110), {}),
        ('roof machinery', 'vaporator', ('roof',), {}),
        ('water tank', 'drum', ('gauss', 500), {}),
        ('wall and gate', 'box', ('gauss', 600), {}),
    ]),
    'anchorhead': dict(file='anchorhead', rules=[
        ('whitewashed domed house', 'house', ('gauss', 150), dict(e=0.6)),
        ('domed cistern', 'house', ('ring', 120, 200), dict(e=0.4)),
        ('general store', 'box', ('at', 10, 12), {}),
        ('cantina', 'box', ('at', 14, -22), {}),
        ('meat-packing', 'box', ('at', -70, 130), {}),
        ('transport landing pad', 'disc', ('at', 90, -120), {}),
        ('speeder lot', 'box', ('ring', 60, 140), {}),
        ('vaporators at the edge', 'vaporator', ('ring', 230, 330), {}),
        ('Fort Ironhand', 'box', ('at', 520, 400), {}),
    ]),
    'tosche_station': dict(file='tosche_station', rules=[
        ('main building', 'house', ('at', 0, 0), dict(e=0.8)),
        ('garage', 'box', ('at', 0, 30), {}),
        ('reactor building', 'drum', ('at', -30, 0), {}),
        ('power converter', 'box', ('at', 4, -6), {}),
        ('parked speeders', 'box', ('ring', 14, 30), {}),
        ('conduit hatch', 'box', ('ring', 40, 120), {}),
        ('benches and an awning', 'box', ('at', 14, -14), {}),
    ]),
    'jabba_palace': dict(file='jabba_palace', rules=[
        ('keep:', 'drum', ('at', 0, 0), {}),
        ('tall tower beside', 'drum', ('at', 0, 70), {}),
        ('second, lower drum', 'drum', ('at', -42, 18), {}),
        ("Alkhara's nine-storey", 'drum', ('at', -30, -55), {}),
        ('great gate: a riveted', 'box', ('at', 27, 0), dict(on='wall')),
        ('gate arch and buttresses', 'box', ('at', 30, 0), {}),
        ('small round turrets', 'drum', ('ring', 25, 25), dict(up=55)),
        ('antennae and dish', 'drum', ('at', 0, 70), dict(up=64)),
        ('anti-aircraft', 'drum', ('at', 0, 76), dict(up=64)),
        ('forecourt', 'disc', ('at', 45, 0), {}),
    ]),
    'pit_of_carkoon': dict(file='pit_of_carkoon', rules=[
        ('the mouth at the funnel', 'disc', ('at', 0, 0), {}),
        ('debris round the rim', 'bone', ('ring', 12, 25), {}),
    ]),
    'krayt_skeleton': dict(file='krayt_skeleton', rules=[
        ('skull', 'bone', ('at', 14, 0), {}),
        ('spine', 'bone', ('line', 22), {}),
        ('ribs', 'bone', ('line', 18), dict(up=0.0)),
        ('limb bones', 'bone', ('ring', 5, 14), {}),
    ]),
    'escape_pod': dict(file='escape_pod', rules=[
        ('pod body', 'drum', ('at', 0, 0), {}),
    ]),
    'tusken_camp': dict(file='tusken_camp_shmi', rules=[
        ('hide huts', 'hut', ('gauss', 22), {}),
        ('the hut where Shmi', 'hut', ('at', 14, 4), {}),
        ('central fire pit', 'disc', ('at', 0, 0), {}),
        ('smaller cooking fires', 'disc', ('ring', 6, 12), {}),
        ('drying racks', 'box', ('ring', 14, 26), {}),
    ]),
}


def model_file(name):
    """models/<name>/<current.json version>/<name>.usd (plain Python here: no pxr), else a top-level or v001 copy."""
    base = os.path.join(ROOT, 'models', name)
    try:
        v = json.load(open(os.path.join(base, 'current.json')))['version']
    except (OSError, KeyError, ValueError):
        v = 'v001'
    for c in (os.path.join(base, v, name + '.usd'), os.path.join(base, name + '.usd'),
              os.path.join(base, 'v001', name + '.usd')):
        if os.path.exists(c):
            return c
    return None


def hut_model(pid, part, kind):
    """The published model for a part: the Tusken hide hut (tuskshelter, 5.5 m across) and the chief's tent (tusktent),
    the Sarlacc (models/sarlacc) in the pit's mouth."""
    if pid == 'pit_of_carkoon' and part.startswith('the mouth'):
        return model_file('sarlacc')
    if pid != 'tusken_camp' or kind != 'hut':
        return None
    return model_file('tusktent' if part.startswith('the hut where') else 'tuskshelter')


# Jabba's palace (models/bf_jabba_palace, film size): its keep's centre and foot in the model's own frame, and the
# bearing of its great gate from the keep (measured on the model's palace_02_bd and doorentrancepalace_03 meshes)
PALACE_KEEP = (11.6, 2.7, 44.2)
PALACE_GATE_BEARING = -14.5


def palace_item(G, cx, cz, facing):
    "The whole palace model in place of the primitive drums: keep on the centre, gate toward `facing`."
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    g = np.array([float(G(cx + 27 * math.sin(t), cz + 27 * math.cos(t))) for t in a] + [float(G(cx, cz))])
    return dict(part='palace (model)', kind='palace', x=cx, z=cz, floor=float(np.median(g)) - 0.3, low=float(g.min()), up=0.0,
                yaw=180.0 + facing - PALACE_GATE_BEARING, w=59.0, h=57.0, d=59.0, e=1.0, model=model_file('bf_jabba_palace'),
                pivot=list(PALACE_KEEP))


def krayt_item(G, cx, cz, facing):
    "The whole krayt skeleton (models/krayt, 30 m nose to tail) in place of the primitive bones; it lies along `facing`."
    pts = [local(cx, cz, facing, f, r) for f in np.linspace(-15, 15, 7) for r in (-4, 0, 4)]
    g = np.array([float(G(p[0], p[1])) for p in pts])
    return dict(part='krayt skeleton', kind='krayt', x=cx, z=cz, floor=float(g.mean()) - 0.15, low=float(g.min()), up=0.0,
                yaw=facing, w=30.0, h=6.0, d=8.0, e=1.0, model=model_file('krayt'))


def local(cx, cz, facing, fwd, right):
    b = math.radians(facing or 0.0)
    f = np.array([math.sin(b), math.cos(b)])
    r = np.array([math.cos(b), -math.sin(b)])
    return np.array([cx, cz]) + fwd * f + right * r


def place(pid, G, rng, flat=False):
    spec = PLACES[pid]
    src = json.load(open(os.path.join(SRC, spec['file'] + '.json')))
    st = src['stands']
    cx, cz, facing = float(st['x_east_m']), float(st['z_north_m']), float(st.get('facing_deg') or 0.0)
    if not flat and not G.covered(cx, cz):
        return None, dict(id=pid, placed=False, x=cx, z=cz,
                          why='no land under it: no land tile holds this point yet (land/heartland not published)')
    H = (lambda x, z: np.zeros(np.shape(x))) if flat else G.h
    items = []
    taken = []        # (x, z, radius)

    def free(x, z, rad):
        return all(math.hypot(x - a, z - b) >= rad + r for a, b, r in taken[-4000:])

    for part in src['parts']:
        sz = part['size_m']
        if not isinstance(sz, list) or len(sz) != 3 or not part.get('count'):
            continue
        rule = next((r for r in spec['rules'] if r[0] in part['name']), None)
        if rule is None:
            continue
        _, kind, zone, extra = rule
        w, h, d = [float(v) for v in sz]
        rad = 0.5 * math.hypot(w, d) + 1.0
        for i in range(int(part['count'])):
            up = float(extra.get('up', 0.0))
            yaw = facing
            ok = False
            for tries in range(60):
                if zone[0] == 'at':
                    p = local(cx, cz, facing, zone[1] + (i * (w + 1.5) if i else 0), zone[2])
                elif zone[0] == 'gauss':
                    p = np.array([cx, cz]) + rng.normal(0, zone[1], 2)
                    yaw = float(rng.uniform(0, 360))
                elif zone[0] == 'disc':
                    p = np.array([cx + (zone[2] if len(zone) > 2 else 0), cz + (zone[3] if len(zone) > 3 else 0)])
                    p = p + rng.uniform(-zone[1], zone[1], 2) * (1 if len(zone) > 2 else 0)
                    yaw = float(rng.uniform(0, 360)) if len(zone) > 2 else facing
                elif zone[0] == 'ring':
                    a, r = rng.uniform(0, 2 * math.pi), rng.uniform(zone[1], zone[2])
                    p = np.array([cx + r * math.sin(a), cz + r * math.cos(a)])
                    yaw = float(rng.uniform(0, 360))
                elif zone[0] == 'line':
                    t = (i + 0.5) / part['count'] * zone[1]
                    p = local(cx, cz, facing, t - zone[1] / 2, 0.0 + (1.2 if part['name'].startswith('ribs') and i % 2 else 0.0))
                    yaw = facing + 90 if part['name'].startswith('ribs') else facing
                elif zone[0] == 'roof':
                    roofs = [it for it in items if it['kind'] in ('house', 'box') and it['h'] >= 2.5]
                    if not roofs:
                        break
                    r = roofs[int(rng.integers(len(roofs)))]
                    p = np.array([r['x'], r['z']]) + rng.uniform(-0.3, 0.3, 2) * [r['w'], r['d']]
                    up = r['h']
                    items.append(dict(part=part['name'], kind=kind, x=float(p[0]), z=float(p[1]), floor=r['floor'], up=up, yaw=float(rng.uniform(0, 360)),
                                      w=w, h=h, d=d, model=VAP if kind == 'vaporator' and os.path.exists(VAP) else None))
                    ok = None
                    break
                else:
                    break
                if zone[0] != 'at' and up == 0 and not free(p[0], p[1], rad) and kind not in ('bone', 'disc'):
                    continue
                if zone[0] != 'at' and kind in ('house', 'box', 'drum', 'hut') and float(G.slope_deg(p[0], p[1])) > SLOPE_MAX and not flat:
                    continue
                ok = True
                break
            if ok is None:
                continue
            if not ok:
                continue
            b = math.radians(yaw)
            c, s = math.cos(b), math.sin(b)
            q = np.array([[w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2], [0, 0]])
            gx = p[0] + q[:, 0] * c + q[:, 1] * s
            gz = p[1] - q[:, 0] * s + q[:, 1] * c
            g = H(gx, gz)
            floor = float(np.max(g)) - (0.1 if kind in ('house', 'box', 'drum', 'hut') else 0.02)
            items.append(dict(part=part['name'], kind=kind, x=float(p[0]), z=float(p[1]), floor=floor, low=float(np.min(g)), up=up,
                              yaw=yaw, w=w, h=h, d=d, e=float(extra.get('e', 1.0)),
                              model=VAP if kind == 'vaporator' and os.path.exists(VAP) else hut_model(pid, part['name'], kind)))
            taken.append((float(p[0]), float(p[1]), rad))
    if pid == 'krayt_skeleton' and model_file('krayt'):
        items = [krayt_item(H, cx, cz, facing)]
    if pid == 'jabba_palace' and model_file('bf_jabba_palace'):
        items = [i for i in items if i['kind'] == 'disc'] + [palace_item(H, cx, cz, facing)]
    return items, dict(id=pid, placed=True, x=cx, z=cz, facing=facing, items=len(items), source=spec['file'] + '.json',
                       ground=G.sources if not flat else ['flat test datum 0'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--flat-test', action='store_true')
    a = ap.parse_args()
    out = os.path.join(a.out, 'test') if a.flat_test else a.out
    os.makedirs(out, exist_ok=True)
    G = Ground()
    rng = np.random.default_rng(1977 + 4242)
    summary = {}
    for pid in (a.only or PLACES):
        items, meta = place(pid, G, rng, a.flat_test)
        if items is not None:
            for it in items:
                if 'low' not in it:
                    it['low'] = it['floor']
                it['ground'] = it['floor']
        json.dump(dict(meta, items=items or []), open(os.path.join(out, pid + '.json'), 'w'), indent=0)
        summary[pid] = dict(placed=meta['placed'], items=len(items or []))
    print(json.dumps(summary))


if __name__ == '__main__':
    main()


