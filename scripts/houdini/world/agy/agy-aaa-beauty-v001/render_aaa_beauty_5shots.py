"""Queue #3 AAA 5-Shot Karma Render Driver v5 (per-shot scoped, LOD-displaced F481, NE 16m bundle, OIDN, fault-isolated).

Addresses all Queue #3 Run #1-#3 telemetry:
  - Per-shot district scoping + F481 HeroDisp/FarNoDisp LOD:
      * 245 Mos Eisley houses <= 140 m: bound to MosEisley_Stucco_AAA_HeroDisp (3.5 cm 3D disp + 0-0.85 m skirt).
      * 3,563 Mos Eisley houses > 140 m: bound to MosEisley_Stucco_AAA_FarNoDisp (0 disp) & duplicate Looks/plaster deactivated
        (eliminates ~800k+ duplicate shader prims & distant micro-dicing).
      * Wires work/agy-nedo-cloth-v001/cloth_usds/*.usd (via rigged_cast_overrides.usda) & work/agy-fx-tracks-v001/tatooine_tracks_and_drifts_v001.usda
        translated to exact Mos Eisley origin (-1370.0, 61.287, -2340.0).
  - Shot terrain_10km_pbr_ne_aaa: applies full work/agy-seam-4m-v001/ne_block_16m_bundle.npz (h_after 2501x2001) +
    ne_block_masks_32m.npz (masks_after_u8 1251x1001x11) with smooth perimeter/dune-apron feathering & wadi micro-relief,
    paired with surfaces_pbr_v003.usda (warm Tunisian terracotta pavement [1.22,1.06,0.80] + 450 m macro-geology octave).
  - Default --samples 6 + Houdini idenoise.exe (Intel OIDN) EXR post-pass before camera.py film develop.
  - Fault-isolated continue-on-error execution (--per-shot-seconds 190, --max-total-seconds 780, max 1200).
  - Canonical unrounded camera prims directly referenced from pinned sources; f481_fixes.usda strictly scoped to F481 only.

DO NOT launch directly without take_place.py! Use --dry-run on CPU to verify stages, cameras, lights, LOD & conformance.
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
os.environ.setdefault("MKL_NUM_THREADS", "1")
# Do NOT force PXR_WORK_THREAD_LIMIT=1; husk/OpenUSD threads are set explicitly from --threads (default 16).

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdRender, UsdShade, Vt

RADIUS = 5_232_500.0
MASTER = Path(r"C:\Users\tilak\tatooine-master")
PKG = MASTER / "work" / "agy-aaa-beauty-v001"
HUSK = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe")
IDENOISE = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\idenoise.exe")
FILM_PY = MASTER / "renders/2026-12-18-scene-W001/judging/camera.py"
AFTER5_CAM_LAYER = MASTER / "renders/2026-12-18-scene-W001/after5-shot-v001/camera.usda"
F481_CAM_LAYER = MASTER / "renders/2026-12-18-scene-W001/cameras/cameras-v002.usda"
F481_REGIONAL = MASTER / "renders/2026-12-18-world-W001/f481-v001/regional.usda"
TRACKS_USDA = MASTER / "work/agy-fx-tracks-v001/tatooine_tracks_and_drifts_v001.usda"
F481_CAM_XZ = (-1250.015, -2250.027)
F481_HERO_DISP_RADIUS_M = 140.0
MOS_EISLEY_ORIGIN = (-1370.0, 61.287, -2340.0)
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
    p1, p2 = math.radians(lat0), math.radians(lon_deg - lon0)
    p1, p2_lat = math.radians(lat0), math.radians(lat_deg)
    dl = math.radians(lon_deg - lon0)
    h = math.sin((p2_lat - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2_lat) * math.sin(dl / 2) ** 2
    d = 2 * math.asin(min(1.0, math.sqrt(h))) * RADIUS
    b = math.atan2(math.sin(dl) * math.cos(p2_lat), math.cos(p1) * math.sin(p2_lat) - math.sin(p1) * math.cos(p2_lat) * math.cos(dl))
    return d * math.sin(b), d * math.cos(b)


def _smoothstep(x: np.ndarray) -> np.ndarray:
    t = np.clip(x, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def build_ne_cap_pbr_mesh(out_dir: Path) -> tuple[Path, dict]:
    """Build bent 10 km terrain mesh applying full ne_block_16m_bundle.npz + ne_block_masks_32m.npz with feathered dune aprons."""
    from scipy.interpolate import RegularGridInterpolator
    from scipy.ndimage import distance_transform_edt, gaussian_filter

    with np.load(MASTER / "planet/work/join-1/after5-200/window.npz", allow_pickle=False) as a5:
        h_a5 = a5["height"].astype(np.float32)
        g_a5 = a5["ground"]
        lat_a5, lon_a5 = float(a5["lat"]), float(a5["lon"])
    with np.load(MASTER / "work/agy-seam-4m-v001/ne_block_16m_bundle.npz", allow_pickle=False) as ne:
        e_16 = ne["e_16"].astype(np.float64)        # ascending -18000..14000 (2001)
        n_16 = ne["n_16"].astype(np.float64)        # descending 57000..17000 (2501)
        h_16 = ne["h_after"].astype(np.float64)     # (2501, 2001)
    with np.load(MASTER / "work/agy-seam-4m-v001/ne_block_masks_32m.npz", allow_pickle=False) as nm:
        m_32 = nm["masks_after_u8"].astype(np.float32) / 255.0  # (1251, 1001, 11)

    e_32 = e_16[::2]
    n_32 = n_16[::2]
    assert m_32.shape == (len(n_32), len(e_32), 11), f"Unexpected mask shape {m_32.shape}"

    xy = np.arange(701, dtype=np.float64) * 200.0 - 70_000.0
    a5_e, a5_n = np.meshgrid(xy, xy)
    off_e, off_n = latlon_to_en(lat_a5, lon_a5, 33.6, 8.0)
    world_e = a5_e + off_e
    world_n = a5_n + off_n

    in_ne = (world_e >= e_16[0]) & (world_e <= e_16[-1]) & (world_n >= n_16[-1]) & (world_n <= n_16[0])
    # Smooth 800 m (4 cells at 200 m) cosine/smoothstep perimeter feather so NE block joins after5 cleanly
    dist_in_cells = distance_transform_edt(in_ne)
    feather_w = _smoothstep(dist_in_cells / 4.0)

    rgi_h = RegularGridInterpolator((n_16[::-1], e_16), h_16[::-1, :], bounds_error=False, fill_value=np.nan)
    h_sample = rgi_h(np.stack([world_n[in_ne], world_e[in_ne]], axis=-1))
    h_ne_grid = h_a5.astype(np.float64).copy()
    valid_h = np.isfinite(h_sample)
    cur_h = h_ne_grid[in_ne]
    h_ne_grid[in_ne] = np.where(valid_h, h_sample, cur_h)
    h_patched = h_a5.astype(np.float64) * (1.0 - feather_w) + h_ne_grid * feather_w

    # Recompute 11-channel shares blending ne_block_masks_32m.npz with feathered dune-to-gravel apron transition
    shares_a5 = g_a5.astype(np.float32) / 255.0
    shares_ne = shares_a5.copy()
    pts_ne = np.stack([world_n[in_ne], world_e[in_ne]], axis=-1)
    n_32_asc = n_32[::-1]
    for c_idx in range(11):
        rgi_m = RegularGridInterpolator((n_32_asc, e_32), m_32[::-1, :, c_idx], bounds_error=False, fill_value=np.nan)
        ms = rgi_m(pts_ne).astype(np.float32)
        cur_m = shares_ne[in_ne, c_idx]
        shares_ne[in_ne, c_idx] = np.where(np.isfinite(ms), ms, cur_m)

    shares_blend = shares_a5 * (1.0 - feather_w[..., None].astype(np.float32)) + shares_ne * feather_w[..., None].astype(np.float32)

    # Feather the sand-to-gravel/pavement apron transition (sigma=2.0 cells = 400 m) to kill stepped boundary
    sand_raw = shares_blend[..., 5]
    sand_edge = gaussian_filter(np.clip(sand_raw, 0.0, 1.0), sigma=1.6)
    edge_zone = np.clip(4.0 * sand_edge * (1.0 - sand_edge), 0.0, 1.0)
    for c_idx in (0, 1, 2, 3, 5, 6, 7, 9, 10):
        blurred = gaussian_filter(shares_blend[..., c_idx], sigma=2.0)
        shares_blend[..., c_idx] = shares_blend[..., c_idx] * (1.0 - 0.85 * edge_zone) + blurred * (0.85 * edge_zone)

    # Gentle deterministic wadi/fan micro-relief on the sloped apron & blunt dune terminations (preserves seam & slip faces)
    gy, gx = np.gradient(h_patched, 200.0)
    slope = np.hypot(gx, gy)
    apron_mask = np.clip(edge_zone * 0.9 + (slope > 0.04).astype(np.float32) * (slope < 0.28).astype(np.float32) * 0.35, 0.0, 1.0)
    apron_mask = gaussian_filter(apron_mask, sigma=1.2)
    wadi_breakup = (
        0.55 * np.sin(world_e * 0.0031 + world_n * 0.0017) * np.cos(world_n * 0.0029 - world_e * 0.0011)
        + 0.30 * np.sin(world_e * 0.0079 - world_n * 0.0053 + 1.1)
        + 0.15 * np.cos(world_e * 0.0143 + world_n * 0.0121 - 0.4)
    )
    h_patched += (2.4 * apron_mask * wadi_breakup) * feather_w

    # Normalize all 11 channels strictly finite [0,1] summing to 1.0 on non-empty verts
    shares_blend = np.clip(shares_blend, 0.0, 1.0)
    tot = shares_blend.sum(axis=-1, keepdims=True)
    shares_n = shares_blend / np.maximum(tot, 1e-6)
    empty = tot[..., 0] == 0.0
    unit_sum = shares_n.sum(axis=-1)
    assert np.isfinite(shares_n).all() and shares_n.min() >= 0.0 and shares_n.max() <= 1.0
    assert np.all(unit_sum[empty] == 0.0) and np.all(np.abs(unit_sum[~empty] - 1.0) <= 1e-5)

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

    api = UsdGeom.PrimvarsAPI(mesh)
    for idx, ch in enumerate(GROUND_ORDER):
        pv = api.CreatePrimvar(ch, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex)
        pv.Set(Vt.FloatArray.FromNumpy(shares_n[..., idx].reshape(-1).astype(np.float32)))

    mat = UsdShade.Material(stage.OverridePrim("/World/Looks/ground_v003_pbr"))
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
    stage.GetRootLayer().Save()

    info = {
        "usdc": str(usdc),
        "ne_bundle": "work/agy-seam-4m-v001/ne_block_16m_bundle.npz + ne_block_masks_32m.npz",
        "ne_overlap_cells": int(in_ne.sum()),
        "feather_perimeter_m": 800.0,
        "dune_apron_sigma_cells": 2.0,
        "h_before_range": [round(float(h_a5.min()), 2), round(float(h_a5.max()), 2)],
        "h_patched_range": [round(float(h_patched.min()), 2), round(float(h_patched.max()), 2)],
        "pbr_channels_authored": list(GROUND_ORDER),
        "pbr_zero_sum_verts": int(empty.sum()),
    }
    return usdc, info


def build_f481_lod_and_tracks(wrappers_dir: Path) -> tuple[Path, Path, dict]:
    """Generate F481 house HeroDisp/FarNoDisp LOD override (cuts ~850k+ duplicate shaders) + placed tracks/drifts wrapper."""
    lod_path = wrappers_dir / "f481_far_house_nodisp.usda"
    tracks_path = wrappers_dir / "f481_tracks_placed.usda"

    reg_stage = Usd.Stage.Open(str(F481_REGIONAL), load=Usd.Stage.LoadNone)
    assert reg_stage is not None, f"Cannot open {F481_REGIONAL}"
    xc = UsdGeom.XformCache(Usd.TimeCode(481))
    cam_x, cam_z = F481_CAM_XZ

    hero_houses = 0
    far_houses = 0
    deactivated_plaster = 0
    cleared_disp_mats = 0

    lines = [
        "#usda 1.0",
        "(",
        '    doc = "F481 house HeroDisp (<=140m) vs FarNoDisp (>140m) LOD + deactivates duplicate Looks/plaster shaders."',
        '    defaultPrim = "World"',
        "    metersPerUnit = 1",
        '    upAxis = "Y"',
        ")",
        "",
        'over "World"',
        "{",
        '    over "MosEisley"',
        "    {",
        '        over "Town"',
        "        {",
        '            over "Houses"',
        "            {",
    ]

    houses_prim = reg_stage.GetPrimAtPath("/World/MosEisley/Town/Houses")
    assert houses_prim.IsValid(), "Missing /World/MosEisley/Town/Houses"
    for h in houses_prim.GetAllChildren():
        pos = xc.GetLocalToWorldTransform(h).ExtractTranslation()
        dist = math.hypot(pos[0] - cam_x, pos[2] - cam_z)
        is_hero = dist <= F481_HERO_DISP_RADIUS_M
        mat_target = "/World/Looks/MosEisley_Stucco_AAA_HeroDisp" if is_hero else "/World/Looks/MosEisley_Stucco_AAA_FarNoDisp"
        if is_hero:
            hero_houses += 1
        else:
            far_houses += 1
        has_shell = h.GetChild("shell").IsValid()
        has_plaster = h.GetPrimAtPath(h.GetPath().AppendPath("Looks/plaster")).IsValid()
        if not has_shell and not has_plaster:
            continue
        lines.append(f'                over "{h.GetName()}"')
        lines.append("                {")
        if has_shell:
            lines.append('                    over "shell" (')
            lines.append('                        prepend apiSchemas = ["MaterialBindingAPI"]')
            lines.append("                    )")
            lines.append("                    {")
            lines.append(f'                        rel material:binding = <{mat_target}>')
            lines.append("                    }")
        if has_plaster:
            deactivated_plaster += 1
            lines.append('                    over "Looks"')
            lines.append("                    {")
            lines.append('                        over "plaster" (')
            lines.append("                            active = false")
            lines.append("                        )")
            lines.append("                        {")
            lines.append("                        }")
            lines.append("                    }")
        lines.append("                }")

    lines.extend(["            }", "        }", "    }", "}"])

    # Clear outputs:mtlx:displacement on >140 m Town/Landmarks/* & /_walls_kit/* materials
    extra_blocks: list[str] = []
    for p in reg_stage.TraverseAll():
        ps = p.GetPath().pathString
        if not p.IsA(UsdShade.Material):
            continue
        if ps.startswith("/World/MosEisley/Town/Houses/"):
            continue
        if not (ps.startswith("/World/MosEisley/Town/Landmarks/") or ps.startswith("/_walls_kit/")):
            continue
        a = p.GetAttribute("outputs:mtlx:displacement")
        if a and a.HasAuthoredConnections():
            par = p.GetParent().GetParent() if p.GetParent() and p.GetParent().GetParent() else p
            pos = xc.GetLocalToWorldTransform(par).ExtractTranslation()
            if math.hypot(pos[0] - cam_x, pos[2] - cam_z) > F481_HERO_DISP_RADIUS_M:
                cleared_disp_mats += 1
                extra_blocks.append(ps)

    lod_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    if extra_blocks:
        ly = Sdf.Layer.FindOrOpen(str(lod_path))
        for mp in extra_blocks:
            spec = Sdf.CreatePrimInLayer(ly, Sdf.Path(mp))
            spec.specifier = Sdf.SpecifierOver
            attr = Sdf.AttributeSpec(spec, "outputs:mtlx:displacement", Sdf.ValueTypeNames.Token)
            attr.connectionPathList.ClearEdits()
            attr.connectionPathList.explicitItems = []
        ly.Save()

    # Placed Mos Eisley tracks + Bay 94 scorch + lee-side wall sand drifts at exact /World/MosEisley origin
    st_tr = Usd.Stage.CreateNew(str(tracks_path))
    UsdGeom.SetStageMetersPerUnit(st_tr, 1.0)
    UsdGeom.SetStageUpAxis(st_tr, UsdGeom.Tokens.y)
    w = UsdGeom.Xform.Define(st_tr, "/World")
    st_tr.SetDefaultPrim(w.GetPrim())
    fx = UsdGeom.Xform.Define(st_tr, "/World/FxTracksAndDrifts")
    fx.GetPrim().GetReferences().AddReference(TRACKS_USDA.as_posix(), "/World/FxTracksAndDrifts")
    fx.AddTranslateOp().Set(Gf.Vec3d(*MOS_EISLEY_ORIGIN))
    rc_over = st_tr.OverridePrim("/World/FxTracksAndDrifts/RegionalRoadContext")
    rc_over.SetActive(False)
    st_tr.GetRootLayer().Save()

    stats = {
        "lod_layer": str(lod_path),
        "tracks_layer": str(tracks_path),
        "hero_disp_houses_le_140m": hero_houses,
        "far_nodisp_houses_gt_140m": far_houses,
        "deactivated_duplicate_plaster_mats": deactivated_plaster,
        "cleared_distant_landmark_wall_disp": cleared_disp_mats,
        "tracks_origin_m": list(MOS_EISLEY_ORIGIN),
    }
    return lod_path, tracks_path, stats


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


def denoise_exr(raw_exr: Path, clean_exr: Path) -> bool:
    if not IDENOISE.exists():
        return False
    try:
        subprocess.run([str(IDENOISE), str(raw_exr), str(clean_exr), "-d", "oidn"], check=True, capture_output=True, text=True, timeout=30)
        return clean_exr.exists() and clean_exr.stat().st_size > 0
    except Exception:
        return False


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
    parser.add_argument("--samples", type=int, default=6, help="Pixel samples (default 6 + OIDN idenoise)")
    parser.add_argument("--threads", type=int, default=16, help="Thread count for USD/Karma husk (-j N and PXR_WORK_THREAD_LIMIT; default 16)")
    parser.add_argument("--per-shot-seconds", type=float, default=190.0, help="Per-shot subprocess timeout (default 190 s)")
    parser.add_argument("--max-total-seconds", type=float, default=780.0, help="Hard end-to-end watchdog timeout across all shots (default 780 s, max 1200 s)")
    parser.add_argument("--no-denoise", action="store_true", help="Disable idenoise.exe OIDN post-pass")
    parser.add_argument("--shots", nargs="*", default=None, help="Optional subset of shot keys")
    args = parser.parse_args()

    if args.threads < 1:
        parser.error("--threads must be >= 1")
    if args.per_shot_seconds <= 0:
        parser.error("--per-shot-seconds must be > 0")
    if args.max_total_seconds <= 0 or args.max_total_seconds > 1200.0:
        parser.error("--max-total-seconds must be in (0, 1200]")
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

    all_keys = [
        "lars_homestead_aaa",
        "jabba_palace_bastion_aaa",
        "mos_espa_anakin_watto_aaa",
        "f481_mos_eisley_street_aaa",
        "terrain_10km_pbr_ne_aaa",
    ]
    selected = args.shots or all_keys
    unknown = [k for k in selected if k not in all_keys]
    if unknown:
        parser.error(f"Unknown shot keys: {unknown}")

    ne_info = None
    f481_lod_info = None
    shots: dict[str, dict] = {}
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
    if "jabba_palace_bastion_aaa" in selected:
        jp_apron = build_flat_ground_plate(wrappers / "jabba_apron.usdc", -34582.0, -51520.0, 72.90)
        shots["jabba_palace_bastion_aaa"] = {
            "frame": 481, "res": (WIDTH, HEIGHT), "expect_fl": 35.0, "expect_rot_az": 105.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "jabba_palace_bastion_aaa.usda",
                [grounding, rigged_cast, weathering, jabba_district, pbr_layer, palace_placement, morning, jp_apron],
                "/World/Cameras/jabba_palace_v4",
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
    if "f481_mos_eisley_street_aaa" in selected:
        f481_lod_layer, f481_tracks_layer, f481_lod_info = build_f481_lod_and_tracks(wrappers)
        # Mos Eisley ONLY + HeroDisp(<=140m)/FarNoDisp(>140m) LOD + placed tracks/drifts + f481_fixes ONLY here!
        shots["f481_mos_eisley_street_aaa"] = {
            "frame": 481, "res": (WIDTH, HEIGHT), "expect_fl": 32.0, "expect_rot_az": 300.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "f481_mos_eisley_street_aaa.usda",
                [sky_fix_f481_only, F481_CAM_LAYER, f481_lod_layer, f481_tracks_layer, rigged_cast, dressing, weathering, t35_east, pbr_layer, w001_f481],
                "/World/W001Cameras/inhabited_street",
                (WIDTH, HEIGHT),
            ),
        }
    if "terrain_10km_pbr_ne_aaa" in selected:
        ne_usdc, ne_info = build_ne_cap_pbr_mesh(wrappers)
        shots["terrain_10km_pbr_ne_aaa"] = {
            "frame": 1, "res": (WIDTH, HEIGHT), "expect_fl": 28.0, "expect_rot_az": 105.3653,
            "wrapper": write_shot_wrapper(
                wrappers / "terrain_10km_pbr_ne_aaa.usda",
                [AFTER5_CAM_LAYER, morning, pbr_layer, ne_usdc],
                "/World/W001Cameras/after5_east_radial10km",
                (WIDTH, HEIGHT),
            ),
        }

    report = {
        "mode": "DRY_RUN" if args.dry_run else "KARMA_DRAW",
        "version": "v5",
        "samples": args.samples,
        "threads": args.threads,
        "denoise_oidn": (not args.no_denoise) and IDENOISE.exists(),
        "per_shot_seconds": args.per_shot_seconds,
        "max_total_seconds": args.max_total_seconds,
        "f481_sky_scoped_to_shot1_only": True,
        "f481_lod": f481_lod_info,
        "ne_cap_patch": ne_info,
        "ok_count": 0,
        "failed_count": 0,
        "shots": {},
    }

    excluded_map = {
        "f481_mos_eisley_street_aaa": ("mos_espa_district.usda", "jabba_carkoon_district.usda", "homestead_anchorhead_tosche.usda", "outlands_camps.usda"),
        "mos_espa_anakin_watto_aaa": ("jabba_carkoon_district.usda", "homestead_anchorhead_tosche.usda", "outlands_camps.usda"),
        "jabba_palace_bastion_aaa": ("mos_espa_district.usda", "homestead_anchorhead_tosche.usda", "outlands_camps.usda"),
        "lars_homestead_aaa": ("mos_espa_district.usda", "jabba_carkoon_district.usda", "outlands_camps.usda"),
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

        used_names = [Path(ly.realPath).name for ly in st.GetUsedLayers() if ly.realPath]
        if name == "f481_mos_eisley_street_aaa":
            assert "f481_fixes.usda" in used_names, "F481 missing f481_fixes.usda"
            assert "f481_far_house_nodisp.usda" in used_names, "F481 missing LOD override"
            assert "f481_tracks_placed.usda" in used_names, "F481 missing tracks wrapper"
        else:
            assert "f481_fixes.usda" not in used_names, f"LEAK: f481_fixes.usda found in {name}"
        for ex in excluded_map.get(name, ()):
            assert ex not in used_names, f"SCOPE LEAK: {ex} found in {name}"

        lights = [p.GetPath().pathString for p in st.Traverse() if p.IsA(UsdLux.DomeLight) or p.IsA(UsdLux.DistantLight)]
        sun_az = None
        if st.GetPrimAtPath("/World/Sky/TatooI").IsValid():
            sd = UsdGeom.XformCache(tc).GetLocalToWorldTransform(st.GetPrimAtPath("/World/Sky/TatooI")).TransformDir(Gf.Vec3d(0, 0, 1)).GetNormalized()
            sun_az = round((math.degrees(math.atan2(sd[0], -sd[2])) + 360.0) % 360.0, 4)
            assert abs(sun_az - cfg["expect_rot_az"]) < 0.05, f"{name}: TatooI az {sun_az} != {cfg['expect_rot_az']}"

        entry = {
            "status": "DRY_RUN",
            "wrapper": str(wp),
            "camera": str(cam_targets[0]),
            "focal_length_mm": fl,
            "frame": cfg["frame"],
            "lights_load_none": lights,
            "tatooI_az_deg": sun_az,
            "has_f481_fixes": "f481_fixes.usda" in used_names,
            "used_layers_load_none": len(used_names),
            "prims_load_none": sum(1 for _ in st.Traverse()),
        }

        if not args.dry_run:
            remaining = deadline - monotonic()
            if remaining <= 2.0:
                entry["status"] = "FAIL"
                entry["error"] = f"Total watchdog deadline {args.max_total_seconds}s exhausted before {name}"
                report["failed_count"] += 1
                report["shots"][name] = entry
                continue
            shot_timeout = min(args.per_shot_seconds, remaining)
            exr_path = out / f"{name}.exr"
            denoised_exr = out / f"{name}.denoised.exr"
            png_path = out / f"{name}.png"
            cmd = [
                str(HUSK), "-j", str(args.threads), "--renderer", "BRAY_HdKarma", "--settings", "/Render/frame",
                "--pixel-samples", str(args.samples), "--frame", str(cfg["frame"]), "--frame-count", "1",
                "--output", str(exr_path), "--verbose", "2", "--make-output-path", str(wp),
            ]
            t0 = monotonic()
            try:
                with (out / f"{name}.husk.log").open("w", encoding="utf-8") as log:
                    subprocess.run(cmd, cwd=out, env=husk_env, stdout=log, stderr=subprocess.STDOUT, check=True, timeout=shot_timeout)
                entry["draw_seconds"] = round(monotonic() - t0, 3)
                use_exr = exr_path
                did_denoise = False
                if not args.no_denoise:
                    did_denoise = denoise_exr(exr_path, denoised_exr)
                    if did_denoise:
                        use_exr = denoised_exr
                entry["denoised"] = did_denoise
                entry.update(develop_exr_to_png(use_exr, png_path, cfg["res"]))
                entry["exr_sha256"] = sha256(exr_path)
                entry["status"] = "OK"
                report["ok_count"] += 1
            except Exception as exc:  # fault-isolated: continue rendering remaining shots
                entry["draw_seconds"] = round(monotonic() - t0, 3)
                entry["status"] = "FAIL"
                entry["error"] = f"{type(exc).__name__}: {exc}"
                report["failed_count"] += 1
        else:
            report["ok_count"] += 1
        report["shots"][name] = entry

    rp = out / ("dry_run_report.json" if args.dry_run else "render_report.json")
    rp.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    if not args.dry_run:
        sys.exit(0 if report["failed_count"] == 0 else (2 if report["ok_count"] > 0 else 1))


if __name__ == "__main__":
    main()
