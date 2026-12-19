"""The heartland's land.usd, streamed: one payload a tile and one a place, under /World/Land/region.

    hython heartland_usd.py OUT [--near-km 3]

OUT is heartland.py's folder. Each tile's file (tiles/t_<i>_<k>/land.usd) holds its land as a mesh in a variant set `lod`:
`4m` (every sample) and `16m` (every fourth), so a frame loads what it needs: tiles within `near-km` of a place or of
the canyon mouth choose 4m, the rest 16m, and a shot can choose otherwise on the prim. Each place's file
(places/<id>/land.usd) holds its 1 m land. A tile leaves out its quads inside every place window and inside the canyon
mouth's window, which is land/mouth-v<N>'s own. Every mesh carries st (0..1 east and north over the heartland), eight
masks as vertex primvars (the rest are .npy beside it) and vertex normals; one material bound to /World/Land/region binds
them all. Chart: azimuthal equidistant about 33.6 N, 8.0 E on the 5,232.5 km sphere, x east, z true north (USD's
(x, y, z) = (east, up, -north)); heights radial above the datum. Flat here: shots wider than 2 km bend it onto the sphere.
"""
import argparse
import json
import os

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

PV = ('rock', 'talus', 'gravel', 'sand', 'salt', 'deposit', 'varnish', 'bed')


def mesh(stage, path, H, x0, n0, cell, ext, masks, holes, step=1):
    H = np.asarray(H, np.float32)[::step, ::step]
    nr, nc = H.shape
    cell = cell * step
    cc, rr = np.arange(nc, dtype=np.float64), np.arange(nr, dtype=np.float64)
    X = np.broadcast_to(x0 + cc[None, :] * cell, (nr, nc))
    N = np.broadcast_to(n0 - rr[:, None] * cell, (nr, nc))
    P = np.stack([X, H, -N], -1).reshape(-1, 3).astype(np.float32)
    st = np.stack([(X - ext['x0']) / ext['sizeX'], (N - ext['z0']) / ext['sizeZ']], -1).reshape(-1, 2).astype(np.float32)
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
        pv.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(
            Vt.FloatArray.FromNumpy(np.ascontiguousarray(np.asarray(A, np.float32)[::step, ::step]).ravel()))
    m.GetPrim().SetCustomDataByKey('land:cellM', float(cell))
    return len(quads)


def new_stage(path, root):
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    p = st.DefinePrim(root, 'Xform')
    st.SetDefaultPrim(p)
    return st, p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--near-km', type=float, default=3.0)
    a = ap.parse_args()
    meta = json.load(open(os.path.join(a.out, 'meta.json')))
    ext = meta['window']
    holes = [(p['window']['x0'], p['window']['z0'], p['window']['size']) for p in meta['places']]
    if meta.get('mouth'):
        holes.append((meta['mouth']['x0'], meta['mouth']['z0'], meta['mouth']['size']))
    centres = [(x + s / 2, z + s / 2) for x, z, s in holes]
    T = meta['tiles']
    root_path = os.path.join(a.out, 'land.usd')
    root, rp = new_stage(root_path + '.new.usd', '/World')
    land = root.DefinePrim('/World/Land', 'Xform')
    reg = root.DefinePrim('/World/Land/region', 'Xform')
    reg.SetCustomDataByKey('land:what', meta['made'])
    reg.SetCustomDataByKey('land:chart', json.dumps({q: meta['chart'][q] for q in meta['chart'] if q != 'check'}))
    n4 = 0
    for k in range(T['nz']):
        for i in range(T['nx']):
            d = os.path.join(a.out, 'tiles', f't_{i}_{k}')
            if not os.path.exists(os.path.join(d, 'meta.json')):
                continue
            tm = json.load(open(os.path.join(d, 'meta.json')))
            w = tm['window']
            f = os.path.join(d, 'land.usd')
            if not os.path.exists(f):
                H = np.load(os.path.join(d, 'height.npy'), mmap_mode='r')
                M = {nm: np.load(os.path.join(d, f'{nm}.npy'), mmap_mode='r') for nm in PV}
                st, p = new_stage(f + '.new.usd', '/tile')
                vs = p.GetVariantSets().AddVariantSet('lod')
                for name, step in (('4m', 1), ('16m', 4)):
                    vs.AddVariant(name)
                    vs.SetVariantSelection(name)
                    with vs.GetVariantEditContext():
                        mesh(st, '/tile/land', H, w['x0'], w['z0'] + w['size'], tm['cell'], ext, M, holes, step)
                cx, cz = w['x0'] + w['size'] / 2, w['z0'] + w['size'] / 2
                near = min(max(abs(cx - x) - w['size'] / 2, abs(cz - z) - w['size'] / 2, 0) for x, z in centres) < a.near_km * 1000
                vs.SetVariantSelection('4m' if near else '16m')
                n4 += near
                st.GetRootLayer().Save()
                del st
                os.replace(f + '.new.usd', f)
            prim = root.DefinePrim(f'/World/Land/region/t_{i}_{k}', 'Xform')
            prim.GetPayloads().AddPayload(os.path.relpath(f, a.out).replace('\\', '/'))
            print(f't_{i}_{k}', flush=True)
    for pl in meta['places']:
        d = os.path.join(a.out, 'places', pl['id'])
        f = os.path.join(d, 'land.usd')
        if not os.path.exists(f):
            w = pl['window']
            st, p = new_stage(f + '.new.usd', '/place')
            mesh(st, '/place/land', np.load(os.path.join(d, 'height.npy')), w['x0'], w['z0'] + w['size'], pl['cell'], ext,
                 {nm: np.load(os.path.join(d, f'{nm}.npy')) for nm in PV}, [])
            st.GetRootLayer().Save()
            del st
            os.replace(f + '.new.usd', f)
        prim = root.DefinePrim(f"/World/Land/region/{pl['id']}", 'Xform')
        prim.GetPayloads().AddPayload(os.path.relpath(f, a.out).replace('\\', '/'))
        print(pl['id'], flush=True)
    root.GetRootLayer().Save()
    del root
    os.replace(root_path + '.new.usd', root_path)
    print(f'{root_path}: {len(meta["places"])} places; tiles within {a.near_km} km of a place at 4 m: {n4} newly written', flush=True)


if __name__ == '__main__':
    main()
