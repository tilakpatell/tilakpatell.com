"""Every house its own coat, age and wear, so the far town is not one pale beige mass (town aerials 17-18 Dec;
the owner: "Mos Eisley texture?").

    python tone_spread.py [--seed 7] [--variants 4]

pxr and numpy only (no Houdini licence). Writes town/tone/vNNN/tone.usda and the pointer town/tone/tone.usd, a layer
over town.usd (street.py puts it above town.usd):

- **The coats.** The houses' plaster is held to the 'wall' coat measured on the film's Ajim house (recipe 'plaster',
  house_look). A house carries the wall coat (most, each a little lighter or darker), the older ochre coat measured on
  the same house's dome, fresh whitewash (ours, after the bright domes behind the film's cantina), or earth patched
  over. Its gain is that coat's linear colour over the wall coat's.
- **The full houses** (81, in the street cameras' sight) keep their own plaster, with a multiply ('tone') between its
  colour and its surface. Their geometry already carries the wear (foot, dirt, chipmask primvars from make_houses).
- **The light houses** (about 3,750) were built as 100-point shells with none of that wear, so the plaster material's
  base grime, streaks and broken patches never showed. Their shells are bound instead to a few shared plaster
  materials (copied from light houses, the same scans) in which those masks come from the position, as make_houses'
  VEX makes them: the foot band (splash and damp, 0.3 to 0.6 m), dirt streaks falling from the eaves, dust on tops,
  broken patches by the house's age; plus sand settled on the flat roofs in the town ground's colour (recipe
  'ground'). Each shell says its own coat, age, seed, eaves and band as constant primvars (tat_*).
- **The banked sand** at the houses' feet is bound to the street's loose sand in town.usd without MaterialBindingAPI,
  which strict readers drop (the mesh then draws grey): the API is applied here.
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
AGE = dict(wall=(0.25, 0.6), old=(0.55, 0.95), wash=(0.05, 0.3), earth=(0.6, 1.0))
SURFACE = 'ND_standard_surface_surfaceshader'
LOOKS = '/World/Town/Looks'
WEAR = ('foot', 'dirt', 'chipmask')


def colour(chroma, lum):
    rg, bg = chroma
    g = lum / (0.2126 * rg + 0.7152 + 0.0722 * bg)
    return np.array([rg * g, g, bg * g])


def coats(rec, names, seed):
    """{house: (coat, gain (linear rgb over the wall coat), age 0..1, seed, foot band m)}"""
    p = rec['plaster']
    wall = colour(p['wall_chroma'], p['wall_lum'])
    target = dict(old=colour(p['old_chroma'], p['old_lum']), wash=colour(*WASH),
                  earth=colour(p['brick_chroma'], p['brick_lum']))
    span = dict(wall=(0.0, 0.3), old=(0.6, 1.0), wash=(0.6, 1.0), earth=(0.35, 0.55))
    rng = np.random.default_rng(seed)
    out = {}
    for nm in names:
        k = str(rng.choice(list(SHARE), p=list(SHARE.values())))
        to = target.get(k, target['old'])
        c = (wall + (to - wall) * rng.uniform(*span[k])) * rng.uniform(0.93, 1.06)
        out[nm] = (k, c / wall, float(rng.uniform(*AGE[k])), float(rng.uniform(0, 97)), float(rng.uniform(0.3, 0.6)))
    return out


def house_file(m, ref):
    """The version file a house's pointer names (houses/<name>/<name>.usd references vNNN/<name>.usdc)."""
    from pxr import Sdf
    p = os.path.join(m, ref)
    lay = Sdf.Layer.FindOrOpen(p)
    root = lay.GetPrimAtPath('/' + lay.defaultPrim) if lay is not None and lay.defaultPrim else None
    refs = list(root.referenceList.prependedItems) if root else []
    if refs:
        return os.path.normpath(os.path.join(os.path.dirname(p), refs[0].assetPath))
    return p


def first(lst):
    return (list(lst.explicitItems) or list(lst.prependedItems) or [None])[0]


def plaster_surface(mat):
    """(surface shader spec, its base_color source path) in a material spec."""
    for sh in mat.nameChildren:
        sid = sh.attributes.get('info:id')
        if sid is not None and sid.default == SURFACE:
            bc = sh.attributes.get('inputs:base_color')
            if bc is not None:
                return sh, first(bc.connectionPathList)
    return None, None


