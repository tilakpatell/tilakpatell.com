"""The whole of Tatooine on one stage: every part, newest, each its own sublayer with a switch.

    hython full.py [--place auto|mouth-v2|mouth-v3] [--version v001] [--swap]

Builds stage/full/<version>/:
  tatooine_full.usda   sublayers only, every part through its own published pointer, resolved at
                       build time to the version folder (current.json, or a pointer layer's one sublayer)
  cameras.usda         the judged shots, the extra angles, wall placed again on this land, the figure's
  figures.usda         our neutral 1.75 m figure before every camera (no game or film figures)
  stones_reseat.usdc   when placement has nothing for this land: stones.py's stand-in
  cuts.usda            no displacement on close patches finer than 0.25 m
  town.usda            Mos Eisley (town/street.usda) set at its region origin on the horizon's ground
  manifest.json        part, on, path, version, prims, bytes on disk; switches.json (part: on/off)
With --swap: stage/full/tatooine_full.usda and stage/full/current.json point at it.

The land: the newest land/mouth-v<N> for which the surfaces lane has bound its looks
(surfaces/binding_mouth-v<N>.usd); a newer land without its looks would render in the stand-in
colour, which no frame may show.
"""
import argparse
import glob
import json
import math
import os
import re
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import assemble  # noqa: E402
import cameras  # noqa: E402
import scale  # noqa: E402

RECIPE = os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json')
ORDER = ['cameras', 'sky', 'figures', 'lineup', 'context', 'stones', 'placement-region', 'vaporator', 'weathering', 'cuts', 'surfaces-binding',
         'ground-patches', 'surfaces', 'walls', 'town', 'land', 'horizon']


def rel(p, base):
    return os.path.relpath(p, base).replace('\\', '/')


def resolve(master, path):
    """(the version file a published pointer names, its version or None)."""
    if not os.path.exists(path):
        return None, None
    cur = os.path.join(os.path.dirname(path), 'current.json')
    if os.path.exists(cur):
        try:
            c = json.load(open(cur))
            v = c.get('version') or c.get('current')
            cand = []
            if c.get('path'):
                cp = c['path']
                cand += [cp if os.path.isabs(cp) else os.path.join(os.path.dirname(path), cp),
                         os.path.join(master, cp), os.path.join(os.path.dirname(path), cp, os.path.basename(path))]
            if v:
                cand.append(os.path.join(os.path.dirname(path), v, os.path.basename(path)))
            for q in cand:
                if os.path.isfile(q):
                    return os.path.normpath(q), v
                if os.path.isdir(q) and os.path.isfile(os.path.join(q, os.path.basename(path))):
                    return os.path.normpath(os.path.join(q, os.path.basename(path))), v
        except (OSError, ValueError):
            pass
    if os.path.getsize(path) < 4096:
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
            subs = re.findall(r'@([^@]+)@', text)
            if text.startswith('#usda') and len(subs) == 1 and 'def ' not in text and 'over ' not in text:
                q = os.path.normpath(os.path.join(os.path.dirname(path), subs[0]))
                if os.path.exists(q):
                    m = re.search(r'[\\/](v\d{3})[\\/]', q)
                    return q, m.group(1) if m else None
        except OSError:
            pass
    return os.path.normpath(path), None


def pick_land(master, want):
    if want != 'auto':
        return want
    best = None
    for d in glob.glob(os.path.join(master, 'land', 'mouth-v*')):
        name = os.path.basename(d)
        k = int(name.rsplit('-v', 1)[1])
        if os.path.exists(os.path.join(d, 'land.usd')) and os.path.exists(os.path.join(master, 'surfaces', f'binding_{name}.usd')):
            best = max(best or (k, name), (k, name))
    return best[1] if best else 'mouth-v2'


def in_shadow(heights_land, e, n, h, sun_en, sun_up, reach=800.0, step=4.0):
    """Whether the land stands above the ray from (e, n, h) toward the sun within `reach` metres."""
    for t in np.arange(step, reach, step):
        try:
            g = heights_land(e + sun_en[0] * t, n + sun_en[1] * t)
        except ValueError:
            return False                                  # off the land: open sky
        if g > h + 0.5 + t * sun_up:
            return True
    return False


