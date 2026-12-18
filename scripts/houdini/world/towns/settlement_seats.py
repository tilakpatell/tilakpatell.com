"""Write split A diagnostic seats from Land's native chart foundation samples.

Run with ordinary Python and usd-core:
    python -B settlement_seats.py --master <tatooine-master> --output <fresh-directory>
"""

import argparse
import csv
from collections import defaultdict
from math import isclose, isfinite
import os
from pathlib import Path

from pxr import Gf, Usd, UsdGeom, Vt

from settlement_kits import (
    DEFAULT_STAGE, RESEAT, TOWNS, audit_report, fitted_kit, footprint, read_json, sha256, write_json,
)


WORK = Path("landmarks/work/mgr-landmarks/settlements")
LAND = Path("land/work/mgr-land-outliers/v001")
TOLERANCE_M = 0.001


def stations(path):
    by_town = defaultdict(dict)
    with path.open(newline="", encoding="utf-8") as source:
        for row in csv.DictReader(source):
            town = row["module"]
            if town in TOWNS:
                index = int(row["sourceIndex"])
                if index in by_town[town]:
                    raise ValueError(f"Duplicate station: {town}/{index}")
                samples = {key: float(value) for key, value in row.items()
                           if key not in {"module", "sourceIndex", "asset"}}
                if not all(map(isfinite, samples.values())) or samples["sampleCount"] != 9:
                    raise ValueError(f"Invalid samples: {town}/{index}")
                by_town[town][index] = {"asset": row["asset"], **samples}
    return by_town


def validated_positions(town, evidence, sampled, land_cut):
    x, z = evidence["v4XZ_M"]
    items = evidence["buildingsAndProps"]
    if set(sampled) != set(range(len(items))) or len(items) != evidence["instanceCount"]:
        raise ValueError(f"{town}: geometry and station indices differ")
    patch_lo, patch_hi = land_cut["patchXZ"]
    request_lo, request_hi = land_cut["requestedXZ"]
    positions, split_deltas, grade_spreads = [], [], []
    for index, item in enumerate(items):
        row = sampled[index]
        local_x, local_y, local_z = item["xyzM"]
        bottom = item["bottomEnvelopeXYZ_M"]
        bottom_y = min(point[1] for point in bottom)
        chart_xz = (x + local_x, z + local_z)
        station_xz = (row["chartX"], row["chartZ"])
        if index != item["index"] or row["asset"] != item["asset"] or not all(
            isclose(a, b, abs_tol=1e-7, rel_tol=0) for a, b in zip(chart_xz, station_xz)
        ):
            raise ValueError(f"{town}/{index}: station identity or chart origin differs")
        for point in [(chart_xz[0], chart_xz[1]), *((x + p[0], z + p[2]) for p in bottom)]:
            if not all(lo <= v <= hi for lo, v, hi in zip(patch_lo, point, patch_hi)):
                raise ValueError(f"{town}/{index}: station geometry extends beyond the owned patch")
        for corner in bottom:
            if not all(lo - 1e-7 <= v <= hi + 1e-7 for lo, v, hi in
                       zip(request_lo, (x + corner[0], z + corner[2]), request_hi)):
                raise ValueError(f"{town}/{index}: footprint extends beyond Land's sampled request")
        minimum, maximum = row["sampleMinY"], row["sampleMaxY"]
        for split in ("A", "B"):
            ground_y = row[f"chartY_{split}"]
            if not minimum <= ground_y <= maximum or not isclose(
                row[f"feetPlaneY_{split}"] + bottom_y, ground_y, abs_tol=1e-7, rel_tol=0
            ):
                raise ValueError(f"{town}/{index}: centre height or bottom envelope differs")
        positions.append(Gf.Vec3f(local_x, local_y + row["feetPlaneY_A"], local_z))
        split_deltas.append(abs(row["chartY_A"] - row["chartY_B"]))
        grade_spreads.append(maximum - minimum)
    return Vt.Vec3fArray(positions), max(split_deltas), max(grade_spreads)


