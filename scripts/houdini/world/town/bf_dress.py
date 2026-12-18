"""The game's own Mos Eisley dressing (Battlefront II 2017, level tatooine_01) as one kit, every map at 4K.

    python -I bf_dress.py fetch            the meshes and their largest maps from the bucket (models/_bucket/raw)
    node M/models/_bucket/tools/decode.mjs M/models/_bucket/raw M/models/_bucket/work/dec M/town/work/dress/list.txt
    python -I bf_dress.py maps [i/n]       every texture set of the kit rebuilt to 4K, once (shard i of n)
    python -I bf_dress.py fix              the sets the tools class wrongly (FORCE) rebuilt with their right class
    hython bf_dress.py usd                 one USD a piece, the kit's meta.json, then the pointer (current.json)

The models lane's bucket tools (models/_bucket/tools: fetch, decode, prep, remat, usd_write) do the work, so the
pieces are rebuilt to the same bar as the bucket models: the game's maps upscaled (Lanczos for colour, vector bicubic
for normals) with a tiled scan of the same kind of surface adding the fine relief (remat.py). The kit shares one
texture folder, so a set the pieces share is made once.

Sizes are the game's own: its levels are built in metres (the bay is 62 m, a market table 0.8 m high), so no piece is
scaled. Where each piece goes is fittings.py's work (by cause: a wall, a roof, a stall, a street).

Writes M/town/dress/vNNN/{<piece>.usd, textures/, meta.json, credit.json} and M/town/dress/current.json.
"""
import datetime
import json
import os
import subprocess
import sys

MASTER = 'C:/Users/tilak/tatooine-master'
B = f'{MASTER}/models/_bucket'
TOOLS = f'{B}/tools'
LV = 'models/galaxy/bf2017/levels/tatooine/meshes'
DEC = f'{B}/work/dec/glb'
WORK = f'{MASTER}/town/work/dress'
OUT = f'{MASTER}/town/dress'

