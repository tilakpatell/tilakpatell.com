"""What an area file holds, and whether it is sound (hython): instancers and counts, unresolved references,
meshes without a material binding, positions that are not finite.

    hython check.py FILE.usd
"""
import sys

import numpy as np
from pxr import Usd, UsdGeom, UsdShade


def main(path):
    st = Usd.Stage.Open(path)
    bad = 0
    n_inst = 0
    for p in st.Traverse():
        if p.IsA(UsdGeom.PointInstancer):
            pi = UsdGeom.PointInstancer(p)
            P = np.asarray(pi.GetPositionsAttr().Get())
            n = len(P)
            n_inst += n
            ok = np.isfinite(P).all()
            print(p.GetPath(), n, 'ok' if ok else 'NaN', P.min(0).round(1).tolist() if n else '', P.max(0).round(1).tolist() if n else '')
            bad += 0 if ok else 1
        elif p.IsA(UsdGeom.Mesh) and UsdGeom.Imageable(p).ComputePurpose() not in ('proxy', 'guide'):
            b = UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0]
            if not b:
                print('NO MATERIAL', p.GetPath())
                bad += 1
    for p in st.Traverse():
        if p.IsA(UsdGeom.PointInstancer):
            for tg in UsdGeom.PointInstancer(p).GetPrototypesRel().GetTargets():
                if not any(c.IsA(UsdGeom.Mesh) for c in Usd.PrimRange(st.GetPrimAtPath(tg))):
                    print('EMPTY PROTO', tg)
                    bad += 1
    print('instances', n_inst, 'faults', bad)


if __name__ == '__main__':
    main(sys.argv[1])




