"""The physics test film: 120 frames, 24 fps, 1280x720, 64 spp, denoised, developed with the sky's camera.

Run with hython (the render part inside a queue place: take_place.py ... -- hython film.py --do render ...):
  hython film.py --do build  --out renders/2026-12-18-physics-walk      the layers under <out>/work (no render)
  hython film.py --do render --out ...                                  husk in chunks, idenoise, develop, mp4, contact sheet

Like the gate (build_shot.py) but every print is there from its own contact time (terrain.write_mesh_anim), the
camera is 1.2 m high at z = -4.5 and pans to keep the walker centred (aim lagging 0.3 s), the dust is gained so its
trail reads. The sky is turned 180 deg about Y (the suns behind the camera, as in the gate) and every frame is
developed with sky/camera.develop_frame and sky/apply_aerial for sky/<current.json version>/noon.
Nothing is written under stage/full.
"""
import argparse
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
import build_shot as B  # noqa: E402
import config as C  # noqa: E402
import looks  # noqa: E402
import speeder  # noqa: E402
import terrain  # noqa: E402
import walker  # noqa: E402

W, H, SPP = 1280, 720, 64
CHUNK = 20
DUST_TRAIL_MAX = 0.5            # the VDB's largest density in the speeder's trail at frame 73
DUST_EXTINCTION = 20.0          # per metre at density 1: a trail of 0.4 is then 8 /m
CAM = "physics_film"
SUNTURN = ('#usda 1.0\n(\n    defaultPrim = "World"\n)\nover "World"\n{\n    over "Sky"\n    {\n'
           '        double3 xformOp:rotateXYZ = (0, 180, 0)\n        uniform token[] xformOpOrder = ["xformOp:rotateXYZ"]\n    }\n}\n')


def log(*a):
    print("[%s]" % time.strftime("%H:%M:%S"), *a, flush=True)


# ------------------------------------------------------------------ camera

def camera_path(v, frames=C.FRAMES):
    """[(eye, target)] per frame: a fixed eye, the aim on the walker's x of 0.3 s ago."""
    c = C.CAMERA_FILM
    out = []
    for f in range(1, frames + 1):
        t = (f - 1) / C.FPS
        tx = walker.root_x(max(t - c["lagS"], 0.0), v)
        out.append((tuple(c["eye"]), (tx, c["targetY"], C.WALKER["z"])))
    return out


def write_camera_anim(path, cams):
    from pxr import Gf, Usd, UsdGeom
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetTimeCodesPerSecond(C.FPS)
    st.SetStartTimeCode(1)
    st.SetEndTimeCode(len(cams))
    UsdGeom.Xform.Define(st, "/World")
    UsdGeom.Scope.Define(st, "/World/Cameras")
    st.SetDefaultPrim(st.GetPrimAtPath("/World"))
    c = C.CAMERA_FILM
    cam = UsdGeom.Camera.Define(st, "/World/Cameras/" + CAM)
    cam.CreateFocalLengthAttr(c["focal"])
    cam.CreateHorizontalApertureAttr(c["horizontalAperture"])
    cam.CreateVerticalApertureAttr(c["horizontalAperture"] * 9.0 / 16.0)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.1, 5000.0))
    op = cam.AddTransformOp()
    for f, (eye, tgt) in enumerate(cams, 1):
        m = Gf.Matrix4d().SetLookAt(Gf.Vec3d(*eye), Gf.Vec3d(*tgt), Gf.Vec3d(0, 1, 0)).GetInverse()
        op.Set(m, float(f))
    st.GetRootLayer().Save()


def view_for(eye, target, width, height):
    """Each pixel's ray for the camera (the sky is turned 180 deg about Y, so x and z are flipped for the air)."""
    c = C.CAMERA_FILM
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tx = c["horizontalAperture"] / 2.0 / c["focal"]
    ty = tx * height / width
    xs = ((np.arange(width) + 0.5) / width) * 2 - 1
    ys = 1 - ((np.arange(height) + 0.5) / height) * 2
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    flip = np.array([-1.0, 1.0, -1.0])
    return dict(dirs=d * flip, cos=d @ f, eye=eye * flip)


# ------------------------------------------------------------------ dust

