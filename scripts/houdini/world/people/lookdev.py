"""A person beside the grey scale figure on open sand, under a published sky rig (hython).

    hython scripts/houdini/world/people/lookdev.py --person models/person_farmer/person_farmer.usd \
        --out renders/<date>-people-farmer-lookdev [--setting morning] [--size 960x540] [--spp 64] [--sky sky/v003]

--person takes a comma list, shown side by side 1.5 m apart; <file>@<frame> shows an animated file at that frame.

Writes <out>/{stage.usda, frame.exr, frame.png, frame.jpg, settings.json} under the master folder. The camera
stands 5.5 m off at 1.1 m, turned so the setting's suns fall 40 degrees to one side of it; both figures face
it. The frame is developed by tat-weather's camera.develop_frame (sky/camera.py) on the setting's suns.json.
Run husk through C:/houdini-space/tools/take_place.py; this script only writes and develops.
"""
import argparse
import json
import math
import os
import subprocess
import sys
import time

from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdShade, Vt

HERE = os.path.dirname(os.path.abspath(__file__))
HUSK = r'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe'


def sun_toward(rig, setting):
    st = Usd.Stage.Open(rig)
    dirs = []
    for p in st.Traverse():
        if p.IsA(UsdLux.DistantLight):
            m = UsdGeom.Xformable(p).ComputeLocalToWorldTransform(Usd.TimeCode.Default())
            d = m.TransformDir(Gf.Vec3d(0, 0, -1))
            dirs.append(-d.GetNormalized())
    s = sum(dirs, Gf.Vec3d(0, 0, 0))
    return s.GetNormalized()


