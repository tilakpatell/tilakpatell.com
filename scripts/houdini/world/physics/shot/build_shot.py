"""Build, render and develop the physics test shot (a Tusken walking four ground bands, a speeder passing).

Run with hython:
  hython build_shot.py --do build   --out <dir> [--time 3.0] [--camera physics_walk]   the layers, no render
  hython build_shot.py --do render  --out <dir> [--spp 16] [--size 960x540]             husk (run inside a queue place)
  hython build_shot.py --do develop --out <dir>                                         air + sky's camera.develop_frame

It renders through the stage's own route (stage/render.py's render layer, husk with BRAY_HdKarmaXPU, stage/render_full.py's
view_from_camera) with a stage of our own: sky/<current.json version>/ with the 'noon' setting, the strip, the
walker, the figure for scale, the speeder proxy and the particles. The frame is developed with the sky's
camera.develop_frame (sky/camera.py) and the sky's air tables (sky/apply_aerial.py), as NEWS 19:12 (tat-weather) asks.
Only the files written into --out; nothing under stage/full.
"""
import argparse
import datetime
import json
import math
import os
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import config as C  # noqa: E402
import looks  # noqa: E402
import speeder  # noqa: E402
import terrain  # noqa: E402
import walker  # noqa: E402

STAGE_DIR = os.path.join(C.WORLD, "stage")
SKY_DIR = os.path.join(C.WORLD, "sky")
HOUDINI_BIN = r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin"
RENDER_SCALE = 2.0 ** -13
SHOT = "physics_walk"


def log(*a):
    print("[%s]" % time.strftime("%H:%M:%S"), *a, flush=True)


def default_out():
    return os.path.join(C.MASTER, "renders", "%s-physics-walk-gate" % datetime.date.today().isoformat())


# ------------------------------------------------------------------ layers

def write_camera(path, cams):
    from pxr import Gf, Usd, UsdGeom
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    UsdGeom.Xform.Define(st, "/World")
    UsdGeom.Scope.Define(st, "/World/Cameras")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    for name, c in cams.items():
        cam = UsdGeom.Camera.Define(st, "/World/Cameras/" + name)
        cam.CreateFocalLengthAttr(c["focal"])
        cam.CreateHorizontalApertureAttr(c["horizontalAperture"])
        cam.CreateVerticalApertureAttr(c["horizontalAperture"] * 9.0 / 16.0)
        cam.CreateClippingRangeAttr(Gf.Vec2f(0.1, 5000.0))
        m = Gf.Matrix4d().SetLookAt(Gf.Vec3d(*c["eye"]), Gf.Vec3d(*c["target"]), Gf.Vec3d(0, 1, 0)).GetInverse()
        cam.AddTransformOp().Set(m)
    st.GetRootLayer().Save()


def write_figure(path):
    from pxr import Gf, Usd, UsdGeom
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    UsdGeom.Xform.Define(st, "/World")
    UsdGeom.Scope.Define(st, "/World/Scale")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    x = UsdGeom.Xform.Define(st, "/World/Scale/figure_neutral")
    x.AddTranslateOp().Set(Gf.Vec3d(C.FIGURE["x"], 0.0, C.FIGURE["z"]))
    # the file's default prim carries a rotateXYZ (Z-up to Y-up): it must not be overridden by our translate, so the model goes one level down
    inner = st.DefinePrim("/World/Scale/figure_neutral/model", "Xform")
    inner.GetReferences().AddReference(os.path.join(C.MASTER, "life", "scale", "figure_neutral", "v001", "figure_neutral.usd"))
    st.GetRootLayer().Save()


def write_bindings(path, speeder_prim, speeder_mat, robe):
    from pxr import Sdf, Usd, UsdGeom, UsdShade
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.Xform.Define(st, "/World")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    binds = [("/World/Strip", "strip_blend"), (speeder_prim, speeder_mat), ("/Particles/dust", "dust_volume")]
    if robe:
        binds.append(("/World/Tusken/robe", "robe_cloth"))
    for prim, mat in binds:
        p = st.OverridePrim(prim)
        UsdShade.MaterialBindingAPI.Apply(p)
        UsdShade.MaterialBindingAPI(p).Bind(UsdShade.Material(st.OverridePrim("/World/Looks/" + mat)))
    st.GetRootLayer().Save()


