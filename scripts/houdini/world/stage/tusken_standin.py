"""A test stand-in for the scale person: the Tripo Tusken (models/_gen/tusken_raider/raw/tripo)
holding its gaffi stick, as one USD at its true size, until the models lane publishes the Tusken.

    blender -b -P tusken_standin.py -- [--master C:/Users/tilak/tatooine-master] [--version v001]

Writes life/scale/tusken_test_standin/<version>/tusken_test_standin.usd (Y up, metres, feet at
the origin, facing +Z) with its textures beside it, meta.json with the measured bounds, then
swaps life/scale/tusken_test_standin.usd and current.json to it. Sizes from the brief: 1.9 m
with the headdress; the gaffi 1.4 m, shaft vertical, spike down, 0.35 m of shaft below the fist.
"""
import json
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MASTER = argv[argv.index('--master') + 1] if '--master' in argv else r'C:\Users\tilak\tatooine-master'
VERSION = argv[argv.index('--version') + 1] if '--version' in argv else 'v001'
RAW = os.path.join(MASTER, 'models', '_gen', 'tusken_raider', 'raw', 'tripo')
HEIGHT = 1.9
GAFFI = 1.4
BELOW_FIST = 0.35
SINK = 0.02          # the soles a little into the ground; scale.py stands the origin on the drawn ground


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in objs if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    for o in objs:
        if o.type != 'MESH':
            continue
    # flatten the hierarchy so each mesh carries its own world transform
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in objs:
        if o.name in bpy.data.objects and o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    return ob


def verts(ob):
    return [ob.matrix_world @ v.co for v in ob.data.vertices]


def bounds(vs):
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return lo, hi


bpy.ops.wm.read_factory_settings(use_empty=True)
body = load(os.path.join(RAW, 'body.glb'))
body.name = 'body'
body.rotation_mode = 'XYZ'          # glTF comes in with quaternions; euler turns are ignored otherwise
lo, hi = bounds(verts(body))
# turn the figure to face Blender's -Y (USD +Z): the A-pose arms give the widest axis, the toes the front
vs = verts(body)
H = hi.z - lo.z
feet = [v for v in vs if v.z < lo.z + 0.06 * H]
cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
fx = sum(v.x for v in feet) / len(feet) - cx
fy = sum(v.y for v in feet) / len(feet) - cy
if hi.x - lo.x < hi.y - lo.y:       # shoulders along Y: it faces +X or -X
    # the heels stand out further behind than the toes in front under the robe (checked by eye on front.png, v002 was backwards)
    turn = 1.5707963 if fx > 0 else -1.5707963
else:                               # shoulders along X: it faces +Y or -Y
    turn = 3.1415927 if fy > 0 else 0.0
body.rotation_euler = (0, 0, turn)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
lo, hi = bounds(verts(body))
raw_h = hi.z - lo.z
k = HEIGHT / raw_h
body.location = Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)) * k + Vector((0, 0, -SINK))
body.scale = (k, k, k)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
vs = verts(body)
lo, hi = bounds(vs)

# the right hand: glTF faces +Z (Blender -Y), so the figure's right is -X; in the A-pose the hand
# is the outermost part of the arm between 35% and 80% of the height
band = [v for v in vs if 0.35 * HEIGHT < v.z + SINK < 0.8 * HEIGHT]
band.sort(key=lambda v: v.x)
hand = sum(band[:40], Vector()) / 40

gaffi = load(os.path.join(RAW, 'gaffi.glb'))
gaffi.name = 'gaffi'
gaffi.rotation_mode = 'XYZ'
gv = verts(gaffi)
glo, ghi = bounds(gv)
ext = ghi - glo
axis = max(range(3), key=lambda i: ext[i])
# shaft vertical: turn its long axis onto Z
if axis == 0:
    gaffi.rotation_euler = (0, 1.5707963, 0)
elif axis == 1:
    gaffi.rotation_euler = (1.5707963, 0, 0)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
