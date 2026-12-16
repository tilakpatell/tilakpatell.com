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
    img = np.repeat(col[::-1][:, None, :], 16, axis=1)          # row 0 is the top (v = 1)
    path = os.path.join(outdir, 'strata_lut.png')
    write_texture(path, img)
    return path, y0, y1


def rock_material(lib, name, top_tex, lut, y0, y1):
    """Standard surface: the top-down albedo on flat ground; on walls the
    strata strip by world height (bedding warped a little), streaked with
    desert varnish, broken up by a fine fractal."""
    def node(t, nm, **parms):
        n = lib.createNode(t, nm)
        for k, v in parms.items():
            n.parm(k).set(v)
        return n

    pos = node('mtlxposition', name + '_P', space='world')
    nrm = node('mtlxnormal', name + '_N', space='world')
    py = node('mtlxextract', name + '_Py', signature='vector3', index=1)
    py.setNamedInput('in', pos, 'out')
    ny = node('mtlxextract', name + '_Ny', signature='vector3', index=1)
    ny.setNamedInput('in', nrm, 'out')
    # bedding warp: +-2.5 m over tens of metres
    wpos = node('mtlxmultiply', name + '_wpos', signature='vector3FA', in2=0.02)
    wpos.setNamedInput('in1', pos, 'out')
    warp = node('mtlxfractal3d', name + '_warp', signature='default', amplitude=2.5, octaves=3)
    warp.setNamedInput('position', wpos, 'out')
    yw = node('mtlxadd', name + '_yw', signature='default')
    yw.setNamedInput('in1', py, 'out'); yw.setNamedInput('in2', warp, 'out')
    v = node('mtlxmultiply', name + '_v', signature='default', in2=1.0 / (y1 - y0))
    v.setNamedInput('in1', yw, 'out')
    v2 = node('mtlxadd', name + '_v2', signature='default', in2=-y0 / (y1 - y0))
    v2.setNamedInput('in1', v, 'out')
    half = node('mtlxconstant', name + '_half', signature='default', value=0.5)
    tc = node('mtlxcombine2', name + '_tc', signature='vector2')
    tc.setNamedInput('in1', half, 'out')
    tc.setNamedInput('in2', v2, 'out')
    band = node('mtlximage', name + '_lut', signature='color3', file=lut)
    band.setNamedInput('texcoord', tc, 'out')
    top = node('mtlximage', name + '_top', signature='color3', file=top_tex)
    # desert varnish: noise across the wall only, so it streaks down it
    spos = node('mtlxmultiply', name + '_spos', signature='vector3')
    spos.parm('in2_vector3x').set(0.35) if spos.parm('in2_vector3x') else None
    for c, val in zip('xyz', (0.35, 0.004, 0.35)):
        pn = spos.parm(f'in2_vector3{c}') or spos.parm(f'in2{c}')
        if pn: pn.set(val)
    spos.setNamedInput('in1', pos, 'out')
    streak = node('mtlxfractal3d', name + '_streak', signature='default', amplitude=1.0, octaves=4)
    streak.setNamedInput('position', spos, 'out')
    dark = node('mtlxsmoothstep', name + '_dark', signature='default', low=0.0, high=0.6)
    dark.setNamedInput('in', streak, 'out')
    varn = node('mtlxmix', name + '_varn', signature='color3')
    varn.setNamedInput('bg', band, 'out')
    varn_c = node('mtlxmultiply', name + '_varnc', signature='color3FA', in2=0.55)
    varn_c.setNamedInput('in1', band, 'out')
    varn.setNamedInput('fg', varn_c, 'out')
    dk = node('mtlxmultiply', name + '_dk', signature='default', in2=0.7)
    dk.setNamedInput('in1', dark, 'out')
    varn.setNamedInput('mix', dk, 'out')
    flat = node('mtlxsmoothstep', name + '_flat', signature='default', low=0.55, high=0.85)
    flat.setNamedInput('in', ny, 'out')
    base = node('mtlxmix', name + '_base', signature='color3')
    base.setNamedInput('fg', top, 'out'); base.setNamedInput('bg', varn, 'out'); base.setNamedInput('mix', flat, 'out')
    # fine breakup, 0.85 .. 1.15
    fpos = node('mtlxmultiply', name + '_fpos', signature='vector3FA', in2=0.6)
    fpos.setNamedInput('in1', pos, 'out')
    fine = node('mtlxfractal3d', name + '_fine', signature='default', amplitude=0.15, octaves=4)
    fine.setNamedInput('position', fpos, 'out')
    fine1 = node('mtlxadd', name + '_fine1', signature='default', in2=1.0)
    fine1.setNamedInput('in1', fine, 'out')
    col = node('mtlxmultiply', name + '_col', signature='color3FA')
    col.setNamedInput('in1', base, 'out'); col.setNamedInput('in2', fine1, 'out')
    surf = node('mtlxstandard_surface', name, base=1.0, specular=0.25, specular_roughness=0.85)
    surf.setNamedInput('base_color', col, 'out')
    return surf


