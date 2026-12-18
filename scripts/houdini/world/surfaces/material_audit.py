"""Material audit of a stage: every drawn prim with no material, the default
material, or a flat colour (a surface whose base colour is a constant, with no
texture behind it). Run with hython:

    hython material_audit.py <stage.usda> <out.md>

Prims are grouped by the layer that defines them and by their parent path, so
the report stays readable on a stage of millions of instances.
"""
import collections
import os
import sys

from pxr import Sdf, Usd, UsdGeom, UsdShade

DEFAULT_NAMES = ('default', 'defaultmaterial', 'standin', 'stand_in', 'placeholder', 'proxy')
COLOUR_INPUTS = ('diffuseColor', 'base_color', 'basecolor', 'baseColor', 'color')


def texture_behind(inp, seen=None):
    """True when an input is driven, at any depth, by a texture reader."""
    seen = seen if seen is not None else set()
    for src in inp.GetConnectedSources()[0]:
        shader = UsdShade.Shader(src.source.GetPrim())
        if not shader:
            continue
        key = shader.GetPath()
        if key in seen:
            continue
        seen.add(key)
        sid = (shader.GetIdAttr().Get() or '') if shader.GetIdAttr() else ''
        name = shader.GetPrim().GetName().lower()
        if 'texture' in sid.lower() or 'image' in sid.lower() or 'tex' in name or 'triplanar' in sid.lower():
            return True
        for sub in shader.GetInputs():
            if texture_behind(sub, seen):
                return True
    return False


def judge(material):
    """'none' | 'default' | 'flat' | 'ok', and a short why."""
    if not material:
        return 'none', ''
    path = str(material.GetPath())
    leaf = material.GetPrim().GetName().lower()
    if any(leaf == d or leaf.startswith(d + '_') for d in DEFAULT_NAMES) or '/default' in path.lower():
        return 'default', path
    shaders = [UsdShade.Shader(p) for p in Usd.PrimRange(material.GetPrim()) if p.IsA(UsdShade.Shader)]
    colour_inputs = [i for s in shaders for i in s.GetInputs() if i.GetBaseName() in COLOUR_INPUTS]
    if not colour_inputs:
        return 'ok', path
    if any(i.HasConnectedSource() and texture_behind(i) for i in colour_inputs):
        return 'ok', path
    if any(i.HasConnectedSource() for i in colour_inputs):
        return 'ok', path
    vals = [i.Get() for i in colour_inputs if i.Get() is not None]
    return 'flat', '%s %s' % (path, tuple(round(float(c), 3) for c in vals[0]) if vals else '')


def defining_layer(prim):
    stack = prim.GetPrimStack()
    for spec in stack:
        if spec.specifier == Sdf.SpecifierDef:
            return spec.layer.identifier
    return stack[0].layer.identifier if stack else '?'


def main(stage_path, out_path):
    stage = Usd.Stage.Open(stage_path, Usd.Stage.LoadAll)
    groups = collections.defaultdict(lambda: {'count': 0, 'example': '', 'why': ''})
    totals = collections.Counter()
    bound_cache = {}
    for prim in Usd.PrimRange.Stage(stage, Usd.TraverseInstanceProxies(Usd.PrimAllPrimsPredicate)):
        if not prim.IsA(UsdGeom.Gprim):
            continue
        img = UsdGeom.Imageable(prim)
        if img.ComputeVisibility() == UsdGeom.Tokens.invisible:
            continue
        purpose = img.ComputePurpose()
        if purpose in (UsdGeom.Tokens.guide, UsdGeom.Tokens.proxy):
            continue
        material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        key = material.GetPath() if material else None
        if key not in bound_cache:
            bound_cache[key] = judge(material)
        kind, why = bound_cache[key]
        totals[kind] += 1
        if kind == 'ok':
            continue
        layer = defining_layer(prim)
        parent = str(prim.GetPath().GetParentPath())
        parts = parent.split('/')
        bucket = '/'.join(parts[:5])
        g = groups[(kind, layer, bucket, why)]
        g['count'] += 1
        if not g['example']:
            g['example'] = '%s (%s)' % (prim.GetPath(), prim.GetTypeName())
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('# Material audit: %s\n\n' % stage_path.replace('\\', '/'))
        f.write('Made by scripts/houdini/world/surfaces/material_audit.py. A drawn prim (a visible gprim, not a guide or proxy) '
                'counts as faulty when it has no material, the default or a stand-in material, or a flat colour '
                '(a constant base colour with no texture behind it).\n\n')
        f.write('Totals: %s\n\n' % ', '.join('%s %d' % kv for kv in sorted(totals.items())))
        f.write('| fault | prims | defined in | under | material | example |\n| --- | --- | --- | --- | --- | --- |\n')
        for (kind, layer, bucket, why), g in sorted(groups.items(), key=lambda kv: (kv[0][0], -kv[1]['count'])):
            short = layer.replace('\\', '/').split('tatooine-master/')[-1]
            f.write('| %s | %d | %s | %s | %s | %s |\n' % (kind, g['count'], short, bucket, why or '-', g['example']))
    print('totals', dict(totals), 'groups', len(groups), '->', out_path)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
