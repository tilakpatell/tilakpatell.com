"""Inspect the live W001 Destroyer and pin private CPU-only camera witnesses."""
import argparse
from contextlib import ExitStack, contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import stat

if not __debug__:
    raise RuntimeError("W3 requires Python assertions for its provenance and composition checks")

import numpy as np
from PIL import Image
from pxr import Gf, Sdf, Usd, UsdGeom, UsdRender, UsdShade

FLEET = "/World/W001Fleet/Destroyer"
ASSET = FLEET + "/Asset/Asset"
CAMERAS = "/World/W001Cameras"
CLOSE = CAMERAS + "/DestroyerW3Close"
SETTINGS = "/Render/frame"
RENDER = "r002/inhabited-r003/render.usda"
ORBIT = "W4-globe-r001/render.usda"
MATERIALS = ("M_Hull_01_21", "M_Panel_12")
F1 = Usd.TimeCode(1)


def verify_pins(master, pins):
    for name, expected in pins.items():
        path = (master / name).resolve()
        if not path.is_relative_to(master) or not path.is_file() or sha(path) != expected:
            raise ValueError(f"Input pin mismatch: {name}")


def open_masked(path, *paths):
    stage = Usd.Stage.OpenMasked(str(path), Usd.StagePopulationMask(list(paths)))
    assert stage, path
    return stage


def sha(path):
    with open(path, "rb") as fp:
        return hashlib.file_digest(fp, "sha256").hexdigest()


def fingerprints(paths):
    return {str(path): sha(path) for path in sorted(set(paths))}


def xyz(points, matrix):
    mat = np.array(matrix)
    return np.asarray(points) @ mat[:3, :3] + mat[3, :3]


def box(points):
    return [points.min(axis=0).tolist(), points.max(axis=0).tolist()]


def graph(stage, root, frame, mesh):
    records, bound, files = {}, {}, set()
    for prim in Usd.PrimRange(stage.GetPrimAtPath(root)):
        if not prim.IsA(UsdShade.Shader):
            continue
        for attr in prim.GetAuthoredAttributes():
            if not attr.GetName().startswith(("inputs:", "outputs:")):
                continue
            value = attr.Get(frame)
            if isinstance(value, Sdf.AssetPath):
                assert value.resolvedPath and Path(value.resolvedPath).is_file(), attr.GetPath()
                files.add(Path(value.resolvedPath))
                value = value.resolvedPath.replace("\\", "/")
            key = str(attr.GetPath())[len(root):]
            records[key] = {
                "value": str(value), "color_space": str(attr.GetColorSpace()),
                "connections": [str(path)[len(root):] for path in attr.GetConnections()],
            }
    for prim in mesh:
        api = UsdShade.MaterialBindingAPI(prim)
        bound[prim.GetName()] = {}
        for purpose in ("", "preview", "full"):
            material, rel = api.ComputeBoundMaterial(purpose)
            bound[prim.GetName()][purpose or "all"] = (
                str(material.GetPath())[len(root):], str(rel.GetPath())[len(root):]
            )
            assert material and rel, prim.GetPath()
    return records, bound, files


def mesh_rows(stage, root, frame):
    cache = UsdGeom.XformCache(frame)
    prim = stage.GetPrimAtPath(root)
    assert prim, root
    return [
        (p, cache.GetLocalToWorldTransform(p), np.asarray(UsdGeom.Mesh(p).GetPointsAttr().Get(frame)))
        for p in Usd.PrimRange(prim)
        if p.IsA(UsdGeom.Mesh)
    ]


def geom_receipt(stage, root, frame, rows, placement):
    points = [xyz(p, mat) for _, mat, p in rows]
    world = np.concatenate(points)
    local = xyz(world, placement.GetInverse())
    axis_min, axis_max = box(local)
    span = np.subtract(axis_max, axis_min)
    assert len(rows) == 148 and abs(span[2] - 1600) < .02, span
    records = {
        "world_bounds_m": box(world), "placement_local_bounds_m": [axis_min, axis_max],
        "placement_local_extents_m": span.tolist(), "placement_matrix": list(map(list, placement)),
        "meters_per_unit": UsdGeom.GetStageMetersPerUnit(stage),
        "up": UsdGeom.GetStageUpAxis(stage), "bow": "+Z", "frame": frame.GetValue(),
        "mesh_count": len(rows), "materials_prim": f"{root}/Looks",
        "vertices": sum(len(p) for _, _, p in rows),
        "triangles": sum(len(UsdGeom.Mesh(p).GetFaceVertexCountsAttr().Get(frame)) for p, _, _ in rows),
        "effective_visibility": dict(sorted({
            str(p.GetPath()): UsdGeom.Imageable(p).ComputeVisibility(frame) for p, _, _ in rows
        }.items())),
        "variant_sets": {
            str(p.GetPath()): {v: p.GetVariantSet(v).GetVariantSelection()
                              for v in p.GetVariantSets().GetNames()}
            for p in Usd.PrimRange(stage.GetPrimAtPath(root)) if p.GetVariantSets().GetNames()
        },
    }
    assert all(v == "inherited" for v in records["effective_visibility"].values())
    return records, points, local


