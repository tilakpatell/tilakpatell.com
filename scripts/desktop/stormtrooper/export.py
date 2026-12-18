"""Export the decoded trooper to rigged and posed USD with Blender 5.2.

Run: blender --background --factory-startup --python-exit-code 1
     --python export.py -- <output-dir>
"""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


def mesh_coordinates(mesh):
    evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [evaluated.matrix_world @ v.co for v in evaluated.data.vertices]


def bounds(points):
    return [list(map(limit, zip(*points))) for limit in (min, max)]


def stand(mesh, armature):
    bpy.context.view_layer.objects.active = armature
    for side in ("Left", "Right"):
        bone = armature.pose.bones[side + "Arm"]
        shoulder = armature.matrix_world @ bone.head
        hand = armature.matrix_world @ armature.pose.bones[side + "Hand"].head
        source = (hand - shoulder).normalized()
        destination = Vector((math.copysign(0.26, source.x), -0.24, -0.935)).normalized()
        rotation = source.rotation_difference(destination).to_matrix().to_4x4()
        about_shoulder = Matrix.Translation(shoulder) @ rotation @ Matrix.Translation(-shoulder)
        bone.matrix = armature.matrix_world.inverted() @ about_shoulder @ armature.matrix_world @ bone.matrix
        bpy.context.view_layer.update()

    bpy.context.view_layer.objects.active = mesh
    modifier = next(m for m in mesh.modifiers if m.type == "ARMATURE")
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    world = mesh.matrix_world.copy()
    mesh.parent = None
    mesh.data.transform(world)
    mesh.matrix_world = Matrix.Identity(4)
    bpy.data.objects.remove(armature, do_unlink=True)

    points = mesh_coordinates(mesh)
    sole = min(v.z for v in points)
    feet = [v for v in points if v.z <= sole + 0.08]
    center = Vector([(min(v[i] for v in feet) + max(v[i] for v in feet)) / 2
                     for i in (0, 1)] + [sole])
    mesh.data.transform(Matrix.Translation(-center))
    mesh.data.update()
    return center


def main(output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(output / "source" / "rigged.gltf"))
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    armature = next(o for o in scene.objects if o.type == "ARMATURE")
    mesh = next(o for o in scene.objects if o.type == "MESH"
                and any(m.type == "ARMATURE" for m in o.modifiers))
    armature.name = "StormtrooperRig"
    mesh.name = "Armor"
    for obj in list(scene.objects):
        if obj.type == "MESH" and obj != mesh:
            bpy.data.objects.remove(obj, do_unlink=True)

    source_bounds = bounds(mesh_coordinates(mesh))
    options = dict(
        export_animation=False, export_materials=True, export_meshes=True, export_lights=False,
        export_cameras=False, export_uvmaps=True, export_normals=True, generate_preview_surface=False,
        generate_materialx_network=False, export_textures_mode="KEEP", relative_paths=True,
        root_prim_path="/Stormtrooper", convert_orientation=True, export_global_forward_selection="Z",
        export_global_up_selection="Y", export_subdivision="TESSELLATE", convert_scene_units="METERS",
    )
    bpy.ops.wm.usd_export(filepath=str(output / "trooper-rigged.usdc"),
                          export_armatures=True, only_deform_bones=False, **options)
    center = stand(mesh, armature)
    bpy.ops.wm.usd_export(filepath=str(output / "trooper-standing.usdc"),
                          export_armatures=False, **options)
    report = dict(
        blender=bpy.app.version_string, source_blender_bounds=source_bounds,
        standing_blender_bounds=bounds(mesh_coordinates(mesh)), floor_center=list(center),
        verts=len(mesh.data.vertices),
        faces_by_material={m.name: sum(p.material_index == i for p in mesh.data.polygons)
                           for i, m in enumerate(mesh.data.materials)},
    )
    (output / "blender.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


main(Path(sys.argv[sys.argv.index("--") + 1]).resolve())
