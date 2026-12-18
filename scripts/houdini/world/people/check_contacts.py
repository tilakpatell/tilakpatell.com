"""Read-only W001 street contact check with stock Python, NumPy, SciPy and OpenUSD.

Run python check_contacts.py STAGE --output RECEIPT.json. Repeat --actors for an
additional group. The default F1–25 scan samples at 120 Hz if the group moves.
Measured lower geometry clearance is a screen. It does not prove loaded stance.
"""

import argparse
from collections import Counter
from fractions import Fraction
from hashlib import file_digest, sha256 as digest_bytes
import json
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdSkel, Vt
from scipy.spatial import cKDTree


TOWN = "/World/MosEisley"
CAMERA = f"{TOWN}/Cameras/world_street"
GROUND = (
    "/World/Land/region/mos_eisley/land",
    *(f"{TOWN}/Ground/{name}" for name in ("street", "town", "westBay94Support")),
)
R001_INPUTS = {
    "inhabited-stage.usda": "dcfe3280bd1fa4fc019102b5f5e4c99ec88bbd3e8fc6ec1add98aa3d61ae0558",
    "world.usda": "bc70c58d5f632c57b43d954db8f609c0429c117d9018b7897816be754d3feb15",
    "life.usda": "53b92f0cca27a0de43fe06f3b1f6bff9bfc449d8aa6f1b20e21664f6b5bff2e0",
    "bf_gonk.usd": "f1bf870a7a448d9d6ad49496f196cda1491e597340bfd78f4bbc0d7676841f95",
    "bf_treadwell.usd": "3d8c3718f11eab85fdab737ea065c203d656df12f1ece6881f5b9f6e168881ca",
    "bf_scurrier.usd": "c1f0136f8b2a91a7733f4ff114cfc9e10d486e95c4fd46355050882acada49ce",
}
R001_RIG_COUNTS = {"bf_gonk.usd": 72, "bf_treadwell.usd": 54, "bf_scurrier.usd": 112}
R001_RIG_POINTERS = {
    "bf_gonk.usd": "895b685df2db50fa8bbdb719154bd5aa11974dcb3def43b795f930e736b77e32",
    "bf_treadwell.usd": "e21d3ceaf78d94703855349b157af134032ee271e2b5ee9d78a7e9965219b5d2",
    "bf_scurrier.usd": "baed896f5e0e1e5b4f3490782adae92916595ec7a5c272928c7e5512d4db59e7",
}
SCALE = "xformOp:scale"
ORDER = "xformOpOrder"


def world_points(points, matrix):
    matrix = np.asarray(matrix)
    return np.asarray(points, dtype=float) @ matrix[:3, :3] + matrix[3, :3]


class GroundTriangles:
    def __init__(self, triangles, face_ids):
        self.triangles = triangles
        self.face_ids = face_ids
        xz = triangles[:, :, (0, 2)]
        centers = xz.mean(axis=1)
        self.tree = cKDTree(centers)
        self.radius = np.linalg.norm(xz - centers[:, None, :], axis=2).max(initial=0) + 1e-8

    def grades(self, points):
        """Return highest vertical triangle hit for each point, regardless of winding."""
        result = np.full(len(points), -np.inf)
        faces = np.full(len(points), -1, dtype=int)
        xz = points[:, (0, 2)]
        hits = self.tree.query_ball_point(xz, self.radius)
        lengths = np.fromiter(map(len, hits), dtype=int, count=len(hits))
        if not lengths.sum():
            return result, faces
        triangles = np.concatenate(hits).astype(int)
        rows = np.repeat(np.arange(len(points)), lengths)
        a, b, c = self.triangles[triangles].transpose(1, 0, 2)
        u, v = (b - a)[:, (0, 2)], (c - a)[:, (0, 2)]
        delta = xz[rows] - a[:, (0, 2)]
        determinant = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
        nonvertical = np.abs(determinant) > 1e-10
        safe_determinant = np.where(nonvertical, determinant, 1)
        s = (delta[:, 0] * v[:, 1] - delta[:, 1] * v[:, 0]) / safe_determinant
        t = (u[:, 0] * delta[:, 1] - u[:, 1] * delta[:, 0]) / safe_determinant
        inside = nonvertical & (s >= -1e-8) & (t >= -1e-8) & (s + t <= 1 + 1e-8)
        heights = a[:, 1] + s * (b[:, 1] - a[:, 1]) + t * (c[:, 1] - a[:, 1])
        np.maximum.at(result, rows[inside], heights[inside])
        winners = inside & (heights == result[rows])
        faces[rows[winners]] = self.face_ids[triangles[winners]]
        return result, faces


