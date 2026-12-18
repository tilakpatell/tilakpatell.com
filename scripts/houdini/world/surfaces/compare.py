"""A render beside a photograph, both at 100 %, to judge a surface by eye.

    python compare.py RENDER.jpg REF.jpg OUT.jpg [--crop x,y] [--refscale 1.0]

The left half is the render at 100 % (a 1920 x 2160 window, by default the
middle of the frame, or at --crop x,y). The right half is the photograph at
the same height, scaled by --refscale so its ground shows at about the same
size as the render's. A line under each says what it is; the photograph's
credit comes from the shared folder's surfaces/refs/credits.json.
"""
import argparse
import json
import os

from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('render')
    ap.add_argument('ref')
    ap.add_argument('out')
    ap.add_argument('--crop', default=None)
    ap.add_argument('--refscale', type=float, default=1.0)
    a = ap.parse_args()
    r = Image.open(a.render).convert('RGB')
    W, H = 1920, min(2160, r.height)
    if a.crop:
        x, y = (int(v) for v in a.crop.split(','))
    else:
        x, y = (r.width - W) // 2, (r.height - H) // 2
    left = r.crop((x, y, x + W, y + H))
    p = Image.open(a.ref).convert('RGB')
    s = H / p.height * a.refscale
    p = p.resize((max(W, int(p.width * s)), max(H, int(p.height * s))), Image.LANCZOS)
    right = p.crop(((p.width - W) // 2, (p.height - H) // 2, (p.width - W) // 2 + W, (p.height - H) // 2 + H))
    out = Image.new('RGB', (2 * W + 8, H + 60), (20, 20, 20))
    out.paste(left, (0, 0))
    out.paste(right, (W + 8, 0))
    d = ImageDraw.Draw(out)
    credit = ''
    cpath = os.path.join(os.path.dirname(a.ref), 'credits.json')
    if os.path.exists(cpath):
        c = json.load(open(cpath, encoding='utf-8')).get(os.path.basename(a.ref))
        if c:
            credit = f"{c['title'].replace('File:', '')}, {c['author']}, {c['licence']}"
    d.text((12, H + 18), f'render at 100 %: {os.path.basename(a.render)}', fill=(230, 230, 230))
    d.text((W + 20, H + 18), f'photograph: {credit}', fill=(230, 230, 230))
    out.save(a.out, quality=93)


if __name__ == '__main__':
    main()
