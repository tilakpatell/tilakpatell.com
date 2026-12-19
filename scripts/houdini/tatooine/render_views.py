"""Lit 3D views of a baked region in Karma: the land as a mesh (6 m near
the camera, coarser far off), its albedo from the masks (banded sandstone,
varnished gravel, salt crust, damp margin), a physical sky with dusty
desert air, Tatooine's two suns, and an ACES 2.0 view transform.

    hython render_views.py REGION_DIR --name canyon --cam X,Z,UP --look X,Z,UP
        [--focal 35] [--sun AZ,ALT] [--res 1920x1080] [--spp 128] [--window 8000]

Positions are metres in the region's frame (x east, z north); UP is metres
above the ground there. AZ is degrees clockwise from north.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from relief import read_exr, read_png
from terrain_lib import blur, fbm, resize, smoothstep, slope_deg

HY_LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


# ------------------------------------------------------------- sampling
def bicubic(a, rows, cols):
    """Catmull-Rom between samples, as the land lane's field.js: no creases at the samples."""
    n0, n1 = a.shape
    r = np.clip(rows, 1, n0 - 2.001)
    c = np.clip(cols, 1, n1 - 2.001)
    r0, c0 = np.floor(r).astype(np.int64), np.floor(c).astype(np.int64)
    tr, tc = (r - r0).astype(np.float32), (c - c0).astype(np.float32)

    def w(t):
        t2, t3 = t * t, t * t * t
        return (0.5 * (-t3 + 2 * t2 - t), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + t), 0.5 * (t3 - t2))

    wr, wc = w(tr), w(tc)
    out = np.zeros(r.shape, np.float32)
    for bj in range(4):
        row = np.zeros(r.shape, np.float32)
        for bi in range(4):
            row += a[r0 - 1 + bj, c0 - 1 + bi] * wc[bi]
        out += row * wr[bj]
    # no overshoot at steps: stay within the four nearest samples (else cliff tops ring into spikes)
    q = (a[r0, c0], a[r0, c0 + 1], a[r0 + 1, c0], a[r0 + 1, c0 + 1])
    return np.clip(out, np.minimum.reduce(q), np.maximum.reduce(q))


def bilinear(a, rows, cols):
    n0, n1 = a.shape
    r = np.clip(rows, 0, n0 - 1.001)
    c = np.clip(cols, 0, n1 - 1.001)
    r0, c0 = np.floor(r).astype(np.int64), np.floor(c).astype(np.int64)
    fr, fc = (r - r0).astype(np.float32), (c - c0).astype(np.float32)
    return (a[r0, c0] * (1 - fr) * (1 - fc) + a[r0, c0 + 1] * (1 - fr) * fc
            + a[r0 + 1, c0] * fr * (1 - fc) + a[r0 + 1, c0 + 1] * fr * fc)


class Region:
    """The baked region, rows south first, with world-space samplers."""

    def __init__(self, d):
        self.meta = json.load(open(os.path.join(d, 'meta.json')))
        self.H = read_exr(os.path.join(d, 'height.exr'))[::-1].copy()
        self.n = self.H.shape[0]
        self.size = self.meta['footprintKm'] * 1000
        self.cell = self.size / (self.n - 1)
        self.half = self.size / 2
        self.m = {k: read_png(os.path.join(d, f'{k}.png'))[::-1].astype(np.float32) for k in
                  ('bedrock', 'talus', 'deposit', 'sand', 'wetness', 'salt', 'class', 'strata', 'flow')}

    def rc(self, X, Z):
        return (Z + self.half) / self.cell, (X + self.half) / self.cell

    def height(self, X, Z, detail=False):
        r, c = self.rc(X, Z)
        h = bicubic(self.H, r, c)
        if detail:
            # what the 6 m bake can't hold: rough rock, jittered cliff edges, grainy talus
            rock = np.clip(bilinear(self.m['bedrock'], r, c) / 255.0, 0, 1)
            talus = np.clip(bilinear(self.m['talus'], r, c) / 255.0, 0, 1)
            h = h + rock * (2.2 * fbm(X, Z, 28, 4, 71) + 0.7 * fbm(X, Z, 7, 3, 72)) + talus * 0.5 * fbm(X, Z, 4, 3, 73)
        return h

    def mask(self, k, X, Z, nearest=False):
        r, c = self.rc(X, Z)
        a = self.m[k]
        if nearest:
            return a[np.clip(np.round(r).astype(int), 0, self.n - 1), np.clip(np.round(c).astype(int), 0, self.n - 1)]
        return bilinear(a, r, c)


