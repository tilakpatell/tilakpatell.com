"""The heartland places as USD point instancers (hython): placement/<id>.usd from heartland.py's output.

    hython heartland_usd.py WORK_DIR OUT_DIR [--test]

/World/Placed/<id>/{<kind>_..., footings}. A part with a model (bf_vaporator_01) references it at its own size; every
other part is a primitive of exactly its source size (primvars:standin = 1) until its model is published. --test
writes to OUT_DIR/test/.
"""
import json
import os
import sys

import numpy as np
from pxr import Gf, UsdGeom

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import usdlib as U  # noqa: E402

COLOUR = {'house': (0.60, 0.52, 0.40), 'box': (0.58, 0.50, 0.39), 'drum': (0.52, 0.44, 0.35), 'hut': (0.44, 0.34, 0.25),
          'bone': (0.76, 0.72, 0.62), 'disc': (0.55, 0.46, 0.34), 'vaporator': (0.50, 0.47, 0.42)}


def write(j, out):
    items = j['items']
    pid = j['id']
    tmp = out + '.tmp.usd'
    st = U.stage(tmp)
    UsdGeom.Xform.Define(st, '/World/Placed')
    base = f'/World/Placed/{pid}'
    UsdGeom.Xform.Define(st, base).GetPrim().SetCustomDataByKey('tat', dict(source=j['source'], ground=j['ground'], items=len(items),
                                                                       centre=[j['x'], j['z']], facing=j['facing']))
    mats = {k: U.material(st, f'{k}_standin', c, 0.92) for k, c in COLOUR.items()}
    groups = {}
    for it in items:
        key = it['kind'] + (f"_{int(round(it['e'] * 100)):03d}" if it['kind'] == 'house' else '')
        if it['model'] and it['kind'] != 'vaporator':
            key += '_' + os.path.basename(it['model'])[:-4]
        groups.setdefault(key, []).append(it)
    for key, L in groups.items():
        kind = L[0]['kind']
        p = f'{base}/{key}'
        protos, idx, sc = [], [], []
        if L[0]['model']:
            pr = U.proto_ref(st, p + '/proto', L[0]['model'])     # the bucket models' origin is the ground: no shift
            if L[0].get('pivot'):                                 # the palace: its keep's foot to the point
                pr.AddTranslateOp().Set(Gf.Vec3d(*[-v for v in L[0]['pivot']]))
            sc = np.ones((len(L), 3))
            standin = 0.0
        else:
            m = U.Mesh()
            if kind == 'house':
                U.house_unit(m, 'dome', L[0]['e'])
            elif kind == 'drum' or kind == 'disc':
                U.solid_cyl(m, 0.5, 0, 1, 28)
            elif kind == 'hut':
                U.house_unit(m, 'dome', 0.25)
            elif kind == 'vaporator':
                U.vaporator_unit(m)
            else:
                U.box(m, -0.5, 0.5, 0, 1, -0.5, 0.5)
            m.prim(st, p + '/proto', mats[kind])
            sc = np.array([[1, 1, 1]] * len(L), float) if kind == 'vaporator' else np.array([[it['w'], it['h'], it['d']] for it in L])
            standin = 1.0
        P = np.array([[it['x'], it['floor'] + it['up'], -it['z']] for it in L])
        yaw = np.radians(180.0 - np.array([it['yaw'] for it in L]))
        U.instancer(st, p, [p + '/proto'], np.zeros(len(L), int), P, U.quat_yaw(yaw), sc,
                    dict(heightM=[it['h'] for it in L], standin=np.full(len(L), standin)))
    foot = [it for it in items if it['kind'] in ('house', 'box', 'drum', 'hut') and it['up'] == 0 and it['h'] > 2.0]
    if foot:
        b = U.Mesh()
        U.box(b, -0.5, 0.5, 0, 1, -0.5, 0.5)
        b.prim(st, f'{base}/footings/box', U.material(st, 'footing_stone', (0.36, 0.30, 0.24), 0.95))
        k = np.array([0.74 if it['kind'] in ('house', 'drum', 'hut') else 1.0 for it in foot])
        top = np.array([it['floor'] - 0.05 for it in foot])
        dep = top - (np.array([it['low'] for it in foot]) - 0.3)
        U.instancer(st, f'{base}/footings', [f'{base}/footings/box'], np.zeros(len(foot), int),
                    np.stack([[it['x'] for it in foot], top - dep, [-it['z'] for it in foot]], -1),
                    U.quat_yaw(np.radians(180.0 - np.array([it['yaw'] for it in foot]))),
                    np.stack([np.maximum([it['w'] for it in foot] * k - 0.4, 0.5), dep, np.maximum([it['d'] for it in foot] * k - 0.4, 0.5)], -1),
                    dict(depth=dep))
    U.publish(st, tmp, out)
    return len(items)


def main(work, out, test=False):
    wd = os.path.join(work, 'test') if test else work
    od = os.path.join(out, 'test') if test else out
    os.makedirs(od, exist_ok=True)
    res = {}
    for f in sorted(os.listdir(wd)):
        if not f.endswith('.json'):
            continue
        j = json.load(open(os.path.join(wd, f)))
        if not j.get('placed'):
            os.makedirs(os.path.join(out, 'sites'), exist_ok=True)
            json.dump({k: v for k, v in j.items() if k != 'items'}, open(os.path.join(out, 'sites', j['id'] + '.json'), 'w'), indent=1)
            res[j['id']] = 'not placed'
            continue
        res[j['id']] = write(j, os.path.join(od, j['id'] + '.usd'))
    print(json.dumps(res))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], '--test' in sys.argv)