def town_cameras(t, look_at):
    """USD lines for the town's other cameras in its plan frame (recipe town.cameras: name -> eye, look, focal)."""
    out = []
    for name, c in t.get('cameras', {}).items():
        mtx = look_at(np.array(c['eye'], float), np.array(c['look'], float))
        rows_m = ', '.join('(' + ', '.join(f'{v:.6f}' for v in row) + ')' for row in mtx)
        out += [f'            def Camera "{name}"', '            {', f'                float focalLength = {c["focal"]}',
                '                float horizontalAperture = 36', '                float verticalAperture = 20.25',
                '                float2 clippingRange = (0.1, 400000)',
                f'                matrix4d xformOp:transform = ({rows_m})', '                uniform token[] xformOpOrder = ["xformOp:transform"]',
                '            }']
    return out


def town_props(m, t, vdir):
    """USD lines for the people and ships set in the town's plan frame (recipe town.props: model, at [x, y, z], yaw)."""
    out = []
    for i, p in enumerate(t.get('props', [])):
        ptr = os.path.join(m, 'models', p['model'], f'{p["model"]}.usd')
        if not os.path.exists(ptr):
            continue
        path, _ = resolve(m, ptr)
        x, y, z = p['at']
        out += [f'        def Xform "prop_{i:02d}_{p["model"]}" (', f'            prepend references = @{rel(path, vdir)}@', '        )', '        {',
                f'            double3 xformOp:translate = ({x}, {y}, {z})', f'            float xformOp:rotateY = {p.get("yaw", 0)}',
                '            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]', '        }']
    return out


def wall_pieces(m, place):
    """(east, north) of every scanned piece in the walls laid on this land (walls/<place>'s layout.json), or None."""
    ptr = os.path.join(m, 'walls', place, 'walls.usd')
    if not os.path.exists(ptr):
        return None
    lay = os.path.join(os.path.dirname(resolve(m, ptr)[0]), 'layout.json')
    if not os.path.exists(lay):
        return None
    return np.array([(p['east'], p['north']) for p in json.load(open(lay))['pieces']], float)


