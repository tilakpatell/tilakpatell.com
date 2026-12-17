"""The hyperspace tunnel's near walls: long streak maps, made ahead from the solve.

The Pyro solve (hyperspace_bake.py) holds the walls' masses at 256 voxels
round the tube. At 3840 x 2160 the wall by the edge of the frame is some
13,000 pixels round, so the cube's cells there are smeared over hundreds of
pixels. No solve reaches one texel a pixel round a whole tube, so the near
walls take their finest detail as a solve's upres does (wavelet turbulence):
the solve's own turbulence carried on to finer scales, with the slope of its
energy spectrum measured from the solve's walls, then exposed along its
travel as a camera's shutter exposes gas rushing past.

The map is one picture of the wall unrolled: x round the tube (it wraps;
the site lays it K times round), y down it (it wraps every PERIOD tube radii,
a whole share of the solve's own period). The walls' motion in the tunnel's
own coordinates is uniform (they come on down the tube at one rate and turn
at one rate), so a blur along y here is exactly the motion blur every pixel
of the screen should have: short by the heart, long by the edges.

Every grey level is detail / top, linear, so its mips average to the mean
(1): the site multiplies the cube's gas by it, so the masses the solve made
keep their light.

  python scripts/houdini/ships/hyperspace_streaks.py --walls <bake>/walls-unrolled.png
      --out <dir> [--w 8192 --h 1024] [--seed 11]

Writes <dir>/streaks-<w>.png for w and each half of it down to 2048, a
streaks.json of its numbers, and spectrum.txt (the solve's slope, measured).
"""

import argparse
import json
import math
import os
import time

import numpy as np
from PIL import Image

PERIOD = 6.0  # tube radii down the tube before the map repeats (the solve's 24 is four of them)
REPEAT = 2  # times round the tube the map is laid
RHO = 0.95  # the wall's radius the map's texels are sized at (tube radii)
FLOW = 4.2 * 0.3 / 0.8  # tube radii a second the walls come on (tunnel.js: flow 4.2, down = depth*0.8 + t*flow*0.3)
SHUTTER = 1 / 60  # one frame of travel: the films' streak, a full-open shutter

ap = argparse.ArgumentParser()
ap.add_argument("--walls", required=True, help="the bake's walls-unrolled.png: the solve's density at the shell's middle")
ap.add_argument("--out", required=True)
ap.add_argument("--w", type=int, default=8192)
ap.add_argument("--h", type=int, default=1024)
ap.add_argument("--seed", type=int, default=11)
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
W, H = args.w, args.h
rng = np.random.default_rng(args.seed)
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)


# ------------------------------------------------- the solve's spectrum
# walls-unrolled.png: 256 round x 1024 down over the solve's 24-radius period (sqrt-encoded density)
walls = np.asarray(Image.open(args.walls).convert("L"), np.float64) / 255.0
walls = walls**2
wn, wh = walls.shape[1], walls.shape[0]
du_s = 2 * math.pi * RHO / wn  # tube radii a texel, round
dv_s = 24.0 / wh  # and down
f = np.fft.fft2(walls - walls.mean())
p = np.abs(f) ** 2
ku = np.fft.fftfreq(wn, du_s)[None, :]
kv = np.fft.fftfreq(wh, dv_s)[:, None]
k = np.sqrt(ku**2 + kv**2)
# the slope of the power spectrum over the solve's resolved turbulence (from its big billows to
# twice its voxel), fitted in log-log over rings of k
lo, hi = 2.0, 0.5 / max(du_s, dv_s)
ring = np.logspace(math.log10(lo), math.log10(hi), 18)
xs, ys = [], []
for a, b in zip(ring[:-1], ring[1:]):
    m = (k >= a) & (k < b)
    if m.sum() > 8:
        xs.append(math.log(math.sqrt(a * b)))
        ys.append(math.log(p[m].mean()))
slope = float(np.polyfit(xs, ys, 1)[0])
# (the 2D spectrum's slope; its 1D radial energy falls as k^(slope+1))
say(f"the solve's walls: power spectrum slope {slope:.2f} over k {lo:.1f}..{hi:.1f} per tube radius")
with open(os.path.join(args.out, "spectrum.txt"), "w") as fh:
    fh.write(f"slope {slope:.4f}\nk {lo:.3f} {hi:.3f}\n" + "".join(f"{x:.4f} {y:.4f}\n" for x, y in zip(xs, ys)))

# ------------------------------------------------- the map's grid
LU = 2 * math.pi * RHO / REPEAT  # tube radii round the map
du, dv = LU / W, PERIOD / H
fu = np.fft.fftfreq(W, du)[None, :]  # cycles per tube radius
fv = np.fft.fftfreq(H, dv)[:, None]
say(f"map {W} x {H}: a texel {du * 1000:.2f} round x {dv * 1000:.2f} down (thousandths of a radius)")


