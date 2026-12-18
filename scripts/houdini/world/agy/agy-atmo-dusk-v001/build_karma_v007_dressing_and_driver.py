#!/usr/bin/env python3
"""
Build karma_beauty_v007_scene_dressing.usda strictly under agy-atmo-dusk-v001.
Adds:
  - Shot 1 (Lars): undulating 360-deg ochre Chott/dune horizon ridge ring (kills razor-flat horizon!).
  - Shot 2 (Jabba): wide cinematic ROTJ establishing camera (/World/Cameras/jabba_palace_v7_wide),
    tiered Jundland ochre canyon cliff/mesa ring, jabba_palace_gate_tt8l.usd, sailbarge.usd,
    skiff.usd, and Y-up bobafett / bossk / landoskiff grounded cleanly on apron Y=72.90 m!
  - Shot 3 (Mos Espa): restored 4K R2 bucket architecture (espahouse_scan, junkyardhouse_01,
    bazaar_dome_01, auctionhouse_01, 69.3m TPM limestone arena_banner_gantry), ochre mesa horizon
    ring, wide /World/Cameras/mos_espa_anakin_v7_wide, and exact Mos Espa c3po Y-snap fix!
  - Shot 4 (F481) & Shot 5 (10km): clean metadata config (motionblur=0 workaround for embree crash,
    aerial_10km warm Mie haze recipe).
Zero hython/husk calls. Zero writes outside agy-atmo-dusk-v001.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import xml.etree.ElementTree as ET
from pathlib import Path

from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils

OUT_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-atmo-dusk-v001")
OUT_USDA = OUT_DIR / "karma_beauty_v007_scene_dressing.usda"
FIXES_USDA = OUT_DIR / "karma_beauty_v007_fixes.usda"
H22_MTLX_ROOT = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\houdini\materialx\libraries")

# Verified disk assets
ASSET_ESPAHOUSE = r"C:/Users/tilak/tatooine-master/work/agy-bucket-restore-v001/restored_usds/espahouse_scan.usd"
ASSET_JUNKYARD = r"C:/Users/tilak/tatooine-master/work/agy-bucket-restore-v001/buildings_usds/junkyardhouse_01.usd"
ASSET_BAZAAR = r"C:/Users/tilak/tatooine-master/work/agy-bucket-restore-v001/buildings_usds/bazaar_dome_01.usd"
ASSET_AUCTION = r"C:/Users/tilak/tatooine-master/work/agy-bucket-restore-v001/buildings_usds/auctionhouse_01.usd"
ASSET_GANTRY = r"C:/Users/tilak/tatooine-master/work/agy-map-districts-v001/hero_models/arena_banner_gantry.usd"
ASSET_TT8L_GATE = r"C:/Users/tilak/tatooine-master/work/agy-bucket-restore-v001/buildings_usds/jabba_palace_gate_tt8l.usd"
ASSET_SAILBARGE = r"C:/Users/tilak/tatooine-master/work/agy-map-districts-v001/bucket_heroes/sailbarge.usd"
ASSET_SKIFF = r"C:/Users/tilak/tatooine-master/work/agy-map-districts-v001/bucket_heroes/skiff.usd"
ASSET_BOBA = r"C:/Users/tilak/tatooine-master/work/agy-character-pbr-aaa-v001/assets/bobafett_pbr_aaa.usda"
ASSET_BOSSK = r"C:/Users/tilak/tatooine-master/work/agy-character-pbr-aaa-v001/assets/bossk_pbr_aaa.usda"
ASSET_LANDO = r"C:/Users/tilak/tatooine-master/work/agy-character-pbr-aaa-v001/assets/landoskiff_pbr_aaa.usda"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""):
            h.update(ch)
    return h.hexdigest()


def make_lookat_matrix(eye: tuple[float, float, float], target: tuple[float, float, float]) -> Gf.Matrix4d:
    e = Gf.Vec3d(*eye)
    t = Gf.Vec3d(*target)
    fwd = (t - e).GetNormalized()
    rgt = Gf.Cross(fwd, Gf.Vec3d(0.0, 1.0, 0.0)).GetNormalized()
    up = Gf.Cross(rgt, fwd).GetNormalized()
    # USD camera looks down local -Z
    z_ax = -fwd
    return Gf.Matrix4d(
        rgt[0], rgt[1], rgt[2], 0.0,
        up[0], up[1], up[2], 0.0,
        z_ax[0], z_ax[1], z_ax[2], 0.0,
        e[0], e[1], e[2], 1.0,
    )


def make_sandstone_mat(stage: Usd.Stage, mpath: str, c_hi, c_lo, rough_hi: float = 0.92, rough_lo: float = 0.80, freq: float = 0.018):
    mat = UsdShade.Material.Define(stage, mpath)
    ng_p = f"{mpath}/ng_mesa"
    ng = UsdShade.NodeGraph.Define(stage, ng_p)

    def sh(nm: str, nid: str):
        s = UsdShade.Shader.Define(stage, f"{ng_p}/{nm}")
        s.CreateIdAttr(nid)
        return s

    pos = sh("P", "ND_position_vector3")
    pos.CreateInput("space", Sdf.ValueTypeNames.String).Set("world")
    ps = sh("Ps", "ND_multiply_vector3FA")
    ps.CreateInput("in1", Sdf.ValueTypeNames.Vector3f).ConnectToSource(pos.CreateOutput("out", Sdf.ValueTypeNames.Vector3f))
    ps.CreateInput("in2", Sdf.ValueTypeNames.Float).Set(float(freq))
    fbm = sh("Strata", "ND_fractal3d_float")
    fbm.CreateInput("amplitude", Sdf.ValueTypeNames.Float).Set(1.0)
    fbm.CreateInput("octaves", Sdf.ValueTypeNames.Int).Set(4)
    fbm.CreateInput("lacunarity", Sdf.ValueTypeNames.Float).Set(2.05)
    fbm.CreateInput("diminish", Sdf.ValueTypeNames.Float).Set(0.55)
    fbm.CreateInput("position", Sdf.ValueTypeNames.Vector3f).ConnectToSource(ps.CreateOutput("out", Sdf.ValueTypeNames.Vector3f))
    cl = sh("Clamp", "ND_clamp_float")
    cl.CreateInput("in", Sdf.ValueTypeNames.Float).ConnectToSource(fbm.CreateOutput("out", Sdf.ValueTypeNames.Float))
    cl.CreateInput("low", Sdf.ValueTypeNames.Float).Set(0.0)
    cl.CreateInput("high", Sdf.ValueTypeNames.Float).Set(1.0)
    ch = sh("Hi", "ND_constant_color3")
    ch.CreateInput("value", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*c_hi))
    clo = sh("Lo", "ND_constant_color3")
    clo.CreateInput("value", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*c_lo))
    cm = sh("Mix", "ND_mix_color3")
    cm.CreateInput("fg", Sdf.ValueTypeNames.Color3f).ConnectToSource(ch.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
    cm.CreateInput("bg", Sdf.ValueTypeNames.Color3f).ConnectToSource(clo.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
    cm.CreateInput("mix", Sdf.ValueTypeNames.Float).ConnectToSource(cl.CreateOutput("out", Sdf.ValueTypeNames.Float))
    rm = sh("Rough", "ND_mix_float")
    rm.CreateInput("fg", Sdf.ValueTypeNames.Float).Set(float(rough_hi))
    rm.CreateInput("bg", Sdf.ValueTypeNames.Float).Set(float(rough_lo))
    rm.CreateInput("mix", Sdf.ValueTypeNames.Float).ConnectToSource(cl.CreateOutput("out", Sdf.ValueTypeNames.Float))

    out_c = ng.CreateOutput("col", Sdf.ValueTypeNames.Color3f)
    out_c.ConnectToSource(cm.CreateOutput("out", Sdf.ValueTypeNames.Color3f))
    out_r = ng.CreateOutput("rgh", Sdf.ValueTypeNames.Float)
    out_r.ConnectToSource(rm.CreateOutput("out", Sdf.ValueTypeNames.Float))

    surf = UsdShade.Shader.Define(stage, f"{mpath}/surface")
    surf.CreateIdAttr("ND_standard_surface_surfaceshader")
    surf.CreateInput("base", Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput("base_color", Sdf.ValueTypeNames.Color3f).ConnectToSource(out_c)
    surf.CreateInput("specular", Sdf.ValueTypeNames.Float).Set(0.24)
    surf.CreateInput("specular_roughness", Sdf.ValueTypeNames.Float).ConnectToSource(out_r)
    mat.CreateSurfaceOutput("mtlx").ConnectToSource(surf.CreateOutput("out", Sdf.ValueTypeNames.Token))

    pvs = UsdShade.Shader.Define(stage, f"{mpath}/preview_surface")
    pvs.CreateIdAttr("UsdPreviewSurface")
    pvs.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(
        0.5 * (c_hi[0] + c_lo[0]), 0.5 * (c_hi[1] + c_lo[1]), 0.5 * (c_hi[2] + c_lo[2])
    ))
    pvs.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.86)
    pvs.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.0)
    mat.CreateSurfaceOutput().ConnectToSource(pvs.CreateOutput("out", Sdf.ValueTypeNames.Token))
    return mat


def make_mesa_horizon_ring(
    stage: Usd.Stage,
    prim_path: str,
    center: tuple[float, float, float],
    r_inner: float,
    r_outer: float,
    peak_h: float,
    mat: UsdShade.Material,
    segs: int = 128,
    rings: int = 7,
    seed: float = 0.0,
    back_bias_az_rad: float | None = None,
):
    """Lightweight procedural 360-deg Tunisian erg dune / stratified sandstone mesa ridge ring."""
    pts = []
    cx, cy, cz = center
    for ir in range(rings):
        t = ir / (rings - 1)
        r = r_inner + t * (r_outer - r_inner)
        # Profile: flat skirt at inner -> sweeping cliff/crest peak around t=0.58 -> gently falling outer skirt
        prof = math.sin(min(t / 0.85, 1.0) * math.pi) ** 1.15
        if 0.42 < t < 0.72:
            prof = min(prof * 1.18, 1.0)  # flat-topped mesa shelf silhouette
        for i in range(segs):
            th = (i / segs) * 2.0 * math.pi
            mod = (
                0.55
                + 0.25 * math.sin(th * 5.0 + seed)
                + 0.14 * math.sin(th * 11.0 + seed * 1.7 + 0.8)
                + 0.09 * math.cos(th * 19.0 - seed * 0.9)
            )
            if back_bias_az_rad is not None:
                mod *= 0.42 + 0.88 * (0.5 * (1.0 + math.cos(th - back_bias_az_rad))) ** 1.3
            h = -0.35 + peak_h * prof * mod
            pts.append((cx + math.cos(th) * r, cy + h, cz + math.sin(th) * r))
    cnts, idxs = [], []
    for ir in range(rings - 1):
        for i in range(segs):
            jn = (i + 1) % segs
            a = ir * segs + i
            b = ir * segs + jn
            c = (ir + 1) * segs + jn
            d = (ir + 1) * segs + i
            cnts.append(4)
            idxs.extend([a, d, c, b])
    mesh = UsdGeom.Mesh.Define(stage, prim_path)
    mesh.CreatePointsAttr(pts)
    mesh.CreateFaceVertexCountsAttr(cnts)
    mesh.CreateFaceVertexIndicesAttr(idxs)
    mesh.CreateSubdivisionSchemeAttr("none")
    mesh.CreateDoubleSidedAttr(True)
    UsdShade.MaterialBindingAPI(mesh.GetPrim()).Bind(mat)
    return mesh


def place_asset(stage: Usd.Stage, path: str, asset_file: str, pos, yaw_deg: float = 0.0, scale: float = 1.0, zup_rx: float | None = None):
    xf = UsdGeom.Xform.Define(stage, path)
    pr = xf.GetPrim()
    pr.GetReferences().AddReference(asset_file)
    ops = []
    pr.CreateAttribute("xformOp:translate", Sdf.ValueTypeNames.Double3).Set(Gf.Vec3d(*pos))
    ops.append("xformOp:translate")
    if abs(yaw_deg) > 1e-4:
        pr.CreateAttribute("xformOp:rotateY", Sdf.ValueTypeNames.Float).Set(float(yaw_deg))
        ops.append("xformOp:rotateY")
    if abs(scale - 1.0) > 1e-5:
        pr.CreateAttribute("xformOp:scale", Sdf.ValueTypeNames.Float3).Set(Gf.Vec3f(float(scale), float(scale), float(scale)))
        ops.append("xformOp:scale")
    if zup_rx is not None:
        pr.CreateAttribute("xformOp:rotateXYZ", Sdf.ValueTypeNames.Float3).Set(Gf.Vec3f(float(zup_rx), 0.0, 0.0))
        ops.append("xformOp:rotateXYZ")
    pr.CreateAttribute("xformOpOrder", Sdf.ValueTypeNames.TokenArray).Set(ops)
    return xf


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
        "Tatooine Karma Beauty v007 Scene Dressing & Wide Cinematic Cameras (agy-atmo-dusk-v001). "
        "Pairs cleanly with karma_beauty_v007_fixes.usda."
    ))
    world = stage.OverridePrim("/World")
    stage.SetDefaultPrim(world)

    looks = UsdGeom.Scope.Define(stage, "/World/V007Dressing/Looks")
    mat_dune = make_sandstone_mat(stage, "/World/V007Dressing/Looks/Mat_ChottDuneHorizon_Ochre", (0.50, 0.35, 0.21), (0.36, 0.24, 0.14), freq=0.012)
    mat_cliff = make_sandstone_mat(stage, "/World/V007Dressing/Looks/Mat_JundlandCliff_Mesa", (0.45, 0.29, 0.16), (0.25, 0.16, 0.09), freq=0.022)

    # ------------------------------------------------------------------
    # SHOT 1: Lars Homestead — Gentle undulating Chott/erg horizon ring
    # ------------------------------------------------------------------
    lars_grp = UsdGeom.Scope.Define(stage, "/World/V007Dressing/LarsHorizonAndSlot")
    make_mesa_horizon_ring(
        stage, "/World/V007Dressing/LarsHorizonAndSlot/ChottDuneHorizonRing",
        center=(-17341.6, 123.38, 47334.1),
        r_inner=320.0, r_outer=640.0, peak_h=24.0,
        mat=mat_dune, segs=128, rings=6, seed=1.1,
    )
    lars_grp.GetPrim().SetCustomData({
        "undergroundSwapSlot": {
            "pendingLayerPath": "C:/Users/tilak/tatooine-master/work/agy-lars-underground-interior-v001/lars_homestead_complete_underground.usda",
            "status": "awaiting_d4061bde_publish",
            "apronY": 123.38,
        }
    })

    # ------------------------------------------------------------------
    # SHOT 2: Jabba's Palace — Wide ROTJ establishing shot + Jundland cliffs
    # + tt8l blast gate + sail barge + skiff + bobafett / bossk / landoskiff
    # ------------------------------------------------------------------
    j_center = (-34555.0, 72.90, -51492.0)
    make_mesa_horizon_ring(
        stage, "/World/V007Dressing/JabbaCanyonMesas/JundlandCliffRing",
        center=j_center,
        r_inner=185.0, r_outer=540.0, peak_h=78.0,
        mat=mat_cliff, segs=128, rings=7, seed=2.4,
        back_bias_az_rad=math.radians(-42.0),  # taller cliffs framing behind palace!
    )
    # Place Jabba's TT-8L blast gate, sail barge, skiff, and Y-up ROTJ bounty hunters on apron Y=72.90 m
    place_asset(stage, "/World/V007Dressing/JabbaHeroes/jabba_palace_gate_tt8l", ASSET_TT8L_GATE, (-34582.4, 72.90, -51480.0), yaw_deg=180.0, scale=1.0, zup_rx=-90.0)
    place_asset(stage, "/World/V007Dressing/JabbaHeroes/khetanna_sailbarge_approach", ASSET_SAILBARGE, (-34655.0, 78.20, -51440.0), yaw_deg=52.0, scale=1.0, zup_rx=-90.0)
    place_asset(stage, "/World/V007Dressing/JabbaHeroes/skiff_escort_01", ASSET_SKIFF, (-34624.0, 75.00, -51462.0), yaw_deg=38.0, scale=1.0, zup_rx=-90.0)
    # bobafett, bossk, landoskiff are already Y-up (verified meshes!)
    place_asset(stage, "/World/V007Dressing/JabbaHeroes/boba_fett_watch", ASSET_BOBA, (-34589.5, 73.46, -51476.0), yaw_deg=-25.0, scale=1.0, zup_rx=None)
    place_asset(stage, "/World/V007Dressing/JabbaHeroes/bossk_guard", ASSET_BOSSK, (-34576.0, 73.52, -51475.5), yaw_deg=-15.0, scale=1.0, zup_rx=None)
    place_asset(stage, "/World/V007Dressing/JabbaHeroes/lando_skiff_disguise", ASSET_LANDO, (-34621.0, 73.49, -51460.0), yaw_deg=120.0, scale=1.0, zup_rx=None)

    # Wide cinematic ROTJ establishing camera framing FULL PalaceExteriorV4 (top dome 141.7 m) + gate + barge + cliffs!
    jcam = UsdGeom.Camera.Define(stage, "/World/Cameras/jabba_palace_v7_wide")
    jcam.CreateFocalLengthAttr(32.0)
    jcam.CreateHorizontalApertureAttr(36.0)
    jcam.CreateVerticalApertureAttr(20.25)
    jcam.CreateClippingRangeAttr(Gf.Vec2f(0.5, 80000.0))
    jcam.AddTransformOp().Set(make_lookat_matrix((-34742.0, 108.0, -51278.0), (-34560.0, 100.0, -51492.0)))

    # ------------------------------------------------------------------
    # SHOT 3: Mos Espa — Restored 4K R2 architecture + 69.3m arena gantry
    # + mesa horizon ring + exact c3po grounding + wide v7 camera!
    # ------------------------------------------------------------------
    me_center = (-107540.0, -97.68, -75860.0)
    make_mesa_horizon_ring(
        stage, "/World/V007Dressing/MosEspaMesas/MosEspaMesaRing",
        center=me_center,
        r_inner=240.0, r_outer=600.0, peak_h=58.0,
        mat=mat_cliff, segs=128, rings=6, seed=3.7,
        back_bias_az_rad=math.radians(-135.0),
    )
    place_asset(stage, "/World/V007Dressing/MosEspaHeroes/espahouse_scan_hero", ASSET_ESPAHOUSE, (-107564.0, -97.68, -75852.0), yaw_deg=118.0, scale=1.15, zup_rx=-90.0)
    place_asset(stage, "/World/V007Dressing/MosEspaHeroes/junkyardhouse_watto", ASSET_JUNKYARD, (-107558.0, -97.68, -75888.0), yaw_deg=42.0, scale=1.0, zup_rx=-90.0)
    place_asset(stage, "/World/V007Dressing/MosEspaHeroes/bazaar_dome_market", ASSET_BAZAAR, (-107512.0, -97.68, -75902.0), yaw_deg=-20.0, scale=1.0, zup_rx=-90.0)
    place_asset(stage, "/World/V007Dressing/MosEspaHeroes/auctionhouse_plaza", ASSET_AUCTION, (-107492.0, -97.68, -75868.0), yaw_deg=-95.0, scale=1.0, zup_rx=-90.0)
    # 69.3 m TPM limestone arena banner gantry scaled cleanly (asset height = 22.26 m -> 3.113x = 69.3 m!)
    place_asset(stage, "/World/V007Dressing/MosEspaHeroes/arena_banner_gantry_69m", ASSET_GANTRY, (-107555.0, -97.68, -75975.0), yaw_deg=28.0, scale=3.113, zup_rx=-90.0)

    # Fine-tune Mos Espa c3po_courtyard Y-snap (-98.287 -> -97.680 => +0.607 m)
    c3po_ov = stage.OverridePrim("/World/AAADistrictCast/MosEspa/c3po_courtyard")
    c3po_ov.CreateAttribute("xformOp:translate", Sdf.ValueTypeNames.Double3).Set(Gf.Vec3d(-107537.9, -97.06, -75856.6))

    mcam = UsdGeom.Camera.Define(stage, "/World/Cameras/mos_espa_anakin_v7_wide")
    mcam.CreateFocalLengthAttr(26.0)
    mcam.CreateHorizontalApertureAttr(36.0)
    mcam.CreateVerticalApertureAttr(20.25)
    mcam.CreateClippingRangeAttr(Gf.Vec2f(0.2, 80000.0))
    mcam.AddTransformOp().Set(make_lookat_matrix((-107516.0, -93.6, -75832.0), (-107544.0, -94.0, -75882.0)))

    stage.SetMetadata("customLayerData", {
        "version": "karma_beauty_v007_scene_dressing",
        "authoredBy": "agy-atmo-dusk-v001/build_karma_v007_dressing_and_driver.py",
        "f481EmbreeWorkaround": {
            "observedCrash": "f481_mos_eisley_street_aaa.husk.log line 1788 Segfault embree_sidefx.dll after Prototype_39 motion segment adjustment",
            "recommendedFlags": ["--disable-motion-blur", "displacementScale=0.0"],
        },
        "terrain10kmAerialRecipe": {
            "regime": "aerial_10km",
            "sourceLayer": "tatooine_orbital_atmosphere_limb.usda",
            "extinctionPerKm": 0.0185,
            "scaleHeightM": 2200.0,
            "hazeColorLinear": [0.84, 0.58, 0.34],
        },
        "houdiniVersion": "22.0.508",
    })

    stage.GetRootLayer().Save()
    print(f"SAVED {OUT_USDA} ({OUT_USDA.stat().st_size:,} bytes)")

    # Validate standalone + H22.0.508 MaterialX + 0 unresolved paths!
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

    sv = Usd.Stage.Open(str(OUT_USDA))
    mtlx_ids = {
        str(p.GetAttribute("info:id").Get())
        for p in sv.Traverse()
        if p.GetTypeName() == "Shader" and str(p.GetAttribute("info:id").Get() or "").startswith("ND_")
    }
    bad = sorted(mtlx_ids - valid_mtlx)
    _, assets, unres = UsdUtils.ComputeAllDependencies(Sdf.AssetPath(str(OUT_USDA)))
    if bad or unres:
        raise RuntimeError(f"Verify failed: bad_mtlx={bad} unresolved={unres}")

    bc = UsdGeom.BBoxCache(1, ["default", "render"])
    hero_bboxes = {}
    for grp_p in ["/World/V007Dressing/JabbaHeroes", "/World/V007Dressing/MosEspaHeroes"]:
        gp = sv.GetPrimAtPath(grp_p)
        for ch in gp.GetChildren():
            bb = bc.ComputeWorldBound(ch).ComputeAlignedRange()
            hero_bboxes[str(ch.GetPath())] = {
                "minY": round(bb.GetMin()[1], 2),
                "maxY": round(bb.GetMax()[1], 2),
                "sz": [round(x, 2) for x in bb.GetSize()],
            }
            print(f"  PLACED {ch.GetName():28s} minY={bb.GetMin()[1]:7.2f} maxY={bb.GetMax()[1]:7.2f} sz={[round(x,1) for x in bb.GetSize()]}")

    rep = {
        "file": str(OUT_USDA),
        "bytes": OUT_USDA.stat().st_size,
        "sha256": sha256_file(OUT_USDA),
        "resolvedAssetCount": len(assets),
        "unresolvedAssetPaths": [],
        "mtlxIdsVerified": sorted(mtlx_ids),
        "heroBBoxes": hero_bboxes,
    }
    (OUT_DIR / "karma_beauty_v007_scene_dressing_report.json").write_text(json.dumps(rep, indent=2), encoding="utf-8")
    print(f"VERIFY PASS: assets={len(assets)} unresolved=0 mtlx={len(mtlx_ids)} sha256={rep['sha256']}")


if __name__ == "__main__":
    main()
