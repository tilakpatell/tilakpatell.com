"""The look of a Mos Eisley house: hand-laid plaster over stone rubble, from scans.

One MaterialX Standard Surface for each house, written with pxr, read by Karma.
Textures are laid by the house's own object-space position (metres, near its own
origin), in three directions blended by the normal, so curved domes and leaning
walls carry no seams and no stretch.

  plaster   beige_wall_001 (Poly Haven, CC0, 3 x 3 m): the scan's colour, brought by a per-channel
            gain to the chroma measured on the film's Ajim house (recipes/tatooine/town.json);
            clay_plaster (CC0, 2 x 2 m) adds its trowel marks and cracks, as relief and light and dark
  patches   clay_plaster's own colour, brought to the ochre of the Ajim house's dome: older plaster
            showing where the newer coat has gone, 3 to 5 mm proud
  stone     coral_fort_wall_01 (CC0, 1.36 x 1.36 m): rubble in lime, where the plaster has come off;
            the break is a step of 2 to 4 cm with a sharp rim
  stain     plastered_stone_wall (CC0, 2.5 m, laid at 7 m): only its light and dark, for blotches
  dirt      from the geometry (make_houses.py): streaks under every top and sill, the band at the
            foot, the polish round doors, and where the edges break

The house's offset into every scan and its tone come from its name, so no two
houses show the same part of a scan or the same colour.
"""
import json
import math
import os

from pxr import Gf, Sdf, UsdShade

SCANS = r'C:/Users/tilak/tatooine-master/town/scans'
LUMA = (0.2126, 0.7152, 0.0722)

# measured from the files (work/stats.py): mean linear colour, luminance, displacement median
SCAN = {
    'clay_plaster': dict(size=2.0, lum=0.1118, disp_mid=0.484, disp_span=0.54),
    'beige_wall_001': dict(size=3.0, lum=0.2786, disp_mid=0.497, disp_span=0.10),
    'coral_fort_wall_01': dict(size=1.36, lum=0.3188, disp_mid=0.612, disp_span=0.55, mean=(0.324, 0.320, 0.287)),
    'plastered_stone_wall': dict(size=2.5, lum=0.0496),
    'rusty_painted_metal': dict(size=2.2),
    'rusty_metal_shutter': dict(size=1.9),
    'weathered_planks': dict(size=2.0),
    # the bucket's Tatooine sets (textures/tatooine, 4K; town/scans/tat_stats.json)
    'tat_stucco': dict(size=2.5, lum=0.4198, disp_mid=0.525, disp_span=0.188),
    'tat_adobe': dict(size=2.0, lum=0.1126, disp_mid=0.49, disp_span=0.478),
    'tat_paintedmetal': dict(size=2.0),
    'tat_baremetal': dict(size=1.5),
}

# Tones of the plaster, linear albedo. The film's street runs from pale sand to warm grey, never
# white: sampled by eye from A New Hope's Mos Eisley street (film as seen), set as albedo (ours).
PALE_SAND = (0.56, 0.47, 0.35)
WARM_GREY = (0.44, 0.41, 0.36)
OCHRE = (0.50, 0.40, 0.28)


def scan_file(name, what, res='8k'):
    if name.startswith('tat_'):      # the bucket's sets at their full 4K (bucket_textures.py): <set>_<what>.png/.exr
        s = name[4:]
        return f'{SCANS}/{name}/{s}_{what}.{"exr" if what == "disp" else "png"}'
    ext = 'exr' if what == 'disp' else 'jpg'
    return f'{SCANS}/{name}/{name}_{what}_{res}.{ext}'