def dust_stats(vdb):
    """(largest density in the file, largest in the speeder's lane z > 1.8 m) of a dust VDB."""
    import hou
    if not os.path.exists(vdb):
        return None, None
    g = hou.node("/obj").createNode("geo", "dust_stats")
    f = g.createNode("file")
    f.parm("file").set(vdb.replace("\\", "/"))
    c = g.createNode("convertvdb")
    c.setInput(0, f)
    c.parm("conversion").set("volume")
    c.cook(force=True)
    gmax, tmax = 0.0, 0.0
    for p in c.geometry().prims():
        if p.type() != hou.primType.Volume:
            continue
        nx, ny, nz = p.resolution()
        a = np.frombuffer(p.allVoxelsAsString(), np.float32).reshape(nz, ny, nx)
        p0, pz = p.indexToPos((0, 0, 0)), p.indexToPos((0, 0, 1))
        zc = p0[2] + (pz[2] - p0[2]) * np.arange(nz)
        gmax = max(gmax, float(a.max()))
        sel = zc > 1.8
        if sel.any():
            tmax = max(tmax, float(a[sel].max()))
    g.destroy()
    return gmax, tmax


# ------------------------------------------------------------------ build

def build(out, frames=C.FRAMES):
    import particles as P
    import particles_houdini as PH
    work = os.path.join(out, "work")
    os.makedirs(work, exist_ok=True)
    t0 = time.time()
    clip = walker.Clip()
    v, _ = walker.stride_speed(clip)
    fs = walker.find_footsteps(clip, v, frames / C.FPS)
    json.dump(fs, open(os.path.join(work, "footsteps.json"), "w"), indent=1)
    _, robe = walker.author(os.path.join(work, "walker.usdc"), clip, v, frames)
    sp_prim, sp_meta = speeder.author(os.path.join(work, "speeder.usda"), frames)
    hover = speeder.hover_path(frames)
    log("walker %.3f m/s, %d footsteps, speeder %s, robe %s; %.1fs" % (v, len(fs), sp_prim, bool(robe), time.time() - t0))

    mat = P.load_json(os.path.join(C.PHYS, "materials.json"))
    pre = P.load_json(os.path.join(C.PHYS, "particles_presets.json"))
    gate_frame = min(C.GATE_FRAME, frames)
    # the dust gain: measure the trail at frame 73 with the stock density, then set the density so it is DUST_TRAIL_MAX
    probe = os.path.join(work, "particles_probe")
    PH.run(probe, fs, hover, lambda x, z: C.band_of(x), [gate_frame], C.WIND, 1, "probe", mat, pre, pick=(1,))
    gmax0, tmax0 = dust_stats(os.path.join(probe, "vdb", "dust.%04d.vdb" % gate_frame))
    base_density = PH.DUST_DENSITY
    PH.DUST_DENSITY = base_density * (DUST_TRAIL_MAX / tmax0 if tmax0 else 1.0)
    log("dust VDB at frame %d: max %.4f, trail max %.4f (density %.4f) -> density %.5f" % (
        gate_frame, gmax0 or 0, tmax0 or 0, base_density, PH.DUST_DENSITY))
    parts, sim, cnt = PH.run(os.path.join(work, "particles"), fs, hover, lambda x, z: C.band_of(x),
                             list(range(1, frames + 1)), C.WIND, 1, "shot", mat, pre, pick=(1,))
    gmax1, tmax1 = dust_stats(os.path.join(work, "particles", "vdb", "dust.%04d.vdb" % gate_frame))
    log("dust VDB at frame %d after the gain: max %.4f, trail max %.4f; extinction %.0f /m" % (gate_frame, gmax1, tmax1, DUST_EXTINCTION))
    landings = sim["landings"]["splash"]

    mesh = terrain.write_mesh_anim(os.path.join(work, "strip.usdc"), frames, speeder.hover_stamps(frames), fs, landings, log=log)
    log("strip: samples %s, changes at frames %s, %.0fs" % (mesh["samples"], mesh["changes"], mesh["bakeSeconds"]))
    looks.build(os.path.join(work, "looks.usda"), dust_extinction=DUST_EXTINCTION)
    B.write_figure(os.path.join(work, "figure.usda"))
    cams = camera_path(v, frames)
    write_camera_anim(os.path.join(work, "cameras.usda"), cams)
    B.write_bindings(os.path.join(work, "bindings.usda"), sp_prim, "proxy_grey" if sp_prim.endswith("Proxy") else "metal_grey", bool(robe))
    open(os.path.join(work, "sunturn.usda"), "w", newline="\n").write(SUNTURN)
    sky = C.sky_usd().replace("\\", "/")
    subs = ["./bindings.usda", "./sunturn.usda", "./cameras.usda", "./particles/shot.usd", "./speeder.usda", "./walker.usdc",
            "./figure.usda", "./strip.usdc", "./looks.usda", sky]
    with open(os.path.join(work, "stage.usda"), "w", newline="\n") as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    startTimeCode = 1\n    endTimeCode = %d\n'
                '    timeCodesPerSecond = 24\n    subLayers = [\n        ' % frames + ",\n        ".join("@%s@" % s for s in subs) + "\n    ]\n)\n")
    fh = B.figure_height(os.path.join(work, "stage.usda"))
    info = {"frames": frames, "size": [W, H], "spp": SPP, "speed": v, "footsteps": len(fs),
            "perMaterial": {m: sum(1 for f in fs if f["material"] == m) for m in ("sand", "mud", "gravel", "hardpan")},
            "scalePerson": {"model": "figure_neutral", "heightM": fh, "ok": abs(fh - 1.8) <= 0.09}, "sky": C.sky_version(),
            "speeder": sp_meta, "speederIsProxy": sp_prim.endswith("Proxy"), "robe": robe,
            "dust": {"vdbMaxFrame73": gmax1, "trailMaxFrame73": tmax1, "extinctionPerM": DUST_EXTINCTION, "densityAttr": PH.DUST_DENSITY},
            "camera": {"eye": C.CAMERA_FILM["eye"], "lagS": C.CAMERA_FILM["lagS"], "focalMm": C.CAMERA_FILM["focal"]},
            "stripSamples": mesh["samples"], "stripChangeFrames": mesh["changes"], "bands": C.BANDS}
    json.dump(info, open(os.path.join(work, "film.json"), "w"), indent=1)
    json.dump(cams, open(os.path.join(work, "camera_path.json"), "w"))
    log("build done: scale person %.3f m" % fh)
    return info


