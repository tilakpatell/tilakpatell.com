"""The bucket's Mos Eisley hero models (models/tatooine/*.ultra.glb) as USD at their true size, every map at 4K.

    python -I hero.py maps      measure each texture set over its scaled mesh, rebuild it to 4K (models/_bucket/tools)
    hython hero.py usd          one USD a model, scaled to its sourced size, meta.json, credit.json, then current.json
                                (the plastered ones toned to the film's plaster: TONE, add_tone)
    hython hero.py place        town/hero.usda: the models set in the town, the plainer houses they stand for off
    python hero.py desky [name] a new version: the sky baked into a photo scan's albedo painted out (DESKY: espahouse),
                                its tone measured again, hero.usda pointed at it (pxr and PIL only, no Houdini licence)

Decode first: node M/models/_bucket/tools/decode.mjs M/models/_bucket/raw M/models/_bucket/work/dec M/town/work/hero/list.txt

The files are 300k-triangle scans and sculpts whose glTF size is the site's own. Each is scaled once, uniformly, to the
size in SIZES (from planet/sizes.json where it names one). honeycomb (a sandstone outcrop) and courtyard (the Lars
homestead's pit) are converted too, but they belong to the land and the homestead, not to the town.

Writes M/town/hero/vNNN/{<name>.usd, textures/, meta.json, credit.json} and M/town/hero/current.json.
"""
import datetime
import json
import os
import sys

MASTER = 'C:/Users/tilak/tatooine-master'
B = f'{MASTER}/models/_bucket'
TOOLS = f'{B}/tools'
DEC = f'{B}/work/dec/glb/models/tatooine'
WORK = f'{MASTER}/town/work/hero'
OUT = f'{MASTER}/town/hero'

# name -> (uniform scale on the file's metres, role in town, the size it is held to and where that size comes from)
SIZES = {
    'dockingbay': (50 / 42.0, 'bay', 'Docking Bay 94: 50 m across, 6 m deep (planet/sizes.json docking_bay_94; the file is 42 m)'),
    'eisleytower': (15 / 20.0, 'skyline', 'towers to 15 m (planet/sizes.json mos_eisley_town; the file is 20 m)'),
    'eisleydome': (1.0, 'skyline', 'a domed compound 26 x 12 m high; domes 4 to 10 m (planet/sizes.json mos_eisley_town)'),
    'eisleyarch': (1.0, 'house', 'an arched house 14 x 9.5 x 8.4 m; walls 3 to 6 m, arches to 9.5 m (planet/sizes.json mos_eisley_town)'),
    'espahouse': (10 / 14.0, 'house', 'the domed house filmed in Tunisia, 10 m (planet/sizes.json mos_espa house, site metres 10; the file is 14 m)'),
    'stall': (1.0, 'street', 'a market stall 5 x 4.2 x 3.1 m (table height and canopy at human size)'),
    'tanks': (1.0, 'street', 'water tanks 5 x 4.7 x 4 m'),
    'junk': (1.0, 'street', 'a junk pile 4 x 1.8 x 3 m'),
    'honeycomb': (1.0, 'land', 'a honeycombed sandstone outcrop 12 x 1.9 x 11 m (not the town)'),
    'courtyard': (1.0, 'homestead', 'the Lars homestead pit 22 m across, 7 m deep (not the town)'),
}

# the plastered models' colour held to the plaster measured on the film's Ajim house (recipe 'plaster'), as the houses'
# scans are (house_look.scan_gain): their own maps run ochre (r/b 2.6 to 3.3 against the walls' 1.4) and darker, so
# towers, domes and arches read as gold among the houses (town aerial, 18 Dec). 'wall' or 'old' (the domes' older coat).
TONE = {'dockingbay': 'wall', 'eisleytower': 'wall', 'eisleyarch': 'wall', 'espahouse': 'wall', 'eisleydome': 'old'}
RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'town.json')


