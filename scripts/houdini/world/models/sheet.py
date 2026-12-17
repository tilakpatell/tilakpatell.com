"""Frames side by side: a contact sheet, or a render beside a photograph.

    python sheet.py contact <out.png> <frame.png>... [--cols 4] [--width 480]
    python sheet.py beside <out.png> <render.png> <photo.png> [--label "..."]

`beside` puts both at the same height, at 100% of the render, so the two are
judged at the same size. Labels are each file's name unless given.
"""

import argparse
import os

from PIL import Image, ImageDraw, ImageFont


def font(size):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            continue
    return ImageFont.load_default()


def contact(out, frames, cols, width):
    ims = [Image.open(f).convert("RGB") for f in frames]
    h = int(width * ims[0].height / ims[0].width)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * width, rows * (h + 22)), (20, 20, 20))
    d = ImageDraw.Draw(sheet)
    f = font(15)
    for i, (im, path) in enumerate(zip(ims, frames)):
        x, y = (i % cols) * width, (i // cols) * (h + 22)
        sheet.paste(im.resize((width, h), Image.LANCZOS), (x, y + 22))
        d.text((x + 4, y + 3), os.path.splitext(os.path.basename(path))[0], fill=(230, 230, 230), font=f)
    sheet.save(out)


def beside(out, render, photo, label):
    r = Image.open(render).convert("RGB")
    p = Image.open(photo).convert("RGB")
    p = p.resize((int(p.width * r.height / p.height), r.height), Image.LANCZOS)
    sheet = Image.new("RGB", (r.width + p.width + 8, r.height + 40), (20, 20, 20))
    sheet.paste(r, (0, 40))
    sheet.paste(p, (r.width + 8, 40))
    d = ImageDraw.Draw(sheet)
    d.text((8, 8), label or os.path.basename(render), fill=(230, 230, 230), font=font(24))
    d.text((r.width + 16, 8), os.path.basename(photo), fill=(230, 230, 230), font=font(24))
    sheet.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["contact", "beside"])
    ap.add_argument("out")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--cols", type=int, default=4)
    ap.add_argument("--width", type=int, default=480)
    ap.add_argument("--label", default="")
    a = ap.parse_args()
    if a.mode == "contact":
        contact(a.out, a.files, a.cols, a.width)
    else:
        beside(a.out, a.files[0], a.files[1], a.label)


main()