def ground_triangles(mesh, state, rectangle, alternate):
    points = world_points(mesh.GetPointsAttr().Get(state.time),
                          state.transforms.GetLocalToWorldTransform(mesh.GetPrim()))
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get(state.time))
    indices = np.asarray(mesh.GetFaceVertexIndicesAttr().Get(state.time))
    offsets = np.cumsum(counts, dtype=np.int64) - counts
    lo, hi = rectangle
    holes = np.asarray(mesh.GetHoleIndicesAttr().Get(state.time), dtype=int)
    triangle_groups, face_groups = [], []
    for size in np.unique(counts):
        face_ids = np.flatnonzero(counts == size)
        if holes.size:
            face_ids = face_ids[~np.isin(face_ids, holes)]
        rings = indices[offsets[face_ids, None] + np.arange(size)]
        x = points[rings, 0]
        z = points[rings, 2]
        keep = ((x.max(axis=1) >= lo[0]) & (x.min(axis=1) <= hi[0])
                & (z.max(axis=1) >= lo[1]) & (z.min(axis=1) <= hi[1]))
        rings = rings[keep]
        if not rings.size:
            continue
        if size not in (3, 4):
            raise ValueError(f"Expected triangles or quads in contact area: {mesh.GetPath()}")
        if alternate and size == 4:
            rings = rings[:, [1, 2, 3, 0]]
        for index in range(1, size - 1):
            triangle_groups.append(points[rings[:, [0, index, index + 1]]])
            face_groups.append(face_ids[keep])
    if triangle_groups:
        return GroundTriangles(np.concatenate(triangle_groups), np.concatenate(face_groups))
    return GroundTriangles(np.empty((0, 3, 3)), np.empty(0, dtype=int))


class Pose:
    def __init__(self, frame):
        self.time = Usd.TimeCode(frame)
        self.transforms = UsdGeom.XformCache(self.time)


def skel_cache_for(prims):
    skel_cache = UsdSkel.Cache()
    for prim in prims:
        if prim.IsA(UsdSkel.Root):
            skel_cache.Populate(UsdSkel.Root(prim), Usd.TraverseInstanceProxies())
    return skel_cache


def geometry(actor, state):
    prims = list(Usd.PrimRange(actor, Usd.TraverseInstanceProxies()))
    skel_cache = skel_cache_for(prims)
    result = []
    for prim in prims:
        mesh = UsdGeom.Mesh(prim)
        if not mesh or mesh.ComputeVisibility(state.time) == UsdGeom.Tokens.invisible:
            continue
        points = mesh.GetPointsAttr().Get(state.time)
        if not points:
            continue
        transform = state.transforms.GetLocalToWorldTransform(prim)
        skin = skel_cache.GetSkinningQuery(prim)
        if skin:
            binding = UsdSkel.BindingAPI(prim).GetInheritedSkeleton()
            skeleton = skel_cache.GetSkelQuery(binding)
            points = Vt.Vec3fArray(points)
            if not skeleton or not skin.ComputeSkinnedPoints(
                    skeleton.ComputeSkinningTransforms(state.time), points, state.time):
                raise ValueError(f"Failed to evaluate skin: {prim.GetPath()}")
            # ComputeSkinnedPoints returns skeleton space.
            transform = state.transforms.GetLocalToWorldTransform(binding.GetPrim())
        elif UsdSkel.BindingAPI(prim).GetInheritedSkeleton():
            raise ValueError(f"Found inherited skeleton without a skin query: {prim.GetPath()}")
        result.append(world_points(points, transform))
    if not result:
        raise ValueError(f"No visible geometry: {actor.GetPath()}")
    points = np.concatenate(result)
    if not np.isfinite(points).all():
        raise ValueError(f"Nonfinite geometry: {actor.GetPath()}")
    return points


def masked_stage(path, mask, overlays=()):
    root = Sdf.Layer.FindOrOpen(str(path.resolve()))
    if not root:
        raise ValueError(f"Cannot open base stage: {path}")
    if overlays:
        session = Sdf.Layer.CreateAnonymous("life-check.usda")
        session.subLayerPaths = [layer.identifier if isinstance(layer, Sdf.Layer)
                                 else str(layer.resolve()) for layer in overlays]
        return Usd.Stage.OpenMasked(root, session, mask)
    return Usd.Stage.OpenMasked(root, mask)


