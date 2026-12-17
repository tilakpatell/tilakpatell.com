"""Long walls: the maps of one wall, moved to our pale desert limestone.

    python -I long_tex.py <id> <out textures dir> --diffuse D [--normal N] [--rough R]
           --work <work/long/<id>> [--transfer 1.0] [--height-from normal|albedo]
           [--disp-max 0.12] [--delight 0]

albedo_8k.jpg / albedo_2k.jpg   sRGB: green taken out, colour moved to the photographs' limestone
normal_8k.png / normal_2k.png   raw, OpenGL (+y up the image)
rough_8k.png  / rough_2k.png    raw
disp_8k.png                     raw 16 bit: metres = (v - 0.5) * 2 * disp_max (in tex.json)
tex.json                        what was done, the colour statistics before and after
"""
import argparse
import json
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import fft as sfft
from scipy import ndimage

Image.MAX_IMAGE_PIXELS = None
REF = 'C:/Users/tilak/tatooine-master/refs/wall/Sidi-Bouhlel-2.jpg'
CHROMA_A, CHROMA_B = 0.6, 0.85   # ours: the photographs' warm light holds some of their colour; the albedo less, red least
TARGET_L = 68.0       # ours: pale limestone, albedo about 0.40 (L* 70), the photographs' hue
D65 = np.array([0.95047, 1.0, 1.08883], np.float32)
M_RGB2XYZ = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]], np.float32)
M_XYZ2RGB = np.linalg.inv(M_RGB2XYZ).astype(np.float32)


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def rgb_to_lab(rgb8):
    c = srgb_to_lin(rgb8.astype(np.float32) / 255.0)
    xyz = (c @ M_RGB2XYZ.T) / D65
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    L = 116 * f[..., 1] - 16
    a = 500 * (f[..., 0] - f[..., 1])
    b = 200 * (f[..., 1] - f[..., 2])
    return np.stack([L, a, b], -1).astype(np.float32)


def lab_to_rgb8(lab):
    fy = (lab[..., 0] + 16) / 116
    fx = fy + lab[..., 1] / 500
    fz = fy - lab[..., 2] / 200
    f = np.stack([fx, fy, fz], -1)
    xyz = np.where(f > 0.2069, f ** 3, (f - 16 / 116) / 7.787) * D65
    c = xyz @ M_XYZ2RGB.T
    return (lin_to_srgb(c) * 255 + 0.5).astype(np.uint8)


def chunks(h, n=1024):
    for r in range(0, h, n):
        yield slice(r, min(h, r + n))


def target_stats():
    im = np.asarray(Image.open(REF).convert('RGB'))
    h = im.shape[0]
    lab = rgb_to_lab(im[: int(h * 0.72)])
    lab = lab.reshape(-1, 3)
    lab = lab[(lab[:, 0] > 35) & (lab[:, 0] < 95)]        # sunlit and skylit rock, no deep shade
    return dict(mean=lab.mean(0).tolist(), std=lab.std(0).tolist())


def coverage(work, size):
    """Texels the mid mesh uses (st triangles), so padding does not count in the statistics."""
    d = np.load(os.path.join(work, 'mid.npz'))
    st = d['st'].reshape(-1, 3, 2)
    r = 2048
    img = Image.new('L', (r, r), 0)
    dr = ImageDraw.Draw(img)
    for t in st:
        dr.polygon([(u * r, (1 - v) * r) for u, v in t], fill=255)
    m = np.asarray(img.resize((size, size), Image.NEAREST)) > 0
    return ndimage.binary_erosion(m, iterations=4)


def seam_fade(work, size, near=2.0, far=12.0):
    s = np.load(os.path.join(work, 'uvseams.npz'))
    a, b = s['a'] * size, s['b'] * size           # glTF uv: v runs down the image, as rows do
    img = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(img)
    for p, q in zip(a, b):
        d.line([tuple(p), tuple(q)], fill=255, width=2)
    m = np.asarray(img) > 0
    dist = ndimage.distance_transform_edt(~m).astype(np.float32)
    t = np.clip((dist - near) / (far - near), 0, 1)
    return t * t * (3 - 2 * t)