# role -> the game's mesh names (without _mesh.lod0.glb). Roles say where fittings.py may put a piece.
KIT = {
    'stall': ['stalltable_a_01', 'stalltable_b_01', 'stalltable_01_awning', 'stalltable_01_light', 'displaymarket_01',
              'displaymarket_02', 'pf_market_stall_04_vase_s_04_combined', 'pf_market_stall_04_vase_s_05_combined',
              'pf_market_stall_05_vase_s_01_combined', 'pf_market_stall_05_vase_s_02_combined',
              'pf_market_stall_05c_vase_s_01_combined', 'pf_market_stall_05c_vase_s_02_combined',
              'pf_market_table_03_cup_01_combined', 'tableoutdoor_01', 'table_01', 'tableside_01', 'tableside_02',
              'pottable_01', 'bbq_01', 'bbq_02', 'bbq_03', 'bbq_04', 'bbq_05', 'bbq_canopy_01'],
    'awning': ['awning_market_01a', 'awning_market_01b', 'awning_market_01c', 'awning_market_01d', 'awning_market_01e',
               'awning_market_01f', 'awning_market_01g', 'awning_market_hangingcloth_01', 'awning_market_hangingcloth_02_a',
               'awning_market_hangingcloth_02_b', 'moseisley_tarp_01', 'o_lndmk_moseisley_tarp_m_04',
               'o_lndmk_moseisley_tarp_m_05'],
    'goods': ['o_tatooinemarket_fruit_01', 'o_tatooinemarket_fruit_02', 'o_tatooinemarket_fruit_03', 'o_tatooinemarket_fruit_04',
              'o_tatooinemarket_fruit_05', 'o_tatooinemarket_fruit_06', 'o_tatooinemarket_fruit_07',
              'o_tatooinemarket_animal_01', 'o_tatooinemarket_animal_02', 'o_tatooinemarket_animal_03',
              'o_tatooinemarket_animal_04', 'o_nab_fruitpile_05', 'o_nab_fruitpile_07', 'vase_s_01', 'vase_s_02', 'vase_s_03',
              'vase_s_04', 'vase_s_05', 'vasesmall_06', 'vasesmall_07', 'wok_01', 'traymetal_01', 'cagehanging_02_static',
              'windchime_01', 'o_tat_carpetfolded_01', 'o_tat_carpetpile_01', 'moseisley_carpetrolled_01',
              'moseisley_carpetrolled_02'],
    'wall': ['moseisley_add_on_01', 'moseisley_add_on_02', 'moseisley_add_on_03', 'moseisley_add_on_04', 'moseisley_add_on_05',
             'moseisley_add_on_06', 'moseisley_add_on_07', 'moseisley_add_on_08', 'moseisley_add_on_09',
             'machinewallmedium_01', 'machinewallmedium_02', 'machinewallmedium_03', 'machinewallmedium_04', 'wallgreeble_01',
             'wallgreeble_02', 'pipewall_01', 'pipewall_02', 'ventsmall_01', 'ventilationunit_01', 'controlpanelsmall_01',
             'controlpanelsmall_02', 'controlpanelsmall_03', 'waterpurifierhanging_static_01', 'torch_s_01'],
    'poster': ['moseisley_wallposter_01', 'moseisley_wallposter_02', 'moseisley_wallposter_03', 'moseisley_wallposter_04',
               'moseisley_wallposter_05', 'moseisley_wallposter_06', 'moseisley_wallposter_07', 'moseisley_wallposter_08',
               'moseisley_wallposter_09', 'moseisley_wallposter_10', 'moseisley_wallposter_11'],
    'cloth': ['moseisley_clothhangingwall_01', 'moseisley_clothhangingwall_03', 'moseisley_clothhangingpole_01',
              'moseisley_clothhangingpole_02', 'moseisley_clothhangingpole_03', 'moseisley_clothhangingpole_04',
              'moseisley_clothhangingpole_05', 'moseisley_carpetdraped_01', 'moseisley_carpetdraped_02',
              'moseisley_carpetdraped_03', 'moseisley_carpetdraped_04', 'tat_carpetlargehanging_01',
              'tat_carpetmediumhanging_01', 'pillowsquarewall_01', 'pillowsquarewall_02'],
    'roof': ['o_obj_tat_chimney_01', 'o_obj_tat_chimney_02', 'moseisley_chimneyrooftop_03', 'moseisley_chimneyrooftop_04',
             'watertank_01', 'tankwater_03', 'waterpurifier_01'],
    'street': ['landspeeder_02', 'landspeeder_03', 'pf_box_m_01_stack_01_combined', 'pf_box_m_01_wallstack_01_combined',
               'pf_street_10_box_m_01_b_combined', 'pf_junk_02_wreckgeneric_m_04_combined',
               'pf_junk_04_scrapgeneric_s_01_combined', 'pf_junk_05_wreckgeneric_m_02_combined', 'scrapgeneric_s_01',
               'scrapgeneric_s_02', 'wreckgeneric_m_01', 'wreckgeneric_m_03', 'miscpropmachine_l_02', 'miscpropmachine_l_05',
               'miscpropmachine_m_01', 'beastmooring_01', 'beastmooring_02', 'moseisley_ropes_generic_01',
               'moseisley_ropes_generic_02', 'cableground_01', 'cableground_02', 'tat_carpetlarge_01', 'tat_carpetmedium_01',
               'tat_carpetsmall_01'],
    # the bays whole: the Falcon's (dockingbay_01: walls, inside, floor, pad; 62 m) and the round pit (35 m), in
    # place of the plastered shells make_houses builds from the same meshes (dress.bays switches those off)
    'bay': ['dockingbay_01_floor', 'dockingbay_01_floor_landingpad', 'dockingbay_01', 'dockingbay_01_interior_a',
            'moseisley_dockingbay_01a'],
    'cable': ['cablessullustelectric_256_01', 'cablessullustelectric_512_01', 'cablessullustelectric_512_02',
              'cablessullustelectric_1024_01', 'cablessullustelectric_1024_02'],
}


