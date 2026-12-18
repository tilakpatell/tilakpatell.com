"""Build and verify a self-contained Imperial Destroyer placement candidate.

Requires Python, NumPy and usd-core. The input v001 topology and shaders are
copied byte for byte. The candidate adds only transforms to a reference of
that copy. No Houdini, fetch, or changes to a shared model are needed.
"""

import argparse
from collections import defaultdict
from dataclasses import dataclass, replace
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import shutil
import struct

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade


MODEL = "imperial_stardestroyer"
FILE = MODEL + ".usd"
LEVEL = Path("models/_bucket/raw/models/galaxy/bf2017/levels/bespin/m2bes")
DECODED = Path("models/_bucket/work/isd/dec/glb/models/galaxy/bf2017/levels/bespin/m2bes/meshes")
PUBLISHED = Path("models") / MODEL / "v001"
CANON_LENGTH = 1600.0
DRAW = np.dtype([("position", "<f4", 3), ("rotation", "<i2", 4), ("scale", "<f4", 3)])
PART = re.compile(r"(.+)_(\d+)_(\d+)$")


@dataclass(frozen=True)
class Draw:
    name: str
    position: np.ndarray
    rotation: np.ndarray
    scale: np.ndarray
    lod_triangles: tuple
    mirrored: bool


def digest(path):
    with path.open("rb") as stream:
        return sha256_iter(stream)


def sha256_iter(stream):
    result = sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        result.update(block)
    return result.hexdigest()


def select_draws(records):
    selected = [draw for draw in records if draw.name != "stardestroyer_01_mesh"]
    for draw in selected:
        if draw.mirrored or np.any(draw.scale <= 0):
            raise ValueError(f"{draw.name}: mirrored draw requires separate winding validation")
        if (not np.isfinite(draw.position).all() or not np.isfinite(draw.scale).all()
                or abs(np.linalg.norm(draw.rotation) - 1) > 0.0002):
            raise ValueError(f"{draw.name}: invalid placement transform")
        if not draw.lod_triangles or draw.lod_triangles[0] <= 0:
            raise ValueError(f"{draw.name}: source LOD0 missing")
    return selected


def read_draws(level_path, horizon_path):
    level = json.loads(level_path.read_text(encoding="utf-8"))
    payload = horizon_path.read_bytes()
    result = []
    for entry in level["horizon"]["draws"]:
        mesh = level["meshes"][entry["mesh"]]
        name = Path(mesh["name"]).stem.lower()
        if not name.startswith("stardestroyer_"):
            continue
        records = np.frombuffer(payload, dtype=DRAW, count=entry["count"],
                                offset=entry["offset"] * DRAW.itemsize)
        result.extend(Draw(name, record["position"].astype(float),
                           record["rotation"].astype(float) / 32767,
                           record["scale"].astype(float), tuple(mesh["lods"]),
                           entry["mirrored"]) for record in records)
    return result


def decoded_lod0_triangles(path):
    with path.open("rb") as stream:
        magic, version, _, size, chunk = struct.unpack("<4sIIII", stream.read(20))
        if (magic, version, chunk) != (b"glTF", 2, 0x4E4F534A):
            raise ValueError(f"{path}: invalid glTF JSON chunk")
        doc = json.loads(stream.read(size))

    def count(index):
        node = doc["nodes"][index]
        total = 0
        if "mesh" in node:
            for primitive in doc["meshes"][node["mesh"]]["primitives"]:
                if primitive.get("mode", 4) == 4:
                    accessor = primitive.get("indices", primitive["attributes"]["POSITION"])
                    total += doc["accessors"][accessor]["count"] // 3
        return total + sum(count(child) for child in node.get("children", ()))

    return sum(count(node) for node in doc["scenes"][doc.get("scene", 0)]["nodes"])