class HeroRegion(Region):
    """The region, with a hero tile's 1 m heights and masks inside its window
    (blended into the region over its last 40 m)."""

    def __init__(self, d, hero):
        super().__init__(d)
        hm = json.load(open(os.path.join(hero, 'meta.json')))
        self.hw = hm['window']
        self.hH = read_exr(os.path.join(hero, 'height.exr'))[::-1] + hm['offsetToRegionM']
        self.hn = self.hH.shape[0]
        self.hm = {k: read_png(os.path.join(hero, f'{k}.png'))[::-1].astype(np.float32) for k in
                   ('bedrock', 'talus', 'deposit', 'sand', 'wetness', 'salt', 'class', 'strata', 'flow')}
        self.scatter = dict(np.load(os.path.join(hero, 'scatter.npz')))

    def _w(self, X, Z):
        x0, z0, sz = self.hw['x0'], self.hw['z0'], self.hw['size']
        edge = np.minimum.reduce([X - x0, x0 + sz - X, Z - z0, z0 + sz - Z])
        return smoothstep(0.0, 40.0, edge), (Z - z0), (X - x0)

    def height(self, X, Z, detail=False):
        base = super().height(X, Z, detail)
        w, r, c = self._w(X, Z)
        if not (w > 0).any():
            return base
        hh = bicubic(self.hH, r, c)
        return base * (1 - w) + hh * w

    def mask(self, k, X, Z, nearest=False):
        base = super().mask(k, X, Z, nearest)
        w, r, c = self._w(X, Z)
        if not (w > 0).any():
            return base
        a = self.hm[k]
        if nearest:
            v = a[np.clip(np.round(r).astype(int), 0, self.hn - 1), np.clip(np.round(c).astype(int), 0, self.hn - 1)]
            return np.where(w > 0.5, v, base)
        return base * (1 - w) + bilinear(a, r, c) * w


ROCKS = os.path.expanduser('~/houdini-terrain/rocks')
BOULDERS = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'namaqualand_boulder_06']


def add_pebbles(R, cx, cz, radius, seed=11):
    """Desert pavement around the camera: pebbles 3 to 25 cm, several to a
    square metre close by, thinning with distance; on the floors only."""
    rng = np.random.default_rng(seed)
    n = 260000
    r = radius * np.sqrt(rng.random(n)) ** 1.6                  # denser near the camera
    t = rng.uniform(0, 2 * math.pi, n)
    X = (cx + r * np.cos(t)).astype(np.float32)
    Z = (cz + r * np.sin(t)).astype(np.float32)
    h = R.height(X, Z)
    e = 0.5
    sl = np.degrees(np.arctan(np.hypot(R.height(X + e, Z) - R.height(X - e, Z), R.height(X, Z + e) - R.height(X, Z - e)) / (2 * e)))
    keep = (sl < 22) & (R.mask('salt', X, Z) < 60) & (R.mask('bedrock', X, Z) < 150)
    X, Z, h = X[keep], Z[keep], h[keep]
    k = X.size
    s = 0.03 * (0.25 / 0.03) ** (rng.random(k) ** 3.0)
    sc = R.scatter
    add = dict(x=X, z=Z, s=s, y=h - 0.18 * s, yaw=rng.uniform(0, 360, k), tilt=rng.normal(0, 20, k), kind=rng.integers(0, 5, k))
    return {key: np.concatenate([sc[key], add[key]]) for key in add}


def rocks_lop(st, parent, R):
    """A USD PointInstancer of the hero tile's scatter: Poly Haven's scanned
    Namaqualand boulders (CC0), Z-up in their files, turned Y-up, each sunk a
    quarter of its own height into the ground."""
    import hou
    sc = R.scatter
    rng = np.random.default_rng(5)
    kind = np.where(sc['kind'] < 5, sc['kind'], rng.integers(0, 5, sc['kind'].size)).astype(np.int32)
    hou.session.tat_rocks = dict(sc, kind=kind)
    py = st.createNode('pythonscript', 'rocks')
    py.setInput(0, parent)
    py.parm('python').set(f"""
import hou, numpy as np
from pxr import Usd, UsdGeom, Gf, Vt, Sdf
stage = hou.pwd().editableStage()
sc = hou.session.tat_rocks
files = {[os.path.join(ROCKS, b, b + '.usdc') for b in BOULDERS]!r}
inst = UsdGeom.PointInstancer.Define(stage, '/rocks')
protos = []
ext, base_z, height = [], [], []
for k, f in enumerate(files):
    pp = stage.DefinePrim(f'/rocks/protos/p{{k}}', 'Xform')
    pp.GetReferences().AddReference(f)
    ps = Usd.Stage.Open(f)
    rng_ = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render']).ComputeWorldBound(ps.GetPseudoRoot()).ComputeAlignedRange()
    mn, mx = rng_.GetMin(), rng_.GetMax()
    ext.append(max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2])); base_z.append(mn[2]); height.append(mx[2] - mn[2])
    protos.append(pp.GetPath())
inst.CreatePrototypesRel().SetTargets(protos)
kind = sc['kind']
scale = sc['s'] / np.array(ext)[kind]
ground = sc['y'] + 0.18 * sc['s']
y = ground - np.array(base_z)[kind] * scale - 0.25 * np.array(height)[kind] * scale
pos = np.stack([sc['x'], y, -sc['z']], -1).astype(np.float32)
q0 = Gf.Rotation(Gf.Vec3d(1, 0, 0), -90)
orients = []
for yaw, tilt in zip(sc['yaw'], sc['tilt']):
    q = (q0 * Gf.Rotation(Gf.Vec3d(1, 0, 0), float(tilt)) * Gf.Rotation(Gf.Vec3d(0, 1, 0), float(yaw))).GetQuat()
    orients.append(Gf.Quath(q.GetReal(), Gf.Vec3h(q.GetImaginary())))
inst.CreatePositionsAttr(Vt.Vec3fArray.FromNumpy(pos))
inst.CreateOrientationsAttr(Vt.QuathArray(orients))
inst.CreateScalesAttr(Vt.Vec3fArray.FromNumpy(np.repeat(scale[:, None], 3, 1).astype(np.float32)))
inst.CreateProtoIndicesAttr(Vt.IntArray.FromNumpy(kind))
""")
    return py


