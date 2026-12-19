"""PBR and lighting audit of a USD stage. Read only: it opens, it never writes a stage.

    hython pbr_audit.py <stage.usd> [<stage.usd> ...] [--json out.json] [--md out.md]
                        [--shot people] [--cameras cameras.usda] [--sample 10] [--no-render]

Runs under hython (Houdini 22) or any Python that has `pxr`, numpy and OpenImageIO.

For every visible mesh it finds the bound material and checks it against PLAN.md
("What photoreal means here", "Scale", "The frame, the units, the folder", Materials):

  * MaterialX Standard Surface or OpenPBR, one shader (no blend of two finished surfaces)
  * base colour is a map, read as sRGB; never a flat colour
  * roughness is a map, read raw; not a constant on anything within 40 m of a camera
  * normal map present, read raw, through a normalmap node, OpenGL (right handed) green
  * displacement in metres where PLAN allows it, and NOT on a mesh finer than 0.25 m
    (there the relief is a normal map); a displaced mesh states true displacement,
    dicing quality 1 and a displacement bound
  * specular / IOR sane for the kind of material; metalness only on metal
  * texels a metre against the nearest shot (PLAN: ground 2,700 at 2 m, people 1,070
    at 5 m, walk 850 at 3.5 m, wall 190, over 20); resolution of each map
  * every texture path resolves; no .rat cache older than its texture; st present
  * no baked occlusion in the colour; meshes with no material; flat-colour materials

It also reads the stage's own render settings, lights and cameras (`audit_render`):
bounce limits, the suns' angle and shadows, light linking, the sky dome's energy
against the lux the sky lane wrote, exposure kept in lights and not in cameras.

Every finding is (severity, code, text): FAIL breaks PLAN or looks wrong in a frame,
WARN needs a look, NOTE is a fact for the report.
"""
import argparse
import collections
import json
import math
import os
import re
import sys
import time

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdShade

try:
    import OpenImageIO as oiio
except ImportError:                     # the texture headers then come from nowhere: noted, not guessed
    oiio = None

WIDTH_PX = 3840.0           # the judged frame
SENSOR_MM = 36.0            # cameras.usda: horizontalAperture 36
NEAR_M = 40.0               # roughness may not be a constant inside this distance of a camera
FINE_M = 0.25               # a mesh whose faces are finer than this takes a normal map, never displacement
# PLAN "Scale": the nearest the shot sees a surface, for the texel need  need = focal * 3840 / (36 * d)
SHOT_NEAREST_M = {'ground': 0.8, 'people': 5.0, 'walk': 3.5, 'wall': 19.6, 'over': 150.0, 'far': 2000.0,
                  'ship': 5.0, 'street': 5.0}
SHOT_FOCAL_MM = {'ground': 50, 'people': 50, 'walk': 28, 'wall': 35, 'over': 28, 'far': 35, 'ship': 28, 'street': 35}
PLAN_TEXELS = {'ground': 2700, 'people': 1070, 'walk': 850, 'wall': 190, 'over': 20}

SRGB = {'srgb_texture', 'srgb', 'srgb_tx', 'srgb_displayp3', 'srgb_rec709'}
RAW = {'raw', 'data', 'linear', 'lin_rec709', 'lin_srgb', 'srgb_linear'}

STANDARD = 'ND_standard_surface_surfaceshader'
OPENPBR = 'ND_open_pbr_surface_surfaceshader'
PREVIEW = 'UsdPreviewSurface'
IN = {
    PREVIEW: dict(base='diffuseColor', rough='roughness', ior='ior', metal='metallic', normal='normal', spec=None, weight=None,
                  sss=None, emit='emissiveColor', trans=None, sheen=None),   # the input names of each model
    STANDARD: dict(base='base_color', rough='specular_roughness', ior='specular_IOR', metal='metalness', normal='normal',
                   spec='specular', weight='base', sss='subsurface', emit='emission', trans='transmission', sheen='sheen'),
    OPENPBR: dict(base='base_color', rough='specular_roughness', ior='specular_ior', metal='base_metalness', normal='geometry_normal',
                  spec='specular_weight', weight='base_weight', sss='subsurface_weight', emit='emission_luminance',
                  trans='transmission_weight', sheen='fuzz_weight'),
}

# what a material is made of, from its names and its text (the first row that matches), with the IOR it may carry
KINDS = [
    ('metal', r'metal|steel|iron|brass|copper|alumin|chrome|pipe|vent|jerrycan|toolbox|vaporator|ammo|propane|compressor|aircon|power_box|utility_box|trash_can|stool|tank|airduct|bolt|rivet', (1.0, 3.0)),
    ('cloth', r'cloth|robe|fabric|wool|canvas|awning|rug|sack|wicker|basket|textile|rope|tunic|wrap', (1.35, 1.60)),
    ('skin', r'skin|flesh|(^|[_/])hands?([_/]|$)', (1.36, 1.52)),
    ('wood', r'wood|plank|broom|beam|timber', (1.45, 1.60)),
    ('ceramic', r'ceramic|vase|pot\b|jug|pottery|terracotta', (1.45, 1.70)),
    ('plaster', r'plaster|stucco|adobe|mud|whitewash|render|house|dome|cantina|wall_?kit|brick', (1.45, 1.65)),
    ('sand', r'sand|dune|dust|ripple|wash', (1.45, 1.62)),
    ('rock', r'rock|limestone|sandstone|marl|shale|boulder|cliff|pavement|gravel|cap\b|cap_|stone|cobble|pebble|ground|namaqualand|mountain|escarp|terrain', (1.45, 1.70)),
]
NONMETAL_DEFAULT = (1.40, 1.70)

IMAGE_CHANNEL_NAMES = ('file', 'filex', 'filey', 'filez')
BAKED = re.compile(r'(^|[_\-. ])(ao|occlusion|ambientocclusion|cavity|baked|lightmap|shadow)([_\-. ]|$)', re.I)
DETAIL = re.compile(r'detail|ratio', re.I)       # a detail map or a ratio map is a raw multiplier or offset, not a colour
_T = r'(^|[_\-. ])'
_E = r'([_\-. 0-9]|$)'
NAME_CLASSES = [
    ('colour', re.compile(_T + r'(diff|diffuse|albedo|alb|col|color|colour|basecolor|base_color)' + _E, re.I)),
    ('height', re.compile(_T + r'(disp[xy]?|displacement|height)' + _E, re.I)),
    ('rough', re.compile(r'rough', re.I)),
    ('normal', re.compile(_T + r'(nor|normal|nrm)(_gl|_dx)?' + _E, re.I)),
    ('metal', re.compile(r'metalness|metallic|' + _T + r'metal' + _E, re.I)),
    ('mask', re.compile(_T + r'(which|masks?|column|laminae|weights?|blend|cover|splat|ids?|data)' + _E, re.I)),
]


def classify(path):
    """What a file is, from its name: colour, detail (a raw offset), height, rough, normal, metal, mask or unknown."""
    n = os.path.basename(path)
    if DETAIL.search(n):
        return 'height' if re.search(_T + r'h' + _E + r'|height|disp', n, re.I) else 'detail'
    for name, rx in NAME_CLASSES:
        if rx.search(n):
            return name
    return 'unknown'


DX = re.compile(r'(nor_?dx|_dx\b|directx|normal_?dx|\bdx\b)', re.I)
GL = re.compile(r'(nor_?gl|_gl\b|opengl|normal_?gl|\bgl\b)', re.I)

LOG = lambda *a: print(f'[{time.strftime("%H:%M:%S")}]', *a, file=sys.stderr, flush=True)

# --------------------------------------------------------------------------- findings


class Findings:
    def __init__(self):
        self.items = []

    def add(self, sev, code, text):
        t = (sev, code, text)
        if t not in self.items:
            self.items.append(t)

    def worst(self):
        order = {'FAIL': 0, 'WARN': 1, 'NOTE': 2}
        return min((order[s] for s, _, _ in self.items), default=3)


# --------------------------------------------------------------------------- textures

_img = {}


def image_info(path):
    """Header, size and time of a texture, with the .rat cache beside it."""
    if path in _img:
        return _img[path]
    p = path.replace('<UDIM>', '1001').replace('%(UDIM)d', '1001')
    info = dict(path=path, exists=os.path.isfile(p))
    if info['exists']:
        info['mtime'] = os.path.getmtime(p)
        if oiio is not None:
            try:
                inp = oiio.ImageInput.open(p)
                if inp:
                    s = inp.spec()
                    info.update(width=s.width, height=s.height, channels=s.nchannels, fmt=str(s.format))
                    inp.close()
            except Exception as e:  # noqa: BLE001
                info['error'] = str(e)[:100]
        for rat in (p + '.rat', os.path.splitext(p)[0] + '.rat'):
            if os.path.isfile(rat):
                info['rat'] = rat
                info['ratStale'] = os.path.getmtime(rat) < info['mtime'] - 1
                break
    _img[path] = info
    return info


