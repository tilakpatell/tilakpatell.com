"""A dressed, baked body (bake.mjs's GLB) published as a standing USD person (Blender 5.2).

    powershell -File scripts/houdini/world/models/blender.ps1 scripts/houdini/world/people/publish_usd.py \
        -- --glb lab/people/game/farmer/G.baked.glb --name person_farmer --version v001 [--height 1.80] [--arms 72]

The game's bodies stand in a T-pose. The upper arms are lowered by --arms degrees
(world rotation about each shoulder, the front-back axis), the pose is baked into
the meshes, the skeleton dropped, and the body scaled to --height metres with the
soles on the origin and the middle of the footprint over it. Front is +Z, Y up,
metres: the site's frame. Materials go out as UsdPreviewSurface and a MaterialX
network, with the baked maps copied to textures/ beside the file.

Writes <master>/models/<name>/<version>/{<name>.usd, textures/, meta.json, credit.json};
the pointer (models/<name>/<name>.usd and current.json) only with --swap.
"""
import json
import math
import os
import struct
import sys
import time

import bpy
import mathutils

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


GLB = os.path.abspath(arg('--glb'))
NAME = arg('--name', 'person_farmer')
VERSION = arg('--version', 'v001')
HEIGHT = float(arg('--height', '1.80'))
ARMS = float(arg('--arms', '72'))
MASTER = arg('--master', r'C:\Users\tilak\tatooine-master')
SWAP = '--swap' in argv
OUT = os.path.join(MASTER, 'models', NAME, VERSION)