def publish(master, output, town, sampled, patch_report):
    source_dir = master / WORK / "v001"
    v1 = source_dir / f"{town}.usda"
    evidence_path = source_dir / f"{town}-footprints.json"
    evidence = read_json(evidence_path)
    original_proof = WORK / "verify-v001" / evidence_path.name
    prior = read_json(master / original_proof)
    for key in ("buildingsAndProps", "v4XZ_M"):
        if prior[key] != evidence[key]:
            raise ValueError(f"{town}: published geometry differs from Land's sampled geometry")
    original_key = str(original_proof).replace("/", "\\")
    if patch_report["inputs"][original_key] != sha256(master / original_proof):
        raise ValueError(f"{town}: sampled geometry hash differs")
    if evidence["layerSha256"] != sha256(v1) or evidence["sourceSha256"] != sha256(master / evidence["source"]):
        raise ValueError(f"{town}: source geometry hash differs")
    cut = patch_report["cuts"]["outer" if town == "freetown" else "inner"]
    land_cut = cut["areaWindows"][town]
    positions, split_delta, grade_spread = validated_positions(town, evidence, sampled, land_cut)

    x, z = evidence["v4XZ_M"]
    layer = output / f"{town}-chart-split-A.usda"
    stage = Usd.Stage.CreateNew(str(layer))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, f"/{town}")
    root.GetPrim().SetDocumentation("Flat chart diagnostic on the native Land split A. Fine-ground contact unverified.")
    root.GetPrim().GetReferences().AddReference(Path(os.path.relpath(v1, output)).as_posix(), root.GetPath())
    root.AddTranslateOp().Set(Gf.Vec3d(x, 0.0, z))
    stage.SetDefaultPrim(root.GetPrim())
    kit = UsdGeom.PointInstancer(stage.GetPrimAtPath(evidence["kitPrim"]))
    kit.GetPositionsAttr().Set(positions)
    extent = kit.ComputeExtentAtTime(Usd.TimeCode.Default(), Usd.TimeCode.Default())
    kit.CreateExtentAttr().Set(extent)
    stage.GetRootLayer().Save()

    reopened = Usd.Stage.Open(str(layer))
    kit, targets, indices, cache = fitted_kit(reopened, evidence["kitPrim"])
    bounds = cache.ComputePointInstanceWorldBounds(kit, list(range(len(indices))))
    residuals = [abs(min(point[1] for point in footprint(bound)) - sampled[i]["chartY_A"])
                 for i, bound in enumerate(bounds)]
    if (kit.GetPositionsAttr().Get() != positions or len(targets) != evidence["prototypes"]
            or len(indices) != evidence["instanceCount"] or max(residuals) > TOLERANCE_M):
        raise ValueError(f"{town}: diagnostic USD differs from the checked stations")
    return {
        "layer": layer.name,
        "sha256": sha256(layer),
        "kitPrim": evidence["kitPrim"],
        "v4XZ_M": [x, z],
        "nativeCellM": cut["sourceCellM"],
        "ownedPatchXZ_M": land_cut["patchXZ"],
        "instanceCount": len(indices),
        "maxCenterResidualM": max(residuals),
        "maxOriginSplitDifferenceM": split_delta,
        "maxSampleGradeSpreadM": grade_spread,
        "sourceProofSha256": sha256(evidence_path),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--master", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    master, output = args.master.resolve(), args.output.resolve()
    patch = read_json(master / LAND / "patch-report.json")
    inputs = master / LAND / "foundation-stations.csv"
    if sha256(inputs) != patch["products"][inputs.name]:
        raise ValueError("Land station hash differs from its patch report")
    sampled = stations(inputs)
    output.mkdir(parents=True, exist_ok=False)
    towns = {name: publish(master, output, name, sampled[name], patch) for name in TOWNS}
    write_json(output / "diagnostic-seats.json", {
        "status": "native_ground_diagnostic",
        "diagonal": "Split A, southwest–northeast, native quad corners 0–2",
        "frame": "flat chart in metres, Y up, X east, Z south",
        "stationPath": (LAND / inputs.name).as_posix(),
        "stationSha256": sha256(inputs),
        "centerToleranceM": TOLERANCE_M,
        "instanceCount": sum(town["instanceCount"] for town in towns.values()),
        "towns": towns,
    })
    records = read_json(master / RESEAT)["rows"]
    write_json(output / "places-audit.json", audit_report(master, master / DEFAULT_STAGE, records))


if __name__ == "__main__":
    main()