def resolve_asset(attr, value):
    """(path, resolved) of an asset value, relative paths read from the layer that wrote them."""
    if value is None:
        return '', False
    if value.resolvedPath:
        return value.resolvedPath, True
    p = value.path
    if not p:
        return '', False
    if not (os.path.isabs(p) or re.match(r'^[A-Za-z]:', p)):
        for spec in attr.GetPropertyStack(Usd.TimeCode.Default()):
            q = Sdf.ComputeAssetPathRelativeToLayer(spec.layer, p)
            if os.path.isfile(q.replace('<UDIM>', '1001')):
                return q, True
        return p, False
    return p, os.path.isfile(p.replace('<UDIM>', '1001'))


# --------------------------------------------------------------------------- shading graph


def sources(obj):
    try:
        r = obj.GetConnectedSources()
    except Exception:       # noqa: BLE001
        return []
    return list(r[0] if isinstance(r, tuple) else r)


def shader_id(prim):
    a = prim.GetAttribute('info:id')
    return str(a.Get()) if a and a.HasValue() else ''


def upstream(obj, seen=None):
    """Shader prims that feed an Input or Output, through node graphs and interface inputs."""
    seen = set() if seen is None else seen
    out = []
    for s in sources(obj):
        prim = s.source.GetPrim()
        name = str(s.sourceName)
        key = (str(prim.GetPath()), name)
        if key in seen:
            continue
        seen.add(key)
        if s.sourceType == UsdShade.AttributeType.Input:
            attr = prim.GetAttribute('inputs:' + name)
            if attr:
                out += upstream(UsdShade.Input(attr), seen)
        elif prim.IsA(UsdShade.Shader):
            out.append(prim)
            for inp in UsdShade.Shader(prim).GetInputs():
                out += upstream(inp, seen)
        else:
            o = UsdShade.ConnectableAPI(prim).GetOutput(name)
            if o:
                out += upstream(o, seen)
    return out


def const_value(inp):
    """The number or colour an input holds when nothing computes it (follows interface inputs)."""
    for _ in range(8):
        ss = sources(inp)
        if not ss:
            v = inp.Get()
            return v
        s = ss[0]
        if s.sourceType != UsdShade.AttributeType.Input:
            return None
        attr = s.source.GetPrim().GetAttribute('inputs:' + str(s.sourceName))
        if not attr:
            return None
        inp = UsdShade.Input(attr)
    return None


def num(v):
    try:
        if isinstance(v, (int, float)):
            return float(v)
        return float(np.mean([float(x) for x in v]))
    except Exception:       # noqa: BLE001
        return None


def tc_chain(inp):
    """(factor, origin) of a texture's coordinates: the repeats it asks for a unit of its
    source, and where they come from (world position, a primvar, a texcoord node)."""
    f = np.array([1.0, 1.0])
    for _ in range(14):
        ss = sources(inp)
        if not ss:
            return f, 'unknown'
        s = ss[0]
        prim = s.source.GetPrim()
        if s.sourceType == UsdShade.AttributeType.Input:
            attr = prim.GetAttribute('inputs:' + str(s.sourceName))
            if not attr:
                return f, 'unknown'
            inp = UsdShade.Input(attr)
            continue
        if not prim.IsA(UsdShade.Shader):
            o = UsdShade.ConnectableAPI(prim).GetOutput(str(s.sourceName))
            if o and sources(o):
                inp = o
                continue
            return f, 'unknown'
        nid = shader_id(prim)
        sh = UsdShade.Shader(prim)
        if nid.startswith('ND_texcoord'):
            return f, 'uv'
        if nid.startswith('ND_geompropvalue'):
            g = sh.GetInput('geomprop')
            return f, 'primvar:' + (str(g.Get()) if g and g.Get() else 'st')
        if nid.startswith('ND_position'):
            return f, 'world'
        if nid.startswith('UsdPrimvarReader'):
            v = sh.GetInput('varname')
            return f, 'primvar:' + (str(v.Get()) if v is not None and v.Get() else 'st')
        if nid == 'UsdTransform2d':
            sc = sh.GetInput('scale')
            val = const_value(sc) if sc is not None else None
            if val is not None:
                f = f * np.array(val, dtype=float)
            inp = sh.GetInput('in')
            if inp is None:
                return f, 'unknown'
            continue
        if nid.startswith(('ND_multiply', 'ND_divide')):
            b = sh.GetInput('in2')
            val = const_value(b) if b else None
            if val is not None and not sources(b):
                arr = np.atleast_1d(np.array(val, dtype=float))
                arr = arr if arr.size == 2 else np.full(2, arr[0])
                f = f * (arr if nid.startswith('ND_multiply') else 1.0 / np.maximum(arr, 1e-9))
                inp = sh.GetInput('in1')
                continue
            return f, 'unknown'
        if nid.startswith('ND_place2d'):
            sc = sh.GetInput('scale')
            val = const_value(sc) if sc else None
            if val is not None:
                f = f / np.maximum(np.array(val, dtype=float), 1e-9)
            inp = sh.GetInput('texcoord')
            if inp is None:
                return f, 'unknown'
            continue
        if nid.startswith(('ND_combine2', 'ND_separate', 'ND_convert', 'ND_swizzle')):
            kinds = {shader_id(p) for p in upstream_shader(sh)}
            if any(k.startswith('ND_position') for k in kinds):
                return f, 'world'
            if any(k.startswith('ND_texcoord') for k in kinds):
                return f, 'uv'
            gp = [p for p in upstream_shader(sh) if shader_id(p).startswith('ND_geompropvalue')]
            if gp:
                g = UsdShade.Shader(gp[0]).GetInput('geomprop')
                return f, 'primvar:' + (str(g.Get()) if g and g.Get() else 'st')
            return f, 'unknown'
        return f, 'unknown'
    return f, 'unknown'


def upstream_shader(sh):
    out = []
    seen = set()
    for inp in sh.GetInputs():
        out += upstream(inp, seen)
    return out


def texture_records(nodes):
    """One record per image file read by these shader nodes."""
    recs = []
    for prim in nodes:
        nid = shader_id(prim)
        sh = UsdShade.Shader(prim)
        for nm in IMAGE_CHANNEL_NAMES:
            inp = sh.GetInput(nm)
            if not inp:
                continue
            attr = inp.GetAttr()
            v = inp.Get()
            if not isinstance(v, Sdf.AssetPath):
                continue
            path, ok = resolve_asset(attr, v)
            cs = attr.GetColorSpace() if hasattr(attr, 'GetColorSpace') else ''
            cs = cs or (str(attr.GetMetadata('colorSpace') or ''))
            if nid == 'UsdUVTexture':
                scs = sh.GetInput('sourceColorSpace')
                scs = str(scs.Get()) if scs is not None and scs.Get() is not None else ''
                cs = {'sRGB': 'srgb_texture', 'raw': 'raw'}.get(scs, cs)
            tilein = None
            for tn in ('tiling', 'uvtiling', 'uvscale'):
                if sh.GetInput(tn):
                    tilein = tn
                    break
            tile = np.array([1.0, 1.0])
            if tilein:
                tv = const_value(sh.GetInput(tilein))
                if tv is not None:
                    a = np.atleast_1d(np.array(tv, dtype=float))
                    tile = a if a.size == 2 else np.full(2, a[0])
            tc = sh.GetInput('texcoord') or sh.GetInput('st')
            f, origin = tc_chain(tc) if (tc and sources(tc)) else (np.array([1.0, 1.0]), 'uv')    # no texcoord wired: the mesh's first uv set
            if nid.startswith('ND_triplanar'):
                origin = 'world'
            info = image_info(path) if ok or path else {}
            recs.append(dict(node=str(prim.GetPath()), id=nid, input=nm, path=path, resolved=ok, colorSpace=cs,
                             width=info.get('width'), height=info.get('height'), fmt=info.get('fmt'),
                             ratStale=bool(info.get('ratStale')), exists=bool(info.get('exists')),
                             repeats=float(np.mean(tile * f)), origin=origin,
                             geomprop=origin.split(':', 1)[1] if origin.startswith('primvar:') else None))
    return recs


def analyse_input(shader, name):
    """kind: absent | const | texture | procedural, with the value or the textures behind it."""
    inp = shader.GetInput(name) if name else None
    if inp is None:
        return dict(kind='absent')
    nodes = upstream(inp)
    if not nodes:
        return dict(kind='const', value=const_value(inp), connected=bool(sources(inp)))
    texs = texture_records(nodes)
    ids = sorted({shader_id(p) for p in nodes})
    return dict(kind='texture' if texs else 'procedural', textures=texs, nodes=ids)


