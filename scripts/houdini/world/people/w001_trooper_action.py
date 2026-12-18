"""Compose and verify a single planted transfer for the W001 F481 foreground."""

import argparse
import json
from pathlib import Path
import shutil
import tempfile

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdSkel, Vt
from scipy.spatial.transform import Rotation

from check_contacts import GROUND, Pose, ground_triangles, masked_stage, sha256, world_points


BASE = "renders/2026-12-18-world-W001/r002/world.usda"
SOURCE = "renders/2026-12-18-assets-W001/trooper-v001/trooper-rigged.usdc"
STATION = "renders/2026-12-18-life-W001/trooper-station-v001/station.json"
CROWD = "renders/2026-12-18-life-W001/crowd-v002/crowd.usda"
REPAIR = "renders/2026-12-18-life-W001/contacts-v001/life-r001-rigs.usda"
LOS = "renders/2026-12-18-life-W001/review-v001/t4-v001-exact-descent-occlusion.json"
LOS_HERO = "2e7f21fcb5f28089e11a85071e8164b817f487d4d9c3560dbb6e6093f9575956"
SAMPLED_EVENTS = "9c44b96076e552f844ad8831d969760a6ef3d5d8186768a95810b11c42986f92"
PINS = {
    BASE: "f28133604fcdef8ddf52b1f42e650298f7b601d2dbeb8311858db206e5b6d37b",
    SOURCE: "2d4d0d99eb235d510e9dcdb280d0eec2620953b581d554ff74ac5099c94026c4",
    STATION: "2ca807f27121ebde88473aa7d38fb8b7b9c55642d3d2d8d14bd552ed020e2b21",
    CROWD: "44add372918b15f81ffa9bc7b83e718b775b89b5c9c3595d0cc3287d4465c751",
    REPAIR: "359097e62fd0a28563cfa7606bc98b2f6043a1f8546cac270004ce36f7d377d1",
    LOS: "7ad9a1ecab90e5468ff8d54b8e47216972ac5f56bab9eec6ad8723a990598882",
    "renders/2026-12-18-world-W001/r001/inhabited-stage.usda":
        "dcfe3280bd1fa4fc019102b5f5e4c99ec88bbd3e8fc6ec1add98aa3d61ae0558",
    "renders/2026-12-18-world-W001/r001/world.usda":
        "bc70c58d5f632c57b43d954db8f609c0429c117d9018b7897816be754d3feb15",
    "renders/2026-12-18-world-W001/r001/regional.usda":
        "02573a0a41b9a57bf09ece01819a1c873be9b8db3647f794879c78d1b011e343",
    "renders/2026-12-18-world-W001/r002/registration.usdc":
        "7e944ed0b43d02e196fdf485d9377b6eef0744c02554b00163059471163fd152",
    "renders/2026-12-18-world-W001/r002/stitch-v003.usdc":
        "f9b1a7e637b41cfd1e8d2693e8960609139afeac6e67a8eb5d98b4566050e18f",
    "renders/2026-12-18-scene-W001/cameras/cameras-v002.usda":
        "fb8d6e2bf48cc07d4b579bc6473b4fefc28dfdc77b9a4e8540daf40c84964e16",
    "renders/2026-12-18-scene-W001/cameras/cameras.usda":
        "4cba50466d8134ce82e34dc2c0ae573b49c4d5f1a4b55189307a5130b91bdf5b",
    "stage/full/v004/town.usda":
        "b4f8eeb5a980fcdab872c167f7bb87e567837e9a3a9cb45989ced349f3747e91",
    "placement/region.usd":
        "738d73da81177f76b32e7dcf36ec356bbae1a0b6ef7184acc16a1e80693b69f4",
    "land/region/v002/land.usd":
        "3791d824687bc5d25db731a10edd5d5218702a3bfe0bab46601db1347a70a8e1",
    "land/region/v002/places/mos_eisley/land.usd":
        "c13b244110ffacb52fbb62695328134c41e8a978bcf68937b1912038300d4801",
    "land/work/mgr-land-W001/v001/terrain.usda":
        "b09732eda61e6c7be3c14cae44c8b08742a310255a2d2ff43b8a1ea2a7dc6b7e",
    "land/work/mgr-land-town-cuts/cuts.usdc":
        "bed72deac24d6df8a3ab45bc2ce521ecdb1a42f48faaed07517fd965626b7517",
    "land/work/mgr-land-bay94-west/west-0.usdc":
        "6608a5264bed92bdefdb4df5f1cc6e8ffade86a072f993693ebaeebfa1f10a21",
    "town/ground/street/v008/ground.usdc":
        "81a52b41cb3c6dc5c4defbcd9366180751b43df8d38d19374edac5291ad6cce9",
    "town/work/mgr-town-W001-handoff/v001/mos-eisley-reference.usda":
        "7a9f3a7812ab9007c0cd22ff00cb7564f9a675729c4222c1203b8a520b63d8dc",
    "town/work/mgr-town-T16/v001/street-pinned.usda":
        "9346b35b1eb76663043cea98912d9d9adf54313e1f2b55a3d592c19bee8a1d24",
    "town/town.usd": "758eefef56b2281c4e06e5571bd8da01a46f9a8b46d70991c7508a4169513af3",
}
TEXTURES = {
    "body_c": "3f7f1d9b0b620ec908f500470a0495c1dc0359676037abd0e8108f57184d41c3",
    "body_n__normal": "440f7dd4e7ed67ea08f6a81248761f08de2390413ae51c4267b7519a0255f758",
    "body_n__orm_207a65b0": "474f2aa2d43c81cb744c058745b5b042bf451751e07d17f72faf24f322bb4b20",
    "hands_c": "beb4148b5b1fa627a82f3130605a376e8c51d11f43f3edff2dc435a595487d99",
    "hands_n__normal": "6fcea61aecd53d61044f70463ec755ca70e0c118c350704f4b36e7bfcbd3fc63",
    "hands_n__orm_9b1c90ec": "15494ad160ffb21df8b2582c3d32746f22d6066fc8886f6fff9704983d1b8294",
    "helmet_c": "0cf103a877541d86e808dee550698628572a35d6679ab5de9fadbd546a614c88",
    "helmet_nm__normal": "f08abd58afd1d38ea0fdcb573bbf2f3e33227836acc408ab5fac61b3e30a3c9a",
    "helmet_nm__orm_2f1cdd6b": "8433568556b4ccb8899b2f00d15650d26b73138012632e77cd45336dc6dd0f5b",
}
PINS.update({f"{Path(SOURCE).parent.as_posix()}/source/t_imperial_stormtrooper_male_01_{name}.png":
             digest for name, digest in TEXTURES.items()})
