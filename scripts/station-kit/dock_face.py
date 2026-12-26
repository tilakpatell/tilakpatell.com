# A hangar mouth's docking face (#3001, 7799442933, B): the freighter's (a 50 by 16 m
# mouth in a face 62 by 26 m and 6 m deep) or the fighter's (24 by 8 in 32 by 14),
# the sizes src/data/stationSizes.js's MOUTH and stationKitSizes.js's PART state.
# The face steps in three times to the mouth: an outer rim of bolted plates, a
# second rim, and the lip a ship crosses, banded black and yellow, with guide lamps
# along its sill and sides, fenders on the sill, a pipe run over the top and four
# mounting pads. Nothing stands inside the mouth's clear 50 by 16.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/dock_face.py -- <freighter|fighter> <out dir> [map size] [samples] [scans dir]
#   (map size 0 builds the two models only, and saves them to look at)
#
# Origin: the middle of its mounting face (the back, where it meets the hull),
# which is the middle of the mouth; it looks out down +Z (glTF), and all of it,
# pipes and pads included, lies within 6 m of the hull (in Blender: out is −Y).
# The frame's own front is 0.65 m behind that, so the pipe run over the top and
# the pads stand proud of it within the 6 m. Writes <out>/dock-<kind>{.hq,,.lo}.glb, its PNG maps and a .blend.

import bpy, math, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_lib as K

argv = sys.argv[sys.argv.index('--') + 1:]
KIND = argv[0]
OUT = os.path.abspath(argv[1])
SIZE = int(argv[2]) if len(argv) > 2 else 4096
SAMPLES = int(argv[3]) if len(argv) > 3 else 64
SCANS = os.path.abspath(argv[4]) if len(argv) > 4 else os.path.abspath('lab/station-kit/scans')
os.makedirs(OUT, exist_ok=True)

SPEC = {
    'freighter': dict(W=62, H=26, w=50, h=16, D=6, budget=(80000, 30000, 8000), lamp=4.0, fender=6.25),
    'fighter': dict(W=32, H=14, w=24, h=8, D=6, budget=(50000, 20000, 5000), lamp=3.0, fender=4.0),
}[KIND]
W, H, w, h, D = (SPEC[k] for k in 'WHwhD')
sx, sz = (W - w) / 2, (H - h) / 2          # the frame's width at the sides, and at top and bottom
F = -(D - 0.65)                            # the frame's front (Blender y; the back is y = 0)
K.start(f'dock-{KIND}')

# the steps in: (hole width, hole height, the step's front, its corner chamfer)
STEPS = [
    (W - 2 * 0.45 * sx, H - 2 * 0.45 * sz, F, 0.10 * min(W, H)),
    (W - 2 * 0.80 * sx, H - 2 * 0.80 * sz, F + 0.7, 0.075 * min(W, H)),
    (w, h, F + 1.3, 0.05 * min(W, H)),
]

M_FRAME = K.mat('frame', color=(0.52, 0.53, 0.53), rough=0.6, chip=0.08, chip_scale=8, grime=0.9)
M_PLATE = K.mat('plates', color=(0.62, 0.62, 0.60), rough=0.55, chip=0.10, chip_scale=10, grime=0.8)
M_LIP = K.mat('lip', color=(0.06, 0.06, 0.06), rough=0.6, chip=0.16, chip_scale=12, grime=0.6, stripes=(0.9, (0.78, 0.55, 0.06)))
M_STEEL = K.mat('steel', color=(0.20, 0.21, 0.22), rough=0.65, chip=0.14, chip_scale=8, grime=1.0)
M_RUBBER = K.mat('rubber', color=(0.035, 0.035, 0.035), rough=0.85, chip=0.0, grime=0.5, grain=0)
M_LENS = K.mat('lens', color=(0.85, 0.85, 0.8), rough=0.15, chip=0.0, grime=0.2, grain=0, glow=(1.0, 0.62, 0.22))
M_PIPE = K.mat('pipe', color=(0.70, 0.70, 0.68), rough=0.5, chip=0.05, chip_scale=14, grime=0.7)

def inside_octagon(x, z, ww, hh, c):
    """Whether (x, z) lies in a hole ww by hh with its corners cut by c."""
    a, b = ww / 2, hh / 2
    if abs(x) >= a or abs(z) >= b: return False
    return (a - abs(x)) + (b - abs(z)) > c