def field(stretch, kmin, kmax, beta, seed_off=0):
    """A periodic Gaussian field: power ~ k^beta between kmin and kmax (per tube radius), its features
    `stretch` times as long down the tube as round it. Unit variance."""
    kk = np.sqrt(fu**2 + (fv * stretch) ** 2)
    kk[0, 0] = 1.0
    amp = kk ** (beta / 2.0)
    band = np.clip((kk - kmin) / (kmin * 0.5), 0, 1) * np.clip((kmax - kk) / (kmax * 0.25), 0, 1)
    amp *= band
    amp[0, 0] = 0
    r = np.random.default_rng(args.seed + seed_off)
    ph = r.standard_normal((H, W)) + 1j * r.standard_normal((H, W))
    g = np.real(np.fft.ifft2(amp * ph))
    return (g - g.mean()) / (g.std() + 1e-12)


def warp_u(img, shift):
    """Each row of img shifted round by `shift` texels (a per-texel field): bilinear, wrapping."""
    x = (np.arange(W)[None, :] + shift) % W
    i0 = np.floor(x).astype(np.int64)
    w = x - i0
    rows = np.arange(H)[:, None]
    return img[rows, i0] * (1 - w) + img[rows, (i0 + 1) % W] * w


# The gas's fine filaments, at the solve's slope carried past its voxel: ridges of a field whose
# features run down the tube (the flow stretched them), from about the solve's voxel (0.02) down to
# two of the map's texels round
kmax = 0.5 / du
say("filaments")
fil = np.zeros((H, W))
for i, (kmin_, stretch, weight) in enumerate(((8.0, 6.0, 1.0), (30.0, 10.0, 0.8), (120.0, 14.0, 0.6))):
    g = field(stretch, kmin_, kmax, slope, seed_off=10 + i)
    ridge = np.clip(1.0 - np.abs(g) / 1.4, 0, 1) ** 5  # thin bright lines where the field crosses zero
    fil += weight * ridge
# they wander round as they go down (the swirl's eddies), a few hundredths of a radius
say("warp")
wob = field(3.0, 1.5, 12.0, slope, seed_off=40) * (0.035 / du) + field(6.0, 12.0, 60.0, slope, seed_off=41) * (0.006 / du)
fil = warp_u(fil, wob)
# clumped into lit masses and dark gaps at the solve's own scale (the knots in the gas)
say("clumps")
clump = field(2.5, 1.2, 40.0, slope, seed_off=50)
mass = 1.0 / (1.0 + np.exp(-(clump - 0.1) * 2.2))
grain = field(4.0, 60.0, kmax, slope, seed_off=60)
d = mass * (0.12 + 1.6 * fil) * (1.0 + 0.18 * grain) + 0.04

# exposed along its travel: a trailing box over one frame's run down the tube (wrapping)
run = FLOW * SHUTTER / dv
say(f"exposure: {run:.2f} rows ({FLOW * SHUTTER:.4f} radii)")
n = max(1, int(round(run)))
c = np.cumsum(np.concatenate([d, d[:n]], axis=0), axis=0)
d = (c[n:] - c[:-n])[:H] / n
d = np.clip(d, 0, None)
d /= d.mean()

top = float(np.quantile(d, 0.999))
say(f"detail: mean 1, top {top:.2f} (99.95%), max {d.max():.2f}, under 0.2: {(d < 0.2).mean() * 100:.0f}%")


def enc(a):
    return np.clip(np.rint(np.clip(a / top, 0, 1) * 255), 0, 255).astype(np.uint8)


w, img = W, d
while True:
    Image.fromarray(enc(img), "L").save(os.path.join(args.out, f"streaks-{w}.png"), optimize=False, compress_level=6)
    say(f"wrote streaks-{w}.png ({img.shape[1]} x {img.shape[0]})")
    if w <= 2048:
        break
    # halved round and down (box), in linear values
    img = img.reshape(img.shape[0] // 2, 2, img.shape[1] // 2, 2).mean(axis=(1, 3))
    w //= 2
meta = {
    "w": W, "h": H, "period": PERIOD, "repeat": REPEAT, "rho": RHO, "top": top, "mean": 1.0,
    "slope": slope, "exposure": {"flow": FLOW, "shutter": SHUTTER, "rows": run}, "seed": args.seed,
    "from": "the solve's walls (hyperspace_bake.py's walls-unrolled.png): its spectrum's slope, carried past its voxel",
}
with open(os.path.join(args.out, "streaks.json"), "w") as fh:
    json.dump(meta, fh, indent=1)
say("done", meta)
