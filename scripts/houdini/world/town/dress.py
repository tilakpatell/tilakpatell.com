"""The game's own Mos Eisley dressing (town/dress, bf_dress.py) set where its causes put it, for the
houses and places the street cameras see. Called by fittings.build; seeded by the house's or place's name.

  walls    posters beside doors (1.5 to 1.9 m up, where people pass), pipes, wall machines, vents and
           panels where the power and water come in; lean-to awnings (the game's awning_market_01d/e)
           over street doors instead of our hessian
  parapets carpets hung over the street-side parapet to air (flat roofs)
  roofs    chimneys, water tanks and purifiers on flat roofs and terraces
  market   at each market site, one stall facing the street: a table with goods on it, a prefab stall
           with its vases, goods on a carpet on the ground, a cook's canopy; the game's canopies over the
           back row where there is room (5.4 m across)
  places   the used speeders at the speeder lot, crate stacks and junk by the garage, beast moorings at
           the checkpoint and the ronto lane, carpets laid out in the squares, cables on the ground by the garage
  lanes    power cables strung across the lanes, wall top to wall top, sagging 4% of the span
  bays     the game's own floor and landing pad over the plastered floor of the large bays

Every piece keeps the game's size. A piece's back goes on the wall's own face (the plan footprint moved
in by the wall's lean at that height); its front is the axis its bounds open toward (FRONT).
"""
import json
import math
import os

import house_solids as hs

MASTER = r'C:/Users/tilak/tatooine-master'
KIT = f'{MASTER}/town/dress'
SEED = 1977

# piece -> the local axis its front faces (its back plane is its bounds' low side on that axis)
FRONT = {n: 'z' for n in ['moseisley_wallposter_%02d' % i for i in range(1, 12)] + ['wallgreeble_01', 'controlpanelsmall_02',
                                                                                     'awning_market_01d', 'awning_market_01e']}
FRONT.update({n: 'x' for n in ('wallgreeble_02', 'ventsmall_01', 'machinewallmedium_03', 'machinewallmedium_04')})
POSTERS = ['moseisley_wallposter_%02d' % i for i in (1, 2, 3, 4, 5, 6, 8, 9, 10, 11)]
WALL_MACHINES = ['wallgreeble_01', 'wallgreeble_02', 'ventsmall_01', 'machinewallmedium_03', 'machinewallmedium_04',
                 'controlpanelsmall_02']
WALL_STANDING = ['pipewall_01', 'pipewall_02', 'machinewallmedium_01', 'torch_s_01']
DRAPED = ['moseisley_carpetdraped_01', 'moseisley_carpetdraped_02', 'moseisley_carpetdraped_03', 'moseisley_carpetdraped_04']
ROOF = ['moseisley_chimneyrooftop_03', 'o_obj_tat_chimney_02', 'watertank_01', 'tankwater_03', 'waterpurifier_01']
TABLES = ['stalltable_a_01', 'stalltable_b_01', 'tableside_02', 'displaymarket_02']
PREFAB_STALLS = ['pf_market_stall_04_vase_s_04_combined', 'pf_market_stall_04_vase_s_05_combined',
                 'pf_market_stall_05_vase_s_01_combined', 'pf_market_stall_05c_vase_s_01_combined']
GOODS_TOP = ['o_tatooinemarket_fruit_01', 'o_tatooinemarket_fruit_02', 'o_tatooinemarket_fruit_03', 'o_tatooinemarket_fruit_04',
             'o_tatooinemarket_fruit_05', 'o_tatooinemarket_fruit_06', 'o_tatooinemarket_fruit_07', 'o_tatooinemarket_animal_01',
             'o_tatooinemarket_animal_02', 'o_tatooinemarket_animal_03', 'o_tatooinemarket_animal_04', 'vase_s_02', 'wok_01']
GOODS_GROUND = ['o_nab_fruitpile_05', 'o_nab_fruitpile_07', 'vase_s_01', 'vase_s_03', 'vase_s_04', 'vase_s_05', 'vasesmall_06',
                'vasesmall_07', 'traymetal_01', 'o_tat_carpetfolded_01', 'moseisley_carpetrolled_02']
GROUND_CARPETS = ['tat_carpetlarge_01', 'tat_carpetmedium_01', 'tat_carpetsmall_01']
CANOPIES = ['awning_market_01a']
COOK = ['bbq_canopy_01', 'stalltable_01_awning']


