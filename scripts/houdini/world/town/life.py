"""People, droids and beasts' things in Mos Eisley's streets, all over the town (the owner, 18 Dec: "where are all the
... animals and stuff of the world"; the town stood empty but for the 1.8 m scale figure).

    python life.py [--seed 13] [--every 22]

pxr and numpy only. Writes town/life/vNNN/life.usda and the pointer town/life/life.usd (street.py sublayers it).

Along every street of the plan, about one thing per --every metres, at a place across the street chosen by kind:
townsfolk anywhere across it (tat-people's three, 1.80 m, each 0.95 to 1.04 of that), droids (the game's gonk and
treadwell) and scurriers (the small desert beast) nearer the walls, landspeeders parked at the edge along the street,
moorings and crates at the edge. Each stands on ground.py's ground at its place, faces along the street (either way)
or, parked, with it; none inside a docking bay. Every one is a reference, instanceable. The beasts of burden
(dewbacks, rontos, banthas, eopies) have no model yet (film-models waits on generation): none are placed.
"""
import argparse
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ground  # noqa: E402

MASTER = ground.MASTER
M = os.path.join(MASTER, 'town')
# kind: (weight, model paths from M, where across the street: 'any' | 'wall' | 'edge', parked along the street)
KINDS = {
    'townsfolk': (0.62, ['../models/person_townsfolk_a/person_townsfolk_a.usd', '../models/person_townsfolk_b/person_townsfolk_b.usd',
                         '../models/person_townsfolk_c/person_townsfolk_c.usd'], 'any', False),
    'droid': (0.08, ['../models/bf_gonk/bf_gonk.usd', '../models/bf_treadwell/bf_treadwell.usd'], 'wall', False),
    'scurrier': (0.08, ['../models/bf_scurrier/bf_scurrier.usd'], 'wall', False),
    'speeder': (0.09, ['dress/{kit}/landspeeder_02.usd', 'dress/{kit}/landspeeder_03.usd'], 'edge', True),
    'mooring': (0.05, ['dress/{kit}/beastmooring_01.usd', 'dress/{kit}/beastmooring_02.usd'], 'edge', False),
    'crates': (0.08, ['dress/{kit}/pf_box_m_01_stack_01_combined.usd', 'dress/{kit}/pf_box_m_01_wallstack_01_combined.usd',
                      'dress/{kit}/pf_junk_05_wreckgeneric_m_02_combined.usd'], 'edge', True),
}


def rig_sources():
    """Read the source roots for rigs whose placement keeps the source scale."""
    from pxr import Usd, UsdGeom

    sources = {}
    for kind in ('droid', 'scurrier'):
        for model in KINDS[kind][1]:
            stage = Usd.Stage.Open(os.path.join(M, model), load=Usd.Stage.LoadNone)
            root = stage.GetDefaultPrim() if stage else None
            transform = UsdGeom.Xformable(root) if root else None
            ops = transform.GetOrderedXformOps() if transform else []
            if (not root or root.GetTypeName() != 'SkelRoot' or transform.GetResetXformStack()
                    or [op.GetOpName() for op in ops] != ['xformOp:scale']):
                raise ValueError(f'{model}: expected a SkelRoot with only xformOp:scale')
            scale = ops[0].Get()
            if (scale is None or ops[0].GetNumTimeSamples()
                    or not all(math.isfinite(value) and value > 0 for value in scale)):
                raise ValueError(f'{model}: expected a finite, positive constant root scale')
            sources[model] = (root.GetTypeName(), [op.GetOpName() for op in ops])
    return sources


