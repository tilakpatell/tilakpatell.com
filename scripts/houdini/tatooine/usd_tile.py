"""A tile's land.usd: /World/Land/<tile>, the height as a mesh in the region's
frame, with every mask as a primvar the surfaces can read without textures.

    hython usd_tile.py DIR [--step 1]

DIR is a tile's shared set (share.py): height.npy, the masks, meta.json. When
DIR/walls/ holds wall meshes (walls3d.py, wallmesh.py), the height's quads
under each wall's box are left out and the walls come in as sublayers, so
they sit at /World/Land/<tile>_walls/ with the land.
USD is Y-up in metres, (x, y, z) = (east, up, -north). The mesh is the tile's
own samples (1 m at the mouth), quads split along the shorter diagonal so a
ridge or a gully is not cut across. `st` runs 0..1 east and north over the
tile, so a mask's EXR lines up as a texture (row 0, the north edge, at t = 1).
"""
import argparse
import json
import os

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

# how far in from a wall box's side the land is cut away: walls3d.py sinks the volume's ground over its last 1.5 m
BOX_INSET_M = 1.2

PRIMVARS = ('rock', 'talus', 'gravel', 'sand', 'silt', 'pavement', 'salt', 'ledge', 'deposit', 'varnish', 'fresh', 'shelter', 'block', 'bed')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--step', type=int, default=1, help='every step-th sample (a lighter mesh for a quick look)')
    a = ap.parse_args()
    meta = json.load(open(os.path.join(a.dir, 'meta.json')))
    s = a.step
    H = np.load(os.path.join(a.dir, 'height.npy'))[::s, ::s].astype(np.float32)
    n = H.shape[0]
    cell = meta['cell'] * s
    x0, z0, size = meta['window']['x0'], meta['window']['z0'], meta['window']['size']
    c = np.arange(n, dtype=np.float64)
    X = np.broadcast_to(x0 + c[None, :] * cell, (n, n))
    N = np.broadcast_to(z0 + size - c[:, None] * cell, (n, n))           # row 0 north
    P = np.stack([X, H, -N], -1).reshape(-1, 3).astype(np.float32)
    st = np.stack([(X - x0) / size, (N - z0) / size], -1).reshape(-1, 2).astype(np.float32)
    # normals from the height's gradient, (east, up, -north)
    gn, ge = np.gradient(H, cell)                                       # rows run south: d/dr is -d/dnorth
    nrm = np.stack([-ge, np.ones_like(H), -gn], -1)                     # n = (-dh/de, 1, dh/dnorth) in (e, up, -n): dh/dn = -gn
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    # faces: (r, c) (r, c+1) (r+1, c+1) (r+1, c), as quads; USD's default winding is right-handed, so wound to face up
    r, q = np.mgrid[0:n - 1, 0:n - 1]
    k = (r * n + q).ravel()
    quads = np.stack([k, k + n, k + n + 1, k + 1], -1)
    walls = sorted(f for f in os.listdir(os.path.join(a.dir, 'walls')) if f.endswith('.usd')) if os.path.isdir(os.path.join(a.dir, 'walls')) else []
    keep = np.ones(len(quads), bool)
    ce = (x0 + (q.ravel() + 0.5) * cell)
    cn = (z0 + size - (r.ravel() + 0.5) * cell)
    boxes = []
    for f in walls:
        ws = Usd.Stage.Open(os.path.join(a.dir, 'walls', f))
        for p in ws.Traverse():
            if p.IsA(UsdGeom.Mesh):
                lo, hi = UsdGeom.Mesh(p).GetExtentAttr().Get()
                boxes.append((lo[0], hi[0], -hi[2], -lo[2]))
    for e0, e1, n0, n1 in boxes:
        keep &= ~((ce > e0 + BOX_INSET_M) & (ce < e1 - BOX_INSET_M) & (cn > n0 + BOX_INSET_M) & (cn < n1 - BOX_INSET_M))
    nd = os.path.join(a.dir, 'near')
    near = json.load(open(os.path.join(nd, 'meta.json'))) if os.path.exists(os.path.join(nd, 'meta.json')) else None
    if near:
        # the finer land near the cameras takes the place of these quads; its edge lies on theirs
        wn = near['window']
        keep &= ~((ce > wn['x0']) & (ce < wn['x0'] + wn['size']) & (cn > wn['z0']) & (cn < wn['z0'] + wn['size']))
    quads = quads[keep]
    dress_walls(a.dir, meta, walls)
    path = os.path.join(a.dir, 'land.usd')
    tmp = path + '.new.usd'
    stage = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    world = stage.DefinePrim('/World', 'Xform')
    stage.SetDefaultPrim(world)
    stage.DefinePrim('/World/Land', 'Xform')
    for f in walls:
        stage.GetRootLayer().subLayerPaths.append(f'walls/{f}')
    mesh = UsdGeom.Mesh.Define(stage, f"/World/Land/{meta['tile']}")
    mesh.CreateSubdivisionSchemeAttr('none')
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(quads), 4, np.int32)))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads.ravel().astype(np.int32)))
    mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(nrm.reshape(-1, 3).astype(np.float32)))
    mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    mesh.CreateExtentAttr([Gf.Vec3f(*P.min(0).tolist()), Gf.Vec3f(*P.max(0).tolist())])
    pv = UsdGeom.PrimvarsAPI(mesh)
    pv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(st))
    for name in PRIMVARS:
        v = np.load(os.path.join(a.dir, f'{name}.npy'))[::s, ::s].astype(np.float32).ravel()
        pv.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(v))
    w = np.load(os.path.join(a.dir, 'wind.npy'))[:, ::s, ::s].astype(np.float32)
    pv.CreatePrimvar('wind', Sdf.ValueTypeNames.Float2Array, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(np.stack([w[0].ravel(), w[1].ravel()], -1)))
    prim = mesh.GetPrim()
    prim.SetCustomDataByKey('land:cellM', float(cell))
    prim.SetCustomDataByKey('land:window', f'x0 {x0}, z0 {z0}, size {size} (metres, x east, z north)')
    prim.SetCustomDataByKey('land:masks', 'primvars and <name>.exr beside this file; see meta.json')
    if near:
        # a child of the tile's mesh, so whatever is bound to the tile (its material, its settings) is bound to it too
        nH = np.load(os.path.join(nd, 'height.npy')).astype(np.float32)
        nn, ncell, wn = nH.shape[0], near['cell'], near['window']
        cc = np.arange(nn, dtype=np.float64)
        nX = np.broadcast_to(wn['x0'] + cc[None, :] * ncell, (nn, nn))
        nN = np.broadcast_to(wn['z0'] + wn['size'] - cc[:, None] * ncell, (nn, nn))
        nP = np.stack([nX, nH, -nN], -1).reshape(-1, 3).astype(np.float32)
        nst = np.stack([(nX - x0) / size, (nN - z0) / size], -1).reshape(-1, 2).astype(np.float32)
        gn, ge = np.gradient(nH, ncell)
        nnrm = np.stack([-ge, np.ones_like(nH), -gn], -1)
        nnrm /= np.linalg.norm(nnrm, axis=-1, keepdims=True)
        r2, q2 = np.mgrid[0:nn - 1, 0:nn - 1]
        k2 = (r2 * nn + q2).ravel()
        nquads = np.stack([k2, k2 + nn, k2 + nn + 1, k2 + 1], -1)
        ce2, cn2 = wn['x0'] + (q2.ravel() + 0.5) * ncell, wn['z0'] + wn['size'] - (r2.ravel() + 0.5) * ncell
        keep2 = np.ones(len(nquads), bool)
        for e0, e1, n0, n1 in boxes:
            keep2 &= ~((ce2 > e0 + BOX_INSET_M) & (ce2 < e1 - BOX_INSET_M) & (cn2 > n0 + BOX_INSET_M) & (cn2 < n1 - BOX_INSET_M))
        nquads = nquads[keep2]
        nm_ = UsdGeom.Mesh.Define(stage, f"/World/Land/{meta['tile']}/near")
        nm_.CreateSubdivisionSchemeAttr('none')
        nm_.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(nP))
        nm_.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(nquads), 4, np.int32)))
        nm_.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(nquads.ravel().astype(np.int32)))
        nm_.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(nnrm.reshape(-1, 3).astype(np.float32)))
        nm_.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        nm_.CreateExtentAttr([Gf.Vec3f(*nP.min(0).tolist()), Gf.Vec3f(*nP.max(0).tolist())])
        npv = UsdGeom.PrimvarsAPI(nm_)
        npv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(nst))
        for name in PRIMVARS:
            v = np.load(os.path.join(nd, f'{name}.npy')).astype(np.float32).ravel()
            npv.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(v))
        nw = np.load(os.path.join(nd, 'wind.npy')).astype(np.float32)
        npv.CreatePrimvar('wind', Sdf.ValueTypeNames.Float2Array, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(np.stack([nw[0].ravel(), nw[1].ravel()], -1)))
        nm_.GetPrim().SetCustomDataByKey('land:cellM', float(ncell))
        nm_.GetPrim().SetCustomDataByKey('land:window', f"x0 {wn['x0']}, z0 {wn['z0']}, size {wn['size']} (metres, x east, z north)")
        nm_.GetPrim().SetCustomDataByKey('land:masks', 'primvars and near/<name>.exr beside this file; see near/meta.json')
        print(f'near: {nn}² points at {ncell} m, {len(nquads)} quads')
    stage.GetRootLayer().Save()
    del stage
    os.replace(tmp, path)
    print(f'{path}: {n}² points, {len(quads)} quads, cell {cell} m; {len(walls)} wall meshes')



