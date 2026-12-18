"""Compare native regional rasters and published backdrop USD in their common metre chart."""
import argparse
from functools import lru_cache
import itertools
import json
from pathlib import Path

import numpy as np
from pxr import Usd, UsdGeom

from continuity_registration import unit

HEIGHT_GATE = 0.10  # Coincident radial heights: one global encoded metre step.
MASK_GATE = 1 / 255  # One backdrop primvar quantization increment.
NORMAL_SCREEN_DEG = 3.0  # 0.20 m opposing height error over 4 m corresponds to 2.86 degrees.


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache(maxsize=36)
def load(directory, name):
    return np.load(directory / (name + ".npy"), mmap_mode="r")


def metadata(directory):
    values = read_json(directory / "meta.json")
    window = values["window"]
    return np.array([window["x0"], window["z0"]]), float(values["cell"]), int(values["samples"])


def values(directory, field, xy):
    origin, step, samples = metadata(directory)
    index = (xy - origin) / step
    column = np.clip(index[:, 0], 0, samples - 1)
    row = samples - 1 - np.clip(index[:, 1], 0, samples - 1)
    left, top = np.floor(column).astype(np.int32), np.floor(row).astype(np.int32)
    right, bottom = np.minimum(left + 1, samples - 1), np.minimum(top + 1, samples - 1)
    x, y = column - left, row - top
    data = load(directory, field)
    return ((1 - y) * (data[..., top, left] * (1 - x) + data[..., top, right] * x)
            + y * (data[..., bottom, left] * (1 - x) + data[..., bottom, right] * x))


def slopes(directory, xy, span):
    origin, step, samples = metadata(directory)
    maximum = origin + step * (samples - 1)
    gradient = []
    for axis in range(2):
        offset = np.eye(2)[axis] * span
        a = np.maximum(xy - offset, origin)
        b = np.minimum(xy + offset, maximum)
        gradient.append((values(directory, "height", b) - values(directory, "height", a)) /
                        (b[:, axis] - a[:, axis]))
    # x east, y up, stage z = -north.
    return unit(np.stack([-gradient[0], np.ones(len(xy)), gradient[1]], axis=-1))


def measure(difference, xy, gate):
    difference = np.asarray(difference)
    if not (np.all(np.isfinite(difference)) and difference.ndim == 1 and len(xy) == len(difference)):
        raise ValueError("Invalid comparison")
    worst = int(np.argmax(difference))
    return dict(samples=len(xy), gate=gate, overGate=int(np.count_nonzero(difference > gate)),
                median=float(np.median(difference)), p95=float(np.percentile(difference, 95)),
                maximum=float(difference[worst]), worstEastNorthM=xy[worst].tolist())


def norm_angle(left, right):
    return np.degrees(np.arccos(np.clip(np.einsum("ij,ij->i", left, right), -1, 1)))


def compare_rasters(left, right, xy, *, dense_height=False):
    h = (values(left, "height", xy), values(right, "height", xy))
    delta = np.abs(h[0] - h[1])
    result = {"heightM": measure(delta, xy, HEIGHT_GATE)}
    worst = np.argmax(delta)
    result["heightM"]["valuesM"] = [float(value[worst]) for value in h]
    stride = 8 if dense_height else 1
    sample = xy[::stride]
    result["normalDeg"] = measure(norm_angle(slopes(left, sample, 4), slopes(right, sample, 4)),
                                  sample, NORMAL_SCREEN_DEG)
    common = set(read_json(left / "meta.json")["files"]) & set(read_json(right / "meta.json")["files"])
    for field in sorted(common - {"height"}):
        diff = abs(values(left, field, sample) - values(right, field, sample))
        # Preserve an unscaled numeric comparison for wind and report the two-component vector norm.
        if diff.ndim > 1:
            diff = np.linalg.norm(diff, axis=0)
        result[field] = measure(diff, sample, 0.25 if field == "wind" else MASK_GATE)
    return result


