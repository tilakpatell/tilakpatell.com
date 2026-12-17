"""A model on the canyon's ground, at its true size, beside a 1.8 m person.

Run inside Blender (5.2):

    blender -b -t 5 --python turntable.py -- --model <file.glb|.usd|.blend> --out <dir>
        [--views whole,near,top] [--turns 0,90,180,270] [--size 960x540]
        [--samples 128] [--light morning|noon|sunset] [--suns <suns.json>]
        [--ground <scan folder>] [--ground-metres 2] [--no-person]

The model's own frame is the site's: metres, y up (Blender's z after import),
its feet at the ground line, its lowest point at -sink, its front to +z
(Blender's -y). Nothing is moved or scaled here: a model that stands wrong in
these frames is wrong in its file.

Views:
  whole  the model and the person, framed together, 35 mm, eye a little high
  near   one metre from the model's surface at 1.2 m up (or mid-height), 50 mm
  top    from 60 degrees up, 35 mm, for piles and things lying flat

The light is the weather lane's (`sky/build-quick/<light>/suns.json`): two
suns at their elevations, azimuths and lux, and a sky whose on-level lux is
the sky's share. The sky's colour is Blender's own sky model, a stand-in
until the weather lane's dome is read here.
"""

import argparse
import json
import math
import os
import sys

import bpy
import mathutils

SHARED = r"C:\Users\tilak\tatooine-master"
GROUND_DEFAULT = r"C:\Users\tilak\houdini-terrain\scans\dense_sand"


def args_after_dashes():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--model", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--name", default=None)
    p.add_argument("--views", default="whole,near")
    p.add_argument("--turns", default="35")
    p.add_argument("--size", default="960x540")
    p.add_argument("--samples", type=int, default=128)
    p.add_argument("--light", default="morning")
    p.add_argument("--suns", default=None)
    p.add_argument("--ground", default=GROUND_DEFAULT)
    p.add_argument("--ground-metres", type=float, default=2.0)
    p.add_argument("--no-person", action="store_true")
    p.add_argument("--near-height", type=float, default=None)
    p.add_argument("--sink", type=float, default=None, help="metres into the ground; by default meta.json's `sink`")
    p.add_argument("--exposure", type=float, default=None, help="stops; by default set so the suns read as a camera metered for them would")
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_model(path):
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext in (".usd", ".usda", ".usdc", ".usdz"):
        bpy.ops.wm.usd_import(filepath=path)
    elif ext == ".blend":
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            dst.objects = src.objects
        for o in dst.objects:
            if o is not None:
                bpy.context.scene.collection.objects.link(o)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=path, forward_axis="NEGATIVE_Z", up_axis="Y")  # Houdini's frame
        for o in bpy.context.selected_objects:
            if o.type == "MESH" and not o.data.materials:
                o.data.materials.append(grey("clay", 0.22, 0.85))
            if o.type == "MESH":
                for poly in o.data.polygons:
                    poly.use_smooth = True
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    else:
        raise SystemExit(f"cannot read {path}")
    return [o for o in bpy.data.objects if o not in before]


def bounds(objs):
    lo = mathutils.Vector((math.inf,) * 3)
    hi = mathutils.Vector((-math.inf,) * 3)
    deps = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        for c in ev.bound_box:
            w = ev.matrix_world @ mathutils.Vector(c)
            lo = mathutils.Vector(map(min, lo, w))
            hi = mathutils.Vector(map(max, hi, w))
    return lo, hi


def grey(name, value=0.35, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (value, value, value, 1)
    b.inputs["Roughness"].default_value = rough
    return m


def person(at_x, at_y):
    """A plain 1.8 m figure: a yardstick, not a character."""
    mat = grey("person", 0.18, 0.7)
    parts = []

    def capsule(x, y, z0, z1, r):
        h = z1 - z0
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=max(h - 2 * r, 0.001), location=(x, y, (z0 + z1) / 2), vertices=24)
        parts.append(bpy.context.object)
        for z in (z0 + r, z1 - r):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=24, ring_count=12)
            parts.append(bpy.context.object)

    capsule(at_x - 0.1, at_y, 0.0, 0.9, 0.075)  # legs
    capsule(at_x + 0.1, at_y, 0.0, 0.9, 0.075)
    capsule(at_x, at_y, 0.85, 1.5, 0.17)  # body
    capsule(at_x - 0.24, at_y, 0.82, 1.45, 0.05)  # arms
    capsule(at_x + 0.24, at_y, 0.82, 1.45, 0.05)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, location=(at_x, at_y, 1.69), segments=32, ring_count=16)  # head, top at 1.80
    parts.append(bpy.context.object)
    for p in parts:
        p.data.materials.append(mat)
        p["is_person"] = True
    return parts


def image(path, colour):
    img = bpy.data.images.load(path, check_existing=True)
    if not colour:
        img.colorspace_settings.name = "Non-Color"
    return img


