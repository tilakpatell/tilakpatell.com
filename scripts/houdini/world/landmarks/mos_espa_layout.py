"""Split the published Mos Espa kit. Run with the master and output directories."""
import argparse
import hashlib
import json
import math
import os
from collections import Counter
from pathlib import Path

from pxr import Gf, Sdf, Usd, UsdGeom, Vt

MODULES = {
    "EspaCity": ("mos_espa", (0, 0)),
    "EspaArena": ("mos_espa_grand_arena", (-760, 1380)),
    "EspaQuarters": ("mos_espa_slave_quarters", (-1000, 300)),
}
HOME = ((-17, 0, -24), (17, 7.8, 0))
DOCK_DIAMETER = 50
PLACES = Path("planet/places.json")
LAND_RESEAT = Path("placement/work/mgr-land-v4/reseat-v4-v002.json")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def v4_anchors(master):
    catalog_path = master / PLACES
    land_path = master / LAND_RESEAT
    land = read_json(land_path)
    catalog_sha256 = sha256(catalog_path)
    places_pin = land["sourcePins"]["places"]
    if land["catalogVersion"] != "v4" or places_pin["sha256"] != catalog_sha256:
        raise ValueError("The places catalogue differs from Land's pinned v4 catalogue")
    rows = read_json(catalog_path)["places"]
    catalog = {row["id"]: row for row in rows}
    if len(catalog) != len(rows):
        raise ValueError("Duplicate IDs in the v4 places catalogue")
    anchors = {}
    for module, (place_id, _) in MODULES.items():
        row = catalog[place_id]
        xz = [row["regionX"], -row["regionZ"]]
        if land["rows"][place_id]["catalog"]["usdXZ_M"] != xz:
            raise ValueError(f"Land v4 anchor mismatch for {place_id}")
        anchors[module] = xz
    return anchors, {PLACES.as_posix(): catalog_sha256, LAND_RESEAT.as_posix(): sha256(land_path)}


def asset_path(output, source):
    """Anchor a USD asset path to its authoring layer when possible."""
    try:
        path = Path(os.path.relpath(source, output.parent)).as_posix()
    except ValueError:
        # Different Windows volumes have no relative path between them.
        return source.resolve().as_posix()
    return path if path.startswith("../") else "./" + path


def add_ref(prim, output, source, target):
    prim.GetReferences().AddReference(asset_path(output, source), Sdf.Path(target))


def yaw_quat(yaw):
    radians = math.radians(yaw) / 2
    return Gf.Quatf(math.cos(radians), Gf.Vec3f(0, math.sin(radians), 0))


def rectangle(x, z, yaw, bounds):
    lower, upper = bounds
    angle = math.radians(yaw)
    c, s = math.cos(angle), math.sin(angle)
    return [
        [round(x + c * a + s * d, 5), round(z - s * a + c * d, 5)]
        for a, d in (
            (lower[0], lower[2]),
            (upper[0], lower[2]),
            (upper[0], upper[2]),
            (lower[0], upper[2]),
        )
    ]


def enclosing_rectangle(polygons):
    points = [point for polygon in polygons for point in polygon]
    return [[min(p[i] for p in points), max(p[i] for p in points)] for i in range(2)]


def intersects(a, b, clearance):
    """Separating axis test for oriented rectangular footprints."""
    for polygon in (a, b):
        for first, second in zip(polygon, polygon[1:] + polygon[:1]):
            dx, dz = second[0] - first[0], second[1] - first[1]
            length = math.hypot(dx, dz)
            if not length:
                continue
            normal = (-dz / length, dx / length)
            pa = [p[0] * normal[0] + p[1] * normal[1] for p in a]
            pb = [p[0] * normal[0] + p[1] * normal[1] for p in b]
            if max(pa) + clearance < min(pb) or max(pb) + clearance < min(pa):
                break
        else:
            continue
        return False
    return True


def module_for(row):
    asset = row["asset"]
    if asset == "anakin_home":
        return "EspaQuarters"
    if asset.startswith("arena_") or row["role"] == "arena pit hangar":
        return "EspaArena"
    return "EspaCity"


