"""Bakes a soldier's maps at 4,096 from the game's own, with the painted light taken out of them.

    python scripts/crew-paint/troopers.py <kind> <dirt.json> <out> [extract] [masters]

    kind     a key of scripts/troopers/models.json: its maps, each a colour (masters) and a normal (the export)
    dirt     build.py's <out>.dirt.json: each map's UV triangles and how dirty their bone gets
    out      where the maps go: <material>-<color|normal|orm>.png, 4,096 (gltfpack makes them KTX2)

The game paints its light into a soldier's colour: the lenses and grilles as soft dark patches (build.py cuts
those out of the shell), shadow in the hollows of the plates, grime all over. Here, per texel, by what the
map says it is (white and glossy: plastic; dark and dull: the under-suit; the rest, paint and rubber):
  plastic   a clean off-white, the game's finest marks kept (its scratches and specks, under 3 texels of the
            2,048 map), its broad shading gone; dirt only where build.py says the soldier kneels, leans and
            grips, from the game's own grime there; a faint ripple of moulded plastic and hairline scratches
            in the normal; rough 0.3 under the clear coat the material carries
  suit      woven black cloth: one dark value, a twill in the normal and the roughness (maps.py's weave)
  rubber    a glove: the suit's dark where models.json says (`rubber`), one dark value, a fine grain, satin
  the rest  the game's colour as it is (the blue of the tear vents, the black lines, the buttons)
No contact shadow is painted: the occlusion channel is 1, and the renderer shades the hollows.
"""
import json
import os
import sys

import cv2
import numpy as np

from maps import add_detail, from_height, noise, scratches, smooth, to_vec, weave

KIND, DIRT, OUT = sys.argv[1:4]
EXTRACT = sys.argv[4] if len(sys.argv) > 4 else 'C:/Users/tilak/Downloads/BF2_Extract'
MASTERS = sys.argv[5] if len(sys.argv) > 5 else 'D:/BF2_Assets/masters'
HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = json.load(open(os.path.join(HERE, '..', 'troopers', 'models.json'), encoding='utf8'))[KIND]
S = int(os.environ.get("TROOPER_SIZE", 4096))   # (a smaller size: a quick try of the bake, never shipped)
WHITE = np.array([0.895, 0.893, 0.874], np.float32)       # sRGB: moulded off-white ABS, a touch warm
RUBBER = 0.085                                             # sRGB: black moulded rubber, a shade under the cloth
# (a kind may give its own: the plates' white as the game paints that kind, its lit plates' median against the
# stormtrooper's, times WHITE)
WHITE = np.array(SPEC.get('white', WHITE), np.float32)
SUIT = 0.11                                                # sRGB: black woven cloth (about 0.012 linear)
os.makedirs(OUT, exist_ok=True)


def read(path, alpha=False):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None:
        raise SystemExit(f'no map at {path}')
    im = im.astype(np.float32) / (65535 if im.dtype == np.uint16 else 255)
    rgb = im[:, :, 2::-1] if im.ndim == 3 else np.repeat(im[:, :, None], 3, 2)
    a = im[:, :, 3] if alpha and im.ndim == 3 and im.shape[2] == 4 else None
    return rgb, a


