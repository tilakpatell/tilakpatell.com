"""Build watertight Chott el Djerid saltpan cutout + cut Matmata sunken courtyard +
vaulted stairwell tunnel + Luke's subterranean garage (w/ skylight shaft) + Beru's
whitewashed blue-milk dining vault, using real R2 bucket homestead.usd & courtyard.usd.

Outputs in C:\\Users\\tilak\\tatooine-master\\work\\agy-lars-underground-interior-v001\\:
  - lars_shells.usd (Y-up meters, desert grade Y=0.000, courtyard floor Y=-5.600)
  - textures/shells/*.png (copied PBR PNGs, zero .webp)
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path

import bpy
from mathutils import Vector

OUT_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-lars-underground-interior-v001")
OUT_DIR.mkdir(parents=True, exist_ok=True)
PKG_DIR = OUT_DIR / "_pkg_shells"
TEX_OUT = OUT_DIR / "textures" / "shells"
HERO_TEX = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\hero_models\textures")
COURTYARD_USD = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\bucket_heroes\courtyard.usd")
HOMESTEAD_USD = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\bucket_heroes\homestead.usd")

# Shared metric layout (in USD coords: +X east, +Y up, +Z south; Blender Z-up: bx=X, by=-Z, bz=Y!)
FLOOR_Z = -5.60           # Sunken courtyard / garage / dining floor (Blender Z)
COURT_RIM_R = 7.95        # Cutout radius in saltpan terrain
COURT_INNER_R = 6.25      # Inner arch portal threshold radius
GARAGE_CENTER_BY = 15.60  # Blender +Y = USD -Z (north of courtyard)
GARAGE_SKYLIGHT_R = 2.75  # Skylight shaft matching 6.0m garagehatch_01 rim
STAIR_STEPS = 32
STAIR_RISE = -FLOOR_Z / STAIR_STEPS  # 0.175 m (<= 0.20 m!)
STAIR_TREAD = 0.32                   # >= 0.30 m!
STAIR_X0 = 6.25                      # Courtyard east archway threshold
STAIR_X1 = STAIR_X0 + STAIR_STEPS * STAIR_TREAD  # 16.49 m
STAIR_HALF_W = 1.05                  # 2.10 m wide stairwell!
IGLOO_CX = 18.60                     # Entry igloo centered at east end of stairwell landing


def load_pbr_mat(name: str, prefix: str, tint=(1.0, 1.0, 1.0), rough_val=0.90, metal_val=0.0, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = rough_val
    bsdf.inputs["Metallic"].default_value = metal_val
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    def add_img(suf: str, cs: str):
        p = HERO_TEX / f"{prefix}_{suf}.png"
        if not p.exists():
            return None
        img = bpy.data.images.load(str(p), check_existing=True)
        img.colorspace_settings.name = cs
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        nt.links.new(mp.outputs["Vector"], tn.inputs["Vector"])
        return tn

    cn = add_img("color", "sRGB")
    if cn:
        nt.links.new(cn.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    rn = add_img("rough", "Non-Color")
    if rn:
        nt.links.new(rn.outputs["Color"], bsdf.inputs["Roughness"])
    nn = add_img("normal", "Non-Color")
    if nn:
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.75
        nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def load_solid_mat(name: str, rgba, rough=0.5, metal=0.0, emission=None, emit_str=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emission is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return mat


def box_uv(obj, scale=0.22):
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uvl = me.uv_layers.active.data
    mw = obj.matrix_world
    for poly in me.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mw @ me.vertices[me.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uvl[li].uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                uvl[li].uv = (v.y * scale, v.z * scale)
            else:
                uvl[li].uv = (v.x * scale, v.z * scale)


def add_box(name, size, loc, mat, parent, rot=(0, 0, 0), bevel_w=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel_w > 0:
        md = o.modifiers.new("Bevel", "BEVEL")
        md.width = bevel_w
        md.segments = 2
        md.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=md.name)
    o.data.materials.append(mat)
    box_uv(o)
    o.parent = parent
    return o


def add_cyl(name, r, depth, loc, mat, parent, rot=(0, 0, 0), segs=32, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(mat)
    box_uv(o)
    o.parent = parent
    return o


def delete_faces_in_pred(obj, pred):
    """Delete polygons whose world centroid satisfies pred(wx, wy, wz)."""
    bpy.ops.object.mode_set(mode="OBJECT")
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    mw = obj.matrix_world
    to_del = []
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        if pred(c.x, c.y, c.z):
            to_del.append(f)
    bmesh.ops.delete(bm, geom=to_del, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(to_del)


def build_saltpan_cutout(mat_salt, mat_sand, parent):
    """160x160m Chott el Djerid saltpan grid with 3 watertight cutout apertures:
    1. Sunken courtyard circular rim (r < COURT_RIM_R @ 0,0)
    2. Entry igloo stairwell shaft (x in [15.8, 19.3], y in [-1.12, 1.12])
    3. Garage overhead skylight shaft (r < GARAGE_SKYLIGHT_R @ 0, GARAGE_CENTER_BY)
    """
    half = 80.0
    n = 160  # 1.0 m grid spacing for crisp cutout edges!
    step = (2.0 * half) / n
    verts = []
    faces = []
    for j in range(n + 1):
        y = -half + j * step
        for i in range(n + 1):
            x = -half + i * step
            # Flat saltpan pad within 32 m of center, gentle desert dunes beyond
            d_court = math.hypot(x, y)
            d_sky = math.hypot(x, y - GARAGE_CENTER_BY)
            z = 0.0
            # Subtle raised adobe/sand rim berm right around courtyard edge (never blocking pit!)
            if COURT_RIM_R - 0.1 <= d_court <= COURT_RIM_R + 2.8:
                t = (d_court - COURT_RIM_R) / 2.8
                if 0.0 <= t <= 1.0:
                    z += 0.24 * math.sin(t * math.pi)
            # Gentle dune waves far out
            r_pad = max(0.0, math.hypot(x - 6.0, y - 4.0) - 34.0)
            if r_pad > 0.0:
                w = min(1.0, r_pad / 25.0)
                z += w * w * (1.8 * math.sin(x * 0.045 + y * 0.025) + 0.9 * math.cos(y * 0.07 - x * 0.03) + 0.6)
            verts.append((x, y, z))

    def is_cutout(cx, cy):
        if math.hypot(cx, cy) < COURT_RIM_R:
            return True
        if 15.8 <= cx <= 19.3 and abs(cy) <= 1.12:
            return True
        if math.hypot(cx, cy - GARAGE_CENTER_BY) < GARAGE_SKYLIGHT_R:
            return True
        return False

    for j in range(n):
        for i in range(n):
            cx = -half + (i + 0.5) * step
            cy = -half + (j + 0.5) * step
            if is_cutout(cx, cy):
                continue
            v0 = j * (n + 1) + i
            v1 = v0 + 1
            v2 = v1 + (n + 1)
            v3 = v0 + (n + 1)
            faces.append((v0, v1, v2, v3))

    me = bpy.data.meshes.new("LarsSaltpanCutout")
    me.from_pydata(verts, [], faces)
    me.update()
    obj = bpy.data.objects.new("LarsSaltpanCutout", me)
    bpy.context.scene.collection.objects.link(obj)
    for p in me.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat_salt)
    box_uv(obj, scale=0.08)
    obj.parent = parent

    # Smooth circular stone/plaster rim coping ring around courtyard pit (watertight collar!)
    segs = 64
    r_in, r_out = COURT_RIM_R - 0.35, COURT_RIM_R + 0.85
    z_top, z_bot = 0.28, -0.85
    rv = []
    rf = []
    for k in range(segs):
        a = 2.0 * math.pi * k / segs
        ca, sa = math.cos(a), math.sin(a)
        rv.extend([
            (ca * r_in, sa * r_in, z_bot),
            (ca * r_in, sa * r_in, z_top),
            (ca * r_out, sa * r_out, z_top - 0.14),
            (ca * r_out, sa * r_out, -0.18),
        ])
    for k in range(segs):
        nk = (k + 1) % segs
        b0, b1 = k * 4, nk * 4
        rf.append((b0 + 0, b0 + 1, b1 + 1, b1 + 0))
        rf.append((b0 + 1, b0 + 2, b1 + 2, b1 + 1))
        rf.append((b0 + 2, b0 + 3, b1 + 3, b1 + 2))
    rme = bpy.data.meshes.new("CourtyardRimCollar")
    rme.from_pydata(rv, [], rf)
    rme.update()
    robj = bpy.data.objects.new("CourtyardRimCollar", rme)
    bpy.context.scene.collection.objects.link(robj)
    for p in rme.polygons:
        p.use_smooth = True
    robj.data.materials.append(mat_sand)
    box_uv(robj, scale=0.18)
    robj.parent = parent
    return obj


def build_arch_collar(name, loc, axis: str, width: float, h_spring: float, h_arch: float, depth: float, mat, parent):
    """Build smooth thick plastered arched portal frame (opening unobstructed!)."""
    segs = 20
    hw = width * 0.5
    thick = 0.42
    verts = []
    faces = []

    def prof_pts(rad_off=0.0):
        pts = [(-hw - rad_off, 0.0), (-hw - rad_off, h_spring)]
        for i in range(segs + 1):
            a = math.pi - (math.pi * i / segs)
            pts.append((math.cos(a) * (hw + rad_off), h_spring + math.sin(a) * (h_arch + rad_off)))
        pts.append((hw + rad_off, 0.0))
        return pts

    inner = prof_pts(0.0)
    outer = prof_pts(thick)
    n = len(inner)
    for d in (-depth * 0.5, depth * 0.5):
        for (u, v) in inner:
            verts.append((d, u, v) if axis == "X" else (u, d, v))
        for (u, v) in outer:
            verts.append((d, u, v) if axis == "X" else (u, d, v))
    # Front/back rims & inner arch soffit
    for i in range(n - 1):
        # Back face (d0)
        faces.append((i, i + 1, n + i + 1, n + i))
        # Front face (d1)
        faces.append((2 * n + i, 3 * n + i, 3 * n + i + 1, 2 * n + i + 1))
        # Inner soffit
        faces.append((i, 2 * n + i, 2 * n + i + 1, i + 1))
        # Outer rim
        faces.append((n + i, n + i + 1, 3 * n + i + 1, 3 * n + i))

    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    for p in me.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    box_uv(obj, scale=0.28)
    obj.parent = parent
    return obj


def build_vault_room(name, x0, x1, y0, y1, z_floor, z_spring, vault_h, axis: str, mat_wall, mat_floor, parent,
                     open_pos_end=False, open_neg_end=False, open_y_pos=False, open_x_pos=False, open_x_neg=False,
                     skylight_xy=None, skylight_r=0.0):
    """Build enclosed vaulted Matmata subterranean room with crisp floor + optional open wall & skylight hole."""
    # Floor slab
    cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
    sx, sy = x1 - x0, y1 - y0
    add_box(f"{name}_floor", (sx + 0.6, sy + 0.6, 0.20), (cx, cy, z_floor - 0.10), mat_floor, parent)

    wall_t = 0.45
    wall_h = z_spring - z_floor
    # Side walls (if not open)
    if not open_x_neg:
        add_box(f"{name}_wall_x0", (wall_t, sy + 0.6, wall_h + vault_h), (x0 - wall_t * 0.5, cy, z_floor + 0.5 * (wall_h + vault_h)), mat_wall, parent)
    if not open_x_pos:
        add_box(f"{name}_wall_x1", (wall_t, sy + 0.6, wall_h + vault_h), (x1 + wall_t * 0.5, cy, z_floor + 0.5 * (wall_h + vault_h)), mat_wall, parent)
    if not open_neg_end:
        add_box(f"{name}_wall_y0", (sx + 0.6, wall_t, wall_h + vault_h), (cx, y0 - wall_t * 0.5, z_floor + 0.5 * (wall_h + vault_h)), mat_wall, parent)
    if not open_pos_end and not open_y_pos:
        add_box(f"{name}_wall_y1", (sx + 0.6, wall_t, wall_h + vault_h), (cx, y1 + wall_t * 0.5, z_floor + 0.5 * (wall_h + vault_h)), mat_wall, parent)

    # Smooth barrel-vault ceiling grid (drop quads inside optional skylight circle!)
    nu, nv = 28, 32
    verts = []
    faces = []
    for iv in range(nv + 1):
        tv = iv / nv
        for iu in range(nu + 1):
            a = math.pi * (iu / nu)
            if axis == "Y":  # arch spans X, runs along Y
                vx = cx - math.cos(a) * (sx * 0.5 + 0.12)
                vy = y0 + tv * sy
            else:            # arch spans Y, runs along X
                vx = x0 + tv * sx
                vy = cy - math.cos(a) * (sy * 0.5 + 0.12)
            vz = z_spring + math.sin(a) * vault_h
            verts.append((vx, vy, vz))
    for iv in range(nv):
        for iu in range(nu):
            v0 = iv * (nu + 1) + iu
            v1 = v0 + 1
            v2 = v1 + (nu + 1)
            v3 = v0 + (nu + 1)
            if skylight_xy is not None:
                c = Vector(verts[v0]) + Vector(verts[v1]) + Vector(verts[v2]) + Vector(verts[v3])
                c *= 0.25
                if math.hypot(c.x - skylight_xy[0], c.y - skylight_xy[1]) < skylight_r:
                    continue
            faces.append((v0, v3, v2, v1))  # downward-facing normals inside room!
    cme = bpy.data.meshes.new(f"{name}_vault")
    cme.from_pydata(verts, [], faces)
    cme.update()
    cobj = bpy.data.objects.new(f"{name}_vault", cme)
    bpy.context.scene.collection.objects.link(cobj)
    for p in cme.polygons:
        p.use_smooth = True
    cobj.data.materials.append(mat_wall)
    box_uv(cobj, scale=0.18)
    cobj.parent = parent
    return cobj


def build_stairwell_tunnel(mat_plaster, mat_stone, mat_amber, parent):
    """32-step plastered Matmata staircase tunnel: rise 0.175m, tread 0.32m, width 2.10m, headroom >=2.65m."""
    # Stairway steps from x=STAIR_X0 (floor=-5.60) ascending to x=STAIR_X1 (floor=0.00)
    for i in range(STAIR_STEPS):
        x_mid = STAIR_X0 + (i + 0.5) * STAIR_TREAD
        top_z = FLOOR_Z + (i + 1) * STAIR_RISE
        h = max(0.32, STAIR_RISE + 0.45)
        add_box(f"Stair_step_{i:02d}", (STAIR_TREAD + 0.03, STAIR_HALF_W * 2.0 + 0.2, h),
                (x_mid, 0.0, top_z - h * 0.5), mat_stone, parent, bevel_w=0.015)

    # Top horizontal landing leading inside entry igloo dome floor (x in [16.49, 20.6])
    add_box("Stair_top_landing", (1.6, STAIR_HALF_W * 2.0 + 0.8, 0.35), (STAIR_X1 + 0.78, 0.0, -0.175), mat_stone, parent)
    # Wait: leave opening from x=15.8..19.3 in saltpan, floor rises cleanly right under igloo porch!
    add_box("Igloo_floor_collar", (3.2, 4.4, 0.25), (IGLOO_CX + 1.5, 0.0, -0.125), mat_stone, parent)

    # Side walls following stair slope + smooth vaulted ceiling with >=2.65 m headroom!
    nu, nv = 24, 16
    verts, faces = [], []
    for iv in range(nv + 1):
        t = iv / nv
        x = STAIR_X0 - 0.3 + t * (STAIR_X1 - STAIR_X0 + 1.2)
        z_fl = min(0.0, FLOOR_Z + max(0.0, (x - STAIR_X0) / (STAIR_X1 - STAIR_X0)) * (-FLOOR_Z))
        z_spring = z_fl + 2.05
        # Keep top end open into igloo so sunlight pours down stairwell!
        if x > 15.6:
            z_spring = max(z_spring, 0.0 + 1.65)
        for iu in range(nu + 1):
            a = math.pi * (iu / nu)
            vy = -math.cos(a) * (STAIR_HALF_W + 0.08)
            vz = z_spring + math.sin(a) * 0.82
            verts.append((x, vy, vz))
    for iv in range(nv):
        for iu in range(nu):
            v0 = iv * (nu + 1) + iu
            v1 = v0 + 1
            v2 = v1 + (nu + 1)
            v3 = v0 + (nu + 1)
            cx = 0.5 * (verts[v0][0] + verts[v2][0])
            if cx > 15.8:  # keep vertical opening clear inside igloo!
                continue
            faces.append((v0, v3, v2, v1))
    tme = bpy.data.meshes.new("StairwellVaultCeiling")
    tme.from_pydata(verts, [], faces)
    tme.update()
    tobj = bpy.data.objects.new("StairwellVaultCeiling", tme)
    bpy.context.scene.collection.objects.link(tobj)
    for p in tme.polygons:
        p.use_smooth = True
    tobj.data.materials.append(mat_plaster)
    box_uv(tobj, scale=0.22)
    tobj.parent = parent

    # Side plastered retaining walls (left/right along full stair run, capping above ground slightly at east)
    for sy in (-1.0, 1.0):
        add_box(f"StairWall_{'N' if sy > 0 else 'S'}", (STAIR_X1 - STAIR_X0 + 3.6, 0.45, 8.2),
                (0.5 * (STAIR_X0 + STAIR_X1) + 0.8, sy * (STAIR_HALF_W + 0.22), FLOOR_Z + 4.10), mat_plaster, parent)
    # Warm practical stairwell wall sconces
    for sx_pos, sz_pos in [(8.8, -2.55), (12.2, -0.75), (15.0, 0.85)]:
        add_cyl(f"StairSconce_{sx_pos:.0f}", 0.11, 0.18, (sx_pos, STAIR_HALF_W - 0.06, sz_pos), mat_amber, parent, rot=(math.pi * 0.5, 0, 0), segs=12)

    # Low stone safety parapet lip along stairwell opening at surface inside igloo rim
    add_box("StairOpening_curb_N", (3.5, 0.24, 0.55), (17.55, STAIR_HALF_W + 0.12, 0.275), mat_stone, parent, bevel_w=0.04)
    add_box("StairOpening_curb_S", (3.5, 0.24, 0.55), (17.55, -STAIR_HALF_W - 0.12, 0.275), mat_stone, parent, bevel_w=0.04)


def build_garage_and_details(mat_plaster, mat_ochre, mat_stone, mat_metal, mat_oil, mat_amber, parent):
    """Luke's Subterranean Droid Workshop & Landspeeder Garage (off courtyard north archway, Blender +Y)."""
    y0, y1 = 6.35, 22.80
    x0, x1 = -6.80, 6.80
    build_vault_room("LukesGarage", x0, x1, y0, y1, FLOOR_Z, FLOOR_Z + 3.15, 2.35, "Y",
                     mat_ochre, mat_stone, parent, open_neg_end=True,
                     skylight_xy=(0.0, GARAGE_CENTER_BY), skylight_r=GARAGE_SKYLIGHT_R)

    # Front courtyard-facing closing wall around wide open archway (x in [-2.2, +2.2], z up to -2.25)
    add_box("Garage_front_L", (4.7, 0.55, 6.0), (-4.55, y0 + 0.2, FLOOR_Z + 3.0), mat_plaster, parent)
    add_box("Garage_front_R", (4.7, 0.55, 6.0), (4.55, y0 + 0.2, FLOOR_Z + 3.0), mat_plaster, parent)
    add_box("Garage_front_top", (4.8, 0.55, 2.7), (0.0, y0 + 0.2, FLOOR_Z + 4.75), mat_plaster, parent)

    # Cylindrical skylight shaft rising from vault hole straight up to desert grade Y=0.000!
    segs = 48
    sv, sf = [], []
    z_bot, z_top = FLOOR_Z + 4.2, 0.24
    for z in (z_bot, z_top):
        for k in range(segs):
            a = 2.0 * math.pi * k / segs
            sv.append((math.cos(a) * GARAGE_SKYLIGHT_R, GARAGE_CENTER_BY + math.sin(a) * GARAGE_SKYLIGHT_R, z))
    for k in range(segs):
        nk = (k + 1) % segs
        # Inward-facing cylinder normals so sunlight lights shaft walls!
        sf.append((k, segs + k, segs + nk, nk))
    sme = bpy.data.meshes.new("GarageSkylightShaft")
    sme.from_pydata(sv, [], sf)
    sme.update()
    sobj = bpy.data.objects.new("GarageSkylightShaft", sme)
    bpy.context.scene.collection.objects.link(sobj)
    for p in sme.polygons:
        p.use_smooth = True
    sobj.data.materials.append(mat_plaster)
    box_uv(sobj, scale=0.18)
    sobj.parent = parent

    # Surface rim collar lip right under garagehatch_01
    add_cyl("GarageSkylight_lip", GARAGE_SKYLIGHT_R + 0.55, 0.35, (0.0, GARAGE_CENTER_BY, 0.14), mat_stone, parent, segs=48)
    # Delete top & bottom caps from lip so skylight stays 100% OPEN!
    delete_faces_in_pred(bpy.data.objects["GarageSkylight_lip"], lambda x, y, z: math.hypot(x, y - GARAGE_CENTER_BY) < GARAGE_SKYLIGHT_R - 0.05)

    # Structural Matmata plaster arch ribs inside garage vault
    for ry in (9.5, 13.0, 18.2, 21.0):
        build_arch_collar(f"GarageRib_{ry:.0f}", (0.0, ry, FLOOR_Z), "Y", 12.6, 3.15, 2.05, 0.42, mat_plaster, parent)

    # Built-in plastered workshop workbench along east wall (x = 5.4, y = 14.5)
    add_box("Garage_workbench_top", (1.65, 4.6, 0.12), (5.75, 14.6, FLOOR_Z + 0.88), mat_metal, parent, bevel_w=0.02)
    add_box("Garage_workbench_base_a", (1.45, 0.45, 0.82), (5.75, 12.6, FLOOR_Z + 0.41), mat_plaster, parent)
    add_box("Garage_workbench_base_b", (1.45, 0.45, 0.82), (5.75, 16.6, FLOOR_Z + 0.41), mat_plaster, parent)
    add_box("Garage_tool_pegboard", (0.08, 3.8, 1.2), (6.65, 14.6, FLOOR_Z + 1.65), mat_metal, parent)

    # Droid Oil Bath Tub (circular weathered metal/plaster basin + glossy dark oil liquid!)
    add_cyl("OilBath_outer", 0.92, 0.62, (-3.65, 11.4, FLOOR_Z + 0.31), mat_plaster, parent, segs=32)
    add_cyl("OilBath_rim", 0.96, 0.08, (-3.65, 11.4, FLOOR_Z + 0.62), mat_stone, parent, segs=32)
    add_cyl("OilBath_liquid", 0.76, 0.06, (-3.65, 11.4, FLOOR_Z + 0.56), mat_oil, parent, segs=32)
    add_cyl("OilBath_pipe", 0.045, 1.05, (-4.42, 11.4, FLOOR_Z + 0.85), mat_metal, parent, segs=12)

    # Practical warm amber workshop wall sconces along piers
    for sx, sy in [(-6.50, 10.5), (-6.50, 15.8), (6.50, 10.5), (6.50, 18.2), (0.0, 22.3)]:
        add_cyl(f"GarageSconce_{sx:.0f}_{sy:.0f}", 0.14, 0.22, (sx, sy, FLOOR_Z + 2.35), mat_amber, parent, segs=12)


