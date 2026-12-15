"""Bakes a hero's costume maps larger, from the maps its model ships with.

    python scripts/crew-paint/paint.py <hero> <dump> <x4> <ao> <out>

    hero  a key of heroes.json, beside this file: its parts, each a material of the GLB
    dump  dump.mjs's output for the hero's model: its maps as PNG and meta.json
    x4    upscale.py's enlargements of the colour maps (<material>.map.x4.png)
    ao    occlusion.py's bakes (<material>.ao.png)
    out   where the maps go: <part>-<color|normal|orm>.<8k|4k>.webp

The heroes are the 2017 game's (docs/assets/battlefront-2017.md); nothing of their
shape or skin is touched, and their faces, hair and hands are left to the game's own
material. A part whose colour map is 2048 is baked at 8192 and 4096; a 1024 one at
4096 alone. Each cut is the enlarged colour, the shipped normal and gloss maps cleaned
of their compression blocks, the contact shadow baked from the mesh, and fine detail
drawn for that size's texels by what the gloss map says each texel is: a weave on
cloth (rough), a grain on leather (between), hairlines on metal. An orm is half its
cut's size. The colour is graded a little deeper (gamma 1.12, saturation 1.15): the
game grades its picture and the site's light does not, and ungraded the costumes read
faded. heroes.json may set, a part: cloth (the weave's strength, 0 to 1), tone (a
darkening of what is not metal), gamma and saturation (the grade) and recolour (a
band of hue moved to another).
"""
import json
import os
import sys

import cv2
import numpy as np

from maps import add_detail, from_height, grain, noise, scratches, smooth, to_vec, weave, write_webp

HERO, DUMP, X4, AO, OUT = sys.argv[1:6]
HERE = os.path.dirname(os.path.abspath(__file__))
PARTS = json.load(open(os.path.join(HERE, 'heroes.json')))[HERO]['parts']
META = {row['mat']: row for row in json.load(open(os.path.join(DUMP, 'meta.json')))}
CUTS = {8192: '8k', 4096: '4k'}
os.makedirs(OUT, exist_ok=True)


def read(path):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    return None if im is None else im[:, :, ::-1].astype(np.float32) / 255


def sized(im, size):
    how = cv2.INTER_AREA if im.shape[0] > size else cv2.INTER_CUBIC
    return cv2.resize(im, (size, size), interpolation=how).clip(0, 1)


