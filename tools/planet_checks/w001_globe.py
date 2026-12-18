"""Build and measure a standalone orbital shell from fixed Tatooine v002 inputs."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from time import perf_counter

import numpy as np
from pxr import Sdf, Usd, UsdGeom, UsdShade, Vt

FACES = np.array([
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
])
SOURCE_HASHES = {
    "meta.json": "d2d594dc498ba8a29929d42b6a2880d05fc0e3b7790b05d733a1a8dd51c0cf3a",
    "planet/height.npy": "65070737187f212c873772b5504ad4a9d9b76a3fd0751be6e79aa926fd3faf36",
    "planet/masks.npy": "17ebe01dbfc3c45e7f44b5bc6fa3d8aa0a2c50f8dd36d4473ded34831c86648f",
}
CAMERA_HASH = "03d01b82983f5fa606e7beb452b861cc98bb39b6bfdb344907a117967083739e"
MANIFEST_HASH = "d302d92756543c5b92396567a1933c0f8f2ad7884d2f541b1eab94425a69fa94"
ROOT = "/World/W001Globe"
COLOUR = "scene-linear Rec.709/sRGB primaries, D65, no transfer function"
MASK_NAMES = ("rock", "sand_cover", "salt", "gravel", "dunes")


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def save_json(path, data):
    with path.open("x", encoding="utf-8") as handle:
        json.dump(data, handle, indent=2)
        handle.write("\n")


def insist(condition, explanation):
    if not condition:
        raise ValueError(explanation)


def unit(values):
    return values / np.linalg.norm(values, axis=-1, keepdims=True)


def axes_at(lat, lon):
    phi, lam = np.radians([lat, lon])
    east = np.array([-np.sin(lam), 0, -np.cos(lam)])
    up = np.array([np.cos(phi) * np.cos(lam), np.sin(phi), -np.cos(phi) * np.sin(lam)])
    return np.column_stack((east, up, np.cross(east, up)))


def source(map_path):
    for name, sha in SOURCE_HASHES.items():
        insist(digest(map_path / name) == sha, f"Unexpected v002 input digest: {name}")
    meta = read_json(map_path / "meta.json")
    height = np.load(map_path / "planet/height.npy", mmap_mode="r", allow_pickle=False)
    masks = np.load(map_path / "planet/masks.npy", mmap_mode="r", allow_pickle=False)
    insist(meta["version"] == "v002" and height.shape == (6, 4096, 4096)
           and masks.shape == (*height.shape, 8) and height.dtype == "<f4"
           and masks.dtype == "u1", "Unexpected v002 payload")
    insist(tuple(meta["masks"]["channels"][:5]) == MASK_NAMES, "Mask order differs")
    anchor = meta["region"]["centreLatDeg"], meta["region"]["centreLonDeg"]
    return meta["radiusM"], anchor, height, masks


def filtered_axis(indices, subdivisions, count):
    offsets = np.array([-0.375, -0.125, 0.125, 0.375])
    sample = np.clip((indices[:, None] + offsets) * (count / subdivisions) - 0.5,
                     0, count - 1)
    lower = sample.astype(np.int32)
    return lower, np.minimum(lower + 1, count - 1), (sample - lower).astype(np.float32)


def sample_field(field, rows, columns, n, axis_cache=None):
    if axis_cache is None:
        row_axis = filtered_axis(rows, n, field.shape[0])
        col_axis = filtered_axis(columns, n, field.shape[1])
    else:
        row_axis, col_axis = axis_cache
    row_lo, row_hi, row_frac = row_axis
    col_lo, col_hi, col_frac = col_axis
    horizontal = np.zeros((field.shape[0], len(columns)), dtype=np.float32)
    for tap in range(4):
        c = col_frac[:, tap]
        horizontal += field[:, col_lo[:, tap]] * (1 - c) + field[:, col_hi[:, tap]] * c
    out = np.zeros((len(rows), len(columns)), dtype=np.float32)
    for tap in range(4):
        w = row_frac[:, tap, None]
        out += horizontal[row_lo[:, tap]] * (1 - w) + horizontal[row_hi[:, tap]] * w
    return out / 16


def directions(face, rows, cols, n):
    normal, axis_u, axis_v = FACES[face]
    u = np.tan((2 * cols / n - 1) * (np.pi / 4))[None, :, None]
    v = np.tan((2 * rows / n - 1) * (np.pi / 4))[:, None, None]
    return unit(normal + u * axis_u + v * axis_v)


def float_array(array):
    return Vt.FloatArray.FromNumpy(np.ascontiguousarray(array, dtype=np.float32))


def vec3(array):
    return Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(array, dtype=np.float32))


def int_array(array):
    return Vt.IntArray.FromNumpy(np.ascontiguousarray(array, dtype=np.int32))


def fields_for_face(height, masks, face, n):
    indices = np.arange(n + 1)
    axis = filtered_axis(indices, n, height.shape[1])
    index2 = (axis, axis)
    fields = np.empty((n + 1, n + 1, 6), dtype=np.float32)
    fields[:, :, 0] = sample_field(height[face], indices, indices, n, index2)
    for c in range(5):
        fields[:, :, c + 1] = sample_field(masks[face, ..., c], indices, indices, n, index2) / 255
    insist(np.isfinite(fields).all(), "Nonfinite v002 shell input")
    return fields


def face_vertex_indices(n):
    ring = {}
    maps = []
    signs = np.arange(n + 1, dtype=np.int32) * 2 - n
    jj, ii = np.indices((n + 1, n + 1))
    is_edge = (jj == 0) | (jj == n) | (ii == 0) | (ii == n)
    rows, cols = np.where(is_edge)
    interior = (n - 1) ** 2
    for face, (normal, axis_u, axis_v) in enumerate(FACES):
        ids = np.empty((n + 1, n + 1), dtype=np.int32)
        ids[1:n, 1:n] = np.arange(face * interior, (face + 1) * interior).reshape(n - 1, n - 1)
        lattice = n * normal + signs[cols, None] * axis_u + signs[rows, None] * axis_v
        ids[rows, cols] = [ring.setdefault(tuple(key), 6 * interior + len(ring)) for key in lattice]
        maps.append(ids)
    insist(6 * interior + len(ring) == 6 * n * n + 2, "Unexpected welded topology size")
    return maps


def quads_for(ids):
    return np.stack((ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]), axis=-1)


def mesh_data(n, radius, axes, height, masks):
    center = np.array([0, -radius, 0])
    ids = face_vertex_indices(n)
    vertices = 6 * n ** 2 + 2
    count = np.zeros(vertices, dtype=np.uint8)
    values = np.zeros((vertices, 6), dtype=np.float32)
    low = np.full(vertices, np.inf, dtype=np.float32)
    high = np.full(vertices, -np.inf, dtype=np.float32)
    for face, mapping in enumerate(ids):
        wanted = fields_for_face(height, masks, face, n)
        values[mapping] += wanted
        count[mapping] += 1
        low[mapping] = np.minimum(low[mapping], wanted[..., 0])
        high[mapping] = np.maximum(high[mapping], wanted[..., 0])
    copies = np.bincount(count, minlength=4).tolist()
    insist(copies == [0, 6 * (n - 1) ** 2, 12 * (n - 1), 8], "Unexpected weld incidence")
    spread = high[count > 1] - low[count > 1]
    values /= count[:, None]
    del low, high, count
    points = np.empty((vertices, 3), dtype=np.float32)
    normals = np.zeros((vertices, 3), dtype=np.float32)
    indices = np.arange(n + 1)
    for face, mapping in enumerate(ids):
        radial = directions(face, indices, indices, n) @ axes
        points[mapping] = radial * (radius + values[mapping, 0, None]) + center
    min_orient = np.inf
    area = 0.0
    for mapping in ids:
        local = points[mapping].astype(np.float64)
        a, b, c, d = local[:-1, :-1], local[:-1, 1:], local[1:, 1:], local[1:, :-1]
        area_normals = np.cross(b - a, c - a) + np.cross(c - a, d - a)
        orientation = np.einsum("...i,...i->...", area_normals, a - center)
        min_orient = min(min_orient, float(orientation.min()))
        area += float(np.linalg.norm(area_normals, axis=-1).sum() / 2e6)
        for corners in (mapping[:-1, :-1], mapping[:-1, 1:], mapping[1:, 1:], mapping[1:, :-1]):
            normals[corners] += area_normals
    insist(min_orient > 0, "Inward or degenerate shell quads")
    normals = unit(normals)
    insist(np.isfinite(points).all() and np.isfinite(normals).all(), "Nonfinite mesh data")
    indices = np.concatenate(tuple(quads_for(mapping).reshape(-1, 4) for mapping in ids))
    stats = {
        "incidence_0_1_2_3": copies, "area_km2": area,
        "relief_min_max_m": [float(values[:, 0].min()), float(values[:, 0].max())],
        "preweld_height_spread_m_p50_p95_max": np.percentile(spread, [50, 95, 100]).tolist(),
        "min_outward_area_orientation": min_orient,
    }
    return points, normals, indices, values[:, 1:], stats


def texture_uv(n, core, guard, top_first):
    # UVs are cell-EDGE positions. Texel (i,j) centre maps to (g+i+.5,g+j+.5)/W.
    # A top-first image stores t-high at scanline 0, matching USD bottom-origin st.
    st = (guard + np.arange(n + 1, dtype=np.float64) * core / n) / (core + 2 * guard)
    ss, tt = np.meshgrid(st, st if top_first else 1 - st)
    return np.stack((ss, tt), axis=-1).astype(np.float32).reshape(-1, 2)


def bind_images(stage, mesh, paths, n):
    for face, asset in enumerate(paths):
        subset = UsdGeom.Subset.Define(stage, f"{mesh.GetPath()}/face_{face}")
        subset.CreateElementTypeAttr("face")
        subset.CreateFamilyNameAttr("materialBind")
        subset.CreateIndicesAttr(int_array(np.arange(face * n * n, (face + 1) * n * n, dtype=np.int32)))
        mat = UsdShade.Material.Define(stage, f"{ROOT}/Looks/face_{face}")
        read = UsdShade.Shader.Define(stage, str(mat.GetPath()) + "/readST")
        read.CreateIdAttr("ND_geompropvalue_vector2")
        read.CreateInput("geomprop", Sdf.ValueTypeNames.String).Set("st")
        st_out = read.CreateOutput("out", Sdf.ValueTypeNames.Float2)
        image = UsdShade.Shader.Define(stage, str(mat.GetPath()) + "/image")
        image.CreateIdAttr("ND_image_color3")
        file_input = image.CreateInput("file", Sdf.ValueTypeNames.Asset)
        file_input.Set(Sdf.AssetPath(asset))
        file_input.GetAttr().SetColorSpace("raw")
        image.CreateInput("texcoord", Sdf.ValueTypeNames.Float2).ConnectToSource(st_out)
        image.CreateInput("uaddressmode", Sdf.ValueTypeNames.String).Set("clamp")
        image.CreateInput("vaddressmode", Sdf.ValueTypeNames.String).Set("clamp")
        diffuse = UsdShade.Shader.Define(stage, str(mat.GetPath()) + "/diffuse")
        diffuse.CreateIdAttr("ND_standard_surface_surfaceshader")
        diffuse.CreateInput("base", Sdf.ValueTypeNames.Float).Set(1)
        diffuse.CreateInput("specular", Sdf.ValueTypeNames.Float).Set(0)
        diffuse.CreateInput("base_color", Sdf.ValueTypeNames.Color3f).ConnectToSource(
            image.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
        mat.CreateSurfaceOutput("mtlx").ConnectToSource(diffuse.CreateOutput("out", Sdf.ValueTypeNames.Token))
        preview_uv = UsdShade.Shader.Define(stage, str(mat.GetPath()) + "/previewST")
        preview_uv.CreateIdAttr("UsdPrimvarReader_float2")
        preview_uv.CreateInput("varname", Sdf.ValueTypeNames.Token).Set("st")
        preview_tex = UsdShade.Shader.Define(stage, str(mat.GetPath()) + "/previewImage")
        preview_tex.CreateIdAttr("UsdUVTexture")
        preview_tex.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(Sdf.AssetPath(asset))
        preview_tex.CreateInput("st", Sdf.ValueTypeNames.Float2).ConnectToSource(
            preview_uv.CreateOutput("result", Sdf.ValueTypeNames.Float2))
        preview_tex.CreateInput("sourceColorSpace", Sdf.ValueTypeNames.Token).Set("raw")
        preview_tex.CreateInput("wrapS", Sdf.ValueTypeNames.Token).Set("clamp")
        preview_tex.CreateInput("wrapT", Sdf.ValueTypeNames.Token).Set("clamp")
        preview = UsdShade.Shader.Define(stage, str(mat.GetPath()) + "/previewDiffuse")
        preview.CreateIdAttr("UsdPreviewSurface")
        preview.CreateInput("specularColor", Sdf.ValueTypeNames.Color3f).Set((0.0, 0.0, 0.0))
        preview.CreateInput("useSpecularWorkflow", Sdf.ValueTypeNames.Int).Set(1)
        preview.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(1)
        preview.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).ConnectToSource(
            preview_tex.CreateOutput("rgb", Sdf.ValueTypeNames.Float3))
        mat.CreateSurfaceOutput().ConnectToSource(preview.CreateOutput("surface", Sdf.ValueTypeNames.Token))
        UsdShade.MaterialBindingAPI.Apply(subset.GetPrim()).Bind(mat)
    UsdGeom.Subset.SetFamilyType(mesh, "materialBind", "partition")


def texture_assets(manifest_path):
    import OpenEXR

    insist(digest(manifest_path) == MANIFEST_HASH, "Expected immutable Ground filter v001")
    info = read_json(manifest_path)
    core = 2048
    guard = int(info["mips"]["guardPerEdge"])
    insist(guard == 8, "Expected eight cross-face guard texels")
    colour = info["colour"]
    insist((colour["primaries"], colour["white"], colour["transfer"])
           == ("Rec.709 / sRGB", "D65", "linear"), "Unexpected texture colour encoding")
    orientation = info["orientation"]
    insist(orientation["faces"] == ["+X", "-X", "+Y", "-Y", "+Z", "-Z"]
           and np.array_equal(orientation["basisNormalSAndT"], FACES), "Texture face basis changed")
    order = orientation["row0"]
    insist(order == "t-low", "Expected low-to-high EXR scanlines")
    entries = sorted((x for x in info["faces"] if x["coreCells"] == core), key=lambda x: x["face"])
    insist([x["face"] for x in entries] == list(range(6)), "Expected six faces in v002 order")
    paths = []
    side = core + 2 * guard
    for entry in entries:
        path = (manifest_path.parent / entry["path"]).resolve()
        insist(path.is_file() and path.stat().st_size == entry["bytes"]
               and digest(path) == entry["sha256"], f"Missing or changed face: {path}")
        with OpenEXR.File(str(path), separate_channels=True) as exr:
            channels = exr.channels()
            for key in ("R", "G", "B"):
                a = channels[key].pixels
                insist(a.shape == (side, side) and a.dtype == np.float16 and np.isfinite(a).all()
                       and a.min() >= 0 and a.max() <= 1, f"Bad texture RGB: {path} {key}")
        paths.append(path)
    return core, guard, order == "t-high", paths


def mesh_write(path, n, points, normals, indices, masks, core, guard, top_first, texture_paths, metadata):
    stage = Usd.Stage.CreateNew(str(path))
    UsdGeom.SetStageUpAxis(stage, "Y")
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    UsdGeom.Xform.Define(stage, ROOT)
    mesh = UsdGeom.Mesh.Define(stage, ROOT + "/terrain")
    mesh.CreatePointsAttr(vec3(points))
    mesh.CreateNormalsAttr(vec3(normals))
    mesh.SetNormalsInterpolation("vertex")
    mesh.CreateFaceVertexCountsAttr(int_array(np.full(len(indices), 4, dtype=np.int32)))
    mesh.CreateFaceVertexIndicesAttr(int_array(indices.ravel()))
    mesh.CreateExtentAttr(vec3([points.min(0), points.max(0)]))
    mesh.CreateOrientationAttr("rightHanded")
    mesh.CreateSubdivisionSchemeAttr("none")
    mesh.CreateDoubleSidedAttr(False)
    api = UsdGeom.PrimvarsAPI(mesh)
    for channel, values in zip(MASK_NAMES, masks.T, strict=True):
        api.CreatePrimvar(channel, Sdf.ValueTypeNames.FloatArray, "vertex").Set(float_array(values))
    st = api.CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, "faceVarying")
    st.Set(Vt.Vec2fArray.FromNumpy(texture_uv(n, core, guard, top_first)))
    face_grid = np.arange((n + 1) ** 2, dtype=np.int32).reshape(n + 1, n + 1)
    st.SetIndices(int_array(np.tile(quads_for(face_grid).ravel(), 6)))
    refs = [os.path.relpath(tex, path.parent).replace(os.sep, "/") for tex in texture_paths]
    bind_images(stage, mesh, refs, n)
    stage.GetRootLayer().customLayerData = metadata
    stage.GetRootLayer().Save()


def asset_readback(path, n, texture_paths, core, guard, top_first):
    import OpenEXR

    stage = Usd.Stage.Open(str(path))
    mesh = UsdGeom.Mesh.Get(stage, ROOT + "/terrain")
    insist(UsdGeom.GetStageUpAxis(stage) == "Y" and UsdGeom.GetStageMetersPerUnit(stage) == 1,
           "Unexpected composed units")
    insist(len(mesh.GetPointsAttr().Get()) == 6 * n ** 2 + 2, "Composed vertex count")
    insist(len(mesh.GetFaceVertexCountsAttr().Get()) == 6 * n ** 2, "Composed quad count")
    primvar = UsdGeom.PrimvarsAPI(mesh).GetPrimvar("st")
    insist(primvar.GetInterpolation() == "faceVarying" and primvar.IsIndexed()
           and len(primvar.GetIndices()) == 24 * n ** 2, "UV topology")
    subset_status, message = UsdGeom.Subset.ValidateFamily(mesh, "face", "materialBind")
    insist(subset_status, message)
    uv = np.asarray(primvar.Get())
    uv_indices = np.asarray(primvar.GetIndices()).reshape(-1, 4)
    face_centres = [(0, 0), (core - 1, core - 1), (0, core - 1), (core - 1, 0),
                    (core // 4, 3 * core // 4)]
    materials = []
    for face, expected_path in enumerate(texture_paths):
        prim = stage.GetPrimAtPath(f"{mesh.GetPath()}/face_{face}")
        mat, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        for context, colour_slot in (("mtlx", "base_color"), ("", "diffuseColor")):
            shader = UsdShade.Shader(mat.GetSurfaceOutput(context).GetConnectedSource()[0].GetPrim())
            image = UsdShade.Shader(shader.GetInput(colour_slot).GetConnectedSource()[0].GetPrim())
            resolved = image.GetInput("file").Get().resolvedPath
            insist(resolved and Path(resolved).resolve() == expected_path, "Shader texture did not resolve")
            if context == "mtlx":
                insist(image.GetInput("file").GetAttr().GetColorSpace() == "raw"
                       and image.GetInput("texcoord").HasConnectedSource(), "MaterialX input contract")
            else:
                insist(image.GetInput("sourceColorSpace").Get() == "raw"
                       and image.GetInput("st").HasConnectedSource(), "Preview input contract")
        tests = []
        side = core + 2 * guard
        with OpenEXR.File(str(expected_path), separate_channels=True) as exr:
            channels = exr.channels()
            for i, j in face_centres:
                ci, cj = (i + 0.5) * n / core, (j + 0.5) * n / core
                cell_i, cell_j = int(ci), int(cj)
                a, b = ci - cell_i, cj - cell_j
                quad = face * n ** 2 + cell_j * n + cell_i
                corners = uv[uv_indices[quad]].astype(np.float64)
                st = np.array([(1-a)*(1-b), a*(1-b), a*b, (1-a)*b]) @ corners
                file_pixel = np.array([st[0], 1 - st[1]]) * side - 0.5
                row = j if not top_first else core - 1 - j
                expected = np.array([guard + i, guard + row])
                error = float(np.max(np.abs(file_pixel - expected)))
                insist(error < 0.0002, f"UV texture centre drift, face {face} texel {(i, j)}")
                px, py = np.rint(file_pixel).astype(int)
                rgb = [float(channels[k].pixels[py, px]) for k in ("R", "G", "B")]
                flipped = [float(channels[k].pixels[side - 1 - py, px]) for k in ("R", "G", "B")]
                # Read the native direction independently of the mesh's relief and UV interpolation.
                s, t = (2*i + 1) / core - 1, (2*j + 1) / core - 1
                direction = unit(FACES[face, 0] + np.tan(np.pi*s/4) * FACES[face, 1]
                                 + np.tan(np.pi*t/4) * FACES[face, 2])
                tests.append({"nativeIJ": [i, j], "sourceDirection": direction.tolist(),
                              "filePixelError": error, "rgb": rgb, "vFlipRGB": flipped})
        insist(any(t["rgb"] != t["vFlipRGB"] for t in tests), f"UV flip control inconclusive, face {face}")
        materials.append({"path": str(mat.GetPath()), "file": str(expected_path), "texelControls": tests})
    return materials


def build(args):
    import psutil

    began = perf_counter()
    available_before = psutil.virtual_memory().available
    radius, anchor, height, masks = source(args.map)
    core, guard, top_first, textures = texture_assets(args.textures)
    args.out.mkdir(parents=True, exist_ok=False)
    ingest = perf_counter()
    axes = axes_at(*anchor)
    points, normals, quads, values, stats = mesh_data(args.subdivisions, radius, axes, height, masks)
    geometry_done = perf_counter()
    output = args.out / "surface.usdc"
    temp = args.out / "surface-staging.usdc"
    metadata = {
        "shellRevision": "W001-globe-v003", "sourceMapVersion": "v002",
        "sourceMetaSHA256": SOURCE_HASHES["meta.json"], "colourSpace": COLOUR,
        "sampleChart": "equiangular cube, [face,j,i], j increases in +v",
        "stageChart": "33.6 N 8 E, X east/Y up/Z south, radial metres, centre (0,-5232500,0)",
        "rasterT": "high_to_low" if top_first else "low_to_high", "usdST": "bottom-origin",
        "guardTexels": guard, "textureCore": core, "textureManifestSHA256": MANIFEST_HASH,
        "usdUVFormula": "u=(g+N*(s+1)/2)/(N+2g), v=1-(g+N*(t+1)/2)/(N+2g); file row 0 is t-low",
        "textureLevelPolicy": "Separate clamped per-face 2048 core with remapped guards. Explicit 1024/512 files unbound.",
    }
    mesh_write(temp, args.subdivisions, points, normals, quads, values, core, guard, top_first, textures, metadata)
    usd_done = perf_counter()
    materials = asset_readback(temp, args.subdivisions, textures, core, guard, top_first)
    insist(not output.exists(), "Do not replace published USD")
    temp.rename(output)
    proof = {
        **metadata, **stats, "subdivisionsPerFace": args.subdivisions,
        "outputSHA256": digest(output), "outputBytes": output.stat().st_size,
        "sourceHashes": SOURCE_HASHES, "colourManifestSHA256": digest(args.textures),
        "recipeSHA256": digest(Path(__file__)), "materialReadback": materials,
        "hostAvailableBeforeBytes": available_before, "peakProcessWorkingSetBytes": peak_rss(),
        "axesEastUpSouthInGlobal": axes.T.tolist(), "faceNormalU_V": FACES.tolist(),
        "radiusM": radius, "anchorLatLon": anchor, "centerM": [0, -radius, 0],
        "seconds": {"ingest": ingest - began, "geometry": geometry_done - ingest,
                    "usd": usd_done - geometry_done, "endToEnd": perf_counter() - began},
        "scope": "CPU OpenUSD. Renderer, atmosphere, lower joins, and erosion publication remain separate.",
    }
    save_json(args.out / "proof.json", proof)
    print(output, proof["outputSHA256"], proof["seconds"])


def foot_samples(n, radius, axes, height, eye, camera_axes, focal_px):
    lengths = {"near_disc": [], "near_limb": []}
    sag = []
    measured = 0
    for face in range(6):
        # Eight 16-cell-width geometry windows per axis, with exact native source sampling.
        starts = np.rint(np.linspace(0, n - 16, 8)).astype(np.int32)
        ids = np.unique((starts[:, None] + np.arange(17)).ravel())
        radial = directions(face, ids, ids, n) @ axes
        h = sample_field(height[face], ids, ids, n)
        points = radial * (radius + h[..., None])
        camera = (points - eye) @ camera_axes.T
        pixel = -focal_px * camera[..., :2] / camera[..., 2, None]
        incidence = np.einsum("...k,...k->...", radial, unit(eye - points))
        unit_step = np.diff(ids) == 1
        for a, b, keep in [(pixel[:, 1:], pixel[:, :-1], unit_step[None, :]),
                           (pixel[1:], pixel[:-1], unit_step[:, None])]:
            delta = np.linalg.norm(a - b, axis=-1)
            start = incidence[:, :-1] if a.shape[0] == len(ids) else incidence[:-1]
            end = incidence[:, 1:] if a.shape[0] == len(ids) else incidence[1:]
            for key, lo, hi in (("near_disc", 0.8, 1.0), ("near_limb", 0.02, 0.25)):
                mask = keep & (start >= lo) & (start <= hi) & (end >= lo) & (end <= hi)
                lengths[key].extend(delta[mask].tolist())
        east = radial[:, 1:] - radial[:, :-1]
        north = radial[1:] - radial[:-1]
        for distances in (np.linalg.norm(east[:, unit_step], axis=-1),
                          np.linalg.norm(north[unit_step], axis=-1)):
            sag.extend((radius * (1 - np.sqrt(1 - distances ** 2 / 4))).ravel().tolist())
        measured += int(h.size)
    return {
        "full_resolution_face_samples_tested": measured,
        "pixel_projected_lengths_4k_p05_p50_p95_max": {
            k: np.percentile(v, [5, 50, 95, 100]).tolist() for k, v in lengths.items()},
        "sampled_datum_edge_sag_m_p50_p95_max": np.percentile(sag, [50, 95, 100]).tolist(),
    }


def benchmark(args):
    radius, anchor, height, masks = source(args.map)
    axes = axes_at(*anchor)
    insist(digest(args.camera) == CAMERA_HASH, "Expected the immutable original globe.usda")
    stage = Usd.Stage.Open(str(args.camera))
    cam = UsdGeom.Camera.Get(stage, "/World/W001Cameras/globe")
    matrix = np.array(cam.ComputeLocalToWorldTransform(Usd.TimeCode(1)))
    eye = matrix[3, :3] - [0, -radius, 0]
    focal = cam.GetFocalLengthAttr().Get()
    scale = 3840 * focal / cam.GetHorizontalApertureAttr().Get()
    result = {}
    for n in (256, 512, 1024):
        begun = perf_counter()
        samples = foot_samples(n, radius, axes, height, eye, matrix[:3, :3], scale)
        footprint_done = perf_counter()
        # Exercise the exact pixel filter for all fields on one complete source face.
        field = fields_for_face(height, masks, 0, n)
        filter_done = perf_counter()
        samples.update({
            "seconds_sampled_footprint": footprint_done - begun,
            "seconds_actual_face_height_and_five_masks": filter_done - footprint_done,
            "face_field_bytes": field.nbytes,
            "counts_vertices_quads": [6 * n ** 2 + 2, 6 * n ** 2],
            "usd_uncompressed_array_floor_bytes": (6 * n ** 2 + 2) * 44 + 6 * n ** 2 * 40 + (n + 1) ** 2 * 8,
            "peak_rss_bytes": peak_rss(),
            "pixel_projected_lengths_8k_p05_p50_p95_max": {
                k: [2 * v for v in vals] for k, vals in
                samples["pixel_projected_lengths_4k_p05_p50_p95_max"].items()},
        })
        result[str(n)] = samples
    save_json(args.out, {
        "camera_sha256": CAMERA_HASH, "raster_4k_8k": [[3840, 2160], [7680, 4320]],
        "radius_m": radius, "range_from_center_m": float(np.linalg.norm(eye)),
        "sampling": "Near-disc incidence >= 0.8; near-limb incidence 0.02–0.25; actual filtered relief. "
                    "Sagitta estimated for datum chords. 8K keeps the same F1 gate and doubles 4K counts.",
        "subdivisions": result,
    })
    print(args.out)


def peak_rss():
    import psutil

    info = psutil.Process().memory_info()
    return int(getattr(info, "peak_wset", info.rss))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(required=True)
    b = sub.add_parser("benchmark")
    b.add_argument("--map", type=Path, required=True)
    b.add_argument("--camera", type=Path, required=True)
    b.add_argument("--out", type=Path, required=True)
    b.set_defaults(action=benchmark)
    job = sub.add_parser("build")
    job.add_argument("--map", type=Path, required=True)
    job.add_argument("--textures", type=Path, required=True)
    job.add_argument("--out", type=Path, required=True)
    job.add_argument("--subdivisions", type=int, choices=(256, 512, 1024), default=1024)
    job.set_defaults(action=build)
    args = parser.parse_args()
    args.action(args)


if __name__ == "__main__":
    main()
