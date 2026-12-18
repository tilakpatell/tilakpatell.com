"""Mos Eisley's first street: the scanned props from town/scans set down by things.json, the
cameras, the 1.8 m person, and the two files others read.

    hython street.py [--props-only]

1. Each Poly Haven model named in things.json (CC0, glTF, 4K maps) becomes
   town/props/<id>/v001/<id>.usdc (its own meshes, UsdPreviewSurface with its maps, measured
   bounds in meta.json against Poly Haven's stated size) and the pointer town/props/<id>/<id>.usd.
2. Where they stand comes from causes, never a grid: each kind goes to the places things.json
   names (town/work/cast-places.json), and to the doors of the houses the street camera sees for
   what stands at door steps; each piece is pushed back to the nearest wall within 3 m (things
   stand against walls, out of the way), turned at random, kept 0.5 m from its neighbours and out
   of every house. Seeded by the recipe's seed and the thing's name.
3. town/street.usda: the weathering traces over the street ground (town/ground/street), the houses
   (town/town.usd), the props, /World/Cameras/{street,town} and /World/Scale (life/scale/person.usd).
"""
import argparse
import json
import math
import os
import struct
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ground  # noqa: E402
import dress  # noqa: E402
import house_solids as hs  # noqa: E402
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt  # noqa: E402

MASTER = r'C:/Users/tilak/tatooine-master'
M = f'{MASTER}/town'
SEED = 1977
LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)

# things.json kind -> the scans that stand for it, and where at the street they go
KINDS = {
    'jar_clay': (['ceramic_pot', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'antique_ceramic_vase_01', 'jug_01'], 36),
    'drum': (['Barrel_01', 'barrel_03'], 8),
    'crate_metal': (['old_military_crate', 'ammo_box', 'metal_toolbox'], 10),
    'bin': (['metal_trash_can'], 3),
    'brooms': (['wooden_broom'], 2),
    'baskets': (['wicker_basket_02'], 10),
    'pots_metal': (['brass_pot_01', 'metal_jug'], 10),
    'stools_street': (['metal_stool_02'], 6),
    'jerrycan': (['metal_jerrycan'], 4),
}
DOOR_KINDS = {'jar_clay', 'brooms', 'baskets', 'drum'}       # 'door steps', 'house doors': by the street's doors too
FITTING_SCANS = ['utility_box_01', 'utility_box_02', 'power_box_01', 'exterior_aircon_unit', 'vaporator_tegnemaskin',
                 'propane_tank', 'old_military_compressor']
MARKET_KINDS = {'jar_clay', 'baskets', 'pots_metal', 'crate_metal', 'stools_street'}


# ------------------------------------------------------------------ glTF -> USD
def read_gltf(path):
    j = json.load(open(path, encoding='utf-8'))
    d = os.path.dirname(path)
    bins = [open(os.path.join(d, b['uri']), 'rb').read() for b in j['buffers']]
    size = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}

    def acc(i):
        a = j['accessors'][i]
        bv = j['bufferViews'][a['bufferView']]
        n, k, t = a['count'], size[a['type']], dt[a['componentType']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', 0)
        item = k * np.dtype(t).itemsize
        raw = bins[bv['buffer']]
        if stride and stride != item:
            arr = np.stack([np.frombuffer(raw, t, k, off + s * stride) for s in range(n)])
        else:
            arr = np.frombuffer(raw, t, n * k, off).reshape(n, k)
        return arr.astype(np.float64 if t == np.float32 else np.int64)

    def mat_of(node):
        if 'matrix' in node:
            return np.array(node['matrix'], float).reshape(4, 4).T
        T = np.eye(4)
        if 'scale' in node:
            T = np.diag(list(node['scale']) + [1.0]) @ T
        if 'rotation' in node:
            x, y, z, w = node['rotation']
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0], [0, 0, 0, 1]])
            T = R @ T
        if 'translation' in node:
            Tr = np.eye(4)
            Tr[:3, 3] = node['translation']
            T = Tr @ T
        return T

    parts = []

    def walk(ni, parent):
        node = j['nodes'][ni]
        W = parent @ mat_of(node)
        if 'mesh' in node:
            for p in j['meshes'][node['mesh']]['primitives']:
                P = acc(p['attributes']['POSITION'])
                P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3]
                N = acc(p['attributes']['NORMAL']) @ np.linalg.inv(W[:3, :3])
                N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
                uv = acc(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(P), 2))
                idx = acc(p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))
                parts.append(dict(P=P, N=N, uv=uv, idx=idx, mat=p.get('material', 0)))
        for c in node.get('children', []):
            walk(c, W)

    scene = j['scenes'][j.get('scene', 0)]
    for ni in scene['nodes']:
        walk(ni, np.eye(4))
    return j, parts