# ------------------------------------------------------------------ render, denoise, develop

def husk_chunk(out, first, count):
    sys.path.insert(0, B.STAGE_DIR)
    import render as R
    work = os.path.join(out, "work")
    if first == 1:
        top = R.top_layer("stage.usda", CAM, "noon", W, H)
        with open(os.path.join(work, "render.usda"), "w", newline="\n") as f:
            f.write(top)
    raw = os.path.join(out, "raw")
    os.makedirs(raw, exist_ok=True)
    env = dict(os.environ, HOUDINI_MAXTHREADS="4", OMP_NUM_THREADS="4", OPENBLAS_NUM_THREADS="4", KARMA_XPU_DISABLE_EMBREE_DEVICE="1")
    cmd = [os.path.join(B.HOUDINI_BIN, "husk.exe"), "--renderer", "BRAY_HdKarmaXPU", "--settings", "/Render/frame",
           "--pixel-samples", str(SPP), "--frame", str(first), "--frame-count", str(count),
           "--output", os.path.join(raw, "frame.$F4.exr"), "--verbose", "2", "--make-output-path", "render.usda"]
    lg = open(os.path.join(work, "husk_%03d.log" % first), "w")
    p = subprocess.Popen(cmd, cwd=work, stdout=lg, stderr=subprocess.STDOUT, env=env,
                         creationflags=0x00004000 if os.name == "nt" else 0)
    return p, lg


class Developer:
    def __init__(self, out):
        import importlib.util
        self.out = out
        sky = os.path.join(C.WORLD, "sky")

        def load(name):
            spec = importlib.util.spec_from_file_location("sky_" + name, os.path.join(sky, name + ".py"))
            m = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(m)
            return m

        self.cam, self.aer = load("camera"), load("apply_aerial")
        skyd = self.aer.sky_dir(C.MASTER, "noon")
        self.suns = json.load(open(os.path.join(skyd, "suns.json")))
        self.cams = json.load(open(os.path.join(out, "work", "camera_path.json")))
        self.table, _shade, self.where = self.aer.for_frame(C.MASTER, "noon", C.CAMERA_FILM["eye"][1])
        self.seconds = []

    def frame(self, f):
        import OpenImageIO as oiio
        from PIL import Image
        t0 = time.time()
        raw = os.path.join(self.out, "raw", "frame.%04d.exr" % f)
        den = os.path.join(self.out, "raw", "frame-d.%04d.exr" % f)
        subprocess.call([os.path.join(B.HOUDINI_BIN, "idenoise.exe"), raw, den], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        src = den if os.path.exists(den) else raw
        px = oiio.ImageBuf(src).get_pixels(oiio.FLOAT)[..., :3].copy()
        depth = None
        for k in range(1, 4):
            b = oiio.ImageBuf(raw, k, 0)
            if b.has_error or not b.spec().channelnames:
                break
            if any(c.startswith("depth") for c in b.spec().channelnames):
                depth = b.get_pixels(oiio.FLOAT)[..., 0].astype(np.float32)
                break
        eye, tgt = self.cams[f - 1]
        view = view_for(eye, tgt, W, H)
        rgb = px / B.RENDER_SCALE
        if depth is not None and depth.shape == view["dirs"].shape[:2] and self.table is not None:
            d = np.where(np.isfinite(depth) & (depth < 1e9), depth, np.inf)
            rgb = self.aer.apply(rgb, d, view["dirs"], view["cos"], self.table, cam_pos=view["eye"], shade=None)
        lit = self.aer.lit_at(None, view["eye"])
        pic, _dev = self.cam.develop_frame(rgb, self.suns, lit)
        im = Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8))
        im.save(os.path.join(self.out, "frame.%04d.jpg" % f), quality=92)
        self.seconds.append(time.time() - t0)


