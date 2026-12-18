"""Build Lars and palace local USD with OpenUSD and NumPy.

Run: python -B farm_palace_build.py --master <tatooine-master> --out <version-dir>
The land lane owns world seats and ground cuts.
"""
import argparse
import json
import os
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt


FARM_ROOT = "/World/Landmarks/LarsHomestead"
PALACE_ROOT = "/World/Landmarks/JabbaPalace"
COURT_XZ = np.array([-38.407502367476, 6.77227892901])
DOME_XZ = np.array([-22.650578319281, 3.993908086339])
COURT_DATUM = 1.0314375162124634
PORTAL_CENTRE = 0.35
TOP_FLOOR = 0.045
LOWER_FLOOR = -5.70
STAIR_LOWER = 8.0
STAIR_UPPER = 17.8
TREAD_COUNT = 35
DOME_ANGLE = 100.0
COURT_ANGLE = 45.0
DINING_ANGLE = 235.0
PLASTER = "models/bf_jabba_palace/v002/textures/palace_plaster_"
COURTYARD = "town/hero/v001/courtyard.usd"
DOME = "models/homestead/v001/homestead.usd"
PALACE = "models/bf_jabba_palace/v002/bf_jabba_palace.usd"
PALACE_INTERIOR = "models/bf_jabba_palace_inside/v002/bf_jabba_palace_inside.usd"

# Architectural instancers retained with their original support cap and gate apron.
# The rest of the map contains detached terrain, rooftops, other interior duplicates and dressing.
PALACE_ARCHITECTURE = frozenset((
    "palace_01_archentrance_01_mesh",
    "palace_01_bd_a_mesh",
    "palace_01_bd_b_mesh",
    "palace_01_terraincap_01_mesh",
    "palace_01_tower_mesh",
    "palace_02_bd_mesh",
    "doorentranceground_01_mesh",
    "doorentrancepalace_03_mesh",
))


def horizontal_axes(yaw):
    turn = np.radians(yaw)
    return np.array([np.cos(turn), -np.sin(turn)]), np.array([np.sin(turn), np.cos(turn)])


def frame_point(x, y, z, yaw, centre=COURT_XZ):
    transverse, outward = horizontal_axes(yaw)
    px, pz = centre + x * transverse + z * outward
    return Gf.Vec3f(float(px), float(y), float(pz))


def wrapper(path, root_path):
    stage = Usd.Stage.CreateNew(str(path))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    stage.SetTimeCodesPerSecond(24)
    stage.SetFramesPerSecond(24)
    stage.SetDefaultPrim(UsdGeom.Xform.Define(stage, "/World").GetPrim())
    UsdGeom.Scope.Define(stage, "/World/Landmarks")
    return stage, UsdGeom.Xform.Define(stage, root_path)


def relative(path, output):
    return os.path.relpath(path, output).replace(os.sep, "/")


def add_reference(stage, prim_path, source, output, xz=None, y=0.0, yaw=None):
    xform = UsdGeom.Xform.Define(stage, prim_path)
    prim = xform.GetPrim()
    source_layer = Sdf.Layer.FindOrOpen(str(source))
    if not source_layer or not source_layer.defaultPrim:
        raise ValueError(f"Missing default prim in {source}")
    prim.GetReferences().AddReference(relative(source, output), f"/{source_layer.defaultPrim}")
    if xz is not None:
        xform.AddTranslateOp().Set(Gf.Vec3d(float(xz[0]), y, float(xz[1])))
    if yaw is not None:
        xform.AddRotateYOp().Set(float(yaw))
    return prim


def arch_planes(centre, floor, width, straight, height, start, end):
    """Plane inequalities enclose a vaulted cutter in transverse, y, radius space."""
    half = width / 2
    planes = [
        ([0, -1, 0], -floor),
        ([0, 0, -1], -start),
        ([0, 0, 1], end),
    ]
    rise = height - straight
    for angle in np.linspace(0, np.pi, 11):
        a = np.cos(angle) / half
        b = np.sin(angle) / rise
        planes.append(([a, b, 0], 1 + a * centre + b * (floor + straight)))
    return planes