POSTER_DIR = f'{MASTER}/town/scans/tat_posters'      # posters.py: the game's atlas 01, sun-faded, 2K
DUST = f'{MASTER}/town/scans/tat_stucco/stucco_disp.png'


def flat_looks(usd):
    """a kit piece's materials with no image in them: [(path under its root, 'poster' | 'glass' | None)]"""
    from pxr import Usd, UsdShade
    st = Usd.Stage.Open(usd, load=Usd.Stage.LoadNone)
    root = st.GetDefaultPrim().GetPath()
    out = []
    for p in st.Traverse():
        if not p.IsA(UsdShade.Material):
            continue
        ids = [UsdShade.Shader(q).GetIdAttr().Get() or '' for q in Usd.PrimRange(p) if UsdShade.Shader(q)]
        if any('image' in i or i == 'UsdUVTexture' for i in ids):
            continue
        nm = p.GetName().lower()
        kind = 'glass' if 'glass' in nm else 'poster' if 'poster' in nm and os.path.exists(f'{POSTER_DIR}/posters01_faded_2k.png') else None
        out.append((p.GetPath().MakeRelativePath(root).pathString, kind))
    return out


def untextured(usd):
    """whether a kit piece has a flat material this file cannot give a texture (posters and glass it can)"""
    return any(k is None for _, k in flat_looks(usd))


