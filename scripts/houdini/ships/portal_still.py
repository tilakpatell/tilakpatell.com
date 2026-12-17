"""A Karma still of the portal's baked goo, as a surface, at its true size, beside a figure of known size.

The bake (portal_swirl.py) is a flipbook of a sheet of glowing goo turning down a plughole: per frame its
relief, its thickness and its glow. This takes one frame of it, at the door's size in metres, and draws it
as a real surface: a sheet whose height is its thickness, wet (a clear coat, the index of slime), its glow
its own light, in the same palette the game's shader gives it (src/lib/three/portalSwirl.js), with a 1.8 m
figure standing before it lit only by the goo and a far sun. It is the liquid's look judged on its own,
beside a photograph of a real one, before it is built into the player.

  hython scripts/houdini/ships/portal_still.py --bake C:/houdini-ships/portals/bake-v1 --frame 0
      --door 9 --sheet 0.35 --out C:/houdini-ships/portals/still/s0 [--w 1920 --h 1080 --spp 128]

  --door   the door's width in metres (the cruiser's, 6 m long, goes through one of about 9)
  --sheet  the goo's thickest, in metres (its folds and the drops' size are this, whatever the door)
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
import hou
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--bake', required=True)
ap.add_argument('--frame', type=int, default=0)
ap.add_argument('--size', type=int, default=512)
ap.add_argument('--door', type=float, default=9.0)
ap.add_argument('--sheet', type=float, default=0.35)
ap.add_argument('--funnel', type=float, default=0.9)  # how far the middle sinks, in metres (the plughole)
ap.add_argument('--glow', type=float, default=6.0)  # the goo's light, as emission
ap.add_argument('--out', required=True)
ap.add_argument('--w', type=int, default=1920)
ap.add_argument('--h', type=int, default=1080)
ap.add_argument('--spp', type=int, default=128)
ap.add_argument('--engine', default='xpu')
a = ap.parse_args()

t0 = time.time()
meta = json.load(open(os.path.join(a.bake, 'swirl.json')))
HALF = meta['half']
cols, rows = meta['cols'], meta['rows']
atlas = np.asarray(Image.open(os.path.join(a.bake, f'swirl-{a.size}.png')).convert('RGB'), dtype=np.float32) / 255.0
cw = atlas.shape[1] // cols
ch = atlas.shape[0] // rows
fx, fy = a.frame % cols, a.frame // cols  # (frame 0 the image's top left: portalSwirl.js's cellOf)
cell = atlas[fy * ch:(fy + 1) * ch, fx * cw:(fx + 1) * cw]
relief, thick, glow = cell[..., 0], cell[..., 1], cell[..., 2]
n = cell.shape[0]

R = a.door / 2.0  # the lip's radius, m
SPAN = 2 * HALF * R  # the bake's square, m

# the sheet: height its thickness, the middle sunk down the hole; its light the game's palette
ys, xs = np.mgrid[0:n, 0:n].astype(np.float32)
u = (xs + 0.5) / n
v = 1.0 - (ys + 0.5) / n
px = (u - 0.5) * SPAN
py = (v - 0.5) * SPAN
r = np.hypot(px, py) / R  # 0 at the eye, 1 at the lip


def smooth(e0, e1, x):
    k = np.clip((x - e0) / (e1 - e0), 0, 1)
    return k * k * (3 - 2 * k)


fall = 1 - smooth(0.12, 1.0, r)
pz = thick * a.sheet + relief * a.sheet * 0.25 - a.funnel * (1 - smooth(0.0, 1.05, r)) ** 2
heat = thick * (0.22 + 0.75 * glow + 1.25 * fall)
cool = np.array([0.012, 0.16, 0.02])
warm = np.array([0.13, 1.0, 0.09])
hot = np.array([0.72, 1.0, 0.42])
k1 = smooth(0.0, 0.45, heat)[..., None]
k2 = smooth(0.45, 1.5, heat)[..., None]
c = (cool * (1 - k1) + warm * k1) * (1 - k2) + hot * k2
light = c * (0.02 + 1.1 * heat)[..., None]
light += np.array([0.8, 1.0, 0.58]) * np.exp(-(r / 0.06) ** 2)[..., None] * 3.0
cover = np.maximum((r < 0.92).astype(np.float32), smooth(0.02, 0.22, thick))

work = os.path.dirname(os.path.abspath(a.out))
os.makedirs(work, exist_ok=True)
npz = a.out + '-sheet.npz'
np.savez(npz, P=np.stack([px, py, pz], -1).reshape(-1, 3), Cd=light.reshape(-1, 3), cover=cover.reshape(-1), n=n)
print(f'sheet {n}x{n}, door {a.door} m, span {SPAN:.2f} m, a texel {SPAN / n * 100:.1f} cm, sheet {a.sheet} m', flush=True)

# ── SOPs: the sheet, built from the arrays; the figure
obj = hou.node('/obj')
geo = obj.createNode('geo', 'goo')
grid = geo.createNode('grid', 'g')
grid.parm('type').set('poly')
grid.parm('orient').set('xy')
grid.parm('sizex').set(SPAN)
grid.parm('sizey').set(SPAN)
grid.parm('rows').set(n)
grid.parm('cols').set(n)
py_sop = geo.createNode('python', 'sheet')
py_sop.setInput(0, grid)
py_sop.parm('python').set(f"""
import numpy as np
geo = hou.pwd().geometry()
d = np.load(r'{npz}')
n = int(d['n'])
P = np.array(geo.pointFloatAttribValues('P'), dtype=np.float32).reshape(-1, 3)
span = {SPAN!r}
ix = np.clip(np.round((P[:, 0] / span + 0.5) * n - 0.5), 0, n - 1).astype(int)
iy = np.clip(np.round((0.5 - P[:, 1] / span) * n - 0.5), 0, n - 1).astype(int)
i = iy * n + ix
P[:, 2] = d['P'][i, 2]
geo.setPointFloatAttribValues('P', P.reshape(-1).tolist())
geo.addAttrib(hou.attribType.Point, 'Cd', (0.0, 0.0, 0.0))
geo.setPointFloatAttribValues('Cd', d['Cd'][i].astype(np.float32).reshape(-1).tolist())
geo.addAttrib(hou.attribType.Point, 'cover', 0.0)
geo.setPointFloatAttribValues('cover', d['cover'][i].astype(np.float32).tolist())
""")
blast = geo.createNode('blast', 'bare')
blast.setInput(0, py_sop)
blast.parm('group').set('@cover<0.5')
blast.parm('grouptype').set('points')
nrm = geo.createNode('normal', 'N')
nrm.setInput(0, blast)
out = geo.createNode('null', 'OUT')
out.setInput(0, nrm)
out.setDisplayFlag(True)
out.setRenderFlag(True)

fig = obj.createNode('geo', 'figure')  # a person, 1.8 m: a capsule of a body and a head
body = fig.createNode('tube', 'body')
body.parm('type').set('poly')
body.parm('rad1').set(0.2)
body.parm('rad2').set(0.17)
body.parm('height').set(1.5)
body.parm('ty').set(0.75)
body.parm('cap').set(1)
head = fig.createNode('sphere', 'head')
head.parm('type').set('polymesh')
head.parm('scale').set(0.12)
head.parm('ty').set(1.68)
merge = fig.createNode('merge', 'm')
merge.setInput(0, body)
merge.setInput(1, head)
fnull = fig.createNode('null', 'OUT')
fnull.setInput(0, merge)
fnull.setDisplayFlag(True)
fnull.setRenderFlag(True)

# ── LOPs
st = hou.node('/stage')
imp = st.createNode('sopimport', 'goo')
imp.parm('soppath').set(out.path())
imp.parm('primpath').set('/goo')
imp2 = st.createNode('sopimport', 'figure')
imp2.parm('soppath').set(fnull.path())
imp2.parm('primpath').set('/figure')
imp2.setInput(0, imp)
# the figure stands a little before the door and off to its side, on the door's own floor line
xf = st.createNode('xform', 'stand')
xf.setInput(0, imp2)
xf.parm('primpattern').set('/figure')
xf.parm('tx').set(-R * 0.62)
xf.parm('ty').set(-R)
xf.parm('tz').set(2.2)

lib = st.createNode('materiallibrary', 'mats')
lib.setInput(0, xf)


def node(t, nm, **parms):
    m = lib.createNode(t, nm)
    for k, v in parms.items():
        p = m.parm(k)
        if p is None:
            print(f'(no parm {k} on {t})', flush=True)
            continue
        p.set(v)
    return m


def setc(m, base, rgb):
    for c, val in zip('rgb', rgb):
        p = m.parm(f'{base}{c}')
        if p is not None:
            p.set(val)


goo = node('mtlxstandard_surface', 'goo_mat', base=0.55, specular=1.0, specular_roughness=0.05, specular_IOR=1.34, coat=0.6, coat_roughness=0.02,
           transmission=0.35, emission=a.glow)
setc(goo, 'base_color', (0.02, 0.07, 0.02))
setc(goo, 'transmission_color', (0.25, 1.0, 0.3))
cd = node('mtlxgeompropvalue', 'goo_Cd', signature='color3', geomprop='Cd')
goo.setNamedInput('emission_color', cd, 'out')
skin = node('mtlxstandard_surface', 'figure_mat', base=0.8, specular_roughness=0.5)
setc(skin, 'base_color', (0.5, 0.5, 0.5))
asg = st.createNode('assignmaterial', 'assign')
asg.setInput(0, lib)
asg.parm('nummaterials').set(2)
asg.parm('primpattern1').set('/goo')
asg.parm('matspecpath1').set('/materials/goo_mat')
asg.parm('primpattern2').set('/figure')
asg.parm('matspecpath2').set('/materials/figure_mat')
lib.parm('matpathprefix').set('/materials/') if lib.parm('matpathprefix') else None

sun = st.createNode('distantlight::2.0', 'sun')
sun.setInput(0, asg)
sun.parm('rx').set(-28)
sun.parm('ry').set(-40)
sun.parm('xn__inputsintensity_i0a').set(1.2)
sun.parm('xn__inputsangle_zta').set(0.53)
dome = st.createNode('domelight::2.0', 'space')
dome.setInput(0, sun)
dome.parm('xn__inputsintensity_i0a').set(0.015)

cam = st.createNode('camera', 'cam')
cam.setInput(0, dome)
dist = a.door * 1.55
ang = math.radians(22)
cam.parm('tx').set(math.sin(ang) * dist)
cam.parm('ty').set(-R * 0.25)
cam.parm('tz').set(math.cos(ang) * dist)
cam.parm('lookatenable').set(1)
cam.parm('lookatpositionx').set(-R * 0.15)
cam.parm('lookatpositiony').set(-R * 0.1)
cam.parm('lookatpositionz').set(0)
cam.parm('focalLength').set(35)
cam.parm('horizontalAperture').set(36.0)
cam.parm('verticalAperture').set(36.0 * a.h / a.w)
cam.parm('clippingRange1').set(0.05)
cam.parm('clippingRange2').set(1000)

k = st.createNode('karma', 'render')
k.setInput(0, cam)
pic = a.out + '.exr'
k.parm('picture').set(pic)
k.parm('camera').set('/cameras/cam')
k.parm('resolutionx').set(a.w)
k.parm('resolutiony').set(a.h)
k.parm('samplesperpixel').set(a.spp)
if k.parm('engine') is not None:
    k.parm('engine').set(a.engine)
for nm, val in (('denoiser', 'oidn'),):
    if k.parm(nm) is not None:
        try:
            k.parm(nm).set(val)
        except hou.Error:
            pass
hou.hipFile.save(a.out + '.hip')
print(f'scene built in {time.time() - t0:.0f}s; rendering {a.w}x{a.h} at {a.spp} spp on {a.engine}', flush=True)
t1 = time.time()
k.parm('execute').pressButton()
print(f'rendered in {time.time() - t1:.0f}s -> {pic}', flush=True)
json.dump({'door_m': a.door, 'radius_m': R, 'span_m': SPAN, 'texel_cm': SPAN / n * 100, 'sheet_m': a.sheet, 'funnel_m': a.funnel,
           'figure_m': 1.8, 'frame': a.frame, 'bake': os.path.abspath(a.bake)}, open(a.out + '.json', 'w'), indent=1)
