# Measures and renders one of the three-way tank's models (#3001, 7799442933,
# C) the same way as the others: scaled to its true size by the sphere itself
# (a least-squares sphere fitted to the shell's upper half, made 12.0 m
# across), stood on z = 0 at the middle of its footprint, then counted
# (triangles, maps and their sizes), measured against the hand model's
# outline, and rendered in Cycles under a hard sun: the whole tank from the
# reference picture's three-quarter view, and two crops at 100% (the
# manway, the valves).
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/tank_compare.py -- <model.glb> <label> <out dir> [px] [samples]
#
# Writes <out>/<label>.json, <out>/<label>-{whole,manway,valves}.png and
# <out>/<label>-metres.glb (the model in metres, for scripts/scale-check.mjs).

import bpy, math, os, sys, json, time
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, LABEL, OUT = argv[0], argv[1], os.path.abspath(argv[2])
PX = int(argv[3]) if len(argv) > 3 else 2048
SAMPLES = int(argv[4]) if len(argv) > 4 else 128
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[compare {LABEL} {time.time() - T0:6.1f}s]', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in sc.objects if o.type == 'MESH']
log(f'{len(meshes)} meshes')

# every vertex in world space, transforms applied
for o in sc.objects: o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(meshes) > 1:
    bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
for o in list(sc.objects):
    if o is not ob and o.type != 'MESH': bpy.data.objects.remove(o)
ob.parent = None
me = ob.data
V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
tris = sum(len(p.vertices) - 2 for p in me.polygons)

# the sphere: fitted to the shell between 55% and 92% of the height (above the cradle, below the manway)
z0, z1 = V[:, 2].min(), V[:, 2].max()
h = z1 - z0
band = V[(V[:, 2] > z0 + 0.55 * h) & (V[:, 2] < z0 + 0.92 * h)]
A = np.c_[2 * band, np.ones(len(band))]
b = (band ** 2).sum(1)
cx, cy, cz, k = np.linalg.lstsq(A, b, rcond=None)[0]
r = math.sqrt(k + cx * cx + cy * cy + cz * cz)
resid = np.abs(np.linalg.norm(band - [cx, cy, cz], axis=1) - r)
# (the shell's own points: the band also holds the arms' tops and the ring, so the residual is read at its median)
s = 6.0 / r
log(f'sphere r={r:.4f} (file units), scale ×{s:.3f}')

# in metres, on the ground, centred on the sphere's footprint
ob.location = (0, 0, 0)
ob.scale = (s, s, s)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
me.vertices.foreach_get('co', V.ravel())
V = V.reshape(-1, 3)
ox, oy = cx * s, cy * s
V[:, 0] -= ox; V[:, 1] -= oy; V[:, 2] -= V[:, 2].min()
me.vertices.foreach_set('co', V.ravel()); me.update()
mn, mx = V.min(0), V.max(0)
centre_h = (cz - z0) * s

# maps and their sizes
maps = {}
for m in me.materials:
    if not m or not m.use_nodes: continue
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            sock = [l.to_socket.name for l in n.outputs[0].links] + [l.to_socket.name for l in n.outputs[1].links]
            maps[n.image.name] = {'size': list(n.image.size), 'into': sorted(set(sock))}

stats = {
    'label': LABEL, 'source': os.path.basename(SRC), 'triangles': tris, 'vertices': len(me.vertices), 'materials': len(me.materials),
    'maps': maps,
    'sphere_radius_file_units': round(r, 5), 'scale_to_metres': round(s, 4),
    'sphere_residual_median_m': round(float(np.median(resid)) * s, 4), 'sphere_residual_p90_m': round(float(np.percentile(resid, 90)) * s, 4),
    'size_m': [round(float(x), 3) for x in (mx - mn)], 'sphere_centre_height_m': round(centre_h, 3),
    'file_bounds_units': [round(float(x), 4) for x in (z1 - z0, )],
}
json.dump(stats, open(os.path.join(OUT, f'{LABEL}.json'), 'w'), indent=2)
log(json.dumps({k: v for k, v in stats.items() if k != 'maps'}))

bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{LABEL}-metres.glb'), use_selection=False, export_format='GLB', export_yup=True,
                          export_image_format='WEBP', export_image_quality=92)

# ── render ──
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind; prefs.get_devices()
        if any(d.type == kind for d in prefs.devices): break
    except Exception: pass
for d in prefs.devices: d.use = d.type == prefs.compute_device_type
sc.cycles.device = 'GPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = PX
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'None'
sc.render.film_transparent = False
w = bpy.data.worlds.new('space'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.012, 0.013, 0.016, 1); bg.inputs['Strength'].default_value = 1.0
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
sun.data.energy = 6.0; sun.data.angle = math.radians(0.53)
sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
# a neutral grey ground under it, so the cradle stands on something (the reference stands on grey)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
g = bpy.context.active_object; gm = bpy.data.materials.new('ground'); gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.18, 0.18, 0.18, 1)
gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
g.data.materials.append(gm)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam

def shot(name, target, dist, lens, azim=-35, elev=28):
    t = Vector(target)
    d = Vector((math.cos(math.radians(elev)) * math.sin(math.radians(azim)), -math.cos(math.radians(elev)) * math.cos(math.radians(azim)), math.sin(math.radians(elev))))
    cam.location = t + d * dist
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    sc.render.filepath = os.path.join(OUT, f'{LABEL}-{name}.png')
    t1 = time.time(); bpy.ops.render.render(write_still=True)
    log(f'rendered {name} in {time.time() - t1:.1f}s')

H = mx[2] - mn[2]
shot('whole', (0, 0, H * 0.48), 34, 50)
shot('manway', (0, 0, H - 0.25), 4.2, 50, azim=-35, elev=35)
# the valves sit low on the near side of the frame: aim at the lowest third, close in
shot('valves', (0, -2.6, 1.4), 5.0, 50, azim=-25, elev=18)
log('done')