def optics(stage, camera, frame, resolution, settings=None):
    attrs = UsdGeom.Camera.Get(stage, camera)
    assert attrs, camera
    camera = attrs.GetCamera(frame)
    matrix = UsdGeom.XformCache(frame).GetLocalToWorldTransform(attrs.GetPrim())
    aperture = np.array([camera.horizontalAperture, camera.verticalAperture])
    offset = np.array([camera.horizontalApertureOffset, camera.verticalApertureOffset])
    raw_aperture = aperture.copy()
    policy = settings.GetAspectRatioConformPolicyAttr().Get() if settings else "expandAperture"
    pixel_aspect = settings.GetPixelAspectRatioAttr().Get() if settings else 1
    ratio = resolution[0] * pixel_aspect / resolution[1]
    if policy in ("expandAperture", "cropAperture"):
        width = (ratio >= aperture[0] / aperture[1]) == (policy == "expandAperture")
        aperture[0 if width else 1] = aperture[1] * ratio if width else aperture[0] / ratio
    elif policy == "adjustApertureWidth":
        aperture[0] = aperture[1] * ratio
    elif policy == "adjustApertureHeight":
        aperture[1] = aperture[0] / ratio
    else:
        assert policy == "adjustPixelAspectRatio", policy
        pixel_aspect = aperture[0] / aperture[1] * resolution[1] / resolution[0]
    assert camera.projection == Gf.Camera.Perspective
    return camera, matrix, {
        "camera": str(attrs.GetPath()), "focal": camera.focalLength, "gate": raw_aperture.tolist(),
        "conformed_gate": aperture.tolist(), "offset": offset.tolist(),
        "clipping_m": [camera.clippingRange.min, camera.clippingRange.max], "focus_m": camera.focusDistance,
        "f_stop": camera.fStop, "matrix": list(map(list, matrix)), "resolution": list(resolution),
        "pixel_aspect": pixel_aspect, "policy": policy,
        "horizontal_vertical_fov_deg": np.degrees(2 * np.arctan(aperture / (2 * camera.focalLength))).tolist(),
    }


def project(points, matrix, opt):
    coords = xyz(points, matrix.GetInverse())
    depth = -coords[:, 2]
    aperture = np.array(opt["conformed_gate"])
    offset = np.array(opt["offset"])
    image_units = coords[:, :2] * opt["focal"]
    ndc = (image_units / np.where(depth != 0, depth, np.nan)[:, None] - offset) / aperture
    pixel = (ndc * [1, -1] + .5) * opt["resolution"]
    low, high = depth[:, None] * (offset - aperture / 2), depth[:, None] * (offset + aperture / 2)
    near, far = opt["clipping_m"]
    planes = np.stack((image_units[:, 0] - low[:, 0], high[:, 0] - image_units[:, 0],
                       image_units[:, 1] - low[:, 1], high[:, 1] - image_units[:, 1],
                       depth - near, far - depth), axis=1)
    return pixel, depth, planes


def coverage(points, matrix, opt):
    counts = {"inside": 0, "crossing_or_unproven": 0, "outside": 0}
    pixels, depths, inside = [], [], 0
    for pts in points:
        pix, depth, planes = project(pts, matrix, opt)
        vertices_inside = np.all(planes >= 0, axis=1)
        inside += int(vertices_inside.sum())
        if vertices_inside.all():
            counts["inside"] += 1
        elif np.any(np.all(planes < 0, axis=0)):
            counts["outside"] += 1
        else:
            counts["crossing_or_unproven"] += 1
        pixels.append(pix[depth > 0])
        depths.append(depth)
    projected = np.concatenate(pixels)
    all_depths = np.concatenate(depths)
    ranges = box(projected) if len(projected) and all_depths.min() > 0 else None
    result = {"mesh_plane_test": counts, "actual_vertices_inside": inside,
              "vertex_depth_range_m": [float(all_depths.min()), float(all_depths.max())],
              "unclipped_pixel_bounds": ranges}
    if ranges:
        result["unclipped_pixel_size"] = np.subtract(*ranges[::-1]).tolist()
    return result


