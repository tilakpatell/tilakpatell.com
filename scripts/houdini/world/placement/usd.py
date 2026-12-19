"""The placement as USD point instancers (hython, or any Python with pxr).

    hython usd.py PROTOS_DIR PLACED.npz OUT.usd --tile mouth

One PointInstancer a model at /World/Placed/<tile>/<model> (PLAN.md's prim
paths), its one prototype a reference to the model's file, turned Y-up and
set on the bottom centre of its box as protos.py measured. metersPerUnit 1,
upAxis Y. Positions are region coordinates in Houdini's frame (x east, y up,
z = -north).
"""
import argparse
import json
import os

import numpy as np
from pxr import Gf, Sdf, Tf, Usd, UsdGeom, Vt


def matrix_to_quat(R):
    """3x3 (columns the turned axes) to (w, x, y, z)."""
    out = np.empty((R.shape[0], 4))
    for i, m in enumerate(R):
        q = Gf.Matrix3d(*m.T.ravel().tolist()).ExtractRotation().GetQuat()
        out[i] = (q.GetReal(), *q.GetImaginary())
    return out


def write(protos, S, path, tile):
    tmp = path + '.tmp.usd'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, '/World')
    st.SetDefaultPrim(root.GetPrim())
    UsdGeom.Xform.Define(st, '/World/Placed')
    UsdGeom.Xform.Define(st, f'/World/Placed/{tile}')
    counts = {}
    for k, p in enumerate(protos):
        sel = S['proto'] == k
        if not sel.any():
            continue
        name = Tf.MakeValidIdentifier(p['name'])
        inst = UsdGeom.PointInstancer.Define(st, f'/World/Placed/{tile}/{name}')
        proto = UsdGeom.Xform.Define(st, inst.GetPath().AppendChild('proto'))
        proto.GetPrim().GetReferences().AddReference(p['file'])
        # the model's file as it is, then turned Y-up, then set on the bottom centre of its box
        proto.AddTranslateOp().Set(Gf.Vec3d(*p['origin']))
        if p.get('upAxis', 'Y') == 'Z':
            proto.AddRotateXOp().Set(-90.0)
        UsdGeom.Imageable(proto).CreateVisibilityAttr().Set(UsdGeom.Tokens.inherited)
        inst.CreatePrototypesRel().SetTargets([proto.GetPath()])
        n = int(sel.sum())
        q = matrix_to_quat(S['R'][sel])
        inst.CreatePositionsAttr(Vt.Vec3fArray.FromNumpy(S['P'][sel].astype(np.float32)))
        inst.CreateOrientationsAttr(Vt.QuathArray([Gf.Quath(float(a), float(b), float(c), float(d)) for a, b, c, d in q]))
        sc = S['scale'][sel].astype(np.float32)
        inst.CreateScalesAttr(Vt.Vec3fArray.FromNumpy(np.repeat(sc[:, None], 3, 1)))
        inst.CreateProtoIndicesAttr(Vt.IntArray.FromNumpy(np.zeros(n, np.int32)))
        prim = inst.GetPrim()
        prim.CreateAttribute('primvars:size', Sdf.ValueTypeNames.FloatArray).Set(Vt.FloatArray.FromNumpy(S['D'][sel].astype(np.float32)))
        prim.CreateAttribute('primvars:sink', Sdf.ValueTypeNames.FloatArray).Set(Vt.FloatArray.FromNumpy(S['sink'][sel].astype(np.float32)))
        counts[p['name']] = n
    st.GetRootLayer().Save()
    del st
    if os.path.exists(path):
        old = os.path.join(os.path.dirname(path), 'old')
        os.makedirs(old, exist_ok=True)
        keep = sorted(f for f in os.listdir(old) if f.startswith(os.path.basename(path)))
        for f in keep[:-1]:
            os.remove(os.path.join(old, f))
        import time
        os.replace(path, os.path.join(old, os.path.basename(path) + time.strftime('.%Y%m%d-%H%M%S')))
    os.replace(tmp, path)
    return counts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('protos')
    ap.add_argument('placed')
    ap.add_argument('out')
    ap.add_argument('--tile', default='mouth')
    a = ap.parse_args()
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    S = dict(np.load(a.placed))
    print(json.dumps(write(protos, S, a.out, a.tile)))


if __name__ == '__main__':
    main()