def published_geometry(stage, draws, lod_counts):
    root = stage.GetDefaultPrim()
    if root.GetName() != MODEL or UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.y \
            or UsdGeom.GetStageMetersPerUnit(stage) != 1:
        raise ValueError("Expected the Y-up, metre-scale v001 Destroyer root")
    if UsdGeom.Xformable(root).GetOrderedXformOps():
        raise ValueError("Unexpected v001 root transform")
    points = {}
    indices = {}
    triangles = defaultdict(int)
    for prim in stage.Traverse():
        if not prim.IsA(UsdGeom.Mesh):
            continue
        match = PART.fullmatch(prim.GetName())
        if (not match or prim.GetParent() != root
                or UsdGeom.Xformable(prim).GetOrderedXformOps()):
            raise ValueError(f"{prim.GetPath()}: unexpected v001 mesh layout")
        name, index, _ = match.groups()
        index = int(index)
        if index >= len(draws) or name != draws[index].name.removeprefix("stardestroyer_").removesuffix("_mesh"):
            raise ValueError(f"{prim.GetPath()}: draw index does not match horizon name")
        mesh = UsdGeom.Mesh(prim)
        array = np.asarray(mesh.GetPointsAttr().Get(), dtype=float)
        if not array.size or not np.isfinite(array).all():
            raise ValueError(f"{prim.GetPath()}: empty or nonfinite points")
        counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
        if not counts.size or not np.all(counts == 3):
            raise ValueError(f"{prim.GetPath()}: expected triangle topology")
        points[prim.GetName()] = array
        indices[prim.GetName()] = index
        triangles[index] += len(counts)
    if any(triangles[i] != lod_counts[draw.name] for i, draw in enumerate(draws)):
        raise ValueError("v001 triangle totals do not match source LOD0 for every draw")
    return points, indices, sum(triangles.values())


def limits(arrays):
    arrays = list(arrays)
    return np.min([a.min(axis=0) for a in arrays], axis=0), np.max(
        [a.max(axis=0) for a in arrays], axis=0)


def placement_offsets(draws, hull_index, legacy_scale):
    hull = draws[hull_index]
    x, y, z, w = hull.rotation
    if abs(x) > 1e-6 or abs(z) > 1e-6:
        raise ValueError("Expected yaw-only hull orientation")
    yaw = 2 * math.atan2(y, w)
    cos_yaw, sin_yaw = math.cos(-yaw), math.sin(-yaw)
    inverse = np.array([[cos_yaw, 0, sin_yaw], [0, 1, 0], [-sin_yaw, 0, cos_yaw]])
    return np.vstack([draw.position - hull.position for draw in draws]) @ inverse.T * legacy_scale, yaw


def validate_layout(points, hull_name):
    fingerprints = defaultdict(list)
    for name, array in points.items():
        fingerprints[np.round(array, 6).tobytes()].append(name)
    duplicates = [names for names in fingerprints.values() if len(names) > 1]
    if duplicates:
        raise ValueError(f"Coincident world-space meshes in {len(duplicates)} groups")

    def center(name):
        low, high = limits([points[name]])
        return (low + high) / 2

    hull = center(hull_name)
    engines = sorted((center(name) for name in points if name.startswith("mainengine_01_")),
                     key=lambda position: position[0])
    if (len(engines) != 3 or min(np.diff(np.asarray(engines)[:, 0])) < 150
            or any(engine[2] > hull[2] - 500 for engine in engines)):
        raise ValueError("Expected three separated aft engines")
    bridge_names = [name for name in points if name.startswith("detailscommandbridge_01_")]
    hangar_names = [name for name in points if name.startswith("hangarprimary_01_")]
    bridge = center(bridge_names[0])
    hangar = center(hangar_names[0])
    if bridge[1] < points[hull_name][:, 1].max() + 30 or hangar[1] > hull[1] - 40:
        raise ValueError("Bridge is not above deck or main hangar is not ventral")
    return {"engine_centers_m": [engine.tolist() for engine in engines],
            "bridge_center_m": bridge.tolist(), "hangar_center_m": hangar.tolist(),
            "duplicate_groups": len(duplicates)}