def local_row(index, row, source_prototype, bounds):
    module = module_for(row)
    _, (east, north) = MODULES[module]
    x, z = row["x"] - east, north - row["z"]
    yaw = (180 - row["yaw"]) % 360
    return {
        "sourceIndex": index,
        "sourceAsset": row["asset"],
        "sourceRole": row["role"],
        "sourcePrototype": source_prototype,
        "localOriginXZ": [round(x, 5), round(z, 5)],
        "yawDegrees": round(yaw, 5),
        "localAssetYMin": round(float(bounds[0][1]), 5),
        "localAssetYMax": round(float(bounds[1][1]), 5),
        "localFootprintXZ": rectangle(x, z, yaw, bounds),
    }


def author_instances(stage, output, master, source, root, rows):
    kit = UsdGeom.PointInstancer.Define(stage, root.AppendChild("Kit"))
    prototypes = kit.GetPath().AppendChild("Prototypes")
    UsdGeom.Scope.Define(stage, prototypes)
    paths, indices = [], []
    positions, orientations = [], []
    prototype_ids = {}
    for row in rows:
        target = row["sourcePrototype"]
        name = Sdf.Path(target).name
        if row["sourceAsset"] == "anakin_home":
            name = "QuarterRow"
        if name not in prototype_ids:
            prototype_ids[name] = len(paths)
            path = prototypes.AppendChild(name)
            paths.append(path)
            proto = UsdGeom.Xform.Define(stage, path).GetPrim()
            add_ref(proto, output, source, target)
            if name == "QuarterRow":
                stage.OverridePrim(path.AppendChild("hovel_unit")).SetActive(False)
                stage.OverridePrim(path.AppendChild("outside_stair")).SetActive(False)
                stage.OverridePrim(path.AppendChild("back_porch")).SetActive(False)
                vault = UsdGeom.Xform.Define(stage, path.AppendChild("PlainVault"))
                vault.AddTranslateOp().Set(Gf.Vec3d(0, 0, -4))
                vault.AddScaleOp().Set(Gf.Vec3f(10 / 6, 6 / 4.5, 8 / 6))
                add_ref(
                    vault.GetPrim(), output,
                    master / "town/kit/espa_cell_dome/v001/espa_cell_dome.usd",
                    "/espa_cell_dome",
                )
        indices.append(prototype_ids[name])
        x, z = row["localOriginXZ"]
        positions.append(Gf.Vec3f(x, 0, z))
        orientations.append(yaw_quat(row["yawDegrees"]))
    kit.CreatePrototypesRel().SetTargets(paths)
    kit.CreateProtoIndicesAttr(Vt.IntArray(indices))
    kit.CreatePositionsAttr(Vt.Vec3fArray(positions))
    kit.CreateOrientationsfAttr(Vt.QuatfArray(orientations))
    # Explicit stable IDs support indexed seating and downstream omission.
    kit.CreateIdsAttr(Vt.Int64Array([row["sourceIndex"] for row in rows]))
    if root.name == "EspaCity":
        kit.CreateInvisibleIdsAttr(Vt.Int64Array([
            row["sourceIndex"] for row in rows if row["sourceAsset"] == "dockingbay"
        ]))