def sha256(path):
    with path.open("rb") as source:
        return file_digest(source, "sha256").hexdigest()


def verify_r001_inputs(stage):
    pinned = {name: set() for name in R001_INPUTS}
    for layer in stage.GetUsedLayers():
        path = Path(layer.realPath)
        if path.name in pinned:
            pinned[path.name].add(sha256(path))
    expected = {name: {digest} for name, digest in R001_INPUTS.items()}
    for name, digest in R001_RIG_POINTERS.items():
        expected[name].add(digest)
    if pinned != expected:
        raise ValueError(f"Temporary repair requires exact r001 and actor source hashes: {pinned}")


def source_scale(prim_spec):
    attribute = prim_spec.attributes.get(SCALE)
    return tuple(attribute.default) if attribute and attribute.default else None


def scale_omissions(actors):
    missing = Counter()
    examples = {}
    for actor in actors:
        order = actor.GetAttribute(ORDER).Get() or []
        source = next((spec for spec in actor.GetPrimStack()[1:] if source_scale(spec)), None)
        if not source or source_scale(source) == (1, 1, 1) or SCALE in order:
            continue
        key = f"{source.layer.realPath}<{source.path}>"
        missing[key] += 1
        examples[key] = {"sourceScale": source_scale(source), "example": str(actor.GetPath())}
    return {key: {"count": count, **examples[key]} for key, count in missing.items()}


def open_baseline(path, group):
    mask = Usd.StagePopulationMask()
    mask.Add(group)
    return masked_stage(path, mask)


def type_repair(path, group, restore_scale):
    before = open_baseline(path, group)
    verify_r001_inputs(before)
    old = before.GetPrimAtPath(group)
    actors = []
    repair = Sdf.Layer.CreateAnonymous("life-r001-rigs.usda")
    for actor in old.GetChildren():
        references = [spec for spec in actor.GetPrimStack()[1:] if spec.typeName == "SkelRoot"]
        if actor.GetTypeName() != "Xform" or not references:
            continue
        spec = Sdf.CreatePrimInLayer(repair, actor.GetPath())
        spec.typeName = "SkelRoot"
        original = references[0]
        order = actor.GetAttribute(ORDER).Get()
        scale = source_scale(original)
        if (not scale or not np.isfinite(scale).all() or not (np.asarray(scale) > 0).all()
                or SCALE in order or list(order) != ["xformOp:translate", "xformOp:rotateY"]
                or tuple(actor.GetAttribute(SCALE).Get()) != scale):
            raise ValueError(f"Unexpected authored placement scale stack: {actor.GetPath()}")
        if restore_scale and scale != (1, 1, 1):
            attribute = Sdf.AttributeSpec(spec, ORDER, Sdf.ValueTypeNames.TokenArray,
                                          Sdf.VariabilityUniform)
            attribute.default = Vt.TokenArray([*order, SCALE])
        actors.append((actor, original, scale))
    counts = Counter(Path(original.layer.realPath).name for _, original, _ in actors)
    if counts != R001_RIG_COUNTS:
        raise ValueError(f"Unexpected r001 rig population: {counts}")
    session = Sdf.Layer.CreateAnonymous("life-skelroot-test.usda")
    session.subLayerPaths = [repair.identifier]
    after = Usd.Stage.OpenMasked(before.GetRootLayer(), session, before.GetPopulationMask())
    pose = Pose(1)
    measured_sources, verified = {}, []
    for actor, original, scale in actors:
        fixed = after.GetPrimAtPath(actor.GetPath())
        expected_matrix = np.array(pose.transforms.GetLocalToWorldTransform(actor))
        if restore_scale:
            expected_matrix[:3, :3] *= np.asarray(scale)[:, None]
        fixed_matrix = np.asarray(pose.transforms.GetLocalToWorldTransform(fixed))
        if (not fixed.IsA(UsdSkel.Root) or not fixed.IsInstance()
                or original not in fixed.GetPrimStack()
                or actor.GetMetadata("references") != fixed.GetMetadata("references")
                or not np.allclose(expected_matrix, fixed_matrix, rtol=0, atol=1e-9)):
            raise ValueError(f"Root type, source or pose verification failed: {actor.GetPath()}")
        prims = list(Usd.PrimRange(fixed, Usd.TraverseInstanceProxies()))
        cache = skel_cache_for(prims)
        meshes = [prim for prim in prims if prim.IsA(UsdGeom.Mesh)
                  and UsdSkel.BindingAPI(prim).GetInheritedSkeleton()]
        if not meshes or any(not cache.GetSkinningQuery(mesh) for mesh in meshes):
            raise ValueError(f"Skin binding verification failed: {actor.GetPath()}")
        animators = [UsdSkel.Animation(UsdSkel.BindingAPI(prim).GetInheritedAnimationSource())
                     for prim in prims if prim.IsA(UsdSkel.Skeleton)]
        clips = [clip for clip in animators if clip and clip.GetRotationsAttr().GetTimeSamples()]
        if not clips:
            raise ValueError(f"No bound sampled animation: {actor.GetPath()}")
        key = f"{original.layer.realPath}<{original.path}>"
        if key not in measured_sources:
            frames = clips[0].GetRotationsAttr().GetTimeSamples()
            frame_ids = sorted({round(index) for index in np.linspace(0, len(frames) - 1, 9)})
            initial = geometry(fixed, Pose(frames[0]))
            change = 0.0
            for index in frame_ids[1:]:
                points = geometry(fixed, Pose(frames[index]))
                change = max(change, np.linalg.norm(points - initial, axis=1).max())
            if change <= 1e-5:
                raise ValueError(f"No evaluated mesh deformation: {actor.GetPath()}")
            measured_sources[key] = {"representative": str(fixed.GetPath()),
                                     "sampleTimeCodes": [frames[index] for index in frame_ids],
                                     "maxVertexDisplacementM": float(change)}
        verified.append(str(actor.GetPath()))
    return repair, {
        "verifiedIds": verified, "uniqueSourceDeformations": measured_sources,
        "sourceCounts": counts, "ignoredSourceScalesBeforeRepair": scale_omissions(old.GetChildren()),
        "sourceScaleRestored": restore_scale,
        "rule": ("Temporary exact-r001 overlay. Every source reference, instance, F1 world position, "
                 "heading and skin query verified. Effective matrix scales only by inherited normalization "
                 "when requested. Use one repair layer. Remove it for a new Town Life producer version."),
    }


