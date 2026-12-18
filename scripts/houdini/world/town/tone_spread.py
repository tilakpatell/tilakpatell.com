"""Each house's plaster its own coat, so the town is not one pale beige mass from far off (town aerials, 17-18 Dec).

    python tone_spread.py [--seed 7]

pxr and numpy only (no Houdini licence). Writes town/tone/vNNN/tone.usda and the pointer town/tone/tone.usd, a layer
over town.usd: per house, a multiply between its plaster's colour and its surface (ND_multiply_color3 'tone').

The houses' plaster is held to the 'wall' coat measured on the film's Ajim house (recipe 'plaster', house_look). The
coats a house may carry, from the same recipe and photo:
- the wall coat (wall_chroma, wall_lum), most houses, each a little lighter or darker;
- the older ochre coat (old_chroma, old_lum), measured on the same house's dome;
- fresh whitewash, lighter and nearer white (ours, after the film's Mos Eisley: the bright domes behind the cantina);
- earth patched over (brick_chroma, brick_lum) on a few, half way.
A gain is the coat's linear colour over the wall coat's, so it multiplies what the house shows now.
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
MASTER = os.environ.get('TATOOINE_MASTER', 'C:/Users/tilak/tatooine-master')
M = os.path.join(MASTER, 'town')
RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'town.json')
WASH = ((1.06, 0.90), 0.32)      # fresh whitewash: chroma (r/g, b/g) and luminance, ours
SHARE = dict(wall=0.55, old=0.25, wash=0.15, earth=0.05)
SURFACE = 'ND_standard_surface_surfaceshader'
MATERIALS = ('plaster',)          # the walls' coat; the mud brick behind broken plaster keeps its own colour


def colour(chroma, lum):
    rg, bg = chroma
    g = lum / (0.2126 * rg + 0.7152 + 0.0722 * bg)
    return np.array([rg * g, g, bg * g])


def coats(rec, n, seed):
    """n gains (linear rgb) and the coat each came from."""
    p = rec['plaster']
    wall = colour(p['wall_chroma'], p['wall_lum'])
    old = colour(p['old_chroma'], p['old_lum'])
    wash = colour(*WASH)
    earth = colour(p['brick_chroma'], p['brick_lum'])
    rng = np.random.default_rng(seed)
    kinds = rng.choice(list(SHARE), size=n, p=list(SHARE.values()))
    out = []
    for k in kinds:
        if k == 'wall':
            c = wall + (old - wall) * rng.uniform(0.0, 0.3)
        elif k == 'old':
            c = wall + (old - wall) * rng.uniform(0.6, 1.0)
        elif k == 'wash':
            c = wall + (wash - wall) * rng.uniform(0.6, 1.0)
        else:
            c = wall + (earth - wall) * rng.uniform(0.35, 0.55)
        c = c * rng.uniform(0.93, 1.06)
        out.append((k, c / wall))
    return out


def house_file(m, ref):
    """The version file a house's pointer names (houses/<name>/<name>.usd references vNNN/<name>.usdc)."""
    from pxr import Sdf
    p = os.path.join(m, ref)
    lay = Sdf.Layer.FindOrOpen(p)
    if lay is not None and lay.subLayerPaths:
        return os.path.normpath(os.path.join(os.path.dirname(p), lay.subLayerPaths[0])), lay
    root = lay.GetPrimAtPath('/' + lay.defaultPrim) if lay is not None and lay.defaultPrim else None
    refs = list(root.referenceList.prependedItems) if root else []
    if refs:
        return os.path.normpath(os.path.join(os.path.dirname(p), refs[0].assetPath)), lay
    return p, lay