def split_polygon(poly, values):
    """Split a polygon against a single plane, interpolating every vertex attribute."""
    inside, outside = [], []
    for i, vertex in enumerate(poly):
        following = (i + 1) % len(poly)
        a, b = values[i], values[following]
        if a <= 0:
            inside.append(vertex)
        if a >= 0:
            outside.append(vertex)
        if (a < 0 < b) or (b < 0 < a):
            cut = vertex + a / (a - b) * (poly[following] - vertex)
            inside.append(cut)
            outside.append(cut)
    return np.asarray(inside), np.asarray(outside)


def cut_source_mesh(mesh, planes, cutter_coords):
    """Subtract a convex aperture while preserving original vertex normals and UVs."""
    points = np.asarray(mesh.GetPointsAttr().Get(), dtype=np.float64)
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
    faces = np.asarray(mesh.GetFaceVertexIndicesAttr().Get()).reshape(-1, 3)
    normals = np.asarray(mesh.GetNormalsAttr().Get(), dtype=np.float64)
    st = UsdGeom.PrimvarsAPI(mesh).GetPrimvar("st")
    uv = np.asarray(st.Get(), dtype=np.float64)
    assert np.all(counts == 3) and normals.shape == points.shape and len(uv) == len(points)
    matrix, offsets = (np.asarray(values) for values in zip(*planes))
    distances = cutter_coords(points) @ matrix.T - offsets
    vertex_planes = distances[faces]
    exterior = np.any(np.all(vertex_planes > 0, axis=1), axis=1)
    interior = np.all(vertex_planes <= 0, axis=(1, 2))
    rebuild = np.flatnonzero(~(exterior | interior))
    corner_attributes = np.column_stack([points, normals, uv, distances])
    new_vertices, new_triangles = [], []
    for face in faces[rebuild]:
        remainder = corner_attributes[face]
        for index in range(len(planes)):
            remainder, outside = split_polygon(remainder, remainder[:, 8 + index])
            if len(outside) >= 3:
                offset = len(points) + len(new_vertices)
                new_vertices.extend(outside[:, :8])
                new_triangles.extend((offset, offset + j, offset + j + 1) for j in range(1, len(outside) - 1))
            if len(remainder) < 3:
                break
    if not new_vertices or not new_triangles:
        raise RuntimeError(f"Aperture produced no boundary in {mesh.GetPath()}")
    result_vertices = np.vstack((corner_attributes[:, :8], np.asarray(new_vertices)))
    result_faces = np.vstack((faces[exterior], new_triangles))
    # Discard degenerate fragments at source vertices resting on one of the cutter planes.
    edges = result_vertices[result_faces[:, 1:], :3] - result_vertices[result_faces[:, :1], :3]
    result_faces = result_faces[np.linalg.norm(np.cross(edges[:, 0], edges[:, 1]), axis=1) > 1e-10]
    used, compact = np.unique(result_faces, return_inverse=True)
    result_vertices = result_vertices[used]
    result_faces = compact.reshape(-1, 3)
    p, n, uv = result_vertices[:, :3], result_vertices[:, 3:6], result_vertices[:, 6:8]
    n /= np.maximum(1e-8, np.linalg.norm(n, axis=1, keepdims=True))
    mesh.GetPointsAttr().Set(Vt.Vec3fArray.FromNumpy(p.astype(np.float32)))
    mesh.GetNormalsAttr().Set(Vt.Vec3fArray.FromNumpy(n.astype(np.float32)))
    mesh.GetFaceVertexCountsAttr().Set(Vt.IntArray.FromNumpy(np.full(len(result_faces), 3, dtype=np.int32)))
    mesh.GetFaceVertexIndicesAttr().Set(Vt.IntArray.FromNumpy(result_faces.flatten().astype(np.int32)))
    mesh.GetExtentAttr().Set([Gf.Vec3f(*p.min(axis=0)), Gf.Vec3f(*p.max(axis=0))])
    st.Set(Vt.Vec2fArray.FromNumpy(uv.astype(np.float32)))
    return {"inputTriangles": len(faces), "outputTriangles": len(result_faces),
            "removedWholeTriangles": int(interior.sum()), "boundaryTriangles": len(rebuild)}