def add_tone(st, looks, folder, kind):
    """A multiply between each material's albedo and its surface that takes the map's mean linear colour to the recipe's
    plaster chroma and luminance; the preview surface gets the same gain as its texture's scale. Returns the gains."""
    import numpy as np
    from PIL import Image
    from pxr import Gf, Sdf, UsdShade
    F = Sdf.ValueTypeNames
    rec = json.load(open(RECIPE, encoding='utf-8'))['plaster']
    rg, bg = rec[f'{kind}_chroma']
    G = rec[f'{kind}_lum'] / (0.2126 * rg + 0.7152 + 0.0722 * bg)
    target = np.array([rg * G, G, bg * G])
    gains = {}
    for m in st.GetPrimAtPath(looks).GetChildren():
        alb, surf = UsdShade.Shader(m.GetChild('albedo')), UsdShade.Shader(m.GetChild('mtlx_surface'))
        if not alb or not surf:
            continue
        im = Image.open(os.path.join(folder, alb.GetInput('file').Get().path)).convert('RGB')
        im.thumbnail((512, 512))
        a = np.asarray(im, np.float32) / 255
        mean = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
        g = [float(x) for x in target / np.maximum(mean, 1e-4)]
        t = UsdShade.Shader.Define(st, m.GetPath().AppendChild('tone'))
        t.CreateIdAttr('ND_multiply_color3')
        t.CreateInput('in1', F.Color3f).ConnectToSource(alb.ConnectableAPI(), 'out')
        t.CreateInput('in2', F.Color3f).Set(Gf.Vec3f(*g))
        t.CreateOutput('out', F.Color3f)
        surf.GetInput('base_color').ConnectToSource(t.ConnectableAPI(), 'out')
        pv = UsdShade.Shader(m.GetChild('pv_albedo'))
        if pv:
            pv.CreateInput('scale', F.Float4).Set(Gf.Vec4f(*g, 1.0))
        gains[m.GetName()] = dict(kind=kind, mean=[round(float(x), 3) for x in mean], gain=[round(x, 3) for x in g])
    return gains


def glb(n):
    return f'{DEC}/{n}.ultra.glb'


def next_version():
    os.makedirs(OUT, exist_ok=True)
    vs = sorted(d for d in os.listdir(OUT) if d.startswith('v') and d[1:].isdigit())
    if vs and not os.path.exists(f'{OUT}/{vs[-1]}/meta.json'):
        return vs[-1]
    v = 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))
    if vs:      # a new version starts with the last one's maps, hard-linked (no copy)
        src, dst = f'{OUT}/{vs[-1]}/textures', f'{OUT}/{v}/textures'
        os.makedirs(dst, exist_ok=True)
        for f in os.listdir(src) if os.path.isdir(src) else ():
            if not os.path.exists(f'{dst}/{f}'):
                os.link(f'{src}/{f}', f'{dst}/{f}')
    return v


def do_maps():
    sys.path.insert(0, TOOLS)
    import prep
    os.makedirs(WORK, exist_ok=True)
    st = f'{WORK}/stats.json'
    if os.path.exists(st):
        os.remove(st)
    prep.stats(st, [glb(n) for n in SIZES], {glb(n): s for n, (s, _, _) in SIZES.items()})
    tex = f'{OUT}/{next_version()}/textures'
    os.makedirs(tex, exist_ok=True)
    prep.build(st, tex, f'{WORK}/manifest.json')


def sky_mask(a):
    """Sky baked into a scan's albedo (sRGB 0..1): light texels where blue leads red, grown into the blown-out whites
    and pale fringes that touch them, then widened by 3 texels for the seam."""
    import numpy as np
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    v, lo = a.max(-1), a.min(-1)
    m = (b > r + 0.04) & (b >= g - 0.01) & (v > 0.35)
    grow = ((v > 0.8) & (v - lo < 0.14)) | ((b > r - 0.02) & (v > 0.5))

    def dilate(x, k):
        out = x.copy()
        for dy in range(-k, k + 1):
            for dx in range(-k, k + 1):
                out |= np.roll(np.roll(x, dy, 0), dx, 1)
        return out
    for _ in range(12):
        n = m | (dilate(m, 2) & grow)
        if n.sum() == m.sum():
            break
        m = n
    return dilate(m, 3)


