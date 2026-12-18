"""Every shot from the whole stage (stage/full, full.py), one command.

    hython render_full.py --shots all --size 960x540 [--spp 64] [--version current] [--off town,...] [--gate]

Each frame goes to renders/<date>-full-<shot>/ (frame.exr raw, frame.png and frame.jpg developed through
tat-weather's camera and air of the sky's own version, stage.usda, render.usda, looks.json, settings.json,
husk.log); the run's summary, seconds and memory a shot, and a contact sheet go to
renders/<date>-full-<version>/. Run it inside one place of the queue (take_place.py ... -- hython
render_full.py ...): it calls husk directly, one shot after another, with the queue's thread limit.
"""
import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json')
sys.path.insert(0, HERE)
import render  # noqa: E402

CANYON = ['walk', 'ground', 'wall', 'over', 'far', 'people', 'ship', 'horizon', 'mouth_east', 'wash_up', 'fan_back',
          'aerial_heartland', 'figure_front', 'figure_close', 'lineup', 'lineup_front', 'pit', 'mos_espa', 'palace', 'palace_inside', 'homestead']
EXTRA = {'walk_noon': ('walk', 'noon'), 'walk_sunset': ('walk', 'sunset'),
         'town_street': ('/World/MosEisley/Cameras/street', 'morning'), 'town_40m': ('/World/MosEisley/Cameras/town_40m', 'morning'),
         'world_high': ('world_high', 'morning'), 'world_town': ('world_town', 'morning'),
         'world_street': ('/World/MosEisley/Cameras/world_street', 'morning'), 'world_dusk': ('world_high', 'sunset'),
         'imperial_street': ('/World/MosEisley/Cameras/imperial_street', 'morning'),
         'imperial_air': ('imperial_air', 'morning'), 'imperial_tie_pass': ('imperial_tie_pass', 'morning')}
# the world set (owner, 18 Dec: 'full world pictures of everything working together'): every part live in one frame
WORLD = ['world_high', 'world_town', 'world_street', 'world_dusk']
# the Empire over Tatooine (planet/imperial.json): models not yet published by film-models, cameras and light ready
IMPERIAL = ['imperial_street', 'imperial_air', 'imperial_tie_pass']
WIDE = {'far', 'horizon', 'aerial_heartland', 'orbit', *WORLD}
WIDE_OFF = {'stones', 'placement-region', 'lineup', 'context', 'weathering', 'cuts', 'ground-patches'}
AIR_HEIGHT = {'town_street': 2.0, 'town_40m': 40.0, 'world_street': 2.0, 'world_town': 300.0}


def town_away(eye):
    """Metres from a shot's eye (east, north, up) to Mos Eisley's region origin, across the ground."""
    o = json.load(open(RECIPE))['town']['origin']
    return float(np.hypot(eye[0] - o[0], eye[1] - o[1]))


def camera_eyes(vdir):
    """{camera name: (east, north)} for the cameras a version writes itself (cameras, lineup and context
    layers), each layer opened on its own: the town's are left out, they look at the town."""
    from pxr import Usd, UsdGeom
    eyes = {}
    for layer in ('cameras.usda', 'lineup.usda', 'context.usda'):
        p = os.path.join(vdir, layer)
        if not os.path.exists(p):
            continue
        st = Usd.Stage.Open(p, Usd.Stage.LoadNone)
        for prim in st.TraverseAll():
            if prim.IsA(UsdGeom.Camera):
                t = UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(0).ExtractTranslation()
                eyes[prim.GetName()] = (t[0], -t[2])
    return eyes


def shot_list(names):
    if names == 'world':
        names = ','.join(WORLD)
    if names == 'imperial':
        names = ','.join(IMPERIAL)
    if names == 'all':
        names = ','.join(CANYON + list(EXTRA))
    out = []
    for s in names.split(','):
        if s in EXTRA:
            cam, light = EXTRA[s]
            out.append((s, cam if cam.startswith('/') else f'/World/Cameras/{cam}', light))
        else:
            out.append((s, f'/World/Cameras/{s}', 'morning'))
    return out


