"""Render settings the weather lane's frames share: Karma XPU, the beauty and the camera depth in one EXR.

Used by calibrate.py and shots.py with Houdini's Python. The depth (Karma's Pz, the distance along the
camera's axis) is what apply_aerial.py needs to add the air between the camera and the land.
"""
import os
import subprocess
import time

import numpy as np
import OpenImageIO as oiio
from pxr import Gf, Sdf, UsdGeom, UsdRender

HUSK = r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe"
RENDER_SCALE = 2.0 ** -13  # the sky's lights carry an exposure of -13 (sky_usd.py)


def add_settings(stage, name, camera_path, res, samples, out_exr):
    rs = UsdRender.Settings.Define(stage, f"/Render/{name}")
    rs.CreateCameraRel().SetTargets([camera_path])
    rs.CreateResolutionAttr(Gf.Vec2i(*res))
    prim = rs.GetPrim()
    prim.CreateAttribute("karma:global:pathtracedsamples", Sdf.ValueTypeNames.Int).Set(int(samples))
    prim.CreateAttribute("karma:global:diffuselimit", Sdf.ValueTypeNames.Int).Set(4)
    prod = UsdRender.Product.Define(stage, f"/Render/{name}/product")
    prod.CreateProductNameAttr(out_exr.replace("\\", "/"))
    paths = []
    # as Houdini's own Karma Render Settings writes them: the beauty is a light path expression
    for var, src, stype, typ, fmt in (("C", "C.*[LO]", "lpe", "color4f", "color4f"), ("depth", "Pz", "raw", "float", "float")):
        v = UsdRender.Var.Define(stage, f"/Render/{name}/vars/{var}")
        v.CreateSourceNameAttr(src)
        v.CreateDataTypeAttr(typ)
        v.CreateSourceTypeAttr(stype)
        p = v.GetPrim()
        p.CreateAttribute("driver:parameters:aov:name", Sdf.ValueTypeNames.String).Set(var)
        if var == "C":
            # the depth keeps husk's defaults: with these set too, Karma wrote it as zeros
            p.CreateAttribute("driver:parameters:aov:husk:name", Sdf.ValueTypeNames.String).Set(var)
            p.CreateAttribute("driver:parameters:aov:husk:format", Sdf.ValueTypeNames.Token).Set(fmt)
            p.CreateAttribute("driver:parameters:aov:husk:multiSampled", Sdf.ValueTypeNames.Bool).Set(True)
        paths.append(v.GetPath())
    prod.CreateOrderedVarsRel().SetTargets(paths)
    rs.CreateProductsRel().SetTargets([prod.GetPath()])
    return rs


def run(stage_path, name, renderer="BRAY_HdKarmaXPU"):
    t0 = time.time()
    # a render that stalls gives its place back: HUSK_TIMEOUT_S seconds at most, when set
    limit = float(os.environ.get("HUSK_TIMEOUT_S", "0")) or None
    try:
        r = subprocess.run([HUSK, "-R", renderer, "-s", f"/Render/{name}", stage_path], capture_output=True, text=True, timeout=limit)
    except subprocess.TimeoutExpired as e:
        r = subprocess.CompletedProcess(e.cmd, -1, e.stdout or "", f"husk stopped after {limit:.0f} s: stalled")
    return time.time() - t0, r


def read_frame(path):
    """The beauty (cd/m2, render scale taken out) and the camera depth (metres; inf where the sky shows)."""
    i = oiio.ImageInput.open(path)
    if i is None:
        raise FileNotFoundError(path)
    def full(img, s, fill):
        # a cropped render (dataWindowNDC) holds only its window: put it back in the whole frame
        if (s.x, s.y, s.width, s.height) == (s.full_x, s.full_y, s.full_width, s.full_height):
            return img
        out = np.full((s.full_height, s.full_width) + img.shape[2:], fill, img.dtype)
        out[s.y - s.full_y:s.y - s.full_y + s.height, s.x - s.full_x:s.x - s.full_x + s.width] = img
        return out

    beauty = full(np.asarray(i.read_image(oiio.FLOAT)), i.spec(), 0.0)
    depth = None
    k = 1
    while i.seek_subimage(k, 0):
        if any(c.startswith("depth") for c in i.spec().channelnames):
            depth = full(np.asarray(i.read_image(oiio.FLOAT))[..., 0], i.spec(), -1.0)
        k += 1
    i.close()
    rgb = beauty[..., :3] / RENDER_SCALE
    alpha = beauty[..., 3] if beauty.shape[-1] > 3 else np.ones(rgb.shape[:2])
    if depth is not None:
        depth = np.where((alpha < 0.5) | (depth <= 0) | (depth > 1e9), np.inf, depth)
    return rgb, depth


def camera_info(stage, path, res):
    cam = UsdGeom.Camera(stage.GetPrimAtPath(path))
    xf = cam.ComputeLocalToWorldTransform(0)
    g = cam.GetCamera(0)
    m = np.array(xf, dtype=np.float64)
    return {
        "position": m[3, :3].tolist(),
        "right": (m[0, :3] / np.linalg.norm(m[0, :3])).tolist(),
        "up": (m[1, :3] / np.linalg.norm(m[1, :3])).tolist(),
        "back": (m[2, :3] / np.linalg.norm(m[2, :3])).tolist(),
        "focalMm": g.focalLength,
        "apertureMm": [g.horizontalAperture, g.verticalAperture],
        "res": list(res),
    }


def pixel_rays(cam, res):
    """World directions through every pixel centre (rows top to bottom) and the cosine to the axis."""
    w, h = res
    fx = cam["focalMm"] / cam["apertureMm"][0] * w
    xs = (np.arange(w) + 0.5 - w / 2) / fx
    ys = (h / 2 - (np.arange(h) + 0.5)) / fx
    X, Y = np.meshgrid(xs, ys)
    r, u, b = (np.array(cam[k]) for k in ("right", "up", "back"))
    d = X[..., None] * r + Y[..., None] * u - b
    n = np.linalg.norm(d, axis=-1, keepdims=True)
    return d / n, 1.0 / n[..., 0]


def write_png(path, rgb01):
    h, w = rgb01.shape[:2]
    o = oiio.ImageOutput.create(path)
    o.open(path, oiio.ImageSpec(w, h, 3, oiio.UINT8))
    o.write_image(np.ascontiguousarray((np.clip(rgb01, 0, 1) * 255 + 0.5).astype(np.uint8)))
    o.close()
