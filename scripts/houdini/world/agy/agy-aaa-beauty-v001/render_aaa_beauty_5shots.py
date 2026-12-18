"""Queue #3 AAA 5-Shot Karma Render Driver (bounded husk.exe + camera.py film develop).

Matches renders/2026-12-18-scene-W001/judging/camera.py (x8192, 5500 K, EV100=13.6100)
and render_after5_terrain.py (BRAY_HdKarma, --pixel-samples 8, FLOAT C/Pz EXR).

DO NOT launch directly without take_place.py! Use --dry-run on CPU to verify stages,
cameras, lights, and NE-cap terrain build without invoking hython/husk.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import os
import subprocess
import sys
from pathlib import Path
from time import monotonic

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("PXR_WORK_THREAD_LIMIT", "1")

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdRender, UsdShade, Vt

RADIUS = 5_232_500.0
MASTER = Path(r"C:\Users\tilak\tatooine-master")
PKG = MASTER / "work" / "agy-aaa-beauty-v001"
HUSK = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe")
FILM_PY = MASTER / "renders/2026-12-18-scene-W001/judging/camera.py"
LEVEL_LUX = 31258.545812907803
RAW_INV = 8192.0
WIDTH, HEIGHT = 1280, 720
GROUND_ORDER = ("rock", "talus", "gravel", "pavement", "varnish", "sand", "silt", "deposit", "fresh", "salt", "ledge")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def axes(lat_deg: float, lon_deg: float):
    lat, lon = math.radians(lat_deg), math.radians(lon_deg)
    east = np.array([-math.sin(lon), math.cos(lon), 0.0])
    north = np.array([-math.sin(lat) * math.cos(lon), -math.sin(lat) * math.sin(lon), math.cos(lat)])
    up = np.array([math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)])
    return east, north, up


def registered_world(east_m: np.ndarray, north_m: np.ndarray, height_m: np.ndarray, lat0: float = 33.6, lon0: float = 8.0) -> np.ndarray:
    e_ax, n_ax, u_ax = axes(lat0, lon0)
    we, wn, wu = axes(33.6, 8.0)
    ang = np.hypot(east_m, north_m) / RADIUS
    fac = np.sinc(ang / np.pi) / RADIUS
    unit = np.cos(ang)[..., None] * u_ax + (fac * east_m)[..., None] * e_ax + (fac * north_m)[..., None] * n_ax
    d = unit @ np.array([we, wu, -wn]).T
    return d * (RADIUS + height_m)[..., None] - np.array([0.0, RADIUS, 0.0])


def latlon_to_en(lat_deg: float, lon_deg: float, lat0: float = 33.6, lon0: float = 8.0) -> tuple[float, float]:
    p1, p2 = math.radians(lat0), math.radians(lat_deg)
    dl = math.radians(lon_deg - lon0)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    d = 2 * math.asin(min(1.0, math.sqrt(h))) * RADIUS
    b = math.atan2(math.sin(dl) * math.cos(p2), math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl))
    return d * math.sin(b), d * math.cos(b)


def build_ne_cap_pbr_mesh(out_dir: Path) -> tuple[Path, dict]:
    """Build bent 10 km terrain mesh patching ne_cap_repaired_f32.npz onto after5-200 + surfaces_pbr_v003."""
    from scipy.interpolate import RegularGridInterpolator

    with np.load(MASTER / "planet/work/join-1/after5-200/window.npz", allow_pickle=False) as a5:
        h_a5 = a5["height"].astype(np.float32)
        g_a5 = a5["ground"]
        lat_a5, lon_a5 = float(a5["lat"]), float(a5["lon"])
    with np.load(MASTER / "work/agy-land-fix-v001/ne_cap_repaired_f32.npz", allow_pickle=False) as ne:
        ne_e = ne["E_m"].astype(np.float64)       # ascending -2000..14000
        ne_n = ne["N_m"].astype(np.float64)       # descending 57000..41000
        ne_h = ne["H_after"].astype(np.float64)
        ne_w = ne["blend_weight_c1"].astype(np.float64)

    # Map after5 local EN grid into world-anchor EN to locate exact overlap with NE_CAP
    xy = np.arange(701, dtype=np.float64) * 200.0 - 70_000.0
    a5_e, a5_n = np.meshgrid(xy, xy)
    off_e, off_n = latlon_to_en(lat_a5, lon_a5, 33.6, 8.0)
    world_e = a5_e + off_e
    world_n = a5_n + off_n

    in_ne = (world_e >= ne_e[0]) & (world_e <= ne_e[-1]) & (world_n >= ne_n[-1]) & (world_n <= ne_n[0])
    # RegularGridInterpolator expects strictly ascending grid axes
    rgi_h = RegularGridInterpolator((ne_n[::-1], ne_e), ne_h[::-1, :], bounds_error=False, fill_value=np.nan)
    rgi_w = RegularGridInterpolator((ne_n[::-1], ne_e), ne_w[::-1, :], bounds_error=False, fill_value=0.0)
    pts_q = np.stack([world_n[in_ne], world_e[in_ne]], axis=-1)
    h_patch = rgi_h(pts_q)
    w_patch = rgi_w(pts_q)
    h_patched = h_a5.astype(np.float64).copy()
    valid = np.isfinite(h_patch)
    vals_cur = h_patched[in_ne]
    h_patched[in_ne] = np.where(valid, (1.0 - w_patch) * vals_cur + w_patch * h_patch, vals_cur)

    # Crop to 401x401 (80 km) window covering repaired NE cap + surrounding ridges/dunes/salt pan for fast low-RAM build
    pts_w = registered_world(a5_e, a5_n, h_patched, lat0=lat_a5, lon0=lon_a5)
    usdc = out_dir / "terrain_ne_pbr.usdc"
    stage = Usd.Stage.CreateNew(str(usdc))
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    mesh = UsdGeom.Mesh.Define(stage, "/World/NeCapPbrTerrain")
    mesh.CreateSubdivisionSchemeAttr().Set(UsdGeom.Tokens.none)
    mesh.CreatePointsAttr().Set(Vt.Vec3fArray.FromNumpy(pts_w.reshape(-1, 3).astype(np.float32)))
    grid = np.arange(701**2, dtype=np.int32).reshape(701, 701)
    quads = np.stack((grid[:-1, :-1], grid[:-1, 1:], grid[1:, 1:], grid[1:, :-1]), axis=-1)
    tris = np.stack((quads[..., (0, 1, 2)], quads[..., (0, 2, 3)]), axis=2)
    mesh.CreateFaceVertexCountsAttr().Set(Vt.IntArray.FromNumpy(np.full(2 * 700**2, 3, dtype=np.int32)))
    mesh.CreateFaceVertexIndicesAttr().Set(Vt.IntArray.FromNumpy(tris.reshape(-1)))
    mesh.CreateExtentAttr().Set([Gf.Vec3f(*pts_w.min(axis=(0, 1))), Gf.Vec3f(*pts_w.max(axis=(0, 1)))])

    # Author all 11 normalized vertex primvars expected by surfaces_pbr_v003.usda
    shares = g_a5.astype(np.float32) / 255.0
    tot = np.maximum(shares.sum(axis=-1, keepdims=True), 1e-6)
    shares_n = shares / tot
    api = UsdGeom.PrimvarsAPI(mesh)
    for idx, ch in enumerate(GROUND_ORDER):
        pv = api.CreatePrimvar(ch, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex)
        pv.Set(Vt.FloatArray.FromNumpy(shares_n[..., idx].reshape(-1).astype(np.float32)))

    mat = UsdShade.Material(stage.OverridePrim("/World/Looks/ground_v003_pbr"))
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
    stage.GetRootLayer().Save()

    info = {
        "usdc": str(usdc),
        "ne_overlap_cells": int(in_ne.sum()),
        "h_before_range": [round(float(h_a5.min()), 2), round(float(h_a5.max()), 2)],
        "h_patched_range": [round(float(h_patched.min()), 2), round(float(h_patched.max()), 2)],
        "eye_world_m": registered_world(np.array(3000.0 - off_e), np.array(34000.0 - off_n), np.array(10000.0), lat_a5, lon_a5).tolist(),
        "aim_world_m": registered_world(np.array(6000.0 - off_e), np.array(49000.0 - off_n), np.array(440.0), lat_a5, lon_a5).tolist(),
    }
    return usdc, info


def build_flat_ground_plate(usdc_path: Path, cx: float, cz: float, base_y: float, half_m: float = 2200.0) -> Path:
    """Flat local horizon apron (prevents black void behind flat-chart Shots 3-5)."""
    stage = Usd.Stage.CreateNew(str(usdc_path))
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    stage.SetDefaultPrim(UsdGeom.Xform.Define(stage, "/World").GetPrim())
    mesh = UsdGeom.Mesh.Define(stage, "/World/LocalSandApron")
    pts = np.array([
        [cx - half_m, base_y, cz - half_m],
        [cx + half_m, base_y, cz - half_m],
        [cx + half_m, base_y, cz + half_m],
        [cx - half_m, base_y, cz + half_m],
    ], dtype=np.float32)
    mesh.CreatePointsAttr().Set(Vt.Vec3fArray.FromNumpy(pts))
    mesh.CreateFaceVertexCountsAttr().Set([4])
    mesh.CreateFaceVertexIndicesAttr().Set([0, 3, 2, 1])
    mesh.CreateNormalsAttr().Set(Vt.Vec3fArray([Gf.Vec3f(0, 1, 0)] * 4))
    mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    api = UsdGeom.PrimvarsAPI(mesh)
    for ch, val in [("rock", 0.05), ("talus", 0.0), ("gravel", 0.25), ("pavement", 0.15), ("varnish", 0.0),
                    ("sand", 0.55), ("silt", 0.0), ("deposit", 0.0), ("fresh", 0.0), ("salt", 0.0), ("ledge", 0.0)]:
        api.CreatePrimvar(ch, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set([val] * 4)
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(UsdShade.Material(stage.OverridePrim("/World/Looks/ground_v003_pbr")))
    stage.GetRootLayer().Save()
    return usdc_path


def write_shot_wrapper(wrapper_path: Path, sublayers: list[Path], cam_path: str, custom_cam: tuple | None = None) -> Path:
    stage = Usd.Stage.CreateNew(str(wrapper_path))
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    stage.SetFramesPerSecond(24)
    stage.SetTimeCodesPerSecond(24)
    stage.SetDefaultPrim(stage.OverridePrim("/World"))
    stage.GetRootLayer().subLayerPaths = [p.as_posix() for p in sublayers]

    if custom_cam is not None:
        eye, aim, fl = custom_cam
        e = Gf.Vec3d(*eye); t = Gf.Vec3d(*aim)
        fwd = (t - e).GetNormalized()
        rgt = (fwd ^ Gf.Vec3d(0, 1, 0)).GetNormalized()
        up = (rgt ^ fwd).GetNormalized()
        cp = stage.DefinePrim(cam_path, "Camera")
        cam = UsdGeom.Camera(cp)
        cam.CreateFocalLengthAttr(fl); cam.CreateHorizontalApertureAttr(36.0); cam.CreateVerticalApertureAttr(20.25)
        cam.CreateClippingRangeAttr(Gf.Vec2f(0.1, 400000.0))
        cam.AddTransformOp().Set(Gf.Matrix4d(rgt[0], rgt[1], rgt[2], 0, up[0], up[1], up[2], 0, -fwd[0], -fwd[1], -fwd[2], 0, e[0], e[1], e[2], 1))

    rs = UsdRender.Settings.Define(stage, "/Render/frame")
    rs.CreateResolutionAttr().Set(Gf.Vec2i(WIDTH, HEIGHT))
    rs.CreatePixelAspectRatioAttr().Set(1.0)
    rs.CreateCameraRel().SetTargets([cam_path])
    rs.GetPrim().CreateAttribute("renderingColorSpace", Sdf.ValueTypeNames.Token).Set("Linear Rec.709 (sRGB)")
    rs.GetPrim().CreateAttribute("karma:global:diffuselimit", Sdf.ValueTypeNames.Int).Set(4)
    rs.GetPrim().CreateAttribute("karma:global:reflectlimit", Sdf.ValueTypeNames.Int).Set(6)
    rs.GetPrim().CreateAttribute("karma:global:volumelimit", Sdf.ValueTypeNames.Int).Set(2)
    rs.GetPrim().CreateAttribute("karma:global:colorlimit", Sdf.ValueTypeNames.Float).Set(1000.0)
    prod = UsdRender.Product.Define(stage, "/Render/frame/product")
    prod.CreateProductNameAttr().Set(wrapper_path.stem + ".exr")
    rs.CreateProductsRel().SetTargets([prod.GetPath()])
    for nm, dt, src, kind in (("C", "color4f", "C.*[LO]", "lpe"), ("depth", "float", "Pz", "raw")):
        v = UsdRender.Var.Define(stage, f"/Render/frame/vars/{nm}")
        v.CreateDataTypeAttr().Set(dt); v.CreateSourceNameAttr().Set(src); v.CreateSourceTypeAttr().Set(kind)
        pr = v.GetPrim()
        pr.CreateAttribute("driver:parameters:aov:name", Sdf.ValueTypeNames.String).Set(nm)
        if nm == "C":
            pr.CreateAttribute("driver:parameters:aov:husk:format", Sdf.ValueTypeNames.Token).Set("color4f")
            pr.CreateAttribute("driver:parameters:aov:husk:multiSampled", Sdf.ValueTypeNames.Bool).Set(True)
            pr.CreateAttribute("driver:parameters:aov:husk:name", Sdf.ValueTypeNames.String).Set(nm)
        prod.CreateOrderedVarsRel().AddTarget(v.GetPath())
    stage.GetRootLayer().Save()
    return wrapper_path


def develop_exr_to_png(exr_path: Path, png_path: Path) -> dict:
    import OpenEXR
    from PIL import Image

    with OpenEXR.File(str(exr_path), separate_channels=True) as raw:
        beauty = next(part for part in raw.parts if set("RGBA") <= part.channels.keys())
        rgba = np.stack([beauty.channels[c].pixels for c in "RGBA"], axis=-1)
    assert rgba.shape == (HEIGHT, WIDTH, 4) and np.isfinite(rgba).all()
    spec = importlib.util.spec_from_file_location("tat_cam", FILM_PY)
    cam_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cam_mod)
    color, dev = cam_mod.develop(rgba[..., :3] * RAW_INV, LEVEL_LUX, white_K=5500)
    Image.fromarray(np.rint(np.clip(color, 0, 1) * 255).astype(np.uint8)).save(png_path)
    return {"raw_peak": float(rgba[..., :3].max()), "development": dev, "png_sha256": sha256(png_path)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="Fresh output directory under renders/ or work/agy-aaa-beauty-v001/")
    parser.add_argument("--dry-run", action="store_true", help="Build wrappers & verify USD stages without launching husk.exe")
    parser.add_argument("--samples", type=int, default=8)
    parser.add_argument("--shots", nargs="*", default=None, help="Optional subset of shot keys")
    args = parser.parse_args()

    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    wrappers = out / "wrappers"
    wrappers.mkdir(exist_ok=True)

    full_stage = PKG / "w001_aaa_beauty_v001.usda"
    flat_stage = PKG / "w001_aaa_beauty_districts_flat_v001.usda"
    pbr_layer = MASTER / "work/agy-accel-v001/surfaces_pbr_v003.usda"
    sky_fix = MASTER / "work/agy-landmarks-scene-v001/f481_fixes.usda"
    morning = MASTER / "renders/2026-12-18-scene-W001/lights/morning-float.usda"

    ne_usdc, ne_info = build_ne_cap_pbr_mesh(wrappers)
    me_apron = build_flat_ground_plate(wrappers / "mos_espa_apron.usdc", -107540.0, -75865.0, -97.68)
    jp_apron = build_flat_ground_plate(wrappers / "jabba_apron.usdc", -34582.0, -51520.0, 73.25)
    lr_apron = build_flat_ground_plate(wrappers / "lars_apron.usdc", -17342.0, 47334.0, 123.38)

    shots = {
        "f481_mos_eisley_street_aaa": {
            "frame": 481,
            "wrapper": write_shot_wrapper(wrappers / "f481_mos_eisley_street_aaa.usda", [full_stage], "/World/AAABeautyCameras/f481_mos_eisley_street_aaa"),
        },
        "terrain_10km_pbr_ne_aaa": {
            "frame": 1,
            "wrapper": write_shot_wrapper(
                wrappers / "terrain_10km_pbr_ne_aaa.usda",
                [sky_fix, morning, pbr_layer, ne_usdc],
                "/World/AAABeautyCameras/terrain_10km_pbr_ne_aaa",
                custom_cam=(ne_info["eye_world_m"], ne_info["aim_world_m"], 28.0),
            ),
        },
        "mos_espa_anakin_watto_aaa": {
            "frame": 1,
            "wrapper": write_shot_wrapper(wrappers / "mos_espa_anakin_watto_aaa.usda", [flat_stage, me_apron], "/World/AAABeautyCameras/mos_espa_anakin_watto_aaa"),
        },
        "jabba_palace_bastion_aaa": {
            "frame": 1,
            "wrapper": write_shot_wrapper(wrappers / "jabba_palace_bastion_aaa.usda", [flat_stage, jp_apron], "/World/AAABeautyCameras/jabba_palace_bastion_aaa"),
        },
        "lars_homestead_aaa": {
            "frame": 1,
            "wrapper": write_shot_wrapper(wrappers / "lars_homestead_aaa.usda", [flat_stage, lr_apron], "/World/AAABeautyCameras/lars_homestead_aaa"),
        },
    }

    selected = args.shots or list(shots.keys())
    report = {"mode": "DRY_RUN" if args.dry_run else "KARMA_DRAW", "ne_cap_patch": ne_info, "shots": {}}

    for name in selected:
        cfg = shots[name]
        wp: Path = cfg["wrapper"]
        st = Usd.Stage.Open(str(wp), load=Usd.Stage.LoadNone)
        assert st is not None, f"Cannot open wrapper {wp}"
        rs = st.GetPrimAtPath("/Render/frame")
        cam_targets = rs.GetRelationship("camera").GetTargets()
        assert len(cam_targets) == 1 and st.GetPrimAtPath(cam_targets[0]).IsValid()
        lights = [p.GetPath().pathString for p in st.Traverse() if p.IsA(UsdLux.DomeLight) or p.IsA(UsdLux.DistantLight)]
        entry = {"wrapper": str(wp), "camera": str(cam_targets[0]), "frame": cfg["frame"], "lights_load_none": lights}

        if not args.dry_run:
            exr_path = out / f"{name}.exr"
            png_path = out / f"{name}.png"
            cmd = [
                str(HUSK), "--renderer", "BRAY_HdKarma", "--settings", "/Render/frame",
                "--pixel-samples", str(args.samples), "--frame", str(cfg["frame"]), "--frame-count", "1",
                "--output", str(exr_path), "--verbose", "2", "--make-output-path", str(wp),
            ]
            t0 = monotonic()
            with (out / f"{name}.husk.log").open("w", encoding="utf-8") as log:
                subprocess.run(cmd, cwd=out, stdout=log, stderr=subprocess.STDOUT, check=True, timeout=240)
            entry["draw_seconds"] = round(monotonic() - t0, 3)
            entry.update(develop_exr_to_png(exr_path, png_path))
            entry["exr_sha256"] = sha256(exr_path)
        report["shots"][name] = entry

    rp = out / ("dry_run_report.json" if args.dry_run else "render_report.json")
    rp.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
