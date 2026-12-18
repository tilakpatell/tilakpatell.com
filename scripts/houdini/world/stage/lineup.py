"""Every model so far, at its true size, in a row on the fan in front of the canyon mouth, and in
its place in the world (the owner, 17 December: "show every photoreal model").

    lineup.build(master, vdir, ground, heights) -> (lineup.usda, context.usda, labels)

The row: the generated candidates (gen_convert.py's parts, put together as each brief.json says),
the Tripo Tusken, every published model under models/<name>/ (scans and the bucket's pieces), and
our 1.8 m figure, each standing on the ground with a label anchor above it. Big things in a back
row, small ones in front. In their places: the Tusken in the canyon walk, the skiff and the
Khetanna over the Pit of Carkoon, the Sarlacc in it, Anakin's home in Mos Espa, Jabba's palace.
The places come from planet/places.json and the briefs; where no land is published yet they stand
on the datum.
"""
import glob
import json
import math
import os
import re

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
BIG_M = 6.0
LEVELS = set()


def rel(p, base):
    return os.path.relpath(p, base).replace('\\', '/')


def root_prim(path):
    """'' when the file names its default prim, else '</first root prim>' (the bucket's levels name none)."""
    from pxr import Sdf
    lay = Sdf.Layer.FindOrOpen(path)
    if lay is None or lay.defaultPrim:
        return ''
    roots = [p.name for p in lay.rootPrims]
    if not roots:
        for sub in lay.subLayerPaths:
            r = root_prim(os.path.join(os.path.dirname(path), sub))
            if r:
                return r
        return ''
    return f'</{roots[0]}>'


def prim_name(name):
    """A model's name as a USD prim name ('cap-01' -> 'cap_01')."""
    s = re.sub(r'[^A-Za-z0-9_]', '_', str(name))
    return s if s and not s[0].isdigit() else '_' + s


def ref_prim(name, path, base, t=(0, 0, 0), yaw=0.0, scale=None, indent='        '):
    roll = 0.0
    if isinstance(yaw, tuple):          # (yaw, roll about Z): a part generated lying down
        yaw, roll = yaw
    lines = [f'{indent}def Xform "{prim_name(name)}" (', f'{indent}    prepend references = @{rel(path, base)}@{root_prim(path)}', f'{indent})', f'{indent}{{',
             f'{indent}    double3 xformOp:translate = ({t[0]:.3f}, {t[1]:.3f}, {t[2]:.3f})', f'{indent}    float xformOp:rotateY = {yaw:.2f}',
             f'{indent}    float xformOp:rotateZ = {roll:.2f}']
    order = '"xformOp:translate", "xformOp:rotateY", "xformOp:rotateZ"'
    if scale:
        lines.append(f'{indent}    float3 xformOp:scale = ({scale:.4f}, {scale:.4f}, {scale:.4f})')
        order += ', "xformOp:scale"'
    lines += [f'{indent}    uniform token[] xformOpOrder = [{order}]', f'{indent}}}']
    return lines