def log(*a):
    print(time.strftime('[%H:%M:%S]'), *a, flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
log('import', GLB)
bpy.ops.import_scene.gltf(filepath=GLB)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
# only the skinned body parts: the baked GLB also holds a stray unskinned sphere
for o in [o for o in bpy.data.objects if o.type == 'MESH' and not any(m.type == 'ARMATURE' for m in o.modifiers)]:
    log('dropped', o.name, '(not skinned)')
    bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

# lower the arms: a world rotation about each shoulder joint, about the front-back axis
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
for bone in ('LeftArm', 'RightArm'):
    pb = arm.pose.bones[bone]
    world = arm.matrix_world @ pb.matrix
    head = world.to_translation()
    hand = arm.matrix_world @ arm.pose.bones[bone.replace('Arm', 'Hand')].head
    along = (hand - head).normalized()
    # hanging: ARMS degrees down from level, out to its own side, a little forward (front is -Y)
    a = math.radians(ARMS)
    want = mathutils.Vector((math.copysign(math.cos(a), along.x), -0.08, -math.sin(a))).normalized()
    q = along.rotation_difference(want)
    turn = mathutils.Matrix.Translation(head) @ q.to_matrix().to_4x4() @ mathutils.Matrix.Translation(-head)
    axis = q.axis
    pb.matrix = arm.matrix_world.inverted() @ turn @ world
    bpy.context.view_layer.update()
    log(bone, 'from', tuple(round(x, 3) for x in along), 'about', tuple(round(x, 3) for x in axis), 'lowered', ARMS)
bpy.ops.object.mode_set(mode='OBJECT')

# bake the pose into every mesh and drop the skeleton
for o in meshes:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        if m.type == 'ARMATURE':
            bpy.ops.object.modifier_apply(modifier=m.name)
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
bpy.data.objects.remove(arm, do_unlink=True)
for o in [o for o in bpy.data.objects if o.type == 'EMPTY']:
    bpy.data.objects.remove(o, do_unlink=True)
for o in meshes:
    o.data.transform(o.matrix_world)
    o.matrix_world = mathutils.Matrix.Identity(4)


def points(objs):
    for o in objs:
        for v in o.data.vertices:
            yield v.co


def box(objs):
    lo = mathutils.Vector((1e9,) * 3)
    hi = -lo
    for p in points(objs):
        lo = mathutils.Vector(map(min, lo, p))
        hi = mathutils.Vector(map(max, hi, p))
    return lo, hi


for o in meshes:
    b = box([o])
    log('part', o.name, tuple(round(x, 3) for x in b[0]), tuple(round(x, 3) for x in b[1]))

# front: the eyes lie in front of the head's middle; turn about Z until that points to Blender's -Y
head_o = next(o for o in meshes if 'head' in o.name.lower())
eye_idx = {i for i, m in enumerate(head_o.data.materials) if m and 'eye' in m.name.lower()}
ev = [head_o.data.vertices[v].co for p in head_o.data.polygons if p.material_index in eye_idx for v in p.vertices]
hv = [v.co for v in head_o.data.vertices]
ec = sum(ev, mathutils.Vector()) / max(len(ev), 1)
hc = sum(hv, mathutils.Vector()) / len(hv)
look = mathutils.Vector((ec.x - hc.x, ec.y - hc.y))
yaw = math.atan2(-look.x, -look.y)   # rotation about Z taking look to (0, -1)
yaw = round(yaw / (math.pi / 2)) * (math.pi / 2)
log('eyes', tuple(round(x, 3) for x in ec), 'head', tuple(round(x, 3) for x in hc), 'yaw', round(math.degrees(yaw)))
turn = mathutils.Matrix.Rotation(yaw, 4, 'Z')
for o in meshes:
    o.data.transform(turn)

lo, hi = box(meshes)
k = HEIGHT / (hi.z - lo.z)
feet = [p for p in points(meshes) if p.z < lo.z + 0.12 * (hi.z - lo.z)]
fx = (min(p.x for p in feet) + max(p.x for p in feet)) / 2
fy = (min(p.y for p in feet) + max(p.y for p in feet)) / 2
# then Blender's frame (z up, front -Y) to the site's (y up, front +Z): (x, y, z) -> (x, z, -y)
site = mathutils.Matrix.Rotation(-math.pi / 2, 4, 'X')
fit = site @ mathutils.Matrix.Scale(k, 4) @ mathutils.Matrix.Translation((-fx, -fy, -lo.z))
for o in meshes:
    o.data.transform(fit)
    o.data.update()

lo, hi = box(meshes)
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
log('site bounds', tuple(round(x, 4) for x in lo), tuple(round(x, 4) for x in hi), 'tris', tris)

os.makedirs(OUT, exist_ok=True)
usd = os.path.join(OUT, f'{NAME}.usd')
kw = dict(filepath=usd, selected_objects_only=False, export_animation=False, export_materials=True,
          export_meshes=True, export_lights=False, export_cameras=False, export_uvmaps=True, export_normals=True,
          generate_preview_surface=True, export_textures_mode='NEW', overwrite_textures=True,
          relative_paths=True, root_prim_path='/World', convert_orientation=False)
try:
    bpy.ops.wm.usd_export(generate_materialx_network=True, **kw)
except TypeError:
    bpy.ops.wm.usd_export(**kw)
log('wrote', usd)

# the meshes already stand in the site's frame: say so, and no transform on the root
from pxr import Usd as _Usd, UsdGeom as _UsdGeom  # noqa: E402
_st = _Usd.Stage.Open(usd)
_UsdGeom.SetStageUpAxis(_st, _UsdGeom.Tokens.y)
_UsdGeom.SetStageMetersPerUnit(_st, 1.0)
for _p in _st.Traverse():
    if _p.IsA(_UsdGeom.Xformable) and not _p.IsA(_UsdGeom.Mesh):
        _UsdGeom.Xformable(_p).ClearXformOpOrder()
_st.GetRootLayer().Save()


def glb_alpha_materials(glb, texdir):
    """Cut-out materials (hair cards: alphaMode MASK) of a GLB, with their base and normal images written
    into texdir. Blender's USD exporter writes them with no texture and opacity 1, so the hair goes solid
    and the head reads bald; the maps are saved here so the USD material can be authored from them."""
    raw = open(glb, 'rb').read()
    jl = struct.unpack('<I', raw[12:16])[0]
    g = json.loads(raw[20:20 + jl])
    bin_at = 20 + jl + 8
    found = {}
    for m in g.get('materials', []):
        if m.get('alphaMode', 'OPAQUE') != 'MASK':
            continue
        pbr = m.get('pbrMetallicRoughness', {})

        def save(tex, tag, default_ext):
            if tex is None:
                return None
            src = g['textures'][tex['index']]['source']
            im = g['images'][src]
            bv = g['bufferViews'][im['bufferView']]
            ext = '.jpg' if 'jpeg' in im.get('mimeType', '') else '.png'
            name = f"{m['name'].replace(' ', '_')}_{tag}{ext}"
            with open(os.path.join(texdir, name), 'wb') as f:
                f.write(raw[bin_at + bv.get('byteOffset', 0):bin_at + bv.get('byteOffset', 0) + bv['byteLength']])
            return name
        found[m['name']] = dict(color=save(pbr.get('baseColorTexture'), 'cutout_color', '.png'),
                                normal=save(m.get('normalTexture'), 'cutout_normal', '.png'),
                                orm=save(pbr.get('metallicRoughnessTexture'), 'cutout_orm', '.png'),
                                cutoff=m.get('alphaCutoff', 0.5), double=m.get('doubleSided', False))
    return found


def author_cutout(st, matpath, info, texdir):
    """A UsdPreviewSurface cut-out material: base colour texture's alpha as opacity, opacityThreshold set."""
    from pxr import Gf, Sdf, UsdShade
    for c in list(st.GetPrimAtPath(matpath).GetChildren()):
        st.RemovePrim(c.GetPath())
    mat = UsdShade.Material(st.GetPrimAtPath(matpath))
    mat.GetPrim().RemoveProperty('outputs:mtlx:surface')

    def tex(name, file, cs, scale=None, bias=None):
        s = UsdShade.Shader.Define(st, f'{matpath}/{name}')
        s.CreateIdAttr('UsdUVTexture')
        s.CreateInput('file', Sdf.ValueTypeNames.Asset).Set(f'./textures/{file}')
        s.CreateInput('sourceColorSpace', Sdf.ValueTypeNames.Token).Set(cs)
        s.CreateInput('wrapS', Sdf.ValueTypeNames.Token).Set('mirror')
        s.CreateInput('wrapT', Sdf.ValueTypeNames.Token).Set('mirror')
        if scale:
            s.CreateInput('scale', Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(*scale))
            s.CreateInput('bias', Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(*bias))
        stv = UsdShade.Shader.Define(st, f'{matpath}/{name}_st')
        stv.CreateIdAttr('UsdPrimvarReader_float2')
        stv.CreateInput('varname', Sdf.ValueTypeNames.Token).Set('st')
        stv.CreateOutput('result', Sdf.ValueTypeNames.Float2)
        s.CreateInput('st', Sdf.ValueTypeNames.Float2).ConnectToSource(stv.ConnectableAPI(), 'result')
        s.CreateOutput('rgb', Sdf.ValueTypeNames.Float3)
        s.CreateOutput('a', Sdf.ValueTypeNames.Float)
        return s

    surf = UsdShade.Shader.Define(st, f'{matpath}/PreviewSurface')
    surf.CreateIdAttr('UsdPreviewSurface')
    col = tex('color', info['color'], 'sRGB')
    surf.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).ConnectToSource(col.ConnectableAPI(), 'rgb')
    surf.CreateInput('opacity', Sdf.ValueTypeNames.Float).ConnectToSource(col.ConnectableAPI(), 'a')
    surf.CreateInput('opacityThreshold', Sdf.ValueTypeNames.Float).Set(float(info['cutoff']))
    surf.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.62)
    surf.CreateInput('metallic', Sdf.ValueTypeNames.Float).Set(0.0)
    surf.CreateInput('ior', Sdf.ValueTypeNames.Float).Set(1.5)
    if info.get('normal'):
        nrm = tex('normal', info['normal'], 'raw', scale=(2, 2, 2, 2), bias=(-1, -1, -1, -1))
        surf.CreateInput('normal', Sdf.ValueTypeNames.Normal3f).ConnectToSource(nrm.ConnectableAPI(), 'rgb')
    surf.CreateOutput('surface', Sdf.ValueTypeNames.Token)
    mat.CreateSurfaceOutput().ConnectToSource(surf.ConnectableAPI(), 'surface')
    mat.GetPrim().CreateAttribute('doubleSided', Sdf.ValueTypeNames.Bool).Set(bool(info['double']))
    for p in st.Traverse():
        if p.IsA(UsdGeom.Mesh) and UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0].GetPrim() == mat.GetPrim():
            UsdGeom.Mesh(p).CreateDoubleSidedAttr(bool(info['double']))