def surfaces(layer):
    """[(material path in the house, surface shader name, base_color source path)] for MATERIALS."""
    out = []
    root = layer.GetPrimAtPath(layer.defaultPrim and '/' + layer.defaultPrim or '/House')
    looks = root.nameChildren.get('Looks') if root else None
    if not looks:
        return out
    for mat in looks.nameChildren:
        if mat.name not in MATERIALS:
            continue
        for sh in mat.nameChildren:
            sid = sh.attributes.get('info:id')
            if sid is None or sid.default != SURFACE:
                continue
            bc = sh.attributes.get('inputs:base_color')
            if bc is None or not bc.connectionPathList.explicitItems and not bc.connectionPathList.prependedItems:
                continue
            src = (list(bc.connectionPathList.explicitItems) or list(bc.connectionPathList.prependedItems))[0]
            out.append((mat.path, sh.name, src))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seed', type=int, default=7)
    a = ap.parse_args()
    from pxr import Sdf
    rec = json.load(open(RECIPE, encoding='utf-8'))
    town = Sdf.Layer.FindOrOpen(os.path.join(M, 'town.usd'))
    houses = town.GetPrimAtPath('/World/Town/Houses')
    names = sorted(h.name for h in houses.nameChildren)
    gains = dict(zip(names, coats(rec, len(names), a.seed)))
    tdir = os.path.join(M, 'tone')
    os.makedirs(tdir, exist_ok=True)
    vs = sorted(d for d in os.listdir(tdir) if d.startswith('v') and d[1:].isdigit())
    v = 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))
    os.makedirs(os.path.join(tdir, v), exist_ok=True)
    out = Sdf.Layer.CreateNew(os.path.join(tdir, v, 'tone.usda'))
    out.defaultPrim = 'World'
    out.documentation = ("Each house's plaster its own coat (tone_spread.py): a multiply between the plaster's colour and its "
                         "surface; gains from the recipe's wall, old, whitewash and earth coats, over town.usd")
    counts, missing = {}, []
    for h in houses.nameChildren:
        refs = list(h.referenceList.prependedItems) or list(h.referenceList.explicitItems)
        if not refs:
            continue
        f, _ = house_file(M, refs[0].assetPath)
        lay = Sdf.Layer.FindOrOpen(f)
        found = surfaces(lay) if lay is not None else []
        if not found:
            missing.append(h.name)
            continue
        kind, g = gains[h.name]
        counts[kind] = counts.get(kind, 0) + 1
        base = Sdf.Path(f'/World/Town/Houses/{h.name}')
        own = Sdf.Path('/' + (lay.defaultPrim or 'House'))
        for mat, surf, src in found:
            mp = base.AppendPath(mat.MakeRelativePath(own))
            Sdf.CreatePrimInLayer(out, mp)
            for p in mp.GetPrefixes():
                out.GetPrimAtPath(p).specifier = Sdf.SpecifierOver
            t = Sdf.PrimSpec(out.GetPrimAtPath(mp), 'tone', Sdf.SpecifierDef, 'Shader')
            Sdf.AttributeSpec(t, 'info:id', Sdf.ValueTypeNames.Token, Sdf.VariabilityUniform).default = 'ND_multiply_color3'
            i1 = Sdf.AttributeSpec(t, 'inputs:in1', Sdf.ValueTypeNames.Color3f)
            i1.connectionPathList.explicitItems = [base.AppendPath(src.MakeRelativePath(own))]
            Sdf.AttributeSpec(t, 'inputs:in2', Sdf.ValueTypeNames.Color3f).default = tuple(float(x) for x in g)
            Sdf.AttributeSpec(t, 'outputs:out', Sdf.ValueTypeNames.Color3f)
            s = Sdf.PrimSpec(out.GetPrimAtPath(mp), surf, Sdf.SpecifierOver)
            bc = Sdf.AttributeSpec(s, 'inputs:base_color', Sdf.ValueTypeNames.Color3f)
            bc.connectionPathList.explicitItems = [t.path.AppendProperty('outputs:out')]
    out.Save()
    with open(os.path.join(tdir, 'tone.usd'), 'w', newline='\n', encoding='utf-8') as fh:
        fh.write('#usda 1.0\n(\n    doc = "Mos Eisley house coats: points at %s"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                 '    subLayers = [@./%s/tone.usda@]\n)\n' % (v, v))
    json.dump({'version': v}, open(os.path.join(tdir, 'current.json'), 'w', encoding='utf-8'))
    json.dump(dict(version=v, seed=a.seed, share=SHARE, wash=WASH, counts=counts, without_plaster=len(missing),
                   recipe='scripts/houdini/world/recipes/tatooine/town.json plaster'),
              open(os.path.join(tdir, v, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    print(f'{v}: {sum(counts.values())} houses toned {counts}; {len(missing)} without a plaster surface (e.g. {missing[:4]})')


if __name__ == '__main__':
    main()
