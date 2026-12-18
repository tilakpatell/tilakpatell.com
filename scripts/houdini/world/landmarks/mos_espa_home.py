"""Open the Anakin hovel shell. Run with the master and output directories."""
import argparse
import math
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt

from mos_espa_layout import add_ref, asset_path

ROOT = "/EspaQuarters/AnakinHome"
SHELL = ROOT + "/Exterior/hovel_unit/Proto/mesh"
ASSET = "models/anakin_home/v001/anakin_home.usd"
FRONT = (0.0, 0.65, 0.96, 1.66, 3.55, 4.05)
REAR = (0.0, 0.68, 0.98, 1.67, -4.05, -3.25)


def arch_outline(center, half_width, rise, spring, bottom=0.02):
    angles = np.linspace(0, math.pi, 17)
    return [
        (center - half_width, bottom), (center + half_width, bottom),
        *[(center + half_width * math.cos(a), spring + rise * math.sin(a)) for a in angles],
    ]


def prism_planes(outline, near, far):
    # All normals point to the interior half-spaces.
    planes = [(np.array([0, 0, 1]), near), (np.array([0, 0, -1]), -far)]
    for a, b in zip(outline, outline[1:] + outline[:1]):
        d = np.subtract(b, a)
        n = np.array([-d[1], d[0], 0])
        planes.append((n, n[0] * a[0] + n[1] * a[1]))
    return planes


def split_polygon(vertices, n, h):
    distance = np.array(vertices)[:, :3] @ n - h
    outside, inside = [], []
    for i, vertex in enumerate(vertices):
        previous = vertices[i - 1]
        a, b = distance[i - 1], distance[i]
        if (a >= 0) != (b >= 0):
            cross = previous + (vertex - previous) * (a / (a - b))
            outside.append(cross)
            inside.append(cross)
        (inside if b >= 0 else outside).append(vertex)
    return outside, inside


def subtract_convex(vertices, indices, outline, near, far):
    planes = prism_planes(outline, near, far)
    geometry = vertices[indices, :3]
    possible = np.ones(len(indices), dtype=bool)
    fully_inside = np.ones(len(indices), dtype=bool)
    for n, h in planes:
        distance = geometry @ n - h
        possible &= np.max(distance, axis=1) >= 0
        fully_inside &= np.min(distance, axis=1) >= 0
    replacement = []
    for face in indices[possible & ~fully_inside]:
        remainder = list(vertices[face])
        for n, h in planes:
            outside, remainder = split_polygon(remainder, n, h)
            if len(outside) >= 3:
                replacement.extend((outside[0], outside[i], outside[i + 1]) for i in range(1, len(outside) - 1))
            if len(remainder) < 3:
                break
    indices = indices[~possible]
    if replacement:
        extra = np.asarray(replacement, dtype=np.float32).reshape(-1, vertices.shape[1])
        area = np.linalg.norm(np.cross(extra[1::3, :3] - extra[0::3, :3], extra[2::3, :3] - extra[0::3, :3]), axis=1)
        extra = extra.reshape(-1, 3, vertices.shape[1])[area > 1e-8].reshape(-1, vertices.shape[1])
        ids = np.arange(len(vertices), len(vertices) + len(extra), dtype=np.int32).reshape(-1, 3)
        return np.concatenate((vertices, extra)), np.concatenate((indices, ids))
    return vertices, indices


def carve_shell(stage, sidecar):
    mesh = UsdGeom.Mesh.Get(stage, SHELL)
    points = np.array(mesh.GetPointsAttr().Get())
    faces = np.array(mesh.GetFaceVertexIndicesAttr().Get()).reshape(-1, 3)
    normals = np.array(mesh.GetNormalsAttr().Get())
    uv_primvar = UsdGeom.PrimvarsAPI(mesh).GetPrimvar("st")
    uv = np.array(uv_primvar.Get())
    assert mesh.GetNormalsInterpolation() == "vertex" and uv_primvar.GetInterpolation() == "vertex"
    packed = np.concatenate((points, normals, uv), axis=1)
    for profile in (FRONT, REAR):
        c, w, h, spring, near, far = profile
        outline = arch_outline(c, w, h, spring, bottom=-0.05)
        packed, faces = subtract_convex(packed, faces, outline, near, far)
    # Clear entrained fragments in the interior, within the skin of the 10 x 8 m block.
    for lo, hi, near, far in ((-2.18, 1.5, -3.34, 3.55), (1.50, 4.75, -1.52, 1.53)):
        outline = [(lo, 0.076), (hi, 0.076), (hi, 2.59), (lo, 2.59)]
        packed, faces = subtract_convex(packed, faces, outline, near, far)
    used, inverse = np.unique(faces, return_inverse=True)
    faces = inverse.astype(np.int32).reshape(-1, 3)
    packed = np.ascontiguousarray(packed[used], dtype=np.float32)
    normal = packed[:, 3:6].copy()
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-8)
    layer = Sdf.Layer.CreateAnonymous(".usdc")
    patch = Usd.Stage.Open(layer)
    mesh_out = UsdGeom.Mesh(patch.OverridePrim(SHELL))
    # Schema definitions are inherited from the original mesh.
    for name, type_name, value in (
        ("points", Sdf.ValueTypeNames.Point3fArray, Vt.Vec3fArray.FromNumpy(packed[:, :3].copy())),
        ("normals", Sdf.ValueTypeNames.Normal3fArray, Vt.Vec3fArray.FromNumpy(normal)),
        ("faceVertexIndices", Sdf.ValueTypeNames.IntArray, Vt.IntArray.FromNumpy(faces.reshape(-1))),
        ("faceVertexCounts", Sdf.ValueTypeNames.IntArray, Vt.IntArray.FromNumpy(np.full(len(faces), 3, np.int32))),
        ("primvars:st", Sdf.ValueTypeNames.TexCoord2fArray, Vt.Vec2fArray.FromNumpy(packed[:, 6:].copy())),
    ):
        mesh_out.GetPrim().CreateAttribute(name, type_name).Set(value)
    layer.Export(str(sidecar))
    return len(points), len(packed), len(faces)


