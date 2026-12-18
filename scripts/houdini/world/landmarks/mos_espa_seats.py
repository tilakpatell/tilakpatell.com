"""Replay Land stations into a flat Mos Espa diagnostic. Run with --help."""
import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdUtils, Vt

from mos_espa_layout import add_ref, asset_path, read_json, sha256
from mos_espa_verify import casts


ROOT = "/World/EspaDiagnostic"
POSITION_TOLERANCE_M = 0.001


def load_stations(path):
    result = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            key = row["module"], int(row["sourceIndex"])
            if key in result:
                raise ValueError(f"Duplicate Land station {key}")
            result[key] = row
    return result


def match_station(row, module, stations, split):
    key = module["placeId"], row["sourceIndex"]
    station = stations[key]
    xz = [float(station[key]) for key in ("chartX", "chartZ")]
    expected = [anchor + local for anchor, local in zip(module["v4WorldXZ"], row["localOriginXZ"])]
    xz_matches = np.allclose(xz, expected, atol=POSITION_TOLERANCE_M, rtol=0)
    if station["asset"] != row["sourceAsset"] or not xz_matches:
        raise ValueError(f"Station does not match the footprint: {key}")
    y = float(station["feetPlaneY_" + split])
    lower, upper = (float(station[k]) for k in ("sampleMinY", "sampleMaxY"))
    sample_count = int(station["sampleCount"])
    if not all(map(math.isfinite, (y, lower, upper))) or upper < lower or sample_count < 9:
        raise ValueError(f"Incomplete Land support for: {key}")
    return station, (xz[0], y, xz[1])


def verify(stage, source, manifest, measurements):
    errors = stage.GetCompositionErrors()
    if errors:
        raise RuntimeError(str(errors))
    old = Usd.Stage.Open(str(source))
    cache = UsdGeom.XformCache()
    for name, info in manifest.items():
        new_kit = UsdGeom.PointInstancer.Get(stage, f"{ROOT}/{name}/Kit")
        old_kit = UsdGeom.PointInstancer.Get(old, info["prim"] + "/Kit")
        for getter in ("GetIdsAttr", "GetOrientationsfAttr", "GetProtoIndicesAttr", "GetInvisibleIdsAttr"):
            assert getattr(old_kit, getter)().Get() == getattr(new_kit, getter)().Get(), getter
        assert all(stage.GetPrimAtPath(p) for p in new_kit.GetPrototypesRel().GetTargets())
        assert np.allclose(
            np.array(new_kit.GetPositionsAttr().Get()) + np.array(info["chartOriginXYZ"]),
            [measurements[name][i] for i in new_kit.GetIdsAttr().Get()],
            atol=POSITION_TOLERANCE_M,
            rtol=0,
        )
        if "heroId" in info:
            hero = stage.GetPrimAtPath(f"{ROOT}/{name}/AnakinHome")
            origin = cache.GetLocalToWorldTransform(hero).ExtractTranslation()
            assert np.allclose(origin, measurements[name][info["heroId"]], atol=POSITION_TOLERANCE_M, rtol=0)
            floor = cache.GetLocalToWorldTransform(hero).Transform(Gf.Vec3d(0, 0.08, 0))
            info["heroChartThresholdFloorXYZ"] = list(floor)


