"""Long walls: find a place on the mouth's land for the 150 m look at one wall: a foot line
that is nearly level, open ground in front, a clear sight line from the camera.

    python -I long_site.py [--length 92] [--front-az 160] [--dist 150] [--eye 3]
"""
import argparse
import json
import numpy as np

LAND = 'C:/Users/tilak/tatooine-master/land/mouth/height.npy'
X0, Z0, N = 3976.0, 776.0, 2049


def sampler(H):
    def h(e, n):
        c = np.clip(e - X0, 0, N - 1.001)
        r = np.clip((Z0 + 2048 - n), 0, N - 1.001)
        c0, r0 = c.astype(int), r.astype(int)
        fc, fr = c - c0, r - r0
        return (H[r0, c0] * (1 - fr) * (1 - fc) + H[r0, c0 + 1] * (1 - fr) * fc
                + H[r0 + 1, c0] * fr * (1 - fc) + H[r0 + 1, c0 + 1] * fr * fc)
    return h


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--length', type=float, default=92)
    ap.add_argument('--front-az', type=float, default=160)
    ap.add_argument('--dist', type=float, default=150)
    ap.add_argument('--eye', type=float, default=3.0)
    ap.add_argument('--near', default='5300,1600', help='prefer places near this (east,north)')
    a = ap.parse_args()
    H = np.load(LAND).astype(np.float64)
    h = sampler(H)
    az = np.radians(a.front_az)
    f = np.array([np.sin(az), np.cos(az)])
    ax = np.array([f[1], -f[0]])
    ne = np.array([float(v) for v in a.near.split(',')])
    best = []
    t = np.linspace(-a.length / 2, a.length / 2, 47)
    s = np.linspace(0, 1, 60)
    for e in np.arange(X0 + 250, X0 + 2048 - 250, 8.0):
        for n in np.arange(Z0 + 250, Z0 + 2048 - 250, 8.0):
            c = np.array([e, n])
            foot = h(c[0] + t * ax[0], c[1] + t * ax[1])
            rng = foot.max() - foot.min()
            if rng > 1.6:
                continue
            fy = foot.min()
            front = h(c[0] + 10 * f[0] + t * ax[0], c[1] + 10 * f[1] + t * ax[1])
            if front.max() > fy + 1.5:
                continue
            cam = c + a.dist * f
            ey = h(np.array([cam[0]]), np.array([cam[1]]))[0] + a.eye
            line = h(c[0] + s * (cam[0] - c[0]), c[1] + s * (cam[1] - c[1]))
            sight = fy + 1.0 + s * (ey - fy - 1.0)
            if (line[3:-3] > sight[3:-3]).any():
                continue
            back = h(c[0] - 30 * f[0], c[1] - 30 * f[1])
            score = rng + 0.004 * np.linalg.norm(c - ne)
            best.append((score, float(e), float(n), float(fy), float(rng), float(ey), float(back - fy)))
    best.sort()
    for b in best[:8]:
        print(json.dumps(dict(score=round(b[0], 2), east=b[1], north=b[2], foot_y=round(b[3], 2), foot_range=round(b[4], 2),
                              eye_y=round(b[5], 2), behind_30m=round(b[6], 1))))


if __name__ == '__main__':
    main()