def up(im):
    return cv2.resize(im, (S, S), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def blur_in(im, mask, sigma):
    """A blur that reads only where the mask is: the white of a plate, never the suit beside it."""
    m = cv2.GaussianBlur(mask, (0, 0), sigma) + 1e-4
    if im.ndim == 3:
        return cv2.GaussianBlur(im * mask[:, :, None], (0, 0), sigma) / m[:, :, None]
    return cv2.GaussianBlur(im * mask, (0, 0), sigma) / m


def dirt_mask(tris, size):
    m = np.zeros((size, size), np.float32)
    for a, b, c, level in sorted(tris, key=lambda t: t[3]):
        pts = (np.array([a, b, c], np.float32) * size).round().astype(np.int32)
        cv2.fillConvexPoly(m, pts, float(level), cv2.LINE_AA)
    return cv2.GaussianBlur(m, (0, 0), size / 512)


def rubber_mask(rubber, size):
    if rubber is True:
        return np.ones((size, size), np.float32)
    m = np.zeros((size, size), np.float32)
    for u0, u1, v0, v1 in rubber or []:
        m[int(v0 * size):int(v1 * size), int(u0 * size):int(u1 * size)] = 1
    return cv2.GaussianBlur(m, (0, 0), size / 1024) if rubber else m


def png(name, im, bits=8):
    path = os.path.join(OUT, f'{name}.png')
    im = im.clip(0, 1)
    out = (im * 255 + 0.5).astype(np.uint8)
    cv2.imwrite(path, out[:, :, ::-1] if out.ndim == 3 else out, [cv2.IMWRITE_PNG_COMPRESSION, 6])
    print(f'  {name}.png {S} {os.path.getsize(path) / 1048576:.1f} MiB', flush=True)


def bake(mat, maps, tris, seed):
    col2, gloss2 = read(f'{MASTERS}/{maps["color"]}', alpha=True)
    nrm2, _ = read(f'{EXTRACT}/web/textures/{maps["normal"]}')
    lum2 = col2 @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    gloss2 = gloss2 if gloss2 is not None else np.full_like(lum2, 0.5)
    # what each texel is, at the game's size, then enlarged
    # (read over a few texels: a scuffed, duller patch of a plate is still the plate)
    plastic = up(smooth(cv2.GaussianBlur(lum2, (0, 0), 6), 0.30, 0.45) * smooth(cv2.GaussianBlur(gloss2, (0, 0), 6), 0.18, 0.32))
    col = up(col2)
    lum = col @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    k = S / 2048
    white_ref = blur_in(col, plastic, 24 * k)                 # the plate's own white, its shading in it
    # paint on the plastic is a blue (the tear vents) or a crisp dark (a line, a slot, a button); a soft brown
    # or grey is the game's grime and shadow, and goes
    hsv = cv2.cvtColor(col, cv2.COLOR_RGB2HSV)
    blue = smooth(hsv[:, :, 1], 0.10, 0.22) * ((hsv[:, :, 0] > 185) & (hsv[:, :, 0] < 260)).astype(np.float32)
    dark = smooth(0.45 - lum, 0.0, 0.15)
    crisp = smooth(np.abs(lum - cv2.GaussianBlur(lum, (0, 0), 4 * k)), 0.05, 0.15)
    crisp = cv2.dilate(crisp, np.ones((int(5 * k) | 1,) * 2, np.uint8))
    paint = (np.maximum(blue, dark * crisp) * plastic).clip(0, 1)
    suit = (1 - plastic) * smooth(1 - lum, 0.55, 0.75)
    # (a glove is rubber, not cloth: the whole material, or the boxes models.json gives, u0 u1 v0 v1 from the top)
    rub = rubber_mask(maps.get('rubber'), S)
    rubber = suit * rub
    suit = suit * (1 - rub)
    shell = plastic * (1 - paint)
    # the game's finest marks, its broad light gone
    fine = (lum / (cv2.GaussianBlur(lum, (0, 0), 3 * k) + 1e-3)).clip(0.82, 1.06)
    grime = smooth(1 - lum / (white_ref @ np.array([0.2126, 0.7152, 0.0722], np.float32) + 1e-3), 0.04, 0.30)
    grime = cv2.GaussianBlur(grime, (0, 0), 1.5 * k)
    where = dirt_mask(tris, S)
    dirty = (grime * where).clip(0, 1)
    dust = np.array([0.62, 0.56, 0.47], np.float32)            # (sRGB: the floor's dust, not soot)
    plastic_rgb = WHITE[None, None, :] * fine[:, :, None]
    plastic_rgb = plastic_rgb * (1 - 0.45 * dirty[:, :, None]) + dust[None, None, :] * (0.45 * dirty[:, :, None])
    w = weave(S, 5.0, seed)
    suit_rgb = np.full((S, S, 3), SUIT, np.float32) * (0.9 + 0.2 * w)[:, :, None]
    g = noise(S, 3 * k, 24 * k, seed + 11)                     # (rubber's own grain, fine and even)
    rubber_rgb = np.full((S, S, 3), RUBBER, np.float32) * (0.95 + 0.1 * g)[:, :, None]
    rest = (1 - shell - suit - rubber).clip(0, 1)
    out = col * rest[:, :, None] + plastic_rgb * shell[:, :, None] + suit_rgb * suit[:, :, None] + rubber_rgb * rubber[:, :, None]
    png(f'{mat}-color', out)
    del out, plastic_rgb, suit_rgb, rubber_rgb, col
    # the normal: the game's, cleaned of its blocks, with plastic's ripple and hairlines and the suit's weave
    base = to_vec(cv2.bilateralFilter(up(nrm2), 7, 0.05, 5 * k))
    ripple = noise(S, 60 * k, 420 * k, seed + 3)
    hair = scratches(S, int(1800 * k / 2), seed + 7)
    rx, ry = from_height(ripple, 2.2)
    hx, hy = from_height(hair, 0.25)
    wx, wy = from_height(w, 0.9)
    gx, gy = from_height(g, 0.35)
    png(f'{mat}-normal', add_detail(base, (rx + hx) * shell + wx * suit + gx * rubber, (ry + hy) * shell + wy * suit + gy * rubber))
    del base, rx, ry, hx, hy, wx, wy
    rough = 0.55 * rest + (0.30 + 0.12 * hair + 0.35 * dirty) * shell + (0.84 + 0.08 * (w - 0.5)) * suit + (0.58 + 0.06 * (g - 0.5)) * rubber
    orm = np.stack([np.ones((S, S), np.float32), rough.clip(0.05, 1), np.zeros((S, S), np.float32)], axis=2)
    png(f'{mat}-orm', orm)
    return {'plastic': float(shell.mean()), 'suit': float(suit.mean()), 'rubber': float(rubber.mean()), 'paint': float(paint.mean()), 'dirty': float((dirty > 0.1).mean())}


tris = json.load(open(DIRT, encoding='utf8'))
said = {}
for i, (mat, maps) in enumerate(SPEC['maps'].items()):
    print(KIND, mat, flush=True)
    said[mat] = bake(mat, maps, tris.get(mat, []), sum(map(ord, KIND)) + i * 101)
print('MAPS ' + json.dumps(said), flush=True)
