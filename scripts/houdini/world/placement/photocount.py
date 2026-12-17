"""Count the stones in a photograph taken straight down, to fit a size curve
to nature and not to taste.

    python photocount.py PHOTO OUT_DIR --cm-per-px S [--mask X0 Y0 X1 Y1 ...]
                         [--dark | --light] [--placed PLACED.npz --box X0 Z0 SIZE]

The stones are told from the sand between them by brightness (Otsu's
threshold; `--dark` when the stones are darker than the sand, as varnished
pavement is). Each stone's b axis is the short axis of the ellipse with its
area and second moments. Touching stones that the threshold joins are pulled
apart by an opening first; what it cannot part is counted as one larger stone,
so the curve's tail is a little heavy (say so beside it).

The scale comes from something of known size in the frame (a boot, a coin, a
hammer), measured by hand in pixels and given as centimetres a pixel; its
uncertainty (some 10 to 15 per cent for a boot) moves the whole curve along
the size axis and not its shape.

Writes OUT_DIR/<photo>.json (the counts, cover, the fitted log-normal and
power tail) and OUT_DIR/<photo>-curve.png (the exceedance curve, and the
placed stones' beside it when --placed is given) and <photo>-mask.png.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sizes  # noqa: E402


def otsu(v):
    h, e = np.histogram(v, 256)
    p = h / h.sum()
    w = np.cumsum(p)
    m = np.cumsum(p * (e[:-1] + e[1:]) / 2)
    mt = m[-1]
    s = (mt * w - m) ** 2 / np.maximum(w * (1 - w), 1e-12)
    return e[np.argmax(s) + 1]


def stones(img, dark=True, open_px=2, masks=(), seed_px=30, core_share=0.6):
    """Label the stones; return the label image, b and a axes in pixels, and
    the share of the unmasked frame they cover."""
    a = np.asarray(img.convert('RGB'), np.float32) / 255
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    # sand is pale and little coloured; stones are darker (or, for light pebbles, the other way)
    # blurred enough that a stone's own pits and crystals do not cut it up
    lum = ndimage.gaussian_filter(lum, 2.0)
    keep = np.ones(lum.shape, bool)
    for x0, y0, x1, y1 in masks:
        keep[int(y0):int(y1), int(x0):int(x1)] = False
    t = otsu(lum[keep])
    st = (lum < t) if dark else (lum > t)
    st &= keep
    st = ndimage.binary_opening(st, iterations=open_px)
    st = ndimage.binary_fill_holes(st)
    # part touching stones: a seed is the core of a stone, where it is nearly as far from
    # the sand as anywhere near it; two stones meet at a neck, which is not a core
    dist = ndimage.distance_transform_edt(st)
    core = (dist > core_share * ndimage.maximum_filter(dist, size=2 * seed_px + 1)) & (dist >= 1.5)
    seeds, n = ndimage.label(core)
    seeds = seeds.astype(np.int32)
    seeds[~st] = -1
    level = (255 * (1 - np.sqrt(dist / max(dist.max(), 1.0)))).astype(np.uint8)
    lab = ndimage.watershed_ift(level, seeds)
    lab[~st] = 0
    lab[lab < 0] = 0
    idx = np.arange(1, n + 1)
    area = ndimage.sum(np.ones_like(lum), lab, idx)
    cy = ndimage.mean(np.indices(lum.shape)[0], lab, idx)
    cx = ndimage.mean(np.indices(lum.shape)[1], lab, idx)
    yy, xx = np.indices(lum.shape)
    syy = ndimage.mean(yy.astype(np.float64) ** 2, lab, idx) - cy ** 2
    sxx = ndimage.mean(xx.astype(np.float64) ** 2, lab, idx) - cx ** 2
    sxy = ndimage.mean(xx.astype(np.float64) * yy, lab, idx) - cx * cy
    tr = sxx + syy
    det = sxx * syy - sxy ** 2
    disc = np.sqrt(np.maximum(tr ** 2 / 4 - det, 0))
    l1, l2 = tr / 2 + disc, np.maximum(tr / 2 - disc, 0)
    A = 4 * np.sqrt(l1)
    B = 4 * np.sqrt(l2)
    # touching the edge of the frame or a mask: its size is cut, leave it out
    edge = np.zeros(lum.shape, bool)
    edge[:2] = edge[-2:] = True
    edge[:, :2] = edge[:, -2:] = True
    edge |= ndimage.binary_dilation(~keep, iterations=2)
    cut = np.unique(lab[edge & (lab > 0)])
    whole = ~np.isin(idx, cut)
    cover = float(st[keep].mean())
    return lab, A[whole], B[whole], area[whole], cover, float(keep.sum()), t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('photo')
    ap.add_argument('out')
    ap.add_argument('--cm-per-px', type=float, required=True, help='at the full size of the photograph')
    ap.add_argument('--mask', type=float, nargs=4, action='append', default=[], help='x0 y0 x1 y1, full-size pixels')
    ap.add_argument('--light', action='store_true', help='the stones are paler than what lies between them')
    ap.add_argument('--work', type=int, default=1920, help='width to measure at')
    ap.add_argument('--min-px', type=float, default=5.0, help='the smallest b axis counted, in working pixels')
    ap.add_argument('--placed', help="a placed.npz to draw beside the photograph's curve")
    ap.add_argument('--box', type=float, nargs=3)
    a = ap.parse_args()
    img = Image.open(a.photo)
    k = a.work / img.width
    img = img.resize((a.work, int(round(img.height * k))), Image.LANCZOS)
    cm = a.cm_per_px / k
    masks = [[v * k for v in m] for m in a.mask]
    lab, A, B, area, cover, keep_px, t = stones(img, dark=not a.light, masks=masks)
    ok = B >= a.min_px
    D = B[ok] * cm / 100.0          # b axis, metres
    Da = A[ok] * cm / 100.0
    frame_m2 = keep_px * (cm / 100) ** 2
    dmin = a.min_px * cm / 100
    d50, sigma = sizes.fit_lognormal(D)
    Am2 = area[ok] * (cm / 100) ** 2
    cover_by_b = {str(s): round(float(Am2[D >= s].sum() / frame_m2), 3) for s in (0.002, 0.005, 0.008, 0.01, 0.015, 0.02, 0.04)}
    per_m2_by_b = {str(s): round(float((D >= s).sum() / frame_m2), 1) for s in (0.002, 0.005, 0.008, 0.01, 0.015, 0.02, 0.04)}
    tail = D[D >= np.quantile(D, 0.8)]
    b_tail, _, _, b_se = sizes.fit_power(tail, float(tail.min()))
    res = dict(photo=os.path.basename(a.photo), cmPerPx=a.cm_per_px, workCmPerPx=round(cm, 4),
               frameM2=round(frame_m2, 4), threshold=round(float(t), 3), cover=round(cover, 3),
               counted=int(D.size), perM2=round(D.size / frame_m2, 1), coverByB=cover_by_b, perM2ByB=per_m2_by_b, dminM=round(dmin, 4),
               bAxisPercentilesM={str(p): round(float(np.quantile(D, p / 100)), 4) for p in (10, 16, 50, 84, 90, 99)},
               maxM=round(float(D.max()), 3), bOverA=round(float(np.median(D / Da)), 2),
               lognormal=dict(d50=round(float(d50), 4), sigma=round(float(sigma), 3)),
               powerTail=dict(fromM=round(float(tail.min()), 4), b=round(float(b_tail), 2), se=round(float(b_se), 2)),
               note='touching stones the threshold joins count as one: the tail is a little heavy; '
                    'the scale is from a thing of known size and moves the curve along the size axis only')
    os.makedirs(a.out, exist_ok=True)
    stem = os.path.splitext(os.path.basename(a.photo))[0]
    placed = None
    if a.placed:
        P = np.load(a.placed)
        x, z, d = P['P'][:, 0], -P['P'][:, 2], P['D']  # Houdini frame: (east, up, -north)
        if a.box:
            x0, z0, s = a.box
            sel = (x >= x0) & (x <= x0 + s) & (z >= z0) & (z <= z0 + s)
            d = d[sel]
            area_m2 = s * s
        else:
            area_m2 = None
        d = d[d >= dmin]
        placed = d
        res['placed'] = dict(counted=int(d.size), perM2=round(d.size / area_m2, 1) if area_m2 else None,
                             bAxisPercentilesM={str(p): round(float(np.quantile(d, p / 100)), 4) for p in (10, 50, 90, 99)})
    json.dump(res, open(os.path.join(a.out, stem + '.json'), 'w'), indent=1)
    print(json.dumps(res, indent=1))
    curve(D, placed, frame_m2, res, os.path.join(a.out, stem + '-curve.png'))
    m = np.asarray(img.convert('RGB')).copy()
    edge = (lab > 0) & ((ndimage.maximum_filter(lab, 3) != lab) | (ndimage.minimum_filter(lab, 3) != lab))
    m[edge] = (255, 60, 0)
    Image.fromarray(m).save(os.path.join(a.out, stem + '-mask.png'))


def curve(D, placed, frame_m2, res, path, W=900, H=600):
    """Exceedance per square metre against b axis, log-log: the photograph's in
    orange, the placed stones' in blue."""
    img = Image.new('RGB', (W, H), (250, 248, 244))
    d = ImageDraw.Draw(img)
    L, R, T, Bm = 80, W - 30, 30, H - 60
    xs = np.log10(np.r_[D, placed if placed is not None else []])
    x0, x1 = np.floor(xs.min() * 2) / 2, np.ceil(xs.max() * 2) / 2
    y0, y1 = -0.5, np.ceil(np.log10(max(D.size / frame_m2, 1)) + 0.5)

    def X(v):
        return L + (v - x0) / (x1 - x0) * (R - L)

    def Y(v):
        return Bm - (v - y0) / (y1 - y0) * (Bm - T)

    for e in np.arange(x0, x1 + 1e-9, 0.5):
        d.line([X(e), T, X(e), Bm], fill=(225, 222, 215))
        d.text((X(e) - 18, Bm + 8), f'{10 ** e * 100:.3g} cm', fill=(60, 60, 60))
    for e in np.arange(np.ceil(y0), y1 + 1e-9, 1):
        d.line([L, Y(e), R, Y(e)], fill=(225, 222, 215))
        d.text((8, Y(e) - 6), f'{10 ** e:g}/m2', fill=(60, 60, 60))
    d.rectangle([L, T, R, Bm], outline=(120, 120, 120))

    def plot(v, per, col):
        v = np.sort(v)[::-1]
        n = np.arange(1, v.size + 1) / per
        pts = [(X(np.log10(a)), Y(np.log10(b))) for a, b in zip(v, n)]
        d.line(pts, fill=col, width=3)

    plot(D, frame_m2, (214, 110, 30))
    if placed is not None and res['placed'].get('perM2'):
        plot(placed, placed.size / res['placed']['perM2'], (40, 90, 170))
    d.text((L + 10, T + 8), f"stones larger than b, per square metre   photograph ({res['photo']}) orange"
           + ('   placed blue' if placed is not None else ''), fill=(30, 30, 30))
    d.text((L + 10, T + 24), f"photograph: d50 {res['lognormal']['d50'] * 100:.2f} cm, sigma {res['lognormal']['sigma']}, "
           f"cover {res['cover']}, tail b {res['powerTail']['b']}", fill=(30, 30, 30))
    img.save(path)


if __name__ == '__main__':
    main()
