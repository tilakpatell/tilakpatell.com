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


def build_stage(stage_path, model_path, model_name, sky_path, angle_indices):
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
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    model = UsdGeom.Xform.Define(stage, "/World/Model")
    model.GetPrim().GetReferences().AddReference(model_path.as_posix(), asset_prim.GetPath())

    cache = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.default_, UsdGeom.Tokens.render])
    bounds = cache.ComputeWorldBound(model.GetPrim()).ComputeAlignedRange()
    if bounds.IsEmpty():
        raise ValueError(f"Empty model bounds for {model_path}")
    center = bounds.GetMidpoint()
    radius = bounds.GetSize().GetLength() * 0.5
    if not math.isfinite(radius) or radius <= 0:
        raise ValueError(f"Invalid model bounds for {model_path}")

    camera = UsdGeom.Camera.Define(stage, "/World/Camera")
    camera.CreateFocalLengthAttr(35)
    camera.CreateHorizontalApertureAttr(36)
    camera.CreateVerticalApertureAttr(20.25)
    distance = radius * 1.05 / math.sin(math.atan(10.125 / 35))
    camera.CreateClippingRangeAttr(Gf.Vec2f(distance / 500, distance * 4))
    transform = camera.MakeMatrixXform()
    elevation = math.radians(-16 if model_name == "imperial_stardestroyer" else 16)
    for frame in angle_indices:
        azimuth = math.radians(AZIMUTHS[frame - 1])
        direction = Gf.Vec3d(math.sin(azimuth) * math.cos(elevation), math.sin(elevation),
                             math.cos(azimuth) * math.cos(elevation))
        view = Gf.Matrix4d().SetLookAt(center + distance * direction, center, Gf.Vec3d(0, 1, 0))
        transform.Set(view.GetInverse(), Usd.TimeCode(frame))

    settings = UsdRender.Settings.Define(stage, SETTINGS)
    settings.CreateResolutionAttr(Gf.Vec2i(*SIZE))
    settings.CreateCameraRel().SetTargets([camera.GetPath()])
    settings.GetPrim().CreateAttribute("karma:global:pathtracedsamples", Sdf.ValueTypeNames.Int).Set(12)
    stage.SetStartTimeCode(min(angle_indices))
    stage.SetEndTimeCode(max(angle_indices))
    stage.GetRootLayer().Save()
    return {"model_prim": str(asset_prim.GetPath()), "bounds_m": list(bounds.GetSize())}


def render(args):
    root = args.root.resolve(strict=True)
    output = args.output.resolve()
    model_path = (root / "models" / args.model / "v001" / f"{args.model}.usd").resolve(strict=True)
    sky_path = (root / "sky" / "v003" / "rigs" / f"{args.light}.usda").resolve(strict=True)
    husk = (args.houdini_bin / "husk.exe").resolve(strict=True)
    frame_indices = sorted(set(args.view))
    output.mkdir(parents=False, exist_ok=False)

    stage_path = output / "look.usda"
    proof = build_stage(stage_path, model_path, args.model, sky_path, frame_indices)
    proof.update(model=str(model_path), sky=str(sky_path), resolution=SIZE, frames={})
    for frame in frame_indices:
        candidate = output / f"candidate-{frame}.png"
        subprocess.run([str(husk), "-R", "BRAY_HdKarma", "-s", SETTINGS, "-j", "4",
                        "--frame", str(frame), "--frame-count", "1",
                        "-o", str(candidate), str(stage_path)], check=True)
        measured = check_frame(candidate)
        accepted = output / f"frame-{frame}.png"
        candidate.replace(accepted)
        proof["frames"][str(frame)] = {
            "file": accepted.name, "azimuth_deg": AZIMUTHS[frame - 1],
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
