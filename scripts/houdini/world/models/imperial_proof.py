"""Render a fresh Imperial v001 proof using the published Tatooine sky rig.

Run the render command through take_place.py. The check command uses Pillow,
without Houdini, and can validate an existing RGB frame.
"""

import argparse
import json
import math
from pathlib import Path
import subprocess
import sys

MODELS = (
    "imperial_stardestroyer",
    "imperial_tie_ln",
    "imperial_lambda",
    "imperial_atst",
)
AZIMUTHS = (35, 125, 215, 305)
SIZE = (480, 270)
SETTINGS = "/Render/settings"


def check_frame(path, size=SIZE):
    from PIL import Image

    with Image.open(path) as image:
        if image.size != size:
            raise ValueError(f"{path}: expected {size}, found {image.size}")
        histogram = image.convert("RGB").convert("L").histogram()
    pixels = sum(histogram)
    low = high = None
    count = 0
    for shade, population in enumerate(histogram):
        count += population
        if low is None and count > pixels * 0.01:
            low = shade
        if count > pixels * 0.99:
            high = shade
            break
    if high - low < 8:
        raise ValueError(f"{path}: flat image, luminance p01/p99={low}/{high}")
    return {"luminance_p01": low, "luminance_p99": high}


def write_float_dome(source, output):
    import numpy as np
    import OpenEXR

    rgb = np.load(source, allow_pickle=False)
    if rgb.ndim != 3 or rgb.shape[2] != 3 or rgb.dtype != np.float32 or not np.isfinite(rgb).all():
        raise ValueError(f"{source}: expected finite float32 RGB")
    # OpenEXR can silently scramble non-contiguous per-channel views.
    OpenEXR.File({"compression": OpenEXR.ZIP_COMPRESSION},
                 {"RGB": np.ascontiguousarray(rgb)}).write(str(output))
    pixels = OpenEXR.File(str(output)).channels()["RGB"].pixels
    if pixels.dtype != np.float32 or not np.array_equal(rgb, pixels):
        raise ValueError(f"{output}: float dome did not round-trip")


def develop_frame(raw, output, clipping, size=SIZE):
    import numpy as np
    import OpenEXR
    from PIL import Image

    exr = OpenEXR.File(str(raw), separate_channels=True)
    channels = {name: channel.pixels for part in exr.parts for name, channel in part.channels.items()}
    required = ("R", "G", "B", "A", "depth.Z")
    if any(name not in channels for name in required):
        raise ValueError(f"{raw}: missing beauty or camera depth, found {list(channels)}")
    rgb = np.stack([channels[name] for name in "RGB"], axis=-1).astype(np.float32)
    depth = channels["depth.Z"]
    near, far = clipping
    hull = np.isfinite(depth) & (depth >= near) & (depth < far)
    bad = ~np.isfinite(rgb).all(axis=-1) | ~np.isfinite(channels["A"])
    if not hull.any():
        raise ValueError(f"{raw}: camera depth does not show the model")
    if bad.any():
        raise ValueError(f"{raw}: {int(bad.sum())} nonfinite beauty pixels, "
                         f"{int((bad & hull).sum())} on the model")
    y, x = np.nonzero(hull)
    box = [int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1]
    if box[0] == 0 or box[1] == 0 or box[2] == size[0] or box[3] == size[1]:
        raise ValueError(f"{raw}: model touches frame edge, depth bounds {box}")
    linear = np.clip(rgb, 0, 1)
    srgb = np.where(linear <= 0.0031308, 12.92 * linear, 1.055 * linear ** (1 / 2.4) - 0.055)
    Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(output)
    return {"nonfinite_beauty_pixels": 0, "model_pixels": int(hull.sum()),
            "model_bounds_px": box, **check_frame(output, size)}