gaffi.select_set(True)
bpy.context.view_layer.objects.active = gaffi
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
gv = verts(gaffi)
glo, ghi = bounds(gv)
s = GAFFI / (ghi.z - glo.z)
# the head is the wider end: spread of the top tenth against the bottom tenth
top = [v for v in gv if v.z > ghi.z - 0.1 * (ghi.z - glo.z)]
bot = [v for v in gv if v.z < glo.z + 0.1 * (ghi.z - glo.z)]
spread = lambda p: max(v.x for v in p) - min(v.x for v in p) + max(v.y for v in p) - min(v.y for v in p)
flip = spread(bot) > spread(top)
gaffi.scale = (s, s, -s if flip else s)
bpy.context.view_layer.update()
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
if flip:      # the negative scale turned the faces inside out
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.flip_normals()
    bpy.ops.object.mode_set(mode='OBJECT')
gv = verts(gaffi)
glo, ghi = bounds(gv)
centre = Vector(((glo.x + ghi.x) / 2, (glo.y + ghi.y) / 2, glo.z))
gaffi.location = Vector((hand.x, hand.y, hand.z - BELOW_FIST)) - centre
bpy.context.view_layer.update()
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

out_dir = os.path.join(MASTER, 'life', 'scale', 'tusken_test_standin', VERSION)
os.makedirs(out_dir, exist_ok=True)
out = os.path.join(out_dir, 'tusken_test_standin.usd')
root = bpy.data.objects.new('tusken_test_standin', None)
bpy.context.scene.collection.objects.link(root)
for o in (body, gaffi):
    o.parent = root
bpy.ops.object.select_all(action='SELECT')
# Blender's +Y becomes -Z, so the figure (facing Blender's -Y, as glTF's +Z comes in) faces +Z again
bpy.ops.wm.usd_export(filepath=out, selected_objects_only=False, export_materials=True, generate_preview_surface=True,
                      export_textures_mode='NEW', overwrite_textures=True, relative_paths=True, export_animation=False,
                      root_prim_path='/World', convert_orientation=True, export_global_forward_selection='NEGATIVE_Z',
                      export_global_up_selection='Y', meters_per_unit=1.0)

all_v = verts(body) + verts(gaffi)
blo, bhi = bounds(all_v)
meta = dict(
    what='TEST STAND-IN: the Tripo Tusken (raw, unrigged) with its gaffi, for scale in judged frames, until the models lane publishes the Tusken',
    source=['models/_gen/tusken_raider/raw/tripo/body.glb', 'models/_gen/tusken_raider/raw/tripo/gaffi.glb'],
    rawBodyHeight=raw_h, scale=k, turnedDeg=round(turn * 57.29578, 1), feetOffset=[fx, fy],
    bodyBoundsZup=dict(min=list(bounds(verts(body))[0]), max=list(bounds(verts(body))[1])),
    gaffiBoundsZup=dict(min=list(bounds(verts(gaffi))[0]), max=list(bounds(verts(gaffi))[1])), heightM=HEIGHT, sinkM=SINK, gaffiLengthM=GAFFI, gaffiFlipped=flip,
    handBlender=list(hand), boundsBlenderZup=dict(min=list(blo), max=list(bhi)),
    axes='USD Y up, metres, feet at the origin less the sink, facing +Z',
    sizeSource='models/_gen/tusken_raider/brief.json: 1.85 m, 1.9 m with the headdress; gaffi 1.4 m (ours)')
json.dump(meta, open(os.path.join(out_dir, 'meta.json'), 'w'), indent=1)
# a front view to check by eye: it should face the camera, gaffi in its right hand (the picture's left)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
bpy.context.scene.collection.objects.link(cam)
cam.location = (0, -6, 1.0)
cam.rotation_euler = (1.5707963, 0, 0)
cam.data.lens = 50
bpy.context.scene.camera = cam
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x, sc.render.resolution_y = 480, 640
sc.render.filepath = os.path.join(out_dir, 'front.png')
bpy.ops.render.render(write_still=True)

ptr = os.path.join(MASTER, 'life', 'scale', 'tusken_test_standin.usd')
with open(ptr + '.new', 'w', newline='\n') as f:
    f.write(f'#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [@./tusken_test_standin/{VERSION}/tusken_test_standin.usd@]\n)\n')
os.replace(ptr + '.new', ptr)
cur = os.path.join(MASTER, 'life', 'scale', 'tusken_test_standin.json')
with open(cur + '.new', 'w') as f:
    json.dump(dict(version=VERSION, path=f'tusken_test_standin/{VERSION}/tusken_test_standin.usd'), f)
os.replace(cur + '.new', cur)
print('TUSKEN', out, json.dumps({k2: meta[k2] for k2 in ('rawBodyHeight', 'scale', 'gaffiFlipped')}))
