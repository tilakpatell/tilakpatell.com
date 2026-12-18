"""Prepare and verify a W001 globe frame. Execute render under take_place.py."""
import argparse
from pathlib import Path
import hashlib
import json
import subprocess
import time

import numpy as np
import OpenEXR
from PIL import Image
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdRender, UsdShade, UsdUtils


SETTINGS = "/Render/frame"
CAMERA = "/World/W001Cameras/globe"
HUSK = "C:/Program Files/Side Effects Software/Houdini 22.0.508/bin/husk.exe"


def digest(path):
    with Path(path).open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def write_json(path, value):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(value, stream, indent=2, allow_nan=False)
        stream.write("\n")


def prepare(args):
    args.output.mkdir(parents=True, exist_ok=True)
    wrapper = args.output / "render.usda"
    preflight = args.output / "preflight.json"
    if wrapper.exists() or preflight.exists():
        raise ValueError("Attempt exists. Use a new output directory")
    source = Sdf.Layer.FindOrOpen(str(args.template.resolve()))
    if not source or not args.stage.is_file():
        raise ValueError("Diagnostic template or source stage unavailable")
    layer = Sdf.Layer.CreateAnonymous("render.usda")
    layer.TransferContent(source)
    layer.subLayerPaths = [args.stage.resolve().as_posix()]
    stage = Usd.Stage.Open(layer)
    settings = UsdRender.Settings.Get(stage, SETTINGS)
    if not settings:
        raise ValueError(f"Missing render settings: {SETTINGS}")
    settings.CreateResolutionAttr().Set(Gf.Vec2i(args.width, args.height))
    settings.CreateCameraRel().SetTargets([Sdf.Path(args.camera)])
    world = stage.GetPrimAtPath("/World")
    variant = world.GetVariantSet(args.variant_set) if world else None
    if not variant or args.representation not in variant.GetVariantNames():
        raise ValueError(f"Incompatible W001 input: no {args.variant_set}={args.representation}")
    if not variant.SetVariantSelection(args.representation):
        raise ValueError(f"Could not select {args.variant_set}={args.representation}")
    camera = UsdGeom.Camera.Get(stage, args.camera)
    if (not camera or settings.GetCameraRel().GetTargets() != [camera.GetPath()]
            or UsdGeom.GetStageMetersPerUnit(stage) != 1
            or UsdGeom.GetStageUpAxis(stage) != "Y"):
        raise ValueError("Invalid W001 globe camera or stage units")
    sun_paths = [str(prim.GetPath()) for prim in stage.Traverse() if prim.IsA(UsdLux.DistantLight)]
    dome = stage.GetPrimAtPath("/World/Sky/Dome")
    if len(sun_paths) != 2 or bool(dome and dome.IsActive()) != (args.representation == "regional"):
        raise ValueError("Unexpected sun or dome composition")
    meshes = [prim for prim in stage.Traverse() if prim.IsA(UsdGeom.Mesh)]
    timecode = Usd.TimeCode(1)
    cache = UsdGeom.BBoxCache(timecode, ["default", "render"], useExtentsHint=True)
    info = {}
    if args.representation == "orbit":
        globe = stage.GetPrimAtPath("/World/W001Globe")
        if not globe or not meshes or any(not prim.GetPath().HasPrefix(globe.GetPath()) for prim in meshes):
            raise ValueError("Orbit must contain only W001 globe meshes")
        bindings = {}
        for mesh in meshes:
            binding = UsdShade.MaterialBindingAPI(mesh)
            material, _ = binding.ComputeBoundMaterial()
            subsets = binding.GetMaterialBindSubsets()
            if material:
                bindings[str(mesh.GetPath())] = str(material.GetPath())
            if not subsets:
                if not material:
                    raise ValueError(f"Unbound globe mesh: {mesh.GetPath()}")
                continue
            valid, reason = UsdGeom.Subset.ValidateFamily(
                UsdGeom.Imageable(mesh), UsdGeom.Tokens.face, "materialBind")
            if not valid or binding.GetMaterialBindSubsetsFamilyType() != UsdGeom.Tokens.partition:
                raise ValueError(f"Invalid globe material partition {mesh.GetPath()}: {reason}")
            for subset in subsets:
                subset_material, relation = UsdShade.MaterialBindingAPI(subset.GetPrim()).ComputeBoundMaterial()
                if not subset_material or relation.GetPrim() != subset.GetPrim():
                    raise ValueError(f"Unbound globe material subset: {subset.GetPath()}")
                bindings[str(subset.GetPath())] = str(subset_material.GetPath())
        bounds = cache.ComputeWorldBound(globe).ComputeAlignedRange()
        if not all(10_450_000 < component < 10_510_000 for component in bounds.GetSize()):
            raise ValueError("Globe extent outside expected radius")
        info.update(mesh_bindings=bindings, bounds_xyz_m=[list(bounds.GetMin()), list(bounds.GetMax())])
        if args.terrain_view:
            frustum = camera.GetCamera(timecode).frustum
            if not frustum.Intersects(cache.ComputeWorldBound(globe)):
                raise ValueError("No orbital terrain bounds intersect the camera")
            info["camera_position_m"] = list(frustum.position)
            info["camera_clip_m"] = list(camera.GetClippingRangeAttr().Get(timecode))
    else:
        frustum = camera.GetCamera(timecode).frustum
        packages = {}
        for mesh in meshes:
            path = str(mesh.GetPath())
            town = path.startswith("/World/MosEisley/")
            label = "/".join(path.split("/")[:4 if town else 3])
            record = packages.setdefault(label, {"mesh_count": 0, "frustum_count": 0, "hidden_count": 0})
            record["mesh_count"] += 1
            imageable = UsdGeom.Imageable(mesh)
            if (imageable.ComputeVisibility(timecode) == "invisible"
                    or imageable.ComputePurpose() not in ("default", "render")):
                record["hidden_count"] += 1
            elif frustum.Intersects(cache.ComputeWorldBound(mesh)):
                record["frustum_count"] += 1
        if args.terrain_view:
            if not any(item["frustum_count"] for item in packages.values()):
                raise ValueError("No terrain-view mesh bounds intersect the camera")
        elif not any("/World/MosEisley/" in key and item["frustum_count"] for key, item in packages.items()):
            raise ValueError("No Mos Eisley mesh bounds intersect the camera")
        info["packages_f1"] = packages
        info["camera_position_m"] = list(frustum.position)
        info["camera_clip_m"] = list(camera.GetClippingRangeAttr().Get(timecode))
    with wrapper.open("x", encoding="utf-8") as stream:
        stream.write(layer.ExportToString())
    layers, assets, unresolved = UsdUtils.ComputeAllDependencies(str(wrapper))
    if unresolved:
        raise ValueError(f"Unresolved dependencies: {unresolved}")
    files = {wrapper.resolve(), *(Path(item.realPath) for item in layers), *(Path(item) for item in assets)}
    write_json(preflight, {
        "sha256": {path.as_posix(): digest(path) for path in sorted(files)},
        "camera": args.camera, "frame": 1, "resolution": [args.width, args.height],
        "settings": SETTINGS, "sun_paths": sun_paths, "representation": args.representation,
        "variant_set": args.variant_set, "terrain_view": args.terrain_view, **info,
    })