def build_dining_vault(mat_white, mat_stone, mat_runner, mat_bluemilk, mat_glass, mat_clay, mat_amber, parent):
    """Authentic ANH / Hotel Sidi Driss whitewashed barrel-vaulted Kitchen & Blue-Milk Dining Vault (west, -X)."""
    x0, x1 = -15.40, -6.25
    y0, y1 = -3.15, 3.15
    build_vault_room("BeruDiningVault", x0, x1, y0, y1, FLOOR_Z, FLOOR_Z + 2.15, 1.65, "X",
                     mat_white, mat_stone, parent, open_x_pos=True)

    # Whitewashed structural arch ribs & recessed wall niches
    for rx in (-8.2, -11.4, -14.2):
        build_arch_collar(f"DiningRib_{abs(rx):.0f}", (rx, 0.0, FLOOR_Z), "X", 5.8, 2.15, 1.48, 0.34, mat_white, parent)

    # Built-in plastered dining table (centered at -10.8, 0.0) + curved adobe benches + woven runner
    add_box("Dining_table_pedestal", (1.95, 0.65, 0.68), (-10.8, 0.0, FLOOR_Z + 0.34), mat_white, parent, bevel_w=0.06)
    add_box("Dining_table_top", (2.85, 1.28, 0.12), (-10.8, 0.0, FLOOR_Z + 0.74), mat_white, parent, bevel_w=0.04)
    add_box("Dining_table_runner", (2.55, 0.52, 0.015), (-10.8, 0.0, FLOOR_Z + 0.808), mat_runner, parent)
    # Flanking plastered benches
    for sy in (-1.08, 1.08):
        add_box(f"Dining_bench_{'N' if sy > 0 else 'S'}", (2.65, 0.52, 0.46), (-10.8, sy, FLOOR_Z + 0.23), mat_white, parent, bevel_w=0.05)

    # Iconic Blue-Milk glass pitcher + 4 glowing-aqua tumblers right on the table!
    add_cyl("BlueMilk_pitcher_body", 0.095, 0.26, (-10.65, 0.08, FLOOR_Z + 0.93), mat_bluemilk, parent, segs=20, r2=0.068)
    add_cyl("BlueMilk_pitcher_rim", 0.072, 0.05, (-10.65, 0.08, FLOOR_Z + 1.08), mat_glass, parent, segs=20)
    for idx, (tx, ty) in enumerate([(-11.20, -0.28), (-10.35, -0.32), (-11.15, 0.28), (-10.22, 0.24)]):
        add_cyl(f"BlueMilk_cup_{idx}", 0.036, 0.095, (tx, ty, FLOOR_Z + 0.855), mat_bluemilk, parent, segs=16)

    # West kitchen prep counter + ceramic jugs & spice bowls
    add_box("Kitchen_counter", (1.15, 4.6, 0.90), (-14.75, 0.0, FLOOR_Z + 0.45), mat_white, parent, bevel_w=0.05)
    for idx, (jy, jr, jh) in enumerate([(-1.4, 0.16, 0.38), (-0.9, 0.12, 0.28), (1.1, 0.19, 0.44), (1.6, 0.11, 0.25)]):
        add_cyl(f"Kitchen_jug_{idx}", jr, jh, (-14.65, jy, FLOOR_Z + 0.90 + jh * 0.5), mat_clay, parent, segs=18, r2=jr * 0.62)

    # Warm practical alcove sconces & pendant ceiling glow
    for sx, sy in [(-9.8, 2.95), (-9.8, -2.95), (-13.0, 2.95), (-13.0, -2.95)]:
        add_cyl(f"DiningSconce_{abs(sx):.0f}_{'N' if sy > 0 else 'S'}", 0.13, 0.20, (sx, sy, FLOOR_Z + 1.85), mat_amber, parent, segs=12)
    add_cyl("Dining_pendant", 0.28, 0.18, (-10.8, 0.0, FLOOR_Z + 3.05), mat_amber, parent, segs=20, r2=0.14)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new("lars_shells", None)
    bpy.context.scene.collection.objects.link(root)

    mat_salt = load_pbr_mat("M_Saltpan", "saltcrust", tint=(0.94, 0.87, 0.74), rough_val=0.92, uv_scale=(1.0, 1.0))
    mat_sand = load_pbr_mat("M_RimSand", "sandstone", tint=(0.92, 0.81, 0.64), rough_val=0.90, uv_scale=(1.0, 1.0))
    mat_plaster = load_pbr_mat("M_MatmataPlaster", "stucco", tint=(0.94, 0.87, 0.76), rough_val=0.90, uv_scale=(1.0, 1.0))
    mat_ochre = load_pbr_mat("M_MatmataOchre", "adobe", tint=(0.88, 0.74, 0.56), rough_val=0.92, uv_scale=(1.0, 1.0))
    mat_white = load_pbr_mat("M_Whitewash", "stucco", tint=(0.97, 0.94, 0.89), rough_val=0.88, uv_scale=(1.0, 1.0))
    mat_stone = load_pbr_mat("M_FloorStone", "sandstone", tint=(0.85, 0.77, 0.65), rough_val=0.92, uv_scale=(1.0, 1.0))
    mat_metal = load_pbr_mat("M_WorkshopMetal", "baremetal", tint=(0.50, 0.48, 0.46), rough_val=0.52, metal_val=0.72, uv_scale=(1.0, 1.0))
    mat_oil = load_solid_mat("M_DroidOil", (0.04, 0.03, 0.025, 1.0), rough=0.06, metal=0.25)
    mat_amber = load_solid_mat("M_WarmSconce", (1.0, 0.78, 0.48, 1.0), rough=0.25, emission=(1.0, 0.72, 0.36), emit_str=6.5)
    mat_runner = load_solid_mat("M_TableRunner", (0.58, 0.28, 0.16, 1.0), rough=0.94)
    mat_bluemilk = load_solid_mat("M_BlueMilk", (0.36, 0.78, 0.96, 1.0), rough=0.14, emission=(0.24, 0.68, 0.95), emit_str=0.35)
    mat_glass = load_solid_mat("M_ClearGlass", (0.88, 0.94, 0.96, 1.0), rough=0.08, metal=0.1)
    mat_clay = load_solid_mat("M_ClayPot", (0.68, 0.48, 0.34, 1.0), rough=0.88)

    # 1. Saltpan with 3 exact cutouts + watertight rim collar
    build_saltpan_cutout(mat_salt, mat_sand, root)

    # 2. Import real bucket_heroes/courtyard.usd, scale Y to 5.60m deep (rim Y=0, floor Y=-5.60), cut 3 doorways!
    before_c_objs = set(bpy.context.scene.objects)
    before_c_imgs = set(bpy.data.images)
    bpy.ops.wm.usd_import(filepath=str(COURTYARD_USD), read_mesh_uvs=True, import_materials=True)
    bpy.context.view_layer.update()
    c_new_all = [o for o in bpy.context.scene.objects if o not in before_c_objs]
    c_new_meshes = [o for o in c_new_all if o.type == "MESH"]
    # Rename imported images uniquely so courtyard & homestead NEVER collide on Image_0.png!
    TEX_OUT.mkdir(parents=True, exist_ok=True)
    for im in list(bpy.data.images):
        if im not in before_c_imgs and im.size[0] > 0:
            im.name = f"courtyard_{Path(im.name).stem}.png"
            dst_im = TEX_OUT / im.name
            im.filepath_raw = str(dst_im)
            im.file_format = "PNG"
            im.save()
    c_root = bpy.data.objects.new("CourtyardBucketCut", None)
    bpy.context.scene.collection.objects.link(c_root)
    c_root.parent = root
    for o in c_new_all:
        if o.parent is None:
            o.parent = c_root
    c_root.scale = (1.0, 1.0, 5.60 / 4.48)
    c_root.location = (0.0, 0.0, FLOOR_Z)
    bpy.context.view_layer.update()

    del_c = 0
    for o in c_new_meshes:
        # Cut east stairwell doorway (+X), north garage doorway (+Y Blender = -Z USD), west dining doorway (-X)
        del_c += delete_faces_in_pred(
            o,
            lambda x, y, z: (
                (x > 4.6 and abs(y) < 1.15 and FLOOR_Z - 0.1 <= z <= FLOOR_Z + 2.85) or
                (y > 4.6 and abs(x) < 2.28 and FLOOR_Z - 0.1 <= z <= FLOOR_Z + 3.45) or
                (x < -4.6 and abs(y) < 1.25 and FLOOR_Z - 0.1 <= z <= FLOOR_Z + 2.95)
            ),
        )
    print("COURTYARD_PORTAL_FACES_DELETED:", del_c)

    # Clean flat sandstone courtyard floor cap at FLOOR_Z=-5.60 (0.0 mm walk error!)
    add_cyl("Courtyard_flat_floor", 6.55, 0.24, (0.0, 0.0, FLOOR_Z - 0.12), mat_stone, root, segs=48)

    # Smooth plastered arched doorway portal collars hiding cut edges cleanly!
    build_arch_collar("Portal_Stairwell_E", (6.25, 0.0, FLOOR_Z), "X", 2.15, 1.90, 0.85, 0.90, mat_plaster, root)
    build_arch_collar("Portal_Garage_N", (0.0, 6.25, FLOOR_Z), "Y", 4.40, 2.35, 1.05, 1.05, mat_plaster, root)
    build_arch_collar("Portal_Dining_W", (-6.25, 0.0, FLOOR_Z), "X", 2.30, 1.95, 0.88, 0.95, mat_white, root)

    # 3. Import real bucket_heroes/homestead.usd (Entry Igloo) at east end of stairwell!
    before_h_objs = set(bpy.context.scene.objects)
    before_h_imgs = set(bpy.data.images)
    bpy.ops.wm.usd_import(filepath=str(HOMESTEAD_USD), read_mesh_uvs=True, import_materials=True)
    bpy.context.view_layer.update()
    h_new_all = [o for o in bpy.context.scene.objects if o not in before_h_objs]
    h_new = [o for o in h_new_all if o.type == "MESH"]
    for im in list(bpy.data.images):
        if im not in before_h_imgs and im.size[0] > 0:
            im.name = f"homestead_{Path(im.name).stem}.png"
            dst_im = TEX_OUT / im.name
            im.filepath_raw = str(dst_im)
            im.file_format = "PNG"
            im.save()
    h_root = bpy.data.objects.new("EntryIglooBucket", None)
    bpy.context.scene.collection.objects.link(h_root)
    h_root.parent = root
    for o in h_new_all:
        if o.parent is None:
            o.parent = h_root
    h_root.location = (IGLOO_CX, 0.0, -0.05)
    h_root.rotation_euler = (0.0, 0.0, math.radians(180.0))
    bpy.context.view_layer.update()
    # Cut bottom slab inside igloo directly over stairwell opening (x in [15.5, 19.1], |y|<1.15)
    del_h = 0
    for o in h_new:
        del_h += delete_faces_in_pred(o, lambda x, y, z: (15.5 <= x <= 19.1 and abs(y) <= 1.15 and z <= 0.35))
    print("HOMESTEAD_FLOOR_FACES_DELETED:", del_h)

    # 4. Vaulted Stairwell Tunnel, Luke's Garage + Skylight Shaft, Beru's Blue-Milk Dining Vault
    build_stairwell_tunnel(mat_plaster, mat_stone, mat_amber, root)
    build_garage_and_details(mat_plaster, mat_ochre, mat_stone, mat_metal, mat_oil, mat_amber, root)
    build_dining_vault(mat_white, mat_stone, mat_runner, mat_bluemilk, mat_glass, mat_clay, mat_amber, root)

    bpy.context.view_layer.update()

    # Export to isolated _pkg_shells/ then move textures to textures/shells/
    if PKG_DIR.exists():
        shutil.rmtree(PKG_DIR)
    PKG_DIR.mkdir(parents=True, exist_ok=True)
    pkg_usd = PKG_DIR / "lars_shells.usd"

    # Ensure any webp is png
    for im in bpy.data.images:
        if im.size[0] > 0 and im.file_format == "WEBP":
            im.file_format = "PNG"

    bpy.ops.wm.usd_export(
        filepath=str(pkg_usd),
        export_materials=True,
        export_textures_mode="NEW",
        overwrite_textures=True,
        generate_preview_surface=True,
        convert_orientation=True,
        export_global_up_selection="Y",
        export_global_forward_selection="NEGATIVE_Z",
        root_prim_path="/lars_shells",
    )

    TEX_OUT.mkdir(parents=True, exist_ok=True)
    for f in sorted((PKG_DIR / "textures").iterdir()) if (PKG_DIR / "textures").exists() else []:
        if f.is_file():
            shutil.copy2(f, TEX_OUT / f.name)

    print("LARS_SHELLS_EXPORT_OK:", pkg_usd, "tex_count:", len(list(TEX_OUT.iterdir())))


if __name__ == "__main__":
    main()