def place_wall(recipe, heights_land, land_dir, pieces=None):
    """Eye 20 m out from a lit cliff face near the old wall camera, square to the face; with `pieces`
    (the walls' layout, an array of east, north), a face a scanned piece stands on, the eye clear of them."""
    ws = recipe['fullShots']['wallSearch']
    hj = json.load(open(os.path.join(land_dir, 'heights.json')))['tiles'][0]
    H = np.load(os.path.join(land_dir, hj['file']), mmap_mode='r')
    cell = hj['size'] / (hj['samples'] - 1)
    k = hj['samples'] - 1
    ce, cn = ws['centre']
    r = ws['radiusM']
    j0, j1 = int((ce - r - hj['x0']) / cell), int((ce + r - hj['x0']) / cell)
    i0, i1 = int((hj['z0'] + k * cell - (cn + r)) / cell), int((hj['z0'] + k * cell - (cn - r)) / cell)
    sub = np.asarray(H[i0:i1, j0:j1], np.float64)
    gn, ge = np.gradient(sub, cell)          # rows go south: d/drow = -d/dnorth
    dzdn, dzde = -gn, ge
    slope = np.degrees(np.arctan(np.hypot(dzde, dzdn)))
    sun = math.radians(recipe['lights']['morning']['suns'][0]['azimuth'])
    sun_en = np.array([math.sin(sun), math.cos(sun)])
    dist = ws['distanceM'] if pieces is None else ws.get('distanceWithPiecesM', 40.0)
    sun_up = math.tan(math.radians(recipe['lights']['morning']['suns'][0].get('elevation', 30.0)))
    best = None
    ii, jj = np.nonzero(slope[::4, ::4] > ws['minFaceDeg'])
    for i, j in zip(ii * 4, jj * 4):
        g = np.array([dzde[i, j], dzdn[i, j]])
        nrm = -g / (np.linalg.norm(g) + 1e-9)            # out of the face, downhill
        if nrm @ sun_en < 0.2:
            continue                                      # a face the morning sun does not light
        e = hj['x0'] + (j0 + j) * cell
        n = hj['z0'] + k * cell - (i0 + i) * cell
        ee, en = e + nrm[0] * dist, n + nrm[1] * dist
        try:
            ge0 = heights_land(ee, en)
            gs = [heights_land(ee + nrm[0] * d, en + nrm[1] * d) for d in (-2, 2)]
            face_top = max(heights_land(e - nrm[0] * d, n - nrm[1] * d) for d in (0, 5, 10, 20, 30))
            cliff = heights_land(e, n)
        except ValueError:
            continue
        if math.degrees(math.atan(abs(gs[0] - gs[1]) / 4)) > ws['maxGroundDeg']:
            continue
        eye_y = ge0 + 1.7
        clear = all(heights_land(ee - nrm[0] * t * dist, en - nrm[1] * t * dist)
                    < eye_y + (cliff - eye_y) * t - 0.3 for t in np.linspace(0.05, 0.85, 12))
        if not clear:
            continue
        # in the sun, not only facing it: the morning sun stands 18 degrees up and the far rim can shade the
        # face (v003's wall frame looked into shade, 84% one colour, 18 Dec)
        if in_shadow(heights_land, e, n, cliff, sun_en, sun_up):
            continue
        # the scanned wall pieces stand off the land's face: the eye must be clear of them, and a piece must be
        # what it looks at (v003's eye stood 15 m from two 30 m cliff scans and saw their backs in shade)
        if pieces is not None and len(pieces):
            dp = np.hypot(pieces[:, 0] - ee, pieces[:, 1] - en)
            if dp.min() < ws.get('clearM', 25.0):
                continue
            if np.hypot(pieces[:, 0] - e, pieces[:, 1] - n).min() > ws.get('pieceAtFaceM', 12.0):
                continue
        if face_top - ge0 < ws.get('minFaceM', 15.0):
            continue
        score = (face_top - ge0) - 0.05 * math.hypot(e - ce, n - cn)
        if best is None or score > best[0]:
            best = (score, ee, en, e, n, cliff - heights_land(e, n), face_top - ge0)
    if best is None:
        return None
    _, ee, en, e, n, _, height = best
    look_up = min(height * 0.45, 25.0)
    return {'what': f'{dist:.0f} m from a lit cliff face, square to it, on the land in use (full.py; face {height:.0f} m high)',
            'eye': [round(float(ee), 2), round(float(en), 2), 1.7], 'look': [round(float(e), 2), round(float(n), 2), round(float(look_up), 2)], 'focal': ws['focal']}


def figure_shots(recipe, shot='walk'):
    s = recipe['shots'][shot]
    fe, fn = scale.stand_point(s['eye'], s['look'], scale.WHERE[shot])
    de, dn = s['eye'][0] - fe, s['eye'][1] - fn
    d = math.hypot(de, dn)
    out = {}
    for name, key in (('figure_front', 'figureFront'), ('figure_close', 'figureClose')):
        c = recipe['fullShots'][key]
        out[name] = {'what': f'our neutral figure before {shot}, {c["focal"]} mm', 'focal': c['focal'],
                     'eye': [fe + de / d * c['distanceM'], fn + dn / d * c['distanceM'], c['eyeUpM']],
                     'look': [fe, fn, c['lookUpM']]}
    return out


def ground_or_zero(hs, e, n):
    """The ground where a land is published; 0 (the region datum) beyond every land, so the heartland's
    cameras stand before its land arrives."""
    try:
        return hs(e, n)
    except ValueError:
        return 0.0


class Grounded:
    """cameras.Heights with ground_or_zero beyond the lands."""

    def __init__(self, hs):
        self.hs = hs

    def __call__(self, e, n):
        return ground_or_zero(self.hs, e, n)


