"""The generated candidates (models/_gen/<subject>/raw/meshy/<part>/model_truesize.glb) as USD for the stage.

    blender -b -P gen_convert.py -- --out <stage folder>/gen [--master C:/Users/tilak/tatooine-master]

Each part keeps its true size (the _truesize file, scaled by film-models to its brief); it is
centred in plan with its lowest point at y 0, Y up, its front as generated (+Z). Writes
<out>/<subject>/<part>/part.usd with its textures and part.json (bounds in metres), and
<out>/parts.json for the stage. Candidates only: the models lane's published files replace them.
"""
import glob
import json
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MASTER = argv[argv.index('--master') + 1] if '--master' in argv else r'C:\Users\tilak\tatooine-master'
OUT = argv[argv.index('--out') + 1]

index = {}
for glb in sorted(glob.glob(os.path.join(MASTER, 'models', '_gen', '*', 'raw', 'meshy', '*', 'model_truesize.glb'))):
    part = os.path.basename(os.path.dirname(glb))
    subject = os.path.basename(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(glb)))))
    out_dir = os.path.join(OUT, subject, part)
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in list(bpy.data.objects):
        if o != ob:
            bpy.data.objects.remove(o, do_unlink=True)
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    ob.location = Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    bpy.ops.object.transform_apply(location=True)
    ob.name = part
    out = os.path.join(out_dir, 'part.usd')
    bpy.ops.wm.usd_export(filepath=out, export_materials=True, generate_preview_surface=True, export_textures_mode='NEW',
                          overwrite_textures=True, relative_paths=True, export_animation=False, root_prim_path='/World',
                          convert_orientation=True, export_global_forward_selection='NEGATIVE_Z', export_global_up_selection='Y',
                          meters_per_unit=1.0)
    size = [hi.x - lo.x, hi.z - lo.z, hi.y - lo.y]          # USD x, y (up), z
    meta = dict(subject=subject, part=part, source=os.path.relpath(glb, MASTER).replace('\\', '/'), sizeM=[round(s, 3) for s in size],
                note='a candidate, converted for the stage by gen_convert.py; centred in plan, lowest point at y 0')
    json.dump(meta, open(os.path.join(out_dir, 'part.json'), 'w'), indent=1)
    index.setdefault(subject, {})[part] = dict(meta, usd=os.path.relpath(out, OUT).replace('\\', '/'))
    print('PART', subject, part, meta['sizeM'], flush=True)
json.dump(index, open(os.path.join(OUT, 'parts.json'), 'w'), indent=1)
print('DONE', len(index))
