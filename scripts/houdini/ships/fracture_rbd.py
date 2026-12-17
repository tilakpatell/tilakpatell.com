"""A ship's break flown by Houdini's Bullet solver, from the start breakup.js gives it.

    hython scripts/houdini/ships/fracture_rbd.py tie [cut]

Reads .work/<kind>/rbd/start.json (fracture_rbd.mjs start: each piece's way and
turn as pieceOf throws it, the ball's recoil) and the cut's pieces
(.work/<kind>/cuts/<cut>.{json,bin}, a cut that keeps every part: not Low).
Each piece is packed, in metres, about its own middle of mass, and given the
rule's way and turn as its starting `v` and `w`; the RBD Bullet Solver SOP
flies them with no gravity for the start's seconds, each body its convex hull
at one density. Writes .work/<kind>/rbd/sim.json: each body's hull volume, and
its middle, way and turn at every frame. fracture_rbd.mjs compare reads it.

Threads: HOUDINI_MAXTHREADS at 4, set by the caller (C:\\houdini-space\\QUEUE.md).
"""

import json
import os
import sys

import numpy as np

import hou

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from fracture_core import Houdini, geo_from  # noqa: E402


def hull_volume(geo):
    """The volume a closed triangle mesh holds (the divergence theorem), in its own units cubed."""
    tris = []
    for prim in geo.prims():
        vs = [v.point().position() for v in prim.vertices()]
        for i in range(1, len(vs) - 1):
            tris.append((vs[0], vs[i], vs[i + 1]))
    if not tris:
        return 0.0
    a = np.array([[list(p) for p in t] for t in tris], dtype=np.float64)
    return abs(float(np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum()) / 6.0)


def name_of(geo, prim):
    """A packed piece's name: pack's carried attribute where there is one, else the fragment's own name."""
    if geo.findPrimAttrib('name') is not None:
        return prim.attribValue('name')
    if geo.findPointAttrib('name') is not None:
        return prim.vertices()[0].point().attribValue('name')
    return prim.intrinsicValue('fragmentname')


def main():
    kind = sys.argv[1] if len(sys.argv) > 1 else 'tie'
    work = os.path.join(HERE, '.work', kind)
    with open(os.path.join(work, 'rbd', 'start.json')) as f:
        start = json.load(f)
    cut = sys.argv[2] if len(sys.argv) > 2 else start['cut']
    with open(os.path.join(work, 'cuts', cut + '.json')) as f:
        meta = json.load(f)
    blob = open(os.path.join(work, 'cuts', cut + '.bin'), 'rb').read()
    per_unit = start['perUnit']
    wanted = {p['id']: p for p in start['pieces']}

    h = Houdini()
    whole = hou.Geometry()
    volumes = {}
    for piece in meta['pieces']:
        pid = piece['id']
        if pid not in wanted:
            continue
        P = np.concatenate([np.frombuffer(blob[g['P'][0]:g['P'][0] + g['P'][1]], dtype=np.float32).reshape(-1, 3) for g in piece['groups']]) * per_unit
        T = np.arange(len(P)).reshape(-1, 3)
        geo = geo_from(P, T)
        geo.addAttrib(hou.attribType.Prim, 'name', '')
        geo.setPrimStringAttribValues('name', [pid] * len(geo.prims()))
        # the hull Bullet makes of it, to weigh it as the solver does
        wrap = h.net.createNode('shrinkwrap::2.0')
        wrap.setInput(0, h.stash(geo))
        hull = h.cooked(wrap)
        volumes[pid] = hull_volume(hull)
        whole.merge(geo)
        print(f'{pid}: {len(T)} triangles, hull {volumes[pid]:.3f} m3', flush=True)

    src = h.stash(whole)
    pack = h.net.createNode('pack')
    pack.setInput(0, src)
    pack.parm('packbyname').set(1)
    pack.parm('nameattribute').set('name')
    pack.parm('pivot').set('centroid')
    pack.parm('transfer_attributes').set('name')
    pack.cook(force=True)
    packed = hou.Geometry()
    packed.merge(pack.geometry())
    packed.addAttrib(hou.attribType.Point, 'v', (0.0, 0.0, 0.0))
    packed.addAttrib(hou.attribType.Point, 'w', (0.0, 0.0, 0.0))
    names = {}
    for prim in packed.prims():
        pt = prim.vertices()[0].point()
        pid = name_of(packed, prim)
        names[pid] = pt
        pt.setAttribValue('v', tuple(float(x) for x in wanted[pid]['vel']))  # JSON's 0 is an int, and hou looks for an int attribute
        pt.setAttribValue('w', tuple(float(x) for x in wanted[pid]['spin']))
    feed = h.stash(packed)

    solver = h.net.createNode('rbdbulletsolver')
    solver.setInput(0, feed)
    solver.parm('startframe').set(1)
    solver.parm('addgravity').set(0)
    solver.parm('substeps').set(10)
    solver.parm('density').set(1000)
    solver.parm('useground').set(0)

    fps = start['fps']
    hou.setFps(fps)
    frames = []
    count = int(round(start['seconds'] * fps)) + 1
    first_attribs = None
    for f in range(1, count + 1):
        hou.setFrame(f)
        solver.cook(force=False)
        g = solver.geometry()
        if first_attribs is None:
            first_attribs = [a.name() for a in g.pointAttribs()]
            print('solver point attributes:', first_attribs, flush=True)
        bodies = {}
        has_w = g.findPointAttrib('w') is not None
        for prim in g.prims():
            pt = prim.vertices()[0].point()
            pid = name_of(g, prim)
            if pid not in names:
                continue
            bodies[pid] = {
                'P': list(pt.position()),
                'v': list(pt.attribValue('v')),
                'w': list(pt.attribValue('w')) if has_w else None,
            }
        frames.append({'frame': f, 't': (f - 1) / fps, 'bodies': bodies})
    out = {
        'kind': kind, 'cut': cut, 'houdini': hou.applicationVersionString(), 'substeps': 10,
        'volumes': volumes,
        'start': {pid: {'P': list(pt.position())} for pid, pt in names.items()},
        'attribs': first_attribs,
        'frames': frames,
    }
    with open(os.path.join(work, 'rbd', 'sim.json'), 'w') as f:
        json.dump(out, f, indent=1)
    print('sim.json:', len(frames), 'frames', flush=True)


main()
