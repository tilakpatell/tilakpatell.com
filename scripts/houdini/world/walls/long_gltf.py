"""Minimal glTF reader into numpy (positions, uvs, triangles, world matrix applied)."""
import json, os
import numpy as np

CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def _acc(g, bins, i):
    a = g["accessors"][i]
    bv = g["bufferViews"][a["bufferView"]]
    dt = np.dtype(CT[a["componentType"]])
    n = NC[a["type"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", 0) or dt.itemsize * n
    buf = bins[bv["buffer"]]
    arr = np.ndarray((a["count"], n), dt, buf, off, (stride, dt.itemsize))
    return np.array(arr)


def _node_mats(g):
    out = {}
    def walk(ni, parent):
        nd = g["nodes"][ni]
        m = np.eye(4)
        if "matrix" in nd:
            m = np.array(nd["matrix"], float).reshape(4, 4).T
        else:
            t = np.eye(4); r = np.eye(4); s = np.eye(4)
            if "translation" in nd: t[:3, 3] = nd["translation"]
            if "rotation" in nd:
                x, y, z, w = nd["rotation"]
                r[:3, :3] = [[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                             [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                             [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]
            if "scale" in nd: s[:3, :3] = np.diag(nd["scale"])
            m = t @ r @ s
        m = parent @ m
        if "mesh" in nd:
            out.setdefault(nd["mesh"], []).append(m)
        for c in nd.get("children", []):
            walk(c, m)
    for sc in g.get("scenes", [{"nodes": list(range(len(g["nodes"])))}]):
        for ni in sc["nodes"]:
            walk(ni, np.eye(4))
    return out


def load(path):
    """Return dict(P (n,3) float64, UV (n,2), T (m,3) int64, image path of base colour)."""
    g = json.load(open(path))
    d = os.path.dirname(path)
    bins = [np.fromfile(os.path.join(d, b["uri"]), np.uint8) for b in g["buffers"]]
    mats = _node_mats(g)
    P, UV, T = [], [], []
    base = 0
    for mi, mesh in enumerate(g["meshes"]):
        for M in mats.get(mi, [np.eye(4)]):
            for pr in mesh["primitives"]:
                p = _acc(g, bins, pr["attributes"]["POSITION"]).astype(float)
                p = p @ M[:3, :3].T + M[:3, 3]
                uv = _acc(g, bins, pr["attributes"]["TEXCOORD_0"]).astype(float)
                t = _acc(g, bins, pr["indices"]).reshape(-1, 3).astype(np.int64)
                P.append(p); UV.append(uv); T.append(t + base); base += len(p)
    img = None
    for m in g.get("materials", []):
        bc = m.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        if bc:
            img = os.path.join(d, g["images"][g["textures"][bc["index"]]["source"]]["uri"])
    return dict(P=np.concatenate(P), UV=np.concatenate(UV), T=np.concatenate(T), image=img)