def retexture(prim, looks):
    """over a placed piece's flat materials: the posters the faded atlas, the glass a dusty glass (both with maps)"""
    from pxr import Gf, Sdf, UsdShade
    F = Sdf.ValueTypeNames
    st = prim.GetStage()
    for rel, kind in looks:
        if kind is None:
            continue
        mp = prim.GetPath().AppendPath(Sdf.Path(rel))
        ss = UsdShade.Shader(st.OverridePrim(mp.AppendChild('mtlx_surface')))
        ps = UsdShade.Shader(st.OverridePrim(mp.AppendChild('preview_surface')))
        uv = UsdShade.Shader.Define(st, mp.AppendChild('fix_uv'))
        uv.SetShaderId('ND_geompropvalue_vector2')
        uv.CreateInput('geomprop', F.String).Set('st')

        def img(name, f, typ, cs, sid):
            n = UsdShade.Shader.Define(st, mp.AppendChild(name))
            n.SetShaderId(sid)
            a = n.CreateInput('file', F.Asset)
            a.Set(Sdf.AssetPath(f))
            a.GetAttr().SetColorSpace(cs)
            n.CreateInput('texcoord', F.Float2).ConnectToSource(uv.ConnectableAPI(), 'out')
            n.CreateOutput('out', typ)
            return n
        if kind == 'poster':
            c = img('fix_albedo', f'{POSTER_DIR}/posters01_faded_2k.png', F.Color3f, 'srgb_texture', 'ND_image_color3')
            a4 = img('fix_rgba', f'{POSTER_DIR}/posters01_faded_2k.png', F.Float4, 'raw', 'ND_image_vector4')
            sep = UsdShade.Shader.Define(st, mp.AppendChild('fix_alpha'))
            sep.SetShaderId('ND_separate4_vector4')
            sep.CreateInput('in', F.Float4).ConnectToSource(a4.ConnectableAPI(), 'out')
            sep.CreateOutput('outw', F.Float)
            op = UsdShade.Shader.Define(st, mp.AppendChild('fix_opacity'))
            op.SetShaderId('ND_convert_float_color3')
            op.CreateInput('in', F.Float).ConnectToSource(sep.ConnectableAPI(), 'outw')
            op.CreateOutput('out', F.Color3f)
            nm = img('fix_normal', f'{POSTER_DIR}/posters01_nor_2k.png', F.Vector3f, 'raw', 'ND_image_vector3')
            nn = UsdShade.Shader.Define(st, mp.AppendChild('fix_normalmap'))
            nn.SetShaderId('ND_normalmap')
            nn.CreateInput('in', F.Float3).ConnectToSource(nm.ConnectableAPI(), 'out')
            nn.CreateOutput('out', F.Vector3f)
            ss.CreateInput('base_color', F.Color3f).ConnectToSource(c.ConnectableAPI(), 'out')
            ss.CreateInput('opacity', F.Color3f).ConnectToSource(op.ConnectableAPI(), 'out')
            ss.CreateInput('normal', F.Float3).ConnectToSource(nn.ConnectableAPI(), 'out')
            ss.CreateInput('specular_roughness', F.Float).Set(0.85)          # matte paper
            ss.CreateInput('specular', F.Float).Set(0.3)
            ss.CreateInput('metalness', F.Float).Set(0.0)
            pt = UsdShade.Shader.Define(st, mp.AppendChild('fix_pv'))
            pt.CreateIdAttr('UsdUVTexture')
            pt.CreateInput('file', F.Asset).Set(Sdf.AssetPath(f'{POSTER_DIR}/posters01_faded_2k.png'))
            pt.CreateInput('sourceColorSpace', F.Token).Set('sRGB')
            pr = UsdShade.Shader.Define(st, mp.AppendChild('fix_pv_uv'))
            pr.CreateIdAttr('UsdPrimvarReader_float2')
            pr.CreateInput('varname', F.Token).Set('st')
            pt.CreateInput('st', F.Float2).ConnectToSource(pr.ConnectableAPI(), 'result')
            ps.CreateInput('diffuseColor', F.Color3f).ConnectToSource(pt.ConnectableAPI(), 'rgb')
            ps.CreateInput('opacity', F.Float).ConnectToSource(pt.ConnectableAPI(), 'a')
            ps.CreateInput('opacityThreshold', F.Float).Set(0.5)
        else:
            # dusty glass: clear where wiped, a film of the street's dust elsewhere (the stucco height as its mask)
            d = img('fix_dust', DUST, F.Float, 'raw', 'ND_image_float')
            dm = UsdShade.Shader.Define(st, mp.AppendChild('fix_dustmix'))
            dm.SetShaderId('ND_smoothstep_float')
            dm.CreateInput('in', F.Float).ConnectToSource(d.ConnectableAPI(), 'out')
            dm.CreateInput('low', F.Float).Set(0.4)
            dm.CreateInput('high', F.Float).Set(0.65)
            dm.CreateOutput('out', F.Float)
            inv = UsdShade.Shader.Define(st, mp.AppendChild('fix_clear'))
            inv.SetShaderId('ND_subtract_float')
            inv.CreateInput('in1', F.Float).Set(0.85)
            inv.CreateInput('in2', F.Float).ConnectToSource(dm.ConnectableAPI(), 'out')
            inv.CreateOutput('out', F.Float)
            rough = UsdShade.Shader.Define(st, mp.AppendChild('fix_rough'))
            rough.SetShaderId('ND_mix_float')
            rough.CreateInput('bg', F.Float).Set(0.06)
            rough.CreateInput('fg', F.Float).Set(0.55)
            rough.CreateInput('mix', F.Float).ConnectToSource(dm.ConnectableAPI(), 'out')
            rough.CreateOutput('out', F.Float)
            ss.CreateInput('base_color', F.Color3f).Set(Gf.Vec3f(0.38, 0.32, 0.24))   # the dust's colour (street sand)
            ss.CreateInput('base', F.Float).ConnectToSource(dm.ConnectableAPI(), 'out')
            ss.CreateInput('transmission', F.Float).ConnectToSource(inv.ConnectableAPI(), 'out')
            ss.CreateInput('transmission_color', F.Color3f).Set(Gf.Vec3f(0.86, 0.84, 0.78))
            ss.CreateInput('specular', F.Float).Set(1.0)
            ss.CreateInput('specular_IOR', F.Float).Set(1.52)
            ss.CreateInput('specular_roughness', F.Float).ConnectToSource(rough.ConnectableAPI(), 'out')
            ss.CreateInput('metalness', F.Float).Set(0.0)
            pt = UsdShade.Shader.Define(st, mp.AppendChild('fix_pv'))
            pt.CreateIdAttr('UsdUVTexture')
            pt.CreateInput('file', F.Asset).Set(Sdf.AssetPath(DUST))
            pt.CreateInput('sourceColorSpace', F.Token).Set('raw')
            pt.CreateInput('scale', F.Float4).Set(Gf.Vec4f(0.38, 0.32, 0.24, 1))
            pr = UsdShade.Shader.Define(st, mp.AppendChild('fix_pv_uv'))
            pr.CreateIdAttr('UsdPrimvarReader_float2')
            pr.CreateInput('varname', F.Token).Set('st')
            pt.CreateInput('st', F.Float2).ConnectToSource(pr.ConnectableAPI(), 'result')
            ps.CreateInput('diffuseColor', F.Color3f).ConnectToSource(pt.ConnectableAPI(), 'rgb')
            ps.CreateInput('opacity', F.Float).Set(0.35)
            ps.CreateInput('roughness', F.Float).Set(0.3)