# -------------------------------------------------------------- albedo
BED_TONES = np.array([  # linear albedo of sandstone beds, Tozeur and Matmata: buff, cream, tan, one rust
    (0.45, 0.37, 0.27), (0.50, 0.43, 0.33), (0.43, 0.34, 0.24), (0.40, 0.30, 0.21), (0.47, 0.39, 0.29),
    (0.44, 0.36, 0.26), (0.42, 0.33, 0.24), (0.49, 0.41, 0.31)], np.float32)


def albedo(R, X, Z, seed=1977):
    """Linear albedo (RGB) on world points X, Z (any shape), from the masks
    plus detail the 6 m masks can't hold."""
    h = R.height(X, Z)
    detail = fbm(X, Z, 30, 4, seed + 1)
    bed = R.mask('strata', X, Z, nearest=True).astype(np.int64)
    rng = np.random.default_rng(seed)
    tones = BED_TONES[rng.integers(0, len(BED_TONES), 256)]
    tone = tones[bed % 256]
    # fine lamination inside the beds: thin bands, warped, ±10 %
    lam = 1 + 0.10 * np.sin(2 * math.pi * (h + 3 * fbm(X, Z, 200, 3, seed + 2)) / 2.7)[..., None]
    rock = tone * lam * (1 + 0.12 * detail[..., None])
    # gravel: dark varnished clasts on paler fines
    speck = fbm(X, Z, 4, 3, seed + 3)
    reg = np.stack([0.30 + 0.06 * speck, 0.23 + 0.05 * speck, 0.16 + 0.04 * speck], -1) * (1 + 0.15 * fbm(X, Z, 400, 3, seed + 4)[..., None])
    talus = (tone * 0.85 + reg * 0.15) * (1 + 0.25 * fbm(X, Z, 3, 2, seed + 5)[..., None])
    sand = np.array((0.52, 0.38, 0.25), np.float32) * (1 + 0.08 * fbm(X, Z, 600, 3, seed + 6)[..., None])
    alluv = np.array((0.46, 0.37, 0.27), np.float32) * (1 + 0.1 * detail[..., None])
    crust = np.clip(fbm(X, Z, 6, 3, seed + 7, kind='ridged'), 0, 1)
    salt = np.array((0.76, 0.73, 0.69), np.float32) * (1 - 0.18 * smoothstep(0.75, 0.95, crust))[..., None]

    w = lambda k, s=255.0: np.clip(R.mask(k, X, Z) / s, 0, 1)[..., None]
    br, ta, de = w('bedrock'), w('talus'), w('deposit')
    sd = smoothstep(0.5, 4.0, R.mask('sand', X, Z) * 0.25)[..., None]
    col = reg
    col = col * (1 - de) + alluv * de
    col = col * (1 - br) + rock * br
    col = col * (1 - ta) + talus * ta
    col = col * (1 - sd) + sand * sd
    wet = w('wetness')
    col = col * (1 - 0.45 * wet)
    sl = w('salt')
    col = col * (1 - sl) + salt * sl
    return np.clip(col, 0.02, 0.85).astype(np.float32)


def write_texture(path, rgb_linear):
    srgb = np.where(rgb_linear <= 0.0031308, rgb_linear * 12.92, 1.055 * np.power(np.clip(rgb_linear, 0, 1), 1 / 2.4) - 0.055)
    from PIL import Image
    Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)


# -------------------------------------------------------- rock material
def strata_lut(R, outdir):
    """A colour strip by elevation: each bed its own tone (hard beds paler and
    cleaner, soft beds redder and darker), thin laminations inside them."""
    beds = R.meta['beds']
    y0, y1 = -20.0, float(R.H.max()) + 40
    n = 4096
    y = np.linspace(y0, y1, n)
    rng = np.random.default_rng(7)
    tones = BED_TONES[rng.integers(0, len(BED_TONES), len(beds) + 1)]
    col = np.tile(np.array(BED_TONES[0]), (n, 1)).astype(np.float32)
    for b in beds:
        m = (y >= b['bottomM']) & (y < b['topM'])
        t = tones[b['index'] % len(tones)].copy()
        if b['kind'] == 'hard':
            t = t * 1.08 + 0.02
        else:
            t = t * np.array([1.0, 0.95, 0.9]) * 0.94
        col[m] = t
    lam = 1 + 0.06 * np.sin(2 * math.pi * y / 1.7) + 0.035 * np.sin(2 * math.pi * y / 0.6 + 1.3)
    col = np.clip(col * lam[:, None], 0.03, 0.8)
    col = col / col.mean(axis=0, keepdims=True)                  # a tint around 1: the bed's tone over the scan's own
    col = 1 + (col - 1) * 0.6
    img = np.repeat((col / 2)[::-1][:, None, :], 16, axis=1)     # stored at half; row 0 is the top (v = 1)
    path = os.path.join(outdir, 'strata_lut.png')
    write_texture(path, img)
    return path, y0, y1