def motion_channels(actor):
    transform_samples = set()
    geometry_samples = set()
    animation = []
    for prim in Usd.PrimRange(actor, Usd.TraverseInstanceProxies()):
        xform = UsdGeom.Xformable(prim)
        if xform:
            transform_samples.update(xform.GetTimeSamples())
        mesh = UsdGeom.Mesh(prim)
        if mesh:
            geometry_samples.update(mesh.GetPointsAttr().GetTimeSamples())
        skeleton = UsdSkel.Skeleton(prim)
        if not skeleton:
            continue
        bound = UsdSkel.BindingAPI(prim).GetInheritedAnimationSource()
        source = UsdSkel.Animation(bound) if bound else None
        animation.append({
            "skeleton": str(prim.GetPath().MakeRelativePath(actor.GetPath())),
            "joints": len(skeleton.GetJointsAttr().Get() or []),
            "boundClip": str(bound.GetName()) if bound else None,
            "samples": [len(attr.GetTimeSamples()) for attr in (
                source.GetTranslationsAttr(), source.GetRotationsAttr(), source.GetScalesAttr()
            )] if source else [0, 0, 0],
        })
    return {
        "transformSamples": len(transform_samples), "pointSamples": len(geometry_samples),
        "boundSkeletons": animation,
    }


def stationary(channels):
    return not (channels["transformSamples"] or channels["pointSamples"]
                or any(any(clip["samples"]) for clip in channels["boundSkeletons"]))


