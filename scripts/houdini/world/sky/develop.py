"""Develop rendered EXRs with the lane's one camera response (camera.py), as PNGs beside them.

Run with Houdini's Python (OpenImageIO):
  hython scripts/houdini/world/sky/develop.py --sky C:/Users/tilak/tatooine-master/sky <frame.exr> ... [--setting noon]

Each frame's setting comes from --setting, or from its name (morning, noon or sunset in it).
The render scale (the sky's lights carry an exposure of -13) is taken out first, then the
setting's level illuminance (sky/<setting>/suns.json) sets the incident exposure.
"""
import argparse
import json
import os
import sys

import numpy as np
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import camera as C  # noqa: E402

RENDER_SCALE = 2.0 ** -13


def read(path):
    i = oiio.ImageInput.open(path)
    a = np.asarray(i.read_image(oiio.FLOAT))
    i.close()
    return a[..., :3]


def write_png(path, rgb01):
    h, w = rgb01.shape[:2]
    o = oiio.ImageOutput.create(path)
    o.open(path, oiio.ImageSpec(w, h, 3, oiio.UINT8))
    o.write_image(np.ascontiguousarray((np.clip(rgb01, 0, 1) * 255 + 0.5).astype(np.uint8)))
    o.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("frames", nargs="+")
    ap.add_argument("--sky", required=True)
    ap.add_argument("--setting")
    ap.add_argument("--white", type=float, default=5500)
    a = ap.parse_args()
    for f in a.frames:
        s = a.setting or next((n for n in ("morning", "noon", "sunset") if n in os.path.basename(f)), None)
        if s is None:
            print("no setting for", f)
            continue
        with open(os.path.join(a.sky, s, "suns.json"), encoding="utf-8") as fh:
            info = json.load(fh)
        pic, dev = C.develop(read(f) / RENDER_SCALE, info["levelLux"], white_K=a.white)
        out = os.path.splitext(f)[0] + ".png"
        write_png(out, pic)
        print(out, round(dev["EV100"], 2))


if __name__ == "__main__":
    main()
