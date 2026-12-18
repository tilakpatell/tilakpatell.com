"""Extract ground-free town kits and survey their authored contact envelopes.

Run with ordinary Python and usd-core:
    python -B settlement_kits.py --master <tatooine-master> --output <fresh-directory>
"""

import argparse
from collections import Counter
from hashlib import file_digest
import json
import os
from pathlib import Path

from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade


TOWNS = ("anchorhead", "bestine", "wayfar", "freetown")
PURPOSES = (UsdGeom.Tokens.default_, UsdGeom.Tokens.render, UsdGeom.Tokens.proxy)
TIME = Usd.TimeCode.Default()
RESEAT = "placement/work/mgr-land-v4/reseat-v4-v002.json"
LAND_REPORT = "land/work/mgr-land-v4/report.json"
DEFAULT_STAGE = "renders/2026-12-18-world-W001/r001/regional.usda"
STAGE_ADDITIONS = {
    "mos_eisley": ("/World/MosEisley/Town",),
    "jabba_palace": ("/World/Placed/PalaceExteriorV4",),
    "pit_of_carkoon": ("/World/Core/Sarlacc", "/World/Core/Funnel", "/World/Land/CarkoonV4/Parent4m"),
}
ESPA = "landmarks/work/mgr-landmarks/espa/v001"
FARM_PALACE = "landmarks/work/mgr-landmarks/farm-palace/v001"
LOCAL_SOURCES = {
    "mos_espa": ((f"{ESPA}/espa-layout.usdc", "/EspaCity/Kit"),),
    "mos_espa_grand_arena": ((f"{ESPA}/espa-layout.usdc", "/EspaArena/Kit"),),
    "mos_espa_slave_quarters": (
        (f"{ESPA}/espa-layout.usdc", "/EspaQuarters/Kit"),
        (f"{ESPA}/anakin-home.usda", "/EspaQuarters/AnakinHome"),
    ),
    "sandcrawler": (("models/bf_sandcrawler/v002/bf_sandcrawler.usd", "/bf_sandcrawler"),),
    "lars_homestead": ((f"{FARM_PALACE}/lars.usda", "/World/Landmarks/LarsHomestead"),),
    "jabba_palace": ((f"{FARM_PALACE}/palace.usda", "/World/Landmarks/JabbaPalace"),),
}
NATURAL_FEATURES = {
    "great_chott", "beggars_canyon", "ben_kenobi_cave", "great_mesra_plateau",
    "jundland_wastes", "the_needles", "western_dune_sea", "dune_sea",
    "xelric_draw", "mospic_high_range", "bens_mesa", "laguna_caves",
    "mushroom_mesa", "jag_crag", "arch_canyon",
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def sha256(path):
    with path.open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def prim_tree(stage, path):
    prim = stage.GetPrimAtPath(path)
    return Usd.PrimRange(prim) if prim and prim.IsActive() and prim.IsLoaded() else ()


def geometry(stage, path):
    prim = stage.GetPrimAtPath(path)
    meshes = instances = standins = 0
    for child in prim_tree(stage, path):
        if child.IsA(UsdGeom.Mesh):
            meshes += int(UsdGeom.Mesh(child).GetFaceVertexCountsAttr().HasAuthoredValue())
        if child.IsA(UsdGeom.PointInstancer):
            instancer = UsdGeom.PointInstancer(child)
            instances += len(instancer.GetProtoIndicesAttr().Get() or ())
            flags = child.GetAttribute("primvars:standin").Get()
            standins += sum(map(bool, flags)) if flags is not None else 0
    return {
        "prim": path,
        "present": bool(prim),
        "active": bool(prim and prim.IsActive()),
        "meshPrims": meshes,
        "authoredPointInstanceRows": instances,
        "standins": standins,
    }


def has_geometry(item):
    return bool(item["meshPrims"] or item["authoredPointInstanceRows"])


def audit_sources(master, name, row):
    candidates = list(LOCAL_SOURCES.get(name, ()))
    if package := row.get("townPackage"):
        path = Path(package["package"])
        versioned = path.parent / package["version"] / path.name
        candidates.append((versioned.as_posix(), f"{package['prim']}/Kit"))
    results = []
    for path, prim in candidates:
        source = master / path
        entry = geometry(Usd.Stage.Open(str(source)), prim) if source.is_file() else {
            "prim": prim, "present": False, "active": False, "meshPrims": 0,
            "authoredPointInstanceRows": 0, "standins": 0,
        }
        results.append({"layer": path, **entry})
    return results


def audit_places(master, stage_path, records):
    requests = {}
    for name, row in records.items():
        paths = [entry["prim"] for entry in row["sceneContext"]]
        if row["placement"]:
            paths.append(row["placement"]["prim"])
        if row.get("townPackage"):
            paths.append(row["townPackage"]["prim"])
        paths.extend(STAGE_ADDITIONS.get(name, ()))
        requests[name] = tuple(dict.fromkeys(paths))
    mask = Usd.StagePopulationMask([path for paths in requests.values() for path in paths])
    stage = Usd.Stage.OpenMasked(str(stage_path), mask, Usd.Stage.LoadAll)
    result = {}
    for name, row in records.items():
        loaded = [geometry(stage, path) for path in requests[name]]
        local_sources = audit_sources(master, name, row)
        priority_paths = STAGE_ADDITIONS.get(name, ())
        if any(item["prim"] in priority_paths and has_geometry(item) for item in loaded):
            status = "fixed_city_composes" if name == "mos_eisley" else "updated_diagnostic_geometry_composes"
        elif any(map(has_geometry, loaded)):
            status = "legacy_geometry_composes_v4_contact_unverified"
        elif any(map(has_geometry, local_sources)):
            status = "local_source_only"
        elif name in NATURAL_FEATURES:
            status = "terrain_feature_no_identified_place_geometry"
        else:
            status = "no_identified_place_geometry"
        result[name] = {
            "status": status,
            "v4XZ_M": row["catalog"]["usdXZ_M"],
            "catalogProvenance": row["catalog"]["note"],
            "v4ReseatV002Contact": row["contact"]["status"],
            "composed": loaded,
            "legacyPlacementLayer": (row["placement"] or {}).get("layer"),
            "localSources": local_sources,
        }
    return result


def material_witness(stage, path):
    meshes = [prim for prim in prim_tree(stage, path) if prim.IsA(UsdGeom.Mesh)]
    unbound = [str(prim.GetPath()) for prim in meshes if not UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0]]
    missing = []
    for prim in prim_tree(stage, path):
        for attr in prim.GetAttributes():
            if attr.GetTypeName() == Sdf.ValueTypeNames.Asset:
                value = attr.Get()
                if value and value.path and not value.resolvedPath:
                    missing.append(str(attr.GetPath()))
    if not meshes or unbound or missing:
        raise ValueError(f"Missing geometry, bindings or texture inputs under {path}: {unbound}, {missing}")
    return len(meshes)


