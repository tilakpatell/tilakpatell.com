"""One command for a shot, a light and a size.

    hython render.py walk morning              # quick: 960 x 540
    hython render.py walk morning --judge      # 3840 x 2160, for the judge
    hython render.py ground noon --size 1920x1080 --spp 256 --crop 0.4,0.5,0.2

It assembles the stage (`assemble.py`), writes a small top layer beside the
frame (the stage, the sky's setting, the shot's camera and the size), takes
the graphics-card lock when the job is long or large (`gpulock.py`), renders
with Karma XPU through husk, and lets the lock go also when it fails. Into
`renders/<date>-<shot>-<light>[-<label>]/` it saves:

  frame.exr          linear Rec.709, as Karma wrote it, never denoised
  frame.png          the same with tat-weather's air added by depth (apply_aerial.py, the
                     table for the camera's height), through tat-weather's camera (camera.py:
                     the setting's levelLux on an incident meter, Daylight white, its tone)
  depth.npy          Karma's camera depth (inf where the sky shows)
  stage.usda         this frame's own stage: each part's file (its version, when it has one)
  frame-denoised.png only with --denoise: Houdini's idenoise (OIDN) on the EXR, to see what it smooths
  settings.json      the command, the git commit, each part's file, size and time, the husk
                     line and its environment, the development

Frames to be judged are the raw ones: the denoiser smooths exactly what the
judge looks for (sand grain, crack edges), so it is a comparison, never the frame.
"""
import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import assemble  # noqa: E402
import gpulock  # noqa: E402

HOUDINI_BIN = r'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin'
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json')
LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


def top_layer(stage_rel, shot, setting, width, height, crop=None, limits=(4, 2, 6), seed=1):
    """The render's own layer: the stage under it, the sky's setting, the
    camera and size. crop = (x0, y0, size) as fractions of the frame's width
    and height: a 100% window of the full-size frame."""
    diffuse, volume, glossy = limits
    window = ''
    if crop:
        x0, y0, s = crop
        sy = s * width / height
        window = f'        float4 dataWindowNDC = ({x0:.4f}, {1 - y0 - sy:.4f}, {x0 + s:.4f}, {1 - y0:.4f})\n'
    return f'''#usda 1.0
(
    subLayers = [@{stage_rel}@]
)

over "World"
{{
    over "Sky" (
        variants = {{
            string setting = "{setting}"
        }}
    )
    {{
    }}
}}

def Scope "Render"
{{
    def RenderSettings "frame"
    {{
        rel camera = </World/Cameras/{shot}>
        int2 resolution = ({width}, {height})
        float pixelAspectRatio = 1
{window}        int karma:global:diffuselimit = {diffuse}
        int karma:global:volumelimit = {volume}
        int karma:global:reflectlimit = {glossy}
        float karma:global:colorlimit = 1000
        int karma:global:randomseed = {seed}
        rel products = </Render/frame/product>

        def RenderProduct "product"
        {{
            rel orderedVars = [</Render/frame/vars/C>, </Render/frame/vars/depth>]
        }}
        def Scope "vars"
        {{
            def RenderVar "C"
            {{
                uniform string sourceName = "C.*[LO]"
                uniform token sourceType = "lpe"
                uniform token dataType = "color4f"
                string driver:parameters:aov:name = "C"
                string driver:parameters:aov:husk:name = "C"
                token driver:parameters:aov:husk:format = "color4f"
                bool driver:parameters:aov:husk:multiSampled = 1
            }}
            def RenderVar "depth"
            {{
                uniform string sourceName = "Pz"
                uniform token sourceType = "raw"
                uniform token dataType = "float"
                string driver:parameters:aov:name = "depth"
            }}
        }}
    }}
}}
'''


def git_commit():
    try:
        sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=HERE, text=True).strip()
        dirty = subprocess.call(['git', 'diff', '--quiet', '--', '.'], cwd=HERE) != 0
        return sha + ('+dirty' if dirty else '')
    except Exception:
        return None


