"""Mos Eisley's houses, as real geometry, from the town's plan.

    hython make_houses.py [--plan M/town/plan.json] [--only id,id] [--district first]
                          [--out M/town] [--size 0.08] [--light-beyond 80]

For each house in plan.json (house_solids.py makes its parts):
  1. each block (its walls leaning in by 1 to 3 degrees) loses its room, its roof well, its doors
     and its windows (Houdini's Boolean), then the domes, vaults, buttresses and steps are joined;
  2. the whole is remeshed to faces of `--size` metres, keeping its hard edges -- never rounded,
     never smoothed;
  3. a wrangle moves every point 1 to 3 cm along its normal (hand-laid edges wander) and writes
     what the plaster needs: dirt (streaks under every top and every sill, found by looking up
     through the wall), foot (the dark band 0.3 to 0.6 m high), polish (round the doors), chipmask
     (where the edges break);
  4. sand banks against the walls on the windy side, 10 to 40 cm deep, and a small fillet of sand
     at every foot.
Houses farther than --light-beyond metres from every camera in the plan get a light version: no
remesh, no displacement.

Writes M/town/houses/vNNN/<id>.usdc (each with its own materials) and M/town/town.usd, which
places them with double-precision translates under /World/Town (the plan's origin in the region:
plan['origin']['region']).
"""
import argparse
import datetime
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import house_solids as hs  # noqa: E402

MASTER = r'C:/Users/tilak/tatooine-master'
WIND_FROM = 290.0        # degrees from north: the sand comes from the west-north-west (ours)
SEED = 1977
LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)

VEX = r'''
// point wrangle: wander, then the masks the plaster reads
float seed = detail(0, "seed");
float band = detail(0, "band");
float wear = detail(0, "wear");
float eaves = detail(0, "eaves");
vector up = {0, 1, 0};
vector N0 = normalize(v@N);
vector P0 = v@P;

// 1. hand-laid surfaces: 1 to 3 cm over a metre, a bow over the whole wall
float w = 0.013 * onoise(P0 * 1.1 + seed, 3, 0.5, 1.0)
        + 0.004 * onoise(P0 * 4.3 + seed * 1.7, 2, 0.5, 1.0)
        + 0.012 * onoise(P0 * 0.33 + seed * 0.3, 1, 0.5, 1.0);
v@P = P0 + N0 * w * (P0.y > -0.2 ? 1.0 : 0.3);

// 2. what lies above: look up from just inside the face
float vert = 1.0 - abs(N0.y);
float dtop = 0.0;
if (vert > 0.5) {
    vector o = P0 - N0 * 0.07 + up * 0.002;
    vector hp; vector uvw;
    int hit = intersect(0, o, up * 40.0, hp, uvw);
    dtop = hit >= 0 ? hp.y - P0.y : 0.0;
}
vector tang = normalize(cross(up, N0 + {0.0001, 0, 0.0001}));
float u = dot(P0, tang);
float streak = noise(set(u * 7.0, P0.y * 0.3, seed)) ;
streak = smooth(0.42, 0.72, streak) * 0.75 + 0.25 * noise(set(u * 23.0, P0.y * 0.8, seed + 3.0));
float fall = exp(-dtop / 1.4) * (dtop > 0.0 ? 1.0 : 0.0);
f@dirt = clamp(vert * fall * streak * 1.1, 0, 1);
if (N0.y > 0.6) f@dirt = 0.15 * noise(P0 * 2.0 + seed);       // tops: dust

// 3. the foot: splash and damp, 0.3 to 0.6 m high
float edge_n = 0.07 * onoise(set(u * 2.5, P0.y, seed), 2, 0.5, 1.0);
f@foot = vert * smooth(band + 0.12, band - 0.10, P0.y + edge_n);

// 4. polish round the doors: hands, shoulders, loads
f@polish = 0;
int nop = detail(0, "nop");
int odoor[] = detail(0, "op_door");
float ocx[] = detail(0, "op_cx"); float ocy[] = detail(0, "op_cy"); float ocz[] = detail(0, "op_cz");
float oax[] = detail(0, "op_ax"); float oaz[] = detail(0, "op_az");
float onx[] = detail(0, "op_nx"); float onz[] = detail(0, "op_nz");
float ow[] = detail(0, "op_w"); float oy1[] = detail(0, "op_y1");
for (int i = 0; i < nop; i++) {
    if (odoor[i] == 0) continue;
    vector c = set(ocx[i], ocy[i], ocz[i]);
    vector a = set(oax[i], 0, oaz[i]);
    vector n = set(onx[i], 0, onz[i]);
    float hw = ow[i] * 0.5;
    float y1 = oy1[i];
    vector d = P0 - c;
    float du = abs(dot(d, a)) - hw;
    float dn = dot(d, n);
    if (dn < -1.2 || dn > 0.3 || P0.y > y1 + 0.4) continue;
    float side = smooth(0.45, 0.0, abs(du)) * smooth(2.0, 0.6, P0.y);
    f@polish = max(f@polish, side);
}

// 5. where the edges break: corners, arrises, the foot
int pts[] = pcfind(0, "P", P0, 0.22, 24);
float bend = 0;
foreach (int p; pts) {
    vector nn = point(0, "N", p);
    bend = max(bend, 1.0 - dot(N0, normalize(nn)));
}
f@chipmask = clamp(wear * (0.15 + 0.85 * smooth(0.05, 0.6, bend) + 0.45 * f@foot), 0, 1);
'''


