"""A picture of the town through the stage tools' camera response.

    hython town_render.py --plan test_plan.json --camera test --light morning
                          [--size 1600x900] [--spp 96] [--crop x0,y0,size] [--label name]

Builds a small stage beside the frame: the sky (sky/sky.usd), the surfaces lane's sand
(surfaces/), the town (town/town.usd or --town), a stand-in ground (a plane falling as the
plan says, with 2 to 15 cm of sand relief, until tat-land makes the valley), the person 1.8 m
tall (life/scale/person.usd) at the plan's 'scale' place, and the plan's camera. Renders with
Karma XPU through husk, holding a place on the card (gpulock.py), then adds the air and the
camera response with the stage tools' own develop() (render.py). Writes renders/<date>-town-...
"""
import argparse
import datetime
import json
import math
import os
import subprocess
import sys
import time

MASTER = r'C:/Users/tilak/tatooine-master'
TOOLS = os.path.join(MASTER, 'town', 'work', 'stage-tools')
sys.path.insert(0, TOOLS)
import gpulock  # noqa: E402
import render  # noqa: E402

LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


def ground_y(plan, x, z):
    f = plan.get('ground', {}).get('fall', [0.0, 0.0])
    return f[0] * x + f[1] * z


def write_ground(path, plan, centre, half=(70.0, 60.0), step=0.2, seed=7):
    """The stand-in valley floor in the town's frame: the plan's fall plus sand relief."""
    import numpy as np
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    rng = np.random.default_rng(seed)
    nx, nz = int(2 * half[0] / step) + 1, int(2 * half[1] / step) + 1
    xs = centre[0] - half[0] + np.arange(nx) * step
    zs = centre[1] - half[1] + np.arange(nz) * step
    X, Z = np.meshgrid(xs, zs)
    # relief: a random field with a falling spectrum, 1 to 20 m waves, about 6 cm rms (ours)
    kx = np.fft.fftfreq(nx, step)[None, :]
    kz = np.fft.fftfreq(nz, step)[:, None]
    k = np.sqrt(kx ** 2 + kz ** 2)
    spec = np.where((k > 1 / 25.0) & (k < 1 / 0.8), k ** -1.6, 0.0)
    field = np.fft.ifft2(spec * np.exp(2j * np.pi * rng.random((nz, nx)))).real
    field *= 0.06 / field.std()
    Y = ground_y(plan, X, Z) + field
    P = np.stack([X, Y, -Z], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)[None, :]
    quads = np.stack([i, i + nx, i + nx + 1, i + 1], -1).reshape(-1, 4)
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.OverridePrim('/World')
    st.OverridePrim('/World/Town')
    m = UsdGeom.Mesh.Define(st, '/World/Town/Ground')
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray([4] * len(quads)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads.reshape(-1).astype(np.int32)))
    m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    pv = UsdGeom.PrimvarsAPI(m)
    pv.CreatePrimvar('karma:object:truedisplace', Sdf.ValueTypeNames.Int, UsdGeom.Tokens.constant).Set(1)
    pv.CreatePrimvar('karma:object:displacebound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(0.05)
    a, b, c = P[quads[0, 0]], P[quads[0, 1]], P[quads[0, 2]]
    if np.cross(b - a, c - b)[1] < 0:
        m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads[:, ::-1].reshape(-1).astype(np.int32)))
    rel = m.GetPrim().CreateRelationship('material:binding', False)
    rel.SetTargets([Sdf.Path('/World/Looks/wash_sand_rippled')])
    m.GetPrim().ApplyAPI('MaterialBindingAPI')
    st.GetRootLayer().Save()


def look_at(eye, target):
    """USD camera matrix rows (right, up, back, eye), y up."""
    import numpy as np
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    return r, u, -f, eye


