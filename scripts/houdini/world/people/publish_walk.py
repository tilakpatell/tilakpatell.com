"""A dressed, baked body with one of the 2017 game's clips, published as a skinned USD (UsdSkel) (Blender 5.2).

    blender -b --python scripts/houdini/world/people/publish_walk.py -- --glb lab/people/game/farmer/G.baked.glb \
        --clip C:/Users/tilak/Downloads/BF2_Extract/web/anims/walrus_humanmale/loco_unarmed_walkfwd_v2.glb \
        --name person_farmer --version v001 --as walk [--height 1.80]

The game's bodies and its human clips share one skeleton (walrus_humanmale, 248 joints, matched by
name), so the clip's action drives the body as it is. The body is scaled to --height (its T-pose
height, as publish_usd.py measures it) and turned to the site's frame (y up, front +Z) by the
skeleton's own transform. The clip's root motion is taken out along the walking line so the body
walks on the spot over the origin; its speed is kept in meta (metres a second), so placement moves
the prim. Writes <master>/models/<name>/<version>/<name>_<as>.usd (textures shared with the static
file) and adds the clip to meta.json.
"""
import json
import math
import os
import sys
import time

import bpy
import mathutils

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


GLB = os.path.abspath(arg('--glb'))
CLIP = os.path.abspath(arg('--clip'))
NAME = arg('--name', 'person_farmer')
VERSION = arg('--version', 'v001')
AS = arg('--as', 'walk')
HEIGHT = float(arg('--height', '1.80'))
MASTER = arg('--master', r'C:\Users\tilak\tatooine-master')
OUT = os.path.join(MASTER, 'models', NAME, VERSION)