SCANS = os.path.expanduser('~/houdini-terrain/textures')   # Poly Haven, CC0 (see README: credits)


def scan(name, kind):
    return os.path.join(SCANS, name, {'diff': 'diff.jpg', 'disp': 'disp.jpg', 'rough': 'rough.jpg'}[kind])


def bake_masks(R, x0, z0, size, n, outdir, tag):
    """Two RGBA data textures over a square: (sand, deposit, salt, wet) and
    (bedrock, talus, macro, 0). Row 0 is the north edge (uv v = 1)."""
    ax = x0 + (np.arange(n) + 0.5) * (size / n)
    az = z0 + (np.arange(n) + 0.5) * (size / n)
    X, Z = np.meshgrid(ax.astype(np.float32), az.astype(np.float32))
    g = lambda k, sc=255.0: np.clip(R.mask(k, X, Z) / sc, 0, 1)
    sand = smoothstep(0.5, 4.0, R.mask('sand', X, Z) * 0.25)
    macro = 0.5 + 0.5 * np.clip(0.6 * fbm(X, Z, 900, 3, 91) + 0.4 * fbm(X, Z, 120, 3, 92), -1, 1)
    from PIL import Image
    paths = []
    for k, chans in enumerate(((sand, g('deposit'), g('salt'), g('wetness')), (g('bedrock'), g('talus'), macro, np.zeros_like(macro)))):
        img = (np.stack(chans, -1)[::-1] * 255 + 0.5).astype(np.uint8)
        path = os.path.join(outdir, f'{tag}_masks{k + 1}.png')
        Image.fromarray(img, 'RGBA').save(path)
        paths.append(path)
    return paths