def parse():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', default=f'{MASTER}/town/plan.json')
    ap.add_argument('--only', default='')
    ap.add_argument('--district', default='')
    ap.add_argument('--out', default=f'{MASTER}/town')
    ap.add_argument('--size', type=float, default=0.08, help='face size near the cameras (m)')
    ap.add_argument('--light-beyond', type=float, default=80.0)
    ap.add_argument('--version', default='')
    ap.add_argument('--town-file', default='town.usd')
    return ap.parse_args()


# ------------------------------------------------------------------ Houdini
class Shop:
    """One small SOP network, reused for every house."""

    def __init__(self, size):
        import hou
        self.hou = hou
        obj = hou.node('/obj')
        self.geo = obj.createNode('geo', 'build')
        g = self.geo
        self.a = g.createNode('stash', 'a')
        self.b = g.createNode('stash', 'b')
        self.boo = g.createNode('boolean::2.0', 'boo')
        self.boo.setInput(0, self.a)
        self.boo.setInput(1, self.b)
        self.src = g.createNode('stash', 'src')
        grp = g.createNode('groupcreate', 'hard')
        grp.setInput(0, self.src)
        grp.parm('groupname').set('hard')
        grp.parm('grouptype').set('edge')
        grp.parm('groupbase').set(0)
        grp.parm('groupedges').set(1)
        grp.parm('dominedgeangle').set(1)
        grp.parm('minedgeangle').set(28)
        self.rem = g.createNode('remesh::2.0', 'remesh')
        self.rem.setInput(0, grp)
        self.rem.parm('hard_edges').set('hard')
        self.rem.parm('targetsize').set(size)
        self.rem.parm('iterations').set(2)
        self.rem.parm('smoothing').set(0.0)
        nrm = g.createNode('normal', 'n0')
        nrm.setInput(0, self.rem)
        nrm.parm('type').set(0)               # points
        nrm.parm('cuspangle').set(180)
        wr = g.createNode('attribwrangle', 'masks')
        wr.setInput(0, nrm)
        wr.parm('snippet').set(VEX)
        nrm2 = g.createNode('normal', 'n1')
        nrm2.setInput(0, wr)
        nrm2.parm('type').set(0)
        nrm2.parm('cuspangle').set(180)
        self.out = nrm2
        # light version: the boolean result, triangulated, with its hard normals
        ln = g.createNode('normal', 'nl')
        ln.setInput(0, self.src)
        ln.parm('type').set(1)                # vertices
        ln.parm('cuspangle').set(35)
        self.light_out = ln

    def geometry(self, solids):
        hou = self.hou
        geo = hou.Geometry()
        for s in solids:
            base = geo.createPoints(s.pts)
            n0 = base[0].number()
            geo.createPolygons([tuple(n0 + i for i in reversed(f)) for f in s.faces])
        return geo

    def boolean(self, a_geo, b_geo, op, resolve_a=True):
        self.a.parm('stash').set(a_geo)
        self.b.parm('stash').set(b_geo)
        self.boo.parm('booleanop').set(op)
        self.boo.parm('resolvea').set(1 if resolve_a else 0)
        self.boo.cook(force=True)
        return self.boo.geometry().freeze()

    def finish(self, geo, light):
        self.src.parm('stash').set(geo)
        node = self.light_out if light else self.out
        node.cook(force=True)
        return node.geometry().freeze()