def plates(step, nxt, y, pitch):
    """Plates over a step's front face: a ring of them between its outer edge and the next step's hole."""
    ow, oh = (W, H) if step == 0 else STEPS[step - 1][:2]
    iw, ih, _, ic = STEPS[step]
    out = []
    band_x, band_z = (ow - iw) / 2, (oh - ih) / 2
    gap = 0.04
    # (top and bottom rows run the width; the sides' columns run between them)
    n = max(1, round(ow / pitch))
    for zc, hz in ((oh / 2 - band_z / 2, band_z), (-oh / 2 + band_z / 2, band_z)):
        for i in range(n):
            x0 = -ow / 2 + ow * i / n; x1 = x0 + ow / n
            out.append((x0 + gap / 2, x1 - gap / 2, zc - hz / 2 + gap / 2, zc + hz / 2 - gap / 2))
    m = max(1, round((oh - 2 * band_z) / pitch))
    for xc in (ow / 2 - band_x / 2, -ow / 2 + band_x / 2):
        for j in range(m):
            z0 = -oh / 2 + band_z + (oh - 2 * band_z) * j / m; z1 = z0 + (oh - 2 * band_z) / m
            out.append((xc - band_x / 2 + gap / 2, xc + band_x / 2 - gap / 2, z0 + gap / 2, z1 - gap / 2))
    # (a plate that would hang over the chamfered hole is cut back to the band's inner edge or dropped)
    keep = []
    for x0, x1, z0, z1 in out:
        corners = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        if any(inside_octagon(x, z, iw, ih, ic) for x, z in corners): continue
        # (on an inner step, a plate must lie in the step before's hole, or it is buried in that step)
        if step > 0 and not all(inside_octagon(x, z, ow + 0.01, oh + 0.01, STEPS[step - 1][3]) for x, z in corners): continue
        keep.append((x0, x1, z0, z1))
    return keep