def scan_material(lib, name, masks, lut, y0, y1, displace):
    """Only scanned surfaces (Poly Haven, CC0), blended by the bake's masks:
      walls     cliff_side (layered sandstone), triplanar, tinted per bed by the strata strip;
      rock tops rock_06 (varnished caprock);
      reg       gravelly_sand; washes and fans sandy_gravel_02; sand dense_sand;
      the chott dry_ground_01's crust, bleached to salt; its margin darkened wet.
    True displacement from the scans' own height maps."""
    def node(t, nm, **parms):
        n = lib.createNode(t, nm)
        for k, v in parms.items():
            n.parm(k).set(v)
        return n

    def wire(n, **inputs):
        for k, (src, out) in inputs.items():
            n.setNamedInput(k, src, out)
        return n

    pos = node('mtlxposition', name + '_P', space='world')
    nrm = node('mtlxnormal', name + '_N', space='world')
    ny = wire(node('mtlxextract', name + '_Ny', signature='vector3', index=1), **{'in': (nrm, 'out')})
    py = wire(node('mtlxextract', name + '_Py', signature='vector3', index=1), **{'in': (pos, 'out')})
    px = wire(node('mtlxextract', name + '_Px', signature='vector3', index=0), **{'in': (pos, 'out')})
    pz = wire(node('mtlxextract', name + '_Pz', signature='vector3', index=2), **{'in': (pos, 'out')})

    # the masks, by the mesh's uv
    def mimg(k, path):
        return node('mtlximage', f'{name}_m{k}', signature='vector4', file=path)
    m1, m2 = mimg(1, masks[0]), mimg(2, masks[1])
    def ch(src, i, nm):
        return wire(node('mtlxextract', f'{name}_{nm}', signature='vector4', index=i), **{'in': (src, 'out')})
    sand, depo, salt, wet = ch(m1, 0, 'sand'), ch(m1, 1, 'depo'), ch(m1, 2, 'salt'), ch(m1, 3, 'wet')
    brock, talus, macro = ch(m2, 0, 'brock'), ch(m2, 1, 'talus'), ch(m2, 2, 'macro')

    # rock: triplanar scans at two scales (7 m and 17 m a tile), mixed by noise so no tile repeats
    nzp = wire(node('mtlxmultiply', name + '_nzp', signature='vector3FA', in2=1 / 23.0), in1=(pos, 'out'))
    nz = wire(node('mtlxfractal3d', name + '_nz', signature='default', amplitude=1.0, octaves=3), position=(nzp, 'out'))
    nmix = wire(node('mtlxsmoothstep', name + '_nmix', signature='default', low=-0.25, high=0.25), **{'in': (nz, 'out')})
    def tri(sig, kind, nm):
        outs = []
        for tile, off in ((7.0, 0.0), (17.0, 0.37)):
            pp = wire(node('mtlxmultiply', f'{name}_{nm}P{int(tile)}', signature='vector3FA', in2=1 / tile), in1=(pos, 'out'))
            po = node('mtlxadd', f'{name}_{nm}O{int(tile)}', signature='vector3')
            for c in 'xyz':
                pn = po.parm(f'in2_vector3{c}') or po.parm(f'in2{c}')
                if pn: pn.set(off)
            wire(po, in1=(pp, 'out'))
            t = node('mtlxtriplanarprojection', f'{name}_{nm}{int(tile)}', signature=sig, filex=scan('cliff_side', kind), filey=scan('rock_06', kind), filez=scan('cliff_side', kind), upaxis=1, blend=0.35)
            outs.append(wire(t, position=(po, 'out'), normal=(nrm, 'out')))
        return wire(node('mtlxmix', f'{name}_{nm}', signature='color3' if sig == 'color3' else 'default'), fg=(outs[0], 'out'), bg=(outs[1], 'out'), mix=(nmix, 'out'))
    rock_raw = tri('color3', 'diff', 'rockC')
    # the scans run warmer than Tozeur's sandstone: pull them three-tenths toward their own grey
    rlum = wire(node('mtlxluminance', name + '_rlum', signature='color3'), **{'in': (rock_raw, 'out')})
    rock_c = wire(node('mtlxmix', name + '_rdesat', signature='color3', mix=0.7), fg=(rock_raw, 'out'), bg=(rlum, 'out'))
    # the bed's tone from the strata strip (stored at half, so x2)
    yv = wire(node('mtlxmultiply', name + '_yv', signature='default', in2=1.0 / (y1 - y0)), in1=(py, 'out'))
    yv2 = wire(node('mtlxadd', name + '_yv2', signature='default', in2=-y0 / (y1 - y0)), in1=(yv, 'out'))
    half = node('mtlxconstant', name + '_half', signature='default', value=0.5)
    tc = wire(node('mtlxcombine2', name + '_tc', signature='vector2'), in1=(half, 'out'), in2=(yv2, 'out'))
    tint = wire(node('mtlximage', name + '_lut', signature='color3', file=lut), texcoord=(tc, 'out'))
    tint2 = wire(node('mtlxmultiply', name + '_tint2', signature='color3FA', in2=2.0), in1=(tint, 'out'))
    rock = wire(node('mtlxmultiply', name + '_rock', signature='color3'), in1=(rock_c, 'out'), in2=(tint2, 'out'))

    # ground: top-down scans
    def top(asset, tile, nm, sig='color3', kind='diff'):
        u = wire(node('mtlxmultiply', f'{name}_{nm}u', signature='default', in2=1 / tile), in1=(px, 'out'))
        v = wire(node('mtlxmultiply', f'{name}_{nm}v', signature='default', in2=-1 / tile), in1=(pz, 'out'))
        t = wire(node('mtlxcombine2', f'{name}_{nm}tc', signature='vector2'), in1=(u, 'out'), in2=(v, 'out'))
        return wire(node('mtlximage', f'{name}_{nm}', signature=sig, file=scan(asset, kind)), texcoord=(t, 'out'))
    gravel = top('gravelly_sand', 3.0, 'gravel')
    wash = top('sandy_gravel_02', 3.0, 'wash')
    sandc = top('dense_sand', 4.0, 'sandc')
    crust = top('dry_ground_01', 12.0, 'crust')
    saltc = wire(node('mtlxmultiply', name + '_saltc', signature='color3'), in1=(crust, 'out'))
    for c, val in zip('rgb', (2.05, 2.0, 1.95)):
        saltc.parm(f'in2_color3{c}').set(val)

    def mix(fg, bg, m, nm, sig='color3'):
        return wire(node('mtlxmix', f'{name}_{nm}', signature=sig), fg=(fg, 'out'), bg=(bg, 'out'), mix=(m, 'out'))
    g1 = mix(wash, gravel, depo, 'g1')
    g2 = mix(sandc, g1, sand, 'g2')
    g3 = mix(saltc, g2, salt, 'g3')
    dampk = wire(node('mtlxmultiply', name + '_dampk', signature='default', in2=-0.45), in1=(wet, 'out'))
    damp1 = wire(node('mtlxadd', name + '_damp1', signature='default', in2=1.0), in1=(dampk, 'out'))
    g3l = wire(node('mtlxluminance', name + '_g3l', signature='color3'), **{'in': (g3, 'out')})
    g3d = wire(node('mtlxmix', name + '_g3d', signature='color3', mix=0.65), fg=(g3, 'out'), bg=(g3l, 'out'))   # the scans run warmer than Tunisia's ground
    ground = wire(node('mtlxmultiply', name + '_ground', signature='color3FA'), in1=(g3d, 'out'), in2=(damp1, 'out'))
    talus_c = mix(rock, ground, talus, 'talusc')

    # rock wherever the bake says bare rock, and on every steep face
    flat = wire(node('mtlxsmoothstep', name + '_flat', signature='default', low=0.55, high=0.8), **{'in': (ny, 'out')})
    steepk = wire(node('mtlxmultiply', name + '_steepk', signature='default', in2=-1.0), in1=(flat, 'out'))
    steep = wire(node('mtlxadd', name + '_steep', signature='default', in2=1.0), in1=(steepk, 'out'))
    rockw = wire(node('mtlxmax', name + '_rockw', signature='default'), in1=(brock, 'out'), in2=(steep, 'out'))
    col = mix(rock, talus_c, rockw, 'col')
    mac = wire(node('mtlxmultiply', name + '_mac', signature='default', in2=0.3), in1=(macro, 'out'))
    mac1 = wire(node('mtlxadd', name + '_mac1', signature='default', in2=0.85), in1=(mac, 'out'))
    base = wire(node('mtlxmultiply', name + '_base', signature='color3FA'), in1=(col, 'out'), in2=(mac1, 'out'))

    rough_g = mix(node('mtlxconstant', name + '_r_salt', signature='default', value=0.62), node('mtlxconstant', name + '_r_gr', signature='default', value=0.9), salt, 'rg', 'default')
    rough_w = mix(node('mtlxconstant', name + '_r_wet', signature='default', value=0.45), rough_g, wet, 'rw', 'default')
    rough = mix(node('mtlxconstant', name + '_r_rock', signature='default', value=0.8), rough_w, rockw, 'rough', 'default')
    surf = node('mtlxstandard_surface', name + '_surf', base=1.0, specular=0.3)
    wire(surf, base_color=(base, 'out'), specular_roughness=(rough, 'out'))
    mat = node('mtlxsurfacematerial', name)
    wire(mat, surfaceshader=(surf, 'out'))
    if displace:
        rock_d = tri('default', 'disp', 'rockD')
        gr_d = top('gravelly_sand', 3.0, 'grD', 'default', 'disp')
        cr_d = top('dry_ground_01', 12.0, 'crD', 'default', 'disp')
        def centred(src, amp, nm):     # each relief about its own middle: the surface neither rises nor sinks on average
            m_ = wire(node('mtlxmultiply', f'{name}_{nm}', signature='default', in2=amp), in1=(src, 'out'))
            return wire(node('mtlxadd', f'{name}_{nm}c', signature='default', in2=-amp / 2), in1=(m_, 'out'))
        rd = centred(rock_d, 1.1, 'rd')       # rock relief, metres
        gd = centred(gr_d, 0.06, 'gd')        # gravel
        cd = centred(cr_d, 0.05, 'cd')        # crust ridges
        gdd = mix(cd, gd, salt, 'gdd', 'default')
        dd0 = mix(rd, gdd, rockw, 'dd', 'default')
        disp = wire(node('mtlxdisplacement', name + '_disp', signature='default', scale=1.0), displacement=(dd0, 'out'))
        wire(mat, displacementshader=(disp, 'out'))
    return mat


