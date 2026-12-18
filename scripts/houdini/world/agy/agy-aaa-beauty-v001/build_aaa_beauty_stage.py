"""Build unified Queue #3 AAA Tatooine Beauty Stage in work/agy-aaa-beauty-v001/.

Zero edits to active manager worktrees or sibling work/agy-* packages.
Zero Houdini launches. Single-threaded CPU-only (<0.8 GiB RSS).

Creates:
  1. mos_eisley_dressing_instances.usda  (all 44 verified assets grounded in F481 street corridor)
  2. rigged_cast_overrides.usda          (UsdSkel conversational clusters + district hero casts)
  3. w001_aaa_beauty_v001.usda           (full composed Queue #3 stage over W001 f481.usda)
  4. w001_aaa_beauty_districts_flat_v001.usda (unbent flat-chart stage for Shots 3-5, 0 sagitta error)
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("PXR_WORK_THREAD_LIMIT", "1")

from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade

MASTER = Path(r"C:\Users\tilak\tatooine-master")
OUT = MASTER / "work" / "agy-aaa-beauty-v001"
TOWN_PKG = MASTER / "work" / "agy-town-npcs-aaa-v001"
RIG_DIR = TOWN_PKG / "rigged_usds"
DIST_DIR = MASTER / "work" / "agy-map-districts-v001"
ACCEL_DIR = MASTER / "work" / "agy-accel-v001"
LAND_FIX_DIR = MASTER / "work" / "agy-land-fix-v001"
LM_FIX_DIR = MASTER / "work" / "agy-landmarks-scene-v001"
BIOME_DIR = MASTER / "work" / "agy-global-biomes-v001"
BUCKET_DIR = MASTER / "work" / "agy-bucket-restore-v001" / "restored_usds"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def look_at_matrix(eye: tuple[float, float, float], aim: tuple[float, float, float]) -> Gf.Matrix4d:
    e = Gf.Vec3d(*eye)
    t = Gf.Vec3d(*aim)
    fwd = (t - e).GetNormalized()
    up_w = Gf.Vec3d(0.0, 1.0, 0.0)
    right = (fwd ^ up_w).GetNormalized()
    up = (right ^ fwd).GetNormalized()
    back = -fwd
    return Gf.Matrix4d(
        right[0], right[1], right[2], 0.0,
        up[0], up[1], up[2], 0.0,
        back[0], back[1], back[2], 0.0,
        e[0], e[1], e[2], 1.0,
    )


def add_ref_xform(
    stage: Usd.Stage,
    prim_path: str,
    asset_path: Path,
    pos: tuple[float, float, float],
    rot_y: float = 0.0,
    scale: float = 1.0,
    ref_prim_path: str | None = None,
    comment: str | None = None,
) -> Usd.Prim:
    prim = stage.DefinePrim(prim_path, "Xform")
    if ref_prim_path:
        prim.GetReferences().AddReference(asset_path.as_posix(), ref_prim_path)
    else:
        prim.GetReferences().AddReference(asset_path.as_posix())
    xf = UsdGeom.Xformable(prim)
    xf.AddTranslateOp(precision=UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(*pos))
    if abs(rot_y) > 1e-6:
        xf.AddRotateYOp().Set(float(rot_y))
    if abs(scale - 1.0) > 1e-6:
        xf.AddScaleOp().Set(Gf.Vec3f(scale, scale, scale))
    if comment:
        prim.SetMetadata("comment", comment)
    return prim


def asset_min_y(asset_path: Path, cache: dict[str, tuple[float, float]]) -> tuple[float, float]:
    key = str(asset_path)
    if key in cache:
        return cache[key]
    st = Usd.Stage.Open(str(asset_path), load=Usd.Stage.LoadNone)
    bc = UsdGeom.BBoxCache(Usd.TimeCode(0), [UsdGeom.Tokens.default_])
    dp = st.GetRootLayer().defaultPrim
    root = st.GetPrimAtPath("/" + dp) if dp else st.GetPseudoRoot()
    bb = bc.ComputeWorldBound(root).ComputeAlignedRange()
    if bb.IsEmpty():
        val = (0.0, 1.0)
    else:
        mn, mx = bb.GetMin(), bb.GetMax()
        val = (float(mn[1]), max(float(mx[1] - mn[1]), 1e-3))
    cache[key] = val
    return val


def build_dressing_layer() -> tuple[Path, int, int]:
    """Instantiate all 44 verified props/awnings/cables/vaporators/stalls from mos_eisley_dressing_scatter.json."""
    scatter = json.loads((TOWN_PKG / "mos_eisley_dressing_scatter.json").read_text(encoding="utf-8"))
    out_path = OUT / "mos_eisley_dressing_instances.usda"
    if out_path.exists():
        out_path.unlink()
    stage = Usd.Stage.CreateNew(str(out_path))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.SetTimeCodesPerSecond(24)
    stage.SetFramesPerSecond(24)
    world = stage.OverridePrim("/World")
    stage.SetDefaultPrim(world)
    stage.GetRootLayer().documentation = (
        "All 44 verified Mos Eisley AAA set-dressing assets instantiated in /World/MosEisley/AAADressing "
        "(Mos Eisley local frame: +X east, +Y up above flat street Y=0.0, +Z south). "
        "Wall coordinates derived from town/town.usd houses around F481 camera (120.0, 1.04, 90.0): "
        "left=house_e131s083(131,82.9)/e144s085(143.8,84.7), right=house_e153s100(153,99.8)."
    )

    me = stage.OverridePrim("/World/MosEisley")
    # Fix detached floating yellow skyline railing (prop_04_bantha_ii_skiff @ 165.4, 2.5, 89.2):
    # Park cleanly at hover-pad height (Y=0.55 m) shifted slightly into background street opening
    skiff_ov = stage.OverridePrim("/World/MosEisley/prop_04_bantha_ii_skiff")
    sxf = UsdGeom.Xformable(skiff_ov)
    sxf.AddTranslateOp(precision=UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(163.5, 0.55, 89.8))
    sxf.AddRotateYOp().Set(18.0)
    skiff_ov.SetMetadata("comment", "Grounded floating F481 skyline skiff from Y=2.50 m to hover-pad Y=0.55 m.")

    root = stage.DefinePrim("/World/MosEisley/AAADressing", "Scope")
    bbox_cache: dict[str, tuple[float, float]] = {}

    # Exact curated placements covering every single one of the 44 assets in mos_eisley_dressing_scatter.json
    # Grounded against Y=0.0 street datum (basal sand skirt sink=-0.015 m, rooftop parapet datum=4.2-4.8 m)
    placements_by_group: dict[str, list[tuple[float, float, float, float, float]]] = {
        # (x, y_override_or_None, z, rot_y, scale)
        "market_awnings_and_canopies": [
            (131.5, 3.10, 86.4, 0.0, 1.0),     # awning_market_01a (left frontage)
            (138.2, 3.05, 86.9, 6.0, 1.0),     # awning_market_01b
            (144.8, 3.15, 87.3, -4.0, 1.0),    # awning_market_01c
            (149.2, 2.95, 96.6, 180.0, 1.0),   # stalltable_01_awning (blank right wall!)
            (136.0, 3.45, 91.5, 90.0, 1.15),   # moseisley_tarp_01 (overhead alley span)
            (147.0, 3.55, 91.8, -82.0, 1.0),   # o_lndmk_moseisley_tarp_m_04 (second span)
        ],
        "overhead_power_conduits_and_cables": [
            (130.0, 4.40, 91.4, 90.0, 1.0),    # cablessullustelectric_1024_01
            (139.0, 4.25, 91.8, 86.0, 1.0),    # cablessullustelectric_512_01
            (148.5, 4.60, 92.2, 92.0, 1.0),    # moseisley_ropes_generic_01
            (131.2, 2.00, 85.4, 0.0, 1.0),     # pipewall_01 (left wall)
            (143.9, 2.10, 86.6, 0.0, 1.0),     # pipewall_02
            (150.6, 1.40, 98.1, 180.0, 1.0),   # utility_box_01 (right wall)
            (131.6, 1.35, 85.5, 0.0, 1.0),     # power_box_01 (left wall)
        ],
        "moisture_vaporators_and_rooftop_skyline": [
            (156.8, -0.04, 96.9, 22.0, 1.0),   # vaporator (GX-8 street corner framing skyline)
            (133.0, -0.04, 85.9, -15.0, 1.0),  # vaporator_tegnemaskin (left yard edge)
            (143.8, 4.25, 85.1, 35.0, 1.0),    # watertank_01 (roofline left-mid)
            (152.9, 4.40, 99.3, -40.0, 1.0),   # tankwater_03 (roofline center-right)
            (144.8, 4.30, 84.9, 0.0, 1.0),     # ventilationunit_01 (roofline)
            (131.4, 4.60, 83.2, 12.0, 1.0),    # moseisley_chimneyrooftop_03 (breaks stepped dome silhouette)
            (153.8, 4.50, 98.8, 85.0, 1.0),    # o_obj_tat_chimney_02 (skyline silhouette)
            (143.0, 3.10, 86.1, 0.0, 1.0),     # exterior_aircon_unit (wall-mounted)
        ],
        "market_stalls_and_goods": [
            (148.6, None, 96.5, 178.0, 1.0),   # stalltable_a_01 (replaces blank F481 right wall!)
            (138.0, None, 86.8, 6.0, 1.0),     # stalltable_b_01 (left market frontage)
            (145.6, None, 96.9, 170.0, 1.0),   # displaymarket_01
            (147.8, 0.005, 95.8, 176.0, 1.0),  # moseisley_carpetdraped_01
            (148.6, 0.86, 96.5, 15.0, 1.0),    # o_tatooinemarket_fruit_01 (on stalltable_a)
            (138.2, 0.85, 86.9, -20.0, 1.0),   # pf_market_stall_04_vase_s_04_combined (on stalltable_b)
            (146.9, None, 96.4, 42.0, 1.0),    # ceramic_pot
            (147.3, None, 96.7, -30.0, 1.0),   # ceramic_vase_01
            (149.8, None, 96.2, 110.0, 1.0),   # antique_ceramic_vase_01
            (146.5, None, 95.9, 65.0, 1.0),    # wicker_basket_02
            (149.3, None, 96.8, -50.0, 1.0),   # brass_pot_01
        ],
        "cargo_barrels_crates_jerrycans_doorway_clutter": [
            (132.4, None, 86.2, 18.0, 1.0),    # Barrel_01 (basal skirt left)
            (133.1, None, 86.5, 140.0, 1.0),   # barrel_03
            (143.6, None, 95.7, -25.0, 1.0),   # old_military_crate (replaces neon crates vibe)
            (144.3, None, 96.0, 12.0, 1.0),    # ammo_box
            (134.8, None, 86.3, 48.0, 1.0),    # metal_jerrycan
            (151.1, None, 97.4, -10.0, 1.0),   # propane_tank
            (147.9, None, 94.9, 25.0, 1.0),    # metal_stool_02
            (131.9, None, 85.8, -32.0, 1.0),   # wooden_broom
            (152.2, 2.25, 98.2, 180.0, 1.0),   # wallgreeble_01 (blank right wall)
            (144.2, 2.60, 86.2, 0.0, 1.0),     # ventsmall_01 (left wall)
            (151.6, 1.75, 98.1, 180.0, 1.0),   # moseisley_wallposter_03 (worn Aurebesh poster)
            (132.6, 1.80, 85.4, 0.0, 1.0),     # moseisley_wallposter_07
        ],
    }

    inst_count = 0
    unique_assets = 0
    for grp in scatter["dressing_layers"]:
        gid = grp["id"]
        gprim = stage.DefinePrim(f"/World/MosEisley/AAADressing/{gid}", "Scope")
        coords = placements_by_group[gid]
        assert len(coords) == len(grp["assets"]), f"{gid}: {len(coords)} vs {len(grp['assets'])}"
        for idx, (ap_str, (x, y_ov, z, ry, sc)) in enumerate(zip(grp["assets"], coords)):
            ap = Path(ap_str)
            if "old_military_crate" in ap.name:
                ap = BUCKET_DIR / "impcrate_restored.usd"
            elif "ammo_box" in ap.name:
                ap = BUCKET_DIR / "rustycrate_restored.usd"
            assert ap.exists(), f"Missing dressing asset: {ap}"
            unique_assets += 1
            mn_y, _ = asset_min_y(ap, bbox_cache)
            # Sink ground-contact props 15 mm into drifted basal sand skirt
            y = (-mn_y * sc - 0.015) if y_ov is None else y_ov
            stem = ap.stem.replace("-", "_").replace(".", "_")
            pp = f"/World/MosEisley/AAADressing/{gid}/{stem}_{idx:02d}"
            pr = add_ref_xform(stage, pp, ap, (x, y, z), rot_y=ry, scale=sc, comment=f"scatter_group={gid}")
            if gid == "market_awnings_and_canopies":
                UsdShade.MaterialBindingAPI.Apply(pr).Bind(
                    UsdShade.Material(stage.OverridePrim("/World/Looks/MosEisley_Awning_Hessian_AAA")),
                    UsdShade.Tokens.strongerThanDescendants,
                )
            inst_count += 1

    # Add 2nd market cluster & extra rooftop skyline caps so skyline gaps (467,287)-(605,318) stay closed
    extras = [
        ("skyline_vaporator_r", MASTER / "models/vaporator/vaporator.usd", (160.2, -0.04, 93.8), -38.0, 1.05),
        ("skyline_tank_far", MASTER / "town/dress/v002/watertank_01.usd", (162.5, 3.80, 86.2), 110.0, 1.1),
        ("skyline_chimney_mid", MASTER / "town/dress/v002/moseisley_chimneyrooftop_03.usd", (158.8, 4.10, 97.6), 45.0, 1.0),
        ("curb_courier_speeder", BUCKET_DIR / "moseisley_courier_speeder.usd", (137.4, 0.22, 95.8), 84.0, 1.0),
        ("curb_landspeeder_x34", BUCKET_DIR / "landspeeder_x34_bf2017.usd", (142.8, 0.22, 87.2), 96.0, 1.0),
        ("restored_rustycrate_01", BUCKET_DIR / "rustycrate_restored.usd", (141.2, 0.0, 95.3), 14.0, 1.0),
        ("restored_impcrate_01", BUCKET_DIR / "impcrate_restored.usd", (143.8, 0.0, 95.9), -18.0, 1.0),
        ("restored_impcrate_02", BUCKET_DIR / "impcrate_restored.usd", (133.7, 0.0, 86.9), 28.0, 1.0),
        ("restored_rustycrate_02", BUCKET_DIR / "rustycrate_restored.usd", (134.5, 0.0, 87.2), -32.0, 1.0),
        ("mid_barrel_cluster_01", MASTER / "town/props/Barrel_01/Barrel_01.usd", (150.4, 0.0, 96.6), 62.0, 1.0),
        ("left_awning_near", MASTER / "town/dress/v002/awning_market_01a.usd", (127.0, 3.15, 86.0), 2.0, 1.0),
    ]
    ex_scope = stage.DefinePrim("/World/MosEisley/AAADressing/skyline_and_foreground_extras", "Scope")
    for nm, ap, (x, y_ov, z), ry, sc in extras:
        if ap.exists():
            mn_y, _ = asset_min_y(ap, bbox_cache)
            y = (-mn_y * sc - 0.015) if y_ov == 0.0 else y_ov
            add_ref_xform(stage, f"/World/MosEisley/AAADressing/skyline_and_foreground_extras/{nm}", ap, (x, y, z), ry, sc)
            inst_count += 1

    stage.GetRootLayer().Save()
    return out_path, unique_assets, inst_count


def build_rigged_cast_layer() -> tuple[Path, int]:
    """Replace static F481 actors with UsdSkel rigged conversational clusters + district hero casts."""
    summary = {row["name"]: row for row in json.loads((RIG_DIR / "build_summary.json").read_text(encoding="utf-8")) if "usd" in row}
    manifest = {row["name"]: row for row in json.loads((RIG_DIR / "manifest.json").read_text(encoding="utf-8"))["assets"]}
    bucket_manifest = {row["name"]: row for row in json.loads((BUCKET_DIR / "manifest.json").read_text(encoding="utf-8"))["assets"]}

    def scale_and_miny(name: str, target_h: float | None = None) -> tuple[float, float]:
        # All 19/19 rigged_usds/*.usd and 13/13 restored_usds/*.usd are pre-normalized (min_y ~ 0.0).
        if name in bucket_manifest:
            return 1.0, float(bucket_manifest[name]["min_y_after_snap"])
        if name in manifest:
            return 1.0, float(manifest[name]["min_y_f0_m"])
        if name in summary:
            return 1.0, float(summary[name]["skinned_bbox_f0_min"][1])
        return 1.0, 0.0

    out_path = OUT / "rigged_cast_overrides.usda"
    if out_path.exists():
        out_path.unlink()
    stage = Usd.Stage.CreateNew(str(out_path))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.SetTimeCodesPerSecond(24)
    stage.SetFramesPerSecond(24)
    world = stage.OverridePrim("/World")
    stage.SetDefaultPrim(world)
    stage.GetRootLayer().documentation = (
        "Replaces static F481 actors with UsdSkel rigged & posed conversational clusters "
        "from work/agy-town-npcs-aaa-v001/rigged_usds/*.usd (all grounded minY=0, 3/4 side-lit facing). "
        "Also populates hero district casts at Mos Espa (Anakin/Watto), Jabba's Palace, Lars Homestead, and Kenobi Hermitage."
    )

    # Suppress static unrigged F481 duplicates (keep W001HeroTrooper active or swap cleanly below)
    me = stage.OverridePrim("/World/MosEisley")
    for old_nm in (
        "prop_00_person_farmer",
        "prop_01_person_townsfolk_a",
        "prop_02_person_townsfolk_b",
        "prop_03_person_townsfolk_c",
    ):
        stage.OverridePrim(f"/World/MosEisley/{old_nm}").SetActive(False)
    for crowd_nm in ("Dewback", "Jawa"):
        stage.OverridePrim(f"/World/MosEisley/Town/W001Crowd/{crowd_nm}").SetActive(False)

    cast_count = 0

    def place_actor(parent_path: str, actor_name: str, rig_name: str, xz_y: tuple[float, float, float], rot_y: float, target_h: float | None = None, comment: str = ""):
        nonlocal cast_count
        ap = (BUCKET_DIR / f"{rig_name}.usd") if rig_name in bucket_manifest else (RIG_DIR / f"{rig_name}.usd")
        assert ap.exists(), f"Missing rigged USD: {ap}"
        sc, mn_y = scale_and_miny(rig_name, target_h)
        x, base_y, z = xz_y
        add_ref_xform(
            stage,
            f"{parent_path}/{actor_name}",
            ap,
            (x, base_y - mn_y, z),
            rot_y=rot_y,
            scale=sc,
            comment=comment,
        )
        cast_count += 1

    # 1. Mos Eisley F481 conversational clusters (local frame around camera (120, 1.04, 90) looking +X)
    stage.DefinePrim("/World/MosEisley/AAACast", "Scope")
    me_clusters = [
        # Cluster A: Market haggle foreground right (replaces blank wall!)
        ("market_haggle_right", [
            ("vendor_b", "person_townsfolk_b", (146.9, 0.0, 95.3), 165.0, None, "vendor facing customer"),
            ("customer_farmer", "person_farmer", (146.0, 0.0, 94.4), -15.0, None, "customer facing vendor"),
            ("customer_c", "person_townsfolk_c", (148.1, 0.0, 94.7), 35.0, None, "browsing stall jars"),
            ("rebelpilot_offduty", "rebelpilot", (149.4, 0.0, 93.7), -110.0, 1.80, "cantina-bound pilot"),
        ]),
        # Cluster B: Jawa scrap inspection mid-left + droids (R2-D2, R5-D4, Gonk & protocol droid)
        ("jawa_scrap_midleft", [
            ("jawa_01", "jawa", (134.8, 0.0, 88.4), 25.0, None, "inspecting crates"),
            ("jawa_02", "jawa", (135.7, 0.0, 88.9), -155.0, None, "facing jawa_01"),
            ("r2d2_sale", "r2d2", (134.1, 0.0, 89.1), 70.0, None, "beside jawas"),
            ("r5d4_sale", "r5d4", (136.4, 0.0, 88.5), 110.0, None, "BF2017 R5-D4 droid"),
            ("gonk_street", "gonk_bf2017", (133.2, 0.0, 87.9), 42.0, None, "BF2017 15j Gonk power droid"),
            ("protocoldroid_street", "protocoldroid_bf2017", (133.4, 0.0, 89.7), 115.0, None, "BF2017 248j protocol droid"),
        ]),
        # Cluster C: Imperial patrol & mounts midground + IG-11 bounty hunter
        ("imperial_patrol_midground", [
            ("sandtrooper_squadleader", "sandtrooper_squadleader_rigged", (140.5, 0.0, 92.8), 115.0, None, "ANH orange pauldron squad leader"),
            ("sandtrooper_wing", "stormtrooper_patrol", (142.1, 0.0, 93.4), 145.0, None, "patrol wingman"),
            ("dewback_mount", "dewback", (138.8, 0.0, 91.2), 95.0, None, "3/4 side-lit profile"),
            ("bantha_pack", "bantha", (145.4, 0.0, 89.8), -85.0, None, "heavy caravan beast"),
            ("ig11_watcher", "ig11", (144.2, 0.0, 95.1), -135.0, 1.90, "IG-11 sentry by market crates"),
        ]),
        # Cluster D: Foreground passersby + hero Jedi/Obi-Wan + Ithorian Hammerhead silhouette
        ("cantina_foreground_passersby", [
            ("townsfolk_a_fixed", "person_townsfolk_a", (129.4, 0.0, 88.2), 145.0, None, "clean albedo, 3/4 to camera"),
            ("obiwan_walker", "obiwan", (131.8, 0.0, 91.1), 160.0, None, "hero hooded silhouette"),
            ("passerby_c", "person_townsfolk_c", (132.9, 0.0, 93.8), -135.0, None, "walking down alley"),
            ("ithorian_patron", "ithorian", (137.0, 0.0, 87.6), 120.0, 1.95, "scaled Ithorian Hammerhead alien"),
        ]),
    ]
    for cid, members in me_clusters:
        cp = f"/World/MosEisley/AAACast/{cid}"
        stage.DefinePrim(cp, "Scope")
        for m in members:
            place_actor(cp, *m)

    # 2. District hero casts (unbent chart metres matching agy-map-districts-v001!)
    stage.DefinePrim("/World/AAADistrictCast", "Scope")

    # Mos Espa Anakin's home (-107539.8, -97.66, -75864.7) & Watto's yard (-108135.7, -103.08, -77512.6)
    ep = "/World/AAADistrictCast/MosEspa"
    stage.DefinePrim(ep, "Scope")
    an_y = -97.66
    for m in [
        ("anakin_courtyard", "anakin", (-107539.2, an_y, -75856.2), 35.0, None, "Anakin in slave quarters"),
        ("c3po_courtyard", "c3po", (-107537.9, an_y, -75856.6), -45.0, 1.75, "C-3PO"),
        ("protocoldroid_espa", "protocoldroid_bf2017", (-107536.6, an_y, -75857.4), -35.0, None, "BF2017 protocol droid"),
        ("r2d2_courtyard", "r2d2", (-107540.7, an_y, -75855.7), 60.0, None, "R2-D2 beside Anakin"),
        ("gonk_espa", "gonk_bf2017", (-107542.0, an_y, -75855.2), 18.0, None, "BF2017 Gonk droid"),
        ("r5d4_espa", "r5d4", (-107541.5, an_y, -75856.7), 50.0, None, "BF2017 R5-D4 droid"),
        ("eopie_market", "eopie", (-107532.5, an_y, -75853.5), -110.0, None, "tethered Eopie"),
        ("townsfolk_neighbor_b", "person_townsfolk_b", (-107534.0, an_y, -75857.2), -145.0, None, "neighbor conversing"),
        ("townsfolk_neighbor_c", "person_townsfolk_c", (-107535.1, an_y, -75856.4), 35.0, None, "neighbor conversing"),
    ]:
        place_actor(ep, *m)

    # Jabba's Palace bastion (-34582.4, 73.32, -51519.9)
    jp = "/World/AAADistrictCast/JabbaPalace"
    stage.DefinePrim(jp, "Scope")
    jp_y = 73.324
    for m in [
        ("gamorrean_gate_w", "bf_gamorrean_guard", (-34586.5, jp_y, -51500.5), 165.0, None, "gate guard west"),
        ("gamorrean_gate_e", "bf_gamorrean_guard", (-34578.0, jp_y, -51500.5), -165.0, None, "gate guard east"),
        ("jabba_dais_preview", "jabba", (-34582.4, jp_y, -51519.9), 0.0, None, "Jabba rigged reference (interior dais anchor)"),
        ("bantha_approach", "bantha", (-34592.0, jp_y, -51492.0), 40.0, None, "approach caravan"),
        ("jawa_trader", "jawa", (-34588.8, jp_y, -51491.5), -120.0, None, "trading at gate"),
        ("ronto_pack", "ronto", (-34572.0, jp_y, -51486.0), -135.0, None, "towering Ronto silhouette"),
    ]:
        place_actor(jp, *m)

    # Lars Homestead (-17341.6, 123.45346, 47334.1; dome ~ -22.65, +3.99; court ~ -38.41, +6.77)
    lp = "/World/AAADistrictCast/LarsHomestead"
    stage.DefinePrim(lp, "Scope")
    lr_y = 123.4535
    for m in [
        ("obiwan_rim", "obiwan", (-17368.0, lr_y, 47348.5), 140.0, None, "near dome rim"),
        ("lars_farmer", "person_farmer", (-17369.5, lr_y, 47349.8), -40.0, None, "Owen stand-in"),
        ("jawa_sale_01", "jawa", (-17362.5, lr_y, 47353.0), -100.0, None, "droid sale line"),
        ("jawa_sale_02", "jawa", (-17361.4, lr_y, 47353.9), -120.0, None, "droid sale line"),
        ("r2d2_lineup", "r2d2", (-17364.0, lr_y, 47354.5), 35.0, None, "for sale beside vaporator"),
        ("r5d4_lineup", "r5d4", (-17363.2, lr_y, 47354.8), 28.0, None, "BF2017 R5-D4 bad motivator lineup"),
        ("gonk_lineup", "gonk_bf2017", (-17360.4, lr_y, 47353.3), -65.0, None, "BF2017 Gonk droid"),
        ("c3po_lineup", "c3po", (-17365.4, lr_y, 47354.2), 25.0, 1.75, "C-3PO"),
        ("eopie_yard", "eopie", (-17356.0, lr_y, 47345.0), -80.0, None, "homestead yard"),
    ]:
        place_actor(lp, *m)

    # Kenobi Hermitage (100% rock bench 33.9239N, 6.4771E -> USD (-115398.3, 65.92, -30431.1))
    kp = "/World/AAADistrictCast/KenobiHermitage"
    stage.DefinePrim(kp, "Scope")
    kn_y = 65.92
    for m in [
        ("obiwan_bench", "obiwan", (-115396.5, kn_y, -30429.0), 125.0, None, "overlooking canyon/sand"),
        ("eopie_tether", "eopie", (-115401.2, kn_y, -30432.5), 95.0, None, "beside hermitage"),
        ("r2d2_visitor", "r2d2", (-115395.2, kn_y, -30428.1), -55.0, None, "visiting Ben"),
    ]:
        place_actor(kp, *m)

    stage.GetRootLayer().Save()
    return out_path, cast_count


def add_beauty_cameras(stage: Usd.Stage) -> dict[str, dict]:
    """Define all 5 1280x720 AAA beauty cameras under /World/AAABeautyCameras."""
    cams = {
        "f481_mos_eisley_street_aaa": {
            "eye": (-1250.015, 62.328, -2250.027),
            "aim": (-1224.0, 62.60, -2247.0),
            "fl_mm": 32.0,
            "note": "Exact F481 framing (-1250.015, 62.328, -2250.027) with +165 deg blue sky, dressing & rigged clusters.",
        },
        "terrain_10km_pbr_ne_aaa": {
            "eye": (3000.0, 10000.0, -34000.0),
            "aim": (6000.0, 440.0, -49000.0),
            "fl_mm": 28.0,
            "note": "10 km oblique over repaired C1 NE cap t_5/6_8/9 (404.750 m bypass) + surfaces_pbr_v003.usda.",
        },
        "mos_espa_anakin_watto_aaa": {
            "eye": (-107524.5, -94.2, -75838.5),
            "aim": (-107539.5, -96.0, -75858.0),
            "fl_mm": 28.0,
            "note": "Anakin & Shmi quarters courtyard, rigged Anakin/C-3PO/R2-D2/Eopie & tarp awnings (flat chart Y=-97.66).",
        },
        "jabba_palace_bastion_aaa": {
            "eye": (-34618.0, 88.5, -51442.0),
            "aim": (-34580.0, 84.0, -51508.0),
            "fl_mm": 32.0,
            "note": "Jabba's Palace exterior + bastion rock plinth + +4.556 m tower lift + Gamorrean gate guards & Ronto.",
        },
        "lars_homestead_aaa": {
            "eye": (-17392.0, 127.8, 47378.0),
            "aim": (-17364.0, 124.2, 47342.0),
            "fl_mm": 28.0,
            "note": "Above-ground Lars dome/courtyard rim (+4.35 m eye) + vaporator array, Obi-Wan, Jawas, R2-D2, C-3PO.",
        },
    }
    stage.DefinePrim("/World/AAABeautyCameras", "Scope")
    for nm, cfg in cams.items():
        p = stage.DefinePrim(f"/World/AAABeautyCameras/{nm}", "Camera")
        cam = UsdGeom.Camera(p)
        cam.CreateFocalLengthAttr(cfg["fl_mm"])
        cam.CreateHorizontalApertureAttr(36.0)
        cam.CreateVerticalApertureAttr(20.25)
        cam.CreateClippingRangeAttr(Gf.Vec2f(0.1, 400000.0))
        cam.AddTransformOp().Set(look_at_matrix(cfg["eye"], cfg["aim"]))
        p.SetMetadata("comment", cfg["note"])
    return cams


def build_composed_stages() -> tuple[Path, Path, dict[str, dict]]:
    # 1. Full Queue #3 W001 composed beauty stage (strongest -> weakest)
    full_path = OUT / "w001_aaa_beauty_v001.usda"
    if full_path.exists():
        full_path.unlink()
    full_stage = Usd.Stage.CreateNew(str(full_path))
    UsdGeom.SetStageUpAxis(full_stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(full_stage, 1.0)
    full_stage.SetStartTimeCode(1)
    full_stage.SetEndTimeCode(481)
    full_stage.SetFramesPerSecond(24)
    full_stage.SetTimeCodesPerSecond(24)
    full_stage.SetDefaultPrim(full_stage.OverridePrim("/World"))
    full_stage.GetRootLayer().subLayerPaths = [
        (LM_FIX_DIR / "grounding_overrides.usda").as_posix(),
        (OUT / "rigged_cast_overrides.usda").as_posix(),
        (OUT / "mos_eisley_dressing_instances.usda").as_posix(),
        (TOWN_PKG / "mos_eisley_weathering_detail.usda").as_posix(),
        (DIST_DIR / "mos_espa_district.usda").as_posix(),
        (DIST_DIR / "jabba_carkoon_district.usda").as_posix(),
        (DIST_DIR / "homestead_anchorhead_tosche.usda").as_posix(),
        (DIST_DIR / "outlands_camps.usda").as_posix(),
        (DIST_DIR / "regional_roads_and_tracks.usda").as_posix(),
        (BIOME_DIR / "biome_scatter_rules.usda").as_posix(),
        (LAND_FIX_DIR / "t35-east-land-f481.usdc").as_posix(),
        (ACCEL_DIR / "surfaces_pbr_v003.usda").as_posix(),
        (MASTER / "renders/2026-12-18-world-W001/diagnostic-terrain-v002/f481.usda").as_posix(),
    ]
    cams = add_beauty_cameras(full_stage)
    full_stage.GetRootLayer().documentation = (
        "Unified Queue #3 AAA Tatooine Beauty Stage (W001 + all agy-* upgrades). "
        "Note: district layers + grounding_overrides use unbent chart metres; render Shots 3-5 via "
        "w001_aaa_beauty_districts_flat_v001.usda to avoid spherical sagitta mismatch against stitch-v003.usdc."
    )
    full_stage.GetRootLayer().Save()

    # 2. Unbent flat-chart beauty stage for Shots 3-5 (Mos Espa, Jabba Palace, Lars Homestead)
    flat_path = OUT / "w001_aaa_beauty_districts_flat_v001.usda"
    if flat_path.exists():
        flat_path.unlink()
    flat_stage = Usd.Stage.CreateNew(str(flat_path))
    UsdGeom.SetStageUpAxis(flat_stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(flat_stage, 1.0)
    flat_stage.SetFramesPerSecond(24)
    flat_stage.SetTimeCodesPerSecond(24)
    flat_stage.SetDefaultPrim(flat_stage.OverridePrim("/World"))
    flat_stage.GetRootLayer().subLayerPaths = [
        (LM_FIX_DIR / "grounding_overrides.usda").as_posix(),
        (OUT / "rigged_cast_overrides.usda").as_posix(),
        (TOWN_PKG / "mos_eisley_weathering_detail.usda").as_posix(),
        (DIST_DIR / "mos_espa_district.usda").as_posix(),
        (DIST_DIR / "jabba_carkoon_district.usda").as_posix(),
        (DIST_DIR / "homestead_anchorhead_tosche.usda").as_posix(),
        (DIST_DIR / "outlands_camps.usda").as_posix(),
        (DIST_DIR / "regional_roads_and_tracks.usda").as_posix(),
        (ACCEL_DIR / "surfaces_pbr_v003.usda").as_posix(),
        (MASTER / "land/work/mgr-land-lars/v002/seat.usda").as_posix(),
        (MASTER / "placement/work/mgr-land-palace/v001/placement.usda").as_posix(),
        (MASTER / "renders/2026-12-18-scene-W001/lights/morning-float.usda").as_posix(),
    ]
    add_beauty_cameras(flat_stage)
    flat_stage.GetRootLayer().Save()
    return full_path, flat_path, cams


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    dr_path, uniq_dr, inst_dr = build_dressing_layer()
    cast_path, n_cast = build_rigged_cast_layer()
    full_path, flat_path, cams = build_composed_stages()

    # Open & verify all 4 authored stages (LoadNone for fast low-RAM check)
    stats = {}
    for p in (dr_path, cast_path, full_path, flat_path):
        st = Usd.Stage.Open(str(p), load=Usd.Stage.LoadNone)
        assert st is not None, f"Failed to open {p}"
        n_prims = sum(1 for _ in st.Traverse())
        n_layers = len(st.GetUsedLayers())
        stats[p.name] = {
            "bytes": p.stat().st_size,
            "sha256": sha256(p),
            "prim_count_load_none": n_prims,
            "used_layer_count": n_layers,
        }

    manifest = {
        "schema": "tatooine.aaa-beauty-stage.v1",
        "dressing_unique_assets": uniq_dr,
        "dressing_total_instances": inst_dr,
        "rigged_cast_instances": n_cast,
        "cameras": {k: {"eye": list(v["eye"]), "aim": list(v["aim"]), "fl_mm": v["fl_mm"]} for k, v in cams.items()},
        "stages": stats,
    }
    mp = OUT / "stage_manifest.json"
    mp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