def load():
    """piece -> dict(ptr, lo, hi, role) from the kit's current version, or None when there is no kit."""
    try:
        v = json.load(open(f'{KIT}/current.json'))['version']
        meta = json.load(open(f'{KIT}/{v}/meta.json'))
    except (OSError, KeyError, ValueError):
        return None
    out = {}
    for n, r in meta['pieces'].items():
        looks = flat_looks(f'{KIT}/{v}/{r["usd"]}')
        if any(k is None for _, k in looks):
            continue                     # a flat piece this file cannot texture is a tell: left out
        lo, hi = r['bounds_min_max_m']
        out[n] = dict(ptr=f'{KIT}/{v}/{r["usd"]}', lo=lo, hi=hi, role=r['role'], looks=looks)
    return out


def yaw_to(nx, nz):
    """rotateY degrees that turns a piece's +Z to face plan direction (nx, nz north)"""
    return math.degrees(math.atan2(nx, -nz))


class Dresser:
    def __init__(self, W, g, kit, placed, polys, counts):
        self.W, self.g, self.kit, self.placed, self.polys, self.counts = W, g, kit, placed, polys, counts

    def has(self, *names):
        return all(n in self.kit for n in names)

    def count(self, what):
        self.counts[what] = self.counts.get(what, 0) + 1

    def free(self, x, z, r):
        return all(math.hypot(x - px, z - pz) >= r + pr for px, pz, pr in self.placed)

    def inside(self, x, z):
        for fp in self.polys:
            c = False
            for i in range(len(fp)):
                (ax, az), (bx, bz) = fp[i], fp[(i + 1) % len(fp)]
                if (az > z) != (bz > z) and x < ax + (z - az) * (bx - ax) / (bz - az):
                    c = not c
            if c:
                return True
        return False

    def put(self, what, n, x, y, z, yaw, scale=1.0):
        prim = self.W.ref('dress', self.kit[n]['ptr'], x, y, z, yaw, scale)
        if self.kit[n].get('looks'):
            retexture(prim, self.kit[n]['looks'])
        self.count(what)

    def radius(self, n):
        lo, hi = self.kit[n]['lo'], self.kit[n]['hi']
        return 0.5 * math.hypot(hi[0] - lo[0], hi[2] - lo[2])

    # --- on a wall face: back on the face, front out along the wall's normal
    def on_wall(self, what, n, face, e, along, y_ground, y_mid=None, out=0.01):
        """y_mid: the height of the piece's middle above y_ground (hung pieces), or None to stand it on the ground"""
        k = self.kit[n]
        lo, hi = k['lo'], k['hi']
        ax = FRONT.get(n, 'z')
        back = lo[2] if ax == 'z' else lo[0]
        ymid = (lo[1] + hi[1]) / 2
        yl = (y_mid - ymid) if y_mid is not None else (-lo[1] - 0.02)
        x, z, nn, u, _ = face(e, along, max(yl + lo[1], 0.0), out - back)
        yaw = yaw_to(*nn) - (90.0 if ax == 'x' else 0.0)
        self.put(what, n, x, y_ground + yl, z, yaw)

    def stand(self, what, n, x, z, yaw, sink=0.02, on=None):
        k = self.kit[n]
        y = (on if on is not None else float(self.g.height(x, z))) - k['lo'][1] - sink
        self.put(what, n, x, y, z, yaw)
        return y + k['lo'][1] + sink