def fitted_kit(stage, kit_path):
    kit = UsdGeom.PointInstancer(stage.GetPrimAtPath(kit_path))
    targets = kit.GetPrototypesRel().GetTargets()
    visible_positions = kit.GetPositionsAttr().Get()
    indices = kit.GetProtoIndicesAttr().Get()
    if not visible_positions or len(indices) != len(visible_positions):
        raise ValueError(f"Invalid position or prototype arrays at {kit_path}")
    if not targets or not all(path.HasPrefix(kit.GetPath()) and stage.GetPrimAtPath(path) for path in targets):
        raise ValueError(f"Unresolved prototype targets at {kit_path}")
    if len({tuple(position) for position in visible_positions}) != len(visible_positions):
        raise ValueError(f"Duplicate position in {kit_path}")
    bbox = UsdGeom.BBoxCache(TIME, PURPOSES)
    return kit, targets, indices, bbox


def footprint(bound):
    limits, matrix = bound.GetRange(), bound.GetMatrix()
    lo, hi = limits.GetMin(), limits.GetMax()
    corners = [matrix.Transform(Gf.Vec3d(x, lo[1], z)) for x, z in
               ((lo[0], lo[2]), (hi[0], lo[2]), (hi[0], hi[2]), (lo[0], hi[2]))]
    return [list(point) for point in corners]


