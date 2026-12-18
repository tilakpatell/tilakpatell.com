"""Read the pinned standalone townsfolk head meshes."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from pxr import Usd, UsdGeom

SHA = ('964e3af8e2988916535fd367aeacd8ed2d844575b17d8fc9c7f59aea5af1444a',
       '7d20eb33b98cf589ceb9d7c75c9438d0f21e985f887b7415a184cca7e7e45532',
       'fd55e3ec2eae9d85bf5d699d472f511ae0c56a22d2fa2728ef572f7f2c34cb44')


def source(master, variant):
    num = 'abc'.index(variant) + 1
    name = 'person_townsfolk_' + variant
    path = master / 'models' / name / 'v001' / (name + '.usd')
    if path.stat().st_size > 3 * 1024**2:
        raise ValueError('source size limit')
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != SHA[num-1]:
            raise ValueError('source pin mismatch')
    stage = Usd.Stage.Open(str(path), Usd.Stage.LoadNone)
    head = f'heads_genmale_0{num}_head'
    mesh = UsdGeom.Mesh.Get(stage, f'/World/{head}/{head}_mesh')
    points = np.asarray(mesh.GetPointsAttr().Get(), dtype='float64')
    xform = np.array(UsdGeom.XformCache().GetLocalToWorldTransform(mesh.GetPrim()))
    points = points @ xform[:3,:3] + xform[3,:3]
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get(), dtype='int64')
    if len(points) > 60000 or counts.sum() > 300000 or np.any(counts != 3):
        raise ValueError('unexpected topology')
    faces = np.asarray(mesh.GetFaceVertexIndicesAttr().Get(), dtype='int64').reshape((-1,3))
    uv = np.asarray(UsdGeom.PrimvarsAPI(mesh).GetPrimvar('st').ComputeFlattened(), dtype='float64').reshape((-1,3,2))
    subsets = {p.GetName(): np.asarray(UsdGeom.Subset(p).GetIndicesAttr().Get(), dtype='int64')
               for p in mesh.GetPrim().GetChildren() if p.IsA(UsdGeom.Subset)}
    return points, faces, uv, subsets


def islands(coords):
    parent = {}

    def root(key):
        while parent[key] != key:
            key = parent[key]
        return key

    keys = []
    for tri in np.round(coords, 7):
        a,b,c = (tuple(x) for x in tri)
        keys.append(a)
        for key in a,b,c:
            parent.setdefault(key,key)
        parent[root(b)] = root(a)
        parent[root(c)] = root(a)
    groups = {}
    for i,key in enumerate(keys):
        groups.setdefault(root(key), []).append(i)
    return sorted(groups.values(), key=len, reverse=True)


def hits(points, faces, x, y):
    tri = points[faces]
    p,a,b = tri[:,0],tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]
    d = a[:,0]*b[:,1] - a[:,1]*b[:,0]
    many = np.flatnonzero(np.abs(d)>1e-12)
    p,a,b,d = p[many],a[many],b[many],d[many]
    s=((x-p[:,0])*b[:,1]-(y-p[:,1])*b[:,0])/d
    t=(a[:,0]*(y-p[:,1])-a[:,1]*(x-p[:,0]))/d
    ok = (s>=0)&(t>=0)&(s+t<=1)
    return many[ok], (p[:,2]+s*a[:,2]+t*b[:,2])[ok]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--master', required=True, type=Path)
    args = parser.parse_args()
    for variant in 'abc':
        p,f,uv,ss=source(args.master.resolve(strict=True),variant)
        eye=ss['mat_eyes_outer']
        labels=np.full(len(f),'(unassigned)',dtype='U40')
        for kind,ids in ss.items():
            labels[ids]=kind
        print(variant, 'subsets', {k:len(v) for k,v in ss.items()}, 'UV islands', [len(u) for u in islands(uv[eye])])
        for group in islands(p[f[eye]]):
            idx=eye[group]
            pts=np.unique(np.round(p[f[idx]].reshape(-1,3),7),axis=0)
            avg=pts.mean(axis=0)
            q=pts-avg
            plane=np.linalg.lstsq(np.c_[2*q,np.ones(len(q))],(q*q).sum(axis=1),rcond=None)[0][:3]
            center=avg+plane
            r=np.linalg.norm(pts-center,axis=1)
            tex=uv[idx].reshape(-1,2)
            bboxmin,bboxmax=pts.min(axis=0),pts.max(axis=0)
            front=[]
            for i in (-.16,0,.16):
                for j in (-.16,0,.16):
                    x,y=((bboxmin+bboxmax)/2+(bboxmax-bboxmin)*np.array([i,j,0]))[:2]
                    fs,zs=hits(p,f,x,y)
                    front.append([(str(labels[k]),round(z,5)) for k,z in sorted(zip(fs,zs),key=lambda item:-item[1]) if z > bboxmin[2]-.008])
            print(json.dumps({'v':variant,'faces':len(idx),'points':len(pts),'bbox':[bboxmin.tolist(),bboxmax.tolist()],'center':center.tolist(),'radius':float(r.mean()),'radialStd':float(r.std()),'uv':[tex.min(axis=0).tolist(),tex.max(axis=0).tolist()],'zRays':front}))


if __name__=='__main__':
    main()
