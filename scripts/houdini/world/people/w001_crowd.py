"""Seat supplied actors on the composed W001 Mos Eisley street.

Run with local OpenUSD, NumPy and SciPy: python w001_crowd.py MASTER OUTPUT
OUTPUT is a private version directory. The result is a strong sublayer for the
pinned flat W001 regional composition. Terrain displacement needs separate proof.
"""

import argparse
from collections import Counter
import hashlib
import json
import math
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom
from scipy.spatial import cKDTree


BASE = "renders/2026-12-18-world-W001/r001/inhabited-stage.usda"
INPUTS = {
    BASE: "dcfe3280bd1fa4fc019102b5f5e4c99ec88bbd3e8fc6ec1add98aa3d61ae0558",
    "renders/2026-12-18-world-W001/r001/world.usda":
        "bc70c58d5f632c57b43d954db8f609c0429c117d9018b7897816be754d3feb15",
    "town/plan.json": "2fd6767bf29e4c5b705c07ff4648131ff0411e4574078eb27df2898c422eb591",
}
TOWN = "/World/MosEisley"
SCOPE = f"{TOWN}/Town/W001Crowd"
STREET = f"{TOWN}/Ground/street"
PLAN = "town/plan.json"
PINS = {
    "Jawa": ("models/jawa/v001/jawa.usd", "1fac4e75b91b49feee84b21fc90e37ebebd3a006749987c27ae3679de8ab477f"),
    "Dewback": ("renders/2026-12-18-mgr-models-creatures/W001/dewback-1p600m-shoulder.usda",
                "8e1f4570b1a1dcde6a80d74fd6157203ce7820efc8700d1a0642b837ed4bd5b4"),
    "Bantha": ("models/bantha/v001/bantha.usd", "cb9819f6398e48bccc0f82f92f71c9ff6da694d6ce80fcbbc86b27899b2b0719"),
}
STATIONS = (
    ("Jawa", ("grid-39-1", "grid-26-0", "market-row", "main", "checkpoint"), ("world_street", "street"), 8, 42),
    ("Dewback", ("grid-39-1", "grid-26-0", "main", "south-road", "checkpoint"), ("world_street", "street"), 21, 55),
    ("Bantha", ("main", "south-road", "checkpoint", "market-row"), ("street",), 15, 67),
)


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def bounds(cache, prim):
    value = cache.ComputeWorldBound(prim).ComputeAlignedRange()
    return np.array([value.GetMin(), value.GetMax()], dtype=float)


class QuadSurface:
    """Intersect the exact authored quads, split along their 0-2 diagonal."""

    def __init__(self, mesh, offset):
        points = np.asarray(mesh.GetPointsAttr().Get(), dtype=float) + offset
        indices = np.asarray(mesh.GetFaceVertexIndicesAttr().Get())
        if set(mesh.GetFaceVertexCountsAttr().Get()) != {4}:
            raise ValueError("Expected the W001 street quad mesh")
        quads = points[indices.reshape(-1, 4)]
        self.triangles = np.concatenate((quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]))
        xz = self.triangles[:, :, [0, 2]]
        centers = xz.mean(axis=1)
        self.tree = cKDTree(centers)
        self.radius = np.linalg.norm(xz - centers[:, None, :], axis=2).max() + 1e-8

    def y(self, point):
        values = []
        for triangle in self.triangles[self.tree.query_ball_point(point, self.radius)]:
            origin, b, c = triangle[:, [0, 2]]
            u, v = b - origin, c - origin
            d = point - origin
            det = u[0] * v[1] - u[1] * v[0]
            if abs(det) < 1e-10:
                continue
            wb = (d[0] * v[1] - d[1] * v[0]) / det
            wc = (u[0] * d[1] - u[1] * d[0]) / det
            if min(wb, wc, 1 - wb - wc) >= -1e-8:
                values.append(triangle[0, 1] + wb * (triangle[1, 1] - triangle[0, 1])
                              + wc * (triangle[2, 1] - triangle[0, 1]))
        return max(values) if values else None


class StreetSurface:
    def __init__(self, stage, cache, seat):
        self.surfaces = []
        for path in (STREET, f"{TOWN}/Ground/town"):
            prim = stage.GetPrimAtPath(path)
            matrix = cache.GetLocalToWorldTransform(prim)
            translation = matrix.ExtractTranslation()
            if matrix != Gf.Matrix4d(1).SetTranslate(translation):
                raise ValueError(f"Expected flat town placement for {path}")
            self.surfaces.append(QuadSurface(UsdGeom.Mesh(prim), np.array(translation) - seat))

    def y(self, point):
        return max((g for surface in self.surfaces if (g := surface.y(point)) is not None),
                   default=None)