def dust_max_density(vdb):
    """Largest density in the dust VDB of the frame (None when there is no VDB): file -> convert to a volume."""
    import hou
    if not os.path.exists(vdb):
        return None
    g = hou.node("/obj").createNode("geo", "dustmax")
    f = g.createNode("file")
    f.parm("file").set(vdb.replace("\\", "/"))
    c = g.createNode("convertvdb")
    c.setInput(0, f)
    c.parm("conversion").set("volume")
    c.cook(force=True)
    best = 0.0
    for p in c.geometry().prims():
        if p.type() == hou.primType.Volume:
            best = max(best, float(np.max(np.frombuffer(p.allVoxelsAsString(), np.float32))))
    g.destroy()
    return best

def figure_height(stage_path):
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(stage_path)
    p = st.GetPrimAtPath("/World/Scale/figure_neutral")
    r = UsdGeom.BBoxCache(0, ["default", "render"]).ComputeWorldBound(p).ComputeAlignedRange()
    return float(r.GetMax()[1] - r.GetMin()[1])


def build(out, T, frames_extra=(), cams=None):
    import particles as P
    import particles_houdini as PH
    os.makedirs(out, exist_ok=True)
    frame = int(round(T * C.FPS)) + 1
    t0 = time.time()
    clip = walker.Clip()
    v, nspd = walker.stride_speed(clip)
    fs = walker.find_footsteps(clip, v, C.FRAMES / C.FPS)
    json.dump(fs, open(os.path.join(out, "footsteps.json"), "w"), indent=1)
    _, robe = walker.author(os.path.join(out, "walker.usdc"), clip, v)
    sp_prim, sp_meta = speeder.author(os.path.join(out, "speeder.usda"))
    proxy = sp_prim.endswith("Proxy")
    hover = speeder.hover_path()
    log("walker %.3f m/s, %d footsteps; %d hover samples; %.1fs" % (v, len(fs), len(hover), time.time() - t0))

    # particles for the frames asked: the same footsteps, the hover path, wind 2 m/s toward +X
    mat = P.load_json(os.path.join(C.PHYS, "materials.json"))
    pre = P.load_json(os.path.join(C.PHYS, "particles_presets.json"))
    t0 = time.time()
    parts, sim, cnt = PH.run(os.path.join(out, "particles"), fs, hover, lambda x, z: C.band_of(x), [frame] + list(frames_extra),
                             C.WIND, 1, "shot", mat, pre, pick=(1,))
    landings = sim["landings"]["splash"]
    log("particles: %s; %.1fs" % (json.dumps(cnt["emittedPerKind"]), time.time() - t0))

    t0 = time.time()
    grids = terrain.heights_at(T, fs, speeder.hover_stamps(), landings)
    sizes = terrain.write_mesh(os.path.join(out, "strip.usdc"), grids)
    log("strip mesh %s; h range %.4f..%.4f; %.1fs" % (json.dumps(sizes), grids["height"].min(), grids["height"].max(), time.time() - t0))
    dmax = dust_max_density(os.path.join(out, "particles", "vdb", "dust.%04d.vdb" % frame))
    # density gain: the extinction (per metre) that makes the peak density about 3 optical depths per metre
    ext = float(np.clip(3.0 / dmax, 1.0, 5000.0)) if dmax else 40.0
    log("dust max density %.5f -> extinction gain %.1f" % (dmax or 0.0, ext))
    looks.build(os.path.join(out, "looks.usda"), dust_extinction=ext)
    write_figure(os.path.join(out, "figure.usda"))
    write_camera(os.path.join(out, "cameras.usda"), cams or {SHOT: C.CAMERA, SHOT + "_wide": C.CAMERA_WIDE})
    write_bindings(os.path.join(out, "bindings.usda"), sp_prim, "proxy_grey" if proxy else "metal_grey", bool(robe))
    sky = os.path.relpath(C.sky_usd(), out).replace("\\", "/")
    # the sky's suns stand at azimuth 180 (+Z, south): behind the prints for a camera looking +Z, so every hollow shows its
    # unlit far wall and reads as a black hole. The test stage turns the sky 180 deg about Y (suns behind the camera);
    # develop() turns the view the same way for the air table.
    with open(os.path.join(out, "sunturn.usda"), "w", newline="\n") as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n)\nover "World"\n{\n    over "Sky"\n    {\n        double3 xformOp:rotateXYZ = (0, 180, 0)\n        uniform token[] xformOpOrder = ["xformOp:rotateXYZ"]\n    }\n}\n')
    subs = ["./bindings.usda", "./sunturn.usda", "./cameras.usda", "./particles/shot.usd", "./speeder.usda", "./walker.usdc", "./figure.usda",
            "./strip.usdc", "./looks.usda", sky]
    with open(os.path.join(out, "stage.usda"), "w", newline="\n") as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n        '
                + ",\n        ".join("@%s@" % s for s in subs) + "\n    ]\n)\n")
    fh = figure_height(os.path.join(out, "stage.usda"))
    ok = abs(fh - 1.8) <= 0.05 * 1.8
    log("scale check: figure_neutral %.3f m, within 5%% of 1.8 m: %s" % (fh, ok))
    info = {"time": T, "frame": frame, "speed": v, "footsteps": len(fs),
            "perMaterial": {m: sum(1 for f in fs if f["material"] == m) for m in ("sand", "mud", "gravel", "hardpan")},
            "scalePerson": {"model": "figure_neutral", "heightM": fh, "ok": ok}, "sky": C.sky_version(),
            "speederProxy": proxy, "speeder": sp_meta, "robe": robe, "dustMaxDensity": dmax, "dustExtinctionGain": ext,
            "bands": C.BANDS, "mesh": sizes, "particles": cnt}
    json.dump(info, open(os.path.join(out, "shot.json"), "w"), indent=1)
    return info