# ---------------------------------------------------------------- scene
def mesh_node(geo, R, x0, z0, size, step, drop, name, tex, uvframe=None):
    """A grid over [x0, x0+size] x [z0, z0+size] (region frame) every `step`
    metres, heights from the bake, uv over its own texture. Houdini frame:
    x east, y up, z south (-north)."""
    import hou
    n = int(round(size / step)) + 1
    g = geo.createNode('grid', name)
    g.parm('type').set('poly')
    g.parm('orient').set('zx')
    g.parm('sizex').set(size)
    g.parm('sizey').set(size)
    g.parm('rows').set(n)
    g.parm('cols').set(n)
    g.parm('tx').set(x0 + size / 2)
    g.parm('tz').set(-(z0 + size / 2))
    py = geo.createNode('python', name + '_shape')
    py.setInput(0, g)
    ux0, uz0, usize = uvframe or (x0, z0, size)
    hou.session.__dict__.setdefault('tat_mesh', {})[name] = (R, ux0, uz0, usize, drop)
    py.parm('python').set(
        "import hou, numpy as np\n"
        f"R, x0, z0, size, drop = hou.session.tat_mesh['{name}']\n"
        "g = hou.pwd().geometry()\n"
        "P = np.frombuffer(g.pointFloatAttribValuesAsString('P'), np.float32).reshape(-1, 3).copy()\n"
        "X, Z = P[:, 0], -P[:, 2]\n"
        "P[:, 1] = R.height(X, Z, detail=(drop < 1.0)) - drop\n"
        "g.setPointFloatAttribValuesFromString('P', P.astype(np.float32).tobytes())\n"
        "uv = np.zeros_like(P)\n"
        "uv[:, 0] = (X - x0) / size\n"
        "uv[:, 1] = (Z - z0) / size\n"
        "g.addAttrib(hou.attribType.Point, 'uv', (0.0, 0.0, 0.0))\n"
        "g.setPointFloatAttribValuesFromString('uv', uv.astype(np.float32).tobytes())\n")
    nrm = geo.createNode('normal', name + '_N')
    nrm.setInput(0, py)
    if nrm.parm('cuspangle'):
        nrm.parm('cuspangle').set(180)                      # smooth: no facets at the cliffs
    out = geo.createNode('null', name.upper())
    out.setInput(0, nrm)
    return out