def stage_measurements(stage, root, expected, source_signatures):
    root_path = root.GetPath()
    cache = UsdGeom.XformCache()
    measured = {}
    map_paths = set()
    for name, points in expected.items():
        prim = stage.GetPrimAtPath(root_path.AppendChild(name))
        mesh = UsdGeom.Mesh(prim)
        material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        source_material, triangle_count, source_normals = source_signatures[name]
        if not material or material.GetPrim().GetName() != source_material:
            raise ValueError(f"{name}: material binding changed")
        if (len(mesh.GetFaceVertexCountsAttr().Get()) != triangle_count
                or not np.array_equal(np.asarray(mesh.GetNormalsAttr().Get()), source_normals)):
            raise ValueError(f"{name}: topology or normals changed")
        transform = np.asarray(cache.GetLocalToWorldTransform(prim))
        world = np.asarray(mesh.GetPointsAttr().Get()) @ transform[:3, :3] + transform[3, :3]
        if not np.allclose(world, points, rtol=0, atol=1e-7):
            raise ValueError(f"{name}: world-points readback differs")
        measured[name] = world
        for shader in material.GetPrim().GetChildren():
            file_input = UsdShade.Shader(shader).GetInput("file")
            if file_input:
                asset = file_input.Get()
                file_path = Path(asset.resolvedPath)
                if not asset.resolvedPath or not file_path.is_file():
                    raise ValueError(f"{shader.GetPath()}: missing texture")
                map_paths.add(file_path)
    low, high = limits(measured.values())
    if abs(high[2] - low[2] - CANON_LENGTH) > 1e-6 or not np.allclose(low + high, 0, atol=1e-6):
        raise ValueError("Candidate world bounds must be centered and exactly 1600 m long")
    return measured, high - low, map_paths


def require_failure(action, reason):
    try:
        action()
    except ValueError as error:
        if reason in str(error):
            return str(error)
        raise
    raise ValueError(f"Negative control failed to reject: {reason}")