# ------------------------------------------------------------------ render and develop

def render(out, camera, W, H, spp, frame, timeout=30):
    sys.path.insert(0, STAGE_DIR)
    import render as R
    top = R.top_layer("stage.usda", camera, "noon", W, H)
    with open(os.path.join(out, "render.usda"), "w", newline="\n") as f:
        f.write(top)
    env = dict(os.environ, HOUDINI_MAXTHREADS="4", OMP_NUM_THREADS="4", OPENBLAS_NUM_THREADS="4", KARMA_XPU_DISABLE_EMBREE_DEVICE="1")
    cmd = [os.path.join(HOUDINI_BIN, "husk.exe"), "--renderer", "BRAY_HdKarmaXPU", "--settings", "/Render/frame",
           "--pixel-samples", str(spp), "--frame", str(frame), "--frame-count", "1", "--output", os.path.join(out, "frame.exr"),
           "--verbose", "2", "--make-output-path", "render.usda"]
    log_path = os.path.join(out, "husk.log")
    t0 = time.time()
    with open(log_path, "w") as lg:
        p = subprocess.Popen(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env,
                             creationflags=0x00004000 if os.name == "nt" else 0)
        try:
            code = p.wait(timeout=timeout * 60)
        except subprocess.TimeoutExpired:
            subprocess.call(["taskkill", "/T", "/F", "/PID", str(p.pid)])
            code = 124
    secs = time.time() - t0
    text = open(log_path, errors="replace").read()
    ok = code == 0 and os.path.exists(os.path.join(out, "frame.exr")) and "registered a critical error" not in text
    log("husk %s in %.0f s (exit %s)" % ("ok" if ok else "FAILED", secs, code))
    json.dump({"seconds": secs, "exit": code, "ok": ok, "camera": camera, "size": [W, H], "spp": spp, "frame": frame, "husk": cmd},
              open(os.path.join(out, "render.json"), "w"), indent=1)
    if not ok:
        print(text[-1500:])
    return ok, secs


