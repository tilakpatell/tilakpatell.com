"""One gate frame of a town: its published USD on flat ground, sky v003, a 1.80 m person for scale, through husk (Karma
XPU), the air by depth (tat-weather's apply_aerial) and camera.develop_frame from origin/claude/tatooine-weather-2.

    hython render_gate.py mos_espa [--size 960x540] [--spp 64] [--setting morning]

Run it inside C:/houdini-space/tools/take_place.py (card). Frame folder: renders/<date>-towns-<id>-<setting>-gate/.
"""
import argparse
import datetime
import importlib.util
import json
import math
import os
import subprocess
import sys
import time

MASTER = 'C:/Users/tilak/tatooine-master'
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
sys.path.insert(0, f'{MASTER}/town/work/stage-tools')
import render  # noqa: E402

WEATHER = 'origin/claude/tatooine-weather-2'
HUSK = 'C:/Program Files/Side Effects Software/Houdini 22.0.508/bin/husk.exe'


def weather(name):
    rel = f'scripts/houdini/world/sky/{name}.py'
    commit = subprocess.check_output(['git', '-C', REPO, 'rev-parse', WEATHER], text=True).strip()
    text = subprocess.check_output(['git', '-C', REPO, 'show', f'{WEATHER}:{rel}'], text=True, encoding='utf-8')
    d = f'{MASTER}/town/work/towns/.weather'
    os.makedirs(d, exist_ok=True)
    p = f'{d}/{name}.py'
    open(p, 'w', encoding='utf-8', newline='\n').write(text)
    spec = importlib.util.spec_from_file_location(f'w_{name}', p)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m, f'{WEATHER} {commit[:10]}'


def one_render_prim(text):
    """USD 26 refuses the stage tools' second 'over Render' in the same layer: fold it into the settings"""
    i = text.find('over "Render"')
    if i < 0:
        return text
    head, tail = text[:i], text[i:]
    a = tail.index('{', tail.index('over "frame"')) + 1
    b = tail.rindex('}', 0, tail.rindex('}'))
    key = 'rel products = </Render/frame/product>\n'
    return head.replace(key, key + tail[a:b], 1)


def view(eye, look, mm, w, h):
    import numpy as np
    eye, look = np.asarray(eye, float), np.asarray(look, float)
    f = look - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tx = 18.0 / mm
    ty = tx * h / w
    xs = ((np.arange(w) + 0.5) / w) * 2 - 1
    ys = 1 - ((np.arange(h) + 0.5) / h) * 2
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    return dict(dirs=d, cos=d @ f, height=float(eye[1]), eye=eye)


def main():
    import numpy as np
    ap = argparse.ArgumentParser()
    ap.add_argument('town')
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--setting', default='morning')
    ap.add_argument('--label', default='gate')
    a = ap.parse_args()
    w, h = [int(x) for x in a.size.split('x')]
    R = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'towns.json'), encoding='utf-8'))
    T = R['towns'][a.town]
    folder = f'{MASTER}/town/{a.town}'
    v = json.load(open(f'{folder}/current.json'))['version']
    usd = f'{folder}/{v}/{a.town}.usd'
    out = f'{MASTER}/renders/{datetime.date.today().isoformat()}-towns-{a.town}-{a.setting}-{a.label}'
    os.makedirs(out, exist_ok=True)
    rel = lambda p: os.path.relpath(p, out).replace('\\', '/')
    fx, fy, fz = T['scale_figure']
    ex, _, ez = T['camera']['eye']
    yaw = math.degrees(math.atan2(ex - fx, ez - fz))
    person = f'{MASTER}/models/person_farmer/person_farmer.usd'
    with open(f'{out}/stage.usda', 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n'
                f'        @{rel(usd)}@,\n        @{rel(MASTER + "/sky/sky.usd")}@\n    ]\n)\n\n'
                'over "World"\n{\n    def Xform "Scale" (\n        prepend references = @' + rel(person) + '@\n    )\n    {\n'
                f'        double3 xformOp:translate = ({fx}, {fy}, {fz})\n        float3 xformOp:rotateXYZ = (0, {yaw:.2f}, 0)\n'
                '        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"]\n    }\n}\n')
    with open(f'{out}/render.usda', 'w', newline='\n') as f:
        f.write(one_render_prim(render.top_layer('stage.usda', 'gate', a.setting, w, h)))
    exr = f'{out}/frame.exr'
    cmd = [HUSK, '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame', '--pixel-samples', str(a.spp), '--frame', '1',
           '--frame-count', '1', '--output', exr, '--verbose', '2', '--make-output-path', 'render.usda']
    env = dict(os.environ, HOUDINI_MAXTHREADS='1', OMP_NUM_THREADS='1', KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    t0 = time.time()
    with open(f'{out}/husk.log', 'w') as lg:
        code = subprocess.call(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env)
    secs = time.time() - t0
    if code != 0 or not os.path.exists(exr):
        raise SystemExit(f'husk failed ({code}): ' + open(f'{out}/husk.log', errors='replace').read()[-1500:])
    # develop: the air by depth, then the lane's one camera (develop_frame, meter in the sun)
    import OpenImageIO as oiio
    from PIL import Image
    buf = oiio.ImageBuf(exr)
    rgb = buf.get_pixels(oiio.FLOAT)[..., :3].astype(np.float32) / render.RENDER_SCALE
    depth = None
    for k in range(1, 4):
        b = oiio.ImageBuf(exr, k, 0)
        if b.has_error or not b.spec().channelnames:
            break
        if any(c.startswith('depth') for c in b.spec().channelnames):
            depth = b.get_pixels(oiio.FLOAT)[..., 0].astype(np.float32)
            break
    vw = view(T['camera']['eye'], T['camera']['look'], T['camera']['mm'], w, h)
    air = 'none'
    if depth is not None:
        np.save(f'{out}/depth.npy', depth)
        aer, asrc = weather('apply_aerial')
        tpath, th = render.air_table(MASTER, a.setting, vw['height'])
        if tpath:
            d = np.where(np.isfinite(depth) & (depth < 1e9), depth, np.inf)
            rgb = aer.apply(rgb, d, vw['dirs'], vw['cos'], aer.load(tpath))
            air = f'{os.path.basename(tpath)}, {asrc}'
    cam, csrc = weather('camera')
    suns = json.load(open(f'{MASTER}/sky/{a.setting}/suns.json'))
    pic, dev = cam.develop_frame(rgb, suns, lit=1.0)
    Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/frame.png')
    json.dump(dict(town=a.town, version=v, usd=usd, size=[w, h], spp=a.spp, setting=a.setting, seconds=round(secs, 1), husk=cmd,
                   develop=dict(call='camera.develop_frame', source=csrc, air=air,
                                **{k: (float(x) if isinstance(x, (int, float, np.floating)) else str(x)) for k, x in dev.items()}),
                   made=datetime.datetime.now().isoformat(timespec='seconds')), open(f'{out}/settings.json', 'w'), indent=1)
    print(f'{out}/frame.png', f'{secs:.0f}s', flush=True)


if __name__ == '__main__':
    main()