CAMERAS = ("/World/W001Cameras/inhabited_street", "/World/W001Cameras/descent")
ACTOR = "/World/W001HeroTrooper"
START, LIFT, LAND, END = 449, 459, 474, 481
AUTHOR_STEP, PROOF_STEP = 0.25, 0.125
FPS = 24
LIMIT = 0.005
SIDES = ("Left", "Right")
FORWARD = np.array([0., 0., -1.])


def unit(vector):
    return vector / np.linalg.norm(vector)


def ease(value):
    t = np.clip(value, 0, 1)
    return t * t * (3 - 2 * t)


def progress(frame, start, end):
    return ease((frame - start) / (end - start))


def station_matrix(station):
    up = unit(np.asarray(station["normalWorld"]))
    along = np.asarray(station["headingWorld"])
    forward = unit(along - np.dot(along, up) * up)
    result = np.eye(4)
    result[:3, :3] = (np.cross(forward, up), up, -forward)
    result[3, :3] = station["worldXYZM"]
    return result


class Terrain:
    def __init__(self, stage, center):
        pose = Pose(END)
        xz = center[[0, 2]]
        self.surfaces = [
            (path, ground_triangles(UsdGeom.Mesh.Get(stage, path), pose,
                                    (xz - 1.5, xz + 1.5), alternate))
            for path in GROUND for alternate in (False, True)
        ]

    def hits(self, points):
        results = [surface.grades(points) for _, surface in self.surfaces]
        heights = np.stack([result[0] for result in results])
        source = heights.argmax(axis=0)
        rows = np.arange(len(points))
        heights = heights[source, rows]
        if not np.all(np.isfinite(heights)):
            raise ValueError("No authored ground below a boot probe")
        return heights, source, results

    def contact(self, point):
        heights, source, results = self.hits(point[None])
        xyz = point.copy()
        xyz[1] = heights[0]
        path, surface = self.surfaces[source[0]]
        face = results[source[0]][1][0]
        for triangle in surface.triangles[surface.face_ids == face]:
            a, b, c = triangle
            normal = unit(np.cross(b - a, c - a))
            if abs(np.dot(normal, xyz - a)) < 1e-7:
                normal *= np.sign(normal[1])
                return {"xyzM": xyz.tolist(), "normal": normal.tolist(),
                        "prim": path, "face": int(face)}
        raise ValueError("Missing support triangle for contact normal")


