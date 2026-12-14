"""Bakes Darth Vader's contact shading from his mesh, in Blender (Cycles).

    python scripts/vader/occlusion.py <dir with the dumped geometry> <out dir> [size] [samples]

The model's own occlusion maps are 1024 and 2048 and block-compressed. This lays
every part of the figure out as it stands, so the cape shades the armour and the
dome shades the mask, and bakes each part's occlusion into its own UVs.
Needs Blender's Python module (pip install bpy numpy).
"""
import json
import os
import sys

import bpy
import numpy as np

SRC, OUT = sys.argv[-4], sys.argv[-3]
SIZE, SAMPLES = int(sys.argv[-2]), int(sys.argv[-1])
BAKED = ('mat_helmet', 'mat_body', 'mat_glove', 'mat_innercape')
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.world = bpy.data.worlds.new('w')
scene.world.light_settings.distance = 0.09      # contact shading: what lies within a hand's width
scene.render.bake.margin = 16

objs = {}
for row in json.load(open(os.path.join(SRC, 'meta.json'))):
    name = row['mat']
    if name in objs:
        continue
    P = np.fromfile(os.path.join(SRC, name + '.P.bin'), np.float32).reshape(-1, 3)
    U = np.fromfile(os.path.join(SRC, name + '.U.bin'), np.float32).reshape(-1, 2)
    I = np.fromfile(os.path.join(SRC, name + '.I.bin'), np.uint32).reshape(-1, 3)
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
