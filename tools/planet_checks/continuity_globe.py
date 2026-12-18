"""Read-only native map, archived backdrop bend and W001 globe registration."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from pxr import Sdf, Usd, UsdGeom, UsdRender, UsdShade


from continuity_registration import direction, direction_of, index_of


CAMERA = "renders/2026-12-18-scene-W001/cameras/globe.usda"
DIAGNOSTIC = "renders/2026-12-18-scene-W001/diagnostic-r001/render.usda"
SHELL = "renders/2026-12-18-scene-W001/globe-v002/surface.usdc"
BACKDROP = "planet/map/backdrop/v001"
BACKDROP_BINDING = "surfaces/binding_mouth-v3/v007/binding.usdc"
ARCHIVED_BEND = "stage/full/v004/sphere.usdc"
ANCHOR = (33.6, 8.0)
RADIUS = 5232500.0
INPUT_PINS = {
    "planet/map/current.json": "8879648ff7cc7c219eb2a0e42bd838fa508686697427ecaa6dae43220d4ad123",
    "planet/map/v002/meta.json": "d2d594dc498ba8a29929d42b6a2880d05fc0e3b7790b05d733a1a8dd51c0cf3a",
    "planet/map/v002/planet/height.npy": "65070737187f212c873772b5504ad4a9d9b76a3fd0751be6e79aa926fd3faf36",
    "planet/map/v002/planet/masks.npy": "17ebe01dbfc3c45e7f44b5bc6fa3d8aa0a2c50f8dd36d4473ded34831c86648f",
    CAMERA: "03d01b82983f5fa606e7beb452b861cc98bb39b6bfdb344907a117967083739e",
    DIAGNOSTIC: "eefc66049b476f418f17fc6f414cf47b6487d9ba5b887570b284d0ae54a5fd80",
    SHELL: "8b21733532b8f15df384696bc5e4a863786ead4a4c7d6e27a7a3419ffc6bb22b",
}


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify_pins(root):
    for filename, expected in INPUT_PINS.items():
        if digest(root / filename) != expected:
            raise ValueError(f"Unexpected input SHA-256: {filename}")


def read_camera(path, minimum, maximum, rotation):
    stage = Usd.Stage.Open(str(path), load=Usd.Stage.LoadNone)
    if UsdGeom.GetStageUpAxis(stage) != "Y" or UsdGeom.GetStageMetersPerUnit(stage) != 1:
        raise ValueError("W001 camera must be Y-up and measured in metres")
    prim = UsdGeom.Camera.Get(stage, "/World/W001Cameras/globe")
    camera = prim.GetCamera(Usd.TimeCode(1))
    transform = np.array(camera.transform)
    eye = transform[3, :3]
    center = np.array([0, -RADIUS, 0])
    delta = eye - center
    distance = np.linalg.norm(delta)
    if (not np.isfinite(transform).all() or abs(distance - 19000000.0) > 0.001
            or np.linalg.norm(transform[:3, :3] @ transform[:3, :3].T - np.eye(3)) > 1e-10
            or abs(np.linalg.det(transform[:3, :3]) - 1) > 1e-10
            or np.linalg.norm(unit(delta) - transform[2, :3]) > 1e-10
            or camera.horizontalApertureOffset or camera.verticalApertureOffset
            or not prim.GetResetXformStack()):
        raise ValueError("Unexpected camera position, orientation, or projection")
    gate = np.array([camera.horizontalAperture, camera.verticalAperture])
    limits = np.array([camera.clippingRange.min, camera.clippingRange.max])
    scalar_projection = np.array([*gate, camera.focalLength, *limits])
    if (prim.GetProjectionAttr().Get(1) != UsdGeom.Tokens.perspective
            or not np.isfinite(scalar_projection).all() or np.any(scalar_projection <= 0)
            or limits[0] >= limits[1] or not np.isclose(gate[0] / gate[1], 16 / 9)):
        raise ValueError("Camera projection, gate or clip range is invalid")
    result = {}
    for key, radius in (("minimum", RADIUS + minimum), ("datum", RADIUS), ("maximum", RADIUS + maximum)):
        tangent = radius / math.sqrt(distance * distance - radius * radius)
        fraction = 2 * camera.focalLength * tangent / gate
        depth = np.array([distance - radius, distance + radius])
        if np.any(fraction >= 1) or limits[0] >= depth[0] or limits[1] <= depth[1]:
            raise ValueError("Envelope clips the gate or clipping planes")
        result[key] = dict(radiusM=radius, angularRadiusDeg=math.degrees(math.asin(radius / distance)),
                           frameFractionWH=fraction.tolist(), perSideMarginWH=((1 - fraction) / 2).tolist(),
                           extentDepthM=depth.tolist(), tangentDepthM=(distance**2-radius**2)/distance)
    sight = rotation.T @ unit(delta)
    latitude = math.asin(sight[1])
    longitude = math.atan2(-sight[2], sight[0])
    east = np.array([-math.sin(longitude), 0, -math.cos(longitude)])
    north = np.cross(sight, east)
    geo_screen = transform[:2, :3] @ rotation @ np.column_stack((east, north))
    if np.linalg.det(geo_screen) < 0.999999 or min(np.diag(geo_screen)) <= 0:
        raise ValueError("Globe projection mirrors or inverts local east/north")

    def project(vector):
        radial = rotation @ vector
        line = center + RADIUS * radial - eye
        screen = transform[:3, :3] @ line
        ndc = 2 * camera.focalLength * screen[:2] / (-screen[2] * gate)
        return dict(ndc=ndc.tolist(), visible=bool(radial @ -line > 0))

    return dict(sha256=digest(path), eyeXYZM=eye.tolist(), centerXYZM=center.tolist(),
                centerDistanceM=distance, gateMmWH=gate.tolist(), focalLengthMm=camera.focalLength,
                staticResetXformStack=prim.GetResetXformStack(), clippingM=limits.tolist(), envelope=result,
                centerRayLatLonDeg=list(map(math.degrees, (latitude, longitude))),
                eastNorthToScreenRightUpRows=geo_screen.tolist(),
                northPole=project(np.array([0, 1, 0])), southPole=project(np.array([0, -1, 0])),
                anchor=project(direction(*ANCHOR)))


def read_rasters(root):
    path = root / "planet/map/v002"
    meta = json.loads((path / "meta.json").read_bytes())
    if meta["radiusM"] != RADIUS or meta["region"]["datumM"] != 0:
        raise ValueError("Native radius/datum difference")
    height = np.load(path / "planet/height.npy", mmap_mode="r", allow_pickle=False)
    mask = np.load(path / "planet/masks.npy", mmap_mode="r", allow_pickle=False)
    if (height.shape != (6, 4096, 4096) or mask.shape != (*height.shape, 8)
            or height.dtype != np.dtype("<f4") or mask.dtype != np.dtype("u1")):
        raise ValueError("Native cube dimensions differ")
    labels = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"]
    faces = []
    for face, raster in enumerate(height):
        minimum, maximum = float(raster.min()), float(raster.max())
        if not np.isfinite([minimum, maximum]).all():
            raise ValueError("Nonfinite native face")
        probes = []
        for j, i in ((436, 2739), (2792, 693), (2048, 2048), (0, 4095), (4095, 0)):
            tile = np.fromfile(path / f"tiles/4/{face}/{j//256}_{i//256}.h.bin", dtype="<u2")
            value = float(raster[j, i])
            encoded = meta["tiles"]["heightMinM"] + int(tile.reshape(256,256)[j%256,i%256]) * meta["tiles"]["heightStepM"]
            if abs(encoded - value) > 0.0505:
                raise ValueError(f"Native row or face mismatch at {face}/{j}/{i}")
            probes.append(dict(ji=[j, i], meters=value, encodedMeters=encoded, deltaM=encoded-value,
                               rockSandSaltGravel=list(map(int, mask[face, j, i, :4]))))
        faces.append(dict(face=face, normal=labels[face], heightsM=[minimum, maximum], probes=probes))
    return dict(metaSha256=digest(path / "meta.json"), heightShape=list(height.shape),
                maskShape=list(mask.shape), faces=faces)



def read_coordinates(root):
    catalogue_path = root / "planet/places.json"
    handoff_path = root / "placement/work/mgr-land-v4/reseat-v4-v002.json"
    fixture_path = root / "planet/map/v003-fixtures.json"
    catalogue = json.loads(catalogue_path.read_bytes())
    handoff = json.loads(handoff_path.read_bytes())
    fixture_digest = digest(fixture_path)
    if fixture_digest != "d9a0b6c2ed78528981eca6daf6f2d3b489d9327959756eced52d8a48f50bd1ac":
        raise ValueError("Unexpected L7 fixture digest")
    if (tuple(handoff["chartOriginLatLonDeg"]) != ANCHOR or handoff["radiusM"] != RADIUS
            or handoff["sourcePins"]["places"]["sha256"] != digest(catalogue_path)
            or len(catalogue["places"]) != 35):
        raise ValueError("Place handoff differs from published v4")
    lon = math.radians(ANCHOR[1])
    vertical = direction(*ANCHOR)
    east = np.array([-np.sin(lon), 0, -np.cos(lon)])
    south = -np.cross(vertical, east)
    rotation = np.array([east, vertical, south])
    if not np.isclose(np.linalg.det(rotation), 1):
        raise ValueError("Global cube-to-USD frame is not a proper rotation")

    def arc_m(a, b):
        return float(RADIUS * np.arctan2(np.linalg.norm(np.cross(a, b)), a @ b))

    places = {}
    for site in catalogue["places"]:
        key = site["id"]
        d = direction(site["lat"], site["lon"])
        angular = arc_m(d, vertical) / RADIUS
        xz = (rotation @ d)[[0, 2]] * RADIUS / np.sinc(angular / math.pi)
        authored = np.array([site["regionX"], -site["regionZ"]])
        recipient = handoff["rows"][key]["catalog"]["usdXZ_M"]
        error = float(np.linalg.norm(xz - authored))
        if not np.array_equal(recipient, authored) or error > 0.85:
            raise ValueError(f"Place has inconsistent USD chart coordinates: {key}")
        places[key] = dict(latLon=[site["lat"], site["lon"]], usdXZ_M=recipient,
                           roundedLatLonResidualM=error, nativeParentFaceJI=index_of(d, 4096))

    probes = []
    rows = json.loads(fixture_path.read_bytes())["cubeEdges"]
    if len(rows) != 24 or len({(r["face"],r["edge"]) for r in rows}) != 24:
        raise ValueError("Incomplete L7 directed side fixtures")
    for row in rows:
        first, second = (direction_of(r["face"], r["j"], r["i"], 32768)
                         for r in (row, row["across"]))
        owners = []
        for source, d in ((row, first), (row["across"], second)):
            error = arc_m(d, direction(source["lat"], source["lon"]))
            parent = index_of(d, 4096)
            if error > 0.085 or parent != (source["face"], source["j"]//8, source["i"]//8):
                raise ValueError("L7 coordinate or v002 parent ownership mismatch")
            owners.append(dict(nativeParentFaceJI=parent, printedLatLonResidualM=error,
                               radiusPointInUsdM=((rotation @ d) * RADIUS - [0,RADIUS,0]).tolist()))
        probes.append(dict(face=row["face"], edge=row["edge"], nativeL7CentreGapM=arc_m(first,second),
                           pair=owners))
    return dict(catalogSha256=digest(catalogue_path), landHandoffSha256=digest(handoff_path),
                fixtureSha256=fixture_digest, globalToUsdRotationRows=rotation.tolist(),
                anchorLatLon=list(ANCHOR), places=places, l7DirectedEdgeProbes=probes)


def read_backdrop(root):
    path = root / BACKDROP
    meta = json.loads((path / "meta.json").read_bytes())
    if meta["radiusM"] != RADIUS or tuple(meta["anchorLatLon"]) != ANCHOR:
        raise ValueError("Backdrop anchor or radius mismatch")
    archived_path = root / ARCHIVED_BEND
    archived = Sdf.Layer.FindOrOpen(str(archived_path))
    flat = Usd.Stage.Open(str(path / "backdrop.usdc"), load=Usd.Stage.LoadNone)
    bind_stack = Sdf.Layer.CreateAnonymous(".usda")
    bind_stack.subLayerPaths = [str(root / BACKDROP_BINDING), str(path / "backdrop.usdc")]
    bindings = Usd.Stage.Open(bind_stack, load=Usd.Stage.LoadNone)
    result = {}
    for key in ("inner", "outer"):
        prim_path = "/World/Planet/backdrop/" + key
        mesh = UsdGeom.Mesh.Get(flat, prim_path)
        raw_points = mesh.GetPointsAttr().Get()
        spec = archived.GetAttributeAtPath(prim_path + ".points")
        archived_points = spec.default
        points = len(raw_points)
        if points != len(archived_points):
            raise ValueError("Backdrop bend point count mismatch")
        indices = np.unique(np.linspace(0, points-1, 8193, dtype=np.int32))
        src = np.asarray(raw_points)[indices].astype(np.float64)
        got = np.asarray(archived_points)[indices].astype(np.float64)
        arc = np.hypot(src[:,0], src[:,2])
        factor = (1 + src[:,1] / RADIUS) * np.sinc(arc / (math.pi * RADIUS))
        expected = np.column_stack((src[:,0] * factor, (RADIUS + src[:,1]) * np.cos(arc / RADIUS) - RADIUS, src[:,2] * factor))
        error = np.linalg.norm(got - expected, axis=1)
        recovered = np.linalg.norm(got + [0,RADIUS,0], axis=1) - RADIUS
        worst = int(np.argmax(error))
        binding, _ = UsdShade.MaterialBindingAPI(bindings.GetPrimAtPath(prim_path)).ComputeBoundMaterial()
        if not binding:
            raise ValueError(f"Missing composed backdrop binding for {prim_path}")
        if not np.isfinite(error).all() or float(error[worst]) > 0.08:
            raise ValueError(f"Archived curvature registration exceeds 0.08 m at {prim_path}")
        result[key] = dict(points=points, sampled=len(indices), maxPointErrorM=float(error[worst]),
                           maxDatumHeightErrorM=float(np.max(np.abs(recovered - src[:,1]))),
                           worstFlatXYZM=src[worst].tolist(), worstBentXYZM=got[worst].tolist(),
                           flatSamplesBoundsXYZM=[src.min(axis=0).tolist(),src.max(axis=0).tolist()],
                           effectiveMaterial=str(binding.GetPath()))
    return dict(anchor=list(ANCHOR), bendBytes=archived_path.stat().st_size, archiveScope="regional curvature over, no global shell",
                samples=result)


def read_shell(root, rotation):
    shell = root / SHELL
    scene = root / DIAGNOSTIC
    stage = Usd.Stage.Open(str(scene), load=Usd.Stage.LoadNone)
    layers = {Path(layer.realPath).resolve() for layer in stage.GetLayerStack()}
    if not {shell.resolve(), (root / CAMERA).resolve()} <= layers:
        raise ValueError("Diagnostic does not use the audited shell and camera")
    settings = UsdRender.Settings.Get(stage, "/Render/frame")
    resolution = list(settings.GetResolutionAttr().Get())
    pixel_ratio = settings.GetPixelAspectRatioAttr().Get()
    camera = list(map(str, settings.GetCameraRel().GetTargets()))
    if (UsdGeom.GetStageUpAxis(stage) != "Y" or UsdGeom.GetStageMetersPerUnit(stage) != 1
            or resolution[0] * pixel_ratio * 9 != resolution[1] * 16
            or camera != ["/World/W001Cameras/globe"]):
        raise ValueError("Unexpected diagnostic scale, axis, aspect or camera")
    mesh = UsdGeom.Mesh.Get(stage, "/World/W001Globe/terrain")
    if not mesh or mesh.ComputeLocalToWorldTransform(Usd.TimeCode(1)) != UsdGeom.XformCache().GetLocalToWorldTransform(stage.GetPseudoRoot()):
        raise ValueError("Missing geometry or transformed shell")
    points = np.asarray(mesh.GetPointsAttr().Get(), dtype=np.float64)
    offset = points + [0, RADIUS, 0]
    radial = unit(offset)
    normals = np.asarray(mesh.GetNormalsAttr().Get())
    normal_dot = np.einsum("ij,ij->i", normals, radial)
    quads = np.asarray(mesh.GetFaceVertexIndicesAttr().Get(), dtype=np.int64).reshape(-1, 4)
    side = 256
    count = 6 * side**2
    if (not np.isfinite(points).all() or not np.isfinite(normals).all() or len(points) != count + 2
            or len(quads) != count or not np.all(np.asarray(mesh.GetFaceVertexCountsAttr().Get()) == 4)
            or quads.min() != 0 or quads.max() != len(points)-1 or normal_dot.min() <= 0.999
            or mesh.GetNormalsInterpolation() != UsdGeom.Tokens.vertex):
        raise ValueError("Invalid authored globe topology or outward normals")
    edges = np.sort(np.stack((quads, np.roll(quads, -1, axis=1)), axis=-1), axis=-1).reshape(-1, 2)
    unique, counts = np.unique(edges[:, 0] * len(points) + edges[:, 1], return_counts=True)
    if not np.all(counts == 2) or len(points) - len(unique) + count != 2:
        raise ValueError("Open or nonmanifold globe")
    first = points[quads[:, 0]]
    split = points[quads[:, 2]] - first
    area = np.cross(points[quads[:, 1]] - first, split) + np.cross(split, points[quads[:, 3]] - first)
    if np.any(np.einsum("ij,ij->i", area, radial[quads[:, 0]]) <= 0):
        raise ValueError("Inverted globe polygon")

    pa = UsdGeom.PrimvarsAPI(mesh)
    material, _ = UsdShade.MaterialBindingAPI(mesh).ComputeBoundMaterial()
    networks = {}
    for context, input_name, key in (("mtlx", "base_color", "geomprop"), ("universal", "diffuseColor", "varname")):
        source = material.GetSurfaceOutput("" if context == "universal" else context).GetConnectedSource()
        shade = UsdShade.Shader(source[0].GetPrim())
        source = shade.GetInput(input_name).GetConnectedSource()
        reader = UsdShade.Shader(source[0].GetPrim())
        if reader.GetInput(key).Get() != "planetAlbedo":
            raise ValueError("Globe material does not read planetAlbedo")
        networks[context] = [shade.GetIdAttr().Get(), reader.GetIdAttr().Get()]
    map_dir = root / "planet/map/v002"
    map_meta = json.loads((map_dir / "meta.json").read_bytes())
    channel_names = map_meta["masks"]["channels"][:5]
    pv_values = {}
    for name in ["planetAlbedo", *channel_names]:
        primvar = pa.GetPrimvar(name)
        values = np.asarray(primvar.ComputeFlattened())
        expected_shape = (len(points), 3) if name == "planetAlbedo" else (len(points),)
        if (values.shape != expected_shape or primvar.GetInterpolation() != UsdGeom.Tokens.vertex
                or not np.isfinite(values).all() or values.min() < 0 or values.max() > 1):
            raise ValueError(f"Incomplete globe primvar {name}")
        pv_values[name] = values
    native_height = np.load(map_dir / "planet/height.npy", mmap_mode="r", allow_pickle=False)
    native_masks = np.load(map_dir / "planet/masks.npy", mmap_mode="r", allow_pickle=False)
    # Read one asymmetric set per raster face. Test node radii and masks without loading builder code.
    nodes = np.array([[128,128],[43,167],[213,69],[13,242],[234,31]])
    j, i = nodes.T
    native_j, native_i = nodes.T * 16
    expected_radials = []
    ids = []
    height = []
    masks = []
    for face in range(6):
        vertex = quads[(face * side + j) * side + i, 0]
        ids.extend(vertex)
        expected_radials.extend(direction_of(face, j - 0.5, i - 0.5, side) @ rotation.T)
        height.extend(np.mean(np.stack([native_height[face, native_j + dj, native_i + di]
                                        for dj in (-1, 0) for di in (-1, 0)]), axis=0, dtype=np.float64))
        masks.extend(np.mean(np.stack([native_masks[face, native_j + dj, native_i + di, :5]
                                       for dj in (-1, 0) for di in (-1, 0)]), axis=0, dtype=np.float64) / 255)
    error = np.linalg.norm(points[ids] - (RADIUS + np.array(height))[:, None] * expected_radials + [0, RADIUS, 0], axis=1)
    got_height = np.linalg.norm(offset, axis=1) - RADIUS
    mask_error = np.max(np.abs(np.column_stack([pv_values[name][ids] for name in channel_names]) - masks))
    if error.max() > 0.65 or mask_error > 3e-8:
        raise ValueError("Shell registration diverges from parent v002 heights or masks")
    worst = int(np.argmax(error))

    # Face borders include both ends once; physical neighbors must share one vertex ID.
    ring = np.arange(side + 1)
    edges_ji = np.unique(np.concatenate([
        np.column_stack((ring, np.zeros_like(ring))), np.column_stack((ring, np.full_like(ring, side))),
        np.column_stack((np.zeros_like(ring), ring)), np.column_stack((np.full_like(ring, side), ring)),
    ]), axis=0)
    j, i = edges_ji.T
    corners = np.where(j == side, np.where(i == side, 2, 3), np.where(i == side, 1, 0))
    native_j = j * 16
    native_i = i * 16
    edge_ids = []
    edge_height = []
    edge_masks = []
    max_edge_direction_error = 0.0
    for face in range(6):
        offset_quad = (face * side + np.minimum(j, side-1)) * side + np.minimum(i, side-1)
        ids_face = quads[offset_quad, corners]
        direction_expected = direction_of(face, j-0.5, i-0.5, side) @ rotation.T
        direction_error = np.linalg.norm(radial[ids_face] - direction_expected, axis=1) * RADIUS
        max_edge_direction_error = max(max_edge_direction_error, direction_error.max())
        ns = [(np.clip(native_j + dj, 0, 4095), np.clip(native_i + di, 0, 4095))
              for dj in (-1,0) for di in (-1,0)]
        edge_ids.extend(ids_face)
        edge_height.extend(np.mean([native_height[face, row, col] for row, col in ns], axis=0, dtype=np.float64))
        edge_masks.extend(np.mean([native_masks[face, row, col, :5] for row, col in ns], axis=0, dtype=np.float64)/255)
    welded, group, incidence = np.unique(edge_ids, return_inverse=True, return_counts=True)
    heights_sum = np.bincount(group, weights=edge_height)
    masks_sum = [np.bincount(group, weights=weights) for weights in np.array(edge_masks).T]
    seam_height_error = np.max(np.abs(got_height[welded] - heights_sum / incidence))
    seam_mask_error = np.max(np.abs(np.column_stack([pv_values[name][welded] for name in channel_names])
                                    - np.array(masks_sum).T / incidence[:, None]))
    if (dict(zip(*np.unique(incidence, return_counts=True))) != {2: 3060, 3: 8}
            or max_edge_direction_error > 0.65 or seam_height_error > 0.65 or seam_mask_error > 3e-8):
        raise ValueError("A globe seam is unwelded or samples the wrong parent values")
    return dict(shellSha256=digest(shell), diagnosticSha256=digest(scene), camera=camera, resolution=resolution,
                pixelAspectRatio=pixel_ratio, aspectConformPolicy=settings.GetAspectRatioConformPolicyAttr().Get(),
                shellLayer=str(shell.relative_to(root)), vertices=len(points), quads=count, edges=len(unique),
                edgeIncidentFaceCounts=[int(counts.min()), int(counts.max())], radialHeightM=[got_height.min(), got_height.max()],
                minimumOutwardNormalDot=float(normal_dot.min()), facetedAreaKm2=float(np.linalg.norm(area,axis=1).sum()/2e6),
                material=str(material.GetPath()), materialNetworks=networks,
                primvarMinMax={k: [v.min(axis=0).tolist(), v.max(axis=0).tolist()] for k, v in pv_values.items()},
                interiorNativeProbes=len(ids), maxXYZErrorM=float(error[worst]), worstFaceJI=[worst//len(nodes), *nodes[worst % len(nodes)].tolist()],
                maxAbsoluteMaskError=float(mask_error), weldedBoundaryNodes=int((incidence == 2).sum()),
                weldedCornerNodes=int((incidence == 3).sum()),
                seamMaxAngularErrorAtRadiusM=float(max_edge_direction_error), seamMaxHeightErrorM=float(seam_height_error),
                seamMaxAbsoluteMaskError=float(seam_mask_error))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    root = args.master.resolve()
    verify_pins(root)
    raster = read_rasters(root)
    faces = raster["faces"]
    coordinates = read_coordinates(root)
    rotation = np.asarray(coordinates["globalToUsdRotationRows"])
    result = dict(scope="published v002 input and W001 diagnostic shell, camera, materials and coordinate readback",
                  inputSha256=INPUT_PINS,
                  datumAreaKm2=4 * math.pi * (RADIUS / 1000)**2, native=raster, coordinates=coordinates,
                  camera=read_camera(root / CAMERA, min(f["heightsM"][0] for f in faces),
                                     max(f["heightsM"][1] for f in faces), rotation),
                  backdrop=read_backdrop(root), shell=read_shell(root, rotation))
    data = json.dumps(result, indent=2, allow_nan=False) + "\n"
    with args.output.open("x", encoding="utf-8") as stream:
        stream.write(data)


if __name__ == "__main__":
    main()
