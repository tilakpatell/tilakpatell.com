"""The near-rock scan's maps, made into the rock it stands for:
moss and everything green taken out, its mean colour and spread moved to the
target rock (log luminance and two log colour ratios), the scan's own fine
variation kept. Writes albedo (sRGB), rough, normal at 8K (near) and 4K (mid)
into work/near/<id>/ and returns the measured statistics.

    python -I texprep.py <id> <rock: limestone|sandstone>
"""
import argparse
import json
import os
import sys

import numba
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import near_scanmesh as scanmesh  # noqa: E402

Image.MAX_IMAGE_PIXELS = None

# Targets, linear albedo. limestone: tat-surfaces' limestone_cap albedo.png as it renders
# (measured over the map); its chroma spread is floored (ours) so that the rock is not one paint.
# sandstone: ours, from refs/wall Sidi-Bouhlel-2 and -3 (lit rock, linearised) and the
# land stand-in's base (0.42, 0.29, 0.19); the photos' spread includes their light, so it is ours.
TARGETS = {
    'limestone': dict(mean=(0.347, 0.309, 0.262), slog=0.22, sc1=0.035, sc2=0.035,
                      source='surfaces/limestone_cap/albedo.png (mean, log-luminance spread); chroma spread ours'),
    'sandstone': dict(mean=(0.40, 0.29, 0.19), slog=0.30, sc1=0.06, sc2=0.08,
                      source='ours, from refs/wall/Sidi-Bouhlel-2.jpg and -3.jpg'),
}

LUT = np.where(np.arange(256) / 255 <= 0.04045, np.arange(256) / 255 / 12.92,
               ((np.arange(256) / 255 + 0.055) / 1.055) ** 2.4).astype(np.float32)


def to_srgb8(x):
    x = np.clip(x, 0, 1)
    y = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)
    return (y * 255 + 0.5).astype(np.uint8)


@numba.njit(cache=True)
def _uvmask(U, V, T, W, H, out):
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        x0, y0, x1, y1, x2, y2 = U[i0], V[i0], U[i1], V[i1], U[i2], V[i2]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        for py in range(max(int(min(y0, y1, y2)) - 1, 0), min(int(max(y0, y1, y2)) + 2, H)):
            for px in range(max(int(min(x0, x1, x2)) - 1, 0), min(int(max(x0, x1, x2)) + 2, W)):
                cx, cy = px + 0.5, py + 0.5
                l0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) / den
                l1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) / den
                l2 = 1 - l0 - l1
                e = -0.02
                if l0 >= e and l1 >= e and l2 >= e:
                    out[py, px] = 1


def uv_mask(UV, T, size):
    m = np.zeros((size, size), np.uint8)
    _uvmask(UV[:, 0] * size, UV[:, 1] * size, np.ascontiguousarray(T), size, size, m)
    return m.astype(bool)


