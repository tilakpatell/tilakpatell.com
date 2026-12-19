# The three-way tank's sheet (#3001, 7799442933, C): the reference picture,
# then each maker's tank from the same angle in the same light, and under each
# its crops at 100% (the manway, the valves) and its numbers, as one WebP under
# 1 MB for the coordination issue (one crop each on the sheet: the manway), plus each render whole as its own WebP.
#
#   python -I scripts/station-kit/tank_sheet.py <compare dir> <reference.png> <numbers.json> <out dir>
#
# numbers.json: { "<label>": { "credits": "…", "make": "…", "clean": "…" }, … } for meshy, tripo, hand.

import json, os, sys
from PIL import Image, ImageDraw, ImageFont

CMP, REF, NUM, OUT = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
numbers = json.load(open(NUM, encoding='utf8'))
LABELS = [('meshy', 'Meshy'), ('tripo', 'Tripo'), ('hand', 'By hand, Blender')]
COL = 760; CROP = COL; PAD = 16
try:
    font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 22); small = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 18)
except OSError:
    font = small = ImageFont.load_default()

def tile(path, size):
    return Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)

def crop100(path, size, at=(0.5, 0.64)):
    """A piece of a 2,048² render at 100%, no scaling: by default the manway's near edge (bolts, flange, a handle)."""
    im = Image.open(path).convert('RGB'); w, h = im.size
    cx, cy = int(at[0] * w), int(at[1] * h)
    return im.crop((cx - size // 2, cy - size // 2, cx + size // 2, cy + size // 2))

text_h = 170
W = PAD + (COL + PAD) * 4
H = PAD + 40 + COL + PAD + CROP + PAD + text_h
sheet = Image.new('RGB', (W, H), (20, 21, 24))
d = ImageDraw.Draw(sheet)
x = PAD
d.text((x, PAD), 'Reference (the same picture and words to all three)', font=font, fill=(230, 230, 230))
sheet.paste(tile(REF, COL), (x, PAD + 40))
for i, (label, name) in enumerate(LABELS):
    x = PAD + (COL + PAD) * (i + 1)
    s = json.load(open(os.path.join(CMP, f'{label}.json'), encoding='utf8'))
    d.text((x, PAD), name, font=font, fill=(230, 230, 230))
    sheet.paste(tile(os.path.join(CMP, f'{label}-whole.png'), COL), (x, PAD + 40))
    y = PAD + 40 + COL + PAD
    sheet.paste(crop100(os.path.join(CMP, f'{label}-manway.png'), CROP), (x, y))
    n = numbers.get(label, {})
    maps = sorted({f"{v['size'][0]}" for v in s['maps'].values()}, key=int, reverse=True)
    lines = [
        f"{s['triangles']:,} triangles · maps {' / '.join(maps)} px",
        f"set to 12.0 m by its sphere (×{s['scale_to_metres']}); sphere true to {s['sphere_residual_median_m'] * 1000:.0f} mm (median)",
        f"size {s['size_m'][0]:.1f} × {s['size_m'][1]:.1f} × {s['size_m'][2]:.1f} m (w × d × h)",
        f"credits: {n.get('credits', '?')} · minutes to make: {n.get('make', '?')}",
        f"minutes to clean up: {n.get('clean', '?')}",
    ]
    for k, line in enumerate(lines):
        d.text((x, y + CROP + 8 + k * 30), line, font=small, fill=(210, 210, 210))
d.text((PAD, H - 30), 'Below each: the manway seen from 4.2 m, at 100% of a 2,048² render (the valves at 5 m are in the separate files). Cycles, a hard sun, AgX.', font=small, fill=(160, 160, 160))

def webp_under(im, path, limit=1_000_000):
    for q in (90, 85, 80, 75, 70, 65, 60):
        im.save(path, 'WEBP', quality=q, method=6)
        if os.path.getsize(path) < limit: return q
    raise SystemExit(f'{path}: over 1 MB even at quality 60')
q = webp_under(sheet, os.path.join(OUT, 'tank-three-ways.webp'))
print(f'sheet {W}×{H}, quality {q}, {os.path.getsize(os.path.join(OUT, "tank-three-ways.webp")):,} bytes')
for label, _ in LABELS:
    for view in ('whole', 'manway', 'valves'):
        p = os.path.join(OUT, f'tank-{label}-{view}.webp')
        webp_under(Image.open(os.path.join(CMP, f'{label}-{view}.png')).convert('RGB'), p)
        print(p, os.path.getsize(p))
