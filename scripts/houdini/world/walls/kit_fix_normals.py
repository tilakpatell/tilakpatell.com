"""Publish a new version of a kit piece whose authored normals point into the rock.

    hython kit_fix_normals.py coastal_cliff_01 coastal_cliff_02 coastal_cliff_04 al_khubayb_cliff [--dry]

Found 17 December by walls_swatch.py: coastal_cliff_04 rendered at 16% of its albedo in full sun.
Its mid.usdc carries faceVarying normals opposite to its faces' winding (mean up -0.51 against
+0.49), so Karma shaded every face from behind. For each mesh of each level, the share of faces whose
authored normals disagree with the winding is measured; above one half the normals are negated.
The new version folder gets the fixed meshes; its textures are hard links to the old version's
files (same bytes, nothing copied); piece.usd, meta.json and credit.json are carried over, and meta
says what was fixed. Then the piece's pointer piece.usd and current.json, and far.json's version,
are swapped by os.replace. The old version is left as it was.
"""
import json
import os
import shutil
import sys

import numpy as np
from pxr import Sdf, Usd, UsdGeom, Vt

KIT = r'C:\Users\tilak\tatooine-master\walls\kit'


def disagree(mesh):
    P = np.array(mesh.GetPointsAttr().Get(), dtype=np.float64)
    cnt = np.array(mesh.GetFaceVertexCountsAttr().Get())
    idx = np.array(mesh.GetFaceVertexIndicesAttr().Get())
    N = mesh.GetNormalsAttr().Get()
    if N is None or not (cnt == 3).all():
        return None
    N = np.array(N, dtype=np.float64)
    t = idx.reshape(-1, 3)
    g = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    if mesh.GetOrientationAttr().Get() == 'leftHanded':
        g = -g
    interp = mesh.GetNormalsInterpolation()
    if interp == 'faceVarying':
        n = N.reshape(-1, 3, 3).sum(1)
    elif interp == 'vertex':
        n = N[t].sum(1)
    elif interp == 'uniform':
        n = N
    else:
        return None
    return float(((g * n).sum(1) < 0).mean())


def fix_file(src, dst):
    layer = Sdf.Layer.FindOrOpen(src)
    stage = Usd.Stage.Open(layer)
    report = {}
    for p in stage.Traverse():
        if p.GetTypeName() != 'Mesh':
            continue
        m = UsdGeom.Mesh(p)
        share = disagree(m)
        report[str(p.GetPath())] = share
        if share is not None and share > 0.5:
            N = np.array(m.GetNormalsAttr().Get(), dtype=np.float32)
            m.GetNormalsAttr().Set(Vt.Vec3fArray.FromNumpy(-N))
    layer.Export(dst)
    return report


def main(argv):
    dry = '--dry' in argv
    ids = [a for a in argv if not a.startswith('--')]
    far_path = os.path.join(KIT, 'far.json')
    far = json.load(open(far_path))
    for pid in ids:
        cur = json.load(open(os.path.join(KIT, pid, 'current.json')))
        old = cur['version']
        odir = os.path.join(KIT, pid, old)
        if dry:
            for f in ('mid.usdc', 'far.usdc'):
                st = Usd.Stage.Open(os.path.join(odir, f))
                print(pid, f, {str(p.GetPath()): disagree(UsdGeom.Mesh(p)) for p in st.Traverse() if p.GetTypeName() == 'Mesh'})
            continue
        new = 'v%03d' % (int(old[1:]) + 1)
        ndir = os.path.join(KIT, pid, new)
        os.makedirs(os.path.join(ndir, 'textures'))
        for f in os.listdir(os.path.join(odir, 'textures')):
            if f.endswith('.rat'):
                continue
            os.link(os.path.join(odir, 'textures', f), os.path.join(ndir, 'textures', f))
        rep = {}
        for f in ('mid.usdc', 'far.usdc'):
            rep[f] = fix_file(os.path.join(odir, f), os.path.join(ndir, f))
        text = open(os.path.join(odir, 'piece.usd')).read().replace(f'string version = "{old}"', f'string version = "{new}"')
        open(os.path.join(ndir, 'piece.usd'), 'w', newline='\n').write(text)
        shutil.copy2(os.path.join(odir, 'credit.json'), os.path.join(ndir, 'credit.json'))
        meta = json.load(open(os.path.join(odir, 'meta.json')))
        meta['version'] = new
        meta['fixed'] = dict(from_version=old, what='authored normals negated where they pointed into the rock (share of faces disagreeing with the winding, before)',
                             shares=rep, textures='hard links to ' + old)
        json.dump(meta, open(os.path.join(ndir, 'meta.json'), 'w'), indent=1)
        ptr = os.path.join(KIT, pid, 'piece.usd')
        open(ptr + '.new', 'w', newline='\n').write(open(ptr).read().replace(f'./{old}/', f'./{new}/'))
        os.replace(ptr + '.new', ptr)
        cj = os.path.join(KIT, pid, 'current.json')
        json.dump(dict(version=new, path=f'{new}/piece.usd'), open(cj + '.new', 'w'))
        os.replace(cj + '.new', cj)
        far['walls'][pid]['version'] = new
        print(pid, old, '->', new, json.dumps(rep))
    if not dry:
        json.dump(far, open(far_path + '.new', 'w'), indent=1)
        os.replace(far_path + '.new', far_path)


if __name__ == '__main__':
    main(sys.argv[1:])
