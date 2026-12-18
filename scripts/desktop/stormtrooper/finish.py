"""Finish the isolated Blender USD exports with their source maps and geo repair.

Run: python finish.py <output-dir>
Requires pxr from the desktop USD tools.
"""

import json
import sys
from pathlib import Path

from pxr import Gf, Kind, Sdf, Usd, UsdGeom, UsdShade, UsdSkel, Vt

T = Sdf.ValueTypeNames


def shader(stage, material, name, shader_id):
    node = UsdShade.Shader.Define(stage, material.GetPath().AppendChild(name))
    node.CreateIdAttr(shader_id)
    return node


def link(node, name, kind, output):
    if not node.CreateInput(name, kind).ConnectToSource(output):
        raise ValueError(f"Cannot connect {node.GetPath()}.{name}")


def value(node, name, kind, data):
    node.CreateInput(name, kind).Set(data)


def preview_network(stage, material, images, metal):
    uv = shader(stage, material, "UV", "UsdPrimvarReader_float2")
    value(uv, "varname", T.Token, "st")
    coordinates = uv.CreateOutput("result", T.Float2)
    surface = UsdShade.Shader.Get(stage, material.GetPath().AppendChild("previewShader"))

    def texture(role, color_space, scale=None, bias=None):
        node = shader(stage, material, "preview_" + role, "UsdUVTexture")
        value(node, "file", T.Asset, Sdf.AssetPath("./source/" + images[role]))
        value(node, "sourceColorSpace", T.Token, color_space)
        value(node, "wrapS", T.Token, "repeat")
        value(node, "wrapT", T.Token, "repeat")
        link(node, "st", T.Float2, coordinates)
        if scale is not None:
            value(node, "scale", T.Float4, Gf.Vec4f(*scale))
        if bias is not None:
            value(node, "bias", T.Float4, Gf.Vec4f(*bias))
        return node

    color = texture("color", "sRGB")
    normal = texture("normal", "raw", (2, 2, 2, 1), (-1, -1, -1, 0))
    orm = texture("orm", "raw", (1, 1, metal, 1))
    link(surface, "diffuseColor", T.Color3f, color.CreateOutput("rgb", T.Float3))
    link(surface, "normal", T.Normal3f, normal.CreateOutput("rgb", T.Float3))
    for name, channel in (("occlusion", "r"), ("roughness", "g"), ("metallic", "b")):
        link(surface, name, T.Float, orm.CreateOutput(channel, T.Float))
    material.CreateSurfaceOutput().ConnectToSource(surface.CreateOutput("surface", T.Token))


def materialx_network(stage, material, images, metal):
    uv = shader(stage, material, "st", "ND_geompropvalue_vector2")
    value(uv, "geomprop", T.String, "st")
    coordinates = uv.CreateOutput("out", T.Float2)

    def texture(role, shader_id, color_space, kind):
        node = shader(stage, material, role, shader_id)
        file = node.CreateInput("file", T.Asset)
        file.Set(Sdf.AssetPath("./source/" + images[role]))
        file.GetAttr().SetColorSpace(color_space)
        value(node, "uaddressmode", T.String, "periodic")
        value(node, "vaddressmode", T.String, "periodic")
        link(node, "texcoord", T.Float2, coordinates)
        return node.CreateOutput("out", kind)

    color = texture("color", "ND_image_color3", "srgb_texture", T.Color3f)
    normal_map = texture("normal", "ND_image_vector3", "raw", T.Float3)
    orm = texture("orm", "ND_image_color3", "raw", T.Color3f)
    unpack = shader(stage, material, "unpackORM", "ND_separate3_color3")
    link(unpack, "in", T.Color3f, orm)
    unpack.CreateOutput("outr", T.Float)
    roughness = unpack.CreateOutput("outg", T.Float)
    metalness = shader(stage, material, "metallicFactor", "ND_multiply_float")
    link(metalness, "in1", T.Float, unpack.CreateOutput("outb", T.Float))
    value(metalness, "in2", T.Float, metal)
    normal = shader(stage, material, "normalmap", "ND_normalmap_float")
    link(normal, "in", T.Float3, normal_map)
    value(normal, "scale", T.Float, 1.0)
    surface = shader(stage, material, "surface", "ND_standard_surface_surfaceshader")
    value(surface, "base", T.Float, 1.0)
    value(surface, "specular", T.Float, 1.0)
    value(surface, "specular_IOR", T.Float, 1.5)
    link(surface, "base_color", T.Color3f, color)
    link(surface, "specular_roughness", T.Float, roughness)
    link(surface, "metalness", T.Float, metalness.CreateOutput("out", T.Float))
    link(surface, "normal", T.Float3, normal.CreateOutput("out", T.Float3))
    material.CreateSurfaceOutput("mtlx").ConnectToSource(surface.CreateOutput("out", T.Token))


