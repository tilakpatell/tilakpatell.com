"""Long walls: prepare one scanned wall. True size, front to +z, y up, origin at the
middle of its foot; beach and sea cut away; reduced in Houdini to a mid and a far mesh.

    hython long_prep.py <id> <scan.gltf> <out dir> [--mid 150000] [--far 10000] [--scale 1]
                        [--yaw-deg DEG] [--cut-below -0.6]

Writes <out>/mid.npz and <out>/far.npz (points, triangles, per-corner st and normals),
<out>/frame.json (the transform from the scan, size, the rock rectangle, the bed lines) and
<out>/uvseams.npz (the scan's UV island edges, for the texture work).
"""
import argparse
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import long_gltf  # noqa: E402


def tri_normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    a = np.linalg.norm(n, axis=1)
    return n / np.maximum(a, 1e-12)[:, None], a * 0.5


def rot_y(deg):
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def frame_scan(P, T, yaw=None, cut_below=-0.6, apron=1.0):
    """Rotate about y so the face looks at +z, put the middle of the foot at the origin,
    and choose the triangles to keep."""
    n, a = tri_normals(P, T)
    steep = np.abs(n[:, 1]) < 0.6
    if yaw is None:
        h = (n[steep][:, [0, 2]] * a[steep, None]).sum(0)
        yaw = -np.degrees(np.arctan2(h[0], h[1]))
    R = rot_y(yaw)
    P = P @ R.T
    n = n @ R.T
    C = P[T].mean(1)
    front = steep & (n[:, 2] > 0.2)
    foot_y = np.percentile(C[front, 1], 1.0)
    top_y = np.percentile(C[front, 1], 99)
    low = front & (C[:, 1] < foot_y + 0.15 * (top_y - foot_y))
    foot_z = np.median(C[low, 2])
    xs = C[front, 0]
    x_mid = 0.5 * (np.percentile(xs, 0.5) + np.percentile(xs, 99.5))
    off = np.array([x_mid, foot_y, foot_z])
    P = P - off
    C = C - off
    keep = C[:, 1] > cut_below
    beach = (n[:, 1] > 0.8) & (C[:, 2] > apron) & (C[:, 1] < 1.0)
    keep &= ~beach
    return P, keep, dict(yaw_deg=float(yaw), offset=off.tolist())