def key(n):
    return f'{LV}/{n}_mesh.lod0.glb'


def pieces():
    return [(role, n) for role, names in KIT.items() for n in names]


def tools():
    sys.path.insert(0, TOOLS)


def do_fetch():
    tools()
    import fetch
    glbs = [key(n) for _, n in pieces()]
    missing = [g for g in glbs if g not in fetch.IDX]
    for g in missing:
        print('not in the bucket:', g)
    fetch.run([g for g in glbs if g in fetch.IDX])
    os.makedirs(WORK, exist_ok=True)
    with open(f'{WORK}/list.txt', 'w') as f:
        f.write('\n'.join(g for g in glbs if g in fetch.IDX) + '\n')


def glb_of(n):
    return f'{DEC}/{key(n)}'


def do_maps(shard=None):
    tools()
    import prep
    os.makedirs(WORK, exist_ok=True)
    st = f'{WORK}/stats.json'
    have = [glb_of(n) for _, n in pieces() if os.path.exists(glb_of(n))]
    if shard is None and os.path.exists(st):
        os.remove(st)                            # unsharded: count the sets again (seconds), so added pieces are in
    if not os.path.exists(st):
        prep.stats(st, have)
    v = next_version()
    tex = f'{OUT}/{v}/textures'
    os.makedirs(tex, exist_ok=True)
    man = f'{WORK}/manifest{"-new" if not shard else "-%d" % shard[0]}.json'
    if not os.path.exists(man):                  # every set already made is skipped
        json.dump(manifests(fix=False), open(man, 'w'), indent=1)
    prep.build(st, tex, man, shard)


def manifests(fix=True):
    """every set made so far; manifest-fix.json (the sets FORCE rebuilt) wins"""
    man = {}
    for f in sorted(os.listdir(WORK)):
        if f.startswith('manifest') and f.endswith('.json') and f != 'manifest-fix.json':
            man.update(json.load(open(f'{WORK}/{f}')))
    if fix and os.path.exists(f'{WORK}/manifest-fix.json'):
        man.update(json.load(open(f'{WORK}/manifest-fix.json')))
    return man


# texture sets whose class the bucket tools guess wrong (by the game's metalness and the name): a name part -> class
FORCE = [('bbq_01_canopy', 'cloth'), ('bbq_0', 'metal_painted'), ('copper', 'metal'), ('wok', 'metal'), ('windchime', 'metal'),
         ('waterpurifier', 'metal_painted'), ('wallgreeble', 'metal_painted'), ('nab_frui', 'cloth'), ('paddyfrog', 'cloth'),
         ('wallposters', 'cloth'), ('stalltable_01', 'cloth'), ('cup_01', 'metal'), ('dockingbay_01_floor_c', 'rock'),
         ('dockingbay_01_landingpad', 'stucco'),
         # the bays' plaster atlases ('dock' reads as metal to the tools) and the grime the game lays over them
         ('t_dockingbay_01_cs', 'plaster'), ('dockingbay_01_interior', 'plaster'), ('moseisley_dockingbay_01a', 'plaster'),
         ('dockingbay_decals', 'plaster')]

# sets the game draws as decals (its decal shader, the mask in the colour's alpha) though their files say opaque:
# kept as cut-outs blended over the surface they lie on, or they would be solid sheets of grime
DECALS = ('decal',)


def forced(key):
    first = key.split('|')[0].lower()
    for part, cls in FORCE:
        if part in first:
            return cls
    return None


def decal(key):
    return any(d in key.split('|')[0].lower() for d in DECALS)


