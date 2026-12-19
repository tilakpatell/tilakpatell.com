"""Helpers for the area files (hython, or any Python with pxr): stand-in meshes, materials, point instancers.

Region coordinates in Houdini's frame (x east, y up, z = -north), metres, Y up, as mouth.usd.
"""
import math
import os
import time

import numpy as np
from pxr import Gf, Sdf, Tf, Usd, UsdGeom, UsdShade, Vt


ROOT = r'C:/Users/tilak/tatooine-master'


def model_path(name):
    """The published model's file: models/<name>/<current.json version>/<name>.usd, else a top-level or v001 copy."""
    base = os.path.join(ROOT, 'models', name)
    try:
        import json
        v = json.load(open(os.path.join(base, 'current.json')))['version']
    except (OSError, KeyError, ValueError):
        v = 'v001'
    for c in (os.path.join(base, v, name + '.usd'), os.path.join(base, name + '.usd'),
              os.path.join(base, 'v001', name + '.usd')):
        if os.path.exists(c):
            return c
    return None


def stage(path_tmp):
    st = Usd.Stage.CreateNew(path_tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, '/World')
    st.SetDefaultPrim(root.GetPrim())
    return st


def publish(st, tmp, path):
    """Save and move into place; the older file goes to placement/old/ (the last one kept)."""
    st.GetRootLayer().Save()
    del st
    if os.path.exists(path):
        old = os.path.join(os.path.dirname(path), 'old')
        os.makedirs(old, exist_ok=True)
        keep = sorted(f for f in os.listdir(old) if f.startswith(os.path.basename(path)))
        for f in keep[:-1]:
            os.remove(os.path.join(old, f))
        os.replace(path, os.path.join(old, os.path.basename(path) + time.strftime('.%Y%m%d-%H%M%S')))
    os.replace(tmp, path)


def material(st, name, rgb, rough=0.9):
    UsdGeom.Scope.Define(st, '/World/Looks')
    m = UsdShade.Material.Define(st, f'/World/Looks/{name}')
    sh = UsdShade.Shader.Define(st, f'/World/Looks/{name}/surface')
    sh.CreateIdAttr('UsdPreviewSurface')
    sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*rgb))
    sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(rough)
    sh.CreateInput('metallic', Sdf.ValueTypeNames.Float).Set(0.0)
    m.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
    return m


def bind(prim, mat):
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat)


class Mesh:
    def __init__(self):
        self.p, self.f = [], []

    def quad(self, a, b, c, d):
        self.f.append((a, b, c, d))

    def tri(self, a, b, c):
        self.f.append((a, b, c))

    def v(self, *xyz):
        self.p.append(xyz)
        return len(self.p) - 1

    def volume(self):
        P = np.array(self.p)
        s = 0.0
        for f in self.f:
            for i in range(1, len(f) - 1):
                s += np.dot(P[f[0]], np.cross(P[f[i]], P[f[i + 1]]))
        return s / 6

    def prim(self, st, path, mat):
        if self.volume() < 0:
            self.f = [f[::-1] for f in self.f]
        m = UsdGeom.Mesh.Define(st, path)
        m.CreatePointsAttr(Vt.Vec3fArray([Gf.Vec3f(*q) for q in self.p]))
        m.CreateFaceVertexCountsAttr(Vt.IntArray([len(f) for f in self.f]))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray([i for f in self.f for i in f]))
        m.CreateSubdivisionSchemeAttr('none')
        m.CreateDoubleSidedAttr(True)
        bind(m.GetPrim(), mat)
        return m