def build(R, a, outdir):
    import hou
    cx, cz, cup = [float(v) for v in a.cam.split(',')]
    lx, lz, lup = [float(v) for v in a.look.split(',')]
    cy = float(R.height(np.array([cx]), np.array([cz]))[0]) + cup
    ly = float(R.height(np.array([lx]), np.array([lz]))[0]) + lup

    # the near window around the view, the far land under it all
    win = a.window
    mx, mz = (cx + lx) / 2, (cz + lz) / 2
    x0 = float(np.clip(mx - win / 2, -R.half, R.half - win))
    z0 = float(np.clip(mz - win / 2, -R.half, R.half - win))
    near_step = 2.0
    if isinstance(R, HeroRegion):
        x0, z0, win, near_step = R.hw['x0'], R.hw['z0'], R.hw['size'], 1.0
        mx, mz = x0 + win / 2, z0 + win / 2
    t0 = time.time()
    near_masks = bake_masks(R, x0, z0, win, a.tex, outdir, a.name + '_near')
    far_masks = bake_masks(R, -R.half, -R.half, R.size, 4096, outdir, a.name + '_far')
    near_tex = far_tex = None
    HY_LOG(f"mask textures in {time.time() - t0:.0f}s")

    obj = hou.node('/obj')
    geo = obj.createNode('geo', 'land')
    near = mesh_node(geo, R, x0, z0, win, near_step, 0.0, 'near', near_tex)
    mw = min(3 * win, R.size)
    mx0 = float(np.clip(mx - mw / 2, -R.half, R.half - mw))
    mz0 = float(np.clip(mz - mw / 2, -R.half, R.half - mw))
    mid = mesh_node(geo, R, mx0, mz0, mw, R.cell, 1.2, 'mid', far_tex, uvframe=(-R.half, -R.half, R.size))
    far = mesh_node(geo, R, -R.half, -R.half, R.size, R.cell * 4, 3.0, 'far', far_tex)

    st = hou.node('/stage')
    imp_n = st.createNode('sopimport', 'near')
    imp_n.parm('soppath').set(near.path())
    imp_n.parm('primpath').set('/land/near')
    imp_m = st.createNode('sopimport', 'mid')
    imp_m.parm('soppath').set(mid.path())
    imp_m.setInput(0, imp_n)
    imp_f = st.createNode('sopimport', 'far')
    imp_f.parm('soppath').set(far.path())
    imp_f.parm('primpath').set('/land/far')
    imp_f.setInput(0, imp_m)

    last = imp_f
    if isinstance(R, HeroRegion) and not a.norocks:
        R.scatter = add_pebbles(R, cx, cz, 150.0)
        last = rocks_lop(st, imp_f, R)
    lib = st.createNode('materiallibrary', 'mats')
    lib.setInput(0, last)
    lut, y0, y1 = strata_lut(R, outdir)
    scan_material(lib, 'near_mat', near_masks, lut, y0, y1, displace=not a.nodisp)
    scan_material(lib, 'far_mat', far_masks, lut, y0, y1, displace=False)
    lib.parm('fillmaterials').pressButton() if lib.parm('fillmaterials') else None
    asg = st.createNode('assignmaterial', 'assign')
    asg.setInput(0, lib)
    asg.parm('nummaterials').set(3) if asg.parm('nummaterials') else None
    for k, (prim, mat) in enumerate((('/near', '/materials/near_mat'), ('/mid', '/materials/far_mat'), ('/far', '/materials/far_mat')), 1):
        asg.parm(f'primpattern{k}').set(prim)
        asg.parm(f'matspecpath{k}').set(mat)

    # the sky, the air and the first sun
    az_, alt = [float(v) for v in a.sun.split(',')]
    sky = st.createNode('karmaphysicalsky', 'sky')
    sky.setInput(0, asg)
    sky.parm('skymode').set('1')
    sky.parm('solar_altitude').set(alt)
    sky.parm('solar_azimuth').set(az_)
    sky.parm('angle').set(0.53)
    # dusty desert air, about 20 km visibility (Koschmieder: 3.912 / 20 km)
    sky.parm('miescatterscale').set(a.mie)
    sky.parm('mieabsorpscale').set(a.mie * 0.11)
    sky.parm('miedist').set(2.0)
    sky.parm('mieabsorpcolr').set(0.6); sky.parm('mieabsorpcolg').set(0.9); sky.parm('mieabsorpcolb').set(1.5)
    sky.parm('xn__primvarsmiephase_61a').set(0.75)
    for c, v in zip('rgb', (0.35, 0.35, 0.35)):
        sky.parm(f'xn__primvarsgroundalbedo_p8a{c}').set(v)

    # the second sun: dimmer, warmer, a few degrees off
    sun2 = st.createNode('distantlight::2.0', 'sun2')
    sun2.setInput(0, sky)
    a2 = math.radians(az_ - 4.5)
    e2 = math.radians(alt + 1.2)
    sun2.parm('rx').set(-math.degrees(e2))
    sun2.parm('ry').set(180 - math.degrees(a2))
    sun2.parm('xn__inputsangle_zta').set(0.7)
    sun2.parm('xn__inputsintensity_i0a').set(0.15)
    sun2.parm('xn__inputsenableColorTemperature_omb').set(1)
    sun2.parm('xn__inputscolorTemperature_wcb').set(4300)

    cam = st.createNode('camera', 'cam')
    cam.setInput(0, sun2)
    cam.parm('tx').set(cx); cam.parm('ty').set(cy); cam.parm('tz').set(-cz)
    cam.parm('lookatenable').set(1)
    cam.parm('lookatpositionx').set(lx); cam.parm('lookatpositiony').set(ly); cam.parm('lookatpositionz').set(-lz)
    cam.parm('focalLength').set(a.focal)
    cam.parm('horizontalAperture').set(36.0)
    cam.parm('clippingRange1').set(0.5)
    cam.parm('clippingRange2').set(80000)
    cam.parm('exposure').set(a.exposure)
    w, h = [int(v) for v in a.res.split('x')]
    cam.parm('verticalAperture').set(36.0 * h / w)

    k = st.createNode('karma', 'render')
    k.setInput(0, cam)
    exr = os.path.join(outdir, f'{a.name}.exr')
    k.parm('picture').set(exr)
    k.parm('camera').set('/cameras/cam')
    k.parm('resolutionx').set(w)
    k.parm('resolutiony').set(h)
    k.parm('samplesperpixel').set(a.spp)
    k.parm('diffuselimit').set(3)
    k.parm('volumelimit').set(2)
    k.parm('colorlimit').set(1000)
    if a.engine and k.parm('engine') is not None:
        k.parm('engine').set(a.engine)                       # 'xpu' on a GPU machine (the desktop's 5090)
    if k.parm('denoiser') is not None and a.denoise:
        k.parm('denoiser').set(a.denoise)
    HY_LOG(f"scene built: cam ({cx:.0f}, {cy:.0f}, {cz:.0f}) -> ({lx:.0f}, {ly:.0f}, {lz:.0f}), sun {az_}/{alt}")
    hou.hipFile.save(os.path.join(outdir, f'{a.name}.hip'))
    return k, exr, sun2, sky