def walls(D, h, fp, meta, y0, face, rng):
    """posters, machines and lean-to awnings on one house the street camera sees"""
    kit = D.kit
    doors = h.get('doors', [])
    used = []                                  # (edge, a0, a1) taken on a wall
    for d in doors:
        p0, u, nn, L_ = hs.edge_frame(fp, d['edge'])
        hw = d['width'] / 2
        # a lean-to awning over the door (the game's), wide enough for the door
        if rng.random() < 0.4:
            n = 'awning_market_01d' if d['width'] + 0.6 < 2.3 or L_ < 4.6 else 'awning_market_01e'
            if n in kit:
                w = kit[n]['hi'][0] - kit[n]['lo'][0]
                if d['at'] - w / 2 > 0.1 and d['at'] + w / 2 < L_ - 0.1:
                    D.on_wall('lean-to awnings', n, face, d['edge'], d['at'], y0, y_mid=min(h['eaves'] - 0.35, rng.uniform(2.6, 2.9)), out=0.02)
                    used.append((d['edge'], d['at'] - w / 2, d['at'] + w / 2))
        # a poster beside the door, at eye height
        if rng.random() < 0.55:
            n = rng.choice([p for p in POSTERS if p in kit] or [None])
            if n:
                w = kit[n]['hi'][0] - kit[n]['lo'][0]
                side = rng.choice((-1, 1))
                along = d['at'] + side * (hw + 0.35 + w / 2 + rng.uniform(0.0, 0.8))
                if w / 2 + 0.2 < along < L_ - w / 2 - 0.2:
                    D.on_wall('posters', n, face, d['edge'], along, y0, y_mid=rng.uniform(1.5, 1.9))
                    used.append((d['edge'], along - w / 2, along + w / 2))
    # a machine or a pipe on a wall, away from the doors
    for _ in range(2):
        if rng.random() > 0.45:
            continue
        e = rng.randrange(len(fp))
        p0, u, nn, L_ = hs.edge_frame(fp, e)
        if L_ < 2.0:
            continue
        along = rng.uniform(0.6, L_ - 0.6)
        if any(e == ue and a0 - 0.5 < along < a1 + 0.5 for ue, a0, a1 in used) or any(
                d['edge'] == e and abs(d['at'] - along) < d['width'] / 2 + 0.6 for d in doors):
            continue
        if rng.random() < 0.5:
            n = rng.choice([m for m in WALL_MACHINES if m in kit] or [None])
            if n:
                D.on_wall('wall machines', n, face, e, along, y0, y_mid=rng.uniform(1.1, 2.0))
        else:
            n = rng.choice([m for m in WALL_STANDING if m in kit] or [None])
            if n:
                D.on_wall('wall pipes and boxes', n, face, e, along, y0, y_mid=None)
        used.append((e, along - 0.5, along + 0.5))
    # a carpet aired over the street-side parapet
    if h.get('roof') in ('flat', 'terrace') and rng.random() < 0.22:
        n = rng.choice([c for c in DRAPED if c in kit] or [None])
        e = max(range(len(fp)), key=lambda i: hs.edge_frame(fp, i)[3])
        p0, u, nn, L_ = hs.edge_frame(fp, e)
        if n and L_ > 3.0:
            along = rng.uniform(1.2, L_ - 1.2)
            x, z, nn2, _, _ = face(e, along, h['eaves'], -0.15)
            D.put('carpets over parapets', n, x, y0 + h['eaves'] - 0.02, z, yaw_to(*nn2))


def roof(D, h, fp, meta, y0, rng):
    if h.get('roof') not in ('flat', 'terrace') or rng.random() > 0.5:
        return
    n = rng.choice([r for r in ROOF if r in D.kit] or [None])
    if not n:
        return
    c = hs.centroid(fp)
    ang, rr = rng.uniform(0, 2 * math.pi), rng.uniform(0.3, 1.4)
    ry = h['eaves'] - meta.get('parapet', 0.4)
    D.put('chimneys and tanks', n, c[0] + rr * math.cos(ang), y0 + ry - 0.03, c[1] + rr * math.sin(ang), rng.uniform(0, 360))