def plaster_meshes(layer):
    """Mesh paths in a house file bound to its plaster."""
    out = []
    root = layer.GetPrimAtPath('/' + (layer.defaultPrim or 'House'))
    for k in root.nameChildren:
        b = k.relationships.get('material:binding')
        if b is not None and first(b.targetPathList) == root.path.AppendPath('Looks/plaster'):
            out.append(k.name)
    return out


class Graph:
    """MaterialX nodes written as Sdf specs into one material."""

    def __init__(self, mat):
        from pxr import Sdf
        self.Sdf, self.mat, self.n = Sdf, mat, 0
        self.T = dict(float=Sdf.ValueTypeNames.Float, vector3=Sdf.ValueTypeNames.Vector3f, color3=Sdf.ValueTypeNames.Color3f,
                      string=Sdf.ValueTypeNames.String, integer=Sdf.ValueTypeNames.Int)

    def node(self, nid, out, **inputs):
        """inputs: name=(type, value) or name=(type, path of an output)."""
        Sdf = self.Sdf
        self.n += 1
        s = Sdf.PrimSpec(self.mat, f'tat{self.n:02d}', Sdf.SpecifierDef, 'Shader')
        Sdf.AttributeSpec(s, 'info:id', Sdf.ValueTypeNames.Token, Sdf.VariabilityUniform).default = nid
        for k, (t, v) in inputs.items():
            a = Sdf.AttributeSpec(s, f'inputs:{k}', self.T[t])
            if isinstance(v, Sdf.Path):
                a.connectionPathList.explicitItems = [v]
            else:
                a.default = v
        Sdf.AttributeSpec(s, f'outputs:{out}', self.T['float' if out != 'out' else self.out_type(nid)])
        return s.path.AppendProperty('outputs:out')

    @staticmethod
    def out_type(nid):
        for t in ('color3', 'vector3', 'float'):
            if nid.endswith(t) or nid.endswith(t + 'FA'):
                return t
        return 'float'


