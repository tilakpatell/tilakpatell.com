"""The region's land.usd: /World/Land/region, the 4 m land in 1,024 m chunks, with the 1 m places as meshes of their own.

    hython region_usd.py SHARE [--chunk 1024]

SHARE is region.py's folder. Every mesh carries st (0..1 east and north over the region), every mask as a vertex primvar
(as usd_tile.py's tiles do) and vertex normals, all under one Xform, so a material bound to /World/Land/region is bound
to all of it. A chunk leaves out its quads inside a place's window and inside the canyon mouth's window, which is
land/mouth-v<N>'s own land. A frame that does not see a chunk can switch it off by its name, c<column>_<row>, row 0 north.
"""
import argparse
import json
import os
import sys

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from usd_tile import PRIMVARS


def mesh(stage, path, H, x0, n0, cell, rx0, rz0, rsize, masks, wind, holes):
    """A mesh of heights H (row 0 north) whose north-west sample is at (x0, n0)."""
    nr, nc = H.shape
    cc, rr = np.arange(nc, dtype=np.float64), np.arange(nr, dtype=np.float64)
    X = np.broadcast_to(x0 + cc[None, :] * cell, (nr, nc))
    N = np.broadcast_to(n0 - rr[:, None] * cell, (nr, nc))
    P = np.stack([X, H, -N], -1).reshape(-1, 3).astype(np.float32)
    st = np.stack([(X - rx0) / rsize, (N - rz0) / rsize], -1).reshape(-1, 2).astype(np.float32)
    gn, ge = np.gradient(H, cell)
    nrm = np.stack([-ge, np.ones_like(H), -gn], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    r, q = np.mgrid[0:nr - 1, 0:nc - 1]
    k = (r * nc + q).ravel()
    quads = np.stack([k, k + nc, k + nc + 1, k + 1], -1)
    ce, cn = x0 + (q.ravel() + 0.5) * cell, n0 - (r.ravel() + 0.5) * cell
    keep = np.ones(len(quads), bool)
    for (hx0, hz0, hs) in holes:
        keep &= ~((ce > hx0) & (ce < hx0 + hs) & (cn > hz0) & (cn < hz0 + hs))
    quads = quads[keep]
    if not len(quads):
        return 0
    m = UsdGeom.Mesh.Define(stage, path)
    m.CreateSubdivisionSchemeAttr('none')
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(quads), 4, np.int32)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads.ravel().astype(np.int32)))
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(nrm.reshape(-1, 3).astype(np.float32)))
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    m.CreateExtentAttr([Gf.Vec3f(*P.min(0).tolist()), Gf.Vec3f(*P.max(0).tolist())])
    pv = UsdGeom.PrimvarsAPI(m)
    pv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(st))
    for name, A in masks.items():
        pv.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(np.ascontiguousarray(A, np.float32).ravel()))
    pv.CreatePrimvar('wind', Sdf.ValueTypeNames.Float2Array, UsdGeom.Tokens.vertex).Set(
        Vt.Vec2fArray.FromNumpy(np.stack([np.asarray(wind[0], np.float32).ravel(), np.asarray(wind[1], np.float32).ravel()], -1)))
    m.GetPrim().SetCustomDataByKey('land:cellM', float(cell))
    return len(quads)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('share')
    ap.add_argument('--chunk', type=float, default=1024.0)
    a = ap.parse_args()
    d = a.share
    meta = json.load(open(os.path.join(d, 'meta.json')))
    w, cell = meta['window'], meta['cell']
    rx0, rz0, rsize = w['x0'], w['z0'], w['size']
    H = np.load(os.path.join(d, 'height.npy'), mmap_mode='r')
    M = {nm: np.load(os.path.join(d, f'{nm}.npy'), mmap_mode='r') for nm in PRIMVARS}
    WD = np.load(os.path.join(d, 'wind.npy'), mmap_mode='r')
    holes = [(p['window']['x0'], p['window']['z0'], p['window']['size']) for p in meta['places']]
    if meta.get('mouth'):
        holes.append((meta['mouth']['x0'], meta['mouth']['z0'], meta['mouth']['size']))
    path = os.path.join(d, 'land.usd')
    tmp = path + '.new.usd'
    stage = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.SetDefaultPrim(stage.DefinePrim('/World', 'Xform'))
    stage.DefinePrim('/World/Land', 'Xform')
    root = stage.DefinePrim('/World/Land/region', 'Xform')
    root.SetCustomDataByKey('land:what', meta.get('made', ''))
    k = int(a.chunk / cell)
    n = H.shape[0]
    total = 0
    for ci in range(0, n - 1, k):
        for ri in range(0, n - 1, k):
            sl = (slice(ri, min(ri + k, n - 1) + 1), slice(ci, min(ci + k, n - 1) + 1))
            total += mesh(stage, f'/World/Land/region/c{ci // k}_{ri // k}', np.asarray(H[sl], np.float32),
                          rx0 + ci * cell, rz0 + rsize - ri * cell, cell, rx0, rz0, rsize,
                          {nm: M[nm][sl] for nm in M}, (WD[0][sl], WD[1][sl]), holes)
    for p in meta['places']:
        pd = os.path.join(d, p['folder'])
        ph = np.load(os.path.join(pd, 'height.npy')).astype(np.float32)
        pw = p['window']
        q = mesh(stage, f"/World/Land/region/{p['id']}", ph, pw['x0'], pw['z0'] + pw['size'], p['cell'], rx0, rz0, rsize,
                 {nm: np.load(os.path.join(pd, f'{nm}.npy')) for nm in PRIMVARS}, np.load(os.path.join(pd, 'wind.npy')), [])
        print(f"{p['id']}: {q} quads at {p['cell']} m", flush=True)
        total += q
    stage.GetRootLayer().Save()
    del stage
    os.replace(tmp, path)
    print(f'{path}: {total} quads', flush=True)


if __name__ == '__main__':
    main()
