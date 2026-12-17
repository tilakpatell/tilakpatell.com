"""The scale check, part of the check before every frame (FINISH.md, 'The world': one ruler, the metre).

1. Models against the sources: every model a frame's layers reference under models/<name>/ (or life/)
   whose meta.json states its measured size is held to its row in planet/sizes.json: inside the row's
   range when it has one, else within 5% of its height (or length). A model with no row is listed, not failed.
2. A person for scale in every shot: the figure at /World/Scale/<shot> is in the stage and stands
   1.8 m within 5% (PLAN, "Scale").

Tested by test_scale_check.py (the matching and the tolerance).
"""
import glob
import json
import os
import re

TOL = 0.05
PERSON = 1.8


def rows(sizes):
    """{normalised name: row} over every kind of thing in planet/sizes.json."""
    out = {}
    for group in ('scale', 'creatures', 'machines', 'buildings', 'props', 'site'):
        table = sizes.get(group)
        for name, row in (table.items() if isinstance(table, dict) else ()):
            if isinstance(row, dict):
                out[norm(name)] = dict(row, group=group, name=name)
    return out


def norm(name):
    """'namaqualand_boulder_02-limestone' -> 'namaqualand_boulder', 'Vaporator-01' -> 'vaporator'."""
    n = name.lower().replace('-', '_')
    n = re.sub(r'(_\d+)+(_[a-z]+)?$', '', n) if re.search(r'_\d+', n) else n
    return n.strip('_')


def measured(meta):
    """(height, longest) in metres from a model's meta.json, or None."""
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    h = meta.get('heightM') if num(meta.get('heightM')) else (meta.get('height') if num(meta.get('height')) else None)
    b = meta.get('bounds') or meta.get('boundsM') or meta.get('size')
    if isinstance(b, dict):
        if 'min' in b and 'max' in b:
            b = [abs(x - y) for x, y in zip(b['max'], b['min'])]
        elif 'size' in b:
            b = b['size']
    if isinstance(b, (list, tuple)) and len(b) == 3 and all(num(v) for v in b):
        h = h or float(b[1])            # Y up
        return float(h), float(max(b))
    return (float(h), float(h)) if h else None


def judge(meta_size, row):
    """None when it agrees, else what is wrong."""
    h, longest = meta_size
    if 'range' in row and isinstance(row['range'], list) and len(row['range']) == 2:
        lo, hi = row['range']
        v = h if 'height' in row else longest
        return None if lo * (1 - TOL) <= v <= hi * (1 + TOL) else f'{v:.2f} m outside {lo}..{hi} m'
    for key, v in (('height', h), ('length', longest), ('size', longest)):
        if isinstance(row.get(key), (int, float)):
            want = float(row[key])
            return None if abs(v - want) <= TOL * want else f'{key} {v:.2f} m against {want} m (more than 5%)'
    return None


def models(stage, master):
    """(faults, unmatched) for every model the stage's layers reference."""
    sizes_path = os.path.join(master, 'planet', 'sizes.json')
    table = rows(json.load(open(sizes_path, encoding='utf-8'))) if os.path.exists(sizes_path) else {}
    seen, faults, unmatched = set(), [], []
    mroot = os.path.normcase(os.path.join(master, 'models'))
    for lay in stage.GetUsedLayers():
        p = os.path.normcase(os.path.abspath(lay.realPath or ''))
        if not p.startswith(mroot + os.sep):
            continue
        name = p[len(mroot) + 1:].split(os.sep)[0]
        if name in seen or name.startswith('_'):
            continue
        seen.add(name)
        mp = os.path.join(master, 'models', name, 'meta.json')
        if not os.path.exists(mp):
            vs = sorted(glob.glob(os.path.join(master, 'models', name, 'v[0-9][0-9][0-9]', 'meta.json')))
            mp = vs[-1] if vs else mp
        meta = json.load(open(mp)) if os.path.exists(mp) else {}
        size = measured(meta)
        row = table.get(norm(name)) or table.get(norm(meta.get('thing', '') or meta.get('from', '') or name))
        if size is None:
            # no size stated: measure the model's own file, and hold that to its row
            from pxr import Usd, UsdGeom
            f = os.path.join(master, 'models', name, f'{name}.usd')
            try:
                b = bounds_of(f)
                s = b.GetSize()
                size = (float(s[1]), float(max(s)))
                unmatched.append(f'{name} (meta.json states no size; measured {size[0]:.1f} m high, {size[1]:.1f} m long)')
            except Exception as e:  # noqa: BLE001
                faults.append(f'scale: models/{name} states no size and its file cannot be measured ({str(e)[:120]})')
                continue
        if row is None:
            unmatched.append(name)
        else:
            bad = judge(size, row)
            if bad:
                faults.append(f'scale: models/{name} {bad} ({row["group"]}.{row["name"]}, {row.get("kind")})')
    return faults, unmatched


def bounds_of(path):
    """The aligned bounds of everything in a file (its root prims together)."""
    from pxr import Gf, Usd, UsdGeom
    st = Usd.Stage.Open(path)
    bc = UsdGeom.BBoxCache(0, ['default', 'render'])
    r = Gf.Range3d()
    for p in st.GetPseudoRoot().GetChildren():
        if p.IsA(UsdGeom.Imageable):
            r.UnionWith(bc.ComputeWorldBound(p).ComputeAlignedRange())
    if r.IsEmpty():
        raise ValueError('nothing to measure')
    return r


def person(stage, shot, path=None):
    """None when a 1.8 m figure (within 5%) stands for this shot, else the fault."""
    from pxr import UsdGeom
    path = path or f'/World/Scale/{shot}'
    prim = stage.GetPrimAtPath(path)
    if not prim or not prim.IsValid():
        return f'scale: no person for scale at {path}'
    b = UsdGeom.BBoxCache(0, ['default', 'render']).ComputeWorldBound(prim).ComputeAlignedRange()
    if b.IsEmpty():
        return f'scale: /World/Scale/{shot} is empty'
    h = b.GetMax()[1] - b.GetMin()[1]
    return None if abs(h - PERSON) <= TOL * PERSON else f'scale: the person at /World/Scale/{shot} is {h:.2f} m, not 1.8 m within 5%'
