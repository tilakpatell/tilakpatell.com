# The ships' light, baked on the card with Cycles: scripts/ship-light-bake.mjs runs this and reads what it writes.
#
#   blender -b --factory-startup -P bake_ship_light.py -- <input.bin> <out folder> <size> <samples> [passes]
#
# input.bin (scripts/ship-light-bake.mjs's `bundle`): a JSON line, then the arrays it names. The meshes that take the
# bake (positions in the file's metres, normals, index wound as the normals face, and `uv`, the second UV set in
# glTF's orientation, v down the image) and everything that shades them (`occluderPositions`, `occluderIndex`).
# Coordinates go in as the file has them, y up: Blender's own axes are never used, so the directions come out in
# the file's frame.
#
# Each pass is written as raw little-endian uint16 at `size`, rows from v = 0 (the image's top), to
# <out>/<pass>.u16, with bake.json beside them:
#   ao       ambient occlusion, cosine-weighted, rays reaching reach.ao metres (1: open)
#   contact  the same, rays reaching reach.contact metres
#   sky      irradiance from a uniform sky of 1 (Diffuse, direct only, no albedo): the cosine-weighted share of the
#            sky a point sees, unlimited reach
#   skydir   three channels, the same under a sky of 0.5 + 0.5·d, d the ray's direction; 2·skydir − sky is the mean
#            open direction, cosine-weighted, over π: the bent normal (scripts/lib/ship-bake.mjs's bentNormal)
#   normal   three channels, the surface's own normal in the file's frame, 0.5 + 0.5·n (for a point that sees no sky)
# `passes` (comma-separated) bakes only those.
import bpy, json, os, sys, time
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
INPUT, OUT, SIZE, SAMPLES = argv[0], argv[1], int(argv[2]), int(argv[3])
PASSES = argv[4].split(',') if len(argv) > 4 else ['ao', 'contact', 'sky', 'skydir', 'normal']


def read(path):
    raw = open(path, 'rb').read()
    nl = raw.index(b'\n')
    head = json.loads(raw[:nl])
    out = {}
    for k, v in head['arrays'].items():
        out[k] = np.frombuffer(raw, dtype=np.uint32 if v['type'] == 'u32' else np.float32, count=v['length'], offset=nl + 1 + v['offset'])
    return head, out


def mesh_object(name, positions, index):
    me = bpy.data.meshes.new(name)
    # (from_pydata keeps the corners in the index's order: corner 3t + k is index[3t + k])
    me.from_pydata(positions.reshape(-1, 3).tolist(), [], index.reshape(-1, 3).tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def material(name, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    for n in [n for n in nodes if n.type != 'OUTPUT_MATERIAL']:
        nodes.remove(n)
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
    out = [n for n in nodes if n.type == 'OUTPUT_MATERIAL'][0]
    m.node_tree.links.new(diffuse.outputs['BSDF'], out.inputs['Surface'])
    if image is not None:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        nodes.active = tex
    return m


def world(by_direction):
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    nodes, links = w.node_tree.nodes, w.node_tree.links
    bg = [n for n in nodes if n.type == 'BACKGROUND'][0]
    bg.inputs['Strength'].default_value = 1.0
    if by_direction:
        # (a world's Generated coordinate is the ray's direction)
        coord = nodes.new('ShaderNodeTexCoord')
        half = nodes.new('ShaderNodeVectorMath')
        half.operation = 'MULTIPLY_ADD'
        half.inputs[1].default_value = (0.5, 0.5, 0.5)
        half.inputs[2].default_value = (0.5, 0.5, 0.5)
        links.new(coord.outputs['Generated'], half.inputs[0])
        links.new(half.outputs['Vector'], bg.inputs['Color'])
    else:
        bg.inputs['Color'].default_value = (1, 1, 1, 1)
    return w


def cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    if os.environ.get('SHIP_LIGHT_DEVICE') == 'CPU':
        # (a smoke test on a toy scene, with no card: the tool's own test)
        sc.cycles.device = 'CPU'
        sc.render.threads_mode = 'FIXED'
        sc.render.threads = 1
    else:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    # light straight from the sky only: no bounce off the hull
    sc.cycles.max_bounces = 0
    sc.cycles.diffuse_bounces = 0
    sc.render.bake.margin = 2
    sc.render.bake.margin_type = 'EXTEND'
    sc.render.bake.use_clear = True


def dump(image, path, channels):
    px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = np.flipud(px.reshape(SIZE, SIZE, 4))[:, :, :channels]
    px = np.clip(px, 0.0, 1.0)
    (px * 65535.0 + 0.5).astype('<u2').tofile(path)


def main():
    head, arr = read(INPUT)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cycles(SAMPLES)
    os.makedirs(OUT, exist_ok=True)
    ship = mesh_object('ship', arr['positions'], arr['index'])
    me = ship.data
    layer = me.uv_layers.new(name='bake')
    corner = arr['uv'].reshape(-1, 2)[arr['index'].astype(np.int64)].copy()
    corner[:, 1] = 1.0 - corner[:, 1]  # (glTF's v runs down the image, Blender's up)
    layer.data.foreach_set('uv', corner.ravel())
    me.uv_layers.active = layer
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
    me.normals_split_custom_set_from_vertices(arr['normals'].reshape(-1, 3).tolist())
    others = mesh_object('others', arr['occluderPositions'], arr['occluderIndex'])
    others.data.materials.append(material('others'))
    image = bpy.data.images.new('bake', SIZE, SIZE, alpha=False, float_buffer=True, is_data=True)
    image.colorspace_settings.name = 'Non-Color'
    me.materials.append(material('ship', image))
    for ob in bpy.context.scene.objects:
        ob.select_set(ob is ship)
    bpy.context.view_layer.objects.active = ship
    sc = bpy.context.scene
    made = {}
    for name in PASSES:
        t = time.time()
        if name in ('ao', 'contact'):
            sc.world = world(False)
            sc.world.light_settings.distance = head['reach']['ao' if name == 'ao' else 'contact']
            bpy.ops.object.bake(type='AO', uv_layer='bake')
            dump(image, os.path.join(OUT, f'{name}.u16'), 1)
        elif name in ('sky', 'skydir'):
            sc.world = world(name == 'skydir')
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='bake')
            dump(image, os.path.join(OUT, f'{name}.u16'), 3 if name == 'skydir' else 1)
        elif name == 'normal':
            sc.world = world(False)
            sc.cycles.samples = 1
            bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z', uv_layer='bake')
            sc.cycles.samples = SAMPLES
            dump(image, os.path.join(OUT, 'normal.u16'), 3)
        else:
            raise SystemExit(f'no pass {name}')
        made[name] = round(time.time() - t, 1)
        print(f'{name}: {made[name]} s', flush=True)
    json.dump({'ship': head['ship'], 'size': SIZE, 'samples': SAMPLES, 'reach': head['reach'], 'seconds': made,
               'blender': bpy.app.version_string, 'device': [d.name for d in bpy.context.preferences.addons['cycles'].preferences.devices if d.use]},
              open(os.path.join(OUT, 'bake.json'), 'w'), indent=2)


main()
