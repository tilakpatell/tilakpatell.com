"""Mos Eisley as plain grey blocks at true size, from plan.json.

    hython grey.py [--plan .../town/plan.json] [--out .../town/work/grey.usd] [--first-only]

Writes one USD (Y up, metres, (x, y, z) = (east, up, -north)):
  /World/Town/Ground/{near,town,far}   the stand-in ground: a plane falling 1 in 200
                                        to the north-west with sand relief (ground.py)
  /World/Town/Houses/<id>               each house's points near its own origin, put in
                                        place by a double3 translate; walls with real
                                        openings (doors, windows, 0.35 m reveals), a
                                        slight batter on free walls, the roof by kind
  /World/Town/Bays/<id>                 the pit (in the ground) and its ring wall with the gate
  /World/Town/Wreck                     the great wreck, a hull half in the sand
  /World/Cameras/{street,town}          from the plan, put on the ground
  /World/Scale/<name>                   the 1.8 m person (life/scale/person.usd)
"""
import argparse
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ground  # noqa: E402

GREY_HOUSE = 0.50     # plaster about 0.5 (ours, grey only)
GREY_GROUND = 0.36
FOOT = -0.8           # walls start below the ground


# ---------------------------------------------------------------- small mesh builder
class Mesh:
    def __init__(self):
        self.P = []
        self.counts = []
        self.idx = []

    def v(self, p):
        self.P.append(p)
        return len(self.P) - 1

    def face(self, pts):
        """A face from points, wound so that it faces the viewer for USD's right-handed order."""
        ids = [self.v(p) for p in pts]
        self.counts.append(len(ids))
        self.idx += ids

    def quad(self, a, b, c, d):
        self.face([a, b, c, d])


def line_isect(p, d, q, e):
    """Where p + t d meets q + s e (2D)."""
    den = d[0] * e[1] - d[1] * e[0]
    if abs(den) < 1e-9:
        return None
    t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den
    return (p[0] + t * d[0], p[1] + t * d[1])


def inset(poly, amounts):
    """Each edge i moved inwards by amounts[i] (poly counter-clockwise, x east z north)."""
    n = len(poly)
    lines = []
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dz) or 1
        nx, nz = -dz / L, dx / L                      # left normal = inwards for CCW
        lines.append(((a[0] + nx * amounts[i], a[1] + nz * amounts[i]), (dx, dz)))
    out = []
    for i in range(n):
        p = line_isect(lines[i - 1][0], lines[i - 1][1], lines[i][0], lines[i][1])
        out.append(p if p else lines[i][0])
    return out


def to3(p, y):
    """Plan (east, north) to USD (east, up, -north)."""
    return (p[0], y, -p[1])