def tex_path(scan, j, tex_index):
    uri = j['images'][j['textures'][tex_index]['source']]['uri']
    if scan == 'Barrel_01':                 # orders.md: the oxide grey maps, never the hazard ones
        uri = uri.replace('explosive', 'oxide_grey')
    return f'{M}/scans/{scan}/{uri}'.replace('\\', '/')


def preview_material(st, path, scan, j, m):
    mat = UsdShade.Material.Define(st, path)
    sh = UsdShade.Shader.Define(st, path + '/surface')
    sh.CreateIdAttr('UsdPreviewSurface')
    rd = UsdShade.Shader.Define(st, path + '/st')
    rd.CreateIdAttr('UsdPrimvarReader_float2')
    rd.CreateInput('varname', Sdf.ValueTypeNames.Token).Set('st')
    rd.CreateOutput('result', Sdf.ValueTypeNames.Float2)
    pbr = m.get('pbrMetallicRoughness', {})

    def tex(name, idx, cs):
        t = UsdShade.Shader.Define(st, f'{path}/{name}')
        t.CreateIdAttr('UsdUVTexture')
        t.CreateInput('file', Sdf.ValueTypeNames.Asset).Set(tex_path(scan, j, idx))
        t.CreateInput('sourceColorSpace', Sdf.ValueTypeNames.Token).Set(cs)
        t.CreateInput('st', Sdf.ValueTypeNames.Float2).ConnectToSource(rd.ConnectableAPI(), 'result')
        for o, typ in (('rgb', Sdf.ValueTypeNames.Float3), ('r', Sdf.ValueTypeNames.Float), ('g', Sdf.ValueTypeNames.Float),
                       ('b', Sdf.ValueTypeNames.Float), ('a', Sdf.ValueTypeNames.Float)):
            t.CreateOutput(o, typ)
        return t
    if 'baseColorTexture' in pbr:
        c = tex('diffuse', pbr['baseColorTexture']['index'], 'sRGB')
        sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).ConnectToSource(c.ConnectableAPI(), 'rgb')
        if m.get('alphaMode') in ('BLEND', 'MASK'):
            sh.CreateInput('opacity', Sdf.ValueTypeNames.Float).ConnectToSource(c.ConnectableAPI(), 'a')
            sh.CreateInput('opacityThreshold', Sdf.ValueTypeNames.Float).Set(0.5)
    if 'metallicRoughnessTexture' in pbr:
        r = tex('arm', pbr['metallicRoughnessTexture']['index'], 'raw')
        sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).ConnectToSource(r.ConnectableAPI(), 'g')
        sh.CreateInput('metallic', Sdf.ValueTypeNames.Float).ConnectToSource(r.ConnectableAPI(), 'b')
    else:
        sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(float(pbr.get('roughnessFactor', 0.8)))
    if 'normalTexture' in m:
        n = tex('normal', m['normalTexture']['index'], 'raw')
        n.CreateInput('scale', Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(2, 2, 2, 1))
        n.CreateInput('bias', Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(-1, -1, -1, 0))
        sh.CreateInput('normal', Sdf.ValueTypeNames.Normal3f).ConnectToSource(n.ConnectableAPI(), 'rgb')
    sh.CreateOutput('surface', Sdf.ValueTypeNames.Token)
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
    return mat


