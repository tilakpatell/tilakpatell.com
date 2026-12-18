"""Independently read an immutable W001 orbit shell candidate."""

import argparse
from pathlib import Path
import json
import math

import numpy as np
from pxr import Usd, UsdGeom, UsdShade

from continuity_globe import CAMERA, INPUT_PINS, RADIUS, SHELL, digest, read_camera, read_coordinates, unit, verify_pins
from continuity_globe_tiers import CENTER, geographic_ray, radial_pair
from continuity_registration import direction_of, index_of


MESH = "/World/W001Globe/terrain"
TIER_PROOF = "notes/planet-checks/continuity/w001-globe-local-tiers-reviewed.json"
TIER_HASH = "8301bea361922c10eee05b3b04d3648d9394f8123f8b1cf349610456e8077928"
POINT_LIMIT_M = 0.65  # Float32 XYZ precision at up to 10.5 million metres.
HEIGHT_LIMIT_M = 0.80  # Candidate rounds R + h to Float32 before rounding USD XYZ.
MASK_LIMIT = 1.2e-7   # Per-face normalization and weld use several Float32 operations.
ALBEDO_MANIFEST = "surfaces/work/w001-albedo-filter-v001/manifest.json"
ALBEDO_HASH = "d302d92756543c5b92396567a1933c0f8f2ad7884d2f541b1eab94425a69fa94"


def grid_ids(quads):
    side = len(quads)
    ids = np.empty((side + 1, side + 1), dtype=quads.dtype)
    ids[:-1, :-1] = quads[:, :, 0]
    ids[:-1, -1] = quads[:, -1, 1]
    ids[-1, :-1] = quads[-1, :, 3]
    ids[-1, -1] = quads[-1, -1, 2]
    if (not np.array_equal(ids[:-1, 1:], quads[:, :, 1])
            or not np.array_equal(ids[1:, 1:], quads[:, :, 2])
            or not np.array_equal(ids[1:, :-1], quads[:, :, 3])
            or len(np.unique(ids)) != ids.size):
        raise ValueError("Face grid has mismatched quad adjacency or repeated vertices")
    return ids


def source_values(native, face, j, i, side, policy):
    steps = (-0.375, -0.125, 0.125, 0.375) if policy == "footprint" else (0.0,)
    width = native.shape[1]
    scale = width / side

    def axis(nodes):
        x = np.clip(scale * (nodes[:, None] + steps) - 0.5, 0, width-1)
        lo = np.floor(x).astype(np.int32)
        return lo, np.minimum(lo + 1, width-1), x - lo

    jlo, jhi, dj = axis(j)
    ilo, ihi, di = axis(i)
    result = None
    for row, wy in ((jlo, 1-dj), (jhi, dj)):
        for col, wx in ((ilo, 1-di), (ihi, di)):
            weight = wy[:,:,None] * wx[:,None,:]
            samples = native[face, row[:,:,None], col[:,None,:]].astype(np.float64)
            if samples.ndim == 4:
                weight = weight[..., None]
            terms = np.mean(samples * weight, axis=(1,2))
            result = terms if result is None else result + terms
    return result