# check it in the written file, with USD's own reader
from pxr import Usd, UsdGeom, UsdShade  # noqa: E402

st = Usd.Stage.Open(usd)
cut = glb_alpha_materials(GLB, os.path.join(OUT, 'textures'))
for p in st.Traverse():
    if p.IsA(UsdShade.Material) and p.GetName() in cut:
        author_cutout(st, p.GetPath(), cut[p.GetName()], os.path.join(OUT, 'textures'))
        log('cut-out material', p.GetPath(), cut[p.GetName()])
if cut:
    st.GetRootLayer().Save()
    st = Usd.Stage.Open(usd)
up = UsdGeom.GetStageUpAxis(st)
box = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render']).ComputeWorldBound(st.GetPseudoRoot()).ComputeAlignedRange()
bmin, bmax = [list(box.GetMin()), list(box.GetMax())]
unbound = [p.GetPath().pathString for p in st.Traverse() if p.IsA(UsdGeom.Mesh) and not UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0]]
log('usd upAxis', up, 'bounds', bmin, bmax, 'unbound', unbound, 'defaultPrim', st.GetDefaultPrim().GetPath() if st.GetDefaultPrim() else None)

maps = sorted(os.listdir(os.path.join(OUT, 'textures'))) if os.path.isdir(os.path.join(OUT, 'textures')) else []
mats = sorted({m.name for o in meshes for m in o.data.materials if m})
meta = dict(
    name=NAME, version=VERSION, usd=f'{NAME}.usd', kind='static (pose baked)', units='metres', metersPerUnit=1, upAxis='Y',
    forward_axis='+Z; the character\'s right hand is at -X',
    what=arg('--what', 'a moisture farmer in desert workwear') + ', standing, arms lowered from the game\'s T-pose',
    true_size=dict(height_m=HEIGHT, source='FINISH.md: every shot has a 1.8 m person in it for scale'),
    bounds_min_max_m=[bmin, bmax], bounds_m=[bmax[i] - bmin[i] for i in range(3)], height_m=bmax[1] - bmin[1],
    triangles=tris, materials=mats, maps=maps,
    arms_lowered_deg=ARMS, source_glb=os.path.relpath(GLB).replace('\\', '/') if not GLB.startswith(MASTER) else GLB,
    made=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), madeBy='scripts/houdini/world/people/publish_usd.py',
    note='parts from the 2017 game dressed onto one skeleton (dress.mjs), maps raised to 4K/8K, desert recolour, dust, pores (bake.mjs, recipes/tatooine/farmer.json)')
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
json.dump(dict(source='Star Wars Battlefront II (2017), EA DICE: head, hair, shirt, vest, trousers, boots and hands, from the owner\'s bucket models/galaxy/bf2017/ (local copy C:/Users/tilak/Downloads/BF2_Extract and D:/BF2_Assets)',
               use='student project; the owner allows the game files', changed='dressed, maps rebaked to 4K/8K, recoloured for the desert, dusted, posed, scaled'),
          open(os.path.join(OUT, 'credit.json'), 'w'), indent=1)
if SWAP:
    root = os.path.join(MASTER, 'models', NAME)
    with open(os.path.join(root, f'{NAME}.usd'), 'w') as f:
        f.write(f'#usda 1.0\n(\n    doc = "{NAME}: points at {VERSION}"\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [@./{VERSION}/{NAME}.usd@]\n)\n')
    json.dump(dict(version=VERSION), open(os.path.join(root, 'current.json'), 'w'))
    log('pointer ->', VERSION)
