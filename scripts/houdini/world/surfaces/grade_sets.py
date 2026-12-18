"""Grade the site's bucket texture sets to the measured palette before the
land binding reads them, and make the small copies it renders with:

    python grade_sets.py

For each set a ground tile or the salt uses (surfaces.json
`rockColumn.detail`), its colour map is brought to that tile's palette colour
(`rockColumn.palette`, measured against the photographs in
notes/colour-check.md): the set's linear colour over its own mean, half
luminance and half each channel, moved toward 1 by `detail.strength`, times
the palette and the layer's `tone`. The set keeps its stones and grain; the
planet keeps its hue. Each rock set only lends its luminance (the bed colours
come from the rock column), so it gets a plain small copy.

Everything is written at `detail.gradePx` (the 8K maps were too heavy for
Karma: every gate with them ran out of time) into a new folder per run,
SCANS/tat_<set>/graded-<stamp>/, because Karma keeps .rat copies of old files.
SCANS/tat_<set>/graded.json names the current one, the files, the set's mean
roughness (used as a constant) and the graded map's colour numbers. A sheet of
every graded map with its numbers goes to surfaces/compare/<date>-graded-sets.jpg.
"""
import datetime
import json
import os

import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
SCANS = os.environ.get('TAT_SCANS', os.path.expanduser('~/houdini-terrain/scans'))
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'surfaces.json')
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def to_linear(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).astype(np.float32)


def to_srgb(a):
    a = np.clip(a, 0.0, 1.0)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def load(path, px, mode='RGB'):
    im = Image.open(path).convert(mode)
    if im.size != (px, px):
        im = im.resize((px, px), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255.0


def numbers(lin):
    m = lin.reshape(-1, 3).mean(0, dtype=np.float64)
    mx, mn = lin.max(-1), lin.min(-1)
    sat = float(np.median((mx - mn) / np.maximum(mx, 1e-6)))
    return {'meanLinear': [round(float(x), 4) for x in m], 'rOverG': round(float(m[0] / m[1]), 3),
            'rOverB': round(float(m[0] / m[2]), 3), 'saturation': round(sat, 3),
            'meanLum': round(float(m @ LUM), 4)}


def save_png(path, srgb01):
    Image.fromarray((np.clip(srgb01, 0, 1) * 255.0 + 0.5).astype(np.uint8)).save(path)


def main():
    rc = json.load(open(RECIPE, encoding='utf-8'))['rockColumn']
    dt = rc['detail']
    px = int(dt.get('gradePx', 2048))
    strength = float(dt['strength'])
    stamp = datetime.datetime.utcnow().strftime('%Y%m%d-%H%M%S')
    # what each set is graded to: (tile, palette, tone, mean_of)
    want = {}
    for tile, layers in dt['ground'].items():
        for ly in layers:
            want.setdefault(ly['set'], []).append((tile, rc['palette'][tile], float(ly.get('tone', 1.0)), None))
    salt = dt['salt']
    want.setdefault(salt['crust'], []).append(('salt', rc['palette']['salt'], 1.0, None))
    want.setdefault(salt['margin'], []).append(('salt', rc['palette'].get('salt_margin', rc['palette']['salt']), float(salt.get('marginTone', 1.0)), None))
    rock = [s['asset'][len('tat_'):] for v in (dt['rock']['hard'], dt['rock']['soft']) for s in v] + [dt['rock']['gentle']['asset'][len('tat_'):]]
    sheet = []
    for name in sorted(set(want) | set(rock)):
        d = os.path.join(SCANS, f'tat_{name}')
        out = os.path.join(d, f'graded-{stamp}')
        os.makedirs(out, exist_ok=True)
        lin = to_linear(load(os.path.join(d, 'diff.jpg'), px))
        info = {'stamp': stamp, 'dir': out.replace('\\', '/'), 'px': px, 'colour': {}, 'numbers': {},
                'source': numbers(lin)}
        for tile, pal, tone, mean_of in want.get(name, []):
            mean = lin.reshape(-1, 3).mean(0, dtype=np.float64).astype(np.float32)
            if mean_of:
                other = to_linear(load(os.path.join(SCANS, f'tat_{mean_of}', 'diff.jpg'), 256))
                mean = other.reshape(-1, 3).mean(0, dtype=np.float64).astype(np.float32)
            ratio = 0.5 * ((lin @ LUM) / float(mean @ LUM))[..., None] + 0.5 * lin / mean
            ratio = 1.0 + strength * (ratio - 1.0)
            alb = np.clip(np.asarray(pal, np.float32) * tone * ratio, 0.01, 0.95)
            fn = f'colour_{tile}.png'
            save_png(os.path.join(out, fn), to_srgb(alb))
            info['colour'][tile] = fn
            info['numbers'][tile] = numbers(alb)
            sheet.append((f'{name} > {tile}', alb, info['numbers'][tile]))
        if name in rock:
            save_png(os.path.join(out, 'diff.png'), to_srgb(lin))
            info['diff'] = 'diff.png'
            info['diffMeanLum'] = info['source']['meanLum']
        save_png(os.path.join(out, 'normal.png'), load(os.path.join(d, 'nor_gl.jpg'), px))
        info['normal'] = 'normal.png'
        info['roughMean'] = round(float(load(os.path.join(d, 'rough.jpg'), 512, 'L').mean()), 4)
        json.dump(info, open(os.path.join(d, 'graded.json'), 'w', encoding='utf-8'), indent=1)
        print(name, json.dumps(info['numbers']), 'rough', info['roughMean'], flush=True)
    # the sheet: every graded map at 256 px with its numbers
    cell = 256
    cols = 4
    rows = (len(sheet) + cols - 1) // cols
    im = Image.new('RGB', (cols * cell, rows * (cell + 34)), (20, 20, 20))
    dr = ImageDraw.Draw(im)
    for i, (label, alb, n) in enumerate(sheet):
        x, y = (i % cols) * cell, (i // cols) * (cell + 34)
        th = Image.fromarray((to_srgb(alb) * 255 + 0.5).astype(np.uint8)).resize((cell, cell), Image.BOX)
        im.paste(th, (x, y))
        dr.text((x + 4, y + cell + 2), label, fill=(235, 235, 235))
        dr.text((x + 4, y + cell + 17), f"R/G {n['rOverG']} R/B {n['rOverB']} sat {n['saturation']}", fill=(235, 235, 235))
    cmp_dir = os.path.join(SHARED, 'surfaces', 'compare')
    os.makedirs(cmp_dir, exist_ok=True)
    p = os.path.join(cmp_dir, f'{datetime.date.today().isoformat()}-graded-sets.jpg')
    im.save(p, quality=92)
    print('sheet', p)


if __name__ == '__main__':
    main()
