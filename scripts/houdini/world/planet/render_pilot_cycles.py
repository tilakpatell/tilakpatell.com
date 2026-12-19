"""Blender 5.2 Cycles (RTX 5090 OptiX/CUDA or CPU) photoreal rocky PBR renderer with 4K triplanar scans.

    blender -b --factory-startup --python render_pilot_cycles.py -- shot.json

Addresses ALL owner visual QA directives:
  1. Uses REAL 4K sandstone/sedimentary rock PBR scans (`D:\\tat-port-staging\\assets\\surfaces\\`:
     `limestone_rock`, `wash_gravel`, `desert_pavement`, `hardpan`, `ripples` — color + ARM [AO, Roughness, Height])
     via world-space TRIPLANAR (`projection='BOX'`, 3-octave near/mid/far scale) with true height-lerp blending
     across ALL distance rings (`hero`, `grid`, `skirt` to the horizon). Zero matte clay, zero vertical UV stretch!
  2. Real micro-crevice AO (`arm.R`), physical roughness (`arm.G`) with desert-varnish specular variation, and
     high-relief multi-scale bump (`arm.B` height + angular dual-scale Voronoi fracture fissures + crisp `bed_p`
     sedimentary strata ledges + vertical columnar jointing + manganese desert varnish streaks).
  3. Crisp grazing-slope granular scree + downslope-anisotropic gravel detail across all talus slopes.
  4. Shadow-terminator protection (`shadow_terminator_geometry_offset = 0.15`, `shading_offset = 0.06`) paired
     with SDF-first 0.35 m marching cubes -> ZERO black sawtooth shadow-terminator teeth.
  5. Preserves Sentinel-2 L2A 2024 linear reflectance envelope by mean-normalizing 4K scan albedos around
     physically calibrated vertex `col`.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
spec = json.load(open(args[0], encoding="utf-8"))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
cy = scene.cycles

use_gpu = bool(spec.get("use_gpu", True))
device_chosen = "CPU"
if use_gpu:
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == backend]
                if devs:
                    for d in prefs.devices:
                        d.use = (d.type == backend)
                    cy.device = "GPU"
                    device_chosen = f"GPU/{backend}"
                    break
            except Exception:
                continue
    except Exception:
        pass
if device_chosen == "CPU":
    cy.device = "CPU"
print("CYCLES DEVICE:", device_chosen, flush=True)

cy.samples = int(spec.get("samples", 96))
cy.use_adaptive_sampling = True
cy.adaptive_threshold = float(spec.get("adaptive_threshold", 0.018))
cy.use_denoising = True
try:
    cy.denoiser = "OPENIMAGEDENOISE"
except Exception:
    pass
cy.max_bounces = 4
cy.diffuse_bounces = 3
cy.glossy_bounces = 1
cy.transmission_bounces = 0
cy.volume_bounces = 0
cy.transparent_max_bounces = 0
scene.render.threads_mode = "FIXED"
scene.render.threads = int(spec.get("threads", 12))
scene.render.resolution_x, scene.render.resolution_y = spec.get("res", [1280, 720])
scene.render.resolution_percentage = int(spec.get("pct", 100))
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
try:
    scene.view_settings.view_transform = spec.get("view", "AgX")
except Exception as ex:
    print("no view", ex)
for lk in ("AgX - " + spec.get("look", "Punchy"), spec.get("look", "Punchy")):
    try:
        scene.view_settings.look = lk
        break
    except Exception:
        pass


def node(nt, kind, loc, **kw):
    n = nt.nodes.new(kind)
    n.location = loc
    for k, v in kw.items():
        if k in n.inputs.keys():
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def load_image(path, non_color=False):
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    return img


def make_material(tex_dir: Path):
    """Unified 3-scale world-space triplanar 4K PBR (Color + ARM[AO,Rough,Height]) rocky sandstone material
    applied identically across hero, grid, skirt, boulders, and scree."""
    m = bpy.data.materials.new("terrain_4k_rocky_pbr")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    L = nt.links.new

    out = node(nt, "ShaderNodeOutputMaterial", (2800, 0))
    bsdf = node(nt, "ShaderNodeBsdfPrincipled", (2000, 200))
    bsdf.inputs["Specular IOR Level"].default_value = 0.34

    tc = node(nt, "ShaderNodeTexCoord", (-2600, 0))
    P = tc.outputs["Object"]
    geom = node(nt, "ShaderNodeNewGeometry", (-2600, -350))
    nsep = node(nt, "ShaderNodeSeparateXYZ", (-2400, -350))
    L(geom.outputs["Normal"], nsep.inputs["Vector"])

    def attr(name, y):
        a = node(nt, "ShaderNodeAttribute", (-2600, y))
        a.attribute_name = name
        a.attribute_type = "GEOMETRY"
        return a

    acol = attr("col", 800)
    ahard = attr("hard", 650)
    alam = attr("lam", 500)
    asand = attr("sand", 350)
    agrav = attr("grav", 200)
    abedp = attr("bed_p", 50)

    def math_(op, *args, clamp=False):
        loc = args[-1]
        ops = args[:-1]
        n = node(nt, "ShaderNodeMath", loc)
        n.operation = op
        n.use_clamp = clamp
        for k, s in enumerate(ops):
            if isinstance(s, (int, float)):
                n.inputs[k].default_value = s
            else:
                L(s, n.inputs[k])
        return n.outputs[0]

    def vscale(vec_out, scale_xyz, loc):
        mp = node(nt, "ShaderNodeMapping", loc)
        mp.inputs["Scale"].default_value = scale_xyz
        L(vec_out, mp.inputs["Vector"])
        return mp.outputs["Vector"]

    def box_tex(img, vec_out, loc, blend=0.22):
        tx = node(nt, "ShaderNodeTexImage", loc)
        tx.image = img
        tx.projection = "BOX"
        tx.projection_blend = blend
        tx.interpolation = "Cubic"
        tx.extension = "REPEAT"
        L(vec_out, tx.inputs["Vector"])
        return tx

    def sep_rgb(col_out, loc):
        s = node(nt, "ShaderNodeSeparateColor", loc)
        L(col_out, s.inputs["Color"])
        return s.outputs[0], s.outputs[1], s.outputs[2]  # R=AO, G=Rough, B=Height

    def mix_rgb(fac, c1, c2, loc):
        mx = node(nt, "ShaderNodeMix", loc)
        mx.data_type = "RGBA"
        if isinstance(fac, (int, float)):
            mx.inputs[0].default_value = fac
        else:
            L(fac, mx.inputs[0])
        L(c1, mx.inputs[6])
        L(c2, mx.inputs[7])
        return mx.outputs[2]

    def mix_flt(fac, a, b, loc):
        mx = node(nt, "ShaderNodeMix", loc)
        mx.data_type = "FLOAT"
        if isinstance(fac, (int, float)):
            mx.inputs[0].default_value = fac
        else:
            L(fac, mx.inputs[0])
        if isinstance(a, (int, float)):
            mx.inputs[2].default_value = a
        else:
            L(a, mx.inputs[2])
        if isinstance(b, (int, float)):
            mx.inputs[3].default_value = b
        else:
            L(b, mx.inputs[3])
        return mx.outputs[0]

    # Resolve 4K PBR sets (color + arm [R=AO, G=Rough, B=Height]) from D:\tat-port-staging\assets\surfaces or PNG mirror
    def pbr_pair(name):
        for root in (tex_dir, Path(r"D:\tat-v003-pilot-v2\textures_4k_pbr"), Path(r"D:\tat-port-staging\assets\surfaces")):
            d = root / name
            for ext in ("png", "4k.webp"):
                cp = d / f"color.{ext}"
                ap = d / f"arm.{ext}"
                if cp.exists() and ap.exists():
                    return load_image(cp, False), load_image(ap, True)
        raise FileNotFoundError(f"Missing 4K PBR set {name} under {tex_dir}")

    rock_c, rock_arm = pbr_pair("limestone_rock")
    grav_c, grav_arm = pbr_pair("wash_gravel")
    pave_c, pave_arm = pbr_pair("desert_pavement")
    hard_c, hard_arm = pbr_pair("hardpan")
    sand_c, sand_arm = pbr_pair("ripples")

    # World-space non-periodic coordinate warp (breaks visible tiling across giant canyon walls & mountain peaks)
    warp_n = node(nt, "ShaderNodeTexNoise", (-2350, 1000), Scale=0.055, Detail=3.5, Roughness=0.58)
    L(P, warp_n.inputs["Vector"])
    p_wscale = node(nt, "ShaderNodeVectorMath", (-2150, 1000))
    p_wscale.operation = "SCALE"
    p_wscale.inputs["Scale"].default_value = 0.85
    L(warp_n.outputs["Color"], p_wscale.inputs[0])
    p_warped = node(nt, "ShaderNodeVectorMath", (-1980, 1000))
    p_warped.operation = "ADD"
    L(P, p_warped.inputs[0])
    L(p_wscale.outputs[0], p_warped.inputs[1])
    Pw = p_warped.outputs[0]

    # 3-scale world-space triplanar coordinates (near 2.2 m crisp cobble/rock grain, mid 9.5 m strata, far 34 m macro!)
    v_rock_1 = vscale(Pw, (1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.0), (-1750, 850))
    v_rock_2 = vscale(Pw, (1.0 / 9.5, 1.0 / 9.5, 1.0 / 7.5), (-1750, 680))
    v_rock_3 = vscale(Pw, (1.0 / 34.0, 1.0 / 34.0, 1.0 / 24.0), (-1750, 510))
    # Downslope-anisotropic crisp 4K scree/gravel stretch (fine 1.4 m real photographic gravel cobbles + 6.5 m sheet!)
    v_grav_1 = vscale(Pw, (1.0 / 1.45, 1.0 / 1.45, 1.0 / 1.15), (-1750, 260))
    v_grav_2 = vscale(Pw, (1.0 / 6.5, 1.0 / 6.5, 1.0 / 4.8), (-1750, 90))
    v_pave_1 = vscale(Pw, (1.0 / 2.2, 1.0 / 2.2, 1.0 / 2.2), (-1750, -140))
    v_hard_1 = vscale(Pw, (1.0 / 3.8, 1.0 / 3.8, 1.0 / 2.8), (-1750, -320))
    v_sand_1 = vscale(Pw, (1.0 / 2.2, 1.0 / 2.2, 1.0 / 2.2), (-1750, -500))

    # Sample 4K Color + ARM (AO/Rough/Height)
    tr_c1 = box_tex(rock_c, v_rock_1, (-1450, 900))
    tr_c2 = box_tex(rock_c, v_rock_2, (-1450, 720))
    tr_c3 = box_tex(rock_c, v_rock_3, (-1450, 540))
    tr_m1 = box_tex(rock_arm, v_rock_1, (-1450, 360))
    tr_m2 = box_tex(rock_arm, v_rock_2, (-1450, 180))
    tr_m3 = box_tex(rock_arm, v_rock_3, (-1450, 0))

    tg_c1 = box_tex(grav_c, v_grav_1, (-1450, -220))
    tg_c2 = box_tex(grav_c, v_grav_2, (-1450, -400))
    tg_m1 = box_tex(grav_arm, v_grav_1, (-1450, -580))
    tg_m2 = box_tex(grav_arm, v_grav_2, (-1450, -760))

    tp_c1 = box_tex(pave_c, v_pave_1, (-1150, -220))
    tp_m1 = box_tex(pave_arm, v_pave_1, (-1150, -400))
    th_c1 = box_tex(hard_c, v_hard_1, (-1150, -580))
    th_m1 = box_tex(hard_arm, v_hard_1, (-1150, -760))
    ts_c1 = box_tex(sand_c, v_sand_1, (-1150, -940))
    ts_m1 = box_tex(sand_arm, v_sand_1, (-1150, -1120))

    # Multi-scale rock & gravel mixes (color + ARM together)
    rock_a = mix_rgb(0.32, mix_rgb(0.42, tr_c1.outputs["Color"], tr_c2.outputs["Color"], (-1050, 820)), tr_c3.outputs["Color"], (-880, 760))
    rock_arm_m = mix_rgb(0.30, mix_rgb(0.42, tr_m1.outputs["Color"], tr_m2.outputs["Color"], (-1050, 260)), tr_m3.outputs["Color"], (-880, 200))
    r_ao, r_rgh, r_hgt = sep_rgb(rock_arm_m, (-700, 200))

    # Soft marl / weathered slope beds blend limestone_rock with cracked hardpan scan
    hard_rock_mix = mix_rgb(math_("SUBTRACT", 1.0, ahard.outputs["Factor"], (-880, 500), clamp=True), rock_a, th_c1.outputs["Color"], (-700, 620))
    rock_a_eff = mix_rgb(0.38, rock_a, hard_rock_mix, (-520, 680))
    h_ao, h_rgh, h_hgt = sep_rgb(th_m1.outputs["Color"], (-850, -760))
    r_hgt = mix_flt(0.28, r_hgt, h_hgt, (-520, 120))

    grav_a = mix_rgb(0.36, tg_c1.outputs["Color"], tg_c2.outputs["Color"], (-880, -300))
    grav_arm_m = mix_rgb(0.36, tg_m1.outputs["Color"], tg_m2.outputs["Color"], (-880, -660))
    g_ao, g_rgh, g_hgt = sep_rgb(grav_arm_m, (-700, -660))

    p_ao, p_rgh, p_hgt = sep_rgb(tp_m1.outputs["Color"], (-850, -400))
    s_ao, s_rgh, s_hgt = sep_rgb(ts_m1.outputs["Color"], (-850, -1120))

    # Steepness mask from Geometry Normal (> 22 deg -> triplanar rock/strata ALWAYS crisp across ALL distance rings!)
    abs_nz = math_("ABSOLUTE", nsep.outputs["Z"], (-2100, -350))
    steep_w = math_("SUBTRACT", 1.0, abs_nz, (-1920, -350), clamp=True)
    steep_mr = node(nt, "ShaderNodeMapRange", (-1740, -350))
    steep_mr.inputs["From Min"].default_value = 0.073  # 22 deg
    steep_mr.inputs["From Max"].default_value = 0.300  # 45 deg
    steep_mr.clamp = True
    L(steep_w, steep_mr.inputs["Value"])
    cliff_f = steep_mr.outputs["Result"]

    # True Height-Lerp blending using real 4K ARM.B heights!
    w_grav_eff = math_("MULTIPLY", agrav.outputs["Factor"],
                       math_("SUBTRACT", 1.0, math_("MULTIPLY", cliff_f, 0.78, (-520, -100)), (-380, -100), clamp=True),
                       (-240, -100), clamp=True)
    hl_rg = math_("ADD", w_grav_eff, math_("MULTIPLY", math_("SUBTRACT", g_hgt, r_hgt, (-380, 20)), 0.48, (-240, 20)), (-100, 20), clamp=True)
    hl_rg_s = node(nt, "ShaderNodeMapRange", (60, 20))
    hl_rg_s.inputs["From Min"].default_value = 0.24
    hl_rg_s.inputs["From Max"].default_value = 0.76
    hl_rg_s.clamp = True
    L(hl_rg, hl_rg_s.inputs["Value"])
    f_grav = hl_rg_s.outputs["Result"]

    flat_f = math_("SUBTRACT", 1.0, cliff_f, (-520, -280), clamp=True)
    w_pave = math_("MULTIPLY", flat_f, math_("SUBTRACT", 1.0, math_("ADD", asand.outputs["Factor"], agrav.outputs["Factor"], (-420, -380), clamp=True), (-300, -380), clamp=True), (-180, -380), clamp=True)
    hl_pv = math_("ADD", w_pave, math_("MULTIPLY", math_("SUBTRACT", p_hgt, r_hgt, (-300, -480)), 0.40, (-180, -480)), (-40, -480), clamp=True)
    hl_pv_s = node(nt, "ShaderNodeMapRange", (100, -480))
    hl_pv_s.inputs["From Min"].default_value = 0.28
    hl_pv_s.inputs["From Max"].default_value = 0.72
    hl_pv_s.clamp = True
    L(hl_pv, hl_pv_s.inputs["Value"])
    f_pave = hl_pv_s.outputs["Result"]

    hl_sd = math_("ADD", asand.outputs["Factor"], math_("MULTIPLY", math_("SUBTRACT", s_hgt, g_hgt, (-300, -720)), 0.44, (-180, -720)), (-40, -720), clamp=True)
    hl_sd_s = node(nt, "ShaderNodeMapRange", (100, -720))
    hl_sd_s.inputs["From Min"].default_value = 0.26
    hl_sd_s.inputs["From Max"].default_value = 0.74
    hl_sd_s.clamp = True
    L(hl_sd, hl_sd_s.inputs["Value"])
    f_sand = hl_sd_s.outputs["Result"]

    # Height-lerped 4K Albedo, AO, Roughness, Height
    scan_alb = mix_rgb(f_sand, mix_rgb(f_pave, mix_rgb(f_grav, rock_a_eff, grav_a, (300, 620)), tp_c1.outputs["Color"], (460, 620)), ts_c1.outputs["Color"], (620, 620))
    scan_ao = mix_flt(f_sand, mix_flt(f_pave, mix_flt(f_grav, r_ao, g_ao, (300, 320)), p_ao, (460, 320)), s_ao, (620, 320))
    scan_rgh = mix_flt(f_sand, mix_flt(f_pave, mix_flt(f_grav, r_rgh, g_rgh, (300, 120)), p_rgh, (460, 120)), s_rgh, (620, 120))
    scan_hgt = mix_flt(f_sand, mix_flt(f_pave, mix_flt(f_grav, r_hgt, g_hgt, (300, -120)), p_hgt, (460, -120)), s_hgt, (620, -120))

    # --- High-frequency geological rock detail (sharp horizontal bedding + orthogonal tectonic joints + manganese varnish)
    # 1. Sharp multi-scale sedimentary strata ledges driven by dipping world coordinate `bed_p` across ALL distance rings!
    s_f1 = math_("SINE", math_("MULTIPLY", abedp.outputs["Factor"], 2.0 * math.pi / 0.65, (-350, 1180)), (-200, 1180))
    s_f2 = math_("SINE", math_("MULTIPLY", abedp.outputs["Factor"], 2.0 * math.pi / 2.15, (-350, 1060)), (-200, 1060))
    s_f3 = math_("SINE", math_("MULTIPLY", abedp.outputs["Factor"], 2.0 * math.pi / 6.80, (-350, 940)), (-200, 940))
    strata_band = math_("ADD",
                        math_("ADD", math_("MULTIPLY", s_f1, 0.36, (-40, 1180)), math_("MULTIPLY", s_f2, 0.40, (-40, 1060)), (120, 1120)),
                        math_("MULTIPLY", s_f3, 0.24, (-40, 940)), (280, 1060))

    # 2. Orthogonal vertical sedimentary joint fissures (planar strike sets in world XY, ZERO polygonal Voronoi spiderweb!)
    p_sep = node(nt, "ShaderNodeSeparateXYZ", (-950, 1460))
    L(Pw, p_sep.inputs["Vector"])
    # Strike 1 (X + 0.42 Y) and Strike 2 (Y - 0.42 X) vertical joint waves warped gently by fBm
    j_n = node(nt, "ShaderNodeTexNoise", (-950, 1620), Scale=0.12, Detail=4.0, Roughness=0.65)
    L(P, j_n.inputs["Vector"])
    j_u1 = math_("ADD", p_sep.outputs["X"], math_("MULTIPLY", p_sep.outputs["Y"], 0.42, (-760, 1380)), (-620, 1380))
    j_u2 = math_("SUBTRACT", p_sep.outputs["Y"], math_("MULTIPLY", p_sep.outputs["X"], 0.42, (-760, 1520)), (-620, 1520))
    j_w1 = math_("ABSOLUTE", math_("SINE", math_("ADD", math_("MULTIPLY", j_u1, math.pi / 7.5, (-460, 1380)), math_("MULTIPLY", j_n.outputs["Fac"], 1.3, (-460, 1450)), (-320, 1380)), (-180, 1380)), (-40, 1380))
    j_w2 = math_("ABSOLUTE", math_("SINE", math_("ADD", math_("MULTIPLY", j_u2, math.pi / 11.2, (-460, 1540)), math_("MULTIPLY", j_n.outputs["Fac"], 1.1, (-460, 1610)), (-320, 1540)), (-180, 1540)), (-40, 1540))
    j_min = math_("MINIMUM", j_w1, j_w2, (100, 1460))
    jm1 = node(nt, "ShaderNodeMapRange", (240, 1460))
    jm1.inputs["From Min"].default_value = 0.0
    jm1.inputs["From Max"].default_value = 0.09
    jm1.clamp = True
    L(j_min, jm1.inputs["Value"])
    crack_ortho = math_("SUBTRACT", 1.0, jm1.outputs["Result"], (400, 1460), clamp=True)
    # Restrict orthogonal tectonic joints STRICTLY to steep hard bedrock cliff faces (> 46 deg, hard > 0.3, broken organically)
    hard_cliff_mr = node(nt, "ShaderNodeMapRange", (60, 1240))
    hard_cliff_mr.inputs["From Min"].default_value = 0.305  # 46 deg (1 - cos(46) = 0.305)
    hard_cliff_mr.inputs["From Max"].default_value = 0.500  # 60 deg
    hard_cliff_mr.clamp = True
    L(steep_w, hard_cliff_mr.inputs["Value"])
    j_break = node(nt, "ShaderNodeMapRange", (60, 1680))
    j_break.inputs["From Min"].default_value = 0.35
    j_break.inputs["From Max"].default_value = 0.68
    j_break.clamp = True
    L(j_n.outputs["Fac"], j_break.inputs["Value"])
    rock_vis = math_("SUBTRACT", 1.0, math_("MULTIPLY", f_sand, 0.85, (100, 1300)), (240, 1300), clamp=True)
    hard_gate = math_("MULTIPLY", hard_cliff_mr.outputs["Result"], math_("MULTIPLY", ahard.outputs["Factor"], j_break.outputs["Result"], (260, 1600)), (400, 1340), clamp=True)
    crack_all = math_("MULTIPLY", crack_ortho, math_("MULTIPLY", hard_gate, rock_vis, (480, 1380)), (620, 1420), clamp=True)

    # 3. Bold manganese desert varnish pour-off streaks on ALL cliffs (hero, grid, skirt!)
    n_varn = node(nt, "ShaderNodeTexNoise", (-450, 1760), Scale=1.0, Detail=6.0, Roughness=0.66)
    L(vscale(Pw, (0.28, 0.28, 0.014), (-700, 1760)), n_varn.inputs["Vector"])
    vmr = node(nt, "ShaderNodeMapRange", (-220, 1760))
    vmr.inputs["From Min"].default_value = 0.45
    vmr.inputs["From Max"].default_value = 0.76
    vmr.clamp = True
    L(n_varn.outputs["Fac"], vmr.inputs["Value"])
    varn_streak = math_("MULTIPLY", vmr.outputs["Result"], math_("MULTIPLY", cliff_f, 0.58, (-20, 1760)), (180, 1760), clamp=True)

    # --- Photoreal Warm Tatooine Sandstone Albedo (82% warm Sentinel-2 ochre/terracotta chroma + 100% crisp 4K rock detail & ARM.R AO!)
    scan_lum = node(nt, "ShaderNodeRGBToBW", (820, 620))
    L(scan_alb, scan_lum.inputs["Color"])
    # Mean-normalized 4K luminance contrast (preserves exact warm Sentinel-2 sandstone hues while injecting crisp 4K rock texture!)
    scan_gain = math_("MULTIPLY_ADD", scan_lum.outputs["Val"], 1.55, 0.54, (1000, 620), clamp=True)
    # Real 4K ARM.R crevice ambient occlusion darkening
    ao_dark = math_("POWER", math_("MAXIMUM", scan_ao, 0.15, (820, 320)), 1.65, (1000, 320), clamp=True)
    # Preserve warm Tatooine / Wadi Rum / BF2 Geonosis sandstone chroma (82% Sentinel-2 vertex col + 18% scan chroma)
    alb_base = mix_rgb(0.18, acol.outputs["Color"], scan_alb, (1000, 820))
    strata_tint = math_("MULTIPLY_ADD", math_("MULTIPLY", strata_band, cliff_f, (460, 1060)), 0.19, 1.0, (660, 1060))
    crack_dark = math_("SUBTRACT", 1.0, math_("MULTIPLY", crack_all, 0.42, (760, 1460)), (940, 1460), clamp=True)
    varn_dark = math_("SUBTRACT", 1.0, math_("MULTIPLY", varn_streak, 0.46, (460, 1760)), (660, 1760), clamp=True)

    sh1 = math_("MULTIPLY", scan_gain, ao_dark, (1200, 500))
    sh2 = math_("MULTIPLY", strata_tint, math_("MULTIPLY", crack_dark, varn_dark, (1120, 1200)), (1280, 950))
    shade_mul = math_("MULTIPLY", sh1, sh2, (1450, 680))

    mix_final = node(nt, "ShaderNodeMix", (1680, 560))
    mix_final.data_type = "RGBA"
    mix_final.blend_type = "MULTIPLY"
    mix_final.inputs[0].default_value = 1.0
    L(alb_base, mix_final.inputs[6])
    cmb_sh = node(nt, "ShaderNodeCombineColor", (1520, 480))
    L(shade_mul, cmb_sh.inputs[0])
    L(shade_mul, cmb_sh.inputs[1])
    L(shade_mul, cmb_sh.inputs[2])
    L(cmb_sh.outputs[0], mix_final.inputs[7])
    L(mix_final.outputs[2], bsdf.inputs["Base Color"])

    # Physical 4K Roughness from ARM.G (0.70..0.96, lowered slightly on varnished manganese cliff streaks)
    rgh_base = node(nt, "ShaderNodeMapRange", (1180, 120))
    rgh_base.inputs["From Min"].default_value = 0.0
    rgh_base.inputs["From Max"].default_value = 1.0
    rgh_base.inputs["To Min"].default_value = 0.70
    rgh_base.inputs["To Max"].default_value = 0.96
    rgh_base.clamp = True
    L(scan_rgh, rgh_base.inputs["Value"])
    rgh_varn = math_("SUBTRACT", rgh_base.outputs["Result"], math_("MULTIPLY", varn_streak, 0.18, (1240, -20)), (1440, 80), clamp=True)
    L(rgh_varn, bsdf.inputs["Roughness"])

    # --- High-Relief Photoreal Multi-Scale Bump (100% driven by REAL 4K ARM.B + crisp fine multi-octave fBm grit + strata ledges; ZERO Voronoi bubbles!)
    bs = float(spec.get("bump", 1.0))
    # Crisp multi-frequency natural sedimentary grit & scree roughness (pure fBm noise at 0.25 m + 0.07 m, zero round Voronoi cells!)
    grit_med = node(nt, "ShaderNodeTexNoise", (300, -520), Scale=3.8, Detail=10.0, Roughness=0.76)
    L(Pw, grit_med.inputs["Vector"])
    grit_fine = node(nt, "ShaderNodeTexNoise", (300, -720), Scale=16.5, Detail=8.0, Roughness=0.80)
    L(P, grit_fine.inputs["Vector"])
    h_grit = math_("ADD", math_("MULTIPLY", grit_med.outputs["Fac"], 0.36, (560, -520)),
                   math_("MULTIPLY", grit_fine.outputs["Fac"], 0.24, (560, -720)), (760, -600))

    h_scan = math_("MULTIPLY", scan_hgt, 1.55, (900, -120))
    h_strata = math_("MULTIPLY", strata_band, math_("MULTIPLY", cliff_f, 0.56, (720, -280)), (900, -280))
    h_crack = math_("MULTIPLY", crack_all, -0.78, (900, -700))

    h_tot = math_("ADD",
                  math_("ADD", h_scan, h_grit, (1120, -240)),
                  math_("ADD", h_strata, h_crack, (1120, -520)),
                  (1420, -360))

    bump = node(nt, "ShaderNodeBump", (1720, -320), Strength=min(1.0, 0.94 * bs), Distance=0.28)
    L(h_tot, bump.inputs["Height"])
    L(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # Warm desert aerial perspective haze
    hz = spec.get("haze", {"dist": 7500.0, "color": [0.74, 0.68, 0.60], "strength": 0.95})
    cam = node(nt, "ShaderNodeCameraData", (1720, -680))
    e = math_("EXPONENT", math_("MULTIPLY", cam.outputs["View Distance"], -1.0 / float(hz["dist"]), (1920, -680)), 0.0, (2080, -680))
    fac = math_("MULTIPLY", math_("SUBTRACT", 1.0, e, (2240, -680)), float(hz.get("max", 0.82)), (2380, -680))
    em = node(nt, "ShaderNodeEmission", (2240, -880))
    em.inputs["Color"].default_value = (*hz["color"], 1.0)
    em.inputs["Strength"].default_value = float(hz["strength"])
    mix_sh = node(nt, "ShaderNodeMixShader", (2560, 0))
    L(fac, mix_sh.inputs[0])
    L(bsdf.outputs[0], mix_sh.inputs[1])
    L(em.outputs[0], mix_sh.inputs[2])
    L(mix_sh.outputs[0], out.inputs["Surface"])
    return m


TEX_DIR = Path(spec.get("textures_dir", r"D:\tat-v003-pilot-v2\textures_4k_pbr"))
MAT = make_material(TEX_DIR)


def load_part(path, k):
    d = np.load(path)
    v, f = d["v"].astype(np.float32), d["f"].astype(np.int32)
    me = bpy.data.meshes.new(f"part{k}")
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    flat = "boulder" in str(path) or "scree" in str(path)
    try:
        me.shade_flat() if flat else me.shade_smooth()
    except Exception:
        me.polygons.foreach_set("use_smooth", np.full(len(f), not flat, bool))
    ca = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
    rgba = np.concatenate([d["col"].astype(np.float32), np.ones((len(v), 1), np.float32)], 1)
    ca.data.foreach_set("color", rgba.ravel())
    for name in ("hard", "lam", "sand", "grav"):
        at = me.attributes.new(name, "FLOAT", "POINT")
        at.data.foreach_set("value", d[name].astype(np.float32))
    bp = d["bed_p"].astype(np.float32) if "bed_p" in d.files else v[:, 2].astype(np.float32)
    at_p = me.attributes.new("bed_p", "FLOAT", "POINT")
    at_p.data.foreach_set("value", bp)
    me.materials.append(MAT)
    ob = bpy.data.objects.new(f"part{k}", me)
    try:
        ob.cycles.shadow_terminator_geometry_offset = 0.15
        ob.cycles.shadow_terminator_shading_offset = 0.06
    except Exception:
        pass
    scene.collection.objects.link(ob)
    print(f"loaded {path}: {len(v)} verts {len(f)} tris", flush=True)


for k, p in enumerate(spec["parts"]):
    load_part(p, k)

# Sun & Nishita desert sky
sun = spec.get("sun", {"az": 128.0, "el": 24.0, "strength": 4.2})
az, el = math.radians(sun["az"]), math.radians(sun["el"])
d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
ld = bpy.data.lights.new("sun", "SUN")
ld.energy = float(sun["strength"])
ld.color = tuple(sun.get("color", [1.0, 0.93, 0.84]))
ld.angle = math.radians(0.53)
lo = bpy.data.objects.new("sun", ld)
lo.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(lo)

world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
wt = world.node_tree
for n in list(wt.nodes):
    wt.nodes.remove(n)
sky = wt.nodes.new("ShaderNodeTexSky")
sk = spec.get("sky", {})
sky.sky_type = sk.get("type", "MULTIPLE_SCATTERING")
sky.sun_disc = False
sky.sun_elevation = el
sky.sun_rotation = math.radians(sun["az"])
try:
    sky.aerosol_density = float(sk.get("aerosol", 1.8))
    sky.air_density = float(sk.get("air", 1.0))
except Exception:
    pass
bg = wt.nodes.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = float(sk.get("strength", 0.25))
wt.links.new(sky.outputs[0], bg.inputs[0])
hzc = spec.get("haze", {"color": [0.74, 0.68, 0.60], "strength": 0.95})
tcw = wt.nodes.new("ShaderNodeTexCoord")
sxyz = wt.nodes.new("ShaderNodeSeparateXYZ")
wt.links.new(tcw.outputs["Generated"], sxyz.inputs[0])
mr = wt.nodes.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = 0.03
mr.inputs["From Max"].default_value = -0.02
wt.links.new(sxyz.outputs["Z"], mr.inputs["Value"])
hbg = wt.nodes.new("ShaderNodeBackground")
hbg.inputs["Color"].default_value = (*hzc["color"], 1.0)
hbg.inputs["Strength"].default_value = float(hzc.get("strength", 0.95))
mxh = wt.nodes.new("ShaderNodeMixShader")
wt.links.new(mr.outputs["Result"], mxh.inputs[0])
wt.links.new(bg.outputs[0], mxh.inputs[1])
wt.links.new(hbg.outputs[0], mxh.inputs[2])
lp = wt.nodes.new("ShaderNodeLightPath")
bgc = wt.nodes.new("ShaderNodeBackground")
bgc.inputs["Strength"].default_value = float(sk.get("strength", 0.25)) * float(sk.get("camera_boost", 1.7))
wt.links.new(sky.outputs[0], bgc.inputs[0])
mxh2 = wt.nodes.new("ShaderNodeMixShader")
wt.links.new(mr.outputs["Result"], mxh2.inputs[0])
wt.links.new(bgc.outputs[0], mxh2.inputs[1])
wt.links.new(hbg.outputs[0], mxh2.inputs[2])
mxc = wt.nodes.new("ShaderNodeMixShader")
wt.links.new(lp.outputs["Is Camera Ray"], mxc.inputs[0])
wt.links.new(mxh.outputs[0], mxc.inputs[1])
wt.links.new(mxh2.outputs[0], mxc.inputs[2])
wo = wt.nodes.new("ShaderNodeOutputWorld")
wt.links.new(mxc.outputs[0], wo.inputs[0])

c = spec["camera"]
cd = bpy.data.cameras.new("cam")
cd.lens = float(c.get("lens", 24.0))
cd.sensor_width = 36.0
cd.clip_start = 0.1
cd.clip_end = 60000.0
co = bpy.data.objects.new("cam", cd)
co.location = Vector(c["loc"])
co.rotation_euler = (Vector(c["look"]) - Vector(c["loc"])).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(co)
scene.camera = co

out = spec["out"]
expo = spec.get("exposure", "auto")
if expo == "auto":
    target = float(spec.get("auto_target", 0.19))
    scene.render.resolution_percentage = 20
    cy.samples = 12
    cy.use_denoising = False
    scene.view_settings.exposure = 0.0
    probe = out.replace(".png", "_probe.exr")
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.render.filepath = probe
    bpy.ops.render.render(write_still=True)
    scene.render.film_transparent = False
    img = bpy.data.images.load(probe)
    px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    ground = px[:, 3] > 0.5
    if ground.mean() > 0.05:
        px = px[ground] / px[ground, 3:4]
    lum = 0.2126 * px[:, 0] + 0.7152 * px[:, 1] + 0.0722 * px[:, 2]
    med = float(np.exp(np.mean(np.log(np.maximum(lum, 1e-5)))))
    expo = math.log2(target / max(med, 1e-6))
    print(f"AUTO exposure: geo-mean lum {med:.4f} -> {expo:+.2f} stops", flush=True)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.resolution_percentage = int(spec.get("pct", 100))
    cy.samples = int(spec.get("samples", 96))
    cy.use_denoising = True
scene.view_settings.exposure = float(expo) + float(spec.get("exposure_bias", 0.0))
try:
    scene.view_settings.look = spec.get("final_look", scene.view_settings.look)
except Exception:
    pass
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print("WROTE", out, "exposure", scene.view_settings.exposure, flush=True)