class Rig:
    def __init__(self, stage, actor):
        prims = list(Usd.PrimRange(actor))
        self.root, = (UsdSkel.Root(p) for p in prims if p.IsA(UsdSkel.Root))
        self.skeleton, = (UsdSkel.Skeleton(p) for p in prims if p.IsA(UsdSkel.Skeleton))
        self.mesh, = (UsdGeom.Mesh(p) for p in prims if p.IsA(UsdGeom.Mesh))
        self.joints = self.skeleton.GetJointsAttr().Get()
        self.index = {name.rsplit("/", 1)[-1]: i for i, name in enumerate(self.joints)}
        self.parents = UsdSkel.Topology(self.joints).GetParentIndices()
        self.local = np.asarray(self.skeleton.GetRestTransformsAttr().Get())
        self.bind_points = self.mesh.GetPointsAttr().Get()
        self.matrix = np.asarray(UsdGeom.XformCache().GetLocalToWorldTransform(
            self.skeleton.GetPrim()))
        self.cache = UsdSkel.Cache()
        self.cache.Populate(self.root, Usd.PrimDefaultPredicate)
        self.query = self.cache.GetSkelQuery(self.skeleton)
        self.skin = self.cache.GetSkinningQuery(self.mesh.GetPrim())
        self.rest = np.asarray(self.query.ComputeJointSkelTransforms()) @ self.matrix

    def skin_points(self, frame):
        points = Vt.Vec3fArray(self.bind_points)
        joints = self.query.ComputeSkinningTransforms(frame)
        if not self.skin.ComputeSkinnedPoints(joints, points, frame):
            raise ValueError("Trooper skin evaluation failed")
        return points

    def points(self, frame):
        return world_points(self.skin_points(frame), self.matrix)


def foot_ids(rig, rest_points):
    indices, weights = rig.skin.ComputeVaryingJointInfluences(len(rest_points))
    indices = np.asarray(indices).reshape((len(rest_points), -1))
    weights = np.asarray(weights).reshape(indices.shape)
    boot, sole = {}, {}
    for side in SIDES:
        joints = [rig.index[side + name] for name in ("Foot", "ToeBase", "Toe", "Ankle")]
        membership = (weights * np.isin(indices, joints)).sum(axis=1)
        boot[side] = (membership > 0.25) & (rest_points[:, 1] < 0.15)
        sole[side] = (membership > 0.98) & (rest_points[:, 1] < 0.005)
        if sole[side].sum() < 20:
            raise ValueError(f"Too few sampled sole vertices for {side}")
    return boot, sole


def foot_offset(terrain, matrix, points, advance):
    offset = advance * FORWARD
    posed = world_points(points + offset, matrix)
    height = (terrain.hits(posed)[0] - posed[:, 1]).max() + 0.0005
    offset[1] = height / matrix[1, 1]
    return offset


def row_rotation(axis, angle):
    return Rotation.from_rotvec(unit(np.asarray(axis)) * np.deg2rad(angle)).as_matrix().T


def aim(current, direction, target):
    a, b = unit(direction), unit(target)
    cross = np.cross(a, b)
    if np.linalg.norm(cross) < 1e-10:
        return current
    angle = np.arctan2(np.linalg.norm(cross), a @ b)
    return current @ Rotation.from_rotvec(unit(cross) * angle).as_matrix().T