def measure_door_grade(stage, split, hero_station):
    mesh = UsdGeom.Mesh.Get(stage, "/World/Land/W001Outliers/inner")
    points = np.array(mesh.GetPointsAttr().Get(), dtype=np.float64)
    indices = np.array(mesh.GetFaceVertexIndicesAttr().Get()).reshape(-1, 4)
    quads = points[indices]
    order = np.lexsort((quads[:, :, 0], -quads[:, :, 2]))
    quads = np.take_along_axis(quads, order[:, :, None], axis=1)
    # Land's first diagonal joins low east/low north to high east/high north.
    diagonal = [[0, 1, 3], [0, 3, 2]] if split == "A" else [[0, 1, 2], [1, 3, 2]]
    triangles = quads[:, diagonal].reshape(-1, 3, 3)
    cache = UsdGeom.XformCache()
    assert cache.GetLocalToWorldTransform(mesh.GetPrim()) == Gf.Matrix4d(1)
    hero = stage.GetPrimAtPath(f"{ROOT}/EspaQuarters/AnakinHome")
    matrix = cache.GetLocalToWorldTransform(hero)
    # Sample the actual composed patch up to 4 m either side of street throat.
    witness = [(0.0, 0.0)]
    witness += [(float(x), float(z)) for x in (-0.36, 0, 0.36) for z in np.linspace(-4, 4, 81)]
    floor = np.array([matrix.Transform(Gf.Vec3d(x, 0.08, z)) for x, z in witness])
    above = floor + [0, 10, 0]
    hits = casts(above, [[0, -20, 0]] * len(above), [(str(mesh.GetPath()), triangles)])
    if len(hits) != len(witness):
        raise ValueError("Missing Land surface on the hero door route")
    residuals = np.full(len(witness), np.nan)
    for i, _, t in hits:
        residuals[i] = -10 + 20 * t
    if not np.isfinite(residuals).all():
        raise ValueError("Duplicated Land surface hit or missing door station")
    measured_terrain_y = float(floor[0, 1] - residuals[0])
    csv_station_y = float(hero_station["chartY_" + split])
    if abs(measured_terrain_y - csv_station_y) > POSITION_TOLERANCE_M:
        raise ValueError("Hero datum disagrees with the reopened Land patch")
    return {
        "surface": str(mesh.GetPath()),
        "samples": len(witness),
        "sampleWidthM": 0.72,
        "sampleDistanceEitherSideM": 4,
        "thresholdTerrainChartY": measured_terrain_y,
        "thresholdFloorMinusTerrainM": float(residuals[0]),
        "floorPlaneMinusGroundRangeM": [float(residuals.min()), float(residuals.max())],
        "classifier": "native split replay against the nominal threshold plane",
    }


