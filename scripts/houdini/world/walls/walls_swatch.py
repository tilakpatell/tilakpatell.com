"""One kit piece alone in full sun beside an 18% grey card: does its colour reach the render?

    hython walls_swatch.py rock_face_01 [--lod near] [--light noon] [--size 480x270] [--spp 64]

The piece faces south (+z in USD), the noon suns stand south at 60 degrees, the camera looks
north at its front. A flat card of albedo 0.18 stands beside it, facing the same way. In the
linear frame, rock albedo = 0.18 x rock pixel / card pixel (per channel; both are lit alike).
That is set beside the mean of the piece's own albedo map, linearised from sRGB. The frame also
goes through tat-weather's camera (render.develop) for a look. Run it inside one queue place.
Out: walls/work/swatch/<piece>-<lod>-<light>/ (frame.exr, frame.png, frame.jpg, swatch.json).
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np

MASTER = r'C:\Users\tilak\tatooine-master'
TOOLS = os.path.join(MASTER, 'walls', 'work', 'frames-tools', 'scripts', 'houdini', 'world', 'stage')
HOUDINI_BIN = r'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin'


def albedo_mean(path):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(path)
    im.draft('RGB', (1024, 1024))
    a = np.asarray(im.convert('RGB').resize((512, 512)), dtype=np.float64) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return lin.reshape(-1, 3).mean(0)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('piece')
    ap.add_argument('--lod', default=None)
    ap.add_argument('--light', default='noon')
    ap.add_argument('--size', default='480x270')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--master', default=MASTER)
    ap.add_argument('--no-normal', action='store_true', help='leave the normal map out (to test it)')
    a = ap.parse_args(argv)
    sys.path.insert(0, TOOLS)
    import render
    from frame import look_at

    kit = os.path.join(a.master, 'walls', 'kit', a.piece)
    cur = json.load(open(os.path.join(kit, 'current.json')))
    ver = cur['version']
    vdir = os.path.join(kit, ver)
    piece_file = os.path.join(vdir, 'piece.usd' if os.path.exists(os.path.join(vdir, 'piece.usd')) else 'piece.usda')
    long_piece = os.path.exists(os.path.join(vdir, 'mid.usdc'))
    lod = a.lod or ('mid' if long_piece else 'near')
    look = 'rock_mid' if long_piece else lod
    meta = json.load(open(os.path.join(vdir, 'meta.json')))
    if long_piece:
        (x0, y0, z0), (x1, y1, z1) = meta['bounds_mid']
        tex = os.path.join(vdir, 'textures', 'albedo_2k.jpg')
    else:
        (x0, y0, z0), (x1, y1, z1) = meta['boundsNear']
        tex = os.path.join(vdir, 'textures', 'albedo_4k.jpg')
    width, height = [int(v) for v in a.size.split('x')]
    W, H = x1 - x0, y1 - y0
    card = max(0.5, 0.12 * H)
    focal = 35.0
    dist = max(W + 2.5 * card, H * 16 / 9) * focal / 36.0 * 1.15
    cx = (x0 + x1) / 2 - card
    eye = (cx, (y0 + y1) / 2, z1 + dist)
    target = (cx, (y0 + y1) / 2, 0.0)
    m = look_at(eye, target)
    rows = ', '.join('(' + ', '.join(f'{v:.6f}' for v in row) + ')' for row in m)
    out = os.path.join(a.master, 'walls', 'work', 'swatch', f'{a.piece}-{lod}-{a.light}' + ('-nonormal' if a.no_normal else ''))
    os.makedirs(out, exist_ok=True)
    rel = lambda p: os.path.relpath(p, out).replace('\\', '/')
    card_x = x0 - card * 1.2
    disp_block = (f'        over "Looks"\n        {{\n            over "{look}"\n            {{\n'
                  '                token outputs:mtlx:displacement.connect = None\n'
                  + ('                over "surface"\n                {\n                    float3 inputs:normal.connect = None\n                }\n' if a.no_normal else '')
                  + '            }\n        }\n'
                  + ('' if long_piece else '        over "rock"\n        {\n            int primvars:karma:object:truedisplace = 0\n        }\n'))
    stage = f'''#usda 1.0
(
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Y"
    subLayers = [@{rel(os.path.join(a.master, 'sky', 'sky.usd'))}@]
)

def Xform "World"
{{
    def Scope "Cameras"
    {{
        def Camera "swatch"
        {{
            float focalLength = {focal}
            float horizontalAperture = 36
            float verticalAperture = {36 * height / width:.4f}
            float2 clippingRange = (0.1, 100000)
            matrix4d xformOp:transform = ({rows})
            uniform token[] xformOpOrder = ["xformOp:transform"]
        }}
    }}
    def Xform "Swatch"
    {{
        def Xform "piece" (
            prepend references = @{rel(piece_file)}@
            variants = {{ string lod = "{lod}" }}
        )
        {{
{disp_block}        }}
        def Mesh "card" (
            prepend apiSchemas = ["MaterialBindingAPI"]
        )
        {{
            int[] faceVertexCounts = [4]
            int[] faceVertexIndices = [0, 1, 2, 3]
            point3f[] points = [({card_x - card:.3f}, {y0 + 0.2 * H:.3f}, {z1:.3f}), ({card_x:.3f}, {y0 + 0.2 * H:.3f}, {z1:.3f}), ({card_x:.3f}, {y0 + 0.2 * H + card:.3f}, {z1:.3f}), ({card_x - card:.3f}, {y0 + 0.2 * H + card:.3f}, {z1:.3f})]
            normal3f[] normals = [(0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 1)] (interpolation = "vertex")
            rel material:binding = </World/Swatch/grey>
        }}
        def Material "grey"
        {{
            token outputs:mtlx:surface.connect = </World/Swatch/grey/surface.outputs:out>
            def Shader "surface"
            {{
                uniform token info:id = "ND_standard_surface_surfaceshader"
                float inputs:base = 1
                color3f inputs:base_color = (0.18, 0.18, 0.18)
                float inputs:specular = 0
                token outputs:out
            }}
        }}
    }}
}}
'''
    with open(os.path.join(out, 'stage.usda'), 'w', newline='\n') as f:
        f.write(stage)
    top = render.top_layer('stage.usda', 'swatch', a.light, width, height)
    with open(os.path.join(out, 'render.usda'), 'w', newline='\n') as f:
        f.write(top)
    exr = os.path.join(out, 'frame.exr')
    env = dict(os.environ, HOUDINI_MAXTHREADS='4', OMP_NUM_THREADS='4', KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    cmd = [os.path.join(HOUDINI_BIN, 'husk.exe'), '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame',
           '--pixel-samples', str(a.spp), '--frame', '1', '--frame-count', '1', '--output', exr, '--verbose', '2',
           '--make-output-path', 'render.usda']
    with open(os.path.join(out, 'husk.log'), 'w') as lg:
        code = subprocess.call(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=0x00004000)
    if code or not os.path.exists(exr):
        raise SystemExit(f'husk failed {code}: ' + open(os.path.join(out, 'husk.log'), errors='replace').read()[-1500:])

    import OpenImageIO as oiio
    px = oiio.ImageBuf(exr).get_pixels(oiio.FLOAT)[..., :3].astype(np.float64)

    # project the card's and the rock's rectangles into the frame
    f = np.array(target) - np.array(eye)
    f /= np.linalg.norm(f)
    tx = 18.0 / focal

    def to_px(x, y, z):
        d = np.array([x, y, z]) - np.array(eye)
        depth = d @ f
        u = (d[0] / depth) / tx
        v = (d[1] / depth) / (tx * height / width)
        return int((u + 1) / 2 * width), int((1 - v) / 2 * height)

    ca, cb = to_px(card_x - card * 0.8, y0 + 0.2 * H + card * 0.8, z1), to_px(card_x - card * 0.2, y0 + 0.2 * H + card * 0.2, z1)
    rr = (meta.get('frame', {}).get('rock_rect_xy') if long_piece else None)
    if rr is None:
        nj = json.load(open(os.path.join(a.master, 'walls', 'kit', 'near.json')))['pieces'].get(a.piece, {}).get('rockRectM')
        rr = [nj['x0'], nj['x1'], nj['y0'], nj['y1']] if nj else [x0, x1, y0, y1]
    ra, rb = to_px(rr[0], rr[3], 0), to_px(rr[1], rr[2], 0)
    cpx = px[ca[1]:cb[1], ca[0]:cb[0]].reshape(-1, 3)
    rpx = px[ra[1]:rb[1], max(ra[0], 0):min(rb[0], width)].reshape(-1, 3)
    card_lin = np.median(cpx, 0)
    rock_med = np.median(rpx, 0)
    rock_mean = rpx.mean(0)
    est = 0.18 * rock_mean / np.maximum(card_lin, 1e-9)
    want = albedo_mean(tex)
    tm = render.develop(exr, os.path.join(out, 'frame.png'), a.master, a.light)
    from PIL import Image
    Image.open(os.path.join(out, 'frame.png')).convert('RGB').save(os.path.join(out, 'frame.jpg'), quality=92)
    res = dict(piece=a.piece, version=ver, lod=lod, light=a.light, card=card_lin.round(5).tolist(), rockMean=rock_mean.round(5).tolist(),
               rockMedian=rock_med.round(5).tolist(), rockAlbedoFromRender=est.round(3).tolist(), albedoMapMean=want.round(3).tolist(),
               ratio=(est / want).round(3).tolist(), cardPx=[ca, cb], rockPx=[ra, rb], develop=tm, texture=os.path.relpath(tex, a.master))
    json.dump(res, open(os.path.join(out, 'swatch.json'), 'w'), indent=1)
    print(json.dumps({k: res[k] for k in ('piece', 'lod', 'rockAlbedoFromRender', 'albedoMapMean', 'ratio', 'card')}))


if __name__ == '__main__':
    main()
