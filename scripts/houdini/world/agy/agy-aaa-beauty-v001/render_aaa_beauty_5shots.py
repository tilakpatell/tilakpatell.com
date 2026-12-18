"""Queue #3 AAA 5-Shot Karma Render Driver (bounded husk.exe + camera.py film develop).

Addresses mgr-world (18:54:51Z) and mgr-scene (18:56:48Z, notes/orders/scene-q3-cameras.md):
  - Canonical unrounded camera prims directly referenced from pinned sources:
      * F481 street:   /World/W001Cameras/inhabited_street (cameras-v002.usda fb8d6e2bf48c, TC481, 32 mm, 0.1-400000 m)
      * 10 km G:       /World/W001Cameras/after5_east_radial10km (camera.usda 987966b5a733, TC1, 28 mm, 5-500000 m)
      * Mos Espa:      /World/Cameras/mos_espa_anakin_v4 (grounding_overrides.usda 3a81d49c7414aa36, TC481, 28 mm)
      * Jabba Palace:  /World/Cameras/jabba_palace_v4 (grounding_overrides.usda 3a81d49c7414aa36, TC481, 35 mm)
      * Lars:          /World/Cameras/lars_homestead_v4 (grounding_overrides.usda 3a81d49c7414aa36, TC481, 28 mm)
  - f481_fixes.usda (+165 deg sky / robe fix) is scoped STRICTLY to Shot 1 (f481_mos_eisley_street_aaa);
    Shots 2-5 retain unrotated canonical morning-float.usda (82fcbae9cd3a, TatooI az=105.365 deg).
  - Shot 2 applies ne_cap_repaired_f32.npz H_after directly once (zero double-blend) and explicitly asserts
    all 11 normalized float substrate primvars (sum==1.0 on non-empty verts, finite [0,1]).
  - Per-shot district scoping (eliminates loading 40-130 km out-of-view districts into LLVM JIT):
      * Shot 1 (FIRST): terrain_10km_pbr_ne_aaa (lightweight ~2 GB, lands PNG fastest)
      * Shot 2: f481_mos_eisley_street_aaa (ONLY Mos Eisley + f481_fixes + cast + dressing + weathering + t35 + pbr + f481)
      * Shot 3: mos_espa_anakin_watto_aaa (ONLY mos_espa_district + grounding + cast + weathering + pbr + morning + apron)
      * Shot 4: jabba_palace_bastion_aaa (ONLY jabba_carkoon_district + grounding + cast + weathering + pbr + palace seat + morning + apron)
      * Shot 5: lars_homestead_aaa (ONLY homestead_anchorhead_tosche + grounding + cast + weathering + pbr + lars seat + morning + apron)
  - Recommended take_place.py memory cap: --memory 36 (headroom over previous 16.82 GB LLVM JIT peak).
  - Explicit end-to-end watchdog timeout bound (default 420 s TOTAL across all selected shots; max 600 s).
  - Multi-threaded USD/Karma execution (--threads default 16 -> husk -j 16 + PXR_WORK_THREAD_LIMIT/HOUDINI_MAXTHREADS/OMP_NUM_THREADS).
  - Only builds geometry needed for selected shots.

DO NOT launch directly without take_place.py! Use --dry-run on CPU to verify stages, cameras,
lights, and NE-cap terrain build without invoking hython/husk.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import os
import subprocess
from pathlib import Path
from time import monotonic

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
# Do NOT force PXR_WORK_THREAD_LIMIT=1; husk/OpenUSD threads are set explicitly from --threads (default 16).

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdRender, UsdShade, Vt

RADIUS = 5_232_500.0
MASTER = Path(r"C:\Users\tilak\tatooine-master")
PKG = MASTER / "work" / "agy-aaa-beauty-v001"
HUSK = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe")
FILM_PY = MASTER / "renders/2026-12-18-scene-W001/judging/camera.py"
AFTER5_CAM_LAYER = MASTER / "renders/2026-12-18-scene-W001/after5-shot-v001/camera.usda"
F481_CAM_LAYER = MASTER / "renders/2026-12-18-scene-W001/cameras/cameras-v002.usda"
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
    """Build bent 10 km terrain mesh replacing ne_cap_repaired_f32.npz H_after once (zero double-blend) + 11 PBR channels."""
    from scipy.interpolate import RegularGridInterpolator

    with np.load(MASTER / "planet/work/join-1/after5-200/window.npz", allow_pickle=False) as a5:
        h_a5 = a5["height"].astype(np.float32)
        g_a5 = a5["ground"]
        lat_a5, lon_a5 = float(a5["lat"]), float(a5["lon"])
    with np.load(MASTER / "work/agy-land-fix-v001/ne_cap_repaired_f32.npz", allow_pickle=False) as ne:
        ne_e = ne["E_m"].astype(np.float64)       # ascending -2000..14000
        ne_n = ne["N_m"].astype(np.float64)       # descending 57000..41000
        ne_h = ne["H_after"].astype(np.float64)   # already C1-blended at native boundaries

    xy = np.arange(701, dtype=np.float64) * 200.0 - 70_000.0
    a5_e, a5_n = np.meshgrid(xy, xy)
    off_e, off_n = latlon_to_en(lat_a5, lon_a5, 33.6, 8.0)
    world_e = a5_e + off_e
    world_n = a5_n + off_n

    in_ne = (world_e >= ne_e[0]) & (world_e <= ne_e[-1]) & (world_n >= ne_n[-1]) & (world_n <= ne_n[0])
    rgi_h = RegularGridInterpolator((ne_n[::-1], ne_e), ne_h[::-1, :], bounds_error=False, fill_value=np.nan)
    h_patch = rgi_h(np.stack([world_n[in_ne], world_e[in_ne]], axis=-1))
    h_patched = h_a5.astype(np.float64).copy()
    valid = np.isfinite(h_patch)
    vals_cur = h_patched[in_ne]
    # Direct single substitution (no double blend — H_after is already C1-matched to neighbor borders)
    h_patched[in_ne] = np.where(valid, h_patch, vals_cur)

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

    # Explicit normalized 11 float substrate channels (prevents surfaces_pbr_v003 sand=1 fallback!)
    shares = g_a5.astype(np.float32) / 255.0
    tot = shares.sum(axis=-1, keepdims=True)
    shares_n = shares / np.maximum(tot, 1e-6)
    empty = tot[..., 0] == 0.0
    unit_sum = shares_n.sum(axis=-1)
    assert np.isfinite(shares_n).all() and shares_n.min() >= 0.0 and shares_n.max() <= 1.0
    assert np.all(unit_sum[empty] == 0.0) and np.all(np.abs(unit_sum[~empty] - 1.0) <= 1e-5)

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
        "ne_double_blend": False,
        "h_before_range": [round(float(h_a5.min()), 2), round(float(h_a5.max()), 2)],
        "h_patched_range": [round(float(h_patched.min()), 2), round(float(h_patched.max()), 2)],
        "pbr_channels_authored": list(GROUND_ORDER),
        "pbr_zero_sum_verts": int(empty.sum()),
    }
    return usdc, info


def build_flat_ground_plate(usdc_path: Path, cx: float, cz: float, base_y: float, half_m: float = 2200.0) -> Path:
    """Flat diagnostic horizon apron for unbent chart landmark views (NOT geographic grounding proof)."""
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


def write_shot_wrapper(wrapper_path: Path, sublayers: list[Path], cam_path: str, res_wh: tuple[int, int] = (WIDTH, HEIGHT)) -> Path:
    stage = Usd.Stage.CreateNew(str(wrapper_path))
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    stage.SetFramesPerSecond(24)
    stage.SetTimeCodesPerSecond(24)
    stage.SetDefaultPrim(stage.OverridePrim("/World"))
    stage.GetRootLayer().subLayerPaths = [p.as_posix() for p in sublayers]

    rs = UsdRender.Settings.Define(stage, "/Render/frame")
    rs.CreateResolutionAttr().Set(Gf.Vec2i(res_wh[0], res_wh[1]))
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


def develop_exr_to_png(exr_path: Path, png_path: Path, expect_wh: tuple[int, int]) -> dict:
    import OpenEXR
    from PIL import Image

    with OpenEXR.File(str(exr_path), separate_channels=True) as raw:
        beauty = next(part for part in raw.parts if set("RGBA") <= part.channels.keys())
        rgba = np.stack([beauty.channels[c].pixels for c in "RGBA"], axis=-1)
    assert rgba.shape == (expect_wh[1], expect_wh[0], 4) and np.isfinite(rgba).all()
    spec = importlib.util.spec_from_file_location("tat_cam", FILM_PY)
    cam_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cam_mod)
    color, dev = cam_mod.develop(rgba[..., :3] * RAW_INV, LEVEL_LUX, white_K=5500)
    Image.fromarray(np.rint(np.clip(color, 0, 1) * 255).astype(np.uint8)).save(png_path)
    return {"raw_peak": float(rgba[..., :3].max()), "development": dev, "png_sha256": sha256(png_path)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="Fresh output directory")
    parser.add_argument("--dry-run", action="store_true", help="Build wrappers & verify USD stages without launching husk.exe")
    parser.add_argument("--samples", type=int, default=8)
    parser.add_argument("--threads", type=int, default=16, help="Thread count for USD/Karma husk (-j N and PXR_WORK_THREAD_LIMIT; default 16)")
    parser.add_argument("--max-total-seconds", type=float, default=420.0, help="Hard end-to-end watchdog timeout across all shots (default 420 s, max 600 s)")
    parser.add_argument("--shots", nargs="*", default=None, help="Optional subset of shot keys")
    args = parser.parse_args()

    if args.threads < 1:
        parser.error("--threads must be >= 1")
    if args.max_total_seconds <= 0 or args.max_total_seconds > 600.0:
        parser.error("--max-total-seconds must be in (0, 600]")
    deadline = monotonic() + args.max_total_seconds
    husk_env = os.environ.copy()
    husk_env["PXR_WORK_THREAD_LIMIT"] = str(args.threads)
    husk_env["HOUDINI_MAXTHREADS"] = str(args.threads)
    husk_env["OMP_NUM_THREADS"] = str(args.threads)
    husk_env["TBB_NUM_THREADS"] = str(args.threads)

    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    wrappers = out / "wrappers"
    wrappers.mkdir(exist_ok=True)

    pbr_layer = MASTER / "work/agy-accel-v001/surfaces_pbr_v003.usda"
    sky_fix_f481_only = MASTER / "work/agy-landmarks-scene-v001/f481_fixes.usda"
    grounding = MASTER / "work/agy-landmarks-scene-v001/grounding_overrides.usda"
    rigged_cast = PKG / "rigged_cast_overrides.usda"
    dressing = PKG / "mos_eisley_dressing_instances.usda"
    weathering = MASTER / "work/agy-town-npcs-aaa-v001/mos_eisley_weathering_detail.usda"
    t35_east = MASTER / "work/agy-land-fix-v001/t35-east-land-f481.usdc"
    w001_f481 = MASTER / "renders/2026-12-18-world-W001/diagnostic-terrain-v002/f481.usda"
    mos_espa_district = MASTER / "work/agy-map-districts-v001/mos_espa_district.usda"
    jabba_district = MASTER / "work/agy-map-districts-v001/jabba_carkoon_district.usda"
    homestead_district = MASTER / "work/agy-map-districts-v001/homestead_anchorhead_tosche.usda"
    lars_seat = MASTER / "land/work/mgr-land-lars/v002/seat.usda"
    palace_placement = MASTER / "placement/work/mgr-land-palace/v001/placement.usda"
    morning = MASTER / "renders/2026-12-18-scene-W001/lights/morning-float.usda"

    # terrain_10km_pbr_ne_aaa runs FIRST so a completed PNG lands quickly (~25 s).
    all_keys = [
        "terrain_10km_pbr_ne_aaa",
        "f481_mos_eisley_street_aaa",
        "mos_espa_anakin_watto_aaa",
        "jabba_palace_bastion_aaa",
        "lars_homestead_aaa",
    ]
    selected = args.shots or all_keys
    unknown = [k for k in selected if k not in all_keys]
    if unknown:
        parser.error(f"Unknown shot keys: {unknown}")

    ne_info = None
    shots: dict[str, dict] = {}
    if "terrain_10km_pbr_ne_aaa" in selected:
        ne_usdc, ne_info = build_ne_cap_pbr_mesh(wrappers)
        # Canonical unrounded G camera (987966b5a733) + unrotated morning-float.usda (82fcbae9cd3a)!
        shots["terrain_10km_pbr_ne_aaa"] = {
            "frame": 1, "res": (WIDTH, HEIGHT), "expect_fl": 28.0, "expect_rot_az": 105.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "terrain_10km_pbr_ne_aaa.usda",
                [AFTER5_CAM_LAYER, morning, pbr_layer, ne_usdc],
                "/World/W001Cameras/after5_east_radial10km",
                (WIDTH, HEIGHT),
            ),
        }
    if "f481_mos_eisley_street_aaa" in selected:
        # Mos Eisley ONLY (drops distant 40-130 km districts, roads & biome scatter) + f481_fixes.usda ONLY here!
        shots["f481_mos_eisley_street_aaa"] = {
            "frame": 481, "res": (WIDTH, HEIGHT), "expect_fl": 32.0, "expect_rot_az": 300.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "f481_mos_eisley_street_aaa.usda",
                [sky_fix_f481_only, F481_CAM_LAYER, rigged_cast, dressing, weathering, t35_east, pbr_layer, w001_f481],
                "/World/W001Cameras/inhabited_street",
                (WIDTH, HEIGHT),
            ),
        }
    if "mos_espa_anakin_watto_aaa" in selected:
        me_apron = build_flat_ground_plate(wrappers / "mos_espa_apron.usdc", -107540.0, -75865.0, -97.68)
        shots["mos_espa_anakin_watto_aaa"] = {
            "frame": 481, "res": (WIDTH, HEIGHT), "expect_fl": 28.0, "expect_rot_az": 105.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "mos_espa_anakin_watto_aaa.usda",
                [grounding, rigged_cast, weathering, mos_espa_district, pbr_layer, morning, me_apron],
                "/World/Cameras/mos_espa_anakin_v4",
                (WIDTH, HEIGHT),
            ),
        }
    if "jabba_palace_bastion_aaa" in selected:
        jp_apron = build_flat_ground_plate(wrappers / "jabba_apron.usdc", -34582.0, -51520.0, 73.25)
        shots["jabba_palace_bastion_aaa"] = {
            "frame": 481, "res": (WIDTH, HEIGHT), "expect_fl": 35.0, "expect_rot_az": 105.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "jabba_palace_bastion_aaa.usda",
                [grounding, rigged_cast, weathering, jabba_district, pbr_layer, palace_placement, morning, jp_apron],
                "/World/Cameras/jabba_palace_v4",
                (WIDTH, HEIGHT),
            ),
        }
    if "lars_homestead_aaa" in selected:
        lr_apron = build_flat_ground_plate(wrappers / "lars_apron.usdc", -17342.0, 47334.0, 123.38)
        shots["lars_homestead_aaa"] = {
            "frame": 481, "res": (WIDTH, HEIGHT), "expect_fl": 28.0, "expect_rot_az": 105.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "lars_homestead_aaa.usda",
                [grounding, rigged_cast, weathering, homestead_district, pbr_layer, lars_seat, morning, lr_apron],
                "/World/Cameras/lars_homestead_v4",
                (WIDTH, HEIGHT),
            ),
        }

    report = {
        "mode": "DRY_RUN" if args.dry_run else "KARMA_DRAW",
        "threads": args.threads,
        "max_total_seconds": args.max_total_seconds,
        "f481_sky_scoped_to_shot1_only": True,
        "ne_cap_patch": ne_info,
        "shots": {},
    }

    for name in selected:
        cfg = shots[name]
        wp: Path = cfg["wrapper"]
        st = Usd.Stage.Open(str(wp), load=Usd.Stage.LoadNone)
        assert st is not None, f"Cannot open wrapper {wp}"
        rs = st.GetPrimAtPath("/Render/frame")
        cam_targets = rs.GetRelationship("camera").GetTargets()
        assert len(cam_targets) == 1 and st.GetPrimAtPath(cam_targets[0]).IsValid(), f"Invalid cam in {wp}: {cam_targets}"
        cam = UsdGeom.Camera(st.GetPrimAtPath(cam_targets[0]))
        tc = Usd.TimeCode(cfg["frame"])
        fl = float(cam.GetFocalLengthAttr().Get(tc))
        assert abs(fl - cfg["expect_fl"]) < 1e-4, f"{name}: focalLength {fl} != {cfg['expect_fl']}"

        # Verify f481_fixes.usda appears ONLY in Shot 1!
        used_names = [Path(ly.realPath).name for ly in st.GetUsedLayers() if ly.realPath]
        if name == "f481_mos_eisley_street_aaa":
            assert "f481_fixes.usda" in used_names, "Shot 1 missing f481_fixes.usda"
        else:
            assert "f481_fixes.usda" not in used_names, f"LEAK: f481_fixes.usda found in {name}"

        lights = [p.GetPath().pathString for p in st.Traverse() if p.IsA(UsdLux.DomeLight) or p.IsA(UsdLux.DistantLight)]
        sun_az = None
        if st.GetPrimAtPath("/World/Sky/TatooI").IsValid():
            sd = UsdGeom.XformCache(tc).GetLocalToWorldTransform(st.GetPrimAtPath("/World/Sky/TatooI")).TransformDir(Gf.Vec3d(0, 0, 1)).GetNormalized()
            sun_az = round((math.degrees(math.atan2(sd[0], -sd[2])) + 360.0) % 360.0, 4)
            assert abs(sun_az - cfg["expect_rot_az"]) < 0.05, f"{name}: TatooI az {sun_az} != {cfg['expect_rot_az']}"

        # Verify excluded distant districts are NOT leaked into scoped shots!
        excluded_map = {
            "f481_mos_eisley_street_aaa": ("mos_espa_district.usda", "jabba_carkoon_district.usda", "homestead_anchorhead_tosche.usda", "outlands_camps.usda"),
            "mos_espa_anakin_watto_aaa": ("jabba_carkoon_district.usda", "homestead_anchorhead_tosche.usda", "outlands_camps.usda"),
            "jabba_palace_bastion_aaa": ("mos_espa_district.usda", "homestead_anchorhead_tosche.usda", "outlands_camps.usda"),
            "lars_homestead_aaa": ("mos_espa_district.usda", "jabba_carkoon_district.usda", "outlands_camps.usda"),
        }
        for ex in excluded_map.get(name, ()):
            assert ex not in used_names, f"SCOPE LEAK: {ex} found in {name}"
        prim_count = sum(1 for _ in st.Traverse())

        entry = {
            "wrapper": str(wp),
            "camera": str(cam_targets[0]),
            "focal_length_mm": fl,
            "frame": cfg["frame"],
            "lights_load_none": lights,
            "tatooI_az_deg": sun_az,
            "has_f481_fixes": "f481_fixes.usda" in used_names,
            "used_layers_load_none": len(used_names),
            "prims_load_none": prim_count,
        }

        if not args.dry_run:
            remaining = deadline - monotonic()
            if remaining <= 2.0:
                raise TimeoutError(f"Watchdog deadline {args.max_total_seconds}s exhausted before {name}")
            exr_path = out / f"{name}.exr"
            png_path = out / f"{name}.png"
            cmd = [
                str(HUSK), "-j", str(args.threads), "--renderer", "BRAY_HdKarma", "--settings", "/Render/frame",
                "--pixel-samples", str(args.samples), "--frame", str(cfg["frame"]), "--frame-count", "1",
                "--output", str(exr_path), "--verbose", "2", "--make-output-path", str(wp),
            ]
            t0 = monotonic()
            with (out / f"{name}.husk.log").open("w", encoding="utf-8") as log:
                subprocess.run(cmd, cwd=out, env=husk_env, stdout=log, stderr=subprocess.STDOUT, check=True, timeout=remaining)
            entry["draw_seconds"] = round(monotonic() - t0, 3)
            entry.update(develop_exr_to_png(exr_path, png_path, cfg["res"]))
            entry["exr_sha256"] = sha256(exr_path)
        report["shots"][name] = entry

    rp = out / ("dry_run_report.json" if args.dry_run else "render_report.json")
    rp.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
