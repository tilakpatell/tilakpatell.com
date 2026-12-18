"""The strip's looks: the published ones of surfaces/surfaces.usda blended by the band weights.

strip_blend:  base colour = w_sand * sand' + w_mud * (sand * 0.55) + w_gravel * desert_pavement_fine
              + w_hard * desert_pavement, roughness likewise with 0.35 for the mud; sand' is the sand look
              with the wet mask (albedo x 0.7) and the disturbed mask (+8%).
mud_wet_sand: the mud look on its own (wash_sand_rippled, albedo x 0.55, roughness 0.35).
The looks' own MaterialX displacement is left off: the strip's displacement is real geometry.
The weights and masks are the strip meshes' primvars w_sand, w_mud, w_gravel, w_hard, wet, disturbed.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import config as C  # noqa: E402


def _copy_inputs(src, dst):
    from pxr import Sdf
    for a in src.GetAttributes():
        n = a.GetName()
        if not n.startswith("inputs:") or n == "inputs:texcoord" or not a.HasAuthoredValueOpinion() or a.HasAuthoredConnections():
            continue
        d = dst.CreateAttribute(n, a.GetTypeName())
        d.Set(a.Get())
        cs = a.GetColorSpace()
        if cs:
            d.SetColorSpace(cs)


def build(path, surfaces_usda=None, dust_extinction=40.0):
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade
    surfaces_usda = surfaces_usda or os.path.join(C.MASTER, "surfaces", "surfaces.usda")
    src = Usd.Stage.Open(surfaces_usda)
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    UsdGeom.Xform.Define(st, "/World")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    UsdGeom.Scope.Define(st, "/World/Looks")

    def shader(mat, name, nid):
        s = UsdShade.Shader.Define(st, mat.GetPath().AppendChild(name))
        s.CreateIdAttr(nid)
        return s

    def out(s, name, typ):
        return s.CreateOutput(name, typ)

    def connect(sh, inp, typ, other, outname):
        sh.CreateInput(inp, typ).ConnectToSource(other.ConnectableAPI(), outname)

    F, C3 = Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Color3f

    def base_nodes(mat):
        P = shader(mat, "P", "ND_position_vector3")
        P.CreateInput("space", Sdf.ValueTypeNames.String).Set("world")
        out(P, "out", Sdf.ValueTypeNames.Vector3f)
        sep = shader(mat, "Psep", "ND_separate3_vector3")
        connect(sep, "in", Sdf.ValueTypeNames.Vector3f, P, "out")
        out(sep, "outx", F), out(sep, "outz", F)
        north = shader(mat, "north", "ND_multiply_float")
        connect(north, "in1", F, sep, "outz")
        north.CreateInput("in2", F).Set(-1.0)
        out(north, "out", F)
        uv = shader(mat, "uv", "ND_combine2_vector2")
        connect(uv, "in1", F, sep, "outx")
        connect(uv, "in2", F, north, "out")
        out(uv, "out", Sdf.ValueTypeNames.Float2)
        return uv

    def hexes(mat, uv, key, look):
        sp = src.GetPrimAtPath("/World/Looks/" + look)
        res = {}
        for nm in ("albedo", "data"):
            s_src = UsdShade.Shader(src.GetPrimAtPath("/World/Looks/%s/%s" % (look, nm)))
            d = shader(mat, "%s_%s" % (nm, key), s_src.GetIdAttr().Get())
            _copy_inputs(s_src.GetPrim(), d.GetPrim())
            connect(d, "texcoord", Sdf.ValueTypeNames.Float2, uv, "out")
            out(d, "out", C3)
            res[nm] = d
        dsep = shader(mat, "dsep_%s" % key, "ND_separate3_color3")
        connect(dsep, "in", C3, res["data"], "out")
        out(dsep, "outg", F)
        res["rough"] = dsep
        return res

    def surface(mat, color_node, color_out, rough_node, rough_out, rough_const=None, coat=None):
        s = shader(mat, "surface", "ND_standard_surface_surfaceshader")
        s.CreateInput("base", F).Set(1.0)
        connect(s, "base_color", C3, color_node, color_out)
        s.CreateInput("specular", F).Set(1.0)
        s.CreateInput("specular_IOR", F).Set(1.55)
        if rough_const is not None:
            s.CreateInput("specular_roughness", F).Set(rough_const)
        else:
            connect(s, "specular_roughness", F, rough_node, rough_out)
        if coat is not None:                                  # a thin wet sheen: a clear coat, as a weight node or a number
            if isinstance(coat, tuple):
                connect(s, "coat", F, coat[0], coat[1])
            else:
                s.CreateInput("coat", F).Set(float(coat))
            s.CreateInput("coat_roughness", F).Set(0.12)
        so = s.CreateOutput("out", Sdf.ValueTypeNames.Token)
        mat.CreateSurfaceOutput("mtlx").ConnectToSource(so)

    # ---- the blend
    mat = UsdShade.Material.Define(st, "/World/Looks/strip_blend")
    uv = base_nodes(mat)
    hx = {k: hexes(mat, uv, k, look) for k, look in (("sand", C.LOOK_OF_BAND["sand"]), ("gravel", C.LOOK_OF_BAND["gravel"]),
                                                      ("hard", C.LOOK_OF_BAND["hardpan"]))}

    def prim_float(name):
        s = shader(mat, "pv_" + name, "ND_geompropvalue_float")
        s.CreateInput("geomprop", Sdf.ValueTypeNames.String).Set(name)
        out(s, "out", F)
        return s

    def fnode(nid, name, a, b, ac=None):
        """float op; a and b are (node, out) pairs or floats."""
        s = shader(mat, name, nid)
        for inp, v in (("in1", a), ("in2", b)):
            if isinstance(v, tuple):
                connect(s, inp, F, v[0], v[1])
            else:
                s.CreateInput(inp, F).Set(float(v))
        out(s, "out", F)
        return s

    def cnode(nid, name, a, b):
        s = shader(mat, name, nid)
        connect(s, "in1", C3, a, "out")
        if isinstance(b, tuple):
            connect(s, "in2", F if nid.endswith("FA") else C3, b[0], b[1])
        elif nid.endswith("FA"):
            s.CreateInput("in2", F).Set(float(b))
        out(s, "out", C3)
        return s

    w = {k: prim_float(k) for k in ("w_sand", "w_mud", "w_gravel", "w_hard", "wet", "disturbed")}
    fwet = fnode("ND_add_float", "fwet", (fnode("ND_multiply_float", "fwet_m", (w["wet"], "out"), -(1.0 - C.WET_ALBEDO)), "out"), 1.0)
    fdis = fnode("ND_add_float", "fdis", (fnode("ND_multiply_float", "fdis_m", (w["disturbed"], "out"), C.DISTURBED_LIGHTEN), "out"), 1.0)
    fs = fnode("ND_multiply_float", "fsand", (fwet, "out"), (fdis, "out"))
    a_s = cnode("ND_multiply_color3FA", "a_sand", hx["sand"]["albedo"], (fs, "out"))
    a_m = cnode("ND_multiply_color3FA", "a_mud", hx["sand"]["albedo"], C.MUD_ALBEDO)
    t1 = cnode("ND_multiply_color3FA", "t_sand", a_s, (w["w_sand"], "out"))
    t2 = cnode("ND_multiply_color3FA", "t_mud", a_m, (w["w_mud"], "out"))
    t3 = cnode("ND_multiply_color3FA", "t_gravel", hx["gravel"]["albedo"], (w["w_gravel"], "out"))
    t4 = cnode("ND_multiply_color3FA", "t_hard", hx["hard"]["albedo"], (w["w_hard"], "out"))
    s12 = cnode("ND_add_color3", "s12", t1, (t2, "out"))
    s123 = cnode("ND_add_color3", "s123", s12, (t3, "out"))
    sall = cnode("ND_add_color3", "albedo_blend", s123, (t4, "out"))
    r1 = fnode("ND_multiply_float", "r_sand", (hx["sand"]["rough"], "outg"), (w["w_sand"], "out"))
    r2 = fnode("ND_multiply_float", "r_mud", (w["w_mud"], "out"), C.MUD_ROUGHNESS)
    r3 = fnode("ND_multiply_float", "r_gravel", (hx["gravel"]["rough"], "outg"), (w["w_gravel"], "out"))
    r4 = fnode("ND_multiply_float", "r_hard", (hx["hard"]["rough"], "outg"), (w["w_hard"], "out"))
    r12 = fnode("ND_add_float", "r12", (r1, "out"), (r2, "out"))
    r123 = fnode("ND_add_float", "r123", (r12, "out"), (r3, "out"))
    rall = fnode("ND_add_float", "rough_blend", (r123, "out"), (r4, "out"))
    coat = fnode("ND_multiply_float", "coat_mud", (w["w_mud"], "out"), C.MUD_COAT)
    surface(mat, sall, "out", rall, "out", coat=(coat, "out"))

    # ---- the mud look on its own
    mud = UsdShade.Material.Define(st, "/World/Looks/mud_wet_sand")
    mat_save = mat
    mat = mud
    uv2 = base_nodes(mud)
    h2 = hexes(mud, uv2, "sand", C.LOOK_OF_BAND["sand"])
    am = cnode("ND_multiply_color3FA", "albedo_mud", h2["albedo"], C.MUD_ALBEDO)
    surface(mud, am, "out", None, None, rough_const=C.MUD_ROUGHNESS, coat=C.MUD_COAT)

    # ---- plain grey for the speeder proxy
    px = UsdShade.Material.Define(st, "/World/Looks/proxy_grey")
    ps = UsdShade.Shader.Define(st, "/World/Looks/proxy_grey/surface")
    ps.CreateIdAttr("UsdPreviewSurface")
    ps.CreateInput("diffuseColor", C3).Set(Gf.Vec3f(0.45, 0.45, 0.47))
    ps.CreateInput("roughness", F).Set(0.5)
    px.CreateSurfaceOutput().ConnectToSource(ps.CreateOutput("surface", Sdf.ValueTypeNames.Token))
    mg = UsdShade.Material.Define(st, "/World/Looks/metal_grey")      # the speeder: plain grey metal
    ms = UsdShade.Shader.Define(st, "/World/Looks/metal_grey/surface")
    ms.CreateIdAttr("ND_standard_surface_surfaceshader")
    ms.CreateInput("base", F).Set(0.8)
    ms.CreateInput("base_color", C3).Set(Gf.Vec3f(0.55, 0.56, 0.58))
    ms.CreateInput("metalness", F).Set(0.85)
    ms.CreateInput("specular_roughness", F).Set(0.35)
    mg.CreateSurfaceOutput("mtlx").ConnectToSource(ms.CreateOutput("out", Sdf.ValueTypeNames.Token))
    rc = UsdShade.Material.Define(st, "/World/Looks/robe_cloth")        # the cloth robe: plain linen, no texture
    rs = UsdShade.Shader.Define(st, "/World/Looks/robe_cloth/surface")
    rs.CreateIdAttr("ND_standard_surface_surfaceshader")
    rs.CreateInput("base", F).Set(1.0)
    rs.CreateInput("base_color", C3).Set(Gf.Vec3f(0.34, 0.25, 0.17))
    rs.CreateInput("specular_roughness", F).Set(0.85)
    rc.CreateSurfaceOutput("mtlx").ConnectToSource(rs.CreateOutput("out", Sdf.ValueTypeNames.Token))

    # the dust: a participating medium (Henyey-Greenstein scatter, light sand colour); the VDB's density field
    # multiplies this extinction (per metre), so the extinction is the density gain
    dv = UsdShade.Material.Define(st, "/World/Looks/dust_volume")
    vd = UsdShade.Shader.Define(st, "/World/Looks/dust_volume/vdf")
    vd.CreateIdAttr("ND_anisotropic_vdf")
    vd.CreateInput("albedo", C3).Set(Gf.Vec3f(0.82, 0.70, 0.52))
    vd.CreateInput("extinction", C3).Set(Gf.Vec3f(dust_extinction, dust_extinction, dust_extinction))
    vd.CreateInput("anisotropy", F).Set(0.3)
    vd.CreateOutput("out", Sdf.ValueTypeNames.Token)
    vs = UsdShade.Shader.Define(st, "/World/Looks/dust_volume/volume")
    vs.CreateIdAttr("ND_volume")
    vs.CreateInput("vdf", Sdf.ValueTypeNames.Token).ConnectToSource(vd.ConnectableAPI(), "out")
    dv.CreateVolumeOutput("mtlx").ConnectToSource(vs.CreateOutput("out", Sdf.ValueTypeNames.Token))
    st.GetRootLayer().Save()
    return path