class Graph:
    """Shader nodes under one material, named in order."""

    def __init__(self, stage, mat_path):
        self.stage = stage
        self.path = mat_path
        self.mat = UsdShade.Material.Define(stage, mat_path)
        self.n = 0

    def node(self, nid, out_type, name=None, exact=False, **inputs):
        self.n += 1
        sh = UsdShade.Shader.Define(self.stage, f'{self.path}/{name}' if exact else f'{self.path}/{name or "n"}{self.n:03d}')
        sh.CreateIdAttr(nid)
        for k, v in inputs.items():
            if isinstance(v, tuple) and len(v) == 2 and isinstance(v[0], UsdShade.Shader):
                src, typ = v
                sh.CreateInput(k, typ).ConnectToSource(src.ConnectableAPI(), 'out')
            elif isinstance(v, Out):
                sh.CreateInput(k, v.typ).ConnectToSource(v.sh.ConnectableAPI(), 'out')
            else:
                typ, val = v
                inp = sh.CreateInput(k, typ)
                inp.Set(val)
        sh.CreateOutput('out', out_type)
        return Out(sh, out_type)


class Out:
    def __init__(self, sh, typ):
        self.sh, self.typ = sh, typ


F = Sdf.ValueTypeNames.Float
F2 = Sdf.ValueTypeNames.Float2
V3 = Sdf.ValueTypeNames.Vector3f
C3 = Sdf.ValueTypeNames.Color3f
I = Sdf.ValueTypeNames.Int
S = Sdf.ValueTypeNames.String
A = Sdf.ValueTypeNames.Asset
TK = Sdf.ValueTypeNames.Token


def mul(g, a, b):
    t = a.typ if isinstance(a, Out) else b.typ
    sfx = {F: 'float', C3: 'color3', V3: 'vector3', F2: 'vector2'}[t]
    if isinstance(b, Out) and b.typ == F and t != F:
        return g.node(f'ND_multiply_{sfx}FA', t, in1=a, in2=b)
    if not isinstance(b, Out):
        bt = t if isinstance(b, (tuple, list)) else F
        nid = f'ND_multiply_{sfx}' if bt == t else f'ND_multiply_{sfx}FA'
        val = Gf.Vec3f(*b) if t in (C3, V3) and bt == t else (Gf.Vec2f(*b) if t == F2 and bt == t else float(b))
        return g.node(nid, t, in1=a, in2=(bt, val))
    return g.node(f'ND_multiply_{sfx}', t, in1=a, in2=b)


def add(g, a, b):
    t = a.typ
    sfx = {F: 'float', C3: 'color3', V3: 'vector3', F2: 'vector2'}[t]
    if not isinstance(b, Out):
        val = Gf.Vec3f(*b) if t in (C3, V3) else (Gf.Vec2f(*b) if t == F2 else float(b))
        return g.node(f'ND_add_{sfx}', t, in1=a, in2=(t, val))
    return g.node(f'ND_add_{sfx}', t, in1=a, in2=b)


def mix(g, bg, fg, m):
    if isinstance(bg, Out):
        t = bg.typ
    elif isinstance(fg, Out):
        t = fg.typ
    else:
        t = C3 if isinstance(bg, (tuple, list)) else F
    sfx = {F: 'float', C3: 'color3'}[t]
    nid = f'ND_mix_{sfx}'

    def wrap(v):
        if isinstance(v, Out):
            return v
        return (t, Gf.Vec3f(*v) if t == C3 else float(v))
    return g.node(nid, t, bg=wrap(bg), fg=wrap(fg), mix=m)


def smooth(g, x, lo, hi):
    return g.node('ND_smoothstep_float', F, **{'in': x, 'low': (F, float(lo)), 'high': (F, float(hi))})


def fractal(g, P, scale, offset, octaves=4, amp=1.0):
    p = add(g, mul(g, P, (scale, scale, scale)), offset)
    return g.node('ND_fractal3d_float', F, position=p, amplitude=(F, amp), octaves=(I, octaves),
                  lacunarity=(F, 2.0), diminish=(F, 0.5))


def primvar(g, name, default=0.0):
    return g.node('ND_geompropvalue_float', F, name='pv_' + name, geomprop=(S, name), default=(F, default))


