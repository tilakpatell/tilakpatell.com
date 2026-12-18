"""What the land and its cliffs are made of, for one land version: the
surfaces lane's own binding, which the stage takes in place of its stand-in.

    hython binding.py --place mouth-v2 [--patches ground-v2]

Writes surfaces/binding_<place>/vNNN/binding.usda (a new version each run,
never changed again) and then swaps the pointer surfaces/binding_<place>.usd,
which the stage's assemble.py sublayers. Into the version folder also go
column.exr (the rock column's colour by height) and binding.json (what was
measured).

1. **The rock column.** Each bed of the land's meta.json gets its colour
   (linear, the recipe's `beds`: the cap at the guide's 0.347, 0.309, 0.262),
   and inside a bed its laminae: bands 2 to 40 cm thick (log-normal, from the
   bed's kind), each a few percent lighter or darker. A bed's colour is
   then read by height on the rock (bed contacts are level), not from the
   per-vertex `bed` primvar, which would draw every contact as a 0.2 m zigzag.
   The column's datum is fitted to the `bed` primvar of the wall meshes.
2. **The rock face.** Photogrammetry scans (Poly Haven, CC0) at their
   scanned width, projected from three sides by world position (a cliff has
   no top-down texture coordinate: the land's `st` runs over the whole 2 km
   tile and would stretch any texture down a face). The scan gives the
   texture as luminance over its mean; the column gives the colour. Hard
   beds use one scan, soft beds (marl, shale) another. Old faces darken
   toward desert varnish by the `varnish` primvar.
3. **The ground beyond the close patches.** The library's tiles
   (surfaces.usda: pavement, rippled sand, the cap's top), copied node by
   node and blended on their inputs by the land's masks and their own
   heights, top-down by world position. Where the face is steep or the mask
   says rock, the rock face takes over.
4. **Displacement only where the mesh is coarse.** The 1 m land gets true
   displacement, dicing quality 1 and its bound. The wall meshes (0.2 m)
   get none (PLAN.md: a mesh finer than 0.25 m diced again fills the card).
5. **The close ground patches cut their window out.** Faces of the land and
   of the walls whose centre lies inside a patch's window (surfaces/
   ground-<v>/<shot>/ground.json) go to a GeomSubset bound to an invisible
   material, so the patch is the only ground there.
"""
import argparse
import datetime
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
SCANS = os.environ.get('TAT_SCANS', os.path.expanduser('~/houdini-terrain/scans'))
RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'surfaces.json')

# the library's tiles laid on the ground beyond the patches: masks that call it, a floor so bare ground is never empty
GROUND = [
    ('desert_pavement', ['pavement', 'gravel', 'deposit', 'fresh'], 0.15),
    ('wash_sand_rippled', ['sand', 'silt'], 0.0),
    ('limestone_cap', ['rock', 'ledge', 'talus'], 0.0),
]
HEIGHT = 0.6        # how much a tile's own relief moves its border
EDGE = 0.08         # how sharp the border is, in score
NOISE = 0.35        # how far the border wanders, in score, over NOISE_M
NOISE_M = 3.0
COLUMN_CELL_M = 0.05
MACRO_OF = {'desert_pavement': 'ground', 'wash_sand_rippled': 'sand', 'limestone_cap': 'rock'}
COARSE_M = 0.9      # a mesh with faces over this is displaced (only the sink under the patches now); finer ones are not (PLAN.md: diced again they fill the card)
SINK_M = 0.3        # how far the land sinks under a close patch
SINK_INSIDE_M = 0.3 # from the patch's edge inward


def recipe():
    return json.load(open(RECIPE, encoding='utf-8'))['rockColumn']


def column(beds, rc, seed=7):
    """The rock column by height above the beds' datum: RGBA, rgb linear
    albedo, a the bed's hardness; one texel every COLUMN_CELL_M. And each
    lamina's own two random numbers (lam, n x 3), which shift the scan inside
    it, so a scan never lines up from one lamina to the next."""
    lo = min(b['bottomM'] for b in beds)
    hi = max(b['topM'] for b in beds)
    n = int(math.ceil((hi - lo) / COLUMN_CELL_M)) + 1
    z = lo + np.arange(n) * COLUMN_CELL_M
    col = np.zeros((n, 4), np.float32)
    lamr = np.zeros((n, 3), np.float32)
    rng = np.random.default_rng(seed)
    for b in beds:
        c = np.array(rc['beds'][b['name']]['albedo'], np.float32)
        lam = rc['laminae'][b['kind']]
        sel = (z >= b['bottomM']) & (z < b['topM'] + 1e-6)
        # laminae from the bed's foot up: thickness log-normal, tone a few percent either way
        t = b['bottomM']
        tone = np.ones(n, np.float32)
        while t < b['topM']:
            th = float(np.exp(rng.normal(math.log(lam['medianM']), lam['sigma'])))
            th = min(max(th, lam['minM']), lam['maxM'])
            k = 1 + lam['tone'] * float(rng.standard_normal())
            band = (z >= t) & (z < t + th)
            tone[band] = k
            lamr[band] = rng.random(3)
            t += th
        col[sel, :3] = c[None] * tone[sel, None]
        col[sel, 3] = b['hardness']
    return z[0], col, lamr