def material(stage, root, master, output):
    """Bind shared scanned plaster on metre-scaled UVs."""
    path = root + "/Looks/ScannedPlaster"
    mat = UsdShade.Material.Define(stage, path)
    surf = UsdShade.Shader.Define(stage, path + "/Surface")
    surf.CreateIdAttr("UsdPreviewSurface")
    surf.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.0)
    surf.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.82)
    mat.CreateSurfaceOutput().ConnectToSource(surf.ConnectableAPI(), "surface")
    uv = UsdShade.Shader.Define(stage, path + "/UV")
    uv.CreateIdAttr("UsdPrimvarReader_float2")
    uv.CreateInput("varname", Sdf.ValueTypeNames.Token).Set("st")
    uv.CreateOutput("result", Sdf.ValueTypeNames.Float2)
    for label, ext, colour, channel, target, output_type in (
        ("Colour", "albedo.jpg", "sRGB", "rgb", "diffuseColor", Sdf.ValueTypeNames.Color3f),
        ("Normals", "normal.png", "raw", "rgb", "normal", Sdf.ValueTypeNames.Normal3f),
        ("Roughness", "arm.png", "raw", "g", "roughness", Sdf.ValueTypeNames.Float),
    ):
        tex = UsdShade.Shader.Define(stage, path + "/" + label)
        tex.CreateIdAttr("UsdUVTexture")
        tex.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(Sdf.AssetPath(relative(master / (PLASTER + ext), output)))
        tex.CreateInput("sourceColorSpace", Sdf.ValueTypeNames.Token).Set(colour)
        tex.CreateInput("wrapS", Sdf.ValueTypeNames.Token).Set("repeat")
        tex.CreateInput("wrapT", Sdf.ValueTypeNames.Token).Set("repeat")
        tex.CreateInput("st", Sdf.ValueTypeNames.Float2).ConnectToSource(uv.ConnectableAPI(), "result")
        tex.CreateOutput(channel, Sdf.ValueTypeNames.Float3 if channel == "rgb" else Sdf.ValueTypeNames.Float)
        if label == "Normals":
            tex.CreateInput("scale", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(2, 2, 2, 1))
            tex.CreateInput("bias", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(-1, -1, -1, 0))
        surf.CreateInput(target, output_type).ConnectToSource(tex.ConnectableAPI(), channel)
    return mat


def face_uv(face):
    points = np.array(face)
    base = points[0]
    axis = points[1] - base
    axis /= np.linalg.norm(axis)
    second = points[-1] - base
    second -= second.dot(axis) * axis
    second /= np.linalg.norm(second)
    return [Gf.Vec2f(*map(float, pair)) for pair in np.column_stack((points @ axis, points @ second)) * 0.5]


def build_mesh(stage, path, polygons, mat):
    points = [point for face in polygons for point in face]
    mesh = UsdGeom.Mesh.Define(stage, path)
    mesh.CreatePointsAttr(points)
    mesh.CreateFaceVertexCountsAttr([len(face) for face in polygons])
    mesh.CreateFaceVertexIndicesAttr(list(range(len(points))))
    mesh.CreateSubdivisionSchemeAttr("none")
    mesh.CreateDoubleSidedAttr(True)
    mesh.CreateExtentAttr([Gf.Vec3f(*map(float, np.min(points, axis=0))), Gf.Vec3f(*map(float, np.max(points, axis=0)))])
    UsdGeom.PrimvarsAPI(mesh).CreatePrimvar(
        "st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.faceVarying
    ).Set([uv for face in polygons for uv in face_uv(face)])
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
    return mesh


