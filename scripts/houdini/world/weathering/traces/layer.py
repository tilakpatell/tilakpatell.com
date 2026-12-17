"""The USD layer that lays the traces over a clean ground: overs only.

    text = usda(mesh, material, files, near_box, bound)

It edits the clean material in place, in this layer only, so taking the
layer away gives back the clean ground. The clean material must have the
shape the surfaces builder gives every ground (`surfaces/ground/*`,
`surfaces/surfaces.usda`): shaders `albedo` (colour), `dsep` (outr the
displacement in metres, outg the roughness), `surface` (standard surface)
and `displacement`. Into that it wires:

    A = (h, flatten, rmul, mul)    C = (r, g, b, a) premultiplied
    displacement = clean * (1 - flatten) + h
    roughness    = clean * rmul
    base colour  = clean * mul * (1 - a) + C.rgb

from two pairs of maps: `far` over the whole patch in the mesh's own `st`,
and `near` (finer) over a box in front of the camera, where a one-texel map
read with constant edges says whether `st` is inside the box. Every map is
raw (linear) data. The mesh's displacement bound grows by the deepest trace.
"""


def _sh(name, mid, inputs, outputs):
    lines = [f'            def Shader "{name}"', "            {", f'                uniform token info:id = "{mid}"']
    lines += [f"                {i}" for i in inputs]
    lines += [f"                {o}" for o in outputs]
    lines.append("            }")
    return "\n".join(lines)


