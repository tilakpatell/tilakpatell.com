"""Weathering for Tatooine: what water, wind, blown sand, sun and age did.

    hython weather.py <in.usd> --kind rock|plaster|metal|wood|cloth --age 0..1 --out <folder>
        [--ground land.usd | --ground-y Y] [--around near.usd ...] [--wind wind.json]
        [--touch x,y,z ...] [--seed N] [--causes-only] [--preview]

Run it with the PC's line (PLAN.md): OMP_NUM_THREADS=4 ... nice -n 10 hython.

It works out the CAUSES on the thing (causes.py: sun, wind, blast, rain,
settle, foot, touch, edge and hollow; effects/__init__.py lists them), hands
them to the effect of the kind (effects/<kind>.py), and writes into <out>:

  causes.npz       every cause per sample, kept: a second run with another
                   age or kind skips the work when the geometry, the place
                   and the settings are the same (key in causes.json)
  causes.json      the key, the notes (what each cause was measured at), times
  masks/           the effect's masks: <name>.exr in the atlas (weather_st),
                   or, when the samples are the mesh points, npz only and
                   primvars weather_<name> in the layer
  textures/        arrays the effect gave as layer inputs
  weather.usda     THE LAYER: overs only. On every mesh, primvars (weather_st
                   or weather_<mask>) and a binding to a weathered copy of its
                   clean material, in which each touched shader input is a
                   chain of MaterialX mixes over the clean value and the
                   displacement is the clean one plus the effect's
  weathered.usda   in.usd with weather.usda over it: what the others reference

Samples: when the mesh's edges are already at the kind's FINENESS_M, the
samples are its points. Otherwise every polygon gets its own flat chart in
one atlas for the whole thing (primvar weather_st, faceVarying), and the
samples are the atlas texels inside the polygons.

Units: metres, USD frame (east, up, -north). The thing's centre is taken
off before the causes are worked out and put back after.
"""
import argparse
import hashlib
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import causes as C  # noqa: E402
import effects  # noqa: E402
from effects import Layer, Node, Result  # noqa: E402,F401

RECIPE = os.path.join(HERE, "..", "recipes", "tatooine", "weathering.json")
CAUSE_NAMES = ("sun_hours", "sun2_hours", "sun_dose", "wind", "blast", "rain_flow", "rain_catch",
               "rain_lip", "drip", "wet", "settle", "sky", "foot", "touch",
               "edge_1cm", "edge_10cm", "edge_1m", "hollow_1cm", "hollow_10cm", "hollow_1m")
VERSION = 3  # bump when a cause changes, so old caches are not used
log = C.log


# ================================================================ reading USD

def read_meshes(path, purpose_ok=("default", "render")):
    """Every visible mesh: world points, triangles, polygon of each triangle,
    material name per polygon, prim path, the face-vertex layout."""
    from pxr import Usd, UsdGeom, UsdShade
    stage = Usd.Stage.Open(path)
    cache = UsdGeom.XformCache(Usd.TimeCode.Default())
    out = []
    for prim in stage.Traverse():
        if not prim.IsA(UsdGeom.Mesh):
            continue
        img = UsdGeom.Imageable(prim)
        if img.ComputeVisibility() == UsdGeom.Tokens.invisible:
            continue
        if img.ComputePurpose() not in purpose_ok:
            continue
        mesh = UsdGeom.Mesh(prim)
        pts = mesh.GetPointsAttr().Get()
        cnt = mesh.GetFaceVertexCountsAttr().Get()
        idx = mesh.GetFaceVertexIndicesAttr().Get()
        if not pts or not cnt:
            continue
        pts = np.asarray(pts, np.float64)
        cnt = np.asarray(cnt, np.int64)
        idx = np.asarray(idx, np.int64)
        M = np.asarray(cache.GetLocalToWorldTransform(prim), np.float64)
        W = pts @ M[:3, :3] + M[3, :3]
        left = mesh.GetOrientationAttr().Get() == UsdGeom.Tokens.leftHanded
        if np.linalg.det(M[:3, :3]) < 0:
            left = not left
        # fan triangles
        start = np.concatenate([[0], np.cumsum(cnt)[:-1]])
        ntri = np.maximum(cnt - 2, 0)
        poly = np.repeat(np.arange(len(cnt)), ntri)
        k = np.arange(ntri.sum()) - np.repeat(np.cumsum(ntri) - ntri, ntri)
        s = start[poly]
        tri = np.stack([idx[s], idx[s + k + 1], idx[s + k + 2]], 1)
        corner = np.stack([s, s + k + 1, s + k + 2], 1)  # face-vertex index of each corner
        if left:
            tri = tri[:, [0, 2, 1]]
            corner = corner[:, [0, 2, 1]]
        # materials: the prim's own binding, and subsets
        mat_names = []
        face_mat = np.zeros(len(cnt), np.int64)
        def name_of(m):
            return str(m.GetPath()) if m else ""
        bound = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0]
        mat_names.append(name_of(bound))
        subsets = []
        for sub in UsdGeom.Subset.GetAllGeomSubsets(mesh):
            if sub.GetFamilyNameAttr().Get() not in ("materialBind", None):
                continue
            m = UsdShade.MaterialBindingAPI(sub.GetPrim()).ComputeBoundMaterial()[0]
            fi = np.asarray(sub.GetIndicesAttr().Get() or [], np.int64)
            if not len(fi):
                continue
            mat_names.append(name_of(m))
            face_mat[fi] = len(mat_names) - 1
            subsets.append((str(sub.GetPrim().GetPath()), fi))
        touch_pv = None
        pv = UsdGeom.PrimvarsAPI(prim).GetPrimvar("weather:touch")
        if pv and pv.HasValue():
            touch_pv = np.asarray(pv.ComputeFlattened(), np.float32)
        out.append(dict(path=str(prim.GetPath()), P=W, tri=tri, poly=poly, corner=corner,
                        counts=cnt, indices=idx, face_mat=face_mat, mat_names=mat_names,
                        subsets=subsets, touch_pv=touch_pv, n_fv=len(idx)))
    return stage, out