def verify(raw, output, width, height, representation, terrain_view=False):
    with OpenEXR.File(str(raw), separate_channels=True) as exr:
        beauty = next(part for part in exr.parts if set("RGBA") <= part.channels.keys())
        rgba = np.stack([beauty.channels[name].pixels for name in "RGBA"], axis=-1)
        name, pz = next((name, channel.pixels.copy()) for part in exr.parts
                        for name, channel in part.channels.items()
                        if name.lower() in {"depth", "depth.z", "pz", "z"})
        windows = {key: [point.tolist() for point in beauty.header[key]]
                   for key in ("displayWindow", "dataWindow")}
    if (rgba.shape != (height, width, 4) or pz.shape != (height, width)
            or rgba.dtype != np.float32 or pz.dtype != np.float32
            or not np.isfinite(rgba).all() or not np.isfinite(pz).all()):
        raise ValueError("Expected finite FLOAT RGBA and Pz at pinned resolution")
    rgb = rgba[..., :3]
    if representation == "orbit" and not terrain_view:
        hit = (pz >= 13_500_000) & (pz <= 19_500_000)
        y, x = np.nonzero(hit)
        if not 0.25 < hit.mean() < 0.31:
            raise ValueError("Unexpected disc coverage from Pz")
        margin = [int(x.min()), int(width - 1 - x.max()), int(y.min()), int(height - 1 - y.max())]
        if min(margin) < 0.08 * height:
            raise ValueError("Unexpectedly small globe frame margin")
        framing = {"limb_margin_left_right_top_bottom": margin, "disc_coverage": float(hit.mean())}
    else:
        hit = pz > 0
        if not hit.any():
            raise ValueError("No finite positive Pz in exterior")
        framing = {"surface_coverage": float(hit.mean()), "positive_depth_px": int(hit.sum()),
                   "depth_range_m": [float(pz[hit].min()), float(pz[hit].max())]}
    luma = np.percentile(rgb[hit] @ np.array([0.2126, 0.7152, 0.0722]), [1, 50, 99])
    if luma[2] <= 0 or (representation == "orbit" and not terrain_view and luma[0] >= 0.2 * luma[2]):
        raise ValueError("Missing positive light or globe contrast")
    gain = 0.65 / float(luma[2])
    scaled = np.clip(rgb * gain, 0, 1)
    display = np.where(scaled <= 0.0031308, 12.92 * scaled, 1.055 * scaled ** (1 / 2.4) - 0.055)
    with output.open("xb") as stream:
        Image.fromarray(np.rint(display * 255).astype(np.uint8)).save(
            stream, format="JPEG", quality=96, subsampling=0)
    return {"windows": windows, "rgba_dtype": str(rgba.dtype), "depth_dtype": str(pz.dtype),
            "depth_channel": name, **framing, "luma_p01_p50_p99": luma.tolist(),
            "display_linear_gain": gain, "raw_sha256": digest(raw), "display_sha256": digest(output)}