def write_people_camera(path, plan, cam, origin, person_at):
    from pxr import Gf, Usd, UsdGeom
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.OverridePrim('/World')
    st.OverridePrim('/World/Town')
    if person_at:
        x, z, facing = person_at
        p = UsdGeom.Xform.Define(st, '/World/Town/Scale')
        p.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(x, ground_y(plan, x, z), -z))
        p.AddRotateYOp().Set(180.0 - facing)       # the model faces +z (south) at 180
        p.GetPrim().GetReferences().AddReference(os.path.join(MASTER, 'life', 'scale', 'person.usd').replace('\\', '/'))
    ex, ey, ez = cam['eye']
    lx, ly, lz = cam['look']
    eye = (origin[0] + ex, ground_y(plan, ex, ez) + ey, -origin[1] - ez)
    tgt = (origin[0] + lx, ground_y(plan, lx, lz) + ly, -origin[1] - lz)
    r, u, b, e = look_at(eye, tgt)
    c = UsdGeom.Camera.Define(st, f"/World/Cameras/{cam['name']}")
    c.CreateFocalLengthAttr(float(cam['mm']))
    c.CreateHorizontalApertureAttr(36.0)
    c.CreateVerticalApertureAttr(20.25)
    c.CreateClippingRangeAttr(Gf.Vec2f(0.05, 200000))
    m = Gf.Matrix4d(r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, b[0], b[1], b[2], 0, e[0], e[1], e[2], 1)
    c.AddTransformOp().Set(m)
    st.GetRootLayer().Save()
    return eye, tgt


def view_for(eye, tgt, mm, width, height, crop, cam_height):
    import numpy as np
    r, u, b, e = look_at(eye, tgt)
    f = -b
    tx = 18.0 / mm
    ty = tx * height / width
    x0, y0, x1, y1 = 0.0, 0.0, 1.0, 1.0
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
    return dict(dirs=d, cos=d @ f, height=cam_height, eye=np.asarray(e))


