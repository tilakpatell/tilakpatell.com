# The RV's tunnel, one still in Cycles, in metres (brief-rv-tunnel.md, step 2): the RV at its true 8.2 m inside a
# straight tube of blue crystal some 9 m across, its headlights on the crystal ahead and its tail lights glowing,
# warm desert light behind at the mouth, the next place bright through the far end, a little dust in the air.
#
#   blender -b --factory-startup -P scripts/blender/rv_tunnel_still.py -- --clusters DIR --rv GLB --out PNG
#           [--res 3840x2160] [--samples 256] [--device OPTIX|CPU] [--build-only]
#
# The clusters are rv_crystals.py's (clusters.blend). They are set round the tube every couple of metres, each
# turned to grow toward its axis, picked, spun and sized from one seed. --build-only saves the scene (.blend beside
# --out) and draws nothing.

import bpy
import json
import math
import os
import random
import sys
from mathutils import Euler, Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default

CLUSTERS = arg('--clusters', 'C:/houdini-ships/rv-tunnel/clusters')
RV = arg('--rv', 'public/models/universe/rv-wings.glb')
OUT = arg('--out', 'C:/houdini-ships/rv-tunnel/still/rv-tunnel.png')
RES = [int(v) for v in arg('--res', '3840x2160').split('x')]
SAMPLES = arg('--samples', 256)
DEVICE = arg('--device', 'OPTIX')
BUILD_ONLY = '--build-only' in argv
SEED = arg('--seed', 11)

RV_LENGTH = 8.2  # src/data/hulls.js: a 1986 Fleetwood Bounder, 27 ft
TUBE_R = 4.6  # (about three times the model's height, and room for its 6.2 m wings)
BACK, AHEAD = -28.0, 70.0  # the tube's ends along +Y (the RV's nose)

rng = random.Random(SEED)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---- the crystal clusters, from their own file
with bpy.data.libraries.load(os.path.join(CLUSTERS, 'clusters.blend')) as (src, dst):
    dst.objects = [n for n in src.objects if n.startswith('cluster-')]
kinds = [o for o in dst.objects if o]
for o in kinds:
    o.location = (0, 0, 0)

def crystal_look():
    m = bpy.data.materials['crystal']
    nt = m.node_tree
    out = nt.nodes['Material Output']
    # (depth in the stone: blue absorbed through the thick of it, so a big crystal is deeper blue than a small one)
    ab = nt.nodes.new('ShaderNodeVolumeAbsorption')
    ab.inputs['Color'].default_value = (0.25, 0.62, 0.95, 1)
    ab.inputs['Density'].default_value = 0.35
    nt.links.new(ab.outputs[0], out.inputs['Volume'])
    h = bpy.data.materials['heart'].node_tree
    sc = h.nodes.new('ShaderNodeVolumeScatter')
    sc.inputs['Color'].default_value = (0.75, 0.9, 1.0, 1)
    sc.inputs['Density'].default_value = 1.6
    h.links.new(sc.outputs[0], h.nodes['Material Output'].inputs['Volume'])
crystal_look()

placed = 0
y = BACK + 1.0
while y < AHEAD:
    ring = rng.randint(6, 9)
    turn = rng.uniform(0, math.tau)
    for i in range(ring):
        a = turn + i * math.tau / ring + rng.uniform(-0.2, 0.2)
        # (on the tube's wall, growing in toward its axis: its +Z turned to point at the middle)
        at = Vector((math.cos(a) * TUBE_R, y + rng.uniform(-0.8, 0.8), math.sin(a) * TUBE_R))
        inward = Vector((-math.cos(a), 0, -math.sin(a)))
        rot = inward.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(rng.uniform(0, math.tau), 4, 'Z')
        o = bpy.data.objects.new(f'c{placed}', rng.choice(kinds).data)
        s = rng.uniform(0.7, 1.25) * (0.75 if math.sin(a) < -0.6 else 1.0)  # (lower ones a little smaller: the floor)
        o.matrix_world = Matrix.Translation(at + inward * 0.4) @ rot @ Matrix.Scale(s, 4)
        scene.collection.objects.link(o)
        placed += 1
    y += rng.uniform(1.8, 2.6)

# ---- the tube's wall behind them: blue ice, rough, lit through
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=TUBE_R + 0.9, depth=AHEAD - BACK, location=(0, (AHEAD + BACK) / 2, 0), rotation=(math.pi / 2, 0, 0), end_fill_type='NOTHING')
wall = bpy.context.object
wall.name = 'wall'
wm = bpy.data.materials.new('wall')
wm.use_nodes = True
b = wm.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.1, 0.35, 0.6, 1)
b.inputs['Roughness'].default_value = 0.35
b.inputs['Subsurface Weight'].default_value = 0.6
b.inputs['Subsurface Radius'].default_value = (0.4, 0.9, 1.6)
b.inputs['Subsurface Scale'].default_value = 0.6
wall.data.materials.append(wm)
bpy.ops.object.shade_smooth()
disp = wall.modifiers.new('rough', 'DISPLACE')
tex = bpy.data.textures.new('rough', 'VORONOI')
tex.noise_scale = 1.6
disp.texture = tex
disp.strength = 0.5
wall.modifiers.new('sub', 'SUBSURF').levels = 2
wall.modifiers.move(1, 0)