def knee_target(hip, ankle, upper, lower):
    line = ankle - hip
    distance = np.linalg.norm(line)
    if not abs(upper - lower) < distance < upper + lower:
        raise ValueError(f"Unreachable stance: {distance:.4f} m")
    axis = line / distance
    pole = unit(FORWARD - (FORWARD @ axis) * axis)
    along = (upper**2 - lower**2 + distance**2) / (2 * distance)
    return hip + axis * along + pole * np.sqrt(upper**2 - along**2)


def pose_matrices(rig, frame, offsets):
    transfer = progress(frame, START, LIFT)
    step = progress(frame, LIFT, LAND)
    settle = progress(frame, LAND, END)
    swing = np.sin(np.pi * step)
    posed = np.empty_like(rig.rest)
    local = rig.local.copy()
    names = rig.index
    hips = names["Hips"]
    legs = {}
    for side in SIDES:
        up, knee, foot = (names[side + name] for name in ("UpLeg", "Leg", "Foot"))
        offset = offsets[side][0] + step * (offsets[side][1] - offsets[side][0])
        if side == "Left":
            offset[1] += 0.066 * swing
        legs[up] = (knee, foot, rig.rest[foot, 3, :3] + offset)

    lower_legs, locked_feet = {}, {}
    for i, parent in enumerate(rig.parents):
        posed[i] = local[i] @ (rig.matrix if parent < 0 else posed[parent])
        rotation = posed[i, :3, :3]
        if i == hips:
            posed[i, 3, :3] += [
                0.055 * transfer - 0.072 * settle,
                -0.038 - 0.015 * swing + 0.004 * settle,
                -0.075 * step - 0.033 * settle,
            ]
            rotation[:] = rotation @ row_rotation((0, 1, 0), -4 * step)
        elif i == names["Spine2"]:
            rotation[:] = rotation @ row_rotation((0, 1, 0), 7 * swing + 6 * settle)
        elif i == names["Head"]:
            rotation[:] = rotation @ row_rotation((0, 1, 0), -13 * transfer + 29 * settle)
        elif i in (names["LeftArm"], names["RightArm"]):
            sign = 1 if i == names["LeftArm"] else -1
            rotation[:] = rotation @ row_rotation((0, 0, 1), sign * (22 + 3 * swing))
            rotation[:] = rotation @ row_rotation((1, 0, 0), sign * 6 * swing)
        elif i in legs:
            knee, foot, ankle = legs[i]
            thigh = rig.rest[knee, 3, :3] - rig.rest[i, 3, :3]
            shin = rig.rest[foot, 3, :3] - rig.rest[knee, 3, :3]
            hip = posed[i, 3, :3]
            kneepoint = knee_target(hip, ankle, np.linalg.norm(thigh), np.linalg.norm(shin))
            rotation[:] = aim(rotation, local[knee, 3, :3] @ rotation, kneepoint - hip)
            lower_legs[knee] = (foot, ankle)
            locked_feet[foot] = ankle
        elif i in lower_legs:
            foot, ankle = lower_legs[i]
            rotation[:] = aim(rotation, local[foot, 3, :3] @ rotation,
                              ankle - posed[i, 3, :3])
        elif i in locked_feet:
            if np.linalg.norm(posed[i, 3, :3] - locked_feet[i]) > 1e-5:
                raise ValueError("Foot IK did not preserve the target ankle position")
            rotation[:] = rig.rest[i, :3, :3]
        if parent >= 0:
            local[i] = posed[i] @ np.linalg.inv(posed[parent])
    return Vt.Matrix4dArray([Gf.Matrix4d(*m.ravel()) for m in local])


def author(source, matrix, rig, offsets):
    layer = Sdf.Layer.CreateAnonymous("hero.usda")
    stage = Usd.Stage.Open(layer)
    placement = UsdGeom.Xform.Define(stage, ACTOR)
    placement.MakeMatrixXform().Set(Gf.Matrix4d(*matrix.ravel()))
    placement.SetResetXformStack(True)
    actor = stage.DefinePrim(ACTOR + "/Trooper", "Xform")
    actor.GetReferences().AddReference(str(source.resolve()), Sdf.Path("/Stormtrooper"))
    skeleton = stage.GetPrimAtPath(str(rig.skeleton.GetPath()).replace(
        "/Stormtrooper", ACTOR + "/Trooper", 1))
    anim = UsdSkel.Animation.Define(stage, ACTOR + "/Transfer")
    anim.CreateJointsAttr(rig.joints)
    UsdSkel.BindingAPI.Apply(skeleton).CreateAnimationSourceRel().SetTargets([anim.GetPath()])
    for frame in np.arange(START, END + AUTHOR_STEP, AUTHOR_STEP):
        if not anim.SetTransforms(pose_matrices(rig, frame, offsets), frame):
            raise ValueError(f"Animation could not be authored at {frame}")
    return layer