def deck_profile():
    positions = np.linspace(STAIR_LOWER, STAIR_UPPER, TREAD_COUNT + 1)
    heights = np.linspace(LOWER_FLOOR, TOP_FLOOR, TREAD_COUNT + 1)
    sections = [(6.35, positions[0], LOWER_FLOOR)]
    for index in range(TREAD_COUNT):
        sections.append((positions[index], positions[index+1], heights[index]))
    sections.append((STAIR_UPPER, 19.64, TOP_FLOOR))
    return sections


def build_stair(stage, path, mat):
    polygons = []
    last_y = LOWER_FLOOR
    left, right = PORTAL_CENTRE - 0.70, PORTAL_CENTRE + 0.70
    def point(x, y, r):
        return frame_point(x, y, r, DOME_ANGLE)
    for start, stop, y in deck_profile():
        if abs(y - last_y) > 1e-8:
            polygons.append([point(left, last_y, start), point(right, last_y, start),
                             point(right, y, start), point(left, y, start)])
        polygons.append([point(left, y, start), point(left, y, stop),
                         point(right, y, stop), point(right, y, start)])
        base = LOWER_FLOOR - 0.30
        polygons.extend((
            [point(left, y, start), point(left, base, start), point(left, base, stop), point(left, y, stop)],
            [point(right, y, stop), point(right, base, stop), point(right, base, start), point(right, y, start)],
            [point(left, base, stop), point(left, base, start), point(right, base, start), point(right, base, stop)],
        ))
        last_y = y
    for r, y in ((6.35, LOWER_FLOOR), (19.64, TOP_FLOOR)):
        polygons.append([point(left, y, r), point(right, y, r), point(right, base, r), point(left, base, r)])
    build_mesh(stage, path, polygons, mat)


def arch_section(width, straight, height):
    yield (-width / 2, 0)
    for angle in np.linspace(np.pi, 0, 19):
        yield (width / 2 * np.cos(angle), straight + (height - straight) * np.sin(angle))
    yield (width / 2, 0)


def build_vault(stage, path, mat, sections, yaw, transverse=0.0):
    outer, inner = [], []
    for r, y, width, straight, height in sections:
        inner.append([frame_point(transverse + x, y + h, r, yaw) for x, h in arch_section(width, straight, height)])
        outer.append([frame_point(transverse + x, y + h, r, yaw) for x, h in arch_section(width+0.32, straight, height+0.16)])
    faces = []
    for slab in (inner, outer):
        for front, back in zip(slab, slab[1:]):
            for i in range(len(back) - 1):
                faces.append([front[i], front[i+1], back[i+1], back[i]])
    for a, b in ((inner[0], outer[0]), (inner[-1], outer[-1])):
        for i in range(len(a) - 1):
            faces.append([a[i], a[i+1], b[i+1], b[i]])
    build_mesh(stage, path, faces, mat)


def transformed_cutter(angle):
    transverse, outward = horizontal_axes(angle)
    def coords(points):
        xz = points[:, [0, 2]]
        return np.column_stack((xz @ transverse, points[:, 1] + COURT_DATUM, xz @ outward))
    return coords