def paint_probe(stage, root, rows, points, placement, samples_path, original_04a, camera_matrix, camera_opt):
    material_root = root + "/Looks/" + MATERIALS[0]
    attr = lambda name: stage.GetAttributeAtPath(material_root + "/" + name)
    for node in ("albedo", "orm"):
        uv = attr(node + ".inputs:texcoord").GetConnections()[0]
        assert stage.GetPrimAtPath(uv.GetPrimPath()).GetAttribute("inputs:geomprop").Get() == "st1"
    assert attr("preview_uv.inputs:varname").Get() == "st1"
    for node in ("pv_albedo", "pv_orm"):
        assert attr(node + ".inputs:st").GetConnections()[0].GetPrimPath().name == "preview_uv"
    paths = {}
    for node, role in (("albedo", "sRGB"), ("pv_albedo", "sRGB"), ("orm", "raw"), ("pv_orm", "raw")):
        file = attr(node + ".inputs:file")
        assert (attr(node + ".inputs:sourceColorSpace").Get() if node.startswith("pv_")
                else file.GetColorSpace()) == role
        paths[node] = Path(file.Get().resolvedPath)
    assert paths["albedo"] == paths["pv_albedo"] and paths["orm"] == paths["pv_orm"]
    assert paths["albedo"].name == "hull-paint-straight-rgb.png"
    assert attr("preview_surface.inputs:roughness").GetConnections()[0].name == "outputs:g"
    assert attr("mtlx_surface.inputs:specular_roughness").GetConnections()[0].name == "outputs:outg"
    opacity = attr("preview_surface.inputs:opacity")
    assert not opacity or (opacity.Get() in (None, 1) and not opacity.GetConnections())
    index = next(i for i, (prim, _, _) in enumerate(rows) if prim.GetName() == "hull_01_76_0")
    prim = rows[index][0]
    samples = json.loads(samples_path.read_text(encoding="utf-8"))
    if isinstance(samples, dict):
        samples = samples["samples"]
    samples = [r for r in samples if r["camera"] == "Ventral ANH" and r["part"] == prim.GetName()]
    assert len(samples) == 677
    ids = np.array([r["face"] for r in samples], dtype=int)
    mesh = UsdGeom.Mesh(prim)
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get(F1))
    assert (counts == 3).all()
    face = np.asarray(mesh.GetFaceVertexIndicesAttr().Get(F1)).reshape(-1, 3)[ids]
    tri = points[index][face]
    ref = np.array([r["location_m"] for r in samples])
    world = xyz(ref[:, [0, 2, 1]] * [1, 1, -1], placement)
    vec = world - tri[:, 0]
    a, b = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    dot = lambda x, y: (x * y).sum(axis=1)
    aa, ab, bb = dot(a, a), dot(a, b), dot(b, b)
    av, bv = dot(a, vec), dot(b, vec)
    den = aa * bb - ab * ab
    u, v = (bb * av - ab * bv) / den, (aa * bv - ab * av) / den
    residual = np.linalg.norm(vec - u[:, None] * a - v[:, None] * b, axis=1)
    assert max(residual) < .001, max(residual)
    st = UsdGeom.PrimvarsAPI(prim).GetPrimvar("st1")
    values = np.asarray(st.ComputeFlattened(F1))
    tri_uv = values[face] if st.GetInterpolation() in ("vertex", "varying") else values.reshape(-1, 3, 2)[ids]
    uv = ((1-u-v)[:, None] * tri_uv[:, 0] + u[:, None] * tri_uv[:, 1] + v[:, None] * tri_uv[:, 2])
    green = np.asarray(Image.open(paths["orm"]))[:, :, 1]
    height, width = green.shape
    pixel = uv * [width, -height] - .5
    bottom = np.floor(pixel).astype(int)
    fx, fy = (pixel - bottom).T
    x, y = bottom.T
    raw = sum(green[(y+dy) % height, (x+dx) % width] * wx * wy
              for dx, wx in enumerate((1-fx, fx)) for dy, wy in enumerate((1-fy, fy))) / 255
    rgb = Image.open(paths["albedo"])
    with Image.open(original_04a) as rgba:
        assert rgb.mode == "RGB" and rgba.mode == "RGBA" and rgb.tobytes() == rgba.convert("RGB").tobytes()
    ref_uv = np.array([r["uv"]["st1"] for r in samples])
    wrong_uv = np.array([r["uv"]["st"] for r in samples])
    uv_error = float(np.abs(uv - ref_uv).max())
    wrong_uv_error = float(np.abs((uv - wrong_uv + .5) % 1 - .5).mean())
    assert uv_error < .001 and wrong_uv_error > .05, (uv_error, wrong_uv_error)
    sample_projection = project(world, camera_matrix, camera_opt)[0]
    # The witness records integer pixel labels, while the gate projects to edge coordinates.
    old = np.array([r["xy"] for r in samples]) + .5
    reprojection = float(np.linalg.norm(sample_projection - old, axis=1).max())
    assert reprojection < .001, reprojection
    return {"samples": len(samples), "mesh": str(prim.GetPath()), "uv": "st1",
            "max_face_plane_delta_m": float(max(residual)),
            "max_reprojection_delta_px": reprojection, "uv1_max_delta": uv_error,
            "wrong_uv0_mean_wrapped_delta": wrong_uv_error, "original_04a_rgb_byte_match": True,
            "raw_green_bilinear_quantiles": np.quantile(raw, [0, .1, .5, .9, 1]).tolist(),
            "paint": {"path": str(paths["albedo"]), "sha256": sha(paths["albedo"]),
                      "size": list(rgb.size), "mode": rgb.mode, "color_space": "sRGB", "opacity": 1},
            "orm": {"path": str(paths["orm"]), "sha256": sha(paths["orm"]),
                    "size": [width, height], "color_space": "raw", "roughness_channel": "G"}}