def kind_of(*texts):
    for t in texts:
        t = (t or '').lower()
        for kind, rx, rng in KINDS:
            if re.search(rx, t):
                return kind, rng
    return 'unknown', NONMETAL_DEFAULT


# --------------------------------------------------------------------------- material


def layer_of(prim):
    stack = prim.GetPrimStack()
    return stack[-1].layer.realPath if stack else ''


def surface_shader(mat):
    for ctx in ('mtlx', '', 'karma'):
        try:
            src = mat.ComputeSurfaceSource(ctx)
        except Exception:       # noqa: BLE001
            src = None
        if src and src[0]:
            return src[0].GetPrim(), ctx
    return None, None


def audit_material(mat_prim, hint=''):
    """Material-level findings and facts (cached by the caller)."""
    F = Findings()
    mat = UsdShade.Material(mat_prim)
    rec = dict(path=str(mat_prim.GetPath()), layer=layer_of(mat_prim), roles={}, textures=[], model=None, kind=None)
    outs = [o.GetFullName() for o in mat.GetOutputs()]
    rec['outputs'] = outs
    sp, ctx = surface_shader(mat)
    if sp is None:
        F.add('FAIL', 'no-surface', f'no surface shader connects to the material (outputs: {", ".join(outs) or "none"})')
        rec['findings'] = F.items
        return rec
    sid = shader_id(sp)
    rec['model'] = sid
    cd = mat_prim.GetCustomDataByKey('tat') or {}
    what = cd.get('what', '') if isinstance(cd, dict) else ''
    kind, (ior_lo, ior_hi) = kind_of(mat_prim.GetName(), hint, what)
    rec['kind'] = kind
    if sid not in IN:
        if sid.startswith('ND_mix') or sid.startswith('ND_layer') or sid.startswith('ND_add_surface') or 'surfaceshader' in sid:
            F.add('FAIL', 'blend-surfaces', f'{sid}: two finished surfaces blended; PLAN says blend by height on the inputs of one surface')
            kids = [p for p in upstream_shader(UsdShade.Shader(sp)) if shader_id(p) in IN]
            if kids:
                sp = kids[0]
                sid = shader_id(sp)
        elif sid == PREVIEW:
            pass
        else:
            F.add('FAIL', 'not-mtlx', f'surface shader is {sid or "unnamed"}, not MaterialX Standard Surface or OpenPBR')
    if sid not in IN:
        rec['findings'] = F.items
        return rec
    if sid == PREVIEW:
        F.add('FAIL', 'not-mtlx', 'UsdPreviewSurface: not MaterialX Standard Surface or OpenPBR (PLAN Materials; the preview shader has no specular IOR, coat or sheen, and no height input)')
    names = IN[sid]
    sh = UsdShade.Shader(sp)
    roles = {r: analyse_input(sh, n) for r, n in names.items() if r in ('base', 'rough', 'normal', 'metal', 'ior', 'spec', 'sss', 'weight', 'emit', 'trans')}
    if sid == PREVIEW:
        roles['spec'] = dict(kind='absent')
        roles['weight'] = dict(kind='absent')
        roles['sss'] = dict(kind='absent')
        roles['trans'] = dict(kind='absent')
        if not roles['metal'].get('textures') and roles['metal'].get('value') is None:
            roles['metal'] = dict(kind='const', value=0.0)
    rec['roles'] = {r: {k: v for k, v in d.items() if k != 'textures'} | ({'textures': [t['path'] for t in d.get('textures', [])]} if d.get('textures') else {}) for r, d in roles.items()}
    texrec = collections.OrderedDict()
    for r, d in roles.items():
        for t in d.get('textures', []):
            t['role'] = r
            texrec[(t['path'], r)] = t
    rec['textures'] = list(texrec.values())

    # ---- shader family
    if sid == OPENPBR:
        F.add('NOTE', 'openpbr', 'OpenPBR surface')

    # ---- base colour: a map, sRGB
    b = roles['base']
    if b['kind'] in ('const', 'absent'):
        v = b.get('value')
        F.add('FAIL', 'flat-colour', f'base colour is a flat colour {tuple(round(float(x), 3) for x in v) if v is not None and hasattr(v, "__len__") else v}: no base colour map')
    elif b['kind'] == 'procedural':
        F.add('WARN', 'procedural-colour', f'base colour is procedural only ({", ".join(b["nodes"][:4])}), no scanned or painted map')
    for t in b.get('textures', []):
        cls = classify(t['path'])
        t['class'] = cls
        cs = (t['colorSpace'] or '').lower()
        nm = os.path.basename(t['path'])
        is8 = (t.get('fmt') or '').startswith(('uint8', 'uint16'))
        if cls in ('colour', 'unknown'):
            if cs in RAW:
                if is8:
                    F.add('FAIL', 'colour-raw', f'base colour map {nm} ({t["fmt"]}) is read {t["colorSpace"]}: an 8/16-bit colour map must be sRGB')
                else:
                    F.add('NOTE', 'colour-linear-float', f'base colour map {nm} is a float file read raw: right only if the file holds linear values')
            elif cs in SRGB and not is8:
                F.add('WARN', 'colour-srgb-float', f'base colour map {nm} is a float file read as {t["colorSpace"]}: the curve is applied to linear values')
            elif not cs and is8:
                F.add('WARN', 'colour-space-unset', f'base colour map {nm} has no colour space written: Karma guesses; write srgb_texture')
            if BAKED.search(nm):
                F.add('WARN', 'baked-light', f'base colour reads {nm}: light or occlusion baked into the colour')
        else:
            if cs in SRGB and is8:
                F.add('WARN', 'mask-srgb', f'{cls} map {nm} under the base colour is read {t["colorSpace"]}: masks and offsets are raw')
            if BAKED.search(nm):
                F.add('WARN', 'baked-light', f'{nm} under the base colour is named like baked light or occlusion')
    if b['kind'] == 'texture' and not any(t.get('class') in ('colour', 'unknown') for t in b['textures']):
        F.add('WARN', 'no-colour-map', 'base colour has textures but none is a colour map (' + ', '.join(sorted({t.get('class', '?') for t in b['textures']})) + ')')

    # ---- roughness: a map, raw
    r = roles['rough']
    if r['kind'] in ('const', 'absent'):
        v = num(r.get('value')) if r['kind'] == 'const' else None
        if v is None:       # not authored: the shader's own default
            v = {STANDARD: 0.2, OPENPBR: 0.3, PREVIEW: 0.5}.get(sid, 0.3)
        rec['roughConst'] = v
        F.add('WARN', 'rough-const', f'roughness is a constant ({v:.2f}): no roughness map (FAIL on a mesh within 40 m of a camera)')
        if v is not None and v < 0.05 and kind != 'metal':
            F.add('FAIL', 'rough-mirror', f'roughness {v:.2f} on a {kind}: a mirror (the black glossy street)')
    for t in r.get('textures', []):
        _raw_check(F, t, 'roughness', 'rough')

    # ---- normal
    n = roles['normal']
    disp_out = None
    for ctx2 in ('mtlx', '', 'karma'):
        try:
            disp = mat.ComputeDisplacementSource(ctx2)
        except Exception:       # noqa: BLE001
            disp = None
        if disp and disp[0]:
            disp_out = disp[0].GetPrim()
            break
    if n['kind'] == 'absent' or (n['kind'] == 'const'):
        rec['normalMap'] = False
        F.add('WARN', 'no-normal', 'no normal map' + ('; the relief is displacement only' if disp_out else ' and no displacement: the surface is optically flat'))
    else:
        rec['normalMap'] = True
        if any('heighttonormal' in i for i in n.get('nodes', [])):
            F.add('NOTE', 'normal-from-height', 'the normal is made from a height map in the shader (heighttonormal), not from a normal map')
        elif not any('normalmap' in i or i == 'UsdUVTexture' for i in n.get('nodes', [])):
            F.add('FAIL', 'normal-undecoded', 'a texture feeds the normal input with no normalmap node: its 0..1 colour is used as a vector')
        for t in ([] if any('heighttonormal' in i for i in n.get('nodes', [])) else n.get('textures', [])):
            _raw_check(F, t, 'normal map', 'normal')
            nm = os.path.basename(t['path'])
            if DX.search(nm):
                F.add('FAIL', 'normal-handed', f'normal map {nm} is DirectX (green down); MaterialX wants OpenGL, y up: flip green')
            elif not GL.search(nm):
                F.add('NOTE', 'normal-handed-unknown', f'normal map {nm}: no gl/dx in its name, handedness not provable here (check one face lit from the side)')
    # ---- displacement
    rec['displacement'] = None
    if disp_out is not None:
        dsh = UsdShade.Shader(disp_out)
        did = shader_id(disp_out)
        sc = dsh.GetInput('scale')
        scale = num(const_value(sc)) if sc is not None else 1.0
        dnodes = upstream_shader(dsh)
        dtex = texture_records(dnodes)
        rec['displacement'] = dict(id=did, scale=scale, textures=[t['path'] for t in dtex],
                                   boundM=(cd.get('displacementBoundM') if isinstance(cd, dict) else None))
        if scale is not None and abs(scale - 1.0) > 1e-6:
            F.add('WARN', 'disp-scale', f'displacement scale is {scale:g}, not 1: the height map must be metres (PLAN)')
        if not dtex:
            F.add('WARN', 'disp-procedural', 'displacement has no height map behind it')
        for t in dtex:
            t['role'] = 'disp'
            rec['textures'].append(t)
            _raw_check(F, t, 'height map', 'height')
            if (t.get('fmt') or '').startswith('uint8') and classify(t['path']) in ('height', 'unknown'):
                F.add('WARN', 'disp-8bit', f'height map {os.path.basename(t["path"])} is 8-bit: stepped relief; use 16-bit or float')
        if rec['displacement']['boundM'] is None:
            F.add('NOTE', 'disp-bound-unstated', 'material does not state its displacement bound in customData')

    # ---- metal / specular
    m = roles['metal']
    mv = num(m.get('value')) if m['kind'] == 'const' else None
    if m['kind'] == 'absent':
        mv = 0.0
    if kind == 'metal':
        if m['kind'] in ('const', 'absent') and (mv or 0) < 0.9:
            F.add('WARN', 'metal-low', f'looks like metal ({mat_prim.GetName()}) but metalness is {mv}')
    else:
        if m['kind'] == 'const' and mv is not None and mv > 0.05:
            F.add('FAIL', 'metal-on-dielectric', f'metalness {mv:g} on a {kind} material: metalness only on metal')
        elif m['kind'] in ('texture', 'procedural'):
            F.add('WARN', 'metal-map', f'a metalness map on a {kind} material: check it is zero outside real metal')
        for t in m.get('textures', []):
            _raw_check(F, t, 'metalness map', 'metal')
    iorv = roles['ior']
    if iorv['kind'] == 'const' and iorv.get('value') is not None:
        ior = num(iorv['value'])
        rec['ior'] = ior
        if ior is not None and kind != 'metal' and not (ior_lo <= ior <= ior_hi):
            F.add('FAIL', 'ior', f'specular IOR {ior:g} for {kind} (real {ior_lo}-{ior_hi}): reflectance at normal incidence '
                  f'{((ior - 1) / (ior + 1)) ** 2:.3f}, a real {kind} is about {((1.5 - 1) / (1.5 + 1)) ** 2:.2f}')
    elif iorv['kind'] == 'absent':
        rec['ior'] = 1.5
    sp_w = roles['spec']
    if sp_w['kind'] == 'const' and sp_w.get('value') is not None:
        sv = num(sp_w['value'])
        if sv is not None and sv > 1.0 + 1e-6:
            F.add('FAIL', 'specular-over', f'specular weight {sv:g} is over 1: energy added')
        if sv is not None and sv == 0 and kind != 'metal':
            F.add('FAIL', 'specular-zero', 'specular weight 0 on a dielectric: no highlight, no sun glint')
    w = roles['weight']
    if w['kind'] == 'const' and w.get('value') is not None and num(w['value']) not in (None, 1.0):
        F.add('NOTE', 'base-weight', f'base weight {num(w["value"]):g}: albedo scaled in the shader, not in the map')
    if kind == 'skin' and roles['sss']['kind'] in ('absent',) or (kind == 'skin' and roles['sss']['kind'] == 'const' and not num(roles['sss'].get('value'))):
        F.add('WARN', 'skin-no-sss', 'skin without subsurface scattering')
    e = roles['emit']
    if e['kind'] == 'const' and e.get('value') is not None and num(e['value']) not in (None, 0.0) and sid in (STANDARD, PREVIEW):
        F.add('WARN', 'emission', f'emission {num(e["value"]):g} on a daylight surface')
    tr = roles['trans']
    if tr['kind'] == 'const' and tr.get('value') is not None and (num(tr['value']) or 0) > 0 and kind not in ('unknown',):
        F.add('NOTE', 'transmission', f'transmission {num(tr["value"]):g}')

    # ---- occlusion faked in the shader
    for node in Usd.PrimRange(mat_prim):
        if not node.IsA(UsdShade.Shader):
            continue
        nid = shader_id(node)
        gp = UsdShade.Shader(node).GetInput('geomprop') or UsdShade.Shader(node).GetInput('varname')
        gname = str(gp.Get()) if gp is not None and gp.Get() else ''
        if 'ambientocclusion' in nid.lower() or re.search(r'(^|[_\-. ])(ao|occlusion|cavity)([_\-. ]|$)', gname, re.I):
            F.add('WARN', 'fake-ao', f'{node.GetName()} ({nid} {gname}) reads an occlusion or cavity value into the shading: path tracing makes its own, a baked one darkens twice')

    # ---- every texture: path, rat, resolution
    for t in rec['textures']:
        if not t['path']:
            F.add('FAIL', 'texture-empty', f'{t["role"]} map has an empty file path')
        elif not t['exists']:
            F.add('FAIL', 'texture-missing', f'{t["role"]} map does not resolve: {t["path"]}')
        if t['ratStale']:
            F.add('FAIL', 'rat-stale', f'{os.path.basename(t["path"])}.rat is older than the texture: Karma XPU reads the old one')
        if t['role'] == 'base' and t.get('class') in ('colour', 'unknown') and t['width'] and max(t['width'], t['height'] or 0) < 1024:
            F.add('WARN', 'texture-small', f'base colour {os.path.basename(t["path"])} is {t["width"]} x {t["height"]}')
    rec['findings'] = F.items
    return rec