def ground(folder, metres):
    """A scan folder (diff, rough, nor_gl, disp) or one of the surfaces lane's
    (`surface.json`: tileM, albedo, rough, height in metres)."""
    spec = os.path.join(folder, "surface.json")
    if os.path.exists(spec):
        with open(spec) as f:
            s = json.load(f)
        return surface_ground(folder, s)
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
    g = bpy.context.object
    g.name = "ground"
    m = bpy.data.materials.new("ground")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    s = 1.0 / metres
    mp.inputs["Scale"].default_value = (s, s, s)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def tex(file, colour):
        p = os.path.join(folder, file)
        if not os.path.exists(p):
            return None
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image(p, colour)
        nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t

    d = tex("diff.jpg", True)
    if d:
        nt.links.new(d.outputs["Color"], b.inputs["Base Color"])
    r = tex("rough.jpg", False)
    if r:
        nt.links.new(r.outputs["Color"], b.inputs["Roughness"])
    n = tex("nor_gl.jpg", False)
    if n:
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(n.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    h = tex("disp.png", False)
    if h:
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = 0.01
        nt.links.new(h.outputs["Color"], bump.inputs["Height"])
        if n:
            nt.links.new(nm.outputs["Normal"], bump.inputs["Normal"])
        nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    g.data.materials.append(m)
    return g


def surface_ground(folder, s):
    """Tatooine's own ground from the surfaces lane: its albedo, roughness and
    height (metres) on a tile of `tileM`, the height as bump of its true depth."""
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
    g = bpy.context.object
    g.name = "ground"
    m = bpy.data.materials.new("ground")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    k = 1.0 / float(s.get("tileM", 2.0))
    mp.inputs["Scale"].default_value = (k, k, k)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def tex(file, colour):
        p = os.path.join(folder, file)
        if not file or not os.path.exists(p):
            return None
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image(p, colour)
        nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t

    d = tex(s.get("albedo", {}).get("file", "albedo.png"), True)
    if d:
        nt.links.new(d.outputs["Color"], b.inputs["Base Color"])
    r = tex(s.get("rough", {}).get("file", "rough.png"), False)
    if r:
        nt.links.new(r.outputs["Color"], b.inputs["Roughness"])
    hs = s.get("height", {})
    h = tex(hs.get("file", "height.png"), False)
    if h:
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = float(hs.get("maxM", 0.01)) - float(hs.get("minM", 0.0))
        nt.links.new(h.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    g.data.materials.append(m)
    print(f"ground: {s.get('name', folder)}, a tile of {1 / k:g} m")
    return g


def light(setting, suns_path):
    path = suns_path or os.path.join(SHARED, "sky", "build-quick", setting, "suns.json")
    with open(path) as f:
        data = json.load(f)
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    sky = nt.nodes.new("ShaderNodeTexSky")
    first = data["suns"][0]
    for kind in ("MULTIPLE_SCATTERING", "NISHITA", "HOSEK_WILKIE"):
        try:
            sky.sky_type = kind
            break
        except TypeError:
            continue
    if hasattr(sky, "sun_disc"):
        sky.sun_disc = False
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(first["elevationDeg"])
        sky.sun_rotation = math.radians(90 - first["azimuthDeg"])
    for dust in ("aerosol_density", "dust_density"):
        if hasattr(sky, dust):
            setattr(sky, dust, 1.0 + 4.0 * data.get("aod550", 0.2))
            break
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    # Blender's sun 'strength' is irradiance in W/m2; 683 lm/W at 555 nm is the
    # photometric link. The sky is scaled to its on-level share of the light.
    lux_per_watt = 683.0
    suns_on_level = 0.0
    for i, s in enumerate(data["suns"]):
        el, az = math.radians(s["elevationDeg"]), math.radians(s["azimuthDeg"])
        d = mathutils.Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
        ld = bpy.data.lights.new(s["name"], "SUN")
        r, g, b = s["rgbLux"]
        peak = max(r, g, b)
        ld.color = (r / peak, g / peak, b / peak)
        ld.energy = s["normalLux"] / lux_per_watt
        ld.angle = math.radians(2 * s["angularRadiusDeg"])
        ob = bpy.data.objects.new(s["name"], ld)
        ob.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(ob)
        suns_on_level += s["onLevelLux"]
    # Blender's sky radiance is in its own units: measure by its strength knob
    # so that the sky's on-level light keeps the weather lane's sun-to-shade ratio.
    sky_lux = data.get("skyOnLevelLux", suns_on_level * 0.5)
    bg.inputs["Strength"].default_value = sky_lux / max(suns_on_level, 1.0) * 0.35
    return data


def camera(name, lens):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = 36
    cd.clip_start = 0.02
    cd.clip_end = 5000
    ob = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def aim(cam, eye, target):
    cam.location = eye
    cam.rotation_euler = (mathutils.Vector(target) - mathutils.Vector(eye)).to_track_quat("-Z", "Y").to_euler()


def setup_render(size, samples, exposure):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    w, h = (int(v) for v in size.split("x"))
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 5
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type != "CPU"
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("no GPU:", e)
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "8"


def main():
    a = args_after_dashes()
    name = a.name or os.path.splitext(os.path.basename(a.model))[0]
    os.makedirs(a.out, exist_ok=True)
    clear_scene()
    objs = import_model(a.model)
    meshes = [o for o in objs if o.type == "MESH"]
    for o in meshes:
        olo, ohi = bounds([o])
        print(f"  {o.name}: {len(o.data.polygons)} faces, from {tuple(round(v, 2) for v in olo)} to {tuple(round(v, 2) for v in ohi)}")
    # bedded as placement beds it: `sink` metres into the ground (meta.json beside the model)
    sink = a.sink
    meta_path = os.path.join(os.path.dirname(a.model), "meta.json")
    if sink is None and os.path.exists(meta_path):
        with open(meta_path) as f:
            sink = json.load(f).get("sink")
    if sink:
        for o in objs:
            if o.parent is None:
                o.location.z -= sink
        bpy.context.view_layer.update()
        print(f"sunk {sink:.3f} m into the ground")
    lo, hi = bounds(meshes)
    size = hi - lo
    print(f"{name}: x {size.x:.2f} m, depth {size.y:.2f} m, height {size.z:.2f} m above {lo.z:.2f}")
    ground(a.ground, a.ground_metres)
    data = light(a.light, a.suns)
    if a.exposure is None:
        # metered so sunlit sand reads as bright as in the Tunisian photographs
        # (set by eye against them at -0.6 too bright and -4.6 too dark: sun / 10)
        watts = sum(s["normalLux"] for s in data["suns"]) / 683.0
        a.exposure = -math.log2(watts / 10.0)
        print(f"exposure {a.exposure:.2f} stops for {watts:.1f} W/m2 of sun")
    setup_render(a.size, a.samples, a.exposure)

    figure = []
    if not a.no_person:
        figure = person(hi.x + 0.9, (lo.y + hi.y) / 2)
    flo, fhi = bounds(meshes + figure)
    centre = (flo + fhi) / 2
    radius = (fhi - flo).length / 2

    sc = bpy.context.scene
    deps = bpy.context.evaluated_depsgraph_get()
    done = []
    for turn in (float(t) for t in a.turns.split(",")):
        for view in a.views.split(","):
            if view == "whole":
                cam = camera(f"whole{turn:g}", 35)
                half_v = math.atan(36 * sc.render.resolution_y / sc.render.resolution_x / 2 / 35)
                dist = radius / math.sin(half_v) * 1.02
                el = math.radians(12)
                az = math.radians(turn)
                eye = centre + mathutils.Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist
                eye.z = max(eye.z, 1.6)
                aim(cam, eye, centre)
            elif view == "top":
                cam = camera(f"top{turn:g}", 35)
                half_v = math.atan(36 * sc.render.resolution_y / sc.render.resolution_x / 2 / 35)
                dist = radius / math.sin(half_v) * 1.02
                el = math.radians(60)
                az = math.radians(turn)
                eye = centre + mathutils.Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist
                aim(cam, eye, centre)
            elif view == "near":
                cam = camera(f"near{turn:g}", 50)
                hgt = a.near_height if a.near_height is not None else min(1.2, max(hi.z * 0.5, 0.15))
                mid = mathutils.Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, hgt))
                az = math.radians(turn)
                out = mathutils.Vector((math.sin(az), -math.cos(az), 0))
                start = mid + out * (radius * 3 + 5)
                hit, loc, *_ = sc.ray_cast(deps, start, -out)
                if not hit:
                    loc = mid
                eye = loc + out * 1.0
                eye.z = max(eye.z, 0.1)
                aim(cam, eye, loc)
            elif view == "base":
                # the foot where it meets the ground, from a crouch 1.2 m off
                cam = camera(f"base{turn:g}", 50)
                mid = mathutils.Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, max(0.03, min(0.12, hi.z * 0.15))))
                az = math.radians(turn)
                out = mathutils.Vector((math.sin(az), -math.cos(az), 0))
                start = mid + out * (radius * 3 + 5)
                hit, loc, *_ = sc.ray_cast(deps, start, -out)
                if not hit:
                    loc = mid
                loc.z = 0.0
                eye = loc + out * 1.2
                eye.z = 0.35
                aim(cam, eye, loc)
            else:
                continue
            sc.camera = cam
            path = os.path.join(a.out, f"{name}-{view}-{int(turn):03d}.png")
            sc.render.filepath = path
            bpy.ops.render.render(write_still=True)
            done.append(path)
    with open(os.path.join(a.out, f"{name}.json"), "w") as f:
        json.dump({"model": a.model, "size_m": [size.x, size.y, size.z], "below_ground_m": -lo.z, "light": a.light, "frames": done, "samples": a.samples, "resolution": a.size}, f, indent=1)


main()