def usda(mesh, material, files, near_box=None, bound=None, doc=""):
    """mesh, material: prim paths. files: {"farA", "farC", ["nearA", "nearC", "cover"]}
    as paths. near_box: (u0, v0, u1, v1) in the mesh's st. bound: the new
    displacement bound in metres."""
    M = material
    s = []
    s.append(_sh("tr_st", "ND_geompropvalue_vector2", ['string inputs:geomprop = "st"'], ["float2 outputs:out"]))

    def img(name, f, uv, address):
        return _sh(name, "ND_image_color4", [
            f'asset inputs:file = @{f}@ (\n                    colorSpace = "raw"\n                )',
            f"float2 inputs:texcoord.connect = <{M}/{uv}.outputs:out>",
            f'string inputs:uaddressmode = "{address}"', f'string inputs:vaddressmode = "{address}"',
            'string inputs:filtertype = "linear"'], ["color4f outputs:out"])

    s.append(img("tr_farA", files["farA"], "tr_st", "clamp"))
    s.append(img("tr_farC", files["farC"], "tr_st", "clamp"))
    A, C = "tr_farA", "tr_farC"
    if near_box:
        u0, v0, u1, v1 = near_box
        s.append(_sh("tr_nuv0", "ND_subtract_vector2", [f"float2 inputs:in1.connect = <{M}/tr_st.outputs:out>",
                                                       f"float2 inputs:in2 = ({u0:.9f}, {v0:.9f})"], ["float2 outputs:out"]))
        s.append(_sh("tr_nuv", "ND_divide_vector2", [f"float2 inputs:in1.connect = <{M}/tr_nuv0.outputs:out>",
                                                     f"float2 inputs:in2 = ({u1 - u0:.9f}, {v1 - v0:.9f})"], ["float2 outputs:out"]))
        s.append(img("tr_nearA", files["nearA"], "tr_nuv", "constant"))
        s.append(img("tr_nearC", files["nearC"], "tr_nuv", "constant"))
        s.append(_sh("tr_cover", "ND_image_float", [
            f'asset inputs:file = @{files["cover"]}@ (\n                    colorSpace = "raw"\n                )',
            f"float2 inputs:texcoord.connect = <{M}/tr_nuv.outputs:out>",
            'string inputs:uaddressmode = "constant"', 'string inputs:vaddressmode = "constant"',
            'string inputs:filtertype = "closest"'], ["float outputs:out"]))
        for name, near, far in (("tr_A", "tr_nearA", "tr_farA"), ("tr_C", "tr_nearC", "tr_farC")):
            s.append(_sh(name, "ND_mix_color4", [f"color4f inputs:fg.connect = <{M}/{near}.outputs:out>",
                                                 f"color4f inputs:bg.connect = <{M}/{far}.outputs:out>",
                                                 f"float inputs:mix.connect = <{M}/tr_cover.outputs:out>"],
                         ["color4f outputs:out"]))
        A, C = "tr_A", "tr_C"
    for name, src in (("tr_Asep", A), ("tr_Csep", C)):
        s.append(_sh(name, "ND_separate4_color4", [f"color4f inputs:in.connect = <{M}/{src}.outputs:out>"],
                     ["float outputs:outr", "float outputs:outg", "float outputs:outb", "float outputs:outa"]))
    # displacement = clean * (1 - flatten) + h
    s.append(_sh("tr_keep", "ND_subtract_float", ["float inputs:in1 = 1",
                                                  f"float inputs:in2.connect = <{M}/tr_Asep.outputs:outg>"], ["float outputs:out"]))
    s.append(_sh("tr_kept", "ND_multiply_float", [f"float inputs:in1.connect = <{M}/dsep.outputs:outr>",
                                                  f"float inputs:in2.connect = <{M}/tr_keep.outputs:out>"], ["float outputs:out"]))
    s.append(_sh("tr_disp", "ND_add_float", [f"float inputs:in1.connect = <{M}/tr_kept.outputs:out>",
                                             f"float inputs:in2.connect = <{M}/tr_Asep.outputs:outr>"], ["float outputs:out"]))
    # roughness = clean * rmul
    s.append(_sh("tr_rough", "ND_multiply_float", [f"float inputs:in1.connect = <{M}/dsep.outputs:outg>",
                                                   f"float inputs:in2.connect = <{M}/tr_Asep.outputs:outb>"], ["float outputs:out"]))
    # colour = clean * mul * (1 - a) + C.rgb
    s.append(_sh("tr_inva", "ND_subtract_float", ["float inputs:in1 = 1",
                                                  f"float inputs:in2.connect = <{M}/tr_Csep.outputs:outa>"], ["float outputs:out"]))
    s.append(_sh("tr_k", "ND_multiply_float", [f"float inputs:in1.connect = <{M}/tr_Asep.outputs:outa>",
                                               f"float inputs:in2.connect = <{M}/tr_inva.outputs:out>"], ["float outputs:out"]))
    s.append(_sh("tr_kc", "ND_multiply_color3FA", [f"color3f inputs:in1.connect = <{M}/albedo.outputs:out>",
                                                   f"float inputs:in2.connect = <{M}/tr_k.outputs:out>"], ["color3f outputs:out"]))
    s.append(_sh("tr_over", "ND_combine3_color3", [f"float inputs:in1.connect = <{M}/tr_Csep.outputs:outr>",
                                                   f"float inputs:in2.connect = <{M}/tr_Csep.outputs:outg>",
                                                   f"float inputs:in3.connect = <{M}/tr_Csep.outputs:outb>"], ["color3f outputs:out"]))
    s.append(_sh("tr_base", "ND_add_color3", [f"color3f inputs:in1.connect = <{M}/tr_kc.outputs:out>",
                                              f"color3f inputs:in2.connect = <{M}/tr_over.outputs:out>"], ["color3f outputs:out"]))
    rewire = "\n".join([
        '            over "displacement"', "            {",
        f"                float inputs:displacement.connect = <{M}/tr_disp.outputs:out>", "            }",
        '            over "surface"', "            {",
        f"                color3f inputs:base_color.connect = <{M}/tr_base.outputs:out>",
        f"                float inputs:specular_roughness.connect = <{M}/tr_rough.outputs:out>", "            }",
    ])

    def tree(entries):
        """One `over` per prim: the material's and the mesh's paths share
        /World, and a layer may hold each root prim only once. Bodies come
        already indented for their depth."""
        root = {}
        for path, body in entries:
            node = root
            for part in path.strip("/").split("/"):
                node = node.setdefault(part, {})
            node.setdefault("", []).append(body)

        def emit(node, pad):
            out = []
            for name, child in node.items():
                if name == "":
                    continue
                out.append(f'{pad}over "{name}"')
                out.append(f"{pad}{{")
                out += emit(child, pad + "    ")
                out += child.get("", [])
                out.append(f"{pad}}}")
            return out
        return "\n".join(emit(root, ""))

    mat_body = "\n\n".join(s) + "\n\n" + rewire
    mesh_body = f"            float primvars:karma:object:displacebound = {bound:.5f}" if bound else ""
    entries = [(M, mat_body)] + ([(mesh, mesh_body)] if mesh_body else [])
    text = ["#usda 1.0", "(", f'    doc = """{doc}"""', "    metersPerUnit = 1", '    upAxis = "Y"', ")", "",
            tree(entries)]
    return "\n".join(text) + "\n"