def subjects(master, gen_dir):
    """[(name, label, [(part name, usd, (x, y, z), yaw)], footprint (w, d), height)] for every model."""
    out = []
    parts = json.load(open(os.path.join(gen_dir, 'parts.json'))) if os.path.exists(os.path.join(gen_dir, 'parts.json')) else {}
    # a subject the models lane has published comes from its published file; its candidate parts are left out
    published = {os.path.basename(d) for d in glob.glob(os.path.join(master, 'models', '*')) if os.path.exists(os.path.join(d, os.path.basename(d) + '.usd'))}
    P = lambda s, p: (os.path.join(gen_dir, parts[s][p]['usd']), parts[s][p]['sizeM']) if p in parts.get(s, {}) and s not in published else (None, None)

    def add(name, label, items):
        items = [i for i in items if i[1]]
        if not items:
            return
        if any(i[4] is None for i in items):
            out.append((name, label, [i[:4] for i in items], (float('nan'), float('nan')), None))
            return
        xs = [i[2][0] for i in items]
        zs = [i[2][2] for i in items]
        sizes = [i[4] for i in items]
        w = max(x + s[0] / 2 for x, s in zip(xs, sizes)) - min(x - s[0] / 2 for x, s in zip(xs, sizes))
        d = max(z + s[2] / 2 for z, s in zip(zs, sizes)) - min(z - s[2] / 2 for z, s in zip(zs, sizes))
        h = max(i[2][1] + i[4][1] for i in items)
        out.append((name, label, [i[:4] for i in items], (w, d), h))

    # the skiff: hull, six rails at the brief's places on the 1.2 m deck (its mast and plank are not generated yet)
    hull, hs_ = P('bantha_ii_skiff', 'hull_deck')
    rail, rs = P('bantha_ii_skiff', 'rail_section')
    if hull:
        items = [('hull_deck', hull, (0, 0, 0), 0, hs_)]
        for k, (x, z, yaw) in enumerate([(-1.6, -3.4, 0), (-1.6, 0, 0), (-1.6, 3.4, 0), (1.6, -3.4, 0), (1.6, 3.4, 0), (0, 4.4, 90)]):
            if rail:
                items.append((f'rail_{k:02d}', rail, (x, 1.2, z), yaw, rs))
        add('bantha_ii_skiff', 'skiff (candidate)', items)
    # the Khetanna: hull, the lounge on the 4.5 m main deck, a rig unit fore and aft
    hull, hs_ = P('khetanna', 'hull_deck')
    if hull:
        lounge, ls = P('khetanna', 'lounge')
        rig, rgs = P('khetanna', 'rig_unit')
        add('khetanna', 'Khetanna (candidate)', [('hull_deck', hull, (0, 0, 0), 0, hs_), ('lounge', lounge, (0, 4.5, 0), 0, ls),
                                                  ('rig_fore', rig, (0, 4.5, 13), 0, rgs), ('rig_aft', rig, (0, 4.5, -13), 0, rgs)])
    # the Sarlacc: mouth, the tongue out of its throat, eight tentacles round the lip
    mouth, ms = P('sarlacc', 'mouth')
    if mouth:
        tongue, ts = P('sarlacc', 'beaked_tongue')
        tent, tns = P('sarlacc', 'tentacle_a')
        r = max(ms[0], ms[2]) / 2
        items = [('mouth', mouth, (0, 0, 0), 0, ms)]
        if tongue:
            items.append(('beaked_tongue', tongue, (0, max(ms[1] - 1.5, 0), 0), 0, ts))
        for k in range(8):
            a = math.radians(k * 45 + 9 * math.sin(k * 7.1))
            if tent:
                items.append((f'tentacle_{k:02d}', tent, (r * math.sin(a), 0, r * math.cos(a)), math.degrees(a), tns))
        add('sarlacc', 'Sarlacc (candidate)', items)
    # Anakin's home: the hovel, a cell stack either side along the alley
    hov, hvs = P('anakin_home', 'hovel_unit')
    if hov:
        cell, cs = P('anakin_home', 'cell_stack')
        add('anakin_home', "Anakin's home (candidate)", [('hovel_unit', hov, (5, 0, -4), 0, hvs),
                                                          ('cell_stack_00', cell, (5 - hvs[0] / 2 - (cs or [0])[0] / 2 - 0.5, 0, -4), 0, cs),
                                                          ('cell_stack_01', cell, (5 + hvs[0] / 2 + (cs or [0])[0] / 2 + 0.5, 0, -4), 0, cs)])
    # the Meshy Tusken: body, gaffi upright at its right hand (0.35 m of shaft below the fist)
    body, bs = P('tusken_raider', 'body')
    if body:
        gaffi, gs = P('tusken_raider', 'gaffi')
        add('tusken_meshy', 'Tusken, Meshy (candidate)', [('body', body, (0, 0, 0), 0, bs),
                                                         # generated lying along x: stood up, its bottom 0.6 m over the ground
                                                         ('gaffi', gaffi, (-(bs[0] / 2) - 0.05, 0.6 + gs[0] / 2, 0.1), (0, 90.0), (gs[1], gs[0], gs[2]))])
    tr = os.path.join(master, 'life', 'scale', 'tusken_test_standin.usd')
    if os.path.exists(tr):
        add('tusken_tripo', 'Tusken, Tripo (candidate)', [('figure', tr, (0, 0.02, 0), 0, (1.3, 1.9, 0.5))])
    # every published model
    for d in sorted(glob.glob(os.path.join(master, 'models', '*'))):
        name = os.path.basename(d)
        f = os.path.join(d, f'{name}.usd')
        if name.startswith('_') or not os.path.exists(f):
            continue
        meta = {}
        for mp in [os.path.join(d, 'meta.json')] + sorted(glob.glob(os.path.join(d, 'v[0-9][0-9][0-9]', 'meta.json')))[-1:]:
            if os.path.exists(mp):
                meta = json.load(open(mp))
                break
        if meta.get('kind') == 'level':
            LEVELS.add(name)          # a whole level (the palace): in its place, not in the row
        b = meta.get('bounds') or meta.get('boundsM')
        if isinstance(b, dict) and 'min' in b:
            b = [x - y for x, y in zip(b['max'], b['min'])]
        add(name, name.replace('_', ' '), [(name, f, (0, 0, 0), 0, tuple(b) if b and len(b) == 3 else None)])
    fig = os.path.join(master, 'models', 'person_farmer', 'person_farmer.usd')
    if not os.path.exists(fig):
        fig = os.path.join(master, 'life', 'scale', 'figure_neutral.usd')
    add('person', 'person 1.8 m', [('figure', fig, (0, 0, 0), 0, None)])          # measured from its file
    return out