def build_house(shop, h, light, size):
    hou = shop.hou
    adds, blocks, meta = hs.house_parts(h, SEED)
    parts = []
    for b, cuts in blocks:
        bg = shop.geometry([b])
        if cuts:
            parts.append(shop.boolean(bg, shop.geometry(cuts), 'subtract'))
        else:
            parts.append(bg)
    whole = hou.Geometry()
    for p in parts:
        whole.merge(p)
    extra = shop.geometry(adds) if adds else hou.Geometry()
    if adds or len(parts) > 1:
        if adds:
            whole = shop.boolean(whole, extra, 'union')
        else:
            whole = shop.boolean(whole, hou.Geometry(), 'union')
    # what the wrangle reads
    rng = hs.rng_for(SEED, h['id'] + ':look')
    for name, val in (('seed', rng.uniform(0, 100)), ('band', rng.uniform(0.3, 0.6)), ('wear', meta['wear']), ('eaves', meta['eaves'])):
        whole.addAttrib(hou.attribType.Global, name, 0.0)
        whole.setGlobalAttribValue(name, float(val))
    ops = meta['openings']
    whole.addAttrib(hou.attribType.Global, 'nop', 0)
    whole.setGlobalAttribValue('nop', len(ops))
    cols = dict(op_cx=[o['centre'][0] for o in ops], op_cy=[o['y0'] for o in ops], op_cz=[o['centre'][2] for o in ops],
                op_ax=[o['along'][0] for o in ops], op_az=[o['along'][2] for o in ops], op_nx=[o['out'][0] for o in ops],
                op_nz=[o['out'][2] for o in ops], op_w=[o['width'] for o in ops], op_y1=[o['y1'] for o in ops])
    for k, v in cols.items():
        whole.addArrayAttrib(hou.attribType.Global, k, hou.attribData.Float, 1)
        whole.setGlobalAttribValue(k, [float(x) for x in v])
    whole.addArrayAttrib(hou.attribType.Global, 'op_door', hou.attribData.Int, 1)
    whole.setGlobalAttribValue('op_door', [1 if o['kind'] == 'door' else 0 for o in ops])
    out = shop.finish(whole, light)
    return out, meta


def mesh_arrays(geo, light):
    """Points, counts, indices (right-handed for USD), normals and the masks."""
    import numpy as np
    P = np.array(geo.pointFloatAttribValues('P'), np.float32).reshape(-1, 3)
    counts, idx = [], []
    # a vertex attribute with its point number reads all faces at once
    for prim in geo.prims():
        vs = [v.point().number() for v in prim.vertices()]
        counts.append(len(vs))
        idx.extend(reversed(vs))
    out = dict(P=P, counts=np.array(counts, np.int32), idx=np.array(idx, np.int32))
    if light:
        Nv = []
        for prim in geo.prims():
            Nv.extend(reversed([v.attribValue('N') for v in prim.vertices()]))
        out['Nv'] = np.array(Nv, np.float32)
    else:
        out['N'] = np.array(geo.pointFloatAttribValues('N'), np.float32).reshape(-1, 3)
        for k in ('dirt', 'foot', 'polish', 'chipmask'):
            out[k] = np.array(geo.pointFloatAttribValues(k), np.float32)
    return out