def _raw_check(F, t, what, expect):
    """A data map is read raw. A file named for another role (a roughness map in a displacement blend) is skipped here."""
    if classify(t['path']) not in (expect, 'unknown'):
        return
    cs = (t['colorSpace'] or '').lower()
    name = os.path.basename(t['path'])
    if cs in SRGB:
        F.add('FAIL', 'data-srgb', f'{what} {name} is read as {t["colorSpace"]}: data must be raw (the curve bends the values)')
    elif cs not in RAW:
        colour_node = t['id'].endswith(('color3', 'color4'))
        if (t.get('fmt') or '').startswith(('uint8', 'uint16')) and colour_node:
            F.add('FAIL', 'data-colour-space-unset', f'{what} {name} is {t["fmt"]} read by {t["id"]} with no colour space written: Karma reads it as sRGB; write raw')
        elif (t.get('fmt') or '').startswith(('uint8', 'uint16')):
            F.add('NOTE', 'data-colour-space-unset', f'{what} {name} is {t["fmt"]} on a {t["id"]} node with no colour space written (a float node is not colour managed)')
        else:
            F.add('NOTE', 'data-colour-space-unset', f'{what} {name}: no colour space written (float file, read as linear)')


# --------------------------------------------------------------------------- meshes


def triangles(counts):
    counts = np.asarray(counts, dtype=np.int64)
    off = np.concatenate([[0], np.cumsum(counts)[:-1]])
    nt = np.maximum(counts - 2, 0)
    face = np.repeat(np.arange(len(counts)), nt)
    start = np.repeat(np.cumsum(nt) - nt, nt)
    k = np.arange(nt.sum()) - start + 1
    o = off[face]
    return face, o, o + k, o + k + 1