def box(m, x0, x1, y0, y1, z0, z1):
    i = [m.v(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    for a, b, c, d in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        m.quad(i[a], i[b], i[c], i[d])


def ring(m, r, y, n, ry=None):
    ry = r if ry is None else ry
    return [m.v(r * math.cos(2 * math.pi * k / n), y, ry * math.sin(2 * math.pi * k / n)) for k in range(n)]


def cylinder(m, r, y0, y1, n=20):
    a, b = ring(m, r, y0, n), ring(m, r, y1, n)
    for k in range(n):
        m.quad(a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])
    m.f.append(tuple(reversed(a)))
    return b


def solid_cyl(m, r, y0, y1, n=20):
    b = cylinder(m, r, y0, y1, n)
    m.f.append(tuple(b))
    return b


def vaporator_unit(m):
    """A moisture vaporator at the filmed 2.7 m: footing, stem, collar and the tall finned head (a stand-in until
    models/vaporator is published; the base is 0.6 m across as sizes.json has it)."""
    solid_cyl(m, 0.30, 0.0, 0.30, 16)
    solid_cyl(m, 0.09, 0.30, 1.85, 12)
    solid_cyl(m, 0.17, 1.85, 2.0, 12)
    solid_cyl(m, 0.24, 2.0, 2.7, 16)
    for k in range(4):
        a = k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        x0, x1 = 0.24, 0.34
        i = [m.v(x * c - z * s, y, x * s + z * c) for x in (x0, x1) for y in (2.1, 2.55) for z in (-0.01, 0.01)]
        for p, q, r, t in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            m.quad(i[p], i[q], i[r], i[t])


def dome(m, ringtop, r, y0, h, n=20, rings=5):
    prev = ringtop
    for j in range(1, rings + 1):
        t = j / rings
        a = t * math.pi / 2
        cur = ring(m, r * math.cos(a), y0 + h * math.sin(a), n) if j < rings else [m.v(0, y0 + h, 0)]
        for k in range(n):
            if j < rings:
                m.quad(prev[k], prev[(k + 1) % n], cur[(k + 1) % n], cur[k])
            else:
                m.tri(prev[k], prev[(k + 1) % n], cur[0])
        prev = cur


def house_unit(m, roof, e):
    """A unit house, footprint 1 x 1 (round: 1 across), 1 high; walls to e, roof above to 1."""
    if roof == 'dome' and e < 1:
        dome(m, cylinder(m, 0.5, 0, e), 0.5, e, 1 - e)
    elif roof == 'dome':
        solid_cyl(m, 0.5, 0, 1)
    elif roof == 'vault' and e < 1:
        box(m, -0.5, 0.5, 0, e, -0.5, 0.5)
        n = 8
        prof = [(-0.5 + k / n, e + (1 - e) * math.sqrt(max(1 - (2 * (-0.5 + k / n)) ** 2, 0))) for k in range(n + 1)]
        a = [m.v(-0.5, y, z) for z, y in prof]
        b = [m.v(0.5, y, z) for z, y in prof]
        for k in range(n):
            m.quad(a[k], a[k + 1], b[k + 1], b[k])
    elif roof == 'terrace' and e < 1:
        box(m, -0.5, 0.5, 0, e, -0.5, 0.5)
        box(m, -0.3, 0.3, e, 1, -0.3, 0.3)
    else:
        box(m, -0.5, 0.5, 0, 1, -0.5, 0.5)


def figure_unit(m):
    """A standing person 1 m tall (scale by height): body, shoulders, head."""
    top = cylinder(m, 0.12, 0, 0.78, 12)
    sh = ring(m, 0.16, 0.8, 12)
    for k in range(12):
        m.quad(top[k], top[(k + 1) % 12], sh[(k + 1) % 12], sh[k])
    head_base = ring(m, 0.06, 0.82, 12)
    for k in range(12):
        m.quad(sh[k], sh[(k + 1) % 12], head_base[(k + 1) % 12], head_base[k])
    h0 = ring(m, 0.09, 0.86, 12)
    for k in range(12):
        m.quad(head_base[k], head_base[(k + 1) % 12], h0[(k + 1) % 12], h0[k])
    dome(m, h0, 0.09, 0.86, 0.14, 12, 3)


def shrub_unit(m):
    """A low dry shrub 1 m across, 0.6 m high: a mound of crown and two lobes, until models/scrub-01 is published."""
    dome(m, ring(m, 0.5, 0.0, 14), 0.5, 0.0, 0.6, 14, 4)
    for dx, dz, r, h in ((0.28, 0.12, 0.28, 0.45), (-0.25, -0.2, 0.25, 0.4)):
        base = [m.v(dx + r * math.cos(2 * math.pi * k / 10), 0.0, dz + r * math.sin(2 * math.pi * k / 10)) for k in range(10)]
        apex = m.v(dx, h, dz)
        for k in range(10):
            m.tri(base[k], base[(k + 1) % 10], apex)


def ear_clip(poly):
    """Triangles (index triples) of a simple counter-clockwise polygon."""
    P = np.asarray(poly, float)
    idx = list(range(len(P)))
    tris = []

    def inside(p, a, b, c):
        d = lambda u, v, w: (u[0] - w[0]) * (v[1] - w[1]) - (v[0] - w[0]) * (u[1] - w[1])  # noqa: E731
        d1, d2, d3 = d(p, a, b), d(p, b, c), d(p, c, a)
        return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            cross = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
            if cross <= 1e-9:
                continue
            if any(inside(P[j], P[a], P[b], P[c]) for j in idx if j not in (a, b, c)):
                continue
            tris.append((a, b, c))
            idx.pop(k)
            break
        else:
            break
    if len(idx) == 3:
        tris.append(tuple(idx))
    return tris


def quat_yaw(alpha_rad):
    """About +Y: (w, x, y, z) for each angle."""
    a = np.asarray(alpha_rad, float)
    return np.stack([np.cos(a / 2), np.zeros_like(a), np.sin(a / 2), np.zeros_like(a)], -1)


def instancer(st, path, protos, idx, P, quat_wxyz, scale3, primvars=None):
    """A PointInstancer at `path`; protos: list of prim paths (already defined under it); idx: proto index a point."""
    inst = UsdGeom.PointInstancer.Define(st, path)
    inst.CreatePrototypesRel().SetTargets([Sdf.Path(p) for p in protos])
    n = len(idx)
    inst.CreateProtoIndicesAttr(Vt.IntArray.FromNumpy(np.asarray(idx, np.int32)))
    inst.CreatePositionsAttr(Vt.Vec3fArray.FromNumpy(np.asarray(P, np.float32)))
    q = np.asarray(quat_wxyz, np.float32)
    inst.CreateOrientationsAttr(Vt.QuathArray([Gf.Quath(float(a), float(b), float(c), float(d)) for a, b, c, d in q]))
    s = np.asarray(scale3, np.float32)
    if s.ndim == 1:
        s = np.repeat(s[:, None], 3, 1)
    inst.CreateScalesAttr(Vt.Vec3fArray.FromNumpy(s))
    for k, v in (primvars or {}).items():
        inst.GetPrim().CreateAttribute('primvars:' + k, Sdf.ValueTypeNames.FloatArray).Set(Vt.FloatArray.FromNumpy(np.asarray(v, np.float32)))
    return inst


def proto_ref(st, path, ref, rotate_x=0.0):
    x = UsdGeom.Xform.Define(st, path)
    x.GetPrim().GetReferences().AddReference(ref)
    if rotate_x:
        x.AddRotateXOp().Set(rotate_x)
    return x


def bottom_centre(ref):
    """(min, max) of a referenced file's bounds, and its bottom centre."""
    s = Usd.Stage.Open(ref)
    c = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render'])
    b = c.ComputeWorldBound(s.GetDefaultPrim()).ComputeAlignedRange()
    lo, hi = b.GetMin(), b.GetMax()
    return np.array(lo), np.array(hi), np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])


def name(s):
    return Tf.MakeValidIdentifier(s)
