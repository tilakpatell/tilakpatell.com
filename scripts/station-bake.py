# A station's light baked in Blender's Cycles, for scripts/station-bake.mjs (which writes what this reads and
# reads what this writes; run it, not this):
#
#   blender -b --factory-startup -P scripts/station-bake.py -- <dir> [--samples 1024] [--direct 128] [--zones a,b]
#
# <dir>/scene.json and scene.bin: every mesh the bake reads (its room, its kind, its colour and light, where its
# positions and normals start in scene.bin, float32, non-indexed, the station's frame, metres, y up) and every lamp.
# For each room it lays a second UV set over the room's still meshes (Smart UV Project, packed into one atlas),
# then bakes the diffuse light twice into that atlas: A, everything (every lamp, the sun, every lit surface's
# light, all bounces); B, the direct light of what stays live in that room (its own rig and the sun). A - B is what
# the room's lightmap holds. Writes <dir>/<room>.A.f32, <room>.B.f32 (RGBA float32, its side square, bottom row
# first, as Blender keeps an image) and <room>.uv.f32 (two floats a corner, the room's lm meshes in order).
import bpy, sys, json, math, os
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
DIR = argv[0]
def opt(name, default):
    return argv[argv.index('--' + name) + 1] if '--' + name in argv else default
SAMPLES = int(opt('samples', 1024))
DIRECT = int(opt('direct', 128))
ONLY = [z for z in opt('zones', '').split(',') if z]

scene_json = json.load(open(os.path.join(DIR, 'scene.json')))
raw = np.fromfile(os.path.join(DIR, 'scene.bin'), dtype=np.float32)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            break
    except TypeError:
        continue
for d in prefs.devices:
    d.use = d.type != 'CPU'
sc.cycles.device = 'GPU'
sc.cycles.use_light_tree = True
sc.cycles.max_bounces = 8
sc.cycles.diffuse_bounces = 6
sc.cycles.glossy_bounces = 2
sc.cycles.transparent_max_bounces = 2
sc.cycles.sample_clamp_indirect = 20.0
sc.world = bpy.data.worlds.new('space')
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
print('bake: devices', [(d.name, d.type, d.use) for d in prefs.devices], flush=True)

col = sc.collection
objs = {}       # key -> object
emitters = []   # emission nodes, to switch off for B
lm_by_zone = {}
for m in scene_json['meshes']:
    n = m['count']
    pos = raw[m['pos']:m['pos'] + n * 3]
    me = bpy.data.meshes.new(m['key'])
    me.vertices.add(n)
    me.vertices.foreach_set('co', pos)
    me.loops.add(n)
    me.loops.foreach_set('vertex_index', np.arange(n, dtype=np.int32))
    tri = n // 3
    me.polygons.add(tri)
    me.polygons.foreach_set('loop_start', np.arange(0, tri * 3, 3, dtype=np.int32))
    me.update()
    if m.get('nrm') is not None:
        nrm = raw[m['nrm']:m['nrm'] + n * 3].reshape(-1, 3)
        me.shade_smooth()
        try:
            me.normals_split_custom_set_from_vertices(nrm)
        except Exception as e:  # (a mesh with faces Blender will not take normals for: its own, flat)
            print('bake: normals of', m['key'], e, flush=True)
    ob = bpy.data.objects.new(m['key'], me)
    col.objects.link(ob)
    objs[m['key']] = ob
    mat = bpy.data.materials.new(m['key'])
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    a = m['albedo']
    bsdf.inputs['Base Color'].default_value = (min(a[0], 0.9), min(a[1], 0.9), min(a[2], 0.9), 1)
    bsdf.inputs['Roughness'].default_value = max(0.05, m['rough'])
    # (what takes a lightmap takes it as light on its diffuse part: its own metal is left out, or it bakes as no light)
    bsdf.inputs['Metallic'].default_value = 0.0 if m['kind'] == 'lm' else min(1.0, m['metal'])
    e = m['emission']
    if max(e) > 0:
        bsdf.inputs['Emission Color'].default_value = (e[0], e[1], e[2], 1)
        bsdf.inputs['Emission Strength'].default_value = 1.0
        emitters.append(bsdf)
    me.materials.append(mat)
    if m['kind'] == 'lm':
        lm_by_zone.setdefault(m['zone'], []).append(m)