def stage_for(base, overlays=()):
    mask = Usd.StagePopulationMask()
    for path in (ACTOR, *GROUND, *CAMERAS):
        mask.Add(path)
    stage = masked_stage(base, mask, overlays)
    if (stage.GetStartTimeCode() != 1 or stage.GetEndTimeCode() != END
            or stage.GetFramesPerSecond() != FPS or stage.GetTimeCodesPerSecond() != FPS
            or UsdGeom.GetStageMetersPerUnit(stage) != 1
            or UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.y):
        raise ValueError("Unexpected r002 stage units or timeline")
    return stage


def projection(stage, points):
    results = {}
    for path in CAMERAS:
        prim = stage.GetPrimAtPath(path)
        camera = UsdGeom.Camera(prim).GetCamera(END)
        local = world_points(points, camera.transform.GetInverse())
        depths = -local[:, 2]
        scale = 2 * camera.focalLength / np.array([
            camera.horizontalAperture, camera.verticalAperture])
        ndc = local[:, :2] * scale / depths[:, None]
        if depths.min() <= 0 or np.abs(ndc).max() >= 0.95:
            raise ValueError(f"Trooper crosses framing guard at F{END}: {path}")
        results[path] = {"depthRangeM": [float(depths.min()), float(depths.max())],
                         "ndcBox": [ndc.min(axis=0).tolist(), ndc.max(axis=0).tolist()]}
    return results


def material_subsets(rig):
    result = {}
    prefix = rig.root.GetPath().GetParentPath()
    for subset in UsdShade.MaterialBindingAPI(rig.mesh.GetPrim()).GetMaterialBindSubsets():
        material, _ = UsdShade.MaterialBindingAPI(subset.GetPrim()).ComputeBoundMaterial()
        if not material:
            raise ValueError(f"Unbound trooper material: {subset.GetPath()}")
        result[subset.GetPrim().GetName()] = (
            str(material.GetPath().MakeRelativePath(prefix)), tuple(subset.GetIndicesAttr().Get()))
    return result


def state_checks(rig, source_rig):
    subsets = material_subsets(source_rig)
    if len(subsets) != 3 or subsets != material_subsets(rig):
        raise ValueError("Source material assignments changed")
    if (rig.mesh.ComputePurpose() != UsdGeom.Tokens.default_
            or any(rig.mesh.ComputeVisibility(f) != UsdGeom.Tokens.inherited for f in (START, END))
            or any("shadow" in a.GetName().lower() for a in rig.mesh.GetPrim().GetAuthoredAttributes())):
        raise ValueError("Trooper has unexpected rendering visibility or shadow opinions")
    for held, frame in ((START, START - PROOF_STEP), (END, END + PROOF_STEP)):
        if not np.array_equal(rig.points(held), rig.points(frame)):
            raise ValueError("Skin changes outside the authored action interval")

    torso_checks = {}
    for frame in (START, END):
        joints = np.asarray(rig.query.ComputeJointSkelTransforms(frame)) @ source_rig.matrix
        drops = {side: float(joints[rig.index[side + "Arm"], 3, 1]
                             - joints[rig.index[side + "Hand"], 3, 1]) for side in SIDES}
        if min(drops.values()) < 0.39:
            raise ValueError("A hand is too high for the intended resting guard")
        torso_checks[str(frame)] = drops
    return {
        "materialFaceCounts": {name: len(faces) for name, (_, faces) in subsets.items()},
        "outsideAction": "First and last skin poses held",
        "renderEligibility": "Default purpose, inherited visibility, no shadow override",
        "shoulderToHandDropM": torso_checks,
    }