class Tri:
    """Three-way projection of images by object position, blended by the object normal."""

    def __init__(self, g):
        self.g = g
        self.P = g.node('ND_position_vector3', V3, name='P', space=(S, 'object'))
        N = g.node('ND_normal_vector3', V3, name='N', space=(S, 'object'))
        Na = g.node('ND_absval_vector3', V3, **{'in': N})
        Np = g.node('ND_power_vector3FA', V3, in1=Na, in2=(F, 6.0))
        sep = g.node('ND_separate3_vector3', V3, **{'in': Np})
        sep.sh.CreateOutput('outx', F)
        sep.sh.CreateOutput('outy', F)
        sep.sh.CreateOutput('outz', F)
        comp = lambda c: Out2(sep.sh, 'out' + c, F)
        s = g.node('ND_add_float', F, in1=comp('x'), in2=comp('y'))
        s = g.node('ND_add_float', F, in1=s, in2=comp('z'))
        self.w = [g.node('ND_divide_float', F, in1=comp(c), in2=s) for c in 'xyz']
        ps = g.node('ND_separate3_vector3', V3, **{'in': self.P})
        for c in 'xyz':
            ps.sh.CreateOutput('out' + c, F)
        px, py, pz = (Out2(ps.sh, 'out' + c, F) for c in 'xyz')
        # walls facing x read (z, y); walls facing z read (x, y); roofs read (x, z)
        self.uv = [g.node('ND_combine2_vector2', F2, in1=pz, in2=py), g.node('ND_combine2_vector2', F2, in1=px, in2=pz),
                   g.node('ND_combine2_vector2', F2, in1=px, in2=py)]

    def image(self, file, typ, size, offset, colorspace='raw', rot=0.0):
        g = self.g
        res = None
        for k in range(3):
            uv = mul(g, self.uv[k], (1.0 / size, 1.0 / size))
            uv = add(g, uv, (offset[0] + 0.37 * k, offset[1] + 0.61 * k))
            nid = 'ND_image_color3' if typ == C3 else 'ND_image_float'
            img = g.node(nid, typ, file=(A, Sdf.AssetPath(file)), texcoord=uv, uaddressmode=(S, 'periodic'), vaddressmode=(S, 'periodic'))
            if colorspace == 'srgb_texture':
                img.sh.GetInput('file').GetAttr().SetColorSpace('srgb_texture')
            term = mul(g, img, self.w[k])
            res = term if res is None else add(g, res, term)
        return res


class Out2(Out):
    """An output other than `out` (separate3's components)."""

    def __init__(self, sh, name, typ):
        super().__init__(sh, typ)
        self.name = name


def _connect_patch():
    """Let inputs connect to named outputs (Out2)."""
    orig = Graph.node

    def node(self, nid, out_type, name=None, **inputs):
        fixed = {}
        later = {}
        for k, v in inputs.items():
            if isinstance(v, Out2):
                later[k] = v
            else:
                fixed[k] = v
        o = orig(self, nid, out_type, name, **fixed)
        for k, v in later.items():
            o.sh.CreateInput(k, v.typ).ConnectToSource(v.sh.ConnectableAPI(), v.name)
        return o
    Graph.node = node


_connect_patch()


def lum(g, c):
    return g.node('ND_dotproduct_vector3', F, in1=g.node('ND_convert_color3_vector3', V3, **{'in': c}), in2=(V3, Gf.Vec3f(*LUMA)))


_RECIPE = []


