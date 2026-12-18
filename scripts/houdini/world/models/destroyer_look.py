"""Build a private Destroyer material layer over a corrected placement USD."""

import argparse
from collections import defaultdict
import json
import os
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade


TYPES = Sdf.ValueTypeNames
NORMAL_UV = ("st", "st1")
LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
PAINT_MEDIAN = 0.48


def kit_normal_bindings(master):
    tools = master / "models/_bucket/tools"
    sys.path.insert(0, str(tools))
    from gltfio import Glb

    work = master / "models/_bucket/work/isd"
    directory = work / "dec/glb/models/galaxy/bf2017/levels/bespin/m2bes/meshes"
    placements = json.loads((work / "placements.json").read_text(encoding="utf-8"))
    draws = [o["mesh"] for o in placements if o["mesh"] != "stardestroyer_01_mesh"]
    kits = {}
    bindings = {}
    for draw, name in enumerate(draws):
        if name not in kits:
            kit = Glb(str(directory / f"{name}.lod0.glb"))
            slots = {}
            for part, primitive in enumerate(kit.prims(bake=True)):
                index = primitive["mat"]
                normal = kit.material(index)["normal"] if index is not None else None
                if normal:
                    raw = kit.j["materials"][index]["normalTexture"]
                    slots[part] = (kit.image_name(normal["image"]), normal["uv"], raw.get("scale", 1.0))
            kits[name] = slots
        for part, slot in kits[name].items():
            bindings[draw, part] = slot
    return bindings


def paint_atlas(source, output):
    with Image.open(source) as image:
        rgba = np.asarray(image.convert("RGBA"))
    rgb = rgba[..., :3].astype(np.float32) / 255
    linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    luminance = linear @ LUMA
    median = float(np.median(luminance))
    if median <= 0:
        raise ValueError("Hull atlas has no usable paint luminance")
    # Retain luminance contrast from the source. Do not use its unclassified alpha
    # as dirt or opacity, or use sky chromaticity to tint the paint.
    candidate = np.clip(linear * (PAINT_MEDIAN / median), 0, 1)
    grey = (candidate @ LUMA)[..., None]
    candidate = grey + 0.15 * (candidate - grey)
    srgb = np.where(candidate <= 0.0031308, 12.92 * candidate,
                    1.055 * candidate ** (1 / 2.4) - 0.055)
    out = rgba.copy()
    out[..., :3] = np.rint(srgb * 255).astype(np.uint8)
    Image.fromarray(out).save(output)
    return {"old_linear_median": median, "candidate_linear_median": float(np.median(grey)),
            "old_rgb_median": np.median(rgba[..., :3], axis=(0, 1)).tolist(),
            "candidate_rgb_median": np.median(out[..., :3], axis=(0, 1)).tolist(),
            "alpha_preserved": bool(np.array_equal(rgba[..., 3], out[..., 3]))}


def restore_normal(stage, material, normal_binding):
    path = material.GetPath()
    normal = UsdShade.Shader(material.GetChild("normal"))
    asset = normal.GetInput("file").Get()
    name, uv, scale = normal_binding
    if Path(asset.path).stem != name:
        raise ValueError(f"{path}: expected normal map {name}, found {asset}")
    original_uv = material.GetChild("normal_uv").GetAttribute("inputs:geomprop").Get()
    UsdShade.Shader(material.GetChild("normal_uv")).GetInput("geomprop").Set(NORMAL_UV[uv])
    mapper = UsdShade.Shader(material.GetChild("normalmap"))
    mapper.SetShaderId("ND_normalmap_float")
    mapper.CreateInput("scale", TYPES.Float).Set(float(scale))
    reader = UsdShade.Shader.Define(stage, path.AppendChild("preview_normal_uv"))
    reader.SetShaderId("UsdPrimvarReader_float2")
    reader.CreateInput("varname", TYPES.Token).Set(NORMAL_UV[uv])
    preview = UsdShade.Shader(material.GetChild("pv_normal"))
    preview.GetInput("st").ConnectToSource(reader.CreateOutput("result", TYPES.Float2))
    preview.GetInput("bias").Set(Gf.Vec4f(-scale, -scale, -1, 0))
    preview.GetInput("scale").Set(Gf.Vec4f(2 * scale, 2 * scale, 2, 1))
    return {"file": asset.path, "previous_uv": original_uv, "source_uv": NORMAL_UV[uv],
            "scale": scale}


def restore_normals(stage, meshes, normal_sources):
    groups = defaultdict(lambda: defaultdict(list))
    for mesh in meshes:
        binding = UsdShade.MaterialBindingAPI(mesh).ComputeBoundMaterial()[0].GetPrim()
        if binding and binding.GetChild("normal"):
            draw, part = (int(n) for n in str(mesh.GetName()).rsplit("_", 2)[1:])
            normal = normal_sources[draw, part]
            uv = NORMAL_UV[normal[1]]
            if not UsdGeom.PrimvarsAPI(mesh).FindPrimvarWithInheritance(uv):
                raise ValueError(f"{mesh.GetPath()}: absent normal UV {uv}")
            groups[binding.GetPath()][normal].append(mesh)
    report = {}
    for path, variants in groups.items():
        for index, (normal, meshes) in enumerate(sorted(variants.items())):
            material = stage.GetPrimAtPath(path)
            if len(variants) > 1:
                variant_path = path.ReplaceName(f"{path.name}_NormalUV_{index}")
                variant = UsdShade.Material.Define(stage, variant_path)
                material = variant.GetPrim()
                material.GetReferences().AddInternalReference(path)
                for mesh in meshes:
                    UsdShade.MaterialBindingAPI.Apply(mesh).Bind(variant)
            result = restore_normal(stage, material, normal)
            result["meshes"] = [str(mesh.GetName()) for mesh in meshes]
            report[str(material.GetName())] = result
    return report


