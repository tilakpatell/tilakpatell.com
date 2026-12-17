"""Develop a frame the scene rendered again, with the published sky's air: the table for the camera's height
and the land's shade in the air (apply_aerial.for_frame), then the lane's one camera (camera.develop).

Run with Houdini's Python (OpenImageIO):
  hython scripts/houdini/world/sky/redevelop.py <renders/folder> [...] --tile mouth-v2 [--ev 0] [--name frame-air]

Reads the folder's frame.exr (beauty, cd/m2 x 2^-13), depth.npy and settings.json (shot, light, size,
the shot's eye and look) and writes <name>.png and <name>.jpg (quality 92) into <folder>-air/ (the render folder is its maker's; --beside for our own), and <name>.json with
what was used. Costs no card: the render is the scene's; this only adds the air and develops.
"""
import argparse
import json
import os
import sys

import numpy as np
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import apply_aerial as AA  # noqa: E402
import camera as C  # noqa: E402

RENDER_SCALE = 2.0 ** -13


def heights_at(master, tile, east, north):
    with open(os.path.join(master, "land", tile, "heights.json"), encoding="utf-8") as f:
        t = json.load(f)["tiles"][0]
    h = np.load(os.path.join(master, "land", tile, t["file"]), mmap_mode="r")
    step = t["size"] / (t["samples"] - 1)
    c, r = (east - t["x0"]) / step, (t["z0"] + t["size"] - north) / step
    if not (0 <= r < h.shape[0] - 1 and 0 <= c < h.shape[1] - 1):
        # off the tile (the far shot's eye): the region's heights, as shade.py reads them
        z = np.load(os.path.join(master, "sky", "build", "region-height.npz"))
        h, step = z["height"], float(z["step"])
        c, r = (east - float(z["x0"])) / step, (float(z["n1"]) - north) / step
    r0, c0 = int(r), int(c)
    fr, fc = r - r0, c - c0
    return float((1 - fr) * ((1 - fc) * h[r0, c0] + fc * h[r0, c0 + 1]) + fr * ((1 - fc) * h[r0 + 1, c0] + fc * h[r0 + 1, c0 + 1]))


def camera(spec, master, tile, w, h):
    (ex, en, eu), (lx, ln, lu) = spec["eye"], spec["look"]
    ground = heights_at(master, tile, ex, en)
    eye = np.array([ex, ground + eu, -en])
    fwd = np.array([lx, heights_at(master, tile, lx, ln) + lu, -ln]) - eye
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0.0, 1.0, 0.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    return {"position": eye.tolist(), "right": right.tolist(), "up": up.tolist(), "back": (-fwd).tolist(),
            "focalMm": float(spec["focal"]), "apertureMm": [36.0, 36.0 * h / w], "res": [w, h]}, eu


def rays(cam):
    w, h = cam["res"]
    fx = cam["focalMm"] / cam["apertureMm"][0] * w
    X, Y = np.meshgrid((np.arange(w) + 0.5 - w / 2) / fx, (h / 2 - (np.arange(h) + 0.5)) / fx)
    r, u, b = (np.array(cam[k]) for k in ("right", "up", "back"))
    d = X[..., None] * r + Y[..., None] * u - b
    n = np.linalg.norm(d, axis=-1, keepdims=True)
    return d / n, 1.0 / n[..., 0]


def redevelop(folder, master, tile, ev, name, out_dir=None):
    with open(os.path.join(folder, "settings.json"), encoding="utf-8") as f:
        s = json.load(f)
    setting = s.get("light") or s.get("setting")
    buf = oiio.ImageBuf(os.path.join(folder, "frame.exr"))
    rgb = buf.get_pixels(oiio.FLOAT)[..., :3].astype(np.float32) / RENDER_SCALE
    h, w = rgb.shape[:2]
    depth = np.load(os.path.join(folder, "depth.npy")).astype(np.float32)
    depth = np.where(np.isfinite(depth) & (depth > 0) & (depth < 1e9), depth, np.inf)
    cam, height = camera(s["shotSpec"], master, tile, w, h)
    dirs, cos_axis = rays(cam)
    table, shade, where = AA.for_frame(master, setting, height)
    aired = AA.apply(rgb, depth, dirs, cos_axis, table, cam_pos=cam["position"], shade=shade)
    with open(os.path.join(AA.sky_dir(master, setting), "suns.json"), encoding="utf-8") as f:
        suns = json.load(f)
    level = C.meter_lux(suns, AA.lit_at(shade, cam["position"]))
    pic, dev = C.develop(aired, level, ev_comp=ev)
    u8 = (np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8)
    dst = out_dir or folder
    os.makedirs(dst, exist_ok=True)
    for ext, extra in (("png", {}), ("jpg", {"compression": "jpeg:92"})):
        out = os.path.join(dst, f"{name}.{ext}")
        o = oiio.ImageOutput.create(out)
        spec = oiio.ImageSpec(w, h, 3, oiio.UINT8)
        for k, v in extra.items():
            spec.attribute(k, v)
        o.open(out, spec)
        o.write_image(np.ascontiguousarray(u8))
        o.close()
    info = {"from": folder, "setting": setting, "tile": tile, "camera": cam, "cameraHeightM": height, "air": where,
            "levelLux": level, "develop": {k: (float(v) if isinstance(v, (int, float, np.floating)) else str(v)) for k, v in dev.items()}}
    with open(os.path.join(dst, f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, indent=1)
    return os.path.join(dst, f"{name}.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folders", nargs="+")
    ap.add_argument("--master", default=r"C:\Users\tilak\tatooine-master")
    ap.add_argument("--tile", default="mouth-v2")
    ap.add_argument("--ev", type=float, default=0.0)
    ap.add_argument("--name", default="frame-air")
    ap.add_argument("--beside", action="store_true", help="write into the frame's own folder (ours); else into <folder>-air/")
    a = ap.parse_args()
    for f in a.folders:
        print(redevelop(f, a.master, a.tile, a.ev, a.name, None if a.beside else f.rstrip("/\\") + "-air"))


if __name__ == "__main__":
    main()
