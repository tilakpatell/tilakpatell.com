"""The person for scale: a standing human from the site's own models, made
exactly 1.8 m tall with the feet at y = 0, facing +z, in an 18% grey
(a known reflectance, so it is also an exposure card in every frame).

    hython person.py [--glb public/models/galaxy/bf2017/crew/rebel.lod1.glb]
                     [--out C:\\Users\\tilak\\tatooine-master\\life\\scale\\person.usd]

posed-obj.mjs poses the skinned figure (Houdini's glTF importer cannot read
the site's compressed, skinned figures). The tat-life lane replaces this
with real people; the scale stays 1.8 m.
"""
import argparse
import os
import subprocess
import tempfile

HEIGHT = 1.8
GREY = 0.18


def read_obj(path):
    pts, faces = [], []
    for line in open(path):
        if line.startswith('v '):
            pts.append([float(v) for v in line.split()[1:4]])
        elif line.startswith('f '):
            faces.append([int(v.split('/')[0]) - 1 for v in line.split()[1:]])
    return pts, faces


def fit(pts, height=HEIGHT):
    """Scale to `height`, feet at y = 0, centred on x and z."""
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    k = height / (hi[1] - lo[1])
    cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
    return [[(p[0] - cx) * k, (p[1] - lo[1]) * k, (p[2] - cz) * k] for p in pts], k


def main(argv=None):
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    ap = argparse.ArgumentParser()
    ap.add_argument('--glb', default='public/models/galaxy/bf2017/crew/rebel.lod1.glb')
    ap.add_argument('--out', default=r'C:\Users\tilak\tatooine-master\life\scale\person.usd')
    a = ap.parse_args(argv)

    obj = os.path.join(tempfile.mkdtemp(), 'person.obj')
    here = os.path.dirname(os.path.abspath(__file__))
    subprocess.check_call(['node', os.path.join(here, 'posed-obj.mjs'), os.path.abspath(a.glb), obj], shell=os.name == 'nt')
    pts, faces = read_obj(obj)
    P, k = fit(pts)
    lo = [min(p[i] for p in P) for i in range(3)]
    hi = [max(p[i] for p in P) for i in range(3)]

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    tmp = a.out + '.new.usd'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, '/Person')
    st.SetDefaultPrim(root.GetPrim())
    mesh = UsdGeom.Mesh.Define(st, '/Person/body')
    mesh.CreatePointsAttr(Vt.Vec3fArray([Gf.Vec3f(*p) for p in P]))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray([len(f) for f in faces]))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray([i for f in faces for i in f]))
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*lo), Gf.Vec3f(*hi)]))
    mat = UsdShade.Material.Define(st, '/Person/grey18')
    sh = UsdShade.Shader.Define(st, '/Person/grey18/surface')
    sh.CreateIdAttr('UsdPreviewSurface')
    sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(GREY, GREY, GREY))
    sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.7)
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
    root.GetPrim().SetCustomDataByKey('tat', {'heightM': HEIGHT, 'albedo': GREY, 'source': a.glb.replace('\\', '/'), 'scaledBy': k})
    st.GetRootLayer().Save()
    del st
    os.replace(tmp, a.out)
    print(f'{a.out}: {len(P)} points, {len(faces)} faces, scaled by {k:.4f}, '
          f'{hi[1] - lo[1]:.3f} m tall, {hi[0] - lo[0]:.2f} x {hi[2] - lo[2]:.2f} m across')


if __name__ == '__main__':
    main()
