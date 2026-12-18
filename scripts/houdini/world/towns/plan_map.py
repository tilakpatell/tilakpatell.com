"""A plan of a town's layout.json (north up), every footprint drawn: town/<id>/<v>/plan.png.

    python plan_map.py mos_espa [px_per_m]
"""
import json
import math
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import towns  # noqa: E402

COL = {'landmark': (200, 40, 40), 'docking bay': (60, 60, 200), 'slave quarters row': (150, 90, 40), 'vaporator': (40, 140, 40)}


def main(tid, ppm=0.5):
    folder = f'{towns.MASTER}/town/{tid}'
    v = towns.current(folder)
    L = json.load(open(f'{folder}/{v}/layout.json'))
    x0, z0, x1, z1 = L['extent']
    W, H = int((x1 - x0) * ppm), int((z1 - z0) * ppm)
    im = Image.new('RGB', (W, H), (226, 206, 170))
    d = ImageDraw.Draw(im)
    P = lambda x, z: ((x - x0) * ppm, (z1 - z) * ppm)
    for s in L['streets']:
        d.line([P(*p) for p in s['pts']], fill=(196, 172, 134), width=max(1, int(s['w'] * ppm)))
    for t in L['things']:
        lo, hi = towns.bounds(f'{towns.MASTER}/{L["files"][t["asset"]]}')
        c, s = math.cos(math.radians(t['yaw'])), math.sin(math.radians(t['yaw']))
        pts = [P(t['x'] + a * c + b * s, t['z'] - a * s + b * c) for a, b in ((lo[0], lo[2]), (hi[0], lo[2]), (hi[0], hi[2]), (lo[0], hi[2]))]
        role = t['role']
        col = COL.get(role, (110, 70, 160) if role.startswith('arena') else (90, 90, 90) if role.startswith('street') else (245, 236, 220))
        d.polygon(pts, fill=col, outline=(70, 55, 40))
        f = P(t['x'] + hi[2] * s, t['z'] + hi[2] * c)
        d.line([P(t['x'], t['z']), f], fill=(200, 0, 0), width=1)
    out = f'{folder}/{v}/plan.png'
    im.save(out)
    print(out, W, H)


if __name__ == '__main__':
    main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 0.5)