def ground(stage, path, r=60.0, n=96):
    mesh = UsdGeom.Mesh.Define(stage, path)
    pts = [Gf.Vec3f(0, 0, 0)] + [Gf.Vec3f(r * math.cos(2 * math.pi * i / n), 0, -r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    mesh.CreatePointsAttr(pts)
    mesh.CreateFaceVertexCountsAttr([3] * n)
    mesh.CreateFaceVertexIndicesAttr([v for i in range(n) for v in (0, 1 + i, 1 + (i + 1) % n)])
    mesh.CreateExtentAttr([Gf.Vec3f(-r, 0, -r), Gf.Vec3f(r, 0, r)])
    mat = UsdShade.Material.Define(stage, path + '_mat')
    sh = UsdShade.Shader.Define(stage, path + '_mat/surface')
    sh.CreateIdAttr('UsdPreviewSurface')
    # the Tatooine sand albedo of tat-surfaces (21:20 UTC: sand 0.48/0.32/0.19)
    sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0.48, 0.32, 0.19))
    sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.92)
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--person', required=True)
    ap.add_argument('--grey', default='life/scale/figure_neutral/v001/figure_neutral.usd')
    ap.add_argument('--out', required=True)
    ap.add_argument('--setting', default='morning')
    ap.add_argument('--sky', default='sky/v003')
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--develop-only', action='store_true')
    a = ap.parse_args()
    m = a.master
    out = os.path.join(m, a.out)
    os.makedirs(out, exist_ok=True)
    w, h = map(int, a.size.split('x'))
    rig = os.path.join(m, a.sky, 'rigs', f'{a.setting}.usda')
    s = sun_toward(rig, a.setting)
    sh = Gf.Vec3d(s[0], 0, s[2]).GetNormalized()
    t = math.radians(40)
    c = Gf.Vec3d(sh[0] * math.cos(t) + sh[2] * math.sin(t), 0, -sh[0] * math.sin(t) + sh[2] * math.cos(t))
    face = math.degrees(math.atan2(c[0], c[2]))
    side = Gf.Vec3d(c[2], 0, -c[0])

    path = os.path.join(out, 'stage.usda')
    if not a.develop_only:
        st = Usd.Stage.CreateNew(path)
        st.SetMetadata('metersPerUnit', 1)
        UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
        st.GetRootLayer().subLayerPaths.append(os.path.relpath(rig, out).replace('\\', '/'))
        UsdGeom.Xform.Define(st, '/World')
        ground(st, '/World/Ground')
        figures = [('grey', a.grey, None)]
        for i, p in enumerate(a.person.split(',')):
            ref, _, frame = p.partition('@')
            figures.append(('person' if i == 0 else f'person{i}', ref, float(frame) if frame else None))
        n = len(figures)
        for i, (name, ref, frame) in enumerate(figures):
            x = UsdGeom.Xform.Define(st, f'/World/{name}')
            x.AddTranslateOp().Set(Gf.Vec3d(side * ((i - (n - 1) / 2) * 1.5)))
            x.AddRotateYOp().Set(face)
            # into a child, so the figure's own root transform is kept (as life/scale/stand_*.usda do);
            # name@frame shows an animated file at that frame (husk renders time code 1)
            offset = Sdf.LayerOffset(1 - frame) if frame is not None else Sdf.LayerOffset()
            UsdGeom.Xform.Define(st, f'/World/{name}/figure').GetPrim().GetReferences().AddReference(
                os.path.relpath(os.path.join(m, ref), out).replace('\\', '/'), offset)
        cam = UsdGeom.Camera.Define(st, '/World/cam')
        eye = Gf.Vec3d(c * max(5.5, 2.1 * n)) + Gf.Vec3d(0, 1.1, 0)
        look = Gf.Matrix4d().SetLookAt(eye, Gf.Vec3d(0, 0.92, 0), Gf.Vec3d(0, 1, 0)).GetInverse()
        cam.AddTransformOp().Set(look)
        cam.CreateFocalLengthAttr(50)
        cam.CreateHorizontalApertureAttr(36)
        cam.CreateVerticalApertureAttr(36 * h / w)
        cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 10000))
        st.GetRootLayer().customLayerData = dict(madeBy='scripts/houdini/world/people/lookdev.py', setting=a.setting, sky=a.sky)
        st.GetRootLayer().Save()
        with open(os.path.join(out, 'render.usda'), 'w') as f:
            f.write(f'''#usda 1.0
(
    subLayers = [@stage.usda@]
)

def Scope "Render"
{{
    def RenderSettings "frame"
    {{
        rel camera = </World/cam>
        int2 resolution = ({w}, {h})
        int karma:global:diffuselimit = 4
        int karma:global:reflectlimit = 6
        float karma:global:colorlimit = 1000
        rel products = </Render/frame/product>
        def RenderProduct "product"
        {{
            rel orderedVars = [</Render/frame/vars/C>]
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
        }}
    }}
}}
''')
        cmd = [HUSK, '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame', '--pixel-samples', str(a.spp),
               '--frame', '1', '--frame-count', '1', '--output', os.path.join(out, 'frame.exr'), '--make-output-path',
               os.path.join(out, 'render.usda')]
        t0 = time.time()
        r = subprocess.run(cmd, cwd=out, capture_output=True, text=True)
        open(os.path.join(out, 'husk.log'), 'w').write(r.stdout + r.stderr)
        if r.returncode:
            raise SystemExit(f'husk failed {r.returncode}: {r.stderr[-800:]}')
        secs = time.time() - t0
    else:
        secs = None

    import numpy as np
    import OpenImageIO as oiio
    from PIL import Image
    sys.path.insert(0, os.path.join(HERE, '..', 'sky'))
    import camera  # tat-weather's camera response (claude/tatooine-weather-2)
    rig_meta = Usd.Stage.Open(rig).GetRootLayer().customLayerData
    px = oiio.ImageBuf(os.path.join(out, 'frame.exr')).get_pixels(oiio.FLOAT)[..., :3] / float(rig_meta['renderScale'])
    suns = json.load(open(os.path.join(m, a.sky, a.setting, 'suns.json')))
    pic, dev = camera.develop_frame(px, suns, lit=1.0)
    im = Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(out, 'frame.png'))
    im.save(os.path.join(out, 'frame.jpg'), quality=92)
    json.dump(dict(person=a.person, grey=a.grey, setting=a.setting, sky=a.sky, size=[w, h], spp=a.spp, seconds=secs,
                   develop={k: (float(v) if isinstance(v, (int, float, np.floating)) else str(v)) for k, v in dev.items()},
                   made=time.strftime('%Y-%m-%dT%H:%M:%S')), open(os.path.join(out, 'settings.json'), 'w'), indent=1)
    print('wrote', os.path.join(out, 'frame.png'))


if __name__ == '__main__':
    main()
