"""What hangs on Mos Eisley's walls and stands on its roofs, by cause, for the houses the street
cameras see (things.json: wall_box, pipe_wall, vent_box, awning_cloth, vaporator; the cantina's
own fittings).

    hython fittings.py            (called by street.py; writes town/fittings/vNNN/fittings.usdc)

  wall boxes   utility_box_01/02, power_box_01 (Poly Haven, CC0): beside doors, 1.3 to 1.6 m up,
               where the power comes in
  pipes        down from the roof at a corner, 10 cm, clamped to the wall face, the scanned rusty
               metal (rusty_metal_shutter): roof drains and water from the roof tanks
  roof units   exterior_aircon_unit on flat roofs and terraces (vent boxes, things.json)
  awnings      hessian (Poly Haven hessian_230, CC0) on timber poles over street doors and over the
               market's goods; bleached by the sun (recipe 'cloth')
  vaporators   the published moisture vaporator (tegnemaskin, CC BY 4.0) at 2.7 m, in yards
Everything sits on the wall's own face: the plan's footprint moved in by the wall's lean at that
height (meta.json leanDeg). Seeded by the house's name.
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ground  # noqa: E402
import house_look as L  # noqa: E402
import house_solids as hs  # noqa: E402
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt  # noqa: E402

MASTER = r'C:/Users/tilak/tatooine-master'
M = f'{MASTER}/town'
SEED = 1977


def uvec(n):
    """plan (east, north) to USD (east, up, -north)"""
    return Gf.Vec3d(n[0], 0, -n[1])


def yaw_to(nx, nz_north):
    """rotateY degrees that turns a prop's +Z to face plan direction (nx, nz_north)."""
    return math.degrees(math.atan2(nx, -nz_north))


class Writer:
    def __init__(self, path):
        self.path = path
        self.st = Usd.Stage.CreateNew(path + '.new.usdc')
        UsdGeom.SetStageUpAxis(self.st, UsdGeom.Tokens.y)
        UsdGeom.SetStageMetersPerUnit(self.st, 1.0)
        self.st.SetDefaultPrim(UsdGeom.Xform.Define(self.st, '/World').GetPrim())
        UsdGeom.Xform.Define(self.st, '/World/Town')
        UsdGeom.Scope.Define(self.st, '/World/Town/Fittings')
        UsdGeom.Scope.Define(self.st, '/World/Looks')
        self.n = 0
        self.mats = {}

    def name(self, tag):
        self.n += 1
        return f'/World/Town/Fittings/{tag}_{self.n:04d}'

    def ref(self, tag, ptr, x, y, z, yaw, scale=1.0):
        p = UsdGeom.Xform.Define(self.st, self.name(tag))
        p.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(x, y, -z))
        p.AddRotateYOp().Set(float(yaw))
        if isinstance(scale, (tuple, list)):
            p.AddScaleOp().Set(Gf.Vec3f(*[float(v) for v in scale]))
        elif scale != 1.0:
            p.AddScaleOp().Set(Gf.Vec3f(scale, scale, scale))
        p.GetPrim().GetReferences().AddReference(ptr.replace('\\', '/'))
        return p.GetPrim()

    def mesh(self, tag, P, faces, st, mat):
        m = UsdGeom.Mesh.Define(self.st, self.name(tag))
        P = np.asarray(P, np.float32)
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        m.CreateFaceVertexCountsAttr(Vt.IntArray([len(f) for f in faces]))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray([i for f in faces for i in f]))
        m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        m.CreateDoubleSidedAttr(True)
        m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, P.min(0))), Gf.Vec3f(*map(float, P.max(0)))]))
        UsdGeom.PrimvarsAPI(m).CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(
            Vt.Vec2fArray.FromNumpy(np.asarray(st, np.float32)))
        UsdShade.MaterialBindingAPI.Apply(m.GetPrim()).Bind(self.material(mat))

    def material(self, kind):
        if kind in self.mats:
            return self.mats[kind]
        rec = L.recipe()
        path = f'/World/Looks/fit_{kind}'
        g = L.Graph(self.st, path)
        stv = g.node('ND_geompropvalue_vector2', L.F2, name='st', geomprop=(L.S, 'st'))
        # metal: the bucket's bare metal set (textures/tatooine/baremetal, 4K, bucket_textures.py)
        scan, size = {'metal': ('tat_baremetal', 1.5), 'cloth': ('hessian_230', 0.27), 'wood': ('weathered_planks', 2.0)}[kind]
        ext = '8k' if kind != 'cloth' else '4k'
        uv = L.mul(g, stv, (1 / size, 1 / size))
        cf, rf = L.scan_file(scan, 'diff', ext), L.scan_file(scan, 'rough', ext)
        c = g.node('ND_image_color3', L.C3, file=(L.A, Sdf.AssetPath(cf)), texcoord=uv,
                   uaddressmode=(L.S, 'periodic'), vaddressmode=(L.S, 'periodic'))
        c.sh.GetInput('file').GetAttr().SetColorSpace('srgb_texture')
        r = g.node('ND_image_float', L.F, file=(L.A, Sdf.AssetPath(rf)), texcoord=uv,
                   uaddressmode=(L.S, 'periodic'), vaddressmode=(L.S, 'periodic'))
        if kind == 'cloth':
            cl = rec['cloth']
            m = (0.2721, 0.1928, 0.1028)       # the scan's mean (linear)
            rg, bg = cl['chroma']
            g_ = cl['lum'] / (L.LUMA[0] * rg + L.LUMA[1] + L.LUMA[2] * bg)
            c = L.mul(g, c, tuple(t / mm for t, mm in zip((rg * g_, g_, bg * g_), m)))
        elif kind == 'metal':
            c = L.mul(g, c, (0.92, 0.88, 0.82))            # sand in every seam
        surf = g.node('ND_standard_surface_surfaceshader', L.TK, name='surface', base=(L.F, 1.0), base_color=c, specular=(L.F, 0.4),
                      specular_roughness=r, metalness=(L.F, 0.0))
        g.mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.sh.ConnectableAPI(), 'out')
        self.mats[kind] = g.mat
        return g.mat

    def save(self):
        self.st.GetRootLayer().Save()
        del self.st
        os.replace(self.path + '.new.usdc', self.path)