# ------------------------------------------------------------------ sand
def sand_bank(meta, rng, ground_fall=(0.0, 0.0)):
    """Sand against the walls: a fillet at every foot, a bank on the windy side. Local frame."""
    import numpy as np
    fp = meta['footprint']
    n = len(fp)
    wind = (math.sin(math.radians(WIND_FROM)), math.cos(math.radians(WIND_FROM)))  # towards where it comes from (x east, z north)
    pts, faces = [], []
    for e in range(n):
        p0, u, nn, L = hs.edge_frame(fp, e)
        if L < 0.6:
            continue
        face = max(0.0, nn[0] * wind[0] + nn[1] * wind[1])
        h0 = 0.06 + face * rng.uniform(0.1, 0.34)          # 10 to 40 cm on the windward walls (the brief)
        reach = h0 / math.tan(math.radians(rng.uniform(16, 24))) + 0.25
        nu = max(2, int(L / 0.1))
        nv = max(4, int(reach / 0.06))
        base = len(pts)
        ph = rng.uniform(0, 100)
        for i in range(nu + 1):
            s = i / nu
            along = s * L
            endfade = min(1.0, along / 0.8, (L - along) / 0.8) if face > 0.1 else 1.0
            hh = h0 * (0.55 + 0.45 * math.sin(along * 0.9 + ph) * math.sin(along * 0.37 + ph * 2)) * max(0.25, endfade)
            rr = reach * (0.7 + 0.3 * math.sin(along * 0.6 + ph * 3))
            for j in range(nv + 1):
                t = j / nv
                d = -0.12 + t * (rr + 0.12)
                prof = max(0.0, 1 - max(0.0, d) / rr) ** 1.6
                y = hh * prof - 0.025 * t
                x = p0[0] + u[0] * along + nn[0] * d
                z = p0[1] + u[1] * along + nn[1] * d
                pts.append(hs.H(x, y, z))
        for i in range(nu):
            for j in range(nv):
                a = base + i * (nv + 1) + j
                faces.append((a, a + 1, a + nv + 2, a + nv + 1))
    if not pts:
        return None
    P = np.array(pts, np.float32)
    F = np.array(faces, np.int32)
    # winding: up-facing in a right-handed sense
    a, b, c = P[F[0, 0]], P[F[0, 1]], P[F[0, 2]]
    if np.cross(b - a, c - a)[1] < 0:
        F = F[:, ::-1]
    return P, F


