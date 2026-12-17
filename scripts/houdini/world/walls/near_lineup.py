"""All the near-rock pieces in a row, in one of the sky's settings, beside the
1.8 m person, on a flat ground of tat-surfaces' sand; rendered by Karma XPU
under a card place, then developed by the stage tools' render.develop (the
air by depth and tat-weather's camera response).

    hython lineup.py [--light morning] [--size 1920x1080] [--spp 128] [--lod near]
                     [--stage-tools <copy of scripts/houdini/world/stage>] [--crop x0,y0,s]
"""
import argparse
import datetime
import json
import math
import os
import subprocess
import sys
import time

MASTER = 'C:/Users/tilak/tatooine-master'
BIN = r'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin'
ORDER = ['namaqualand_cliff_02', 'rock_face_01', 'rock_face_02', 'mountainside']
GAP = 2.5
YAW = 20.0        # the row turned a little towards the morning suns (east): the fronts lit at a slant, relief in shadow
SINK = 0.3        # the feet below the ground: a scan's foot is ragged


def scene(master, light, lod, w, h, spp, crop, focal, eye, target):
    kit = json.load(open(os.path.join(master, 'walls', 'kit', 'near.json')))
    widths = [kit['pieces'][i]['sizeM']['width'] for i in ORDER]
    total = sum(widths) + GAP * (len(ORDER) - 1)
    x = -total / 2
    items = []
    for sid, wd in zip(ORDER, widths):
        items.append((sid, x + wd / 2)); x += wd + GAP
    rel = lambda p: p.replace('\\', '/')
    L = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', '    subLayers = [',
         f'        @{rel(os.path.join(master, "sky", "sky.usd"))}@,', f'        @{rel(os.path.join(master, "surfaces", "surfaces.usda"))}@',
         '    ]', ')', '', 'over "World"', '{',
         '    over "Sky" (', '        variants = {', f'            string setting = "{light}"', '        }', '    )', '    {', '    }',
         f'    def Xform "Lineup"', '    {', f'        double3 xformOp:rotateXYZ = (0, {YAW}, 0)',
         '        uniform token[] xformOpOrder = ["xformOp:rotateXYZ"]']
    for sid, cx in items:
        L += [f'        def "{sid}" (', f'            prepend references = @{rel(os.path.join(master, "walls", "kit", sid, "piece.usd"))}@',
              '            variants = {', f'                string lod = "{lod}"', '            }', '        )', '        {',
              f'            double3 xformOp:translate = ({cx:.3f}, {-SINK}, 0)', '            uniform token[] xformOpOrder = ["xformOp:translate"]', '        }']
    px = items[1][1] - widths[1] / 2 - GAP / 2
    L += ['        def "person" (', f'            prepend references = @{rel(os.path.join(master, "life", "scale", "person.usd"))}@', '        )', '        {',
          f'            double3 xformOp:translate = ({px:.3f}, 0, 2.0)', '            uniform token[] xformOpOrder = ["xformOp:translate"]', '        }',
          '        def Mesh "ground" (', '            prepend apiSchemas = ["MaterialBindingAPI"]', '        )', '        {',
          '            int[] faceVertexCounts = [4]', '            int[] faceVertexIndices = [0, 1, 2, 3]',
          '            point3f[] points = [(-150, 0, 150), (150, 0, 150), (150, 0, -150), (-150, 0, -150)]',
          '            normal3f[] normals = [(0, 1, 0), (0, 1, 0), (0, 1, 0), (0, 1, 0)] (', '                interpolation = "vertex"', '            )',
          '            float3[] extent = [(-150, 0, -150), (150, 0, 150)]', '            uniform token subdivisionScheme = "none"',
          '            rel material:binding = </World/Looks/wash_sand_rippled>', '        }',
          '        def Camera "cam"', '        {', f'            float focalLength = {focal}', '            float horizontalAperture = 36',
          f'            float verticalAperture = {36 * h / w:.4f}', '            float2 clippingRange = (0.05, 100000)',
          f'            matrix4d xformOp:transform = {lookat(eye, target)}', '            uniform token[] xformOpOrder = ["xformOp:transform"]', '        }',
          '    }', '}']
    window = ''
    if crop:
        x0, y0, s = crop
        sy = s * w / h
        window = f'        float4 dataWindowNDC = ({x0:.4f}, {1 - y0 - sy:.4f}, {x0 + s:.4f}, {1 - y0:.4f})'
    L += ['', 'def Scope "Render"', '{', '    def RenderSettings "frame"', '    {', '        rel camera = </World/Lineup/cam>',
          f'        int2 resolution = ({w}, {h})', '        float pixelAspectRatio = 1'] + ([window] if window else []) + [
          '        int karma:global:diffuselimit = 4', '        int karma:global:volumelimit = 2', '        int karma:global:reflectlimit = 6',
          '        int karma:global:randomseed = 1', '        rel products = </Render/frame/product>', '        def RenderProduct "product"', '        {',
          '            rel orderedVars = [</Render/frame/vars/C>, </Render/frame/vars/depth>]', '        }', '        def Scope "vars"', '        {',
          '            def RenderVar "C"', '            {', '                uniform string sourceName = "C.*[LO]"', '                uniform token sourceType = "lpe"',
          '                uniform token dataType = "color4f"', '                string driver:parameters:aov:name = "C"',
          '                string driver:parameters:aov:husk:name = "C"', '                token driver:parameters:aov:husk:format = "color4f"',
          '                bool driver:parameters:aov:husk:multiSampled = 1', '            }',
          '            def RenderVar "depth"', '            {', '                uniform string sourceName = "Pz"', '                uniform token sourceType = "raw"',
          '                uniform token dataType = "float"', '                string driver:parameters:aov:name = "depth"', '            }', '        }', '    }', '}', '']
    return '\n'.join(L), items