def make_prop(scan):
    folder = f'{M}/props/{scan}'
    vdir = f'{folder}/v001'
    ptr = f'{folder}/{scan}.usd'
    if os.path.exists(ptr):
        return ptr, json.load(open(f'{vdir}/meta.json'))
    gl = [f for f in os.listdir(f'{M}/scans/{scan}') if f.endswith('.gltf')][0]
    j, parts = read_gltf(f'{M}/scans/{scan}/{gl}')
    os.makedirs(vdir, exist_ok=True)
    out = f'{vdir}/{scan}.usdc'
    st = Usd.Stage.CreateNew(out + '.new.usdc')
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, '/Prop')
    st.SetDefaultPrim(root.GetPrim())
    allP = np.concatenate([p['P'] for p in parts])
    lo, hi = allP.min(0), allP.max(0)
    base = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])      # origin: the middle of its foot
    mats = {}
    for k, p in enumerate(parts):
        if p['mat'] not in mats:
            mats[p['mat']] = preview_material(st, f'/Prop/Looks/m{p["mat"]}', scan, j, j['materials'][p['mat']])
        mesh = UsdGeom.Mesh.Define(st, f'/Prop/mesh{k}')
        P = (p['P'] - base).astype(np.float32)
        tri = p['idx']                       # glTF and USD (rightHanded) both wind counter-clockwise
        mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
        mesh.CreateFaceVertexCountsAttr(Vt.IntArray([3] * (len(tri) // 3)))
        mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(tri.astype(np.int32)))
        mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(p['N'].astype(np.float32)))
        mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        mesh.CreateDoubleSidedAttr(bool(j['materials'][p['mat']].get('doubleSided', False)))
        mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, P.min(0))), Gf.Vec3f(*map(float, P.max(0)))]))
        uv = np.c_[p['uv'][:, 0], 1.0 - p['uv'][:, 1]].astype(np.float32)
        UsdGeom.PrimvarsAPI(mesh).CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(uv))
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mats[p['mat']])
    st.GetRootLayer().Save()
    del st
    os.replace(out + '.new.usdc', out)
    credit = json.load(open(f'{M}/scans/{scan}/credit.json'))
    size = [round(float(v), 3) for v in hi - lo]
    stated = sorted(credit.get('real_size_m') or [])
    meta = dict(id=scan, version='v001', boundsLo=[round(float(v), 3) for v in lo - base], boundsHi=[round(float(v), 3) for v in hi - base],
                measured=size, stated=credit.get('real_size_m'), statedSource=credit.get('page'),
                agrees=bool(stated) and all(abs(a - b) <= 0.05 * max(b, 0.05) + 0.01 for a, b in zip(sorted(size), stated)),
                maps=credit.get('resolution'), license=credit.get('licence'), tool='scripts/houdini/world/town/street.py')
    json.dump(meta, open(f'{vdir}/meta.json', 'w'), indent=1)
    json.dump(credit, open(f'{vdir}/credit.json', 'w'), indent=1)
    with open(ptr + '.new', 'w', newline='\n') as fh:
        fh.write(f'#usda 1.0\n(\n    defaultPrim = "Prop"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n'
                 f'def Xform "Prop" (\n    prepend references = @./v001/{scan}.usdc@\n)\n{{\n}}\n')
    os.replace(ptr + '.new', ptr)
    with open(f'{folder}/current.json', 'w') as fh:
        json.dump(dict(version='v001'), fh)
    return ptr, meta


