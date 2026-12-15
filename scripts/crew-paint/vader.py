"""Bakes Darth Vader's high-detail maps from the maps his model ships with.

    python scripts/crew-paint/vader.py <maps> <x4> <ao> <out> [part ...]

    maps  the model's own maps as PNG (helmet 1024, body 2048, cape 512)
    x4    upscale.py's enlargements of them (<name>.x4.png); a map without one is resampled
    ao    occlusion.py's bakes from the mesh (<material>.ao.png)
    out   where the maps go: <part>-<color|normal|orm|coat> (and belt-orm, the belt's own on the suit's sheet).<8k|4k>.webp
          (a cut's orm is half its size and its coat a quarter: they have less to say)
    part  helmet body glove cape innercape (all of them when none is named)

The model is the 2017 game's (docs/assets/battlefront-2017.md); its shape is kept
to the vertex. Each map is rebuilt at 8192: the shipped map enlarged and cleaned of
its block noise, the contact shadows baked afresh from the mesh, and the fine
detail the game laid on at run time (wool twill, leather grain, the lacquer's
orange peel and wipe marks) drawn in at the new size. Each cut is baked at its own
size, so its weave and grain are drawn for its texels and never averaged away.
SIZES=4096 bakes that cut alone. Needs numpy and opencv-python-headless.
"""
import os
import sys

import cv2
import numpy as np

from maps import add_detail, edges, from_height, grain, noise, scratches, smooth, to_vec, weave, write_webp

MAPS, X4, AO, OUT = sys.argv[1:5]
PARTS = sys.argv[5:] or ['helmet', 'body', 'glove', 'cape', 'innercape']
os.makedirs(OUT, exist_ok=True)
CUTS = {8192: '8k', 4096: '4k'}


def load(name, size, big=True):
    """A map at `size`: its enlargement where upscale.py made one, else resampled."""
    x4 = os.path.join(X4, name + '.x4.png')
    path = x4 if big and os.path.exists(x4) else os.path.join(MAPS, name + '.png')
    im = cv2.imread(path, cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32) / 255
    how = cv2.INTER_AREA if im.shape[0] > size else cv2.INTER_CUBIC
    return cv2.resize(im, (size, size), interpolation=how).clip(0, 1)


