"""The numbers that help the eye judge a frame beside a photograph.

Each takes an image as a float array in display space (sRGB, 0..1, H x W x 3)
and returns plain numbers, so a frame and a photograph are measured the same
way. Plain numpy: no Houdini. The numbers help; the eye decides.

  luma_histogram   brightness histogram, and its 1st/50th/99th percentiles
  saturation       HSV saturation: median and 95th percentile
  spectrum         detail by size: radially averaged power, its log-log slope
                   (photographs of land sit near -2 to -3; smooth CG falls steeper)
  repeats          the strongest off-centre peak of the autocorrelation of the
                   detail: a tiled texture or a repeated stamp shows as a high one
  spacing          Clark-Evans ratio of the local maxima of the detail: about 1
                   for random, above 1.3 evenly spaced, below 1 clustered

Tested by test_metrics.py.
"""
import numpy as np

LUMA = np.array([0.2126, 0.7152, 0.0722])


def luma(img):
    return np.asarray(img, np.float64)[..., :3] @ LUMA


def luma_histogram(img, bins=32):
    y = luma(img)
    h, _ = np.histogram(y, bins=bins, range=(0, 1))
    p1, p50, p99 = np.percentile(y, [1, 50, 99])
    return dict(hist=(h / max(1, h.sum())).tolist(), p1=float(p1), p50=float(p50), p99=float(p99))


def saturation(img):
    a = np.asarray(img, np.float64)[..., :3]
    mx, mn = a.max(-1), a.min(-1)
    s = np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0.0)
    return dict(median=float(np.median(s)), p95=float(np.percentile(s, 95)))


def _square(y, n=None):
    h, w = y.shape
    n = n or min(h, w)
    y0, x0 = (h - n) // 2, (w - n) // 2
    return y[y0:y0 + n, x0:x0 + n]