def mesh_geometry(prim, world_scale):
    """Edge length of its faces in metres, and the metres one st unit spans, by each name it might carry."""
    m = UsdGeom.Mesh(prim)
    pts = m.GetPointsAttr().Get()
    counts = m.GetFaceVertexCountsAttr().Get()
    idx = m.GetFaceVertexIndicesAttr().Get()
    out = dict(points=len(pts) if pts is not None else 0, faces=len(counts) if counts is not None else 0)
    if not out['faces']:
        return out
    P = np.asarray(pts, dtype=np.float64) * world_scale
    counts_a = np.asarray(counts)
    idx_a = np.asarray(idx, dtype=np.int64)
    face, i0, i1, i2 = triangles(counts_a)
    a, b, c = P[idx_a[i0]], P[idx_a[i1]], P[idx_a[i2]]
    area_t = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
    area = float(area_t.sum())
    quad = float((counts_a == 4).mean())
    mean_face = area / out['faces']
    out['areaM2'] = area
    out['edgeM'] = math.sqrt(mean_face) if quad > 0.5 else math.sqrt(mean_face * 4 / math.sqrt(3))
    out['quadShare'] = quad
    api = UsdGeom.PrimvarsAPI(prim)
    out['uv'] = {}
    for pv in api.GetPrimvars():
        if pv.GetTypeName() not in (Sdf.ValueTypeNames.TexCoord2fArray, Sdf.ValueTypeNames.Float2Array, Sdf.ValueTypeNames.Double2Array):
            continue
        v = pv.ComputeFlattened() if hasattr(pv, 'ComputeFlattened') else pv.Get()
        if v is None or len(v) == 0:
            continue
        uv = np.asarray(v, dtype=np.float64)
        interp = pv.GetInterpolation()
        try:
            if interp == UsdGeom.Tokens.faceVarying and len(uv) == len(idx_a):
                ua, ub, uc = uv[i0], uv[i1], uv[i2]
            elif interp == UsdGeom.Tokens.vertex and len(uv) == len(P):
                ua, ub, uc = uv[idx_a[i0]], uv[idx_a[i1]], uv[idx_a[i2]]
            else:
                continue
        except IndexError:
            continue
        auv = float((0.5 * np.abs((ub[:, 0] - ua[:, 0]) * (uc[:, 1] - ua[:, 1]) - (uc[:, 0] - ua[:, 0]) * (ub[:, 1] - ua[:, 1]))).sum())
        out['uv'][pv.GetPrimvarName()] = dict(metresPerUnit=(math.sqrt(area / auv) if auv > 0 else None),
                                              range=[float(uv.min()), float(uv.max())])
    return out


def world_scale_of(xf):
    m = np.array([[xf[i][j] for j in range(3)] for i in range(3)])
    d = abs(np.linalg.det(m))
    return d ** (1 / 3) if d > 0 else 1.0


class Camera:
    def __init__(self, prim):
        self.name = prim.GetName()
        cam = UsdGeom.Camera(prim)
        gc = cam.GetCamera(Usd.TimeCode.Default())
        xf = gc.transform
        self.pos = np.array(xf.ExtractTranslation())
        rot = xf.ExtractRotationMatrix()
        self.right = np.array(rot.GetRow(0))
        self.up = np.array(rot.GetRow(1))
        self.fwd = -np.array(rot.GetRow(2))
        self.focal = float(gc.focalLength)
        self.tx = 0.5 * gc.horizontalAperture / self.focal
        self.ty = 0.5 * gc.verticalAperture / self.focal
        def a(n, d):
            at = prim.GetAttribute(n)
            v = at.Get() if at and at.HasValue() else None
            return d if v is None else float(v)
        # UsdGeomCamera: the image is scaled by 2^exposure * time * iso/100 * responsivity / fStop^2 (fStop 0 = off)
        fs = a('exposure:fStop', 0.0)
        factor = (2.0 ** a('exposure', 0.0)) * a('exposure:time', 1.0) * a('exposure:iso', 100.0) / 100.0 * a('exposure:responsivity', 1.0)
        self.exposure = factor / (fs * fs) if fs > 0 else factor
        self.fstop = a('fStop', 0.0)
        self.extra = {a.GetName(): a.Get() for a in prim.GetAttributes() if a.GetName().startswith(('exposure', 'karma:camera', 'houdini:'))}

    def in_view(self, P, slack=1.4):
        v = P - self.pos
        z = v @ self.fwd
        with np.errstate(divide='ignore', invalid='ignore'):
            ok = (z > 0) & (np.abs(v @ self.right) <= slack * self.tx * z) & (np.abs(v @ self.up) <= slack * self.ty * z)
        return ok


def texel_need(cam, d):
    shot = cam.name.lower()
    near = SHOT_NEAREST_M.get(shot)
    if near is None:        # a camera of another lane (the town's street, street_back, district_high)
        near = 3.5 if shot.startswith('street') else (20.0 if shot.startswith(('town', 'district')) else 2.0)
    return cam.focal * WIDTH_PX / (SENSOR_MM * max(d, near)), shot


def corners(rng):
    lo, hi = np.array(rng.GetMin()), np.array(rng.GetMax())
    return np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])


# --------------------------------------------------------------------------- walk a stage


class Walk:
    def __init__(self, stage, cameras, fallback_shot):
        self.stage = stage
        self.cams = cameras
        self.fallback = fallback_shot
        self.xf = UsdGeom.XformCache()
        self.bb = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.default_, UsdGeom.Tokens.render], useExtentsHint=True)
        self.records = []
        self.seen_instance = {}
        self.hidden = 0
        self.guides = 0

    def run(self):
        self.visit(self.stage.GetPseudoRoot(), None)

    def children(self, prim):
        return prim.GetFilteredChildren(Usd.TraverseInstanceProxies(Usd.PrimDefaultPredicate))

    def visit(self, prim, ctx):
        if prim.IsA(UsdGeom.Imageable) and prim.GetParent():
            im = UsdGeom.Imageable(prim)
            if im.ComputeVisibility() == UsdGeom.Tokens.invisible:
                self.hidden += 1
                return
            if im.ComputePurpose() in (UsdGeom.Tokens.guide, UsdGeom.Tokens.proxy):
                self.guides += 1
                return
        if prim.IsInstance():
            key = str(prim.GetPrototype().GetPath())
            pos = np.array(self.xf.GetLocalToWorldTransform(prim).ExtractTranslation())
            if key in self.seen_instance:
                for rec in self.seen_instance[key]:
                    rec['instances'] += 1
                    rec['positions'].append(pos)
                return
            self.seen_instance[key] = []
            before = len(self.records)
            self.visit_children(prim, dict(ctx or {}, instance=key, instpos=pos))
            for rec in self.records[before:]:
                rec['instances'] = 1
                rec['positions'] = [pos]
                rec['native'] = key
                self.seen_instance[key].append(rec)
            return
        if prim.IsA(UsdGeom.PointInstancer):
            self.instancer(prim)
            return
        if prim.IsA(UsdGeom.Mesh):
            self.mesh(prim, ctx)
            return
        self.visit_children(prim, ctx)

    def visit_children(self, prim, ctx):
        for c in self.children(prim):
            self.visit(c, ctx)

    def instancer(self, prim):
        pi = UsdGeom.PointInstancer(prim)
        protos = pi.GetPrototypesRel().GetTargets()
        ids = pi.GetProtoIndicesAttr().Get()
        pos = pi.GetPositionsAttr().Get()
        if ids is None or pos is None:
            return
        ids = np.asarray(ids)
        pos = np.asarray(pos, dtype=np.float64)
        inv = pi.GetInvisibleIdsAttr().Get()
        keep = np.ones(len(ids), bool)
        if inv:
            keep[np.asarray(inv, dtype=np.int64)] = False
        xf = self.xf.GetLocalToWorldTransform(prim)
        m = np.array(xf).T
        wpos = (m[:3, :3] @ pos.T).T + m[:3, 3]
        for i, tp in enumerate(protos):
            sel = (ids == i) & keep
            if not sel.any():
                continue
            proto = self.stage.GetPrimAtPath(tp)
            before = len(self.records)
            self.visit(proto, dict(pointInstancer=str(prim.GetPath()), instpos=None))
            for rec in self.records[before:]:
                rec['instances'] = int(sel.sum())
                rec['positions'] = [wpos[sel]]
                rec['instancer'] = str(prim.GetPath())

    def mesh(self, prim, ctx):
        xf = self.xf.GetLocalToWorldTransform(prim)
        ws = world_scale_of(xf)
        rec = dict(path=str(prim.GetPath()), prim=prim, layer=layer_of(prim), instances=1, positions=None, scale=ws, ctx=ctx)
        self.records.append(rec)