def geometry(mesh, points, normals, quads, side, rotation):
    counts = np.zeros(len(points), dtype=np.uint8)
    if (mesh.GetNormalsInterpolation() != UsdGeom.Tokens.vertex
            or mesh.GetOrientationAttr().Get() != UsdGeom.Tokens.rightHanded
            or mesh.GetSubdivisionSchemeAttr().Get() != UsdGeom.Tokens.none):
        raise ValueError("Unexpected shell normal, orientation, or subdivision attributes")
    radius_min, radius_max = math.inf, -math.inf
    min_normal_dot, registration_error = 1.0, 0.0
    area = 0.0
    grids = []
    for face, array in enumerate(quads):
        grid = grid_ids(array)
        grids.append(grid)
        counts[grid] += 1
        for start in range(0, side+1, 32):
            j = np.arange(start, min(start+32, side+1))[:, None]
            i = np.arange(side+1)[None, :]
            direction = direction_of(face, j-0.5, i-0.5, side) @ rotation.T
            ids = grid[j, i]
            pos = points[ids].astype(np.float64) - CENTER
            radii = np.linalg.norm(pos, axis=2)
            norm = pos / radii[..., None]
            angular_error = np.linalg.norm(norm-direction, axis=2) * RADIUS
            authored_normals = normals[ids]
            if np.max(np.abs(np.linalg.norm(authored_normals, axis=2)-1)) > 2e-6:
                raise ValueError(f"Non-unit authored normals on face {face}, near row {start}")
            dot = np.einsum("...i,...i->...", authored_normals, norm)
            radius_min, radius_max = min(radius_min, radii.min()), max(radius_max, radii.max())
            min_normal_dot = min(min_normal_dot, dot.min())
            registration_error = max(registration_error, angular_error.max())
        for start in range(0, side, 32):
            ids = array[start:start+32]
            corners = points[ids].astype(np.float64)
            first = corners[:,:,0]
            diagonal = corners[:,:,2] - first
            two_area = np.cross(corners[:,:,1] - first, diagonal) + np.cross(diagonal, corners[:,:,3] - first)
            if np.any(np.einsum("...i,...i->...", first-CENTER, two_area) <= 0):
                raise ValueError(f"Nonpositive polygon winding on face {face}, near row {start}")
            area += np.linalg.norm(two_area, axis=2).sum() / 2
    if registration_error > POINT_LIMIT_M or min_normal_dot <= 0.99:
        raise ValueError("Unexpected globe registration or normal orientation")
    expected = [0, 6*(side-1)**2, 12*(side-1), 8]
    if np.bincount(counts).tolist() != expected:
        raise ValueError("Incorrect vertex ownership multiplicity across faces")
    edge_contacts = np.concatenate([g[[0,-1],1:-1].ravel() for g in grids]
                                   + [g[1:-1,[0,-1]].ravel() for g in grids])
    corners = np.concatenate([g[np.ix_([0,-1],[0,-1])].ravel() for g in grids])
    if not np.all(counts[edge_contacts] == 2) or not np.all(counts[corners] == 3):
        raise ValueError("Inconsistent grid edge welding")
    return grids, dict(radialHeightLimitsM=[radius_min-RADIUS, radius_max-RADIUS],
                       minimumOutwardNormalDot=float(min_normal_dot),
                       verticesByOwnFaceCount=expected,
                       maxAngularAtRadiusM=float(registration_error), facetedAreaKm2=float(area/1e6))


def projected_edges(root, points, grids):
    stage = Usd.Stage.Open(str(root / CAMERA), load=Usd.Stage.LoadNone)
    camera = UsdGeom.Camera.Get(stage, "/World/W001Cameras/globe").GetCamera(1)
    transform = np.asarray(camera.transform)
    position = transform[3,:3]
    focal_px = 3840 * camera.focalLength / camera.horizontalAperture
    histogram = np.zeros(5001, dtype=np.int64)
    maximum = 0.0
    for grid in grids:
        for start in range(0, len(grid), 32):
            segment = points[grid[start:start+33]].astype(np.float64)
            screen = (segment-position) @ transform[:3,:3].T
            screen_xy = -focal_px * screen[:,:,:2] / screen[:,:,2,None]
            visible = np.einsum("...i,...i->...", segment-CENTER, position-segment) > 0
            xstride = min(32, len(segment))
            horizontal = np.linalg.norm(np.diff(screen_xy[:xstride],axis=1),axis=2)
            vertical = np.linalg.norm(np.diff(screen_xy,axis=0),axis=2)
            for lengths, keep in ((horizontal, visible[:xstride,1:] & visible[:xstride,:-1]),
                                  (vertical, visible[1:] & visible[:-1])):
                selected = lengths[keep]
                if len(selected):
                    maximum = max(maximum, selected.max())
                    bins = np.minimum((selected*100).astype(int),5000)
                    histogram += np.bincount(bins,minlength=len(histogram))
    cdf = np.cumsum(histogram)
    if cdf[-1] == 0 or maximum >= 50:
        raise ValueError("No projected edge measurements or histogram overflow")
    values = (np.searchsorted(cdf,[0.50*cdf[-1],0.95*cdf[-1],0.99*cdf[-1]])+0.5)/100
    return dict(bothEndpointsOnVisibleHemisphereCount=int(cdf[-1]), sample="face edges, shared borders counted twice",
                quantileErrorPx4k=0.005, p50p95p99MaxPx4k=[*values.tolist(), float(maximum)],
                p50p95p99MaxPx8k=[*(values*2).tolist(), float(maximum*2)])


