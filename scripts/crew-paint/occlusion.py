"""Bakes a figure's contact shading from its mesh, in Blender (Cycles).

    python scripts/crew-paint/occlusion.py <dir with the dumped geometry> <out dir> <size> <samples> <material> [<material> ...]

A crew model's own occlusion maps are 2048 at most and block-compressed. This lays
every part of the figure out as it stands, so a cape shades the armour under it and
a collar the neck, and bakes each named material's occlusion into its own UVs
(<material>.ao.png). A material drawn by several meshes is baked as one.
Needs Blender's Python module (pip install bpy numpy).
"""
import json
import os
import sys

import bpy
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE, SAMPLES = int(sys.argv[3]), int(sys.argv[4])
BAKED = sys.argv[5:]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.world = bpy.data.worlds.new('w')
scene.world.light_settings.distance = 0.09      # contact shading: what lies within a hand's width
scene.render.bake.margin = 16

# (dump.mjs names a material's second mesh <material>~1, its third ~2: one object a material)
parts = {}
for row in json.load(open(os.path.join(SRC, 'meta.json'))):
    parts.setdefault(row['mat'].split('~')[0], []).append(row['mat'])
objs = {}
for name, files in parts.items():
    Ps, Us, Is, at = [], [], [], 0
    for f in files:
        P = np.fromfile(os.path.join(SRC, f + '.P.bin'), np.float32).reshape(-1, 3)
        Ps.append(P)
        Us.append(np.fromfile(os.path.join(SRC, f + '.U.bin'), np.float32).reshape(-1, 2))
        Is.append(np.fromfile(os.path.join(SRC, f + '.I.bin'), np.uint32).reshape(-1, 3) + at)
        at += len(P)
    P, U, I = np.concatenate(Ps), np.concatenate(Us), np.concatenate(Is)
    me = bpy.data.meshes.new(name)
    # glTF's frame (Y up) to Blender's (Z up)
    me.from_pydata(np.column_stack([P[:, 0], -P[:, 2], P[:, 1]]).tolist(), [], I.tolist())
    uv = me.uv_layers.new(name='UVMap')
    loops = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', loops)
    uv.data.foreach_set('uv', np.column_stack([U[loops, 0], 1 - U[loops, 1]]).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    objs[name] = ob

for name in BAKED:
    if os.path.exists(os.path.join(OUT, name + '.ao.png')):
        continue
    ob = objs[name]
    img = bpy.data.images.new(name + '-ao', SIZE, SIZE, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    mat.node_tree.nodes.active = node
    ob.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO')
    img.filepath_raw = os.path.join(OUT, name + '.ao.png')
    img.file_format = 'PNG'
    img.save()
    print('baked', name, flush=True)
