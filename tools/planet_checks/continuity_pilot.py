"""Independently audit immutable P0a Houdini pilot outputs."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import map_coordinates

from continuity_registration import FRAMES, direction, direction_of, latlon

RADIUS = 5232500.0
CELL = 250.0
CORE = slice(64, 384)
SHAPE = (448, 448)
CASES = {"face0-face5": (27.688, 45.0), "face5-sand-rock": (-4.07, 55.91)}
INPUTS = {"prepared.npz", "prepared.json", "solved.npz", "solved.json", "drainage.npz", "audit.json"}
SNAPSHOTS = {"landform.py", "backdrop.py", "causes.py", "cube.py", "geo.py", "noise.py", "places.py",
             "planet.json", "tatooine_region.py", "terrain_lib.py", "pilot.py"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def load(path):
    with np.load(path, allow_pickle=False) as arrays:
        data = {name: arrays[name] for name in arrays.files}
    if any(not np.all(np.isfinite(values)) for values in data.values()):
        raise ValueError(f"Nonfinite array in {path}")
    return data


def frame(lat, lon):
    up = direction(lat, lon)
    east = np.array([-np.sin(np.radians(lon)), 0.0, -np.cos(np.radians(lon))])
    return up, east, np.cross(up, east)


def directions(east, north, chart):
    up, e, n = chart
    x, y = np.meshgrid(east, north)
    arc = np.hypot(x, y) / RADIUS
    return np.cos(arc)[..., None] * up + (
        x[..., None] * e + y[..., None] * n) * np.sinc(arc / np.pi)[..., None] / RADIUS


def chart_xy(vec, chart):
    up, east, north = chart
    arc = np.arctan2(np.linalg.norm(np.cross(up, vec)), float(up @ vec))
    return np.array([vec @ east, vec @ north]) * RADIUS / np.sinc(arc / np.pi)


def area_km2(half_m):
    coordinate, weight = np.polynomial.legendre.leggauss(12)
    arc = np.hypot(coordinate[:, None], coordinate[None, :]) * half_m / RADIUS
    return float(weight @ np.sinc(arc / np.pi) @ weight * (half_m / 1000) ** 2)


def describe(values):
    return dict(min=float(values.min()), median=float(np.median(values)), max=float(values.max()),
                nonzero=int(np.count_nonzero(values)))


def sample(array, j, i):
    j, i = np.broadcast_arrays(np.asarray(j, dtype=float), np.asarray(i, dtype=float))
    row = np.clip(j.astype(int), 0, array.shape[0] - 2)
    col = np.clip(i.astype(int), 0, array.shape[1] - 2)
    dy, dx = np.clip(j - row, 0, 1), np.clip(i - col, 0, 1)
    if array.ndim == 3:
        dy, dx = dy[..., None], dx[..., None]
    return ((1 - dy) * ((1 - dx) * array[row, col] + dx * array[row, col + 1]) +
            dy * ((1 - dx) * array[row + 1, col] + dx * array[row + 1, col + 1]))


def raw_parent(heights, masks, faces, st):
    side = heights.shape[1]
    ij = (st + 1) * side / 2 - 0.5
    h = np.empty(faces.shape)
    m = np.empty((*faces.shape, masks.shape[-1]))
    for face in np.unique(faces):
        on_face = faces == face
        x, y = ij[on_face].T
        x0, x1 = max(int(x.min()) - 14, 0), min(int(x.max()) + 16, side)
        y0, y1 = max(int(y.min()) - 14, 0), min(int(y.max()) + 16, side)
        h[on_face] = map_coordinates(heights[face, y0:y1, x0:x1].astype(float),
                                     [y - y0, x - x0], order=3, mode="nearest")
        m[on_face] = sample(masks[face], y, x) / 255
    return h, m


def transform_rmse(value, reference):
    transforms = {"direct": value, "transpose": value.T, "flipNorth": value[::-1],
                  "flipEast": value[:, ::-1]}
    for label, axis, step in (("shiftN", 0, 1), ("shiftS", 0, -1), ("shiftE", 1, 1), ("shiftW", 1, -1)):
        transforms[label] = np.roll(value, step, axis)
    return {key: float(np.sqrt(np.mean((candidate[CORE, CORE] - reference[CORE, CORE]) ** 2)))
            for key, candidate in transforms.items()}


def audit_drainage(h, hydro):
    filled, area, receiver = (hydro[key] for key in (
        "post_filled_height_m", "post_drained_m2", "post_receiver"))
    if any(a.shape != SHAPE for a in (filled, area, receiver)) or receiver.dtype.kind not in "iu":
        raise ValueError("Drainage dimensions or receiver encoding differ")
    flat = receiver.ravel()
    if flat.min() < -1 or flat.max() >= flat.size:
        raise ValueError("Receiver index outside its physical chart")
    source = np.flatnonzero(flat >= 0)
    target = flat[source]
    sy, sx = np.unravel_index(source, SHAPE)
    ty, tx = np.unravel_index(target, SHAPE)
    far = np.maximum(abs(sy - ty), abs(sx - tx))
    # After doubling at least grid-size links, only cycles retain a receiver.
    links = np.r_[flat, -1]
    for _ in range(flat.size.bit_length()):
        links = links[links]
    return dict(uphillFilledReceivers=int(np.count_nonzero(
                    filled.ravel()[target] > filled.ravel()[source])),
                uphillRawReceivers=int(np.count_nonzero(h.ravel()[target] > h.ravel()[source])),
                belowRawFilledCount=int(np.count_nonzero(filled < h - 0.001)),
                nonadjacentReceivers=int(np.count_nonzero(far != 1)),
                receiverCyclesOrFeeds=int(np.count_nonzero(links[:-1] >= 0)),
                nonIncreasingAreaReceivers=int(np.count_nonzero(area.ravel()[target] <= area.ravel()[source])),
                negativeOrEmptyArea=int(np.count_nonzero(area <= 0)),
                receivers=int(source.size), outletCount=int(flat.size - source.size),
                drainedSquareMetres=describe(area[CORE, CORE]),
                maxFillDepthM=float(np.max(filled - h)))


def audit_case(path, lat, lon, raw_h, raw_m, channels, wind_step):
    pn, sn, dn = (path / name for name in ("prepared.npz", "solved.npz", "drainage.npz"))
    p_meta, s_meta, a_meta = (read(path / name) for name in ("prepared.json", "solved.json", "audit.json"))
    p, s, hyd = (load(file) for file in (pn, sn, dn))
    grid = p_meta["chart"]
    before, after, delta = p["height_before_m"], s["height_after_m"], s["height_delta_m"]
    expected = (np.arange(SHAPE[0]) + 0.5 - SHAPE[0] / 2) * CELL
    east, north = p["east_m"], p["north_m"]
    if not (np.array_equal(east, expected) and np.array_equal(north, expected) and
            grid["core_slice"] == [CORE.start, CORE.stop] and grid["halo_cells"] == CORE.start and
            p_meta["radius_m"] == RADIUS and grid["metres_per_sample"] == CELL and
            grid["height_datum"] == "published v002 radial metres" and
            grid["sample_convention"] == "cell centre" and grid["axis_order"] == "north row, east column" and
            grid["lat_deg"] == lat and grid["lon_deg"] == lon and grid["source_face_cells"] == 4096 and
            p_meta["seed"] == s_meta["seed"] == 1977 and s_meta["iterations"] == 15 and
            s_meta["operator"] == "heightfield_erode::3.0"):
        raise ValueError(f"Unrecognized pilot geometry or recipe from {path}")
    if not (sha256(pn) == p_meta["prepared_sha256"] == s_meta["prepared_sha256"] and
            sha256(sn) == s_meta["solved_sha256"] and
            sha256(dn) == a_meta["hydrology"]["drainage_sha256"]):
        raise ValueError(f"Stage hash handoff does not agree in {path}")
    if any(a.shape != SHAPE for a in (before, after, delta, p["face"], p["face_s"], p["face_t"])):
        raise ValueError(f"Unrecognized grid dimensions in {path}")
    chart = frame(lat, lon)
    dirs = directions(east, north, chart)
    scores = dirs @ FRAMES[:, 0].T
    faces = np.argmax(scores, axis=-1)
    bases = FRAMES[faces]
    cos = np.einsum("...c,...c->...", bases[..., 0, :], dirs)
    st = 4 / np.pi * np.arctan(np.einsum("...ac,...c->...a", bases[..., 1:, :], dirs) / cos[..., None])
    transform_error = np.max(abs(st - np.stack([p["face_s"], p["face_t"]], axis=-1)))
    source_height, source_masks = raw_parent(raw_h, raw_m, faces, st)
    height_residual = abs(source_height - p["parent_height_m"])
    mask_residual = abs(source_masks - p["pre_parent_masks"])
    lat_lon_seam = latlon(dirs[:, SHAPE[1] // 2 - 1:SHAPE[1] // 2 + 1, :])
    dx = np.linalg.norm(np.diff(dirs, axis=1), axis=-1)
    spacing = 2 * RADIUS * np.arcsin(dx / 2)
    core = delta[CORE, CORE]
    dh = np.diff(after[CORE, :], axis=1)
    split = SHAPE[1] // 2 - 1
    jump = dh[:, split]
    slope_change = abs(jump - np.mean(dh[:, [split - 1, split + 1]], axis=1))
    comparison = abs(dh[:, split - 1] - dh[:, split + 1])
    row = int(np.argmax(slope_change))
    fields = sorted(key for key in s if key.startswith("houdini_"))
    water_sediment = {key: describe(s[key][CORE, CORE]) for key in fields
                      if any(term in key.lower() for term in ("water", "sediment", "flow", "debris", "erosion", "deposit"))}
    post_flow = audit_drainage(after, hyd)
    dn, de = np.gradient(after, CELL)
    slope = np.degrees(np.arctan(np.hypot(de, dn)))
    slope_error = abs(slope - s["post_slope_degrees"])
    mask = p["pre_ground"]
    if mask.shape != (*SHAPE, len(p_meta["ground_channels"])):
        raise ValueError(f"Unrecognized pre-solve ground channels in {path}")
    failures = {
        "chartFaceMismatches": int(np.count_nonzero(faces != p["face"])),
        "chartCoordinatesBeyondFloat32": int(transform_error > 2e-7),
        "heightDeltaMismatch": int(np.count_nonzero(abs((after - before) - delta) > 0.001)),
        "solverHeightReadbackMismatch": int(np.count_nonzero(s["houdini_height"] != after)),
        "postSlopeMismatch": int(np.count_nonzero(slope_error > 1e-4)),
        "preGroundOutsideUnitRange": int(np.count_nonzero((mask < -1e-6) | (mask > 1.000001))),
        "parentHeightMismatch": int(np.count_nonzero(height_residual > 0.001)),
        "parentMasksMismatch": int(np.count_nonzero(mask_residual > 1e-6)),
        "negativeScalarFlowOrSediment": sum(int(np.count_nonzero(s[key] < 0))
                                            for key in ("houdini_flow", "houdini_sediment")),
        "noCoreChangeAboveOneMillimetre": int(not np.any(abs(core) > 0.001)),
        **{key: post_flow[key] for key in ("uphillFilledReceivers", "belowRawFilledCount",
                "nonadjacentReceivers", "receiverCyclesOrFeeds", "nonIncreasingAreaReceivers", "negativeOrEmptyArea")},
    }
    if path.name == "face0-face5":
        failures["wrongCoreFaceSpan"] = int(set(np.unique(faces[CORE, CORE])) != {0, 5})
    else:
        failures["wrongCoreFaceSpan"] = int(set(np.unique(faces[CORE, CORE])) != {5})
    stages = {"parentM": p["parent_height_m"], "proceduralM": before,
              "sopRawM": after, "d8FilledM": hyd["post_filled_height_m"]}
    extremes = {}
    for key, difference in (("proceduralMinusParent", before - stages["parentM"]),
                            ("sopMinusProcedural", delta), ("d8Fill", stages["d8FilledM"] - after)):
        core_values = difference[CORE, CORE]
        extremes[key] = []
        for extreme in (np.argmin, np.argmax):
            index = tuple(int(k) + CORE.start for k in np.unravel_index(extreme(core_values), core_values.shape))
            extremes[key].append(dict(gridJI=list(index), latLonDeg=latlon(dirs[index]).tolist(),
                                       deltaM=float(difference[index]), **{k: float(v[index]) for k, v in stages.items()}))
    speed = (source_masks[..., 5:7] * 255 - 128) * wind_step
    result = dict(failures=failures, radiusM=RADIUS, datum=grid["height_datum"], seed=p_meta["seed"],
                  houdiniBuild=s_meta["houdini_build"], spacingEastM=describe(spacing),
                  coreAreaKm2=area_km2(CELL * (CORE.stop - CORE.start) / 2),
                  chartMaxResidualST=float(transform_error), nativeSolverLayers=fields,
                  rawRegistration=dict(maxHeightResidualM=float(height_residual.max()),
                      maxMaskResidualByChannel=dict(zip(channels, np.max(mask_residual, axis=(0, 1)).tolist())),
                      parentHeightTransformRmseM=transform_rmse(source_height, stages["parentM"]),
                      sopHeightTransformRmseM=transform_rmse(before, after),
                      windEastMps=describe(speed[CORE, CORE, 0]), windNorthMps=describe(speed[CORE, CORE, 1])),
                  nativeStreams=water_sediment, coreDeltaM=describe(core),
                  coreAbsDeltaP95M=float(np.percentile(abs(core), 95)),
                  chartCoreSignedDeltaVolumeM3=float(np.sum(core, dtype=float) * CELL ** 2),
                  chartCoreRaisedVolumeM3=float(np.sum(np.maximum(core, 0), dtype=float) * CELL ** 2),
                  chartCoreLoweredVolumeM3=float(np.sum(np.maximum(-core, 0), dtype=float) * CELL ** 2),
                  erosionMask=describe(s["houdini_mask"][CORE, CORE]), stageExtrema=extremes,
                  postSlopeMaxResidualDeg=float(slope_error.max()),
                  coreChangesAbove1mm=int(np.count_nonzero(abs(core) > 0.001)),
                  haloDeltaRangeM=[float(delta.min()), float(delta.max())],
                  coreFaces=np.unique(faces[CORE, CORE]).tolist(), drainage=post_flow,
                  crossSplitStencil=dict(maxRelativeDiffFromNeighborSlopeM=float(slope_change[row]),
                    nearbySameSideStepVariationM=describe(comparison),
                    worstAdjacentLatLonDeg=lat_lon_seam[row + CORE.start].tolist(),
                    medianNativeStepM=float(np.median(abs(jump))), maxNativeStepM=float(np.max(abs(jump)))),
                  inputMaskChannels=p_meta["ground_channels"])
    if path.name == "face0-face5":
        result["sharedExtraction"] = compare_extractions(path, p, after)
        failures["sharedExtraction"] = int(not result["sharedExtraction"]["exact"])
    else:
        result["remoteWitnesses"] = []
        for source_i in (480, 512):
            vector = direction_of(5, 1824, source_i, 4096)
            x, y = chart_xy(vector, chart)
            i, j = [int(np.argmin(abs(expected - coord))) for coord in (x, y)]
            fi, fj = (x - east[0]) / CELL, (y - north[0]) / CELL
            result["remoteWitnesses"].append(dict(faceJI=[5, 1824, source_i], latLonDeg=latlon(vector).tolist(),
                chartEastNorthM=[float(x), float(y)], centreErrorM=float(np.hypot(east[i] - x, north[j] - y)),
                gridJI=[j, i], insideCore=CORE.start <= i < CORE.stop and CORE.start <= j < CORE.stop,
                publishedNativeHeightM=float(raw_h[5, 1824, source_i]),
                publishedNativeMaskCodes=dict(zip(channels, raw_m[5, 1824, source_i].tolist())),
                sameCoordinateChartBilinear={k: float(sample(v, fj, fi)) for k, v in stages.items()},
                nearestCentreM={k: float(v[j, i]) for k, v in stages.items()},
                sameCoordinatePreGround=dict(zip(p_meta["ground_channels"], sample(mask, fj, fi).tolist()))))
        failures["remoteWitnessOutsideCore"] = sum(not x["insideCore"] for x in result["remoteWitnesses"])
    return result


def compare_extractions(path, prepared, after):
    west, east = (load(path / f"face{face}-extract.npz") for face in (0, 5))
    common, ix, iy = np.intersect1d(west["east_m"], east["east_m"], return_indices=True)
    exact = bool(len(common) == 16 and
        np.array_equal(west["north_m"], prepared["north_m"][CORE]) and
        np.array_equal(east["north_m"], prepared["north_m"][CORE]))
    residual = {}
    for key in ("height_before_m", "height_after_m", "face", "face_s", "face_t"):
        left, right = west[key][:, ix], east[key][:, iy]
        parent = after if key == "height_after_m" else prepared[key]
        parent_columns = np.searchsorted(prepared["east_m"], common)
        source = parent[CORE, :][:, parent_columns]
        exact &= bool(np.array_equal(left, right) and np.array_equal(left, source))
        residual[key] = float(np.max(abs(left.astype(float) - right))) if common.size else None
    return dict(sharedColumns=len(common), sharedRows=len(west["north_m"]), exact=exact, residual=residual,
                scope="two separate exports from one solve; independent neighbouring solve continuity remains open")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pilot", type=Path)
    parser.add_argument("output", type=Path, help="new JSON path outside the pilot")
    parser.add_argument("--master", type=Path, help="master root; defaults to the pilot's fourth ancestor")
    args = parser.parse_args()
    root, output = args.pilot.resolve(), args.output.resolve()
    if output.is_relative_to(root) or output.suffix.lower() != ".json" or output.exists():
        parser.error("Independent result must use a new .json file outside the producer pilot")
    manifest = read(root / "manifest.json")
    if (manifest["version"], manifest["parent"], manifest["scope"]) != ("pilot-v001", "v002", "isolated solve pilot"):
        raise ValueError("Unexpected pilot version, parent publication or scope")
    required = {f"{case}/{name}" for case in CASES for name in INPUTS}
    required |= {f"face0-face5/face{face}-extract.npz" for face in (0, 5)}
    if not required <= manifest["artifacts"].keys():
        raise ValueError("Incomplete terminal manifest")
    for rel, hashed in manifest["artifacts"].items():
        path = (root / rel).resolve()
        if not path.is_relative_to(root) or sha256(path) != hashed:
            raise ValueError(f"Artifact hash or location mismatch: {rel}")
    inputs = read(root / "inputs.json")
    source_root = args.master.resolve() if args.master else root.parents[3]
    map_root = source_root / "planet/map/v002"
    data_inputs = {"meta.json": map_root / "meta.json", "height.npy": map_root / "planet/height.npy",
                   "masks.npy": map_root / "planet/masks.npy", "flow.npy": source_root / "planet/work/r4096h/flow.npy"}
    if set(inputs) != SNAPSHOTS | set(data_inputs):
        raise ValueError("Incomplete source input records")
    for name, source in data_inputs.items():
        if sha256(source) != inputs[name]["sha256"]:
            raise ValueError(f"Published input fingerprint differs: {name}")
    meta = read(data_inputs["meta.json"])
    heights = np.load(data_inputs["height.npy"], mmap_mode="r", allow_pickle=False)
    masks = np.load(data_inputs["masks.npy"], mmap_mode="r", allow_pickle=False)
    snapshot_count = 0
    for name in sorted(SNAPSHOTS):
        record = inputs[name]
        snapshot = root / "source" / name
        if not snapshot.resolve().is_relative_to(root) or sha256(snapshot) != record["sha256"]:
            raise ValueError(f"Source snapshot hash mismatch: {name}")
        snapshot_count += 1
    cases = {case: audit_case(root / case, lat, lon, heights, masks, meta["masks"]["channels"],
                              meta["masks"]["windStepMS"]) for case, (lat, lon) in CASES.items()}
    failures = sum(sum(case["failures"].values()) for case in cases.values())
    report = dict(version=manifest["version"], parent=manifest["parent"], cases=cases,
                  terminalManifestSha256=sha256(root / "manifest.json"),
                  verifiedArtifacts=len(manifest["artifacts"]), verifiedSourceSnapshots=snapshot_count,
                 verifiedParentFiles=sorted(data_inputs),
                  failedIntegrityMeasurements=failures, isolatedPilotIntegrityPass=failures == 0,
                  pending=["independently solved overlapping tiles and replay determinism",
                           "native water stream, catchment sediment budget and physical rates",
                           "placements, Houdini and site render parity, v003 publication"],
                  missingPostsolveDriverGroups=["bed", "substrate", "seasonal winds", "sand depth",
                                                "albedo", "wear", "physics IDs"])
    output.parent.mkdir(exist_ok=True, parents=True)
    with output.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(report, indent=2, allow_nan=False) + "\n")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
