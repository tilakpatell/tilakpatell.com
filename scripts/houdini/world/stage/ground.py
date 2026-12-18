"""The real ground materials on the land lane's tile, laid by its masks.

    hython ground.py [--master C:/Users/tilak/tatooine-master] [--place mouth]

Writes stage/ground_<place>.usda: one MaterialX material, /World/Looks/ground_<place>,
bound to /World/Land/<place>. It copies each surface's own texture nodes from
surfaces/surfaces.usda (so it follows what the surfaces lane publishes) and blends
them on their inputs, never as finished surfaces (PLAN.md):

  score  = mask weight + HEIGHT x the surface's own height (over its p99)
           + NOISE x a metre-scale fractal
  weight = how far each score comes within EDGE of the highest, normalised

so where two grounds meet, the higher of their textures wins grain by grain:
pavement stones stand out of the sand, sand lies in the gaps between them,
and the line between them wanders over metres. Never a soft fade.

Colour, roughness and displacement (metres) are blended with the same
weights. Under surfaces' close ground patches (40 m at 2 cm, near the low
cameras) the land sinks 0.3 m, so the patch is the ground there. The land gets the three settings a displaced mesh states on itself:
true displacement, dicing quality 1 and the largest surface's bound.
"""
import argparse
import os
import sys

from pxr import Sdf

# surface: the land's masks that call for it, and a floor so bare ground is never empty
SURFACES = [
    ('desert_pavement', ['pavement', 'gravel', 'deposit', 'fresh'], 0.15),
    ('wash_sand_rippled', ['sand', 'silt', 'wind'], 0.0),
    ('limestone_cap', ['rock', 'ledge', 'bed', 'block', 'talus'], 0.0),
]
HEIGHT = 0.6        # how much a surface's own relief moves its border
NOISE = 0.35        # how much the border wanders over metres
NOISE_M = 3.0       # the wander's size
EDGE = 0.08         # how sharp the border is, in score


SINK_M = 0.3        # how far the land sinks under a close ground patch
SINK_MARGIN = 0.5   # inside the patch's edge, so the patch always covers where the land drops


def patches(master, place='mouth'):
    """Each of surfaces' close ground patches: its file, its USD x and z extents,
    and whether it lies on the land as it is now (a patch made on an older land
    would hang in the air or lie buried, so it is left out)."""
    import glob
    import numpy as np
    from pxr import Usd, UsdGeom
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import cameras
    hs = cameras.Heights.load(os.path.join(master, 'land', place, 'heights.json'),
                              os.path.join(master, 'land', 'region', 'heights.json'))
    out = []
    import assemble
    for f in sorted(glob.glob(os.path.join(master, *assemble.patch_dir(place).split('/'), '*', 'ground_*.usdc'))):
        st = Usd.Stage.Open(f)
        for p in st.Traverse():
            if p.IsA(UsdGeom.Mesh):
                a = np.asarray(UsdGeom.Mesh(p).GetPointsAttr().Get())
                x0, x1, z0, z1 = float(a[:, 0].min()), float(a[:, 0].max()), float(a[:, 2].min()), float(a[:, 2].max())
                y0, y1 = float(a[:, 1].min()), float(a[:, 1].max())
                try:
                    land = hs((x0 + x1) / 2, -(z0 + z1) / 2)
                except ValueError:
                    land = None
                fits = land is not None and y0 - 1.0 <= land <= y1 + 1.0
                out.append(dict(file=f, box=(x0, x1, z0, z1), heights=(y0, y1), land=land, fits=fits))
                break
    return out


def patch_boxes(master, place='mouth'):
    """USD x and z extents of the patches that lie on the land as it is now."""
    return [p['box'] for p in patches(master, place) if p['fits']]


def land_walls(master, place):
    """The land lane's wall meshes (/World/Land/<place>_walls/*), which carry no masks."""
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(os.path.join(master, 'land', place, 'land.usd'))
    w = st.GetPrimAtPath(f'/World/Land/{place.split("-v")[0]}_walls')
    return [str(c.GetPath()) for c in w.GetChildren() if c.IsA(UsdGeom.Mesh)] if w else []


def out_type(kind):
    """A MaterialX node's output type from its name: ND_<what>_<type>[FA]."""
    t = kind.split('_')[-1]
    t = t[:-2] if t.endswith('FA') else t
    return {'color3': Sdf.ValueTypeNames.Color3f, 'vector3': Sdf.ValueTypeNames.Vector3f,
            'surfaceshader': Sdf.ValueTypeNames.Token}.get(t, Sdf.ValueTypeNames.Float) \
        if not kind.startswith('ND_displacement') else Sdf.ValueTypeNames.Token


