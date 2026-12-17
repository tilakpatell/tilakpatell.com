# A band of windows one storey high (#3001, 7799442933, B): 14 m long, 3.5 m high and
# 0.6 m deep, the box stationKitSizes.js's PART.windowBand gives, four cells of 3.5 m.
# Four kinds:
#   a  four panes of 2.6 by 1.5 m, each in its own frame (the table's pane)
#   b  two long panes of 6.4 by 1.5 m, a viewing gallery
#   c  four panes, two of them behind blast shutters run part down
#   d  three panes and a service cell: a louvred grille and a hatch for a filter
# A head beam with a drip lip over the panes, a sill under them, mullions between
# the cells; the glass is set 0.12 m back in a stepped frame. The glass gives a
# little warm light from the room behind (its emission), each pane its own.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/window_band.py -- <a|b|c|d> <out dir> [map size] [samples] [scans dir]
#
# Origin: the middle of its mounting face (the back, on the hull); it looks out
# down +Z (glTF), and 0.6 m is its whole depth. In Blender out is −Y.

import bpy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_lib as K

argv = sys.argv[sys.argv.index('--') + 1:]
KIND = argv[0]
OUT = os.path.abspath(argv[1])
SIZE = int(argv[2]) if len(argv) > 2 else 2048
SAMPLES = int(argv[3]) if len(argv) > 3 else 64
SCANS = os.path.abspath(argv[4]) if len(argv) > 4 else os.path.abspath('lab/station-kit/scans')
os.makedirs(OUT, exist_ok=True)
K.start(f'window-band-{KIND}')

L_, H_, D_ = 14.0, 3.5, 0.6
CELL = 3.5
PANE_Z = -0.1                  # (a pane's middle: its sill 0.9 m over the storey's floor)
PH = 1.5                       # a pane's height
HEAD, SILL = 0.42, 0.55        # the head beam's and the sill's heights

M_BODY = K.mat('body', color=(0.55, 0.56, 0.56), rough=0.6, chip=0.07, chip_scale=10, grime=0.9)
M_FRAME = K.mat('frame', color=(0.16, 0.17, 0.18), rough=0.5, chip=0.10, chip_scale=14, grime=0.7)
M_STEEL = K.mat('steel', color=(0.22, 0.23, 0.24), rough=0.62, chip=0.14, chip_scale=10, grime=1.0)
M_SHUT = K.mat('shutter', color=(0.42, 0.43, 0.42), rough=0.62, chip=0.12, chip_scale=10, grime=1.0, stripes=(0.25, (0.70, 0.50, 0.08)))
GLASS = [K.mat(f'glass{i}', color=(0.02, 0.025, 0.03), rough=0.05, chip=0.0, grime=0.25, grain=0, glow=g) for i, g in
         enumerate([(0.55, 0.45, 0.32), (0.30, 0.27, 0.22), (0.62, 0.55, 0.45), (0.12, 0.11, 0.10)])]

def panes():
    """(x middle, width, glass material) of each pane, and the service cell's x if any."""
    if KIND == 'b':
        return [(-3.5, 6.4, GLASS[0]), (3.5, 6.4, GLASS[2])], []
    xs = [-5.25, -1.75, 1.75, 5.25]
    if KIND == 'd':
        return [(x, 2.6, GLASS[i]) for i, x in enumerate(xs[:3])], [xs[3]]
    return [(x, 2.6, GLASS[i]) for i, x in enumerate(xs)], []