# ------------------------------------------------------------------ where they stand
def wall_snap(x, z, polys, reach=3.0, gap=0.08, r=0.3):
    """Push (x, z) back toward the nearest wall within `reach`, stopping r + gap short of it."""
    best = None
    for fp in polys:
        n = len(fp)
        for i in range(n):
            ax, az = fp[i]
            bx, bz = fp[(i + 1) % n]
            vx, vz = bx - ax, bz - az
            L2 = vx * vx + vz * vz
            if L2 < 1e-6:
                continue
            t = max(0.0, min(1.0, ((x - ax) * vx + (z - az) * vz) / L2))
            px, pz = ax + t * vx, az + t * vz
            d = math.hypot(x - px, z - pz)
            if best is None or d < best[0]:
                best = (d, px, pz)
    if best is None or best[0] > reach or best[0] < 1e-6:
        return x, z
    d, px, pz = best
    k = (r + gap) / d
    return px + (x - px) * k, pz + (z - pz) * k


def inside_any(x, z, polys):
    for fp in polys:
        c = False
        n = len(fp)
        for i in range(n):
            (ax, az), (bx, bz) = fp[i], fp[(i + 1) % n]
            if (az > z) != (bz > z) and x < ax + (z - az) * (bx - ax) / (bz - az):
                c = not c
        if c:
            return True
    return False


def market_sites(plan):
    """Where the market's sellers lay out their goods: along the street edge of the plan's 'market'
    strip, 1.5 m in, one every 3.5 to 5 m, and a second row 6 m back (film, Special Edition: goods on
    the ground and on low tables along the street). Seeded spacing, never a grid."""
    sq = {s['name']: s['outline'] for s in plan.get('squares', [])}
    out = []
    for name in ('market', 'market north'):
        ol = sq.get(name)
        if not ol:
            continue
        rng = hs.rng_for(SEED, 'sites:' + name)
        xs = [p[0] for p in ol]
        zs = [p[1] for p in ol]
        x_edge = min(xs)
        for row in (1.5, 6.0):
            z = min(zs) + rng.uniform(1.0, 2.5)
            while z < max(zs) - 1.0:
                out.append((x_edge + row + rng.uniform(-0.4, 0.4), z))
                z += rng.uniform(3.5, 5.0)
    return out


