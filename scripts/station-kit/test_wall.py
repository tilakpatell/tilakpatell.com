# The hull kit's proof (#3001, 7799442933, D): a wall 100 m wide and 30 m high dressed
# with the kit, rendered in Cycles under a hard sun from 5, 50 and 500 m, and saved as a
# GLB of the wall.
#
# The wall is three platings in bands: dark steel for the lowest 4 m, the painted skin
# up to 26 m, and bare alloy for the top 4 m. Each is a 10 m tile at its true size,
# darkened and dirtied by the 256 m tone map. A ledge runs along each band's edge in the
# trim sheet's frame strip. Set into it are the freighter's docking face (its hangar
# dark behind it), and window bands a storey apart, the four kinds mixed. There are
# floods and an approach bar over the mouth and another bar beside it, navigation
# lights at the corners, and a pipe run in the trim sheet's pipes strip.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/test_wall.py -- \
#       <platings dir> <tone png> <pieces dir> <trim dir> <out dir> [5,50,500] [samples] [width px]
#
# <platings dir> holds <style>-{color,normal,roughness,metalness,ao}.png for skin, alloy
# and steel. <pieces dir> holds dock-freighter.hq.glb, window-band-{a,b,c,d}.hq.glb and
# lamp-{nav,flood,bar}.hq.glb. <trim dir> holds trim-sheet-*.png and trim-sheet.json.
# Out: wall-<metres>m.png at each distance, and test-wall.glb.

import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_lib as K

argv = sys.argv[sys.argv.index('--') + 1:]
PLATE, TONE, PIECES, TRIM, OUT = (os.path.abspath(a) for a in argv[:5])
DISTS = [int(d) for d in (argv[5] if len(argv) > 5 else '5,50,500').split(',')]
SAMPLES = int(argv[6]) if len(argv) > 6 else 256
WIDTH = int(argv[7]) if len(argv) > 7 else 3000
os.makedirs(OUT, exist_ok=True)
sc = K.start('test-wall')
WALL_W, WALL_H = 100.0, 30.0
MOUTH_X, MOUTH_Z = -18.0, 14.0             # (the freighter face's middle on the wall; it is 62 by 26)
BANDS = [('steel', 0.0, 4.0), ('skin', 4.0, 26.0), ('alloy', 26.0, 30.0)]

def img(path, data=True):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return im