# ------------------------------------------------------------------ USD
def write_house(path, h, meta, arr, sand, light, version):
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    import house_look as look
    tmp = path + '.new.usdc'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, '/House')
    st.SetDefaultPrim(root.GetPrim())
    rng = hs.rng_for(SEED, h['id'] + ':plaster')
    bound, choice = look.plaster_material(st, '/House/Looks/plaster', rng, light=light)
    mesh = UsdGeom.Mesh.Define(st, '/House/shell')
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(arr['P']))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(arr['counts']))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(arr['idx']))
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    lo, hi = arr['P'].min(0), arr['P'].max(0)
    mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, lo)), Gf.Vec3f(*map(float, hi))]))
    pv = UsdGeom.PrimvarsAPI(mesh)
    if light:
        n = pv.CreatePrimvar('normals', Sdf.ValueTypeNames.Normal3fArray, UsdGeom.Tokens.faceVarying)
        n.Set(Vt.Vec3fArray.FromNumpy(arr['Nv']))
    else:
        mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(arr['N']))
        mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        for k in ('dirt', 'foot', 'polish', 'chipmask'):
            pv.CreatePrimvar(k, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(arr[k]))
    # Karma: true displacement, dicing quality 1, the material's bound (PLAN.md, "Materials")
    pv.CreatePrimvar('karma:object:truedisplace', Sdf.ValueTypeNames.Int, UsdGeom.Tokens.constant).Set(0 if light else 1)
    pv.CreatePrimvar('karma:object:dicingquality', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(1.0)
    pv.CreatePrimvar('karma:object:displacebound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(bound)
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(UsdShade.Material.Get(st, '/House/Looks/plaster'))
    # doors and shutters that are shut: a panel set back in the opening
    panels = [o for o in meta['openings'] if o['kind'] == 'door' and o['door'] in ('blast', 'square', 'shutter')]
    for i, o in enumerate(panels):
        prim = f'/House/door_{i}'
        mp = f'/House/Looks/door_{i}'
        look.panel_material(st, mp, hs.rng_for(SEED, f"{h['id']}:door{i}"), o['door'])
        set_back = 0.18 + 0.12 * hs.rng_for(SEED, f"{h['id']}:back{i}").random()
        c, a, nn = o['centre'], o['along'], o['out']
        hw = o['width'] / 2 + 0.06
        y0, y1 = o['y0'] - 0.02, o['y1'] + 0.06
        corners = []
        for du, y in ((-hw, y0), (hw, y0), (hw, y1), (-hw, y1)):
            for dn in (-set_back, -set_back - 0.05):
                corners.append(Gf.Vec3f(c[0] + a[0] * du + nn[0] * dn, y, c[2] + a[2] * du + nn[2] * dn))
        # box from 8 corners: order (du,y)[k] x (front, back)
        f = lambda k, b: 2 * k + b
        quads = [(f(0, 0), f(1, 0), f(2, 0), f(3, 0)), (f(3, 1), f(2, 1), f(1, 1), f(0, 1)),
                 (f(0, 0), f(0, 1), f(1, 1), f(1, 0)), (f(1, 0), f(1, 1), f(2, 1), f(2, 0)),
                 (f(2, 0), f(2, 1), f(3, 1), f(3, 0)), (f(3, 0), f(3, 1), f(0, 1), f(0, 0))]
        m = UsdGeom.Mesh.Define(st, prim)
        m.CreatePointsAttr(Vt.Vec3fArray(corners))
        m.CreateFaceVertexCountsAttr(Vt.IntArray([4] * 6))
        # outward check on the front face: its normal must point along +out
        q = quads[0]
        p0, p1, p2 = (Gf.Vec3d(corners[q[0]]), Gf.Vec3d(corners[q[1]]), Gf.Vec3d(corners[q[2]]))
        nrm = Gf.Cross(p1 - p0, p2 - p1)
        if nrm[0] * nn[0] + nrm[2] * nn[2] < 0:
            quads = [tuple(reversed(qq)) for qq in quads]
        m.CreateFaceVertexIndicesAttr(Vt.IntArray([i for qq in quads for i in qq]))
        m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        UsdShade.MaterialBindingAPI.Apply(m.GetPrim()).Bind(UsdShade.Material.Get(st, mp))
    if sand is not None:
        P, Fc = sand
        sm = UsdGeom.Mesh.Define(st, '/House/sand')
        sm.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        sm.CreateFaceVertexCountsAttr(Vt.IntArray([4] * len(Fc)))
        sm.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(Fc.reshape(-1)))
        sm.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        spv = UsdGeom.PrimvarsAPI(sm)
        spv.CreatePrimvar('karma:object:truedisplace', Sdf.ValueTypeNames.Int, UsdGeom.Tokens.constant).Set(0 if light else 1)
        spv.CreatePrimvar('karma:object:displacebound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(0.05)
    lo3 = [round(float(v), 3) for v in lo]
    hi3 = [round(float(v), 3) for v in hi]
    root.GetPrim().SetCustomDataByKey('tat', dict(id=h['id'], light=bool(light), boundsLo=Gf.Vec3d(*lo3), boundsHi=Gf.Vec3d(*hi3),
                                                  version=version, tone=Gf.Vec3d(*choice['tone']), lean=meta['lean_deg'], wall=meta['wall']))
    st.GetRootLayer().Save()
    del st
    os.replace(tmp, path)
    return dict(id=h['id'], light=bool(light), lo=lo3, hi=hi3, faces=int(len(arr['counts'])), tone=choice['tone'],
                lean=round(meta['lean_deg'], 2), wall=round(meta['wall'], 2), parapet=round(meta['parapet'], 2))


def ground_y(plan, x, z):
    f = plan.get('ground', {}).get('fall', [0.0, 0.0])
    return f[0] * x + f[1] * z


def write_town(out_dir, plan, rows, version, town_file):
    """town.usd: the houses placed, with the sand bound to the surfaces lane's sand."""
    from pxr import Gf, Sdf, Usd, UsdGeom
    path = os.path.join(out_dir, town_file)
    tmp = path + '.new.usda'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    world = st.DefinePrim('/World', 'Xform')
    st.SetDefaultPrim(world)
    town = UsdGeom.Xform.Define(st, '/World/Town')
    org = plan.get('origin', {}).get('region', [0.0, 0.0])
    town.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(org[0], 0.0, -org[1]))
    town.GetPrim().SetDocumentation('Mos Eisley: the plan origin (the middle of the first district) in the region; '
                                    'y 0 is the stand-in plane, until tat-land gives the valley floor.')
    UsdGeom.Scope.Define(st, '/World/Town/Houses')
    for r in rows:
        hp = f"/World/Town/Houses/{r['prim']}"
        x = UsdGeom.Xform.Define(st, hp)
        x.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(r['centre'][0], r['y'], -r['centre'][1]))
        x.GetPrim().GetReferences().AddReference(os.path.relpath(r['file'], out_dir).replace('\\', '/'))
        sand = st.OverridePrim(hp + '/sand')
        rel = sand.CreateRelationship('material:binding', False)
        rel.SetTargets([Sdf.Path('/World/Looks/wash_sand_rippled')])
        sand.ApplyAPI('MaterialBindingAPI') if hasattr(sand, 'ApplyAPI') else None
    st.GetRootLayer().Save()
    del st
    os.replace(tmp, path)
    return path