def market(D, sites, rng):
    """one stall a site, facing the street (west); the back row gets a canopy where there is room"""
    kit = D.kit
    face_w = yaw_to(-1.0, 0.0)
    xs = sorted({round(x) for x, _ in sites})
    for i, (x, z) in enumerate(sites):
        back = x > min(xs) + 3.0
        roll = rng.random()
        if back and roll < 0.45 and D.has(*CANOPIES):
            n = CANOPIES[0]
            if D.free(x + 0.5, z, 2.6) and not D.inside(x + 0.5, z):
                D.stand('market canopies', n, x + 0.5, z, face_w + rng.uniform(-4, 4), sink=0.15)
                D.placed.append((x + 0.5, z, 2.6))
                # a table under it with goods
                table(D, x + 0.5, z, face_w, rng)
                continue
        if roll < 0.6:
            table(D, x, z, face_w, rng)
        elif roll < 0.78:
            n = rng.choice([p for p in PREFAB_STALLS if p in kit] or [None])
            if n and D.free(x, z, D.radius(n)):
                D.stand('prefab stalls', n, x, z, face_w + rng.uniform(-15, 15))
                D.placed.append((x, z, D.radius(n)))
        elif roll < 0.92:
            n = rng.choice([c for c in GROUND_CARPETS if c in kit] or [None])
            if n and D.free(x, z, D.radius(n) * 0.8):
                top = D.stand('goods on carpets', n, x, z, face_w + rng.uniform(-10, 10), sink=0.0)
                for k in range(rng.randint(2, 3)):
                    m = rng.choice([gd for gd in GOODS_GROUND if gd in kit])
                    gx, gz = x + rng.uniform(-0.6, 0.6), z + rng.uniform(-0.9, 0.9)
                    D.stand('goods on carpets', m, gx, gz, rng.uniform(0, 360), sink=0.0, on=top)
                D.placed.append((x, z, D.radius(n) * 0.8))
        else:
            n = rng.choice([c for c in COOK if c in kit] or [None])
            if n and D.free(x, z, D.radius(n)) and not D.inside(x, z):
                D.stand('cook stalls', n, x, z, face_w)
                D.placed.append((x, z, D.radius(n)))


def table(D, x, z, yaw, rng):
    kit = D.kit
    n = rng.choice([t for t in TABLES if t in kit] or [None])
    if not n or not D.free(x, z, D.radius(n) * 0.7):
        return
    D.stand('market tables', n, x, z, yaw + rng.uniform(-6, 6))
    top = float(D.g.height(x, z)) - 0.02 + kit[n]['hi'][1]
    half = 0.5 * (kit[n]['hi'][0] - kit[n]['lo'][0])
    th = math.radians(yaw)
    ux, uz = math.cos(th), math.sin(th)          # the table's own x in the plan (east, north)
    k_ = max(1, int(half * 2 / 0.7))
    for j in range(k_):
        m = rng.choice([gd for gd in GOODS_TOP if gd in kit])
        t = -half + 0.35 + j * (2 * half - 0.7) / max(1, k_ - 1) if k_ > 1 else 0.0
        D.stand('goods on tables', m, x + ux * t, z - uz * t, rng.uniform(0, 360), sink=0.0, on=top)
    if rng.random() < 0.6:
        m = rng.choice([gd for gd in GOODS_GROUND if gd in kit])
        D.stand('goods at the tables\' feet', m, x - 0.9, z + rng.uniform(-0.8, 0.8), rng.uniform(0, 360))
    D.placed.append((x, z, D.radius(n) * 0.7))


def places(D, places_, rng):
    kit = D.kit

    def near(name, n, r0, r1, tries=12, yaw=None, what='street pieces'):
        if name not in places_ or n not in kit:
            return False
        cx, cz = places_[name]['at']
        r = D.radius(n)
        for _ in range(tries):
            a, rr = rng.uniform(0, 2 * math.pi), rng.uniform(r0, r1)
            x, z = cx + rr * math.cos(a), cz + rr * math.sin(a)
            if D.free(x, z, r) and not D.inside(x, z):
                D.stand(what, n, x, z, yaw if yaw is not None else rng.uniform(0, 360))
                D.placed.append((x, z, r))
                return True
        return False

    for n in ('landspeeder_02', 'landspeeder_03'):
        near('speeder lot', n, 2.0, 9.0, yaw=rng.choice((0, 180)) + rng.uniform(-12, 12), what='used speeders')
    for n in ('pf_box_m_01_stack_01_combined', 'pf_box_m_01_wallstack_01_combined', 'pf_street_10_box_m_01_b_combined',
              'pf_junk_02_wreckgeneric_m_04_combined', 'pf_junk_05_wreckgeneric_m_02_combined', 'miscpropmachine_l_02',
              'wreckgeneric_m_03'):
        near('garage', n, 2.5, 9.0, what='garage crates and junk')
    near('garage', 'cableground_02', 0.0, 3.0, what='cables on the ground')
    for n in ('pf_box_m_01_wallstack_01_combined', 'pf_junk_04_scrapgeneric_s_01_combined', 'scrapgeneric_s_01'):
        near('speeder lot', n, 7.0, 12.0, what='garage crates and junk')
    for name in ('checkpoint', 'ronto lane'):
        near(name, 'beastmooring_01', 2.5, 6.0, what='beast moorings')
        near(name, 'beastmooring_02', 2.5, 6.0, what='beast moorings')
    # a carpet laid out in the squares, to sell or to beat
    for name in ('cantina square', 'water seller', 'market north'):
        n = rng.choice([c for c in GROUND_CARPETS if c in kit] or [None])
        if n:
            near(name, n, 2.0, 6.0, what='carpets laid out')