def recipe():
    if not _RECIPE:
        here = os.path.dirname(os.path.abspath(__file__))
        _RECIPE.append(json.load(open(os.path.join(here, '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8')))
    return _RECIPE[0]


SCAN_MEAN = {   # linear mean colour of each scan (work/scan_colours.json, 512 px over the whole map)
    'beige_wall_001': (0.3392, 0.262, 0.1877),
    'clay_plaster': (0.1697, 0.1023, 0.0453),
    'coral_fort_wall_01': (0.318, 0.3148, 0.2823),
    'clay_block_wall': (0.2272, 0.1335, 0.063),
    'tat_stucco': (0.425, 0.4203, 0.4004),
    'tat_adobe': (0.1686, 0.1027, 0.0451),
}


def scan_gain(name, chroma, lum, tone):
    """Per-channel gain that takes a scan's mean colour to the measured chroma and luminance,
    nudged by the house's tone (its ratio to the mean tone, a few per cent)."""
    m = SCAN_MEAN[name]
    rg, bg = chroma
    g_ = lum / (LUMA[0] * rg + LUMA[1] + LUMA[2] * bg)
    target = (rg * g_, g_, bg * g_)
    mid = [(PALE_SAND[i] + WARM_GREY[i]) / 2 for i in range(3)]
    nudge = [max(0.9, min(1.1, (tone[i] / mid[i]) ** 0.35)) for i in range(3)]
    return tuple(round(target[i] / m[i] * nudge[i], 4) for i in range(3))


def tone_for(rng):
    """The house's plaster colour: between pale sand and warm grey, now and then ochre."""
    a = rng.random()
    b = rng.random() * 0.25
    c = [PALE_SAND[i] * (1 - a) + WARM_GREY[i] * a for i in range(3)]
    c = [c[i] * (1 - b) + OCHRE[i] * b for i in range(3)]
    k = rng.uniform(0.9, 1.06)
    return tuple(round(v * k, 4) for v in c)


def plaster_material(stage, path, rng, light=False):
    """The plaster of one house. Returns its displacement bound (m) and what it chose."""
    g = Graph(stage, path)
    tri = Tri(g)
    P = tri.P
    off = lambda: (rng.random() * 7.0, rng.random() * 7.0)
    tone = tone_for(rng)
    tone2 = tuple(round(v * rng.uniform(1.02, 1.12) * f, 4) for v, f in zip(tone, (1.0, 1.0, rng.uniform(0.97, 1.05))))
    seed3 = (rng.uniform(-90, 90), rng.uniform(-90, 90), rng.uniform(-90, 90))
    choice = dict(tone=tone, patchTone=tone2)

    clay_c = tri.image(scan_file('clay_plaster', 'diff'), C3, SCAN['clay_plaster']['size'] * rng.uniform(0.9, 1.15), off(), 'srgb_texture')
    clay_d = tri.image(scan_file('clay_plaster', 'disp'), F, SCAN['clay_plaster']['size'], off())
    # the coat: the bucket's stucco (textures/tatooine/stucco, 4K); the scans add the old patches and the stone
    coat_o = off()
    beige_c = tri.image(scan_file('tat_stucco', 'diff'), C3, SCAN['tat_stucco']['size'] * rng.uniform(0.9, 1.1), coat_o, 'srgb_texture')
    coat_d = tri.image(scan_file('tat_stucco', 'disp'), F, SCAN['tat_stucco']['size'], coat_o)
    stone_c = tri.image(scan_file('coral_fort_wall_01', 'diff'), C3, SCAN['coral_fort_wall_01']['size'] * rng.uniform(0.95, 1.2), off(), 'srgb_texture')
    stone_d = tri.image(scan_file('coral_fort_wall_01', 'disp'), F, SCAN['coral_fort_wall_01']['size'], off())
    stain_c = tri.image(scan_file('plastered_stone_wall', 'diff'), C3, 7.0, off(), 'srgb_texture')
    # the scans carry the light and dark of the plaster; the house carries the colour
    clay_l = mul(g, lum(g, clay_c), 1.0 / SCAN['clay_plaster']['lum'])
    clay_l = g.node('ND_power_float', F, in1=clay_l, in2=(F, 1.35))
    stain_l = mul(g, lum(g, stain_c), 1.0 / SCAN['plastered_stone_wall']['lum'])
    stain_l = g.node('ND_clamp_float', F, **{'in': stain_l, 'low': (F, 0.4), 'high': (F, 1.6)})

    wear = primvar(g, 'chipmask')
    dirt = primvar(g, 'dirt')
    foot = primvar(g, 'foot')
    polish = primvar(g, 'polish')

    # where the plaster has come off: a ragged break with a sharp rim, mud brick behind it (rubble
    # stone at the foot, as on the film's Ajim house)
    # mud brick: the bucket's adobe (textures/tatooine/adobe, 4K)
    brick_o = off()
    brick_c = tri.image(scan_file('tat_adobe', 'diff'), C3, SCAN['tat_adobe']['size'] * rng.uniform(0.9, 1.1), brick_o, 'srgb_texture')
    brick_d = tri.image(scan_file('tat_adobe', 'disp'), F, SCAN['tat_adobe']['size'], brick_o)
    n1 = fractal(g, P, 1.7, seed3, 4)
    n2 = fractal(g, P, 9.0, seed3, 3, 0.35)
    chip_v = add(g, add(g, mul(g, n1, 0.55), n2), mul(g, wear, 1.05))
    chip = smooth(g, chip_v, 0.86, 0.875)
    # the rim of a break: the plaster's edge stands a few mm proud and is lighter, broken fresh
    rim = g.node('ND_subtract_float', F, in1=smooth(g, chip_v, 0.80, 0.86), in2=chip)
    # older plaster showing where the newer coat has worn: small, ragged, feathered
    edge_n = mul(g, fractal(g, P, 7.0, (seed3[2], seed3[0], seed3[1]), 3), 0.10)
    pn = add(g, add(g, fractal(g, P, 1.3, (seed3[1], seed3[2], seed3[0]), 3), mul(g, fractal(g, P, 3.5, seed3, 2), 0.15)), edge_n)
    patch = smooth(g, pn, 0.36, 0.48)
    # cracks 2 to 6 mm wide, a web only in some parts, deeper than wide
    wor = g.node('ND_worleynoise3d_vector2', F2, position=mul(g, P, (2.4, 1.6, 2.4)), jitter=(F, 0.9))
    ws = g.node('ND_separate2_vector2', F2, **{'in': wor})
    ws.sh.CreateOutput('outx', F)
    ws.sh.CreateOutput('outy', F)
    f1, f2 = Out2(ws.sh, 'outx', F), Out2(ws.sh, 'outy', F)
    edge = g.node('ND_subtract_float', F, in1=f2, in2=f1)
    crack_zone = smooth(g, fractal(g, P, 0.8, (seed3[2], 3.0, 1.0), 3), 0.05, 0.3)
    crack = mul(g, g.node('ND_subtract_float', F, in1=(F, 1.0), in2=smooth(g, edge, 0.0, 0.02)), crack_zone)
    # rain runnels: narrow vertical grooves under the tops, where the dirt streaks run
    runnel = mul(g, smooth(g, fractal(g, P, 1.0, seed3, 2), 0.25, 0.45), dirt)
    runnel = mul(g, runnel, smooth(g, fractal(g, mul(g, P, (14.0, 0.4, 14.0)), 1.0, (seed3[0], 1.0, 2.0), 2), 0.1, 0.4))

    # the scans' own colour, each brought to the chroma measured on the film's Ajim house
    # (recipes/tatooine/town.json, 'plaster'); the house's tone moves it a few per cent only
    rec = recipe()['plaster']
    gain_wall = scan_gain('tat_stucco', rec['wall_chroma'], rec['wall_lum'], tone)
    gain_old = scan_gain('clay_plaster', rec['old_chroma'], rec['old_lum'], tone2)
    gain_brick = scan_gain('tat_adobe', rec['brick_chroma'], rec['brick_lum'], tone)
    choice.update(gainWall=gain_wall, gainOld=gain_old, gainBrick=gain_brick)
    clay_rel = g.node('ND_power_float', F, in1=clay_l, in2=(F, 0.45))
    plaster = mul(g, mul(g, mul(g, beige_c, gain_wall), clay_rel), g.node('ND_mix_float', F, bg=(F, 1.0), fg=stain_l, mix=(F, 0.25)))
    patch_c = mul(g, clay_c, gain_old)
    stone = mul(g, stone_c, (0.92 / SCAN['coral_fort_wall_01']['mean'][0] * 0.42, 0.92 / SCAN['coral_fort_wall_01']['mean'][1] * 0.39,
                             0.92 / SCAN['coral_fort_wall_01']['mean'][2] * 0.31))
    brick = mix(g, mul(g, brick_c, gain_brick), stone, smooth(g, foot, 0.3, 0.8))
    col = mix(g, plaster, patch_c, patch)
    col = mul(g, col, mix(g, (1.0, 1.0, 1.0), (1.12, 1.1, 1.06), rim))
    col = mul(g, col, mix(g, (1.0, 1.0, 1.0), (0.45, 0.4, 0.36), mul(g, crack, 0.9)))
    col = mix(g, col, brick, chip)
    col = mul(g, col, mix(g, (1.0, 1.0, 1.0), (0.66, 0.62, 0.56), dirt))
    col = mul(g, col, mix(g, (1.0, 1.0, 1.0), (0.62, 0.55, 0.47), foot))
    col = mul(g, col, mix(g, (1.0, 1.0, 1.0), (0.80, 0.78, 0.74), polish))

    rough = g.node('ND_mix_float', F, bg=(F, 0.9), fg=(F, 0.62), mix=polish)
    rough = g.node('ND_mix_float', F, bg=rough, fg=(F, 0.85), mix=chip)
    surf = g.node('ND_standard_surface_surfaceshader', TK, name='surface', base=(F, 1.0), base_color=col,
                  specular=(F, 0.45), specular_IOR=(F, 1.5), specular_roughness=rough)
    g.mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.sh.ConnectableAPI(), 'out')
    bound = 0.0
    if not light:
        # metres: the scan's relief, the hand's lumps, cracks, runnels, the patch proud of the wall,
        # the rim of a break, and a step of 2 to 4 cm down to the brick where the plaster broke
        d_pl = mul(g, add(g, clay_d, -SCAN['clay_plaster']['disp_mid']), 0.008)
        d_pl = add(g, d_pl, mul(g, add(g, coat_d, -SCAN['tat_stucco']['disp_mid']), 0.04))
        d_pl = add(g, d_pl, mul(g, fractal(g, P, 2.3, seed3, 3), 0.006))
        d_pl = add(g, d_pl, mul(g, crack, -0.012))
        d_pl = add(g, d_pl, mul(g, runnel, -0.005))
        d_pl = add(g, d_pl, mul(g, rim, 0.004))
        d_pa = add(g, d_pl, mul(g, smooth(g, pn, 0.36, 0.6), 0.006))
        d_br = add(g, mul(g, add(g, brick_d, -SCAN['tat_adobe']['disp_mid']), 0.05), -0.03)
        d_st = add(g, mul(g, add(g, stone_d, -SCAN['coral_fort_wall_01']['disp_mid']), 0.04), -0.03)
        d_br = g.node('ND_mix_float', F, bg=d_br, fg=d_st, mix=smooth(g, foot, 0.3, 0.8))
        d = g.node('ND_mix_float', F, bg=d_pl, fg=d_pa, mix=patch)
        d = g.node('ND_mix_float', F, bg=d, fg=d_br, mix=chip)
        disp = g.node('ND_displacement_float', TK, name='displacement', displacement=d, scale=(F, 1.0))
        g.mat.CreateDisplacementOutput('mtlx').ConnectToSource(disp.sh.ConnectableAPI(), 'out')
        bound = 0.07
    return bound, choice


def panel_material(stage, path, rng, kind):
    """A door or shutter: painted metal gone to rust, or planks greyed by the sun."""
    g = Graph(stage, path)
    tri = Tri(g)
    # metal: the bucket's painted and bare metal (textures/tatooine, 4K), their own metalness map
    name = {'blast': 'tat_paintedmetal', 'shutter': 'tat_baremetal'}.get(kind, 'weathered_planks')
    off = (rng.random() * 5, rng.random() * 5)
    c = tri.image(scan_file(name, 'diff'), C3, SCAN[name]['size'], off, 'srgb_texture')
    r = tri.image(scan_file(name, 'rough'), F, SCAN[name]['size'], off)
    c = mul(g, c, (0.9, 0.86, 0.8))     # sand in every seam
    metal = tri.image(scan_file(name, 'metal'), F, SCAN[name]['size'], off) if name.startswith('tat_') else (F, 0.0)
    surf = g.node('ND_standard_surface_surfaceshader', TK, name='surface', base=(F, 1.0), base_color=c,
                  specular=(F, 0.5), specular_roughness=r, metalness=metal)
    g.mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.sh.ConnectableAPI(), 'out')
    return name
