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
// plaster laid by hand is thicker in some places than others: bulges of 2 to 5 cm over 2 to 4 m
w += 0.035 * onoise(P0 * 0.3 + seed * 2.1, 2, 0.5, 1.0) + 0.012 * onoise(P0 * 0.9 + seed * 0.7, 2, 0.5, 1.0);
v@P = P0 + N0 * w * (P0.y > -0.2 ? 1.0 : 0.3);
// tops are never level: parapets and roof edges rise and sag 5 to 12 cm over a few metres
float topness = smooth(eaves - 0.6, eaves - 0.05, P0.y);
v@P.y += topness * (0.09 * onoise(set(P0.x * 0.45, 0, P0.z * 0.45) + seed * 1.3, 2, 0.5, 1.0) + 0.025 * onoise(P0 * 2.2 + seed, 1, 0.5, 1.0));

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
// edges and corners worn back by hands, loads and wind: 3 to 10 cm, unevenly
float eb = smooth(0.08, 0.7, bend);
v@P -= N0 * eb * (0.03 + 0.07 * clamp(0.5 + onoise(P0 * 1.7 + seed * 3.1, 2, 0.5, 1.0), 0, 1));
'''


def parse():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', default=f'{MASTER}/town/plan.json')
    ap.add_argument('--only', default='')
    ap.add_argument('--district', default='')
    ap.add_argument('--out', default=f'{MASTER}/town')
    ap.add_argument('--size', type=float, default=None, help='face size of a full house (m); the recipe says 0.3')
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
        fuse = g.createNode('fuse::2.0', 'fuse')      # the game's pieces split points at every UV seam
        fuse.setInput(0, self.src)
        for parm, val in (('tol3d', 0.002),):
            if fuse.parm(parm) is not None:
                fuse.parm(parm).set(val)
        grp = g.createNode('groupcreate', 'hard')
        grp.setInput(0, fuse)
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

    def piece(self, path):
        """One of the game's meshes (a plain GLB, see game_pieces.py) as polygons with P only."""
        hou = self.hou
        g = self.geo.createNode('gltf')
        g.parm('gltffile').set(path)
        u = self.geo.createNode('unpack')
        u.setInput(0, g)
        u.cook(force=True)
        geo = hou.Geometry()
        geo.merge(u.geometry())
        for a in list(geo.pointAttribs()) + list(geo.vertexAttribs()) + list(geo.primAttribs()):
            if a.name() != 'P':
                a.destroy()
        g.destroy()
        u.destroy()
        return geo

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


GAME = f'{MASTER}/town/work/game/plain'


def build_landmark(shop, spec, plan_by_id, light):
    """A landmark from the game's own pieces: joined, turned to the plan, scaled, remeshed like a
    house (hard edges kept) and given the same masks; its inside, if any, kept as it is."""
    hou = shop.hou
    whole = hou.Geometry()
    for name in spec['pieces']:
        whole.merge(shop.piece(f'{GAME}/{name}.glb'))
    inside = None
    if spec.get('inside'):
        inside = hou.Geometry()
        for name in spec['inside']:
            inside.merge(shop.piece(f'{GAME}/{name}.glb'))
    bb = whole.boundingBox()
    game_size = [round(v, 3) for v in (bb.sizevec()[0], bb.sizevec()[1], bb.sizevec()[2])]
    if spec.get('centre'):            # pieces whose origin is a corner: put the middle of the plan at the middle of the piece
        c = bb.center()
        mv = hou.hmath.buildTranslate(-c[0], 0, -c[2])
        whole.transform(mv)
        if inside is not None:
            inside.transform(mv)
    scale = spec.get('scale', 1.0)
    if scale == 'fit':
        fp = plan_by_id[spec['replaces'][0]]['footprint']
        span = max(max(p[0] for p in fp) - min(p[0] for p in fp), max(p[1] for p in fp) - min(p[1] for p in fp))
        scale = span / max(game_size[0], game_size[2])
    # game frame: y up, its own -z to the front; ours: USD (east, up, -north)
    m = hou.hmath.buildScale(scale, scale, scale) * hou.hmath.buildRotate(0, spec.get('yaw_deg', 0.0), 0)
    whole.transform(m)
    if inside is not None:
        inside.transform(m)
    rng = hs.rng_for(SEED, spec['id'] + ':look')
    for name, val in (('seed', rng.uniform(0, 100)), ('band', rng.uniform(0.3, 0.6)), ('wear', 0.55), ('eaves', 4.0)):
        whole.addAttrib(hou.attribType.Global, name, 0.0)
        whole.setGlobalAttribValue(name, float(val))
    whole.addAttrib(hou.attribType.Global, 'nop', 0)
    for k in ('op_cx', 'op_cy', 'op_cz', 'op_ax', 'op_az', 'op_nx', 'op_nz', 'op_w', 'op_y1'):
        whole.addArrayAttrib(hou.attribType.Global, k, hou.attribData.Float, 1)
    whole.addArrayAttrib(hou.attribType.Global, 'op_door', hou.attribData.Int, 1)
    out = shop.finish(whole, light)
    if inside is not None:
        inside = shop.finish(inside, True)
    meta = dict(footprint=[], openings=[], wear=0.55, eaves=4.0, lean_deg=0.0, wall=0.0, parapet=0.0,
                game=dict(pieces=spec['pieces'], size=game_size, scale=round(scale, 4), yaw=spec.get('yaw_deg', 0.0)))
    return out, inside, meta


def box_st(P, counts, idx):
    """Face-varying st in metres, each face projected along its main axis: UVs the weathering tool
    can lay wear on at true size (no stretch on walls or roofs; domes break into six regions)."""
    import numpy as np
    starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
    a, b, c = P[idx[starts]], P[idx[starts + 1]], P[idx[starts + 2]]
    n = np.abs(np.cross(b - a, c - a))
    axis = np.argmax(n, axis=1)
    face_of = np.repeat(np.arange(len(counts)), counts)
    ax = axis[face_of]
    pv = P[idx]
    u = np.where(ax == 0, pv[:, 2], pv[:, 0])
    v = np.where(ax == 1, pv[:, 2], pv[:, 1])
    return np.stack([u, v], 1).astype(np.float32)


def mesh_arrays(geo, light):
    """Points, counts, indices (right-handed for USD), normals, st and the masks."""
    import numpy as np
    P = np.array(geo.pointFloatAttribValues('P'), np.float32).reshape(-1, 3)
    counts, idx = [], []
    # a vertex attribute with its point number reads all faces at once
    for prim in geo.prims():
        vs = [v.point().number() for v in prim.vertices()]
        counts.append(len(vs))
        idx.extend(reversed(vs))
    out = dict(P=P, counts=np.array(counts, np.int32), idx=np.array(idx, np.int32))
    out['st'] = box_st(P, out['counts'], out['idx'])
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
def add_box(st, prim, c, a, nn, u0, u1, y0, y1, n0, n1, mat):
    """A box in an opening's frame: u along the wall, y up, n out of the wall (metres)."""
    from pxr import Gf, UsdGeom, UsdShade, Vt
    pts = []
    for (u, y) in ((u0, y0), (u1, y0), (u1, y1), (u0, y1)):
        for n in (n1, n0):
            pts.append(Gf.Vec3f(c[0] + a[0] * u + nn[0] * n, y, c[2] + a[2] * u + nn[2] * n))
    f = lambda k, b: 2 * k + b
    quads = [(f(0, 0), f(1, 0), f(2, 0), f(3, 0)), (f(3, 1), f(2, 1), f(1, 1), f(0, 1)), (f(0, 0), f(0, 1), f(1, 1), f(1, 0)),
             (f(1, 0), f(1, 1), f(2, 1), f(2, 0)), (f(2, 0), f(2, 1), f(3, 1), f(3, 0)), (f(3, 0), f(3, 1), f(0, 1), f(0, 0))]
    q = quads[0]
    p0, p1, p2 = Gf.Vec3d(pts[q[0]]), Gf.Vec3d(pts[q[1]]), Gf.Vec3d(pts[q[2]])
    nrm = Gf.Cross(p1 - p0, p2 - p1)
    if nrm[0] * nn[0] + nrm[2] * nn[2] < 0:
        quads = [tuple(reversed(qq)) for qq in quads]
    m = UsdGeom.Mesh.Define(st, prim)
    m.CreatePointsAttr(Vt.Vec3fArray(pts))
    m.CreateFaceVertexCountsAttr(Vt.IntArray([4] * 6))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray([i for qq in quads for i in qq]))
    m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    UsdShade.MaterialBindingAPI.Apply(m.GetPrim()).Bind(mat)
    return m


def write_house(path, h, meta, arr, sand, light, version, inside=None):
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
    # full houses render as Catmull-Clark: every edge and corner rounds by about half a face
    # (12 cm at 0.25 m faces), on top of the wear the wrangle moved in; no crisp primitive edge
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none if light else UsdGeom.Tokens.catmullClark)
    lo, hi = arr['P'].min(0), arr['P'].max(0)
    mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, lo)), Gf.Vec3f(*map(float, hi))]))
    pv = UsdGeom.PrimvarsAPI(mesh)
    pv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.faceVarying).Set(Vt.Vec2fArray.FromNumpy(arr['st']))
    if inside is not None:
        ia = mesh_arrays(inside, True)
        im = UsdGeom.Mesh.Define(st, '/House/inside')
        im.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(ia['P']))
        im.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(ia['counts']))
        im.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(ia['idx']))
        im.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        im.CreateDoubleSidedAttr(True)
        ipv = UsdGeom.PrimvarsAPI(im)
        ipv.CreatePrimvar('normals', Sdf.ValueTypeNames.Normal3fArray, UsdGeom.Tokens.faceVarying).Set(Vt.Vec3fArray.FromNumpy(ia['Nv']))
        ipv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.faceVarying).Set(Vt.Vec2fArray.FromNumpy(ia['st']))
        look.plaster_material(st, '/House/Looks/inside', hs.rng_for(SEED, h['id'] + ':inside'), light=True)
        UsdShade.MaterialBindingAPI.Apply(im.GetPrim()).Bind(UsdShade.Material.Get(st, '/House/Looks/inside'))
        lo_i = ia['P'].min(0)
        im.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, lo_i)), Gf.Vec3f(*map(float, ia['P'].max(0)))]))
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
    # door frames: a timber lintel and jambs proud of the plaster (Djerba's houses; the film's doors
    # sit in deep frames), weathered planks from the scan
    if not light:
        doors = [o for o in meta['openings'] if o['kind'] == 'door']
        if doors:
            look.panel_material(st, '/House/Looks/frame', hs.rng_for(SEED, f"{h['id']}:frame"), 'planks')
            fm = UsdShade.Material.Get(st, '/House/Looks/frame')
        for i, o in enumerate(doors):
            fr = hs.rng_for(SEED, f"{h['id']}:frame{i}")
            hw, t = o['width'] / 2, fr.uniform(0.10, 0.16)
            y0, y1 = o['y0'], o['y1']
            out_d = fr.uniform(0.03, 0.07)
            parts = [(-hw - t, -hw, y0, y1), (hw, hw + t, y0, y1), (-hw - t - 0.15, hw + t + 0.15, y1, y1 + fr.uniform(0.14, 0.22))]
            tl = math.tan(math.radians(meta['lean_deg']))
            for k, (u0, u1, v0, v1) in enumerate(parts):
                sh = -tl * (v0 + v1) / 2                 # the wall leans in: the frame follows its face
                add_box(st, f'/House/frame_{i}_{k}', o['centre'], o['along'], o['out'], u0, u1, v0, v1, sh - 0.05, sh + out_d, fm)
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


def ground_at(plan, bay_over=None):
    """The ground the houses stand on: ground.py, tat-land's land/region with the sand's fine relief,
    in the plan frame (metres above the land at the plan origin)."""
    import ground
    g = ground.Ground(plan, bay_over)
    return lambda x, z: float(g.base(x, z))


def bay_specs(plan, rec):
    """Each plan bay as the game's own piece (recipe 'bays'), and the pits the ground cuts for them."""
    b = rec['bays']
    specs, over = [], {}
    for bay in plan.get('bays', []):
        kind = 'large' if bay['radius'] >= b['large_from_radius'] else 'small'
        k = b[kind]
        hero = b.get('hero', {}).get(bay['id'])
        if hero and os.path.exists(os.path.join(MASTER, 'town', 'hero', 'current.json')):
            # the bucket's hero model stands here (hero.py places it); the ground cuts its pit, no game piece is built
            over[bay['id']] = (hero['pit_radius'], hero['depth'])
            specs.append(dict(id=bay['id'], pieces=[], hero=hero['model'], at=bay['centre'], radius=hero['pit_radius'] + 0.6,
                              yaw_deg=180.0 - bay.get('gate', {}).get('facing', 0.0), y=-hero['depth'], why=hero['why']))
            continue
        over[bay['id']] = (k['radius'] - 0.6, k['depth'])
        specs.append(dict(id=bay['id'], pieces=k['pieces'], at=bay['centre'], yaw_deg=180.0 - bay.get('gate', {}).get('facing', 0.0),
                          scale=1.0, y=k['y'], radius=k['radius'], replaces=[], light=bay['id'] != 'bay-94',
                          why=f"{b['why']} ({kind})"))
    return specs, over


GAME_SIZES = {}


def game_size(name):
    """A game piece's footprint (x, z) from the level's table (its own bounds, metres)."""
    if not GAME_SIZES:
        lv = os.path.join(HERE, '..', '..', '..', '..', 'public', 'models', 'galaxy', 'bf2017', 'levels', 'tatooine', 'level.json')
        if not os.path.exists(lv):
            lv = r'C:/Users/tilak/src/tilakpatell.com/public/models/galaxy/bf2017/levels/tatooine/level.json'
        for m in json.load(open(lv, encoding='utf-8'))['meshes']:
            b = m['bounds']
            GAME_SIZES[m['name'].split('/')[-1].replace('.glb', '')] = (b[3] - b[0], b[5] - b[2], b[4] - b[1])
    return GAME_SIZES.get(name)


def bucket_match(h, rec):
    """The game's house that fits this plan house (size within the tolerance, same kind of roof),
    and the turn that lines it up with the footprint's longest edge; or None."""
    bh = rec['bucket_houses']
    pool = bh.get({'dome': 'dome', 'vault': 'flat', 'flat': 'flat', 'terrace': 'terrace'}.get(h.get('roof'), 'flat'), [])
    fp = h['footprint']
    n = len(fp)
    e = max(range(n), key=lambda i: math.hypot(fp[(i + 1) % n][0] - fp[i][0], fp[(i + 1) % n][1] - fp[i][1]))
    ang = math.atan2(fp[(e + 1) % n][1] - fp[e][1], fp[(e + 1) % n][0] - fp[e][0])
    ux, uz = math.cos(ang), math.sin(ang)
    a = [p[0] * ux + p[1] * uz for p in fp]
    b = [-p[0] * uz + p[1] * ux for p in fp]
    L, W = max(a) - min(a), max(b) - min(b)
    tol = bh['tolerance']
    fits = []
    for name in pool:
        s = game_size(name)
        if not s:
            continue
        for gl, gw, turn in ((s[0], s[1], 0.0), (s[1], s[0], 90.0)):
            if abs(gl - L) <= tol * L and abs(gw - W) <= tol * W:
                fits.append((name, turn))
    if not fits:
        return None
    rng = hs.rng_for(SEED, h['id'] + ':bucket')
    name, turn = fits[rng.randrange(len(fits))]
    # plan angle (x east, z north, counter-clockwise) to a turn about USD y; the piece's x along the edge
    yaw = math.degrees(ang) + turn + rng.choice((0.0, 180.0))
    return dict(id=h['id'], pieces=[name], at=None, yaw_deg=yaw, scale=1.0, centre=True, light=True, replaces=[],
                why=f'the game\'s {name} in the place of the plan house {h["id"]} ({L:.1f} x {W:.1f} m; recipe bucket_houses)')


def prim_name(i):
    import re
    return re.sub(r'[^A-Za-z0-9_]', '_', i if not i[0].isdigit() else 'h' + i)


def next_version(folder):
    os.makedirs(folder, exist_ok=True)
    have = [int(d[1:]) for d in os.listdir(folder) if d.startswith('v') and d[1:].isdigit()]
    return 'v%03d' % (1 + max(have or [0]))


def publish_pointer(folder, name, version, info):
    """The name others read (<name>.usd, a small text layer) and current.json, swapped with os.replace."""
    ptr = os.path.join(folder, name + '.usd')
    text = ('#usda 1.0\n(\n    defaultPrim = "House"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
            f'    doc = "Mos Eisley, {name}: points at {version}"\n)\n\n'
            f'def Xform "House" (\n    prepend references = @./{version}/{name}.usdc@\n)\n{{\n}}\n')
    for path, body in ((ptr, text), (os.path.join(folder, 'current.json'), json.dumps(dict(version=version, **info), indent=1))):
        tmp = path + '.new'
        with open(tmp, 'w', newline='\n') as fh:
            fh.write(body)
        for _ in range(60):
            try:
                os.replace(tmp, path)
                break
            except PermissionError:          # a render has it open: PLAN.md says try for a minute
                time.sleep(1)
    return ptr


def write_town(out_dir, plan, rows, town_file):
    """town.usd: every house and landmark of the first district by its pointer, placed with
    double-precision translates in the plan's frame under /World/Town."""
    from pxr import Gf, Sdf, Usd, UsdGeom
    path = os.path.join(out_dir, town_file)
    tmp = path + '.new.usda'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    world = st.DefinePrim('/World', 'Xform')
    st.SetDefaultPrim(world)
    town = UsdGeom.Xform.Define(st, '/World/Town')
    import ground
    g = ground.Ground(plan)
    org, dy = g.origin, g.datum
    town.GetPrim().SetDocumentation('Mos Eisley in the plan frame (x east, z north from the middle of the first district; USD z = -north; '
                                    f'y metres above the land at the plan origin). The plan origin lies at region ({org[0]}, {org[1]}), where '
                                    f'land/region {g.land.version} stands {dy:.3f} m above the datum sphere: put a translate of '
                                    f'({org[0]}, {dy:.3f}, {-org[1]}) on /World/Town to set it in the region. Ground: ground.py on land/region.')
    town.GetPrim().SetCustomDataByKey('tat', dict(regionOrigin=Gf.Vec2d(*org), frame='plan', ground=f'land/region {g.land.version}',
                                                  datumY=dy, regionTranslate=Gf.Vec3d(org[0], dy, -org[1])))
    for scope in ('Houses', 'Landmarks', 'Bays'):
        UsdGeom.Scope.Define(st, f'/World/Town/{scope}')
    for r in rows:
        hp = f"/World/Town/{r.get('scope', 'Houses')}/{r['prim']}"
        x = UsdGeom.Xform.Define(st, hp)
        x.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(r['centre'][0], r['y'], -r['centre'][1]))
        x.GetPrim().GetReferences().AddReference(os.path.relpath(r['pointer'], out_dir).replace('\\', '/'))
        if r.get('sand'):
            sand = st.OverridePrim(hp + '/sand')
            rel = sand.CreateRelationship('material:binding', False)
            rel.SetTargets([Sdf.Path('/World/Looks/street_ground_loose')])
    st.GetRootLayer().Save()
    del st
    for _ in range(60):
        try:
            os.replace(tmp, path)
            break
        except PermissionError:
            time.sleep(1)
    return path


def in_corridor(c, corr):
    """Is a house in the street camera's sight (recipe 'street_corridor')?"""
    ex, ez = corr['eye']
    dx, dz = c[0] - ex, c[1] - ez
    d = math.hypot(dx, dz)
    if d < corr['near_m']:
        return True
    ang = abs(math.degrees(math.atan2(dx, dz)) - corr.get('look_deg', 4.7))
    return d < corr['reach_m'] and ang < corr['half_angle_deg']


def main():
    a = parse()
    rec = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8'))
    plan = json.load(open(a.plan, encoding='utf-8'))
    by_id = {h['id']: h for h in plan['houses']}
    houses = plan['houses']
    if a.district:
        houses = [h for h in houses if h.get('district') == a.district]
    marks = rec['landmarks']
    replaced = {r for m in marks for r in m['replaces']}
    for m in marks:
        if m.get('clear'):
            x0, z0, x1, z1 = m['clear']
            replaced |= {h['id'] for h in houses if any(x0 < p[0] < x1 and z0 < p[1] < z1 for p in h['footprint'])}
    bays, bay_over = bay_specs(plan, rec)
    for b in bays:
        bx, bz = b['at']
        replaced |= {h['id'] for h in houses if any(math.hypot(p[0] - bx, p[1] - bz) < b['radius'] + 1.5 for p in h['footprint'])}
    LOG(f'not built (a landmark or a bay stands there): {len(replaced)}')
    houses = [h for h in houses if h['id'] not in replaced]
    if a.only:
        keep = set(a.only.split(','))
        houses = [h for h in houses if h['id'] in keep]
        marks = [m for m in marks if m['id'] in keep]
        bays = [b for b in bays if b['id'] in keep]
    size = a.size or rec['houses']['face_m']
    corr = rec['houses']['street_corridor']
    hdir = os.path.join(a.out, 'houses')
    os.makedirs(hdir, exist_ok=True)
    gy = ground_at(plan, bay_over)
    LOG(f'{len(houses)} houses and {len(marks)} landmarks -> {hdir}/<name>/vNNN')
    shop = Shop(size)
    rows = []
    t0 = time.time()
    made = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    jobs = [('mark', m) for m in marks] + [('mark', b) for b in bays if b['pieces']]
    nb = 0
    for h in houses:
        fp = [tuple(p) for p in h['footprint']]
        c = hs.centroid(fp if hs.area(fp) > 0 else fp[::-1])
        spec = None if in_corridor(c, corr) else bucket_match(h, rec)
        if spec:
            spec['at'] = list(c)
            jobs.append(('bucket', spec))
            nb += 1
        else:
            jobs.append(('house', h))
    LOG(f'{nb} plan houses become the game\'s own houses')
    for k, (kind, h) in enumerate(jobs):
        t1 = time.time()
        name = prim_name(h['id'])
        folder = os.path.join(hdir, name)
        version = next_version(folder)
        vdir = os.path.join(folder, version)
        inside = None
        try:
            if kind in ('mark', 'bucket'):
                c = tuple(h['at'])
                light = bool(h.get('light', False))
                geo, inside, meta = build_landmark(shop, h, by_id, light)
            else:
                fp = [tuple(p) for p in h['footprint']]
                c = hs.centroid(fp if hs.area(fp) > 0 else fp[::-1])
                light = not in_corridor(c, corr)
                shop.rem.parm('targetsize').set(size)
                geo, meta = build_house(shop, h, light, size)
            arr = mesh_arrays(geo, light)
        except Exception as ex:      # one bad house does not stop the town
            import traceback
            errs = [f'{n.path()}: {n.errors()}' for n in shop.geo.children() if n.errors()]
            LOG(f"{h['id']}: FAILED {ex!r} {errs} {traceback.format_exc(limit=3)}")
            continue
        sand = sand_bank(meta, hs.rng_for(SEED, h['id'] + ':sand')) if kind == 'house' else None
        os.makedirs(vdir, exist_ok=True)
        f = os.path.join(vdir, name + '.usdc')
        info = write_house(f, h, meta, arr, sand, light, version, inside=inside)
        y = gy(c[0], c[1]) + h.get('y', 0.0) if kind != 'house' else gy(c[0], c[1])
        size_rec = dict(planHeight=h.get('height'), planEaves=h.get('eaves'), planFootprint=h.get('footprint'),
                        source='plan.json: ' + plan['sources'].get('storey', '')) if kind == 'house' else dict(game=meta['game'], why=h['why'])
        meta_out = dict(id=h['id'], kind=kind, version=version, made=made, tool='scripts/houdini/world/town/make_houses.py',
                        recipe='scripts/houdini/world/recipes/tatooine/town.json', faceM=None if light else size, light=light,
                        boundsLo=info['lo'], boundsHi=info['hi'], measured=[round(info['hi'][i] - info['lo'][i], 3) for i in range(3)],
                        trueSize=size_rec, displacement=not light, st='face-varying, metres, box-projected per face',
                        materials=dict(plaster='town/scans/beige_wall_001 (8K), clay_plaster (8K), coral_fort_wall_01 (8K), plastered_stone_wall (8K), Poly Haven CC0',
                                       chroma='recipes/tatooine/town.json plaster: measured on town/refs/Ajim-Mos_Eisley_Cantina-rapidtravelchai.jpg'),
                        faces=info['faces'], tone=info['tone'], leanDeg=info['lean'], wall=info['wall'], parapet=info['parapet'], seconds=round(time.time() - t1, 1))
        with open(os.path.join(vdir, 'meta.json'), 'w') as fh:
            json.dump(meta_out, fh, indent=1)
        credit = dict(made_by='tat-town (opencode)', scans=['https://polyhaven.com/a/beige_wall_001', 'https://polyhaven.com/a/clay_plaster',
                                                             'https://polyhaven.com/a/coral_fort_wall_01', 'https://polyhaven.com/a/plastered_stone_wall'],
                      license='CC0 scans')
        if kind in ('mark', 'bucket'):
            credit['game'] = dict(source='Star Wars Battlefront II (2017), EA DICE, level tatooine_01, used with permission on this non-commercial fan project',
                                  pieces=h['pieces'] + h.get('inside', []))
        with open(os.path.join(vdir, 'credit.json'), 'w') as fh:
            json.dump(credit, fh, indent=1)
        ptr = publish_pointer(folder, name, version, dict(id=h['id'], light=light, bounds=[info['lo'], info['hi']]))
        rows.append(dict(prim=name, pointer=ptr, centre=list(c), y=y, landmark=kind == 'mark', sand=sand is not None,
                         scope='Bays' if h['id'].startswith('bay-') else ('Landmarks' if kind == 'mark' else 'Houses')))
        LOG(f"{k + 1}/{len(jobs)} {h['id']}: {'light' if light else 'full'}, {info['faces']} faces, {meta_out['seconds']}s")
    if not a.only:
        town = write_town(a.out, plan, rows, a.town_file)
        LOG(f'{len(rows)} in {time.time() - t0:.0f}s; {town}')
    else:
        LOG(f'{len(rows)} in {time.time() - t0:.0f}s (only: town.usd not written)')


if __name__ == '__main__':
    main()
