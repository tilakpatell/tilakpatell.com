"""Load a near-rock scan's mesh in the glTF frame (metres, y up) from the
author's .blend export (npz) when there is one, else from the glTF."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import near_gltfio as gltfio  # noqa: E402

MASTER = 'C:/Users/tilak/tatooine-master'


def load(sid, master=MASTER):
    scans = os.path.join(master, 'walls', 'scans', sid)
    g = gltfio.load(os.path.join(scans, f'{sid}_8k.gltf'))
    npz = os.path.join(master, 'walls', 'work', 'near', f'{sid}_blend.npz')
    if os.path.exists(npz):
        # the glTF of these two is not at the size of the author's .blend (Poly Haven's listed size)
        z = np.load(npz)
        uv = z['UV'].copy(); uv[:, 1] = 1 - uv[:, 1]
        g.update(P=z['P'].astype(np.float64), N=z['N'].astype(np.float64), UV=uv, T=z['T'], source='blend')
    else:
        g['source'] = 'gltf'
    return g


def tri_normals(P, T):
    c = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    a = np.linalg.norm(c, axis=1)
    return c / (a[:, None] + 1e-20), a / 2