def fit_datum(meshes, beds):
    """The height of the beds' datum, from the wall meshes' `bed` primvar:
    the offset that puts most vertices inside the bed they name."""
    ys, bs = [], []
    for pts, bed in meshes:
        k = bed > 0.5
        ys.append(pts[k, 1])
        bs.append(np.round(bed[k]).astype(int))
    y = np.concatenate(ys)
    b = np.concatenate(bs)
    if not len(y):
        return 0.0, 0.0
    if len(y) > 400000:
        pick = np.random.default_rng(1).choice(len(y), 400000, replace=False)
        y, b = y[pick], b[pick]
    bot = {x['index']: x['bottomM'] for x in beds}
    top = {x['index']: x['topM'] for x in beds}
    B = np.array([bot.get(i, np.nan) for i in b])
    T = np.array([top.get(i, np.nan) for i in b])
    ok = ~np.isnan(B)
    y, B, T = y[ok], B[ok], T[ok]
    cands = np.arange(np.floor((y - T).min()), np.ceil((y - B).max()) + 0.05, 0.05)
    best, score = 0.0, -1.0
    for d in cands[::max(1, len(cands) // 4000)]:
        s = float(np.mean((y - d >= B - 0.3) & (y - d <= T + 0.3)))
        if s > score:
            best, score = float(d), s
    for d in np.arange(best - 0.5, best + 0.5, 0.01):
        s = float(np.mean((y - d >= B - 0.3) & (y - d <= T + 0.3)))
        if s > score:
            best, score = float(d), s
    return best, score


def scan_diff(asset):
    """A scan's colour map: the small copy grade_sets.py made of a bucket set, else the scan's own."""
    g = os.path.join(SCANS, asset, 'graded.json')
    if os.path.exists(g):
        j = json.load(open(g, encoding='utf-8'))
        if j.get('diff'):
            return f"{j['dir']}/{j['diff']}"
    return os.path.join(SCANS, asset, 'diff.jpg').replace('\\', '/')


def scan_mean_lum(asset):
    import OpenImageIO as oiio
    buf = oiio.ImageBuf(scan_diff(asset))
    small = oiio.ImageBufAlgo.resize(buf, roi=oiio.ROI(0, 256, 0, 256, 0, 1, 0, 3))
    px = small.get_pixels(oiio.FLOAT)
    lin = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    return float((lin @ np.array([0.2126, 0.7152, 0.0722])).mean())


def write_exr(path, px):
    import OpenImageIO as oiio
    spec = oiio.ImageSpec(px.shape[1], px.shape[0], px.shape[2], oiio.FLOAT)
    spec.attribute('compression', 'zip')
    buf = oiio.ImageBuf(spec)
    buf.set_pixels(oiio.ROI(), np.ascontiguousarray(px, np.float32))
    buf.write(path)


def windows(patch_dir):
    out = []
    if not os.path.isdir(patch_dir):
        return out
    for shot in sorted(os.listdir(patch_dir)):
        js = os.path.join(patch_dir, shot, 'ground.json')
        if os.path.exists(js):
            j = json.load(open(js, encoding='utf-8'))
            out.append((shot, j['eastM'], j['northM'], j['sizeM']))
    return out


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(a, sigma):
    """A Gaussian blur by FFT (hython has numpy but no scipy), edges padded by reflection."""
    p = int(3 * sigma) + 1
    b = np.pad(a, p, mode='reflect')
    fy = np.fft.fftfreq(b.shape[0])[:, None]
    fx = np.fft.rfftfreq(b.shape[1])[None, :]
    k = np.exp(-2 * (math.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    return np.fft.irfft2(np.fft.rfft2(b) * k, s=b.shape)[p:-p, p:-p]


def box(a, w):
    """The mean over a w x w square round each sample (edges clamped)."""
    r = w // 2
    b = np.pad(a, r + 1, mode='edge')
    S = np.cumsum(np.cumsum(b, 0), 1)
    n = a.shape[0]
    i = np.arange(n) + r + 1
    A = S[i + r][:, i + r] - S[i - r - 1][:, i + r] - S[i + r][:, i - r - 1] + S[i - r - 1][:, i - r - 1]
    return A / float((2 * r + 1) ** 2)


def region_masks(mesh):
    """The region's land carries no masks: they are read from its form, each from a cause.
    rock where it is steep; salt and silt in the flattest lows (the pans, Chott el Djerid);
    sand in lows and on gentle concave ground (where wind and wash leave it); desert pavement
    on old, flat, convex surfaces (terraces, fans, plateau tops), which are also the varnished
    ones; gravel the rest. The mesh must be a square grid (row after row of points)."""
    pts = np.asarray(mesh.GetPointsAttr().Get(), np.float64)
    n = int(round(math.sqrt(len(pts))))
    if n * n != len(pts):
        return None
    P = pts.reshape(n, n, 3)
    transposed = abs(P[0, 1, 0] - P[0, 0, 0]) < 1e-6       # columns first: work on rows
    if transposed:
        P = P.transpose(1, 0, 2)
    cell = float(abs(P[0, 1, 0] - P[0, 0, 0]))
    h = P[..., 1]
    gy, gx = np.gradient(h, cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    hb = gauss(h, 24.0 / cell)
    lap = np.zeros_like(h)
    lap[1:-1, 1:-1] = (hb[2:, 1:-1] + hb[:-2, 1:-1] + hb[1:-1, 2:] + hb[1:-1, :-2] - 4 * hb[1:-1, 1:-1]) / cell ** 2   # + concave, - convex
    rel = h - box(h, max(3, int(1500 / cell)))                                       # under (-) or over (+) the ground 1.5 km round
    flat = 1 - smoothstep(1.5, 6.0, slope)
    rock = smoothstep(22.0, 38.0, slope)
    low = smoothstep(0.0, -25.0, rel)
    pan = (1 - smoothstep(0.5, 2.0, slope)) * smoothstep(-15.0, -40.0, rel)
    salt = pan * smoothstep(-25.0, -50.0, rel)
    silt = np.clip(pan - salt, 0, 1)
    concave = smoothstep(0.0, 4e-4, lap)
    sand = np.clip((0.6 * low + 0.6 * concave) * (1 - smoothstep(8.0, 16.0, slope)) * (1 - rock) - silt - salt, 0, 1)
    convex = smoothstep(0.0, -4e-4, lap)
    high = smoothstep(0.0, 30.0, rel)
    pavement = np.clip(flat * (0.5 * convex + 0.6 * high) * (1 - rock) - sand, 0, 1)
    gravel = np.clip(1 - rock - sand - silt - salt - pavement, 0, 1)
    varnish = np.clip(pavement * 0.8 + rock * high * 0.6, 0, 1)
    out = dict(rock=rock, salt=salt, silt=silt, sand=sand, pavement=pavement, gravel=gravel, varnish=varnish)
    return {k: np.ascontiguousarray((v.T if transposed else v).astype(np.float32)).reshape(-1) for k, v in out.items()}


def face_size(mesh):
    """A mesh's typical face, metres: the square root of its ground area over its faces."""
    pts = np.asarray(mesh.GetPointsAttr().Get())
    n = len(mesh.GetFaceVertexCountsAttr().Get() or [])
    if not n or not len(pts):
        return 0.0
    ext = pts.max(0) - pts.min(0)
    return float(math.sqrt(max(ext[0] * ext[2], 1e-9) / n))


def faces_inside(mesh, wins, margin=0.15):
    """Indices of the faces whose centre lies inside any window (shrunk by margin)."""
    pts = np.asarray(mesh.GetPointsAttr().Get(), np.float64)
    cnt = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
    idx = np.asarray(mesh.GetFaceVertexIndicesAttr().Get())
    start = np.concatenate([[0], np.cumsum(cnt)[:-1]])
    cx = np.add.reduceat(pts[idx, 0], start) / cnt
    cz = np.add.reduceat(pts[idx, 2], start) / cnt
    hit = np.zeros(len(cnt), bool)
    for _, e, n, s in wins:
        hit |= (cx > e + margin) & (cx < e + s - margin) & (-cz > n + margin) & (-cz < n + s - margin)
    return np.nonzero(hit)[0].astype(np.int32)


def check_bound(binding, lands):
    """Every mesh of the land, composed with the binding over it, must resolve to a material."""
    from pxr import Sdf, Usd, UsdGeom, UsdShade
    lay = Sdf.Layer.CreateAnonymous('.usda')
    lay.subLayerPaths = [binding] + [p for p in lands if os.path.exists(p)]
    st = Usd.Stage.Open(lay)
    miss = []
    for prim in st.Traverse():
        if prim.IsA(UsdGeom.Mesh) and str(prim.GetPath()).startswith('/World/Land'):
            mat, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
            if not mat:
                miss.append(str(prim.GetPath()))
    return miss


def make(place, patches, dry=False):
    from pxr import Sdf, Usd, UsdGeom, UsdShade, Vt
    land_dir = os.path.join(SHARED, 'land', place)
    mp = os.path.join(land_dir, 'meta.json')
    cj = os.path.join(land_dir, 'current.json')
    if not os.path.exists(mp) and os.path.exists(cj):
        mp = os.path.join(land_dir, json.load(open(cj, encoding='utf-8'))['version'], 'meta.json')
    meta = json.load(open(mp, encoding='utf-8'))
    beds = meta['beds']
    rc = recipe()
    tile = place.split('-v')[0]
    land = Usd.Stage.Open(os.path.join(land_dir, 'land.usd'))
    # every mesh of the land: coarse ones (over COARSE_M a face) are displaced, finer ones are not (PLAN.md)
    coarse, fine = [], []
    for prim in Usd.PrimRange(land.GetPrimAtPath('/World/Land')):
        if prim.IsA(UsdGeom.Mesh):
            (coarse if face_size(UsdGeom.Mesh(prim)) > COARSE_M else fine).append(prim)
    region = []
    for rp in (os.path.join(SHARED, 'land', 'region', 'land.usd'), os.path.join(SHARED, 'stage', 'standin', 'land_region.usdc')):
        if os.path.exists(rp):
            rs = Usd.Stage.Open(rp)
            region = [p for p in Usd.PrimRange(rs.GetPseudoRoot()) if p.IsA(UsdGeom.Mesh)]
            print(f'  the region: {len(region)} meshes from {rp}', flush=True)
            break
    walls = [p for p in fine if p.HasAttribute('primvars:bed')]
    print(f'  {len(coarse)} coarse meshes (displaced), {len(fine)} fine ones (not)', flush=True)
    meshes = []
    for w in walls:
        pv = UsdGeom.PrimvarsAPI(w).GetPrimvar('bed')
        meshes.append((np.asarray(UsdGeom.Mesh(w).GetPointsAttr().Get()), np.asarray(pv.Get()) if pv else np.zeros(0)))
    datum, agree = fit_datum(meshes, beds)
    print(f'{place}: beds datum {datum:.2f} m, {agree * 100:.1f}% of wall vertices inside the bed they name', flush=True)

    sdir = os.path.join(SHARED, 'surfaces', f'binding_{place}')
    os.makedirs(sdir, exist_ok=True)
    vers = sorted(int(v[1:]) for v in os.listdir(sdir) if v.startswith('v') and v[1:].isdigit())
    ver = f'v{(vers[-1] + 1) if vers else 1:03d}'
    vdir = os.path.join(sdir, ver)
    os.makedirs(vdir)
    z0, col, lamr = column(beds, rc)
    write_exr(os.path.join(vdir, 'column.exr'), np.repeat(col[None], 4, 0))   # 4 rows, so no filter reads past it
    write_exr(os.path.join(vdir, 'laminae.exr'), np.repeat(lamr[None], 4, 0))
    # the region's land names its rock bed per point (primvar bed: 0 no rock, k the bed k-1 of the place's
    # meta.json beds); its cliffs stand at every height over 56 x 80 km, so the colour goes by bed, not height
    brow = np.zeros((len(beds) + 1, 4), np.float32)
    brow[0, :3] = rc['beds'][beds[0]['name']]['albedo']
    for k_, b_ in enumerate(beds, 1):
        brow[k_, :3] = rc['beds'][b_['name']]['albedo']
        brow[k_, 3] = b_['hardness']
    write_exr(os.path.join(vdir, 'beds.exr'), np.repeat(brow[None], 4, 0))
    wins = windows(os.path.join(SHARED, *patches.split('/'))) if patches else []
    zspan = len(col) * COLUMN_CELL_M
    scans = rc['scans']
    rock_sets = {k: rc['detail']['rock'][k] for k in ('hard', 'soft')}
    gentle = rc['detail']['rock']['gentle']
    lum = {s['asset']: scan_mean_lum(s['asset']) for s in [x for v in rock_sets.values() for x in v] + [gentle]
           + [v for k, v in rc['macro'].items() if isinstance(v, dict)]}

    lib = Sdf.Layer.FindOrOpen(os.path.join(SHARED, 'surfaces', 'surfaces.usda'))
    path = os.path.join(vdir, 'binding.usdc')
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.OverridePrim('/World')
    UsdGeom.Scope.Define(stage, '/World/Looks')
    lay = stage.GetRootLayer()
    F, C, V, V2, S, I = (Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Color3f, Sdf.ValueTypeNames.Vector3f,
                         Sdf.ValueTypeNames.Float2, Sdf.ValueTypeNames.String, Sdf.ValueTypeNames.Int)

    def material(name, displaced, by_bed=False):
        mat = UsdShade.Material.Define(stage, f'/World/Looks/{name}')
        base = mat.GetPath()

        def node(nm, nid, out_t=F, outs=('out',), **ins):
            s = UsdShade.Shader.Define(stage, base.AppendChild(nm))
            s.CreateIdAttr(nid)
            for o in outs:
                s.CreateOutput(o, out_t)
            for key, (typ, v) in ins.items():
                inp = s.CreateInput(key, typ)
                if isinstance(v, tuple) and isinstance(v[0], UsdShade.Shader):
                    inp.ConnectToSource(v[0].ConnectableAPI(), v[1])
                else:
                    inp.Set(v)
            return s

        def o(s, out='out'):
            return (s, out)

        def geom(nm):
            return node(f'g_{nm}', 'ND_geompropvalue_float', geomprop=(S, nm), default=(F, 0.0))

        P = node('P', 'ND_position_vector3', V, space=(S, 'world'))
        Nw = node('N', 'ND_normal_vector3', V, space=(S, 'world'))
        Psep = node('Psep', 'ND_separate3_vector3', F, ('outx', 'outy', 'outz'), **{'in': (V, o(P))})
        Nsep = node('Nsep', 'ND_separate3_vector3', F, ('outx', 'outy', 'outz'), **{'in': (V, o(Nw))})

        # -- the ground tiles, copied from the library and blended by masks and their own heights
        scores, parts, bound = [], [], 0.0
        Pm = node('Pm', 'ND_multiply_vector3FA', V, in1=(V, o(P)), in2=(F, 1.0 / NOISE_M))
        mread = {}
        mac = {}
        north = node('north', 'ND_multiply_float', in1=(F, (Psep, 'outz')), in2=(F, -1.0))

        def macro(kind):
            """An aerial scan's luminance over its mean, top-down at its scanned width, 1 + strength x (that - 1)."""
            if kind not in mac:
                spec = rc['macro'][kind]
                a_ = math.radians(spec.get('turnDeg', 0.0))
                ex = node(f'mac_{kind}_ex', 'ND_multiply_float', in1=(F, (Psep, 'outx')), in2=(F, math.cos(a_) / spec['widthM']))
                ez = node(f'mac_{kind}_ez', 'ND_multiply_float', in1=(F, o(north)), in2=(F, math.sin(a_) / spec['widthM']))
                nx = node(f'mac_{kind}_nx', 'ND_multiply_float', in1=(F, (Psep, 'outx')), in2=(F, -math.sin(a_) / spec['widthM']))
                nz_ = node(f'mac_{kind}_nz', 'ND_multiply_float', in1=(F, o(north)), in2=(F, math.cos(a_) / spec['widthM']))
                u_ = node(f'mac_{kind}_u', 'ND_add_float', in1=(F, o(ex)), in2=(F, o(ez)))
                v_ = node(f'mac_{kind}_v', 'ND_add_float', in1=(F, o(nx)), in2=(F, o(nz_)))
                uv_ = node(f'mac_{kind}_uv', 'ND_combine2_vector2', V2, in1=(F, o(u_)), in2=(F, o(v_)))
                # hex-tiled: every hexagon of the scan its own turn and offset, so its repeat makes no grid
                # on a plateau seen from 2 km (17 Dec v011 gate); scale fixed, the luma blend off
                im_ = node(f'mac_{kind}', 'ND_hextiledimage_color3', C, texcoord=(V2, o(uv_)),
                           file=(Sdf.ValueTypeNames.Asset, Sdf.AssetPath(os.path.join(SCANS, spec['asset'], 'diff.jpg').replace('\\', '/'))),
                           tiling=(V2, (1.0, 1.0)), rotationrange=(V2, (0.0, 360.0)), scalerange=(V2, (0.8, 1.25)),
                           offsetrange=(V2, (0.0, 1.0)), falloff=(F, 0.25), falloffcontrast=(F, 0.6), lumacoeffs=(C, (0.0, 0.0, 0.0)))
                stage.GetPrimAtPath(im_.GetPath()).GetAttribute('inputs:file').SetColorSpace('srgb_texture')
                l_ = node(f'mac_{kind}_l', 'ND_extract_color3', F, **{'in': (C, o(node(f'mac_{kind}_lum', 'ND_luminance_color3', C, **{'in': (C, o(im_))})))}, index=(I, 0))
                r_ = node(f'mac_{kind}_r', 'ND_divide_float', in1=(F, o(l_)), in2=(F, lum[spec['asset']]))
                s_ = rc['macro']['strength']
                r_ = node(f'mac_{kind}_s', 'ND_multiply_float', in1=(F, o(r_)), in2=(F, s_))
                mac[kind] = node(f'mac_{kind}_k', 'ND_add_float', in1=(F, o(r_)), in2=(F, 1.0 - s_))
                if kind not in ('second', 'third', 'salt'):
                    for extra in ('second', 'third'):
                        if extra in rc['macro']:
                            mac[kind] = node(f'mac_{kind}_x_{extra}', 'ND_multiply_float', in1=(F, o(mac[kind])), in2=(F, o(macro(extra))))
            return mac[kind]

        dt = rc['detail']
        dcache = {}

        def dset(name, tile_, rot=(0.0, 360.0)):
            """A bucket set graded to a tile's palette (grade_sets.py), hex-tiled top-down at its width:
            (albedo, roughness, world normal, half its luminance over its mean)."""
            key = (name, tile_, tuple(rot))
            if key in dcache:
                return dcache[key]
            d_ = os.path.join(SCANS, f'tat_{name}')
            cred = json.load(open(os.path.join(d_, 'credit.json'), encoding='utf-8'))
            gr = json.load(open(os.path.join(d_, 'graded.json'), encoding='utf-8'))
            gdir = gr['dir']
            mlum = gr['numbers'][tile_]['meanLum']
            w_ = float(cred['widthM'])
            nm = f'd_{name}_{tile_}'
            if ('uv', name) not in dcache:
                u_ = node(f'{nm}_u', 'ND_multiply_float', in1=(F, (Psep, 'outx')), in2=(F, 1.0 / w_))
                v_ = node(f'{nm}_v', 'ND_multiply_float', in1=(F, o(north)), in2=(F, 1.0 / w_))
                dcache[('uv', name)] = node(f'{nm}_uv', 'ND_combine2_vector2', V2, in1=(F, o(u_)), in2=(F, o(v_)))
            uv_ = dcache[('uv', name)]
            hexargs = dict(texcoord=(V2, o(uv_)), tiling=(V2, (1.0, 1.0)), rotationrange=(V2, tuple(rot)),
                           scalerange=(V2, (0.8, 1.25)), offsetrange=(V2, (0.0, 1.0)), falloff=(F, 0.25))

            col_ = node(f'{nm}_map', 'ND_hextiledimage_color3', C,
                        file=(Sdf.ValueTypeNames.Asset, Sdf.AssetPath(f"{gdir}/{gr['colour'][tile_]}")),
                        falloffcontrast=(F, 0.6), lumacoeffs=(C, (0.0, 0.0, 0.0)), **hexargs)
            stage.GetPrimAtPath(col_.GetPath()).GetAttribute('inputs:file').SetColorSpace('srgb_texture')
            l_ = node(f'{nm}_l', 'ND_extract_color3', F, **{'in': (C, o(node(f'{nm}_lum', 'ND_luminance_color3', C, **{'in': (C, o(col_))})))}, index=(I, 0))
            lr = node(f'{nm}_lr', 'ND_multiply_float', in1=(F, o(l_)), in2=(F, 0.5 / mlum))
            # the roughness map's mean, as a constant: one texture fewer per set (18 Dec, the gates ran out of time)
            rg_ = node(f'{nm}_rough', 'ND_constant_float', value=(F, float(gr['roughMean'])))
            f_ = Sdf.AssetPath(f"{gdir}/{gr['normal']}")
            nrm = node(f'{nm}_nrm', 'ND_hextilednormalmap_vector3', V, file=(Sdf.ValueTypeNames.Asset, f_),
                       strength=(F, dt['normal']), normal=(V, o(Nw)), tangent=(V, (1.0, 0.0, 0.0)), bitangent=(V, (0.0, 0.0, -1.0)), **hexargs)
            stage.GetPrimAtPath(nrm.GetPath()).GetAttribute('inputs:file').SetColorSpace('raw')
            dcache[key] = (col_, rg_, nrm, lr)
            return dcache[key]

        def ground_detail(sname):
            """A ground tile's albedo, roughness and normal: its base set, then each further set by its mask
            or on its luminance; every set already graded to this tile's palette (grade_sets.py)."""
            layers = dt['ground'][sname]
            ratio, rg_, nrm, _ = dset(layers[0]['set'], sname, layers[0].get('rotationDeg', (0.0, 360.0)))
            for k, ly in enumerate(layers[1:], 1):
                r2, g2, n2, l2 = dset(ly['set'], sname, ly.get('rotationDeg', (0.0, 360.0)))
                tag = f'{sname}_d{k}'
                if ly.get('mode') == 'lum':
                    s2 = ly.get('strength', 0.5)
                    k2 = node(f'{tag}_k', 'ND_add_float', in1=(F, o(node(f'{tag}_ks', 'ND_multiply_float', in1=(F, o(l2)), in2=(F, 2.0 * s2)))), in2=(F, 1.0 - s2))
                    ratio = node(f'{tag}_lum', 'ND_multiply_color3FA', C, in1=(C, o(ratio)), in2=(F, o(k2)))
                    continue
                if ly['mask'] not in mread:
                    mread[ly['mask']] = geom(ly['mask'])
                m_ = node(f'{tag}_m', 'ND_clamp_float', **{'in': (F, o(mread[ly['mask']]))}, low=(F, 0.0), high=(F, 1.0))
                ratio = node(f'{tag}_c', 'ND_mix_color3', C, fg=(C, o(r2)), bg=(C, o(ratio)), mix=(F, o(m_)))
                rg_ = node(f'{tag}_r', 'ND_mix_float', fg=(F, o(g2)), bg=(F, o(rg_)), mix=(F, o(m_)))
                nrm = node(f'{tag}_n', 'ND_mix_vector3', V, fg=(V, o(n2)), bg=(V, o(nrm)), mix=(F, o(m_)))
            return ratio, rg_, nrm

        for i, (sname, masks, floor) in enumerate(GROUND):
            sm = Sdf.Path(f'/World/Looks/{sname}')
            src = lib.GetPrimAtPath(sm)
            tat = src.customData.get('tat', {})
            p99 = float(tat.get('highM') or 0.03)
            bound = max(bound, float(tat.get('displacementBoundM') or 0.05))
            names = [c.name for c in src.nameChildren]
            for nm in names:
                Sdf.CopySpec(lib, sm.AppendChild(nm), lay, base.AppendChild(f'{sname}_{nm}'))
            for nm in names:
                spec = lay.GetPrimAtPath(base.AppendChild(f'{sname}_{nm}'))
                for attr in spec.attributes:
                    items = list(attr.connectionPathList.GetAddedOrExplicitItems())
                    if items:
                        attr.connectionPathList.ClearEdits()
                        for it in items:
                            attr.connectionPathList.Prepend(base.AppendChild(f'{sname}_{it.GetParentPath().name}').AppendProperty(it.name))
            alb = UsdShade.Shader(stage.GetPrimAtPath(base.AppendChild(f'{sname}_albedo')))
            dsep = UsdShade.Shader(stage.GetPrimAtPath(base.AppendChild(f'{sname}_dsep')))
            w = None
            for m in masks:
                if m not in mread:
                    mread[m] = geom(m)
                w = mread[m] if w is None else node(f'{sname}_w_{m}', 'ND_add_float', in1=(F, o(w)), in2=(F, o(mread[m])))
            w = node(f'{sname}_wc', 'ND_clamp_float', **{'in': (F, o(w))}, low=(F, 0.0), high=(F, 1.0))
            w = node(f'{sname}_wf', 'ND_max_float', in1=(F, o(w)), in2=(F, floor))
            h = node(f'{sname}_h', 'ND_multiply_float', in1=(F, (dsep, 'outr')), in2=(F, HEIGHT / p99))
            # no noise in the border: a fractal there drew camouflage blotches (17 Dec); masks and heights only
            sc = w
            scores.append(sc)
            parts.append((sname, alb, dsep))
        top = scores[0]
        for i, s in enumerate(scores[1:], 1):
            top = node(f'top{i}', 'ND_max_float', in1=(F, o(top)), in2=(F, o(s)))
        fl = node('top_less_edge', 'ND_subtract_float', in1=(F, o(top)), in2=(F, EDGE))
        es = [node(f'{p[0]}_e', 'ND_max_float', in1=(F, o(node(f'{p[0]}_above', 'ND_subtract_float', in1=(F, o(s)), in2=(F, o(fl))))), in2=(F, 0.0))
              for p, s in zip(parts, scores)]
        tot = es[0]
        for i, e in enumerate(es[1:], 1):
            tot = node(f'etot{i}', 'ND_add_float', in1=(F, o(tot)), in2=(F, o(e)))
        gcol = grgh = gdsp = gnrm = None
        for (sname, alb, dsep), e in zip(parts, es):
            d_alb, d_rough, d_nrm = ground_detail(sname)
            b = node(f'{sname}_b', 'ND_divide_float', in1=(F, o(e)), in2=(F, o(tot)))
            # the bucket sets graded to the tile's palette (grade_sets.py), times the macro (an aerial scan at
            # tens of metres); the library tile's own 4 m map is not read (it aliased into a moire grid from the air)
            ag = node(f'{sname}_macro', 'ND_multiply_color3FA', C, in1=(C, o(d_alb)), in2=(F, o(macro(MACRO_OF[sname]))))
            ca = node(f'{sname}_ca', 'ND_multiply_color3FA', C, in1=(C, o(ag)), in2=(F, o(b)))
            cr = node(f'{sname}_cr', 'ND_multiply_float', in1=(F, o(d_rough)), in2=(F, o(b)))
            cd = node(f'{sname}_cd', 'ND_multiply_float', in1=(F, (dsep, 'outr')), in2=(F, o(b)))
            cn = node(f'{sname}_cn', 'ND_multiply_vector3FA', V, in1=(V, o(d_nrm)), in2=(F, o(b)))
            gnrm = cn if gnrm is None else node(f'{sname}_gnrm', 'ND_add_vector3', V, in1=(V, o(gnrm)), in2=(V, o(cn)))
            gcol = ca if gcol is None else node(f'{sname}_gcol', 'ND_add_color3', C, in1=(C, o(gcol)), in2=(C, o(ca)))
            grgh = cr if grgh is None else node(f'{sname}_grgh', 'ND_add_float', in1=(F, o(grgh)), in2=(F, o(cr)))
            gdsp = cd if gdsp is None else node(f'{sname}_gdsp', 'ND_add_float', in1=(F, o(gdsp)), in2=(F, o(cd)))
        # salt crust on the pans (the land's salt mask): white, its pattern a cracked-mud scan's
        sw_ = node('salt_w', 'ND_clamp_float', **{'in': (F, o(geom('salt')))}, low=(F, 0.0), high=(F, 1.0))
        s_r, s_g, s_n, _ = dset(dt['salt']['crust'], 'salt')
        m_r, m_g, m_n, _ = dset(dt['salt']['margin'], 'salt')
        band = node('salt_band', 'ND_multiply_float', in1=(F, o(sw_)),
                    in2=(F, o(node('salt_band_k', 'ND_multiply_float', in1=(F, 4.0), in2=(F, o(node('salt_inv', 'ND_subtract_float', in1=(F, 1.0), in2=(F, o(sw_)))))))))
        band = node('salt_band_c', 'ND_clamp_float', **{'in': (F, o(band))}, low=(F, 0.0), high=(F, 1.0))
        s_r = node('salt_ratio', 'ND_mix_color3', C, fg=(C, o(m_r)), bg=(C, o(s_r)), mix=(F, o(band)))
        s_g = node('salt_rough', 'ND_mix_float', fg=(F, o(m_g)), bg=(F, o(s_g)), mix=(F, o(band)))
        s_n = node('salt_nrm', 'ND_mix_vector3', V, fg=(V, o(m_n)), bg=(V, o(s_n)), mix=(F, o(band)))
        gcol = node('gcol_salt', 'ND_mix_color3', C, fg=(C, o(s_r)), bg=(C, o(gcol)), mix=(F, o(sw_)))
        grgh = node('grgh_salt', 'ND_mix_float', fg=(F, o(s_g)), bg=(F, o(grgh)), mix=(F, o(sw_)))
        gnrm = node('gnrm_salt', 'ND_mix_vector3', V, fg=(V, o(s_n)), bg=(V, o(gnrm)), mix=(F, o(sw_)))
        # the causes: old surfaces darkened by varnish (half as much on loose ground as on rock), fresh breaks paler
        gv = node('g_varnish_k', 'ND_multiply_float', in1=(F, o(geom('varnish'))), in2=(F, 0.5 * rc['varnishCover']))
        gcol = node('gcol_varnish', 'ND_mix_color3', C, fg=(C, tuple(rc['varnish'])), bg=(C, o(gcol)), mix=(F, o(gv)))
        fk = node('fresh_k', 'ND_mix_float', fg=(F, rc['freshGain']), bg=(F, 1.0), mix=(F, o(geom('fresh'))))
        gcol = node('gcol_fresh', 'ND_multiply_color3FA', C, in1=(C, o(gcol)), in2=(F, o(fk)))
        # 50-500 m: a broad field, thresholded into patches, of dark varnished pavement and of pale
        # wind-laid sand; stronger where the land says old (varnish) or swept (deposit, the wash floors)
        bm = rc['broad']
        Pb = node('Pb', 'ND_multiply_vector3FA', V, in1=(V, o(P)), in2=(F, 1.0 / bm['sizeM']))
        bf = node('broad_f', 'ND_fractal3d_float', position=(V, o(Pb)), amplitude=(F, 1.0), octaves=(I, 3), lacunarity=(F, 2.3), diminish=(F, 0.55))
        dark = node('broad_dark', 'ND_smoothstep_float', **{'in': (F, o(bf))}, low=(F, bm['darkFrom']), high=(F, bm['darkFrom'] + 0.25))
        dark = node('broad_dark_age', 'ND_multiply_float', in1=(F, o(dark)),
                    in2=(F, o(node('broad_age', 'ND_add_float', in1=(F, 0.4), in2=(F, o(geom('varnish')))))))
        pale = node('broad_pale', 'ND_smoothstep_float', **{'in': (F, o(bf))}, low=(F, -bm['paleFrom']), high=(F, -bm['paleFrom'] - 0.25))
        pale = node('broad_pale_flow', 'ND_multiply_float', in1=(F, o(pale)),
                    in2=(F, o(node('broad_flow', 'ND_add_float', in1=(F, 0.5), in2=(F, o(geom('deposit')))))))
        gcol = node('gcol_dark', 'ND_mix_color3', C, fg=(C, tuple(bm['dark'])), bg=(C, o(gcol)),
                    mix=(F, o(node('broad_dark_k', 'ND_multiply_float', in1=(F, o(dark)), in2=(F, bm['darkMix'])))))
        gcol = node('gcol_pale', 'ND_mix_color3', C, fg=(C, tuple(rc['palette']['wash_sand_rippled'])), bg=(C, o(gcol)),
                    mix=(F, o(node('broad_pale_k', 'ND_multiply_float', in1=(F, o(pale)), in2=(F, bm['paleMix'])))))
        grgh = node('grgh_dark', 'ND_mix_float', fg=(F, 0.7), bg=(F, o(grgh)), mix=(F, o(dark)))

        # -- the rock face: the column's colour by height, a scan's texture from three sides
        yc = node('col_y', 'ND_subtract_float', in1=(F, (Psep, 'outy')), in2=(F, datum + z0))
        u = node('col_u', 'ND_divide_float', in1=(F, o(yc)), in2=(F, zspan))
        cuv = node('col_uv', 'ND_combine2_vector2', V2, in1=(F, o(u)), in2=(F, 0.5))
        colimg = node('column', 'ND_image_color4', Sdf.ValueTypeNames.Color4f, texcoord=(V2, o(cuv)),
                      file=(Sdf.ValueTypeNames.Asset, Sdf.AssetPath(os.path.join(vdir, 'column.exr').replace('\\', '/'))),
                      uaddressmode=(S, 'clamp'), vaddressmode=(S, 'clamp'))
        stage.GetPrimAtPath(colimg.GetPath()).GetAttribute('inputs:file').SetColorSpace('raw')
        if by_bed:
            bu = node('bed_u', 'ND_divide_float', in1=(F, o(node('bed_c', 'ND_add_float', in1=(F, o(geom('bed'))), in2=(F, 0.5)))), in2=(F, float(len(beds) + 1)))
            colimg = node('beds', 'ND_image_color4', Sdf.ValueTypeNames.Color4f,
                          texcoord=(V2, o(node('bed_uv', 'ND_combine2_vector2', V2, in1=(F, o(bu)), in2=(F, 0.5)))),
                          file=(Sdf.ValueTypeNames.Asset, Sdf.AssetPath(os.path.join(vdir, 'beds.exr').replace('\\', '/'))),
                          uaddressmode=(S, 'clamp'), vaddressmode=(S, 'clamp'), filtertype=(S, 'closest'))
            stage.GetPrimAtPath(colimg.GetPath()).GetAttribute('inputs:file').SetColorSpace('raw')
        csep = node('col_sep', 'ND_separate4_color4', F, ('outr', 'outg', 'outb', 'outa'), **{'in': (Sdf.ValueTypeNames.Color4f, o(colimg))})
        bedcol = node('bed_rgb', 'ND_combine3_color3', C, in1=(F, (csep, 'outr')), in2=(F, (csep, 'outg')), in3=(F, (csep, 'outb')))
        # triplanar weights: |n|^4, normalised
        wts = []
        for ax in 'xyz':
            a = node(f'n{ax}_abs', 'ND_absval_float', **{'in': (F, (Nsep, f'out{ax}'))})
            a2 = node(f'n{ax}_2', 'ND_multiply_float', in1=(F, o(a)), in2=(F, o(a)))
            wts.append(node(f'n{ax}_4', 'ND_multiply_float', in1=(F, o(a2)), in2=(F, o(a2))))
        wsum = node('nw_sum', 'ND_add_float', in1=(F, o(node('nw_xy', 'ND_add_float', in1=(F, o(wts[0])), in2=(F, o(wts[1]))))), in2=(F, o(wts[2])))
        # each lamina, and inside it each joint block (rc['jointBlockM'] across), shifts the scan its own way:
        # the scan never runs on across a bedding plane or a joint, and a 2 m scan shows no grid on a 100 m face
        lamimg = node('laminae', 'ND_image_color3', C, texcoord=(V2, o(cuv)),
                      file=(Sdf.ValueTypeNames.Asset, Sdf.AssetPath(os.path.join(vdir, 'laminae.exr').replace('\\', '/'))),
                      uaddressmode=(S, 'clamp'), vaddressmode=(S, 'clamp'), filtertype=(S, 'closest'))
        stage.GetPrimAtPath(lamimg.GetPath()).GetAttribute('inputs:file').SetColorSpace('raw')
        lsep = node('lam_sep', 'ND_separate3_color3', F, ('outr', 'outg', 'outb'), **{'in': (C, o(lamimg))})
        Pjx = node('Pjx', 'ND_multiply_float', in1=(F, (Psep, 'outx')), in2=(F, 1.0 / rc['jointBlockM']))
        Pjz = node('Pjz', 'ND_multiply_float', in1=(F, (Psep, 'outz')), in2=(F, 1.0 / rc['jointBlockM']))
        lz = node('lam_z', 'ND_multiply_float', in1=(F, (lsep, 'outb')), in2=(F, 997.0))
        blk = node('block_p', 'ND_combine3_vector3', V, in1=(F, o(Pjx)), in2=(F, o(lz)), in3=(F, o(Pjz)))
        cu = node('block_u', 'ND_cellnoise3d_float', position=(V, o(blk)))
        cv = node('block_v', 'ND_cellnoise3d_float', position=(V, o(node('block_p2', 'ND_add_vector3', V, in1=(V, o(blk)), in2=(V, (11.0, 0.0, 23.0))))))
        shift = node('shift', 'ND_combine2_vector2', V2,
                     in1=(F, o(node('shift_u', 'ND_add_float', in1=(F, (lsep, 'outr')), in2=(F, o(cu))))),
                     in2=(F, o(node('shift_v', 'ND_add_float', in1=(F, (lsep, 'outg')), in2=(F, o(cv))))))
        def triplanar_rel(kind, asset, width):
            """A scan from three sides, its luminance over its mean."""
            f = Sdf.AssetPath(scan_diff(asset))
            acc = None
            for j, (ax, (p, q)) in enumerate(zip('xyz', (('outz', 'outy'), ('outx', 'outz'), ('outx', 'outy')))):
                pu = node(f'{kind}_{ax}_u', 'ND_divide_float', in1=(F, (Psep, p)), in2=(F, width))
                pv = node(f'{kind}_{ax}_v', 'ND_divide_float', in1=(F, (Psep, q)), in2=(F, width))
                # each side turned and shifted its own way, so the three never line up
                uv = node(f'{kind}_{ax}_uv', 'ND_combine2_vector2', V2, in1=(F, o(pu)), in2=(F, o(pv)))
                uv = node(f'{kind}_{ax}_uvo', 'ND_add_vector2', V2, in1=(V2, o(uv)), in2=(V2, (0.37 * (j + 1), 0.61 * (j + 1))))
                uv = node(f'{kind}_{ax}_uvs', 'ND_add_vector2', V2, in1=(V2, o(uv)), in2=(V2, o(shift)))
                im = node(f'{kind}_{ax}', 'ND_image_color3', C, texcoord=(V2, o(uv)), file=(Sdf.ValueTypeNames.Asset, f))
                stage.GetPrimAtPath(im.GetPath()).GetAttribute('inputs:file').SetColorSpace('srgb_texture')
                wn = node(f'{kind}_{ax}_w', 'ND_divide_float', in1=(F, o(wts[j])), in2=(F, o(wsum)))
                m_ = node(f'{kind}_{ax}_m', 'ND_multiply_color3FA', C, in1=(C, o(im)), in2=(F, o(wn)))
                acc = m_ if acc is None else node(f'{kind}_{ax}_acc', 'ND_add_color3', C, in1=(C, o(acc)), in2=(C, o(m_)))
            lm = node(f'{kind}_lum', 'ND_luminance_color3', C, **{'in': (C, o(acc))})
            ls = node(f'{kind}_lsep', 'ND_extract_color3', F, **{'in': (C, o(lm))}, index=(I, 0))
            return node(f'{kind}_rel', 'ND_divide_float', in1=(F, o(ls)), in2=(F, lum[asset]))

        # two sets per hardness, joint block by joint block (the block's own random number), so a face is
        # never one scan; the soft beds' gentler slopes take the rilled badlands clay
        tex = {}
        pick = node('block_pick', 'ND_ifgreater_float', value1=(F, o(cu)), value2=(F, 0.5), in1=(F, 1.0), in2=(F, 0.0))
        for kind, sets_ in rock_sets.items():
            a_ = triplanar_rel(f'{kind}0', sets_[0]['asset'], sets_[0]['widthM'])
            b_ = triplanar_rel(f'{kind}1', sets_[1]['asset'], sets_[1]['widthM'])
            tex[kind] = node(f'{kind}_pick', 'ND_mix_float', fg=(F, o(b_)), bg=(F, o(a_)), mix=(F, o(pick)))
        gent = triplanar_rel('gentle', gentle['asset'], gentle['widthM'])
        gw = node('gentle_w', 'ND_smoothstep_float', **{'in': (F, (Nsep, 'outy'))},
                  low=(F, math.cos(math.radians(gentle['slopeDeg'][1]))), high=(F, math.cos(math.radians(gentle['slopeDeg'][0]))))
        tex['soft'] = node('soft_gentle', 'ND_mix_float', fg=(F, o(gent)), bg=(F, o(tex['soft'])), mix=(F, o(gw)))
        # hard beds (a > 0.5) take the hard scan
        hard = node('hard', 'ND_smoothstep_float', **{'in': (F, (csep, 'outa'))}, low=(F, 0.4), high=(F, 0.6))
        rel = node('rel', 'ND_mix_float', fg=(F, o(tex['hard'])), bg=(F, o(tex['soft'])), mix=(F, o(hard)))
        rel = node('rel_c', 'ND_clamp_float', **{'in': (F, o(rel))}, low=(F, 0.15), high=(F, 2.5))
        rock = node('rock_rgb', 'ND_multiply_color3FA', C, in1=(C, o(bedcol)), in2=(F, o(rel)))
        vg = geom('varnish')
        vk = node('varnish_k', 'ND_multiply_float', in1=(F, o(vg)), in2=(F, rc['varnishCover']))
        rock = node('rock_varnished', 'ND_mix_color3', C, fg=(C, tuple(rc['varnish'])), bg=(C, o(rock)), mix=(F, o(vk)))
        rock = node('rock_fresh', 'ND_multiply_color3FA', C, in1=(C, o(rock)), in2=(F, o(fk)))

        # -- rock where the face is steep or the land says rock and not loose ground
        steep = node('steep', 'ND_smoothstep_float', **{'in': (F, o(node('ny_neg', 'ND_subtract_float', in1=(F, 1.0), in2=(F, (Nsep, 'outy')))))},
                     low=(F, 1 - math.cos(math.radians(rc['faceFromDeg'][0]))), high=(F, 1 - math.cos(math.radians(rc['faceFromDeg'][1]))))
        rw = node('rockw', 'ND_max_float', in1=(F, o(steep)), in2=(F, 0.0))
        colour = node('base_color', 'ND_mix_color3', C, fg=(C, o(rock)), bg=(C, o(gcol)), mix=(F, o(rw)))
        rough = node('roughness', 'ND_mix_float', fg=(F, rc['roughness']), bg=(F, o(grgh)), mix=(F, o(rw)))
        nmix = node('normal_mix', 'ND_mix_vector3', V, fg=(V, o(Nw)), bg=(V, o(gnrm)), mix=(F, o(rw)))
        nrm_out = node('normal_out', 'ND_normalize_vector3', V, **{'in': (V, o(nmix))})
        surf = node('surface', 'ND_standard_surface_surfaceshader', Sdf.ValueTypeNames.Token, base=(F, 1.0), base_color=(C, o(colour)),
                    specular=(F, 1.0), specular_IOR=(F, 1.55), specular_roughness=(F, o(rough)), normal=(V, o(nrm_out)))
        mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.ConnectableAPI(), 'out')
        if displaced:
            flatw = node('flatw', 'ND_subtract_float', in1=(F, 1.0), in2=(F, o(rw)))
            # the tiles' centimetres are not displaced on the 1 m land: seen from 120 m to 2 km their
            # hexagons diced to a pixel came out as a moire grid (17 Dec far gate); near the cameras the
            # close patches carry the relief. What stays is the sink under the patches' borders.
            d = node('disp_ground', 'ND_multiply_float', in1=(F, o(gdsp)), in2=(F, 0.0))
            # the land's faces left at a patch's border (their centre outside it) sink under the patch
            # inside its edge, so the land's own displacement never shows through along the seam
            under = None
            for k, (_, e, n_, s_) in enumerate(wins):
                m = SINK_INSIDE_M
                tests = [((Psep, 'outx'), e + m, True), ((Psep, 'outx'), e + s_ - m, False),
                         ((Psep, 'outz'), -(n_ + s_) + m, True), ((Psep, 'outz'), -n_ - m, False)]
                inside = None
                for j, (val, edge, above) in enumerate(tests):
                    t = node(f'patch{k}_t{j}', 'ND_ifgreater_float', value1=(F, val), value2=(F, edge),
                             in1=(F, 1.0 if above else 0.0), in2=(F, 0.0 if above else 1.0))
                    inside = t if inside is None else node(f'patch{k}_i{j}', 'ND_multiply_float', in1=(F, o(inside)), in2=(F, o(t)))
                under = inside if under is None else node(f'patch{k}_or', 'ND_max_float', in1=(F, o(under)), in2=(F, o(inside)))
            if under is not None:
                sink = node('sink', 'ND_multiply_float', in1=(F, o(under)), in2=(F, -SINK_M))
                d = node('disp_sunk', 'ND_add_float', in1=(F, o(d)), in2=(F, o(sink)))
                bound += SINK_M
            dis = node('displacement', 'ND_displacement_float', Sdf.ValueTypeNames.Token, displacement=(F, o(d)), scale=(F, 1.0))
            mat.CreateDisplacementOutput('mtlx').ConnectToSource(dis.ConnectableAPI(), 'out')
        return mat, bound

    land_mat, bound = material(f'land_{tile}', True)
    wall_mat, _ = material(f'walls_{tile}', False)
    region_mat, _ = material(f'region_{tile}', False, by_bed=True)
    hole = UsdShade.Material.Define(stage, '/World/Looks/patch_hole')
    hs = UsdShade.Shader.Define(stage, '/World/Looks/patch_hole/surface')
    hs.CreateIdAttr('ND_standard_surface_surfaceshader')
    hs.CreateInput('base', F).Set(0.0)
    hs.CreateInput('specular', F).Set(0.0)
    hs.CreateInput('opacity', C).Set((0.0, 0.0, 0.0))
    hs.CreateOutput('out', Sdf.ValueTypeNames.Token)
    hole.CreateSurfaceOutput('mtlx').ConnectToSource(hs.ConnectableAPI(), 'out')

    cut = {}
    todo = ([(p, land_mat, True) for p in coarse] + [(p, wall_mat, False) for p in fine]
            + [(p, region_mat, False) for p in region])          # 12 m faces seen from far: bump, no dicing
    for prim, mat, disp in todo:
        if not prim:
            continue
        p = stage.OverridePrim(prim.GetPath())
        for anc in prim.GetPath().GetPrefixes()[:-1]:
            stage.OverridePrim(anc)
        UsdShade.MaterialBindingAPI.Apply(p).Bind(mat)
        pv = UsdGeom.PrimvarsAPI(p)
        if any(prim is r for r in region) and not prim.HasAttribute('primvars:sand'):
            rm = region_masks(UsdGeom.Mesh(prim))
            if rm is not None:
                for k_, v_ in rm.items():
                    pv.CreatePrimvar(k_, Sdf.ValueTypeNames.FloatArray,
                                     UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(v_))
                regionShare = {k_: round(float(v_.mean()), 3) for k_, v_ in rm.items()}
                print(f'  region masks from its form: {regionShare}', flush=True)
        pv.CreatePrimvar('karma:object:truedisplace', I, UsdGeom.Tokens.constant).Set(1 if disp else 0)
        pv.CreatePrimvar('karma:object:dicingquality', F, UsdGeom.Tokens.constant).Set(1.0)
        pv.CreatePrimvar('karma:object:displacebound', F, UsdGeom.Tokens.constant).Set(round(bound * 1.1, 4) if disp else 0.0)
        ext = UsdGeom.Mesh(prim).GetExtentAttr().Get()
        near = ext is not None and any(ext[0][0] < e + s_ and ext[1][0] > e and -ext[1][2] < n_ + s_ and -ext[0][2] > n_
                                       for _, e, n_, s_ in wins)
        if wins and (near or ext is None):
            f = faces_inside(UsdGeom.Mesh(prim), wins)
            if len(f):
                sub = UsdGeom.Subset.Define(stage, p.GetPath().AppendChild('patch_hole'))
                sub.CreateElementTypeAttr('face')
                sub.CreateFamilyNameAttr('materialBind')
                sub.CreateIndicesAttr(Vt.IntArray.FromNumpy(f))
                UsdShade.MaterialBindingAPI.Apply(sub.GetPrim()).Bind(hole)
                UsdGeom.Subset.SetFamilyType(UsdGeom.Imageable(p), 'materialBind', UsdGeom.Tokens.nonOverlapping)
                cut[str(prim.GetPath())] = int(len(f))
    stage.GetRootLayer().Save()
    unbound = check_bound(stage.GetRootLayer().realPath,
                          [os.path.join(land_dir, 'land.usd'), os.path.join(SHARED, 'land', 'region', 'land.usd')])
    if unbound:
        raise SystemExit(f'{len(unbound)} land meshes have no material, pointer left as it was:\n  '
                         + '\n  '.join(unbound[:20]))
    info = {'place': place, 'version': ver, 'made': datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
            'bedsDatumM': round(datum, 3), 'bedsAgree': round(agree, 4), 'columnBottomM': z0, 'columnCellM': COLUMN_CELL_M,
            'scans': {k: [dict(s, meanLum=round(lum[s['asset']], 4)) for s in v] for k, v in rock_sets.items()},
            'detail': rc['detail'],
            'patches': [dict(shot=s, eastM=e, northM=n, sizeM=z) for s, e, n, z in wins], 'facesCut': cut,
            'landBoundM': round(bound * 1.1, 4)}
    json.dump(info, open(os.path.join(vdir, 'binding.json'), 'w', encoding='utf-8'), indent=1)
    if dry:
        print(f'  wrote {vdir} (pointer not swapped)')
        return vdir
    ptr = os.path.join(SHARED, 'surfaces', f'binding_{place}.usd')
    tmp = os.path.join(SHARED, 'surfaces', f'_binding_{place}.tmp')
    with open(tmp, 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                f'    subLayers = [@./binding_{place}/{ver}/binding.usdc@]\n)\n')
    os.replace(tmp, ptr)
    print(f'  wrote {vdir}, pointer {ptr} -> {ver}; faces cut {cut}', flush=True)
    # the region's land is bound here too: name it by the region's version, so the stage can find it
    rcur = os.path.join(SHARED, 'land', 'region', 'current.json')
    if region and os.path.exists(rcur):
        rver = json.load(open(rcur, encoding='utf-8'))['version']
        rptr = os.path.join(SHARED, 'surfaces', f'binding_region-{rver}.usd')
        doc = f'land/region {rver}: bound in binding_{place} (every region mesh and that place tile)'
        with open(tmp, 'w', newline='\n') as f:
            f.write(f'#usda 1.0\n(\n    doc = "{doc}"\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                    f'    subLayers = [@./binding_{place}/{ver}/binding.usdc@]\n)\n')
        os.replace(tmp, rptr)
        print(f'  pointer {rptr} -> binding_{place}/{ver}', flush=True)
    return vdir


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--place', default='mouth-v2')
    ap.add_argument('--patches', default=None, help="the close patches' folder under the shared folder (default surfaces/ground-<v>)")
    ap.add_argument('--dry', action='store_true', help='write the version folder, leave the pointer')
    a = ap.parse_args()
    patches = a.patches or ('surfaces/ground' if '-' not in a.place else f'surfaces/ground-{a.place.rsplit("-", 1)[1]}')
    make(a.place, patches, a.dry)


if __name__ == '__main__':
    main()