def tri_geometry(P, tri):
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    n = np.cross(b - a, c - a)
    ar = 0.5 * np.linalg.norm(n, axis=1)
    return a, b, c, n, ar


# ================================================================ samples

def point_samples(m, origin):
    """Samples are the mesh's own points, with area-weighted normals."""
    P = m["P"] - origin
    a, b, c, n, ar = tri_geometry(P, m["tri"])
    N = np.zeros_like(P)
    A = np.zeros(len(P))
    for k in range(3):
        np.add.at(N, m["tri"][:, k], n)
        np.add.at(A, m["tri"][:, k], ar / 3.0)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    mat = np.zeros(len(P), np.int64)
    mat[m["tri"][:, 0]] = m["face_mat"][m["poly"]]
    return P, N, A, mat


def polygon_frames(P, m):
    """A flat frame for every polygon: origin, u, v (metres)."""
    a, b, c, n, ar = tri_geometry(P, m["tri"])
    npoly = len(m["counts"])
    Np = np.zeros((npoly, 3))
    np.add.at(Np, m["poly"], n)
    Np /= np.maximum(np.linalg.norm(Np, axis=1, keepdims=True), 1e-12)
    start = np.concatenate([[0], np.cumsum(m["counts"])[:-1]])
    O = P[m["indices"][start]]
    E = P[m["indices"][start + 1]] - O
    U = E - (E * Np).sum(1, keepdims=True) * Np
    U /= np.maximum(np.linalg.norm(U, axis=1, keepdims=True), 1e-12)
    V = np.cross(Np, U)
    return O, U, V, Np


def atlas_layout(meshes, origin, texel, max_atlas, gutter=2):
    """One atlas for all polygons of all meshes. Returns per mesh the atlas
    pixel position of every face-vertex, and the atlas size."""
    charts = []
    for m in meshes:
        P = m["P"] - origin
        O, U, V, Np = polygon_frames(P, m)
        fv_poly = np.repeat(np.arange(len(m["counts"])), m["counts"])
        q = P[m["indices"]] - O[fv_poly]
        x = (q * U[fv_poly]).sum(1)
        y = (q * V[fv_poly]).sum(1)
        npoly = len(m["counts"])
        x0 = np.full(npoly, np.inf); np.minimum.at(x0, fv_poly, x)
        y0 = np.full(npoly, np.inf); np.minimum.at(y0, fv_poly, y)
        x1 = np.full(npoly, -np.inf); np.maximum.at(x1, fv_poly, x)
        y1 = np.full(npoly, -np.inf); np.maximum.at(y1, fv_poly, y)
        charts.append(dict(x=x, y=y, x0=x0, y0=y0, w=x1 - x0, h=y1 - y0, Np=Np, fv_poly=fv_poly))
    t = texel
    while True:
        Ws = [np.ceil(ch["w"] / t).astype(np.int64) + 1 + 2 * gutter for ch in charts]
        Hs = [np.ceil(ch["h"] / t).astype(np.int64) + 1 + 2 * gutter for ch in charts]
        Wall, Hall = np.concatenate(Ws), np.concatenate(Hs)
        total = int((Wall * Hall).sum())
        size = 256
        while size * size < total * 1.12 or size < Wall.max():
            size *= 2
        if size <= max_atlas:
            pos = _shelf_pack(Wall, Hall, size)
            if pos is not None:
                break
            if size * 2 <= max_atlas:
                size *= 2
                pos = _shelf_pack(Wall, Hall, size)
                if pos is not None:
                    break
        t *= 1.25
    k = 0
    for m, ch, Wm in zip(meshes, charts, Ws):
        n = len(Wm)
        px, py = pos[k:k + n, 0], pos[k:k + n, 1]
        k += n
        fp = ch["fv_poly"]
        m["fv_px"] = np.stack([px[fp] + gutter + (ch["x"] - ch["x0"][fp]) / t + 0.5,
                               py[fp] + gutter + (ch["y"] - ch["y0"][fp]) / t + 0.5], 1)
        m["poly_N"] = ch["Np"]
    return size, t


def _shelf_pack(W, H, size):
    order = np.argsort(-H, kind="stable")
    pos = np.zeros((len(W), 2), np.int64)
    x = y = shelf = 0
    Wl, Hl = W.tolist(), H.tolist()
    for i in order.tolist():
        w, h = Wl[i], Hl[i]
        if x + w > size:
            y += shelf
            x = shelf = 0
        if y + h > size:
            return None
        pos[i] = (x, y)
        x += w
        shelf = max(shelf, h)
    return pos