def build_court_entry_ramp(stage, path, mat, court_mesh, angle, centre, start, stop, width):
    """Join the authored landing to the surveyed courtyard underfoot."""
    points = np.asarray(court_mesh.GetPointsAttr().Get())
    triangles = np.asarray(court_mesh.GetFaceVertexIndicesAttr().Get()).reshape(-1, 3)
    projected = transformed_cutter(angle - COURT_ANGLE)(points)
    xyz = projected[triangles]
    x_min, _, r_min = xyz.min(axis=1).T
    x_max, _, r_max = xyz.max(axis=1).T
    xyz = xyz[(r_min <= start) & (r_max >= start) &
              (x_min <= centre + width/2) & (x_max >= centre-width/2)]
    a, b, c = xyz.transpose(1, 0, 2)
    ab, ac = b - a, c - a
    area = ab[:, 0] * ac[:, 2] - ac[:, 0] * ab[:, 2]
    a, ab, ac, area = [arr[abs(area) > 1e-7] for arr in (a, ab, ac, area)]
    transverse = np.linspace(centre-width/2, centre+width/2, 13)
    near, far = [], []
    for t in transverse:
        x, r = t - a[:, 0], start - a[:, 2]
        u = (x * ac[:, 2] - r * ac[:, 0]) / area
        v = (r * ab[:, 0] - x * ab[:, 2]) / area
        inside = (u >= 0) & (v >= 0) & (u+v <= 1)
        elevation = (a[:,1] + u * ab[:,1] + v * ac[:,1])[inside]
        desired = elevation[elevation < -4.7]
        if not len(desired):
            raise ValueError(f"No courtyard floor under {path} at {t}, {start}")
        near.append(frame_point(t, max(desired)+.01, start, angle))
        far.append(frame_point(t, LOWER_FLOOR, stop, angle))
    panels = [[near[i], far[i], far[i+1], near[i+1]] for i in range(len(near)-1)]
    for i in (0, len(near)-1):
        n, f = near[i], far[i]
        panels.append([n, f, Gf.Vec3f(f[0], -6, f[2]), Gf.Vec3f(n[0], -6, n[2])])
    build_mesh(stage, path, panels, mat)