def mesh_facts(rec, walk):
    """Everything about one mesh that the audit needs: material, geometry, settings, nearest camera."""
    prim = rec['prim']
    api = UsdShade.MaterialBindingAPI(prim)
    mats = []
    try:
        mat, _ = api.ComputeBoundMaterial()
    except Exception:       # noqa: BLE001
        mat = None
    if mat:
        mats.append(mat.GetPrim())
    try:
        for ss in UsdGeom.Subset.GetAllGeomSubsets(UsdGeom.Imageable(prim)):
            m2, _ = UsdShade.MaterialBindingAPI(ss.GetPrim()).ComputeBoundMaterial()
            if m2 and m2.GetPrim() not in mats:
                mats.append(m2.GetPrim())
    except Exception:       # noqa: BLE001
        pass
    rec['materials'] = mats
    g = mesh_geometry(prim, rec['scale'])
    rec['geom'] = g
    pvs = UsdGeom.PrimvarsAPI(prim)

    def setting(name):
        for full in (f'karma:object:{name}',):
            pv = pvs.FindPrimvarWithInheritance(full)
            if pv and pv.HasValue():
                return pv.Get()
            a = prim.GetAttribute('primvars:' + full) or prim.GetAttribute(full)
            if a and a.HasValue():
                return a.Get()
        return None
    rec['truedisplace'] = setting('truedisplace')
    rec['dicingquality'] = setting('dicingquality')
    rec['displacebound'] = setting('displacebound')
    rec['shadowAttrs'] = {a.GetName(): a.Get() for a in prim.GetAttributes()
                          if re.search(r'shadow|visibleIn|castsShadow|karma:object:(?!displace|dicing|truedisplace)', a.GetName()) and a.HasValue()}
    rec['st'] = [n for n in g.get('uv', {})]
    # nearest camera, by the points the mesh sits at
    if rec['positions'] is None:
        bb = walk.bb.ComputeWorldBound(prim).ComputeAlignedRange()
        rng = bb
        pts = corners(rng) if not rng.IsEmpty() else np.zeros((0, 3))
        rec['bbox'] = (list(rng.GetMin()), list(rng.GetMax())) if not rng.IsEmpty() else None
        lo, hi = (np.array(rng.GetMin()), np.array(rng.GetMax())) if not rng.IsEmpty() else (None, None)
    else:
        pts = np.concatenate([np.atleast_2d(p) for p in rec['positions']])
        lo = hi = None
    best = None
    d_any = None
    for cam in walk.cams:
        if lo is not None:
            nearest = np.minimum(np.maximum(cam.pos, lo), hi)
            d = float(np.linalg.norm(nearest - cam.pos))
            seen = bool(cam.in_view(np.vstack([pts, (lo + hi) / 2])).any()) or d == 0.0
        else:
            dd = np.linalg.norm(pts - cam.pos, axis=1)
            d = float(dd.min())
            seen = bool(cam.in_view(pts).any())
        d_any = d if d_any is None else min(d_any, d)
        if seen:
            need, shot = texel_need(cam, d)
            if best is None or need > best[0]:
                best = (need, shot, d)
    rec['nearestCameraM'] = d_any
    rec['view'] = dict(needTexelsPerM=best[0], shot=best[1], distanceM=best[2]) if best else None
    return rec


# --------------------------------------------------------------------------- one mesh against its material


def judge_mesh(rec, matrecs, fallback):
    """Findings that need the mesh as well as the material."""
    F = Findings()
    g = rec['geom']
    edge = g.get('edgeM')
    near = rec['nearestCameraM']
    within = near is not None and near <= NEAR_M
    shot_default = fallback
    if not matrecs:
        F.add('FAIL', 'no-material', 'visible mesh with no material bound: it renders as default grey clay')
    for mr in matrecs:
        if 'findings' not in mr:
            continue
        # roughness constant: FAIL near a camera
        if any(c == 'rough-const' for _, c, _ in mr['findings']):
            if within or (near is None and not rec['view'] and SHOT_NEAREST_M.get(shot_default, 5) <= NEAR_M):
                F.add('FAIL', 'rough-const-near',
                      f'constant roughness {mr.get("roughConst")} within {NEAR_M:g} m of a camera ({"%.1f" % near} m)' if near is not None
                      else f'constant roughness {mr.get("roughConst")} on a prop/place the {shot_default} shot sees inside 40 m')
        disp = mr.get('displacement')
        if disp:
            if edge is not None and edge < FINE_M:
                F.add('FAIL', 'disp-on-fine', f'displacement on a mesh whose faces are {edge * 100:.1f} cm ({g["faces"]:,} faces): finer than 25 cm it must be a normal map; Karma dices it again and fills the card')
            if rec['truedisplace'] == 0:
                F.add('WARN', 'disp-off', 'primvars:karma:object:truedisplace is 0: the material\'s height is not drawn on this mesh (the surface is flat unless a normal map stands in)')
            elif rec['truedisplace'] is None:
                F.add('FAIL', 'disp-no-truedisplace', 'displaced mesh does not state primvars:karma:object:truedisplace = 1')
            if rec['truedisplace'] == 0:
                pass
            elif rec['dicingquality'] is None:
                F.add('FAIL', 'disp-no-dicing', 'displaced mesh does not state primvars:karma:object:dicingquality = 1')
            elif abs(float(rec['dicingquality']) - 1.0) > 1e-6:
                F.add('WARN', 'disp-dicing', f'dicing quality {rec["dicingquality"]}, PLAN says 1')
            if rec['truedisplace'] == 0:
                pass
            elif rec['displacebound'] is None:
                F.add('FAIL', 'disp-no-bound', 'displaced mesh does not state primvars:karma:object:displacebound: the relief is clipped at the default bound')
            elif disp.get('boundM') and float(rec['displacebound']) + 1e-9 < float(disp['boundM']):
                F.add('FAIL', 'disp-bound-low', f'displacebound {float(rec["displacebound"]):.4f} m is under the material\'s own {float(disp["boundM"]):.4f} m: peaks are cut')
        else:
            if edge is not None and edge < FINE_M and not mr.get('normalMap'):
                F.add('FAIL', 'fine-no-normal', f'faces {edge * 100:.1f} cm and no displacement and no normal map: the detail has nowhere to come from')
        if edge is not None and edge < FINE_M and mr.get('normalMap') is False and disp:
            F.add('FAIL', 'fine-no-normal', f'faces {edge * 100:.1f} cm: needs a normal map (it has displacement only)')
        # UVs
        need_prim = {t['geomprop'] or 'st' for t in mr['textures'] if t['origin'].startswith('primvar')}
        uses_uv = any(t['origin'] in ('uv', 'unknown') for t in mr['textures'])
        have = set(g.get('uv', {}))
        if mr['textures']:
            for name in sorted(need_prim):
                if name not in have:
                    F.add('FAIL', 'no-st', f'material reads primvar "{name}" and the mesh has none (it has: {sorted(have) or "no uv"})')
            if any(t['origin'] == 'uv' for t in mr['textures']) and not have:
                F.add('FAIL', 'no-st', 'material reads texcoords and the mesh has no st/uv primvar')
            elif any(t['origin'] == 'unknown' for t in mr['textures']) and not have:
                F.add('WARN', 'no-st', 'material reads coordinates this audit could not trace and the mesh has no st/uv primvar')
        # texels a metre
        dens = []
        rough = []
        for t in mr['textures']:
            if t['role'] not in ('base', 'normal', 'rough') or not t['width']:
                continue
            if t['role'] == 'base' and t.get('class') == 'mask':
                continue
            if t['origin'] == 'world':
                mpu = 1.0
            elif t['origin'].startswith('primvar:') or t['origin'] in ('uv', 'unknown'):
                key = t['geomprop'] or ('st' if 'st' in have else (sorted(have)[0] if have else None))
                u = g.get('uv', {}).get(key) if key else None
                mpu = u.get('metresPerUnit') if u else None
            else:
                mpu = None
            if not mpu:
                continue
            tpm = t['width'] * t['repeats'] / mpu
            t.setdefault('texelsPerM', {})[rec['path']] = tpm
            need = None
            if rec['view']:
                need, shot = rec['view']['needTexelsPerM'], rec['view']['shot']
            else:
                shot = shot_default
                need = PLAN_TEXELS.get(shot)
            if need is None:
                continue
            if t['role'] == 'rough':
                rough.append((tpm, os.path.basename(t['path']), need, shot))
            if t['role'] != 'base':
                continue
            dens.append((tpm, os.path.basename(t['path']), need, shot))
        if rough:
            tpm, nm, need, shot = max(rough)
            if tpm < 0.15 * need:
                F.add('WARN', 'rough-low', f'finest roughness map {nm}: {tpm:,.0f} texels/m against {need:,.0f} the {shot} shot needs ({tpm / need:.0%}); a detail layer adds colour and height but not roughness')
        if dens:
            tpm, nm, need, shot = max(dens)       # the finest colour layer, detail included, is what the camera sees
            if tpm < 0.5 * need:
                F.add('FAIL', 'texel-low', f'finest colour map {nm}: {tpm:,.0f} texels/m against {need:,.0f} the {shot} shot needs ({tpm / need:.0%})')
            elif tpm < need:
                F.add('WARN', 'texel-low', f'finest colour map {nm}: {tpm:,.0f} texels/m against {need:,.0f} the {shot} shot needs ({tpm / need:.0%})')
    if not g.get('faces'):
        F.add('WARN', 'empty-mesh', 'mesh has no faces')
    if rec['shadowAttrs']:
        bad = {k: v for k, v in rec['shadowAttrs'].items() if v in (0, False) or str(v) == 'invisible'}
        if bad:
            F.add('FAIL', 'shadow-off', f'shadow or visibility switches off on this mesh: {bad}')
    return F


# --------------------------------------------------------------------------- render settings


def read_latlong(path):
    if oiio is None or not os.path.isfile(path):
        return None
    buf = oiio.ImageBuf(path)
    if buf.has_error:
        return None
    return buf.get_pixels(oiio.FLOAT)