def windows_open(path, *, directory, create_new=False):
    """Open the named entry, without following its reparse point or allowing rename."""
    import ctypes
    from ctypes import wintypes

    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    create = kernel.CreateFileW
    create.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                       wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    create.restype = wintypes.HANDLE
    close = kernel.CloseHandle
    close.argtypes = [wintypes.HANDLE]
    flags = 0x00200000 | (0x02000000 if directory else 0)
    # CREATE_NEW + OPEN_REPARSE_POINT rejects an existing entry as a file, even
    # when a link at that name points to a nonexistent destination.
    access = 0x80 if directory else (0x40000080 if create_new else 0x80000000)
    disposition = 1 if create_new else 3
    handle = create(str(path), access, 1, None, disposition, flags, None)
    if handle == ctypes.c_void_p(-1).value:
        error_code = ctypes.get_last_error()
        if create_new and error_code in (80, 183):
            raise FileExistsError(f"Output already exists: {path}")
        raise ctypes.WinError(error_code)
    info = (wintypes.DWORD * 2)()
    query = kernel.GetFileInformationByHandleEx
    query.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    if not query(handle, 9, info, ctypes.sizeof(info)):
        error = ctypes.WinError(ctypes.get_last_error())
        close(handle)
        raise error
    if info[0] & stat.FILE_ATTRIBUTE_REPARSE_POINT or bool(info[0] & stat.FILE_ATTRIBUTE_DIRECTORY) != directory:
        close(handle)
        raise RuntimeError(f"Unsafe output entry: {path}")
    return handle, close


@contextmanager
def output_directory(path, *, create=False):
    """Hold the output parent chain and reject directory links before opening leaves."""
    with ExitStack() as stack:
        fd = None
        for entry in (*reversed(path.parents), path):
            if create and entry == path:
                try:
                    if fd is None:
                        entry.mkdir()
                    else:
                        os.mkdir(entry.name, dir_fd=fd)
                except FileExistsError:
                    pass
            if os.name == "nt":
                handle, close = windows_open(entry, directory=True)
                stack.callback(close, handle)
            else:
                name = entry.name if fd is not None else entry
                fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
                stack.callback(os.close, fd)
        yield fd


def output_leaf(out, name):
    if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", name) is None or name.endswith("."):
        raise ValueError(f"Invalid output name: {name}")
    return out / name


def open_output_leaf(path, fd, *, create_new):
    if os.name == "nt":
        import msvcrt

        handle, close = windows_open(path, directory=False, create_new=create_new)
        try:
            access = os.O_WRONLY if create_new else os.O_RDONLY
            return msvcrt.open_osfhandle(handle, access | os.O_BINARY)
        except OSError:
            close(handle)
            raise
    access = os.O_WRONLY | os.O_CREAT | os.O_EXCL if create_new else os.O_RDONLY | os.O_NONBLOCK
    return os.open(path.name, access | os.O_NOFOLLOW, 0o600, dir_fd=fd)


def read_existing(path, fd):
    with os.fdopen(open_output_leaf(path, fd, create_new=False), "rb") as stream:
        meta = os.fstat(stream.fileno())
        if not stat.S_ISREG(meta.st_mode) or meta.st_nlink != 1:
            raise RuntimeError(f"Unsafe existing output: {path}")
        return stream.read()


