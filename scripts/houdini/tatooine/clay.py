"""A quick clay look at a height field, on the CPU: one grey, a low sun with cast shadows, a sky.

    python clay.py HEIGHT.npy --x0 X0 --z0 Z0 --cell C --eye E,N,UP --look E,N,UP --focal 35 --sun AZ,EL --size 960x540 --out f.png

HEIGHT.npy rows run south first (layout.npy) unless --north-first. UP is metres above the ground under the point.
For working the form out only: frames to be judged come from Karma.
"""
import argparse
import math

import numpy as np
from numba import njit, prange
from PIL import Image


@njit(inline='always')
def hat(h, x, z, x0, z0, cell):
    n0, n1 = h.shape
    c = (x - x0) / cell
    r = (z - z0) / cell
    if c < 0 or r < 0 or c > n1 - 1.001 or r > n0 - 1.001:
        return -1e9
    c0, r0 = int(c), int(r)
    fc, fr = c - c0, r - r0
    return (h[r0, c0] * (1 - fr) * (1 - fc) + h[r0, c0 + 1] * (1 - fr) * fc + h[r0 + 1, c0] * fr * (1 - fc) + h[r0 + 1, c0 + 1] * fr * fc)


@njit(parallel=True, cache=True)
def render(h, x0, z0, cell, eye, fwd, right, up, tanh, W, H, sun, top):
    img = np.zeros((H, W, 3), np.float32)
    for py in prange(H):
        for px in range(W):
            sx = (2 * (px + 0.5) / W - 1) * tanh
            sy = (1 - 2 * (py + 0.5) / H) * tanh * H / W
            d = fwd + sx * right + sy * up
            d = d / math.sqrt((d * d).sum())
            t = 0.05
            hit = False
            prev_t = t
            for _ in range(20000):
                p = eye + t * d
                g = hat(h, p[0], p[2], x0, z0, cell)
                if g < -1e8:
                    if p[1] > top or t > 60000:
                        break
                elif p[1] <= g:
                    lo, hi = prev_t, t
                    for _ in range(24):
                        m = 0.5 * (lo + hi)
                        q = eye + m * d
                        if q[1] <= hat(h, q[0], q[2], x0, z0, cell):
                            hi = m
                        else:
                            lo = m
                    t = hi
                    hit = True
                    break
                prev_t = t
                step = max(0.2 * cell, 0.0015 * t)
                if g > -1e8:
                    step = max(step, 0.4 * (p[1] - g))
                t += step
            if not hit:
                k = max(0.0, d[1])
                img[py, px, 0] = 0.62 - 0.25 * k
                img[py, px, 1] = 0.70 - 0.22 * k
                img[py, px, 2] = 0.80 - 0.12 * k
                continue
            p = eye + t * d
            e = cell
            gx = (hat(h, p[0] + e, p[2], x0, z0, cell) - hat(h, p[0] - e, p[2], x0, z0, cell)) / (2 * e)
            gz = (hat(h, p[0], p[2] + e, x0, z0, cell) - hat(h, p[0], p[2] - e, x0, z0, cell)) / (2 * e)
            nx, ny, nz = -gx, 1.0, -gz
            nl = math.sqrt(nx * nx + ny * ny + nz * nz)
            nx, ny, nz = nx / nl, ny / nl, nz / nl
            lam = max(0.0, nx * sun[0] + ny * sun[1] + nz * sun[2])
            lit = 1.0
            if lam > 0:
                s = 0.3
                q0 = p[0] + nx * 0.05
                q1 = p[1] + ny * 0.05
                q2 = p[2] + nz * 0.05
                for _ in range(4000):
                    a, b, c = q0 + s * sun[0], q1 + s * sun[1], q2 + s * sun[2]
                    g = hat(h, a, c, x0, z0, cell)
                    if g < -1e8 or b > top:
                        break
                    if b < g:
                        lit = 0.0
                        break
                    s += max(0.25 * cell, 0.3 * (b - g), 0.002 * s)
            sky = 0.5 + 0.5 * ny
            v = 0.30 * (1.9 * lam * lit + 0.38 * sky)
            fog = 1 - math.exp(-t / 9000.0)
            img[py, px, 0] = v * (1 - fog) + 0.62 * fog
            img[py, px, 1] = v * (1 - fog) + 0.68 * fog
            img[py, px, 2] = v * (1 - fog) + 0.76 * fog
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('height')
    ap.add_argument('--x0', type=float, required=True)
    ap.add_argument('--z0', type=float, required=True)
    ap.add_argument('--cell', type=float, required=True)
    ap.add_argument('--north-first', action='store_true')
    ap.add_argument('--eye', required=True)
    ap.add_argument('--look', required=True)
    ap.add_argument('--focal', type=float, default=35)
    ap.add_argument('--sun', default='250,18')
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    h = np.load(a.height).astype(np.float32)
    if a.north_first:
        h = h[::-1].copy()
    W, H = (int(v) for v in a.size.split('x'))
    ground = lambda e, nn: float(h[int(round((nn - a.z0) / a.cell)), int(round((e - a.x0) / a.cell))])
    ex, en, eu = (float(v) for v in a.eye.split(','))
    lx, ln, lu = (float(v) for v in a.look.split(','))
    # internal frame: x east, y up, z north (a right-handed look is built from it)
    eye = np.array([ex, ground(ex, en) + eu, en])
    look = np.array([lx, ground(lx, ln) + lu, ln])
    fwd = look - eye
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0])
    right = -right / np.linalg.norm(right)          # x east, z north is left-handed seen from above: flip so east is right looking north
    up = np.cross(right, fwd)
    up = -up if up[1] < 0 else up
    az, el = (math.radians(float(v)) for v in a.sun.split(','))
    sun = np.array([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)])
    tanh = 18 / a.focal                                       # half of a 36 mm sensor
    img = render(h, a.x0, a.z0, a.cell, eye, fwd, right, up, tanh, W, H, sun, float(h.max()) + 1)
    img = np.clip(img, 0, 1) ** (1 / 2.2)
    Image.fromarray((img * 255).astype(np.uint8)).save(a.out)
    print(a.out)


if __name__ == '__main__':
    main()