def write_farm(master, output):
    stage, root = wrapper(output / "lars.usda", FARM_ROOT)
    root.GetPrim().SetDocumentation("Source-backed local structures. Farm placement and ground cuts authored by mgr-land.")
    cour = add_reference(stage, FARM_ROOT + "/Courtyard", master / COURTYARD, output, COURT_XZ, COURT_DATUM, COURT_ANGLE)
    dome = add_reference(stage, FARM_ROOT + "/Dome", master / DOME, output, DOME_XZ, yaw=DOME_ANGLE)
    geom = Sdf.Layer.CreateNew(str(output / "lars-geometry.usdc"))
    stage.GetRootLayer().subLayerPaths.append("lars-geometry.usdc")
    stage.SetEditTarget(geom)
    dome_mesh = UsdGeom.Mesh(dome.GetChild("Mesh_0_0"))
    court_mesh = UsdGeom.Mesh(cour.GetChild("Mesh_0_0"))
    raw_court = np.asarray(court_mesh.GetPointsAttr().Get())
    casing = arch_planes(PORTAL_CENTRE, -0.05, 1.21, 1.96, 2.31, -1.4, 3.63)
    slope = (TOP_FLOOR - LOWER_FLOOR) / (STAIR_UPPER - STAIR_LOWER)
    casing.append(([0, 1, -slope], TOP_FLOOR + 2.30 - 1.80 * slope))
    cuts = {"domePorch": cut_source_mesh(dome_mesh, casing, lambda points: points)}
    lower_cut = arch_planes(PORTAL_CENTRE, LOWER_FLOOR - .055, 1.46, 1.90, 2.36, 6.25, 11.25)
    # Rise with stairs so the original vaulted wall clears the ascending passage.
    lower_cut[3:] = [
        ([a, b, -b * slope], h - b * slope * 7.75)
        for (a, b, _), h in lower_cut[3:]
    ]
    cuts["courtyardStair"] = cut_source_mesh(court_mesh, lower_cut, transformed_cutter(DOME_ANGLE - COURT_ANGLE))
    room_cut = arch_planes(0, LOWER_FLOOR - .055, 1.56, 1.90, 2.36, 6.40, 11.25)
    cuts["diningRoom"] = cut_source_mesh(court_mesh, room_cut, transformed_cutter(DINING_ANGLE - COURT_ANGLE))
    home = FARM_ROOT + "/OriginalPassages"
    plaster = material(stage, home, master, output)
    build_stair(stage, home + "/CoveredStair", plaster)
    build_court_entry_ramp(stage, home + "/StairLandingTie", plaster, court_mesh,
                          DOME_ANGLE, PORTAL_CENTRE, 5.65, 6.35, 1.4)
    build_court_entry_ramp(stage, home + "/DiningLandingTie", plaster, court_mesh,
                          DINING_ANGLE, 0.0, 6.25, 7.50, 1.45)
    build_vault(stage, home + "/StairVault", plaster, [
        (7.85, LOWER_FLOOR - 0.02, 1.38, 1.82, 2.28),
        (8.00, LOWER_FLOOR - 0.02, 1.38, 1.82, 2.28),
        (16.05, LOWER_FLOOR + (16.05-8.0)*slope - 0.16, 1.38, 1.82, 2.28),
    ], DOME_ANGLE, PORTAL_CENTRE)
    build_vault(stage, home + "/DomePortalLining", plaster, [
        (17.78, TOP_FLOOR, 1.03, 1.77, 2.08),
        (17.94, TOP_FLOOR, 1.03, 1.77, 2.08),
    ], DOME_ANGLE, PORTAL_CENTRE)
    build_vault(stage, home + "/DiningVault", plaster, [
        (7.82, LOWER_FLOOR, 1.45, 1.85, 2.23),
        (10.15, LOWER_FLOOR, 1.45, 1.85, 2.23),
        (10.95, LOWER_FLOOR, 4.48, 2.05, 2.80),
        (17.10, LOWER_FLOOR, 4.48, 2.05, 2.80),
    ], DINING_ANGLE)
    room_sections = [(7.50, 10.15, 1.45, 1.45), (10.15, 10.95, 1.45, 4.48), (10.95, 17.10, 4.48, 4.48)]
    room_polys = [[frame_point(-front/2, LOWER_FLOOR, a, DINING_ANGLE),
                   frame_point(-back/2, LOWER_FLOOR, b, DINING_ANGLE),
                   frame_point(back/2, LOWER_FLOOR, b, DINING_ANGLE),
                   frame_point(front/2, LOWER_FLOOR, a, DINING_ANGLE)]
                  for a, b, front, back in room_sections]
    build_mesh(stage, home + "/DiningFloor", room_polys, plaster)
    rear = [frame_point(x, LOWER_FLOOR + h, 17.10, DINING_ANGLE) for x, h in arch_section(4.48, 2.05, 2.80)]
    build_mesh(stage, home + "/DiningEndWall", [list(reversed(rear))], plaster)
    geom.Save()
    stage.GetRootLayer().Save()
    xz = raw_court[:, (0, 2)]
    radius = np.linalg.norm(xz, axis=1)
    bearing = (np.degrees(np.arctan2(xz[:, 0], xz[:, 1])) + COURT_ANGLE) % 360
    rim_profile = []
    for start in range(0, 360, 5):
        match = (bearing >= start) & (bearing < start + 5) & (radius >= 10.4)
        rim_profile.append({
            "bearingFromPositiveZDeg": start + 2.5,
            "sampleCount": int(match.sum()),
            "outerRadiusM": float(radius[match].max()),
            "highYLocalM": float(raw_court[match, 1].max() + COURT_DATUM),
        })
    return {"localCuts": cuts, "courtyardRim": rim_profile}


def hull_xz(points):
    def turn(a, b, c):
        return (b[0]-a[0]) * (c[1]-a[1]) - (b[1]-a[1]) * (c[0]-a[0])
    values = sorted(set(tuple(p) for p in np.round(points, 5)))
    lower, upper = [], []
    for order, boundary in ((values, lower), (reversed(values), upper)):
        for point in order:
            while len(boundary) > 1 and turn(boundary[-2], boundary[-1], point) <= 1e-5:
                boundary.pop()
            boundary.append(point)
    return np.asarray(lower[:-1] + upper[:-1])


