"""A plain neutral human figure, 1.75 m, for scale in judged frames (the coordinator's rule, 17 December:
no game or film figures; people in the scene are original designs).

    blender -b -P figure.py -- [--master C:/Users/tilak/tatooine-master] [--version v001]

Writes life/scale/figure_neutral/<version>/figure_neutral.usd: a mannequin of rounded parts in
proportions of an adult (head one eighth of the height), standing, arms a little out, in undyed
linen and leather colours (not grey, so the look check passes), Y up, metres, feet at the origin,
facing +Z; then swaps life/scale/figure_neutral.usd and figure_neutral.json to it. It says
"size", nothing more: a real person comes from the people lane.
"""
import json
import math
import os
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MASTER = argv[argv.index('--master') + 1] if '--master' in argv else r'C:\Users\tilak\tatooine-master'
VERSION = argv[argv.index('--version') + 1] if '--version' in argv else 'v001'
H = 1.75
U = H / 8.0                     # one head

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


LINEN = material('linen', (0.42, 0.35, 0.25), 0.9)      # linear: undyed, sun-bleached cloth
LEATHER = material('leather', (0.16, 0.10, 0.06), 0.7)
SKIN = material('skin', (0.45, 0.30, 0.22), 0.55)


def part(kind, loc, scale, rot=(0, 0, 0), mat=LINEN):
    if kind == 'ball':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


# Blender Z up, the figure faces -Y (becomes +Z in USD); x is its left, -x its right
parts = [
    part('ball', (0, 0, H - U * 0.5), (U * 0.42, U * 0.46, U * 0.55), mat=SKIN),                 # head
    part('cyl', (0, 0, H - U * 1.1), (U * 0.18, U * 0.18, U * 0.2), mat=SKIN),                   # neck
    part('ball', (0, 0, H - U * 2.3), (U * 1.0, U * 0.55, U * 1.15)),                            # chest
    part('ball', (0, 0, H - U * 3.6), (U * 0.85, U * 0.5, U * 0.9)),                             # hips
    part('cyl', (0, 0, H - U * 4.3), (U * 0.92, U * 0.55, U * 0.6)),                             # tunic hem
]
for side in (1, -1):
    sx = side * U * 0.42
    parts += [
        part('cyl', (sx, 0, U * 2.9), (U * 0.3, U * 0.32, U * 1.15)),                            # thigh
        part('cyl', (sx, 0, U * 1.05), (U * 0.24, U * 0.26, U * 1.0)),                           # shin
        part('ball', (sx, -U * 0.25, U * 0.12), (U * 0.24, U * 0.55, U * 0.14), mat=LEATHER),    # foot
    ]
    ax = side * U * 1.15
    a = side * math.radians(8)
    parts += [
        part('cyl', (ax, 0, H - U * 2.55), (U * 0.22, U * 0.22, U * 0.75), rot=(0, a, 0)),       # upper arm
        part('cyl', (ax + side * U * 0.2, 0, H - U * 3.95), (U * 0.18, U * 0.18, U * 0.7), rot=(0, a, 0), mat=SKIN),
        part('ball', (ax + side * U * 0.3, 0, H - U * 4.75), (U * 0.15, U * 0.1, U * 0.25), mat=SKIN),  # hand
    ]
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
fig = bpy.context.active_object
fig.name = 'figure'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
zs = [(fig.matrix_world @ v.co).z for v in fig.data.vertices]
fig.location.z -= min(zs)                  # soles at the origin
bpy.ops.object.transform_apply(location=True)
zs = [(fig.matrix_world @ v.co).z for v in fig.data.vertices]

out_dir = os.path.join(MASTER, 'life', 'scale', 'figure_neutral', VERSION)
os.makedirs(out_dir, exist_ok=True)
out = os.path.join(out_dir, 'figure_neutral.usd')
bpy.ops.wm.usd_export(filepath=out, export_materials=True, generate_preview_surface=True, export_animation=False,
                      root_prim_path='/World', convert_orientation=True, export_global_forward_selection='NEGATIVE_Z',
                      export_global_up_selection='Y', meters_per_unit=1.0)
json.dump(dict(what='a plain neutral human figure for scale, ours (no game or film figure)', heightM=round(max(zs) - min(zs), 3),
               axes='USD Y up, metres, soles at the origin, facing +Z', made='scripts/houdini/world/stage/figure.py'),
          open(os.path.join(out_dir, 'meta.json'), 'w'), indent=1)
ptr = os.path.join(MASTER, 'life', 'scale', 'figure_neutral.usd')
with open(ptr + '.new', 'w', newline='\n') as f:
    f.write(f'#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [@./figure_neutral/{VERSION}/figure_neutral.usd@]\n)\n')
os.replace(ptr + '.new', ptr)
with open(os.path.join(MASTER, 'life', 'scale', 'figure_neutral.json'), 'w') as f:
    json.dump(dict(version=VERSION, path=f'figure_neutral/{VERSION}/figure_neutral.usd'), f)
print('FIGURE', out, round(max(zs) - min(zs), 3))