# ---------------------------------------------------------------- scene
def mesh_node(geo, R, x0, z0, size, step, drop, name, tex):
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
    hou.session.__dict__.setdefault('tat_mesh', {})[name] = (R, x0, z0, size, drop)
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
    t0 = time.time()
    tn = a.tex
    ax = x0 + (np.arange(tn) + 0.5) * (win / tn)
    az = z0 + (np.arange(tn) + 0.5) * (win / tn)
    XX, ZZ = np.meshgrid(ax.astype(np.float32), az.astype(np.float32))
    near_tex = os.path.join(outdir, f'{a.name}_near_albedo.png')
    write_texture(near_tex, albedo(R, XX, ZZ)[::-1])           # image row 0 is north (uv v = 1)
    del XX, ZZ
    fn = 4096
    ax = -R.half + (np.arange(fn) + 0.5) * (R.size / fn)
    XX, ZZ = np.meshgrid(ax.astype(np.float32), ax.astype(np.float32))
    far_tex = os.path.join(outdir, f'{a.name}_far_albedo.png')
    write_texture(far_tex, albedo(R, XX, ZZ)[::-1])
    del XX, ZZ
    HY_LOG(f"albedo textures in {time.time() - t0:.0f}s")

    obj = hou.node('/obj')
    geo = obj.createNode('geo', 'land')
    near = mesh_node(geo, R, x0, z0, win, 2.0, 0.0, 'near', near_tex)
    mw = min(3 * win, R.size)
    mx0 = float(np.clip(mx - mw / 2, -R.half, R.half - mw))
    mz0 = float(np.clip(mz - mw / 2, -R.half, R.half - mw))
    mid = mesh_node(geo, R, mx0, mz0, mw, R.cell, 1.2, 'mid', far_tex)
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

    lib = st.createNode('materiallibrary', 'mats')
    lib.setInput(0, imp_f)
    lut, y0, y1 = strata_lut(R, outdir)
    for nm, tex in (('near_mat', near_tex), ('far_mat', far_tex)):
        rock_material(lib, nm, tex, lut, y0, y1)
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
    proc = cfg.getProcessor(ocio.DisplayViewTransform(src='ACEScg', display=display, view=view)).getDefaultCPUProcessor()
    lum = px @ np.array([0.2722, 0.6741, 0.0537], np.float32)
    key = float(np.exp(np.mean(np.log(lum + 1e-4))))
    px = px * (0.20 / max(key, 1e-5))                      # auto exposure: the log-average on middle grey, as an eye adapts
    if grade:
        lum = px @ np.array([0.2722, 0.6741, 0.0537], np.float32)
        px = lum[..., None] + (px - lum[..., None]) * 0.92          # a touch less saturation
        px = px * np.array([1.02, 1.0, 0.96], np.float32)          # warm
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
    a = ap.parse_args()
    outdir = a.out or os.path.join(a.region, 'views')
    os.makedirs(outdir, exist_ok=True)
    R = Region(a.region)
    k, exr, *_ = build(R, a, outdir)
    t0 = time.time()
    k.parm('execute').pressButton()
    HY_LOG(f"Karma render in {time.time() - t0:.0f}s -> {exr}")
    jpg = exr[:-4] + '.jpg'
    view = tonemap(exr, jpg)
    HY_LOG(f"{jpg} ({view})")


if __name__ == '__main__':
    main()