def view_from_camera(stage_path, cam_path, width, height, air_height):
    """Each pixel's ray, from the composed camera itself (any camera, the town's too)."""
    from pxr import Sdf, Usd, UsdGeom
    st = Usd.Stage.OpenMasked(stage_path, Usd.StagePopulationMask([Sdf.Path(cam_path)]))
    cam = UsdGeom.Camera(st.GetPrimAtPath(cam_path))
    m = cam.ComputeLocalToWorldTransform(0)
    r = np.array(m.GetRow3(0), float)
    u = np.array(m.GetRow3(1), float)
    f = -np.array(m.GetRow3(2), float)
    eye = np.array(m.ExtractTranslation(), float)
    r, u, f = r / np.linalg.norm(r), u / np.linalg.norm(u), f / np.linalg.norm(f)
    focal = cam.GetFocalLengthAttr().Get()
    tx = cam.GetHorizontalApertureAttr().Get() / 2 / focal
    ty = tx * height / width
    xs = ((np.arange(width) + 0.5) / width) * 2 - 1
    ys = 1 - ((np.arange(height) + 0.5) / height) * 2
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    return dict(dirs=d, cos=d @ f, height=air_height, eye=eye, r=r, u=u, f=f, tx=tx, ty=ty)


FIGURE_OF = {'walk_noon': 'walk', 'walk_sunset': 'walk', 'figure_front': 'walk', 'figure_close': 'walk',
             'world_dusk': 'world_high'}


def person_path(name):
    if name in ('world_street', 'imperial_street'):
        return '/World/MosEisley/prop_00_person_farmer'
    return '/World/Lineup/person' if name.startswith('lineup') else '/World/Scale/' + FIGURE_OF.get(name, name)


def renderer(name, engine):
    # The full town exceeds the card even at 480x270. Keep the geometry and use host RAM.
    if engine == 'auto':
        engine = 'cpu' if name in WORLD + IMPERIAL or name.startswith('town_') else 'xpu'
    return 'BRAY_HdKarma' if engine == 'cpu' else 'BRAY_HdKarmaXPU'


def husk_error(code, saved, log):
    for line in log.splitlines():
        if 'registered a critical error' in line:
            return line.strip()
    if code or not saved:
        return f'exit {code}' if code else 'missing EXR'


def person_fault(stage_path, name, cam):
    """The 1.8 m person for this shot (scale_check.person), from a stage opened on it alone."""
    from pxr import Sdf, Usd
    import scale_check
    key = FIGURE_OF.get(name, name)
    path = person_path(name)
    st = Usd.Stage.OpenMasked(stage_path, Usd.StagePopulationMask([Sdf.Path(path)]))
    return scale_check.person(st, key, path)


FLAT_STD = 0.02       # a developed frame whose luminance spread is under this is a plain picture, not a frame
ONE_COLOUR = 0.80     # nor one whose single colour (quantised to 1/8 a channel) covers this share
FLAT_DETAIL = 0.005   # nor one with no detail between neighbouring pixels (the 17 Dec aerial gate: 0.001; real frames 0.03)


def flat_frame(png):
    """None for a real frame, else why it is refused (a flat plane, a sky with one band: 17 Dec aerial gate)."""
    from PIL import Image
    a = np.asarray(Image.open(png).convert('RGB'), np.float64) / 255.0
    lum = a @ np.array([0.2126, 0.7152, 0.0722])
    if lum.std() < FLAT_STD:
        return f'flat frame: luminance std {lum.std():.4f} < {FLAT_STD}'
    # a band of sky over a plain plane has spread across the frame but none between neighbours
    detail = np.abs(np.diff(lum, axis=1)).mean() + np.abs(np.diff(lum, axis=0)).mean()
    if detail < FLAT_DETAIL:
        return f'flat frame: neighbour detail {detail:.4f} < {FLAT_DETAIL} (real frames 0.03 to 0.04)'
    q = (a * 7.999).astype(np.int32)                 # one colour: 1/8 a channel
    keys = q[..., 0] * 64 + q[..., 1] * 8 + q[..., 2]
    share = np.bincount(keys.ravel()).max() / keys.size
    if share > ONE_COLOUR:
        return f'flat frame: one colour covers {share:.0%} of it'
    return None