def build(hi):
    coll = K.HI if hi else K.LO
    parts = []
    add = lambda bm, m: parts.append(K.mesh_obj('p', bm, coll, m))
    # the three steps
    ow, oh = W, H
    for i, (hw, hh, y0, c) in enumerate(STEPS):
        ob = K.mesh_obj(f'step{i}', K.chamfered_frame(ow, oh, None, y0, 0.0, hw, hh, c), coll, M_LIP if i == 2 else M_FRAME)
        if hi: K.bevel(ob, 0.05, 3)
        else: K.bevel(ob, 0.04, 1)
        parts.append(ob)
        ow, oh = hw + 0.02, hh + 0.02   # (a hair of overlap, so no light leaks between steps)
    # plates on the outer two steps' fronts, 0.05 proud
    for i in (0, 1):
        y = STEPS[i][2]
        for x0, x1, z0, z1 in plates(i, i + 1, y, 3.0 if i == 0 else 2.5):
            ob = K.mesh_obj('plate', K.box_span(x0, x1, y - 0.05, y + 0.02, z0, z1), coll, M_PLATE)
            K.bevel(ob, 0.015, 2 if hi else 1)
            parts.append(ob)
            if hi:
                # bolts round its edge, every 0.5 m, 0.12 m in
                for t in range(max(2, round((x1 - x0) / 0.5)) + 1):
                    x = x0 + 0.12 + (x1 - x0 - 0.24) * t / max(2, round((x1 - x0) / 0.5))
                    for z in (z0 + 0.12, z1 - 0.12):
                        for bm in K.hexbolt(0.028, 0.04, (x, y - 0.05, z)): add(bm, M_STEEL)
                for t in range(1, max(2, round((z1 - z0) / 0.5))):
                    z = z0 + 0.12 + (z1 - z0 - 0.24) * t / max(2, round((z1 - z0) / 0.5))
                    for x in (x0 + 0.12, x1 - 0.12):
                        for bm in K.hexbolt(0.028, 0.04, (x, y - 0.05, z)): add(bm, M_STEEL)
    # the lip: guide lamps along its sill and up its sides, in housings on its front face
    yl = STEPS[2][2]
    lip_x, lip_z = (STEPS[1][0] - w) / 2, (STEPS[1][1] - h) / 2
    n = int(w // SPEC['lamp'])
    xs = [(k - (n - 1) / 2) * SPEC['lamp'] for k in range(n)]
    lh = min(0.34, lip_z * 0.4)
    lamps = [(x, -h / 2 - lip_z * 0.72) for x in xs] + [(s * (w / 2 + lip_x / 2), -h / 2 + 1.0 + 2.0 * k) for s in (-1, 1) for k in range(int((h - 1.5) // 2.0) + 1)]
    for x, z in lamps:
        ob = K.mesh_obj('housing', K.box(0.7, 0.18, lh, (x, yl - 0.09, z)), coll, M_STEEL); K.bevel(ob, 0.03, 2 if hi else 1); parts.append(ob)
        add(K.box(0.56, 0.04, lh * 0.6, (x, yl - 0.2, z)), M_LENS)
        if hi:
            for dx in (-0.3, 0.3):
                for bm in K.hexbolt(0.014, 0.025, (x + dx, yl - 0.18, z)): add(bm, M_STEEL)
    # fenders on the sill's front, 0.5 proud of the lip, between the lamps
    nf = int(w // SPEC['fender'])
    fh = min(0.45, lip_z * 0.45)
    for k in range(nf):
        x = (k - (nf - 1) / 2) * SPEC['fender']
        z = -h / 2 - lip_z * 0.3
        ob = K.mesh_obj('fender', K.box(1.4, 0.5, fh, (x, yl - 0.25, z)), coll, M_RUBBER); K.bevel(ob, 0.08, 3 if hi else 1); parts.append(ob)
        if hi:
            for dx in (-0.5, 0.5):
                for bm in K.hexbolt(0.03, 0.05, (x + dx, yl - 0.5, z)): add(bm, M_STEEL)
    # a pipe run over the top of the outer rim, on brackets every 3 m
    y_pipe = F - 0.45
    z_top = H / 2 - 0.45 * sz * 0.5
    for dz, r in ((0.0, 0.16), (-0.42, 0.11)):
        add(K.cyl(r, W - 5.0, 24 if hi else 10, (0, y_pipe, z_top + dz), 'X'), M_PIPE)
        if hi:
            for k in range(int((W - 5) // 6) + 1):
                add(K.cyl(r + 0.03, 0.12, 24, (-(W - 5) / 2 + 6 * k, y_pipe, z_top + dz), 'X'), M_STEEL)  # (flanges every 6 m)
    for k in range(int((W - 5) // 3) + 1):
        x = -(W - 5) / 2 + 3 * k
        ob = K.mesh_obj('bracket', K.box_span(x - 0.06, x + 0.06, y_pipe - 0.05, F - 0.02, z_top - 0.62, z_top + 0.22), coll, M_STEEL); parts.append(ob)
    # four mounting pads at the outer corners
    for s in (-1, 1):
        for t in (-1, 1):
            cx, cz = s * (W / 2 - 1.0), t * (H / 2 - 1.0)
            ob = K.mesh_obj('pad', K.box(1.6, 0.3, 1.6, (cx, F - 0.15, cz)), coll, M_STEEL); K.bevel(ob, 0.04, 2 if hi else 1); parts.append(ob)
            if hi:
                for dx in (-0.55, 0.55):
                    for dz in (-0.55, 0.55):
                        for bm in K.hexbolt(0.05, 0.08, (cx + dx, F - 0.3, cz + dz)): add(bm, M_STEEL)
    return K.join(parts, 'high' if hi else 'low')

K.log('building the high model')
high = build(True)
K.log(f'high: {K.tris(high):,} triangles')
low = build(False)
K.log(f'low: {K.tris(low):,} triangles')
K.unwrap(low)
if SIZE == 0:   # (map size 0: the models only, to look at)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'dock-{KIND}-models.blend'))
    K.log('models only: saved'); sys.exit(0)

base = K.scan_grain(SCANS)
IMG = K.bake_all(high, low, SIZE, SAMPLES, base, cage=0.1, reach=0.25)
K.save(IMG, OUT)
K.final_material(low, IMG, glow=True)
made = K.cuts(high, low, OUT, SPEC['budget'])
K.log('done', made)