def restore_reverse_face(stage, mesh):
    # Blender removes both same-winding duplicates and the one reversed body triangle.
    # Keep both sides of that source triangle, via the original face-corner data.
    reverse = (6046, 6050, 6049)
    faces = list(mesh.GetFaceVertexIndicesAttr().Get())
    count = len(faces) // 3
    matching = [i for i in range(count) if sorted(faces[3*i:3*i+3]) == sorted(reverse)]
    if count != 34702 or len(matching) != 1:
        raise ValueError("Expected the raw Blender mesh and one existing triangle opposite the source face.")
    index, = matching
    old = faces[3*index:3*index+3]
    corners = [3*index + old.index(v) for v in reverse]
    normals = list(mesh.GetNormalsAttr().Get())
    st = UsdGeom.PrimvarsAPI(mesh).GetPrimvar("st")
    uv_indices = list(st.GetIndices())
    subset = UsdGeom.Subset.Get(stage, mesh.GetPath().AppendChild("m_body"))
    body = list(subset.GetIndicesAttr().Get())
    if index not in body:
        raise ValueError("Expected the reverse face in the body material.")
    mesh.GetFaceVertexCountsAttr().Set(Vt.IntArray([*mesh.GetFaceVertexCountsAttr().Get(), 3]))
    mesh.GetFaceVertexIndicesAttr().Set(Vt.IntArray([*faces, *reverse]))
    mesh.GetNormalsAttr().Set(Vt.Vec3fArray([*normals, *(normals[i] for i in corners)]))
    st.SetIndices(Vt.IntArray([*uv_indices, *(uv_indices[i] for i in corners)]))
    subset.GetIndicesAttr().Set(Vt.IntArray([*body, count]))
    UsdGeom.Subset.SetFamilyType(mesh, "materialBind", UsdGeom.Tokens.partition)


def flatten_standing(stage, root, mesh):
    matrix = UsdGeom.XformCache().GetLocalToWorldTransform(mesh.GetPrim())
    points = Vt.Vec3fArray([Gf.Vec3f(*matrix.Transform(Gf.Vec3d(p))) for p in mesh.GetPointsAttr().Get()])
    normals = Vt.Vec3fArray([Gf.Vec3f(*matrix.TransformDir(Gf.Vec3d(n))) for n in mesh.GetNormalsAttr().Get()])
    mesh.GetPointsAttr().Set(points)
    mesh.GetNormalsAttr().Set(normals)
    mesh.GetExtentAttr().Set(UsdGeom.PointBased.ComputeExtent(points))
    for prop in mesh.GetPrim().GetAuthoredProperties():
        name = prop.GetName()
        if name.startswith("primvars:") and name not in ("primvars:st", "primvars:st:indices"):
            mesh.GetPrim().RemoveProperty(name)
    for child in ("imperial_stormtrooper_male_01_mesh", "grip"):
        stage.RemovePrim(root.GetPath().AppendChild(child))


def place_rig(stage, root, mesh):
    rig_path = root.GetPath().AppendChild("StormtrooperRig")
    rig = UsdSkel.Root.Get(stage, rig_path)
    matrix = UsdGeom.XformCache().GetLocalToWorldTransform(rig.GetPrim())
    rig.ClearXformOpOrder()
    for prop in rig.GetPrim().GetAuthoredProperties():
        if prop.GetName().startswith("xformOp:"):
            rig.GetPrim().RemoveProperty(prop.GetName())
    rig.AddTransformOp().Set(matrix)
    skeleton = next(UsdSkel.Skeleton(p) for p in stage.Traverse() if p.IsA(UsdSkel.Skeleton))
    cache = UsdSkel.Cache()
    if not cache.Populate(rig, Usd.PrimDefaultPredicate):
        raise ValueError("Could not populate the source skeleton.")
    skin = cache.GetSkinningQuery(mesh.GetPrim())
    transforms = cache.GetSkelQuery(skeleton).ComputeSkinningTransforms(Usd.TimeCode.Default())
    points = mesh.GetPointsAttr().Get()
    if not skin.ComputeSkinnedPoints(transforms, points, Usd.TimeCode.Default()):
        raise ValueError("Could not compute the rest-pose mesh.")
    rig.CreateExtentAttr().Set(UsdGeom.PointBased.ComputeExtent(points))
    root.SetCustomDataByKey("extentPolicy", "Default rest-pose. Re-author bounds for animation clips.")


def main(output):
    gltf = json.loads((output / "source" / "rigged.gltf").read_bytes())
    for variant in ("standing", "rigged"):
        stage = Usd.Stage.Open(str(output / f"trooper-{variant}.usdc"))
        root = stage.GetDefaultPrim()
        Usd.ModelAPI(root).SetKind(Kind.Tokens.component)
        mesh = next(UsdGeom.Mesh(p) for p in stage.Traverse() if p.IsA(UsdGeom.Mesh))
        restore_reverse_face(stage, mesh)
        for spec in gltf["materials"]:
            material = UsdShade.Material.Get(stage, root.GetPath().AppendPath("_materials/" + spec["name"]))
            pbr = spec["pbrMetallicRoughness"]
            texture_indices = {"color": pbr["baseColorTexture"]["index"],
                               "normal": spec["normalTexture"]["index"],
                               "orm": pbr["metallicRoughnessTexture"]["index"]}
            if spec["occlusionTexture"]["index"] != texture_indices["orm"]:
                raise ValueError("Expected glTF occlusion in the ORM map.")
            images = {role: gltf["images"][gltf["textures"][i]["source"]]["uri"]
                      for role, i in texture_indices.items()}
            metal = pbr.get("metallicFactor", 1.0)
            material.GetPrim().SetCustomDataByKey("sourceMetallicFactor", metal)
            preview_network(stage, material, images, metal)
            materialx_network(stage, material, images, metal)
        if variant == "standing":
            flatten_standing(stage, root, mesh)
        else:
            place_rig(stage, root, mesh)
        xform = UsdGeom.Xformable(root)
        xform.ClearXformOpOrder()
        root.RemoveProperty("xformOp:rotateXYZ")
        xform.GetXformOpOrderAttr().Clear()
        root.SetCustomDataByKey("sourceAsset", "models/galaxy/bf2017/crew/stormtrooper.glb")
        root.SetCustomDataByKey("frontAxis", "+Z")
        stage.GetRootLayer().Save()


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