def atlas_samples(m, origin, size, texel):
    """Every atlas texel whose centre lies in one of the mesh's triangles."""
    P = m["P"] - origin
    fv = m["fv_px"]
    cr = m["corner"]
    A2, B2, C2 = fv[cr[:, 0]], fv[cr[:, 1]], fv[cr[:, 2]]
    lo = np.floor(np.minimum(np.minimum(A2, B2), C2) - 0.5).astype(np.int64)
    hi = np.ceil(np.maximum(np.maximum(A2, B2), C2) - 0.5).astype(np.int64)
    bw = np.maximum(hi[:, 0] - lo[:, 0] + 1, 1)
    bh = np.maximum(hi[:, 1] - lo[:, 1] + 1, 1)
    out_px, out_tri, out_w = [], [], []
    ntri = len(cr)
    chunk = 400000
    for s0 in range(0, ntri, chunk):
        sl = slice(s0, min(ntri, s0 + chunk))
        nn = (bw[sl] * bh[sl])
        t_id = np.repeat(np.arange(sl.start, sl.stop), nn)
        k = np.arange(nn.sum()) - np.repeat(np.cumsum(nn) - nn, nn)
        px = lo[t_id, 0] + k % bw[t_id]
        py = lo[t_id, 1] + k // bw[t_id]
        cx, cy = px + 0.5, py + 0.5
        a, b, c = A2[t_id], B2[t_id], C2[t_id]
        d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
        d = np.where(np.abs(d) < 1e-12, 1e-12, d)
        w0 = ((b[:, 1] - c[:, 1]) * (cx - c[:, 0]) + (c[:, 0] - b[:, 0]) * (cy - c[:, 1])) / d
        w1 = ((c[:, 1] - a[:, 1]) * (cx - c[:, 0]) + (a[:, 0] - c[:, 0]) * (cy - c[:, 1])) / d
        w2 = 1 - w0 - w1
        e = -1e-6
        ins = (w0 >= e) & (w1 >= e) & (w2 >= e)
        out_px.append(np.stack([px[ins], py[ins]], 1))
        out_tri.append(t_id[ins])
        out_w.append(np.stack([w0[ins], w1[ins], w2[ins]], 1))
    px = np.concatenate(out_px)
    tri_id = np.concatenate(out_tri)
    w = np.concatenate(out_w)
    # one sample per texel (shared diagonals give two)
    flat = px[:, 1] * size + px[:, 0]
    flat, first = np.unique(flat, return_index=True)
    px, tri_id, w = px[first], tri_id[first], w[first]
    t = m["tri"][tri_id]
    S = P[t[:, 0]] * w[:, :1] + P[t[:, 1]] * w[:, 1:2] + P[t[:, 2]] * w[:, 2:]
    N = m["poly_N"][m["poly"][tri_id]]
    A = np.full(len(S), texel * texel)
    mat = m["face_mat"][m["poly"][tri_id]]
    return S, N, A, mat, flat


# ================================================================ around and ground

def sample_surface(path, spacing, centre, radius, origin, seed=7):
    """Points on every mesh of a USD within `radius` (horizontal) of centre,
    about `spacing` apart, local to origin."""
    if not path:
        return np.zeros((0, 3))
    _, ms = read_meshes(path)
    out = []
    for m in ms:
        P = m["P"] - origin
        a, b, c, n, ar = tri_geometry(P, m["tri"])
        mid = (a + b + c) / 3.0
        d = np.linalg.norm((mid - centre)[:, [0, 2]], axis=1)
        keep = d < radius
        if not keep.any():
            continue
        a, b, c, ar = a[keep], b[keep], c[keep], ar[keep]
        k = np.maximum(1, np.round(ar / (spacing * spacing)).astype(np.int64))
        ti = np.repeat(np.arange(len(ar)), k)
        r = C.rand_at(np.stack([ti, np.arange(len(ti)), np.zeros(len(ti))], 1).astype(float), seed, 1.0)
        r2 = C.rand_at(np.stack([np.arange(len(ti)), ti, np.ones(len(ti))], 1).astype(float), seed, 1.0)
        s = np.sqrt(r)
        w0, w1 = 1 - s, s * (1 - r2)
        out.append(a[ti] * w0[:, None] + b[ti] * w1[:, None] + c[ti] * (1 - w0 - w1)[:, None])
        out.append(np.concatenate([a, b, c]))
    return np.concatenate(out) if out else np.zeros((0, 3))


def read_wind(rs, path=None, place=None):
    """The unit vector the main wind comes FROM (USD frame) and its source.
    planet/wind.json gives bearings clockwise from true north: the region's
    'from', or a named place's; its 'varies' sets the spread of directions."""
    W = rs["wind"]
    p = path or W["file"]
    if p and os.path.exists(p):
        with open(p) as f:
            d = json.load(f)
        if "region" in d:
            r = d["region"]
            pl = (d.get("places") or {}).get(place or "", {})
            az = pl.get("from", r.get("from"))
            spread = (r.get("varies") or {}).get("directionDeg")
            if spread:
                W["azimuthSpreadDeg"] = float(spread)
            a = math.radians(az)
            return np.array([math.sin(a), 0.0, -math.cos(a)]), f"{p} ({d.get('by', '')} v{d.get('version', '')}): from {az} deg" + (f" at {place}" if pl else ", the region's")
        az = d.get("fromAzimuthDeg", d.get("fromDeg"))
        if az is None and "from" in d:
            v = np.asarray(d["from"], float)
            return C.unit(v * [1, 0, 1]), f"{p}"
        if az is not None:
            a = math.radians(az)
            return np.array([math.sin(a), 0.0, -math.cos(a)]), f"{p}: from {az} deg"
    fb = W["fallback"]
    a = math.radians(fb["fromAzimuthDeg"])
    return np.array([math.sin(a), 0.0, -math.cos(a)]), "ours: " + fb["source"]


# ================================================================ the samples object the effect sees

class Causes:
    def __init__(self, arrays, S, seed, materials, parts, wind_from, sun_dir):
        self.__dict__.update(arrays)
        self.P, self.N, self.area = S["P"], S["N"], S["area"]
        self.spacing = S["spacing"]
        self.material, self.materials = S["mat"], materials
        self.part, self.parts = S["part"], parts
        self.seed = seed
        self.rand = C.rand_at(self.P + S["origin"], seed)
        self.wind_dir, self.sun_dir = wind_from, sun_dir
        self._origin = S["origin"]

    def noise(self, scale_m, octaves=1, seed=0):
        """Smooth -1..1 noise, stable in the world (not in the thing)."""
        return C.value_noise(self.P + self._origin, scale_m, self.seed + 101 * (seed + 1), octaves)

    def __len__(self):
        return len(self.P)


