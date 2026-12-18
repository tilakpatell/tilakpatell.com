"""Two frames of one camera, measured: the Houdini frame against the site's.

    python scripts/tatooine/port/parity_metrics.py <houdini image> <site image> <out dir> [--size 960x540]

Writes <out dir>/houdini.jpg, site.jpg, diff.jpg (absolute difference, 4x, and the SSIM map's dark where they disagree) and
metrics.json. Both images are brought to the comparison size (Lanczos down for the site, up or down for Houdini) first.

Measured on sRGB 0..1: SSIM (Gaussian 11 x 11, sigma 1.5, on luma), the means of R/G and R/B, mean saturation (HSV),
the luminance histogram (32 bins) and its Wasserstein distance, and detail: the mean gradient magnitude and the
Laplacian variance of the luma, as a ratio site / Houdini (above 1: the site has at least Houdini's fine detail).
"""

import argparse
import json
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


def stats(a):
    L = luma(a)
    g = np.hypot(*np.gradient(L))
    hist, _ = np.histogram(L, bins=32, range=(0, 1))
    return {
        "R/G": float(a[..., 0].mean() / max(a[..., 1].mean(), 1e-6)), "R/B": float(a[..., 0].mean() / max(a[..., 2].mean(), 1e-6)),
        "saturation": float(saturation(a).mean()), "meanLuma": float(L.mean()), "p5Luma": float(np.percentile(L, 5)), "p95Luma": float(np.percentile(L, 95)),
        "gradient": float(g.mean()), "laplacianVar": float(laplace(L).var()), "hist": (hist / hist.sum()).tolist(),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("houdini")
    ap.add_argument("site")
    ap.add_argument("out")
    ap.add_argument("--size", default="960x540")
    a = ap.parse_args()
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
    }
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    to8 = lambda x: Image.fromarray(np.round(np.clip(x, 0, 1) * 255).astype(np.uint8))
    to8(h).save(out / "houdini.jpg", quality=93)
    to8(s).save(out / "site.jpg", quality=93)
    d = np.clip(np.abs(h - s) * 4, 0, 1)
    dark = np.clip((1 - sm) / 1.0, 0, 1)[..., None]
    to8(d * 0.6 + np.concatenate([dark, dark * 0.3, dark * 0.3], -1) * 0.4).save(out / "diff.jpg", quality=93)
    (out / "metrics.json").write_text(json.dumps(m, indent=1))
    print(json.dumps({k: m[k] for k in ("ssim", "luminanceHistogramDistance", "ratio")}))


if __name__ == "__main__":
    main()