def build_stage(stage_path, model_path, model_name, sky_path, angle_indices,
                dome_override=None, camera_model=None):
    from pxr import Gf, Usd, UsdGeom, UsdLux, UsdRender, Sdf

    source = Usd.Stage.Open(str(model_path))
    if not source:
        raise ValueError(f"Cannot open v001 model: {model_path}")
    asset_prim = source.GetDefaultPrim() or source.GetPrimAtPath(f"/{model_name}")
    if not asset_prim or not asset_prim.IsDefined():
        raise ValueError(f"No model root in {model_path}")

    stage = Usd.Stage.CreateNew(str(stage_path))
    stage.GetRootLayer().subLayerPaths.append(sky_path.as_posix())
    if not all(UsdLux.LightAPI(stage.GetPrimAtPath(f"/World/Sky/{light}"))
               for light in ("Dome", "TatooI", "TatooII")):
        raise ValueError(f"Published dome or suns missing in {sky_path}")
    dome = UsdLux.DomeLight.Get(stage, "/World/Sky/Dome")
    texture = dome.GetTextureFileAttr()
    if dome_override is not None:
        texture.Set(Sdf.AssetPath(dome_override.as_posix()))
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    model = UsdGeom.Xform.Define(stage, "/World/Model")
    model.GetPrim().GetReferences().AddReference(model_path.as_posix(), asset_prim.GetPath())

    cache = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.default_, UsdGeom.Tokens.render])
    model_bounds = cache.ComputeWorldBound(model.GetPrim()).ComputeAlignedRange()
    bounds = model_bounds
    if camera_model is not None:
        stage_ref = Usd.Stage.Open(str(camera_model))
        if not stage_ref or not stage_ref.GetDefaultPrim():
            raise ValueError(f"Cannot read baseline camera bounds: {camera_model}")
        bounds = cache.ComputeWorldBound(stage_ref.GetDefaultPrim()).ComputeAlignedRange()
    if bounds.IsEmpty():
        raise ValueError(f"Empty model bounds for {model_path}")
    center = bounds.GetMidpoint()
    radius = bounds.GetSize().GetLength() * 0.5
    if not math.isfinite(radius) or radius <= 0:
        raise ValueError(f"Invalid model bounds for {model_path}")

    camera = UsdGeom.Camera.Define(stage, "/World/Camera")
    destroyer = model_name == "imperial_stardestroyer"
    camera.CreateFocalLengthAttr(64 if destroyer else 35)
    camera.CreateHorizontalApertureAttr(36)
    camera.CreateVerticalApertureAttr(20.25)
    distance = radius * 1.05 / math.sin(math.atan(10.125 / 35))
    clipping = Gf.Vec2f(distance / 500, distance * 4)
    camera.CreateClippingRangeAttr(clipping)
    transform = camera.MakeMatrixXform()
    elevation = math.radians(-16 if destroyer else 16)
    for frame in angle_indices:
        azimuth = math.radians(AZIMUTHS[frame - 1])
        direction = Gf.Vec3d(math.sin(azimuth) * math.cos(elevation), math.sin(elevation),
                             math.cos(azimuth) * math.cos(elevation))
        view = Gf.Matrix4d().SetLookAt(center + distance * direction, center, Gf.Vec3d(0, 1, 0))
        transform.Set(view.GetInverse(), Usd.TimeCode(frame))

    settings = UsdRender.Settings.Define(stage, SETTINGS)
    settings.CreateResolutionAttr(Gf.Vec2i(*SIZE))
    settings.CreateCameraRel().SetTargets([camera.GetPath()])
    settings.GetPrim().CreateAttribute("karma:global:pathtracedsamples", Sdf.ValueTypeNames.Int).Set(16)
    product = UsdRender.Product.Define(stage, f"{SETTINGS}/product")
    settings.CreateProductsRel().SetTargets([product.GetPath()])
    beauty = UsdRender.Var.Define(stage, f"{SETTINGS}/vars/C")
    beauty.CreateSourceNameAttr("C.*[LO]")
    beauty.CreateSourceTypeAttr("lpe")
    beauty.CreateDataTypeAttr("color4f")
    for name, value_type, value in (
        ("aov:name", Sdf.ValueTypeNames.String, "C"),
        ("aov:husk:name", Sdf.ValueTypeNames.String, "C"),
        ("aov:husk:format", Sdf.ValueTypeNames.Token, "color4f"),
        ("aov:husk:multiSampled", Sdf.ValueTypeNames.Bool, True),
    ):
        beauty.GetPrim().CreateAttribute(f"driver:parameters:{name}", value_type).Set(value)
    depth = UsdRender.Var.Define(stage, f"{SETTINGS}/vars/depth")
    depth.CreateSourceNameAttr("Pz")
    depth.CreateSourceTypeAttr("raw")
    depth.CreateDataTypeAttr("float")
    depth.GetPrim().CreateAttribute("driver:parameters:aov:name", Sdf.ValueTypeNames.String).Set("depth")
    product.CreateOrderedVarsRel().SetTargets([beauty.GetPath(), depth.GetPath()])
    stage.SetStartTimeCode(min(angle_indices))
    stage.SetEndTimeCode(max(angle_indices))
    stage.GetRootLayer().Save()
    return {"model_prim": str(asset_prim.GetPath()), "bounds_m": list(model_bounds.GetSize()),
            "camera_bounds_m": list(bounds.GetSize()),
            "dome": texture.Get().resolvedPath, "camera_clip_m": list(clipping),
            "focal_length_mm": camera.GetFocalLengthAttr().Get()}