def height_from_slopes(gx, gy, cutoff_texels):
    """Frankot-Chellappa: a height whose gradient is closest to (gx, gy), wavelengths
    longer than the cutoff taken away (they are the mesh's job, and seams spoil them)."""
    h, w = gx.shape
    fx = sfft.fftfreq(w).astype(np.float32)[None, :]
    fy = sfft.fftfreq(h).astype(np.float32)[:, None]
    Gx = sfft.fft2(gx, workers=4)
    Gy = sfft.fft2(gy, workers=4)
    denom = (2 * np.pi) * (fx * fx + fy * fy)
    denom[0, 0] = 1
    Hf = (-1j * fx * Gx - 1j * fy * Gy) / denom
    del Gx, Gy
    f2 = fx * fx + fy * fy
    Hf *= (1 - np.exp(-f2 * (cutoff_texels ** 2))).astype(np.float32)
    Hf[0, 0] = 0
    return np.real(sfft.ifft2(Hf, workers=4)).astype(np.float32)


def highpass(x, sigma):
    return x - ndimage.gaussian_filter(x, sigma)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('id')
    ap.add_argument('out')
    ap.add_argument('--diffuse', required=True)
    ap.add_argument('--normal')
    ap.add_argument('--rough')
    ap.add_argument('--work', required=True)
    ap.add_argument('--transfer', type=float, default=1.0, help='how far the colour moves to the target, 0..1')
    ap.add_argument('--height-from', default='normal', choices=('normal', 'albedo'))
    ap.add_argument('--disp-max', type=float, default=0.12)
    ap.add_argument('--delight', type=float, default=0.0)
    ap.add_argument('--size', type=int, default=8192)
    ap.add_argument('--gamma', type=float, default=0.65)
    ap.add_argument('--colour-only', action='store_true')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    frame = json.load(open(os.path.join(a.work, 'frame.json')))
    S = a.size
    texel = frame['metres_per_uv'] / S
    info = dict(id=a.id, size=S, texel_m=texel, transfer=a.transfer)

    # ---- colour
    cov = coverage(a.work, S)
    src = Image.open(a.diffuse).convert('RGB')
    if src.size != (S, S):
        src = src.resize((S, S), Image.LANCZOS)
    rgb = np.asarray(src)
    lab = np.empty(rgb.shape, np.float32)
    for sl in chunks(S):
        lab[sl] = rgb_to_lab(rgb[sl])
    del rgb
    L, A, B = lab[..., 0], lab[..., 1], lab[..., 2]
    hue = np.degrees(np.arctan2(B, A))
    chroma = np.hypot(A, B)
    # vegetation: moss, grass, lichen; green-yellow hues with some colour in them
    veg = np.clip((hue - 88) / 12, 0, 1) * np.clip((chroma - 5) / 6, 0, 1)
    veg = np.maximum(veg, np.clip((hue - 80) / 10, 0, 1) * np.clip((chroma - 20) / 8, 0, 1))
    veg = ndimage.gaussian_filter(veg, 1.0).astype(np.float32)
    rock = cov & (veg < 0.3)
    info['green_share'] = float((veg > 0.5)[cov].mean())
    Y = ((L + 16) / 116) ** 3                       # relative luminance, linear
    Y = Y.astype(np.float32)
    if a.delight > 0:
        # the scan's baked light: take part of the wide, soft swings of brightness away
        lw = ndimage.gaussian_filter(np.log(Y + 1e-3), 96)
        Y *= np.exp(-a.delight * (lw - lw[cov].mean()))
    # moss is darker than the rock it grows on: take the rock's brightness around it
    w = (1 - veg) * cov
    yr = float(np.exp(np.log(Y[cov & (veg < 0.3)] + 1e-4).mean()))
    Yloc = (ndimage.gaussian_filter(Y * w, 24) + 0.08 * yr) / (ndimage.gaussian_filter(w, 24) + 0.08)
    # keep the green's own fine grain as the rock's grain, not a smooth blot
    grain = np.clip(Y / np.maximum(ndimage.gaussian_filter(Y, 3), 1e-4), 0.3, 3.0) ** 0.8
    Y = Y * (1 - 0.9 * veg) + 0.9 * veg * Yloc * grain
    del grain
    del Yloc, w
    sm_A, sm_B = A[rock].mean(), B[rock].mean()
    sd_A, sd_B = A[rock].std(), B[rock].std()
    gm = float(np.exp(np.log(Y[rock] + 1e-4).mean()))
    tgt = target_stats()
    tm, ts = np.array(tgt['mean'], np.float32), np.array(tgt['std'], np.float32)
    ty = ((TARGET_L + 16) / 116) ** 3
    k = a.transfer
    # brightness: same ratios as the scan, a little compressed (wet coastal stains are deeper
    # than a dry limestone's), around the limestone's own level
    g = 1 - k * (1 - a.gamma)
    def bright(gg, Ys):
        y = (gm + k * (ty - gm)) * (np.maximum(Ys, 1e-4) / gm) ** gg
        return np.where(y > 0.5, 0.5 + (y - 0.5) * 0.3, y)
    # the contrast a dry limestone face shows in its albedo: L* about 10 either side (ours)
    ys = Y[cov][::97]
    for _ in range(2):
        sd = float((116 * np.cbrt(np.clip(bright(g, ys), 0, 1)) - 16).std())
        g = float(np.clip(g * 10.0 / max(sd, 1e-3), 0.45, 1.3))
    info['gamma_fit'] = g
    Yn = bright(g, Y)
    ka = np.clip(ts[1] / max(sd_A, 1e-3), 0.6, 1.4) * CHROMA_A
    kb = np.clip(ts[2] / max(sd_B, 1e-3), 0.6, 1.4) * CHROMA_B
    An = (A - sm_A) * (1 + k * (ka - 1)) + sm_A + k * (tm[1] * CHROMA_A - sm_A)
    Bn = (B - sm_B) * (1 + k * (kb - 1)) + sm_B + k * (tm[2] * CHROMA_B - sm_B)
    # where green was, the rock's hue, with the brightness swings showing as small hue swings
    dl = np.clip((L - ndimage.gaussian_filter(L, 4)) * 0.15, -2, 2)
    An = An * (1 - veg) + veg * (tm[1] * CHROMA_A + dl)
    Bn = Bn * (1 - veg) + veg * (tm[2] * CHROMA_B + 2 * dl)
    Ln = 116 * np.cbrt(np.clip(Yn, 0, 1)) - 16
    lab[..., 0] = np.clip(Ln, 6, 92)
    lab[..., 1] = An
    lab[..., 2] = Bn
    del L, A, B, Ln, An, Bn, Y, Yn, hue, chroma, dl
    info['scan'] = dict(geomean_Y=gm, mean_a=float(sm_A), mean_b=float(sm_B))
    info['target_lab'] = dict(L=TARGET_L, a=float(tm[1] * CHROMA_A), b=float(tm[2] * CHROMA_B), ref=REF, gamma=a.gamma)
    out8 = np.empty((S, S, 3), np.uint8)
    for sl in chunks(S):
        out8[sl] = lab_to_rgb8(lab[sl])
    after = lab[cov]
    info['out_lab'] = dict(mean=after.mean(0).round(2).tolist(), std=after.std(0).round(2).tolist())
    Lfinal = lab[..., 0].copy()
    del lab, after
    im = Image.fromarray(out8)
    im.save(os.path.join(a.out, 'albedo_8k.jpg'), quality=95, subsampling=0)
    im.resize((2048, 2048), Image.LANCZOS).save(os.path.join(a.out, 'albedo_2k.jpg'), quality=95, subsampling=0)
    del out8, im
    if a.colour_only:
        old = json.load(open(os.path.join(a.out, 'tex.json'))) if os.path.exists(os.path.join(a.out, 'tex.json')) else {}
        old.update(info)
        json.dump(old, open(os.path.join(a.out, 'tex.json'), 'w'), indent=1)
        print(json.dumps(info), flush=True)
        return

    # ---- roughness: dry rock
    if a.rough:
        r = np.asarray(Image.open(a.rough).convert('L').resize((S, S), Image.BILINEAR), np.float32) / 255
        lo, hi = np.percentile(r[::8, ::8], [2, 98])
        r = 0.80 + 0.16 * np.clip((r - lo) / max(hi - lo, 1e-3), 0, 1)
    else:
        ln = np.clip((Lfinal - 40) / 50, 0, 1)
        r = 0.95 - 0.10 * ln
    r8 = (np.clip(r, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(r8).save(os.path.join(a.out, 'rough_8k.png'))
    Image.fromarray(r8).resize((2048, 2048), Image.BILINEAR).save(os.path.join(a.out, 'rough_2k.png'))
    del r, r8

    # ---- height and normals
    fade = seam_fade(a.work, S)
    cutoff = max(32.0, 0.6 / texel)                 # wavelengths up to about 0.6 m
    if a.height_from == 'normal':
        n = np.asarray(Image.open(a.normal).convert('RGB'))
        if n.shape[0] != S:
            n = np.asarray(Image.fromarray(n).resize((S, S), Image.BILINEAR))
        nf = n.astype(np.float32) / 127.5 - 1
        nz = np.maximum(nf[..., 2], 0.25)
        gx = np.clip(-nf[..., 0] / nz, -3, 3) * texel          # dh per column, metres
        gy = np.clip(nf[..., 1] / nz, -3, 3) * texel           # dh per row (rows run down = -v)
        del nf, nz
        hgt = height_from_slopes(gx, gy, cutoff)
        del gx, gy
        n_out = n
    else:
        hp = highpass(Lfinal, cutoff / 3)
        hgt = (hp / max(np.percentile(np.abs(hp[::8, ::8]), 99), 1e-3)) * a.disp_max * 0.8
        hgt += 0.35 * highpass(Lfinal, 3.0) / 50 * a.disp_max
        n_out = None
    hgt *= fade
    s99 = np.percentile(np.abs(hgt[::4, ::4]), 99.9)
    if s99 > a.disp_max:
        hgt *= a.disp_max / s99
    hgt = np.clip(hgt, -a.disp_max, a.disp_max)
    info['disp_max_m'] = a.disp_max
    info['disp_p99_m'] = float(np.percentile(np.abs(hgt[::4, ::4]), 99))
    h16 = ((hgt / (2 * a.disp_max) + 0.5) * 65535 + 0.5).astype(np.uint16)
    Image.fromarray(h16).save(os.path.join(a.out, 'disp_8k.png'))
    del h16
    if n_out is None:
        gy_, gx_ = np.gradient(hgt)
        nx = -gx_ / texel
        ny = gy_ / texel                          # +v is up the image: minus d/drow
        nz = np.ones_like(nx)
        ln = np.sqrt(nx * nx + ny * ny + nz * nz)
        n_out = (np.stack([nx / ln, ny / ln, nz / ln], -1) * 127.5 + 127.5).clip(0, 255).astype(np.uint8)
        del gx_, gy_, nx, ny, nz, ln
    Image.fromarray(n_out).save(os.path.join(a.out, 'normal_8k.png'))
    small = np.asarray(Image.fromarray(n_out).resize((2048, 2048), Image.BOX), np.float32) / 127.5 - 1
    small /= np.linalg.norm(small, axis=-1, keepdims=True) + 1e-6
    Image.fromarray((small * 127.5 + 127.5).clip(0, 255).astype(np.uint8)).save(os.path.join(a.out, 'normal_2k.png'))
    json.dump(info, open(os.path.join(a.out, 'tex.json'), 'w'), indent=1)
    print(json.dumps(info), flush=True)


if __name__ == '__main__':
    main()
