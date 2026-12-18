"""Where the Empire's ships fly over Tatooine: planet/imperial.json, shared by Houdini and the site.

    python scripts/houdini/world/planet/imperial.py <recipe imperial.json> <tatooine-master> <out imperial.json>

The recipe holds the world's numbers (routes in region metres east and north, heights above the ground);
this script adds the ground under every point from land/region's heights (the planet map outside it),
the absolute altitude over the datum, the length and the time round each route. All routes are open or
closed loops of waypoints in the same frame as land/region (x east, y up, north), which the Houdini
stage bends onto its sphere for the wide shots as it bends the land.
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'stage'))
import cube  # noqa: E402
import geo  # noqa: E402


class Ground:
    """Height over the datum at region (east, north): land/region where it reaches, the planet map beyond."""

    def __init__(self, master):
        self.region = None
        self.map = None
        self.lat0, self.lon0, self.R = 33.6, 8.0, 5232500.0
        rpath = os.path.join(master, 'land', 'region', 'heights.json')
        if os.path.exists(rpath):
            import cameras
            self.region = cameras.Heights.load(rpath)
        mcur = os.path.join(master, 'planet', 'map', 'current.json')
        if os.path.exists(mcur):
            ver = json.load(open(mcur))['path']
            mdir = os.path.join(master, 'planet', 'map', ver)
            hpath = os.path.join(mdir, 'planet', 'height.npy')
            meta = json.load(open(os.path.join(mdir, 'meta.json')))
            if os.path.exists(hpath):
                self.map = np.load(hpath, mmap_mode='r')
                self.N = self.map.shape[1]
                self.R = meta['radiusM']
                hj = os.path.join(mdir, 'heights.json')
                if os.path.exists(hj):
                    a = json.load(open(hj)).get('anchor', {})
                    self.lat0, self.lon0 = a.get('latDeg', self.lat0), a.get('lonDeg', self.lon0)

    def map_height(self, east, north):
        lat, lon = geo.region_to_latlon(east, north, self.lat0, self.lon0, self.R)
        d = cube.dir_of_latlon(lat, lon)
        f, s, t = cube.face_of(d)
        N = self.N
        i = min(max(int((s + 1) * 0.5 * N), 0), N - 1)
        j = min(max(int((t + 1) * 0.5 * N), 0), N - 1)
        return float(self.map[int(f), j, i])

    def __call__(self, east, north):
        if self.region is not None:
            try:
                return float(self.region(east, north))
            except ValueError:
                pass
        if self.map is None:
            raise ValueError(f'no ground at {east}, {north}')
        return self.map_height(east, north)


def ellipse(loop, n):
    cx, cz = loop['centre']
    rx, ry = loop['radii']
    a = math.radians(loop.get('rotDeg', 0.0))
    out = []
    for k in range(n):
        th = 2.0 * math.pi * k / n
        u, v = rx * math.cos(th), ry * math.sin(th)
        out.append((cx + u * math.cos(a) - v * math.sin(a), cz + u * math.sin(a) + v * math.cos(a)))
    return out


def route(pts, closed, speed, ground, height):
    """Waypoints with ground and altitude, length in metres and time in seconds."""
    out = []
    for e, n, h, grd in pts:
        g = ground(e, n)
        agl = 0.0 if grd else h
        out.append({'east': round(e, 2), 'north': round(n, 2), 'groundM': round(g, 2), 'heightM': round(agl, 2),
                    'altitudeM': round(g + agl, 2)})
    seq = out + ([out[0]] if closed else [])
    length = sum(math.hypot(b['east'] - a['east'], b['north'] - a['north']) for a, b in zip(seq, seq[1:]))
    seg = [round(math.hypot(b['east'] - a['east'], b['north'] - a['north']) / speed, 2) for a, b in zip(seq, seq[1:])]
    return {'closed': closed, 'speedMS': speed, 'lengthM': round(length, 1),
            'periodS': round(length / speed, 2) if closed else round(length / speed, 2),
            'points': out}


def build(recipe, master):
    g = Ground(master)
    ships = recipe['ships']
    out = {'what': recipe['what'], 'by': recipe['by'], 'written': recipe['written'], 'version': 1,
           'frame': {'east': 'region metres east of the centre (land/region chart)',
                     'north': 'region metres north of the centre',
                     'heightM': 'metres above the ground at that spot (0 for walkers and a landed shuttle)',
                     'altitudeM': 'metres over the planet datum: groundM + heightM'}}
    sd = ships['star_destroyer']
    loop = ellipse(sd['loop'], sd['loop']['samples'])
    r = route([(e, n, sd['heightM'], False) for e, n in loop], True, sd['speedMS'], g, sd['heightM'])
    out['star_destroyer'] = dict({'model': sd['model'], 'lengthM': sd['lengthM'], 'note': sd['note']}, **r)
    out['ties'] = []
    for t in ships['ties']:
        loop = ellipse(t['loop'], t['loop']['samples'])
        r = route([(e, n, t['heightM'], False) for e, n in loop], True, t['speedMS'], g, t['heightM'])
        out['ties'].append(dict({'id': t['id'], 'model': t['model'], 'note': t['note']}, **r))
    out['lambdas'] = []
    for l in ships['lambdas']:
        pts = [(p['east'], p['north'], p.get('heightM', 0.0), bool(p.get('ground'))) for p in l['points']]
        r = route(pts, False, l['speedMS'], g, 0.0)
        seq = r['points']
        yaw = l.get('landing', {}).get('yawDeg')
        if yaw is None and len(seq) > 1:
            a, b = seq[-2], seq[-1]
            yaw = round((math.degrees(math.atan2(b['east'] - a['east'], b['north'] - a['north'])) + 360.0) % 360.0, 1)
        r['timeS'] = r.pop('periodS')
        out['lambdas'].append(dict({'id': l['id'], 'model': l['model'], 'note': l['note'],
                                    'landing': dict(l.get('landing', {}), yawDeg=yaw)}, **r))
    out['at_st'] = []
    for a in recipe['at_st']:
        r = route([(e, n, 0.0, True) for e, n in a['points']], bool(a.get('closed')), a['speedMS'], g, 0.0)
        out['at_st'].append(dict({'id': a['id'], 'model': a['model'], 'note': a['note']}, **r))
    return out


def main(argv):
    recipe, master, dest = argv[1], argv[2], argv[3]
    out = build(json.load(open(recipe, encoding='utf-8')), master)
    os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
    with open(dest, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, indent=1)
        f.write('\n')
    print(f'{dest}: star destroyer at {out["star_destroyer"]["points"][0]["altitudeM"]} m, '
          f'{len(out["ties"])} TIE loops, {len(out["lambdas"])} Lambda routes, {len(out["at_st"])} AT-ST patrols')


if __name__ == '__main__':
    main(sys.argv)
