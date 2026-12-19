# The second Death Star in Blender: geometry.py's parts as meshes in maps.py's
# materials, written out as a GLB (scripts/deathstar2-pack.mjs swaps in the
# level's maps and packs it for the site), or rendered with Cycles.
#
#   blender -b --factory-startup -P build.py -- export <geo.npz> <maps dir> <out.glb>
#   blender -b --factory-startup -P build.py -- render <geo.npz> <maps dir> <out dir> [views] [--glb file.glb] [--samples n]
#
# `render` draws the views (hero, edge, dish, trench, shaft) of the built
# station, or with --glb of any other model of it (the one on main, for the
# before), in the same light and cameras: one sun from upper left, the stars,
# and the forest moon below. glTF's frame throughout (y up): a point (x, y, z)
# is Blender's (x, -z, y).
import bpy, math, os, sys
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
MODE = argv[0]
HERE = os.path.dirname(os.path.abspath(__file__))
EMIT = {'hull': 2.2, 'frame': 2.2, 'lit': 2.2}  # galaxy/models.js's emissiveIntensity for a map's glow


def to_blender(v):
    v = np.asarray(v, np.float32)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], axis=1)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def image(maps, name, size, colour):
    path = os.path.join(maps, f'{name}_{size}.png')
    img = bpy.data.images.load(path, check_existing=True)
    img.name = name
    img.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return img