def fill_masked(img, known):
    """Push-pull: the masked texels from the known ones around them, coarse to fine, smoothed at each level."""
    import numpy as np
    h, w = known.shape
    if known.all():
        return img
    if min(h, w) <= 2 or not known.any():
        mean = img[known].mean(0) if known.any() else img.reshape(-1, img.shape[-1]).mean(0)
        return np.where(known[..., None], img, mean)
    H, W = (h + 1) // 2 * 2, (w + 1) // 2 * 2
    ip = np.pad(img, ((0, H - h), (0, W - w), (0, 0)), mode='edge')
    kp = np.pad(known, ((0, H - h), (0, W - w)), mode='constant')
    kw = kp.astype(np.float32)
    s = (ip * kw[..., None]).reshape(H // 2, 2, W // 2, 2, -1).sum((1, 3))
    n = kw.reshape(H // 2, 2, W // 2, 2).sum((1, 3))
    small = fill_masked(s / np.maximum(n, 1e-6)[..., None], n > 0)
    up = np.repeat(np.repeat(small, 2, 0), 2, 1)[:h, :w]
    up = (up + np.roll(up, 1, 0) + np.roll(up, -1, 0) + np.roll(up, 1, 1) + np.roll(up, -1, 1)) / 5
    return np.where(known[..., None], img, up)


def desky_image(src, dst):
    """Writes src's albedo with its baked sky painted out: the fill from the texels around, plus the map's own grain
    (its high-pass, borrowed from a known patch 97 texels away). Returns the share of texels changed."""
    import numpy as np
    from PIL import Image
    a = np.asarray(Image.open(src).convert('RGB'), np.float32) / 255
    sky = sky_mask(a)
    filled = fill_masked(a, ~sky)
    k = 9
    blur = a.copy()
    for ax in (0, 1):
        blur = sum(np.roll(blur, s, ax) for s in range(-k, k + 1)) / (2 * k + 1)
    grain = a - blur
    for off in ((97, 0), (0, 97), (-97, 0), (0, -97)):
        ok = ~np.roll(sky, off, (0, 1))
        sh = np.roll(grain, off, (0, 1))
        use = sky & ok
        filled[use] += sh[use]
        sky = sky & ~use
        if not sky.any():
            break
    out = np.clip(filled, 0, 1)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(dst, quality=95)
    return float(sky_mask(a).mean())


DESKY = ('espahouse',)   # photo scans with sky in their albedo (blue-white sheets on roofs, town bays frame, 18 Dec)


def do_desky(names):
    """A new version: each named model's albedo with the sky painted out (new file names, so no stale .rat), its tone
    measured again; the other models copied; hero.usda pointed at it. pxr and PIL only (no Houdini licence)."""
    import shutil
    from pxr import Sdf, Usd, UsdShade
    cur = json.load(open(f'{OUT}/current.json', encoding='utf-8'))['version']
    v = next_version()
    dst = f'{OUT}/{v}'
    meta = json.load(open(f'{OUT}/{cur}/meta.json', encoding='utf-8'))
    for f in os.listdir(f'{OUT}/{cur}'):
        if f.endswith('.usd') or f == 'credit.json':
            shutil.copy2(f'{OUT}/{cur}/{f}', f'{dst}/{f}')
    for n in names:
        st = Usd.Stage.Open(f'{dst}/{n}.usd')
        done = {}
        for p in st.Traverse():
            sh = UsdShade.Shader(p)
            fi = sh.GetInput('file') if sh else None
            if not fi or not fi.Get() or '_albedo' not in fi.Get().path:
                continue
            old = fi.Get().path
            if old not in done:
                new = old.replace('_albedo.', '_albedo_nosky.')
                done[old] = (new, desky_image(f'{dst}/{old}', f'{dst}/{new}'))
            fi.Set(Sdf.AssetPath(done[old][0]))
        kind = TONE.get(n)
        if kind:
            meta['models'][n]['tone'] = add_tone(st, st.GetDefaultPrim().GetPath().AppendChild('Looks'), dst, kind)
        st.GetRootLayer().Save()
        meta['models'][n]['desky'] = {o: dict(file=nf, changed=round(c, 4)) for o, (nf, c) in done.items()}
        print(n, meta['models'][n]['desky'], meta['models'][n].get('tone'), flush=True)
    meta.update(version=v, made=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
                desky=f'{cur} with the sky painted out of {", ".join(names)} (hero.py desky)')
    json.dump(meta, open(f'{dst}/meta.json', 'w', encoding='utf-8'), indent=1)
    json.dump({'version': v}, open(f'{OUT}/current.json', 'w', encoding='utf-8'))
    hu = f'{MASTER}/town/hero.usda'
    s = open(hu, encoding='utf-8').read()
    open(hu, 'w', encoding='utf-8', newline='\n').write(s.replace(f'@hero/{cur}/', f'@hero/{v}/'))
    print(f'{dst}: {", ".join(names)} without sky; hero.usda -> {v}', flush=True)


FORCE = {'dockingbay': 'plaster', 'honeycomb': 'rock'}   # sets the bucket tools class wrongly


def do_fix():
    """rebuild the sets FORCE names with their right class (remat.rebuild force_class)"""
    sys.path.insert(0, TOOLS)
    import hashlib
    import prep
    import remat
    from gltfio import Glb
    S = json.load(open(f'{WORK}/stats.json'))
    mf = f'{WORK}/manifest.json'
    man = json.load(open(mf))
    tex = f'{OUT}/{next_version()}/textures'
    for key, r in list(man.items()):
        cls = next((c for n, c in FORCE.items() if key.startswith(n + '.')), None)
        if not cls or r['cls'] == cls:
            continue
        g = Glb(S[key]['glb'])
        t = next(tt for mi in range(len(g.j.get('materials', []))) for tt in [prep.triple_of(g, mi)[0]] if tt and tt['key'] == key)
        base, norm, orm = (prep.image(g, i) if i is not None else None for i in (t['base'], t['norm'], t['orm']))
        s = S[key]
        mpu = (s['a3'] / s['au']) ** 0.5 if s['au'] > 0 else 1.0
        names = key.split('|')
        nm = prep.safe(names[0]) + '_' + hashlib.md5((key + cls).encode()).hexdigest()[:5]
        rr = remat.rebuild(base, norm, orm, nm, tex, mpu, alpha=False, force_class=cls)
        rr['key'] = key
        man[key] = rr
        json.dump(man, open(mf, 'w'), indent=1)
        print('fixed', names[0], r['cls'], '->', cls, flush=True)


def do_usd():
    sys.path.insert(0, TOOLS)
    import numpy as np
    from pxr import Kind, Usd, UsdGeom, UsdShade
    import usd_write as uw
    from gltfio import Glb
    man = json.load(open(f'{WORK}/manifest.json'))
    v = next_version()
    out = f'{OUT}/{v}'
    rows = {}
    for n, (s, role, why) in SIZES.items():
        g = Glb(glb(n))
        usd = f'{out}/{n}.usd'
        if os.path.exists(usd):
            os.remove(usd)
        st = Usd.Stage.CreateNew(usd)
        UsdGeom.SetStageMetersPerUnit(st, 1.0)
        UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
        rootp = f'/{n}'
        root = UsdGeom.Xform.Define(st, rootp)
        st.SetDefaultPrim(root.GetPrim())
        Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.component)
        UsdGeom.Scope.Define(st, rootp + '/Looks')
        mw = uw.MatWriter(st, rootp + '/Looks', 'textures', man, g)
        lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        tris, unmat = 0, 0
        for k, p in enumerate(g.prims(bake=True)):
            P = p['P'] * s
            me = uw.write_mesh(st, f'{rootp}/{uw.tok(p["name"])}_{k}', p, None, pts=P)
            lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0))
            tris += len(p['idx'])
            if p['mat'] is not None:
                M, _ = mw.get(p['mat'])
                UsdShade.MaterialBindingAPI.Apply(me.GetPrim()).Bind(M)
            else:
                unmat += 1
        tone = add_tone(st, rootp + '/Looks', out, TONE[n]) if n in TONE else {}
        st.GetRootLayer().Save()
        rows[n] = dict(role=role, usd=f'{n}.usd', scale=round(s, 4), true_size=why, tone=tone,
                       bounds_min_max_m=[[round(float(x), 3) for x in lo], [round(float(x), 3) for x in hi]],
                       size_m=[round(float(x), 3) for x in hi - lo], triangles=int(tris), unbound_meshes=unmat,
                       bucket=f'models/tatooine/{n}.ultra.glb')
        print(n, role, rows[n]['size_m'], tris, 'tris', flush=True)
    sets = {k.split('|')[0]: dict(cls=r['cls'], scan=r['scan'], px=r['T'], source_px=r['src']) for k, r in man.items()}
    meta = dict(version=v, what="the bucket's Mos Eisley hero models, one USD each at its sourced size, maps at 4K",
                made=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), units='metres', upAxis='Y',
                models=rows, maps=sets, tool='scripts/houdini/world/town/hero.py with models/_bucket/tools')
    credit = dict(source="the owner's R2 bucket (assets.tilakpatell.com) models/tatooine/*.ultra.glb, the site's own Tatooine "
                  'models; honeycomb and espahouse carry Sketchfab CC-BY-4.0 credits in src/data/modelCredits.json',
                  changed='decoded from meshopt/quantized GLB and WebP maps; scaled uniformly to the sizes in meta.json; every '
                  'map rebuilt to 4K with the fine relief of a tiled scan of the same surface (remat.py)',
                  author='tat-town', date=datetime.date.today().isoformat())
    json.dump(credit, open(f'{out}/credit.json', 'w'), indent=1)
    json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1)
    tmp = f'{OUT}/current.json.tmp'
    json.dump(dict(version=v, path=f'{v}/'), open(tmp, 'w'), indent=1)
    os.replace(tmp, f'{OUT}/current.json')
    print(len(rows), 'models ->', out)