def emit(out, name, contents):
    path = output_leaf(out, name)
    encoded = contents.encode("utf-8")
    with output_directory(out) as fd:
        try:
            meta = os.stat(path if fd is None else path.name, dir_fd=fd, follow_symlinks=False)
        except FileNotFoundError:
            pass
        else:
            attributes = getattr(meta, "st_file_attributes", 0)
            if not stat.S_ISREG(meta.st_mode) or attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                raise RuntimeError(f"Unsafe output entry: {path}")
        try:
            leaf = open_output_leaf(path, fd, create_new=True)
        except FileExistsError:
            if read_existing(path, fd) != encoded:
                raise RuntimeError(f"Immutable handoff differs: {path}")
        else:
            with os.fdopen(leaf, "wb") as stream:
                stream.write(encoded)
    return path


def layers(out, paths):
    return ", ".join(f"@{Path(os.path.relpath(path, out)).as_posix()}@" for path in paths)


def stage_wrapper(out, name, bases, camera=None):
    product = output_leaf(out, Path(name).with_suffix(".exr").name)
    with output_directory(out) as fd:
        try:
            os.stat(product if fd is None else product.name, dir_fd=fd, follow_symlinks=False)
        except FileNotFoundError:
            pass
        else:
            raise RuntimeError(f"Render product path is already occupied: {product}")
    output = product.as_posix()
    settings = f"""
over "Render" {{
    over "frame" {{
        rel camera = <{camera}>
        int2 resolution = (960, 600)
        token renderingColorSpace = "Linear Rec.709 (sRGB)"
        over "product" {{
            token productName = "{output}"
        }}
    }}
}}
""" if camera else ""
    return emit(out, name, f"""#usda 1.0
(
    metersPerUnit = 1
    upAxis = "Y"
    framesPerSecond = 24
    timeCodesPerSecond = 24
    startTimeCode = 1
    endTimeCode = 481
    subLayers = [{layers(out, bases)}]
)
{settings}""")


def write_camera(out, original, matrix, focus):
    return emit(out, "close-camera.usda", f"""#usda 1.0
(
    metersPerUnit = 1
    upAxis = "Y"
    timeCodesPerSecond = 24
)
over "World" {{
    over "W001Cameras" {{
        def Camera "DestroyerW3Close" {{
            uniform token projection = "perspective"
            float focalLength = {original.focalLength}
            float horizontalAperture = {original.horizontalAperture}
            float verticalAperture = {original.verticalAperture}
            float horizontalApertureOffset = {original.horizontalApertureOffset}
            float verticalApertureOffset = {original.verticalApertureOffset}
            float2 clippingRange = {(original.clippingRange.min, original.clippingRange.max)}
            float focusDistance = {focus}
            float fStop = 0
            matrix4d xformOp:transform = {matrix}
            uniform token[] xformOpOrder = ["!resetXformStack!", "xformOp:transform"]
        }}
    }}
}}
""")


def light_matrix(direction, placement):
    z = -Gf.Vec3d(*direction).GetNormalized()
    x = Gf.Cross(Gf.Vec3d(0, 0, 1), z).GetNormalized()
    y = Gf.Cross(z, x)
    return Gf.Matrix4d(*[x[0], x[1], x[2], 0, y[0], y[1], y[2], 0,
                         z[0], z[1], z[2], 0, 0, 0, 0, 1]) * placement


def neutral(out, placement):
    key = light_matrix((-.35, .80, .49), placement)
    fill = light_matrix((.66, .63, .42), placement)
    return emit(out, "neutral-lights.usda", f"""#usda 1.0
over "World" {{
    over "Sky" (active = false) {{}}
    def Scope "DestroyerW3DiagnosticLights" {{
        def DistantLight "Key" {{
            float inputs:intensity = 1
            float inputs:exposure = 0
            float inputs:angle = 0.53
            color3f inputs:color = (1, 1, 1)
            matrix4d xformOp:transform = {key}
            uniform token[] xformOpOrder = ["xformOp:transform"]
        }}
        def DistantLight "Fill" {{
            float inputs:intensity = 0.20
            float inputs:exposure = 0
            float inputs:angle = 4
            color3f inputs:color = (1, 1, 1)
            matrix4d xformOp:transform = {fill}
            uniform token[] xformOpOrder = ["xformOp:transform"]
        }}
    }}
}}
""")


def orbit_patch(out, orbit, ship, placement):
    return emit(out, "orbit-fleet-probe.usda", f"""#usda 1.0
(
    metersPerUnit = 1
    upAxis = "Y"
    timeCodesPerSecond = 24
    subLayers = [{layers(out, [orbit])}]
)
over "Render" (active = false) {{}}
over "World" {{
    def Xform "W001Fleet" {{
        def Xform "Destroyer" {{
            matrix4d xformOp:transform = {placement}
            uniform token[] xformOpOrder = ["!resetXformStack!", "xformOp:transform"]
            def Xform "Asset" (
                prepend references = {layers(out, [ship])}</imperial_stardestroyer>
            ) {{}}
        }}
    }}
}}
""")