print('bake: meshes', len(objs), 'emitters', len(emitters), flush=True)

# ── the lamps: every room's rig and the sun (three's candela as Blender's watts: P = 4 pi I; the sun's lux as W/m2) ──
lamps = {}  # zone -> [objects]
def aim(ob, frm, to):
    d = Vector(to) - Vector(frm)
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
for zone, rig in scene_json['lights']['rigs'].items():
    if zone == 'ext':
        continue
    for k, s in enumerate(rig['spots']):
        L = bpy.data.lights.new(f'{zone}-spot{k}', 'SPOT')
        L.energy = 4 * math.pi * s['i']
        L.color = s['c']
        L.spot_size = min(math.pi, 2 * s['a'])
        L.spot_blend = max(0.0, min(1.0, s['pen']))
        L.shadow_soft_size = 0.15
        ob = bpy.data.objects.new(L.name, L)
        ob.location = s['p']
        aim(ob, s['p'], s['t'])
        col.objects.link(ob)
        lamps.setdefault(zone, []).append(ob)
    for k, p in enumerate(rig['points']):
        L = bpy.data.lights.new(f'{zone}-point{k}', 'POINT')
        L.energy = 4 * math.pi * p['i']
        L.color = p['c']
        L.shadow_soft_size = 0.1
        ob = bpy.data.objects.new(L.name, L)
        ob.location = p['p']
        col.objects.link(ob)
        lamps.setdefault(zone, []).append(ob)
sun = scene_json['lights']['sun']
L = bpy.data.lights.new('sun', 'SUN')
L.energy = sun['i']
L.color = sun['c']
L.angle = math.radians(0.53)
sun_ob = bpy.data.objects.new('sun', L)
d = Vector(sun['dir'])
sun_ob.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
col.objects.link(sun_ob)

def select_only(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]

def bake(zone, obs, img, passes, samples):
    sc.cycles.samples = samples
    for o in obs:
        nt = o.active_material.node_tree
        node = nt.nodes.get('lm') or nt.nodes.new('ShaderNodeTexImage')
        node.name = 'lm'
        node.image = img
        nt.nodes.active = node
    select_only(obs)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=4, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')

def save(img, path):
    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    px.tofile(path)

for zone, rows in lm_by_zone.items():
    if ONLY and zone not in ONLY:
        continue
    size = scene_json['sizes'][zone]
    obs = [objs[m['key']] for m in rows]
    # the room's atlas: a second UV set laid by Smart UV Project over all its still meshes together, packed
    for o in obs:
        o.data.uv_layers.new(name='lm')
    select_only(obs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin=6.0 / size)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = []
    for m, o in zip(rows, obs):
        a = np.empty(m['count'] * 2, dtype=np.float32)
        o.data.uv_layers['lm'].data.foreach_get('uv', a)
        uv.append(a)
    np.concatenate(uv).tofile(os.path.join(DIR, f'{zone}.uv.f32'))
    print('bake:', zone, 'laid out', len(obs), 'meshes at', size, flush=True)

    # A: everything
    img = bpy.data.images.new(f'{zone}-A', size, size, float_buffer=True, alpha=True)
    bake(zone, obs, img, {'DIRECT', 'INDIRECT'}, SAMPLES)
    save(img, os.path.join(DIR, f'{zone}.A.f32'))
    print('bake:', zone, 'A done', flush=True)
    # B: what stays live there, direct: its own rig and the sun; nothing glows
    keep = set(lamps.get(zone, [])) | {sun_ob}
    for obl in [o for v in lamps.values() for o in v]:
        obl.hide_render = obl not in keep
    for b in emitters:
        b.inputs['Emission Strength'].default_value = 0.0
    imgb = bpy.data.images.new(f'{zone}-B', size, size, float_buffer=True, alpha=True)
    bake(zone, obs, imgb, {'DIRECT'}, DIRECT)
    save(imgb, os.path.join(DIR, f'{zone}.B.f32'))
    for obl in [o for v in lamps.values() for o in v]:
        obl.hide_render = False
    for b in emitters:
        b.inputs['Emission Strength'].default_value = 1.0
    print('bake:', zone, 'B done', flush=True)
print('bake: all done', flush=True)