def audit_render(stage, master=None):
    """Render settings, lights, cameras and the sky dome of a stage."""
    F = Findings()
    out = dict(renderSettings=[], lights=[], cameras=[], dome=None)
    for prim in stage.Traverse():
        if prim.GetTypeName() == 'RenderSettings':
            attrs = {a.GetName(): a.Get() for a in prim.GetAttributes() if a.HasValue() and a.GetName().startswith(('karma:', 'resolution', 'pixelAspect', 'dataWindow', 'houdini:', 'driver:'))}
            out['renderSettings'].append(dict(path=str(prim.GetPath()), attrs={k: _plain(v) for k, v in attrs.items()}))
    if not out['renderSettings']:
        F.add('WARN', 'no-render-settings', 'the stage carries no RenderSettings prim: limits come from the renderer default (Karma diffuse 1)')
    for rs in out['renderSettings']:
        a = rs['attrs']
        dl = a.get('karma:global:diffuselimit')
        out.setdefault('limits', {}).update(diffuse=dl, volume=a.get('karma:global:volumelimit'),
                                            reflect=a.get('karma:global:reflectlimit'), refract=a.get('karma:global:refractlimit'),
                                            color=a.get('karma:global:colorlimit'))
        if dl is None:
            F.add('FAIL', 'no-diffuse-limit', 'diffuse bounce limit is not authored: sand lit by sun will not light the shade')
        elif dl < 4:
            F.add('FAIL', 'diffuse-low', f'diffuse limit {dl}: the canyon shade is lit by sand bounce; at least 4')
        elif dl == 4:
            F.add('NOTE', 'diffuse-4', 'diffuse limit 4: the floor of PLAN\'s rule; 6 lights deep shade and wall-to-wall bounce better (cost: a few percent)')
        if a.get('karma:global:reflectlimit') is None:
            F.add('NOTE', 'reflect-default', 'reflect limit not authored')
        cl = a.get('karma:global:colorlimit')
        if cl is not None and cl < 1e4:
            F.add('NOTE', 'colorlimit', f'colour limit {cl:g}: clamps the sun disc and glints of it (the suns are at up to ~6e4 in render units) '
                  'but not the lit ground (under 1)')
    cams = [Camera(p) for p in stage.Traverse() if p.IsA(UsdGeom.Camera)]
    for c in cams:
        out['cameras'].append(dict(name=c.name, focal=c.focal, exposureFactor=c.exposure, fStop=c.fstop))
        if abs(c.exposure - 1.0) > 1e-3:
            F.add('FAIL', 'camera-exposure', f'camera {c.name} scales the image by {c.exposure:.3g} (exposure, time, iso, fStop): exposure goes only through camera.py')
    lights = [p for p in stage.Traverse() if p.HasAPI(UsdLux.LightAPI) or p.IsA(UsdLux.BoundableLightBase) or p.IsA(UsdLux.NonboundableLightBase)]
    exps = set()
    suns = []
    sky_lux = None
    for p in lights:
        l = UsdLux.LightAPI(p)
        d = dict(path=str(p.GetPath()), type=p.GetTypeName())
        for nm in ('intensity', 'exposure', 'angle', 'color', 'normalize', 'diffuse', 'specular'):
            a = p.GetAttribute('inputs:' + nm)
            if a and a.HasValue():
                d[nm] = _plain(a.Get())
        tx = p.GetAttribute('inputs:texture:file')
        if tx and tx.HasValue():
            d['texture'] = resolve_asset(tx, tx.Get())[0]
        sh = UsdLux.ShadowAPI(p) if p.HasAPI(UsdLux.ShadowAPI) else None
        enable = p.GetAttribute('inputs:shadow:enable')
        d['shadowEnable'] = bool(enable.Get()) if enable and enable.HasValue() else True
        if not d['shadowEnable']:
            F.add('FAIL', 'light-no-shadow', f'{p.GetName()}: inputs:shadow:enable is off: no shadows from this light')
        for coll in ('lightLink', 'shadowLink'):
            c = Usd.CollectionAPI(p, coll) if Usd.CollectionAPI.CanContainPropertyName(coll) else None
            if c and p.GetRelationship(f'collection:{coll}:includes') or p.GetAttribute(f'collection:{coll}:includeRoot'):
                inc = p.GetAttribute(f'collection:{coll}:includeRoot')
                incl = p.GetRelationship(f'collection:{coll}:includes')
                d[coll] = dict(includeRoot=(inc.Get() if inc else None), includes=len(incl.GetTargets()) if incl else 0,
                               excludes=len(p.GetRelationship(f'collection:{coll}:excludes').GetTargets()) if p.GetRelationship(f'collection:{coll}:excludes') else 0)
                if d[coll]['includeRoot'] is False or d[coll]['excludes'] or d[coll]['includes']:
                    F.add('FAIL' if coll == 'shadowLink' else 'WARN', f'{coll}-narrowed', f'{p.GetName()} has {coll} {d[coll]}: objects are left out of its {"shadows" if coll == "shadowLink" else "light"}')
                else:
                    F.add('NOTE', f'{coll}-default', f'{p.GetName()}: {coll} authored as include-everything (the default): nothing dropped')
        if 'exposure' in d:
            exps.add(d['exposure'])
        out['lights'].append(d)
        if p.IsA(UsdLux.DistantLight):
            ang = d.get('angle')
            inten = d.get('intensity')
            ex = d.get('exposure', 0.0)
            col = d.get('color', (1, 1, 1))
            lum = 0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2]
            omega = math.pi * math.radians((ang or 0) / 2) ** 2
            lux = (inten or 0) * (2 ** ex) * lum * omega * (2 ** 13 if ex == -13 else 1)
            d['angularDiameterDeg'] = ang
            d['normalLuxFromLight'] = lux if d.get('normalize') in (False, 0, None) else None
            suns.append(d)
            if not ang or ang <= 0:
                F.add('FAIL', 'sun-point', f'{p.GetName()}: angle {ang}: a point sun gives hard shadows; Tatoo\'s suns are 0.66 and 0.48 degrees wide')
        if p.IsA(UsdLux.DomeLight) and d.get('texture'):
            sky = read_latlong(d['texture'])
            if sky is not None:
                h, w = sky.shape[:2]
                lum_img = 0.2126 * sky[..., 0] + 0.7152 * sky[..., 1] + 0.0722 * sky[..., 2]
                bad = int((~np.isfinite(sky)).sum())
                if bad:
                    r_, c_ = np.nonzero(~np.isfinite(lum_img))
                    F.add('FAIL', 'dome-inf', f'dome {os.path.basename(os.path.dirname(d["texture"]))}/dome.exr has {bad:,} infinite or NaN channel values '
                          f'(a half-float file overflows at 65,504): rows {r_.min()}-{r_.max()}, columns {c_.min()}-{c_.max()} '
                          f'(zenith {90 * 0 + (r_.min() + 0.5) / h * 180:.0f}-{(r_.max() + 0.5) / h * 180:.0f} deg, azimuth {c_.min() / w * 360:.0f}-{c_.max() / w * 360:.0f} deg): '
                          'a firefly or a lost aureole beside the suns')
                lum_img = np.where(np.isfinite(lum_img), lum_img, 0.0)
                th = (np.arange(h) + 0.5) / h * math.pi
                dth, dph = math.pi / h, 2 * math.pi / w
                wgt = (np.cos(th) * np.sin(th) * dth * dph)[:, None]
                up = th < math.pi / 2
                E_up = float((lum_img[up] * wgt[up]).sum())
                solid = (np.sin(th) * dth * dph)[:, None]
                lower_mean = float((lum_img[~up] * solid[~up]).sum() / solid[~up].sum())
                upper_mean = float((lum_img[up] * solid[up]).sum() / solid[up].sum())
                scale = (2 ** d.get('exposure', 0.0)) * (d.get('intensity') or 1.0)
                out['dome'] = dict(file=d['texture'], size=[w, h], horizontalIlluminanceTexture=E_up, scaleWithLightExposure=scale,
                                   max=float(lum_img.max()), meanUpper=upper_mean, meanLower=lower_mean,
                                   luxAtGround=E_up * scale * (2 ** 13 if d.get('exposure') == -13 else 1))
                sky_lux = out['dome']['luxAtGround']
                if lower_mean > 0.1 * upper_mean:
                    F.add('WARN', 'dome-lower', f'the dome\'s lower half is {lower_mean / max(upper_mean, 1e-9):.0%} of its upper in mean luminance: a lit ground baked into the environment. '
                          'The ground is also traced, so this only shows where a ray leaves the land (tile edges, holes, spikes, the underside of a floating stone) and then lights it twice')
                else:
                    F.add('NOTE', 'dome-lower-ok', f'dome lower half is {lower_mean / max(upper_mean, 1e-9):.1%} of the upper: no double ground bounce')
                if lum_img.max() > 50 * max(upper_mean, 1e-9):
                    F.add('WARN', 'dome-sun', f'the dome carries a spot {lum_img.max() / max(upper_mean, 1e-9):.0f} times its mean (a sun in the texture as well as the distant lights?)')
            else:
                F.add('FAIL', 'dome-unreadable', f'dome texture does not open: {d["texture"]}')
    if len(exps) > 1:
        F.add('FAIL', 'exposure-mixed', f'lights carry different exposures {sorted(exps)}: one render scale for every light')
    out['sunLuxSum'] = sum(s['normalLuxFromLight'] or 0 for s in suns)
    out['skyLux'] = sky_lux
    out['sunCount'] = len(suns)
    if lights and len(suns) < 2:
        F.add('WARN', 'one-sun', 'fewer than two distant lights: Tatooine has two suns')
    if not lights:
        F.add('NOTE', 'no-lights', 'this stage file carries no lights (the sky layer is a separate layer of the frame)')
    out['findings'] = F.items
    return out


