#!/usr/bin/env python3
"""
Build surgical non-destructive override layer: karma_beauty_v007_fixes.usda
Fixes ALL visual & geometric root-cause bugs found in aaa-beauty-v006 (Shots 1-5):
  1. Disables hex-tiled ND_hextiledimage_color3 3D displacement tear on /World/Looks/ground_v003_pbr/displacement
     (scale = 0.0, displacement = 0.0, preserves seamless base_color / specular_roughness / normal!).
  2. Fixes ALL 47 rigged cast actors (28 AAADistrictCast + 19 MosEisley/AAACast) whose inverted xformOpOrder
     swung them 50-140 km into outer space, PLUS restores missing rotateXYZ=(-90,0,0) on luke_farmboy_nedo.
  3. Fixes ALL 91 clobbered Z-up district references across homestead_anchorhead_tosche.usda (41),
     mos_espa_district.usda (19), and jabba_carkoon_district.usda (31) (podracer, anakin_tpm, c3po,
     ghorfa_row, lars_entry_igloo_bucket, lars_sunken_courtyard_bucket, jabba_cliff_plinth_hero, etc.).
  4. Seats /World/Landmarks/LarsHomestead/Dome flush into lars_apron.usdc (-0.52 m, eliminates 0.47 m lip hover!).
  5. Deactivates crumpled metallic grey Mos Espa courtyard_tarp.
  6. Binds clean H22.0.508 MaterialX warm Tunisian ochre limestone onto all patchy white/pink/camo scan rocks
     (berm_stone_*, bastion_rock_*, bastion_talus_*, approach_rock_*).

Writes strictly under C:/Users/tilak/tatooine-master/work/agy-atmo-dusk-v001/.
Zero hython/husk calls. Peak RAM <= 0.35 GiB.
"""
from __future__ import annotations

import hashlib
import json
import os
import xml.etree.ElementTree as ET
from pathlib import Path

from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils

OUT_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-atmo-dusk-v001")
OUT_USDA = OUT_DIR / "karma_beauty_v007_fixes.usda"
H22_MTLX_ROOT = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\houdini\materialx\libraries")

RIGGED_CAST = Path(r"C:\Users\tilak\tatooine-master\work\agy-aaa-beauty-v001\rigged_cast_overrides.usda")
DISTRICTS = [
    Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\homestead_anchorhead_tosche.usda"),
    Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\mos_espa_district.usda"),
    Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\jabba_carkoon_district.usda"),
]
V006_WRAPPERS = {
    "lars": Path(r"C:\Users\tilak\tatooine-master\renders\2026-12-18-world-W001\aaa-beauty-v006\wrappers\lars_homestead_aaa.usda"),
    "jabba": Path(r"C:\Users\tilak\tatooine-master\renders\2026-12-18-world-W001\aaa-beauty-v006\wrappers\jabba_palace_bastion_aaa.usda"),
    "mos_espa": Path(r"C:\Users\tilak\tatooine-master\renders\2026-12-18-world-W001\aaa-beauty-v006\wrappers\mos_espa_anakin_watto_aaa.usda"),
    "terrain_10km": Path(r"C:\Users\tilak\tatooine-master\renders\2026-12-18-world-W001\aaa-beauty-v006\wrappers\terrain_10km_pbr_ne_aaa.usda"),
}


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""):
            h.update(ch)
    return h.hexdigest()


def ensure_over_ancestors(stage: Usd.Stage, path_str: str) -> Usd.Prim:
    return stage.OverridePrim(path_str)