def prove(stage, terrain, boot, sole, source_rig):
    rig = Rig(stage, stage.GetPrimAtPath(ACTOR))
    anim = rig.query.GetAnimQuery()
    if not anim or len(anim.GetJointTransformTimeSamples()) != 129:
        raise ValueError("Missing expected authored trooper animation")
    tcps = stage.GetTimeCodesPerSecond()
    first = stage.GetStartTimeCode()
    rows = {side: [] for side in SIDES}
    witnesses = {side: [] for side in SIDES}
    upper = np.flatnonzero(rig.points(START)[:, 1] > rig.matrix[3, 1] + 1.0)
    head_path = []
    for frame in np.arange(START, END + PROOF_STEP, PROOF_STEP):
        points = rig.points(frame)
        head_path.append(points[upper])
        for side in SIDES:
            boot_points = points[boot[side]]
            lowest = points[sole[side]]
            boot_clearance = boot_points[:, 1] - terrain.hits(boot_points)[0]
            sole_clearance = lowest[:, 1] - terrain.hits(lowest)[0]
            witnesses[side].append(lowest)
            rows[side].append({
                "frame": float(frame),
                "secondsFromFrame1": float((frame - first) / tcps),
                "soleXYZM": lowest.mean(axis=0).tolist(),
                "minimumSoleClearanceM": float(sole_clearance.min()),
                "minimumBootClearanceM": float(boot_clearance.min()),
            })
    events = []
    for side, intervals in (("Left", [(START, LIFT), (LAND, END)]),
                            ("Right", [(START, END)])):
        cloud = np.asarray(witnesses[side])
        for begin, end in intervals:
            selection = [i for i, row in enumerate(rows[side]) if begin <= row["frame"] <= end]
            samples = [rows[side][i] for i in selection]
            measured = cloud[selection]
            horizontal = measured[:, :, [0, 2]]
            travel = np.linalg.norm(horizontal - horizontal[0], axis=2).max()
            low = min(row["minimumBootClearanceM"] for row in samples)
            high = max(row["minimumSoleClearanceM"] for row in samples)
            if travel > LIMIT or low < -LIMIT or high > LIMIT:
                raise ValueError(f"{side} stance fails F{begin}–{end}: {travel=}, {low=}, {high=}")
            start_points = measured[0]
            witness = start_points[np.argmin(start_points[:, 1] - terrain.hits(start_points)[0])]
            events.append({
                "foot": side.lower(), "event": "touchdown" if begin == LAND else "initial_support",
                "frame": begin, "secondsFromFrame1": (begin - first) / tcps,
                "stanceFramesInclusive": [begin, end],
                "stanceSecondsFromFrame1": [(begin - first) / tcps, (end - first) / tcps],
                "contact": terrain.contact(witness),
                "maxStanceDriftM": float(travel), "minimumBootClearanceM": low,
                "maxMinimumSoleClearanceM": high, "sampleCount": len(samples),
            })
    left = rows["Left"]
    swing = max(row["minimumSoleClearanceM"] for row in left)
    stride = np.linalg.norm(np.asarray(left[-1]["soleXYZM"])[[0, 2]] -
                            np.asarray(left[0]["soleXYZM"])[[0, 2]])
    upper_motion = np.linalg.norm(head_path[-1] - head_path[0], axis=1).max()
    if swing < 0.035 or stride < 0.16 or upper_motion < 0.05:
        raise ValueError("Transfer did not produce the intended skin deformation")
    if min(row["minimumBootClearanceM"] for series in rows.values() for row in series) < -LIMIT:
        raise ValueError("Boot intersects ground during pair transfer")
    return {
        "actor": ACTOR + "/Trooper", "cameraF481": projection(stage, rig.points(END)),
        "events": events, "evaluatedSkinSamples": rows,
        "framesPerSecond": stage.GetFramesPerSecond(), "timeCodesPerSecond": tcps,
        "actionFramesInclusive": [START, END], "authorRateHz": tcps / AUTHOR_STEP,
        "verificationRateHz": tcps / PROOF_STEP, "sourceRestHeightM": 1.83,
        "measuredLeftSoleAdvanceM": float(stride), "maxLeftSoleLiftM": swing,
        "maxUpperBodyVertexDisplacementM": float(upper_motion),
        "sourceAndHoldReadback": state_checks(rig, source_rig),
        "evidence": "OpenUSD weighted skin vertices against composed r002 ground, both quad splits",
        "limits": "Authored surface only. No shader displacement or renderer review.",
    }


