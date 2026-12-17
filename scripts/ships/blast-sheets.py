# The blast shooter's frames as sheets to judge by: for each scene, a strip of the whole frames made small and a
# strip of 100 % crops round the thing the scene is about (where ./blast-shots.mjs found it on the screen), each
# frame labelled with its time.
#
#   python scripts/ships/blast-sheets.py <dir with shots.json> [--crop 960x540] [--cols 5] [--width 768]
#
# Writes <dir>/sheet-<scene>-wide.jpg and <dir>/sheet-<scene>-crop.jpg.

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw


def arg(name, fallback):
    return sys.argv[sys.argv.index(f'--{name}') + 1] if f'--{name}' in sys.argv else fallback


def sheet(tiles, cols, out):
    w, h = tiles[0][0].size
    rows = (len(tiles) + cols - 1) // cols
    s = Image.new('RGB', (w * cols, h * rows), (12, 12, 12))
    for i, (im, label) in enumerate(tiles):
        x, y = (i % cols) * w, (i // cols) * h
        s.paste(im, (x, y))
        d = ImageDraw.Draw(s)
        d.rectangle([x, y, x + 8 * len(label) + 10, y + 18], fill=(0, 0, 0))
        d.text((x + 5, y + 3), label, fill=(230, 230, 230))
    s.save(out, quality=90)


def main():
    root = Path(sys.argv[1])
    cw, ch = map(int, arg('crop', '960x540').split('x'))
    cols = int(arg('cols', '5'))
    small = int(arg('width', '768'))
    report = json.loads((root / 'shots.json').read_text())
    for name, scene in report['scenes'].items():
        frames = scene.get('frames') or []
        if not frames:
            continue
        wide, crops = [], []
        fixed = None
        for f in frames:
            im = Image.open(root / f['file']).convert('RGB')
            W, H = im.size
            label = f"{name} {f['ms']} ms"
            wide.append((im.resize((small, round(small * H / W)), Image.LANCZOS), label))
            # (the crop stays where the thing was when first found, so the strip is one place through time)
            at = f.get('at')
            if fixed is None and at and at[2]:
                fixed = (at[0] * W, at[1] * H)
            cx, cy = fixed or (W / 2, H / 2)
            x0 = int(min(max(0, cx - cw / 2), W - cw))
            y0 = int(min(max(0, cy - ch / 2), H - ch))
            crops.append((im.crop((x0, y0, x0 + cw, y0 + ch)), label))
        sheet(wide, cols, root / f'sheet-{name}-wide.jpg')
        sheet(crops, cols, root / f'sheet-{name}-crop.jpg')
        print(name, len(frames))


main()
