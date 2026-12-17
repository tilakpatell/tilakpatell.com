"""Measure models against their true size: bounds, the axis they are held to, and texels a metre.

Run inside Blender (5.2):

    blender -b --python audit.py -- --models <dir of .glb> --map <map.json> --sizes <planet/sizes.json> --out <audit.json>

`map.json` names, for each model file's stem, the row of `sizes.json` it is held to
and the measure to compare: {"vaporator": {"row": "machines/moisture_vaporator",
"measure": "height"}}. A stem with no row is reported as "no stated size", which
does not pass (PLAN.md, "Scale"). A built thing passes within 5% of the row's
number, or inside its `range` where it has one.
"""

import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--models", required=True)
    p.add_argument("--map", required=True)
    p.add_argument("--sizes", required=True)
    p.add_argument("--out", required=True)
    return p.parse_args(argv)


def measure(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    surf = uv_area_px = 0.0
    tris = 0
    biggest = 0
    for o in meshes:
        mw = o.matrix_world
        for v in o.data.vertices:
            p = mw @ v.co
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
        me = o.data
        tris += sum(len(p.vertices) - 2 for p in me.polygons)
        side = 0
        for slot in o.material_slots:
            m = slot.material
            if m and m.node_tree:
                for n in m.node_tree.nodes:
                    if n.bl_idname == "ShaderNodeTexImage" and n.image:
                        side = max(side, n.image.size[0])
        biggest = max(biggest, side)
        if not me.uv_layers or not side:
            continue
        uv = me.uv_layers.active.data
        sc = mw.to_scale()
        k = abs(sc[0] * sc[1] * sc[2]) ** (2 / 3)
        for p in me.polygons:
            li = list(p.loop_indices)
            a = uv[li[0]].uv
            for i in range(1, len(li) - 1):
                b, c = uv[li[i]].uv, uv[li[i + 1]].uv
                uv_area_px += abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2 * side * side
            surf += p.area * k
    size = hi - lo
    # Blender's import is z up: width x, depth y, height z
    return {"width": round(size.x, 3), "depth": round(size.y, 3), "height": round(size.z, 3),
            "length": round(max(size.x, size.y), 3), "diameter": round(max(size.x, size.y), 3),
            "triangles": tris, "texture_px": biggest,
            "texels_per_metre": int(round(math.sqrt(uv_area_px / surf))) if surf else 0}


def main():
    a = parse()
    with open(a.map) as f:
        mapping = json.load(f)
    with open(a.sizes, encoding="utf-8") as f:
        sizes = json.load(f)
    out = {}
    for fn in sorted(os.listdir(a.models)):
        if not fn.endswith(".glb"):
            continue
        stem = fn.split(".")[0]
        m = measure(os.path.join(a.models, fn))
        rule = mapping.get(stem, {})
        row = None
        if rule.get("row"):
            row = sizes
            for k in rule["row"].split("/"):
                row = row[k]
        res = {"measured": m, "row": rule.get("row"), "note": rule.get("note", "")}
        if row is None or rule.get("measure") not in row:
            res["verdict"] = "no stated size"
        else:
            want = row[rule["measure"]]
            got = m[rule["measure"]]
            lo, hi = row["range"] if "range" in row else (want * 0.95, want * 1.05)
            res.update(true=want, compared=rule["measure"], ratio=round(got / want, 3),
                       verdict="within" if lo <= got <= hi else f"wrong: {got:.2f} m against {want} m")
        out[stem] = res
        print(f"{stem:12s} {res['verdict']:40s} {m['width']:.2f} x {m['depth']:.2f} x {m['height']:.2f} m, {m['triangles']} tris, {m['texture_px']} px, {m['texels_per_metre']} texels/m")
    with open(a.out, "w") as f:
        json.dump(out, f, indent=1)


main()