def build(hi):
    coll = K.HI if hi else K.LO
    parts = []
    def add(bm, m, bev=0.0, segs=2):
        ob = K.mesh_obj('p', bm, coll, m)
        if bev: K.bevel(ob, bev, segs if hi else 1)
        parts.append(ob); return ob
    ps, service = panes()
    # the back plate on the hull, and the head and sill beams standing out to the full depth
    add(K.box_span(-L_ / 2, L_ / 2, -0.22, 0, -H_ / 2, H_ / 2), M_BODY, 0.03)
    add(K.box_span(-L_ / 2, L_ / 2, -D_ + 0.06, 0, H_ / 2 - HEAD, H_ / 2), M_BODY, 0.04)
    add(K.box_span(-L_ / 2, L_ / 2, -D_, -D_ + 0.08, H_ / 2 - HEAD - 0.06, H_ / 2 - HEAD + 0.02), M_STEEL, 0.015)   # (the drip lip)
    add(K.box_span(-L_ / 2, L_ / 2, -D_ + 0.1, 0, -H_ / 2, -H_ / 2 + SILL), M_BODY, 0.04)
    # the wall between head and sill: panels round each pane, 0.36 m out
    zlo, zhi = -H_ / 2 + SILL, H_ / 2 - HEAD
    for c in range(4):
        x0, x1 = -L_ / 2 + CELL * c, -L_ / 2 + CELL * (c + 1)
        inside = [p for p in ps if p[0] - p[1] / 2 < x1 and p[0] + p[1] / 2 > x0]
        if not inside:   # the service cell: a grille and a filter hatch
            xm = (x0 + x1) / 2
            add(K.box_span(x0 + 0.02, x1 - 0.02, -0.36, -0.2, zlo, zhi), M_BODY, 0.03)
            add(K.box_span(xm - 1.3, xm + 0.2, -0.40, -0.34, PANE_Z - 0.8, PANE_Z + 0.8), M_STEEL, 0.02)
            for k in range(14 if hi else 7):
                z = PANE_Z - 0.7 + 1.4 * (k + 0.5) / (14 if hi else 7)
                add(K.box_span(xm - 1.22, xm + 0.12, -0.46, -0.38, z - 0.03, z + 0.03), M_FRAME, 0.008)   # (louvres)
            add(K.box_span(xm + 0.45, xm + 1.35, -0.42, -0.34, PANE_Z - 0.6, PANE_Z + 0.6), M_STEEL, 0.02)   # (the filter hatch)
            add(K.box_span(xm + 1.2, xm + 1.26, -0.47, -0.42, PANE_Z - 0.12, PANE_Z + 0.12), M_FRAME, 0.01)   # (its handle)
            if hi:
                for dz in (-0.5, 0.5):
                    for dx in (0.55, 1.25):
                        for bm in K.hexbolt(0.012, 0.02, (xm + dx, -0.42, PANE_Z + dz)): add(bm, M_STEEL)
            continue
        for p in inside:
            px, pw, _ = p
            a, b = max(x0, px - pw / 2 - 0.35), min(x1, px + pw / 2 + 0.35)
            # (the panel left and right of the pane, and over and under it)
            if px - pw / 2 - 0.35 > x0 + 0.01: add(K.box_span(x0 + 0.02, px - pw / 2 - 0.25, -0.36, -0.2, zlo, zhi), M_BODY, 0.03)
            if px + pw / 2 + 0.35 < x1 - 0.01: add(K.box_span(px + pw / 2 + 0.25, x1 - 0.02, -0.36, -0.2, zlo, zhi), M_BODY, 0.03)
    for px, pw, gm in ps:
        x0, x1 = px - pw / 2, px + pw / 2
        z0, z1 = PANE_Z - PH / 2, PANE_Z + PH / 2
        if px == ps[0][0]:   # (once: the panels under and over the row of panes, the service cell left out)
            right = (min(service) - CELL / 2 if service else L_ / 2) - 0.02
            add(K.box_span(-L_ / 2 + 0.02, right, -0.36, -0.2, zlo, z0 - 0.25), M_BODY, 0.03)
            add(K.box_span(-L_ / 2 + 0.02, right, -0.36, -0.2, z1 + 0.25, zhi), M_BODY, 0.03)
        # the stepped frame: an outer ring 0.25 wide, an inner 0.1, the glass 0.12 back of the inner's front
        add(K.frame_xz(x0 - 0.25, x1 + 0.25, z0 - 0.25, z1 + 0.25, x0 - 0.06, x1 + 0.06, z0 - 0.06, z1 + 0.06, -0.42, -0.2), M_FRAME, 0.02)
        add(K.frame_xz(x0 - 0.06, x1 + 0.06, z0 - 0.06, z1 + 0.06, x0, x1, z0, z1, -0.32, -0.2), M_FRAME, 0.01)
        add(K.box_span(x0 + 0.001, x1 - 0.001, -0.22, -0.2, z0 + 0.001, z1 - 0.001), gm)
        if pw > 4:   # (a long pane has a slim mullion at its middle)
            add(K.box_span(px - 0.04, px + 0.04, -0.3, -0.2, z0, z1), M_FRAME, 0.01)
        if KIND == 'c' and px in (-1.75, 5.25):   # (a blast shutter run part down over the pane, on its guides)
            down = 0.55 if px < 0 else 0.95
            for gx in (x0 - 0.2, x1 + 0.2):
                add(K.box_span(gx - 0.07, gx + 0.07, -0.56, -0.42, z0 - 0.2, z1 + 0.3), M_STEEL, 0.015)
            add(K.box_span(x0 - 0.15, x1 + 0.15, -0.54, -0.44, z1 + 0.05, z1 + 0.32), M_STEEL, 0.02)   # (its housing)
            slats = max(2, round(down / 0.12))
            for k in range(slats if hi else 1):
                if hi:
                    zt = z1 + 0.05 - (k + 1) * down / slats
                    add(K.box_span(x0 - 0.12, x1 + 0.12, -0.52, -0.46, zt + 0.006, zt + down / slats - 0.006), M_SHUT, 0.01)
                else:
                    add(K.box_span(x0 - 0.12, x1 + 0.12, -0.52, -0.46, z1 + 0.05 - down, z1 + 0.05), M_SHUT, 0.01)
    # mullions between the cells, standing out to the head's depth
    for k in (1, 2, 3):
        x = -L_ / 2 + CELL * k
        if KIND == 'b' and k in (1, 3): continue
        add(K.box_span(x - 0.15, x + 0.15, -D_ + 0.1, -0.2, zlo, zhi), M_BODY, 0.03)
    for x in (-L_ / 2 + 0.15, L_ / 2 - 0.15):   # (and at the two ends)
        add(K.box_span(x - 0.15, x + 0.15, -D_ + 0.1, -0.2, zlo, zhi), M_BODY, 0.03)
    if hi:   # bolts along the head and the sill, every 0.7 m
        for k in range(20):
            x = -L_ / 2 + 0.35 + 0.7 * k
            for bm in K.hexbolt(0.018, 0.03, (x, -D_ + 0.06, H_ / 2 - HEAD / 2)): add(bm, M_STEEL)
            for bm in K.hexbolt(0.018, 0.03, (x, -D_ + 0.1, -H_ / 2 + SILL / 2)): add(bm, M_STEEL)
    return K.join(parts, 'high' if hi else 'low')

high = build(True)
K.log(f'high: {K.tris(high):,} triangles')
low = build(False)
K.log(f'low: {K.tris(low):,} triangles')
K.unwrap(low, margin=0.004)
if SIZE == 0:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'window-band-{KIND}-models.blend'))
    K.log('models only: saved'); sys.exit(0)

base = K.scan_grain(SCANS)
IMG = K.bake_all(high, low, SIZE, SAMPLES, base, cage=0.03, reach=0.08)
K.save(IMG, OUT)
K.final_material(low, IMG, glow=True)
K.log('done', K.cuts(high, low, OUT, (8000, 3000, 800)))