def contact_sheet(out, frames=(1, 30, 60, 73, 90, 120), w=640):
    from PIL import Image, ImageDraw
    ims = [(f, Image.open(os.path.join(out, "frame.%04d.jpg" % f))) for f in frames if os.path.exists(os.path.join(out, "frame.%04d.jpg" % f))]
    h = round(w * ims[0][1].height / ims[0][1].width)
    cols = 3
    rows = (len(ims) + cols - 1) // cols
    S = Image.new("RGB", (cols * w, rows * (h + 18)), (12, 12, 12))
    d = ImageDraw.Draw(S)
    for k, (f, im) in enumerate(ims):
        x, y = (k % cols) * w, (k // cols) * (h + 18)
        S.paste(im.resize((w, h)), (x, y + 18))
        d.text((x + 4, y + 3), "frame %d  t=%.2f s" % (f, (f - 1) / C.FPS), fill=(255, 220, 90))
    S.save(os.path.join(out, "contact.jpg"), quality=92)


def render_all(out, frames=C.FRAMES):
    t_all = time.time()
    dev = Developer(out)
    chunks = [(a, min(CHUNK, frames - a + 1)) for a in range(1, frames + 1, CHUNK)]
    failed, husk_s = [], []
    prev = None
    for first, count in chunks:
        t0 = time.time()
        p, lg = husk_chunk(out, first, count)
        if prev:
            for f in range(prev[0], prev[0] + prev[1]):
                if os.path.exists(os.path.join(out, "raw", "frame.%04d.exr" % f)):
                    dev.frame(f)
                else:
                    failed.append(f)
        code = p.wait()
        lg.close()
        husk_s.append(time.time() - t0)
        log("husk chunk %d-%d exit %s in %.0f s; developed %d frames so far" % (first, first + count - 1, code, husk_s[-1], len(dev.seconds)))
        prev = (first, count)
    for f in range(prev[0], prev[0] + prev[1]):
        if os.path.exists(os.path.join(out, "raw", "frame.%04d.exr" % f)):
            dev.frame(f)
        else:
            failed.append(f)
    done = [f for f in range(1, frames + 1) if os.path.exists(os.path.join(out, "frame.%04d.jpg" % f))]
    failed = sorted(set(range(1, frames + 1)) - set(done))
    mp4 = os.path.join(out, "walk.mp4")
    ff = subprocess.run(["ffmpeg", "-y", "-framerate", "24", "-i", os.path.join(out, "frame.%04d.jpg"), "-c:v", "libx264", "-crf", "18",
                         "-pix_fmt", "yuv420p", mp4], capture_output=True, text=True)
    contact_sheet(out)
    total = time.time() - t_all
    summary = {"framesDeveloped": len(done), "failedFrames": failed, "totalSeconds": total, "huskChunkSeconds": husk_s,
               "developSecondsPerFrame": float(np.mean(dev.seconds)) if dev.seconds else None, "mp4": os.path.exists(mp4),
               "ffmpegExit": ff.returncode, "size": [W, H], "spp": SPP, "denoised": "idenoise (OIDN) on the beauty, depth from the raw EXR"}
    json.dump(summary, open(os.path.join(out, "summary.json"), "w"), indent=1)
    log("render done: %d/%d frames, %.0f s total, mp4 %s, failed %s" % (len(done), frames, total, summary["mp4"], failed))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--do", default="all", choices=["build", "render", "all"])
    ap.add_argument("--out", default=os.path.join(C.MASTER, "renders", "2026-12-18-physics-walk"))
    ap.add_argument("--frames", type=int, default=C.FRAMES)
    a = ap.parse_args()
    if a.do in ("build", "all"):
        build(a.out, a.frames)
    if a.do in ("render", "all"):
        render_all(a.out, a.frames)


if __name__ == "__main__":
    main()
