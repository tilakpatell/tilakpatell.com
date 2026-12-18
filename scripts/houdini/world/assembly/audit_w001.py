"""Read a composed W001 view offline using OpenUSD, without Houdini."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdRender, UsdShade


CENTER = np.array((0.0, -5_232_500.0, 0.0))
RADIUS = 5_232_500.0
GLOBE_SHA = "8b21733532b8f15df384696bc5e4a863786ead4a4c7d6e27a7a3419ffc6bb22b"
GLOBE_PATH = "/World/W001Globe/terrain"
GLOBE_CAMERA = "/World/W001Cameras/globe"


def layer_path(layer):
    return layer.realPath or layer.identifier


def transform(points, matrix):
    matrix = np.asarray(matrix)
    return points @ matrix[:3, :3] + matrix[3, :3]


def mesh_report(prim, cache):
    mesh = UsdGeom.Mesh(prim)
    points = transform(np.asarray(mesh.GetPointsAttr().Get(cache.GetTime())),
                       cache.GetLocalToWorldTransform(prim))
    relief = np.linalg.norm(points - CENTER, axis=1) - RADIUS
    albedo = UsdGeom.PrimvarsAPI(prim).GetPrimvar("planetAlbedo")
    colors = np.asarray(albedo.ComputeFlattened(cache.GetTime())) if albedo else np.empty((0, 3))
    material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
    contexts = [context for context in ("mtlx", "") if material and
                material.ComputeSurfaceSource(context)[0]]
    geometry_layers = {
        name: [layer_path(spec.layer) for spec in prim.GetAttribute(name).GetPropertyStack()]
        for name in ("points", "faceVertexCounts", "faceVertexIndices")
    }
    result = {
        "points": len(points),
        "faces": len(mesh.GetFaceVertexCountsAttr().Get(cache.GetTime())),
        "bbox_m": [points.min(axis=0).tolist(), points.max(axis=0).tolist()],
        "relief_m": [float(relief.min()), float(relief.max())],
        "geometry_layers": geometry_layers,
        "finite_points": bool(np.isfinite(points).all()),
        "albedo_count": len(colors),
        "finite_albedo": bool(np.isfinite(colors).all()),
        "nonblack_albedo": bool(len(colors) and (colors.max(axis=1) > 0).all()),
        "material": str(material.GetPath()) if material else None,
        "surface_contexts": contexts,
        "visibility": UsdGeom.Imageable(prim).ComputeVisibility(cache.GetTime()),
        "purpose": UsdGeom.Imageable(prim).ComputePurpose(),
    }
    return result, points


def camera_report(prim, cache, globe_points=None):
    camera = UsdGeom.Camera(prim).GetCamera(cache.GetTime())
    xf = cache.GetLocalToWorldTransform(prim)
    pos = np.asarray(xf.ExtractTranslation())
    relative = pos - CENTER
    distance = np.linalg.norm(relative)
    result = {
        "position_m": pos.tolist(),
        "datum_altitude_m": float(distance - RADIUS),
        "look_direction": list(xf.TransformDir(Gf.Vec3d(0, 0, -1))),
        "clip_m": [camera.clippingRange.GetMin(), camera.clippingRange.GetMax()],
        "focal_mm": camera.focalLength,
        "gate_mm": [camera.horizontalAperture, camera.verticalAperture],
    }
    if globe_points is None:
        return result

    local = transform(globe_points, xf.GetInverse())
    depths = -local[:, 2]
    result["globe_depth_range_m"] = [float(depths.min()), float(depths.max())]
    if np.min(depths) > 0 and camera.projection == Gf.Camera.Perspective:
        gate = np.array(result["gate_mm"])
        offset = np.array([camera.horizontalApertureOffset, camera.verticalApertureOffset])
        ndc = 2.0 * (camera.focalLength * local[:, :2] / depths[:, None] - offset) / gate
        result["globe_ndc_bounds"] = [ndc.min(axis=0).tolist(), ndc.max(axis=0).tolist()]
        result["globe_margin_fraction"] = ((1 - np.max(np.abs(ndc), axis=0)) / 2).tolist()
    return result


def inventory(stage, time):
    branches = {}
    sources = set()
    unresolved = {}
    lights = {}
    camera_prims = {}
    settings = {}
    cache = UsdGeom.XformCache(time)
    for prim in stage.Traverse():
        path = str(prim.GetPath())
        parts = path.split("/")
        root = "/".join(parts[:3]) if len(parts) > 1 and parts[1] == "World" else "/" + parts[1]
        counts = branches.setdefault(root, Counter())
        counts[prim.GetTypeName() or "(untyped)"] += 1
        if prim.IsA(UsdGeom.Camera):
            camera_prims[path] = prim
        if prim.IsA(UsdLux.DistantLight) or prim.IsA(UsdLux.DomeLight):
            light = UsdLux.LightAPI(prim)
            xf = cache.GetLocalToWorldTransform(prim)
            towards_light = xf.TransformDir(Gf.Vec3d(0, 0, 1)).GetNormalized()
            lights[path] = {
                "type": prim.GetTypeName(),
                "intensity": light.GetIntensityAttr().Get(time),
                "exposure": light.GetExposureAttr().Get(time),
                "towards_light": list(towards_light),
            }
        if prim.IsA(UsdRender.Settings):
            schema = UsdRender.Settings(prim)
            settings[path] = {"camera": list(map(str, schema.GetCameraRel().GetTargets())),
                              "resolution": list(schema.GetResolutionAttr().Get(time)),
                              "products": list(map(str, schema.GetProductsRel().GetTargets()))}
        for attr in prim.GetAuthoredAttributes():
            type_name = attr.GetTypeName()
            if type_name not in (Sdf.ValueTypeNames.Asset, Sdf.ValueTypeNames.AssetArray):
                continue
            value = attr.Get(time)
            assets = [value] if isinstance(value, Sdf.AssetPath) else value or []
            for asset in assets:
                if not asset.path:
                    continue
                if asset.resolvedPath:
                    sources.add(asset.resolvedPath)
                else:
                    unresolved.setdefault(asset.path, []).append(str(attr.GetPath()))
    return branches, lights, settings, camera_prims, len(sources), unresolved


def world_bounds(prim, bbox_cache):
    bounds = bbox_cache.ComputeWorldBound(prim).ComputeAlignedRange()
    if bounds.IsEmpty():
        return None
    return np.array([list(bounds.GetMin()), list(bounds.GetMax())])


def height_hits(mesh, requests, cache):
    """Intersect chart-vertical probes with the authored, fan-triangulated faces."""
    time = cache.GetTime()
    matrix = cache.GetLocalToWorldTransform(mesh.GetPrim())
    source = mesh.GetPointsAttr().Get(time)
    if not source:
        return {}
    points = transform(np.asarray(source), matrix)
    faces = np.asarray(mesh.GetFaceVertexIndicesAttr().Get(time))
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get(time))
    if not len(counts):
        return {}
    holes = np.asarray(mesh.GetHoleIndicesAttr().Get(time) or [], dtype=int)
    active = np.ones(len(counts), dtype=bool)
    active[holes] = False
    starts = np.cumsum(counts) - counts
    hits = {name: [] for name in requests}
    for size in np.unique(counts[active]):
        offsets = starts[(counts == size) & active]
        polygon = points[faces[offsets[:, None] + np.arange(size)]]
        lower = polygon.min(axis=1)
        upper = polygon.max(axis=1)
        for name, (x, z) in requests.items():
            nearby = polygon[(lower[:, 0] <= x) & (upper[:, 0] >= x) &
                             (lower[:, 2] <= z) & (upper[:, 2] >= z)]
            origin = nearby[:, 0]
            for index in range(1, size - 1):
                a, b = nearby[:, index] - origin, nearby[:, index + 1] - origin
                dx, dz = x - origin[:, 0], z - origin[:, 2]
                determinant = a[:, 0] * b[:, 2] - a[:, 2] * b[:, 0]
                valid = np.abs(determinant) > 1e-12
                if not valid.any():
                    continue
                u = (dx[valid] * b[valid, 2] - dz[valid] * b[valid, 0]) / determinant[valid]
                v = (a[valid, 0] * dz[valid] - a[valid, 2] * dx[valid]) / determinant[valid]
                inside = (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9)
                height = origin[valid, 1] + u * a[valid, 1] + v * b[valid, 1]
                hits[name].extend(float(value) for value in height[inside])
    return {name: sorted(set(round(y, 6) for y in values)) for name, values in hits.items() if values}


def regional_report(stage, cache, cameras):
    bbox = UsdGeom.BBoxCache(cache.GetTime(), [UsdGeom.Tokens.default_, UsdGeom.Tokens.render])
    probe_cameras = {
        name: camera for name, camera in cameras.items()
        if name.rsplit("/", 1)[-1] in {
            "inhabited_street", "world_street", "street", "approach_100m", "approach_1km",
            "approach_10km", "orbit_400km", "homestead", "mos_espa", "palace"
        }
    }
    requests = {name: (camera["position_m"][0], camera["position_m"][2])
                for name, camera in probe_cameras.items()}
    requests.update({
        "backdrop_overlap_south": (-82373.88, 110999.5),
        "inner_near_overlap_south": (-22314.06294, 22876),
        "published_lambda_landing": (-1250, -2250),
        "r001_atst_stage_origin": (-2700, -2350),
    })
    ground = {name: [] for name in requests}
    for root_name in ("/World/Land/region", "/World/Land/mouth", "/World/MosEisley/Ground",
                      "/World/Planet/backdrop"):
        root = stage.GetPrimAtPath(root_name)
        if not root:
            continue
        for prim in Usd.PrimRange(root):
            if not prim.IsA(UsdGeom.Mesh):
                continue
            imageable = UsdGeom.Imageable(prim)
            if imageable.ComputeVisibility(cache.GetTime()) == "invisible":
                continue
            bounds = world_bounds(prim, bbox)
            points = requests if bounds is None else {
                name: (x, z) for name, (x, z) in requests.items()
                if bounds[0, 0] <= x <= bounds[1, 0] and bounds[0, 2] <= z <= bounds[1, 2]
            }
            if not points:
                continue
            hits = height_hits(UsdGeom.Mesh(prim), points, cache)
            if not hits:
                continue
            material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
            for name, values in hits.items():
                ground[name].append({"mesh": str(prim.GetPath()), "grade_y_m": values,
                                     "material": str(material.GetPath()) if material else None})
    for name, camera in probe_cameras.items():
        eye_y = camera["position_m"][1]
        values = [value for hit in ground[name] for value in hit["grade_y_m"]]
        camera["clearance_above_top_authored_ground_m"] = eye_y - max(values) if values else None
    scopes = {}
    for root_path in ("/World/MosEisley", "/World/Placed", "/World/Context", "/World/W001Fleet"):
        parent = stage.GetPrimAtPath(root_path)
        if not parent:
            continue
        scopes[root_path] = [
            {"path": str(prim.GetPath()), "active": prim.IsActive(), "loaded": prim.IsLoaded(),
             "position_m": list(cache.GetLocalToWorldTransform(prim).ExtractTranslation())}
            for prim in parent.GetAllChildren() if prim.IsDefined()
        ]
    destroyer = stage.GetPrimAtPath("/World/W001Fleet/Destroyer")
    if destroyer:
        bounds = world_bounds(destroyer, bbox)
        if bounds is not None:
            scopes["destroyer_world_bbox_m"] = bounds.tolist()
    life = stage.GetPrimAtPath("/World/MosEisley/Town/Life")
    life_children = list(life.GetChildren()) if life else []
    return {
        "ground_intersections": ground,
        "scopes": scopes,
        "life": {
            "unique_static_placement_ids": len({child.GetName() for child in life_children}),
            "source_layers": [layer_path(spec.layer) for spec in life.GetPrimStack()] if life else [],
            "time_varying_placement_ops": sum(
                attr.ValueMightBeTimeVarying()
                for child in life_children for attr in child.GetAuthoredAttributes()
                if attr.GetName().startswith("xformOp:")
            ),
            "integrated_life_root_present": bool(stage.GetPrimAtPath("/World/Life")),
            "integrated_people_root_present": bool(stage.GetPrimAtPath("/World/People")),
        },
        "actual_contact": (
            "Chart-vertical authored mesh intersections. Render displacement, posed foot and "
            "gear contacts, curvature joins and photoreal judgement are separate."
        ),
    }

def inspect(path, frame, mode, representation):
    stage = Usd.Stage.Open(str(path), load=Usd.Stage.LoadAll)
    if not stage:
        raise RuntimeError(f"Could not open {path}")
    if representation:
        world = stage.GetPrimAtPath("/World")
        variant = world.GetVariantSet("representation")
        if representation not in variant.GetVariantNames():
            raise ValueError(f"Unknown representation {representation}")
        with Usd.EditContext(stage, stage.GetSessionLayer()):
            variant.SetVariantSelection(representation)
    time = Usd.TimeCode(frame)
    cache = UsdGeom.XformCache(time)
    composition = [str(error) for error in stage.GetCompositionErrors()]
    layers = sorted(layer_path(layer) for layer in stage.GetUsedLayers())
    branches, lights, settings, camera_prims, asset_count, unresolved = inventory(stage, time)
    with path.open("rb") as stream:
        stage_digest = hashlib.file_digest(stream, "sha256").hexdigest()
    result = {
        "stage": str(path),
        "stage_sha256": stage_digest,
        "frame": frame,
        "representation": representation,
        "meters_per_unit": UsdGeom.GetStageMetersPerUnit(stage),
        "up_axis": UsdGeom.GetStageUpAxis(stage),
        "used_layers": layers,
        "composition_errors": composition,
        "unresolved_asset_inputs": unresolved,
        "resolved_asset_count": asset_count,
        "branch_prim_counts": branches,
        "lights": lights,
        "render_settings": settings,
    }
    issues = []
    if composition:
        issues.append("USD composition errors")
    if unresolved:
        issues.append("Unresolved asset-valued attributes")
    if result["meters_per_unit"] != 1 or result["up_axis"] != "Y":
        issues.append("Expected metre units and Y up")
    points = None
    globe = stage.GetPrimAtPath(GLOBE_PATH)
    if not globe or not globe.IsA(UsdGeom.Mesh):
        issues.append("Canonical globe mesh absent")
    else:
        mesh, points = mesh_report(globe, cache)
        result["globe"] = mesh
        source_layers = {source for stack in mesh["geometry_layers"].values() for source in stack}
        if len(source_layers) == 1:
            source = Path(next(iter(source_layers)))
            if source.is_file():
                with source.open("rb") as stream:
                    mesh["geometry_sha256"] = hashlib.file_digest(stream, "sha256").hexdigest()
        if mesh.get("geometry_sha256") != GLOBE_SHA:
            issues.append("Geometry source differs from the scene v002 pin")
        if (mesh["points"], mesh["faces"]) != (393_218, 393_216) or not mesh["finite_points"]:
            issues.append("Globe mesh counts or point finiteness changed")
        if not (-351 <= mesh["relief_m"][0] <= -345 and 2788 <= mesh["relief_m"][1] <= 2795):
            issues.append("Globe relief differs from the registered centre and radius")
        if (mesh["albedo_count"] != mesh["points"] or not mesh["finite_albedo"]
                or not mesh["nonblack_albedo"] or "mtlx" not in mesh["surface_contexts"]):
            issues.append("Globe material or vertex albedo invalid")
        if mode == "orbit" and (mesh["visibility"] == "invisible" or mesh["purpose"] == "guide"):
            issues.append("Globe hidden from orbit render")
    cameras = {name: camera_report(prim, cache, points if name == GLOBE_CAMERA else None)
               for name, prim in camera_prims.items()}
    result["cameras"] = cameras
    if mode == "orbit":
        camera = cameras.get(GLOBE_CAMERA, {})
        margins = camera.get("globe_margin_fraction")
        depths = camera.get("globe_depth_range_m")
        clip = camera.get("clip_m")
        if not margins or min(margins) <= 0 or not clip or not clip[0] < depths[0] <= depths[1] < clip[1]:
            issues.append("Globe silhouette outside orbit frame or clipping range")
        if any(light["type"] == "DomeLight" and light["intensity"] > 0 for light in lights.values()):
            issues.append("Enabled dome in direct-only orbit view")
        sun_count = sum(light["type"] == "DistantLight" and light["intensity"] > 0
                        for light in lights.values())
        if sun_count != 2:
            issues.append(f"Expected two orbit suns, found {sun_count}")
    if representation == "regional":
        result["regional"] = regional_report(stage, cache, cameras)
    result["issues"] = issues
    return result


def validate_output(output, inputs):
    resolved = output.resolve()
    for source in inputs:
        if resolved == source.resolve() or (output.exists() and output.samefile(source)):
            raise ValueError(f"Output aliases input: {source}")
    if output.exists() or output.is_symlink():
        raise FileExistsError(f"Output already exists: {output}")


def write_report(output, report):
    payload = json.dumps(report, indent=2, allow_nan=False) + "\n"
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8") as stream:
        stream.write(payload)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--frame", type=float, default=1.0)
    parser.add_argument("--mode", choices=["orbit", "combined"], default="combined")
    parser.add_argument("--representation", choices=["orbit", "regional"])
    args = parser.parse_args()
    try:
        source = args.stage.resolve(strict=True)
        validate_output(args.output, (source,))
        report = inspect(source, args.frame, args.mode, args.representation)
        write_report(args.output, report)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"{exc}\n")
    if report["issues"]:
        parser.exit(1, "\n".join(report["issues"]) + "\n")
    print(args.output)


if __name__ == "__main__":
    main()