def boundary_edges_uv(UV, T):
    """UV island borders: edges of one triangle only (glTF splits vertices at seams)."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    es = np.sort(e, 1)
    key = es[:, 0] * (len(UV) + 1) + es[:, 1]
    _, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    once = cnt[inv] == 1
    return UV[e[once, 0]], UV[e[once, 1]]


def to_houdini(P, UV, T):
    import hou
    geo = hou.Geometry()
    geo.addAttrib(hou.attribType.Point, 'uv', (0.0, 0.0, 0.0))
    geo.createPoints([tuple(p) for p in P.astype(float)])
    geo.setPointFloatAttribValuesFromString('P', P.astype(np.float32).tobytes())
    uv3 = np.zeros((len(UV), 3), np.float32)
    uv3[:, 0] = UV[:, 0]
    uv3[:, 1] = 1.0 - UV[:, 1]          # glTF v runs down the image; Houdini and USD run up
    geo.setPointFloatAttribValuesFromString('uv', uv3.tobytes())
    geo.createPolygons([tuple(t) for t in T.tolist()], True)
    return geo


def reduce_and_read(src_geo, target, cusp=60.0):
    import hou
    g = hou.node('/obj').createNode('geo', 'wall_tmp')
    s = g.createNode('stash')
    s.parm('stash').set(src_geo)
    prom = g.createNode('attribpromote')
    prom.setInput(0, s)
    prom.parm('inname').set('uv')
    prom.parm('inclass').set('point')
    prom.parm('outclass').set('vertex')
    fuse = g.createNode('fuse::2.0')
    fuse.setInput(0, prom)
    fuse.parm('tol3d').set(1e-4)
    red = g.createNode('polyreduce::2.0')
    red.setInput(0, fuse)
    for nm in ('target', 'reductiontarget'):
        try:
            items = red.parm(nm).menuItems()
        except Exception:
            continue
        tgt = [i for i in items if i == 'poly_count']
        print(nm, items, '->', tgt[:1], flush=True)
        if tgt:
            red.parm(nm).set(tgt[0])
    red.parm('finalcount').set(int(target))
    red.parm('vattribseamweight').set(1.0)
    red.parm('boundaryweight').set(1.0)
    div = g.createNode('divide')
    div.setInput(0, red)
    nrm = g.createNode('normal')
    nrm.setInput(0, div)
    try:
        nrm.parm('type').set('typevertex')
    except Exception:
        pass
    nrm.parm('cuspangle').set(cusp)
    w = g.createNode('attribwrangle')
    w.setInput(0, nrm)
    w.parm('class').set('vertex')
    w.parm('snippet').set('i@ptn = @ptnum;')
    geo = w.geometry()
    P = np.frombuffer(geo.pointFloatAttribValuesAsString('P'), np.float32).reshape(-1, 3)
    ptn = np.frombuffer(geo.vertexIntAttribValuesAsString('ptn'), np.int32)
    uv = np.frombuffer(geo.vertexFloatAttribValuesAsString('uv'), np.float32).reshape(-1, 3)[:, :2]
    if geo.findVertexAttrib('N') is not None:
        N = np.frombuffer(geo.vertexFloatAttribValuesAsString('N'), np.float32).reshape(-1, 3)
    else:
        N = np.frombuffer(geo.pointFloatAttribValuesAsString('N'), np.float32).reshape(-1, 3)[ptn]
    if len(ptn) != 3 * geo.intrinsicValue('primitivecount'):
        raise SystemExit('not all triangles after divide')
    out = dict(P=P.copy(), T=ptn.reshape(-1, 3).astype(np.int32), st=uv.copy(), N=N.copy())
    g.destroy()
    return out


def beds(P, T, rect, bins=0.1):
    """Bed lines: heights where the face steps (ledges facing up, overhangs facing down),
    from the share of near-horizontal faces at each height, inside the rock rectangle."""
    n, a = tri_normals(P, T)
    C = P[T].mean(1)
    x0, x1, y0, y1 = rect
    inside = (C[:, 0] > x0) & (C[:, 0] < x1) & (C[:, 1] > y0) & (C[:, 1] < y1)
    flat = inside & (np.abs(n[:, 1]) > 0.55)
    bins = max(bins, (y1 - y0) / 400)
    edges = np.arange(y0, y1 + bins, bins)
    h, _ = np.histogram(C[flat, 1], edges, weights=a[flat])
    tot, _ = np.histogram(C[inside, 1], edges, weights=a[inside])
    r = np.convolve(h / np.maximum(tot, 1e-9), np.ones(3) / 3, 'same')
    thr = max(np.median(r) * 1.8, 0.08)
    peaks = []
    gap = max(0.6, 6 * bins)
    for i in range(1, len(r) - 1):
        if r[i] > thr and r[i] >= r[i - 1] and r[i] >= r[i + 1]:
            y = float(0.5 * (edges[i] + edges[i + 1]))
            if not peaks or y - peaks[-1][0] > gap:
                peaks.append((y, float(r[i])))
            elif r[i] > peaks[-1][1]:
                peaks[-1] = (y, float(r[i]))
    return [round(y, 2) for y, _ in peaks]


def rock_rect(P, T):
    """(x0, x1, y0, y1): where the front is rock from edge to edge, the longest run of
    columns in which the face reaches from near the foot to near the top."""
    n, _ = tri_normals(P, T)
    C = P[T].mean(1)
    face = n[:, 2] > -0.2
    top = np.percentile(C[face, 1], 99.5)
    xs = np.linspace(C[:, 0].min(), C[:, 0].max(), 200)
    lo, hi = [], []
    for i in range(len(xs) - 1):
        m = face & (C[:, 0] >= xs[i]) & (C[:, 0] < xs[i + 1])
        if m.sum() < 5:
            lo.append(np.inf); hi.append(-np.inf)
            continue
        lo.append(C[m, 1].min()); hi.append(C[m, 1].max())
    lo, hi = np.array(lo), np.array(hi)
    idx = np.where((lo < 0.15 * top) & (hi > 0.85 * top))[0]
    if len(idx) == 0:
        return [float(C[:, 0].min()), float(C[:, 0].max()), 0.0, float(top)]
    runs, start = [], idx[0]
    for i, j in zip(idx[:-1], idx[1:]):
        if j != i + 1:
            runs.append((start, i)); start = j
    runs.append((start, idx[-1]))
    s, e = max(runs, key=lambda r: r[1] - r[0])
    return [round(float(xs[s]), 2), round(float(xs[e + 1]), 2),
            round(max(float(np.max(lo[s:e + 1])), 0.0), 2), round(float(np.min(hi[s:e + 1])), 2)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('id')
    ap.add_argument('gltf')
    ap.add_argument('out')
    ap.add_argument('--mid', type=int, default=150000)
    ap.add_argument('--far', type=int, default=10000)
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--yaw-deg', type=float, default=None)
    ap.add_argument('--cut-below', type=float, default=-0.6)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    m = long_gltf.load(a.gltf)
    P, UV, T = m['P'] * a.scale, m['UV'], m['T']
    ua, ub = boundary_edges_uv(UV, T)
    np.savez_compressed(os.path.join(a.out, 'uvseams.npz'), a=ua.astype(np.float32), b=ub.astype(np.float32))
    P, keep, xf = frame_scan(P, T, a.yaw_deg, a.cut_below)
    T = T[keep]
    used = np.unique(T)
    remap = np.full(len(P), -1, np.int64)
    remap[used] = np.arange(len(used))
    P, UV, T = P[used], UV[used], remap[T]
    # the scan's own area per UV area: metres a texel follows from it
    n, area = tri_normals(P, T)
    uvt = UV[T]
    uva = 0.5 * np.abs((uvt[:, 1, 0] - uvt[:, 0, 0]) * (uvt[:, 2, 1] - uvt[:, 0, 1])
                       - (uvt[:, 2, 0] - uvt[:, 0, 0]) * (uvt[:, 1, 1] - uvt[:, 0, 1]))
    m_per_uv = float(np.sqrt(area.sum() / max(uva.sum(), 1e-12)))
    print(f'{a.id}: {len(T)} triangles kept, bounds {P.min(0).round(2)} {P.max(0).round(2)}, '
          f'{m_per_uv:.1f} m per UV unit', flush=True)
    src = to_houdini(P, UV, T)
    info = dict(id=a.id, scale=a.scale, **xf, kept_triangles=int(len(T)), metres_per_uv=m_per_uv,
                surface_m2=float(area.sum()))
    for name, target in (('mid', a.mid), ('far', a.far)):
        r = reduce_and_read(src, min(target, len(T)))
        np.savez_compressed(os.path.join(a.out, name + '.npz'), **r)
        lo, hi = r['P'].min(0), r['P'].max(0)
        info[name] = dict(triangles=int(len(r['T'])), bounds=[lo.round(3).tolist(), hi.round(3).tolist()])
        print(name, len(r['T']), 'triangles', flush=True)
    mid = np.load(os.path.join(a.out, 'mid.npz'))
    rect = rock_rect(mid['P'], mid['T'])
    info['rock_rect_xy'] = rect
    info['bed_lines_y'] = beds(mid['P'], mid['T'], rect)
    lo, hi = np.array(info['mid']['bounds'])
    info['size_m'] = dict(long=round(float(hi[0] - lo[0]), 2), high=round(float(hi[1] - lo[1]), 2),
                          deep=round(float(hi[2] - lo[2]), 2))
    json.dump(info, open(os.path.join(a.out, 'frame.json'), 'w'), indent=1)
    print(json.dumps(info), flush=True)


if __name__ == '__main__':
    main()
