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
  frame.png          the same, auto-exposed to middle grey and through the ACES 2.0 SDR view
  frame-denoised.png only with --denoise: Houdini's idenoise (OIDN) on the EXR, to see what it smooths
  settings.json      the command, the git commit, what each part was (own or stand-in), the times

Frames to be judged are the raw ones: the denoiser smooths exactly what the
judge looks for (sand grain, crack edges), so it is a comparison, never the frame.
"""
import argparse
import datetime
import json
import os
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
    }}
}}

over "Render"
{{
    over "frame"
    {{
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
WEATHER_BRANCH = 'origin/claude/tatooine-weather-75edea'
CAMERA_PY = 'scripts/houdini/world/sky/camera.py'
RENDER_SCALE = 2.0 ** -13      # the sky's lights carry an exposure of -13 (tat-weather's sky_usd.py)


def weather_camera(master):
    """tat-weather's camera.py, the lane's one camera response: from this tree
    when it has it, else from weather's branch (copied into stage/.camera/),
    with where it came from."""
    import importlib.util
    repo = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
    path = os.path.join(repo, *CAMERA_PY.split('/'))
    source = 'tree'
    if not os.path.exists(path):
        d = os.path.join(master, 'stage', '.camera')
        os.makedirs(d, exist_ok=True)
        try:
            commit = subprocess.check_output(['git', '-C', repo, 'rev-parse', WEATHER_BRANCH], text=True).strip()
            text = subprocess.check_output(['git', '-C', repo, 'show', f'{WEATHER_BRANCH}:{CAMERA_PY}'], text=True, encoding='utf-8')
        except Exception:
            return None, None
        path = os.path.join(d, 'camera.py')
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
        source = f'{WEATHER_BRANCH} {commit[:10]}'
    spec = importlib.util.spec_from_file_location('weather_camera', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, source


def develop(exr, png, master, setting, depth_npy=None):
    """The frame through the lane's one camera response (tat-weather's): Daylight
    white balance, an incident meter on the setting's level illuminance, a
    photographic tone. Falls back to tonemap() when weather's file cannot be had."""
    import numpy as np
    import OpenImageIO as oiio
    from PIL import Image
    buf = oiio.ImageBuf(exr)
    px = buf.get_pixels(oiio.FLOAT)[..., :3].copy()
    if depth_npy:
        for k in range(1, 4):
            b = oiio.ImageBuf(exr, k, 0)
            if b.has_error or not b.spec().channelnames:
                break
            if any(c.startswith('depth') for c in b.spec().channelnames):
                np.save(depth_npy, b.get_pixels(oiio.FLOAT)[..., 0].astype(np.float32))
                break
    cam, source = weather_camera(master)
    suns = os.path.join(master, 'sky', setting, 'suns.json')
    if cam is None or not os.path.exists(suns):
        tm = tonemap(exr, png)
        return dict(tm, response='fallback: log-average and ACES 2.0 (weather camera not found)')
    level = json.load(open(suns))['levelLux']
    pic, dev = cam.develop(px / RENDER_SCALE, level)
    Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8)).save(png)
    return dict(response='tat-weather camera.develop', source=source, levelLux=level,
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


def tonemap(exr, png, key_grey=0.18, scale=None):
    """Auto-exposure on the log-average (as an eye adapts), then the ACES 2.0
    SDR view of Houdini's OCIO config. No grade: the frame as lit. `scale`
    fixes the exposure instead (a pair's second frame takes the first's)."""
    import numpy as np
    import OpenImageIO as oiio
    import PyOpenColorIO as ocio
    from PIL import Image
    px = oiio.ImageBuf(exr).get_pixels(oiio.FLOAT)[..., :3].copy()
    lum = px @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    key = float(np.exp(np.mean(np.log(np.maximum(lum, 0) + 1e-6))))
    if scale is None:
        scale = key_grey / max(key, 1e-9)
    px *= scale
    cfg = ocio.GetCurrentConfig()
    display = 'sRGB - Display'
    views = list(cfg.getViews(display))
    view = next((v for v in views if 'ACES 2.0' in v and 'SDR' in v), views[0])
    proc = cfg.getProcessor(ocio.DisplayViewTransform(src='scene_linear', display=display, view=view)).getDefaultCPUProcessor()
    flat = np.ascontiguousarray(px.reshape(-1, 3), np.float32)
    proc.applyRGB(flat)
    out = np.clip(flat.reshape(px.shape), 0, 1)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(png)
    return dict(view=view, logAverage=key, exposureScale=scale)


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
    ap.add_argument('--minutes', type=float, default=None, help='how long it is expected to take, for the lock')
    a = ap.parse_args(argv)

    recipe = json.load(open(RECIPE))
    if a.shot not in recipe['shots']:
        raise SystemExit(f'no shot {a.shot}: {list(recipe["shots"])}')
    w, h = recipe['sizes']['judge' if a.judge else 'quick']
    if a.size:
        w, h = [int(v) for v in a.size.lower().split('x')]
    spp = a.spp or (512 if a.judge else 64)
    crop = tuple(float(v) for v in a.crop.split(',')) if a.crop else None

    layers = assemble.publish(a.master, a.place)       # the shared stage, always whole
    stage_rel = '../../stage/tatooine.usda'
    if a.no_person:
        # this render only: a copy of the stage without the people, beside the shared one
        layers = [l for l in layers if l[0] != 'scale']
        p = os.path.join(a.master, 'stage', 'tatooine-noperson.usda')
        with open(p + '.new.usda', 'w', newline='\n') as f:
            f.write(assemble.stage_usda(layers))
        os.replace(p + '.new.usda', p)
        stage_rel = '../../stage/tatooine-noperson.usda'

    day = datetime.date.today().isoformat()
    name = f'{day}-{a.shot}-{a.light}' + (f'-{a.label}' if a.label else '')
    out = os.path.join(a.master, 'renders', name)
    os.makedirs(out, exist_ok=True)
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
                            '--pixel-samples', str(spp), '--output', os.path.join(out, stem + '.exr'), '--verbose', '2',
                            '--make-output-path', layer]))
    exr = os.path.join(out, 'frame.exr')
    cmd = cmds[0][1]
    pixels = w * h * (crop[2] ** 2 * w / h if crop else 1) * len(runs)
    minutes = a.minutes or max(1.0, pixels * spp / (3840 * 2160 * 512) * 20)
    big = a.judge or minutes > 2 or pixels > 1920 * 1080
    free = free_card_mb()
    LOG(f'{name}: {w}x{h}{" crop " + a.crop if crop else ""}, {spp} spp, {renderer}, {len(runs)} seed(s), card free {free} MB, lock {"yes" if big else "no"}')

    t0 = time.time()
    log_path = os.path.join(out, 'husk.log')

    env = dict(os.environ, HOUDINI_MAXTHREADS=str(THREADS), OMP_NUM_THREADS=str(THREADS), OPENBLAS_NUM_THREADS=str(THREADS))
    below_normal = 0x00004000 if os.name == 'nt' else 0

    def run():
        with open(log_path, 'w') as lg:
            for stem, c in cmds:
                code = subprocess.call(c, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=below_normal)
                if code != 0 or not os.path.exists(os.path.join(out, stem + '.exr')):
                    return code or 1
        return 0

    # C:\houdini-space\QUEUE.md: every Karma render holds one of the card's three places
    # wait for the PC first, so no place on the card is held while waiting
    wait_until_ready(LOG)
    with gpulock.held('tat-scene', f'{name} {w}x{h} {spp}spp', int(min(45, max(1, round(minutes)))), log=LOG):
        code = run()
    seconds = time.time() - t0
    if code != 0 or not os.path.exists(exr):
        tail = open(log_path, errors='replace').read()[-2000:]
        raise SystemExit(f'husk failed ({code}) after {seconds:.0f}s:\n{tail}')
    LOG(f'rendered in {seconds:.0f}s -> {exr}')

    # one camera response for every frame of the lane: an incident meter, so both seeds get the same exposure
    tm = develop(exr, os.path.join(out, 'frame.png'), a.master, a.light, depth_npy=os.path.join(out, 'depth.npy'))
    if a.pair:
        develop(os.path.join(out, 'frame-b.exr'), os.path.join(out, 'frame-b.png'), a.master, a.light)
    den = None
    if a.denoise:
        dexr = os.path.join(out, 'frame-denoised.exr')
        subprocess.call([os.path.join(HOUDINI_BIN, 'idenoise.exe'), exr, dexr], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if os.path.exists(dexr):
            develop(dexr, os.path.join(out, 'frame-denoised.png'), a.master, a.light)
            den = 'frame-denoised.png'

    settings = dict(
        shot=a.shot, light=a.light, shotSpec=recipe['shots'][a.shot], width=w, height=h, crop=crop, spp=spp,
        renderer=renderer, seconds=round(seconds, 1), commit=git_commit(), parts=[dict(part=p, path=q, kind=k) for p, q, k in layers],
        command=' '.join(sys.argv), husk=cmd, tonemap=tm, denoised=den, raw='frame.png', made=datetime.datetime.now().isoformat(timespec='seconds'),
    )
    with open(os.path.join(out, 'settings.json'), 'w') as f:
        json.dump(settings, f, indent=1)
    LOG(f'{out}\\frame.png ({tm["view"]})')
    return out


if __name__ == '__main__':
    main()
