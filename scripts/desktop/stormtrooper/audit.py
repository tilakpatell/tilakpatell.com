"""Audit the supplied trooper's USD topology, rig, shaders and portable placement.

Run: python audit.py <output-dir>
Requires pxr, numpy and Pillow. The exact source GLB is source-r2.glb in <output-dir>.
Writes proof.json beside the published USDs.
"""
import collections
import hashlib
import json
import pathlib
import shutil
import sys
import tempfile

if not __debug__:
    raise SystemExit('Run audit.py without Python optimization (-O, -OO or PYTHONOPTIMIZE).')

import numpy as np
from PIL import Image
from pxr import Gf, Usd, UsdGeom, UsdShade, UsdSkel
d = pathlib.Path(sys.argv[1]).resolve()
g = json.loads((d / 'source/rigged.gltf').read_bytes())
b = (d / 'source/rigged.bin').read_bytes()

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def acc(i):
    a = g['accessors'][i]
    v = g['bufferViews'][a['bufferView']]
    dt = np.dtype({5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']])
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.ndarray((a['count'], n), dt, b, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', dt.itemsize * n), dt.itemsize))

def oriented(face):
    return tuple((int(x) for x in np.roll(face, -np.argmin(face))))
src = {}
uvs = []
stats = {}
for p in g['meshes'][0]['primitives']:
    a = acc(p['indices']).reshape(-1, 3)
    name = g['materials'][p['material']]['name']
    faces = {oriented(f + len(uvs)) for f in a}
    src[name] = faces
    uv = acc(p['attributes']['TEXCOORD_0'])
    uvs.extend(uv)
    pos = acc(p['attributes']['POSITION'])[a]
    area = np.linalg.norm(np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0]), axis=1)
    w = acc(p['attributes']['WEIGHTS_0'])
    j = acc(p['attributes']['JOINTS_0'])[w > 0]
    norm = np.linalg.norm(acc(p['attributes']['NORMAL']), axis=1)
    stats[name] = dict(vertices=len(uv), source_triangles=len(a), distinct_oriented_faces=len(faces), same_winding_duplicate_faces=len(a) - len(faces), opposing_winding_extra_faces=len(faces) - len({tuple(sorted(f)) for f in faces}), exact_zero_area_source_faces=int((area == 0).sum()), normal_lengths=[float(norm.min()), float(norm.max())], weight_sums=[float(w.sum(1).min()), float(w.sum(1).max())], weighted_joint_range=[int(j.min()), int(j.max())])
uvs = np.array(uvs)
assets = {im['uri']: d / 'source' / im['uri'] for im in g['images']}
proof = dict(source_r2_key='2fe419352123/models/galaxy/bf2017/crew/stormtrooper.glb', source_sha256=digest(d / 'source-r2.glb'), source_bytes=(d / 'source-r2.glb').stat().st_size, faces=stats, textures={}, layers={})
assert proof['source_sha256'] == '2fe419352123f2e4ab90b642269e9acf95db78c1759dd161a56e39b0cc143f3c'
for name, path in assets.items():
    im = Image.open(path)
    pixels = np.array(im)
    assert im.size == (2048, 2048)
    proof['textures'][name] = dict(sha256=digest(path), size=list(im.size), mean_rgb=pixels[:, :, :3].mean(axis=(0, 1)).round(3).tolist(), std_rgb=pixels[:, :, :3].std(axis=(0, 1)).round(3).tolist())
with tempfile.TemporaryDirectory(prefix='trooper-relocate-', dir=d.parent) as temp:
    t = pathlib.Path(temp)
    (t / 'source').mkdir()
    for key, path in assets.items():
        shutil.copyfile(path, t / 'source' / key)
    for archetype in ('standing', 'rigged'):
        fn = f'trooper-{archetype}.usdc'
        file = t / fn
        shutil.copyfile(d / fn, file)
        host = Usd.Stage.CreateInMemory()
        UsdGeom.Xform.Define(host, '/World/Region').AddTranslateOp().Set(Gf.Vec3d(-1370, 61.287, -2340))
        actor = UsdGeom.Xform.Define(host, '/World/Region/ProofTrooper')
        actor.AddTranslateOp().Set(Gf.Vec3d(14, 0, 130))
        assert actor.GetPrim().GetReferences().AddReference(file.as_posix())
        actor.GetPrim().SetInstanceable(True)
        assert actor.GetPrim().IsInstance()
        s = Usd.Stage.Open(file.as_posix())
        root = s.GetDefaultPrim()
        assert str(root.GetPath()) == '/Stormtrooper' and UsdGeom.GetStageMetersPerUnit(s) == 1 and (UsdGeom.GetStageUpAxis(s) == 'Y')
        front_axis = root.GetCustomDataByKey('frontAxis')
        assert front_axis == '-Z', f'{fn}: expected frontAxis -Z, got {front_axis!r}'
        assert not UsdGeom.Xformable(root).GetOrderedXformOps()
        mesh = next((UsdGeom.Mesh(p) for p in s.Traverse() if p.IsA(UsdGeom.Mesh)))
        mesh_path = mesh.GetPath().ReplacePrefix(root.GetPath(), actor.GetPath())
        assert host.GetPrimAtPath(mesh_path).IsInstanceProxy()
        assert mesh.GetDoubleSidedAttr().Get() is False
        fs = np.array(mesh.GetFaceVertexIndicesAttr().Get()).reshape(-1, 3)
        assert len(fs) == 34703 and len(mesh.GetPointsAttr().Get()) == 21984
        pv = UsdGeom.PrimvarsAPI(mesh).GetPrimvar('st')
        ev = uvs[fs.reshape(-1)].copy()
        ev[:, 1] = 1 - ev[:, 1]
        uv_error = float(np.max(np.abs(np.array(pv.ComputeFlattened()) - ev)))
        assert uv_error == 0
        assert np.isfinite(np.array(mesh.GetNormalsAttr().Get())).all()
        faces = []
        resolved = set()
        for name, expected_faces in src.items():
            sub = UsdGeom.Subset.Get(s, mesh.GetPath().AppendChild(name))
            idx = list(sub.GetIndicesAttr().Get())
            faces += idx
            assert len(idx) == len(expected_faces) and {oriented(f) for f in fs[idx]} == expected_faces
            mat, _ = UsdShade.MaterialBindingAPI(sub.GetPrim()).ComputeBoundMaterial()
            assert mat.GetPrim().GetName() == name
            expectations = (('', {'diffuseColor': 'rgb', 'normal': 'rgb', 'roughness': 'g', 'metallic': 'b', 'occlusion': 'r'}), ('mtlx', {'base_color': 'out', 'normal': 'out', 'specular_roughness': 'outg', 'metalness': 'out'}))
            for ctx, connections in expectations:
                surf = UsdShade.Shader(mat.GetSurfaceOutput(ctx).GetConnectedSource()[0].GetPrim())
                for ip, expected in connections.items():
                    _, port, _ = surf.GetInput(ip).GetConnectedSource()
                    assert str(port) == expected
            for prim in mat.GetPrim().GetChildren():
                shader = UsdShade.Shader(prim)
                tex = shader.GetInput('file')
                if tex:
                    val = tex.Get()
                    assert val.path.startswith('./source/') and pathlib.Path(val.resolvedPath).parent.resolve() == (t / 'source').resolve()
                    color = shader.GetInput('sourceColorSpace')
                    space = color.Get() if color else tex.GetAttr().GetColorSpace()
                    albedo = '_c.png' in val.path
                    assert space in (('sRGB', 'srgb_texture') if albedo else ('raw',))
                    resolved.add(val.path)
        assert sorted(faces) == list(range(len(fs))) and len(resolved) == 9
        box = UsdGeom.BBoxCache(0, ['default', 'render']).ComputeWorldBound(root).ComputeAlignedBox()
        points = mesh.GetPointsAttr().Get()
        rest_foot_to_toe = {}
        if archetype == 'rigged':
            skel = next((UsdSkel.Skeleton(p) for p in s.Traverse() if p.IsA(UsdSkel.Skeleton)))
            skroot = UsdSkel.Root.Get(s, '/Stormtrooper/StormtrooperRig')
            cache = UsdSkel.Cache()
            assert cache.Populate(skroot, Usd.PrimDefaultPredicate)
            sq = cache.GetSkelQuery(skel)
            skin = cache.GetSkinningQuery(mesh.GetPrim())
            assert len(skel.GetJointsAttr().Get()) == 248
            assert skin.ComputeSkinnedPoints(sq.ComputeSkinningTransforms(Usd.TimeCode.Default()), points, Usd.TimeCode.Default())
            world = UsdGeom.XformCache().GetLocalToWorldTransform(skroot.GetPrim())
            skeleton_to_stage = UsdGeom.XformCache().GetLocalToWorldTransform(skel.GetPrim())
            joints = {str(token).rsplit('/', 1)[-1]: index for index, token in enumerate(sq.GetJointOrder())}
            rest = sq.ComputeJointSkelTransforms(Usd.TimeCode.Default(), True)
            for side in ('Left', 'Right'):
                foot = (rest[joints[side + 'Foot']] * skeleton_to_stage).ExtractTranslation()
                toe = (rest[joints[side + 'Toe']] * skeleton_to_stage).ExtractTranslation()
                direction = toe - foot
                assert -direction.GetNormalized()[2] > 0.9, f'{fn}: {side}Foot to {side}Toe does not face -Z: {direction}'
                rest_foot_to_toe[side] = list(direction)
        else:
            world = UsdGeom.XformCache().GetLocalToWorldTransform(mesh.GetPrim())
        wp = np.array([world.Transform(p) for p in points])
        assert np.isfinite(wp).all()
        assert np.allclose(wp.min(axis=0), np.array(box.GetMin()), atol=2e-06) and np.allclose(wp.max(axis=0), np.array(box.GetMax()), atol=2e-06)
        assert abs(box.GetMin()[1]) < 1e-06 and abs(box.GetMax()[1] - 1.83) < 1e-06
        pl = UsdGeom.BBoxCache(0, ['default', 'render']).ComputeWorldBound(actor.GetPrim()).ComputeAlignedBox()
        assert abs(pl.GetMin()[1] - 61.287) < 1e-06 and abs(pl.GetMax()[1] - 63.117) < 1e-06
        proof['layers'][archetype] = dict(file=fn, sha256=digest(d / fn), default_prim=str(root.GetPath()), bounds=[list(box.GetMin()), list(box.GetMax())], joints=248 if archetype == 'rigged' else 0, usd_triangles=len(fs), usd_vertices=len(points), uv_max_error=uv_error, material_subsets=len(src), relative_maps=len(resolved), relocated_nested_bounds=[list(pl.GetMin()), list(pl.GetMax())])
        proof['layers'][archetype]['front_axis'] = front_axis
        if rest_foot_to_toe:
            proof['layers'][archetype]['rest_foot_to_toe_stage_m'] = rest_foot_to_toe
proof['visual_renderer_status'] = 'Pending. Shared CPU occupancy and W001 scheduling take priority.'
(d / 'proof.json').write_text(json.dumps(proof, indent=2) + '\n')
print(json.dumps(dict(source_sha=proof['source_sha256'], faces=proof['faces'], layers=proof['layers']), indent=2))