# ---------------------------------------------------------------- a house
def house_mesh(h, shared):
    fp = [(x - h['at'][0], z - h['at'][1]) for x, z in h['footprint']]
    n = len(fp)
    eaves = h.get('eaves', h['height'])
    round_ = n > 8
    bat = [0.0 if shared[i] else min(0.15, 0.022 * eaves) for i in range(n)]
    if round_:
        bat = [min(0.25, 0.02 * eaves)] * n
    top = inset(fp, bat)
    m = Mesh()
    ops = {}
    for d in h['doors']:
        ops.setdefault(d['edge'], []).append((d['at'] - d['width'] / 2, d['at'] + d['width'] / 2, 0.0, d['height']))
    for w in h['windows']:
        ops.setdefault(w['edge'], []).append((w['at'] - w['width'] / 2, w['at'] + w['width'] / 2, w['sill'], w['sill'] + w['height']))
    for i in range(n):
        a, b = fp[i], fp[(i + 1) % n]
        ta, tb = top[i], top[(i + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 1e-3:
            continue
        inn = (-(b[1] - a[1]) / L, (b[0] - a[0]) / L)

        def P(u, y, depth=0.0):
            s = u / L
            k = (y - FOOT) / (eaves - FOOT)
            bx, bz = a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s
            tx, tz = ta[0] + (tb[0] - ta[0]) * s, ta[1] + (tb[1] - ta[1]) * s
            x, z = bx + (tx - bx) * k + inn[0] * depth, bz + (tz - bz) * k + inn[1] * depth
            return to3((x, z), y)

        holes = [(max(0.05, u0), min(L - 0.05, u1), max(FOOT, v0), min(eaves - 0.15, v1)) for u0, u1, v0, v1 in ops.get(i, [])]
        holes = [o for o in holes if o[1] > o[0] + 0.1 and o[3] > o[2] + 0.1]
        us = sorted(set([0.0, L] + [o[0] for o in holes] + [o[1] for o in holes]))
        vs = sorted(set([FOOT, eaves] + [o[2] for o in holes] + [o[3] for o in holes]))
        for j in range(len(us) - 1):
            for k in range(len(vs) - 1):
                uc, vc = (us[j] + us[j + 1]) / 2, (vs[k] + vs[k + 1]) / 2
                if any(o[0] < uc < o[1] and o[2] < vc < o[3] for o in holes):
                    continue
                # outward facing: counter-clockwise seen from outside
                m.quad(P(us[j], vs[k]), P(us[j + 1], vs[k]), P(us[j + 1], vs[k + 1]), P(us[j], vs[k + 1]))
        dep = 0.35
        for u0, u1, v0, v1 in holes:
            m.quad(P(u0, v0, dep), P(u1, v0, dep), P(u1, v1, dep), P(u0, v1, dep))          # the back
            m.quad(P(u0, v0), P(u0, v0, dep), P(u0, v1, dep), P(u0, v1))                     # sides
            m.quad(P(u1, v0, dep), P(u1, v0), P(u1, v1), P(u1, v1, dep))
            m.quad(P(u0, v1), P(u0, v1, dep), P(u1, v1, dep), P(u1, v1))                     # head
            if v0 > 0.01:
                m.quad(P(u0, v0, dep), P(u0, v0), P(u1, v0), P(u1, v0, dep))                 # sill
    roof = h['roof']
    rise = max(0.0, h['height'] - eaves)
    cap = [to3(p, eaves) for p in top]
    m.face(cap[::-1] if True else cap)   # facing up: CCW in plan becomes CW in USD's xz, so reverse
    if roof == 'dome' and rise > 0.2:
        cx = sum(p[0] for p in top) / n
        cz = sum(p[1] for p in top) / n
        r = min(abs((tb[0] - ta[0]) * (cz - ta[1]) - (tb[1] - ta[1]) * (cx - ta[0])) / (math.hypot(tb[0] - ta[0], tb[1] - ta[1]) or 1)
                for ta, tb in zip(top, top[1:] + top[:1]))
        r *= 0.97 if round_ else 0.9
        drum = 0.0 if round_ else min(0.6, rise * 0.15)
        seg, rings = 32, 10
        ring = []
        for k in range(rings + 1):
            t = k / rings * math.pi / 2
            rr = r * math.cos(t)
            y = eaves + drum + rise * (1 - 0) * math.sin(t) - drum * math.sin(t)
            ring.append([(cx + rr * math.cos(2 * math.pi * s / seg), y, -(cz + rr * math.sin(2 * math.pi * s / seg))) for s in range(seg)])
        if drum > 0:
            base = [(p[0], eaves, p[2]) for p in ring[0]]
            for s in range(seg):
                m.quad(base[s], base[(s + 1) % seg], ring[0][(s + 1) % seg], ring[0][s])
        for k in range(rings):
            for s in range(seg):
                m.quad(ring[k][s], ring[k][(s + 1) % seg], ring[k + 1][(s + 1) % seg], ring[k + 1][s])
    elif roof == 'vault' and rise > 0.2 and n == 4:
        e0 = math.hypot(top[1][0] - top[0][0], top[1][1] - top[0][1])
        e1 = math.hypot(top[2][0] - top[1][0], top[2][1] - top[1][1])
        q = top if e0 >= e1 else top[1:] + top[:1]     # q[0]->q[1] runs along the vault
        segs = 12
        prof = []
        for k in range(segs + 1):
            t = k / segs
            prof.append((t, math.sqrt(max(0.0, 1 - (2 * t - 1) ** 2))))
        A = lambda t: (q[0][0] + (q[3][0] - q[0][0]) * t, q[0][1] + (q[3][1] - q[0][1]) * t)   # across, at the start end
        B = lambda t: (q[1][0] + (q[2][0] - q[1][0]) * t, q[1][1] + (q[2][1] - q[1][1]) * t)   # across, at the far end
        for k in range(segs):
            t0, y0 = prof[k]
            t1, y1 = prof[k + 1]
            m.quad(to3(A(t0), eaves + rise * y0), to3(A(t1), eaves + rise * y1), to3(B(t1), eaves + rise * y1), to3(B(t0), eaves + rise * y0))
        m.face([to3(A(t), eaves + rise * y) for t, y in prof])
        m.face([to3(B(t), eaves + rise * y) for t, y in prof][::-1])
    elif roof == 'terrace' and rise > 0.2:
        # an upper room over the back half, its own parapet
        c = (sum(p[0] for p in top) / n, sum(p[1] for p in top) / n)
        k = 0.55
        up = [(c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k) for p in top]
        # push it to the back (away from the door edge)
        de = h['doors'][0]['edge'] if h['doors'] else 0
        a, b = top[de], top[(de + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        inn = (-(b[1] - a[1]) / L, (b[0] - a[0]) / L)
        far = max((p[0] - a[0]) * inn[0] + (p[1] - a[1]) * inn[1] for p in top)
        sh = far * (1 - k) / 2 * 0.95
        up = [(p[0] + inn[0] * sh, p[1] + inn[1] * sh) for p in up]
        y1 = eaves + rise
        for i in range(n):
            p0, p1 = up[i], up[(i + 1) % n]
            m.quad(to3(p0, eaves), to3(p1, eaves), to3(p1, y1), to3(p0, y1))
        m.face([to3(p, y1) for p in up][::-1])
    return m


def shared_edges(houses):
    """For each house edge: does another house's wall stand on it?"""
    cell = 16.0
    grid = {}
    for k, h in enumerate(houses):
        xs = [p[0] for p in h['footprint']]
        zs = [p[1] for p in h['footprint']]
        for i in range(int(min(xs) // cell), int(max(xs) // cell) + 1):
            for j in range(int(min(zs) // cell), int(max(zs) // cell) + 1):
                grid.setdefault((i, j), []).append(k)

    def seg_d(p, a, b):
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = dx * dx + dz * dz
        t = 0 if L == 0 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L))
        return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)

    out = []
    for k, h in enumerate(houses):
        fp = h['footprint']
        n = len(fp)
        res = []
        for i in range(n):
            a, b = fp[i], fp[(i + 1) % n]
            pts = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (0.25, 0.5, 0.75)]
            hit = False
            for c in {(int(p[0] // cell), int(p[1] // cell)) for p in pts}:
                for o in grid.get(c, ()):
                    if o == k:
                        continue
                    of = houses[o]['footprint']
                    if any(min(seg_d(p, of[j], of[(j + 1) % len(of)]) for j in range(len(of))) < 0.25 for p in pts):
                        hit = True
                        break
                if hit:
                    break
            res.append(hit)
        out.append(res)
    return out


# ---------------------------------------------------------------- USD
def main(argv=None):
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', default=r'C:\Users\tilak\tatooine-master\town\plan.json')
    ap.add_argument('--out', default=r'C:\Users\tilak\tatooine-master\town\work\grey.usd')
    ap.add_argument('--person', default=r'C:\Users\tilak\tatooine-master\life\scale\person.usd')
    ap.add_argument('--first-only', action='store_true')
    a = ap.parse_args(argv)
    plan = json.load(open(a.plan))
    houses = plan['houses']
    if a.first_only:
        houses = [h for h in houses if h['district'] == 'first']
    g = ground.Ground(plan)

    tmp = a.out + '.new.usd'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    world = UsdGeom.Xform.Define(st, '/World')
    st.SetDefaultPrim(world.GetPrim())
    UsdGeom.Xform.Define(st, '/World/Town')

    def material(path, grey):
        mat = UsdShade.Material.Define(st, path)
        sh = UsdShade.Shader.Define(st, path + '/surface')
        sh.CreateIdAttr('UsdPreviewSurface')
        sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(grey, grey, grey))
        sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.9)
        sh.CreateInput('specular', Sdf.ValueTypeNames.Float).Set(0.2)
        mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
        return mat
    m_house = material('/World/Town/Looks/plaster_grey', GREY_HOUSE)
    m_ground = material('/World/Town/Looks/ground_grey', GREY_GROUND)

    def put_mesh(path, P, counts, idx, mat, translate=None, normals=None):
        mesh = UsdGeom.Mesh.Define(st, path)
        P = np.asarray(P, dtype=np.float32)
        mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        mesh.CreateFaceVertexCountsAttr(Vt.IntArray(list(map(int, counts))))
        mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.asarray(idx, dtype=np.int32)))
        mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        mesh.CreateDoubleSidedAttr(True)
        mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, P.min(0))), Gf.Vec3f(*map(float, P.max(0)))]))
        if normals is not None:
            mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(np.asarray(normals, dtype=np.float32)))
            mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        if translate is not None:
            mesh.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(*translate))
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
        return mesh

    # ground: three grids, each near its own origin
    UsdGeom.Xform.Define(st, '/World/Town/Ground')
    for name, (P, counts, idx, N, origin) in g.meshes().items():
        put_mesh(f'/World/Town/Ground/{name}', P, counts, idx, m_ground, translate=origin, normals=N)

    # houses
    UsdGeom.Xform.Define(st, '/World/Town/Houses')
    shared = shared_edges(houses)
    for h, sh in zip(houses, shared):
        m = house_mesh(h, sh)
        y0 = g.height(h['at'][0], h['at'][1])
        pid = 'h_' + h['id'].replace('-', '_')
        mesh = put_mesh(f'/World/Town/Houses/{pid}', m.P, m.counts, m.idx, m_house, translate=(h['at'][0], y0, -h['at'][1]))
        mesh.GetPrim().SetCustomDataByKey('tat', {'id': h['id'], 'use': h['use'], 'roof': h['roof'], 'height': h['height']})

    # docking bays: the ring wall, from the floor to the rim, the gate cut out
    UsdGeom.Xform.Define(st, '/World/Town/Bays')
    for b in plan['bays']:
        cx, cz = b['centre']
        R, wall, rim, depth = b['radius'], b.get('wall', 1.5), b.get('rim', 3.0), b['depth']
        y0 = float(g.base(cx, cz))                     # the ground's level, not the pit's floor
        gate = math.radians(b['gate']['facing'])
        half = b['gate']['width'] / 2 / R
        seg = 96
        m = Mesh()
        angs = [gate + half + (2 * math.pi - 2 * half) * s / seg for s in range(seg + 1)]
        pt = lambda r, ang, y: (r * math.sin(ang), y, -(r * math.cos(ang)))
        lo, hi = -depth, rim
        for s in range(seg):
            a0, a1 = angs[s], angs[s + 1]
            m.quad(pt(R, a1, lo), pt(R, a0, lo), pt(R, a0, hi), pt(R, a1, hi))                       # inner face
            m.quad(pt(R + wall, a0, -3.0), pt(R + wall, a1, -3.0), pt(R + wall, a1, hi), pt(R + wall, a0, hi))  # outer
            m.quad(pt(R, a0, hi), pt(R, a1, hi)[::1], pt(R + wall, a1, hi), pt(R + wall, a0, hi))     # top
        for ang in (angs[0], angs[-1]):
            m.quad(pt(R, ang, lo), pt(R + wall, ang, lo), pt(R + wall, ang, hi), pt(R, ang, hi))
        # the stairs: a straight flight down the inside of the wall from the gate (grey: a sloped slab)
        for sd in b.get('stairs', []):
            a0 = math.radians(sd['facing'])
            wdt = sd.get('width', 3.0)
            run = depth * 1.6
            ux, uz = -math.cos(a0), math.sin(a0)       # along the wall (clockwise seen from above)
            rx, rz = math.sin(a0), math.cos(a0)        # out from the centre
            r_in = R - wdt / 2 - 0.05
            steps = int(depth / 0.18)
            for k in range(steps):
                t0, t1 = k / steps, (k + 1) / steps
                yk = -depth * t0
                c0 = (rx * r_in + ux * run * t0, rz * r_in + uz * run * t0)
                c1 = (rx * r_in + ux * run * t1, rz * r_in + uz * run * t1)
                q = [(c0[0] - rx * wdt / 2, c0[1] - rz * wdt / 2), (c0[0] + rx * wdt / 2, c0[1] + rz * wdt / 2),
                     (c1[0] + rx * wdt / 2, c1[1] + rz * wdt / 2), (c1[0] - rx * wdt / 2, c1[1] - rz * wdt / 2)]
                m.face([to3(p, yk) for p in q][::-1])
                m.quad(to3(q[1], yk), to3(q[0], yk), to3(q[0], -depth), to3(q[1], -depth))
        put_mesh(f"/World/Town/Bays/{b['id'].replace('-', '_')}", m.P, m.counts, m.idx, m_house, translate=(cx, y0, -cz))

    # the great wreck: a long hull, half buried, rolled over (grey only; size ours)
    w = plan.get('wreck')
    if w:
        Lw, Dw, Hw = w['size']
        m = Mesh()
        seg, rings = 40, 24
        yaw = math.radians(w['facing'])
        pts = []
        for i in range(rings + 1):
            u = -1 + 2 * i / rings
            taper = (1 - abs(u) ** 2.4) ** 0.5 * (1.0 if u < 0.6 else 1 - (u - 0.6) * 0.8)
            row = []
            for s in range(seg):
                t = 2 * math.pi * s / seg
                x = u * Lw / 2
                yv = math.sin(t) * Hw * 0.55 * taper
                zv = math.cos(t) * Dw / 2 * taper * (1 + 0.15 * math.sin(3 * t))
                roll = math.radians(14)
                yv, zv = yv * math.cos(roll) - zv * math.sin(roll), yv * math.sin(roll) + zv * math.cos(roll)
                yv += -Hw * 0.18 + 0.05 * x                               # half in the sand, nose down
                px, pz = x * math.cos(yaw) - zv * math.sin(yaw), x * math.sin(yaw) + zv * math.cos(yaw)
                row.append((px, yv, -pz))
            pts.append(row)
        for i in range(rings):
            for s in range(seg):
                m.quad(pts[i][s], pts[i][(s + 1) % seg], pts[i + 1][(s + 1) % seg], pts[i + 1][s])
        put_mesh('/World/Town/Wreck', m.P, m.counts, m.idx, m_house, translate=(w['centre'][0], g.height(*w['centre']), -w['centre'][1]))

    # cameras
    UsdGeom.Scope.Define(st, '/World/Cameras')
    for c in plan['cameras']:
        ex, ey, ez = c['eye']
        lx, ly, lz = c['look']
        eye = Gf.Vec3d(ex, g.height(ex, ez) + ey, -ez)
        look = Gf.Vec3d(lx, g.height(lx, lz) + ly, -lz)
        cam = UsdGeom.Camera.Define(st, f"/World/Cameras/{c['name']}")
        cam.CreateFocalLengthAttr(float(c['mm']))
        cam.CreateHorizontalApertureAttr(36.0)
        cam.CreateVerticalApertureAttr(20.25)
        cam.CreateClippingRangeAttr(Gf.Vec2f(0.1, 200000))
        f = (look - eye).GetNormalized()
        r = Gf.Cross(f, Gf.Vec3d(0, 1, 0)).GetNormalized()
        u = Gf.Cross(r, f)
        mtx = Gf.Matrix4d(r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, -f[0], -f[1], -f[2], 0, eye[0], eye[1], eye[2], 1)
        cam.AddTransformOp().Set(mtx)
        cam.GetPrim().SetCustomDataByKey('tat', {'eye': list(eye), 'look': list(look), 'mm': c['mm'], 'note': c.get('note', '')})

    # the 1.8 m person, a layer that can be hidden
    scale = UsdGeom.Xform.Define(st, '/World/Scale')
    for name, (px, pz, face) in {'street': (6.2, 3.0, 200.0), 'square': (2.0, 36.0, 170.0)}.items():
        x = UsdGeom.Xform.Define(st, f'/World/Scale/{name}')
        x.GetPrim().GetReferences().AddReference(a.person.replace('\\', '/'))
        x.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(px, g.height(px, pz), -pz))
        x.AddRotateYOp().Set(180.0 - face)
    st.GetRootLayer().Save()
    del st
    os.replace(tmp, a.out)
    print(f'{a.out}: {len(houses)} houses, {len(plan["bays"])} bays')


if __name__ == '__main__':
    main()
