"""Plaster wear for Mos Eisley's houses, as one layer over the town.

    hython plaster.py [--version v001] [--only house_e011s024 ...] [--publish]

Run it with the PC's line (PLAN.md). The town lane makes each house with a
first wear (its primvars dirt, foot, polish and chipmask, and their mixes in
the plaster). This adds what time did to the render, each from its cause:

  spalls    the plaster has come off and the mud brick shows (town/scans/
            clay_block_wall), 1.8 cm deep with a broken, sharp rim; most in
            the lowest metre, where salt from the ground's damp rises in the
            wall and pushes the render off, at the town's chips, and under
            the runnels
  runnels   where the roof's water leaves it (the shell's own flow, the same
            as the canyon walls: canyon.wear_on_mesh) and runs down the wall:
            dark threads and a shallow groove
  cracks    map cracking of a render that dried in the sun: thin dark lines
            in patches
  dust      on every top and sill (the shell's own flow again), and a line of
            blown sand and splash along the foot

Out: <master>/weathering/out/town/plaster/<version>/plaster.usda (overs on
/World/Town/Houses/<house>: primvars on its shell and nodes in its plaster
material, nothing else), meta.json. --publish then points
weathering/out/town/plaster.usda at it (new file, os.replace). The town lane
puts that pointer into town/street.usda, as it did the traces.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import canyon as K  # noqa: E402

MASTER = K.MASTER


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}] plaster:", *a, flush=True)


def shell_wear(m, rp, seed):
    """Runnels and dust on one house shell, from its own flow (object frame, y up)."""
    # a shell has a roof and no floor, so its normals face up on the whole
    w = K.wear_on_mesh(m["P"], m["counts"], m["idx"], {}, rp["flow"], seed, outward=(0.0, 1.0, 0.0),
                       catch=rp["runnelCatchM2"], top_inflow=0.0)
    return dict(runnel=w["streak"], dust=w["dust"])


def plaster_nodes(lay, mat, base_src, disp_src, rp):
    """The wear over the clean colour and displacement of one plaster material."""
    from pxr import Sdf, Gf
    F, V2, V3, C3, S, I = (Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Float2, Sdf.ValueTypeNames.Vector3f,
                           Sdf.ValueTypeNames.Color3f, Sdf.ValueTypeNames.String, Sdf.ValueTypeNames.Int)

    def nd(name, kind, t, **inp):
        return K._shader(lay, mat, "wp_" + name, kind, t, **inp)

    def outs(name, kind, t, names, **inp):
        p = nd(name, kind, t, **inp).GetPrimPath()
        for n in names:
            Sdf.AttributeSpec(lay.GetPrimAtPath(p), f"outputs:{n}", F)
        return [p.AppendProperty(f"outputs:{n}") for n in names]

    def fractal(name, P, scale, octaves=3, off=(0, 0, 0)):
        q = nd(name + "_q", "ND_multiply_vector3FA", V3, in1=(V3, P), in2=(F, 1.0 / scale))
        if any(off):
            q = nd(name + "_o", "ND_add_vector3", V3, in1=(V3, q), in2=(V3, Gf.Vec3f(*off)))
        return nd(name, "ND_fractal3d_float", F, position=(V3, q), amplitude=(F, 1.0), octaves=(I, octaves),
                  lacunarity=(F, 2.0), diminish=(F, 0.5))

    def add(name, *xs):
        acc = xs[0]
        for i, x in enumerate(xs[1:]):
            acc = nd(f"{name}{i}", "ND_add_float", F, in1=(F, acc), in2=(F, x))
        return acc

    def mul(name, a, b):
        return nd(name, "ND_multiply_float", F, in1=(F, a), in2=(F, b))

    def smooth(name, lo, hi, x):
        return nd(name, "ND_smoothstep_float", F, **{"in": (F, x)}, low=(F, lo), high=(F, hi))

    P = nd("P", "ND_position_vector3", V3, space=(S, "object"))
    px, py, pz = outs("Psep", "ND_separate3_vector3", V3, ["outx", "outy", "outz"], **{"in": (V3, P)})
    runnel = nd("runnel", "ND_geompropvalue_float", F, geomprop=(S, "weather_runnel"), default=(F, 0.0))
    dust = nd("dust", "ND_geompropvalue_float", F, geomprop=(S, "weather_dust"), default=(F, 0.0))
    chip = nd("chip", "ND_geompropvalue_float", F, geomprop=(S, "chipmask"), default=(F, 0.0))
    # the damp zone: the lowest metre, its top wavy
    wave = fractal("wave", P, 0.6, 2, (3.1, 0, 7.7))
    yw = add("yw", py, mul("wave_m", wave, 0.18))
    foot = nd("foot", "ND_subtract_float", F, in1=(F, 1.0), in2=(F, smooth("foot_s", rp["dampM"][0], rp["dampM"][1], yw)))
    # spalls: a field of the place, pushed up by the causes, cut sharp
    n1 = fractal("sp1", P, rp["spallScaleM"], 3, (1.3, 2.9, 5.1))
    n2 = fractal("sp2", P, rp["spallScaleM"] / 5.0, 2, (8.2, 0.4, 3.3))
    field = add("field", mul("f1", n1, 0.55), mul("f2", n2, 0.2), mul("f3", foot, rp["spallFoot"]),
                mul("f4", chip, rp["spallChip"]), mul("f5", runnel, rp["spallRunnel"]))
    t0 = rp["spallThreshold"]
    spall = smooth("spall", t0, t0 + 0.012, field)                    # the rim: a step, never a soft fade
    rim = nd("rim", "ND_subtract_float", F, in1=(F, smooth("rim_s", t0 - 0.03, t0, field)), in2=(F, spall))
    # the mud brick behind: three planar looks, blended by the normal (as the town's plaster is)
    Nn = nd("N", "ND_normal_vector3", V3, space=(S, "object"))
    Na = nd("Na", "ND_power_vector3FA", V3, in1=(V3, nd("Nabs", "ND_absval_vector3", V3, **{"in": (V3, Nn)})), in2=(F, 6.0))
    wx, wy, wz = outs("Nsep", "ND_separate3_vector3", V3, ["outx", "outy", "outz"], **{"in": (V3, Na)})
    wsum = add("wsum", wx, wy, wz)
    folder = os.path.join(MASTER, "town", "scans", "clay_block_wall").replace("\\", "/")
    tile = rp["brickTileM"]
    brick, bdisp = None, None
    for k, (a, b, wgt) in enumerate(((pz, py, wx), (px, pz, wy), (px, py, wz))):
        uv = nd(f"buv{k}", "ND_combine2_vector2", V2, in1=(F, a), in2=(F, b))
        uv = nd(f"buvs{k}", "ND_multiply_vector2FA", V2, in1=(V2, uv), in2=(F, 1.0 / tile))
        wn = nd(f"bw{k}", "ND_divide_float", F, in1=(F, wgt), in2=(F, wsum))
        img = K._prim(lay, mat.AppendChild(f"wp_bimg{k}"), "Shader")
        K._attr(img, "info:id", Sdf.ValueTypeNames.Token, "ND_image_color3", variability=Sdf.VariabilityUniform)
        fa = Sdf.AttributeSpec(img, "inputs:file", Sdf.ValueTypeNames.Asset)
        fa.default = Sdf.AssetPath(f"{folder}/clay_block_wall_diff_4k.jpg")
        fa.SetInfo("colorSpace", "srgb_texture")
        Sdf.AttributeSpec(img, "inputs:texcoord", V2).connectionPathList.Prepend(uv)
        Sdf.AttributeSpec(img, "outputs:out", C3)
        c = nd(f"bc{k}", "ND_multiply_color3FA", C3, in1=(C3, img.path.AppendProperty("outputs:out")), in2=(F, wn))
        brick = c if brick is None else nd(f"bsum{k}", "ND_add_color3", C3, in1=(C3, brick), in2=(C3, c))
        dimg = K._prim(lay, mat.AppendChild(f"wp_bdsp{k}"), "Shader")
        K._attr(dimg, "info:id", Sdf.ValueTypeNames.Token, "ND_image_float", variability=Sdf.VariabilityUniform)
        da = Sdf.AttributeSpec(dimg, "inputs:file", Sdf.ValueTypeNames.Asset)
        da.default = Sdf.AssetPath(f"{folder}/clay_block_wall_disp_4k.exr")
        da.SetInfo("colorSpace", "raw")
        Sdf.AttributeSpec(dimg, "inputs:texcoord", V2).connectionPathList.Prepend(uv)
        Sdf.AttributeSpec(dimg, "outputs:out", F)
        d = mul(f"bd{k}", dimg.path.AppendProperty("outputs:out"), wn)
        bdisp = d if bdisp is None else add(f"bdsum{k}", bdisp, d)
    # runnels as threads, cracks as thin lines in patches
    Pr = nd("Pr", "ND_multiply_vector3", V3, in1=(V3, P), in2=(V3, Gf.Vec3f(1 / 0.03, 1 / 0.7, 1 / 0.03)))
    thr = nd("thr", "ND_fractal3d_float", F, position=(V3, Pr), amplitude=(F, 1.0), octaves=(I, 3), lacunarity=(F, 2.0), diminish=(F, 0.5))
    thread = nd("thread", "ND_clamp_float", F, **{"in": (F, add("thr_a", mul("thr_m", thr, 1.2), 0.55))}, low=(F, 0.0), high=(F, 1.0))
    run = mul("run", runnel, thread)
    cn = fractal("crk", P, rp["crackScaleM"], 2, (4.4, 1.1, 9.9))
    cabs = nd("crk_abs", "ND_absval_float", F, **{"in": (F, cn)})
    crack = nd("crack_l", "ND_subtract_float", F, in1=(F, 1.0), in2=(F, smooth("crk_s", 0.0, rp["crackWidth"], cabs)))
    patch = smooth("crk_p", rp["crackPatch"][0], rp["crackPatch"][1], fractal("crk_patch", P, 1.6, 2, (2.2, 6.6, 0.7)))
    crack = mul("crack", crack, patch)
    dline = nd("dline", "ND_subtract_float", F, in1=(F, 1.0), in2=(F, smooth("dline_s", rp["dustLineM"][0], rp["dustLineM"][1], yw)))
    dustm = nd("dustm", "ND_clamp_float", F, **{"in": (F, add("dust_a", mul("dust_t", dust, 0.8), mul("dust_l", dline, 0.75)))},
               low=(F, 0.0), high=(F, 1.0))
    # colour: runnels darken, cracks darken, dust over, then the brick where the plaster is gone
    col = nd("c_run", "ND_mix_color3", C3, fg=(C3, nd("c_rund", "ND_multiply_color3", C3, in1=(C3, base_src), in2=(C3, Gf.Vec3f(*rp["runnelTint"])))),
             bg=(C3, base_src), mix=(F, run))
    col = nd("c_crk", "ND_mix_color3", C3, fg=(C3, nd("c_crkd", "ND_multiply_color3FA", C3, in1=(C3, col), in2=(F, rp["crackDarken"]))), bg=(C3, col), mix=(F, crack))
    col = nd("c_rim", "ND_mix_color3", C3, fg=(C3, nd("c_rimd", "ND_multiply_color3FA", C3, in1=(C3, col), in2=(F, 1.12))), bg=(C3, col), mix=(F, rim))
    col = nd("c_dust", "ND_mix_color3", C3, fg=(C3, Gf.Vec3f(*rp["dustColour"])), bg=(C3, col), mix=(F, mul("dust_k", dustm, 0.7)))
    bcol = nd("c_brickd", "ND_multiply_color3FA", C3, in1=(C3, brick), in2=(F, 0.9))
    col = nd("c_brick", "ND_mix_color3", C3, fg=(C3, bcol), bg=(C3, col), mix=(F, spall))
    disp = None
    if disp_src is not None:
        dsp = add("d_sum", disp_src,
                  mul("d_spall", spall, -rp["spallDepthM"]),
                  mul("d_brick", spall, nd("d_brk", "ND_multiply_float", F, in1=(F, bdisp), in2=(F, rp["brickReliefM"]))),
                  mul("d_run", run, -0.002), mul("d_crk", crack, -0.003))
        disp = nd("displacement", "ND_displacement_float", Sdf.ValueTypeNames.Token, displacement=(F, dsp), scale=(F, 1.0))
    return col, disp


def main(argv=None):
    from pxr import Usd, Sdf, Vt
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", default=MASTER)
    ap.add_argument("--version", default="v001")
    ap.add_argument("--only", nargs="*", default=[])
    ap.add_argument("--publish", action="store_true")
    a = ap.parse_args(argv)
    t0 = time.time()
    R = json.load(open(K.RECIPE))
    rp = R["plaster"]
    seed = int(R["seed"])
    out = os.path.join(a.master, "weathering", "out", "town", "plaster", a.version)
    if os.path.exists(os.path.join(out, "meta.json")):
        raise SystemExit(f"{out} is published already: take the next version")
    os.makedirs(out, exist_ok=True)
    st = Usd.Stage.Open(os.path.join(a.master, "town", "town.usd"))
    houses = st.GetPrimAtPath("/World/Town/Houses")
    path = os.path.join(out, "plaster.usda")
    if os.path.exists(path):
        os.remove(path)
    lay = Sdf.Layer.CreateNew(path)
    lay.defaultPrim = "World"
    lay.pseudoRoot.SetInfo("metersPerUnit", 1.0)
    lay.pseudoRoot.SetInfo("upAxis", "Y")
    stats = {}
    for h in houses.GetChildren():
        if a.only and h.GetName() not in a.only:
            continue
        shell = h.GetChild("shell")
        mat = h.GetPrimAtPath("Looks/plaster")
        if not shell or not mat:
            continue
        m = K.read_mesh(shell)
        m["P"] = np.array(shell.GetAttribute("points").Get(), float)       # the shell's own frame, as the material's object space
        w = shell_wear(m, rp, seed)
        for anc in shell.GetPath().GetPrefixes():
            if not lay.GetPrimAtPath(anc):
                K._prim(lay, anc, spec="over")
        sp = lay.GetPrimAtPath(shell.GetPath())
        for k in ("runnel", "dust"):
            K._attr(sp, f"primvars:weather_{k}", Sdf.ValueTypeNames.FloatArray, Vt.FloatArray.FromNumpy(w[k].astype(np.float32)), interp="vertex")
        surf_out = mat.GetAttribute("outputs:mtlx:surface").GetConnections()
        surf = st.GetPrimAtPath(surf_out[0].GetPrimPath())
        base_src = surf.GetAttribute("inputs:base_color").GetConnections()[0]
        disp_out = mat.GetAttribute("outputs:mtlx:displacement").GetConnections()
        disp_src = None
        if disp_out:
            dsh = st.GetPrimAtPath(disp_out[0].GetPrimPath())
            c = dsh.GetAttribute("inputs:displacement").GetConnections()
            disp_src = c[0] if c else None
        for anc in mat.GetPath().GetPrefixes():
            if not lay.GetPrimAtPath(anc):
                K._prim(lay, anc, spec="over")
        col, disp = plaster_nodes(lay, mat.GetPath(), base_src, disp_src, rp)
        s = K._prim(lay, surf.GetPath(), spec="over")
        at = Sdf.AttributeSpec(s, "inputs:base_color", Sdf.ValueTypeNames.Color3f)
        at.connectionPathList.ClearEditsAndMakeExplicit()
        at.connectionPathList.Prepend(col)
        if disp is not None:
            ms = lay.GetPrimAtPath(mat.GetPath())
            o = Sdf.AttributeSpec(ms, "outputs:mtlx:displacement", Sdf.ValueTypeNames.Token)
            o.connectionPathList.ClearEditsAndMakeExplicit()
            o.connectionPathList.Prepend(disp)
        stats[h.GetName()] = dict(points=len(m["P"]), runnelShare=round(float((w["runnel"] > 0.5).mean()), 4),
                                  dustShare=round(float((w["dust"] > 0.5).mean()), 4), displaced=disp is not None)
    lay.customLayerData = {"tat": {"what": "plaster wear over Mos Eisley's houses (weathering/plaster.py)", "version": a.version}}
    lay.Save()
    meta = dict(version=a.version, houses=len(stats), seconds=round(time.time() - t0, 1), recipe=rp, stats=stats,
                made=time.strftime("%Y-%m-%dT%H:%M:%S"))
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), indent=1)
    log(f"{len(stats)} houses in {meta['seconds']} s -> {path}")
    if a.publish:
        p = os.path.join(a.master, "weathering", "out", "town", "plaster.usda")
        text = (f'#usda 1.0\n(\n    doc = "weathering: plaster wear on Mos Eisley, {a.version} (weathering/plaster.py)"\n'
                f'    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n        @./plaster/{a.version}/plaster.usda@\n    ]\n)\n')
        with open(p + ".new", "w", newline="\n") as f:
            f.write(text)
        os.replace(p + ".new", p)
        log(f"published {p}")


if __name__ == "__main__":
    main()