def surface(stage, path, tint, roughness, master=None, output=None):
    material = UsdShade.Material.Define(stage, path)
    shader = UsdShade.Shader.Define(stage, path + "/Surface")
    shader.CreateIdAttr("UsdPreviewSurface")
    shader.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*tint))
    shader.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(roughness)
    shader.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.0)
    material.CreateSurfaceOutput().ConnectToSource(shader.ConnectableAPI(), "surface")
    if master is None:
        return material
    st = UsdShade.Shader.Define(stage, path + "/UV")
    st.CreateIdAttr("UsdPrimvarReader_float2")
    st.CreateInput("varname", Sdf.ValueTypeNames.String).Set("st")
    st.CreateOutput("result", Sdf.ValueTypeNames.Float2)
    for kind, destination, channel, colorspace in (
        ("diff", "diffuseColor", "rgb", "sRGB"),
        ("nor", "normal", "rgb", "raw"),
        ("rough", "roughness", "r", "raw"),
    ):
        texture = UsdShade.Shader.Define(stage, path + "/" + kind)
        texture.CreateIdAttr("UsdUVTexture")
        filename = master / f"town/scans/tat_stucco/stucco_{kind}.png"
        texture.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(
            Sdf.AssetPath(asset_path(output, filename))
        )
        texture.CreateInput("st", Sdf.ValueTypeNames.Float2).ConnectToSource(st.ConnectableAPI(), "result")
        texture.CreateInput("sourceColorSpace", Sdf.ValueTypeNames.Token).Set(colorspace)
        for axis in ("S", "T"):
            texture.CreateInput("wrap" + axis, Sdf.ValueTypeNames.Token).Set("repeat")
        if kind == "nor":
            texture.CreateInput("scale", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(2, 2, 2, 1))
            texture.CreateInput("bias", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(-1, -1, -1, 0))
        elif kind == "diff":
            texture.CreateInput("scale", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(*tint, 1))
        dtype = Sdf.ValueTypeNames.Float if channel == "r" else Sdf.ValueTypeNames.Float3
        texture.CreateOutput(channel, dtype)
        destination_input = shader.GetInput(destination)
        if not destination_input:
            destination_input = shader.CreateInput(destination, dtype)
        destination_input.ConnectToSource(texture.ConnectableAPI(), channel)
    return material


def mesh_faces(stage, path, faces, material, uv_m=1.0):
    mesh = UsdGeom.Mesh.Define(stage, path)
    points = [p for face in faces for p in face]
    mesh.CreatePointsAttr([Gf.Vec3f(*p) for p in points])
    mesh.CreateFaceVertexIndicesAttr(list(range(len(points))))
    mesh.CreateFaceVertexCountsAttr([len(face) for face in faces])
    mesh.CreateSubdivisionSchemeAttr("none")
    mesh.CreateDoubleSidedAttr(True)
    coords = []
    for face in faces:
        plane = np.cross(np.subtract(face[1], face[0]), np.subtract(face[2], face[0]))
        a, b = [i for i in range(3) if i != int(np.argmax(np.abs(plane)))]
        coords.extend(Gf.Vec2f(p[a] / uv_m, p[b] / uv_m) for p in face)
    UsdGeom.PrimvarsAPI(mesh).CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, "vertex").Set(coords)
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(material)
    return mesh