def prim_name(i):
    import re
    return re.sub(r'[^A-Za-z0-9_]', '_', i if not i[0].isdigit() else 'h' + i)


def main():
    a = parse()
    plan = json.load(open(a.plan, encoding='utf-8'))
    houses = plan['houses']
    if a.only:
        keep = set(a.only.split(','))
        houses = [h for h in houses if h['id'] in keep]
    if a.district:
        houses = [h for h in houses if h.get('district') == a.district]
    eyes = [(c['eye'][0], c['eye'][2]) for c in plan.get('cameras', []) if c.get('eye', [0, 999])[1] < 30]
    hdir = os.path.join(a.out, 'houses')
    os.makedirs(hdir, exist_ok=True)
    version = a.version or 'v%03d' % (1 + max([int(d[1:]) for d in os.listdir(hdir) if d.startswith('v') and d[1:].isdigit()] or [0]))
    vdir = os.path.join(hdir, version)
    os.makedirs(vdir, exist_ok=True)
    LOG(f'{len(houses)} houses -> {vdir}')
    near_shop = Shop(a.size)
    rows, meta_rows = [], []
    t0 = time.time()
    for k, h in enumerate(houses):
        c = hs.centroid([tuple(p) for p in h['footprint']] if hs.area(h['footprint']) > 0 else [tuple(p) for p in h['footprint'][::-1]])
        dist = min([math.hypot(c[0] - e[0], c[1] - e[1]) - 15 for e in eyes] or [0.0])
        light = dist > a.light_beyond
        # faces of --size near the cameras, twice that past 30 m
        near_shop.rem.parm('targetsize').set(a.size if dist < 30 else a.size * 2)
        t1 = time.time()
        try:
            geo, meta = build_house(near_shop, h, light, a.size)
            arr = mesh_arrays(geo, light)
        except Exception as ex:      # one bad house does not stop the town
            import traceback
            errs = [f'{n.path()}: {n.errors()}' for n in near_shop.geo.children() if n.errors()]
            LOG(f"{h['id']}: FAILED {ex!r} {errs} {traceback.format_exc(limit=3)}")
            continue
        sand = sand_bank(meta, hs.rng_for(SEED, h['id'] + ':sand'))
        f = os.path.join(vdir, prim_name(h['id']) + '.usdc')
        info = write_house(f, h, meta, arr, sand, light, version)
        y = ground_y(plan, c[0], c[1])
        rows.append(dict(prim=prim_name(h['id']), file=f, centre=c, y=y))
        info.update(centre=[round(c[0], 3), round(c[1], 3)], y=round(y, 3), seconds=round(time.time() - t1, 1))
        meta_rows.append(info)
        LOG(f"{k + 1}/{len(houses)} {h['id']}: {'light' if light else 'full'}, {info['faces']} faces, {info['seconds']}s")
    town = write_town(a.out, plan, rows, version, a.town_file)
    with open(os.path.join(vdir, 'meta.json'), 'w') as fh:
        json.dump(dict(made=datetime.datetime.now().isoformat(timespec='seconds'), plan=a.plan, size=a.size, lightBeyond=a.light_beyond,
                       windFromDeg=WIND_FROM, seed=SEED, houses=meta_rows,
                       sources=dict(walls='0.5 to 0.8 m thick, leaning in 1 to 3 degrees: the brief, after Ajim on Djerba (film location)',
                                    storey='3.0 to 3.4 m: plan.json (film as seen)', parapet='0.25 to 0.8 m: ours',
                                    domes='4 to 9 m across: the brief; the cantina 17 m: plan.json (film as seen)',
                                    sand='10 to 40 cm banks on the windward side: the brief; wind from 290 degrees: ours',
                                    tone='pale sand to warm grey, never white: film as seen, values ours')), fh, indent=1)
    cur = os.path.join(hdir, 'current.json')
    with open(cur + '.new', 'w') as fh:
        json.dump(dict(version=version, town=os.path.basename(town), houses=len(rows)), fh)
    os.replace(cur + '.new', cur)
    LOG(f'{len(rows)} houses in {time.time() - t0:.0f}s; {town}')


if __name__ == '__main__':
    main()