def spectrum(img, n=None):
    """Radially averaged power spectrum of the luma (Hann window), and the
    slope of log power against log frequency over the middle of the band."""
    y = _square(luma(img), n)
    y = y - y.mean()
    m = y.shape[0]
    win = np.outer(np.hanning(m), np.hanning(m))
    p = np.abs(np.fft.fftshift(np.fft.fft2(y * win))) ** 2
    c = m // 2
    yy, xx = np.indices(p.shape)
    r = np.hypot(yy - c, xx - c).astype(int)
    radial = np.bincount(r.ravel(), p.ravel()) / np.maximum(np.bincount(r.ravel()), 1)
    f = np.arange(radial.size)
    band = (f >= max(2, m // 64)) & (f <= m // 4)
    slope = float(np.polyfit(np.log(f[band]), np.log(radial[band] + 1e-20), 1)[0])
    return dict(slope=slope, radial=radial[: m // 2].tolist(), fineShare=fine_share(radial, m))


# the gate: fine detail (2 to 4 px a cycle) against middle detail (16 to 32 px)
FINE, MID = (0.25, 0.5), (1 / 32, 1 / 16)
SMOOTH_FLOOR = 0.5


def fine_share(radial, m):
    """Power at the finest sizes over power at middle sizes: scale-free, so a
    darker or flatter-lit picture is not called smooth for that alone."""
    radial = np.asarray(radial, np.float64)
    f = np.arange(radial.size) / m
    fine = radial[(f >= FINE[0]) & (f < FINE[1])]
    mid = radial[(f >= MID[0]) & (f < MID[1])]
    if not fine.size or not mid.size:
        return float('nan')
    return float(fine.mean() / max(mid.mean(), 1e-30))


def cross_fine_share(img_a, img_b, n=None):
    """fine_share of what two renders of the same frame with different seeds
    have in common: the real part of one's spectrum times the other's
    conjugate keeps the picture and averages the render noise away, so noise
    is never taken for detail."""
    a, b = _square(luma(img_a), n), _square(luma(img_b), n)
    m = a.shape[0]
    win = np.outer(np.hanning(m), np.hanning(m))
    fa = np.fft.fftshift(np.fft.fft2((a - a.mean()) * win))
    fb = np.fft.fftshift(np.fft.fft2((b - b.mean()) * win))
    p = np.real(fa * np.conj(fb))
    c = m // 2
    yy, xx = np.indices(p.shape)
    r = np.hypot(yy - c, xx - c).astype(int)
    radial = np.bincount(r.ravel(), p.ravel()) / np.maximum(np.bincount(r.ravel()), 1)
    return fine_share(np.maximum(radial, 0), m)


FLAT_LIMIT = 0.15          # PLAN.md: more than 15% of the ground and rock flat fails
TILES_ACROSS = 30          # 32 px tiles on a 960 frame, as the manager measures


def _linear_luma(img):
    a = np.where(img[..., :3] <= 0.04045, img[..., :3] / 12.92, ((img[..., :3] + 0.055) / 1.055) ** 2.4)
    return a @ np.array([0.2126, 0.7152, 0.0722])


def _highpass(L, scale=1.0):
    """Contrast at about 3 to 8 pixels (of a 960 frame): a 1.2 px blur less a 4 px one."""
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(L, 1.2 * scale) - gaussian_filter(L, 4.0 * scale)


def sky_tiles(img, n):
    """Tiles of sky: neutral or blue (desert ground is redder than it is
    blue) or among the brightest, and joined to the top edge."""
    from scipy.ndimage import label
    h, w = img.shape[:2]
    rows, cols = h // n, w // n
    t = img[:rows * n, :cols * n, :3].reshape(rows, n, cols, n, 3).mean(axis=(1, 3))
    lum = t @ np.array([0.2126, 0.7152, 0.0722])
    cand = (t[..., 2] >= t[..., 0]) | (lum >= 0.85 * lum.max())
    lab, _ = label(cand)
    top = set(lab[0][lab[0] > 0].tolist())
    return np.isin(lab, list(top)) if top else np.zeros_like(cand)


def tile_detail(img, n, pair=None):
    """Fine contrast in each n x n tile: the high-passed luma's spread over
    the tile's mean luma. With `pair` (a second render, another seed) only
    what both share counts, so render noise is not taken for detail."""
    L = _linear_luma(img)
    h, w = L.shape
    rows, cols = h // n, w // n
    tiles = lambda A: A[:rows * n, :cols * n].reshape(rows, n, cols, n)
    scale = w / 960
    a = tiles(_highpass(L, scale))
    mean = tiles(L).mean(axis=(1, 3))
    if pair is None:
        spread = a.std(axis=(1, 3))
    else:
        b = tiles(_highpass(_linear_luma(pair), scale))
        cov = (a * b).mean(axis=(1, 3)) - a.mean(axis=(1, 3)) * b.mean(axis=(1, 3))
        spread = np.sqrt(np.maximum(cov, 0))
    return spread / np.maximum(mean, 1e-3)


FLAT_FLOOR = 0.02          # contrast under this is flat (the manager's measure; assembly.md)


def flat_share(img, pair=None, floor=FLAT_FLOOR, across=TILES_ACROSS, depth=None):
    """Share of the ground-and-rock tiles that are flat, and how many tiles counted.
    `depth` (metres, inf for sky, the frame's size) marks the sky exactly; else
    the sky is told by colour."""
    n = max(8, img.shape[1] // across)
    d = tile_detail(img, n, pair)
    if depth is not None:
        rows, cols = d.shape
        far = ~np.isfinite(depth) | (depth > 1e6)
        sky = far[:rows * n, :cols * n].reshape(rows, n, cols, n).mean(axis=(1, 3)) > 0.5
    else:
        sky = sky_tiles(img, n)
    land = ~sky
    if not land.any():
        return dict(share=float('nan'), tiles=0, verdict='no ground')
    share = float((d[land] < floor).mean())
    return dict(share=share, tiles=int(land.sum()), median=float(np.median(d[land])),
                verdict='pass' if share <= FLAT_LIMIT else 'FAIL: FLAT')


def smooth_gate(frame_share, ref_shares, floor=SMOOTH_FLOOR):
    """FAIL when the frame keeps less than `floor` of the photographs' median
    share of fine detail: soft form, blurred texture, a denoiser's smear."""
    refs = [s for s in ref_shares if s == s]
    if not refs or frame_share != frame_share:
        return dict(verdict='no photographs', ratio=float('nan'))
    ratio = frame_share / float(np.median(refs))
    return dict(verdict='pass' if ratio >= floor else 'FAIL: SMOOTH', ratio=float(ratio), floor=floor)


def detail(y, sigma=2.0):
    """The luma less its blur: what is left is the texture, not the light."""
    from scipy.ndimage import gaussian_filter
    return y - gaussian_filter(y, sigma * 4)


def repeats(img, n=512, guard=6):
    """Highest normalised autocorrelation of the detail away from the centre
    (beyond `guard` pixels): 0 for none, 1 for an exact repeat."""
    y = detail(_square(luma(img), min(n, *np.asarray(img).shape[:2])))
    y = y - y.mean()
    f = np.fft.fft2(y)
    ac = np.real(np.fft.ifft2(f * np.conj(f)))
    ac = np.fft.fftshift(ac) / max(ac.flat[0], 1e-20)
    c = ac.shape[0] // 2
    yy, xx = np.indices(ac.shape)
    far = np.hypot(yy - c, xx - c) > guard
    # only the middle half of the lags: the far ones wrap around
    q = ac.shape[0] // 4
    mid = (abs(yy - c) < q) & (abs(xx - c) < q)
    k = np.argmax(np.where(far & mid, ac, -np.inf))
    py, px = np.unravel_index(k, ac.shape)
    return dict(peak=float(ac[py, px]), at=[int(px - c), int(py - c)])


def local_maxima(y, size=9, thresh=None):
    from scipy.ndimage import maximum_filter
    m = (y == maximum_filter(y, size=size))
    if thresh is None:
        thresh = y.mean() + y.std()
    pts = np.argwhere(m & (y > thresh))
    return pts.astype(np.float64)


def clark_evans(pts, area):
    """Mean nearest-neighbour distance over that of a random pattern of the same density."""
    from scipy.spatial import cKDTree
    if len(pts) < 3:
        return float('nan')
    d, _ = cKDTree(pts).query(pts, k=2)
    mean = d[:, 1].mean()
    expected = 0.5 / np.sqrt(len(pts) / area)
    return float(mean / expected)


def spacing(img, size=9):
    y = detail(luma(img))
    pts = local_maxima(y, size)
    h, w = y.shape
    # keep away from the edges, where a point's neighbours are cut off
    keep = (pts[:, 0] > size) & (pts[:, 0] < h - size) & (pts[:, 1] > size) & (pts[:, 1] < w - size)
    pts = pts[keep]
    return dict(count=int(len(pts)), clarkEvans=clark_evans(pts, (h - 2 * size) * (w - 2 * size)))


def all_numbers(img):
    return dict(luma=luma_histogram(img), saturation=saturation(img), spectrum=spectrum(img), repeats=repeats(img), spacing=spacing(img))