def block(stage, path, center, dimensions, material):
    x, y, z = center
    i, j, k = [d * 0.5 for d in dimensions]
    p = [(x+a*i, y+b*j, z+c*k) for a,b,c in (
        (-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
        (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1),
    )]
    return mesh_faces(stage, path, [[p[i] for i in face] for face in (
        (3,2,1,0),(4,5,6,7),(0,4,7,3),(2,6,5,1),(0,1,5,4),(7,6,2,3)
    )], material)


def cylinder(stage, path, center, radius, height, material):
    obj = UsdGeom.Cylinder.Define(stage, path)
    obj.CreateAxisAttr("Y")
    obj.CreateRadiusAttr(radius)
    obj.CreateHeightAttr(height)
    obj.AddTranslateOp().Set(Gf.Vec3d(*center))
    UsdShade.MaterialBindingAPI.Apply(obj.GetPrim()).Bind(material)
    return obj


def create_interior(stage, master, output):
    base = ROOT + "/Interior"
    UsdGeom.Xform.Define(stage, base)
    look = base + "/Looks"
    UsdGeom.Scope.Define(stage, look)
    plaster = surface(stage, look + "/EarthPlaster", (0.9, 0.82, 0.68), 0.87, master, output)
    floor = surface(stage, look + "/PolishedEarth", (0.57, 0.48, 0.41), 0.82, master, output)
    wood = surface(stage, look + "/WornCedar", (0.105, 0.052, 0.026), 0.68)
    bowl = surface(stage, look + "/SaltGlaze", (0.35, 0.19, 0.11), 0.39)
    canvas = surface(stage, look + "/Canvas", (0.27, 0.18, 0.11), 0.92)
    metal = surface(stage, look + "/WorkedBronze", (0.16, 0.105, 0.049), 0.42)
    UsdShade.Shader.Get(stage, look + "/WorkedBronze/Surface").GetInput("metallic").Set(0.72)
    for name, center, dimensions, material in (
        ("MainFloor", (-0.28, 0.04, -4.00), (4.01, 0.08, 8.0), floor),
        ("WorkshopFloor", (3.12, 0.04, -4.00), (3.2, 0.08, 3.0), floor),
        ("StreetThreshold", (0, 0.04, 0.16), (1.22, 0.08, 0.38), floor),
        ("YardThreshold", (0, 0.04, -8.15), (1.31, 0.08, 0.50), floor),
        ("WestWall", (-2.19, 0.93, -4), (0.16, 1.76, 6.85), plaster),
        ("EastWallFront", (1.67, 0.93, -1.72), (0.20, 1.76, 2.45), plaster),
        ("EastWallBack", (1.67, 0.93, -6.38), (0.20, 1.76, 2.25), plaster),
        ("WorkshopWestDoorHeader", (1.67, 2.45, -4.00), (0.20, 0.60, 2.09), plaster),
        ("WorkshopNorthWall", (3.16, 1.13, -2.50), (3.20, 2.10, 0.21), plaster),
        ("WorkshopSouthWall", (3.16, 1.13, -5.50), (3.20, 2.10, 0.21), plaster),
        ("WorkshopEastWall", (4.70, 1.13, -4.0), (0.19, 2.10, 3.0), plaster),
        ("HearthPlinth", (-1.82, 0.50, -6.25), (0.50, 0.84, 1.45), plaster),
        ("HearthIrons", (-1.83, 0.950, -6.37), (0.40, 0.055, 0.54), metal),
        ("Workbench", (4.15, 0.83, -4.28), (0.70, 0.12, 1.54), wood),
        ("BenchApron", (4.15, 0.70, -4.28), (0.67, 0.14, 1.45), wood),
        ("WorkshopShelf", (4.40, 1.68, -3.74), (0.36, 0.08, 0.92), wood),
        ("BunkFrame", (3.23, 0.36, -2.91), (1.65, 0.55, 0.65), plaster),
        ("BunkRoll", (3.18, 0.70, -2.91), (1.50, 0.12, 0.57), canvas),
        ("CedarLintel", (0, 2.73, -0.04), (1.64, 0.13, 0.17), wood),
    ):
        block(stage, base + "/" + name, center, dimensions, material)

    vault = []
    for a, b in zip(np.linspace(0, math.pi, 17)[:-1], np.linspace(0, math.pi, 17)[1:]):
        x0, y0 = -0.26 + 1.93 * math.cos(a), 1.81 + 0.85 * math.sin(a)
        x1, y1 = -0.26 + 1.93 * math.cos(b), 1.81 + 0.85 * math.sin(b)
        runs = [(-7.52, -0.45)]
        if b <= math.pi / 8:
            # The spring must break above the passage into the workshop.
            runs = [(-7.52, -5.045), (-2.955, -0.45)]
        for z0, z1 in runs:
            vault.append([(x0,y0,z0),(x1,y1,z0),(x1,y1,z1),(x0,y0,z1)])
    opening_x = -0.26 + 1.93 * math.cos(math.pi / 8)
    opening_y = 1.81 + 0.85 * math.sin(math.pi / 8)
    vault.append([(opening_x,opening_y,-5.045),(1.67,2.15,-5.045),(1.67,2.15,-2.955),(opening_x,opening_y,-2.955)])
    mesh_faces(stage, base + "/MainBarrelVault", vault, plaster)
    block(stage, base + "/WorkshopCeiling", (3.16, 2.46, -4), (3.19, 0.22, 3.05), plaster)
    cylinder(stage, base + "/TableTop", (-1.27, 0.69, -3.02), 0.51, 0.09, wood)
    cylinder(stage, base + "/TableFoot", (-1.27, 0.385, -3.02), 0.125, 0.60, wood)
    cylinder(stage, base + "/WaterCup", (-1.09, 0.79, -2.98), 0.058, 0.1, bowl)
    cylinder(stage, base + "/ClayJar", (-1.88, 1.065, -5.85), 0.127, 0.29, bowl)
    for index, point in enumerate([(-1.24, -2.13), (-1.33, -3.72)]):
        x,z = point
        cylinder(stage, base + f"/Stool{index}", (x, 0.40, z), 0.18, 0.08, wood)
        cylinder(stage, base + f"/StoolFoot{index}", (x, 0.24, z), 0.06, 0.30, wood)
    for i, (x,z) in enumerate([(3.99,-4.81),(4.14,-4.68),(4.03,-4.45),(4.31,-4.86)]):
        cylinder(stage, base + f"/BenchPart{i}", (x, 0.94, z), 0.065+0.008*i, 0.09, metal)
    for i, z in enumerate((-3.66, -4.89)):
        for j, x in enumerate((3.88, 4.37)):
            block(stage, base + f"/BenchFoot{i}{j}", (x, 0.41, z), (0.10, 0.66, 0.10), wood)

    for name, profile, face_z, inner_z in (
        ("StreetReveal", FRONT, -0.012, -0.38),
        ("YardReveal", REAR, -7.988, -7.37),
    ):
        c,w,h,spring,_,_ = profile
        outer = arch_outline(c, w, h, spring)
        inner = arch_outline(c, w-0.045, h-0.07, spring)
        faces = []
        for i in range(3, len(outer)):
            p, q = outer[i-1], outer[i]
            r, s = inner[i-1], inner[i]
            faces.append([(p[0],p[1],face_z),(q[0],q[1],face_z),(s[0],s[1],inner_z),(r[0],r[1],inner_z)])
        left, right = outer[0], outer[1]
        lower_left, lower_right = inner[0], inner[1]
        for lo, top, ilo, itop in ((left,outer[-1],lower_left,inner[-1]), (right,outer[2],lower_right,inner[2])):
            faces.append([(lo[0],lo[1],face_z),(top[0],top[1],face_z),(itop[0],itop[1],inner_z),(ilo[0],ilo[1],inner_z)])
        mesh_faces(stage, base + "/" + name, faces, plaster)


def create_home(master, output):
    output.parent.mkdir(parents=True, exist_ok=True)
    layer = Sdf.Layer.FindOrOpen(str(output)) if output.exists() else Sdf.Layer.CreateNew(str(output))
    layer.Clear()
    stage = Usd.Stage.Open(layer)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.Xform.Define(stage, "/EspaQuarters")
    root = UsdGeom.Xform.Define(stage, ROOT)
    root.AddRotateYOp().Set(90.0)
    root.GetPrim().SetCustomDataByKey("placeId", "mos_espa_slave_quarters")
    root.GetPrim().SetCustomDataByKey("entranceStatus", "interior geometry authored; site contact pending")
    exterior = UsdGeom.Xform.Define(stage, ROOT + "/Exterior")
    add_ref(exterior.GetPrim(), output, master / ASSET, "/anakin_home")
    porch = UsdGeom.PointInstancer.Get(stage, ROOT + "/Exterior/back_porch")
    porch.CreatePositionsAttr([Gf.Vec3f(3.13, 0, -9.0)])
    create_interior(stage, master, output)
    sidecar = output.with_name("anakin-openings.usdc")
    # Save the authored shell references before reading their composed mesh.
    layer.Save()
    reopened = Usd.Stage.Open(str(output))
    stats = carve_shell(reopened, sidecar)
    final = Sdf.Layer.FindOrOpen(str(output))
    final.subLayerPaths = ["./anakin-openings.usdc"]
    final.Save()
    print("shell source points, carved points, carved triangles", *stats)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output_dir", type=Path)
    args = parser.parse_args()
    create_home(args.master.resolve(), args.output_dir.resolve() / "anakin-home.usda")
