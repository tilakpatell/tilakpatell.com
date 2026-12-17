"""Prepare a near-rock scan's mesh: true size kept, front to +z, beds level,
y up, origin at the middle of its foot; ground, moss-grown rims and ragged
edges cut away. Writes work/near/<id>_prep.npz and <id>_prep.json.

    python -I prep.py <id> [--roll DEG] [--pitch auto|DEG] [--peel N]
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import near_raster as raster  # noqa: E402
import near_scanmesh as scanmesh  # noqa: E402

Image.MAX_IMAGE_PIXELS = None


def rot(axis, deg):
    t = np.radians(deg); c, s = np.cos(t), np.sin(t)
    if axis == 'x':
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if axis == 'y':
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def mean_normal(P, T):
    n, a = scanmesh.tri_normals(P, T)
    m = (n * a[:, None]).sum(0) / a.sum()
    return m, n, a


def boundary_vertices(T, nv):
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    key = e[:, 0] * nv + e[:, 1]
    u, c = np.unique(key, return_counts=True)
    b = u[c == 1]
    mask = np.zeros(nv, bool)
    mask[b // nv] = True; mask[b % nv] = True
    return mask


def components(T, nv):
    """Connected components of triangles through shared positions (uv seams split points, so weld by position first)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nt = len(T)
    rows = np.repeat(np.arange(nt), 3)
    A = coo_matrix((np.ones(3 * nt), (rows, T.ravel())), shape=(nt, nv)).tocsr()
    G = A @ A.T
    return connected_components(G, directed=False)[1]


def weld(P):
    q = np.round(P / 1e-5).astype(np.int64)
    _, inv = np.unique(q, axis=0, return_inverse=True)
    return inv.ravel()


def green_of(img):
    """How green a linear colour is: >0 means green beats red (moss, grass, lichen)."""
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    return (g - r) / (r + g + b + 1e-4)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('sid')
    ap.add_argument('--roll', type=float, default=0.0, help='degrees about the front axis, to level the beds')
    ap.add_argument('--pitch', default='auto', help="'auto': the mean front normal made horizontal")
    ap.add_argument('--peel', type=float, default=0.08, help='metres of ragged rim taken off')
    ap.add_argument('--ground', type=float, default=0.5, help='metres above the foot where upward faces are ground')
    ap.add_argument('--green', type=float, default=0.02)
    ap.add_argument('--keep', type=float, default=0.03, help='smallest piece kept, as a share of the area')
    ap.add_argument('--top', type=float, default=None, help='metres above the foot: everything higher is cut (moss-grown tops)')
    ap.add_argument('--master', default=scanmesh.MASTER)
    a = ap.parse_args(argv)

    m = scanmesh.load(a.sid, a.master)
    P, T, N, UV = m['P'].copy(), m['T'].copy(), m['N'].copy(), m['UV'].copy()
    mn, _, _ = mean_normal(P, T)
    yaw = np.degrees(np.arctan2(mn[0], mn[2]))
    R = rot('y', -yaw)
    mn = R @ mn
    pitch = np.degrees(np.arctan2(mn[1], mn[2])) if a.pitch == 'auto' else float(a.pitch)
    R = rot('x', pitch) @ R          # tip the face up to vertical: lines along x stay level
    R = rot('z', a.roll) @ R         # level the beds
    P = P @ R.T; N = N @ R.T

    diff = np.asarray(Image.open(m['images'][[k for k in m['images'] if k.endswith('diff')][0]]).reduce(4), np.float32) / 255.0
    lin = np.where(diff <= 0.04045, diff / 12.92, ((diff + 0.055) / 1.055) ** 2.4)
    greenmap = green_of(lin)
    # per triangle greenness: centroid and the three edge midpoints
    uvs = [UV[T].mean(1)] + [(UV[T[:, i]] + UV[T[:, (i + 1) % 3]]) / 2 for i in range(3)]
    gt = np.mean([raster.sample(greenmap, u) for u in uvs], axis=0)

    nv = len(P)
    wid = weld(P)
    Tw = wid[T]
    nvw = wid.max() + 1
    n, area = scanmesh.tri_normals(P, T)
    keep = np.ones(len(T), bool)
    report = {}
    # ground: upward faces near the foot
    y0 = np.percentile(P[:, 1], 0.5)
    cy = P[T].mean(1)[:, 1]
    gnd = (n[:, 1] > 0.8) & (cy < y0 + a.ground)
    keep &= ~gnd
    report['groundCut'] = int(gnd.sum())
    if a.top is not None:
        top = cy > P[:, 1].min() + a.top
        keep &= ~top
        report['topCutAboveM'] = a.top
    # moss-grown rims: peel green triangles from the edge inwards
    gcut = 0
    for _ in range(200):
        b = boundary_vertices(Tw[keep], nvw)
        edge = keep & b[Tw].any(1)
        g = edge & (gt > a.green)
        if not g.any():
            break
        keep &= ~g; gcut += int(g.sum())
    report['greenRimCut'] = gcut
    # ragged edges: everything within --peel metres of the rim
    from scipy.spatial import cKDTree
    b = boundary_vertices(Tw[keep], nvw)
    bp = np.zeros((nvw, 3)); bp[wid] = P
    tree = cKDTree(bp[b])
    d, _ = tree.query(P[T].mean(1))
    if a.peel >= 1:      # an old call counted rings; rings of a coarse scan are too wide
        a.peel = 0.08
    keep &= d > a.peel
    report['rimCutM'] = a.peel
    # long thin rim triangles left behind
    # small pieces
    comp = components(Tw[keep], nvw)
    ar = np.bincount(comp, weights=area[keep])
    big = ar >= a.keep * ar.sum()
    k2 = np.zeros(len(T), bool); k2[np.where(keep)[0][big[comp]]] = True
    keep = k2
    report['pieces'] = int(big.sum())
    T = T[keep]
    used = np.unique(T)
    remap = -np.ones(nv, np.int64); remap[used] = np.arange(len(used))
    P, N, UV, T = P[used], N[used], UV[used], remap[T]
    # origin: middle of the foot
    ylo = P[:, 1].min()
    foot = P[P[:, 1] < ylo + 0.15]
    o = np.array([(P[:, 0].min() + P[:, 0].max()) / 2, ylo, np.median(foot[:, 2])])
    P -= o
    mn2, _, area2 = mean_normal(P, T)
    lo, hi = P.min(0), P.max(0)
    info = dict(id=a.sid, source=m['source'], yawDeg=round(-yaw, 2), pitchDeg=round(pitch, 2), rollDeg=a.roll,
                rotation=R.round(6).tolist(), originInScan=(o @ R).round(4).tolist(),
                points=len(P), triangles=len(T), areaM2=round(float(area2.sum()), 2),
                sizeM=dict(width=round(float(hi[0] - lo[0]), 3), height=round(float(hi[1] - lo[1]), 3), depth=round(float(hi[2] - lo[2]), 3)),
                boundsM=[lo.round(3).tolist(), hi.round(3).tolist()], meanNormal=mn2.round(3).tolist(), cut=report)
    out = os.path.join(a.master, 'walls', 'work', 'near', f'{a.sid}_prep')
    np.savez(out + '.npz', P=P, N=N, UV=UV, T=T)
    json.dump(info, open(out + '.json', 'w'), indent=1)
    print(json.dumps(info))


if __name__ == '__main__':
    main()