def load_ao(material, size):
    """The mesh's baked contact shadow, its sampling noise smoothed away; white where there is none."""
    path = os.path.join(AO, material + '.ao.png')
    if not os.path.exists(path):
        return np.ones((size, size), np.float32)
    im = cv2.imread(path, cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255
    im = cv2.bilateralFilter(im, 9, 0.12, 5)
    im = cv2.resize(im, (size, size), interpolation=cv2.INTER_CUBIC).clip(0, 1)
    return cv2.GaussianBlur(im, (0, 0), size / 2048)


def save(name, im, size, quality, shrink=1, normal=False):
    """Writes one map of the `size` cut, `shrink` times smaller than the cut where it has less to say; a file over the limit is written again, a little softer."""
    cut = im
    if shrink > 1:
        cut = cv2.resize(im, (size // shrink, size // shrink), interpolation=cv2.INTER_AREA)
        if normal:
            v = cut * 2 - 1
            cut = v / np.linalg.norm(v, axis=2, keepdims=True) * 0.5 + 0.5
    path = os.path.join(OUT, f'{name}.{CUTS[size]}.webp')
    q = write_webp(path, cut, quality)
    print(f'  {os.path.basename(path)} {cut.shape[0]} q{q} {os.path.getsize(path) / 1048576:.1f} MiB', flush=True)


def clean_normal(name, size, sigma_c, d):
    """The shipped normal map at the new size, its block noise smoothed, its edges kept."""
    return to_vec(cv2.bilateralFilter(load(name, size, big=False), d, sigma_c, d * size / 4096))


def helmet(S):
    k = S / 4096
    raw = load('mat_helmet.map', S)
    raw_orm = load('mat_helmet.roughnessMap', S)
    raw_n = to_vec(load('mat_helmet.normalMap', S, big=False))
    nrm = clean_normal('mat_helmet.normalMap', S, 0.06, 9)
    lum = cv2.GaussianBlur(raw.mean(axis=2), (0, 0), 1.5 * k)
    g = cv2.GaussianBlur(raw_orm[:, :, 1], (0, 0), 1.5 * k)
    bright = smooth(lum, 0.20, 0.34)                       # the silver parts: tusks, nose inset, mesh
    gloss = (1 - smooth(g, 0.22, 0.45)) * (1 - bright)     # the lacquered shell
    satin = (1 - gloss) * (1 - bright)                     # the mask's grey planes and the neck
    del lum, g
    # (the fine parts keep every texel they came with)
    keep = cv2.GaussianBlur(bright, (0, 0), 6 * k).clip(0, 1) ** 0.5
    nrm = nrm * (1 - keep[:, :, None]) + raw_n * keep[:, :, None]
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    del raw_n
    rim = edges(nrm, S)
    contact = load_ao('mat_helmet', S)
    ao = raw_orm[:, :, 0] * (0.35 + 0.65 * contact)
    dust = noise(S, 40 * k, 600 * k, 3)
    smudge = noise(S, 12 * k, 160 * k, 4)
    hair = scratches(S, int(1800 * k), 5)
    # colour: the lacquer is nearly black, the grey planes gunmetal, a breath of dust where the shell meets itself
    black = 0.012 + 0.006 * dust
    gun = 0.060 + 0.02 * smudge
    base = np.empty((S, S, 3), np.float32)
    for c, (tb, tg) in enumerate(((1.0, 1.0), (1.0, 1.05), (1.17, 1.17))):
        base[:, :, c] = black * tb * gloss + gun * tg * satin + raw[:, :, c] * bright
    hollow = (1 - contact) * smooth(dust, 0.4, 0.75)
    base += hollow[:, :, None] * 0.016 * np.array([1.0, 0.92, 0.8], np.float32)
    base += (rim * satin)[:, :, None] * 0.03                # the mask's edges, handled bright
    save('helmet-color', base, S, 95)
    del base, black, gun
    # roughness: a deep polish, broken by wipe marks and the faintest haze; duller in the hollows
    rough = gloss * (0.045 + 0.05 * smooth(smudge, 0.5, 0.85) + 0.07 * hair + 0.10 * hollow)
    rough += satin * (0.32 + 0.10 * smudge + 0.05 * hair - 0.10 * rim)
    # (the silver is brushed aluminium: all metal, a soft shine, where the game's half-metal read as white plastic)
    rough += bright * (raw_orm[:, :, 1] * 0.6).clip(0.2, 0.6)
    metal = satin * 0.35 + bright * np.maximum(raw_orm[:, :, 2], 0.92)
    save('helmet-orm', np.stack([ao, rough.clip(0.03, 1), metal], axis=2), S, 95, shrink=2)
    # the clear coat lies on the lacquer alone: the mesh and the tusks are bare metal
    save('helmet-coat', gloss + 0.25 * satin, S, 90, shrink=4)
    del rough, metal, ao, raw, raw_orm, bright, satin, keep
    # normal: the sculpt, plus the lacquer's orange peel and the scratches' cut
    dx, dy = from_height(noise(S, 5 * k, 22 * k, 6), 0.25 / k)
    sx, sy = from_height(hair, 0.25)
    save('helmet-normal', add_detail(nrm, (dx + sx) * gloss, (dy + sy) * gloss), S, 90, normal=True)


def body(S):
    k = S / 4096
    col = load('mat_beltEmGreen.map', S)                   # (the belt's lamps and the suit share one map)
    orm = load('mat_body.roughnessMap', S)
    nrm = clean_normal('mat_body.normalMap', S, 0.03, 5)
    orm = cv2.bilateralFilter(orm, 9, 0.12, 6 * k)      # (its compression blocks show in the lacquer: gloss, occlusion and metal alike)
    soft = smooth(cv2.GaussianBlur(orm[:, :, 1], (0, 0), 4 * k), 0.30, 0.55)     # leather and cloth, not the armour
    hard = 1 - soft
    # (and the armour's normals: a mirror shows every block the shipped map has)
    flat = cv2.GaussianBlur(nrm, (0, 0), 2.5 * k)
    nrm = nrm * soft[:, :, None] + flat * hard[:, :, None]
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    del flat
    contact = load_ao('mat_body', S)
    rim = edges(nrm, S)
    g = grain(S, 5 * k, 11)
    dx, dy = from_height(g, 0.9 / k)
    save('body-normal', add_detail(nrm, dx * soft, dy * soft), S, 88, normal=True)
    del nrm, dx, dy
    lum = cv2.GaussianBlur(col.mean(axis=2), (0, 0), 2 * k)
    dark = smooth(0.30 - lum, 0.0, 0.2)                    # the blacks go deeper; lamps and silver stay
    tone = (1 - 0.45 * dark) * (0.92 + 0.16 * (g - 0.5) * soft) * (0.55 + 0.45 * contact) + 0.02 * rim * hard * dark
    save('body-color', col * tone[:, :, None], S, 93)
    del col, tone, lum
    smudge = noise(S, 40 * k, 400 * k, 13)
    hair = scratches(S, int(3000 * k), 12)
    # (the armour's gloss is even under its lacquer: the shipped map's compression blocks are smoothed out of it)
    clean = orm[:, :, 1]
    base = clean * soft + cv2.GaussianBlur(clean, (0, 0), 3 * k) * hard
    rough = base * (1 - 0.18 * (g - 0.5) * soft) * (1 - 0.15 * hard * (1 - smooth(smudge, 0.4, 0.8)))
    rough += 0.05 * hair * hard + 0.08 * (1 - contact) - 0.06 * rim * hard
    ao = orm[:, :, 0] * (0.35 + 0.65 * contact)
    save('body-orm', np.stack([ao, rough.clip(0.03, 1), orm[:, :, 2]], axis=2), S, 93, shrink=2)
    save('body-coat', cv2.GaussianBlur(hard * dark, (0, 0), 3 * k), S, 90, shrink=4)   # the armour's lacquer, not the quilted suit
    # (the belt, its boxes and the chest box are a material of their own on the same sheet: their own gloss and metal)
    belt = load('mat_beltEmGreen.roughnessMap', S)
    save('belt-orm', np.stack([belt[:, :, 0] * (0.35 + 0.65 * contact), (belt[:, :, 1] + 0.04 * hair).clip(0.03, 1), belt[:, :, 2]], axis=2), S, 93, shrink=2)


def glove(S):
    k = S / 2048
    col = load('mat_glove.map', S)
    orm = load('mat_glove.roughnessMap', S)
    nrm = clean_normal('mat_glove.normalMap', S, 0.06, 9)
    contact = load_ao('mat_glove', S)
    g = grain(S, 7 * k, 21)
    dx, dy = from_height(g, 2.0 / k)
    save('glove-normal', add_detail(nrm, dx, dy), S, 88, normal=True)
    save('glove-color', col * (0.6 * (0.92 + 0.16 * (g - 0.5)) * (0.6 + 0.4 * contact))[:, :, None], S, 93)
    rough = (orm[:, :, 1] * (1 - 0.2 * (g - 0.5))).clip(0.05, 1)
    save('glove-orm', np.stack([orm[:, :, 0] * (0.4 + 0.6 * contact), rough, orm[:, :, 2]], axis=2), S, 93, shrink=2)


def cloth(name, S, period, seed, tone, blur):
    k = S / 4096
    n = cv2.GaussianBlur(load(f'mat_{name}.normalMap', S, big=False), (0, 0), blur * k)   # the folds are broad: lose the small map's blocks
    w = weave(S, period, seed)
    dx, dy = from_height(w, 1.6)
    save(name + '-normal', add_detail(to_vec(n), dx, dy), S, 84, normal=True)
    del n, dx, dy
    contact = load_ao(f'mat_{name}', S)
    pile = noise(S, 30 * k, 500 * k, seed + 2)
    c = tone * (0.72 + 0.5 * w) * (0.85 + 0.3 * pile) * (0.6 + 0.4 * contact)
    save(name + '-color', np.stack([c, c, c * 1.06], axis=2), S, 92)
    ao = contact
    if name == 'innercape':
        ao = load('mat_innercape.roughnessMap', S)[:, :, 0] * (0.4 + 0.6 * contact)
    save(name + '-orm', np.stack([ao, (0.87 + 0.1 * w).clip(0, 1), np.zeros_like(w)], axis=2), S, 90, shrink=2)


MAKE = {
    'helmet': (helmet, (8192, 4096)),
    'body': (body, (8192, 4096)),
    'glove': (glove, (4096,)),
    'cape': (lambda S: cloth('cape', S, 5.0, 31, 0.030, 2.5), (8192, 4096)),
    'innercape': (lambda S: cloth('innercape', S, 4.0, 41, 0.026, 1.2), (4096,)),
}
ONLY = [int(v) for v in os.environ.get('SIZES', '').split(',') if v]
for part in PARTS:
    make, sizes = MAKE[part]
    for size in sizes:
        if ONLY and size not in ONLY:
            continue
        print(part, size, flush=True)
        make(size)
