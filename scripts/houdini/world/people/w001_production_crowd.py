"""Build a static, camera-checked crowd layer for the curved W001 r002 stage."""

import argparse
from collections import Counter
from itertools import product
import json
import os
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom

from check_contacts import GROUND, Pose, geometry, ground_triangles, masked_stage, world_points
from w001_crowd import INPUTS as FLAT_INPUTS
from w001_crowd import PINS, PLAN, SCOPE, TOWN, bounds, build, pick, sha256


BASE = "renders/2026-12-18-world-W001/r002/world.usda"
CAMERAS = "renders/2026-12-18-scene-W001/cameras/cameras-v002.usda"
INPUTS = {
    **FLAT_INPUTS,
    BASE: "f28133604fcdef8ddf52b1f42e650298f7b601d2dbeb8311858db206e5b6d37b",
    CAMERAS: "fb8d6e2bf48cc07d4b579bc6473b4fefc28dfdc77b9a4e8540daf40c84964e16",
    "renders/2026-12-18-world-W001/r002/registration.usdc":
        "7e944ed0b43d02e196fdf485d9377b6eef0744c02554b00163059471163fd152",
    "renders/2026-12-18-world-W001/r002/stitch-v003.usdc":
        "f9b1a7e637b41cfd1e8d2693e8960609139afeac6e67a8eb5d98b4566050e18f",
    "land/work/mgr-land-town-cuts/cuts.usdc":
        "bed72deac24d6df8a3ab45bc2ce521ecdb1a42f48faaed07517fd965626b7517",
    "land/work/mgr-land-bay94-west/west-0.usdc":
        "6608a5264bed92bdefdb4df5f1cc6e8ffade86a072f993693ebaeebfa1f10a21",
    "town/ground/street/v008/ground.usdc":
        "81a52b41cb3c6dc5c4defbcd9366180751b43df8d38d19374edac5291ad6cce9",
}
FRAME = 481
CAMERA = "/World/W001Cameras/inhabited_street"
DESCENT = "/World/W001Cameras/descent"
ACTORS = {"Dewback": (18, 38), "Jawa": (10, 28)}
GROUPS = ("Houses", "Hero", "Landmarks", "Roofs", "Fittings", "Props", "Life")


class TangentTransforms(UsdGeom.XformCache):
    def __init__(self, frame, inverse):
        super().__init__(frame)
        self.inverse = inverse

    def GetLocalToWorldTransform(self, prim):
        return super().GetLocalToWorldTransform(prim) * self.inverse


class ProductionGround:
    def __init__(self, stage, inverse, eye):
        pose = Pose(FRAME)
        pose.transforms = TangentTransforms(FRAME, inverse)
        center = eye[[0, 2]]
        rectangle = (center - 65, center + 65)
        self.surfaces = {
            path: [ground_triangles(UsdGeom.Mesh.Get(stage, path), pose, rectangle, alternate)
                   for alternate in (False, True)]
            for path in GROUND
        }

    def y(self, point):
        probe = np.array([[point[0], 0, point[1]]])
        hit = max(surface.grades(probe)[0][0] for pair in self.surfaces.values() for surface in pair)
        return float(hit) if np.isfinite(hit) else None

    def clearances(self, points):
        return {
            path: [points[:, 1] - surface.grades(points)[0] for surface in pair]
            for path, pair in self.surfaces.items()
        }


def read_stage(path, overlay=None):
    mask = Usd.StagePopulationMask()
    for item in (TOWN, *GROUND, CAMERA, DESCENT):
        mask.Add(item)
    return masked_stage(path, mask, (overlay,) if overlay is not None else ())


def scene_boxes(town):
    cache = UsdGeom.BBoxCache(FRAME, ["default", "render"])
    groups = [town.GetChild("Town").GetChild(group) for group in GROUPS]
    prims = [prim for group in groups for prim in group.GetChildren()]
    prims.extend(prim for prim in town.GetChildren() if prim.GetName().startswith("prop_"))
    boxes = []
    for prim in prims:
        if UsdGeom.Imageable(prim).ComputeVisibility(FRAME) == UsdGeom.Tokens.invisible:
            continue
        relative = cache.ComputeRelativeBound(prim, town).ComputeAlignedRange()
        box = np.asarray([relative.GetMin(), relative.GetMax()], dtype=float)
        if np.isfinite(box).all() and np.all(box[1] > box[0]):
            boxes.append(box)
    return np.asarray(boxes)