def station_candidates(road, half_width):
    line = np.asarray(road["line"], dtype=float) * [1, -1]
    corridor_half = 1.1
    for first, second in zip(line, line[1:]):
        delta = second - first
        distance = np.linalg.norm(delta)
        if distance < 4:
            continue
        forward = delta / distance
        cross = np.array([forward[1], -forward[0]])
        inner = corridor_half + half_width + 0.15
        outer = road["width"] / 2 - half_width - 0.10
        if outer < inner:
            continue
        for along in np.arange(2.0, distance - 1.0, 0.75):
            for lateral in (outer, (inner + outer) / 2, inner):
                for side in (-1, 1):
                    yield first + forward * along + cross * lateral * side, forward, cross, lateral


def ray_blocked(origin, end, boxes):
    """Test the camera-to-body segment against conservative composed bounds."""
    ray = end - origin
    near, far = np.zeros(len(boxes)), np.ones(len(boxes))
    for axis, value in enumerate(ray):
        if abs(value) < 1e-10:
            far[(origin[axis] < boxes[:, 0, axis]) | (origin[axis] > boxes[:, 1, axis])] = -1
            continue
        hits = (boxes[:, :, axis] - origin[axis]) / value
        near = np.maximum(near, hits.min(axis=1))
        far = np.minimum(far, hits.max(axis=1))
    return bool(np.any(near <= far))


def obstacles(stage, seat):
    cache = UsdGeom.BBoxCache(1, [UsdGeom.Tokens.default_, UsdGeom.Tokens.render],
                             False, False)
    town = stage.GetPrimAtPath(f"{TOWN}/Town")
    groups = ("Houses", "Hero", "Landmarks", "Roofs", "Fittings", "Props", "Life")
    boxes = []
    for group in groups:
        for prim in town.GetChild(group).GetChildren():
            box = bounds(cache, prim) - seat
            if np.isfinite(box).all() and np.all(box[1] > box[0]):
                if np.all(box[0, [0, 2]] < [250, 185]) and np.all(box[1, [0, 2]] > [-120, -130]):
                    boxes.append(box)
    for prim in stage.GetPrimAtPath(TOWN).GetChildren():
        if prim.GetName().startswith("prop_"):
            boxes.append(bounds(cache, prim) - seat)
    return np.array(boxes)


def camera_local(stage, name, seat):
    camera = UsdGeom.Camera(stage.GetPrimAtPath(f"{TOWN}/Cameras/{name}")).GetCamera(1)
    eye = np.array(camera.transform.ExtractTranslation()) - seat
    inverse = camera.transform.GetInverse()
    htan = camera.horizontalAperture / (2 * camera.focalLength)
    vtan = camera.verticalAperture / (2 * camera.focalLength)
    return eye, inverse, htan, vtan


def pick(surface, roads, boxes, camera, source_box, min_depth, max_depth, seat, audit=None, accept=None):
    if audit is None:
        audit = Counter()
    lo, hi = source_box
    half_width = max(abs(lo[0]), abs(hi[0]))
    eye, inverse, htan, vtan = camera
    positions = []
    for road in roads:
        for point, forward, cross, lateral in station_candidates(road, half_width):
            audit["tested"] += 1
            center = np.array([point[0], 0.0, point[1]])
            view = inverse.Transform(Gf.Vec3d(*(center + seat)))
            depth = -view[2]
            if not min_depth <= depth <= max_depth or abs(view[0]) > 0.8 * htan * depth:
                audit["outside_camera_depth_or_width"] += 1
                continue
            footprint = np.array([point + side * cross + length * forward
                                  for side in (lo[0], hi[0]) for length in (lo[2], hi[2])])
            footprint = np.concatenate((footprint, [point]))
            grades = [surface.y(p) for p in footprint]
            if None in grades:
                audit["missing_composed_grade"] += 1
                continue
            if np.ptp(grades) > 0.045:
                audit["uneven_composed_grade"] += 1
                continue
            center[1] = max(grades) - lo[1]
            box = np.array([[footprint[:, 0].min(), center[1] + lo[1], footprint[:, 1].min()],
                            [footprint[:, 0].max(), center[1] + hi[1], footprint[:, 1].max()]])
            yaw = math.degrees(math.atan2(forward[0], forward[1]))
            if accept is not None and not accept(road, center, yaw, box):
                audit["composition_or_intersection_clearance"] += 1
                continue
            gap = np.maximum(box[0] - boxes[:, 1], boxes[:, 0] - box[1])
            if np.any(np.all(gap[:, [0, 2]] < 0.8, axis=1) & (gap[:, 1] < 0.25)):
                audit["insufficient_object_clearance"] += 1
                continue
            torso = center + [0, (lo[1] + hi[1]) / 2, 0]
            view = inverse.Transform(Gf.Vec3d(*(torso + seat)))
            if abs(view[1]) > 0.9 * vtan * depth:
                audit["outside_camera_height"] += 1
                continue
            if ray_blocked(eye, torso, boxes):
                audit["body_ray_hits_object_bounds"] += 1
                continue
            ray = torso - eye
            probes = np.linspace(0, 1, 1 + math.ceil(np.linalg.norm(ray) * 2))
            if any((g := surface.y((eye + t * ray)[[0, 2]])) is not None
                   and g > (eye + t * ray)[1] for t in probes):
                audit["body_ray_hits_ground"] += 1
                continue
            audit["clear"] += 1
            positions.append((depth, road["id"], center, yaw, lateral, grades, box))
        if positions:
            break
    if not positions:
        return None
    return min(positions, key=lambda row: (row[0], abs(row[4]), tuple(row[2])))


