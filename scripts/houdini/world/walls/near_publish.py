"""Publish a near-rock piece: walls/kit/<id>/v<NNN>/ with the near mesh (the
whole prepared scan, 8K maps, the close-up layer with true displacement of
5 mm at most) and the mid mesh (about 40,000 faces, 4K maps), a MaterialX
Standard Surface each; walls/kit/<id>/piece.usd points at the newest version
(variant set `lod`: near | mid), current.json names it.

    python -I publish.py <id> --rock limestone|sandstone
"""
import argparse
import json
import os
import shutil
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
MASTER = 'C:/Users/tilak/tatooine-master'
DETAIL_TILE = 1.83
DETAIL_AMP = 0.005


def vnormals(P, T):
    q = np.round(P / 1e-6).astype(np.int64)
    _, inv = np.unique(q, axis=0, return_inverse=True); inv = inv.ravel()
    c = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    acc = np.zeros((inv.max() + 1, 3))
    for i in range(3):
        np.add.at(acc, inv[T[:, i]], c)
    n = acc[inv]
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-20)


def arr(a, fmt):
    return ', '.join(fmt % tuple(r) if np.ndim(r) else fmt % r for r in a)


def mesh_usda(path, P, N, UV, T, prim):
    lo, hi = P.min(0), P.max(0)
    st = np.stack([UV[:, 0], 1 - UV[:, 1]], 1)
    with open(path, 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "%s"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n' % prim)
        f.write('def Mesh "%s"\n{\n' % prim)
        f.write('    float3[] extent = [(%.5f, %.5f, %.5f), (%.5f, %.5f, %.5f)]\n' % (*lo, *hi))
        f.write('    int[] faceVertexCounts = [%s]\n' % ', '.join(['3'] * len(T)))
        f.write('    int[] faceVertexIndices = [%s]\n' % ', '.join(map(str, T.ravel())))
        f.write('    point3f[] points = [%s]\n' % arr(P, '(%.5f, %.5f, %.5f)'))
        f.write('    normal3f[] normals = [%s] (\n        interpolation = "vertex"\n    )\n' % arr(N, '(%.4f, %.4f, %.4f)'))
        f.write('    texCoord2f[] primvars:st = [%s] (\n        interpolation = "vertex"\n    )\n' % arr(st, '(%.6f, %.6f)'))
        f.write('    uniform token subdivisionScheme = "none"\n    uniform token orientation = "rightHanded"\n')
        f.write('}\n')


class G:
    """A MaterialX node graph written as USD shaders, under one Material."""

    def __init__(self, mat):
        self.mat, self.lines = mat, []

    def node(self, name, nid, ins, out_type):
        L = ['        def Shader "%s"' % name, '        {', '            uniform token info:id = "%s"' % nid]
        for k, (t, v) in ins.items():
            if isinstance(v, str) and v.startswith('<'):
                L.append('            %s inputs:%s.connect = %s' % (t, k, v[1:]))
            elif t == 'asset':
                L.append('            asset inputs:%s = @%s@ (\n                colorSpace = "%s"\n            )' % (k, v[0], v[1]))
            else:
                L.append('            %s inputs:%s = %s' % (t, k, v))
        L.append('            %s outputs:out' % out_type)
        L.append('        }')
        self.lines += L
        return '<' + '<%s/%s.outputs:out>' % (self.mat, name)


def material(path_prim, maps, detail):
    """maps: dict albedo, rough, normal (absolute paths). detail: None or dict height, ratio."""
    g = G(path_prim)
    st = g.node('st', 'ND_texcoord_vector2', {'index': ('int', 0)}, 'float2')
    alb = g.node('albedo', 'ND_image_color3', {'file': ('asset', (maps['albedo'], 'srgb_texture')), 'texcoord': ('float2', st)}, 'color3f')
    rgh = g.node('rough', 'ND_image_float', {'file': ('asset', (maps['rough'], 'raw')), 'texcoord': ('float2', st)}, 'float')
    nmi = g.node('normal_tex', 'ND_image_vector3', {'file': ('asset', (maps['normal'], 'raw')), 'texcoord': ('float2', st)}, 'vector3f')
    nrm = g.node('normal_map', 'ND_normalmap_float', {'in': ('vector3f', nmi), 'scale': ('float', 1.0)}, 'normal3f')
    base = alb
    disp = None
    if detail:
        # triplanar in the piece's own metres (object space), weights |n|^4
        pos = g.node('P', 'ND_position_vector3', {'space': ('string', '"object"')}, 'vector3f')
        nob = g.node('Nobj', 'ND_normal_vector3', {'space': ('string', '"object"')}, 'vector3f')
        ps = g.node('Ptile', 'ND_divide_vector3FA', {'in1': ('vector3f', pos), 'in2': ('float', DETAIL_TILE)}, 'vector3f')
        sp = g.node('Psep', 'ND_separate3_vector3', {'in': ('vector3f', ps)}, 'float')
        g.lines[-2] = '            float outputs:outx\n            float outputs:outy\n            float outputs:outz'
        sepo = lambda c: '<<%s/Psep.outputs:out%s>' % (path_prim, c)
        an = g.node('Nabs', 'ND_absval_vector3', {'in': ('vector3f', nob)}, 'vector3f')
        a4 = g.node('Npow', 'ND_power_vector3FA', {'in1': ('vector3f', an), 'in2': ('float', 4.0)}, 'vector3f')
        ns = g.node('Nsep', 'ND_separate3_vector3', {'in': ('vector3f', a4)}, 'float')
        g.lines[-2] = '            float outputs:outx\n            float outputs:outy\n            float outputs:outz'
        nso = lambda c: '<<%s/Nsep.outputs:out%s>' % (path_prim, c)
        s1 = g.node('wsum1', 'ND_add_float', {'in1': ('float', nso('x')), 'in2': ('float', nso('y'))}, 'float')
        s2 = g.node('wsum', 'ND_add_float', {'in1': ('float', s1), 'in2': ('float', nso('z'))}, 'float')
        planes = {'z': ('x', 'y'), 'x': ('z', 'y'), 'y': ('x', 'z')}   # facing axis: the two coordinates
        hsum, rsum = None, None
        for ax, (u, v) in planes.items():
            uv = g.node('uv_' + ax, 'ND_combine2_vector2', {'in1': ('float', sepo(u)), 'in2': ('float', sepo(v))}, 'float2')
            w = g.node('w_' + ax, 'ND_divide_float', {'in1': ('float', nso(ax)), 'in2': ('float', s2)}, 'float')
            h = g.node('h_' + ax, 'ND_image_float', {'file': ('asset', (detail['height'], 'raw')), 'texcoord': ('float2', uv)}, 'float')
            r = g.node('r_' + ax, 'ND_image_float', {'file': ('asset', (detail['ratio'], 'raw')), 'texcoord': ('float2', uv)}, 'float')
            hw = g.node('hw_' + ax, 'ND_multiply_float', {'in1': ('float', h), 'in2': ('float', w)}, 'float')
            rw = g.node('rw_' + ax, 'ND_multiply_float', {'in1': ('float', r), 'in2': ('float', w)}, 'float')
            hsum = hw if hsum is None else g.node('hs_' + ax, 'ND_add_float', {'in1': ('float', hsum), 'in2': ('float', hw)}, 'float')
            rsum = rw if rsum is None else g.node('rs_' + ax, 'ND_add_float', {'in1': ('float', rsum), 'in2': ('float', rw)}, 'float')
        ratio = g.node('ratio', 'ND_add_float', {'in1': ('float', rsum), 'in2': ('float', 0.5)}, 'float')
        base = g.node('base', 'ND_multiply_color3FA', {'in1': ('color3f', alb), 'in2': ('float', ratio)}, 'color3f')
        hc = g.node('hcentre', 'ND_subtract_float', {'in1': ('float', hsum), 'in2': ('float', 0.5)}, 'float')
        hm = g.node('hmetres', 'ND_multiply_float', {'in1': ('float', hc), 'in2': ('float', DETAIL_AMP)}, 'float')
        if maps.get('height'):
            # the scan's own relief under 12 cm, from its normal map (heights.py)
            sh = g.node('scan_h', 'ND_image_float', {'file': ('asset', (maps['height'], 'raw')), 'texcoord': ('float2', st)}, 'float')
            lo, hi = maps['heightRange']
            sm = g.node('scan_hm', 'ND_multiply_float', {'in1': ('float', sh), 'in2': ('float', hi - lo)}, 'float')
            so = g.node('scan_hoff', 'ND_add_float', {'in1': ('float', sm), 'in2': ('float', lo)}, 'float')
            hm = g.node('h_total', 'ND_add_float', {'in1': ('float', so), 'in2': ('float', hm)}, 'float')
        disp = g.node('displacement', 'ND_displacement_float', {'displacement': ('float', hm), 'scale': ('float', 1.0)}, 'token')
    surf = g.node('surface', 'ND_standard_surface_surfaceshader', {
        'base': ('float', 1.0), 'base_color': ('color3f', base), 'specular': ('float', 1.0),
        'specular_IOR': ('float', 1.55), 'specular_roughness': ('float', rgh), 'normal': ('vector3f', nrm)}, 'token')
    head = ['    def Material "%s"' % path_prim.split('/')[-1], '    {',
            '        token outputs:mtlx:surface.connect = %s' % surf[1:]]
    if disp:
        head.append('        token outputs:mtlx:displacement.connect = %s' % disp[1:])
    return '\n'.join(head + g.lines + ['    }']) + '\n'


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('sid')
    ap.add_argument('--rock', required=True)
    ap.add_argument('--master', default=MASTER)
    a = ap.parse_args(argv)
    work = os.path.join(a.master, 'walls', 'work', 'near')
    kit = os.path.join(a.master, 'walls', 'kit', a.sid)
    os.makedirs(kit, exist_ok=True)
    vs = sorted(d for d in os.listdir(kit) if d.startswith('v') and d[1:].isdigit())
    ver = 'v%03d' % (int(vs[-1][1:]) + 1 if vs else 1)
    vd = os.path.join(kit, ver); os.makedirs(os.path.join(vd, 'textures'))
    tex = os.path.join(work, a.sid)
    for f in ('albedo_8k.jpg', 'albedo_4k.jpg', 'rough_8k.png', 'rough_4k.png', 'normal_8k.png', 'normal_4k.png',
              'normal_res_8k.png', 'height_8k.png', 'height.json'):
        shutil.copy2(os.path.join(tex, f), os.path.join(vd, 'textures', f))
    shutil.copy2(os.path.join(tex, 'colour.json'), os.path.join(vd, 'colour.json'))
    prep = json.load(open(os.path.join(work, f'{a.sid}_prep.json')))
    z = np.load(os.path.join(work, f'{a.sid}_prep.npz'))
    N = z['N'] / (np.linalg.norm(z['N'], axis=1, keepdims=True) + 1e-20)
    mesh_usda(os.path.join(vd, 'near_geo.usda'), z['P'], N, z['UV'], z['T'], 'rock')
    zm = np.load(os.path.join(work, f'{a.sid}_mid.npz'))
    mesh_usda(os.path.join(vd, 'mid_geo.usda'), zm['P'], vnormals(zm['P'], zm['T']), zm['UV'], zm['T'], 'rock')
    T = lambda n: os.path.join(vd, 'textures', n).replace('\\', '/')
    det = os.path.join(a.master, 'walls', 'kit', 'detail', 'v001').replace('\\', '/')
    lo, hi = np.array(prep['boundsM'][0]), np.array(prep['boundsM'][1])
    mlo, mhi = zm['P'].min(0), zm['P'].max(0)
    hj = json.load(open(os.path.join(tex, 'height.json')))
    bound = max(abs(hj['loM']), abs(hj['hiM'])) + DETAIL_AMP / 2 + 0.002
    nearmat = material('/piece/Looks/near', dict(albedo=T('albedo_8k.jpg'), rough=T('rough_8k.png'), normal=T('normal_res_8k.png'),
                                                 height=T('height_8k.png'), heightRange=(hj['loM'], hj['hiM'])),
                       dict(height=det + '/height.png', ratio=det + '/ratio.png'))
    midmat = material('/piece/Looks/mid', dict(albedo=T('albedo_4k.jpg'), rough=T('rough_4k.png'), normal=T('normal_4k.png')), None)
    size = prep['sizeM']
    with open(os.path.join(vd, 'piece.usda'), 'w', newline='\n') as f:
        f.write('''#usda 1.0
(
    defaultPrim = "piece"
    metersPerUnit = 1
    upAxis = "Y"
)

def Xform "piece" (
    kind = "component"
    variants = {
        string lod = "near"
    }
    prepend variantSets = "lod"
    customData = {
        dictionary tat = {
            string id = "%s"
            string rock = "%s"
            double widthM = %.3f
            double heightM = %.3f
            double depthM = %.3f
            string frame = "metres, y up, front +z, origin the middle of the foot"
            string source = "https://polyhaven.com/a/%s (CC0)"
        }
    }
)
{
    variantSet "lod" = {
        "near" {
            def Mesh "rock" (
                prepend apiSchemas = ["MaterialBindingAPI"]
                prepend references = @./near_geo.usda@
            )
            {
                rel material:binding = </piece/Looks/near>
                int primvars:karma:object:truedisplace = 1 (
                    interpolation = "constant"
                )
                float primvars:karma:object:dicingquality = 1 (
                    interpolation = "constant"
                )
                float primvars:karma:object:displacebound = %.4f (
                    interpolation = "constant"
                )
            }
        }
        "mid" {
            def Mesh "rock" (
                prepend apiSchemas = ["MaterialBindingAPI"]
                prepend references = @./mid_geo.usda@
            )
            {
                rel material:binding = </piece/Looks/mid>
            }
        }
    }

    def Scope "Looks"
    {
%s
%s
    }
}
''' % (a.sid, a.rock, size['width'], size['height'], size['depth'], a.sid, bound,
       nearmat.replace('\n', '\n    ').rstrip() , midmat.replace('\n', '\n    ').rstrip()))
    cur = dict(version=ver, near=dict(triangles=int(len(z['T'])), maps='8K'), mid=dict(triangles=int(len(zm['T'])), maps='4K'),
               boundsNear=[lo.tolist(), hi.tolist()], boundsMid=[mlo.round(3).tolist(), mhi.round(3).tolist()], prep=prep)
    json.dump(cur, open(os.path.join(vd, 'meta.json'), 'w'), indent=1)
    shutil.copy2(os.path.join(a.master, 'walls', 'scans', a.sid, 'credit.json'), os.path.join(vd, 'credit.json'))
    tmp = os.path.join(kit, 'piece.usd.new')
    with open(tmp, 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "piece"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n'
                'def "piece" (\n    prepend references = @./%s/piece.usda@\n)\n{\n}\n' % ver)
    os.replace(tmp, os.path.join(kit, 'piece.usd'))
    tmp = os.path.join(kit, 'current.json.new')
    json.dump(dict(version=ver), open(tmp, 'w'))
    os.replace(tmp, os.path.join(kit, 'current.json'))
    print('published', a.sid, ver, len(z['T']), len(zm['T']))


if __name__ == '__main__':
    main()
