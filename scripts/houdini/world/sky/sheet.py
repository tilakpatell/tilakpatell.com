"""A contact sheet: the shots in rows, the settings in columns, each frame labelled, for judging the light together.

  python scripts/houdini/world/sky/sheet.py --master C:/Users/tilak/tatooine-master --date 2026-12-17 --tag open \
      --out renders/2026-12-17-five-three-lights.jpg [--width 640] [--noair]
"""
import argparse
import os

from PIL import Image, ImageDraw


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", required=True)
    ap.add_argument("--date", required=True)
    ap.add_argument("--tag", default="")
    ap.add_argument("--shots", nargs="+", default=["walk", "ground", "wall", "over", "far"])
    ap.add_argument("--settings", nargs="+", default=["morning", "noon", "sunset"])
    ap.add_argument("--width", type=int, default=640)
    ap.add_argument("--noair", action="store_true")
    ap.add_argument("--file", default=None, help="the frame's file name, e.g. frame-ev-1.5.png")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    w = a.width
    h = w * 9 // 16
    sheet = Image.new("RGB", (w * len(a.settings), h * len(a.shots)), (20, 20, 20))
    draw = ImageDraw.Draw(sheet)
    for r, shot in enumerate(a.shots):
        for c, setting in enumerate(a.settings):
            name = f"{a.date}-{shot}-{setting}" + (f"-{a.tag}" if a.tag else "")
            path = os.path.join(a.master, "renders", name, a.file or ("frame-noair.png" if a.noair else "frame.png"))
            if os.path.exists(path):
                sheet.paste(Image.open(path).convert("RGB").resize((w, h), Image.LANCZOS), (c * w, r * h))
            draw.text((c * w + 8, r * h + 6), f"{shot} / {setting}", fill=(255, 255, 255))
    out = a.out if os.path.isabs(a.out) else os.path.join(a.master, a.out)
    sheet.save(out, quality=92)
    print(out)


if __name__ == "__main__":
    main()
