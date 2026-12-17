"""Render a camera of the grey town (or any town USD) under tat-weather's sky,
through the stage tools' development (the air by depth, the lane's one camera
response), so every picture matches the lane's others.

    hython render_town.py street morning [--usd .../town/work/grey.usd] [--size 1600x900] [--spp 64]

Uses the stage tools copied into town/work/stage-tools (render.py, gpulock.py):
the queue's checks, a place on the card, lines in queue.log under tat-town.
Saves into town/work/renders/<date>-<camera>-<light>[-label]/: frame.exr,
frame.png, depth.npy, stage.usda, render.usda, settings.json.
"""
import argparse
import datetime
import importlib.util
import json
import os
import subprocess
import sys
import time

MASTER = r'C:\Users\tilak\tatooine-master'
TOOLS = os.path.join(MASTER, 'town', 'work', 'stage-tools')
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..'))
sys.path.insert(0, TOOLS)
import gpulock  # noqa: E402
import render  # noqa: E402

LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


def weather_module(master, name):
    """tat-weather's camera.py / apply_aerial.py from weather's branch, copied into town/work/.weather."""
    rel = f'scripts/houdini/world/sky/{name}.py'
    d = os.path.join(master, 'town', 'work', '.weather')
    os.makedirs(d, exist_ok=True)
    try:
        commit = subprocess.check_output(['git', '-C', REPO, 'rev-parse', render.WEATHER_BRANCH], text=True).strip()
        text = subprocess.check_output(['git', '-C', REPO, 'show', f'{render.WEATHER_BRANCH}:{rel}'], text=True, encoding='utf-8')
    except Exception:
        return None, None
    path = os.path.join(d, f'{name}.py')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    spec = importlib.util.spec_from_file_location(f'weather_{name}', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, f'{render.WEATHER_BRANCH} {commit[:10]}'


render.weather_module = weather_module


def one_render_prim(text):
    """The stage tools' top layer defines /Render and then has a second 'over' of it in the same
    layer, which USD 26.05 refuses (duplicate prim). Put the product and vars inside the settings."""
    i = text.find('over "Render"')
    if i < 0:
        return text
    head, tail = text[:i], text[i:]
    a = tail.index('over "frame"')
    a = tail.index('{', a) + 1
    b = tail.rindex('}', 0, tail.rindex('}'))
    inner = tail[a:b]
    key = 'rel products = </Render/frame/product>\n'
    return head.replace(key, key + inner, 1)


def view_for(eye, look, mm, width, height, above):
    import numpy as np
    eye, look = np.asarray(eye, float), np.asarray(look, float)
    f = look - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tx = 18.0 / mm
    ty = tx * height / width
    xs = ((np.arange(width) + 0.5) / width) * 2 - 1
    ys = 1 - ((np.arange(height) + 0.5) / height) * 2
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    return dict(dirs=d, cos=d @ f, height=float(above), eye=eye)


def main(argv=None):
    from pxr import Usd
    ap = argparse.ArgumentParser()
    ap.add_argument('camera')
    ap.add_argument('light')
    ap.add_argument('--usd', default=os.path.join(MASTER, 'town', 'work', 'grey.usd'))
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--label', default='')
    ap.add_argument('--renders', default=os.path.join(MASTER, 'town', 'work', 'renders'), help='where the frame folder goes')
    ap.add_argument('--no-lock', action='store_true', help='already inside take_place.py, which holds the place')
    a = ap.parse_args(argv)
    w, h = [int(v) for v in a.size.lower().split('x')]

    st = Usd.Stage.Open(a.usd)
    cam = st.GetPrimAtPath(f'/World/Cameras/{a.camera}')
    info = cam.GetCustomDataByKey('tat')
    plan = json.load(open(os.path.join(MASTER, 'town', 'plan.json')))
    rec = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8'))
    above = next(c['eye'][1] for c in plan['cameras'] + rec.get('cameras', []) if c['name'] == a.camera)
    del st

    name = f'{datetime.date.today().isoformat()}-{a.camera}-{a.light}' + (f'-{a.label}' if a.label else '')
    out = os.path.join(a.renders, name)
    os.makedirs(out, exist_ok=True)
    rel = lambda p: os.path.relpath(p, out).replace('\\', '/')
    with open(os.path.join(out, 'stage.usda'), 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n'
                f'        @{rel(a.usd)}@,\n        @{rel(os.path.join(MASTER, "sky", "sky.usd"))}@\n    ]\n)\n')
    with open(os.path.join(out, 'render.usda'), 'w', newline='\n') as f:
        f.write(one_render_prim(render.top_layer('stage.usda', a.camera, a.light, w, h)))
    exr = os.path.join(out, 'frame.exr')
    cmd = [os.path.join(render.HOUDINI_BIN, 'husk.exe'), '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame',
           '--pixel-samples', str(a.spp), '--frame', '1', '--frame-count', '1', '--output', exr, '--verbose', '2',
           '--make-output-path', 'render.usda']
    # QUEUE.md: a job that lives on the card, one processor thread, below normal, may start whatever the
    # processor says; the card's memory, its use and the PC's memory must still allow it
    env = dict(os.environ, HOUDINI_MAXTHREADS='1', OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1', KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    minutes = max(2, round(w * h * a.spp / (1920 * 1080 * 64) * 4))
    t0 = time.time()

    def husk():
        with open(os.path.join(out, 'husk.log'), 'w') as lg:
            return subprocess.call(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=0x00004000 if os.name == 'nt' else 0)
    if a.no_lock:
        code = husk()
    else:
        while True:
            ok, bad = render.ready({k: v for k, v in render.machine_state().items() if k != 'cpu'})
            if ok:
                break
            LOG('waiting for the card: ' + '; '.join(bad))
            time.sleep(90)
        with gpulock.held('tat-town', f'town {a.camera} {a.light} {w}x{h} {a.spp}spp', minutes, log=LOG):
            code = husk()
    secs = time.time() - t0
    if code != 0 or not os.path.exists(exr):
        raise SystemExit(f'husk failed ({code}): ' + open(os.path.join(out, 'husk.log'), errors='replace').read()[-1500:])
    LOG(f'rendered in {secs:.0f}s')
    view = view_for(info['eye'], info['look'], info['mm'], w, h, above)
    dev = render.develop(exr, os.path.join(out, 'frame.png'), MASTER, a.light, depth_npy=os.path.join(out, 'depth.npy'), view=view)
    json.dump(dict(camera=a.camera, light=a.light, usd=a.usd, size=[w, h], spp=a.spp, seconds=round(secs, 1), husk=cmd, develop=dev,
                   made=datetime.datetime.now().isoformat(timespec='seconds')), open(os.path.join(out, 'settings.json'), 'w'), indent=1)
    LOG(os.path.join(out, 'frame.png'))


if __name__ == '__main__':
    main()