def points_on_edge(axis, start, size, side, step):
    along = np.arange(0, size + 0.01, step)
    out = np.broadcast_to(start, (len(along), 2)).copy()
    out[:, axis] += size if side > 0 else 0
    out[:, 1 - axis] += along
    return out


def region_raster(region):
    meta = read_json(region / "meta.json")
    layout = meta["tiles"]
    core = float(layout["core"])
    start = np.array([meta["window"]["x0"], meta["window"]["z0"]], dtype=float)
    shape = np.array([layout["nx"], layout["nz"]])
    tile = lambda i, j: region / "tiles" / f"t_{i}_{j}"
    joined = []
    for i, j in itertools.product(range(shape[0]), range(shape[1])):
        for axis in range(2):
            other = np.array([i, j]) + np.eye(2, dtype=int)[axis]
            if other[axis] >= shape[axis]:
                continue
            a, b = tile(i, j), tile(*other)
            xy = points_on_edge(axis, start + [i * core, j * core], core, 1, float(meta["cell"]))
            joined.append(dict(tiles=[a.name, b.name], **compare_rasters(a, b, xy, dense_height=True)))
    details = []
    for place in meta["places"]:
        detail = region / "places" / place["id"]
        origin, step, count = metadata(detail)
        size = step * (count - 1)
        for axis, side in itertools.product(range(2), (-1, 1)):
            xy = points_on_edge(axis, origin, size, side, 16)
            parent = np.minimum(np.floor((xy - start) / core).astype(int), shape - 1)
            for i, j in sorted(set(map(tuple, parent))):
                if min(i, j) < 0 or i >= shape[0] or j >= shape[1]:
                    continue
                probes = xy[np.all(parent == [i, j], axis=1)]
                details.append(dict(place=detail.name, parent=tile(i, j).name, axis=axis, side=side,
                                    **compare_rasters(detail, tile(i, j), probes)))
    overlaps = []
    for a_spec, b_spec in itertools.combinations(meta["places"], 2):
        a, b = (region / "places" / spec["id"] for spec in (a_spec, b_spec))
        a0, da, na = metadata(a)
        b0, db, nb = metadata(b)
        lo = np.maximum(a0, b0)
        hi = np.minimum(a0 + da * (na - 1), b0 + db * (nb - 1))
        if np.any(hi < lo):
            continue
        xy = np.stack(np.meshgrid(*(np.arange(p, q + .01, 16) for p, q in zip(lo, hi))), -1).reshape(-1, 2)
        overlaps.append(dict(places=[a.name, b.name], bounds=[lo.tolist(), hi.tolist()],
                             **compare_rasters(a, b, xy)))
    return joined, details, overlaps


def boundary_mesh(stage_path, extent, want, prim_paths=None):
    stage = Usd.Stage.Open(str(stage_path), load=Usd.Stage.LoadNone)
    if UsdGeom.GetStageUpAxis(stage) != "Y" or UsdGeom.GetStageMetersPerUnit(stage) != 1:
        raise ValueError(f"Unexpected USD coordinates in {stage_path}")
    meshes = ([stage.GetPrimAtPath(path) for path in prim_paths] if prim_paths
              else [p for p in stage.Traverse() if p.IsA(UsdGeom.Mesh)])
    if len(meshes) != 1:
        raise ValueError(f"Expected one selected mesh in {stage_path}")
    prim = meshes[0]
    mesh = UsdGeom.Mesh(prim)
    points = np.asarray(mesh.GetPointsAttr().Get())
    include = want(points, extent)
    points = points[include]
    result = {"heightM": points[:, 1], "normal": np.asarray(mesh.GetNormalsAttr().Get())[include]}
    for pv in UsdGeom.PrimvarsAPI(prim).GetPrimvars():
        if pv.HasValue() and pv.GetInterpolation() == "vertex" and pv.GetBaseName() != "st":
            result[pv.GetBaseName()] = np.asarray(pv.ComputeFlattened())[include]
    return np.stack([points[:, 0], -points[:, 2]], axis=-1), result


