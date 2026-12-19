"""The built sites of the region, from planet/places.json: the homestead and its vaporators, the vaporator on
the canyon track, and the palace and the pit (which lie outside the region's land).

    python sites_region.py OUT_DIR

Writes OUT_DIR/sites.json. Heights come from ground.py. A vaporator stands on flat ground (slope under 2
degrees within 3 m), at least 14 m from the next, 35 to 130 m from the dome: the filmed farm's field.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ground import Ground, ROOT  # noqa: E402


def main(out):
    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(1977 + 909)
    G = Ground()
    pl = json.load(open(os.path.join(ROOT, 'planet/places.json')))
    half = pl['region']['sizeM'] / 2
    P = {p['id']: p for p in pl['places']}
    sizes = json.load(open(os.path.join(ROOT, 'planet/sizes.json')))
    sites = {'ground': G.sources, 'regionHalfM': half}

    h = P['lars_homestead']
    hx, hz = h['regionX'], h['regionZ']
    sites['homestead'] = dict(x=hx, z=hz, ground=float(G.h(hx, hz)), source=G.source_at(hx, hz), facing=135.0,
                              facingNote='ours: the dome opens toward the Chott, to the south-east',
                              pit=dict(rimM=[16, 17], floorM=[13, 14], depthM=7.5, source='sources/lars_homestead.json (Sidi Driss pit 2)'),
                              why=h['on'])
    # the courtyard pit's flat floor looks like a terrace: keep vaporators clear of the pit and its dome
    try:
        pit = json.load(open(os.path.join(ROOT, 'placement/sites/homestead_pit.json')))['courtyard']
        keep_off = (float(pit['x']), float(pit['z']), float(pit.get('radiusM', 11.0)) + 20.0)
    except (OSError, KeyError, ValueError):
        keep_off = None
    vap = []
    tries = 0
    while len(vap) < 8 and tries < 4000:
        tries += 1
        a, r = rng.uniform(0, 2 * np.pi), rng.uniform(35, 130)
        x, z = hx + r * np.sin(a), hz + r * np.cos(a)
        if keep_off and np.hypot(x - keep_off[0], z - keep_off[1]) < keep_off[2]:
            continue
        if float(G.slope_deg(x, z)) > 2.0:
            continue
        if any(np.hypot(x - v['x'], z - v['z']) < 14 for v in vap):
            continue
        vap.append(dict(x=float(x), z=float(z), ground=float(G.h(x, z)), heightM=2.7, yawDeg=float(rng.uniform(0, 360)),
                        where='homestead'))
    # the one on the canyon track (placement/sites/vaporator.json), on the land that exists now
    v0 = json.load(open(os.path.join(ROOT, 'placement/sites/vaporator.json')))
    vap.append(dict(x=v0['x'], z=v0['z'], ground=float(G.h(v0['x'], v0['z'])), heightM=2.7, yawDeg=0.0, where='canyon track',
                    previousGround=v0['ground'], source=G.source_at(v0['x'], v0['z'])))
    sites['vaporators'] = vap
    sites['vaporatorHeightM'] = sizes['machines']['moisture_vaporator']['height']

    for key, pid in (('palace', 'jabba_palace'), ('pit', 'pit_of_carkoon')):
        p = P[pid]
        x, z = p['regionX'], p['regionZ']
        inside = abs(x) <= half and abs(z) <= half
        sites[key] = dict(x=x, z=z, insideRegion=bool(inside), outsideByM=float(max(abs(x), abs(z)) - half),
                          ground=float(G.h(x, z)) if inside else None, on=p['on'], note=p.get('note'))
    sites['pit']['pitM'] = dict(sizes['creatures']['sarlacc_pit'], mouthM=sizes['creatures']['sarlacc']['mouth_diameter'])
    json.dump(sites, open(os.path.join(out, 'sites.json'), 'w'), indent=1)
    print(json.dumps(dict(vaporators=len(vap), palace=sites['palace']['insideRegion'], pit=sites['pit']['insideRegion'],
                          palaceOutsideByM=sites['palace']['outsideByM'], pitOutsideByM=sites['pit']['outsideByM'])))


if __name__ == '__main__':
    main(sys.argv[1])
