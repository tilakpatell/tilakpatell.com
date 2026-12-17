"""Make every (load x material) stamp from physics/materials.json.

Run with hython (needs OpenImageIO for the EXR, PIL for the PNGs):
  hython stamps.py [materials.json] [out_root]
Env TAT_SHARED overrides the root (default C:/Users/tilak/tatooine-master).

Writes <out_root>/stamps/v001/<load>/<material>/{stamp.exr, channels.npz, height.npy,
height.png, masks.png, meta.json}, index.json, sheet.png, and stamps/current.json.
"""
import json
import os
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bake  # noqa: E402
import stamps_core as sc  # noqa: E402

ROOT = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "physics", "materials.json")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "physics")
VERSION = sc.VERSION
CELL = 256


def resize(a, h, w):
    """Bilinear resize of a 2D array to (h, w)."""
    zs = np.clip((np.arange(h) + 0.5) * a.shape[0] / h - 0.5, 0, a.shape[0] - 1)
    xs = np.clip((np.arange(w) + 0.5) * a.shape[1] / w - 0.5, 0, a.shape[1] - 1)
    z0, x0 = np.floor(zs).astype(int), np.floor(xs).astype(int)
    z1, x1 = np.minimum(z0 + 1, a.shape[0] - 1), np.minimum(x0 + 1, a.shape[1] - 1)
    tz, tx = (zs - z0)[:, None], (xs - x0)[None, :]
    return ((a[np.ix_(z0, x0)] * (1 - tx) + a[np.ix_(z0, x1)] * tx) * (1 - tz)
            + (a[np.ix_(z1, x0)] * (1 - tx) + a[np.ix_(z1, x1)] * tx) * tz)


def write_stamp(d, st):
    os.makedirs(d, exist_ok=True)
    ch, meta = st["channels"], st["meta"]
    order = [k for k in bake.EXR_ORDER if k in ch]
    bake.write_exr(os.path.join(d, "stamp.exr"), ch, order)
    np.savez_compressed(os.path.join(d, "channels.npz"), **ch)
    np.save(os.path.join(d, "height.npy"), ch["height"])
    h = ch["height"].astype(np.float64)
    off, hi = float(h.min()), float(h.max())
    scale = hi - off if hi - off > 1e-12 else 1.0
    png = np.round((h - off) / scale * 65535.0).astype(np.uint16)
    Image.fromarray(png).save(os.path.join(d, "height.png"))
    meta["heightScaleM"], meta["heightOffsetM"] = scale, off
    meta["heightPngNote"] = "h = png/65535*heightScaleM + heightOffsetM"
    masks = np.stack([ch["wet"], ch["disturbed"], ch["contact"], ch["crack"]], axis=-1)
    Image.fromarray(np.round(np.clip(masks, 0, 1) * 255).astype(np.uint8), "RGBA").save(os.path.join(d, "masks.png"))
    with open(os.path.join(d, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)


def cell_image(st, label, font):
    ch, meta = st["channels"], st["meta"]
    px = meta["pixelM"]
    shade = sc.hillshade(ch["height"], px, 3.0)
    rgb = np.stack([shade * 0.95, shade * 0.92, shade * 0.85], axis=-1)
    if meta.get("hover"):                                    # no height: show the disturbed weight
        m = ch["disturbed"][..., None]
        rgb = rgb * (1 - m) + np.array([0.45, 0.62, 0.85]) * m
    h, w = shade.shape
    s = min((CELL - 4) / w, (CELL - 4) / h)
    nh, nw = max(int(h * s), 2), max(int(w * s), 2)
    img = np.stack([resize(rgb[..., i], nh, nw) for i in range(3)], axis=-1)
    cell = np.full((CELL, CELL, 3), 0.12)
    oy, ox = (CELL - nh) // 2, (CELL - nw) // 2
    cell[oy:oy + nh, ox:ox + nw] = img
    im = Image.fromarray((np.clip(cell, 0, 1) * 255).astype(np.uint8))
    dr = ImageDraw.Draw(im)
    dr.text((4, 3), label[0], fill=(255, 255, 255), font=font)
    dr.text((4, 15), label[1], fill=(255, 220, 120), font=font)
    dr.text((4, CELL - 13), "%.2f m wide" % (w * px), fill=(150, 150, 150), font=font)
    return im


def main():
    t0 = time.time()
    with open(SRC) as f:
        d = json.load(f)
    max_sink = d["realtime"]["maxSinkM"]
    loads = {k: v for k, v in d["loads"].items() if not k.startswith("about")}
    mats = d["materials"]
    base = os.path.join(OUT, "stamps", VERSION)
    font = ImageFont.load_default(size=11)
    index = {"version": VERSION, "materialsVersion": d.get("version", "v001"), "frame": "stamp frame: metres, "
             "origin at the contact centre, +Z forward, +X right, height delta in m (negative = down)",
             "stamps": []}
    made = {}
    worst = 0.0
    for ln, load in loads.items():
        pairs = [("any", {})] if load.get("hover") else list(mats.items())
        for mn, mat in pairs:
            st = sc.make_stamp(ln, load, mn, mat, max_sink)
            write_stamp(os.path.join(base, ln, mn), st)
            m = st["meta"]
            made[(ln, mn)] = st
            worst = max(worst, abs(m["volRimM3"] - mat.get("displace", 0.0) * m["volPrintM3"]))
            index["stamps"].append({
                "load": ln, "material": mn, "dir": "%s/%s" % (ln, mn), "pixelM": m["pixelM"],
                "sizePx": m["sizePx"], "zM": m["zM"], "rimPeakM": m["rimPeakM"],
                "rimWidthM": m["rimWidthM"], "pKPa": m["pKPa"], "crustHolds": m["crustHolds"],
                "tileableZ": m["tileableZ"], "layerLimited": m.get("layerLimited", False)})
    with open(os.path.join(base, "index.json"), "w") as f:
        json.dump(index, f, indent=1)
    with open(os.path.join(OUT, "stamps", "current.json"), "w") as f:
        json.dump({"version": VERSION, "path": "%s/index.json" % VERSION}, f, indent=1)

    # contact sheet: rows = loads, cols = materials; hover in its own row
    solid = [k for k, v in loads.items() if not v.get("hover")]
    hover = [k for k, v in loads.items() if v.get("hover")]
    mnames = list(mats)
    rows = len(solid) + (1 if hover else 0)
    cols = max(len(mnames), len(hover))
    sheet = Image.new("RGB", (cols * CELL, rows * CELL), (30, 30, 30))
    for r, ln in enumerate(solid):
        for c, mn in enumerate(mnames):
            m = made[(ln, mn)]["meta"]
            tag = "%s" % ("crust holds" if m["crustHolds"] else "z %.1f cm" % (m["zM"] * 100))
            if m.get("layerLimited"):
                tag += " (layer limit)"
            sheet.paste(cell_image(made[(ln, mn)], ("%s / %s" % (ln, mn), tag), font), (c * CELL, r * CELL))
    for c, ln in enumerate(hover):
        m = made[(ln, "any")]["meta"]
        lab = ("%s / hover" % ln, "%.2f kPa, z 0" % m["pKPa"])
        sheet.paste(cell_image(made[(ln, "any")], lab, font), (c * CELL, len(solid) * CELL))
    sheet.save(os.path.join(base, "sheet.png"))
    print("stamps:", len(index["stamps"]), "worst rim-volume error m3: %.3g" % worst,
          "sheet:", os.path.join(base, "sheet.png"), "%.1fs" % (time.time() - t0))


if __name__ == "__main__":
    main()