def measure(path):
    """(w, h, d) of a model file that states no size, from its own bounds."""
    from pxr import Usd, UsdGeom
    import scale_check
    b = scale_check.bounds_of(path)
    s = b.GetSize()
    return (float(s[0]), float(s[1]), float(s[2])), float(b.GetMin()[1])


def build(master, vdir, ground, recipe, cameras_mod, look_at):
    gen = os.path.join(vdir, 'gen')
    if not os.path.exists(os.path.join(gen, 'parts.json')):      # the newest converted candidates of an earlier version
        found = sorted(glob.glob(os.path.join(os.path.dirname(vdir), 'v[0-9][0-9][0-9]', 'gen', 'parts.json')))
        gen = os.path.dirname(found[-1]) if found else gen
    subs = subjects(master, gen)
    # sizes for published models that state none
    fixed = [list(s) for s in subs]
    for row in fixed:
        if row[3][0] != row[3][0] or row[4] is None or not row[3][0]:
            (w, hh, d), _ = measure(row[2][0][1])
            row[3], row[4] = (w, d), hh
    lu = recipe['lineup']
    row_items = [r for r in fixed if r[0] not in LEVELS]
    back = [r for r in row_items if r[4] > BIG_M or max(r[3]) > 12]
    front = [r for r in row_items if r not in back]
    lines = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '', 'over "World"', '{',
             '    def Xform "Lineup" (', '        doc = "every model so far at its true size (lineup.py); candidates are marked"', '    )', '    {']
    labels = []
    rows_out = {}
    for row_name, row, north in (('back', back, lu['northBack']), ('front', front, lu['northFront'])):
        width = sum(r[3][0] for r in row) + lu['gapM'] * max(len(row) - 1, 0)
        x = lu['centreEast'] - width / 2
        for name, label, items, (w, d), h in row:
            cx = x + w / 2
            corners = np.array([[cx - w / 2, north - d / 2], [cx + w / 2, north - d / 2], [cx - w / 2, north + d / 2], [cx + w / 2, north + d / 2], [cx, north]])
            gy = float(np.nanmin(ground(corners[:, 0], corners[:, 1])))       # the lowest ground under it: nothing floats
            lines += [f'        def Xform "{prim_name(name)}" (', f'            doc = "{label}"', '        )', '        {',
                      f'            double3 xformOp:translate = ({cx:.3f}, {gy:.3f}, {-north:.3f})', '            uniform token[] xformOpOrder = ["xformOp:translate"]']
            for pn, usd, (px, py, pz), yaw, *_ in items:
                lines += ref_prim(pn, usd, vdir, (px, py, pz), yaw, indent='            ')
            lines += ['        }']
            labels.append(dict(name=name, text=f'{label} · {h:.1f} m', anchor=[cx, gy + h + 0.4 + 0.02 * w, -north], row=row_name))
            x += w + lu['gapM']
        rows_out[row_name] = width
    lines += ['    }']
    # the two cameras on the row, from the south
    cams = []
    hf = math.atan(18.0 / lu['focal'])
    for cam, width, north, hmax in (('lineup', max(rows_out.values()), (lu['northBack'] + lu['northFront']) / 2, max(r[4] for r in row_items)),
                                    ('lineup_front', rows_out.get('front', 10), lu['northFront'], max([r[4] for r in front] or [2]))):
        dist = (width / 2) / math.tan(hf) * 1.08
        e, n = lu['centreEast'], north - dist
        ey = float(ground(np.array([e]), np.array([n]))[0])
        eye = (e, max(ey, 0) + max(1.7, 0.12 * dist), -n)
        target = (lu['centreEast'], float(ground(np.array([e]), np.array([north]))[0]) + 0.35 * hmax, -north)
        mtx = look_at(eye, target)
        rows_m = ', '.join('(' + ', '.join(f'{v:.6f}' for v in r) + ')' for r in mtx)
        cams += [f'        def Camera "{cam}"', '        {', f'            float focalLength = {lu["focal"]}', '            float horizontalAperture = 36',
                 '            float verticalAperture = 20.25', '            float2 clippingRange = (0.1, 200000)',
                 f'            matrix4d xformOp:transform = ({rows_m})', '            uniform token[] xformOpOrder = ["xformOp:transform"]', '        }']
    lines += ['    over "Cameras"', '    {'] + cams + ['    }', '}', '']
    lp = os.path.join(vdir, 'lineup.usda')
    open(lp, 'w', newline='\n').write('\n'.join(lines))
    json.dump(labels, open(os.path.join(vdir, 'lineup_labels.json'), 'w'), indent=1)
    return lp, labels, fixed