def masked_blur(x, w, sigma):
    """Normalised convolution: the mean of x where w, spread over the holes."""
    num = ndimage.gaussian_filter(x * w, sigma)
    den = ndimage.gaussian_filter(w.astype(np.float32), sigma)
    return num / np.maximum(den, 1e-4)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('sid')
    ap.add_argument('rock', choices=sorted(TARGETS))
    ap.add_argument('--master', default=scanmesh.MASTER)
    a = ap.parse_args(argv)
    tg = TARGETS[a.rock]
    work = os.path.join(a.master, 'walls', 'work', 'near')
    out = os.path.join(work, a.sid); os.makedirs(out, exist_ok=True)
    z = np.load(os.path.join(work, f'{a.sid}_prep.npz'))
    m = scanmesh.load(a.sid, a.master)
    img = m['images']
    pick = lambda s: img[[k for k in img if k.endswith(s)][0]]

    src = np.asarray(Image.open(pick('diff')).convert('RGB'))
    S = src.shape[0]
    x = LUT[src]                                    # linear, (S, S, 3) float32
    del src
    used = uv_mask(z['UV'], z['T'], S)
    used_s = used[::8, ::8]

    # --- moss, grass, lichen: everything green; and the grey-blue stains --------------------
    eps = 1e-4
    L = x.mean(2) + eps
    c1 = np.log((x[..., 0] + eps) / (x[..., 1] + eps))     # red over green
    c2 = np.log((x[..., 1] + eps) / (x[..., 2] + eps))     # green over blue
    # rock is red over green and green over blue; green things have c1 <= 0, blue stains c2 <= 0
    w = np.maximum(smoothstep(0.06, -0.02, c1), 0.7 * smoothstep(0.08, -0.04, c2)).astype(np.float32)
    w = np.maximum(w, ndimage.grey_dilation(w[::2, ::2], size=3).repeat(2, 0).repeat(2, 1)[:S, :S] * 0.8)
    rockw = (used & (w < 0.2)).astype(np.float32)
    # the local rock around a green patch, from a small copy
    k = 8
    sm = lambda v: v[::k, ::k]
    ref = {}
    for name, v in (('L', np.log(L)), ('c1', c1), ('c2', c2)):
        r = masked_blur(sm(v), sm(rockw), 24)
        ref[name] = ndimage.zoom(r, k, order=1)[:S, :S]
    loc = ndimage.zoom(masked_blur(sm(np.log(L)), np.ones_like(sm(rockw)), 6), k, order=1)[:S, :S]
    greenshare = float((w[used] > 0.5).mean())
    # colour of a moss texel: the rock's; its brightness: its own fine detail around the rock's level
    c1 = c1 + w * (ref['c1'] - c1)
    c2 = c2 + w * (ref['c2'] - c2)
    lL = np.log(L) + w * (ref['L'] - loc)
    del L, loc

    # --- mean and spread to the target rock ------------------------------------------------
    us = used[::4, ::4]
    st = lambda v: (float(v[::4, ::4][us].mean()), float(v[::4, ::4][us].std()))
    (mL, sL), (m1, s1), (m2, s2) = st(lL), st(c1), st(c2)
    t = np.array(tg['mean'])
    tL = np.log(t.mean()); t1 = np.log(t[0] / t[1]); t2 = np.log(t[1] / t[2])
    # two bands: the broad colour moves to the target's spread, the fine variation of the scan
    # (grains, crusts, cracks; under ~15 cm) is kept at FINE of its own strength
    FINE = 0.85
    def bands(v, mean):
        lo = ndimage.zoom(masked_blur(sm(v), sm(used.astype(np.float32)), 8), k, order=1)[:S, :S]
        return lo, v - lo
    def move(v, mean, spread, target_mean, target_spread, most=3.0):
        lo, hi = bands(v, mean)
        sh = float(hi[::4, ::4][us].std()) * FINE
        sl = float(lo[::4, ::4][us].std())
        want = np.sqrt(max(target_spread ** 2 - sh ** 2, (0.35 * target_spread) ** 2))
        kl = min(want / max(sl, 1e-4), most)
        return target_mean + (lo - mean) * kl + hi * FINE, dict(fine=round(sh, 4), broad=round(sl, 4), broadScale=round(kl, 3))
    lL, bL = move(lL, mL, sL, tL, tg['slog'])
    c1, b1 = move(c1, m1, s1, t1, tg['sc1'])
    c2, b2 = move(c2, m2, s2, t2, tg['sc2'])
    # back to rgb with the mean of the three = exp(lL)
    g = np.ones_like(c1); r = np.exp(c1); b = np.exp(-c2)
    sc = 3 * np.exp(lL) / (r + g + b)
    y = np.stack([r * sc, g * sc, b * sc], -1)
    # the mean of exp(log) is above exp(mean log): put the linear mean on the target exactly
    mean_now = y[::4, ::4][us].mean(0)
    y *= (t / mean_now)[None, None, :]
    y = np.clip(y, 0.005, 0.95)
    stats = dict(rock=a.rock, target=tg, scan=dict(logLumMean=mL, logLumSpread=sL, c1=(m1, s1), c2=(m2, s2)),
                 greenShare=round(greenshare, 4), bands=dict(L=bL, c1=b1, c2=b2), fineKept=FINE, result=dict(mean=y[::4, ::4][us].mean(0).round(4).tolist()))
    # fill unused texels by pulling the used ones outward (no dark bleed at the seams)
    alb = to_srgb8(y)
    del y, c1, c2, lL, r, g, b, sc
    dist, (iy, ix) = ndimage.distance_transform_edt(~used[::1, ::1], return_indices=True)
    alb = alb[iy, ix]
    del dist, iy, ix
    Image.fromarray(alb).save(os.path.join(out, 'albedo_8k.jpg'), quality=95, subsampling=0)
    Image.fromarray(alb).resize((S // 2, S // 2), Image.LANCZOS).save(os.path.join(out, 'albedo_4k.jpg'), quality=95, subsampling=0)
    del alb

    # roughness: Poly Haven's arm (G); a dry desert rock is never glossy
    arm = np.asarray(Image.open(pick('rough')).convert('RGB'))
    rgh = arm[..., 1].astype(np.float32) / 255
    rgh = (0.62 + 0.33 * rgh).clip(0.6, 0.97)
    rg8 = (rgh * 255 + 0.5).astype(np.uint8)
    Image.fromarray(rg8).save(os.path.join(out, 'rough_8k.png'))
    Image.fromarray(rg8).resize((S // 2, S // 2), Image.LANCZOS).save(os.path.join(out, 'rough_4k.png'))
    del arm, rgh, rg8
    nrm = Image.open(pick('nor_gl')).convert('RGB')
    nrm.save(os.path.join(out, 'normal_8k.png'))
    nrm.resize((S // 2, S // 2), Image.LANCZOS).save(os.path.join(out, 'normal_4k.png'))
    np.save(os.path.join(out, 'used_1k.npy'), used[::8, ::8])
    json.dump(stats, open(os.path.join(out, 'colour.json'), 'w'), indent=1)
    print(json.dumps(stats))


if __name__ == '__main__':
    main()
