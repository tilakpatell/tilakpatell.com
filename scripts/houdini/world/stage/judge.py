"""One sheet a shot: our frame beside photographs of a real place of that
kind, four crops of the frame at 100%, and the numbers that help the eye.

    python judge.py RENDER_DIR [--refs C:/Users/tilak/tatooine-master/refs] [--out SHEET.png]

RENDER_DIR is a folder `render.py` wrote (frame.png, settings.json); the
photographs are `refs/<shot>/`, credited in `refs/credits.json`. A
photograph wider than the frame is brought down to the frame's width; a
narrower one is never enlarged (that would soften it and let a soft frame
pass): it is measured at its own pixels, against our frame brought down to
the same width. The sheet goes beside the frame as `judge.png`, the numbers
as `judge.json`. The numbers help; the eye decides.
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import metrics  # noqa: E402

COLOURS = [(255, 210, 60), (90, 200, 255), (140, 255, 140), (255, 120, 200), (200, 160, 255), (255, 150, 90)]
CROPS = [(0.5, 0.82), (0.2, 0.6), (0.8, 0.6), (0.5, 0.45)]   # centres, as fractions: near ground, sides, middle distance


def load(path, width=None):
    """The picture, brought down to `width` when it is wider; never enlarged,
    since an enlarged photograph is soft and would let a soft frame pass."""
    im = Image.open(path).convert('RGB')
    if width and im.width > width:
        im = down(im, width)
    return im


def down(im, width):
    return im if im.width <= width else im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def arr(im):
    return np.asarray(im, np.float64) / 255.0


def crops(im):
    """Four windows a quarter of the frame each way: 960 x 540 at 100% from a 3840 frame."""
    cw, ch = im.width // 4, im.height // 4
    out = []
    for fx, fy in CROPS:
        x = int(np.clip(fx * im.width - cw / 2, 0, im.width - cw))
        y = int(np.clip(fy * im.height - ch / 2, 0, im.height - ch))
        out.append((im.crop((x, y, x + cw, y + ch)), (x, y)))
    return out


def chart(w, h, series, title, logx=False, logy=False):
    img = Image.new('RGB', (w, h), (18, 18, 18))
    d = ImageDraw.Draw(img)
    d.text((8, 4), title, fill=(220, 220, 220))
    pad = 24
    for (name, ys), col in zip(series, COLOURS):
        ys = np.asarray(ys, np.float64)
        xs = np.arange(1, len(ys) + 1, dtype=np.float64)
        if logy:
            ys = np.log10(np.maximum(ys, 1e-12))
        if logx:
            xs = np.log10(xs)
        series_pts = list(zip(xs, ys))
        if not series_pts:
            continue
        x0, x1 = xs.min(), xs.max()
        lo = min(np.min(np.asarray(s, np.float64) if not logy else np.log10(np.maximum(np.asarray(s, np.float64), 1e-12))) for _, s in series)
        hi = max(np.max(np.asarray(s, np.float64) if not logy else np.log10(np.maximum(np.asarray(s, np.float64), 1e-12))) for _, s in series)
        pts = [(pad + (x - x0) / max(x1 - x0, 1e-9) * (w - 2 * pad), h - pad - (y - lo) / max(hi - lo, 1e-9) * (h - 2 * pad)) for x, y in series_pts]
        d.line(pts, fill=col, width=2)
    for i, ((name, _), col) in enumerate(zip(series, COLOURS)):
        d.text((w - 260, 6 + 14 * i), name[:40], fill=col)
    return img


def summary(n):
    return (f"luma p1/p50/p99 {n['luma']['p1']:.2f}/{n['luma']['p50']:.2f}/{n['luma']['p99']:.2f}   "
            f"sat med/p95 {n['saturation']['median']:.2f}/{n['saturation']['p95']:.2f}   "
            f"spectrum slope {n['spectrum']['slope']:.2f}   repeat peak {n['repeats']['peak']:.2f}   "
            f"spacing (Clark-Evans) {n['spacing']['clarkEvans']:.2f} of {n['spacing']['count']}")


CLAY_SHARE = 0.6     # ground and rock less saturated than this share of the photographs' reads as clay
CLAY_FLOOR = 0.10    # and never under this median saturation, whatever the photographs


def colour_gate(frame, photos, looks_json=None, depth=None):
    """FAIL: CLAY when the land in the frame is grey beside the photographs (median HSV
    saturation), or when render.py's look check found a thing with no real look."""
    def sat(a):
        hi, lo = a.max(-1), a.min(-1)
        return (hi - lo) / np.maximum(hi, 1e-6)
    s = sat(frame)
    land = np.isfinite(depth) & (depth < 1e9) if depth is not None and depth.shape == s.shape else np.ones(s.shape, bool)
    ours = float(np.median(s[land])) if land.any() else float(np.median(s))
    theirs = [float(np.median(sat(p))) for p in photos]
    need = max(CLAY_FLOOR, CLAY_SHARE * float(np.median(theirs))) if theirs else CLAY_FLOOR
    faults = []
    if looks_json and os.path.exists(looks_json):
        faults = json.load(open(looks_json)).get('faults', [])
    ok = ours >= need and not faults
    return dict(verdict='pass' if ok else 'FAIL: CLAY', saturation=ours, needed=need, photographs=theirs, lookFaults=faults[:20])


