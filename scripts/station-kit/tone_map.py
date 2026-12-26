# The hull kit's map of tone and dirt (#3001, 7799442933, A4): one tile 256 m
# across, laid over any plating in metres (u = x / 256, v = y / 256, on top of
# the plating's own 10 m tile) so that no repeat reads, neither from 50 m,
# where a plate's own tone is seen, nor from 5 km, where the station is a
# shape. It is a field, not a picture, so it is made here with numpy rather
# than Houdini: the same noise and stamps, in a script anyone can run again.
#
#   python -I scripts/station-kit/tone_map.py <out dir> [size]
#
# Writes <out>/tone-256m.png, linear and lossless (8,192², 32 px a metre):
#   red    tone: 0.5 is the plating as made; 0 is 30% darker, 1 is 30% lighter.
#          Panels repainted in rectangles of whole plates (snapped to 0.5 m),
#          broad fades of the paint over tens of metres
#   green  dirt: 0 clean, 1 the most grime the shader lays on. Blotches 5 to
#          60 m, and long streaks toward -v from scattered sources (a vent, a
#          thruster's quad, a seep), 10 to 40 m long
#   blue   wear: 0 as made, 1 the most extra chipping and scuffing. Patches
#          where things were moved against the hull, docking scrapes, a scorch
# Everything wraps at the edges, so the tile tiles.

import os, sys, time
import numpy as np
from PIL import Image

OUT = os.path.abspath(sys.argv[1]); os.makedirs(OUT, exist_ok=True)
S = int(sys.argv[2]) if len(sys.argv) > 2 else 8192
M = 256.0
PPM = S / M
f32 = np.float32
T0 = time.time()
def log(*a): print(f'[tone {time.time() - T0:6.1f}s]', *a, flush=True)
rng = np.random.default_rng(256)

def noise(octaves, base, stretch=(1, 1), seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((S, S), f32); amp, tot = 1.0, 0.0
    for o in range(octaves):
        gy = max(2, min(S // 4, int(base * 2 ** o) // stretch[1])); gx = max(2, min(S // 4, int(base * 2 ** o) // stretch[0]))
        g = r.random((gy, gx)).astype(f32)
        t = np.pad(g, 2, mode='wrap')
        cy, cx = S // gy, S // gx
        b = np.asarray(Image.fromarray(t, mode='F').resize(((gx + 4) * cx, (gy + 4) * cy), Image.BICUBIC))
        out += b[2 * cy:2 * cy + S, 2 * cx:2 * cx + S] * amp; tot += amp; amp *= 0.55
    return out / tot

def box(a, r):
    r = int(r)
    if r < 1: return a
    for ax in (0, 1):
        p = np.concatenate([a.take(range(-r - 1, 0), axis=ax), a, a.take(range(0, r), axis=ax)], axis=ax)
        c = np.cumsum(p, axis=ax, dtype=np.float64); n = a.shape[ax]
        a = ((c.take(range(2 * r + 1, 2 * r + 1 + n), axis=ax) - c.take(range(0, n), axis=ax)) / (2 * r + 1)).astype(f32)
    return a

def blur(a, metres):
    r = max(1, int(metres * PPM / 1.7))
    return box(box(box(a, r), r), r)

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def stamp(field, x0, y0, w, h, value, soft_m=0.15, mode='add'):
    """A rectangle in metres, wrapped, its edge softened by soft_m."""
    m = np.zeros((S, S), f32)
    xs = np.arange(int(x0 * PPM), int((x0 + w) * PPM)) % S
    ys = np.arange(int(y0 * PPM), int((y0 + h) * PPM)) % S
    m[np.ix_(ys, xs)] = 1
    return m

# ── tone ──
fade = noise(4, 2, seed=1) - 0.5              # 30 to 130 m fades
patch = np.zeros((S, S), f32)
for _ in range(140):                           # repainted rectangles, whole plates
    w, h = rng.choice([2.5, 5, 7.5, 10]), rng.choice([2.5, 5, 7.5, 10, 12.5])
    x0, y0 = rng.integers(0, int(M / 2.5)) * 2.5, rng.integers(0, int(M / 2.5)) * 2.5
    xs = np.arange(int(x0 * PPM), int((x0 + w) * PPM)) % S
    ys = np.arange(int(y0 * PPM), int((y0 + h) * PPM)) % S
    patch[np.ix_(ys, xs)] = rng.uniform(-1, 1)
patch = box(patch, 2)                          # (a paint edge, not a pixel step)
tone = 0.5 + 0.17 * fade * 2 + 0.07 * patch + 0.03 * (noise(3, 16, seed=2) - 0.5)
log('tone')

# ── dirt ──
blot = smooth(0.48, 0.72, noise(5, 4, seed=3))
src = np.zeros((S, S), f32)
for _ in range(90):
    x, y = rng.uniform(0, M), rng.uniform(0, M)
    r = rng.uniform(0.3, 1.2)
    xs = np.arange(int((x - r) * PPM), int((x + r) * PPM)) % S
    ys = np.arange(int((y - r) * PPM), int((y + r) * PPM)) % S
    src[np.ix_(ys, xs)] = np.maximum(src[np.ix_(ys, xs)], rng.uniform(0.5, 1))
src = blur(src, 0.4)
st = src.copy()
# (each column runs its own length, 8 to 40 m, so no two streaks fade alike; and a streak widens as it runs,
# a pixel each side every 14 rows, about 1.6 m each side over 22 m, as a stain spreads down a plate)
lengths = 8 + 32 * smooth(0.2, 0.8, noise(3, 32, seed=11)[0])
decay = np.exp(-1 / (lengths * PPM)).astype(f32)
for _ in range(2):
    for r in range(1, S):
        prev = st[r - 1]
        if r % 14 == 0:
            prev = np.maximum(prev, 0.97 * np.maximum(np.roll(prev, 1), np.roll(prev, -1)))
        np.maximum(st[r], prev * decay, out=st[r])
    st[0] = np.maximum(st[0], st[-1] * decay)
streak = st * smooth(0.4, 0.8, noise(5, 16, stretch=(1, 8), seed=4))
st2 = blur(streak, 0.3)
dirt = np.clip(0.55 * blot + 0.6 * st2 + 0.1 * noise(4, 32, seed=5), 0, 1)
log('dirt')

# ── wear ──
wear = smooth(0.62, 0.8, noise(5, 8, seed=6))
for _ in range(12):                            # scrapes: long thin bands along u, where something docked or was dragged
    x, y, L = rng.uniform(0, M), rng.uniform(0, M), rng.uniform(4, 18)
    xs = np.arange(int(x * PPM), int((x + L) * PPM)) % S
    ys = np.arange(int(y * PPM), int((y + rng.uniform(0.3, 1.2)) * PPM)) % S
    wear[np.ix_(ys, xs)] = np.maximum(wear[np.ix_(ys, xs)], 0.8)
wear = np.clip(blur(wear, 0.25) * (0.7 + 0.6 * noise(4, 64, seed=7)), 0, 1)
log('wear')

rgb = np.stack([np.clip(tone, 0, 1), dirt, wear], -1)
Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'tone-256m.png'), compress_level=3)
log('written', {'tone_sd': float(tone.std()), 'dirt_mean': float(dirt.mean()), 'wear_mean': float(wear.mean())})
