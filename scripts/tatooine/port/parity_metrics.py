"""Two frames of one camera, measured: the Houdini frame against the site's.

    python scripts/tatooine/port/parity_metrics.py <houdini image> <site image> <out dir> [--size auto|WxH] [--depth depth.npy]
    python scripts/tatooine/port/parity_metrics.py --check <houdini image> [depth.npy]   (prints {"fault": null or why})

Writes <out dir>/houdini.jpg, site.jpg, diff.jpg (absolute difference, 4x, and the SSIM map's dark where they disagree) and
metrics.json. Both images are brought to the comparison size first: by default the smaller of the two (the Houdini gate
frames are 480 x 270 or 960 x 540), so neither is blown up and the detail measure stays fair.

Measured on sRGB 0..1: SSIM (Gaussian 11 x 11, sigma 1.5, on luma), the means of R/G and R/B, mean saturation (HSV),
the luminance histogram (32 bins, its 5th, 50th and 95th percentiles) and its Wasserstein distance, and detail: the mean
gradient magnitude and the Laplacian variance of the luma, as a ratio site / Houdini (above 1: the site has at least
Houdini's fine detail). With --depth (Houdini's camera depth in metres, 0 on the sky) the colour is also measured on the
sky and on the land apart, so a gap can be put to the lane that owns it.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, laplace


def load(p, size):
    im = Image.open(p).convert("RGB")
    if im.size != size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float64) / 255.0


def luma(a):
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def ssim_map(x, y):
    c1, c2 = 0.01**2, 0.03**2
    f = lambda a: gaussian_filter(a, 1.5, truncate=3.5)
    mx, my = f(x), f(y)
    sxx, syy, sxy = f(x * x) - mx * mx, f(y * y) - my * my, f(x * y) - mx * my
    return ((2 * mx * my + c1) * (2 * sxy + c2)) / ((mx * mx + my * my + c1) * (sxx + syy + c2))


def saturation(a):
    mx, mn = a.max(-1), a.min(-1)
    return np.where(mx > 1e-4, (mx - mn) / np.maximum(mx, 1e-4), 0.0)


def colour(a, mask):
    p = a[mask]
    return {
        "R/G": float(p[:, 0].mean() / max(p[:, 1].mean(), 1e-6)), "R/B": float(p[:, 0].mean() / max(p[:, 2].mean(), 1e-6)),
        "saturation": float(saturation(p).mean()), "meanLuma": float(luma(p).mean()),
    }


def stats(a):
    L = luma(a)
    g = np.hypot(*np.gradient(L))
    hist, _ = np.histogram(L, bins=32, range=(0, 1))
    return {
        "R/G": float(a[..., 0].mean() / max(a[..., 1].mean(), 1e-6)), "R/B": float(a[..., 0].mean() / max(a[..., 2].mean(), 1e-6)),
        "saturation": float(saturation(a).mean()), "meanLuma": float(L.mean()),
        "p5Luma": float(np.percentile(L, 5)), "p50Luma": float(np.percentile(L, 50)), "p95Luma": float(np.percentile(L, 95)),
        "gradient": float(g.mean()), "laplacianVar": float(laplace(L).var()), "hist": (hist / hist.sum()).tolist(),
    }


def regions(h, s, depth, size):
    z = np.load(depth).astype(np.float32)
    z = np.asarray(Image.fromarray(z, "F").resize(size, Image.NEAREST))
    sky = z <= 0
    f = float(sky.mean())
    if not 0.005 < f < 0.995:
        return None
    return {name: {"fraction": float(m.mean()), "houdini": colour(h, m), "site": colour(s, m)} for name, m in (("sky", sky), ("land", ~sky))}


def fault(frame, depth=None):
    """Why a Houdini frame cannot be a reference, or None: flat (tat-scene's own refusal, luma std under 0.02, as the
    empty heartland gate is), or upside down (the near ground in the top third and the far land in the bottom one)."""
    L = luma(np.asarray(Image.open(frame).convert("RGB"), np.float64) / 255.0)
    if L.std() < 0.02:
        return f"flat frame (luma std {L.std():.3f} < 0.02)"
    if depth and Path(depth).exists():
        z = np.load(depth).astype(np.float64)
        z = z[..., 0] if z.ndim == 3 else z
        z = np.where(z > 0, z, 1e9)
        third = z.shape[0] // 3
        top, bottom = np.median(z[:third]), np.median(z[-third:])
        if top < bottom:
            return f"upside down (median depth {top:.0f} m at the top, {bottom:.0f} m at the bottom)"
    return None


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--check":
        print(json.dumps({"fault": fault(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)}))
        return
    ap = argparse.ArgumentParser()
    ap.add_argument("houdini")
    ap.add_argument("site")
    ap.add_argument("out")
    ap.add_argument("--size", default="auto")
    ap.add_argument("--depth", default=None)
    a = ap.parse_args()
    if a.size == "auto":
        hw, sw = Image.open(a.houdini).size, Image.open(a.site).size
        size = hw if hw[0] <= sw[0] else sw
    else:
        size = tuple(int(v) for v in a.size.split("x"))
    h, s = load(a.houdini, size), load(a.site, size)
    sm = ssim_map(luma(h), luma(s))
    hs, ss = stats(h), stats(s)
    cdf = lambda x: np.cumsum(x["hist"])
    emd = float(np.abs(cdf(hs) - cdf(ss)).sum() / 32)
    m = {
        "size": list(size), "houdini": {k: v for k, v in hs.items() if k != "hist"}, "site": {k: v for k, v in ss.items() if k != "hist"},
        "ssim": float(sm.mean()), "luminanceHistogramDistance": emd,
        "ratio": {"R/G": ss["R/G"] / hs["R/G"], "R/B": ss["R/B"] / hs["R/B"], "saturation": ss["saturation"] / max(hs["saturation"], 1e-6),
                  "gradient": ss["gradient"] / max(hs["gradient"], 1e-6), "laplacianVar": ss["laplacianVar"] / max(hs["laplacianVar"], 1e-9),
                  "meanLuma": ss["meanLuma"] / max(hs["meanLuma"], 1e-6)},
        "histograms": {"houdini": hs["hist"], "site": ss["hist"]},
        "regions": regions(h, s, a.depth, size) if a.depth else None,
    }
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    to8 = lambda x: Image.fromarray(np.round(np.clip(x, 0, 1) * 255).astype(np.uint8))
    to8(h).save(out / "houdini.jpg", quality=93)
    to8(s).save(out / "site.jpg", quality=93)
    d = np.clip(np.abs(h - s) * 4, 0, 1)
    dark = np.clip((1 - sm) / 1.0, 0, 1)[..., None]
    to8(d * 0.6 + np.concatenate([dark, dark * 0.3, dark * 0.3], -1) * 0.4).save(out / "diff.jpg", quality=93)
    # for the eye: Houdini above, the site below, both at 960 x 540 from the originals
    sheet = Image.new("RGB", (960, 1084), (255, 255, 255))
    for i, p in enumerate((a.houdini, a.site)):
        sheet.paste(Image.open(p).convert("RGB").resize((960, 540), Image.LANCZOS), (0, i * 544))
    sheet.save(out / "sheet.jpg", quality=88)
    (out / "metrics.json").write_text(json.dumps(m, indent=1))
    print(json.dumps({k: m[k] for k in ("ssim", "luminanceHistogramDistance", "ratio")}))


if __name__ == "__main__":
    main()