# where the hero models go in Mos Eisley: kind -> (how many in the street camera's view, how many elsewhere,
# footprint tolerance, roofs they may replace, distance band from the street camera in view)
HOUSES = {
    'eisleytower': (6, 14, 0.3, ('flat', 'dome', 'vault', 'terrace'), (70, 380)),
    'eisleydome': (3, 9, 0.3, ('dome',), (70, 380)),
    'eisleyarch': (6, 40, 0.25, ('vault', 'flat'), (25, 300)),
    'espahouse': (8, 60, 0.25, ('dome',), (25, 300)),
}
STREET = ('stall', 'junk', 'tanks')
STREET_STEP = 34.0          # metres along a street between two pieces, sides taken in turn


def obb(fp):
    """the footprint's long side, short side, the long edge's direction (plan) and centre"""
    import numpy as np
    P = np.asarray(fp, float)
    best = None
    for i in range(len(P)):
        e = P[(i + 1) % len(P)] - P[i]
        if np.hypot(*e) < 1e-6:
            continue
        u = e / np.hypot(*e)
        v = np.array([-u[1], u[0]])
        a, b = P @ u, P @ v
        area = (a.max() - a.min()) * (b.max() - b.min())
        if best is None or area < best[0]:
            c = u * (a.max() + a.min()) / 2 + v * (b.max() + b.min()) / 2
            L, W = a.max() - a.min(), b.max() - b.min()
            best = (area, L, W, u, c) if L >= W else (area, W, L, v, c)
    return best[1], best[2], best[3], best[4]