# ---- the RV at its true size, nose along +Y, a little above the tube's floor
bpy.ops.import_scene.gltf(filepath=RV)
rv_parts = [o for o in bpy.context.selected_objects]
root = bpy.data.objects.new('rv', None)
scene.collection.objects.link(root)
for o in rv_parts:
    if o.parent is None:
        o.parent = root
lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
bpy.context.view_layer.update()
for o in rv_parts:
    if o.type == 'MESH':
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo, hi = Vector(map(min, lo, w)), Vector(map(max, hi, w))
k = RV_LENGTH / (hi.y - lo.y)
root.scale = (k, k, k)
root.location = (0, 0, -TUBE_R + 1.9 - lo.z * k)
bpy.context.view_layer.update()
nose = root.location.y + hi.y * k
tail = root.location.y + lo.y * k
mid_z = root.location.z + (lo.z + hi.z) / 2 * k

def light(name, kind, at, colour, energy, **kw):
    d = bpy.data.lights.new(name, kind)
    d.color = colour
    d.energy = energy
    for key, v in kw.items():
        setattr(d, key, v)
    o = bpy.data.objects.new(name, d)
    o.location = at
    scene.collection.objects.link(o)
    return o

# headlights on the crystal ahead (two spots at the nose, warm halogen), tail lights red at the back
for x in (-0.75, 0.75):
    h = light(f'head{x}', 'SPOT', (x, nose - 0.1, mid_z - 0.2), (1.0, 0.9, 0.75), 900, spot_size=math.radians(42), spot_blend=0.5, shadow_soft_size=0.06)
    h.rotation_euler = Euler((math.radians(86), 0, 0))  # (a spot shines along -Z: tipped to +Y, a little down)
    light(f'tail{x}', 'POINT', (x, tail + 0.05, mid_z - 0.1), (1.0, 0.08, 0.04), 12, shadow_soft_size=0.05)

# the desert behind at the mouth: a warm low sun through it; the next place ahead, bright through the far end
light('desert', 'AREA', (0, BACK - 1, 0), (1.0, 0.72, 0.45), 60000, size=TUBE_R * 2).rotation_euler = Euler((math.radians(90), 0, 0))
bpy.ops.mesh.primitive_circle_add(vertices=64, radius=TUBE_R + 0.5, fill_type='NGON', location=(0, AHEAD, 0), rotation=(math.pi / 2, 0, 0))
far = bpy.context.object
em = bpy.data.materials.new('ahead')
em.use_nodes = True
e = em.node_tree.nodes['Principled BSDF']
e.inputs['Emission Color'].default_value = (0.85, 0.93, 1.0, 1)
e.inputs['Emission Strength'].default_value = 12
far.data.materials.append(em)

# a little desert dust hanging in the air
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=TUBE_R + 1.2, depth=AHEAD - BACK, location=(0, (AHEAD + BACK) / 2, 0), rotation=(math.pi / 2, 0, 0))
air = bpy.context.object
air.name = 'dust'
am = bpy.data.materials.new('dust')
am.use_nodes = True
nt = am.node_tree
nt.nodes.remove(nt.nodes['Principled BSDF'])
vs = nt.nodes.new('ShaderNodeVolumeScatter')
vs.inputs['Color'].default_value = (1.0, 0.92, 0.8, 1)
vs.inputs['Density'].default_value = 0.012
vs.inputs['Anisotropy'].default_value = 0.45
nt.links.new(vs.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
air.data.materials.append(am)

# ---- the chase camera: behind and a little above, looking down the tube past the RV
cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
cam.data.lens = 28
cam.location = (1.2, tail - 9.0, mid_z + 2.0)
look = Vector((0, nose + 12, mid_z + 0.3)) - cam.location
cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam)
scene.camera = cam

w = bpy.data.worlds.new('world')
w.color = (0.0, 0.0, 0.0)
scene.world = w
scene.render.engine = 'CYCLES'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 12
scene.cycles.transmission_bounces = 12
scene.cycles.volume_bounces = 2
scene.view_settings.view_transform = 'AgX'
scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = OUT

meta = {'units': 'metres', 'rv': {'length': RV_LENGTH, 'scale': round(k, 4), 'height': round((hi.z - lo.z) * k, 3), 'span': round((hi.x - lo.x) * k, 3)},
        'tube': {'radius': TUBE_R, 'from': BACK, 'to': AHEAD}, 'clusters': placed, 'res': RES, 'samples': SAMPLES, 'seed': SEED}
with open(os.path.splitext(OUT)[0] + '.json', 'w') as f:
    json.dump(meta, f, indent=1)
print('rv-tunnel-still:', json.dumps(meta))
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + '.blend')
if not BUILD_ONLY:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    if DEVICE != 'CPU':
        prefs.compute_device_type = DEVICE
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == DEVICE
        scene.cycles.device = 'GPU'
    bpy.ops.render.render(write_still=True)