def create_seats(layout, stations_path, output, split, chart_patch=None, backdrop=None):
    if output == layout.parent:
        raise ValueError("Write the seating rehearsal to a directory separate from the source layout")
    if bool(chart_patch) != bool(backdrop):
        raise ValueError("Provide both the flat Land patch and its native backdrop")
    footprints_path = layout.with_name("footprints.json")
    footprints = read_json(footprints_path)
    stations = load_stations(stations_path)
    output.mkdir(parents=True, exist_ok=True)
    path = output / "espa-seats.usda"
    layer = Sdf.Layer.FindOrOpen(str(path)) if path.exists() else Sdf.Layer.CreateNew(str(path))
    layer.Clear()
    stage = Usd.Stage.Open(layer)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.Xform.Define(stage, ROOT).GetPrim().SetCustomDataByKey(
        "registrationStatus", "flat chart rehearsal / close contact pending"
    )
    manifest, measurements = {}, {}
    for name, module in footprints["modules"].items():
        module_root = UsdGeom.Xform.Define(stage, f"{ROOT}/{name}")
        add_ref(module_root.GetPrim(), path, layout, module["prim"])
        kit = UsdGeom.PointInstancer.Get(stage, module_root.GetPath().AppendChild("Kit"))
        ids = kit.GetIdsAttr().Get()
        rows = {row["sourceIndex"]: row for row in module["instances"]}
        matched = {i: match_station(row, module, stations, split) for i, row in rows.items()}
        measurements[name] = {i: xyz for i, (_, xyz) in matched.items()}
        origin_x, origin_z = module["v4WorldXZ"]
        module_root.AddTranslateOp().Set(Gf.Vec3d(origin_x, 0, origin_z))
        kit.GetPositionsAttr().Set(Vt.Vec3fArray([
            Gf.Vec3f(x - origin_x, y, z - origin_z)
            for x, y, z in (measurements[name][i] for i in ids)
        ]))
        info = {"prim": module["prim"], "chartOriginXYZ": [origin_x, 0, origin_z], "rows": len(matched)}
        hidden = list(kit.GetInvisibleIdsAttr().Get() or [])
        info["hiddenDockingIds"] = hidden
        spread = []
        split_differences = []
        for i, (station, _) in matched.items():
            if i not in hidden:
                span = float(station["sampleMaxY"]) - float(station["sampleMinY"])
                spread.append((span, i))
                split_differences.append(abs(float(station["chartY_A"]) - float(station["chartY_B"])))
        spread.sort()
        info["visibleFootprintSpreadM"] = {
            "median": float(np.median([s for s, _ in spread])),
            "p95": float(np.percentile([s for s, _ in spread], 95)),
            "maximum": spread[-1][0],
            "maximumSourceIndex": spread[-1][1],
        }
        info["visibleMaxABDifferenceM"] = max(split_differences)
        separate = rows.keys() - set(ids)
        if separate:
            hero_id, = separate
            assert rows[hero_id]["sourceRole"] == "landmark"
            info["heroId"] = hero_id
            station, (_, seat_y, _) = matched[hero_id]
            info["heroNativeStation"] = station
            hero = UsdGeom.Xform.Get(stage, module_root.GetPath().AppendChild("AnakinHome"))
            hero.AddTranslateOp(opSuffix="landStation").Set(Gf.Vec3d(0, seat_y, 0))
            # The seat translates in the module axes, before the inherited yaw.
            ops = hero.GetOrderedXformOps()
            hero.SetXformOpOrder([ops[-1], *ops[:-1]])
        manifest[name] = info
    layer.Save()
    assembly = path
    if chart_patch:
        assembly = output / "espa-chart.usda"
        chart_layer = (
            Sdf.Layer.FindOrOpen(str(assembly)) if assembly.exists()
            else Sdf.Layer.CreateNew(str(assembly))
        )
        chart_layer.Clear()
        chart_layer.subLayerPaths = [asset_path(assembly, p) for p in (path, chart_patch, backdrop)]
        chart_layer.Save()
    composed = Usd.Stage.Open(str(assembly))
    verify(composed, layout, manifest, measurements)
    if chart_patch:
        assert all("sphere.usdc" != Path(dep.realPath).name for dep in composed.GetUsedLayers())
        quarters = manifest["EspaQuarters"]
        quarters["heroDoorGrade"] = measure_door_grade(composed, split, quarters["heroNativeStation"])
    layers, assets, unresolved = UsdUtils.ComputeAllDependencies(str(assembly))
    if unresolved:
        raise ValueError(f"Unresolved assembly dependencies: {unresolved}")
    layout_stage = Usd.Stage.Open(str(layout))
    layout_layers = [Path(p.realPath) for p in layout_stage.GetLayerStack(includeSessionLayers=False)]
    products = [*layout_layers, footprints_path, stations_path, path]
    if chart_patch:
        products.extend((assembly, chart_patch, backdrop))
    receipt = {
        "coordinateFrame": "unbent chart metres, X east, Y radial, Z south",
        "stationSplit": split,
        "moduleRoot": ROOT,
        "moduleRecords": manifest,
        "foreignCsvRows": len(stations) - sum(len(m) for m in measurements.values()),
        "compositionLayers": len(layers),
        "resolvedAssets": len(assets),
        "sha256": {p.as_posix(): sha256(p) for p in products},
        "layoutSourceSha256": footprints.get("sourceSha256", {}),
        "holds": ["fine grade and door contact", "docking bay, crater and arena cuts", "bent stage closure"],
    }
    (output / "seats-readback.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(f"{assembly}: verified {sum(len(m) for m in measurements.values())} {split} stations")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("layout", type=Path)
    parser.add_argument("stations", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--split", choices=["A", "B"], required=True)
    parser.add_argument("--chart-patch", type=Path)
    parser.add_argument("--backdrop", type=Path)
    args = parser.parse_args()
    create_seats(
        args.layout.resolve(), args.stations.resolve(), args.output.resolve(), args.split,
        args.chart_patch.resolve() if args.chart_patch else None,
        args.backdrop.resolve() if args.backdrop else None,
    )