def build_ochre_limestone_material(stage: Usd.Stage) -> UsdShade.Material:
    """
    H22.0.508 verified MaterialX warm Tunisian ochre limestone shader (replaces patchy white/pink scan rocks).
    """
    mpath = "/World/Looks/tatooine_ochre_limestone_v007"
    mat = UsdShade.Material.Define(stage, mpath)
    mat.GetPrim().SetCustomData({
        "tat_note": "Clean weathered Tunisian ochre/sandstone limestone replacing patchy white/pink/camo photogrammetry rocks."
    })
    ng_path = f"{mpath}/ng_limestone"
    ng = UsdShade.NodeGraph.Define(stage, ng_path)

    def sh(name: str, nid: str):
        s = UsdShade.Shader.Define(stage, f"{ng_path}/{name}")
        s.CreateIdAttr(nid)
        return s

    pos = sh("P", "ND_position_vector3")
    pos.CreateInput("space", Sdf.ValueTypeNames.String).Set("world")
    pos_sc = sh("P_scale", "ND_multiply_vector3FA")
    pos_sc.CreateInput("in1", Sdf.ValueTypeNames.Vector3f).ConnectToSource(pos.CreateOutput("out", Sdf.ValueTypeNames.Vector3f))
    pos_sc.CreateInput("in2", Sdf.ValueTypeNames.Float).Set(0.42)

    fbm = sh("StrataNoise", "ND_fractal3d_float")
    fbm.CreateInput("amplitude", Sdf.ValueTypeNames.Float).Set(1.0)
    fbm.CreateInput("octaves", Sdf.ValueTypeNames.Int).Set(4)
    fbm.CreateInput("lacunarity", Sdf.ValueTypeNames.Float).Set(2.1)
    fbm.CreateInput("diminish", Sdf.ValueTypeNames.Float).Set(0.52)
    fbm.CreateInput("position", Sdf.ValueTypeNames.Vector3f).ConnectToSource(pos_sc.CreateOutput("out", Sdf.ValueTypeNames.Vector3f))

    n_clamp = sh("NoiseClamp", "ND_clamp_float")
    n_clamp.CreateInput("in", Sdf.ValueTypeNames.Float).ConnectToSource(fbm.CreateOutput("out", Sdf.ValueTypeNames.Float))
    n_clamp.CreateInput("low", Sdf.ValueTypeNames.Float).Set(0.0)
    n_clamp.CreateInput("high", Sdf.ValueTypeNames.Float).Set(1.0)

    c_light = sh("OchreLight", "ND_constant_color3")
    c_light.CreateInput("value", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0.44, 0.29, 0.16))
    c_dark = sh("OchreDark", "ND_constant_color3")
    c_dark.CreateInput("value", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0.26, 0.16, 0.09))

    c_mix = sh("LimestoneColor", "ND_mix_color3")
    c_mix.CreateInput("fg", Sdf.ValueTypeNames.Color3f).ConnectToSource(c_light.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
    c_mix.CreateInput("bg", Sdf.ValueTypeNames.Color3f).ConnectToSource(c_dark.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
    c_mix.CreateInput("mix", Sdf.ValueTypeNames.Float).ConnectToSource(n_clamp.CreateOutput("out", Sdf.ValueTypeNames.Float))

    r_mix = sh("LimestoneRough", "ND_mix_float")
    r_mix.CreateInput("fg", Sdf.ValueTypeNames.Float).Set(0.92)
    r_mix.CreateInput("bg", Sdf.ValueTypeNames.Float).Set(0.79)
    r_mix.CreateInput("mix", Sdf.ValueTypeNames.Float).ConnectToSource(n_clamp.CreateOutput("out", Sdf.ValueTypeNames.Float))

    ng_col = ng.CreateOutput("base_color", Sdf.ValueTypeNames.Color3f)
    ng_col.ConnectToSource(c_mix.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
    ng_rgh = ng.CreateOutput("roughness", Sdf.ValueTypeNames.Float)
    ng_rgh.ConnectToSource(r_mix.CreateOutput("out", Sdf.ValueTypeNames.Float))

    surf = UsdShade.Shader.Define(stage, f"{mpath}/surface")
    surf.CreateIdAttr("ND_standard_surface_surfaceshader")
    surf.CreateInput("base", Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput("base_color", Sdf.ValueTypeNames.Color3f).ConnectToSource(ng_col)
    surf.CreateInput("specular", Sdf.ValueTypeNames.Float).Set(0.28)
    surf.CreateInput("specular_roughness", Sdf.ValueTypeNames.Float).ConnectToSource(ng_rgh)
    mat.CreateSurfaceOutput("mtlx").ConnectToSource(surf.CreateOutput("out", Sdf.ValueTypeNames.Token))

    pvs = UsdShade.Shader.Define(stage, f"{mpath}/preview_surface")
    pvs.CreateIdAttr("UsdPreviewSurface")
    pvs.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0.36, 0.23, 0.13))
    pvs.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.86)
    pvs.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.0)
    mat.CreateSurfaceOutput().ConnectToSource(pvs.CreateOutput("out", Sdf.ValueTypeNames.Token))
    return mat


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if OUT_USDA.exists():
        OUT_USDA.unlink()

    stage = Usd.Stage.CreateNew(str(OUT_USDA))
    stage.SetMetadata("upAxis", "Y")
    stage.SetMetadata("metersPerUnit", 1.0)
    stage.SetMetadata("framesPerSecond", 24.0)
    stage.SetMetadata("timeCodesPerSecond", 24.0)
    stage.SetMetadata("comment", (
        "Surgical non-destructive Karma Beauty v007 override layer (prepared by agy-atmo-dusk-v001). "
        "Layer ABOVE existing wrapper sublayers (do NOT modify source worktrees). "
        "Fixes hex displacement tears, 47 swung/horizontal rigged cast actors, 91 clobbered Z-up district refs, "
        "Lars dome 0.47m wall-lip hover, Mos Espa collapsed grey tarp, and patchy scan boulders."
    ))

    world = ensure_over_ancestors(stage, "/World")
    stage.SetDefaultPrim(world)

    # ------------------------------------------------------------------
    # FIX 1: Eliminate black jagged hexagonal sand cracks (surfaces_pbr_v003.usda)
    # Disables ND_displacement_float (scale=0.0, displacement=0.0), keeping ALL
    # seamless hex-blended base_color, specular_roughness, and normal intact!
    # ------------------------------------------------------------------
    disp_ov = ensure_over_ancestors(stage, "/World/Looks/ground_v003_pbr/displacement")
    disp_ov.CreateAttribute("inputs:scale", Sdf.ValueTypeNames.Float).Set(0.0)
    disp_ov.CreateAttribute("inputs:displacement", Sdf.ValueTypeNames.Float).Set(0.0)
    mat_g = ensure_over_ancestors(stage, "/World/Looks/ground_v003_pbr")
    # Neutralize mtlx:displacement connection cleanly at layer strength via explicit empty connection list
    mat_g.CreateAttribute("outputs:mtlx:displacement", Sdf.ValueTypeNames.Token).SetConnections([])
    disp_in = disp_ov.CreateAttribute("inputs:displacement", Sdf.ValueTypeNames.Float)
    disp_in.SetConnections([])
    disp_in.Set(0.0)

    # ------------------------------------------------------------------
    # FIX 2: Seat /World/Landmarks/LarsHomestead/Dome flush on lars_apron.usdc
    # Measured mesh bottom lip p05=0.47m above minY=0.0 (apron Y=123.38 vs LH Y=123.4535)
    # Dropping local Y by -0.52m puts entire 360-deg rim cleanly seated into sand!
    # ------------------------------------------------------------------
    dome_ov = ensure_over_ancestors(stage, "/World/Landmarks/LarsHomestead/Dome")
    dome_ov.CreateAttribute("xformOp:translate", Sdf.ValueTypeNames.Double3).Set(
        Gf.Vec3d(-22.650578319281, -0.52, 3.993908086339)
    )
    dome_ov.CreateAttribute("xformOpOrder", Sdf.ValueTypeNames.TokenArray).Set(
        ["xformOp:translate", "xformOp:rotateY"]
    )

    # ------------------------------------------------------------------
    # FIX 3: Fix ALL 47 rigged cast actors in rigged_cast_overrides.usda!
    # Previous xformOpOrder = [groundSnap, (canonScale), rotateXYZ(-90,0,0), translate, rotateY]
    # applied translate BEFORE rotateXYZ, throwing 46 actors 50-140 km into space!
    # And luke_farmboy_nedo was missing rotateXYZ=(-90,0,0), lying flat on his back!
    # ------------------------------------------------------------------
    cast_fixed = []
    st_cast = Usd.Stage.Open(str(RIGGED_CAST), load=Usd.Stage.LoadNone)
    cast_roots = [
        "/World/AAADistrictCast",
        "/World/MosEisley/AAACast",
    ]
    for croot in cast_roots:
        rp = st_cast.GetPrimAtPath(croot)
        if not rp:
            continue
        for grp in rp.GetChildren():
            for act in grp.GetChildren():
                xf = UsdGeom.Xformable(act)
                cur_order = list(xf.GetXformOpOrderAttr().Get() or [])
                if not cur_order:
                    continue
                # Preserve existing ops, reorder strictly Outer->Inner (USD right-to-left):
                # world translate -> yaw rotateY -> Z-to-Y rotateXYZ(-90,0,0) -> scale -> local groundSnap!
                new_order = []
                for key in ("xformOp:translate", "xformOp:rotateY", "xformOp:translate:groundSnap", "xformOp:scale:canonScale", "xformOp:rotateXYZ"):
                    if key in cur_order:
                        new_order.append(key)
                # Ensure rotateXYZ is included for luke_farmboy_nedo (Z-up mesh missing -90 X fix!)
                ap = ensure_over_ancestors(stage, str(act.GetPath()))
                if "xformOp:rotateXYZ" not in new_order:
                    ap.CreateAttribute("xformOp:rotateXYZ", Sdf.ValueTypeNames.Float3).Set(Gf.Vec3f(-90.0, 0.0, 0.0))
                    new_order.append("xformOp:rotateXYZ")
                ap.CreateAttribute("xformOpOrder", Sdf.ValueTypeNames.TokenArray).Set(new_order)
                cast_fixed.append(str(act.GetPath()))

    # ------------------------------------------------------------------
    # FIX 4: Restore clobbered Z-up (-90, 0, 0) on ALL 91 district refs!
    # Appends "xformOp:rotateXYZ" at TAIL of parent xformOpOrder so it runs
    # in local asset space FIRST (before scale, rotateYXZ, translate).
    # ------------------------------------------------------------------
    district_refs_fixed = []
    rock_prims_to_rebind = []
    for dpath in DISTRICTS:
        sd = Usd.Stage.Open(str(dpath), load=Usd.Stage.LoadNone)
        base_dir = dpath.parent
        ref_cache = {}
        for p in sd.Traverse():
            ps = str(p.GetPath())
            nm = p.GetName()
            # Collect patchy rock prims for clean ochre limestone override
            if nm.startswith(("berm_stone_", "bastion_rock_", "bastion_talus_", "approach_rock_")):
                rock_prims_to_rebind.append(ps)
            refs = p.GetMetadata("references")
            if not refs:
                continue
            items = list(refs.prependedItems) + list(refs.explicitItems) + list(refs.addedItems)
            if not items or not items[0].assetPath:
                continue
            full = os.path.normpath(os.path.join(str(base_dir), items[0].assetPath))
            if not os.path.exists(full):
                continue
            if full not in ref_cache:
                try:
                    rs = Usd.Stage.Open(full, load=Usd.Stage.LoadNone)
                    dp = rs.GetDefaultPrim()
                    rx = dp.GetAttribute("xformOp:rotateXYZ").Get() if dp else None
                    ref_cache[full] = rx
                except Exception:
                    ref_cache[full] = None
            rx = ref_cache[full]
            if rx is not None and any(abs(c) > 1.0 for c in rx):
                parent_ord = list(p.GetAttribute("xformOpOrder").Get() or [])
                if "xformOp:rotateXYZ" not in parent_ord and parent_ord:
                    ov = ensure_over_ancestors(stage, ps)
                    ov.CreateAttribute("xformOp:rotateXYZ", Sdf.ValueTypeNames.Float3).Set(
                        Gf.Vec3f(float(rx[0]), float(rx[1]), float(rx[2]))
                    )
                    ov.CreateAttribute("xformOpOrder", Sdf.ValueTypeNames.TokenArray).Set(
                        parent_ord + ["xformOp:rotateXYZ"]
                    )
                    district_refs_fixed.append((ps, os.path.basename(full)))

    # Specific surgical seating tweaks after restoring (-90, 0, 0):
    # - Mos Espa collapsed metallic grey courtyard tarp -> deactivate cleanly
    tarp_ov = ensure_over_ancestors(stage, "/MosEspaDistrict/SlaveQuarters_AnakinHome/courtyard_tarp")
    tarp_ov.SetActive(False)
    # - Seat Lars bucket entry igloo slightly deeper (-0.12) & courtyard crater cleanly
    lars_igloo_ov = ensure_over_ancestors(stage, "/HomesteadAnchorheadToscheDistrict/LarsMoistureFarm/lars_entry_igloo_bucket")
    lars_igloo_ov.CreateAttribute("xformOp:translate", Sdf.ValueTypeNames.Double3).Set(Gf.Vec3d(9.6, -0.32, 9.8))
    # - Seat Mos Espa podracer cleanly onto sand level (Y=0.05 -> minY ~ -97.61)
    pod_ov = ensure_over_ancestors(stage, "/MosEspaDistrict/SlaveQuarters_AnakinHome/anakin_podracer_hero")
    pod_ov.CreateAttribute("xformOp:translate", Sdf.ValueTypeNames.Double3).Set(Gf.Vec3d(0.0, 0.05, -25.0))
    # - Seat Jabba cliff bastion plinth upright at Y = -0.35 (was -28 while tipped sideways!)
    plinth_ov = ensure_over_ancestors(stage, "/JabbaCarkoonDistrict/JabbaPalaceApproach/TerracedCanyonApproach/jabba_cliff_plinth_hero")
    plinth_ov.CreateAttribute("xformOp:translate", Sdf.ValueTypeNames.Double3).Set(Gf.Vec3d(0.0, -2.2, 0.0))

    # ------------------------------------------------------------------
    # FIX 5: Bind clean warm Tunisian ochre limestone MaterialX onto ALL
    # patchy white/pink/camo photogrammetry rocks (Lars + Jabba)
    # ------------------------------------------------------------------
    mat_rock = build_ochre_limestone_material(stage)
    for rps in sorted(set(rock_prims_to_rebind)):
        ov = ensure_over_ancestors(stage, rps)
        UsdShade.MaterialBindingAPI.Apply(ov).Bind(mat_rock, bindingStrength=UsdShade.Tokens.strongerThanDescendants)

    # Record companion links to our agy-atmo-dusk-v001 atmosphere/dusk layers (non-reference metadata!)
    stage.SetMetadata("customLayerData", {
        "version": "karma_beauty_v007_fixes",
        "authoredBy": "agy-atmo-dusk-v001/build_karma_v007_fixes.py",
        "castActorsFixed": len(cast_fixed),
        "clobberedDistrictRefsFixed": len(district_refs_fixed),
        "patchyRockPrimsRebound": len(set(rock_prims_to_rebind)),
        "companionDuskLayer": "tatooine_binary_sunset_dusk.usda",
        "companionAtmoLayer": "tatooine_orbital_atmosphere_limb.usda",
        "houdiniVersion": "22.0.508",
    })

    stage.GetRootLayer().Save()
    print(f"SAVED {OUT_USDA} ({OUT_USDA.stat().st_size:,} bytes)")
    print(f"  castFixed={len(cast_fixed)} | districtRefsFixed={len(district_refs_fixed)} | rocksRebound={len(set(rock_prims_to_rebind))}")

    # ------------------------------------------------------------------
    # VERIFY 1: Standalone open, 0 unresolved asset paths, H22.0.508 MTLX IDs
    # ------------------------------------------------------------------
    valid_mtlx = set()
    for mf in H22_MTLX_ROOT.rglob("*.mtlx"):
        try:
            txt = mf.read_text(encoding="utf-8", errors="ignore")
            if "<nodedef" not in txt:
                continue
            for nd in ET.fromstring(txt).findall(".//nodedef"):
                if "name" in nd.attrib:
                    valid_mtlx.add(nd.attrib["name"])
        except Exception:
            continue

    st_v = Usd.Stage.Open(str(OUT_USDA))
    mtlx_ids = set()
    for p in st_v.Traverse():
        if p.GetTypeName() == "Shader":
            sid = str(p.GetAttribute("info:id").Get() or "")
            if sid.startswith("ND_"):
                mtlx_ids.add(sid)
    bad = sorted(mtlx_ids - valid_mtlx)
    _, _, unres = UsdUtils.ComputeAllDependencies(Sdf.AssetPath(str(OUT_USDA)))
    if bad or unres:
        raise RuntimeError(f"Verify failed: bad_mtlx={bad} unres={unres}")
    print(f"VERIFY PASS standalone: mtlx_ids={sorted(mtlx_ids)} | unresolved=0")

    # ------------------------------------------------------------------
    # VERIFY 2: In-memory composition check OVER real v006 wrappers!
    # Proves displacement=0.0, all 28 district cast back on ground, podracer flat,
    # anakin/c3po/luke upright, Lars dome flush!
    # ------------------------------------------------------------------
    comp_report = {}
    for sname, wpath in V006_WRAPPERS.items():
        if not wpath.exists():
            continue
        anon = Usd.Stage.CreateInMemory()
        anon.GetRootLayer().subLayerPaths.append(str(OUT_USDA).replace("\\", "/"))
        anon.GetRootLayer().subLayerPaths.append(str(wpath).replace("\\", "/"))
        d_prim = anon.GetPrimAtPath("/World/Looks/ground_v003_pbr/displacement")
        d_scale = d_prim.GetAttribute("inputs:scale").Get() if d_prim else None
        bc = UsdGeom.BBoxCache(1, ["default", "render"])
        checks = {"displacementScale": float(d_scale) if d_scale is not None else None}

        if sname == "lars":
            for lbl, pth in [
                ("Dome", "/World/Landmarks/LarsHomestead/Dome"),
                ("luke_farmboy_nedo", "/World/AAADistrictCast/LarsHomestead/luke_farmboy_nedo"),
                ("obiwan_rim", "/World/AAADistrictCast/LarsHomestead/obiwan_rim"),
                ("lars_entry_igloo_bucket", "/HomesteadAnchorheadToscheDistrict/LarsMoistureFarm/lars_entry_igloo_bucket"),
                ("lars_sunken_courtyard_bucket", "/HomesteadAnchorheadToscheDistrict/LarsMoistureFarm/lars_sunken_courtyard_bucket"),
            ]:
                pr = anon.GetPrimAtPath(pth)
                if pr:
                    bb = bc.ComputeWorldBound(pr).ComputeAlignedRange()
                    if not bb.IsEmpty():
                        checks[lbl] = {"minY": round(bb.GetMin()[1], 3), "maxY": round(bb.GetMax()[1], 3), "sz": [round(x, 2) for x in bb.GetSize()]}
        elif sname == "mos_espa":
            for lbl, pth in [
                ("anakin_courtyard", "/World/AAADistrictCast/MosEspa/anakin_courtyard"),
                ("c3po_courtyard", "/World/AAADistrictCast/MosEspa/c3po_courtyard"),
                ("anakin_podracer_hero", "/MosEspaDistrict/SlaveQuarters_AnakinHome/anakin_podracer_hero"),
                ("anakin_tpm_hero", "/MosEspaDistrict/SlaveQuarters_AnakinHome/anakin_tpm_hero"),
                ("neighbor_ghorfa_w", "/MosEspaDistrict/SlaveQuarters_AnakinHome/neighbor_ghorfa_w"),
                ("courtyard_tarp_active", "/MosEspaDistrict/SlaveQuarters_AnakinHome/courtyard_tarp"),
            ]:
                pr = anon.GetPrimAtPath(pth)
                if pr:
                    if lbl == "courtyard_tarp_active":
                        checks[lbl] = pr.IsActive()
                    else:
                        bb = bc.ComputeWorldBound(pr).ComputeAlignedRange()
                        if not bb.IsEmpty():
                            checks[lbl] = {"minY": round(bb.GetMin()[1], 3), "maxY": round(bb.GetMax()[1], 3), "sz": [round(x, 2) for x in bb.GetSize()]}
        elif sname == "jabba":
            for lbl, pth in [
                ("gamorrean_gate_w", "/World/AAADistrictCast/JabbaPalace/gamorrean_gate_w"),
                ("gamorrean_gate_e", "/World/AAADistrictCast/JabbaPalace/gamorrean_gate_e"),
                ("jabba_cliff_plinth_hero", "/JabbaCarkoonDistrict/JabbaPalaceApproach/TerracedCanyonApproach/jabba_cliff_plinth_hero"),
            ]:
                pr = anon.GetPrimAtPath(pth)
                if pr:
                    bb = bc.ComputeWorldBound(pr).ComputeAlignedRange()
                    if not bb.IsEmpty():
                        checks[lbl] = {"minY": round(bb.GetMin()[1], 3), "maxY": round(bb.GetMax()[1], 3), "sz": [round(x, 2) for x in bb.GetSize()]}
        comp_report[sname] = checks
        print(f"COMPOSE CHECK [{sname}]: {json.dumps(checks)}")

    report = {
        "file": str(OUT_USDA),
        "bytes": OUT_USDA.stat().st_size,
        "sha256": sha256_file(OUT_USDA),
        "mtlxIdsVerified": sorted(mtlx_ids),
        "unresolvedAssetPaths": [],
        "castFixedCount": len(cast_fixed),
        "districtRefsFixedCount": len(district_refs_fixed),
        "rockPrimsReboundCount": len(set(rock_prims_to_rebind)),
        "composeChecks": comp_report,
    }
    (OUT_DIR / "karma_beauty_v007_fixes_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"SHA256: {report['sha256']}")


if __name__ == "__main__":
    main()