def lookat(eye, target):
    import numpy as np
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    f = target - eye; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    M = np.eye(4); M[0, :3] = r; M[1, :3] = u; M[2, :3] = -f; M[3, :3] = eye
    return '( ' + ', '.join('(' + ', '.join('%.6f' % v for v in row) + ')' for row in M) + ' )'


def view(eye, target, focal, w, h, yaw, crop=None):
    """Each pixel's ray in world (the row's frame turned by yaw), for the air."""
    import numpy as np
    th = math.radians(yaw)
    Ry = np.array([[math.cos(th), 0, math.sin(th)], [0, 1, 0], [-math.sin(th), 0, math.cos(th)]])
    eye, target = Ry @ np.asarray(eye, float), Ry @ np.asarray(target, float)
    f = target - eye; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tx = 18.0 / focal; ty = tx * h / w
    x0, y0, x1, y1 = 0.0, 0.0, 1.0, 1.0
    if crop:
        cx, cy, s = crop; sy = s * w / h
        x0, x1, y0, y1 = cx, cx + s, 1 - cy - sy, 1 - cy
    ww, hh = round(w * (x1 - x0)), round(h * (y1 - y0))
    xs = (x0 + (np.arange(ww) + 0.5) / w) * 2 - 1
    ys = (y1 - (np.arange(hh) + 0.5) / h) * 2 - 1
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    n = np.linalg.norm(d, axis=-1, keepdims=True)
    return dict(dirs=(d / n).astype(np.float32), cos=(1 / n[..., 0]).astype(np.float32), height=float(eye[1]))


def main(argv=None):
    global YAW, SINK
    ap = argparse.ArgumentParser()
    ap.add_argument('--light', default='morning')
    ap.add_argument('--lod', default='near')
    ap.add_argument('--size', default='1920x1080')
    ap.add_argument('--spp', type=int, default=128)
    ap.add_argument('--crop', default=None)
    ap.add_argument('--focal', type=float, default=24.0)
    ap.add_argument('--eye', default='-6,1.7,34')
    ap.add_argument('--target', default='-2,3.6,0')
    ap.add_argument('--label', default='')
    ap.add_argument('--yaw', type=float, default=YAW)
    ap.add_argument('--sink', type=float, default=SINK)
    ap.add_argument('--stage-tools', default=os.path.join(MASTER, 'walls', 'work', 'near', 'stage-tools', 'scripts', 'houdini', 'world', 'stage'))
    ap.add_argument('--master', default=MASTER)
    a = ap.parse_args(argv)
    YAW, SINK = a.yaw, a.sink
    sys.path.insert(0, a.stage_tools)
    import gpulock
    import render
    w, h = [int(v) for v in a.size.split('x')]
    crop = tuple(float(v) for v in a.crop.split(',')) if a.crop else None
    eye = [float(v) for v in a.eye.split(',')]; target = [float(v) for v in a.target.split(',')]
    name = f'{datetime.date.today().isoformat()}-walls-lineup-{a.light}' + (f'-{a.label}' if a.label else '')
    out = os.path.join(a.master, 'renders', name); os.makedirs(out, exist_ok=True)
    text, items = scene(a.master, a.light, a.lod, w, h, a.spp, crop, a.focal, eye, target)
    with open(os.path.join(out, 'render.usda'), 'w', newline='\n') as f:
        f.write(text)
    exr = os.path.join(out, 'frame.exr')
    cmd = [os.path.join(BIN, 'husk.exe'), '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame', '--pixel-samples', str(a.spp),
           '--frame', '1', '--frame-count', '1', '--output', exr, '--verbose', '2', '--make-output-path', 'render.usda']
    env = dict(os.environ, HOUDINI_MAXTHREADS='4', OMP_NUM_THREADS='4', KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    pixels = w * h * ((crop[2] ** 2 * w / h) if crop else 1)
    minutes = max(2, round(pixels * a.spp / (3840 * 2160 * 512) * 25))
    # QUEUE.md: a job that only takes pictures may start with the processor up to 90%; the card needs 8 GB free
    for _ in range(60):
        st = render.machine_state()
        if st.get('cardFreeMB', 1e9) >= 8192 and st.get('memFreeGB', 1e9) >= 38 and st.get('cardUse', 0) < 85:
            break
        print('waiting for the card:', st); time.sleep(60)
    t0 = time.time()
    with gpulock.held('tat-walls', f'{name} {w}x{h} {a.spp}spp', int(min(45, minutes)), log=print):
        with open(os.path.join(out, 'husk.log'), 'w') as lg:
            code = subprocess.call(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=0x00004000)
    secs = time.time() - t0
    if code or not os.path.exists(exr):
        raise SystemExit(f'husk failed {code}: ' + open(os.path.join(out, 'husk.log'), errors='replace').read()[-3000:])
    v = view(eye, target, a.focal, w, h, YAW, crop)
    tm = render.develop(exr, os.path.join(out, 'frame.png'), a.master, a.light, depth_npy=os.path.join(out, 'depth.npy'), view=v)
    json.dump(dict(light=a.light, lod=a.lod, size=[w, h], spp=a.spp, crop=crop, seconds=round(secs, 1), pieces=items, yaw=YAW,
                   eye=eye, target=target, focal=a.focal, husk=cmd, develop=tm, command=' '.join(sys.argv)),
              open(os.path.join(out, 'settings.json'), 'w'), indent=1)
    print('done', out, round(secs), 's')


if __name__ == '__main__':
    main()
