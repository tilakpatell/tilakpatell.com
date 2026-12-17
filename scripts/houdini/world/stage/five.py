"""The five shots in one light, small, and a contact sheet of them.

    hython five.py morning [--label L] [--spp 64] [--size 960x540]

Renders each shot with render.py and puts the five frames on one sheet,
`renders/<date>-five-<light>[-<label>].png`, the shot's name on each.
"""
import argparse
import datetime
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render  # noqa: E402


def sheet(frames, path, light):
    from PIL import Image, ImageDraw
    ims = [(n, Image.open(p).convert('RGB')) for n, p in frames]
    w, h = ims[0][1].size
    out = Image.new('RGB', (w * 2, h * 3), (24, 24, 24))
    for i, (n, im) in enumerate(ims):
        out.paste(im.resize((w, h)), ((i % 2) * w, (i // 2) * h))
        d = ImageDraw.Draw(out)
        d.rectangle([(i % 2) * w, (i // 2) * h, (i % 2) * w + 150, (i // 2) * h + 22], fill=(0, 0, 0))
        d.text(((i % 2) * w + 6, (i // 2) * h + 5), f'{n} / {light}', fill=(255, 255, 255))
    out.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('light')
    ap.add_argument('--label', default='')
    ap.add_argument('--spp', default='64')
    ap.add_argument('--size', default=None)
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    a = ap.parse_args()
    recipe = json.load(open(render.RECIPE))
    frames = []
    for shot in recipe.get('judged', list(recipe['shots'])):
        argv = [shot, a.light, '--spp', a.spp, '--master', a.master, '--pair'] +(['--label', a.label] if a.label else []) + (['--size', a.size] if a.size else [])
        out = render.main(argv)
        frames.append((shot, os.path.join(out, 'frame.png')))
    path = os.path.join(a.master, 'renders', f'{datetime.date.today().isoformat()}-five-{a.light}' + (f'-{a.label}' if a.label else '') + '.png')
    sheet(frames, path, a.light)
    print(path)


if __name__ == '__main__':
    main()