def develop(out, camera, W, H, eye_height):
    import importlib.util
    import OpenImageIO as oiio
    from PIL import Image
    sys.path.insert(0, SKY_DIR)
    sys.path.insert(0, STAGE_DIR)

    def load(name):
        spec = importlib.util.spec_from_file_location("sky_" + name, os.path.join(SKY_DIR, name + ".py"))
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return m

    cam, aer = load("camera"), load("apply_aerial")
    import render_full as RF
    exr = os.path.join(out, "frame.exr")
    buf = oiio.ImageBuf(exr)
    px = buf.get_pixels(oiio.FLOAT)[..., :3].copy()
    depth = None
    for k in range(1, 4):
        b = oiio.ImageBuf(exr, k, 0)
        if b.has_error or not b.spec().channelnames:
            break
        if any(c.startswith("depth") for c in b.spec().channelnames):
            depth = b.get_pixels(oiio.FLOAT)[..., 0].astype(np.float32)
            break
    view = RF.view_from_camera(os.path.join(out, "render.usda"), "/World/Cameras/" + camera, W, H, eye_height)
    view["dirs"] = view["dirs"] * np.array([-1.0, 1.0, -1.0])        # the sky was turned 180 deg about Y (sunturn.usda)
    view["eye"] = np.asarray(view["eye"]) * np.array([-1.0, 1.0, -1.0])
    skyd = aer.sky_dir(C.MASTER, "noon")
    suns = json.load(open(os.path.join(skyd, "suns.json")))
    rgb = px / RENDER_SCALE
    air = "none"
    if depth is not None and depth.shape == view["dirs"].shape[:2]:
        table, _shade, where = aer.for_frame(C.MASTER, "noon", eye_height)
        if table is not None:
            d = np.where(np.isfinite(depth) & (depth < 1e9), depth, np.inf)
            # no shade map: the strip is open ground, not the canyon the sky's shade was published for
            rgb = aer.apply(rgb, d, view["dirs"], view["cos"], table, cam_pos=view["eye"], shade=None)
            air = os.path.basename(where["table"])
    lit = aer.lit_at(None, view["eye"])
    pic, dev = cam.develop_frame(rgb, suns, lit)
    im = Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(out, "frame.png"))
    im.save(os.path.join(out, "frame.jpg"), quality=92)
    d2 = {k: (float(v) if isinstance(v, (int, float, np.floating)) else str(v)) for k, v in dev.items()}
    json.dump({"sky": C.sky_version(), "setting": "noon", "air": air, "levelLux": suns["levelLux"], "develop": d2,
               "camera": "sky/camera.develop_frame", "lit": lit}, open(os.path.join(out, "develop.json"), "w"), indent=1)
    log("developed:", os.path.join(out, "frame.jpg"), air)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--do", default="all", choices=["build", "render", "develop", "all"])
    ap.add_argument("--out", default=default_out())
    ap.add_argument("--time", type=float, default=C.GATE_T)
    ap.add_argument("--camera", default=SHOT)
    ap.add_argument("--size", default="960x540")
    ap.add_argument("--spp", type=int, default=16)
    a = ap.parse_args()
    W, H = [int(v) for v in a.size.lower().split("x")]
    frame = int(round(a.time * C.FPS)) + 1
    eye_h = (C.CAMERA_WIDE if a.camera.endswith("wide") else C.CAMERA)["eye"][1]
    if a.do in ("build", "all"):
        info = build(a.out, a.time)
        print(json.dumps(info, indent=1)[:1500])
    if a.do in ("render", "all"):
        ok, secs = render(a.out, a.camera, W, H, a.spp, frame)
        if not ok:
            sys.exit(1)
    if a.do in ("develop", "all"):
        develop(a.out, a.camera, W, H, eye_h)


if __name__ == "__main__":
    main()