def instance_geometry(inst, cache):
    """Yield meshes and their composed instance matrices in stage metres."""
    prim = inst.GetPrim()
    stage = prim.GetStage()
    prototypes = inst.GetPrototypesRel().GetTargets()
    assignments = inst.GetProtoIndicesAttr().Get()
    matrices = inst.ComputeInstanceTransformsAtTime(Usd.TimeCode.Default(), Usd.TimeCode.Default())
    world = np.asarray(cache.GetLocalToWorldTransform(prim))
    for backward, matrix in zip(assignments, matrices):
        proto = stage.GetPrimAtPath(prototypes[backward])
        undo_proto = cache.GetLocalToWorldTransform(proto).GetInverse()
        place = np.asarray(matrix) @ world
        for mesh_prim in Usd.PrimRange(proto):
            if mesh_prim.IsA(UsdGeom.Mesh):
                yield UsdGeom.Mesh(mesh_prim), np.asarray(cache.GetLocalToWorldTransform(mesh_prim)*undo_proto) @ place


def palace_foot(stage, building, path, instance, bottom, mat):
    cache = UsdGeom.XformCache()
    prim = building.GetChild("Instances").GetChild(instance)
    points = np.concatenate([np.asarray(mesh.GetPointsAttr().Get()) @ matrix[:3,:3] + matrix[3,:3]
                             for mesh, matrix in instance_geometry(UsdGeom.PointInstancer(prim), cache)])
    floor = points[:,1].min()
    foot_vertices = points[points[:,1] <= floor + .075][:,[0,2]]
    hull = hull_xz(foot_vertices)
    centre = hull.mean(axis=0)
    norms = np.linalg.norm(hull-centre, axis=1)
    expanded = hull + (.22/norms)[:,None]*(hull-centre)
    top = [Gf.Vec3f(float(x), float(floor+.035),float(z)) for x,z in expanded]
    base = [Gf.Vec3f(float(x), bottom,float(z)) for x,z in expanded]
    polygons = [top, list(reversed(base))]
    for i in range(len(top)):
        j = (i+1) % len(top)
        polygons.append([top[j], top[i], base[i], base[j]])
    build_mesh(stage, path, polygons, mat)
    return {"baseY":bottom, "originalLowY":float(floor), "topY":float(floor+.035),
            "outlineXZ":expanded.tolist()}


def palace_apron(stage, path, mat):
    centre = np.asarray([5.20025,19.37925])
    direction = 195.0
    # The outer end is a surveyed tie point for the land lane's approach.
    entries = [(-1.65, 6.15, 2.835), (1.35, 6.15, 2.835), (5.0, 1.85, 2.49)]
    tops = [[frame_point(side*width,y,r,direction,centre) for side in (-1,1)]
            for r,width,y in entries]
    bases = [[Gf.Vec3f(point[0], -1, point[2]) for point in row] for row in tops]
    polygons = []
    for a, b, aa, bb in zip(tops[:-1], tops[1:], bases[:-1], bases[1:]):
        polygons.extend(([a[0], b[0], b[1], a[1]], [a[1], aa[1], bb[1], b[1]],
                         [a[0], aa[0], bb[0], b[0]], [aa[0], bb[0], bb[1], aa[1]]))
    for i in (0, -1):
        polygons.append([*tops[i], *reversed(bases[i])])
    build_mesh(stage, path, polygons, mat)
    return {"yaw":direction,"gateCentreXZ":centre.tolist(),"lastPoint":list(frame_point(0,2.49,5,direction,centre)),
            "grade":(2.835-2.49)/(5-1.35),"gradeStations":entries}