def verify_pins(master):
    for relative, wanted in PINS.items():
        if sha256(master / relative) != wanted:
            raise ValueError(f"Input pin mismatch: {relative}")


def publish(master, output):
    if output.exists():
        raise FileExistsError(output)
    verify_pins(master)
    station = json.loads((master / STATION).read_text(encoding="utf-8-sig"))
    matrix = station_matrix(station)
    source = Usd.Stage.Open(str(master / SOURCE))
    rig = Rig(source, source.GetDefaultPrim())
    rest_points = rig.points(Usd.TimeCode.Default())
    toe = rig.rest[rig.index["LeftToe"], 3, :3] - rig.rest[rig.index["LeftFoot"], 3, :3]
    nose = rig.rest[rig.index["FACIAL_LOD1_C_Nose"], 3, :3] - rig.rest[rig.index["Head"], 3, :3]
    if (abs(np.ptp(rest_points[:, 1]) - 1.83) > 0.001 or toe @ FORWARD < 0.14
            or nose @ FORWARD < 0.07):
        raise ValueError("Unexpected supplied rig scale or forward axis")
    boot, sole = foot_ids(rig, rest_points)
    base = master / BASE
    inputs = (master / CROWD, master / REPAIR)
    terrain = Terrain(stage_for(base, inputs), matrix[3, :3])
    offsets = {side: [foot_offset(terrain, matrix, rest_points[boot[side]], advance)
                      for advance in (0, 0.22 if side == "Left" else 0)]
               for side in SIDES}
    layer = author(master / SOURCE, matrix, rig, offsets)
    temp = Path(tempfile.mkdtemp(prefix=".trooper-", dir=output.parent))
    try:
        usd = temp / "hero.usda"
        if not layer.Export(str(usd)):
            raise OSError(f"USD layer write failed: {usd}")
        layer_hash = sha256(usd)
        if layer_hash != LOS_HERO:
            raise ValueError("Generated hero differs from the independently occlusion-checked USD")
        receipt = prove(stage_for(base, (usd, *inputs)), terrain, boot, sole, rig)
        receipt["inputSHA256"] = PINS
        receipt["layerSHA256"] = layer_hash
        receipt["strongestFirst"] = ["hero.usda", CROWD, REPAIR, BASE]
        receipt["independentDescentLOS"] = {
            "receipt": LOS, "meshAndGroundRays": 132, "blockedRays": 0,
            "initialPoseEdgeCropFrames": [450, 454], "maxCropNDC": 0.00764,
            "swingFullyFramed": True,
        }
        (temp / "sole-events.json").write_text(json.dumps(receipt, indent=2, allow_nan=False)
                                                + "\n", encoding="utf-8", newline="\n")
        verify_pins(master)
        temp.rename(output)
    finally:
        if temp.exists():
            shutil.rmtree(temp)


def space_matrices(rig):
    transform = UsdGeom.XformCache()
    to_world = transform.GetLocalToWorldTransform(rig.skeleton.GetPrim())
    return {shape.GetPath(): to_world * transform.GetLocalToWorldTransform(
        shape.GetPrim()).GetInverse() for shape in (rig.root, rig.mesh)}


def swept_extents(rig, frames):
    """Include every sampled skinned point in each schema's local space."""
    spaces = space_matrices(rig)
    swept = {path: np.array([[np.inf] * 3, [-np.inf] * 3]) for path in spaces}
    for frame in frames:
        points = rig.skin_points(frame)
        for path, matrix in spaces.items():
            local = world_points(points, matrix)
            swept[path][0] = np.minimum(local.min(axis=0), swept[path][0])
            swept[path][1] = np.maximum(local.max(axis=0), swept[path][1])
    return {path: extent + np.array([[-0.003], [0.003]]) for path, extent in swept.items()}