def write(master, place, version=None):
    src = Sdf.Layer.FindOrOpen(os.path.join(master, 'surfaces', 'surfaces.usda'))
    lay = Sdf.Layer.CreateAnonymous('.usda')
    lay.ImportFromString('#usda 1.0\n(\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n')
    world = Sdf.CreatePrimInLayer(lay, '/World')
    world.specifier = Sdf.SpecifierOver
    looks = Sdf.CreatePrimInLayer(lay, '/World/Looks')
    looks.specifier = Sdf.SpecifierDef
    looks.typeName = 'Scope'
    tile = place.split('-v')[0]          # mouth-v2 is a version of the tile whose prim is /World/Land/mouth
    mpath = Sdf.Path(f'/World/Looks/ground_{tile}')
    mat = Sdf.CreatePrimInLayer(lay, mpath)
    mat.specifier = Sdf.SpecifierDef
    mat.typeName = 'Material'

    def node(name, kind, **inputs):
        p = mpath.AppendChild(name)
        s = Sdf.CreatePrimInLayer(lay, p)
        s.specifier = Sdf.SpecifierDef
        s.typeName = 'Shader'
        a = Sdf.AttributeSpec(s, 'info:id', Sdf.ValueTypeNames.Token, variability=Sdf.VariabilityUniform)
        a.default = kind
        Sdf.AttributeSpec(s, 'outputs:out', out_type(kind))
        for k, v in inputs.items():
            t, val = v
            at = Sdf.AttributeSpec(s, f'inputs:{k}', t)
            if isinstance(val, Sdf.Path):
                at.connectionPathList.Prepend(val)
            else:
                at.default = val
        return p.AppendProperty('outputs:out')

    F, C, V, S = Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Color3f, Sdf.ValueTypeNames.Vector3f, Sdf.ValueTypeNames.String
    P = node('P', 'ND_position_vector3', space=(S, 'world'))
    Pm = node('Pm', 'ND_multiply_vector3FA', in1=(V, P), in2=(F, 1.0 / NOISE_M))

    masks_read = {}

    def geom(name):
        if name not in masks_read:
            masks_read[name] = node(f'w_{name}', 'ND_geompropvalue_float', geomprop=(S, name), default=(F, 0.0))
        return masks_read[name]

    def add(name, a, b, t=F, kind='float'):
        return node(name, f'ND_add_{kind}', in1=(t, a), in2=(t, b))

    scores, parts, bound = [], [], 0.0
    for i, (sname, masks, floor) in enumerate(SURFACES):
        sm = Sdf.Path(f'/World/Looks/{sname}')
        prim = src.GetPrimAtPath(sm)
        if prim is None:
            raise SystemExit(f'{sname} is not in surfaces.usda')
        tat = prim.customData.get('tat', {})
        p99 = float(tat.get('highM') or 0.03)
        bound = max(bound, float(tat.get('displacementBoundM') or 0.05))
        # the surface's own nodes, renamed, their connections moved with them
        names = [c.name for c in prim.nameChildren]
        for n in names:
            Sdf.CopySpec(src, sm.AppendChild(n), lay, mpath.AppendChild(f'{sname}_{n}'))
        for n in names:
            spec = lay.GetPrimAtPath(mpath.AppendChild(f'{sname}_{n}'))
            for attr in spec.attributes:
                items = list(attr.connectionPathList.GetAddedOrExplicitItems())
                if items:
                    attr.connectionPathList.ClearEdits()
                    for it in items:
                        attr.connectionPathList.Prepend(mpath.AppendChild(f'{sname}_{it.GetParentPath().name}').AppendProperty(it.name))
        albedo = mpath.AppendChild(f'{sname}_albedo').AppendProperty('outputs:out')
        rough = mpath.AppendChild(f'{sname}_dsep').AppendProperty('outputs:outg')
        disp = mpath.AppendChild(f'{sname}_dsep').AppendProperty('outputs:outr')
        # mask weight
        w = None
        for m in masks:
            g = geom(m)
            w = g if w is None else add(f'{sname}_w_{m}', w, g)
        w = node(f'{sname}_wc', 'ND_clamp_float', **{'in': (F, w)}, low=(F, 0.0), high=(F, 1.0))
        w = node(f'{sname}_wf', 'ND_max_float', in1=(F, w), in2=(F, floor))
        h = node(f'{sname}_h', 'ND_multiply_float', in1=(F, disp), in2=(F, HEIGHT / p99))
        po = node(f'{sname}_po', 'ND_add_vector3', in1=(V, Pm), in2=(V, (17.3 * i, 5.1 * i, -9.7 * i)))
        nz = node(f'{sname}_nz', 'ND_fractal3d_float', position=(V, po), amplitude=(F, NOISE), octaves=(Sdf.ValueTypeNames.Int, 3),
                  lacunarity=(F, 2.0), diminish=(F, 0.5))
        sc = add(f'{sname}_score', add(f'{sname}_wh', w, h), nz)
        scores.append(sc)
        parts.append((sname, albedo, rough, disp))

    top = scores[0]
    for i, s in enumerate(scores[1:], 1):
        top = node(f'top{i}', 'ND_max_float', in1=(F, top), in2=(F, s))
    floor_ = node('top_less_edge', 'ND_subtract_float', in1=(F, top), in2=(F, EDGE))
    es = []
    for (sname, *_), s in zip(parts, scores):
        d = node(f'{sname}_above', 'ND_subtract_float', in1=(F, s), in2=(F, floor_))
        es.append(node(f'{sname}_e', 'ND_max_float', in1=(F, d), in2=(F, 0.0)))
    tot = es[0]
    for i, e in enumerate(es[1:], 1):
        tot = add(f'etot{i}', tot, e)
    base, rgh, dsp = None, None, None
    for (sname, albedo, rough, disp), e in zip(parts, es):
        b = node(f'{sname}_b', 'ND_divide_float', in1=(F, e), in2=(F, tot))
        ca = node(f'{sname}_ca', 'ND_multiply_color3FA', in1=(C, albedo), in2=(F, b))
        cr = node(f'{sname}_cr', 'ND_multiply_float', in1=(F, rough), in2=(F, b))
        cd = node(f'{sname}_cd', 'ND_multiply_float', in1=(F, disp), in2=(F, b))
        base = ca if base is None else node(f'{sname}_base', 'ND_add_color3', in1=(C, base), in2=(C, ca))
        rgh = cr if rgh is None else add(f'{sname}_rough', rgh, cr)
        dsp = cd if dsp is None else add(f'{sname}_disp', dsp, cd)

    # under surfaces' close ground patches (surfaces/ground/<shot>/), the land sinks out of
    # sight, so their 2 cm ground is never pierced by the land's own displacement
    boxes = patch_boxes(master, place)
    Psp = node('Psp', 'ND_separate3_vector3', **{'in': (V, P)})
    Psx = Psp.GetPrimPath().AppendProperty('outputs:outx')
    Psz = Psp.GetPrimPath().AppendProperty('outputs:outz')
    under = None
    for k, (x0, x1, z0, z1) in enumerate(boxes):
        m = SINK_MARGIN
        tests = [(Psx, x0 + m, True), (Psx, x1 - m, False), (Psz, z0 + m, True), (Psz, z1 - m, False)]
        inside = None
        for j, (val, edge, above) in enumerate(tests):
            t = node(f'patch{k}_t{j}', 'ND_ifgreater_float', value1=(F, val), value2=(F, edge),
                     in1=(F, 1.0 if above else 0.0), in2=(F, 0.0 if above else 1.0))
            inside = t if inside is None else node(f'patch{k}_i{j}', 'ND_multiply_float', in1=(F, inside), in2=(F, t))
        under = inside if under is None else node(f'patch{k}_or', 'ND_max_float', in1=(F, under), in2=(F, inside))
    if under is not None:
        sink = node('sink', 'ND_multiply_float', in1=(F, under), in2=(F, -SINK_M))
        dsp = add('disp_sunk', dsp, sink)
        bound += SINK_M

    surf = node('surface', 'ND_standard_surface_surfaceshader', base=(F, 1.0), base_color=(C, base), specular=(F, 1.0),
                specular_IOR=(F, 1.55), specular_roughness=(F, rgh))
    dis = node('displacement', 'ND_displacement_float', displacement=(F, dsp), scale=(F, 1.0))
    for out, src_ in (('outputs:mtlx:surface', surf), ('outputs:mtlx:displacement', dis)):
        o = Sdf.AttributeSpec(mat, out, Sdf.ValueTypeNames.Token)
        o.connectionPathList.Prepend(src_)

    # the binding and the three displacement settings, on the land and on its wall
    # meshes; the walls carry no masks, so they are marked rock, all over
    # the walls get a copy with no displacement: diced, nine 120 m boxes already at
    # 0.2 m filled the card's 32 GB (17 Dec); and every close patch's displacement is cut: its
    # mesh is already 2 cm, finer than the 0.25 m below which nothing is displaced (NEWS, 11:56)
    # (with it husk sat 25 minutes on one thread, without it walk rendered in 127 s)
    flat = mpath.GetParentPath().AppendChild(f'ground_{tile}_walls')
    Sdf.CopySpec(lay, mpath, lay, flat)
    fm = lay.GetPrimAtPath(flat)
    for prop in list(fm.properties):
        if 'displacement' in prop.name and prop.name.startswith('outputs:'):
            fm.RemoveProperty(prop)
    Sdf.CreatePrimInLayer(lay, '/World/Looks')
    for cut in ('ground_walk', 'ground_ground', 'ground_wall'):
        pm = Sdf.CreatePrimInLayer(lay, f'/World/Looks/{cut}')
        if pm.specifier != Sdf.SpecifierDef:
            pm.specifier = Sdf.SpecifierOver
        for out in ('outputs:mtlx:displacement', 'outputs:displacement'):
            o = Sdf.AttributeSpec(pm, out, Sdf.ValueTypeNames.Token)
            o.connectionPathList.ClearEditsAndMakeExplicit()
    Sdf.CreatePrimInLayer(lay, '/World/Land').specifier = Sdf.SpecifierOver
    walls = land_walls(master, place)
    for path in [f'/World/Land/{tile}'] + walls:
        for anc in Sdf.Path(path).GetPrefixes()[:-1]:
            if not lay.GetPrimAtPath(anc):
                Sdf.CreatePrimInLayer(lay, anc).specifier = Sdf.SpecifierOver
        land = Sdf.CreatePrimInLayer(lay, path)
        land.specifier = Sdf.SpecifierOver
        land.SetInfo('apiSchemas', Sdf.TokenListOp.Create(prependedItems=['MaterialBindingAPI']))
        r = Sdf.RelationshipSpec(land, 'material:binding')
        r.targetPathList.Prepend(flat if path in walls else mpath)
        for name, t, v in (('primvars:karma:object:truedisplace', Sdf.ValueTypeNames.Int, 0 if path in walls else 1),
                           ('primvars:karma:object:dicingquality', F, 1.0),
                           ('primvars:karma:object:displacebound', F, round(bound * 1.1, 4))):
            Sdf.AttributeSpec(land, name, t).default = v
        if path in walls:
            rock = Sdf.AttributeSpec(land, 'primvars:rock', F)
            rock.default = 1.0
            rock.SetInfo('interpolation', 'constant')

    import assemble
    path = os.path.join(master, *assemble.ground_look(assemble.stage_dir(place, version), place).split('/'))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    lay.Export(path + '.new.usda')
    os.replace(path + '.new.usda', path)
    return path, bound


