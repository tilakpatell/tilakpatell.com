"""Every mesh in Mos Eisley's street stage and whether it is textured: no material, a material without one image
(a flat colour), or textured. Writes notes/material-audit.md (the tat-town part) and work/material_audit.json.

    hython material_audit.py [M/town/street.usda]
"""
import collections
import json
import os
import sys

from pxr import Usd, UsdGeom, UsdShade

MASTER = 'C:/Users/tilak/tatooine-master'


def textured(mat, cache):
    p = str(mat.GetPath())
    if p in cache:
        return cache[p]
    ok = False
    for q in Usd.PrimRange(mat.GetPrim()):
        sh = UsdShade.Shader(q)
        if not sh:
            continue
        sid = sh.GetIdAttr().Get() or ''
        if 'image' in sid or sid == 'UsdUVTexture' or 'tiledimage' in sid:
            ok = True
            break
    cache[p] = ok
    return ok


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else f'{MASTER}/town/street.usda'
    st = Usd.Stage.Open(path)
    cache, rows = {}, collections.defaultdict(list)
    n = 0
    for prim in Usd.PrimRange(st.GetPseudoRoot(), Usd.TraverseInstanceProxies()):
        if not prim.IsA(UsdGeom.Mesh) or not prim.IsActive():
            continue
        if UsdGeom.Imageable(prim).ComputeVisibility() == UsdGeom.Tokens.invisible:
            continue
        n += 1
        mat, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        if not mat:
            rows['no material'].append(str(prim.GetPath()))
        elif prim.GetPath().pathString.startswith('/World/Scale/'):
            rows['the 1.8 m scale figure (grey on purpose, FINISH.md: every shot has one)'].append(str(prim.GetPath()))
        elif not textured(mat, cache):
            rows['flat colour (no image)'].append(f'{prim.GetPath()} -> {mat.GetPath()}')
        else:
            rows['textured'].append(None)
    # every material under the town: a surface whose base colour is white (1, 1, 1) and fed by nothing
    for prim in Usd.PrimRange(st.GetPseudoRoot(), Usd.TraverseInstanceProxies()):
        sh = UsdShade.Shader(prim)
        if not sh or not prim.IsActive():
            continue
        for nm in ('base_color', 'diffuseColor'):
            i = sh.GetInput(nm)
            if i and not i.HasConnectedSource() and i.Get() is not None and all(abs(c - 1.0) < 1e-3 for c in i.Get()):
                rows['white base colour, no texture'].append(str(prim.GetPath()))
    out = {k: (len(v) if k == 'textured' else v) for k, v in rows.items()}
    json.dump(dict(stage=path, meshes=n, **out), open(f'{MASTER}/town/work/material_audit.json', 'w'), indent=1)
    bad = {k: v for k, v in rows.items() if k != 'textured'}
    group = lambda v: collections.Counter('/'.join(p.split(' ')[0].split('/')[:5]) for p in v).most_common(40)
    md = [f'## tat-town: Mos Eisley ({os.path.basename(path)})', '',
          f'Checked {n} visible meshes (instances counted one by one): {len(rows["textured"])} textured, '
          f'{sum(len(v) for v in bad.values())} not.', '']
    for k, v in bad.items():
        md += [f'### {k}: {len(v)}', ''] + [f'- `{g}`: {c}' for g, c in group(v)] + ['']
    if not bad:
        md += ['No grey or untextured piece is left in the town.', '']
    f = f'{MASTER}/notes/material-audit.md'
    old = open(f, encoding='utf-8').read() if os.path.exists(f) else '# Material audit\n\n'
    i = old.find('## tat-town')
    if i >= 0:
        j = old.find('\n## ', i + 5)
        old = old[:i] + (old[j + 1:] if j >= 0 else '')
    open(f, 'w', encoding='utf-8').write(old.rstrip() + '\n\n' + '\n'.join(md))
    print(n, 'meshes', {k: len(v) for k, v in rows.items()})


if __name__ == '__main__':
    main()