def measure(actor, pose, terrain):
    points = geometry(actor, pose)
    # Bottom band is a geometric probe, including intentional skids or other low detail.
    low = points[points[:, 1] <= points[:, 1].min() + .05]
    grade = np.full(len(low), -np.inf)
    sources = np.full(len(low), "", dtype=object)
    faces = np.full(len(low), -1, dtype=int)
    for name, triangles in terrain:
        height, face = triangles.grades(low)
        higher = height > grade
        grade[higher], faces[higher], sources[higher] = height[higher], face[higher], name
    found = np.isfinite(grade)
    gaps = low[found, 1] - grade[found]
    closest = None
    if len(gaps):
        index = np.flatnonzero(found)[gaps.argmin()]
        closest = {"pointM": low[index].tolist(), "gradeM": float(grade[index]),
                   "groundPrim": sources[index], "face": int(faces[index])}
    root = pose.transforms.GetLocalToWorldTransform(actor).ExtractTranslation()
    return {
        "timeCode": pose.time.GetValue(), "rootM": list(root),
        "geometryHeightM": float(np.ptp(points[:, 1])), "bottomBandCentroidM": low.mean(axis=0).tolist(),
        "lowestVertexGapM": float(gaps.min()) if len(gaps) else None,
        "highestBandVertexGapM": float(gaps.max()) if len(gaps) else None,
        "measuredVertices": len(gaps), "bandVertices": len(low), "lowestGapVertex": closest,
    }


def audit(path, groups, ids, camera_path, distance, start, end, frequency, overlays,
          overlay_paths=()):
    mask = Usd.StagePopulationMask()
    for prim_path in (*groups, camera_path, *GROUND):
        mask.Add(prim_path)
    stage = masked_stage(path, mask, overlays)
    if UsdGeom.GetStageMetersPerUnit(stage) != 1 or UsdGeom.GetStageUpAxis(stage) != "Y":
        raise ValueError("Expected Y-up and 1 metre per unit")
    rate = stage.GetTimeCodesPerSecond()
    pose = Pose(start)
    camera = UsdGeom.Camera.Get(stage, camera_path)
    if not camera:
        raise ValueError(f"Missing camera: {camera_path}")
    frustum = camera.GetCamera(pose.time).frustum
    frustum.SetNearFar(Gf.Range1d(frustum.GetNearFar().GetMin(), distance))
    bbox = UsdGeom.BBoxCache(pose.time, ["default", "render"])
    eye = frustum.GetPosition()
    # 2× range also covers frustum edge rays. Include explicit diagnostic IDs outside view.
    include = [np.asarray(eye)[[0, 2]] + sign * distance * 2 for sign in (-1, 1)]
    actors, catalog = [], {}
    for group in groups:
        root = stage.GetPrimAtPath(group)
        if not root:
            raise ValueError(f"Missing actor group: {group}")
        for actor in root.GetChildren():
            if UsdGeom.Imageable(actor).ComputeVisibility(pose.time) == UsdGeom.Tokens.invisible:
                continue
            kind = actor.GetCustomDataByKey("tat:kind") or str(actor.GetTypeName())
            key = actor.GetPrototype().GetPath() if actor.IsInstance() else actor.GetPath()
            if key not in catalog:
                catalog[key] = {"example": str(actor.GetPath()), "kinds": Counter(),
                                "motion": motion_channels(actor)}
            channels = catalog[key]["motion"].copy()
            channels["rootTransformSamples"] = len(UsdGeom.Xformable(actor).GetTimeSamples())
            catalog[key]["kinds"][kind] += 1
            bounds = bbox.ComputeWorldBound(actor)
            if not frustum.Intersects(bounds) and str(actor.GetName()) not in ids:
                continue
            aligned = bounds.ComputeAlignedRange()
            include.extend(np.asarray(p)[[0, 2]] for p in (aligned.GetMin(), aligned.GetMax()))
            actors.append((float((aligned.GetMidpoint() - eye).GetLength()), actor, kind, channels))
    found_ids = {str(actor.GetName()) for _, actor, _, _ in actors}
    if missing_ids := sorted(ids - found_ids):
        raise ValueError(f"Missing or hidden requested actors: {missing_ids}")
    rect = np.min(include, axis=0), np.max(include, axis=0)
    meshes = {name: UsdGeom.Mesh.Get(stage, name) for name in GROUND}
    missing = [name for name, mesh in meshes.items() if not mesh]
    if missing:
        raise ValueError(f"Missing supporting surfaces: {missing}")
    terrain = [(f"{name}#diag{int(alternate)}", ground_triangles(mesh, pose, rect, alternate))
               for name, mesh in meshes.items() for alternate in (False, True)]
    step = Fraction(str(rate)) / frequency
    interval = Fraction(str(end)) - Fraction(str(start))
    frames = [float(Fraction(str(start)) + index * step) for index in
              range(int(interval / step) + 1)]
    rows = []
    for depth, actor, kind, channels in sorted(actors, key=lambda entry: entry[0]):
        evaluations = frames[:1] if stationary(channels) and not channels["rootTransformSamples"] else frames
        measured = [measure(actor, Pose(frame), terrain) for frame in evaluations]
        centers = np.array([row["bottomBandCentroidM"] for row in measured])[:, [0, 2]]
        gaps = [row["lowestVertexGapM"] for row in measured if row["lowestVertexGapM"] is not None]
        rows.append({
            "prim": str(actor.GetPath()), "kind": kind, "cameraDistanceM": depth,
            "motion": channels, "lowestVertexGapRangeM": [min(gaps), max(gaps)] if gaps else None,
            "bottomBandTravelXZMaxM": float(np.linalg.norm(centers - centers[0], axis=1).max()),
            "measurements": measured,
        })
    sources = {}
    for layer in stage.GetUsedLayers():
        file = Path(layer.realPath)
        if file.is_file() and file.suffix.lower() in {".usd", ".usda", ".usdc"}:
            sources[file.as_posix()] = sha256(file)
    return {
        "stage": str(path.resolve()), "overlays": [str(layer.resolve()) for layer in overlay_paths],
        "camera": camera_path, "frustumDepthM": distance,
        "unit": "m", "upAxis": "Y", "timeCodesPerSecond": rate,
        "requestedWindowTimeCodes": [start, end], "sampleRateHz": frequency,
        "limits": ("Camera candidates at first time code before occlusion, with IDs optionally forced. "
                   "Static geometry measured once. Upper envelope of both authored mesh quad splits. "
                   "No shader displacement, foot labels, stance force, wheel roll or street sweep evidence."),
        "sourceLayers": sources, "catalog": list(catalog.values()), "actors": rows,
    }