def material(name, maps, sizes, render=False):
    """Principled BSDF on a set's four maps: colour, normal, ORM (G roughness /
    0.75, B metal), emissive. Export keeps the links plain (the pack sets the
    factors); render multiplies the roughness back and sets the glow."""
    m = bpy.data.materials.new(f'ds2-{name}')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    if name == 'core':
        bsdf.inputs['Base Color'].default_value = (0.02, 0.03, 0.04, 1)
        bsdf.inputs['Emission Color'].default_value = (0.55, 0.85, 1.0, 1)
        bsdf.inputs['Emission Strength'].default_value = 6.0
        return m
    size = sizes[name]
    tex = lambda key, colour: (lambda n: (setattr(n, 'image', image(maps, f'{name}_{key}', size, colour)), n)[1])(nt.nodes.new('ShaderNodeTexImage'))
    bc, nrm, orm, emi = tex('bc', True), tex('n', False), tex('orm', False), tex('e', True)
    nt.links.new(bc.outputs['Color'], bsdf.inputs['Base Color'])
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    if render:
        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = 0.75
        nt.links.new(sep.outputs['Green'], mul.inputs[0])
        nt.links.new(mul.outputs['Value'], bsdf.inputs['Roughness'])
        # (the ambient occlusion the map holds, on the colour, as the site's aoMap does on its ambient)
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 0.5
        nt.links.new(bc.outputs['Color'], mix.inputs['A'])
        nt.links.new(sep.outputs['Red'], mix.inputs['B'])
        nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(nrm.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(emi.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = EMIT[name] if render else 1.0
    return m


def mesh_part(name, arr, mat):
    v = to_blender(arr['v'])
    counts, idx = arr['counts'], arr['idx']
    starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
    faces = [tuple(idx[s:s + c]) for s, c in zip(starts, counts)]
    me = bpy.data.meshes.new(f'ds2-{name}')
    me.from_pydata(v.tolist(), [], faces)
    uv = arr['uv'].copy()
    uv[:, 1] = 1 - uv[:, 1]
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', uv.reshape(-1))
    try:
        me.polygons.foreach_set('use_smooth', arr['smooth'])
    except Exception:
        att = me.attributes.get('sharp_face') or me.attributes.new('sharp_face', 'BOOLEAN', 'FACE')
        att.data.foreach_set('value', ~arr['smooth'])
    me.validate(clean_customdata=False)
    me.update()
    me.materials.append(mat)
    ob = bpy.data.objects.new(f'ds2-{name}', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def load_parts(npz):
    z = np.load(npz)
    parts = {}
    for key in z.files:
        name, field = key.split('__')
        parts.setdefault(name, {})[field] = z[key]
    return parts


def build(npz, maps, sizes, render=False):
    parts = load_parts(npz)
    obs = []
    for name in ('hull', 'frame', 'lit', 'core'):
        obs.append(mesh_part(name, parts[name], material(name, maps, sizes, render)))
    return obs


def export(npz, maps, out):
    clear()
    build(npz, maps, {'hull': 2048, 'frame': 1024, 'lit': 1024})
    kw = dict(filepath=out, export_format='GLB', export_apply=True, export_texcoords=True, export_normals=True, export_tangents=True,
              export_materials='EXPORT', export_yup=True, export_cameras=False, export_lights=False, export_animations=False)
    bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', out)


# ── Cycles ──
def _at(lat, lon, r):
    la, lo = math.radians(lat), math.radians(lon)
    return (r * math.cos(la) * math.sin(lo), r * math.sin(la), r * math.cos(la) * math.cos(lo))


# name: (camera, look-at, focal mm), glTF's frame
VIEWS = {
    'hero': (_at(14, 40, 46), (0.6, 0.3, 0.0), 35),
    'edge': (_at(30, 44, 12.9), _at(24, 66, 9.7), 30),
    'dish': (_at(20, 16, 16.5), (-0.06, 5.64, 7.52), 40),
    'trench': (_at(0.9, 22, 10.45), _at(0, 46, 9.95), 35),
    'shaft': (_at(-12, 96, 14.5), _at(-12, 96, 2.0), 45),
    'back': (_at(-18, 150, 40), (0.0, 0.0, 0.0), 35),
}


def look(cam, at):
    import mathutils
    d = mathutils.Vector(at) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def world_and_light(stars=True):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('space')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    sky = os.path.join(HERE, '..', '..', '..', 'public', 'astra', 'sky', 'milky-way-8k.webp')
    if stars and os.path.exists(sky):
        env = nt.nodes.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(os.path.abspath(sky))
        nt.links.new(env.outputs['Color'], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = 0.35
        # (the sky lights nothing: the station sees the sun and the moon's shine alone)
        lp = nt.nodes.new('ShaderNodeLightPath')
        mix = nt.nodes.new('ShaderNodeMixShader')
        dark = nt.nodes.new('ShaderNodeBackground')
        dark.inputs['Color'].default_value = (0, 0, 0, 1)
        out = nt.nodes['World Output']
        nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
        nt.links.new(dark.outputs['Background'], mix.inputs[1])
        nt.links.new(bg.outputs['Background'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    else:
        bg.inputs['Color'].default_value = (0, 0, 0, 1)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 4.2
    sun.angle = math.radians(0.53)
    sun.color = (1.0, 0.97, 0.92)
    ob = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(ob)
    # from upper left and in front (glTF frame), so the open side falls toward the terminator
    import mathutils
    d = mathutils.Vector(to_blender(np.array([[-0.185, 0.454, 0.871]]))[0]).normalized()
    ob.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    # Endor's light off the forest moon: a faint green-grey fill from below
    fill = bpy.data.lights.new('moonshine', 'SUN')
    fill.energy = 0.06
    fill.color = (0.55, 0.75, 0.6)
    fo = bpy.data.objects.new('moonshine', fill)
    sc.collection.objects.link(fo)
    d2 = mathutils.Vector(to_blender(np.array([[0.3, -0.9, 0.3]]))[0]).normalized()
    fo.rotation_euler = (-d2).to_track_quat('-Z', 'Y').to_euler()


def render(npz, maps, out, views, glb=None, samples=128, size=(1920, 1080)):
    clear()
    sc = bpy.context.scene
    if glb:
        bpy.ops.import_scene.gltf(filepath=glb)
        # (the file's own size: brought to a hull of radius 10 about the origin)
        obs = [o for o in sc.objects if o.type == 'MESH']
        import mathutils
        lo = mathutils.Vector((1e9, 1e9, 1e9)); hi = -lo
        for o in obs:
            for c in o.bound_box:
                w = o.matrix_world @ mathutils.Vector(c)
                lo = mathutils.Vector(map(min, lo, w)); hi = mathutils.Vector(map(max, hi, w))
        k = 20.0 / max(hi - lo)
        root = bpy.data.objects.new('root', None)
        sc.collection.objects.link(root)
        for o in obs:
            if o.parent is None:
                o.parent = root
        root.scale = (k, k, k)
        root.location = -(lo + hi) / 2 * k
        for mat in bpy.data.materials:
            if mat.use_nodes and 'Principled BSDF' in mat.node_tree.nodes:
                b = mat.node_tree.nodes['Principled BSDF']
                if b.inputs['Emission Strength'].default_value > 0 and b.inputs['Emission Color'].is_linked:
                    b.inputs['Emission Strength'].default_value = 2.2
    else:
        build(npz, maps, {'hull': 8192, 'frame': 2048, 'lit': 2048}, render=True)
    world_and_light()
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for dv in prefs.devices:
                dv.use = dv.type == kind
            break
        except Exception:
            continue
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.film_transparent = False
    cam_data = bpy.data.cameras.new('cam')
    cam_data.clip_start = 0.01
    cam_data.clip_end = 1000
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    os.makedirs(out, exist_ok=True)
    for name in views:
        pos, at, mm = VIEWS[name]
        cam.location = to_blender(np.array([pos]))[0]
        look(cam, to_blender(np.array([at]))[0])
        cam_data.lens = mm
        sc.render.filepath = os.path.join(out, f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', sc.render.filepath, flush=True)


if MODE == 'export':
    export(argv[1], argv[2], argv[3])
elif MODE == 'render':
    rest = argv[4:]
    glb = rest[rest.index('--glb') + 1] if '--glb' in rest else None
    samples = int(rest[rest.index('--samples') + 1]) if '--samples' in rest else 128
    views = [v for v in (rest[0].split(',') if rest and not rest[0].startswith('--') else VIEWS.keys())]
    render(argv[1], argv[2], argv[3], views, glb=glb, samples=samples)