def husk_memory(log_path):
    text = open(log_path, errors='replace').read()
    hits = re.findall(r'(?i)peak[^\n]*?([\d.]+)\s*([GM])i?B', text) or re.findall(r'(?i)memory[^\n]*?([\d.]+)\s*([GM])i?B', text)
    if not hits:
        return None
    v, unit = hits[-1]
    return round(float(v) / (1024 if unit.upper() == 'M' else 1), 2)


def draw_labels(png_paths, labels, view, W, H):
    """Each model's name and height written over it in the frame (lineup shots)."""
    from PIL import Image, ImageDraw
    for p in png_paths:
        im = Image.open(p).convert('RGB')
        d = ImageDraw.Draw(im)
        for lb in labels:
            v = np.array(lb['anchor'], float) - view['eye']
            z = v @ view['f']
            if z <= 0:
                continue
            x = (v @ view['r']) / z / view['tx']
            y = (v @ view['u']) / z / view['ty']
            if abs(x) > 1 or abs(y) > 1:
                continue
            px, py = (x + 1) / 2 * W, (1 - y) / 2 * H
            tw = 6 * len(lb['text'])
            d.rectangle([px - tw / 2 - 2, py - 12, px + tw / 2 + 2, py], fill=(0, 0, 0))
            d.text((px - tw / 2, py - 11), lb['text'], fill=(255, 230, 120))
            d.line([px, py, px, py + 6], fill=(255, 230, 120))
        im.save(p, quality=92) if p.endswith('.jpg') else im.save(p)