THREADS = 4
TAKE_PLACE = r'C:\houdini-space\tools\take_place.py'        # the queue keeper's tool, when it is there
PYTHON = r'C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe'
WEATHER_BRANCH = 'origin/claude/tatooine-weather-75edea'
RENDER_SCALE = 2.0 ** -13      # the sky's lights carry an exposure of -13 (tat-weather's sky_usd.py)


def weather_module(master, name):
    """One of tat-weather's files (camera.py, apply_aerial.py): from this tree
    when it has it, else from weather's branch (copied into stage/.weather/),
    with where it came from."""
    import importlib.util
    rel = f'scripts/houdini/world/sky/{name}.py'
    repo = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
    path = os.path.join(repo, *rel.split('/'))
    source = 'tree'
    if not os.path.exists(path):
        d = os.path.join(master, 'stage', '.weather')
        os.makedirs(d, exist_ok=True)
        try:
            commit = subprocess.check_output(['git', '-C', repo, 'rev-parse', WEATHER_BRANCH], text=True).strip()
            text = subprocess.check_output(['git', '-C', repo, 'show', f'{WEATHER_BRANCH}:{rel}'], text=True, encoding='utf-8')
        except Exception:
            return None, None
        path = os.path.join(d, f'{name}.py')
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
        source = f'{WEATHER_BRANCH} {commit[:10]}'
    spec = importlib.util.spec_from_file_location(f'weather_{name}', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, source


def loadable(master, layers):
    """The layers that open; one that does not is left out of this frame, with a
    line in the log, so a frame is still made from everything else."""
    try:
        from pxr import Sdf
    except ImportError:
        return layers
    keep = []
    for part, rel, kind in layers:
        path = os.path.join(master, *rel.split('/'))
        try:
            ok = Sdf.Layer.FindOrOpen(path) is not None
            err = ''
        except Exception as e:  # noqa: BLE001
            ok, err = False, str(e).strip().splitlines()[-1][:200]
        if ok:
            keep.append((part, rel, kind))
        else:
            LOG(f'left out of this frame: {part} ({rel}) does not load {err}')
    return keep


def frame_stage(master, layers, out):
    """The frame's own stage.usda, beside it, with each part's path written out
    (a part's current.json, when it has one, names the version folder), and the
    list of what was used, with each file's size and time."""
    subs, used = [], []
    for part, rel, kind in layers:
        path = os.path.join(master, *rel.split('/'))
        cur = os.path.join(os.path.dirname(path), 'current.json')
        version = None
        if os.path.exists(cur):
            try:
                c = json.load(open(cur))
                version = c.get('version') or c.get('current')
                vpath = c.get('path') or (os.path.join(os.path.dirname(path), version, os.path.basename(path)) if version else None)
                if vpath:
                    vpath = vpath if os.path.isabs(vpath) else os.path.join(os.path.dirname(path), vpath)
                    if os.path.exists(vpath):
                        path = vpath
            except (OSError, ValueError):
                pass
        st = os.stat(path)
        used.append(dict(part=part, path=os.path.relpath(path, master).replace('\\', '/'), kind=kind, version=version,
                         bytes=st.st_size, modified=datetime.datetime.fromtimestamp(st.st_mtime).isoformat(timespec='seconds')))
        subs.append('@' + os.path.relpath(path, out).replace('\\', '/') + '@')
    text = '#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n        ' + ',\n        '.join(subs) + '\n    ]\n)\n'
    with open(os.path.join(out, 'stage.usda'), 'w', newline='\n') as f:
        f.write(text)
    return 'stage.usda', used


def camera_view(master, place, shot, width, height, crop=None):
    """Each pixel's ray (USD world, unit) and its cosine to the camera's axis, for
    the air: the same eye and target cameras.py writes, the same lens."""
    import numpy as np
    import cameras
    hs = cameras.Heights.load(os.path.join(master, 'land', place, 'heights.json'),
                              os.path.join(master, 'land', 'region', 'heights.json'),
                              os.path.join(master, 'stage', 'standin', 'heights.json'))
    eye, target = cameras.place(shot, hs)
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tx = 18.0 / shot['focal']
    ty = tx * height / width
    x0, y0, x1, y1 = 0.0, 0.0, 1.0, 1.0                 # NDC window, y up
    if crop:
        cx, cy, s = crop
        sy = s * width / height
        x0, x1, y0, y1 = cx, cx + s, 1 - cy - sy, 1 - cy
    w = round(width * (x1 - x0))
    h = round(height * (y1 - y0))
    xs = (x0 + (np.arange(w) + 0.5) / width) * 2 - 1
    ys = (y1 - (np.arange(h) + 0.5) / height) * 2 - 1
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    return dict(dirs=d, cos=d @ f, height=float(shot['eye'][2]), eye=eye)


def inside_place(view, depth, centre, size):
    """True where the pixel's land lies inside the place's square (east, north)."""
    import numpy as np
    dist = np.where(np.isfinite(depth), depth, 0) / np.maximum(view['cos'], 1e-6)
    p = view['eye'][None, None] + view['dirs'] * dist[..., None]
    east, north = p[..., 0], -p[..., 2]
    half = size / 2
    return np.isfinite(depth) & (np.abs(east - centre[0]) <= half) & (np.abs(north - centre[1]) <= half)


def air_table(master, setting, height, sky=None):
    """tat-weather's air table for the setting at the height nearest the camera's (in log)."""
    import glob
    import math
    best = None
    for p in glob.glob(os.path.join(sky or os.path.join(master, 'sky'), setting, f'aerial-{setting}-*m.npz')):
        try:
            hm = float(os.path.basename(p)[len(f'aerial-{setting}-'):-len('m.npz')])
        except ValueError:
            continue
        k = abs(math.log(max(hm, 0.01)) - math.log(max(height, 0.01)))
        if best is None or k < best[0]:
            best = (k, p, hm)
    return (best[1], best[2]) if best else (None, None)


def develop(exr, png, master, setting, depth_npy=None, view=None, sky=None):
    """The frame with the air added (tat-weather's apply_aerial, by depth), then
    through the lane's one camera response (tat-weather's camera.py): Daylight
    white balance, an incident meter on the setting's level illuminance, a
    photographic tone. No automatic exposure and no other view: without weather's
    camera or the setting's suns.json it stops."""
    import numpy as np
    import OpenImageIO as oiio
    from PIL import Image
    buf = oiio.ImageBuf(exr)
    px = buf.get_pixels(oiio.FLOAT)[..., :3].copy()
    depth = None
    for k in range(1, 4):
        b = oiio.ImageBuf(exr, k, 0)
        if b.has_error or not b.spec().channelnames:
            break
        if any(c.startswith('depth') for c in b.spec().channelnames):
            depth = b.get_pixels(oiio.FLOAT)[..., 0].astype(np.float32)
            break
    if depth is not None and depth_npy:
        np.save(depth_npy, depth)
    cam, source = weather_module(master, 'camera')
    suns = os.path.join(sky or os.path.join(master, 'sky'), setting, 'suns.json')   # sky: the sky's version folder
    if cam is None or not os.path.exists(suns):
        # never another tone: a frame developed differently cannot be set beside the others
        raise SystemExit(f'no camera response: camera.py {"found" if cam else "missing"}, {suns} {"found" if os.path.exists(suns) else "missing"}')
    rgb = px / RENDER_SCALE
    air = 'none: no depth'
    info = json.load(open(suns))
    level = info['levelLux']
    lit = 1.0
    aer, asrc = weather_module(master, 'apply_aerial')
    if depth is not None and view is not None and view['dirs'].shape[:2] == depth.shape and aer is not None:
        d = np.where(np.isfinite(depth) & (depth < 1e9), depth, np.inf)
        eye = tuple(float(v) for v in view['eye'])
        if hasattr(aer, 'for_frame'):
            # weather-2: the table at the camera's height, the land's shade in the air, and the light where the camera stands
            table, shade, where = aer.for_frame(master, setting, view['height'])
            rgb = aer.apply(rgb, d, view['dirs'], view['cos'], table, cam_pos=eye, shade=shade)
            lit = aer.lit_at(shade, eye)
            air = f'for_frame: {where}, lit {lit:.2f}, {asrc}'
        else:
            tpath, theight = air_table(master, setting, view['height'], sky)
            if tpath:
                rgb = aer.apply(rgb, d, view['dirs'], view['cos'], aer.load(tpath))
                air = f'{os.path.basename(tpath)} (camera {view["height"]} m, table {theight} m), {asrc}'
            else:
                air = 'none: no table for this setting'
    if hasattr(cam, 'develop_frame') and 'skyOnLevelLux' in info:
        pic, dev = cam.develop_frame(rgb, info, lit=lit)      # the meter where the camera stands, the setting's compensation
        level = cam.meter_lux(info, lit)
    else:
        pic, dev = cam.develop(rgb, level)
    im = Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(png)
    im.save(os.path.splitext(png)[0] + '.jpg', quality=92)      # the copy the owner looks at
    return dict(response='tat-weather camera.develop_frame' if hasattr(cam, 'develop_frame') and 'skyOnLevelLux' in info else 'tat-weather camera.develop', source=source, levelLux=level, air=air,
                **{k: (float(v) if isinstance(v, (int, float, np.floating)) else str(v)) for k, v in dev.items()})


def machine_state():
    """What C:\\houdini-space\\QUEUE.md asks before a card job: card memory
    free (MB), card use (% over 10 s), processor use (%), memory free (GB).
    One nvidia-smi and one typeperf, each sampling inside itself."""
    s = {}
    try:
        out = subprocess.check_output(['nvidia-smi', '--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'], text=True)
        used, total = [int(v) for v in out.strip().splitlines()[0].split(',')]
        s['cardFreeMB'] = total - used
        out = subprocess.check_output(['nvidia-smi', 'dmon', '-s', 'u', '-c', '10'], text=True)
        us = [int(l.split()[1]) for l in out.splitlines() if l.strip() and not l.startswith('#') and l.split()[1].isdigit()]
        s['cardUse'] = sum(us) / max(len(us), 1)
    except Exception:
        pass
    if os.name == 'nt':
        try:
            s.update(_windows_cpu_and_memory())
        except Exception:
            pass
    return s


def _windows_cpu_and_memory(seconds=10.0):
    """Processor use over `seconds` from GetSystemTimes (typeperf's counter
    read 100% while 12 of 16 threads were busy), and free memory."""
    import ctypes
    from ctypes import wintypes
    k = ctypes.windll.kernel32

    def times():
        i, kk, u = wintypes.FILETIME(), wintypes.FILETIME(), wintypes.FILETIME()
        k.GetSystemTimes(ctypes.byref(i), ctypes.byref(kk), ctypes.byref(u))
        v = lambda f: (f.dwHighDateTime << 32) | f.dwLowDateTime
        return v(i), v(kk), v(u)        # kernel time includes idle
    i0, k0, u0 = times()
    time.sleep(seconds)
    i1, k1, u1 = times()
    total = (k1 - k0) + (u1 - u0)
    cpu = 100.0 * (1 - (i1 - i0) / total) if total else 0.0

    class MEM(ctypes.Structure):
        _fields_ = [('dwLength', wintypes.DWORD), ('dwMemoryLoad', wintypes.DWORD), ('ullTotalPhys', ctypes.c_ulonglong),
                    ('ullAvailPhys', ctypes.c_ulonglong), ('ullTotalPageFile', ctypes.c_ulonglong), ('ullAvailPageFile', ctypes.c_ulonglong),
                    ('ullTotalVirtual', ctypes.c_ulonglong), ('ullAvailVirtual', ctypes.c_ulonglong), ('ullAvailExtendedVirtual', ctypes.c_ulonglong)]
    m = MEM()
    m.dwLength = ctypes.sizeof(MEM)
    k.GlobalMemoryStatusEx(ctypes.byref(m))
    return dict(cpu=cpu, memFreeGB=m.ullAvailPhys / 2 ** 30)


def ready(s):
    """The queue's four conditions; unknown counts as met. (ok, what fails)."""
    bad = []
    if s.get('cardFreeMB', 1e9) < 8192: bad.append(f"card free {s['cardFreeMB']} MB < 8 GB")
    if s.get('cardUse', 0) >= 85: bad.append(f"card use {s['cardUse']:.0f}% >= 85%")
    if s.get('cpu', 0) >= 70: bad.append(f"processor {s['cpu']:.0f}% >= 70%")
    if s.get('memFreeGB', 1e9) < 38: bad.append(f"memory free {s['memFreeGB']:.0f} GB < 38 GB")
    return not bad, bad


def wait_until_ready(log, every=120, most=3600):
    t0 = time.time()
    while True:
        ok, bad = ready(machine_state())
        if ok:
            return
        if time.time() - t0 > most:
            raise SystemExit('the PC stayed busy for an hour: ' + '; '.join(bad))
        log('waiting for the PC: ' + '; '.join(bad))
        time.sleep(every)


def free_card_mb():
    try:
        out = subprocess.check_output(['nvidia-smi', '--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'], text=True)
        used, total = [int(v) for v in out.strip().split(',')]
        return total - used
    except Exception:
        return None


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('shot')
    ap.add_argument('light')
    ap.add_argument('--judge', action='store_true', help='3840 x 2160')
    ap.add_argument('--size', default=None, help='WxH; default 960x540')
    ap.add_argument('--spp', type=int, default=None, help='samples a pixel; 64 quick, 512 judge')
    ap.add_argument('--crop', default=None, help='x0,y0,size as fractions: a 100%% window of the full frame')
    ap.add_argument('--denoise', action='store_true', help='also write frame-denoised.png, to compare')
    ap.add_argument('--pair', action='store_true', help="a second render with another seed (frame-b), so the judge's smoothness gate can tell detail from noise")
    ap.add_argument('--no-person', action='store_true', help='leave out the 1.8 m people for scale')
    ap.add_argument('--engine', default='xpu', choices=('xpu', 'cpu'))
    ap.add_argument('--label', default='')
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth')
    ap.add_argument('--stage', type=int, default=None, help='the stage version, stage/v<N> (default: the land version)')
    ap.add_argument('--minutes', type=float, default=None, help='how long it is expected to take, for the lock')
    ap.add_argument('--held', action='store_true', help='a place on the card is already held for this (one take_place job around several renders)')
    ap.add_argument('--timeout', type=float, default=None, help='minutes after which a husk is stopped and the frame given up')
    ap.add_argument('--off', action='append', default=[], help='leave a part out of this frame (a layer that spoils it), by its name in layers.json')
    a = ap.parse_args(argv)

    recipe = json.load(open(RECIPE))
    if a.shot not in recipe['shots']:
        raise SystemExit(f'no shot {a.shot}: {list(recipe["shots"])}')
    w, h = recipe['sizes']['judge' if a.judge else 'quick']
    if a.size:
        w, h = [int(v) for v in a.size.lower().split('x')]
    spp = a.spp or (512 if a.judge else 64)
    crop = tuple(float(v) for v in a.crop.split(',')) if a.crop else None

    layers = assemble.publish(a.master, a.place, a.stage)       # the stage (its version folder), always whole
    for part, rel, kind in layers:
        # stones carried from an older land are made again from placement's file as it is now (NEWS 16:39)
        if part == 'placement' and rel.endswith('placed_carried.usdc'):
            import carry
            src = os.path.join(a.master, 'placement', 'mouth.usd')
            dst = os.path.join(a.master, *rel.split('/'))
            if not os.path.exists(dst) or os.path.getmtime(dst) < max(os.path.getmtime(src), os.path.getmtime(carry.__file__)):
                LOG('carrying placement/mouth.usd onto this land again: it changed since the carried layer was made')
                carry.main(['--master', a.master, '--from', 'mouth', '--to', a.place] + (['--version', str(a.stage)] if a.stage else []))
    if a.no_person:
        layers = [l for l in layers if l[0] != 'scale']
    if a.off:
        LOG(f'left out of this frame: {", ".join(a.off)}')
        layers = [l for l in layers if l[0] not in a.off]
    layers = loadable(a.master, layers)
    if any(l[0] == 'ground-patches' for l in layers):
        import ground
        on_land = {os.path.normcase(os.path.abspath(p['file'])) for p in ground.patches(a.master, a.place) if p['fits']}
        keep = []
        for l in layers:
            if l[0] == 'ground-patches' and os.path.normcase(os.path.abspath(os.path.join(a.master, *l[1].split('/')))) not in on_land:
                LOG(f'left out of this frame: {l[1]} was made on another land and would not lie on this one')
                continue
            keep.append(l)
        layers = keep

    day = datetime.date.today().isoformat()
    name = f'{day}-{a.shot}-{a.light}' + (f'-{a.label}' if a.label else '')
    out = os.path.join(a.master, 'renders', name)
    os.makedirs(out, exist_ok=True)
    # PLAN.md: the render keeps its own copy of the stage, with each part's version written out
    stage_rel, versions = frame_stage(a.master, layers, out)
    runs = [('frame', 1)] + ([('frame-b', 2)] if a.pair else [])
    if not a.pair:
        for stale in ('frame-b.exr', 'frame-b.png', 'render-b.usda'):
            if os.path.exists(os.path.join(out, stale)):
                os.remove(os.path.join(out, stale))
    renderer = 'BRAY_HdKarmaXPU' if a.engine == 'xpu' else 'BRAY_HdKarma'
    cmds = []
    for stem, seed in runs:
        layer = 'render.usda' if stem == 'frame' else 'render-b.usda'
        with open(os.path.join(out, layer), 'w', newline='\n') as f:
            f.write(top_layer(stage_rel, a.shot, a.light, w, h, crop, seed=seed))
        cmds.append((stem, [os.path.join(HOUDINI_BIN, 'husk.exe'), '--renderer', renderer, '--settings', '/Render/frame',
                            '--pixel-samples', str(spp), '--frame', '1', '--frame-count', '1',
                            '--output', os.path.join(out, stem + '.exr'), '--verbose', '2',
                            '--make-output-path', layer]))
    # every visible thing has a real look, every texture resolves, no stale .rat: else no frame
    import looks
    faults, removed = looks.check(os.path.join(out, 'render.usda'), log=LOG, master=a.master)
    cf = looks.camera_fault(os.path.join(out, 'render.usda'), f'/World/Cameras/{a.shot}', a.master, a.place, flat=a.shot not in ('far', 'horizon'))
    if cf:
        faults = list(faults) + [cf]
    with open(os.path.join(out, 'looks.json'), 'w') as f:
        json.dump(dict(faults=faults, staleRatRemoved=removed), f, indent=1)
    if faults:
        raise SystemExit(f'{name}: not rendered, {len(faults)} look faults (looks.json):\n  ' + '\n  '.join(faults[:20]))
    exr = os.path.join(out, 'frame.exr')
    cmd = cmds[0][1]
    pixels = w * h * (crop[2] ** 2 * w / h if crop else 1) * len(runs)
    minutes = a.minutes or max(1.0, pixels * spp / (3840 * 2160 * 512) * 20)
    big = a.judge or minutes > 2 or pixels > 1920 * 1080
    free = free_card_mb()
    LOG(f'{name}: {w}x{h}{" crop " + a.crop if crop else ""}, {spp} spp, {renderer}, {len(runs)} seed(s), card free {free} MB, lock {"yes" if big else "no"}')

    t0 = time.time()
    log_path = os.path.join(out, 'husk.log')

    env = dict(os.environ, HOUDINI_MAXTHREADS=str(THREADS), OMP_NUM_THREADS=str(THREADS), OPENBLAS_NUM_THREADS=str(THREADS),
               KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    below_normal = 0x00004000 if os.name == 'nt' else 0

    mins = str(int(min(45, max(1, round(minutes / len(runs))))))

    def run(wrap):
        with open(log_path, 'w') as lg:
            for stem, c in cmds:
                lg.flush()
                proc = subprocess.Popen(wrap(stem, c), cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=below_normal)
                try:
                    code = proc.wait(timeout=a.timeout * 60 if a.timeout else None)
                except subprocess.TimeoutExpired:
                    # a husk that has stopped working must not hold its place all night
                    subprocess.call(['taskkill', '/T', '/F', '/PID', str(proc.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    lg.write(f'\nstopped by render.py after {a.timeout} minutes\n')
                    LOG(f'{name} {stem}: stopped after {a.timeout} minutes')
                    return 124
                if code != 0 or not os.path.exists(os.path.join(out, stem + '.exr')):
                    return code or 1
                # husk ends with 0 even when the card's device has failed and no ray was traced
                lg.flush()
                text = open(log_path, errors='replace').read()
                if 'registered a critical error' in text or re.search(r'Camera Rays:\s+0\s*$', text, re.M):
                    LOG(f'{name} {stem}: the card failed during the render (see husk.log); no frame')
                    os.replace(os.path.join(out, stem + '.exr'), os.path.join(out, stem + '-failed.exr'))
                    return 2
        return 0

    if a.held:
        code = run(lambda stem, c: c)
    elif os.path.exists(TAKE_PLACE):
        # C:\houdini-space\QUEUE.md through the keeper's shared tool: it waits for room, takes a
        # named place, runs below normal priority with 4 threads, writes queue.log, gives it back
        py = PYTHON if os.path.exists(PYTHON) else 'python'
        code = run(lambda stem, c: [py, '-I', TAKE_PLACE, 'tat-scene', f'{name} {stem} {w}x{h} {spp}spp', mins, 'solve', '--', *c])
    else:
        wait_until_ready(LOG)
        with gpulock.held('tat-scene', f'{name} {w}x{h} {spp}spp', int(mins) * len(runs), log=LOG):
            code = run(lambda stem, c: c)
    seconds = time.time() - t0
    if code != 0 or not os.path.exists(exr):
        tail = open(log_path, errors='replace').read()[-2000:]
        raise SystemExit(f'husk failed ({code}) after {seconds:.0f}s:\n{tail}')
    LOG(f'rendered in {seconds:.0f}s -> {exr}')

    # the air (tat-weather's tables, by the camera's height), then one camera response for the
    # whole lane: an incident meter, so both seeds get the same exposure
    view = camera_view(a.master, a.place, recipe['shots'][a.shot], w, h, crop)
    tm = develop(exr, os.path.join(out, 'frame.png'), a.master, a.light, depth_npy=os.path.join(out, 'depth.npy'), view=view)
    if a.pair:
        develop(os.path.join(out, 'frame-b.exr'), os.path.join(out, 'frame-b.png'), a.master, a.light, view=view)
    den = None
    if a.denoise:
        dexr = os.path.join(out, 'frame-denoised.exr')
        subprocess.call([os.path.join(HOUDINI_BIN, 'idenoise.exe'), exr, dexr], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if os.path.exists(dexr):
            develop(dexr, os.path.join(out, 'frame-denoised.png'), a.master, a.light, view=view)
            den = 'frame-denoised.png'

    settings = dict(
        shot=a.shot, light=a.light, shotSpec=recipe['shots'][a.shot], width=w, height=h, crop=crop, spp=spp,
        renderer=renderer, seconds=round(seconds, 1), commit=git_commit(), parts=versions, stage='stage.usda',
        command=' '.join(sys.argv), husk=cmd, env={'KARMA_XPU_DISABLE_EMBREE_DEVICE': '1', 'HOUDINI_MAXTHREADS': str(THREADS)},
        develop=tm, denoised=den, raw='frame.png', made=datetime.datetime.now().isoformat(timespec='seconds'),
    )
    with open(os.path.join(out, 'settings.json'), 'w') as f:
        json.dump(settings, f, indent=1)
    LOG(f'{out}\\frame.png ({tm.get("response")}, air: {tm.get("air")})')
    return out


if __name__ == '__main__':
    main()