def nearby_segments(roads, eye):
    """Index road centerline segments conservatively within the checked view."""
    eye = eye[[0, 2]]
    indexed = {}
    for road in roads:
        line = np.asarray(road["line"]) * [1, -1]
        segments = np.stack((line[:-1], line[1:]), axis=1)
        keep = ((segments.max(axis=1) >= eye - 65) & (segments.min(axis=1) <= eye + 65)).all(axis=1)
        indexed[road["id"]] = segments[keep]
    return indexed


def cross_road_clear(segments, road_name, box):
    lo, hi = box[:, [0, 2]] + np.array([[-1.3], [1.3]])
    for name, roads in segments.items():
        if name == road_name or not len(roads):
            continue
        axis_overlap = ((roads.max(axis=1) >= lo) & (roads.min(axis=1) <= hi)).all(axis=1)
        delta = roads[:, 1] - roads[:, 0]
        normal = delta[:, [1, 0]] * [1, -1]
        center_distance = np.abs(np.sum(normal * ((lo + hi) / 2 - roads[:, 0]), axis=1))
        radius = np.abs(normal) @ ((hi - lo) / 2)
        if np.any(axis_overlap & (center_distance <= radius)):
            return False
    return True


def oriented(points, center, yaw):
    rotation = Gf.Matrix4d(1).SetRotate(Gf.Rotation(Gf.Vec3d(0, 1, 0), yaw))
    return world_points(points, rotation) + center


def screen_bounds(points, view):
    camera_points = world_points(points, view[1])
    depths = -camera_points[:, 2]
    if np.any(depths <= 0):
        raise ValueError("Actor crosses the camera plane")
    normalized = camera_points[:, :2] / (depths[:, None] * view[2:])
    return np.asarray([normalized.min(axis=0), normalized.max(axis=0)])


def screen_clear(screen, previous):
    return bool(np.max(np.abs(screen)) < 0.95
                and all(max(screen[0, 0] - other[1, 0], other[0, 0] - screen[1, 0]) >= 0.03
                        for other in previous))


def fit(ground, cloud, center, yaw):
    points = oriented(cloud, center, yaw)
    gaps = ground.clearances(points)
    combined = np.min([split for pair in gaps.values() for split in pair], axis=0)
    if not np.isfinite(combined).all():
        raise ValueError("Missing grade under actor geometry")
    shift = 0.003 - combined.min()
    if abs(shift) > 0.05:
        raise ValueError("Actor height correction exceeds 50 mm")
    center[1] += shift
    supporting = {
        path: [float(np.min(split) + shift) for split in pair]
        for path, pair in gaps.items() if any(np.isfinite(split).any() for split in pair)
    }
    return supporting