def log(*a):
    print(time.strftime('[%H:%M:%S]'), *a, flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
body = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
log('armature', body.name, 'parent', body.parent.name if body.parent else '-', 'world', [list(map(lambda x: round(x, 3), r)) for r in body.matrix_world])
if body.parent:
    mw = body.matrix_world.copy()
    body.parent = None
    body.matrix_world = mw
for o in [o for o in bpy.data.objects if o.type == 'MESH' and not any(m.type == 'ARMATURE' for m in o.modifiers)]:
    bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
lo = min((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
hi = max((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
k = HEIGHT / (hi - lo)
log('rest height', round(hi - lo, 4), 'scale', round(k, 5))

before = set(bpy.data.objects)
acts = set(bpy.data.actions)
bpy.ops.import_scene.gltf(filepath=CLIP)
new_actions = [a for a in bpy.data.actions if a not in acts]


def bone_curves(a):
    """(slot, number of pose-bone curves) of an action's busiest slot; Blender 5 keeps curves in channelbags only."""
    best = (None, 0)
    for slot in getattr(a, 'slots', []):
        n = 0
        for layer in a.layers:
            for strip in layer.strips:
                bag = strip.channelbag(slot)
                if bag:
                    n += sum(1 for fc in bag.fcurves if fc.data_path.startswith('pose.bones['))
        if n > best[1]:
            best = (slot, n)
    if best[1] == 0 and hasattr(a, 'fcurves'):
        best = (None, sum(1 for fc in a.fcurves if fc.data_path.startswith('pose.bones[')))
    return best


for a in new_actions:
    log('clip action', a.name, 'slots', [s.identifier for s in getattr(a, 'slots', [])], 'bone curves', bone_curves(a)[1])
action = max(new_actions, key=lambda a: bone_curves(a)[1])
slot, ncurves = bone_curves(action)
if ncurves == 0:
    sys.exit('no pose-bone curves in the clip')
for o in [o for o in bpy.data.objects if o not in before]:
    bpy.data.objects.remove(o, do_unlink=True)
body.animation_data_create()
body.animation_data.action = action
if slot is not None:
    body.animation_data.action_slot = slot
log('action', action.name, 'slot', slot.identifier if slot else '-', 'bone curves', ncurves)
f0, f1 = (int(round(x)) for x in action.frame_range)
sc = bpy.context.scene
sc.frame_start, sc.frame_end = f0, f1
fps = sc.render.fps / sc.render.fps_base
log('clip', action.name, 'frames', f0, f1, 'fps', fps)


def root_xy(f):
    sc.frame_set(f)
    hips = body.pose.bones['Hips']
    return (body.matrix_world @ hips.head).copy()


a, b = root_xy(f0), root_xy(f1)
travel = mathutils.Vector((b.x - a.x, b.y - a.y, 0))
secs = (f1 - f0) / fps
speed = travel.length * k / secs if secs > 0 else 0.0
log('root travel', tuple(round(x, 3) for x in travel), 'speed m/s', round(speed, 3))

# in place: take the root bones' straight-line travel out, frame by frame, by a counter-move on the armature object
direction = travel.normalized() if travel.length > 1e-4 else mathutils.Vector((0, -1, 0))
yaw = math.atan2(-direction.x, -direction.y)        # turn the walking line to Blender's -Y (the site's +Z)
base = mathutils.Matrix.Rotation(-math.pi / 2, 4, 'X') @ mathutils.Matrix.Scale(k, 4) @ mathutils.Matrix.Rotation(yaw, 4, 'Z')
orig = body.matrix_world.copy()
body.rotation_mode = 'XYZ'
for f in range(f0, f1 + 1):
    t = (f - f0) / max(f1 - f0, 1)
    shift = mathutils.Vector((a.x + travel.x * t, a.y + travel.y * t, lo))
    body.matrix_world = base @ mathutils.Matrix.Translation(-shift) @ orig
    body.keyframe_insert('location', frame=f)
    body.keyframe_insert('rotation_euler', frame=f)
    body.keyframe_insert('scale', frame=f)


# whatever travel is left (the clip may move a root bone or the object): measure the hips per frame and cancel
# their mean horizontal line, so the body walks on the spot; Blender's world is the site's frame now (y up)
for f in range(f0, f1 + 1):
    sc.frame_set(f)
    h = body.matrix_world @ body.pose.bones['Hips'].head
    body.location.x -= h.x
    body.location.z -= h.z
    body.keyframe_insert('location', frame=f)
sc.frame_set(f0)
log('hips kept over the origin each frame')


def blender_bounds(f):
    sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    ps = [o.matrix_world @ v.co for o in meshes for v in o.evaluated_get(dg).to_mesh().vertices]
    return [round(min(p[i] for p in ps), 3) for i in range(3)], [round(max(p[i] for p in ps), 3) for i in range(3)]


for f in (f0, (f0 + f1) // 2, f1):
    log('blender bounds at', f, *blender_bounds(f))


FOOT = next((b.name for b in body.pose.bones if 'foot' in b.name.lower()), None)


def foot(f):
    sc.frame_set(f)
    return (body.matrix_world @ body.pose.bones[FOOT].head).copy() if FOOT else None


quarter = foot(f0 + (f1 - f0) // 4)
moved = (foot(f0) - quarter).length if quarter is not None else 0.0
log('left foot moves', round(moved, 3), 'm between frame', f0, 'and a quarter of the clip')
if quarter is not None and moved < 0.05:
    sys.exit('the legs do not move: the clip is not driving the skeleton')

os.makedirs(OUT, exist_ok=True)
usd = os.path.join(OUT, f'{NAME}_{AS}.usd')
bpy.ops.wm.usd_export(filepath=usd, selected_objects_only=False, export_animation=True, export_materials=True,
                      export_armatures=True, export_meshes=True, export_uvmaps=True, export_normals=True,
                      generate_preview_surface=True, export_textures_mode='NEW', overwrite_textures=False,
                      relative_paths=True, root_prim_path='/World', convert_orientation=False)
from pxr import Usd, UsdGeom  # noqa: E402
st = Usd.Stage.Open(usd)
UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
UsdGeom.SetStageMetersPerUnit(st, 1.0)
st.GetRootLayer().Save()
for f in (f0, (f0 + f1) // 2, f1):
    r = UsdGeom.BBoxCache(Usd.TimeCode(f), ['default', 'render']).ComputeWorldBound(st.GetPseudoRoot()).ComputeAlignedRange()
    log('usd bounds at', f, [round(x, 3) for x in r.GetMin()], [round(x, 3) for x in r.GetMax()])
log('wrote', usd, 'time codes', st.GetStartTimeCode(), st.GetEndTimeCode())
from pxr import UsdSkel  # noqa: E402
samples = [len(UsdSkel.Animation(p).GetRotationsAttr().GetTimeSamples()) for p in st.Traverse() if p.IsA(UsdSkel.Animation)]
log('SkelAnimation rotation samples', samples)
if not samples or max(samples) < 2:
    sys.exit('the USD has no animated joint rotations')

mp = os.path.join(OUT, 'meta.json')
meta = json.load(open(mp)) if os.path.exists(mp) else {}
meta.setdefault('clips', {})[AS] = dict(usd=f'{NAME}_{AS}.usd', source=os.path.basename(CLIP), frames=[f0, f1], fps=fps,
                                       seconds=secs, loop=True, in_place=True, speed_m_s=speed, stride_m=travel.length * k,
                                       note='the game clip on its own skeleton (walrus_humanmale); root travel removed, move the prim at speed_m_s along +Z')
json.dump(meta, open(mp, 'w'), indent=1)