def cylinder(a, b, r, seg=10):
    """A tube from a to b (USD coords), st in metres (around, along)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    L_ = np.linalg.norm(d)
    d /= L_
    t = np.cross(d, [0, 0, 1.0] if abs(d[2]) < 0.9 else [1.0, 0, 0])
    t /= np.linalg.norm(t)
    s = np.cross(d, t)
    P, st, faces = [], [], []
    for k in range(seg + 1):
        th = 2 * math.pi * k / seg
        off = r * (math.cos(th) * t + math.sin(th) * s)
        P += [a + off, b + off]
        st += [(r * th, 0.0), (r * th, L_)]
    for k in range(seg):
        i = 2 * k
        faces.append((i, i + 2, i + 3, i + 1))
    return P, faces, st


def cloth(corners, sag, rng, nu=14, nv=10):
    """A sagging sheet between four corners (USD coords: wall-left, wall-right, pole-right,
    pole-left), wrinkled a little; st in metres."""
    c0, c1, c2, c3 = (np.asarray(c, float) for c in corners)
    P, st, faces = [], [], []
    w = np.linalg.norm(c1 - c0)
    dpt = np.linalg.norm(c3 - c0)
    ph = rng.uniform(0, 10)
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            p = (1 - v) * ((1 - u) * c0 + u * c1) + v * ((1 - u) * c3 + u * c2)
            p[1] -= sag * math.sin(math.pi * u) * (0.35 + 0.65 * math.sin(math.pi * v)) + 0.015 * math.sin(u * 23 + ph) * math.sin(v * 9 + ph)
            P.append(p)
            st.append((u * w, v * dpt))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            faces.append((a, a + 1, a + nu + 2, a + nu + 1))
    return P, faces, st


def house_meta(name):
    folder = f'{M}/houses/{name}'
    try:
        v = json.load(open(f'{folder}/current.json'))['version']
        return json.load(open(f'{folder}/{v}/meta.json'))
    except Exception:
        return None


def build(plan, rec, props, corridor, sites, out_path, vap_spots=(), places=None, placed=(), polys=()):
    """props: scan -> (pointer, meta). corridor(c) -> bool. sites: market goods sites (plan). With the game's
    dressing kit (town/dress, dress.py) its lean-to awnings, stalls and roof pieces replace our hessian awnings
    and roof units; places, placed ((x, z, r) already taken) and polys (footprints) let it find room."""
    import dress
    import make_houses as mh
    kit = dress.load()
    views = []
    g = ground.Ground(plan)
    W = Writer(out_path)
    counts = {}
    marks = rec['landmarks']
    skip = {r for m in marks for r in m['replaces']}
    clear = [m['clear'] for m in marks if m.get('clear')]
    houses = [h for h in plan['houses'] if h.get('district') == 'first' and h['id'] not in skip
              and not any(x0 < p[0] < x1 and z0 < p[1] < z1 for x0, z0, x1, z1 in clear for p in h['footprint'])]
    boxes = [s for s in ('utility_box_01', 'utility_box_02', 'power_box_01') if s in props]
    for h in houses:
        fp = [tuple(p) for p in h['footprint']]
        if hs.area(fp) < 0:
            fp = fp[::-1]
        c = hs.centroid(fp)
        if not corridor(c):
            continue
        meta = house_meta(mh.prim_name(h['id']))
        if not meta or meta.get('light'):
            continue
        rng = hs.rng_for(SEED, 'fit:' + h['id'])
        tl = math.tan(math.radians(meta.get('leanDeg', 2.0)))
        y0 = float(g.height(*c))

        def face(e, along, y, out=0.0, fp=fp, tl=tl):
            p0, u, nn, L_ = hs.edge_frame(fp, e)
            k = out - tl * y
            return p0[0] + u[0] * along + nn[0] * k, p0[1] + u[1] * along + nn[1] * k, nn, u, L_
        views.append((h, fp, meta, y0, face))

        # wall boxes beside doors
        for d in h.get('doors', []):
            if boxes and rng.random() < 0.5:
                y = rng.uniform(1.3, 1.6)
                side = rng.choice((-1, 1))
                along = d['at'] + side * (d['width'] / 2 + rng.uniform(0.45, 0.9))
                p0, u, nn, L_ = hs.edge_frame(fp, d['edge'])
                if 0.3 < along < L_ - 0.3:
                    s = rng.choice(boxes)
                    ms = props[s][1]['measured']
                    if s != 'power_box_01':      # the utility cabinets stand on the ground against the wall
                        y = 0.0
                    x, z, nn, u, _ = face(d['edge'], along, y + ms[1] / 2, ms[2] / 2 + 0.01)
                    W.ref('box', props[s][0], x, y0 + max(0.0, y - ms[1] / 2) - (0.03 if y == 0 else 0), z, yaw_to(*nn))
                    counts['wall boxes'] = counts.get('wall boxes', 0) + 1
            # an awning over a street door (the game's lean-tos instead, when the kit is there)
            if not kit and rng.random() < 0.35:
                p0, u, nn, L_ = hs.edge_frame(fp, d['edge'])
                hw = d['width'] / 2 + rng.uniform(0.5, 0.9)
                a0, a1 = d['at'] - hw, d['at'] + hw
                if a0 > 0.1 and a1 < L_ - 0.1:
                    yw, yp, dep = rng.uniform(2.5, 2.9), rng.uniform(2.0, 2.3), rng.uniform(1.4, 2.0)
                    xa, za, _, _, _ = face(d['edge'], a0, yw, 0.02)
                    xb, zb, _, _, _ = face(d['edge'], a1, yw, 0.02)
                    q = lambda x, z, y: (x, y0 + y, -z)
                    corners = [q(xa, za, yw), q(xb, zb, yw), q(xb + nn[0] * dep, zb + nn[1] * dep, yp), q(xa + nn[0] * dep, za + nn[1] * dep, yp)]
                    P, F_, S_ = cloth(corners, rng.uniform(0.06, 0.14), rng)
                    W.mesh('awning', P, F_, S_, 'cloth')
                    for (x, z) in ((xa + nn[0] * dep, za + nn[1] * dep), (xb + nn[0] * dep, zb + nn[1] * dep)):
                        P, F_, S_ = cylinder((x, y0 - 0.15, -z), (x, y0 + yp + 0.05, -z), 0.035)
                        W.mesh('pole', P, F_, S_, 'wood')
                    counts['awnings'] = counts.get('awnings', 0) + 1
        # a pipe down from the roof at one corner
        if rng.random() < 0.4:
            e = rng.randrange(len(fp))
            p0, u, nn, L_ = hs.edge_frame(fp, e)
            if L_ > 2.0:
                along = rng.choice((0.35, L_ - 0.35))
                top = h['eaves'] - 0.1
                xa, za, _, _, _ = face(e, along, top, 0.07)
                xb, zb, _, _, _ = face(e, along, 0.25, 0.07)
                P, F_, S_ = cylinder((xb, y0 + 0.2, -zb), (xa, y0 + top, -za), 0.05)
                W.mesh('pipe', P, F_, S_, 'metal')
                counts['pipes'] = counts.get('pipes', 0) + 1
        # a unit on a flat roof
        if not kit and h.get('roof') in ('flat', 'terrace') and 'exterior_aircon_unit' in props and rng.random() < 0.45:
            ry = h['eaves'] - meta.get('parapet', 0.4)
            ang = rng.uniform(0, 2 * math.pi)
            rr = rng.uniform(0.0, 1.2)
            W.ref('roofunit', props['exterior_aircon_unit'][0], c[0] + rr * math.cos(ang), y0 + ry, c[1] + rr * math.sin(ang), rng.uniform(0, 360))
            counts['roof units'] = counts.get('roof units', 0) + 1
    # the market's awnings over the goods: hessian on four poles
    rng = hs.rng_for(SEED, 'fit:market')
    for (x, z) in ([] if kit else sites):
        if rng.random() < 0.6:
            w_, d_ = rng.uniform(2.4, 3.2), rng.uniform(2.0, 2.6)
            yb, yf = rng.uniform(2.3, 2.6), rng.uniform(2.0, 2.2)
            yy = float(g.height(x, z))
            # the low edge to the street (west), the high edge to the shops
            pts = [(x - d_ / 2, z - w_ / 2, yf), (x - d_ / 2, z + w_ / 2, yf), (x + d_ / 2, z + w_ / 2, yb), (x + d_ / 2, z - w_ / 2, yb)]
            corners = [(px, yy + py, -pz) for px, pz, py in (pts[3], pts[2], pts[1], pts[0])]
            P, F_, S_ = cloth(corners, rng.uniform(0.08, 0.16), rng)
            W.mesh('awning', P, F_, S_, 'cloth')
            for px, pz, py in pts:
                P, F_, S_ = cylinder((px, yy - 0.2, -pz), (px, yy + py + 0.04, -pz), 0.035)
                W.mesh('pole', P, F_, S_, 'wood')
            counts['market awnings'] = counts.get('market awnings', 0) + 1
    # vaporators in yards: by a wall, off the street, where the street camera sees them
    if 'vaporator_tegnemaskin' in props:
        ptr, vm = props['vaporator_tegnemaskin']
        sc = rec['vaporator']['height_m'] / max(vm['measured'][1], 1e-3)
        for (x, z) in vap_spots:
            W.ref('vaporator', ptr, x, float(g.height(x, z)) - 0.05, z, hs.rng_for(SEED, f'vap{x}').uniform(0, 360), sc)
            counts['vaporators'] = counts.get('vaporators', 0) + 1
    # the cantina's own fittings (recipe)
    for f in rec.get('cantina_fittings', []):
        if f['scan'] in props:
            x, z = f['at']
            W.ref('cantina', props[f['scan']][0], x, float(g.height(x, z)) + f.get('y', 0.0), z, f.get('yaw', 0.0), f.get('scale', 1.0))
            counts['cantina fittings'] = counts.get('cantina fittings', 0) + 1
    if kit:
        counts.update(dress.place(W, g, kit, views, sites, places or {}, list(placed) + [(x, z, 0.5) for x, z in vap_spots], polys,
                                  mh.bay_specs(plan, rec)[0]))
    W.save()
    return counts