def inside(pt, poly):
    x, z = pt
    c = False
    for i in range(len(poly)):
        x0, z0 = poly[i]
        x1, z1 = poly[(i + 1) % len(poly)]
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0:
            c = not c
    return c


def do_place():
    """town/hero.usda: the hero models over town.usd in its plan frame, the plainer houses they stand for switched off"""
    import math
    import random
    import numpy as np
    from pxr import Gf, Sdf, Usd, UsdGeom
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import ground
    import make_houses as mh
    M = f'{MASTER}/town'
    v = json.load(open(f'{OUT}/current.json'))['version']
    meta = json.load(open(f'{OUT}/{v}/meta.json'))['models']
    rec = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8'))
    plan = json.load(open(f'{M}/plan.json', encoding='utf-8'))
    specs, over = mh.bay_specs(plan, rec)
    g = ground.Ground(plan, over)
    cam = next(c for c in plan['cameras'] if c['name'] == 'street')
    eye, look = np.array([cam['eye'][0], cam['eye'][2]]), np.array([cam['look'][0], cam['look'][2]])
    fwd = (look - eye) / np.linalg.norm(look - eye)
    half = math.atan(18.0 / cam['mm']) * 0.85
    rng = random.Random(94)

    def in_view(c, band):
        d = np.asarray(c) - eye
        r = np.hypot(*d)
        return band[0] <= r <= band[1] and math.acos(max(-1, min(1, float(d @ fwd / max(r, 1e-6))))) < half

    keep_out = [(b['at'], b['radius'] + 4) for b in specs] + [(((m['clear'][0] + m['clear'][2]) / 2, (m['clear'][1] + m['clear'][3]) / 2), 30)
                                                            for m in rec['landmarks'] if m.get('clear')]
    houses = []
    for h in plan['houses']:
        nm = h['id'].replace('-', '_')
        cj = f'{M}/houses/{nm}/current.json'
        if not os.path.exists(cj):
            continue
        info = json.load(open(cj))
        L, W, u, c = obb(h['footprint'])
        if any(math.hypot(c[0] - k[0][0], c[1] - k[0][1]) < k[1] for k in keep_out):
            continue
        houses.append(dict(h=h, nm=nm, L=L, W=W, u=u, c=c, light=bool(info.get('light')) or bool(info.get('bucket'))))
    rng.shuffle(houses)
    taken, rows = set(), []

    def yaw_for(u, h):
        """rotateY (deg, USD) so the model's x runs along the long side and its +z faces the door"""
        th = math.atan2(u[1], u[0])          # USD: z = -north, so x -> (cos, -sin) gives th = atan2(north, east)
        if h.get('doors'):
            d = h['doors'][0]
            fp = h['footprint']
            a, b = np.asarray(fp[d['edge']], float), np.asarray(fp[(d['edge'] + 1) % len(fp)], float)
            e = (b - a) / max(np.hypot(*(b - a)), 1e-6)
            n = np.array([e[1], -e[0]])                         # outward for a counter-clockwise footprint
            if inside(tuple((a + b) / 2 + n * 0.5), fp):
                n = -n
            # model +z (plan: south, since USD z = -north) after rotateY th, in plan coords: (sin th, -cos th)
            th = max((th, th + math.pi), key=lambda t: math.sin(t) * n[0] - math.cos(t) * n[1])
        return math.degrees(th)

    for kind, (n_view, n_else, tol, roofs, band) in HOUSES.items():
        sx, sz = meta[kind]['size_m'][0], meta[kind]['size_m'][2]
        Lh, Wh = max(sx, sz), min(sx, sz)
        mine = []
        for want_view in (True, False):
            need = n_view if want_view else n_else
            for hh in houses:
                if need <= 0:
                    break
                if hh['nm'] in taken or not hh['light'] or hh['h'].get('roof') not in roofs:
                    continue
                block = []
                if kind == 'eisleydome':
                    # a compound wider than any one plan house: it takes a block, every house whose centre is under it
                    if hh['L'] < 12:
                        continue
                    block = [o for o in houses if o is not hh and math.hypot(o['c'][0] - hh['c'][0], o['c'][1] - hh['c'][1]) < Lh * 0.6]
                    if any(o['nm'] in taken or not o['light'] for o in block):
                        continue
                elif not (abs(hh['L'] / Lh - 1) <= tol and abs(hh['W'] / Wh - 1) <= tol + 0.1):
                    continue
                if in_view(hh['c'], band) != want_view:
                    continue
                if any(math.hypot(hh['c'][0] - o[0], hh['c'][1] - o[1]) < 30 for o in mine):
                    continue
                for o in block:
                    taken.add(o['nm'])
                    rows.append(dict(kind=None, replaces=o['nm']))
                taken.add(hh['nm'])
                mine.append(hh['c'])
                fp = hh['h']['footprint']
                if block:
                    fp = [(hh['c'][0] + Lh / 2 * math.cos(t * math.pi / 6), hh['c'][1] + Lh / 2 * math.sin(t * math.pi / 6)) for t in range(12)] + [tuple(hh['c'])]
                y = min(g.height(p[0], p[1]) for p in fp) - 0.15
                rows.append(dict(kind=kind, at=[float(hh['c'][0]), float(hh['c'][1])], y=float(y), yaw=yaw_for(hh['u'], hh['h']),
                                 replaces=hh['nm'], in_view=bool(want_view), plan_size=[round(hh['L'], 2), round(hh['W'], 2)]))
                need -= 1
    # Docking Bay 94: the hero bay in the pit make_houses.bay_specs cuts for it
    for sp in specs:
        if sp.get('hero'):
            k = sp['hero']
            ground_y = g.height(sp['at'][0] + sp['radius'] + 3, sp['at'][1], fine=False)
            floor = ground_y + sp['y']
            rows.append(dict(kind=k, at=[float(sp['at'][0]), float(sp['at'][1])], y=float(floor - meta[k]['bounds_min_max_m'][0][1]),
                             yaw=float(sp['yaw_deg']), replaces=sp['id'].replace('-', '_'), scope='Bays', in_view=True))
    # stalls, junk and water tanks along every street, at its side, clear of houses, doors, bays and each other
    polys = [h['footprint'] for h in plan['houses']]
    doors = []
    for h in plan['houses']:
        fp = h['footprint']
        for d in h.get('doors', []):
            a, b = np.asarray(fp[d['edge']], float), np.asarray(fp[(d['edge'] + 1) % len(fp)], float)
            doors.append(a + (b - a) / max(np.hypot(*(b - a)), 1e-6) * d['at'])
    doors = np.asarray(doors)
    placed = [np.asarray(r['at']) for r in rows if r['kind']]
    k = 0
    for s in plan['streets']:
        line = np.asarray(s['line'], float)
        side, run = 1, STREET_STEP / 2
        for i in range(len(line) - 1):
            a, b = line[i], line[i + 1]
            seg = np.hypot(*(b - a))
            if seg < 1e-6:
                continue
            u = (b - a) / seg
            nrm = np.array([-u[1], u[0]])
            while run < seg:
                kind = STREET[k % len(STREET)]
                sx, sz = meta[kind]['size_m'][0], meta[kind]['size_m'][2]
                if s['width'] >= sz + 5.0:
                    off = s['width'] / 2 - sz / 2 - 1.2
                    c = a + u * run + nrm * off * side
                    corners = [c + u * dx + nrm * dz for dx in (-sx / 2, sx / 2) for dz in (-sz / 2, sz / 2)] + [c]
                    ok = not any(any(inside(tuple(p), fp) for p in corners) for fp in polys
                                 if abs(fp[0][0] - c[0]) < 40 and abs(fp[0][1] - c[1]) < 40)
                    ok = ok and (len(doors) == 0 or np.min(np.hypot(*(doors - c).T)) > 4.0)
                    ok = ok and not any(math.hypot(c[0] - q[0][0], c[1] - q[0][1]) < q[1] for q in keep_out)
                    ok = ok and all(np.hypot(*(c - q)) > 8.0 for q in placed[-400:])
                    if ok:
                        y = min(g.height(p[0], p[1]) for p in corners) - 0.05
                        # its back to the wall: model +z (plan (sin, -cos)) faces the street's middle, -nrm * side
                        f = -nrm * side
                        rows.append(dict(kind=kind, at=[float(c[0]), float(c[1])], y=float(y),
                                         yaw=math.degrees(math.atan2(f[0], -f[1])), street=s['id'], in_view=bool(in_view(c, (0, 400)))))
                        placed.append(c)
                        k += 1
                side = -side
                run += STREET_STEP
            run -= seg
    # the layer
    path = f'{M}/hero.usda'
    st = Usd.Stage.CreateNew(path + '.new.usda')
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    world = UsdGeom.Xform.Define(st, '/World')
    st.SetDefaultPrim(world.GetPrim())
    world.GetPrim().SetDocumentation("The bucket's Mos Eisley hero models (town/hero, hero.py) over town.usd, plan frame "
                                     "(x east, y up, z = -north); the houses and the bay they stand for are switched off.")
    UsdGeom.Scope.Define(st, '/World/Town/Hero')
    counts = {}
    for i, r in enumerate(rows):
        if r.get('replaces'):
            st.OverridePrim(f"/World/Town/{r.get('scope', 'Houses')}/{r['replaces']}").SetActive(False)
        if not r['kind']:
            continue
        x = UsdGeom.Xform.Define(st, f"/World/Town/Hero/{r['kind']}_{i:04d}")
        x.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(r['at'][0], r['y'], -r['at'][1]))
        x.AddRotateYOp().Set(float(r['yaw']))
        b = meta[r['kind']]['bounds_min_max_m']
        fit = UsdGeom.Xform.Define(st, x.GetPath().AppendChild('fit'))
        fit.AddTranslateOp().Set(Gf.Vec3f(-(b[0][0] + b[1][0]) / 2, 0.0, -(b[0][2] + b[1][2]) / 2))
        fit.GetPrim().GetReferences().AddReference(f'hero/{v}/{r["kind"]}.usd')
        fit.GetPrim().SetInstanceable(True)
        x.GetPrim().SetCustomDataByKey('tat', {k2: (str(v2) if isinstance(v2, (list, dict)) else v2) for k2, v2 in r.items()})
        counts[r['kind']] = counts.get(r['kind'], 0) + 1
    st.GetRootLayer().Save()
    del st
    os.replace(path + '.new.usda', path)
    json.dump(dict(version=v, counts=counts, rows=rows), open(f'{WORK}/placed.json', 'w'), indent=1)
    print(path, counts, 'in view', sum(r.get('in_view', 0) for r in rows), 'houses off', sum(1 for r in rows if r.get('replaces')), flush=True)


if __name__ == '__main__':
    step = sys.argv[1] if len(sys.argv) > 1 else ''
    if step == 'maps':
        do_maps()
    elif step == 'fix':
        do_fix()
    elif step == 'usd':
        do_usd()
    elif step == 'place':
        do_place()
    elif step == 'desky':
        do_desky(sys.argv[2:] or list(DESKY))
    else:
        sys.exit(__doc__)