def bind_windows(stage, root, windows):
    path = root.AppendPath("Looks/WindowsGlazing")
    material = UsdShade.Material.Define(stage, path)
    # Hull light apertures are a single unclassified, thin source mesh. This
    # dielectric proxy leaves interior transmission and fixture emission open.
    tint = Gf.Vec3f(0.034, 0.039, 0.044)
    standard = UsdShade.Shader.Define(stage, path.AppendChild("standard"))
    standard.SetShaderId("ND_standard_surface_surfaceshader")
    standard.CreateInput("base_color", TYPES.Color3f).Set(tint)
    standard.CreateInput("specular_roughness", TYPES.Float).Set(0.25)
    standard.CreateInput("specular_IOR", TYPES.Float).Set(1.5)
    material.CreateSurfaceOutput("mtlx").ConnectToSource(
        standard.CreateOutput("out", TYPES.Token))
    preview = UsdShade.Shader.Define(stage, path.AppendChild("preview"))
    preview.SetShaderId("UsdPreviewSurface")
    preview.CreateInput("diffuseColor", TYPES.Color3f).Set(tint)
    preview.CreateInput("roughness", TYPES.Float).Set(0.25)
    material.CreateSurfaceOutput().ConnectToSource(preview.CreateOutput("surface", TYPES.Token))
    UsdShade.MaterialBindingAPI.Apply(windows).Bind(material)
    return material.GetPath()


def build(master, placement, output):
    normal_sources = kit_normal_bindings(master)
    source = Usd.Stage.Open(str(placement))
    if not source or not source.GetDefaultPrim() or not normal_sources:
        raise ValueError("Missing placement model or source kit normals")
    output.mkdir(parents=False, exist_ok=False)
    layer_path = output / "imperial_stardestroyer.usda"
    stage = Usd.Stage.CreateNew(str(layer_path))
    source_root = source.GetDefaultPrim().GetPath()
    relative = Path(os.path.relpath(placement, output)).as_posix()
    stage.GetRootLayer().subLayerPaths = [relative]
    stage.SetDefaultPrim(stage.GetPrimAtPath(source_root))
    looks = stage.GetPrimAtPath(source_root.AppendChild("Looks"))
    meshes = [prim for prim in stage.Traverse() if prim.IsA(UsdGeom.Mesh)]
    normals = restore_normals(stage, meshes, normal_sources)

    hull, = (mesh for mesh in meshes if str(mesh.GetName()).startswith("hull_01_"))
    windows, = (mesh for mesh in meshes if str(mesh.GetName()).startswith("windows_01_"))
    hull_material = UsdShade.MaterialBindingAPI(hull).ComputeBoundMaterial()[0].GetPrim()
    hull_albedo = UsdShade.Shader(hull_material.GetChild("albedo")).GetInput("file")
    atlas = Path(hull_albedo.Get().resolvedPath)
    if not atlas.is_file():
        raise ValueError("Cannot resolve original hull paint atlas")
    paint_path = output / "hull-paint-srgb.png"
    paint = paint_atlas(atlas, paint_path)
    for mat in looks.GetChildren():
        shader = UsdShade.Shader(mat.GetChild("albedo"))
        if shader and shader.GetInput("file").Get().resolvedPath == str(atlas):
            shader.GetInput("file").Set(Sdf.AssetPath(f"./{paint_path.name}"))
            UsdShade.Shader(mat.GetChild("pv_albedo")).GetInput("file").Set(
                Sdf.AssetPath(f"./{paint_path.name}"))
    window_material = bind_windows(stage, source_root, windows)
    stage.GetRootLayer().Save()

    check = Usd.Stage.Open(str(layer_path))
    rebound = UsdShade.MaterialBindingAPI(check.GetPrimAtPath(windows.GetPath())).ComputeBoundMaterial()[0]
    if rebound.GetPath() != window_material:
        raise ValueError("Window material binding did not survive readback")
    n_changes = sum(rec["previous_uv"] != rec["source_uv"] for rec in normals.values())
    report = {"placement": str(placement), "meshes": len(meshes), "normal_bindings": normals,
              "normal_uv_changes": n_changes, "paint": paint,
              "windows_binding": str(window_material),
              "visual_status": "Awaiting a matched Karma render and film judgment"}
    (output / "look-provenance.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"meshes": len(meshes), "normal_uv_changes": n_changes, "paint": paint}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--master", type=Path, required=True)
    parser.add_argument("--placement", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.master.resolve(strict=True), args.placement.resolve(strict=True), args.output.resolve())


if __name__ == "__main__":
    main()
