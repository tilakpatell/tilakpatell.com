"""A tiny reader for Poly Haven's glTF scans: positions, normals, uvs, triangles,
and the texture file names. numpy only; nothing in the download is executed."""
import json
import os

import numpy as np

CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def node_matrix(n):
    if 'matrix' in n:
        return np.array(n['matrix'], float).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in n:
        M = np.diag(list(n['scale']) + [1.0]) @ M
    if 'rotation' in n:
        x, y, z, w = n['rotation']
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        R4 = np.eye(4); R4[:3, :3] = R
        M = R4 @ M
    if 'translation' in n:
        T = np.eye(4); T[:3, 3] = n['translation']
        M = T @ M
    return M


def load(path):
    g = json.load(open(path))
    d = os.path.dirname(path)
    bufs = [open(os.path.join(d, b['uri']), 'rb').read() for b in g['buffers']]

    def acc(i):
        a = g['accessors'][i]
        bv = g['bufferViews'][a['bufferView']]
        n = NC[a['type']]
        dt = CT[a['componentType']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        arr = np.frombuffer(bufs[bv['buffer']], dtype=dt, count=a['count'] * n, offset=off)
        return arr.reshape(a['count'], n) if n > 1 else arr

    P, N, UV, T = [], [], [], []
    base = 0
    for node in g['nodes']:
        if 'mesh' not in node:
            continue
        M = node_matrix(node)
        for prim in g['meshes'][node['mesh']]['primitives']:
            p = acc(prim['attributes']['POSITION']).astype(np.float64)
            p = p @ M[:3, :3].T + M[:3, 3]
            nn = acc(prim['attributes']['NORMAL']).astype(np.float64) @ np.linalg.inv(M[:3, :3])
            nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
            uv = acc(prim['attributes']['TEXCOORD_0']).astype(np.float64)
            t = acc(prim['indices']).astype(np.int64).reshape(-1, 3) + base
            P.append(p); N.append(nn); UV.append(uv); T.append(t)
            base += len(p)
    imgs = {im['name']: os.path.join(d, im['uri']) for im in g['images']}
    return dict(P=np.concatenate(P), N=np.concatenate(N), UV=np.concatenate(UV), T=np.concatenate(T), images=imgs)
