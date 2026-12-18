"""What stands on Mos Eisley's roofs: the game's own roof pieces (water tanks, chimneys, purifiers, vents), crates, scrap
and small shades, so the roofs seen from above are not bare (the owner, 18 Dec: "flat grey roofs").

    python roofs.py [--seed 11] [--share 0.6]

pxr and numpy only. Writes town/roofs/vNNN/roofs.usda and the pointer town/roofs/roofs.usd (street.py sublayers it).

Each flat or terraced house that is still standing (not replaced by a hero model) gets, with the chance --share, one to
three pieces. A piece stands on the house's own roof deck: the shell's up-facing faces are grouped by height and the
level with the most area is the deck (parapet tops are thin strips); a place is kept only when the piece's footprint,
widened by 0.3 m, lies on that one level, so nothing hangs over a parapet or floats. The kit pieces are the game's,
at their own size (town/dress, bf_dress.py), placed by reference and instanceable.
"""
import argparse
import json
import os
import sys

import numpy as np

MASTER = os.environ.get('TATOOINE_MASTER', 'C:/Users/tilak/tatooine-master')
M = os.path.join(MASTER, 'town')
# piece: weight (the film's roofs: water tanks and vents most, chimneys, crates and scrap, the odd shade)
PIECES = {
    'watertank_01': 0.20, 'tankwater_03': 0.12, 'waterpurifier_01': 0.06, 'o_obj_tat_chimney_02': 0.10,
    'moseisley_chimneyrooftop_03': 0.10, 'ventilationunit_01': 0.12, 'ventsmall_01': 0.06,
    'pf_street_10_box_m_01_b_combined': 0.07, 'scrapgeneric_s_01': 0.05, 'scrapgeneric_s_02': 0.04,
    'pf_junk_04_scrapgeneric_s_01_combined': 0.04, 'awning_market_01d': 0.04,
}
ROOFS = ('flat', 'terrace')
MARGIN = 0.3


def house_file(ref):
    from pxr import Sdf
    p = os.path.join(M, ref)
    lay = Sdf.Layer.FindOrOpen(p)
    root = lay.GetPrimAtPath('/' + lay.defaultPrim) if lay is not None and lay.defaultPrim else None
    refs = list(root.referenceList.prependedItems) if root else []
    return os.path.normpath(os.path.join(os.path.dirname(p), refs[0].assetPath)) if refs else p


def deck(layer):
    """(height, triangles [k,3,2] in x,z) of the shell's widest up-facing level, or None."""
    root = '/' + (layer.defaultPrim or 'House')
    pa = layer.GetAttributeAtPath(f'{root}/shell.points')
    if pa is None or pa.default is None:
        return None
    P = np.array(pa.default, dtype=np.float64)
    cnt = np.array(layer.GetAttributeAtPath(f'{root}/shell.faceVertexCounts').default)
    idx = np.array(layer.GetAttributeAtPath(f'{root}/shell.faceVertexIndices').default)
    starts = np.r_[0, np.cumsum(cnt)[:-1]]
    levels = {}
    for s, c in zip(starts, cnt):
        f = P[idx[s:s + c]]
        for k in range(1, c - 1):
            a, b, d = f[0], f[k], f[k + 1]
            n = np.cross(b - a, d - a)
            ln = np.linalg.norm(n)
            if ln < 1e-9 or abs(n[1]) / ln < 0.97:
                continue
            y = round(float((a[1] + b[1] + d[1]) / 3) / 0.05) * 0.05
            levels.setdefault(y, []).append((np.array([a[[0, 2]], b[[0, 2]], d[[0, 2]]]), ln / 2))
    if not levels:
        return None
    y = max(levels, key=lambda k: sum(ar for _, ar in levels[k]))
    tris = np.array([t for t, _ in levels[y]])
    areas = np.array([ar for _, ar in levels[y]])
    return y, tris, areas