def material_connection(output, expected_port):
    source = output.GetConnectedSource() if output else None
    if not source or source[1] != expected_port:
        raise ValueError(f"Missing material connection to {expected_port}")
    return UsdShade.Shader(source[0].GetPrim())


def face_material_uv(root, mesh, side):
    manifest = root / ALBEDO_MANIFEST
    if digest(manifest) != ALBEDO_HASH:
        raise ValueError("Unexpected ground albedo manifest")
    rows = json.loads(manifest.read_bytes())["faces"]
    albedo = {row["face"]: row for row in rows if row["coreCells"] == 2048}
    if set(albedo) != set(range(6)) or any(row["paddedShape"] != [2064,2064,3] for row in albedo.values()):
        raise ValueError("Missing guarded albedo face description")
    assignments = {}
    for subset in UsdGeom.Subset.GetGeomSubsets(mesh, UsdGeom.Tokens.face, "materialBind"):
        indices = np.asarray(subset.GetIndicesAttr().Get())
        if indices.shape != (side**2,):
            raise ValueError("Material subset does not cover exactly one cube face")
        face = int(indices.min() // side**2)
        if face not in range(6) or face in assignments or not np.array_equal(
                np.sort(indices), np.arange(face*side**2, (face+1)*side**2)):
            raise ValueError("Material subset does not partition the cube faces")
        material, _ = UsdShade.MaterialBindingAPI(subset.GetPrim()).ComputeBoundMaterial()
        if not material or str(material.GetPath()) != f"/World/W001Globe/Looks/face_{face}":
            raise ValueError("Subset material does not match its physical face")
        file = manifest.parent / albedo[face]["path"]
        if digest(file) != albedo[face]["sha256"]:
            raise ValueError(f"Filtered albedo bytes differ on face {face}")
        mtlx = material_connection(material.GetSurfaceOutput("mtlx"), "out")
        image = material_connection(mtlx.GetInput("base_color"), "out")
        uv = material_connection(image.GetInput("texcoord"), "out")
        preview = material_connection(material.GetSurfaceOutput(), "surface")
        tex = material_connection(preview.GetInput("diffuseColor"), "rgb")
        read = material_connection(tex.GetInput("st"), "result")
        if (mtlx.GetIdAttr().Get() != "ND_standard_surface_surfaceshader"
                or image.GetIdAttr().Get() != "ND_image_color3"
                or image.GetInput("file").GetAttr().GetColorSpace() != "raw"
                or image.GetInput("uaddressmode").Get() != "clamp"
                or image.GetInput("vaddressmode").Get() != "clamp"
                or uv.GetIdAttr().Get() != "ND_geompropvalue_vector2"
                or uv.GetInput("geomprop").Get() != "st"
                or preview.GetIdAttr().Get() != "UsdPreviewSurface"
                or tex.GetIdAttr().Get() != "UsdUVTexture" or tex.GetInput("sourceColorSpace").Get() != "raw"
                or tex.GetInput("wrapS").Get() != "clamp" or tex.GetInput("wrapT").Get() != "clamp"
                or read.GetIdAttr().Get() != "UsdPrimvarReader_float2" or read.GetInput("varname").Get() != "st"
                or any(Path(node.GetInput("file").Get().resolvedPath).resolve() != file.resolve() for node in (image,tex))):
            raise ValueError(f"Face {face} does not consume the pinned albedo through each raw UV network")
        assignments[face] = dict(material=str(material.GetPath()), albedoSha256=albedo[face]["sha256"],
                                 albedo=str(file.relative_to(root)))
    if len(assignments) != 6:
        raise ValueError("Shell does not have six face texture assignments")
    st = UsdGeom.PrimvarsAPI(mesh).GetPrimvar("st")
    if not st or st.GetInterpolation() != UsdGeom.Tokens.faceVarying or not st.IsIndexed():
        raise ValueError("Shell st is not indexed face-varying")
    texcoords = np.asarray(st.Get())
    uv_indices = np.asarray(st.GetIndices())
    if (texcoords.ndim != 2 or texcoords.shape[1] != 2 or not np.isfinite(texcoords).all()
            or uv_indices.shape != (24*side**2,) or uv_indices.min() < 0 or uv_indices.max() >= len(texcoords)):
        raise ValueError("Malformed cube-face st data")
    uv_indices = uv_indices.reshape(6,side,side,4)
    span = (8 + 2048*np.arange(side+1)/side) / 2064
    maximum = 0.0
    for face in range(6):
        for start in range(0, side, 32):
            stop = min(side,start+32)
            actual = texcoords[uv_indices[face,start:stop]]
            for corner, (dy, dx) in enumerate(((0,0),(0,1),(1,1),(1,0))):
                error_x = np.max(np.abs(actual[:,:,corner,0] - span[None,dx:dx+side]))
                error_y = np.max(np.abs(actual[:,:,corner,1] - (1-span[start+dy:stop+dy,None])))
                maximum = max(maximum, error_x, error_y)
    if maximum > 6e-8:
        raise ValueError("Cube-face st does not match the oriented 8-pixel gutter convention")
    return dict(materialByFace=assignments, faceVaryingVertexCount=uv_indices.size,
                manifestSha256=ALBEDO_HASH, corePixels=2048, gutterPixels=8, maxUVResidual=float(maximum))


def check_native(root, mesh, points, grids, side, policy, camera):
    native = root / "planet/map/v002"
    heights = np.load(native / "planet/height.npy", mmap_mode="r", allow_pickle=False)
    masks = np.load(native / "planet/masks.npy", mmap_mode="r", allow_pickle=False)
    names = json.loads((native / "meta.json").read_bytes())["masks"]["channels"][:5]
    channels = []
    api = UsdGeom.PrimvarsAPI(mesh)
    for name in names:
        primvar = api.GetPrimvar(name)
        if not primvar:
            raise ValueError(f"Missing candidate primvar {name}")
        values = np.asarray(primvar.ComputeFlattened())
        if (primvar.GetInterpolation() != UsdGeom.Tokens.vertex or values.shape != (len(points),)
                or not np.isfinite(values).all() or values.min() < 0 or values.max() > 1):
            raise ValueError(f"Invalid candidate primvar {name}")
        channels.append(values)
    edge = np.arange(1, side)
    ji = np.concatenate([np.array([[0,0],[0,side],[side,0],[side,side]]),
                         np.column_stack((edge, np.zeros_like(edge))),
                         np.column_stack((edge, np.full_like(edge, side))),
                         np.column_stack((np.zeros_like(edge), edge)),
                         np.column_stack((np.full_like(edge, side), edge)),
                         np.rint(np.array([[.5,.5],[.17,.65],[.83,.27],[.05,.95],[.91,.12]])*side).astype(int)])
    local_j, local_i = ji.T
    ids = np.concatenate([grid[local_j, local_i] for grid in grids])
    welded, group, counts = np.unique(ids, return_inverse=True, return_counts=True)
    expected_height = np.concatenate([source_values(heights,f,local_j,local_i,side,policy) for f in range(6)])
    expected_masks = np.concatenate([source_values(masks[..., :5],f,local_j,local_i,side,policy)/255 for f in range(6)])
    height = np.linalg.norm(points[welded].astype(np.float64)-CENTER,axis=1)-RADIUS
    height_error = np.abs(height - np.bincount(group,weights=expected_height)/counts)
    mask_error = np.array([np.max(np.abs(channel[welded] - np.bincount(group, weights=expected)/counts))
                           for channel, expected in zip(channels, expected_masks.T, strict=True)])
    worst = int(np.argmax(height_error))
    source = np.flatnonzero(group == worst)
    if height_error[worst] > HEIGHT_LIMIT_M or mask_error.max() > MASK_LIMIT:
        raise ValueError(f"Parent field residual at {source.tolist()}: {height_error[worst]} m, masks {mask_error.tolist()}")
    least = np.full(len(welded), np.inf)
    greatest = np.full(len(welded), -np.inf)
    np.minimum.at(least, group, expected_height)
    np.maximum.at(greatest, group, expected_height)
    spread = greatest - least
    shared = counts > 1
    eye = np.array(camera["eyeXYZM"])
    from_eye = points[welded].astype(np.float64) - eye
    outward = unit(points[welded].astype(np.float64)-CENTER)
    visible = np.einsum("ij,ij->i", outward, -from_eye) > 0
    if not np.any(visible & shared):
        raise ValueError("No shared cube edge intersects the F1 visible hemisphere")
    stg = Usd.Stage.Open(str(root / CAMERA), load=Usd.Stage.LoadNone)
    tf = np.asarray(UsdGeom.Camera.Get(stg, "/World/W001Cameras/globe").GetCamera(1).transform)

    def describe_spread(node):
        incidents = []
        for sample in np.flatnonzero(group == node):
            face, (j,i) = int(sample//len(ji)), ji[sample%len(ji)]
            d = direction_of(face, j-.5, i-.5, side)
            neighbor_j, neighbor_i = int(np.clip(j,1,side-1)), int(np.clip(i,1,side-1))
            inward = source_values(heights,face,np.array([neighbor_j]),np.array([neighbor_i]),side,policy)[0]
            direction_inward = direction_of(face,neighbor_j-.5,neighbor_i-.5,side)
            arc = RADIUS * np.arctan2(np.linalg.norm(np.cross(d,direction_inward)), d @ direction_inward)
            incidents.append(dict(faceJI=[face,int(j),int(i)],
                                  latLonDeg=np.degrees([np.arcsin(d[1]), np.arctan2(-d[2],d[0])]).tolist(),
                                  preweldHeightM=float(expected_height[sample]), oneNodeInwardJI=[neighbor_j,neighbor_i],
                                  oneNodeInwardArcM=float(arc), oneNodeInwardHeightM=float(inward),
                                  gradeFromWeldToInward=float((inward-height[node])/arc)))
        extent = ((RADIUS + np.array([least[node], greatest[node]]))[:,None] * outward[node]
                  + CENTER - eye)
        angular = np.arctan2(np.linalg.norm(np.cross(*extent)), extent[0] @ extent[1])
        screen = extent @ tf[:3,:3].T
        xy = -3840 * camera["focalLengthMm"]/camera["gateMmWH"][0] * screen[:,:2]/screen[:,2,None]
        return dict(spreadM=float(spread[node]), realizedSharedNodeHeightM=float(height[node]),
                    visibleOnF1=bool(visible[node]), apparentSeparationArcSec=float(np.degrees(angular)*3600),
                    hypotheticalUnweldedScreenSeparation4kPx=float(np.linalg.norm(xy[1]-xy[0])),
                    incidents=incidents)

    worst_spread = describe_spread(int(np.argmax(spread)))
    worst_visible = describe_spread(int(np.argmax(np.where(visible & shared,spread,-1))))
    return dict(policy=policy, distinctProbes=len(welded), maximumHeightResidualM=float(height_error[worst]),
                maxMaskResiduals=dict(zip(names, mask_error.tolist(), strict=True)),
                parentHeightToleranceM=HEIGHT_LIMIT_M, maskTolerance=MASK_LIMIT,
                incidencesBeforeWeld=dict(sharedNodes=int(shared.sum()), medianM=float(np.median(spread[shared])),
                    p95M=float(np.percentile(spread[shared],95)), visibleNodes=int((visible & shared).sum()),
                    visibleP95M=float(np.percentile(spread[visible & shared],95)), worst=worst_spread,
                    worstVisible=worst_visible),
                worstFaceJI=[[int(k//len(ji)), *ji[k%len(ji)].tolist()] for k in source])


def tiers(root, quads, points, side, rotation):
    path = root / TIER_PROOF
    if digest(path) != TIER_HASH:
        raise ValueError("Unexpected original local-tier proof")
    reference = json.loads(path.read_bytes())["samples"]
    report = {}
    for name, row in reference.items():
        ray = geographic_ray(np.array(row["usdXZM"]))
        face, j, i = index_of(rotation.T @ ray, side)
        candidate = radial_pair(ray, points[quads[face,j,i]].astype(np.float64)[None])
        if candidate is None:
            raise ValueError(f"Candidate misses existing {name} radial tier witness")
        baseline = row["globe256"]
        other = {**row["backdrop"], "land4m": row["land4m"], "land1m": row["place1m"]}
        report[name] = dict(latLonDeg=row["latLonDeg"], candidate=candidate, r001=baseline,
                            candidateMinusR001M={k: candidate[k]-baseline[k] for k in candidate},
                            localMinusCandidateM={name: {k: level[k]-candidate[k] for k in candidate}
                                                   for name, level in other.items() if "actualRadialHeightM" in level})
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("shell", type=Path)
    parser.add_argument("shell_sha256")
    parser.add_argument("output", type=Path)
    parser.add_argument("--native-policy", choices=("point","footprint"), default="footprint")
    args = parser.parse_args()
    root = args.master.resolve()
    source = (root / args.shell).resolve()
    expected_hash = args.shell_sha256.lower()
    if (not source.is_relative_to(root / "renders") or source.suffix != ".usdc"
            or args.output.suffix != ".json" or len(expected_hash) != 64
            or any(digit not in "0123456789abcdef" for digit in expected_hash)):
        raise ValueError("Expected a local rendered-workspace USDC, SHA-256 and new JSON output")
    if args.native_policy == "point" and expected_hash != INPUT_PINS[SHELL]:
        raise ValueError("Point policy is restricted to the pinned r001 positive control")
    verify_pins(root)
    if digest(source) != expected_hash:
        raise ValueError("Unexpected shell bytes")
    rotation = np.asarray(read_coordinates(root)["globalToUsdRotationRows"])
    stage = Usd.Stage.Open(str(source), load=Usd.Stage.LoadNone)
    mesh = UsdGeom.Mesh.Get(stage, MESH)
    if (not mesh or UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.y
            or UsdGeom.GetStageMetersPerUnit(stage) != 1
            or not np.array_equal(np.array(mesh.ComputeLocalToWorldTransform(Usd.TimeCode(1))), np.eye(4))):
        raise ValueError("Candidate has different mesh path, stage frame or units")
    count = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
    side = math.isqrt(len(count)//6)
    points = np.asarray(mesh.GetPointsAttr().Get())
    normals = np.asarray(mesh.GetNormalsAttr().Get())
    indices = np.asarray(mesh.GetFaceVertexIndicesAttr().Get())
    if (side not in (256,512,1024) or len(count) != 6*side**2 or not np.all(count == 4)
            or points.shape != (len(count)+2,3) or normals.shape != points.shape
            or not np.isfinite(points).all() or not np.isfinite(normals).all()
            or len(indices) != 4*len(count) or indices.min() != 0 or indices.max() != len(points)-1):
        raise ValueError("Unexpected cube-sphere point, quad or normal arrays")
    quads = indices.reshape(6,side,side,4)
    grids, measured = geometry(mesh, points, normals, quads, side, rotation)
    camera = read_camera(root / CAMERA, *measured["radialHeightLimitsM"], rotation)
    result = dict(shellSha256=args.shell_sha256.lower(), faceCells=side, vertices=len(points),
                  quads=len(count), geometry=measured, camera=camera,
                  projectedEdges=projected_edges(root, points, grids),
                  native=check_native(root, mesh, points, grids, side, args.native_policy, camera),
                  tiers=tiers(root, quads, points, side, rotation))
    if args.native_policy == "footprint":
        result["faceMaterialUV"] = face_material_uv(root, mesh, side)
    data = json.dumps(result, indent=2, allow_nan=False) + "\n"
    with args.output.open("x", encoding="utf-8") as output:
        output.write(data)


if __name__ == "__main__":
    main()