def _plain(v):
    if isinstance(v, (Gf.Vec3f, Gf.Vec3d, Gf.Vec2f, Gf.Vec2d, Gf.Vec4f, Gf.Vec4d)):
        return [float(x) for x in v]
    if isinstance(v, Sdf.AssetPath):
        return v.path
    if isinstance(v, (np.floating,)):
        return float(v)
    return v if isinstance(v, (int, float, str, bool, type(None))) else str(v)


# --------------------------------------------------------------------------- main


def part_of(layer, master):
    try:
        rel = os.path.relpath(layer, master).replace('\\', '/')
    except ValueError:
        rel = layer.replace('\\', '/')
    parts = rel.split('/')
    if parts[0] in ('town', 'models', 'surfaces', 'walls', 'life', 'placement') and len(parts) > 2:
        return '/'.join(parts[:2]) if parts[0] != 'walls' else '/'.join(parts[:3] if parts[1] == 'kit' else parts[:2])
    return '/'.join(parts[:2])


def audit_stage(path, args, master):
    LOG('open', path)
    stage = Usd.Stage.Open(path, Usd.Stage.LoadAll)
    if args.render_only:
        return dict(stage=path, when=time.strftime('%Y-%m-%d %H:%M'), meshes=[], materials=[], hidden=0, guides=0, cameras=[],
                    render=audit_render(stage, master))
    cams = [Camera(p) for p in stage.Traverse() if p.IsA(UsdGeom.Camera)]
    if args.cameras:
        cstage = Usd.Stage.Open(args.cameras)
        cams += [Camera(p) for p in cstage.Traverse() if p.IsA(UsdGeom.Camera)]
    walk = Walk(stage, cams, args.shot)
    walk.run()
    recs = walk.records
    if args.sample and len(recs) > args.sample * 40:
        rng = np.random.default_rng(1)
        recs = [recs[i] for i in sorted(rng.choice(len(recs), args.sample * 40, replace=False))]
    LOG(f'{len(recs)} visible meshes ({walk.hidden} hidden skipped), {len(cams)} cameras')
    matcache = {}
    meshes = []
    for rec in recs:
        mesh_facts(rec, walk)
        mrs = []
        for mp in rec['materials']:
            key = str(mp.GetPath()) + '|' + mp.GetStage().GetRootLayer().identifier
            if key not in matcache:
                matcache[key] = audit_material(mp, rec['path'])
            mrs.append(matcache[key])
        F = judge_mesh(rec, mrs, args.shot)
        meshes.append(dict(path=rec['path'], layer=rec['layer'], part=part_of(rec['layer'], master), instances=rec['instances'],
                           materials=[m['path'] for m in mrs], geom={k: v for k, v in rec['geom'].items() if k != 'uv'},
                           uv={k: v for k, v in rec['geom'].get('uv', {}).items()}, nearestCameraM=rec['nearestCameraM'],
                           view=rec['view'], truedisplace=rec['truedisplace'], dicingquality=rec['dicingquality'],
                           displacebound=rec['displacebound'], findings=F.items))
    # a material library has materials no mesh in this file uses: audit them as they stand
    for prim in stage.Traverse():
        if prim.IsA(UsdShade.Material):
            key = str(prim.GetPath()) + '|' + prim.GetStage().GetRootLayer().identifier
            if key not in matcache:
                matcache[key] = audit_material(prim, '')
                matcache[key]['unbound'] = True
    mats = []
    for m in matcache.values():
        users = [x for x in meshes if m['path'] in x['materials']]
        extra = collections.OrderedDict()
        for x in users:
            for it in x['findings']:
                extra.setdefault(tuple(it), 0)
                extra[tuple(it)] += x['instances']
        m['meshCount'] = len(users)
        m['instances'] = sum(x['instances'] for x in users)
        m['part'] = part_of(m['layer'], master)
        m['meshFindings'] = [[*k, v] for k, v in extra.items()]
        tpm = {}
        for t in m['textures']:
            for mp, v in t.get('texelsPerM', {}).items():
                tpm.setdefault(t['role'], []).append(v)
        m['texelsPerM'] = {r: [min(v), max(v)] for r, v in tpm.items()}
        mats.append(m)
    for m in mats:
        for t in m['textures']:
            t.pop('texelsPerM', None)
    result = dict(stage=path, when=time.strftime('%Y-%m-%d %H:%M'), meshes=meshes, materials=mats, hidden=walk.hidden, guides=walk.guides,
                  cameras=[c.name for c in cams])
    if not args.no_render:
        result['render'] = audit_render(stage, master)
    return result


def summarize(res, f):
    P = lambda *a: print(*a, file=f)
    P(f'## {res["stage"]}')
    P(f'{len(res["meshes"])} visible meshes ({sum(m["instances"] for m in res["meshes"]):,} counting instances), '
      f'{len(res["materials"])} materials, {res["hidden"]} hidden skipped, cameras: {", ".join(res["cameras"]) or "none"}')
    nomat = [m for m in res['meshes'] if not m['materials']]
    P(f'meshes with no material: {len(nomat)}' + ''.join(f'\n  - {m["path"]} ({m["geom"].get("faces", 0):,} faces)' for m in nomat[:15]))
    flat = [m for m in res['materials'] if any(c == 'flat-colour' for _, c, _ in m['findings'])]
    P(f'flat-colour materials: {len(flat)}' + ''.join(f'\n  - {m["path"]}' for m in flat[:15]))
    P('')
    P('| part | material | meshes | missing or wrong |')
    P('| --- | --- | ---: | --- |')
    for m in sorted(res['materials'], key=lambda m: (m['part'], m['path'])):
        fl = [(s, c, t) for s, c, t in m['findings'] if s != 'NOTE'] + [(s, c, t) for s, c, t, _ in m['meshFindings'] if s != 'NOTE']
        seen = set()
        txt = []
        for s, c, t in sorted(fl, key=lambda x: x[0]):
            if (c, t) in seen:
                continue
            seen.add((c, t))
            txt.append(f'{s} {c}: {t}')
        P(f'| {m["part"]} | {m["path"]} | {m["meshCount"]} | {"<br>".join(txt) or "ok"} |')
    r = res.get('render')
    if r:
        P('')
        P('render: ' + json.dumps(dict(limits=r.get('limits'), suns=r['sunCount'], sunLux=round(r['sunLuxSum']), skyLux=r['skyLux']), default=str))
        for s, c, t in r['findings']:
            P(f'  {s} {c}: {t}')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('stages', nargs='+')
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--json', help='write the full result here')
    ap.add_argument('--md', help='write the readable summary here')
    ap.add_argument('--shot', default='people', choices=sorted(PLAN_TEXELS) + ['street'],
                    help='the shot a stage with no cameras is held to (PLAN texel need); default people')
    ap.add_argument('--cameras', help='a cameras.usda to measure distances and texel need against')
    ap.add_argument('--sample', type=int, default=0, help='audit about 40 x N meshes picked evenly, for a huge stage')
    ap.add_argument('--no-render', action='store_true', help='skip the render settings and lights audit')
    ap.add_argument('--render-only', action='store_true', help='audit only the render settings, lights and cameras (a frame\'s render.usda)')
    a = ap.parse_args(argv)
    results = []
    for p in a.stages:
        results.append(audit_stage(p, a, a.master))
    if a.json:
        with open(a.json, 'w', encoding='utf-8') as f:
            json.dump(results if len(results) > 1 else results[0], f, indent=1, default=str)
    out = open(a.md, 'w', encoding='utf-8') if a.md else sys.stdout
    for r in results:
        summarize(r, out)
    if a.md:
        out.close()
    return results


if __name__ == '__main__':
    main()