def write_production(master, output):
    stage = read_stage(master / BASE)
    if (UsdGeom.GetStageUpAxis(stage) != "Y" or UsdGeom.GetStageMetersPerUnit(stage) != 1
            or stage.GetStartTimeCode() != 1 or stage.GetEndTimeCode() != FRAME
            or stage.GetTimeCodesPerSecond() != 24):
        raise ValueError("Expected r002 metre Y-up F1–481 at 24 fps")
    town = stage.GetPrimAtPath(TOWN)
    seat = UsdGeom.XformCache(FRAME).GetLocalToWorldTransform(town)
    inverse = seat.GetInverse()
    camera = UsdGeom.Camera.Get(stage, CAMERA).GetCamera(FRAME)
    descent = UsdGeom.Camera.Get(stage, DESCENT).GetCamera(FRAME)
    projection = camera.frustum.ComputeProjectionMatrix()
    if (not np.allclose(camera.transform, descent.transform, rtol=0, atol=1e-8)
            or not np.allclose(projection, descent.frustum.ComputeProjectionMatrix(), rtol=0, atol=1e-12)
            or camera.horizontalApertureOffset != 0 or camera.verticalApertureOffset != 0):
        raise ValueError("r002 street camera and descent endpoint disagree")
    transform = camera.transform * inverse
    view = (np.asarray(transform.ExtractTranslation()), transform.GetInverse(),
            camera.horizontalAperture / (2 * camera.focalLength),
            camera.verticalAperture / (2 * camera.focalLength))
    ground = ProductionGround(stage, inverse, view[0])
    boxes = scene_boxes(town)
    roads = json.loads((master / PLAN).read_text(encoding="utf-8"))["streets"]
    segments = nearby_segments(roads, view[0])
    target_roads = [road for road in roads if road["id"] in ("grid-39-1", "grid-26-0")]
    path = output / "crowd.usda"
    layer = Sdf.Layer.CreateNew(str(path))
    result = Usd.Stage.Open(layer)
    UsdGeom.SetStageMetersPerUnit(result, 1)
    UsdGeom.SetStageUpAxis(result, UsdGeom.Tokens.y)
    result.SetTimeCodesPerSecond(24)
    result.SetFramesPerSecond(24)
    UsdGeom.Scope.Define(result, SCOPE)
    rows, omitted, screens = {}, {}, []
    for name, (near, far) in ACTORS.items():
        source_name, digest = PINS[name]
        source = master / source_name
        asset_stage = Usd.Stage.Open(str(source))
        asset = asset_stage.GetDefaultPrim()
        if UsdGeom.GetStageMetersPerUnit(asset_stage) != 1 or UsdGeom.GetStageUpAxis(asset_stage) != "Y":
            raise ValueError(f"Unexpected source scale or up axis: {source_name}")
        source_box = bounds(UsdGeom.BBoxCache(FRAME, ["default", "render"]), asset)
        corners = np.asarray(list(product(*source_box.T)))

        def accept(road, center, yaw, box):
            return (cross_road_clear(segments, road["id"], box)
                    and screen_clear(screen_bounds(oriented(corners, center, yaw), view), screens))

        audit = Counter()
        station = pick(ground, target_roads, boxes, view, source_box, near, far, np.zeros(3), audit, accept)
        if station is None:
            omitted[name] = dict(audit)
            continue
        depth, road, center, yaw, offset, grades, box = station
        cloud = geometry(asset, Pose(FRAME))
        support = fit(ground, cloud, center, yaw)
        screen = screen_bounds(oriented(corners, center, yaw), view)
        if not screen_clear(screen, screens):
            raise ValueError(f"Fitted {name} exceeds the screen margin")
        screens.append(screen)
        placement = UsdGeom.Xform.Define(result, f"{SCOPE}/{name}")
        placement.AddTranslateOp().Set(Gf.Vec3d(*center))
        placement.AddRotateYOp(UsdGeom.XformOp.PrecisionDouble).Set(yaw)
        reference = result.OverridePrim(f"{placement.GetPath()}/Asset")
        reference.GetReferences().AddReference(Path(os.path.relpath(source, output)).as_posix(), asset.GetPath())
        rows[name] = dict(source=source_name, source_sha256=digest, street=road, camera_depth_m=depth,
                          town_xyz_m=center.tolist(), world_xyz_m=list(seat.Transform(Gf.Vec3d(*center))),
                          yaw_deg=yaw, offset_from_centerline_m=offset,
                          corner_and_center_grade_m=grades, source_bounds_m=source_box.tolist(),
                          conservative_screen_bounds_ndc=screen.tolist(),
                          supporting_minimum_mesh_vertex_gap_m=support, audit=dict(audit))
        boxes = np.concatenate((boxes, [box]))
    if not rows:
        raise RuntimeError(f"No actor cleared production street: {omitted}")
    if not layer.Save():
        raise OSError(f"Could not save {path}")
    proof = dict(inputs=INPUTS, camera=CAMERA, camera_frame=FRAME, descent=DESCENT,
                 scope=SCOPE, units="metres Y-up, r002 bent ground, town tangent local placement",
                 actors=rows, omitted=omitted, sha256=sha256(path))
    (output / "placement.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    return proof


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(json.dumps(build(args.master.resolve(), args.output.resolve(), INPUTS, write_production), indent=2))