def context(master, vdir, recipe, fixed, ground_at, look_at):
    """The models in their places, and a camera on each place."""
    by = {r[0]: r for r in fixed}
    ctx = recipe['tourPlaces']
    lines = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '', 'over "World"', '{',
             '    def Xform "Context" (', '        doc = "the models in their places (lineup.py)"', '    )', '    {']
    cams = []
    figs = []
    fig = os.path.join(master, 'models', 'person_farmer', 'person_farmer.usd')
    if not os.path.exists(fig):
        fig = os.path.join(master, 'life', 'scale', 'figure_neutral.usd')
    for key, spec in ctx.items():
        if not isinstance(spec, dict):
            continue
        e0, n0 = spec['at']
        g0 = ground_at(e0, n0)
        for item in spec.get('models', []):
            r = by.get(item['model'])
            if not r:
                continue
            de, dn = item.get('offset', [0, 0])
            e, n = e0 + de, n0 + dn
            y = ground_at(e, n) + item.get('floatM', 0.0) + item.get('sinkM', 0.0)
            lines += [f'        def Xform "{prim_name(key + "_" + item["model"])}"', '        {',
                      f'            double3 xformOp:translate = ({e:.3f}, {y:.3f}, {-n:.3f})',
                      f'            float xformOp:rotateY = {item.get("yawDeg", 0.0):.2f}',
                      '            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]']
            for pn, usd, (px, py, pz), yaw, *_ in r[2]:
                lines += ref_prim(pn, usd, vdir, (px, py, pz), yaw, indent='            ')
            lines += ['        }']
        c = spec.get('camera')
        if c:
            eye = (e0 + c['eye'][0], g0 + c['eye'][1], -(n0 + c['eye'][2]))
            tgt = (e0 + c['look'][0], g0 + c['look'][1], -(n0 + c['look'][2]))
            mtx = look_at(eye, tgt)
            rows_m = ', '.join('(' + ', '.join(f'{v:.6f}' for v in rr) + ')' for rr in mtx)
            # our figure 10 m along the view, on the ground, for scale (scale_check.person)
            ve, vn = c['look'][0] - c['eye'][0], c['look'][2] - c['eye'][2]
            vd = math.hypot(ve, vn) or 1.0
            fe, fn = e0 + c['eye'][0] + ve / vd * min(10.0, vd * 0.6), n0 + c['eye'][2] + vn / vd * min(10.0, vd * 0.6)
            figs += [f'        def Xform "{key}"', '        {', f'            double3 xformOp:translate = ({fe:.3f}, {ground_at(fe, fn):.3f}, {-fn:.3f})',
                     f'            float xformOp:rotateY = {math.degrees(math.atan2(-ve, vn)):.1f}', '            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]',
                     f'            def Xform "figure" (prepend references = @{rel(fig, vdir)}@)', '            {', '            }', '        }']
            cams += [f'        def Camera "{key}"', '        {', f'            float focalLength = {c["focal"]}', '            float horizontalAperture = 36',
                     '            float verticalAperture = 20.25', '            float2 clippingRange = (0.1, 400000)',
                     f'            matrix4d xformOp:transform = ({rows_m})', '            uniform token[] xformOpOrder = ["xformOp:transform"]', '        }']
    lines += ['    }', '    over "Scale"', '    {'] + figs + ['    }', '    over "Cameras"', '    {'] + cams + ['    }', '}', '']
    cp = os.path.join(vdir, 'context.usda')
    open(cp, 'w', newline='\n').write('\n'.join(lines))
    return cp, list(ctx)
