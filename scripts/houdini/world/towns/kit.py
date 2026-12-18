"""The towns' kit: each Meshy building from models/_gen/towns/raw/<id>/model.glb as one USD at the size its source gives.

    python kit.py [id ...]        (usd-core is enough: town/work/towns/venv)

Writes town/kit/<id>/v001/<id>.usd (+ textures/, meta.json, credit.json), the pointer town/kit/<id>/<id>.usd and
current.json. The model is turned about Y (0 or 90 degrees) so its plan matches the source's W x D, scaled uniformly by
the geometric mean of the three ratios, centred in plan and stood on y 0. Every plastered model gets a 'tone' multiply
between its albedo and the surface (gain 1 here): towns.py sets the gain per town to that town's plaster.
"""
import datetime
import json
import math
import os
import sys

import numpy as np
from PIL import Image

MASTER = 'C:/Users/tilak/tatooine-master'
TOOLS = f'{MASTER}/models/_bucket/tools'
sys.path.insert(0, TOOLS)
from pxr import Gf, Kind, Sdf, Usd, UsdGeom, UsdShade  # noqa: E402
import usd_write as W  # noqa: E402
from gltfio import Glb  # noqa: E402

GEN = f'{MASTER}/models/_gen/towns'
OUT = f'{MASTER}/town/kit'
F = Sdf.ValueTypeNames
# kit pieces that are not plaster (no tone)
NO_TONE = {'roof_machine', 'tosche_reactor', 'pelgo_saloon', 'pelgo_house', 'pelgo_tower', 'pelgo_mine'}
# remat class (scan set for the fine relief) where it is not plaster
CLASS = {'roof_machine': 'metal_painted', 'tosche_reactor': 'metal_painted', 'pelgo_tower': 'metal_painted', 'pelgo_mine': 'metal_painted',
         'pelgo_saloon': 'cloth', 'pelgo_house': 'cloth', 'arena_stand': 'rock_soft', 'arena_tower': 'stucco', 'arena_bridge': 'stucco'}
DUST = (0.36, 0.27, 0.19)   # linear; towns.py sets each town's ground colour


def wear_of(P, seed):
    """per-point wear 0..1: dust and lost plaster at the wall foot (to about 0.6 m, sources/mos_espa.json), a little on every
    ledge-high band, broken by a coarse noise so it is not a clean line"""
    y = P[:, 1]
    rs = np.random.default_rng(seed)
    k = rs.normal(size=(3, 3)) * 0.35
    n = np.sin(P[:, 0] * k[0, 0] + P[:, 2] * k[0, 1] + k[0, 2] * 7) * np.sin(P[:, 0] * k[1, 1] - P[:, 2] * k[1, 0] + 3) * 0.5 + 0.5
    foot = np.exp(-np.maximum(y, 0) / 0.55)
    return np.clip(0.85 * foot * (0.6 + 0.6 * n) + 0.08 * n, 0, 1).astype(np.float32)


def lin_mean(path):
    im = Image.open(path).convert('RGB')
    im.thumbnail((512, 512))
    a = np.asarray(im, np.float32) / 255
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)


def add_tone_node(st, mat_path):
    m = st.GetPrimAtPath(mat_path)
    alb, surf = UsdShade.Shader(m.GetChild('albedo')), UsdShade.Shader(m.GetChild('mtlx_surface'))
    if not alb or not surf:
        return False
    t = UsdShade.Shader.Define(st, m.GetPath().AppendChild('tone'))
    t.CreateIdAttr('ND_multiply_color3')
    t.CreateInput('in1', F.Color3f).ConnectToSource(alb.ConnectableAPI(), 'out')
    t.CreateInput('in2', F.Color3f).Set(Gf.Vec3f(1, 1, 1))
    t.CreateOutput('out', F.Color3f)
    # dust and bare mud at the wall foot: mix toward the town's ground colour by the mesh's 'wear' primvar
    wv = UsdShade.Shader.Define(st, m.GetPath().AppendChild('wear'))
    wv.CreateIdAttr('ND_geompropvalue_float')
    wv.CreateInput('geomprop', F.String).Set('wear')
    wv.CreateOutput('out', F.Float)
    mx = UsdShade.Shader.Define(st, m.GetPath().AppendChild('dust'))
    mx.CreateIdAttr('ND_mix_color3')
    mx.CreateInput('bg', F.Color3f).ConnectToSource(t.ConnectableAPI(), 'out')
    mx.CreateInput('fg', F.Color3f).Set(Gf.Vec3f(*DUST))
    mx.CreateInput('mix', F.Float).ConnectToSource(wv.ConnectableAPI(), 'out')
    mx.CreateOutput('out', F.Color3f)
    surf.GetInput('base_color').ConnectToSource(mx.ConnectableAPI(), 'out')
    pv = UsdShade.Shader(m.GetChild('pv_albedo'))
    if pv:
        pv.CreateInput('scale', F.Float4).Set(Gf.Vec4f(1, 1, 1, 1))
    return True


