"""A made thing at its true size, worn by sun, sand and hands: the hard-surface finish.

Run inside Blender (5.2):

    blender -b -t 5 --python dress.py -- --source <scene.gltf|.glb|.blend|.fbx>
        --out <model dir> --name <name> --height <m> | --length <m>
        [--yaw <deg>] [--paint 0.72,0.71,0.68] [--metal 0.42,0.4,0.38]
        [--keep-colour] [--bake 8192]

1. The source is read and joined by material, set on the site's frame
   (feet on the ground, middle of the footprint at the origin, front to +z)
   and scaled to its true height or length (`planet/sizes.json`).
2. Every material becomes painted metal worn by cause, on top of the
   source's own colour when it has one (`--keep-colour`), else `--paint`:
   - the paint wears through to bare metal on edges and corners, most in the
     sandblasted half metre above the ground, where it is also dulled;
   - streaks run down under every ledge, pipe and vent: dirt and rust washed
     by dew, stronger where the part above shelters it;
   - dust lies in corners and on what faces up; tops are bleached;
   - the surface is dented a little (bump), never perfectly flat.
3. Out: `work/dressed.blend` (the worn model, for turntable.py and finish),
   and with `--bake N` its maps baked onto a fresh atlas at N px, a
   `<name>.usda` and `<name>.gltf` (the clean source for the web).
"""

import argparse
import math
import os
import sys

import bpy
import mathutils


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--source", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--name", required=True)
    p.add_argument("--height", type=float, default=0)
    p.add_argument("--length", type=float, default=0)
    p.add_argument("--yaw", type=float, default=0)
    p.add_argument("--paint", default="0.70,0.69,0.66")
    p.add_argument("--metal", default="0.40,0.38,0.36")
    p.add_argument("--keep-colour", action="store_true")
    p.add_argument("--bake", type=int, default=0)
    return p.parse_args(argv)


def rgb(s):
    return tuple(float(v) for v in s.split(",")) + (1.0,)