def tonemap(exr, jpg, grade=True):
    import OpenImageIO as oiio
    import PyOpenColorIO as ocio
    img = oiio.ImageBuf(exr)
    px = img.get_pixels(oiio.FLOAT)[..., :3].copy()
    cfg = ocio.GetCurrentConfig()
    display = 'sRGB - Display'
    views = list(cfg.getViews(display))
    view = next((v for v in views if 'ACES 2.0' in v and 'SDR' in v), views[0])
    # Karma renders in the config's scene_linear, which is linear Rec.709 in Houdini 22 (the EXR says so too).
    # Read as ACEScg, its colours came out far more saturated than they were lit: orange rock, a deep blue sky.
    proc = cfg.getProcessor(ocio.DisplayViewTransform(src='scene_linear', display=display, view=view)).getDefaultCPUProcessor()
    luma = np.array([0.2126, 0.7152, 0.0722], np.float32)
    lum = px @ luma
    key = float(np.exp(np.mean(np.log(lum + 1e-4))))
    px = px * (0.20 / max(key, 1e-5))                      # auto exposure: the log-average on middle grey, as an eye adapts
    if grade:
        lum = px @ luma
        px = lum[..., None] + (px - lum[..., None]) * 0.84          # less saturation: dusty desert air
        px = px * np.array([1.0, 1.0, 0.985], np.float32)         # barely warm: the suns already are
    flat = np.ascontiguousarray(px.reshape(-1, 3), np.float32)
    proc.applyRGB(flat)
    out = np.clip(flat.reshape(px.shape), 0, 1)
    from PIL import Image
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(jpg, quality=92)
    return view


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('region')
    ap.add_argument('--name', required=True)
    ap.add_argument('--cam', required=True)
    ap.add_argument('--look', required=True)
    ap.add_argument('--focal', type=float, default=35)
    ap.add_argument('--sun', default='235,24')
    ap.add_argument('--res', default='1920x1080')
    ap.add_argument('--spp', type=int, default=128)
    ap.add_argument('--window', type=float, default=3000)
    ap.add_argument('--tex', type=int, default=4096)
    ap.add_argument('--mie', type=float, default=1.7e-4)
    ap.add_argument('--exposure', type=float, default=0.0)
    ap.add_argument('--out', default=None)
    ap.add_argument('--denoise', default='oidn')
    ap.add_argument('--nodisp', action='store_true')
    ap.add_argument('--hero', default=None)
    ap.add_argument('--norocks', action='store_true')
    ap.add_argument('--engine', default=None, help='cpu or xpu (Karma XPU: GPU)')
    a = ap.parse_args()
    outdir = a.out or os.path.join(a.region, 'views')
    os.makedirs(outdir, exist_ok=True)
    R = HeroRegion(a.region, a.hero) if a.hero else Region(a.region)
    k, exr, *_ = build(R, a, outdir)
    t0 = time.time()
    k.parm('execute').pressButton()
    HY_LOG(f"Karma render in {time.time() - t0:.0f}s -> {exr}")
    jpg = exr[:-4] + '.jpg'
    view = tonemap(exr, jpg)
    HY_LOG(f"{jpg} ({view})")


if __name__ == '__main__':
    main()