def on_deck(tris, pts):
    """Every point (n,2) inside one of the triangles."""
    a, b, c = tris[:, 0][None], tris[:, 1][None], tris[:, 2][None]
    p = pts[:, None, :]

    def cross(u, v, w):
        return (v[..., 0] - u[..., 0]) * (w[..., 1] - u[..., 1]) - (v[..., 1] - u[..., 1]) * (w[..., 0] - u[..., 0])
    d1, d2, d3 = cross(p, a, b), cross(p, b, c), cross(p, c, a)
    neg = (d1 < -1e-9) | (d2 < -1e-9) | (d3 < -1e-9)
    pos = (d1 > 1e-9) | (d2 > 1e-9) | (d3 > 1e-9)
    return bool(np.all(np.any(~(neg & pos), axis=1)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seed', type=int, default=11)
    ap.add_argument('--share', type=float, default=0.6)
    a = ap.parse_args()
    from pxr import Gf, Sdf
    rng = np.random.default_rng(a.seed)
    plan = {h['id'].replace('-', '_'): h for h in json.load(open(os.path.join(M, 'plan.json'), encoding='utf-8'))['houses']}
    kit_v = json.load(open(os.path.join(M, 'dress', 'current.json'), encoding='utf-8'))['version']
    kit = json.load(open(os.path.join(M, 'dress', kit_v, 'meta.json'), encoding='utf-8'))['pieces']
    names = [n for n in PIECES if n in kit]
    w = np.array([PIECES[n] for n in names])
    w /= w.sum()
    hero = Sdf.Layer.FindOrOpen(os.path.join(M, 'hero.usda'))
    off = {k.name for k in hero.GetPrimAtPath('/World/Town/Houses').nameChildren if k.HasInfo('active') and not k.active}
    town = Sdf.Layer.FindOrOpen(os.path.join(M, 'town.usd'))
    rdir = os.path.join(M, 'roofs')
    os.makedirs(rdir, exist_ok=True)
    vs = sorted(d for d in os.listdir(rdir) if d.startswith('v') and d[1:].isdigit())
    v = 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))
    os.makedirs(os.path.join(rdir, v), exist_ok=True)
    out = Sdf.Layer.CreateNew(os.path.join(rdir, v, 'roofs.usda'))
    out.defaultPrim = 'World'
    out.documentation = __doc__.split('\n\n')[0]
    scope = Sdf.CreatePrimInLayer(out, '/World/Town/Roofs')
    out.GetPrimAtPath('/World').specifier = Sdf.SpecifierOver
    out.GetPrimAtPath('/World/Town').specifier = Sdf.SpecifierOver
    scope.specifier, scope.typeName = Sdf.SpecifierDef, 'Scope'
    counts, houses, missed = {}, 0, 0
    for hs in town.GetPrimAtPath('/World/Town/Houses').nameChildren:
        h = plan.get(hs.name)
        if h is None or h.get('roof') not in ROOFS or hs.name in off or rng.uniform() > a.share:
            continue
        refs = list(hs.referenceList.prependedItems)
        t = hs.attributes['xformOp:translate'].default
        lay = Sdf.Layer.FindOrOpen(house_file(refs[0].assetPath)) if refs else None
        dk = deck(lay) if lay is not None else None
        if dk is None:
            continue
        y, tris, areas = dk
        placed = 0
        for _ in range(int(rng.integers(1, 4))):
            nm = str(rng.choice(names, p=w))
            lo, hi = np.array(kit[nm]['bounds_min_max_m'])
            r = float(np.hypot(*(np.maximum(np.abs(lo), np.abs(hi))[[0, 2]]))) + MARGIN
            for _try in range(12):
                k = rng.choice(len(tris), p=areas / areas.sum())
                u, s = rng.uniform(size=2)
                if u + s > 1:
                    u, s = 1 - u, 1 - s
                c = tris[k, 0] + u * (tris[k, 1] - tris[k, 0]) + s * (tris[k, 2] - tris[k, 0])
                ring = c + r * np.stack([np.cos(np.linspace(0, 2 * np.pi, 9)[:-1]), np.sin(np.linspace(0, 2 * np.pi, 9)[:-1])], 1)
                if on_deck(tris, np.vstack([c[None], ring])):
                    p = Sdf.PrimSpec(scope, f'{hs.name}_{placed}', Sdf.SpecifierDef, 'Xform')
                    p.referenceList.prependedItems = [Sdf.Reference(f'../../dress/{kit_v}/{kit[nm]["usd"]}')]
                    p.SetInfo('instanceable', True)
                    Sdf.AttributeSpec(p, 'xformOp:translate', Sdf.ValueTypeNames.Double3).default = \
                        Gf.Vec3d(t[0] + c[0], t[1] + y, t[2] + c[1])
                    Sdf.AttributeSpec(p, 'xformOp:rotateY', Sdf.ValueTypeNames.Float).default = \
                        float(rng.integers(4) * 90 + rng.normal(0, 4))
                    Sdf.AttributeSpec(p, 'xformOpOrder', Sdf.ValueTypeNames.TokenArray, Sdf.VariabilityUniform).default = \
                        ['xformOp:translate', 'xformOp:rotateY']
                    p.customData = {'tat': {'kind': nm, 'house': hs.name, 'deck_y': float(y)}}
                    counts[nm] = counts.get(nm, 0) + 1
                    placed += 1
                    break
            else:
                missed += 1
        houses += placed > 0
    out.Save()
    with open(os.path.join(rdir, 'roofs.usd'), 'w', newline='\n', encoding='utf-8') as fh:
        fh.write('#usda 1.0\n(\n    doc = "Mos Eisley roof pieces: points at %s"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                 '    subLayers = [@./%s/roofs.usda@]\n)\n' % (v, v))
    json.dump({'version': v}, open(os.path.join(rdir, 'current.json'), 'w', encoding='utf-8'))
    json.dump(dict(version=v, seed=a.seed, share=a.share, kit=kit_v, houses=houses, pieces=counts, not_fitted=missed,
                   tool='roofs.py'), open(os.path.join(rdir, v, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    print(f'{v}: {sum(counts.values())} pieces on {houses} roofs ({missed} did not fit): {counts}')


if __name__ == '__main__':
    main()
