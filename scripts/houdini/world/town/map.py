"""The map of Mos Eisley from above, with names: the whole town on the left,
the first district at four times the scale on the right.

    python map.py [--plan C:/Users/tilak/tatooine-master/town/plan.json] [--out .../town/map.png] [--first]
"""
import argparse
import json
import math
import os

from PIL import Image, ImageDraw, ImageFont

FILL = {'home': (196, 170, 132), 'shop': (214, 150, 96), 'store': (170, 150, 120), 'cantina': (200, 70, 50), 'wall': (120, 100, 80)}
SAND = (236, 222, 196)
STREET = (212, 196, 168)


def font(size):
    for f in ('arialbd.ttf', 'arial.ttf', 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def panel(plan, box, px_per_m, names=True, big=False):
    x0, z0, x1, z1 = box
    W, H = int((x1 - x0) * px_per_m), int((z1 - z0) * px_per_m)
    im = Image.new('RGB', (W, H), SAND)
    dr = ImageDraw.Draw(im)
    P = lambda p: ((p[0] - x0) * px_per_m, (z1 - p[1]) * px_per_m)
    for st in plan['streets']:
        pts = [P(p) for p in st['line']]
        wpx = max(1, int(st['width'] * px_per_m))
        dr.line(pts, fill=STREET, width=wpx, joint='curve')
        r = wpx / 2
        for q in pts:
            dr.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=STREET)
    for sq in plan.get('squares', []):
        dr.polygon([P(p) for p in sq['outline']], fill=(222, 206, 176))
    for b in plan['bays']:
        c = P(b['centre'])
        r = b['radius'] * px_per_m
        rw = (b['radius'] + b.get('wall', 1.5)) * px_per_m
        dr.ellipse([c[0] - rw, c[1] - rw, c[0] + rw, c[1] + rw], fill=(150, 130, 105))
        dr.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(120, 112, 100))
        g = math.radians(b['gate']['facing'])
        gw = b['gate']['width'] / 2 / (b['radius'] + 1)
        for s in (-1, 1):
            pass
        q = (b['centre'][0] + (b['radius'] + 0.8) * math.sin(g), b['centre'][1] + (b['radius'] + 0.8) * math.cos(g))
        q = P(q)
        gr = b['gate']['width'] / 2 * px_per_m
        dr.ellipse([q[0] - gr, q[1] - gr, q[0] + gr, q[1] + gr], fill=STREET)
    w = plan.get('wreck')
    if w:
        a = math.radians(w['facing'])
        L, D = w['size'][0], w['size'][1]
        pts = []
        for k in range(24):
            t = 2 * math.pi * k / 24
            u, v = L / 2 * math.cos(t), D / 2 * math.sin(t) * (1 if math.cos(t) > -0.3 else 0.7)
            pts.append(P((w['centre'][0] + u * math.cos(a) - v * math.sin(a), w['centre'][1] + u * math.sin(a) + v * math.cos(a))))
        dr.polygon(pts, fill=(95, 92, 90), outline=(40, 40, 40))
    for h in plan['houses']:
        pts = [P(p) for p in h['footprint']]
        col = FILL.get(h['use'], (180, 160, 130))
        shade = min(1.0, 0.75 + 0.05 * h['height'])
        col = tuple(int(c * (1.15 - 0.3 * (shade - 0.75) * 2)) for c in col)
        dr.polygon(pts, fill=col, outline=(70, 55, 40) if px_per_m >= 2 else None)
        if px_per_m >= 3:
            n = len(h['footprint'])
            for d in h['doors']:
                a, b = h['footprint'][d['edge']], h['footprint'][(d['edge'] + 1) % n]
                L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
                for s in (d['at'] - d['width'] / 2, d['at'] + d['width'] / 2):
                    pass
                pa = P((a[0] + (b[0] - a[0]) * (d['at'] - d['width'] / 2) / L, a[1] + (b[1] - a[1]) * (d['at'] - d['width'] / 2) / L))
                pb = P((a[0] + (b[0] - a[0]) * (d['at'] + d['width'] / 2) / L, a[1] + (b[1] - a[1]) * (d['at'] + d['width'] / 2) / L))
                dr.line([pa, pb], fill=(20, 60, 160), width=3)
            if h['roof'] == 'dome':
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
                r = 0.3 * min(max(xs) - min(xs), max(ys) - min(ys))
                dr.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(90, 70, 50))
    if names:
        f = font(16 if big else 13)
        for pl in plan['places']:
            if not (x0 <= pl['at'][0] <= x1 and z0 <= pl['at'][1] <= z1):
                continue
            q = P(pl['at'])
            dr.ellipse([q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4], fill=(200, 20, 20))
            dr.text((q[0] + 6, q[1] - 8), pl['name'], fill=(20, 20, 20), font=f, stroke_width=2, stroke_fill=(250, 245, 235))
        fs = font(12 if big else 10)
        if big:
            for st in plan['streets']:
                if st.get('district') != 'first':
                    continue
                pts = st['line']
                m = pts[len(pts) // 2] if len(pts) > 2 else [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2]
                if x0 <= m[0] <= x1 and z0 <= m[1] <= z1:
                    q = P(m)
                    dr.text((q[0], q[1]), st['id'], fill=(80, 60, 40), font=fs, stroke_width=2, stroke_fill=SAND)
            for b in plan['bays']:
                q = P(b['centre'])
                dr.text((q[0] - 20, q[1] - 6), b['id'], fill=(250, 250, 250), font=f)
        else:
            for b in plan['bays']:
                q = P(b['centre'])
                dr.text((q[0] - 12, q[1] - 5), b['id'][4:], fill=(250, 250, 250), font=fs)
    for c in plan.get('cameras', []):
        e, l = c['eye'], c['look']
        if x0 <= e[0] <= x1 and z0 <= e[2] <= z1:
            pe, pl_ = P((e[0], e[2])), P((l[0], l[2]))
            dr.line([pe, pl_], fill=(30, 90, 200), width=2)
            dr.text((pe[0] + 5, pe[1]), f"camera {c['name']}", fill=(30, 90, 200), font=font(13))
    return im


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', default=r'C:\Users\tilak\tatooine-master\town\plan.json')
    ap.add_argument('--out', default=None)
    ap.add_argument('--first', action='store_true', help='only the first district')
    a = ap.parse_args(argv)
    plan = json.load(open(a.plan))
    fx0, fz0, fx1, fz1 = plan['first_district']['box']
    first = panel(plan, (fx0 - 15, fz0 - 15, fx1 + 15, fz1 + 35), 4.0, big=True)
    out = a.out or os.path.join(os.path.dirname(a.plan), 'map-first.png' if a.first else 'map.png')
    if a.first:
        first.save(out)
        print(out, first.size)
        return
    wx, wz = plan['wreck']['centre']
    R = 660
    town = panel(plan, (wx - R, wz - R, wx + R, wz + R), first.size[1] / (2 * R), big=False)
    dr = ImageDraw.Draw(town)
    s = first.size[1] / (2 * R)
    dr.rectangle([(fx0 - (wx - R)) * s, (wz + R - fz1) * s, (fx1 - (wx - R)) * s, (wz + R - fz0) * s], outline=(200, 30, 30), width=2)
    # a 100 m bar
    dr.line([(20, town.size[1] - 30), (20 + 100 * s, town.size[1] - 30)], fill=(0, 0, 0), width=4)
    dr.text((20, town.size[1] - 55), '100 m', fill=(0, 0, 0), font=font(16))
    dr.text((20, 15), 'Mos Eisley: the town (north up)', fill=(0, 0, 0), font=font(22))
    im = Image.new('RGB', (town.size[0] + first.size[0] + 10, first.size[1]), (255, 255, 255))
    im.paste(town, (0, 0))
    im.paste(first, (town.size[0] + 10, 0))
    d2 = ImageDraw.Draw(im)
    d2.text((town.size[0] + 25, 15), 'The first district (x4)', fill=(0, 0, 0), font=font(22))
    d2.line([(town.size[0] + 30, first.size[1] - 30), (town.size[0] + 30 + 40, first.size[1] - 30)], fill=(0, 0, 0), width=4)
    d2.text((town.size[0] + 30, first.size[1] - 55), '10 m', fill=(0, 0, 0), font=font(16))
    im.save(out)
    print(out, im.size)


if __name__ == '__main__':
    main()