def verify_pins(master, inputs=None):
    for name, digest in (*(INPUTS if inputs is None else inputs).items(), *PINS.values()):
        if sha256(master / name) != digest:
            raise ValueError(f"Changed W001 input: {name}")


def write_candidate(master, output):
    stage = Usd.Stage.Open(str(master / BASE))
    if UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.y or UsdGeom.GetStageMetersPerUnit(stage) != 1:
        raise ValueError("W001 must be Y-up metres")
    cache = UsdGeom.XformCache(1)
    seat_matrix = cache.GetLocalToWorldTransform(stage.GetPrimAtPath(TOWN))
    if seat_matrix != Gf.Matrix4d(1).SetTranslate(seat_matrix.ExtractTranslation()):
        raise ValueError("Expected unbent W001 town seat")
    seat = np.array(seat_matrix.ExtractTranslation())
    terrain = StreetSurface(stage, cache, seat)
    boxes = obstacles(stage, seat)
    streets = {road["id"]: road for road in json.loads((master / PLAN).read_text(encoding="utf-8"))["streets"]}
    homeless = []
    rows = {}
    layer_path = output / "crowd.usda"
    layer = Sdf.Layer.CreateNew(str(layer_path))
    result = Usd.Stage.Open(layer)
    UsdGeom.SetStageMetersPerUnit(result, 1)
    UsdGeom.SetStageUpAxis(result, UsdGeom.Tokens.y)
    result.SetFramesPerSecond(24)
    result.SetTimeCodesPerSecond(24)
    result.SetStartTimeCode(1)
    result.SetEndTimeCode(1)
    result.OverridePrim("/World")
    UsdGeom.Scope.Define(result, SCOPE)

    for name, roads, camera_names, near, far in STATIONS:
        source_name, digest = PINS[name]
        source = master / source_name
        src = Usd.Stage.Open(str(source))
        asset = src.GetDefaultPrim()
        if UsdGeom.GetStageUpAxis(src) != UsdGeom.Tokens.y or UsdGeom.GetStageMetersPerUnit(src) != 1:
            raise ValueError(f"Unexpected actor up-axis or units: {source}")
        source_box = bounds(UsdGeom.BBoxCache(1, [UsdGeom.Tokens.default_, UsdGeom.Tokens.render]), asset)
        for camera_name in camera_names:
            camera = camera_local(stage, camera_name, seat)
            station = pick(terrain, [streets[road] for road in roads], boxes, camera, source_box, near, far, seat)
            if station is not None:
                break
        if station is None:
            homeless.append(name)
            continue
        depth, street, center, yaw, offset, grades, box = station
        placement = UsdGeom.Xform.Define(result, f"{SCOPE}/{name}")
        placement.AddTranslateOp().Set(Gf.Vec3d(*center))
        placement.AddRotateYOp().Set(yaw)
        reference = result.OverridePrim(f"{placement.GetPath()}/Asset")
        relative = Path(os.path.relpath(source, output)).as_posix()
        reference.GetReferences().AddReference(relative, asset.GetPath())
        rows[name] = dict(source=source_name, sha256=digest, source_prim=str(asset.GetPath()), street=street,
                          camera=camera_name, camera_depth_m=depth, world_xyz_m=(seat + center).tolist(),
                          local_xyz_m=center.tolist(), yaw_deg=yaw, lateral_offset_m=offset,
                          source_bounds_m=source_box.tolist(), ground_corner_and_center_y_m=grades,
                          world_probe_bounds_m=(box + seat).tolist())
        boxes = np.concatenate((boxes, [box]))

    if not rows:
        raise RuntimeError("No actor cleared the composed street")
    if not layer.Save():
        raise OSError(f"Could not save {layer_path}")
    proof = dict(base=BASE, base_sha256=INPUTS[BASE], plan=PLAN, plan_sha256=INPUTS[PLAN],
                 scope=SCOPE, units="metres, Y up, flat chart", time="F1 at 24 fps/tcps", actors=rows,
                 excluded_no_clear_station=homeless, sha256=sha256(layer_path))
    (output / "placement.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    return proof


def build(master, output, inputs=None, writer=None):
    if os.path.lexists(output):
        raise FileExistsError(output)
    verification_args = (master,) if inputs is None else (master, inputs)
    verify_pins(*verification_args)
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=f".{output.name}-", dir=output.parent) as scratch:
        candidate = Path(scratch)
        proof = (write_candidate if writer is None else writer)(master, candidate)
        verify_pins(*verification_args)
        if os.path.lexists(output):
            raise FileExistsError(output)
        candidate.rename(output)
    return proof


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    report = build(args.master.resolve(), args.output.resolve())
    print(json.dumps(report, indent=2))