def plating_material(style):
    m = bpy.data.materials.new(f'wall-{style}'); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    bsdf = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    # (UVs are metres / 10 for the plating, and metres / 256 for the tone map, in its second UV map)
    uv1 = N.new('ShaderNodeUVMap'); uv1.uv_map = 'plating'
    uv2 = N.new('ShaderNodeUVMap'); uv2.uv_map = 'tone'
    def tex(k, data=True, uv=uv1):
        n = N.new('ShaderNodeTexImage'); n.image = img(os.path.join(PLATE, f'{style}-{k}.png'), data) if uv is uv1 else img(TONE, True)
        L.new(uv.outputs['UV'], n.inputs['Vector']); return n
    col, tone = tex('color', False), tex('tone', uv=uv2)
    sep = N.new('ShaderNodeSeparateColor'); L.new(tone.outputs['Color'], sep.inputs['Color'])
    # tone: R lifts or darkens the paint about 0.5; G is dirt
    k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; L.new(sep.outputs['Red'], k.inputs[0]); k.inputs[1].default_value = 0.5; k.inputs[2].default_value = 0.75
    m1 = N.new('ShaderNodeMix'); m1.data_type = 'RGBA'; m1.blend_type = 'MULTIPLY'; m1.inputs[0].default_value = 1.0
    L.new(col.outputs['Color'], m1.inputs[6]); L.new(k.outputs[0], m1.inputs[7])
    dirt = N.new('ShaderNodeMix'); dirt.data_type = 'RGBA'; L.new(sep.outputs['Green'], dirt.inputs[0])
    L.new(m1.outputs[2], dirt.inputs[6]); dirt.inputs[7].default_value = (0.06, 0.055, 0.05, 1)
    L.new(dirt.outputs[2], bsdf.inputs['Base Color'])
    L.new(tex('roughness').outputs['Color'], bsdf.inputs['Roughness'])
    L.new(tex('metalness').outputs['Color'], bsdf.inputs['Metallic'])
    nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'plating'; L.new(tex('normal').outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m

def wall():
    """The wall's face, cut round the docking face's 62 by 26, in three bands; UVs in metres."""
    bm = bmesh.new(); u1 = bm.loops.layers.uv.new('plating'); u2 = bm.loops.layers.uv.new('tone')
    mats = [plating_material(s) for s, _, _ in BANDS]
    hx0, hx1, hz0, hz1 = MOUTH_X - 31, MOUTH_X + 31, MOUTH_Z - 13, MOUTH_Z + 13
    xs = sorted({-WALL_W / 2, WALL_W / 2, hx0, hx1}); zs = sorted({0.0, WALL_H, hz0, hz1, 4.0, 26.0})
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            x0, x1, z0, z1 = xs[i], xs[i + 1], zs[j], zs[j + 1]
            if hx0 <= x0 and x1 <= hx1 and hz0 <= z0 and z1 <= hz1: continue   # (the face's own place)
            vs = [bm.verts.new(p) for p in ((x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1))]
            f = bm.faces.new(vs)
            f.material_index = [k for k, (_, a, b) in enumerate(BANDS) if a <= (z0 + z1) / 2 < b][0]
            for lp in f.loops:
                lp[u1].uv = (lp.vert.co.x / 10, lp.vert.co.z / 10); lp[u2].uv = (lp.vert.co.x / 256 + 0.5, lp.vert.co.z / 256)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    me = bpy.data.meshes.new('wall'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('wall', me); sc.collection.objects.link(ob)
    for m in mats: me.materials.append(m)
    return ob

def trim_material(strip):
    rows = {r['strip']: r for r in json.load(open(os.path.join(TRIM, 'trim-sheet.json')))['strips']}
    m = bpy.data.materials.new(f'trim-{strip}'); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; bsdf = N['Principled BSDF']
    for k, sock, data in (('color', 'Base Color', False), ('roughness', 'Roughness', True), ('metalness', 'Metallic', True), ('normal', None, True)):
        n = N.new('ShaderNodeTexImage'); n.image = img(os.path.join(TRIM, f'trim-sheet-{k}.png'), data)
        if sock: L.new(n.outputs['Color'], bsdf.inputs[sock])
        else:
            nm = N.new('ShaderNodeNormalMap'); L.new(n.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m, rows[strip]['v']

def ledge(z, depth, strip, x0=-WALL_W / 2, x1=WALL_W / 2):
    """A ledge along the wall: a box whose front wears a trim strip, U along the run (4 m a repeat)."""
    m, (v0, v1) = trim_material(strip)
    h = (v1 - v0) * 4.0
    bm = K.box_span(x0, x1, -depth, 0, z - h / 2, z + h / 2)
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            t = (c.z - (z - h / 2)) / h
            lp[uv].uv = (c.x / 4.0, v0 + (v1 - v0) * t) if abs(f.normal.y) > 0.5 else (c.x / 4.0, v0)
    ob = K.mesh_obj(f'ledge-{strip}', bm, sc.collection, m)
    return ob

def place(name, at, rot=(0, 0, 0)):
    path = os.path.join(PIECES, name)
    bpy.ops.import_scene.gltf(filepath=path)
    obs = list(bpy.context.selected_objects)
    for o in obs:
        if o.parent is None:
            o.location = Vector(at); o.rotation_euler = Euler([math.radians(a) for a in rot])
    return obs

def hangar():
    """The dark room behind the mouth: 50 by 16 and 40 m deep, lit low along its floor."""
    m = bpy.data.materials.new('hangar'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.05, 0.05, 0.055, 1); b.inputs['Roughness'].default_value = 0.7
    bm = K.box_span(MOUTH_X - 25, MOUTH_X + 25, 0.0, 40.0, MOUTH_Z - 8, MOUTH_Z + 8)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.5], context='FACES')   # (open at the mouth)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    K.mesh_obj('hangar', bm, sc.collection, m)
    for k in range(5):
        bpy.ops.object.light_add(type='AREA', location=(MOUTH_X - 20 + 10 * k, 8 + 6 * (k % 2), MOUTH_Z + 7.5))
        l = bpy.context.object; l.data.size = 3; l.data.energy = 2500; l.data.color = (1.0, 0.85, 0.65)
        l.rotation_euler = (math.pi, 0, 0)

wall_ob = wall()
R = MOUTH_X + 31 + 1.0   # (the wall right of the docking face)
ledge(4.0, 0.4, 'frame', R, WALL_W / 2); ledge(26.0, 0.4, 'frame', R, WALL_W / 2); ledge(28.6, 0.5, 'pipes', R + 1, WALL_W / 2)
hangar()
place('dock-freighter.hq.glb', (MOUTH_X, 0, MOUTH_Z))
kinds = 'abcdacbd'
for r, z in enumerate([5.75 + 3.5 * i for i in range(6)]):
    for c, x in enumerate((R + 8.0, R + 23.0)):
        place(f'window-band-{kinds[(r * 2 + c) % 8]}.hq.glb', (x, 0, z))
for x in (MOUTH_X - 12, MOUTH_X + 12):   # (floods over the face, on the wall, looking down it)
    place('lamp-flood.hq.glb', (x, 0, MOUTH_Z + 14.4), (90, 0, 0))
place('lamp-bar.hq.glb', (MOUTH_X, 0, MOUTH_Z + 14.6))            # (an approach bar over the mouth)
place('lamp-bar.hq.glb', (R - 0.6, 0, MOUTH_Z), (0, 90, 0))       # (and one standing beside it)
for x, z in ((-49.4, 0.6), (49.4, 0.6), (-49.4, 29.4), (49.4, 29.4)):
    place('lamp-nav.hq.glb', (x, 0, z), (90, 0, 0))
K.log('the wall is dressed')

# ── the light: a hard sun, a black sky ──
bpy.ops.object.light_add(type='SUN')
sun = bpy.context.object; sun.data.energy = 6.0; sun.data.angle = math.radians(0.53)
sun.rotation_euler = (math.radians(58), 0, math.radians(-38))
sc.world = bpy.data.worlds.new('space'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
K.gpu()
sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.resolution_x = WIDTH; sc.render.resolution_y = int(WIDTH * 9 / 16)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'

# ── the cameras: 5 m (a window band and the mouth's corner), 50 m, 500 m (the whole wall) ──
SHOTS = {
    5: ((R + 2.0, -5.0, 3.2), (R + 0.5, 0, 5.4), 35),
    50: ((12.0, -50.0, 14.0), (8.0, 0, 15.0), 35),
    500: ((90.0, -490.0, 60.0), (0.0, 0, 15.0), 50),
}
for d in DISTS:
    eye, at, lens = SHOTS[d]
    cam = bpy.data.objects.new(f'cam{d}', bpy.data.cameras.new(f'cam{d}')); sc.collection.objects.link(cam)
    cam.data.lens = lens; cam.data.clip_end = 5000; cam.location = eye
    cam.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = os.path.join(OUT, f'wall-{d}m.png')
    bpy.ops.render.render(write_still=True)
    K.log(f'rendered {d} m')

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'test-wall.glb'), use_selection=True, export_format='GLB', export_yup=True,
                          export_apply=True, export_image_format='WEBP', export_image_quality=92, export_lights=False, export_cameras=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'test-wall.blend'))
K.log('done')