def authored_stack(prim):
    return [{"layer": spec.layer.realPath, "path": str(spec.path),
             "info": sorted(spec.ListInfoKeys())} for spec in prim.GetPrimStack()]


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("master", type=Path)
    cli.add_argument("--out", required=True, type=Path)
    cli.add_argument("--pins", required=True, type=Path, help="JSON mapping of master-relative inputs to SHA256")
    args = cli.parse_args()
    master = args.master.resolve()
    renders = master / "renders"
    imp = renders / "2026-12-18-mgr-models-imperial"
    consumer = renders / "2026-12-18-world-W001"
    out = Path(os.path.abspath(args.out))
    if out.parent != imp / "W3" or re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", out.name) is None:
        cli.error("--out must be a direct private subdirectory of the W3 evidence folder")
    with output_directory(out.parent):
        if os.path.lexists(out):
            with output_directory(out):
                pass
    pins = json.loads(args.pins.read_text(encoding="utf-8"))
    verify_pins(master, pins)
    ship = imp / "W001/imperial_stardestroyer.usda"
    archive = imp / "karma-source-paint-t7i/matched-r004/ventral-anh/straight-uv1/look.usda"
    samples = imp / "blender-master/alpha-only/projected-samples.json"
    route = master / "planet/imperial.json"
    w5_world = consumer / "r003/world.usda"
    w5_switch = consumer / "r003/switch-proof.json"
    action = renders / "2026-12-18-life-W001/trooper-action-v001/hero.usda"
    contact_route = renders / "2026-12-18-scene-route-contacts/v002/trajectory.npz"
    original_04a = imp / "destroyer-look-candidate-04a/hull-paint-srgb.png"
    lod_proof = imp / "destroyer-placement-candidate/placement-proof.json"
    assert all(p.relative_to(master).as_posix() in pins for p in (
        consumer / RENDER, consumer / ORBIT, ship, archive, samples, route, w5_world,
        w5_switch, action, contact_route, original_04a, lod_proof
    ))
    live = open_masked(consumer / RENDER, FLEET, CAMERAS, "/Render", "/World/Sky")
    orbit = open_masked(consumer / ORBIT, FLEET, CAMERAS, "/Render")
    light_split = open_masked(consumer / "r002/orbit-lights.usda", FLEET)
    assert not orbit.GetPrimAtPath(FLEET) and light_split.GetPrimAtPath(FLEET)
    control = open_masked(ship, "/imperial_stardestroyer")
    base = "/imperial_stardestroyer/Asset"
    rows, isolated = mesh_rows(live, ASSET, F1), mesh_rows(control, base, F1)
    fleet_prim = live.GetPrimAtPath(FLEET)
    fleet_ops = UsdGeom.Xformable(fleet_prim)
    placement = UsdGeom.XformCache(F1).GetLocalToWorldTransform(fleet_prim)
    geometry, points, local = geom_receipt(live, ASSET, F1, rows, placement)
    assert len(isolated) == len(rows)
    previous = {p.GetName(): (mat, q) for p, mat, q in isolated}
    pose_diff = max(float(np.abs(np.array(mat) - np.array(previous[p.GetName()][0] * placement)).max())
                    for p, mat, q in rows)
    assert pose_diff < 1e-8, pose_diff
    assert all(np.array_equal(q, previous[p.GetName()][1]) for p, mat, q in rows)

    actual_graph, actual_bind, files = graph(live, ASSET, F1, [p for p, _, _ in rows])
    source_graph, source_bind, source_files = graph(control, base, F1, [p for p, _, _ in isolated])
    assert actual_graph == source_graph and actual_bind == source_bind and files == source_files
    assert len({p["all"][0] for p in actual_bind.values()}) == 37
    print("148 mesh poses and bindings equal isolated W001", flush=True)
    assert all(p.resolve().relative_to(master).as_posix() in pins for p in files)
    orbit_selector = open_masked(w5_world, FLEET, CAMERAS)
    branch = orbit_selector.GetPrimAtPath("/World").GetVariantSet("coverage")
    assert branch.GetVariantSelection() == "orbit" and not orbit_selector.GetPrimAtPath(FLEET)
    parked_fleet = orbit_selector.GetPrimAtPath("/World/W001Fleet")
    assert parked_fleet and not parked_fleet.IsActive()
    orbit_selector.SetEditTarget(orbit_selector.GetSessionLayer())
    assert branch.SetVariantSelection("regional")
    w5_rows = mesh_rows(orbit_selector, ASSET, F1)
    assert len(w5_rows) == 148
    assert all(np.array_equal(row[1], test[1]) and np.array_equal(row[2], test[2])
               for row, test in zip(rows, w5_rows))
    w5_shaders, w5_bindings, _ = graph(orbit_selector, ASSET, F1, [p for p, _, _ in w5_rows])
    assert w5_shaders == actual_graph and w5_bindings == actual_bind
    life = open_masked(action, FLEET, "/World/W001HeroTrooper")
    assert life.GetPrimAtPath("/World/W001HeroTrooper") and not life.GetPrimAtPath(FLEET)
    assert not fleet_ops.GetTimeSamples()
    assert not any(UsdGeom.Xformable(p).GetTimeSamples()
                   for p in Usd.PrimRange(fleet_prim) if UsdGeom.Xformable(p))
    candidate_lod = json.loads(lod_proof.read_text(encoding="utf-8"))
    assert [candidate_lod[k] for k in ("lod0_validated_draws", "source_draws", "omitted_far_draws", "mesh_count")] == [84, 91, 7, 148]
    basis = [live, orbit, control, orbit_selector, light_split, life]
    assert all(Path(layer.realPath).resolve().relative_to(master).as_posix() in pins
               for stage in basis for layer in stage.GetUsedLayers() if layer.realPath)

    camera_results = {}
    for label, stage in (("live", live), ("orbit", orbit)):
        settings = UsdRender.Settings.Get(stage, SETTINGS)
        resolution = tuple(settings.GetResolutionAttr().Get())
        active = str(settings.GetCameraRel().GetTargets()[0])
        paths = [active] if label == "orbit" else [
            str(p.GetPath()) for p in stage.GetPrimAtPath(CAMERAS).GetChildren() if p.IsA(UsdGeom.Camera)
        ]
        result = {"active": active, "resolution": resolution,
                  "representation": stage.GetPrimAtPath("/World").GetVariantSet("representation").GetVariantSelection(),
                  "fleet_composed": bool(stage.GetPrimAtPath(FLEET)), "views": {}}
        for path in paths:
            attr = UsdGeom.Xformable(stage.GetPrimAtPath(path))
            time_samples = attr.GetTimeSamples() or [1]
            for frame in time_samples:
                _, camera_matrix, opt = optics(stage, path, Usd.TimeCode(frame), resolution, settings)
                result["views"][f"{path.rsplit('/', 1)[-1]}@{frame:g}"] = opt | coverage(points, camera_matrix, opt)
        camera_results[label] = result
    print(json.dumps({name: {k: (v["unclipped_pixel_size"] if "unclipped_pixel_size" in v else None,
                                  v["mesh_plane_test"]) for k, v in info["views"].items() if not k.startswith("descent@")}
                      for name, info in camera_results.items()}), flush=True)

    archive_stage = open_masked(archive, "/World/Camera")
    model_camera, model_matrix, _ = optics(archive_stage, "/World/Camera", F1, (960, 600))
    close_matrix = model_matrix * placement
    model_center = Gf.Vec3d(*(local.max(axis=0) + local.min(axis=0)) / 2)
    focus = -close_matrix.GetInverse().Transform(placement.Transform(model_center))[2]
    assert focus > 0
    assert all(Path(layer.realPath).resolve().relative_to(master).as_posix() in pins
               for layer in archive_stage.GetUsedLayers() if layer.realPath)
    with output_directory(out, create=True):
        pass
    camera_path = write_camera(out, model_camera, close_matrix, focus)
    close = stage_wrapper(out, "close-regional.usda", [camera_path, consumer / RENDER], CLOSE)
    neutral_lights = neutral(out, placement)
    neutral_path = stage_wrapper(out, "close-neutral.usda", [neutral_lights, close], CLOSE)
    orbit_path = orbit_patch(out, consumer / ORBIT, ship, placement)

    views, product_names = {}, {}
    for label, path in (("close", close), ("neutral", neutral_path), ("optional_orbit", orbit_path)):
        stage = open_masked(path, FLEET, CAMERAS, "/Render", "/World/Sky", "/World/DestroyerW3DiagnosticLights")
        setting = UsdRender.Settings.Get(stage, SETTINGS)
        if label == "optional_orbit":
            if stage.GetPrimAtPath("/Render").IsActive() or setting:
                raise RuntimeError("Orbit witness has live render settings")
            setting = UsdRender.Settings.Get(orbit, SETTINGS)
        active = str(setting.GetCameraRel().GetTargets()[0])
        _, matrix, opt = optics(stage, active, F1, tuple(setting.GetResolutionAttr().Get()), setting)
        actual = mesh_rows(stage, ASSET, F1)
        assert len(actual) == 148
        original = {p.GetName(): (mat, q) for p, mat, q in rows}
        assert all(np.array_equal(mat, original[p.GetName()][0]) and np.array_equal(q, original[p.GetName()][1])
                   for p, mat, q in actual)
        if label in ("close", "neutral"):
            assert np.max(np.abs(np.array(matrix) - np.array(close_matrix))) < 1e-10
            assert abs(opt["focus_m"] - focus) < .001
            products = setting.GetProductsRel().GetTargets()
            assert len(products) == 1
            product = UsdRender.Product.Get(stage, products[0])
            file_path = Path(product.GetProductNameAttr().Get())
            assert file_path == path.with_suffix(".exr") and file_path.is_relative_to(out)
            product_names[label] = file_path.name
            try:
                sky_active = bool(stage.GetPrimAtPath("/World/Sky").IsActive())
            except RuntimeError:
                sky_active = False
            assert sky_active == (label == "close")
        views[label] = opt | coverage(points, matrix, opt)
    assert views["close"] == views["neutral"]
    assert views["optional_orbit"] == next(iter(camera_results["orbit"]["views"].values()))
    assert product_names["close"] != product_names["neutral"]
    active_view = camera_results["live"]["views"]["approach_100m@1"]
    assert active_view["mesh_plane_test"]["outside"] == 148
    assert max(views["optional_orbit"]["unclipped_pixel_size"]) < 1
    assert views["close"]["mesh_plane_test"]["inside"] == 148
    assert np.all(np.array(views["close"]["unclipped_pixel_bounds"])[0] > 0)
    assert np.all(np.array(views["close"]["unclipped_pixel_bounds"])[1] < [960, 600])
    paint = paint_probe(live, ASSET, rows, points, placement, samples, original_04a, close_matrix, views["close"])
    w5_summary = json.loads(w5_switch.read_text(encoding="utf-8"))
    coverage_switch = w5_summary["switch"]
    w5_projection = {
        f"descent@{frame}": camera_results["live"]["views"][f"descent@{frame}"]["unclipped_pixel_size"]
        for frame in (coverage_switch["previousFrame"], coverage_switch["frame"])
    }
    receipt = {
        "frame": 1, "time_codes_per_second": live.GetTimeCodesPerSecond(),
        "stage_frames": [live.GetStartTimeCode(), live.GetEndTimeCode()], "interpretation": "CPU composition and optical projection only",
        "geometry": geometry | {"isolated_pose_max_matrix_delta": pose_diff,
            "ship_placement_ops": [p.GetName() for p in fleet_ops.GetOrderedXformOps()],
            "ship_placement_times": fleet_ops.GetTimeSamples(),
            "lod_source": {"selected_lod0_draws": 84, "source_draws": 91, "omitted_far_draws": 7,
                           "proof": str(imp / "destroyer-placement-candidate/placement-proof.json")}},
        "composition": {"registered_ship": authored_stack(fleet_prim), "asset_root": authored_stack(live.GetPrimAtPath(ASSET)),
                        "orbit_preset_with_regional_fleet": light_split.GetPrimAtPath("/World").GetVariantSet("representation").GetVariantSelection(),
                        "regional_active_sky_children": [str(p.GetPath()) for p in live.GetPrimAtPath("/World/Sky").GetChildren()]},
        "cameras": camera_results, "private_views": views, "paint_probe": paint,
        "w5": {"default": "orbit", "orbit_fleet_active": False, "regional_pose_and_shaders_match": True,
               "coverage_switch": coverage_switch, "r002_inherited_projection_at_1280x720": w5_projection},
        "action_route": {"life_layer": str(action), "hero_trooper_only": True,
                         "route_points": str(route), "contact_corrected_trajectory": str(contact_route),
                         "destroyer_route_composed_on_host": False},
        "private_render_products": product_names, "orbit_probe_render_disabled": True,
        "materials": {"assignments_equal_W001": actual_bind, "shader_attributes_equal_W001": len(actual_graph),
                      "hull_panel_graph": {k: v for k, v in actual_graph.items() if any(m in k for m in MATERIALS)},
                      "image_dependencies": fingerprints(files)},
        "input_sha256": pins,
        "output_sha256": fingerprints([close, camera_path, neutral_path, neutral_lights, orbit_path]),
    }
    emit(out, "readback.json", json.dumps(receipt, indent=2, sort_keys=True) + "\n")
    print(json.dumps({"close": views["close"], "paint": paint}), flush=True)


if __name__ == "__main__":
    main()