def verify_extents(master, usd, frames):
    mask = Usd.StagePopulationMask()
    mask.Add(ACTOR)
    stage = masked_stage(master / BASE, mask, (usd, master / CROWD, master / REPAIR))
    rig = Rig(stage, stage.GetPrimAtPath(ACTOR))
    spaces = space_matrices(rig)
    minimum_margin = {}
    for shape in (rig.root, rig.mesh):
        authored = np.array(shape.GetExtentAttr().Get())
        min_local = np.inf
        min_world = np.inf
        for frame in frames:
            points = rig.skin_points(frame)
            local = world_points(points, spaces[shape.GetPath()])
            min_local = min(min_local, (local.min(axis=0) - authored[0]).min(),
                            (authored[1] - local.max(axis=0)).min())
            bbox = UsdGeom.BBoxCache(frame, [UsdGeom.Tokens.default_, UsdGeom.Tokens.render])
            aligned = bbox.ComputeWorldBound(shape.GetPrim()).ComputeAlignedRange()
            world = world_points(points, rig.matrix)
            min_world = min(min_world, (world.min(axis=0) - np.array(aligned.GetMin())).min(),
                            (np.array(aligned.GetMax()) - world.max(axis=0)).min())
        if not np.isfinite([min_local, min_world]).all() or min(min_local, min_world) <= 0:
            raise ValueError(f"Composed bound clips animated skin at {shape.GetPath()}")
        minimum_margin[str(shape.GetPath())] = {
            "localExtentM": authored.tolist(),
            "minLocalMarginM": float(min_local), "minWorldBBoxMarginM": float(min_world),
        }
    return minimum_margin


def publish_bounded(master, output, checked):
    """Repair culling extents on the exact checked action without changing its pose bytes."""
    if output.exists():
        raise FileExistsError(output)
    verify_pins(master)
    old_usd = checked / "hero.usda"
    old_events = checked / "sole-events.json"
    if sha256(old_usd) != LOS_HERO or sha256(old_events) != SAMPLED_EVENTS:
        raise ValueError("Input action and contact evidence do not match the checked generation")
    layer = Sdf.Layer.OpenAsAnonymous(str(old_usd))
    stage = Usd.Stage.Open(layer)
    rig = Rig(stage, stage.GetPrimAtPath(ACTOR))
    frames = np.arange(START, END + PROOF_STEP, PROOF_STEP)
    for path, extent in swept_extents(rig, frames).items():
        shape = UsdGeom.Boundable(stage.GetPrimAtPath(path))
        shape.CreateExtentAttr().Set(Vt.Vec3fArray([Gf.Vec3f(*corner) for corner in extent]))
    temp = Path(tempfile.mkdtemp(prefix=".trooper-", dir=output.parent))
    try:
        usd = temp / "hero.usda"
        if not layer.Export(str(usd)):
            raise OSError(f"USD layer write failed: {usd}")
        reopened = Sdf.Layer.OpenAsAnonymous(str(usd))
        for path in (rig.root.GetPath(), rig.mesh.GetPath()):
            attribute = reopened.GetAttributeAtPath(path.AppendProperty("extent"))
            prim = reopened.GetPrimAtPath(path)
            prim.RemoveProperty(attribute)
            if prim.IsInert():
                reopened.ScheduleRemoveIfInert(prim)
        if reopened.ExportToString() != Sdf.Layer.FindOrOpen(str(old_usd)).ExportToString():
            raise ValueError("Bounded action changed more than the two extent properties")
        receipt = json.loads(old_events.read_text(encoding="utf-8"))
        receipt["bounds"] = {
            "sampleCount": len(frames), "paddingPerAxisM": 0.003,
            "readback": verify_extents(master, usd, frames),
        }
        receipt["boundsOnlyParentSHA256"] = {"hero.usda": LOS_HERO,
                                             "sole-events.json": SAMPLED_EVENTS}
        receipt["layerSHA256"] = sha256(usd)
        (temp / "sole-events.json").write_text(json.dumps(receipt, indent=2, allow_nan=False)
                                                + "\n", encoding="utf-8", newline="\n")
        verify_pins(master)
        if sha256(old_usd) != LOS_HERO or sha256(old_events) != SAMPLED_EVENTS:
            raise ValueError("Input action changed during bounds verification")
        temp.rename(output)
    finally:
        if temp.exists():
            shutil.rmtree(temp)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--bounds-from", type=Path, help="Exact checked v002 generation to repair")
    args = parser.parse_args()
    if args.bounds_from:
        publish_bounded(args.master, args.output, args.bounds_from)
    else:
        publish(args.master, args.output)