# ================================================================ cache

def cache_key(meshes, rs, kind_fineness, args, wind_from):
    h = hashlib.sha1()
    h.update(str(VERSION).encode())
    for m in meshes:
        h.update(m["path"].encode())
        h.update(np.ascontiguousarray(m["P"][::max(1, len(m["P"]) // 200000)]).tobytes())
        h.update(np.ascontiguousarray(m["indices"][::max(1, len(m["indices"]) // 200000)]).tobytes())
        h.update(str(len(m["P"])).encode())
    keep = {k: rs[k] for k in rs if k not in ("what",)}
    h.update(json.dumps(keep, sort_keys=True).encode())
    h.update(json.dumps([kind_fineness, args.ground_y, wind_from.tolist(), args.touch, args.max_atlas, rs["wind"]["azimuthSpreadDeg"]]).encode())
    for p in [args.ground] + (args.around or []):
        if p and os.path.exists(p):
            st = os.stat(p)
            h.update(f"{p}{st.st_size}{st.st_mtime}".encode())
    return h.hexdigest()


# ================================================================ writing

def write_exr(path, img):
    import OpenImageIO as oiio
    img = np.ascontiguousarray(img, np.float32)
    ch = 1 if img.ndim == 2 else img.shape[2]
    spec = oiio.ImageSpec(img.shape[1], img.shape[0], ch, oiio.HALF)
    spec.attribute("compression", "zip")
    o = oiio.ImageOutput.create(path)
    o.open(path, spec)
    o.write_image(img)
    o.close()


def gutter_index(flat, size, steps=4):
    """For every texel of the atlas, the sample it takes its value from:
    its own inside a chart, the nearest one (up to `steps` texels) in the
    gutters round it, -1 elsewhere. Worked out once per atlas."""
    src = np.full(size * size, -1, np.int32)
    src[flat] = np.arange(len(flat), dtype=np.int32)
    src = src.reshape(size, size)
    for _ in range(steps):
        empty = src < 0
        if not empty.any():
            break
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            nb = np.roll(src, sh, ax)
            take = empty & (nb >= 0) & (src < 0)
            src[take] = nb[take]
    return src.ravel()


def dilate(img, filled, steps=4):
    """Push values into empty texels (gutters), so filtering does not bleed
    black into the edges of a chart."""
    img = img.copy()
    filled = filled.copy()
    for _ in range(steps):
        if filled.all():
            break
        acc = np.zeros_like(img)
        cnt = np.zeros(filled.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sh = np.roll(np.roll(filled, dy, 0), dx, 1)
            v = np.roll(np.roll(img, dy, 0), dx, 1)
            acc += v * (sh[..., None] if img.ndim == 3 else sh)
            cnt += sh
        new = (~filled) & (cnt > 0)
        div = np.maximum(cnt, 1)
        img[new] = (acc / (div[..., None] if img.ndim == 3 else div))[new]
        filled |= new
    return img


class Writer:
    """Turns per-sample arrays into textures (atlas) or primvars (points)."""

    def __init__(self, out, mode, meshes, S, size=None):
        self.out, self.mode, self.meshes, self.S, self.size = out, mode, meshes, S, size
        self.prim_arrays = {}  # name -> list per mesh of arrays (points mode)
        self.files = {}

    def put(self, name, arr, folder):
        """Store an array; returns how a material reads it:
        ('file', rel path) or ('primvar', primvar name)."""
        arr = np.asarray(arr, np.float32)
        if self.mode == "atlas":
            ch = 1 if arr.ndim == 1 else arr.shape[1]
            if self.S.get("gutter") is None:
                self.S["gutter"] = gutter_index(self.S["flat"], self.size)
            g = self.S["gutter"]
            img = np.zeros((self.size * self.size, ch), np.float32)
            ok = g >= 0
            img[ok] = arr.reshape(len(arr), ch)[g[ok]]
            img = img.reshape(self.size, self.size, ch)
            rel = f"{folder}/{name}.exr"
            os.makedirs(os.path.join(self.out, folder), exist_ok=True)
            write_exr(os.path.join(self.out, rel), img[..., 0] if ch == 1 else img)
            return ("file", rel, ch)
        pv = "weather_" + name
        self.prim_arrays[pv] = arr
        return ("primvar", pv, 1 if arr.ndim == 1 else arr.shape[1])


SS_TO_OPENPBR = {"metalness": "base_metalness", "coat": "coat_weight", "specular": "specular_weight",
                 "subsurface": "subsurface_weight", "transmission": "transmission_weight"}


def write_layer(in_path, stage, meshes, S, writer, result, kind, age, out):
    """weather.usda (overs only) and weathered.usda (in.usd with it on top)."""
    from pxr import Sdf, Usd, UsdShade, UsdGeom, Vt, Gf
    layer_path = os.path.join(out, "weather.usda")
    lay = Sdf.Layer.CreateNew(layer_path) if not os.path.exists(layer_path) else Sdf.Layer.FindOrOpen(layer_path)
    lay.Clear()
    lay.customLayerData = {"weathering": {"kind": kind, "age": float(age), "source": os.path.abspath(in_path)}}
    st = Usd.Stage.Open(lay)
    root = stage.GetDefaultPrim()
    if root:
        st.SetDefaultPrim(st.OverridePrim(root.GetPath()))
    # what each mask and array is read from
    refs = {}
    for name, arr in result.masks.items():
        refs["mask:" + name] = writer.put(name, arr, "masks")
    tex_n = 0

    def value_ref(v, want):
        nonlocal tex_n
        if isinstance(v, (Node, int, float, tuple, list)) and not (isinstance(v, (list, tuple)) and len(v) > 4):
            return v
        a = np.asarray(v, np.float32)
        tex_n += 1
        return writer.put(f"t{tex_n:02d}", a, "textures")

    disp_ref = None
    if result.displacement is not None:
        d = np.asarray(result.displacement, np.float32)
        disp_ref = writer.put("displacement", d, "textures")
        disp_bound = float(np.abs(d).max())
    else:
        disp_bound = 0.0
    layers = [(L, {k: value_ref(v, k) for k, v in L.inputs.items()}) for L in result.layers]

    # primvars on the meshes
    for mi, m in enumerate(meshes):
        p = st.OverridePrim(m["path"])
        pva = UsdGeom.PrimvarsAPI(p)
        if writer.mode == "atlas":
            uv = m["fv_px"] / writer.size
            uv = np.stack([uv[:, 0], 1.0 - uv[:, 1]], 1).astype(np.float32)
            pv = pva.CreatePrimvar("weather_st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.faceVarying)
            pv.Set(Vt.Vec2fArray.FromNumpy(uv))
        else:
            sl = S["mesh_slices"][mi]
            for name, arr in writer.prim_arrays.items():
                a = arr[sl]
                if a.ndim == 1:
                    pv = pva.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex)
                    pv.Set(Vt.FloatArray.FromNumpy(np.ascontiguousarray(a)))
                else:
                    pv = pva.CreatePrimvar(name, Sdf.ValueTypeNames.Color3fArray, UsdGeom.Tokens.vertex)
                    pv.Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(a)))
        if disp_bound > 0:
            old = 0.0
            src = stage.GetPrimAtPath(m["path"])
            a = src.GetAttribute("primvars:karma:object:displacementbound")
            if a and a.HasValue():
                old = float(a.Get())
            b = p.CreateAttribute("primvars:karma:object:displacementbound", Sdf.ValueTypeNames.Float)
            b.Set(old + disp_bound * 1.1)

    # weathered copies of each clean material
    mat_paths = sorted({n for m in meshes for n in m["mat_names"]})
    base = (str(root.GetPath()) if root else "") + "/Weathered"
    st.DefinePrim(base, "Scope")
    new_of = {}
    for i, mp in enumerate(mat_paths):
        nm = (mp.rsplit("/", 1)[-1] if mp else "clean") + f"_{kind}"
        dst = f"{base}/{nm}"
        src = stage.GetPrimAtPath(mp) if mp else None
        build_material(st, src, dst, layers, refs, disp_ref, writer.mode)
        new_of[mp] = dst
    for m in meshes:
        p = st.OverridePrim(m["path"])
        UsdShade.MaterialBindingAPI.Apply(p).Bind(UsdShade.Material(st.GetPrimAtPath(new_of[m["mat_names"][0]])))
        for j, (sp, fi) in enumerate(m["subsets"]):
            q = st.OverridePrim(sp)
            UsdShade.MaterialBindingAPI.Apply(q).Bind(UsdShade.Material(st.GetPrimAtPath(new_of[m["mat_names"][j + 1]])))
    lay.Save()
    top = os.path.join(out, "weathered.usda")
    rel_in = os.path.relpath(os.path.abspath(in_path), out).replace("\\", "/")
    tl = Sdf.Layer.CreateAnonymous(".usda")
    tl.subLayerPaths.append("./weather.usda")
    tl.subLayerPaths.append(rel_in if not rel_in.startswith("..") or len(rel_in) < 200 else os.path.abspath(in_path))
    if root:
        tl.defaultPrim = root.GetName()
    tl.Export(top)
    return layer_path, top


def _copy_network(src, dst_stage, dst_path, src_root, dst_root):
    """Copy a material's shaders and node graphs by value, with connections
    moved to the new place."""
    from pxr import Sdf, UsdShade
    p = dst_stage.DefinePrim(dst_path, src.GetTypeName() or "Scope")
    for a in src.GetAttributes():
        if not a.IsAuthored() and not a.HasValue():
            continue
        na = p.CreateAttribute(a.GetName(), a.GetTypeName(), a.IsCustom())
        v = a.Get()
        if v is not None:
            na.Set(v)
        conns = a.GetConnections()
        if conns:
            na.SetConnections([Sdf.Path(str(c).replace(src_root, dst_root, 1)) if str(c).startswith(src_root) else c
                               for c in conns])
    for ch in src.GetChildren():
        _copy_network(ch, dst_stage, f"{dst_path}/{ch.GetName()}", src_root, dst_root)


def build_material(st, src, dst, layers, refs, disp_ref, mode):
    from pxr import Sdf, UsdShade
    if src and src.IsValid():
        _copy_network(src, st, dst, str(src.GetPath()), dst)
    mat = UsdShade.Material.Define(st, dst)
    surf = None
    if src:
        for ctx in ("mtlx", ""):
            surf = mat.ComputeSurfaceSource(ctx)[0]
            if surf and surf.GetPrim().IsValid():
                break
    if not surf or not surf.GetPrim().IsValid():
        sh = UsdShade.Shader.Define(st, dst + "/surface")
        sh.SetShaderId("ND_standard_surface_surfaceshader")
        mat.CreateSurfaceOutput("mtlx").ConnectToSource(sh.ConnectableAPI(), "out")
        surf = sh
    sid = surf.GetShaderId() or ""
    openpbr = "open_pbr" in sid
    n_node = [0]

    def node(nid, name=None):
        n_node[0] += 1
        sh = UsdShade.Shader.Define(st, f"{dst}/w{n_node[0]:03d}_{name or nid[3:]}")
        sh.SetShaderId(nid)
        return sh

    def reader(ref, ty):
        """A node that reads a texture or primvar of type float or color3."""
        kind, what, ch = ref
        t = "float" if ty == "float" else "color3"
        if kind == "file":
            im = node(f"ND_image_{t}", "img")
            im.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(Sdf.AssetPath("../" + what if False else what))
            uv = node("ND_geompropvalue_vector2", "st")
            uv.CreateInput("geomprop", Sdf.ValueTypeNames.String).Set("weather_st")
            im.CreateInput("texcoord", Sdf.ValueTypeNames.Float2).ConnectToSource(uv.ConnectableAPI(), "out")
            return im
        g = node(f"ND_geompropvalue_{t}", "pv")
        g.CreateInput("geomprop", Sdf.ValueTypeNames.String).Set(what)
        return g

    def as_source(v, ty):
        """(shader, None) to connect or (None, value)."""
        T = Sdf.ValueTypeNames.Float if ty == "float" else Sdf.ValueTypeNames.Color3f
        if isinstance(v, tuple) and len(v) == 3 and isinstance(v[0], str) and v[0] in ("file", "primvar"):
            return reader(v, ty), None
        if isinstance(v, Node):
            return make_node(v), None
        if ty == "float":
            return None, float(v if not isinstance(v, (list, tuple)) else v[0])
        if isinstance(v, (int, float)):
            v = (v, v, v)
        return None, tuple(float(x) for x in v)

    def make_node(v):
        """ND_<category>_<type>; inputs: float, str, 3-tuple (vector3, or
        color3 when the input's name has 'color' or is 'in1'/'in2' of a
        color node), a mask name as ('mask', name), or another Node."""
        n = node(f"ND_{v.category}_{v.type}", v.category)
        for k, x in v.inputs.items():
            if isinstance(x, Node):
                T = Sdf.ValueTypeNames.Color3f if x.type.startswith("color3") else (
                    Sdf.ValueTypeNames.Float3 if x.type.startswith("vector3") else Sdf.ValueTypeNames.Float)
                n.CreateInput(k, T).ConnectToSource(make_node(x).ConnectableAPI(), "out")
            elif isinstance(x, tuple) and len(x) == 2 and x[0] == "mask":
                n.CreateInput(k, Sdf.ValueTypeNames.Float).ConnectToSource(reader(refs["mask:" + x[1]], "float").ConnectableAPI(), "out")
            elif isinstance(x, str):
                n.CreateInput(k, Sdf.ValueTypeNames.String).Set(x)
            elif isinstance(x, (list, tuple)):
                T = Sdf.ValueTypeNames.Color3f if ("color" in k or v.type.startswith("color3")) else Sdf.ValueTypeNames.Float3
                n.CreateInput(k, T).Set(tuple(float(y) for y in x))
            else:
                n.CreateInput(k, Sdf.ValueTypeNames.Float).Set(float(x))
        return n

    def mask_source(mk):
        if isinstance(mk, str):
            return reader(refs["mask:" + mk], "float"), None
        return None, float(mk)

    def hook(inp_name, ty, src_shader, src_value):
        T = Sdf.ValueTypeNames.Float if ty == "float" else Sdf.ValueTypeNames.Color3f
        def setin(n, k, sh, val):
            i = n.CreateInput(k, T)
            if sh is not None:
                i.ConnectToSource(sh.ConnectableAPI(), "out")
            else:
                i.Set(val)
        return setin

    # the chain over each touched input
    touched = {}
    for L, vals in layers:
        for k, v in vals.items():
            touched.setdefault(k, []).append((L, v))
    for k, chain in touched.items():
        name = SS_TO_OPENPBR.get(k, k) if openpbr else k
        inp = surf.GetInput(name)
        ty = "color3" if ("color" in name) else "float"
        T = Sdf.ValueTypeNames.Color3f if ty == "color3" else Sdf.ValueTypeNames.Float
        if not inp:
            inp = surf.CreateInput(name, T)
        cur_sh, cur_val = None, inp.Get()
        conn = inp.GetConnectedSources()[0] if inp.HasConnectedSource() else []
        cur_out = "out"
        if conn:
            cur_sh = UsdShade.Shader(conn[0].source.GetPrim())
            cur_out = conn[0].sourceName
        if cur_val is None and cur_sh is None:
            cur_val = (0.8, 0.8, 0.8) if ty == "color3" else 0.5
        t = "color3" if ty == "color3" else "float"
        for L, v in chain:
            fg_sh, fg_val = as_source(v, ty)
            mk_sh, mk_val = mask_source(L.mask)
            if L.blend == "multiply":
                mul = node(f"ND_multiply_{t}", "mul")
                _connect(mul, "in1", T, cur_sh, cur_val, cur_out)
                _connect(mul, "in2", T, fg_sh, fg_val)
                fg_sh, fg_val = mul, None
            elif L.blend == "add":
                add = node(f"ND_add_{t}", "add")
                _connect(add, "in1", T, cur_sh, cur_val, cur_out)
                _connect(add, "in2", T, fg_sh, fg_val)
                fg_sh, fg_val = add, None
            mix = node(f"ND_mix_{t}", L.name)
            _connect(mix, "fg", T, fg_sh, fg_val)
            _connect(mix, "bg", T, cur_sh, cur_val, cur_out)
            _connect(mix, "mix", Sdf.ValueTypeNames.Float, mk_sh, mk_val)
            cur_sh, cur_val, cur_out = mix, None, "out"
        inp.ClearSources() if hasattr(inp, "ClearSources") else inp.DisconnectSource()
        inp.ConnectToSource(cur_sh.ConnectableAPI(), cur_out)

    if disp_ref is not None:
        dout = mat.GetDisplacementOutput("mtlx") or mat.CreateDisplacementOutput("mtlx")
        old = dout.GetConnectedSources()[0] if dout.HasConnectedSource() else []
        rd = reader(disp_ref, "float")
        total_sh, total_out = rd, "out"
        if old:
            od = UsdShade.Shader(old[0].source.GetPrim())
            di = od.GetInput("displacement")
            sc = od.GetInput("scale")
            if di and (od.GetShaderId() or "").endswith("displacement_float"):
                s_sh, s_val, s_out = None, di.Get(), "out"
                if di.HasConnectedSource():
                    c0 = di.GetConnectedSources()[0][0]
                    s_sh, s_out = UsdShade.Shader(c0.source.GetPrim()), c0.sourceName
                scale = sc.Get() if sc and sc.Get() is not None else 1.0
                mul = node("ND_multiply_float", "dscale")
                _connect(mul, "in1", Sdf.ValueTypeNames.Float, s_sh, s_val if s_val is not None else 0.0, s_out)
                mul.CreateInput("in2", Sdf.ValueTypeNames.Float).Set(float(scale))
                add = node("ND_add_float", "dsum")
                add.CreateInput("in1", Sdf.ValueTypeNames.Float).ConnectToSource(mul.ConnectableAPI(), "out")
                add.CreateInput("in2", Sdf.ValueTypeNames.Float).ConnectToSource(rd.ConnectableAPI(), "out")
                total_sh = add
        dsp = node("ND_displacement_float", "displacement")
        dsp.CreateInput("displacement", Sdf.ValueTypeNames.Float).ConnectToSource(total_sh.ConnectableAPI(), total_out)
        dsp.CreateInput("scale", Sdf.ValueTypeNames.Float).Set(1.0)
        dout.ConnectToSource(dsp.ConnectableAPI(), "out")


def _connect(n, k, T, sh, val, out="out"):
    i = n.CreateInput(k, T)
    if sh is not None:
        i.ConnectToSource(sh.ConnectableAPI(), out)
    elif val is not None:
        i.Set(val)


# ================================================================ main

def peak_gb():
    """This process's peak memory, GB (Windows), for the record."""
    try:
        import ctypes
        from ctypes import wintypes

        class PMC(ctypes.Structure):
            _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                        ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                        ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]
        c = PMC()
        c.cb = ctypes.sizeof(PMC)
        k = ctypes.windll.kernel32
        k.GetCurrentProcess.restype = wintypes.HANDLE
        ctypes.windll.psapi.GetProcessMemoryInfo(k.GetCurrentProcess(), ctypes.byref(c), c.cb)
        return round(c.PeakWorkingSetSize / 2 ** 30, 2)
    except Exception:
        return None


def build_samples(meshes, origin, fineness, max_atlas):
    edges = []
    for m in meshes:
        P = m["P"]
        t = m["tri"][:: max(1, len(m["tri"]) // 50000)]
        edges.append(np.linalg.norm(P[t[:, 0]] - P[t[:, 1]], axis=1))
    med = float(np.median(np.concatenate(edges)))
    # a mesh as fine as about three times the kind's spacing, or any big
    # scan, is sampled at its own points: an atlas of it would be larger
    # than the mesh and say nothing more
    faces = sum(len(m["counts"]) for m in meshes)
    mode = "points" if (med <= 3.0 * fineness or faces > 300000) else "atlas"
    S = {"origin": origin, "mode": mode, "median_edge": med}
    Ps, Ns, As, Ms, parts, flats, slices = [], [], [], [], [], [], []
    k = 0
    if mode == "atlas":
        size, texel = atlas_layout(meshes, origin, fineness, max_atlas)
        S["size"], S["texel"] = size, texel
    for mi, m in enumerate(meshes):
        if mode == "points":
            P, N, A, mat = point_samples(m, origin)
        else:
            P, N, A, mat, flat = atlas_samples(m, origin, S["size"], S["texel"])
            flats.append(flat)
        Ps.append(P); Ns.append(N); As.append(A); Ms.append(mat)
        parts.append(np.full(len(P), mi, np.int64))
        slices.append(slice(k, k + len(P)))
        k += len(P)
    S["P"] = np.concatenate(Ps)
    S["N"] = np.concatenate(Ns)
    S["area"] = np.concatenate(As)
    S["mat_local"] = np.concatenate(Ms)
    S["part"] = np.concatenate(parts)
    S["mesh_slices"] = slices
    if flats:
        S["flat"] = np.concatenate(flats)
        # two meshes cannot share a texel: the atlas is one layout
    S["spacing"] = float(np.sqrt(np.median(S["area"]))) if mode == "atlas" else med
    return S


def touch_sources(meshes, S, words, extra_pts, radius):
    src = np.zeros(len(S["P"]), bool)
    for mi, m in enumerate(meshes):
        sl = S["mesh_slices"][mi]
        if any(w in m["path"].lower().rsplit("/", 1)[-1] for w in words):
            src[sl] = True
        loc = S["mat_local"][sl]
        for j, nm in enumerate(m["mat_names"]):
            label = nm.lower().rsplit("/", 1)[-1]
            sub = m["subsets"][j - 1][0].lower().rsplit("/", 1)[-1] if j > 0 else ""
            if any(w in label or w in sub for w in words):
                src[sl][loc == j] = True
                idx = np.arange(sl.start, sl.stop)[loc == j]
                src[idx] = True
        if m["touch_pv"] is not None and S["mode"] == "points" and len(m["touch_pv"]) == sl.stop - sl.start:
            src[sl] |= m["touch_pv"] > 0.5
    for p in extra_pts:
        d = np.linalg.norm(S["P"] - (np.asarray(p) - S["origin"]), axis=1)
        src |= d < 0.5 * radius
    return src


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("usd")
    ap.add_argument("--kind", required=True, choices=effects.KINDS)
    ap.add_argument("--age", type=float, default=0.5)
    ap.add_argument("--out", required=True)
    ap.add_argument("--ground", default=None, help="a USD of the ground under the thing (the land)")
    ap.add_argument("--ground-y", type=float, default=None, help="flat ground at this world y")
    ap.add_argument("--around", action="append", default=[], help="USDs that cast shade and shelter")
    ap.add_argument("--around-radius", type=float, default=60.0)
    ap.add_argument("--wind", default=None, help="wind JSON; default the recipe's (planet/wind.json)")
    ap.add_argument("--place", default=None, help="a place in the wind file (canyon_mouth, mos_eisley, jabba_palace)")
    ap.add_argument("--touch", action="append", default=[], help="x,y,z world point that hands and feet touch")
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--max-atlas", type=int, default=None)
    ap.add_argument("--fineness", type=float, default=None, help="override the kind's FINENESS_M")
    ap.add_argument("--causes-only", action="store_true", help="work out and keep the causes, no effect")
    ap.add_argument("--effect", default=None, help="an effect file to use instead of effects/<kind>.py (to try one out)")
    ap.add_argument("--recipe", default=RECIPE)
    a = ap.parse_args(argv)
    t0 = time.time()
    with open(a.recipe) as f:
        rs = json.load(f)
    seed = rs["seed"] if a.seed is None else a.seed
    max_atlas = a.max_atlas or rs["cells"]["maxAtlas"]
    a.max_atlas = max_atlas
    eff = effects.load(a.kind)
    if a.effect:
        import importlib.util
        spec = importlib.util.spec_from_file_location("effect_under_test", a.effect)
        eff = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(eff)
    fineness = a.fineness or eff.FINENESS_M
    os.makedirs(a.out, exist_ok=True)

    stage, meshes = read_meshes(a.usd)
    if not meshes:
        raise SystemExit(f"no meshes in {a.usd}")
    allP = np.concatenate([m["P"] for m in meshes])
    lo, hi = allP.min(0), allP.max(0)
    origin = np.round((lo + hi) / 2.0, 1)
    nf = sum(len(m["counts"]) for m in meshes)
    log(f"{len(meshes)} meshes, {nf} faces, {len(allP)} points, size {np.round(hi - lo, 2).tolist()} m")
    wind_from, wind_src = read_wind(rs, a.wind, a.place)
    S = build_samples(meshes, origin, fineness, max_atlas)
    log(f"samples: {S['mode']}, {len(S['P'])}, spacing {S['spacing'] * 1000:.1f} mm"
        + (f", atlas {S['size']} at {S['texel'] * 1000:.1f} mm" if S["mode"] == "atlas" else ""))
    materials = sorted({n for m in meshes for n in m["mat_names"]})
    S["mat"] = np.zeros(len(S["P"]), np.int64)
    for mi, m in enumerate(meshes):
        sl = S["mesh_slices"][mi]
        lut = np.array([materials.index(n) for n in m["mat_names"]])
        S["mat"][sl] = lut[S["mat_local"][sl]]

    key = cache_key(meshes, rs, fineness, a, wind_from)
    npz = os.path.join(a.out, "causes.npz")
    meta_path = os.path.join(a.out, "causes.json")
    arrays = None
    if os.path.exists(npz) and os.path.exists(meta_path):
        with open(meta_path) as f:
            meta = json.load(f)
        if meta.get("key") == key:
            z = np.load(npz)
            arrays = {k: z[k] for k in CAUSE_NAMES}
            log("causes: kept from the last run")
    if arrays is None:
        centre = (lo + hi) / 2.0 - origin
        around = []
        if a.ground:
            g = sample_surface(a.ground, 0.1, centre, a.around_radius, origin)
            around.append((g, 0.15))
        for p in a.around:
            q = sample_surface(p, 0.05, centre, a.around_radius, origin)
            around.append((q, 0.08))
        gpts = around[0][0] if a.ground else None
        gy = None if a.ground_y is None else a.ground_y - origin[1]
        src = touch_sources(meshes, S, rs["touch"]["names"], [[float(x) for x in t.split(",")] for t in a.touch],
                            rs["touch"]["radiusM"])
        arrays, notes = C.compute(S, rs, wind_from, fineness, ground=gpts, ground_y=gy, touch_src=src,
                                  around=around, max_cells=rs["cells"]["maxMapCells"])
        np.savez_compressed(npz, **arrays)
        meta = {"key": key, "version": VERSION, "usd": os.path.abspath(a.usd), "mode": S["mode"],
                "samples": int(len(S["P"])), "spacingM": S["spacing"], "origin": origin.tolist(),
                "wind": {"from": wind_from.tolist(), "source": wind_src}, "notes": notes,
                "faces": nf, "seconds": round(time.time() - t0, 1), "peakGB": peak_gb(),
                "threads": os.environ.get("HOUDINI_MAXTHREADS", "?")}
        if S["mode"] == "atlas":
            meta["atlas"] = {"size": S["size"], "texelM": S["texel"], "primvar": "weather_st"}
        with open(meta_path, "w") as f:
            json.dump(meta, f, indent=1)
        log(f"causes kept in {npz}")
    lat = rs["place"]["latDeg"]
    sd = C.sun_dir(lat, 0.0, 0.0)
    c = Causes(arrays, S, seed, materials, [m["path"] for m in meshes], wind_from, sd)
    if a.causes_only:
        log(f"done in {time.time() - t0:.0f}s (causes only)")
        return c, S, meshes
    res = eff.effect(c, float(a.age)) or Result()
    writer = Writer(a.out, S["mode"], meshes, S, S.get("size"))
    lp, top = write_layer(a.usd, stage, meshes, S, writer, res, a.kind, a.age, a.out)
    with open(os.path.join(a.out, "weather.json"), "w") as f:
        json.dump({"kind": a.kind, "age": a.age, "masks": sorted(res.masks), "layers": [L.name for L in res.layers],
                   "displacement": res.displacement is not None, "layer": lp, "weathered": top,
                   "seconds": round(time.time() - t0, 1)}, f, indent=1)
    log(f"done in {time.time() - t0:.0f}s: {top}")
    return c, S, meshes


if __name__ == "__main__":
    main()