def do_fix():
    """rebuild the sets FORCE names with their right class (remat.rebuild force_class); manifest-fix.json wins"""
    tools()
    import hashlib
    import prep
    import remat
    from gltfio import Glb
    S = json.load(open(f'{WORK}/stats.json'))
    man = manifests(fix=False)
    fixf = f'{WORK}/manifest-fix.json'
    fix = json.load(open(fixf)) if os.path.exists(fixf) else {}
    tex = f'{OUT}/{next_version()}/textures'
    for key, r in man.items():
        cls = forced(key)
        cut = decal(key)
        done = fix.get(key, {})
        if not cls or (done.get('cls') == cls and (done.get('alpha') or not cut)) or (r['cls'] == cls and not cut):
            continue
        s = S[key]
        g = Glb(s['glb'])
        t, alpha = None, False
        for mi in range(len(g.j.get('materials', []))):
            tt, mm = prep.triple_of(g, mi)
            if tt and tt['key'] == key:
                t = tt
                alpha = alpha or mm['alpha'] != 'OPAQUE'
        base, norm, orm = (prep.image(g, i) if i is not None else None for i in (t['base'], t['norm'], t['orm']))
        mpu = (s['a3'] / s['au']) ** 0.5 if s['au'] > 0 else 1.0
        names = key.split('|')
        nm = prep.safe(names[0] if names[0] != '-' else names[2]) + '_' + hashlib.md5(key.encode()).hexdigest()[:5]
        rr = remat.rebuild(base, norm, orm, nm, tex, mpu, alpha=alpha or cut, force_class=cls)
        rr['key'] = key
        rr['alpha'] = bool(alpha or cut)
        fix[key] = rr
        json.dump(fix, open(fixf, 'w'), indent=1)
        print('fixed', names[0], r['cls'], '->', cls, rr['T'], flush=True)


def next_version():
    """the version the maps are being made for: the newest folder without a meta.json, or a new one"""
    os.makedirs(OUT, exist_ok=True)
    vs = sorted(d for d in os.listdir(OUT) if d.startswith('v') and d[1:].isdigit())
    if vs and not os.path.exists(f'{OUT}/{vs[-1]}/meta.json'):
        return vs[-1]
    v = 'v%03d' % (1 + (int(vs[-1][1:]) if vs else 0))
    if vs:      # a new version starts with the last one's maps, hard-linked (no copy): only added sets are made
        src, dst = f'{OUT}/{vs[-1]}/textures', f'{OUT}/{v}/textures'
        os.makedirs(dst, exist_ok=True)
        for f in os.listdir(src) if os.path.isdir(src) else ():
            if not os.path.exists(f'{dst}/{f}'):
                os.link(f'{src}/{f}', f'{dst}/{f}')
    return v


