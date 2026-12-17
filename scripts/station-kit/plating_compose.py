# The hull kit's platings, step 2 of 2 (#3001, 7799442933, A1 to A3): the
# bakes of one 10 m tile (scripts/station-kit/plating_bake.py's .npy: height, normal,
# occlusion, each plate's number, the kinds) made into colour, normal,
# roughness, metalness and occlusion, with a CC0 scan from ambientCG for the
# grain at its native size, and wear that follows its cause:
#   grime   where the occlusion closes (seams, round fasteners and frames), and
#           streaks running down the tile (toward -V) from fasteners, welds
#           and vents, broken by a streaky noise
#   chips   where edges stand proud (the height's convex curvature) and along
#           the seams, more round access panels; paint chips to a primer and
#           then to bare metal; the scan's own chips and scratches come through
#   tone    each plate its own shade of the same paint (two batches), so plates
#           read as plates and no two neighbours match
# Paint is not metal: metalness is 1 only where the paint is gone (skin and
# steel), and on the bare alloy everywhere. Everything wraps at the tile's
# edges, so the maps tile.
#
#   python -I scripts/station-kit/plating_compose.py <skin|alloy|steel> <bakes dir> <scans dir> <out dir>
#
# Set OMP_NUM_THREADS and OPENBLAS_NUM_THREADS to 4 before it starts (the
# desktop's rule). Writes <out>/<style>-{color,normal,roughness,metalness,ao}.png
# at the bakes' size (8,192²): colour 8-bit sRGB, the rest 16-bit linear.

import os, sys, time
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
STYLE, BAKES, SCANS, OUT = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[compose {STYLE} {time.time() - T0:6.1f}s]', *a, flush=True)
TILE = 10.0
f32 = np.float32

def bake(name):
    return np.load(os.path.join(BAKES, f'{name}.npy')).astype(f32)

H = bake('height')
S = H.shape[0]
PPM = S / TILE  # pixels a metre
log(f'{S}² at {PPM:.0f} px a metre')
NG = bake('normal')
AO = bake('ao')
PID = bake('pid')
KIND = bake('kind')
log('bakes read')

# ── tools that wrap at the edges ──
def box(a, r):
    if r < 1: return a
    out = a
    for ax in (0, 1):
        p = np.concatenate([out.take(range(-r - 1, 0), axis=ax), out, out.take(range(0, r), axis=ax)], axis=ax)
        c = np.cumsum(p, axis=ax, dtype=np.float64)
        n = out.shape[ax]
        hi = c.take(range(2 * r + 1, 2 * r + 1 + n), axis=ax); lo = c.take(range(0, n), axis=ax)
        out = ((hi - lo) / (2 * r + 1)).astype(f32)
    return out

def blur(a, r):
    r = max(1, int(r / 1.7))
    return box(box(box(a, r), r), r)

def noise(octaves, seed, base=16, stretch=(1, 1)):
    """Tiling value noise: each octave a random grid (a power of two a side, so it divides the tile),
    padded by wrapping, enlarged bicubically, and cut back to exactly one tile."""
    rng = np.random.default_rng(seed)
    out = np.zeros((S, S), f32); amp, tot = 1.0, 0.0
    for o in range(octaves):
        gy = max(2, min(S // 4, int(base * 2 ** o) // stretch[1])); gx = max(2, min(S // 4, int(base * 2 ** o) // stretch[0]))
        g = rng.random((gy, gx)).astype(f32)
        t = np.pad(g, 2, mode='wrap')
        cy, cx = S // gy, S // gx
        big_ = np.asarray(Image.fromarray(t, mode='F').resize(((gx + 4) * cx, (gy + 4) * cy), Image.BICUBIC))
        out += big_[2 * cy:2 * cy + S, 2 * cx:2 * cx + S] * amp; tot += amp; amp *= 0.5
    return out / tot

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

def srgb(lin):
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.clip(lin, 0, 1), 1 / 2.4) - 0.055)