def top_layer(stage_rel, shot, setting, width, height, crop=None):
    """The stage tools' top layer (render.py) with its two 'Render' prims made one: USD 26.05
    refuses a def and an over of the same prim in one file."""
    text = render.top_layer(stage_rel, shot, setting, width, height, crop)
    head, rest = text.split('def Scope "Render"', 1)
    settings, product = rest.split('over "Render"', 1)
    inner = product.strip()[1:].strip()            # after the first '{'
    inner = inner[len('over "frame"'):].strip()[1:]   # the body of over "frame"
    inner = inner.rsplit('}', 2)[0]                # drop the closing braces of frame and Render
    body = settings.strip()[1:].strip()            # '{' def RenderSettings "frame" {...} '}'
    body = body.rsplit('}', 2)[0]                  # open the RenderSettings
    return head + 'def Scope "Render"\n{\n    ' + body.strip() + '\n' + inner + '    }\n}\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', default=os.path.join(MASTER, 'town', 'plan.json'))
    ap.add_argument('--town', default=os.path.join(MASTER, 'town', 'town.usd'))
    ap.add_argument('--camera', default='street')
    ap.add_argument('--light', default='morning')
    ap.add_argument('--size', default='1600x900')
    ap.add_argument('--spp', type=int, default=96)
    ap.add_argument('--crop', default=None)
    ap.add_argument('--label', default='')
    ap.add_argument('--no-person', action='store_true')
    ap.add_argument('--minutes', type=float, default=10)
    a = ap.parse_args()
    plan = json.load(open(a.plan, encoding='utf-8'))
    cam = next(c for c in plan['cameras'] if c['name'] == a.camera)
    origin = plan.get('origin', {}).get('region', [0.0, 0.0])
    w, h = [int(v) for v in a.size.lower().split('x')]
    crop = tuple(float(v) for v in a.crop.split(',')) if a.crop else None

    name = f"{datetime.date.today().isoformat()}-town-{a.camera}-{a.light}" + (f'-{a.label}' if a.label else '')
    out = os.path.join(MASTER, 'renders', name)
    os.makedirs(out, exist_ok=True)
    ex, ez = cam['eye'][0], cam['eye'][2]
    lx, lz = cam['look'][0], cam['look'][2]
    gpath = os.path.join(out, 'ground.usdc')
    write_ground(gpath, plan, ((ex + lx) / 2, (ez + lz) / 2))
    person = None
    if not a.no_person:
        pl = next((p for p in plan.get('places', []) if p['name'] in ('scale', 'person')), None)
        if pl:
            person = (pl['at'][0], pl['at'][1], pl.get('facing', 180))
        else:
            # 6 m in front of the camera, a little to the side
            dx, dz = lx - ex, lz - ez
            L = math.hypot(dx, dz)
            person = (ex + dx / L * 9 + dz / L * 1.5, ez + dz / L * 9 - dx / L * 1.5, 180)
    pc = os.path.join(out, 'people_camera.usda')
    eye, tgt = write_people_camera(pc, plan, cam, origin, person)
    surfaces = os.path.join(MASTER, 'surfaces', 'surfaces.usd')
    if not os.path.exists(surfaces):
        surfaces = os.path.join(MASTER, 'surfaces', 'surfaces.usda')
    layers = [pc, os.path.join(MASTER, 'sky', 'sky.usd'), a.town, gpath, surfaces]
    subs = ',\n        '.join('@' + os.path.relpath(p, out).replace('\\', '/') + '@' for p in layers)
    with open(os.path.join(out, 'stage.usda'), 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n        ' + subs + '\n    ]\n)\n')
    with open(os.path.join(out, 'render.usda'), 'w', newline='\n') as f:
        f.write(top_layer('stage.usda', a.camera, a.light, w, h, crop))
    cmd = [os.path.join(render.HOUDINI_BIN, 'husk.exe'), '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame',
           '--pixel-samples', str(a.spp), '--frame', '1', '--frame-count', '1',
           '--output', os.path.join(out, 'frame.exr'), '--verbose', '2', '--make-output-path', 'render.usda']
    env = dict(os.environ, HOUDINI_MAXTHREADS='4', OMP_NUM_THREADS='4', OPENBLAS_NUM_THREADS='4', KARMA_XPU_DISABLE_EMBREE_DEVICE='1')
    render.wait_until_ready(LOG)
    t0 = time.time()
    with gpulock.held('tat-town', f'{name} {w}x{h} {a.spp}spp', int(a.minutes), log=LOG):
        with open(os.path.join(out, 'husk.log'), 'w') as lg:
            code = subprocess.call(cmd, cwd=out, stdout=lg, stderr=subprocess.STDOUT, env=env, creationflags=0x00004000 if os.name == 'nt' else 0)
    secs = time.time() - t0
    exr = os.path.join(out, 'frame.exr')
    if code != 0 or not os.path.exists(exr):
        raise SystemExit(f'husk failed ({code}) after {secs:.0f}s:\n' + open(os.path.join(out, 'husk.log'), errors='replace').read()[-3000:])
    LOG(f'rendered in {secs:.0f}s')
    view = view_for(eye, tgt, cam['mm'], w, h, crop, float(cam['eye'][1]))
    tm = render.develop(exr, os.path.join(out, 'frame.png'), MASTER, a.light, depth_npy=os.path.join(out, 'depth.npy'), view=view)
    with open(os.path.join(out, 'settings.json'), 'w') as f:
        json.dump(dict(camera=cam, light=a.light, width=w, height=h, crop=crop, spp=a.spp, seconds=round(secs, 1), husk=cmd,
                       layers=[os.path.relpath(p, out).replace('\\', '/') for p in layers], develop=tm, person=person,
                       made=datetime.datetime.now().isoformat(timespec='seconds')), f, indent=1)
    LOG(os.path.join(out, 'frame.png'))


if __name__ == '__main__':
    main()