def do_usd():
    tools()
    import numpy as np
    from pxr import Kind, Usd, UsdGeom, UsdShade
    import usd_write as uw
    from gltfio import Glb
    man = manifests()
    v = next_version()
    out = f'{OUT}/{v}'
    rows = {}
    for role, n in pieces():
        glb = glb_of(n)
        if not os.path.exists(glb):
            print('skip (not decoded):', n)
            continue
        g = Glb(glb)
        for mi, m in enumerate(g.j.get('materials', [])):     # the game's decals blended by their mask (DECALS)
            b = g.material(mi)['base']
            if b and decal(g.image_name(b['image'])):
                m['alphaMode'] = 'BLEND'
        usd = f'{out}/{n}.usd'
        if os.path.exists(usd):
            os.remove(usd)
        st = Usd.Stage.CreateNew(usd)
        UsdGeom.SetStageMetersPerUnit(st, 1.0)
        UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
        rootp = f'/{uw.tok(n)}'
        root = UsdGeom.Xform.Define(st, rootp)
        st.SetDefaultPrim(root.GetPrim())
        Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.component)
        UsdGeom.Scope.Define(st, rootp + '/Looks')
        mw = uw.MatWriter(st, rootp + '/Looks', 'textures', man, g)
        lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        tris, mats, unmat = 0, set(), 0
        for k, p in enumerate(g.prims(bake=True)):
            me = uw.write_mesh(st, f'{rootp}/{uw.tok(p["name"])}_{k}', p, None)
            lo, hi = np.minimum(lo, p['P'].min(0)), np.maximum(hi, p['P'].max(0))
            tris += len(p['idx'])
            if p['mat'] is not None:
                M, _ = mw.get(p['mat'])
                UsdShade.MaterialBindingAPI.Apply(me.GetPrim()).Bind(M)
                mats.add(p['mat'])
            else:
                unmat += 1
        st.GetRootLayer().Save()
        rows[n] = dict(role=role, usd=f'{n}.usd', bounds_min_max_m=[[round(float(x), 3) for x in lo], [round(float(x), 3) for x in hi]],
                       size_m=[round(float(x), 3) for x in hi - lo], triangles=int(tris), materials=len(mats), unbound_meshes=unmat,
                       bucket=key(n))
        print(n, role, rows[n]['size_m'], tris, 'tris', len(mats), 'materials', flush=True)
    sets = {k.split('|')[0]: dict(cls=r['cls'], scan=r['scan'], px=r['T'], source_px=r['src']) for k, r in man.items()}
    meta = dict(version=v, what="the game's own Mos Eisley dressing (Battlefront II 2017, tatooine_01), one USD a piece, maps at 4K",
                made=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
                units='metres (the game\'s own size; no piece scaled)', upAxis='Y', forward_axis="+Z (glTF), as the game's file",
                roles={r: [n for rr, n in pieces() if rr == r and n in rows] for r in KIT}, pieces=rows,
                maps=dict(sets=len(sets), max_px=max((s['px'] for s in sets.values()), default=0),
                          classes={c: sum(1 for s in sets.values() if s['cls'] == c) for c in sorted({s['cls'] for s in sets.values()})}),
                tool='scripts/houdini/world/town/bf_dress.py with models/_bucket/tools (fetch, decode, prep, remat, usd_write)')
    credit = dict(source="Star Wars Battlefront II (2017, EA DICE) level files, from the owner's R2 bucket (assets.tilakpatell.com), used with "
                  'permission on this non-commercial fan project', bucket='models/galaxy/bf2017/levels/tatooine/meshes and tex',
                  changed='meshes kept at the game\'s size; decoded from meshopt/quantized GLB and KTX2 maps; every map rebuilt to 4K: upscaled '
                  '(Lanczos for colour, vector bicubic for normals) with the fine relief and roughness of a tiled scan of the same surface '
                  "(the site's own tatooine sets, bucket textures/tatooine/); cloth upscaled with a fine grain",
                  author='tat-town', date=datetime.date.today().isoformat())
    json.dump(credit, open(f'{out}/credit.json', 'w'), indent=1)
    json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1)
    tmp = f'{OUT}/current.json.tmp'
    json.dump(dict(version=v, path=f'{v}/', versions=sorted(d for d in os.listdir(OUT) if d.startswith('v') and d[1:].isdigit())), open(tmp, 'w'), indent=1)
    os.replace(tmp, f'{OUT}/current.json')
    print(len(rows), 'pieces ->', out)


if __name__ == '__main__':
    step = sys.argv[1] if len(sys.argv) > 1 else ''
    if step == 'fetch':
        do_fetch()
    elif step == 'maps':
        sh = tuple(int(x) for x in sys.argv[2].split('/')) if len(sys.argv) > 2 else None
        do_maps(sh)
    elif step == 'fix':
        do_fix()
    elif step == 'usd':
        do_usd()
    elif step == 'decode':
        subprocess.check_call(['node', f'{TOOLS}/decode.mjs', f'{B}/raw', f'{B}/work/dec', f'{WORK}/list.txt'])
    else:
        sys.exit(__doc__)