def read(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".gltf", ".glb"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".blend":
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            dst.objects = src.objects
        for o in dst.objects:
            if o is not None:
                bpy.context.scene.collection.objects.link(o)
    elif ext in (".usd", ".usda", ".usdc"):
        bpy.ops.wm.usd_import(filepath=path)
    else:
        raise SystemExit(f"cannot read {path}")
    return [o for o in bpy.data.objects if o.type == "MESH"]


def bounds(objs):
    lo = mathutils.Vector((math.inf,) * 3)
    hi = -lo
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            lo = mathutils.Vector(map(min, lo, w))
            hi = mathutils.Vector(map(max, hi, w))
    return lo, hi


def to_frame(objs, height, length, yaw):
    """Apply every transform, scale to the true size, feet on the ground."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in bpy.data.objects:
        if o.type == "EMPTY":
            o.select_set(False)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    lo, hi = bounds(objs)
    size = hi - lo
    s = 1.0
    if height:
        s = height / size.z
    elif length:
        s = length / max(size.x, size.y)
    pivot = mathutils.Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    m = mathutils.Matrix.Rotation(math.radians(yaw), 4, "Z") @ mathutils.Matrix.Scale(s, 4) @ mathutils.Matrix.Translation(-pivot)
    for o in objs:
        o.data.transform(m)
        o.data.update()
    bpy.context.view_layer.update()
    lo, hi = bounds(objs)
    print(f"true size: {hi.x - lo.x:.3f} x {hi.y - lo.y:.3f} m, {hi.z - lo.z:.3f} m tall (scaled by {s:.4f})")
    return s


class N:
    def __init__(self, mat):
        self.nt = mat.node_tree
        self.n, self.l = self.nt.nodes, self.nt.links

    def node(self, kind, **kw):
        x = self.n.new(kind)
        for k, v in kw.items():
            if k.startswith("_"):
                setattr(x, k[1:], v)
            else:
                self.put(x.inputs[k], v)
        return x

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.l.new(v, sock)
        else:
            sock.default_value = v

    def op(self, kind, a, b=0.0, clamp=False):
        m = self.n.new("ShaderNodeMath")
        m.operation = kind
        m.use_clamp = clamp
        self.put(m.inputs[0], a)
        self.put(m.inputs[1], b)
        return m.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        m = self.n.new("ShaderNodeMix")
        m.data_type = "RGBA"
        m.blend_type = blend
        self.put(m.inputs["Factor"], fac)
        self.put(m.inputs[6], a)
        self.put(m.inputs[7], b)
        return m.outputs[2]

    def ramp(self, v, lo, hi):
        r = self.n.new("ShaderNodeMapRange")
        self.put(r.inputs["Value"], v)
        r.inputs["From Min"].default_value = lo
        r.inputs["From Max"].default_value = hi
        return r.outputs[0]


def wear(mat, a, scale):
    """Replace the material's surface with its paint, worn by cause."""
    nt = mat.node_tree
    nd = N(mat)
    bsdf = next((x for x in nt.nodes if x.bl_idname == "ShaderNodeBsdfPrincipled"), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    out = next(x for x in nt.nodes if x.bl_idname == "ShaderNodeOutputMaterial")
    nt.links.new(bsdf.outputs[0], out.inputs["Surface"])
    base_in = bsdf.inputs["Base Color"]
    if a.keep_colour and base_in.links:
        paint = base_in.links[0].from_socket
    elif a.keep_colour:
        paint = tuple(base_in.default_value)
    else:
        paint = rgb(a.paint)
    for l in list(base_in.links):
        nt.links.remove(l)
    tc = nd.node("ShaderNodeTexCoord")
    obj = tc.outputs["Object"]
    sep = nd.node("ShaderNodeSeparateXYZ")
    nd.put(sep.inputs[0], obj)
    z = sep.outputs["Z"]
    geo = nd.node("ShaderNodeNewGeometry")
    nsep = nd.node("ShaderNodeSeparateXYZ")
    nd.put(nsep.inputs[0], geo.outputs["Normal"])
    up = nd.op("POWER", nd.op("MAXIMUM", nsep.outputs["Z"], 0.0), 4.0)
    # sandblast: 1 at the ground, 0 by half a metre
    blast = nd.op("POWER", nd.op("SUBTRACT", 1.0, nd.op("DIVIDE", z, 0.55, clamp=True), clamp=True), 0.8)
    # edges: pointiness is curvature (Cycles), sharpened
    edge = nd.ramp(geo.outputs["Pointiness"], 0.52, 0.62)
    chipn = nd.node("ShaderNodeTexNoise", Scale=38.0, Detail=10.0, Roughness=0.7)
    nd.put(chipn.inputs["Vector"], obj)
    chip_noise = nd.ramp(chipn.outputs["Fac"], 0.35, 0.75)
    worn = nd.op("MULTIPLY", nd.op("ADD", edge, nd.op("MULTIPLY", blast, 0.55)), chip_noise)
    worn = nd.ramp(worn, 0.35, 0.6)
    # streaks: noise stretched down the object, under what shelters it
    mp = nd.node("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (22.0, 22.0, 0.9)
    nd.put(mp.inputs["Vector"], obj)
    sn = nd.node("ShaderNodeTexNoise", Scale=4.0, Detail=8.0, Roughness=0.65)
    nd.put(sn.inputs["Vector"], mp.outputs["Vector"])
    ao = nd.node("ShaderNodeAmbientOcclusion", Distance=0.25 * scale)
    ao.samples = 16
    shelter = nd.op("SUBTRACT", 1.0, ao.outputs["AO"], clamp=True)
    side = nd.op("SUBTRACT", 1.0, nd.op("ABSOLUTE", nsep.outputs["Z"]), clamp=True)
    streak = nd.op("MULTIPLY", nd.ramp(sn.outputs["Fac"], 0.45, 0.7), nd.op("ADD", 0.4, nd.op("MULTIPLY", shelter, 2.5)))
    streak = nd.op("MULTIPLY", streak, side, clamp=True)
    # dust: corners and tops, patchy
    dn = nd.node("ShaderNodeTexNoise", Scale=6.0, Detail=10.0, Roughness=0.6)
    nd.put(dn.inputs["Vector"], obj)
    dust = nd.op("MAXIMUM", nd.op("POWER", shelter, 1.3), nd.op("MULTIPLY", up, nd.ramp(dn.outputs["Fac"], 0.42, 0.62)))
    dust = nd.op("MULTIPLY", dust, 0.75, clamp=True)
    grime = nd.node("ShaderNodeTexNoise", Scale=2.5, Detail=6.0, Roughness=0.55)
    nd.put(grime.inputs["Vector"], obj)

    metal_c = rgb(a.metal)
    rust_c = (0.32, 0.17, 0.09, 1)
    dirt_c = (0.36, 0.29, 0.22, 1)
    dust_c = (0.66, 0.55, 0.43, 1)
    # paint that has stood in the sun for years: greyed, then grimed in patches
    aged = nd.mix(1.0, paint, (0.84, 0.81, 0.76, 1), blend="MULTIPLY")
    col = nd.mix(nd.op("MULTIPLY", nd.ramp(grime.outputs["Fac"], 0.35, 0.72), 0.45), aged, dirt_c)
    # sand-coloured grime climbing from the ground
    col = nd.mix(nd.op("MULTIPLY", blast, 0.55), col, (0.6, 0.48, 0.36, 1))
    hsv = nd.node("ShaderNodeHueSaturation")
    nd.put(hsv.inputs["Color"], col)
    nd.put(hsv.inputs["Value"], nd.op("ADD", 1.0, nd.op("MULTIPLY", up, 0.07)))
    nd.put(hsv.inputs["Saturation"], nd.op("SUBTRACT", 1.0, nd.op("ADD", nd.op("MULTIPLY", up, 0.3), nd.op("MULTIPLY", blast, 0.25))))
    col = hsv.outputs["Color"]
    col = nd.mix(nd.op("MULTIPLY", streak, 0.9, clamp=True), col, nd.mix(0.5, rust_c, dirt_c))
    bare = nd.mix(nd.ramp(chipn.outputs["Fac"], 0.55, 0.7), metal_c, rust_c)
    col = nd.mix(worn, col, bare)
    col = nd.mix(dust, col, dust_c)
    nd.put(base_in, col)
    nd.put(bsdf.inputs["Metallic"], nd.op("MULTIPLY", worn, nd.op("SUBTRACT", 1.0, dust, clamp=True)))
    rough = nd.op("ADD", 0.48, nd.op("MULTIPLY", dust, 0.4))
    rough = nd.op("ADD", rough, nd.op("MULTIPLY", streak, 0.1))
    rough = nd.op("SUBTRACT", rough, nd.op("MULTIPLY", nd.op("MULTIPLY", worn, blast), 0.2), clamp=True)
    nd.put(bsdf.inputs["Roughness"], rough)
    for l in list(bsdf.inputs["Roughness"].links)[:-1]:
        nt.links.remove(l)
    # dents and pitting: a bump, never perfectly flat
    dents = nd.node("ShaderNodeTexNoise", Scale=1.6, Detail=2.0, Roughness=0.4)
    nd.put(dents.inputs["Vector"], obj)
    pits = nd.node("ShaderNodeTexNoise", Scale=180.0, Detail=4.0, Roughness=0.7)
    nd.put(pits.inputs["Vector"], obj)
    h = nd.op("ADD", nd.op("MULTIPLY", dents.outputs["Fac"], 1.0), nd.op("MULTIPLY", pits.outputs["Fac"], nd.op("ADD", 0.05, nd.op("MULTIPLY", blast, 0.25))))
    bump = nd.node("ShaderNodeBump", Strength=0.35, Distance=0.004 * scale)
    nd.put(bump.inputs["Height"], h)
    old_n = bsdf.inputs["Normal"].links[0].from_socket if bsdf.inputs["Normal"].links else None
    if old_n is not None:
        nd.put(bump.inputs["Normal"], old_n)
    nd.put(bsdf.inputs["Normal"], bump.outputs["Normal"])


def main():
    a = parse()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = read(a.source)
    s = to_frame(objs, a.height, a.length, a.yaw)
    lo, hi = bounds(objs)
    scale = max(hi - lo) / 4.0
    for mat in {m for o in objs for m in o.data.materials if m}:
        mat.use_nodes = True
        wear(mat, a, scale)
    for o in objs:
        for poly in o.data.polygons:
            poly.use_smooth = True
    os.makedirs(os.path.join(a.out, "work"), exist_ok=True)
    path = os.path.join(a.out, "work", "dressed.blend")
    bpy.ops.wm.save_as_mainfile(filepath=path)
    print("dressed:", path)


main()