def wear_material(src_layer, src_path, out, dst_path, sand):
    """A light house's plaster copied to dst_path, its wear masks from the position and per-house primvars."""
    from pxr import Sdf
    Sdf.CopySpec(src_layer, src_path, out, dst_path)
    mat = out.GetPrimAtPath(dst_path)
    g = Graph(mat)
    F, V, C = 'float', 'vector3', 'color3'

    def gp(name, default):
        t = C if isinstance(default, tuple) else F
        return g.node(f'ND_geompropvalue_{t}', 'out', geomprop=('string', name), default=(t, default))
    pos = g.node('ND_position_vector3', 'out', space=('string', 'object'))
    nrm = g.node('ND_normal_vector3', 'out', space=('string', 'object'))
    seed, age = gp('tat_seed', 0.0), gp('tat_age', 0.4)
    eaves, band = gp('tat_eaves', 3.0), gp('tat_band', 0.45)
    tone = gp('tat_tone', (1.0, 1.0, 1.0))
    ps = g.node('ND_add_vector3', 'out', in1=(V, pos), in2=(V, g.node('ND_convert_float_vector3', 'out', **{'in': (F, seed)})))
    y = g.node('ND_separate3_vector3', 'outy', **{'in': (V, pos)}).GetPrimPath().AppendProperty('outputs:outy')
    ny = g.node('ND_separate3_vector3', 'outy', **{'in': (V, nrm)}).GetPrimPath().AppendProperty('outputs:outy')
    vert = g.node('ND_subtract_float', 'out', in1=(F, 1.0), in2=(F, g.node('ND_absval_float', 'out', **{'in': (F, ny)})))
    # the foot: splash and damp up to the band, its edge ragged
    edge = g.node('ND_fractal3d_float', 'out', amplitude=(F, 0.07), octaves=('integer', 2),
                  position=(V, g.node('ND_multiply_vector3FA', 'out', in1=(V, ps), in2=(F, 2.5))))
    yy = g.node('ND_add_float', 'out', in1=(F, y), in2=(F, edge))
    lo = g.node('ND_subtract_float', 'out', in1=(F, band), in2=(F, 0.10))
    hi = g.node('ND_add_float', 'out', in1=(F, band), in2=(F, 0.12))
    above = g.node('ND_smoothstep_float', 'out', **{'in': (F, yy)}, low=(F, lo), high=(F, hi))
    foot = g.node('ND_multiply_float', 'out', in1=(F, vert), in2=(F, g.node('ND_subtract_float', 'out', in1=(F, 1.0), in2=(F, above))))
    # dirt: streaks falling from the eaves on walls, dust on tops
    n1 = g.node('ND_noise3d_float', 'out', amplitude=(F, 0.5), pivot=(F, 0.5),
                position=(V, g.node('ND_multiply_vector3', 'out', in1=(V, ps), in2=(V, (7.0, 0.3, 7.0)))))
    n2 = g.node('ND_noise3d_float', 'out', amplitude=(F, 0.5), pivot=(F, 0.5),
                position=(V, g.node('ND_multiply_vector3', 'out', in1=(V, ps), in2=(V, (23.0, 0.8, 23.0)))))
    streak = g.node('ND_add_float', 'out', in1=(F, g.node('ND_multiply_float', 'out', in2=(F, 0.75),
                    in1=(F, g.node('ND_smoothstep_float', 'out', **{'in': (F, n1)}, low=(F, 0.42), high=(F, 0.72))))),
                    in2=(F, g.node('ND_multiply_float', 'out', in1=(F, n2), in2=(F, 0.25))))
    dtop = g.node('ND_max_float', 'out', in1=(F, g.node('ND_subtract_float', 'out', in1=(F, eaves), in2=(F, y))), in2=(F, 0.0))
    fall = g.node('ND_exp_float', 'out', **{'in': (F, g.node('ND_multiply_float', 'out', in1=(F, dtop), in2=(F, -1 / 1.4)))})
    wall_dirt = g.node('ND_clamp_float', 'out', low=(F, 0.0), high=(F, 1.0), **{'in': (F, g.node('ND_multiply_float', 'out',
                       in1=(F, g.node('ND_multiply_float', 'out', in1=(F, vert), in2=(F, fall))),
                       in2=(F, g.node('ND_multiply_float', 'out', in1=(F, streak), in2=(F, g.node('ND_add_float', 'out', in1=(F, 0.6), in2=(F, age)))))))})
    top = g.node('ND_smoothstep_float', 'out', **{'in': (F, ny)}, low=(F, 0.6), high=(F, 0.62))
    dust = g.node('ND_multiply_float', 'out', in2=(F, 0.15), in1=(F, g.node('ND_noise3d_float', 'out', amplitude=(F, 0.5), pivot=(F, 0.5),
                  position=(V, g.node('ND_multiply_vector3FA', 'out', in1=(V, ps), in2=(F, 2.0))))))
    dirt = g.node('ND_mix_float', 'out', bg=(F, wall_dirt), fg=(F, dust), mix=(F, top))
    # broken patches: more with age, more at the foot
    patch = g.node('ND_smoothstep_float', 'out', low=(F, 0.5), high=(F, 0.8), **{'in': (F, g.node('ND_fractal3d_float', 'out',
                   amplitude=(F, 0.5), octaves=('integer', 3), position=(V, g.node('ND_multiply_vector3FA', 'out', in1=(V, ps), in2=(F, 0.7)))))})
    chip = g.node('ND_clamp_float', 'out', low=(F, 0.0), high=(F, 1.0), **{'in': (F, g.node('ND_multiply_float', 'out', in1=(F, age),
                  in2=(F, g.node('ND_add_float', 'out', in1=(F, g.node('ND_add_float', 'out', in1=(F, 0.15),
                  in2=(F, g.node('ND_multiply_float', 'out', in1=(F, foot), in2=(F, 0.45))))),
                  in2=(F, g.node('ND_multiply_float', 'out', in1=(F, patch), in2=(F, 0.85)))))))})
    made = dict(foot=foot, dirt=dirt, chipmask=chip)
    # the material's own primvar readers -> these
    readers = {}
    for sh in mat.nameChildren:
        sid = sh.attributes.get('info:id')
        gpn = sh.attributes.get('inputs:geomprop')
        if sid is not None and sid.default == 'ND_geompropvalue_float' and gpn is not None and gpn.default in made:
            readers[sh.path.AppendProperty('outputs:out')] = made[gpn.default]
    for sh in mat.nameChildren:
        for a in sh.attributes:
            src = first(a.connectionPathList)
            if src is not None and src in readers:
                a.connectionPathList.explicitItems = [readers[src]]
    # the coat, then sand on the flat roofs
    surf, base = plaster_surface(mat)
    toned = g.node('ND_multiply_color3', 'out', in1=(C, base), in2=(C, tone))
    roof = g.node('ND_smoothstep_float', 'out', **{'in': (F, ny)}, low=(F, 0.85), high=(F, 0.97))
    lay = g.node('ND_smoothstep_float', 'out', low=(F, 0.3), high=(F, 0.75), **{'in': (F, g.node('ND_add_float', 'out',
                 in1=(F, g.node('ND_fractal3d_float', 'out', amplitude=(F, 0.5), octaves=('integer', 3),
                 position=(V, g.node('ND_multiply_vector3FA', 'out', in1=(V, ps), in2=(F, 0.45))))),
                 in2=(F, g.node('ND_multiply_float', 'out', in1=(F, age), in2=(F, 0.6)))))})
    grain = g.node('ND_add_float', 'out', in1=(F, 0.85), in2=(F, g.node('ND_multiply_float', 'out', in2=(F, 0.3),
                   in1=(F, g.node('ND_noise3d_float', 'out', amplitude=(F, 0.5), pivot=(F, 0.5),
                   position=(V, g.node('ND_multiply_vector3FA', 'out', in1=(V, ps), in2=(F, 3.0))))))))
    sandc = g.node('ND_multiply_color3FA', 'out', in1=(C, tuple(float(x) for x in sand)), in2=(F, grain))
    cover = g.node('ND_multiply_float', 'out', in1=(F, roof), in2=(F, lay))
    final = g.node('ND_mix_color3', 'out', bg=(C, toned), fg=(C, sandc), mix=(F, cover))
    surf.attributes['inputs:base_color'].connectionPathList.explicitItems = [final]
    mat.documentation = ('a light house\'s plaster (tone_spread.py): the foot, dirt and broken patches from the position and '
                         'the house\'s tat_age/tat_seed/tat_eaves/tat_band; its coat tat_tone; sand on the flat roofs')
    return g.n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--variants', type=int, default=4)
    a = ap.parse_args()
    from pxr import Sdf
    rec = json.load(open(RECIPE, encoding='utf-8'))
    plan = json.load(open(os.path.join(M, 'plan.json'), encoding='utf-8'))
    eaves_of = {h['id'].replace('-', '_'): float(h.get('eaves', h.get('height', 3.0))) for h in plan['houses']}
    town = Sdf.Layer.FindOrOpen(os.path.join(M, 'town.usd'))
    houses = town.GetPrimAtPath('/World/Town/Houses')
    names = sorted(h.name for h in houses.nameChildren)
    look = coats(rec, names, a.seed)
    sand = colour(rec['ground']['chroma'], rec['ground']['lum'])
    tdir = os.path.join(M, 'tone')
    os.makedirs(tdir, exist_ok=True)
    vs = sorted(d for d in os.listdir(tdir) if d.startswith('v') and d[1:].isdigit())
    v = 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))
    os.makedirs(os.path.join(tdir, v), exist_ok=True)
    out = Sdf.Layer.CreateNew(os.path.join(tdir, v, 'tone.usda'))
    out.defaultPrim = 'World'
    out.documentation = __doc__.split('\n\n')[0]

    def over(path):
        Sdf.CreatePrimInLayer(out, path)
        for p in path.GetPrefixes():
            s = out.GetPrimAtPath(p)
            if not s.typeName:
                s.specifier = Sdf.SpecifierOver
        return out.GetPrimAtPath(path)

    def pv(spec, name, t, value):
        a = Sdf.AttributeSpec(spec, f'primvars:{name}', t)
        a.default = value
        a.SetInfo('interpolation', 'constant')

    rng = np.random.default_rng(a.seed + 1)
    light = [nm for nm in names if os.path.exists(os.path.join(M, 'houses', nm, 'current.json'))
             and json.load(open(os.path.join(M, 'houses', nm, 'current.json'), encoding='utf-8')).get('light')]
    light_set = set(light)
    pick = set(str(x) for x in rng.choice(light, size=min(a.variants, len(light)), replace=False))
    donors, counts, nodes = [], dict(full=0, light=0, sand=0), 0
    over(Sdf.Path(LOOKS)).specifier = Sdf.SpecifierDef
    out.GetPrimAtPath(LOOKS).typeName = 'Scope'
    for h in houses.nameChildren:
        refs = list(h.referenceList.prependedItems) or list(h.referenceList.explicitItems)
        if not refs:
            continue
        cur = {'light': h.name in light_set}
        lay = Sdf.Layer.FindOrOpen(house_file(M, refs[0].assetPath))
        if lay is None:
            continue
        own = Sdf.Path('/' + (lay.defaultPrim or 'House'))
        base = Sdf.Path(f'/World/Town/Houses/{h.name}')
        kind, gain, age, seed, band = look[h.name]
        mat = lay.GetPrimAtPath(own.AppendPath('Looks/plaster'))
        if mat is None:
            continue
        if h.name in pick:
            path = Sdf.Path(f'{LOOKS}/light_plaster_{len(donors)}')
            nodes = wear_material(lay, mat.path, out, path, sand)
            donors.append(path)
        if cur.get('light'):
            meshes = plaster_meshes(lay)
            if not meshes or not donors:
                cur['light'] = False      # before the first donor: keep its own plaster, toned like a full house
            else:
                target = donors[int(rng.integers(len(donors)))]
                for mname in meshes:
                    s = over(base.AppendChild(mname))
                    s.SetInfo('apiSchemas', Sdf.TokenListOp.Create(prependedItems=['MaterialBindingAPI']))
                    r = Sdf.RelationshipSpec(s, 'material:binding')
                    r.targetPathList.explicitItems = [target]
                    pv(s, 'tat_tone', Sdf.ValueTypeNames.Color3f, tuple(float(x) for x in gain))
                    pv(s, 'tat_age', Sdf.ValueTypeNames.Float, age)
                    pv(s, 'tat_seed', Sdf.ValueTypeNames.Float, seed)
                    pv(s, 'tat_eaves', Sdf.ValueTypeNames.Float, eaves_of.get(h.name, 3.0))
                    pv(s, 'tat_band', Sdf.ValueTypeNames.Float, band)
                counts['light'] += 1
        if not cur.get('light'):
            surf, src = plaster_surface(mat)
            if surf is not None and src is not None:
                mp = base.AppendPath(mat.path.MakeRelativePath(own))
                t = Sdf.PrimSpec(over(mp), 'tone', Sdf.SpecifierDef, 'Shader')
                Sdf.AttributeSpec(t, 'info:id', Sdf.ValueTypeNames.Token, Sdf.VariabilityUniform).default = 'ND_multiply_color3'
                i1 = Sdf.AttributeSpec(t, 'inputs:in1', Sdf.ValueTypeNames.Color3f)
                i1.connectionPathList.explicitItems = [base.AppendPath(src.MakeRelativePath(own))]
                Sdf.AttributeSpec(t, 'inputs:in2', Sdf.ValueTypeNames.Color3f).default = tuple(float(x) for x in gain)
                Sdf.AttributeSpec(t, 'outputs:out', Sdf.ValueTypeNames.Color3f)
                s = Sdf.PrimSpec(out.GetPrimAtPath(mp), surf.name, Sdf.SpecifierOver)
                Sdf.AttributeSpec(s, 'inputs:base_color', Sdf.ValueTypeNames.Color3f).connectionPathList.explicitItems = \
                    [t.path.AppendProperty('outputs:out')]
                counts['full'] += 1
        sp = h.nameChildren.get('sand')
        if sp is not None and 'material:binding' in sp.relationships:
            over(base.AppendChild('sand')).SetInfo('apiSchemas', Sdf.TokenListOp.Create(prependedItems=['MaterialBindingAPI']))
            counts['sand'] += 1
    out.Save()
    with open(os.path.join(tdir, 'tone.usd'), 'w', newline='\n', encoding='utf-8') as fh:
        fh.write('#usda 1.0\n(\n    doc = "Mos Eisley house coats and wear: points at %s"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                 '    subLayers = [@./%s/tone.usda@]\n)\n' % (v, v))
    json.dump({'version': v}, open(os.path.join(tdir, 'current.json'), 'w', encoding='utf-8'))
    kinds = {}
    for k, *_ in look.values():
        kinds[k] = kinds.get(k, 0) + 1
    json.dump(dict(version=v, seed=a.seed, share=SHARE, age=AGE, wash=WASH, coats=kinds, counts=counts,
                   variants=[str(d) for d in donors], nodes_per_variant=nodes, sand=[round(float(x), 4) for x in sand],
                   recipe='scripts/houdini/world/recipes/tatooine/town.json plaster, ground'),
              open(os.path.join(tdir, v, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    print(f'{v}: coats {kinds}; {counts}; {len(donors)} shared light plasters of {nodes} added nodes')


if __name__ == '__main__':
    main()