def walk(line, every, rng):
    """Places along a polyline about every metres: [(x, n, along x, along n)]."""
    out = []
    for a, b in zip(line[:-1], line[1:]):
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        L = float(np.linalg.norm(d))
        if L < 1e-6:
            continue
        u = d / L
        s = rng.uniform(0, every)
        while s < L:
            p = a + u * s
            out.append((p[0], p[1], u[0], u[1]))
            s += every * rng.uniform(0.5, 1.5)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seed', type=int, default=13)
    ap.add_argument('--every', type=float, default=22.0)
    a = ap.parse_args()
    from pxr import Gf, Sdf
    rng = np.random.default_rng(a.seed)
    plan = json.load(open(os.path.join(M, 'plan.json'), encoding='utf-8'))
    g = ground.Ground(plan)
    kit = json.load(open(os.path.join(M, 'dress', 'current.json'), encoding='utf-8'))['version']
    rigs = rig_sources()
    kinds = list(KINDS)
    w = np.array([KINDS[k][0] for k in kinds])
    w /= w.sum()
    bays = [(b['centre'][0], b['centre'][1], b['radius'] + 3) for b in plan.get('bays', [])]
    ldir = os.path.join(M, 'life')
    os.makedirs(ldir, exist_ok=True)
    vs = sorted(d for d in os.listdir(ldir) if d.startswith('v') and d[1:].isdigit())
    v = 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))
    os.makedirs(os.path.join(ldir, v), exist_ok=True)
    out = Sdf.Layer.CreateNew(os.path.join(ldir, v, 'life.usda'))
    out.defaultPrim = 'World'
    out.documentation = __doc__.split('\n\n')[0]
    scope = Sdf.CreatePrimInLayer(out, '/World/Town/Life')
    out.GetPrimAtPath('/World').specifier = Sdf.SpecifierOver
    out.GetPrimAtPath('/World/Town').specifier = Sdf.SpecifierOver
    scope.specifier, scope.typeName = Sdf.SpecifierDef, 'Scope'
    counts, i = {}, 0
    for s in plan['streets']:
        width = float(s.get('width', 6))
        for x, n, ux, un in walk(s['line'], a.every, rng):
            k = str(rng.choice(kinds, p=w))
            _, models, across, parked = KINDS[k]
            side = rng.choice([-1, 1])
            off = {'any': rng.uniform(-0.4, 0.4) * width, 'wall': side * rng.uniform(0.32, 0.45) * width,
                   'edge': side * rng.uniform(0.36, 0.44) * width}[across]
            px, pn = x + un * off, n - ux * off
            if any(math.hypot(px - bx, pn - bn) < br for bx, bn, br in bays):
                continue
            y = float(g.height(px, pn))
            heading = math.degrees(math.atan2(ux, un))          # degrees from north towards east
            yaw = heading + (0 if parked or rng.uniform() < 0.5 else 180) + rng.normal(0, 4 if parked else 25)
            model = str(rng.choice(models)).format(kit=kit)
            root_type, root_ops = rigs.get(model, ('Xform', []))
            p = Sdf.PrimSpec(scope, f'{k}_{i:04d}', Sdf.SpecifierDef, root_type)
            p.referenceList.prependedItems = [Sdf.Reference(f'../../{model}')]
            p.SetInfo('instanceable', True)
            Sdf.AttributeSpec(p, 'xformOp:translate', Sdf.ValueTypeNames.Double3).default = Gf.Vec3d(px, y, -pn)
            # USD: y up, z = -north; a model faces +Z, so its yaw about +Y for a heading h from north is 180 - h
            Sdf.AttributeSpec(p, 'xformOp:rotateY', Sdf.ValueTypeNames.Float).default = float(180.0 - yaw)
            ops = ['xformOp:translate', 'xformOp:rotateY']
            if k == 'townsfolk':
                sc = float(rng.uniform(0.95, 1.04))
                Sdf.AttributeSpec(p, 'xformOp:scale', Sdf.ValueTypeNames.Float3).default = Gf.Vec3f(sc, sc, sc)
                ops.append('xformOp:scale')
            ops.extend(root_ops)
            Sdf.AttributeSpec(p, 'xformOpOrder', Sdf.ValueTypeNames.TokenArray, Sdf.VariabilityUniform).default = ops
            p.customData = {'tat': {'kind': k, 'street': s['id']}}
            counts[k] = counts.get(k, 0) + 1
            i += 1
    out.Save()
    with open(os.path.join(ldir, 'life.usd'), 'w', newline='\n', encoding='utf-8') as fh:
        fh.write('#usda 1.0\n(\n    doc = "Mos Eisley street life: points at %s"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                 '    subLayers = [@./%s/life.usda@]\n)\n' % (v, v))
    json.dump({'version': v}, open(os.path.join(ldir, 'current.json'), 'w', encoding='utf-8'))
    json.dump(dict(version=v, seed=a.seed, every_m=a.every, counts=counts, kit=kit, tool='life.py',
                   missing='dewbacks, rontos, banthas, eopies, Jawas: no model yet'),
              open(os.path.join(ldir, v, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    print(f'{v}: {sum(counts.values())} placed {counts}')


if __name__ == '__main__':
    main()