def write_palace(master, output):
    stage, root = wrapper(output / "palace.usda", PALACE_ROOT)
    root.GetPrim().SetDocumentation("Original terrain seat and approach grade required. Source game rocks and duplicate interiors excluded.")
    building = add_reference(stage, PALACE_ROOT + "/Architecture", master / PALACE, output)
    instancers = [child for child in building.GetChild("Instances").GetChildren() if child.IsA(UsdGeom.PointInstancer)]
    names = {p.GetName() for p in instancers}
    assert PALACE_ARCHITECTURE <= names
    for child in instancers:
        if child.GetName() not in PALACE_ARCHITECTURE:
            stage.OverridePrim(child.GetPath()).SetActive(False)
    stage.GetRootLayer().Save()
    foundation = PALACE_ROOT + "/Foundations"
    mat = material(stage, foundation, master, output)
    supports = {name: palace_foot(stage, building, foundation + "/" + name, inst, bottom, mat)
                for name, inst, bottom in (("KeepFooting","palace_02_bd_mesh",-1.0),
                                           ("HighTowerFooting","palace_01_bd_a_mesh",6.65),
                                           ("LookoutFooting","palace_01_tower_mesh",-3.0))}
    approach = palace_apron(stage, foundation + "/GateApron", mat)
    stage.GetRootLayer().Save()
    interior, root = wrapper(output / "palace-interior.usda", PALACE_ROOT)
    root.GetPrim().SetDocumentation("Separate interior source fixture. Requires terrain aperture, route survey and independent shot.")
    add_reference(interior, PALACE_ROOT + "/Interior", master / PALACE_INTERIOR, output)
    interior.GetRootLayer().Save()
    return {"kept": sorted(PALACE_ARCHITECTURE), "excludedInstancers": len(names - PALACE_ARCHITECTURE), "support":supports,"approach":approach}


def terrain_contract():
    def envelope(yaw, a, b, left, right, far_left=None, far_right=None):
        corners = [(left,a),(right,a),(far_right if far_right is not None else right,b),
                   (far_left if far_left is not None else left,b)]
        return [[float(frame_point(t,0,r,yaw)[i]) for i in (0,2)] for t,r in corners]
    return {
        "units":"m",
        "upAxis":"Y",
        "pivotXZ":[-17341.6,47334.1],
        "pivotYawDegrees":0,
        "proposedPivotChartY":123.453461,
        "courtCentreLocalXZ":COURT_XZ.tolist(),
        "courtRimLocalY":0,
        "courtCutDiskRadiusM":11.01,
        "domeCentreLocalXZ":DOME_XZ.tolist(),
        "domeYawDegrees":DOME_ANGLE,
        "domePorchDeckLocalY":TOP_FLOOR,
        "existingProvisionalPorchChartY":122.916046,
        "requiredPorchTieRiseM":0.582415,
        "stair": {
            "bearingFromPositiveZDeg":DOME_ANGLE,
            "rRange":[6.35,19.64],
            "transverseRange":[-.52,1.22],
            "cutFootprintLocalXZ":envelope(DOME_ANGLE,6.35,19.64,-.52,1.22),
            "cutBelowFloorM":.10,
            "cutAboveFloorM":2.23,
            "treadFloorLocalYByRadius":deck_profile(),
        },
        "dining": {
            "bearingFromPositiveZDeg":DINING_ANGLE,
            "floorLocalY":LOWER_FLOOR,
            "cutBelowFloorM":.10,
            "cutEnvelope": [
                {"xz":envelope(DINING_ANGLE,6.45,10.15,-.91,.91),"roofYLocal":-3.30},
                {"xz":envelope(DINING_ANGLE,10.15,10.95,-.91,.91,-2.42,2.42),"roofYLocal":-2.72},
                {"xz":envelope(DINING_ANGLE,10.95,17.10,-2.42,2.42),"roofYLocal":-2.72},
            ],
        },
        "cutRule":"Reserve continuous space. For a heightfield, remove triangles intersecting the required volume. Preserve the grade cap where the entire terrain surface is above the clearance roof. Court opening and cover connections require assembled proof.",
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--master", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    master, out = args.master.resolve(), args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    report = {
        "Lars": write_farm(master, out),
        "Palace": write_palace(master, out),
    }
    (out / "terrain-contract.json").write_text(json.dumps(terrain_contract(), indent=2)+"\n", encoding="utf-8")
    (out / "build.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