def sheet(frames, out, cols=4, w=480):
    from PIL import Image, ImageDraw
    ims = [(n, Image.open(p).convert('RGB')) for n, p in frames if os.path.exists(p)]
    if not ims:
        return
    h = round(w * ims[0][1].height / ims[0][1].width)
    rows = (len(ims) + cols - 1) // cols
    S = Image.new('RGB', (cols * w, rows * (h + 18)), (12, 12, 12))
    d = ImageDraw.Draw(S)
    for k, (n, im) in enumerate(ims):
        x, y = (k % cols) * w, (k // cols) * (h + 18)
        S.paste(im.resize((w, h)), (x, y + 18))
        d.text((x + 4, y + 3), n, fill=(255, 220, 90))
    S.save(out, quality=92)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--shots', default='all')
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--version', default='current')
    ap.add_argument('--off', default='')
    ap.add_argument('--label', default='')
    ap.add_argument('--engine', choices=['auto', 'cpu', 'xpu'], default='auto')
    ap.add_argument('--timeout', type=float, default=14)
    ap.add_argument('--clay-warn', action='store_true', help='let plain grey looks through, listed as warnings (a run posted as it is)')
    a = ap.parse_args(argv)
    m = a.master
    W, H = [int(v) for v in a.size.lower().split('x')]
    full = os.path.join(m, 'stage', 'full')
    version = json.load(open(os.path.join(full, 'current.json')))['version'] if a.version == 'current' else a.version
    vdir = os.path.join(full, version)
    man = json.load(open(os.path.join(vdir, 'manifest.json')))
    off = {p for p in a.off.split(',') if p}
    sky = os.path.join(m, man['skyDir'])
    day = datetime.date.today().isoformat()
    run_dir = os.path.join(m, 'renders', f'{day}-full-{version}')
    os.makedirs(run_dir, exist_ok=True)
    summary_path = os.path.join(run_dir, 'summary.json')
    summary = json.load(open(summary_path)) if os.path.exists(summary_path) else {}
    shots_json = json.load(open(os.path.join(vdir, 'shots.json')))
    env = dict(os.environ, KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    env.setdefault('HOUDINI_MAXTHREADS', '4')
    checked = None
    eyes = camera_eyes(vdir)
    for name, cam, light in shot_list(a.shots):
        out = os.path.join(m, 'renders', f'{day}-full-{name}' + (f'-{a.label}' if a.label else ''))
        os.makedirs(out, exist_ok=True)
        spec = shots_json.get(cam.rsplit('/', 1)[-1])
        wide = name in WIDE or bool(spec and spec['eye'][2] >= 2000)
        # wider than 2 km: the land bent onto the planet (FINISH.md, 'The sphere'), the sphere layer strongest
        # a wide shot leaves out what it cannot show (stones of 8 cm to 8 m and plants, the lineup, the places'
        # models, wear): with them husk sat 15 minutes loading the 'far' gate and never rendered (18 Dec)
        skip = off | (WIDE_OFF if wide and name not in WORLD else set())
        # Mos Eisley is 944k prims (2,500 houses of 370 each) and husk takes ~12 min to load it: a ground shot
        # more than 4 km from it cannot see it past the canyon, so it is left out there (18 Dec)
        # the models' lineup stands 50 m from the canyon cameras (the ship eye was inside its sandcrawler, 18 Dec):
        # only its own shots see it
        if not name.startswith('lineup'):
            skip = skip | {'lineup'}
        eye = eyes.get(cam.rsplit('/', 1)[-1]) if cam.startswith('/World/Cameras/') else None
        if eye and not wide and name not in WORLD and town_away(eye) > 4000:
            skip = skip | {'town'}
        used = [p for p in man['parts'] if p.get('path') and p['part'] not in skip and (p.get('on') or (wide and p['part'] == 'sphere'))]
        paths = [os.path.join(m, p['path']) for p in used]
        # a version's own fixes (fixes.usda, overs written by hand and listed in its report) sit strongest
        if os.path.exists(os.path.join(vdir, 'fixes.usda')):
            paths.insert(0, os.path.join(vdir, 'fixes.usda'))
        subs = ',\n        '.join('@' + os.path.relpath(p, out).replace('\\', '/') + '@' for p in paths)
        with open(os.path.join(out, 'stage.usda'), 'w', newline='\n') as f:
            f.write(f'#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n        {subs}\n    ]\n)\n')
        top = render.top_layer('stage.usda', 'X', light, W, H).replace('</World/Cameras/X>', f'<{cam}>')
        with open(os.path.join(out, 'render.usda'), 'w', newline='\n') as f:
            f.write(top)
        import looks
        if checked is None:        # the same stage for every shot: checked once a run
            checked = looks.check(os.path.join(out, 'render.usda'), log=render.LOG, master=m, clay_warn=a.clay_warn)
            warnings = list(getattr(looks.check, 'warnings', []))
        faults, removed = checked
        faults = list(faults)
        pf = person_fault(os.path.join(out, 'render.usda'), name, cam)
        cf = None if cam.startswith('/World/MosEisley') else looks.camera_fault(os.path.join(out, 'render.usda'), cam, m, man['land'], flat=not wide)
        if cf:
            faults.append(cf)
        if pf:
            faults.append(pf)
        json.dump(dict(faults=faults, warnings=warnings, staleRatRemoved=removed), open(os.path.join(out, 'looks.json'), 'w'), indent=1)
        row = dict(camera=cam, light=light, lookFaults=faults[:20], lookWarnings=warnings[:30])
        if faults:
            render.LOG(f'{name}: not rendered, {len(faults)} look faults: {faults[:5]}')
            summary[name] = dict(row, rendered=False)
            json.dump(summary, open(summary_path, 'w'), indent=1)
            continue
        log_path = os.path.join(out, 'husk.log')
        cmd = [os.path.join(render.HOUDINI_BIN, 'husk.exe'), '--renderer', renderer(name, a.engine), '--settings', '/Render/frame',
               '--pixel-samples', str(a.spp), '--frame', '1', '--frame-count', '1', '--output', os.path.join(out, 'frame.exr'),
               '--verbose', '2', '--make-output-path', 'render.usda']
        t0 = time.time()
        with open(log_path, 'w') as lg:
            p = subprocess.Popen(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=0x00004000 if os.name == 'nt' else 0)
            try:
                code = p.wait(timeout=max(a.timeout, 45 if name in WORLD else 30 if 'town' not in skip else 0) * 60)
            except subprocess.TimeoutExpired:
                subprocess.call(['taskkill', '/T', '/F', '/PID', str(p.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                code = 124
        secs = time.time() - t0
        text = open(log_path, errors='replace').read()
        error = husk_error(code, os.path.exists(os.path.join(out, 'frame.exr')), text)
        if error:
            render.LOG(f'{name}: husk failed after {secs:.0f}s: {error}')
            summary[name] = dict(row, rendered=False, seconds=round(secs), husk=code, error=error, tail=text[-600:])
            json.dump(summary, open(summary_path, 'w'), indent=1)
            continue
        air_h = AIR_HEIGHT.get(name, float(spec['eye'][2]) if spec else 2.0)
        view = view_from_camera(os.path.join(out, 'render.usda'), cam, W, H, air_h)
        dev = render.develop(os.path.join(out, 'frame.exr'), os.path.join(out, 'frame.png'), m, light,
                             depth_npy=os.path.join(out, 'depth.npy'), view=view, sky=sky)
        mem = husk_memory(log_path)
        flat = flat_frame(os.path.join(out, 'frame.png'))
        if flat:
            render.LOG(f'{name}: REFUSED, {flat}')
            for ext in ('png', 'jpg'):
                p = os.path.join(out, f'frame.{ext}')
                if os.path.exists(p):
                    os.replace(p, os.path.join(out, f'frame-refused.{ext}'))
            summary[name] = dict(row, rendered=False, refused=flat, seconds=round(secs))
            json.dump(summary, open(summary_path, 'w'), indent=1)
            continue
        if name.startswith('lineup') and os.path.exists(os.path.join(vdir, 'lineup_labels.json')):
            draw_labels([os.path.join(out, 'frame.png'), os.path.join(out, 'frame.jpg')], json.load(open(os.path.join(vdir, 'lineup_labels.json'))), view, W, H)
        horizon = None
        if wide and spec:
            import sphere
            eye_h = float(np.linalg.norm(view['eye'] - np.array([0.0, -sphere.R, 0.0]))) - sphere.R    # the bent eye over the datum
            dep = np.load(os.path.join(out, 'depth.npy')) if os.path.exists(os.path.join(out, 'depth.npy')) else None
            far = float(np.nanmax(np.where(np.isfinite(dep) & (dep < 1e9), dep / np.maximum(view['cos'], 1e-6), np.nan))) if dep is not None else None
            want, arc = sphere.horizon_m(eye_h)
            horizon = dict(eyeHeightM=round(eye_h, 1), expectedSqrt2RhM=round(want), exactArcM=round(arc), farthestLandM=round(far) if far else None,
                           note='the farthest land is the edge of the land when that is nearer than the horizon')
        settings = dict(shot=name, camera=cam, light=light, bentOntoSphere=wide, horizon=horizon, width=W, height=H, spp=a.spp, seconds=round(secs, 1), peakMemoryGB=mem,
                        stageVersion=version, land=man['land'], parts=used, off=sorted(off), develop=dev, commit=render.git_commit(),
                        husk=cmd, env={k: env[k] for k in ('KARMA_XPU_DISABLE_EMBREE_DEVICE', 'HOUDINI_MAXTHREADS')},
                        made=datetime.datetime.now().isoformat(timespec='seconds'))
        json.dump(settings, open(os.path.join(out, 'settings.json'), 'w'), indent=1)
        summary[name] = dict(row, rendered=True, seconds=round(secs), peakMemoryGB=mem, frame=os.path.join(out, 'frame.jpg'))
        json.dump(summary, open(summary_path, 'w'), indent=1)
        render.LOG(f'{name}: {secs:.0f}s, peak {mem} GB -> {out}\\frame.jpg')
    frames = [(n, s['frame']) for n, s in summary.items() if s.get('rendered')]
    sheet(frames, os.path.join(run_dir, 'sheet.jpg'))
    print('summary', summary_path)
    if any(not summary[name]['rendered'] for name, _, _ in shot_list(a.shots)):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