def save(name, im, size, quality, shrink=1, normal=False):
    cut = im
    if shrink > 1:
        cut = cv2.resize(im, (size // shrink, size // shrink), interpolation=cv2.INTER_AREA)
    if normal and shrink > 1:
        v = cut * 2 - 1
        cut = v / np.linalg.norm(v, axis=2, keepdims=True) * 0.5 + 0.5
    path = os.path.join(OUT, f'{name}.{CUTS[size]}.webp')
    q = write_webp(path, cut, quality)
    print(f'  {os.path.basename(path)} {cut.shape[0]} q{q} {os.path.getsize(path) / 1048576:.1f} MiB', flush=True)


def recolour(col, rule):
    """Moves the hues in a band to another hue, duller and darker: a dye the import lost."""
    hsv = cv2.cvtColor(col, cv2.COLOR_RGB2HSV)                 # h in 0..360
    lo, hi = rule['hue']
    h = hsv[:, :, 0]
    inside = ((h >= lo) | (h <= hi)) if lo > hi else ((h >= lo) & (h <= hi))
    w = cv2.GaussianBlur((inside & (hsv[:, :, 1] > 0.35)).astype(np.float32), (0, 0), col.shape[0] / 2048)
    moved = hsv.copy()
    moved[:, :, 0] = rule['to']
    moved[:, :, 1] *= rule.get('saturation', 1)
    moved[:, :, 2] *= rule.get('value', 1)
    return col * (1 - w[:, :, None]) + cv2.cvtColor(moved, cv2.COLOR_HSV2RGB) * w[:, :, None]


def grade(col, gamma, saturation):
    """Deepens the mid tones and the dye: the game grades its picture, and the site's light does not."""
    hsv = cv2.cvtColor(col.clip(0, 1), cv2.COLOR_RGB2HSV)
    hsv[:, :, 1] = (hsv[:, :, 1] * saturation).clip(0, 1)
    return cv2.cvtColor(hsv, cv2.COLOR_HSV2RGB) ** gamma


def part(name, spec, S):
    k = S / 4096
    mat = spec['material']
    row = META[mat]
    col = read(os.path.join(X4, mat + '.map.x4.png'))
    col = sized(col if col is not None else read(os.path.join(DUMP, row['slots']['map'] + '.png')), S)
    orm = read(os.path.join(DUMP, row['slots']['roughnessMap'] + '.png')) if 'roughnessMap' in row['slots'] else None
    if orm is None:
        orm = np.empty((S, S, 3), np.float32)
        orm[:] = (1.0, 0.7, 0.0)
    else:
        orm = cv2.bilateralFilter(sized(orm, S), 9, 0.12, 6 * k)       # (its compression blocks show in any gloss)
    # (the GLB's own factors, which a painted material does not carry)
    orm[:, :, 1] *= row.get('rough', 1)
    orm[:, :, 2] *= row.get('metal', 1)
    if 'normalMap' in row['slots']:
        nrm = to_vec(cv2.bilateralFilter(sized(read(os.path.join(DUMP, row['slots']['normalMap'] + '.png')), S), 7, 0.05, 5 * k))
    else:
        nrm = np.zeros((S, S, 3), np.float32)
        nrm[:, :, 2] = 1
    ao = read(os.path.join(AO, mat + '.ao.png'))
    if ao is None:
        contact = np.ones((S, S), np.float32)
    else:
        contact = cv2.GaussianBlur(sized(cv2.bilateralFilter(ao[:, :, 0].copy(), 9, 0.12, 5), S), (0, 0), S / 2048)
    # what each texel is, by its gloss and metal
    g = cv2.GaussianBlur(orm[:, :, 1], (0, 0), 3 * k)
    metal = smooth(cv2.GaussianBlur(orm[:, :, 2], (0, 0), 3 * k), 0.35, 0.6)
    cloth = smooth(g, 0.58, 0.8) * (1 - metal) * spec.get('cloth', 1)
    leather = (1 - smooth(g, 0.58, 0.8)) * (1 - metal)
    seed = sum(map(ord, HERO + name))
    w = weave(S, 5.0, seed)
    gr = grain(S, 5 * k, seed + 7)
    hair = scratches(S, int(2500 * k), seed + 13)
    wx, wy = from_height(w, 0.9)
    gx, gy = from_height(gr, 0.7 / k)
    sx, sy = from_height(hair, 0.2)
    save(f'{name}-normal', add_detail(nrm, wx * cloth + gx * leather + sx * metal, wy * cloth + gy * leather + sy * metal), S, 82, normal=True)
    del nrm, wx, wy, gx, gy, sx, sy
    if 'recolour' in spec:
        col = recolour(col, spec['recolour'])
    col = grade(col, spec.get('gamma', 1.12), spec.get('saturation', 1.15))
    tone = 1 - (1 - spec.get('tone', 1)) * (1 - metal)
    shade = tone * (0.8 + 0.2 * contact) * (1 + 0.10 * (w - 0.5) * cloth + 0.10 * (gr - 0.5) * leather)
    save(f'{name}-color', col * shade[:, :, None], S, 92)
    del col, shade
    rough = orm[:, :, 1] * (1 + 0.08 * (w - 0.5) * cloth - 0.15 * (gr - 0.5) * leather) + 0.05 * hair * metal + 0.06 * (1 - contact)
    save(f'{name}-orm', np.stack([orm[:, :, 0] * (0.4 + 0.6 * contact), rough.clip(0.04, 1), orm[:, :, 2]], axis=2), S, 92, shrink=2)


ONLY = [int(v) for v in os.environ.get('SIZES', '').split(',') if v]
for name, spec in PARTS.items():
    row = META[spec['material']]
    source = cv2.imread(os.path.join(DUMP, row['slots']['map'] + '.png')).shape[0]
    for size in ((8192, 4096) if source >= 2048 else (4096,)):
        if ONLY and size not in ONLY:
            continue
        print(HERO, name, size, flush=True)
        part(name, spec, size)
