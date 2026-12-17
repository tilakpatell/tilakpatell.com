"""The relief a scan's normal map holds, as a height in metres, for true
displacement of the near mesh: the scans are 5-15 cm meshes, so up close their
outlines are facets; the baked normals know the broken edges between.

Per texel: slope from the tangent-space normal (OpenGL: +x along u, +y along v),
times the texel's size in metres (from the mesh: 3D area over uv area), summed
over the atlas by Frankot-Chellappa, kept between FINE_M and COARSE_M (the mesh
holds what is larger), faded to zero at every uv island's edge so that the two
sides of a seam agree (no cracks). The normal map is then made again from what
the height does not hold (the residual), so no relief is counted twice.

    python -I heights.py <id>   -> work/near/<id>/{height_8k.png, normal_res_8k.png, height.json}
"""
import json
import os
import sys

import numba
import numpy as np
from PIL import Image
from scipy import fft, ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import near_scanmesh as scanmesh  # noqa: E402

Image.MAX_IMAGE_PIXELS = None
COARSE_M = 0.12     # above this the mesh's own shape is the truth
FADE_PX = (3, 24)   # island edge: zero within 3 texels, full from 24


@numba.njit(cache=True)
def _uvvalue(U, V, T, val, W, H, out, hit):
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        x0, y0, x1, y1, x2, y2 = U[i0], V[i0], U[i1], V[i1], U[i2], V[i2]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        for py in range(max(int(min(y0, y1, y2)), 0), min(int(max(y0, y1, y2)) + 1, H)):
            for px in range(max(int(min(x0, x1, x2)), 0), min(int(max(x0, x1, x2)) + 1, W)):
                cx, cy = px + 0.5, py + 0.5
                l0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) / den
                l1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) / den
                if l0 >= -1e-3 and l1 >= -1e-3 and 1 - l0 - l1 >= -1e-3:
                    out[py, px] = val[t]
                    hit[py, px] = 1


def main(sid, master=scanmesh.MASTER):
    work = os.path.join(master, 'walls', 'work', 'near')
    z = np.load(os.path.join(work, f'{sid}_prep.npz'))
    P, UV, T = z['P'], z['UV'], z['T']
    m = scanmesh.load(sid, master)
    nimg = m['images'][[k for k in m['images'] if k.endswith('nor_gl')][0]]
    nm = np.asarray(Image.open(nimg).convert('RGB'))
    S = nm.shape[0]
    # metres a texel, per triangle
    a3 = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) / 2
    U = UV[:, 0] * S; V = UV[:, 1] * S
    e1 = np.stack([U[T[:, 1]] - U[T[:, 0]], V[T[:, 1]] - V[T[:, 0]]], 1)
    e2 = np.stack([U[T[:, 2]] - U[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]], 1)
    a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    mpt = np.sqrt(a3 / np.maximum(a2, 1e-9))
    mpt = np.clip(mpt, 0, np.percentile(mpt, 99))
    mt = np.zeros((S, S), np.float32); hit = np.zeros((S, S), np.uint8)
    _uvvalue(U, V, np.ascontiguousarray(T), mpt.astype(np.float32), S, S, mt, hit)
    used = hit.astype(bool)
    n = nm.astype(np.float32) / 127.5 - 1
    del nm
    nz = np.maximum(n[..., 2], 0.25)
    # slope along +u (columns) and along rows (down = -v)
    gx = np.where(used, -n[..., 0] / nz * mt, 0).astype(np.float32)
    gy = np.where(used, n[..., 1] / nz * mt, 0).astype(np.float32)
    del n, nz
    ky = fft.fftfreq(S).astype(np.float32)[:, None] * 2 * np.pi
    kx = fft.fftfreq(S).astype(np.float32)[None, :] * 2 * np.pi
    k2 = kx ** 2 + ky ** 2; k2[0, 0] = 1
    Gx = fft.fft2(gx, workers=4); Gy = fft.fft2(gy, workers=4)
    Hf = (-1j * kx * Gx - 1j * ky * Gy) / k2
    del Gx, Gy
    Hf[0, 0] = 0
    # keep what is under COARSE_M: a Gaussian high-pass at the median texel size
    mmed = float(np.median(mt[used]))
    sig = COARSE_M / mmed / 2.5
    Hf *= (1 - np.exp(-0.5 * k2 * sig ** 2)).astype(np.float32)
    h = fft.ifft2(Hf, workers=4).real.astype(np.float32)
    del Hf
    dist = ndimage.distance_transform_edt(used)
    t = np.clip((dist - FADE_PX[0]) / (FADE_PX[1] - FADE_PX[0]), 0, 1)
    fade = (t * t * (3 - 2 * t)).astype(np.float32)
    h *= fade
    h -= float(h[used].mean()) * fade
    lo, hi = np.percentile(h[used][::7], [0.05, 99.95])
    h = np.clip(h, lo, hi)
    # the residual normal: what the height does not hold
    dhx = np.zeros_like(h); dhy = np.zeros_like(h)
    dhx[:, 1:-1] = (h[:, 2:] - h[:, :-2]) / 2; dhy[1:-1] = (h[2:] - h[:-2]) / 2
    mts = np.where(used, mt, mmed)
    rx = gx - dhx; ry = gy - dhy
    del gx, gy, dhx, dhy
    sx = -rx / mts; sy = ry / mts          # back to tangent-space slopes
    inv = 1 / np.sqrt(1 + sx ** 2 + sy ** 2)
    res = np.stack([sx * inv, sy * inv, inv], -1)
    res8 = np.clip((res + 1) * 127.5 + 0.5, 0, 255).astype(np.uint8)
    del res, sx, sy, inv
    # unused texels: the nearest used one (mip filtering never pulls in grey)
    _, (iy, ix) = ndimage.distance_transform_edt(~used, return_indices=True)
    res8 = res8[iy, ix]
    out = os.path.join(work, sid); os.makedirs(out, exist_ok=True)
    Image.fromarray(res8).save(os.path.join(out, 'normal_res_8k.png'))
    Image.fromarray(res8).resize((S // 2, S // 2), Image.LANCZOS).save(os.path.join(out, 'normal_res_4k.png'))
    del res8, iy, ix
    q = np.clip((h - lo) / (hi - lo), 0, 1)
    Image.fromarray((q * 65535 + 0.5).astype(np.uint16)).save(os.path.join(out, 'height_8k.png'))
    info = dict(file='height_8k.png', encoding='16-bit; metres = lo + value * (hi - lo)', loM=float(lo), hiM=float(hi),
                rmsM=float(h[used].std()), texelMmMedian=round(mmed * 1000, 3), keptBelowM=COARSE_M, fadePx=FADE_PX,
                residualNormal='normal_res_8k.png: the normal map less what the height holds')
    json.dump(info, open(os.path.join(out, 'height.json'), 'w'), indent=1)
    print(sid, json.dumps(info))


if __name__ == '__main__':
    main(sys.argv[1])