def publish_kit(master, output, name, row, land_row):
    source = master / f"town/{name}/v001/{name}.usd"
    layout = read_json(source.with_name("layout.json"))
    meta = read_json(source.with_name("meta.json"))
    source_path = f"/World/{name}/Kit"
    source_stage = Usd.Stage.Open(str(source))
    if UsdGeom.GetStageUpAxis(source_stage) != UsdGeom.Tokens.y or UsdGeom.GetStageMetersPerUnit(source_stage) != 1.0:
        raise ValueError(f"{name}: expected a metre-scale Y-up source stage")
    original, _, _, source_bbox = fitted_kit(source_stage, source_path)
    target_path = f"/{name}/Kit"
    output_path = output / f"{name}.usda"
    stage = Usd.Stage.CreateNew(str(output_path))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    default = UsdGeom.Xform.Define(stage, f"/{name}")
    stage.SetDefaultPrim(default.GetPrim())
    target = UsdGeom.PointInstancer.Define(stage, target_path)
    relative_source = Path(os.path.relpath(source, output)).as_posix()
    target.GetPrim().GetReferences().AddReference(relative_source, source_path)
    stage.GetRootLayer().Save()

    kit, targets, indices, bbox = fitted_kit(stage, target_path)
    original_positions = original.GetPositionsAttr().Get()
    if kit.GetPositionsAttr().Get() != original_positions or len(indices) != len(layout["things"]):
        raise ValueError(f"{name}: reference changed the authored layout")
    if not all(abs(point[0] - item["x"]) < 1e-3 and abs(point[2] - item["z"]) < 1e-3
               for point, item in zip(original_positions, layout["things"], strict=True)):
        raise ValueError(f"{name}: authored positions and layout record disagree")
    if stage.GetPrimAtPath(f"/{name}/Ground") or default.GetOrderedXformOps():
        raise ValueError(f"{name}: unexpected ground or world placement")
    bounds = bbox.ComputeWorldBound(kit.GetPrim()).ComputeAlignedRange()
    original_bounds = source_bbox.ComputeWorldBound(original.GetPrim()).ComputeAlignedRange()
    if bounds != original_bounds:
        raise ValueError(f"{name}: geometry bounds changed during reference")
    if len(indices) != meta["things"] or len(targets) != meta["prototypes"]:
        raise ValueError(f"{name}: metadata count diverges from USD")
    mesh_count = material_witness(stage, target_path)
    instances = bbox.ComputePointInstanceWorldBounds(kit, list(range(len(indices))))
    base = [{
        "index": i,
        "asset": item["asset"],
        "role": item["role"],
        "sourceYawDeg": item["yaw"],
        "xyzM": list(original_positions[i]),
        "bottomEnvelopeXYZ_M": footprint(bound),
    } for i, (bound, item) in enumerate(zip(instances, layout["things"], strict=True))]
    return {
        "source": source.relative_to(master).as_posix(),
        "sourceSha256": sha256(source),
        "sourcePrim": source_path,
        "sourceBuiltUtc": meta["made"],
        "sourceLayout": layout["sources"],
        "layer": output_path.name,
        "layerSha256": sha256(output_path),
        "kitPrim": target_path,
        "localDatumY_M": 0.0,
        "boundsXYZ_M": [list(bounds.GetMin()), list(bounds.GetMax())],
        "v4XZ_M": row["catalog"]["usdXZ_M"],
        "sourcedAnchorNote": row["catalog"]["note"],
        "approvedSeatXYZ_M": row["contact"]["approvedV4SeatXYZM"],
        "measuredDoorThresholdsXYZ_M": None,
        "axisCaveat": "Native kit coordinates and inferred internal layout offsets preserved. Global yaw remains unmeasured.",
        "contactCaveat": "Bottom envelopes are bounding-box probes. Feet and thresholds require mesh-level measurement.",
        "landSupport": {
            "report": LAND_REPORT,
            "window4mMissingM2": land_row["window"]["km4"]["source4mMissingM2"],
            "window1mMissingM2": land_row["window"]["km1"]["source4mMissingM2"],
        },
        "prototypeMeshPrims": mesh_count,
        "prototypes": len(targets),
        "instanceCount": len(indices),
        "instanceRoles": dict(Counter(item["role"] for item in base)),
        "buildingsAndProps": base,
    }


def audit_report(master, stage, records):
    if len(records) != 35:
        raise ValueError("Expected all 35 v4 catalog places")
    results = audit_places(master, stage, records)
    return {
        "substage": str(stage),
        "substageSha256": sha256(stage),
        "reseatSha256": sha256(master / RESEAT),
        "landReportSha256": sha256(master / LAND_REPORT),
        "countBasis": "One catalog row per place. Geometry counts are per candidate prim. Instancer counts are authored rows, including rows in nested prototypes.",
        "tool": f"OpenUSD {'.'.join(map(str, Usd.GetVersion()))}",
        "counts": dict(Counter(row["status"] for row in results.values())),
        "places": results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--master", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--stage", type=Path)
    args = parser.parse_args()
    master = args.master.resolve()
    output = args.output.resolve()
    stage = (args.stage or master / DEFAULT_STAGE).resolve()
    records = read_json(master / RESEAT)["rows"]
    land_rows = read_json(master / LAND_REPORT)["places"]
    report = audit_report(master, stage, records)
    output.mkdir(parents=True, exist_ok=False)
    for name in TOWNS:
        kit = publish_kit(master, output, name, records[name], land_rows[name])
        write_json(output / f"{name}-footprints.json", kit)
    write_json(output / "places-audit.json", report)


if __name__ == "__main__":
    main()