def build(job):
    jid = job['id']
    raw = f'{GEN}/raw/{jid}'
    gm = json.load(open(f'{raw}/meta.json'))
    g = Glb(f'{raw}/model.glb')
    prims = g.prims(bake=True)
    allP = np.concatenate([p['P'] for p in prims]).astype(np.float64)
    e = allP.max(0) - allP.min(0)
    W_, H_, D_ = job['size_m']
    turn = 0
    if abs(W_ - D_) / max(W_, D_) > 0.1 and (e[0] > e[2]) != (W_ > D_):
        turn = 90
    R = np.eye(3) if turn == 0 else np.array([[0, 0, 1.0], [0, 1, 0], [-1.0, 0, 0]])   # +90 about Y
    er = np.abs(R @ e)
    tgt = np.array([W_, H_, D_], float)
    # each axis to the source's size (the check is 5%); the uniform scale is the mean, for texel density
    sv = tgt / er
    s = float(np.exp(np.mean(np.log(sv))))
    P0 = allP @ R.T * sv
    lo, hi = P0.min(0), P0.max(0)
    off = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])

    v = 'v001'
    out = f'{OUT}/{jid}/{v}'
    os.makedirs(f'{out}/textures', exist_ok=True)
    usd = f'{out}/{jid}.usd'
    if os.path.exists(usd):
        os.remove(usd)
    st = Usd.Stage.CreateNew(usd)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    rootp = f'/{jid}'
    root = UsdGeom.Xform.Define(st, rootp)
    st.SetDefaultPrim(root.GetPrim())
    Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.component)
    UsdGeom.Scope.Define(st, rootp + '/Looks')
    # the generator's 4K maps with the fine relief of a tiled scan of the same surface (remat.rebuild, as hero.py)
    import io
    import remat
    a3 = au = 0.0
    for p in prims:
        if p.get('uv0') is None:
            continue
        Pq = p['P'].astype(np.float64) * s
        T3 = Pq[p['idx']]
        a3 += 0.5 * np.linalg.norm(np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]), axis=1).sum()
        U = p['uv0'].astype(np.float64)[p['idx']]
        au += 0.5 * np.abs((U[:, 1, 0] - U[:, 0, 0]) * (U[:, 2, 1] - U[:, 0, 1]) - (U[:, 2, 0] - U[:, 0, 0]) * (U[:, 1, 1] - U[:, 0, 1])).sum()
    mpu = (a3 / au) ** 0.5 if au > 0 else 1.0
    cls = CLASS.get(jid, 'plaster')
    man, rebuilt = {}, {}
    for mi in range(len(g.j.get('materials', []))):
        m = g.material(mi)
        ims = [Image.open(io.BytesIO(g.image_bytes(m[k]['image']))) if m[k] else None for k in ('base', 'normal', 'orm')]
        rr = remat.rebuild(*ims, f'{jid}_{mi}', f'{out}/textures', mpu, force_class=cls)
        key = '|'.join(g.image_name(m[k]['image']) if m[k] else '-' for k in ('base', 'normal', 'orm'))
        man[key] = {k: rr[k] for k in ('albedo', 'normal', 'orm') if k in rr}
        rebuilt[f'{jid}_{mi}'] = {k: rr[k] for k in ('cls', 'scan', 'rep', 'T', 'src', 'mpu')}
    mw = W.MatWriter(st, rootp + '/Looks', 'textures', man, g)
    tris = 0
    for k, p in enumerate(prims):
        P = (p['P'].astype(np.float64) @ R.T * sv - off).astype(np.float32)
        N = None
        if p['N'] is not None:
            N = p['N'].astype(np.float64) @ R.T / sv
            N = (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).astype(np.float32)
        me = W.write_mesh(st, f'{rootp}/{W.tok(p["name"])}_{k}', dict(p, N=N), None, pts=P)
        UsdGeom.PrimvarsAPI(me).CreatePrimvar('wear', F.FloatArray, 'vertex').Set(wear_of(P, k + len(jid)))
        tris += len(p['idx'])
        if p['mat'] is not None:
            M, _ = mw.get(p['mat'])
            UsdShade.MaterialBindingAPI.Apply(me.GetPrim()).Bind(M)
    means = {}
    if jid not in NO_TONE:
        for m in st.GetPrimAtPath(rootp + '/Looks').GetChildren():
            if add_tone_node(st, m.GetPath()):
                a = UsdShade.Shader(m.GetChild('albedo')).GetInput('file').Get().path
                means[m.GetName()] = [round(float(x), 4) for x in lin_mean(f'{out}/{a}')]
    st.GetRootLayer().Save()
    size = (hi - lo)
    meta = dict(id=jid, version=v, usd=f'{jid}.usd', town=job['town'], units='metres', upAxis='Y', forward='+Z as generated (not checked)',
                true_size=dict(W_H_D_m=job['size_m'], source=job['source']),
                size_m=[round(float(x), 3) for x in size], off_percent=[round(float((a - b) / b * 100), 1) for a, b in zip(size, tgt)],
                turn_deg=turn, scale=round(s, 5), scale_xyz=[round(float(x), 5) for x in sv], triangles=int(tris), albedo_linear_mean=means, maps=rebuilt,
                tone='a multiply node "tone" in each plaster material; towns.py sets in2 (and pv_albedo scale) per town',
                made=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'))
    json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1)
    json.dump(dict(id=jid, generator='Meshy text to 3D (meshy-7.5 preview, meshy-7 refine, PBR 4K)', preview_task_id=gm['preview_task_id'],
                   refine_task_id=gm['refine_task_id'], date=gm['date'], prompt=gm['prompt'], texture_prompt=gm['texture_prompt'],
                   changed='turned about Y, scaled uniformly to the source size, centred; maps as generated',
                   author='tat-towns', tool='scripts/houdini/world/towns/kit.py'), open(f'{out}/credit.json', 'w'), indent=1)
    ptr = f'{OUT}/{jid}/{jid}.usd'
    tmp = ptr + '.tmp.usda'
    with open(tmp, 'w', newline='\n') as f:
        f.write(f'#usda 1.0\n(\n    defaultPrim = "{jid}"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n'
                f'def Xform "{jid}" (\n    kind = "component"\n    prepend references = @./{v}/{jid}.usd@\n)\n{{\n}}\n')
    os.replace(tmp, ptr)
    json.dump(dict(version=v, path=f'{v}/'), open(f'{OUT}/{jid}/current.json.tmp', 'w'), indent=1)
    os.replace(f'{OUT}/{jid}/current.json.tmp', f'{OUT}/{jid}/current.json')
    print(jid, 'size', meta['size_m'], 'off %', meta['off_percent'], 'turn', turn, 'tris', tris, flush=True)
    return meta


def main(ids):
    J = json.load(open(f'{GEN}/jobs.json'))
    done = []
    for job in J['jobs']:
        if ids and job['id'] not in ids and job['town'] not in ids:
            continue
        if not os.path.exists(f'{GEN}/raw/{job["id"]}/meta.json'):
            print(job['id'], 'not generated yet', flush=True)
            continue
        if not ids and os.path.exists(f'{OUT}/{job["id"]}/current.json'):
            continue
        try:
            done.append(build(job))
        except Exception as ex:   # one bad file must not stop the rest
            print(job['id'], 'FAILED', repr(ex), flush=True)
    return done


if __name__ == '__main__':
    main(sys.argv[1:])