def prims_and_bytes(path):
    from pxr import Sdf
    n = 0
    try:
        lay = Sdf.Layer.FindOrOpen(path)
        stack = [lay.pseudoRoot]
        while stack:
            p = stack.pop()
            n += 1
            stack.extend(p.nameChildren)
    except Exception:  # noqa: BLE001
        n = None
    d = os.path.dirname(path)
    if re.search(r'[\\/]v\d{3}$', d):
        size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(d) for f in fs)
    else:
        size = os.path.getsize(path)
    return (n - 1 if n else n), size


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='auto')
    ap.add_argument('--version', default='v001')
    ap.add_argument('--swap', action='store_true')
    a = ap.parse_args(argv)
    m = a.master
    recipe = json.load(open(RECIPE))
    place = pick_land(m, a.place)
    tile = place.split('-v')[0]
    vdir = os.path.join(m, 'stage', 'full', a.version)
    if os.path.exists(os.path.join(vdir, 'PUBLISHED')):
        raise SystemExit(f'{vdir} is published; build a new version')
    os.makedirs(vdir, exist_ok=True)
    land_dir = os.path.join(m, 'land', place)
    hs = cameras.Heights.load(os.path.join(land_dir, 'heights.json'), os.path.join(m, 'land', 'region', 'heights.json'),
                              os.path.join(m, 'stage', 'standin', 'heights.json'))
    hs_land = cameras.Heights.load(os.path.join(land_dir, 'heights.json'))
    log = []
    say = lambda s: (print(s, flush=True), log.append(s))
    say(f'land: {place}')

    # cameras
    shots = dict(recipe['shots'])
    wall = place_wall(recipe, hs_land, land_dir, wall_pieces(m, place))
    if wall:
        shots['wall'] = wall
        say(f'wall camera placed again: eye {wall["eye"]}, look {wall["look"]}')
    else:
        say('wall camera: no lit face found with clear ground 20 m out; the recipe\'s kept')
    for k, v in recipe['fullShots'].items():
        if isinstance(v, dict) and 'eye' in v:
            shots[k] = v
    shots.update(figure_shots(dict(recipe, shots=shots)))
    with open(os.path.join(vdir, 'cameras.usda'), 'w', newline='\n') as f:
        f.write(cameras.cameras_usda(dict(recipe, shots=shots), Grounded(hs)))
    json.dump(shots, open(os.path.join(vdir, 'shots.json'), 'w'), indent=1)

    # figures: our neutral figure before each camera, on the drawn ground
    import carry
    drawn = carry.Ground(m, place, assemble.patch_dir(place))
    # the models lane's published person (person_farmer), else our neutral figure
    fig_ptr = os.path.join(m, 'models', 'person_farmer', 'person_farmer.usd')
    if not os.path.exists(fig_ptr):
        fig_ptr = os.path.join(m, 'life', 'scale', 'figure_neutral.usd')
    fig, _ = resolve(m, fig_ptr)
    rows = []
    for shot, s in shots.items():
        if shot.startswith('figure_'):
            continue                                       # they look at walk's
        high = s['eye'][2] > 50
        e, n = scale.stand_point(s['eye'], s['look'], None if high else scale.WHERE.get(shot, (8.0, 1.5)))
        h = float(drawn(np.array([e]), np.array([n]))[0])
        if h != h:
            h = ground_or_zero(hs, e, n)
        rows.append((shot, e, n, h, scale.facing_deg((e, n), s['eye'])))
    with open(os.path.join(vdir, 'figures.usda'), 'w', newline='\n') as f:
        f.write(scale.stand_usda(rows, rel(fig, vdir)).replace('1.8 m people for scale', 'our 1.75 m neutral figure for scale'))

    # every model in a row, and in its place (lineup.py)
    import lineup
    from frame import look_at

    def gvec(e, n):
        e, n = np.atleast_1d(np.asarray(e, float)), np.atleast_1d(np.asarray(n, float))
        h = drawn(e, n)
        return np.array([v if v == v else ground_or_zero(hs, a, b) for v, a, b in zip(h, e, n)])
    gat = lambda e, n: float(gvec(e, n)[0])
    lp, labels, fixed = lineup.build(m, vdir, gvec, recipe, cameras, look_at)
    cp, places = lineup.context(m, vdir, recipe, fixed, gat, look_at)
    say(f'lineup: {len(labels)} models; places: {", ".join(places)}')

    # stones
    parts = {'lineup': (lp, a.version, f'own: {len(labels)} models in a row on the fan'),
             'context': (cp, a.version, 'own: the models in their places: ' + ', '.join(places))}
    own = os.path.join(m, 'placement', f'{place}.usd')
    if os.path.exists(own):
        parts['stones'] = resolve(m, own) + ('own',)
    else:
        import stones
        out = os.path.join(vdir, 'stones_reseat.usdc')
        stones.main(['--master', m, '--place', place, '--out', out])
        parts['stones'] = (out, a.version, 'stand-in: tat-scene re-seat (stones.py), placement has nothing for this land')

    # placement's other published places (the region's rocks and plants, Mos Eisley, the homestead, the heartland's)
    # Mos Eisley: the town lane's own town.usd (every house, its bays and fittings) wins over placement's earlier copy of it
    skip = {'mouth', place} | ({'mos_eisley'} if os.path.exists(os.path.join(m, 'town', 'town.usd')) else set())
    others = [p for p in sorted(glob.glob(os.path.join(m, 'placement', '*.usd'))) if os.path.basename(p)[:-4] not in skip and not os.path.basename(p)[:-4].startswith('mouth-')]
    if others:
        parts['placement-region'] = [resolve(m, p) + ('own',) for p in others]
    vap = os.path.join(m, 'models', 'vaporator', 'vaporator.usd')
    if os.path.exists(vap):
        site = json.load(open(os.path.join(m, 'placement', 'sites', 'vaporator.json')))
        y = float(drawn(np.array([site['x']]), np.array([site['z']]))[0])
        with open(os.path.join(vdir, 'vaporator.usda'), 'w', newline='\n') as f:
            f.write(f'#usda 1.0\n(\n    defaultPrim = "World"\n)\n\nover "World"\n{{\n    def Xform "Vaporator" (\n'
                    f'        prepend references = @{rel(resolve(m, vap)[0], vdir)}@\n    )\n    {{\n'
                    f'        double3 xformOp:translate = ({site["x"]}, {y:.3f}, {-site["z"]})\n'
                    f'        uniform token[] xformOpOrder = ["xformOp:translate"]\n    }}\n}}\n')
        parts['vaporator'] = (os.path.join(vdir, 'vaporator.usda'), a.version, 'own model at its site')
    else:
        say('vaporator: models/vaporator has no published vaporator.usd yet, left out')

    wl = sorted(glob.glob(os.path.join(m, 'weathering', 'out', place, '*.usd*')))
    parts['weathering'] = [resolve(m, p) + ('own',) for p in wl if not p.endswith(('.new', '.tmp'))]

    import ground
    cpath, cut = ground.write_cuts(m, place, out=os.path.join(vdir, 'cuts.usda'))
    parts['cuts'] = (cpath, a.version, 'own: ' + (', '.join(cut) or 'nothing cut'))
    b = os.path.join(m, 'surfaces', f'binding_{place}.usd')
    if os.path.exists(b):
        parts['surfaces-binding'] = resolve(m, b) + ('own',)
    parts['ground-patches'] = [resolve(m, p) + ('own',) for p in sorted(glob.glob(os.path.join(m, *assemble.patch_dir(place).split('/'), '*', 'ground_*.usdc')))]
    for s in ('surfaces/surfaces.usd', 'surfaces/surfaces.usda'):
        if os.path.exists(os.path.join(m, s)):
            parts['surfaces'] = resolve(m, os.path.join(m, s)) + ('own',)
            break
    for w in (f'walls/{place}/walls.usd', f'walls/{tile}/walls.usd'):
        p = os.path.join(m, w)
        if os.path.exists(p):
            meta = os.path.join(os.path.dirname(resolve(m, p)[0]), 'meta.json')
            laid_on = json.load(open(meta)).get('land', '') if os.path.exists(meta) else ''
            if laid_on and not laid_on.endswith(place):
                say(f'walls: {w} was laid on {laid_on}, not {place}: left out')
                break
            parts['walls'] = resolve(m, p) + ('own',)
            break

    # the town at its region origin, on the horizon's ground
    t = recipe['town']
    street = os.path.join(m, 'town', 'street.usda')
    if os.path.exists(street):
        hs_region = cameras.Heights.load(os.path.join(m, 'land', 'region', 'heights.json'), os.path.join(m, 'stage', 'standin', 'heights.json'))
        oy = hs_region(*t['origin'])
        c = t['town_40m']
        from frame import look_at
        mtx = look_at(np.array(c['eye'], float), np.array(c['look'], float))
        rows_m = ', '.join('(' + ', '.join(f'{v:.6f}' for v in row) + ')' for row in mtx)
        with open(os.path.join(vdir, 'town.usda'), 'w', newline='\n') as f:
            f.write('\n'.join([
                '#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '', 'over "World"', '{',
                f'    def Xform "MosEisley" (', f'        doc = "town/street.usda at its region origin {t["origin"]}, on the horizon ground ({oy:.2f} m)"',
                f'        prepend references = @{rel(street, vdir)}@</World>', '    )', '    {',
                f'        double3 xformOp:translate = ({t["origin"][0]}, {oy:.3f}, {-t["origin"][1]})',
                '        uniform token[] xformOpOrder = ["xformOp:translate"]',
                '        over "Scale" (active = false)', '        {', '        }',
                # the town's own 120 km far plane: the region land and the planet are the far ground here
                '        over "Ground"', '        {', '            over "far" (active = false)', '            {', '            }', '        }',
                '        over "Cameras"', '        {', '            def Camera "town_40m"', '            {',
                f'                float focalLength = {c["focal"]}', '                float horizontalAperture = 36', '                float verticalAperture = 20.25',
                '                float2 clippingRange = (0.1, 200000)',
                f'                matrix4d xformOp:transform = ({rows_m})', '                uniform token[] xformOpOrder = ["xformOp:transform"]',
                '            }'] + town_cameras(t, look_at) + ['        }'] + town_props(m, t, vdir) + ['    }',
                # our figure in the town's two views, on the street (the plan's ground is at 0)
                '    over "Scale"', '    {'] + [
                line for nm, (lx, lz) in (('town_street', (4.0, -2.0)), ('town_40m', (c['look'][0], c['look'][2])))
                for line in (f'        def Xform "{nm}"', '        {',
                             f'            double3 xformOp:translate = ({t["origin"][0] + lx}, {oy:.3f}, {-t["origin"][1] + lz})',
                             '            float xformOp:rotateY = 160', '            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]',
                             f'            def Xform "figure" (prepend references = @{rel(fig, vdir)}@)', '            {', '            }', '        }')
            ] + ['    }', '}', '']))
        parts['town'] = (os.path.join(vdir, 'town.usda'), a.version, f'town/street.usda placed at region {t["origin"]}')
    parts['land'] = resolve(m, os.path.join(land_dir, 'land.usd')) + ('own',)
    # the region round the tile (land/region, through its pointer), then the planet map beyond it
    region = os.path.join(m, 'land', 'region', 'land.usd')
    horizon = []
    if os.path.exists(region):
        horizon.append(resolve(m, region) + ('own',))
        for w in sorted(glob.glob(os.path.join(m, 'walls', 'region', 'walls.usd'))):
            horizon.append(resolve(m, w) + ('own: the region cliffs',))
        b = os.path.join(m, 'surfaces', 'binding_region.usd')
        if os.path.exists(b):
            horizon.insert(0, resolve(m, b) + ('own',))
    planet = sorted(glob.glob(os.path.join(m, 'planet', 'map', '*.usd*')))
    backdrop = next((p for p in (os.path.join(m, 'planet', 'map', 'backdrop.usd'), os.path.join(m, 'planet', 'backdrop.usd')) if os.path.exists(p)), None)
    if backdrop:
        # tat-planet's land around the region to the horizon (18 Dec): takes the place of the planet map
        planet = [backdrop]
    if planet:
        horizon.append(resolve(m, planet[-1]) + ('own',))
    parts['horizon'] = horizon or (os.path.join(m, 'stage', 'standin', 'land_region.usdc'), None, 'stand-in: no land/region or planet/map yet')
    parts['cameras'] = (os.path.join(vdir, 'cameras.usda'), a.version, 'own')
    sky = resolve(m, os.path.join(m, 'sky', 'sky.usd'))
    parts['sky'] = sky + ('own',)
    parts['figures'] = (os.path.join(vdir, 'figures.usda'), a.version, f'own: {rel(fig, m)}')

    sw_path = os.path.join(m, 'stage', 'full', 'switches.json')
    switches = json.load(open(sw_path)) if os.path.exists(sw_path) else {}
    manifest, subs = [], []
    for part in ORDER:
        v = parts.get(part)
        if not v:
            manifest.append(dict(part=part, on=False, path=None, why='nothing published'))
            continue
        for path, version, kind in (v if isinstance(v, list) else [v]):
            on = switches.get(part, True)
            prims, size = prims_and_bytes(path)
            manifest.append(dict(part=part, on=on, path=rel(path, m), version=version, kind=kind, prims=prims, bytes=size))
            if on:
                subs.append(f'@{rel(path, vdir)}@')
    sky_dir = os.path.dirname(sky[0])
    text = '\n'.join(['#usda 1.0', '(', f'    doc = "Tatooine, the whole stage, {a.version}: land {place}; built {time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())} by full.py"',
                      '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', '    subLayers = [', '        ' + ',\n        '.join(subs), '    ]', ')', ''])
    with open(os.path.join(vdir, 'tatooine_full.usda'), 'w', newline='\n') as f:
        f.write(text)
    # the same stage bent onto the planet, for the shots wider than 2 km (FINISH.md, 'The sphere'): off here, on in those
    import sphere
    sp = os.path.join(vdir, 'sphere.usdc')
    counts = sphere.main([os.path.join(vdir, 'tatooine_full.usda'), sp])
    prims, size = prims_and_bytes(sp)
    manifest.insert(0, dict(part='sphere', on=False, path=rel(sp, m), version=a.version, kind='own: on for wide shots only (render_full.py)',
                            prims=prims, bytes=size, counts=counts))
    json.dump(dict(version=a.version, land=place, skyDir=rel(sky_dir, m), planet=dict(radiusM=sphere.R, anchorLatLon=list(sphere.ANCHOR),
                   chart='azimuthal equidistant, metres of arc, x east, stage z = -north, y radial height over the datum'), built=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                   parts=manifest, log=log), open(os.path.join(vdir, 'manifest.json'), 'w'), indent=1)
    if not os.path.exists(sw_path):
        json.dump({p: True for p in ORDER}, open(sw_path, 'w'), indent=1)
    for row in manifest:
        print(f"{row['part']:17s} {'on ' if row['on'] else 'off'} {row.get('version') or '':6s} {row.get('prims') or '':>8} {(row.get('bytes') or 0) / 2**20:9.1f} MB  {row.get('path')}")
    if a.swap:
        full = os.path.join(m, 'stage', 'full')
        assemble.write_atomic(os.path.join(vdir, 'PUBLISHED'), time.strftime('%Y-%m-%d %H:%M UTC\n', time.gmtime()))
        assemble.write_atomic(os.path.join(full, 'tatooine_full.usda'), assemble.pointer_usda(f'{a.version}/tatooine_full.usda'))
        assemble.write_atomic(os.path.join(full, 'current.json'), json.dumps(dict(version=a.version, path=f'{a.version}/tatooine_full.usda')))
        print('published', vdir)


if __name__ == '__main__':
    main()