def build(master, output):
    level = master / LEVEL / "level.json"
    horizon = master / LEVEL / "horizon.bin"
    source_dir = master / PUBLISHED
    source_path = source_dir / FILE
    source = Usd.Stage.Open(str(source_path))
    if not source or len(source.GetUsedLayers()) != 2:  # root plus anonymous session
        raise ValueError("Expected self-contained v001 geometry layer")
    records = read_draws(level, horizon)
    draws = select_draws(records)
    lod_counts = {name: decoded_lod0_triangles(master / DECODED / (name + ".lod0.glb"))
                  for name in sorted({draw.name for draw in draws})}
    baseline, indices, triangle_count = published_geometry(source, draws, lod_counts)
    hull_name, = [name for name in baseline if name.startswith("hull_01_")]
    hull_index = indices[hull_name]
    legacy_scale = json.loads((source_dir / "meta.json").read_text(encoding="utf-8"))["scale_to_canon"]
    offsets, yaw = placement_offsets(draws, hull_index, legacy_scale)
    translated = {name: points + offsets[indices[name]] for name, points in baseline.items()}
    low, high = limits(translated.values())
    raw_envelope = high - low
    mid = (low + high) / 2
    scale = CANON_LENGTH / raw_envelope[2]
    expected = {name: (points - mid) * scale for name, points in translated.items()}
    layout = validate_layout(expected, hull_name)
    controls = {
        "v001_coincident": require_failure(lambda: validate_layout(baseline, hull_name), "Coincident"),
        "mirrored_draw": require_failure(
            lambda: select_draws([replace(draws[0], mirrored=True)]), "mirrored draw"),
        "wrong_lod": require_failure(lambda: published_geometry(source, draws, {
            **lod_counts, draws[hull_index].name: lod_counts[draws[hull_index].name] + 1}),
            "do not match source LOD0"),
    }

    output.mkdir(exist_ok=False)
    snapshot = output / "source-v001"
    snapshot.mkdir()
    shutil.copyfile(source_path, snapshot / FILE)
    copied = {FILE: digest(source_path)}
    for prim in source.Traverse():
        if not prim.IsA(UsdShade.Shader):
            continue
        file_input = UsdShade.Shader(prim).GetInput("file")
        if not file_input:
            continue
        asset = file_input.Get()
        if not asset.resolvedPath:
            raise ValueError(f"{prim.GetPath()}: source texture does not resolve")
        file_path = Path(asset.resolvedPath).resolve(strict=True)
        relative = file_path.relative_to(source_dir)
        if relative.as_posix() in copied:
            continue
        target = snapshot / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file_path, target)
        copied[relative.as_posix()] = digest(file_path)
    if any(digest(snapshot / name) != value for name, value in copied.items()):
        raise ValueError("Pinned v001 copy checksum mismatch")

    path = output / FILE
    candidate = Usd.Stage.CreateNew(str(path))
    UsdGeom.SetStageMetersPerUnit(candidate, 1)
    UsdGeom.SetStageUpAxis(candidate, UsdGeom.Tokens.y)
    root = UsdGeom.Xform.Define(candidate, "/" + MODEL)
    candidate.SetDefaultPrim(root.GetPrim())
    root.GetPrim().GetReferences().AddReference("./source-v001/" + FILE)
    root.AddTranslateOp().Set(Gf.Vec3d(*(-mid * scale)))
    # Double precision keeps the world-length tolerance below one micrometre.
    root.AddScaleOp(precision=UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(scale))
    for name, index in indices.items():
        prim = candidate.GetPrimAtPath(root.GetPath().AppendChild(name))
        UsdGeom.Xformable(prim).AddTranslateOp().Set(Gf.Vec3d(*offsets[index]))
    candidate.GetRootLayer().Save()

    signatures = {}
    for name in baseline:
        prim = source.GetPrimAtPath(source.GetDefaultPrim().GetPath().AppendChild(name))
        material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        mesh = UsdGeom.Mesh(prim)
        signatures[name] = (material.GetPrim().GetName(), len(mesh.GetFaceVertexCountsAttr().Get()),
                            np.asarray(mesh.GetNormalsAttr().Get()))
    reopened = Usd.Stage.Open(str(path))
    measured, final_size, textures = stage_measurements(
        reopened, reopened.GetDefaultPrim(), expected, signatures)
    if textures != {(snapshot / name).resolve() for name in copied if name != FILE}:
        raise ValueError("Candidate textures must resolve only to the pinned snapshot")
    test = Usd.Stage.CreateInMemory()
    nested = test.DefinePrim("/World/Model", "Xform")
    nested.GetReferences().AddReference(path.as_posix(), Sdf.Path("/" + MODEL))
    stage_measurements(test, nested, expected, signatures)

    base_low, base_high = limits(baseline.values())
    proof = {
        "prim": "/" + MODEL, "up_axis": "Y", "bow_axis": "+Z", "metres_per_unit": 1,
        "source_files_sha256": {p.relative_to(master).as_posix(): digest(p) for p in [level, horizon]},
        "snapshot_sha256": copied, "candidate_sha256": digest(path),
        "hull_anchor_bf2017_m": draws[hull_index].position.tolist(), "yaw_deg": math.degrees(yaw),
        "legacy_scale": legacy_scale, "envelope_fit_scale": scale, "center_before_fit_m": mid.tolist(),
        "source_draws": len(records), "hero_draws": len(draws), "omitted_far_draws": len(records) - len(draws),
        "mirrored_hero_draws": sum(d.mirrored for d in draws), "lod": 0,
        "lod0_validated_draws": len(draws),
        "level_lod0_count_differences": {
            d.name: {"level": d.lod_triangles[0], "decoded": lod_counts[d.name]}
            for d in draws if d.lod_triangles[0] != lod_counts[d.name]},
        "mesh_count": len(measured), "triangles": triangle_count, "textures": len(textures),
        "v001_envelope_m": (base_high - base_low).tolist(),
        "hull_source_local_z_m": CANON_LENGTH / legacy_scale,
        "hull_v001_z_m": float(np.ptp(baseline[hull_name][:, 2])),
        "placed_envelope_before_fit_m": raw_envelope.tolist(),
        "placed_envelope_bf2017_scale_m": (raw_envelope / legacy_scale).tolist(),
        "final_hull_z_m": float(np.ptp(measured[hull_name][:, 2])), "final_envelope_m": final_size.tolist(),
        "layout": layout, "negative_controls": controls, "nested_reference_readback": True,
    }
    (output / "placement-proof.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--master", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    master = args.master.resolve(strict=True)
    output = args.output.resolve()
    if not output.is_relative_to(master / "renders"):
        parser.error("Candidate output must be under the master renders directory")
    print(build(master, output))


if __name__ == "__main__":
    main()