def join_clouds(a, b):
    a_xy, first = a
    b_xy, second = b
    a_map = {tuple(pair): index for index, pair in enumerate(a_xy.tolist())}
    b_map = {tuple(pair): index for index, pair in enumerate(b_xy.tolist())}
    if len(a_map) != len(a_xy) or len(b_map) != len(b_xy):
        raise ValueError("Ambiguous duplicate mesh positions")
    positions = sorted(a_map.keys() & b_map.keys())
    if not positions:
        return {"commonVertices": 0}
    a_ix, b_ix = [[mapping[key] for key in positions] for mapping in (a_map, b_map)]
    xy = np.array(positions)
    result = dict(commonVertices=len(positions), leftVertices=len(a_xy), rightVertices=len(b_xy))
    for field in sorted(first.keys() & second.keys()):
        a_val, b_val = first[field][a_ix], second[field][b_ix]
        if field == "normal":
            result["normalDeg"] = measure(norm_angle(unit(a_val), unit(b_val)), xy, NORMAL_SCREEN_DEG)
            continue
        diff = abs(a_val - b_val)
        if diff.ndim > 1:
            diff = diff.max(axis=-1)
        result[field] = measure(diff, xy, HEIGHT_GATE if field == "heightM" else MASK_GATE)
        if field == "heightM":
            index = np.argmax(diff)
            result[field]["valuesM"] = [float(v[index]) for v in (a_val, b_val)]
            result[field]["signedSecondMinusFirstM"] = [float(np.min(b_val - a_val)), float(np.max(b_val - a_val))]
    return result


def backdrop_usd(region, backdrop):
    path = backdrop / "backdrop.usdc"
    meta = read_json(backdrop / "meta.json")
    half = meta["inner"]["halfM"]
    prims = meta["prims"]
    ring = lambda p, extent: np.maximum(abs(p[:, 0]), abs(p[:, 2])) == extent
    inner = boundary_mesh(path, half, ring, [prims["inner"]])
    outer = boundary_mesh(path, half, ring, [prims["outer"]])
    window = meta["regionWindow"]
    region_lo = np.array([window["x0"], window["z0"]])
    region_hi = region_lo + [window["sizeX"], window["sizeZ"]]

    def region_ring(points, _):
        xy = np.stack([points[:, 0], -points[:, 2]], axis=-1)
        return (np.any((xy == region_lo) | (xy == region_hi), axis=1) &
                np.all((xy >= region_lo) & (xy <= region_hi), axis=1))

    region_edge = boundary_mesh(path, None, region_ring, [prims["inner"]])
    # Compare the actual published inner USD boundary vertices to the region raster at their EN locations.
    xy, actual = region_edge
    core = 8000.0
    count = ((region_hi - region_lo) / core).astype(int)
    parent = np.minimum(np.floor((xy - region_lo) / core).astype(int), count - 1)
    result = []
    for i, j in sorted(set(map(tuple, parent))):
        keep = np.all(parent == [i, j], axis=1)
        d = region / "tiles" / f"t_{i}_{j}"
        control = {"heightM": values(d, "height", xy[keep]), "normal": slopes(d, xy[keep], 4)}
        shared_masks = (set(read_json(d / "meta.json")["files"]) & set(actual)) - {"height"}
        control.update({field: values(d, field, xy[keep]) for field in shared_masks})
        result.append(dict(tile=d.name, **join_clouds(
            (xy[keep], control), (xy[keep], {field: v[keep] for field, v in actual.items()}))))
    return dict(regionToInner=result, innerToOuter=join_clouds(inner, outer))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("region", type=Path)
    parser.add_argument("backdrop", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    backdrop = read_json(args.backdrop / "meta.json")
    raster_joins, detail_joins, detail_overlaps = region_raster(args.region)
    data = dict(region=args.region.name, backdrop=backdrop["version"],
                radiusM=backdrop["radiusM"], anchorLatLonDeg=backdrop["anchorLatLon"],
                rasterJoins=raster_joins, detailParentJoins=detail_joins,
                detailOverlaps=detail_overlaps, backdropUsd=backdrop_usd(args.region, args.backdrop))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