def write_verified_outputs(files):
    """Reject changed output targets before creating any artifact."""
    for path, data in files.items():
        if path.exists() and path.read_bytes() != data:
            raise ValueError(f"Output already exists with different bytes: {path}")
    for path, data in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            with path.open("xb") as destination:
                destination.write(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--actors", action="append")
    parser.add_argument("--overlay", type=Path, action="append", default=[])
    parser.add_argument("--repair-layer", type=Path, help="Write a private, exact-r001 baseline rig repair")
    parser.add_argument("--restore-scale", action="store_true",
                        help="Restore inherited scale in the rig repair as well")
    parser.add_argument("--id", action="append", default=[])
    parser.add_argument("--camera", default=CAMERA)
    parser.add_argument("--distance", type=float, default=110)
    parser.add_argument("--start", type=float, default=1)
    parser.add_argument("--end", type=float, default=25)
    parser.add_argument("--frequency", type=int, default=120)
    args = parser.parse_args()
    if args.frequency <= 0 or args.distance <= 0 or args.end < args.start:
        parser.error("Nonpositive distance or frequency, or reversed frame range")
    if args.restore_scale and not args.repair_layer:
        parser.error("--restore-scale requires --repair-layer")
    if args.repair_layer and args.overlay:
        parser.error("An exact-r001 repair cannot be generated with other overlays")
    if args.repair_layer and (args.repair_layer.suffix != ".usda"
                              or args.repair_layer.resolve() == args.output.resolve()):
        parser.error("Repair output must be a separate .usda path")
    baseline_group = f"{TOWN}/Town/Life"
    repair, proof = (type_repair(args.stage, baseline_group, args.restore_scale)
                     if args.repair_layer else (None, None))
    overlays = ([repair] if repair else []) + args.overlay
    overlay_paths = ([args.repair_layer] if repair else []) + args.overlay
    result = audit(args.stage, args.actors or [baseline_group], set(args.id),
                   args.camera, args.distance, args.start, args.end, args.frequency, overlays,
                   overlay_paths)
    files = {}
    if repair:
        files[args.repair_layer] = repair.ExportToString().encode("utf-8")
        proof["overlaySha256"] = digest_bytes(files[args.repair_layer]).hexdigest()
        result["typeRepair"] = proof
    files[args.output] = (json.dumps(result, indent=2, allow_nan=False, sort_keys=True) + "\n").encode("utf-8")
    if repair:
        verify_r001_inputs(open_baseline(args.stage, baseline_group))
    write_verified_outputs(files)


if __name__ == "__main__":
    main()