def create_layout(master, output_dir):
    anchors, pins = v4_anchors(master)
    output_dir.mkdir(parents=True, exist_ok=True)
    source = master / "town/mos_espa/v001/mos_espa.usd"
    layout_path = source.with_name("layout.json")
    layout = read_json(layout_path)
    for path in (source, layout_path):
        pins[path.relative_to(master).as_posix()] = sha256(path)
    source_stage = Usd.Stage.Open(str(source))
    original_kit = UsdGeom.PointInstancer.Get(source_stage, "/World/mos_espa/Kit")
    original_indices = original_kit.GetProtoIndicesAttr().Get()
    targets = original_kit.GetPrototypesRel().GetTargets()
    bbox = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ["default", "proxy", "render"])
    bounds = []
    for target in targets:
        extent = bbox.ComputeUntransformedBound(source_stage.GetPrimAtPath(target)).ComputeAlignedRange()
        bounds.append((extent.GetMin(), extent.GetMax()))
    assert len(original_indices) == len(layout["things"])

    groups = {module: [] for module in MODULES}
    hero = None
    for i, (pindex, thing) in enumerate(zip(original_indices, layout["things"])):
        module = module_for(thing)
        row = local_row(i, thing, str(targets[pindex]), bounds[pindex])
        if module == "EspaQuarters" and thing["role"] == "landmark":
            assert hero is None and row["localOriginXZ"] == [0, 0]
            hero = row
        else:
            groups[module].append(row)
    assert hero is not None
    offset = [q - c for q, c in zip(anchors["EspaQuarters"], anchors["EspaCity"])]
    quarter_polygons = [
        [[x + offset[0], z + offset[1]] for x, z in row["localFootprintXZ"]]
        for row in [hero, *groups["EspaQuarters"]]
    ]
    city_overall = enclosing_rectangle(quarter_polygons)
    city, excluded = [], []
    for row in groups["EspaCity"]:
        polygon = row["localFootprintXZ"]
        nearby = all(
            max(p[i] for p in polygon) + 2 > axis[0]
            and min(p[i] for p in polygon) - 2 < axis[1]
            for i, axis in enumerate(city_overall)
        )
        if nearby and any(intersects(polygon, quarter, 2) for quarter in quarter_polygons):
            excluded.append(row["sourceIndex"])
        else:
            city.append(row)
    groups["EspaCity"] = city

    output = output_dir / "espa.usda"
    # A binary sidecar keeps 21,000+ placement opinions compact.
    geometry = output_dir / "espa-layout.usdc"
    # Open existing root layers to permit deterministic rebuild in the same directory.
    layer = Sdf.Layer.FindOrOpen(str(geometry)) if geometry.exists() else Sdf.Layer.CreateNew(str(geometry))
    layer.Clear()
    stage = Usd.Stage.Open(layer)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    records = {}
    for module, rows in groups.items():
        path = Sdf.Path("/" + module)
        root = UsdGeom.Xform.Define(stage, path).GetPrim()
        place, shift = MODULES[module]
        root.SetCustomDataByKey("placeId", place)
        root.SetCustomDataByKey("registrationStatus", "seat-free")
        author_instances(stage, geometry, master, source, path, rows)
        module_rows = [hero, *rows] if module == "EspaQuarters" else rows
        records[module] = {
            "prim": str(path),
            "placeId": place,
            "v4WorldXZ": anchors[module],
            "worldY": None,
            "inferredSourceRecenterEastNorth": list(shift),
            "foundationXZBounds": enclosing_rectangle([row["localFootprintXZ"] for row in module_rows]),
            "counts": dict(sorted(Counter(row["sourceAsset"] for row in module_rows).items())),
            "instances": module_rows,
        }
    stage.GetRootLayer().Save()
    output.write_text(
        '#usda 1.0\n(\n    metersPerUnit = 1\n    upAxis = "Y"\n'
        '    subLayers = [@./anakin-home.usda@, @./espa-layout.usdc@]\n)\n',
        encoding="utf-8",
    )
    cuts = [
        {
            "sourceIndex": row["sourceIndex"],
            "localCentreXZ": row["localOriginXZ"],
            "yawDegrees": row["yawDegrees"],
            "nominalDiameterM": DOCK_DIAMETER,
            "sourceFloorMinM": row["localAssetYMin"],
            "historicalPlanDepthM": 6,
            "state": "hidden by ID until ground cut owner authorizes",
        }
        for row in city if row["sourceAsset"] == "dockingbay"
    ]
    receipt = {
        "units": "metres",
        "axes": "X east, Y up, Z south",
        "landContact": "blocked pending mgr-land supports and exact XYZ registration",
        "layoutSource": "town/mos_espa/v001/layout.json",
        "v4Source": PLACES.as_posix(),
        "sourceSha256": pins,
        "localYRule": "module floors at 0. Each city building needs a seated terrain profile.",
        "modules": records,
        "resolvedCityIntersections": excluded,
        "cityCraterInferred": {"localCentreXZ": [0, 0], "radiusM": 300, "floorBelowRimM": 25},
        "cityDockingBays": cuts,
        "arenaDiagnostics": {
            "localTrackCentreXZ": [0, 0],
            "trackLengthM": 900,
            "trackWidthM": 70,
            "inferredCanyonLWD_M": [1100, 200, [25, 35]],
        },
        "anakinHome": {
            "prim": "/EspaQuarters/AnakinHome",
            "localThresholdXZ": [0, 0],
            "localLayoutYaw": hero["yawDegrees"],
            "includesPhysicalInterior": True,
            "rawHeroBoundsXYZ": HOME,
        },
    }
    (output_dir / "footprints.json").write_text(
        json.dumps(receipt, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    print({m: (len(r["instances"]), r["foundationXZBounds"]) for m, r in records.items()})
    print(f"City instances culled at relocated quarters: {len(excluded)}. Dock cuts pending: {len(cuts)}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output_dir", type=Path)
    args = parser.parse_args()
    create_layout(args.master.resolve(), args.output_dir.resolve())
