"""Move a scan's colour to one of our beds, keeping its grain; take out green.

    python -I recolour.py <in colour map> <out colour map> --fresh r g b --weathered r g b
        [--keep 0.12] [--contrast 0.85] [--report <json>]

The scan's light-and-dark is kept (it is the stone's grain and its cavities,
measured); its hue is not, because it is another place's stone. In linear
light: each texel's luminance Y is kept relative to the scan's median, scaled
to the bed's albedo, and its chroma is the bed's own, between `weathered` (the
darker texels) and `fresh` (the paler), with a little of the scan's own chroma
(`keep`) so neighbouring grains still differ. Green (moss, lichen, grass) gets
none of its own chroma and is pulled to the bed's middle luminance.

Rows are done in bands to keep an 8K map within a few hundred megabytes.
"""

import argparse
import json

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None


def to_linear(u8):
    lut = np.arange(256, dtype=np.float32) / 255.0
    lut = np.where(lut <= 0.04045, lut / 12.92, ((lut + 0.055) / 1.055) ** 2.4).astype(np.float32)
    return lut[u8]


def to_srgb(x):
    x = np.clip(x, 0.0, 1.0)
    s = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)
    return (s * 255.0 + 0.5).astype(np.uint8)


def lum(rgb):
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--fresh", nargs=3, type=float, required=True)
    ap.add_argument("--weathered", nargs=3, type=float, required=True)
    ap.add_argument("--keep", type=float, default=0.12)
    ap.add_argument("--contrast", type=float, default=0.85)
    ap.add_argument("--report")
    a = ap.parse_args()

    im = Image.open(a.src).convert("RGB")
    w, h = im.size
    src = np.asarray(im)
    fresh = np.array(a.fresh, np.float32)
    weath = np.array(a.weathered, np.float32)
    yf, yw = float(lum(fresh)), float(lum(weath))

    # the scan's luminance statistics, from a sample
    step = max(1, (w * h) // 2_000_000)
    samp = to_linear(src.reshape(-1, 3)[::step])
    ys = lum(samp)
    used = ys > 0.002  # the atlas's empty padding is no part of the stone
    samp, ys = samp[used], ys[used]
    green_s = np.clip((samp[:, 1] / np.maximum(0.5 * (samp[:, 0] + samp[:, 2]), 1e-4) - 1.04) / 0.12, 0, 1)
    med = float(np.median(ys[green_s < 0.5])) if (green_s < 0.5).any() else float(np.median(ys))
    p05, p95 = np.percentile(ys, [5, 95])
    # the bed's middle is the stone's mean albedo, not its median: a scan with
    # bright grains would otherwise come out near the fresh colour
    y_mid = 0.5 * (yf + yw) / float(np.mean(np.power(np.maximum(ys, 1e-5) / med, a.contrast)))

    out = np.empty((h, w, 3), np.uint8)
    band = 512
    for r0 in range(0, h, band):
        rgb = to_linear(src[r0:r0 + band])
        y = lum(rgb)
        green = np.clip((rgb[..., 1] / np.maximum(0.5 * (rgb[..., 0] + rgb[..., 2]), 1e-4) - 1.04) / 0.12, 0, 1)
        # luminance: the scan's, relative to its median, on the bed's middle
        yt = y_mid * np.power(np.maximum(y, 1e-5) / med, a.contrast)
        yt = yt * (1 - green) + y_mid * np.power(np.maximum(y, 1e-5) / med, 0.3) * green
        # hue: between weathered and fresh by where the texel sits in the scan's range
        t = np.clip((y - p05) / max(p95 - p05, 1e-5), 0, 1)[..., None]
        tgt = weath * (1 - t) + fresh * t
        chroma_t = tgt / np.maximum(lum(tgt), 1e-5)[..., None]
        chroma_s = rgb / np.maximum(y, 1e-5)[..., None]
        k = (a.keep * (1 - green))[..., None]
        chroma = chroma_t * (1 - k) + chroma_s * k
        out[r0:r0 + band] = to_srgb(chroma * yt[..., None])
    img = Image.fromarray(out)
    if a.dst.lower().endswith((".jpg", ".jpeg")):
        img.save(a.dst, quality=95, subsampling=0)
    else:
        img.save(a.dst)
    res = to_linear(out.reshape(-1, 3)[::step])
    rep = {"src": a.src, "dst": a.dst, "size": [w, h], "scan_median_luminance": round(med, 4),
           "green_share": round(float((green_s > 0.5).mean()), 4),
           "mean_albedo_out": [round(float(c), 4) for c in res.mean(axis=0)],
           "bed": {"fresh": a.fresh, "weathered": a.weathered}}
    print(json.dumps(rep))
    if a.report:
        with open(a.report, "w") as f:
            json.dump(rep, f, indent=1)


main()