def dress_walls(d, meta, walls):
    """The wall meshes carry the land's st, masks and wind, read at each of their points, and the land's material name, so a stage
    binds one material to both and nothing in it needs to know which is which. Without them the walls rendered white."""
    x0, z0, size, cell = meta['window']['x0'], meta['window']['z0'], meta['window']['size'], meta['cell']
    arrs = {nm: np.load(os.path.join(d, f'{nm}.npy')).astype(np.float32) for nm in PRIMVARS}
    wind = np.load(os.path.join(d, 'wind.npy')).astype(np.float32)
    for f in walls:
        p = os.path.join(d, 'walls', f)
        ws = Usd.Stage.Open(p)
        for prim in ws.Traverse():
            if not prim.IsA(UsdGeom.Mesh):
                continue
            m = UsdGeom.Mesh(prim)
            P = np.array(m.GetPointsAttr().Get(), np.float64)
            east, north = P[:, 0], -P[:, 2]
            n = next(iter(arrs.values())).shape[0]
            fc, fr = (east - x0) / cell, (z0 + size - north) / cell       # row 0 north
            c0 = np.clip(np.floor(fc).astype(int), 0, n - 2)
            r0 = np.clip(np.floor(fr).astype(int), 0, n - 2)
            tc, tr = np.clip(fc - c0, 0, 1), np.clip(fr - r0, 0, 1)

            def at(A):
                return (A[r0, c0] * (1 - tc) * (1 - tr) + A[r0, c0 + 1] * tc * (1 - tr)
                        + A[r0 + 1, c0] * (1 - tc) * tr + A[r0 + 1, c0 + 1] * tc * tr).astype(np.float32)
            pv = UsdGeom.PrimvarsAPI(m)
            st = np.stack([(east - x0) / size, (north - z0) / size], -1).astype(np.float32)
            pv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(st))
            for nm, A in arrs.items():
                pv.CreatePrimvar(nm, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(at(A)))
            pv.CreatePrimvar('wind', Sdf.ValueTypeNames.Float2Array, UsdGeom.Tokens.vertex).Set(
                Vt.Vec2fArray.FromNumpy(np.stack([at(wind[0]), at(wind[1])], -1)))
            prim.SetCustomDataByKey('land:material', meta['tile'])
        ws.GetRootLayer().Save()


if __name__ == '__main__':
    main()
