# The clean-up a generated tank needs before it is a kit piece, timed for the
# three-way comparison (#3001, 7799442933, C): the model in metres (from
# tank_compare.py), merged by distance, cut to the kit's budgets for a 12 m
# tank (.hq 50,000, plain 18,000, .lo 4,000 triangles) by collapse with its
# UVs kept, so its own maps still fit, and exported. What it cannot fix is
# written beside the numbers (what is fused, what is missing).
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/tank_cleanup.py -- <label-metres.glb> <label> <out dir>

import bpy, os, sys, time, json
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, LABEL, OUT = argv[0], argv[1], os.path.abspath(argv[2])
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[cleanup {LABEL} {time.time() - T0:6.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.object.mode_set(mode='OBJECT')
log(f'{tris0:,} triangles in')
out = {'in': tris0, 'cuts': {}}
for name, target in (('.hq', 50000), ('', 18000), ('.lo', 4000)):
    t = time.time()
    c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c)
    tris = sum(len(p.vertices) - 2 for p in c.data.polygons)
    m = c.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, target / tris); m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = c
    bpy.ops.object.modifier_apply(modifier='dec')
    got = sum(len(p.vertices) - 2 for p in c.data.polygons)
    bpy.ops.object.select_all(action='DESELECT'); c.select_set(True)
    path = os.path.join(OUT, f'tank-{LABEL}{name}.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_image_format='WEBP', export_image_quality=92)
    out['cuts'][name or 'plain'] = {'triangles': got, 'MB': round(os.path.getsize(path) / 1e6, 1), 'seconds': round(time.time() - t)}
    log(name or 'plain', out['cuts'][name or 'plain'])
    bpy.data.objects.remove(c)
out['minutes'] = round((time.time() - T0) / 60, 1)
json.dump(out, open(os.path.join(OUT, f'{LABEL}-cleanup.json'), 'w'), indent=2)
log('done', out['minutes'], 'min')