def cables(D, views, rng, most=16):
    """power cables across lanes: wall top to wall top where two houses face each other 3 to 8 m apart"""
    n = 'cablessullustelectric_1024_01'
    if n not in D.kit:
        return
    k = D.kit[n]
    length = k['hi'][2] - k['lo'][2]
    sag = max(0.05, -k['lo'][1])
    tops = []                                   # (x, z, nx, nz, y, house id)
    for h, fp, meta, y0, face in views:
        for e in range(len(fp)):
            p0, u, nn, L_ = hs.edge_frame(fp, e)
            if L_ < 2.0:
                continue
            x, z, _, _, _ = face(e, L_ / 2, h['eaves'] - 0.3, 0.02)
            tops.append((x, z, nn[0], nn[1], y0 + h['eaves'] - 0.3, h['id']))
    made = 0
    for i, a in enumerate(tops):
        if made >= most:
            break
        for b in tops[i + 1:]:
            if a[5] == b[5]:
                continue
            dx, dz = b[0] - a[0], b[1] - a[1]
            d = math.hypot(dx, dz)
            if not 3.0 < d < 8.0:
                continue
            # each wall faces the other, the lane between them open
            if (a[2] * dx + a[3] * dz) / d < 0.85 or (b[2] * -dx + b[3] * -dz) / d < 0.85 or rng.random() > 0.5:
                continue
            y = min(a[4], b[4])
            sy = 0.04 * d / sag
            D.put('cables across lanes', n, a[0], y, a[1], yaw_to(dx / d, dz / d), (1.0, sy, d / length))
            made += 1
            break


BAY_WHOLE = {'large': ('dockingbay_01', 'dockingbay_01_interior_a', 'dockingbay_01_floor', 'dockingbay_01_floor_landingpad'),
             'small': ('moseisley_dockingbay_01a',)}


def bays(D, specs):
    """Every bay but Docking Bay 94 (the hero model) as the game's own pieces with their maps rebuilt at 4K (plaster
    atlas, the grime decals blended by their mask, the stone floor and concrete pad), in the bay's own frame
    (make_houses.bay_specs: centre, yaw, y), and the plastered shell make_houses built from the same meshes switched
    off: plaster all over hid the bay's own panels, decals and floor. Where the kit lacks a piece the shell stays, and
    a large bay gets only the game's floor and pad, 5 cm over the shell's."""
    for sp in specs:
        if sp.get('hero'):
            continue
        cx, cz = sp['at']
        y = float(D.g.base(cx, cz)) + sp['y']
        kind = 'large' if 'dockingbay_01_floor_mesh' in sp['pieces'] else 'small'
        if all(n in D.kit for n in BAY_WHOLE[kind]):
            for n in BAY_WHOLE[kind]:
                D.put("bay pieces (the game's, 4K)", n, cx, y, cz, sp['yaw_deg'])
            D.W.st.OverridePrim(f"/World/Town/Bays/{sp['id'].replace('-', '_')}").SetActive(False)
            D.count('plastered bay shells switched off')
        elif kind == 'large':
            for n in ('dockingbay_01_floor', 'dockingbay_01_floor_landingpad'):
                if n in D.kit:
                    D.put("bay floors (the game's, 4K)", n, cx, y + 0.05, cz, sp['yaw_deg'])


def place(W, g, kit, views, sites, places_, placed, polys, bay_specs=()):
    """views: [(house, footprint, meta, ground y at its middle, face(e, along, y, out))] for the houses the
    street camera sees in full. Returns counts."""
    counts = {}
    D = Dresser(W, g, kit, list(placed), polys, counts)
    for h, fp, meta, y0, face in views:
        rng = hs.rng_for(SEED, 'dress:' + h['id'])
        walls(D, h, fp, meta, y0, face, rng)
        roof(D, h, fp, meta, y0, rng)
    market(D, sites, hs.rng_for(SEED, 'dress:market'))
    places(D, places_, hs.rng_for(SEED, 'dress:places'))
    cables(D, views, hs.rng_for(SEED, 'dress:cables'))
    bays(D, bay_specs)
    return counts


def exists():
    return os.path.exists(f'{KIT}/current.json')