def lin(c):
    c = np.asarray(c, f32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

# ── the scan, at its native size, each plate reading it from its own offset (and the alloy's turned) ──
SCAN = {'skin': ('PaintedMetal004_4K-PNG', 2.0), 'alloy': ('Metal055A_8K-JPG', 2.0), 'steel': ('Metal046B_8K-JPG', 2.0)}[STYLE]
name, metres = SCAN
side = int(round(metres * PPM))
def scanmap(kind, mode):
    p = [f for f in os.listdir(os.path.join(SCANS, name)) if f.endswith(f'_{kind}.png') or f.endswith(f'_{kind}.jpg')][0]
    im = Image.open(os.path.join(SCANS, name, p)).convert(mode).resize((side, side), Image.LANCZOS)
    return np.asarray(im).astype(f32) / 255.0
sc_col = scanmap('Color', 'RGB'); sc_rough = scanmap('Roughness', 'L'); sc_nrm = scanmap('NormalGL', 'RGB')
try: sc_metal = scanmap('Metalness', 'L')
except IndexError: sc_metal = np.zeros((side, side), f32)
log(f'scan {name} at {metres} m: {side}² px')

plate = np.floor(PID * 4096 + 0.5).astype(np.int32)
uniq = np.unique(plate)
rng = np.random.default_rng(7)
offx = {u: int(rng.integers(0, side)) for u in uniq}; offy = {u: int(rng.integers(0, side)) for u in uniq}
turn = {u: bool(rng.integers(0, 2)) for u in uniq} if STYLE == 'alloy' else {u: False for u in uniq}
lut_x = np.zeros(plate.max() + 1, np.int32); lut_y = np.zeros_like(lut_x); lut_t = np.zeros(plate.max() + 1, bool)
for u in uniq: lut_x[u], lut_y[u], lut_t[u] = offx[u], offy[u], turn[u]
yy, xx = np.indices((S, S), dtype=np.int32)
ox, oy, tt = lut_x[plate], lut_y[plate], lut_t[plate]
sx = np.where(tt, yy, xx) + ox; sy = np.where(tt, xx, yy) + oy
sx %= side; sy %= side
del yy, xx
def pick(a): return a[sy, sx]
G_col, G_rough, G_metal = pick(sc_col), pick(sc_rough), pick(sc_metal)
G_n = pick(sc_nrm) * 2 - 1
G_n[..., 0], G_n[..., 1] = np.where(tt, -G_n[..., 1], G_n[..., 0]), np.where(tt, G_n[..., 0], G_n[..., 1])
del sx, sy, ox, oy
log('scan laid')

# ── causes ──
h_m = H * 0.06
conv = np.clip(-(blur(h_m, 3) - blur(h_m, 14)) * 900, 0, 1)                  # convex edges stand proud
seam = smooth(0.02, 0.10, 1 - smooth(0.0, 0.15, H))                           # the seam floors
near_seam = np.clip(blur(seam, 0.05 * PPM) * 3, 0, 1)                         # within 5 cm of one
cav = np.clip((1 - AO) * 1.6, 0, 1)
fast = KIND[..., 0]; vent = KIND[..., 1]; panel = KIND[..., 2]
# (not every fastener weeps: a sparse mask picks a few, and the vents always do)
sparse = smooth(0.62, 0.7, noise(6, 91, base=64))
src = np.clip(blur(fast, 4) * 2 * sparse + blur(vent, 10) * 2.5, 0, 1)
# streaks run toward -V (down the image: rows grow): an exponential smear, wrapped
decay = np.exp(-1 / (0.35 * PPM))
st = src.copy()
for _ in range(2):  # twice round, so the wrap at the bottom feeds the top
    for r in range(1, S):
        np.maximum(st[r], st[r - 1] * decay, out=st[r])
    st[0] = np.maximum(st[0], st[-1] * decay)
streak_noise = noise(5, 11, base=32, stretch=(1, 8))
streaks = np.clip(st * smooth(0.35, 0.75, streak_noise) * 1.3, 0, 1)
big = noise(4, 21, base=2)
log('causes')

n_fine = noise(6, 31, base=32); n_mid = noise(5, 41, base=8)
tone = (PID * 9.17 % 1.0) - 0.5      # each plate its own
batch = (PID * 3.3 % 1.0) > 0.62      # two batches of paint

if STYLE in ('skin', 'steel'):
    if STYLE == 'skin':
        paint_a, paint_b, primer = lin([0.80, 0.80, 0.78]), lin([0.78, 0.79, 0.79]), lin([0.55, 0.57, 0.51])
        grime_c, bare = lin([0.12, 0.11, 0.10]), lin([0.66, 0.66, 0.68])
        rough_paint, chip_bias = 0.42, 0.0
    else:
        paint_a, paint_b, primer = lin([0.17, 0.18, 0.19]), lin([0.15, 0.17, 0.17]), lin([0.33, 0.29, 0.25])
        grime_c, bare = lin([0.07, 0.065, 0.06]), None
        rough_paint, chip_bias = 0.58, 0.05
    drive = 0.55 * conv + 0.35 * near_seam + 0.25 * np.clip(blur(panel, 6) * 2, 0, 1) + 0.15 * cav
    primer_m = smooth(0.92, 0.97, drive + 0.55 * n_mid + chip_bias)
    # (the scan's own chips only where wear has a cause: alone they repeat plate after plate)
    metal_m = np.maximum(smooth(1.04, 1.09, drive + 0.55 * n_fine + 0.2 * n_mid + chip_bias), smooth(0.5, 0.8, G_metal) * smooth(0.35, 0.65, drive + 0.35 * n_mid))
    lum = G_col.mean(-1); lum = lum / max(lum.mean(), 1e-3)
    paint = np.where(batch[..., None], paint_b, paint_a) * (1 + 0.08 * tone[..., None]) * (1 + 0.10 * (lum[..., None] - 1)) * (1 + 0.06 * (big[..., None] - 0.5))
    if bare is None:
        bl = G_col / max(G_col.mean(), 1e-3)
        bare_c = np.clip(lin([0.42, 0.42, 0.43]) * bl, 0, 1)
    else:
        bare_c = bare * (1 + 0.25 * (lum[..., None] - 1))
    col = paint * (1 - primer_m[..., None]) + primer * primer_m[..., None]
    col = col * (1 - metal_m[..., None]) + bare_c * metal_m[..., None]
    dirt = np.clip(0.55 * cav + 0.45 * streaks + 0.12 * smooth(0.5, 0.9, big), 0, 0.75)
    col = col * (1 - dirt[..., None]) + grime_c * dirt[..., None]
    rough = rough_paint + 0.18 * (G_rough - G_rough.mean()) + 0.18 * dirt + 0.06 * tone
    rough = rough * (1 - metal_m) + (0.3 + 0.2 * G_rough) * metal_m
    metal = metal_m
    nstr = 0.45
else:  # alloy: metal everywhere, its own grain turned plate by plate, oxide and grime over it
    bl = G_col / max(G_col.mean(), 1e-3)
    base = lin([0.63, 0.63, 0.65]) * (1 + 0.10 * tone[..., None]) * bl
    oxide = smooth(0.45, 0.85, big * 0.7 + n_mid * 0.5 + 0.2 * cav)
    col = base * (1 - 0.25 * oxide[..., None]) * np.array([1.0, 0.985, 0.96], f32) ** oxide[..., None]
    dirt = np.clip(0.5 * cav + 0.4 * streaks, 0, 0.7)
    col = col * (1 - dirt[..., None]) + lin([0.10, 0.095, 0.09]) * dirt[..., None]
    rough = 0.22 + 0.5 * G_rough + 0.18 * oxide + 0.2 * dirt + 0.04 * tone
    metal = np.clip(1 - 0.6 * dirt, 0, 1)   # grime is not metal
    nstr = 0.8
log('surfaces')

# normal: the geometry's, with the scan's grain over it (whiteout), the grain a little less where paint is
geo = NG[..., :3] * 2 - 1
g = G_n.copy(); g[..., :2] *= nstr
n = np.empty_like(geo)
n[..., 0] = geo[..., 0] + g[..., 0]; n[..., 1] = geo[..., 1] + g[..., 1]; n[..., 2] = geo[..., 2] * g[..., 2]
n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-8
ao = np.clip(AO, 0, 1)

def save8(a, path):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, optimize=False, compress_level=3)
def save16(a, path):
    a = (np.clip(a, 0, 1) * 65535 + 0.5).astype(np.uint16)
    if a.ndim == 2:
        Image.fromarray(a).save(path, compress_level=3)  # (uint16 grey: PIL makes it I;16 itself)
    else:
        # (PIL cannot write RGB at 16 bits: three 16-bit greys would do, but WebP is 8-bit anyway, so 8-bit RGB with dither)
        save8(a.astype(f32) / 65535, path)
save8(srgb(col), os.path.join(OUT, f'{STYLE}-color.png'))
save8(n * 0.5 + 0.5, os.path.join(OUT, f'{STYLE}-normal.png'))
save16(np.clip(rough, 0.04, 1), os.path.join(OUT, f'{STYLE}-roughness.png'))
save16(metal, os.path.join(OUT, f'{STYLE}-metalness.png'))
save16(ao, os.path.join(OUT, f'{STYLE}-ao.png'))
stats = {'metal_share': float(metal.mean()), 'paint_primer_share': float(primer_m.mean()) if STYLE != 'alloy' else None,
         'dirt_mean': float(dirt.mean()), 'rough_mean': float(rough.mean())}
log('written', stats)