FINEST_DISPLACED = 0.25   # m: a mesh finer than this is not displaced again (NEWS, 17 Dec 11:56)


def write_cuts(master, place, version=None, out=None):
    """{stage version}/cuts.usda: the displacement of every close patch whose mesh is already
    finer than FINEST_DISPLACED is cut, whoever binds the land; the patch keeps its look."""
    import json
    import assemble
    lay = Sdf.Layer.CreateAnonymous('cuts.usda')
    lay.defaultPrim = 'World'
    cut = []
    for p in patches(master, place):
        if not p['fits']:
            continue
        gj = os.path.join(os.path.dirname(p['file']), 'ground.json')
        g = json.load(open(gj)) if os.path.exists(gj) else {}
        cell = float(g.get('meshCellM') or 0.02)
        if cell >= FINEST_DISPLACED:
            continue
        shot = g.get('shot') or os.path.basename(os.path.dirname(p['file']))
        for anc in ('/World', '/World/Looks', '/World/Ground'):
            Sdf.CreatePrimInLayer(lay, anc).specifier = Sdf.SpecifierOver
        look = Sdf.CreatePrimInLayer(lay, f'/World/Looks/ground_{shot}')
        look.specifier = Sdf.SpecifierOver
        for out in ('outputs:mtlx:displacement', 'outputs:displacement'):
            Sdf.AttributeSpec(look, out, Sdf.ValueTypeNames.Token).connectionPathList.ClearEditsAndMakeExplicit()
        mesh = Sdf.CreatePrimInLayer(lay, f'/World/Ground/{shot}')
        mesh.specifier = Sdf.SpecifierOver
        Sdf.AttributeSpec(mesh, 'primvars:karma:object:truedisplace', Sdf.ValueTypeNames.Int).default = 0
        cut.append(f'{shot} ({cell} m)')
    path = out or os.path.join(master, *assemble.stage_dir(place, version).split('/'), 'cuts.usda')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    lay.Export(path + '.new.usda')
    os.replace(path + '.new.usda', path)
    return path, cut


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth')
    ap.add_argument('--version', type=int, default=None, help='the stage version folder, stage/v<N>')
    a = ap.parse_args(argv)
    for p in patches(a.master, a.place):
        print(f'patch {os.path.basename(p["file"])}: heights {p["heights"][0]:.1f}..{p["heights"][1]:.1f}, '
              f'land {p["land"] if p["land"] is None else round(p["land"], 1)}: {"on the land" if p["fits"] else "not on this land, left out"}')
    cpath, cut = write_cuts(a.master, a.place, a.version)
    print(cpath, 'displacement cut on', ', '.join(cut) or 'nothing')
    path, bound = write(a.master, a.place, a.version)
    print(path, f'bound {bound:.4f} m, walls bound: {len(land_walls(a.master, a.place))}')


if __name__ == '__main__':
    main()