def render(args):
    root = args.output.resolve()
    readback = json.loads((root / "preflight.json").read_text(encoding="utf-8"))
    paths = [root / name for name in ("beauty.exr", "display.jpg", "render-log.txt", "proof.json")]
    if any(path.exists() for path in paths):
        raise ValueError("Attempt exists. Use a new output directory")
    raw, display, log, proof = paths
    renderer = "BRAY_HdKarma" if args.engine == "cpu" else "BRAY_HdKarmaXPU"
    command = [HUSK, "--renderer", renderer, "--settings", SETTINGS, "--pixel-samples",
               str(args.samples), "--frame", "1", "--frame-count", "1", "--output", raw.name,
               "--verbose", "2", "--make-output-path", "render.usda"]
    report = {"status": "FAIL", "command": command}
    started = time.monotonic()
    try:
        for path, sha256 in readback["sha256"].items():
            if digest(path) != sha256:
                raise ValueError(f"Input changed: {path}")
        with log.open("x", encoding="utf-8") as stream:
            draw_started = time.monotonic()
            subprocess.run(command, check=True, cwd=root, stdout=stream, stderr=subprocess.STDOUT,
                           timeout=args.timeout)
            report["draw_seconds"] = round(time.monotonic() - draw_started, 2)
        report.update(verify(raw, display, *readback["resolution"], readback["representation"],
                             terrain_view=readback.get("terrain_view", False)))
        for path, sha256 in readback["sha256"].items():
            if digest(path) != sha256:
                raise ValueError(f"Input changed during draw: {path}")
        report["status"] = "PASS finite FLOAT and Pz"
    except Exception as error:
        report["failure"] = f"{type(error).__name__}: {error}"
    finally:
        report["total_seconds"] = round(time.monotonic() - started, 2)
        write_json(proof, report)
    print(json.dumps(report, indent=2))
    return int(report["status"] == "FAIL")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    prep = actions.add_parser("prepare")
    prep.add_argument("--stage", type=Path, required=True)
    prep.add_argument("--template", type=Path, required=True)
    prep.add_argument("--output", type=Path, required=True)
    prep.add_argument("--representation", choices=("orbit", "regional"), default="orbit")
    prep.add_argument("--variant-set", choices=("representation", "coverage"), default="representation")
    prep.add_argument("--camera", default=CAMERA)
    prep.add_argument("--terrain-view", action="store_true")
    prep.add_argument("--width", type=int, default=3840)
    prep.add_argument("--height", type=int, default=2160)
    draw = actions.add_parser("render")
    draw.add_argument("--output", type=Path, required=True)
    draw.add_argument("--engine", choices=("cpu", "xpu"), default="cpu")
    draw.add_argument("--samples", type=int, default=16)
    draw.add_argument("--timeout", type=int, default=1500)
    args = parser.parse_args()
    if args.action == "prepare":
        if args.width <= 0 or args.height <= 0 or 9 * args.width != 16 * args.height:
            parser.error("Positive 16:9 resolution required")
        prepare(args)
        return 0
    return render(args)


if __name__ == "__main__":
    raise SystemExit(main())