def doors_in_view(plan, rec):
    import make_houses as mh
    corr = rec['houses']['street_corridor']
    out = []
    for h in plan['houses']:
        if h.get('district') != 'first':
            continue
        fp = [tuple(p) for p in h['footprint']]
        c = hs.centroid(fp if hs.area(fp) > 0 else fp[::-1])
        if not mh.in_corridor(c, corr):
            continue
        for d in h.get('doors', []):
            p0, u, nn, L = hs.edge_frame(fp, d['edge'])
            a = d['at']
            for side in (-1, 1):
                along = a + side * (d['width'] / 2 + 0.45)
                if 0.2 < along < L - 0.2:
                    out.append((p0[0] + u[0] * along + nn[0] * 0.45, p0[1] + u[1] * along + nn[1] * 0.45, h['id']))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--props-only', action='store_true')
    a = ap.parse_args()
    rec = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8'))
    plan = json.load(open(f'{M}/plan.json', encoding='utf-8'))
    things = {t['id']: t for t in json.load(open(f'{M}/things.json', encoding='utf-8'))}
    places = json.load(open(f'{M}/work/cast-places.json', encoding='utf-8'))['places']
    import make_houses as mh0
    g = ground.Ground(plan, mh0.bay_specs(plan, rec)[1])
    props = {}
    for kind, (scans, _) in KINDS.items():
        for s in scans:
            props[s] = make_prop(s)
            LOG('prop', s, props[s][1]['measured'], 'agrees' if props[s][1]['agrees'] else 'DIFFERS from stated', props[s][1]['stated'])
    for s in FITTING_SCANS:
        props[s] = make_prop(s)
    if a.props_only:
        return
    marks = rec['landmarks']
    polys = [h['footprint'] for h in plan['houses'] if h.get('district') == 'first' and h['id'] not in {r for m in marks for r in m['replaces']}]
    for m in marks:
        if m.get('clear'):
            x0, z0, x1, z1 = m['clear']
            polys = [fp for fp in polys if not any(x0 < p[0] < x1 and z0 < p[1] < z1 for p in fp)]
            polys.append([(x0 + 1, z0 + 1), (x1 - 1, z0 + 1), (x1 - 1, z1 - 1), (x0 + 1, z1 - 1)])
    doors = doors_in_view(plan, rec)
    sites = market_sites(plan)
    placed, rows = [], []
    for kind, (scans, cap) in KINDS.items():
        t = things[kind]
        rng = hs.rng_for(SEED, 'street:' + kind)
        spots = [places[p]['at'] for p in t.get('where', []) if p in places]
        if kind in DOOR_KINDS:
            spots += [(d[0], d[1]) for d in rng.sample(doors, min(len(doors), cap // 2 + 1))]
        if kind in MARKET_KINDS and not dress.exists():      # the game's stalls take the sites when the kit is there
            spots += sites
        if not spots:
            continue
        n = min(cap, t.get('count', cap))
        for i in range(n * 4):
            if sum(1 for r in rows if r['kind'] == kind) >= n:
                break
            sx, sz = spots[i % len(spots)]
            ang = rng.uniform(0, 2 * math.pi)
            rad = rng.uniform(0.2, 2.2) if (sx, sz) in [tuple(places[p]['at']) for p in t.get('where', []) if p in places] else rng.uniform(0.0, 0.6)
            x, z = sx + rad * math.cos(ang), sz + rad * math.sin(ang)
            scan = scans[rng.randrange(len(scans))]
            meta = props[scan][1]
            r = 0.5 * max(meta['measured'][0], meta['measured'][2])
            x, z = wall_snap(x, z, polys, r=r)
            if inside_any(x, z, polys) or any(math.hypot(x - px, z - pz) < r + pr + 0.1 for px, pz, pr in placed):
                continue
            placed.append((x, z, r))
            # lean a broom on the wall; everything else stands, sunk 1 cm into the sand
            rows.append(dict(kind=kind, scan=scan, x=round(x, 3), z=round(z, 3), y=round(float(g.height(x, z)) - 0.01, 3),
                             yaw=round(rng.uniform(0, 360), 1)))
    LOG(f'{len(rows)} props placed')
    json.dump(dict(made=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), frame='plan', props=rows), open(f'{M}/work/street-props.json', 'w'), indent=1)

    # fittings: on the walls and roofs of the houses the cameras see, the market's awnings, vaporators
    import fittings
    import make_houses as mh
    corr = rec['houses']['street_corridor']
    rng = hs.rng_for(SEED, 'vaporators')
    far_doors = [d for d in doors if 18 < math.hypot(d[0] - corr['eye'][0], d[1] - corr['eye'][1]) < 45]
    vap = []
    for d in rng.sample(far_doors, min(len(far_doors), 8)):
        x, z = wall_snap(d[0] + rng.uniform(-1.5, 1.5), d[1] + rng.uniform(-1.5, 1.5), polys, r=0.45)
        if not inside_any(x, z, polys) and all(math.hypot(x - px, z - pz) > 0.9 for px, pz, _ in placed) and len(vap) < 2:
            vap.append((x, z))
            placed.append((x, z, 0.45))
    fdir = f'{M}/fittings'
    fver = mh.next_version(fdir)
    os.makedirs(f'{fdir}/{fver}', exist_ok=True)
    counts = fittings.build(plan, rec, props, lambda c: mh.in_corridor(c, corr), sites, f'{fdir}/{fver}/fittings.usdc', vap,
                            places=places, placed=placed, polys=polys)
    json.dump(dict(version=fver, counts=counts, vaporators=vap, tool='scripts/houdini/world/town/fittings.py'), open(f'{fdir}/{fver}/meta.json', 'w'), indent=1)
    with open(f'{fdir}/fittings.usd.new', 'w', newline='\n') as fh:
        fh.write(f'#usda 1.0\n(\n    doc = "Mos Eisley fittings: points at {fver}"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [@./{fver}/fittings.usdc@]\n)\n')
    os.replace(f'{fdir}/fittings.usd.new', f'{fdir}/fittings.usd')
    with open(f'{fdir}/current.json', 'w') as fh:
        json.dump(dict(version=fver), fh)
    LOG('fittings', fver, counts)

    # street.usda
    path = f'{M}/street.usda'
    st = Usd.Stage.CreateNew(path + '.new.usda')
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    trv = json.load(open(f'{MASTER}/weathering/traces/street/current.json'))['version']
    # wear's plaster layer (weathering/out/town/plaster.usda v002) is left out: it adds displacement to every house's
    # plaster, all 3,818, which ran the 5090 out of memory at 960x540 (renders/2026-12-17-street-morning-town-v004)
    hero = ['hero.usda'] if os.path.exists(f'{M}/hero.usda') else []
    tone = ['tone/tone.usd'] if os.path.exists(f'{M}/tone/tone.usd') else []    # each house's coat (tone_spread.py)
    roofs = ['roofs/roofs.usd'] if os.path.exists(f'{M}/roofs/roofs.usd') else []  # what stands on the roofs (roofs.py)
    life = ['life/life.usd'] if os.path.exists(f'{M}/life/life.usd') else []      # people, droids, speeders (life.py)
    st.GetRootLayer().subLayerPaths = [f'../weathering/traces/street/{trv}/traces.usda', 'fittings/fittings.usd', *roofs, *life, *hero,
                                       *tone, 'town.usd', 'ground/street/street_ground.usd']
    world = UsdGeom.Xform.Define(st, '/World')
    st.SetDefaultPrim(world.GetPrim())
    world.GetPrim().SetDocumentation("Mos Eisley's first street, plan frame (see town.usd). Strongest first: the weathering traces "
                                     "(over the street ground's material), the houses, the scanned ground.")
    UsdGeom.Scope.Define(st, '/World/Town/Props')
    for i, r in enumerate(rows):
        x = UsdGeom.Xform.Define(st, f"/World/Town/Props/{r['scan']}_{i:03d}")
        x.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(r['x'], r['y'], -r['z']))
        x.AddRotateYOp().Set(float(r['yaw']))
        x.GetPrim().GetReferences().AddReference(os.path.relpath(props[r['scan']][0], M).replace('\\', '/'))
    UsdGeom.Scope.Define(st, '/World/Cameras')
    for c in plan['cameras'] + rec.get('cameras', []):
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
        rr = Gf.Cross(f, Gf.Vec3d(0, 1, 0)).GetNormalized()
        u = Gf.Cross(rr, f)
        cam.AddTransformOp().Set(Gf.Matrix4d(rr[0], rr[1], rr[2], 0, u[0], u[1], u[2], 0, -f[0], -f[1], -f[2], 0, eye[0], eye[1], eye[2], 1))
        cam.GetPrim().SetCustomDataByKey('tat', {'eye': list(eye), 'look': list(look), 'mm': c['mm'], 'note': c.get('note', '')})
    person = f'{MASTER}/life/scale/person.usd'
    UsdGeom.Xform.Define(st, '/World/Scale')
    for name, (px, pz, face) in {'street': (6.2, 3.0, 200.0), 'square': (2.0, 36.0, 170.0)}.items():
        x = UsdGeom.Xform.Define(st, f'/World/Scale/{name}')
        x.GetPrim().GetReferences().AddReference(person)
        x.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(px, float(g.height(px, pz)), -pz))
        x.AddRotateYOp().Set(180.0 - face)
    st.GetRootLayer().Save()
    del st
    os.replace(path + '.new.usda', path)
    LOG(path)


if __name__ == '__main__':
    main()