def render(args):
    root = args.root.resolve(strict=True)
    output = args.output.resolve()
    baseline = (root / "models" / args.model / "v001" / f"{args.model}.usd").resolve(strict=True)
    model_path = args.model_file.resolve(strict=True) if args.model_file else baseline
    sky_path = (root / "sky" / "v003" / "rigs" / f"{args.light}.usda").resolve(strict=True)
    husk = (args.houdini_bin / "husk.exe").resolve(strict=True)
    frame_indices = sorted(set(args.view))
    output.mkdir(parents=False, exist_ok=False)

    dome_source = dome_override = None
    if args.float_dome:
        dome_source = (root / "sky" / "build-v003" / args.light / "dome.npy").resolve(strict=True)
        dome_override = output / "dome-float.exr"
        write_float_dome(dome_source, dome_override)
    elif args.dome_file:
        dome_override = args.dome_file.resolve(strict=True)
    stage_path = output / "look.usda"
    proof = build_stage(stage_path, model_path, args.model, sky_path, frame_indices,
                        dome_override, baseline if args.model_file else None)
    proof.update(model=str(model_path), sky=str(sky_path), resolution=SIZE,
                 camera_model=str(baseline),
                 dome_source=str(dome_source) if dome_source else None, frames={})
    for frame in frame_indices:
        raw = output / f"frame-{frame}.exr"
        subprocess.run([str(husk), "-R", "BRAY_HdKarma", "-s", SETTINGS, "-j", "4",
                        "--frame", str(frame), "--frame-count", "1",
                        "-o", str(raw), str(stage_path)], check=True)
        candidate = output / f"candidate-{frame}.png"
        measured = develop_frame(raw, candidate, proof["camera_clip_m"])
        accepted = output / f"frame-{frame}.png"
        candidate.replace(accepted)
        proof["frames"][str(frame)] = {
            "file": accepted.name, "raw_file": raw.name, "azimuth_deg": AZIMUTHS[frame - 1],
            "elevation_deg": -16 if args.model == "imperial_stardestroyer" else 16, **measured,
        }
    (output / "provenance.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    print(f"Proof ready for visual judgment: {output}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    run = modes.add_parser("render")
    run.add_argument("--root", type=Path, required=True)
    run.add_argument("--output", type=Path, required=True)
    run.add_argument("--houdini-bin", type=Path, required=True)
    run.add_argument("--model", choices=MODELS, required=True)
    run.add_argument("--light", choices=("morning", "noon", "sunset"), default="morning")
    run.add_argument("--model-file", type=Path, help="compare a private asset at the v001 camera")
    dome = run.add_mutually_exclusive_group()
    dome.add_argument("--float-dome", action="store_true",
                      help="use a private full-float copy of the selected measured dome")
    dome.add_argument("--dome-file", type=Path, help="reuse an already verified dome")
    run.add_argument("--view", action="append", choices=range(1, 5), type=int, required=True)
    check = modes.add_parser("check")
    check.add_argument("path", type=Path)
    args = parser.parse_args()
    try:
        if args.mode == "check":
            print(json.dumps(check_frame(args.path)))
        else:
            render(args)
    except (ImportError, OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"Proof failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