def judge(render_dir, refs_root, out=None, site=None):
    """site: the running site's frame from the same camera, shown beside ours."""
    st = json.load(open(os.path.join(render_dir, 'settings.json')))
    shot = st['shot']
    frame = load(os.path.join(render_dir, 'frame.png'))
    W = frame.width
    ref_dir = os.path.join(refs_root, shot)
    ref_files = sorted(f for f in os.listdir(ref_dir) if f.lower().endswith(('.jpg', '.jpeg', '.png'))) if os.path.isdir(ref_dir) else []
    credits = json.load(open(os.path.join(refs_root, 'credits.json'), encoding='utf-8')) if os.path.exists(os.path.join(refs_root, 'credits.json')) else {}
    refs = [(f, load(os.path.join(ref_dir, f), W)) for f in ref_files]

    numbers = {'frame': metrics.all_numbers(arr(frame))}
    for f, im in refs:
        numbers[f] = metrics.all_numbers(arr(im))
    pair = os.path.join(render_dir, 'frame-b.png')
    if os.path.exists(pair):
        fb_im = load(pair)
        fb = arr(fb_im)
        # each photograph at its own pixels (or ours, if it is wider), against our
        # frame brought down to the same width: like with like, nothing enlarged
        ratios, per = [], {}
        for f, im in refs:
            ours = metrics.cross_fine_share(arr(down(frame, im.width)), arr(down(fb_im, im.width)))
            theirs = numbers[f]['spectrum']['fineShare']
            per[f] = dict(width=im.width, ours=ours, photograph=theirs)
            if theirs == theirs and theirs > 0:
                ratios.append(ours / theirs)
        if ratios:
            ratio = float(np.median(ratios))
            gate = dict(verdict='pass' if ratio >= metrics.SMOOTH_FLOOR else 'FAIL: SMOOTH', ratio=ratio,
                        floor=metrics.SMOOTH_FLOOR, byPhotograph=per)
        else:
            gate = dict(verdict='no photographs', ratio=float('nan'))
        dp = os.path.join(render_dir, 'depth.npy')
        depth = np.load(dp) if os.path.exists(dp) else None
        if depth is not None and depth.shape != (frame.height, frame.width):
            depth = None
        outside = None
        if depth is not None and not st.get('crop'):
            # PLAN.md: step 1 is judged inside the place's square only (far sees beyond it)
            try:
                import render
                master = os.path.dirname(os.path.dirname(os.path.abspath(render_dir)))   # <master>/renders/<frame>
                recipe = json.load(open(render.RECIPE))
                pl = recipe['place']
                view = render.camera_view(master, pl['name'], st['shotSpec'], frame.width, frame.height)
                inside = render.inside_place(view, depth, pl['centre'], pl['size'])
                outside = float(1 - inside[np.isfinite(depth)].mean())
                depth = np.where(inside, depth, np.inf)       # counted as not land
            except Exception as e:  # noqa: BLE001
                outside = f'not measured: {e}'
        flat = metrics.flat_share(arr(frame), fb, depth=depth)
        flat['landOutsideSquare'] = outside
    else:
        gate = dict(verdict='no pair: render with --pair', ratio=float('nan'))
        flat = dict(verdict='no pair: render with --pair', share=float('nan'))
    flat['photographs'] = [metrics.flat_share(arr(im))['share'] for _, im in refs]
    pushed_refs = {f for f, _ in refs if credits.get(f'{shot}/{f}', {}).get('pushedColour')}
    colour = colour_gate(arr(frame), [arr(im) for f, im in refs if f not in pushed_refs],
                         os.path.join(render_dir, 'looks.json'), np.load(os.path.join(render_dir, 'depth.npy'))
                         if os.path.exists(os.path.join(render_dir, 'depth.npy')) else None)
    site_im = load(site, W) if site else None
    if site_im is not None:
        numbers['site'] = metrics.all_numbers(arr(site_im))

    # layout: the frame and the photographs on top, crops, charts, the numbers
    top_h = 540
    fr = frame.resize((round(frame.width * top_h / frame.height), top_h), Image.LANCZOS)
    thumbs = [(f, im.resize((round(im.width * top_h / im.height), top_h), Image.LANCZOS)) for f, im in refs]
    cs = crops(frame)
    crop_w, crop_size = cs[0][0].size
    thumbs = thumbs[:2] if site else thumbs[:3]
    sheet_w = max(fr.width * (2 if site else 1) + sum(t.width for _, t in thumbs) + 10 * (len(thumbs) + 1), 4 * (crop_w + 10), 1920)
    rows_h = top_h + 30 + crop_size + 30 + 300 + 30 + 18 * (len(numbers) + 2) + 20 + 14 * (len(refs) + 1)
    sheet = Image.new('RGB', (sheet_w, rows_h), (10, 10, 10))
    d = ImageDraw.Draw(sheet)
    x = 0
    sheet.paste(fr, (0, 0))
    d.text((6, 4), f"ours: {shot} / {st['light']}  {st['width']}x{st['height']} {st['spp']}spp  commit {str(st.get('commit'))[:10]}", fill=COLOURS[0])
    bad = gate['verdict'] != 'pass'
    d.rectangle([0, top_h - 34, fr.width, top_h], fill=(170, 20, 20) if bad else (20, 110, 40))
    d.text((8, top_h - 26), f"{gate['verdict']}: fine detail {gate['ratio']:.2f} of the photographs' (floor {metrics.SMOOTH_FLOOR})", fill=(255, 255, 255))
    flat_bad = flat['verdict'] != 'pass'
    d.rectangle([0, top_h - 68, fr.width, top_h - 34], fill=(170, 20, 20) if flat_bad else (20, 110, 40))
    d.text((8, top_h - 60), f"{flat['verdict']}: {flat['share']:.0%} of the ground and rock flat (limit {metrics.FLAT_LIMIT:.0%}; photographs "
           + ', '.join(f'{v:.0%}' for v in flat['photographs']) + ')', fill=(255, 255, 255))
    clay_bad = colour['verdict'] != 'pass'
    d.rectangle([0, top_h - 102, fr.width, top_h - 68], fill=(170, 20, 20) if clay_bad else (20, 110, 40))
    d.text((8, top_h - 94), f"{colour['verdict']}: land saturation {colour['saturation']:.2f} (needs {colour['needed']:.2f})" + (f"; {len(colour['lookFaults'])} look faults" if colour['lookFaults'] else ''), fill=(255, 255, 255))
    x = fr.width + 10
    if site_im is not None:
        sv = site_im.resize((round(site_im.width * top_h / site_im.height), top_h), Image.LANCZOS)
        sheet.paste(sv, (x, 0))
        d.text((x + 6, 4), 'the site, same camera', fill=COLOURS[5])
        x += sv.width + 10
    for i, (f, t) in enumerate(thumbs[:3]):
        sheet.paste(t, (x, 0))
        d.text((x + 6, 4), f, fill=COLOURS[(i + 1) % len(COLOURS)])
        x += t.width + 10
    y = top_h + 30
    d.text((6, y - 20), f'four crops of our frame at 100% ({crop_w} x {crop_size} px)', fill=(220, 220, 220))
    for i, (c, (cx, cy)) in enumerate(cs):
        sheet.paste(c, (i * (crop_w + 10), y))
        d.text((i * (crop_w + 10) + 6, y + 4), f'({cx}, {cy})', fill=(255, 255, 0))
    y += crop_size + 30
    names = list(numbers)
    cw = sheet_w // 2 - 10
    pushed = {f for f, _ in refs if credits.get(f'{shot}/{f}', {}).get('pushedColour')}
    sheet.paste(chart(cw, 300, [(n, numbers[n]['luma']['hist']) for n in names if n not in pushed], 'brightness histogram (photographs with pushed colour left out)'), (0, y))
    sheet.paste(chart(cw, 300, [(n, numbers[n]['spectrum']['radial'][1:]) for n in names], 'detail by size: power against frequency (log-log)', logx=True, logy=True), (cw + 20, y))
    y += 330
    for i, n in enumerate(names):
        line = f'{n[:44]:44s} ' + ('colour pushed: left out of the colour numbers' if n in pushed else summary(numbers[n]))
        d.text((6, y + 18 * i), line, fill=COLOURS[i % len(COLOURS)])
    y += 18 * len(names) + 10
    d.text((6, y), 'photographs: ' + '; '.join(f"{f}: {credits.get(f'{shot}/{f}', {}).get('author', '?')}, {credits.get(f'{shot}/{f}', {}).get('licence', '?')}, Wikimedia Commons" for f, _ in refs), fill=(160, 160, 160))
    out = out or os.path.join(render_dir, 'judge.png')
    sheet.save(out)
    with open(os.path.join(render_dir, 'judge.json'), 'w') as f:
        json.dump(dict(gate=gate, flat=flat, colour=colour, images={k: {kk: vv for kk, vv in v.items() if kk != 'spectrum'} | {'spectrumSlope': v['spectrum']['slope'], 'fineShare': v['spectrum']['fineShare']} for k, v in numbers.items()}), f, indent=1)
    numbers['_gate'] = gate
    numbers['_flat'] = flat
    numbers['_colour'] = colour
    return out, numbers


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('render_dir')
    ap.add_argument('--refs', default=r'C:\Users\tilak\tatooine-master\refs')
    ap.add_argument('--out', default=None)
    ap.add_argument('--site', default=None, help="the running site's frame from the same camera, a third column")
    a = ap.parse_args()
    out, numbers = judge(a.render_dir, a.refs, a.out, a.site)
    gate = numbers.pop('_gate')
    flat = numbers.pop('_flat')
    colour = numbers.pop('_colour')
    for k, v in numbers.items():
        print(f'{k[:44]:44s} {summary(v)}  fine share {v["spectrum"]["fineShare"]:.2e}')
    print(f"gate: {gate['verdict']} ({gate['ratio']:.2f} of the photographs' fine detail)")
    print(f"flat: {flat['verdict']} ({flat['share']:.0%} of the ground and rock; photographs {[round(v, 2) for v in flat['photographs']]})")
    print(f"colour: {colour['verdict']} (land saturation {colour['saturation']:.2f}, needs {colour['needed']:.2f}; look faults {len(colour['lookFaults'])})")
    print(out)


if __name__ == '__main__':
    main()
