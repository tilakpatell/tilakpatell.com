"""Mesh a wall volume (walls3d.py) in Houdini and write it as USD.

    hython wallmesh.py VOL.npz OUT.usd [--reduce 35] [--prim /World/Land/mouth_walls/w0]

The density becomes a Houdini volume, its 0.5 surface polygons (Convert Volume),
cut down to the share of polygons asked (PolyReduce keeps the form's edges),
with vertex normals; then written with pxr as a Mesh in USD's frame (metres, Y up,
x east, z = -north), with `rockShare` 1 so the surfaces bind rock to it.
"""
import argparse
import os
import time

import numpy as np
import hou
from pxr import Gf, Usd, UsdGeom, Vt


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('vol', help="VOL.npz, or with --list a text file of 'VOL.npz OUT.usd PRIM' lines (one Houdini start for all)")
    ap.add_argument('out', nargs='?')
    ap.add_argument('--reduce', type=float, default=35.0, help='percent of polygons kept')
    ap.add_argument('--prim', default='/World/Land/mouth_walls/w0')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--drop', action='store_true', help='delete each VOL.npz once its USD is written')
    a = ap.parse_args()
    jobs = [l.split() for l in open(a.vol) if l.strip()] if a.list else [(a.vol, a.out, a.prim)]
    for vol, out, prim in jobs:
        if not os.path.exists(vol):
            print(f'{vol}: not there, skipped', flush=True)
            continue
        mesh_one(vol, out, a.reduce, prim)
        if a.drop and os.path.exists(out):
            os.remove(vol)


def mesh_one(vol_path, out, reduce, prim):
    class a:
        pass
    a.out, a.reduce, a.prim = out, reduce, prim
    t0 = time.time()
    z = np.load(vol_path)
    d = np.ascontiguousarray(z['density'], np.float32)          # (nz, ny, nx), x fastest
    nz, ny, nx = d.shape
    v = float(z['voxel'])
    o = z['origin']
    lo = hou.Vector3(o[0] - v / 2, o[1] - v / 2, o[2] - v / 2)
    hi = hou.Vector3(o[0] + (nx - 0.5) * v, o[1] + (ny - 0.5) * v, o[2] + (nz - 0.5) * v)
    geo = hou.Geometry()
    vol = geo.createVolume(nx, ny, nz, hou.BoundingBox(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]))
    vol.setAllVoxelsFromString(d.tobytes())
    tmp = os.path.splitext(a.out)[0] + '.vol.bgeo.sc'
    geo.saveToFile(tmp)
    print(f'volume {nx}x{ny}x{nz} in Houdini, {time.time() - t0:.0f}s', flush=True)
    obj = hou.node('/obj').createNode('geo', 'wall')
    f = obj.createNode('file')
    f.parm('file').set(tmp)
    cv = obj.createNode('convertvolume')
    cv.setFirstInput(f)
    cv.parm('iso').set(0.5)
    pr = obj.createNode('polyreduce::2.0')
    pr.setFirstInput(cv)
    pr.parm('percentage').set(a.reduce)
    nm = obj.createNode('normal')
    nm.setFirstInput(pr)
    nm.parm('type').set(0)            # point normals
    nm.parm('cuspangle').set(35)
    g = nm.geometry()
    P = np.frombuffer(g.pointFloatAttribValuesAsString('P'), np.float32).reshape(-1, 3)
    N = np.frombuffer(g.pointFloatAttribValuesAsString('N'), np.float32).reshape(-1, 3)
    if len(P) == 0:
        print(f'{out}: no rock in the volume, nothing written', flush=True)
        obj.destroy()
        os.remove(tmp)
        return
    prims = g.prims()
    counts = np.fromiter((p.numVertices() for p in prims), np.int32, len(prims))
    idx = np.fromiter((vt.point().number() for p in prims for vt in p.vertices()), np.int32, int(counts.sum()))
    print(f'{len(P)} points, {len(prims)} polygons, {time.time() - t0:.0f}s', flush=True)
    new = a.out + '.new.usd'
    st = Usd.Stage.CreateNew(new)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetDefaultPrim(st.DefinePrim('/World', 'Xform'))
    parts = a.prim.strip('/').split('/')
    for k in range(2, len(parts)):
        st.DefinePrim('/' + '/'.join(parts[:k]), 'Xform')
    m = UsdGeom.Mesh.Define(st, a.prim)
    m.CreateSubdivisionSchemeAttr('none')
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(counts))
    # Houdini winds clockwise seen from outside; USD's default is counter-clockwise
    m.CreateOrientationAttr(UsdGeom.Tokens.leftHanded)
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(idx))
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N))
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    m.CreateExtentAttr([Gf.Vec3f(*P.min(0).tolist()), Gf.Vec3f(*P.max(0).tolist())])
    m.GetPrim().SetCustomDataByKey('land:what', 'the rock wall near the cameras, meshed from walls3d.py; the land height field lies under it')
    st.GetRootLayer().Save()
    del st
    os.replace(new, a.out)
    obj.destroy()
    os.remove(tmp)
    print(f'{a.out} in {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    main()
