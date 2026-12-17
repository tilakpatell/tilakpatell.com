"""From settled and loose stones to the placement: sunk, mapped and written.

    python finish.py TILE_DIR PROTOS_DIR WORK_DIR [WORK_DIR ...] --out OUT_DIR --box X0 Z0 SIZE

Each WORK_DIR holds what apron.py or wash.py wrote (settle_in.npz,
settle_out.npz when it was settled, loose.npz). Writes to OUT_DIR:

- placed.npz: every stone's model, its origin (Houdini frame, region
  coordinates), its axes (3x3, columns x, y, z), scale, size, sink, and
  whether it lies on the ground: what usd.py turns into point instancers;
- instances.bin and instances.json: the same as the site's instance list
  (eleven little-endian float32 a stone, src/tatooine/land/instances.js);
- contact.npy (collar, lee; rows south first) and contact.json, for the
  surfaces lane.
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import embed  # noqa: E402
import frames  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')


def gather(tile, protos, work, E, rng):
    """All of one work folder's stones, as final transforms."""
    pa = np.array([p['a'] for p in protos])
    pc = np.array([p['c'] for p in protos])
    out = []
    si = os.path.join(work, 'settle_in.npz')
    so = os.path.join(work, 'settle_out.npz')
    if os.path.exists(si) and os.path.exists(so):
        I = np.load(si)
        O = np.load(so)
        ok = O['ok']
        M = O['M'][ok]
        origin = I['origin']
        P = M[:, 3, :3] + origin
        sc = np.linalg.norm(M[:, :3, :3], axis=2)[:, 0]
        Rm = np.transpose(M[:, :3, :3], (0, 2, 1)) / sc[:, None, None]   # columns: the turned axes
        proto = I['proto'][ok]
        D = I['D'][ok]
        x, z = P[:, 0], -P[:, 2]
        low = O['low'][ok] + origin[1]
        top = P[:, 1] + pc[proto] * sc            # near enough: the top of a stone lying roughly flat
        height = pc[proto] * sc
        sink, on = embed.sink_settled(tile, x, z, low, top, D, height, E, rng)
        P[:, 1] -= sink
        out.append(dict(proto=proto, P=P, R=Rm, scale=sc, D=D, sink=sink, on=on, settled=np.ones(D.size, bool)))
    lo = os.path.join(work, 'loose.npz')
    if os.path.exists(lo):
        L = np.load(lo)
        x, z = L['x'], L['z']
        height = pc[L['proto']] * L['scale']
        # a tool that knows its own cause of sinking (pavement on silt) says so; else by what it lies on
        sink = L['sinkM'] if 'sinkM' in L.files else embed.sink_loose(tile, x, z, height, E, rng)
        P = frames.region_to_houdini(x, L['base'] - sink, z)
        Rm = frames.quat_to_matrix(L['orient'])
        out.append(dict(proto=L['proto'], P=P, R=Rm, scale=L['scale'], D=L['D'], sink=sink,
                        on=np.ones(x.size, bool), settled=np.zeros(x.size, bool)))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('--ground', action='append', default=[], help="a surfaces lane's ground patch (surfaces/ground/<shot>), heights from it where it lies; repeatable")
    ap.add_argument('protos')
    ap.add_argument('work', nargs='+')
    ap.add_argument('--out', required=True)
    ap.add_argument('--box', nargs=3, type=float, required=True)
    ap.add_argument('--margin', type=float, default=10.0)
    ap.add_argument('--recipe', default=RECIPE)
    ap.add_argument('--no-contact', action='store_true', help='skip the contact map (far stones over a whole tile)')
    ap.add_argument('--plants', default=None, help="plants.npz: each shrub's mound and its lee tail join the contact map")
    a = ap.parse_args()
    R = json.load(open(a.recipe))
    E = R['embed']
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    T = Tile.load(a.tile)
    for g in a.ground:
        T.attach_ground(g)
    x0, z0, size = a.box
    C = T.crop(x0 - a.margin, z0 - a.margin, size + 2 * a.margin)
    # a work folder may carry its own land (a stand-in wash carved into it)
    rng = np.random.default_rng(R['seed'] + 7)
    parts = []
    for w in a.work:
        land = os.path.join(w, 'land.npz')
        tile = C
        if os.path.exists(land):
            d = np.load(land)
            tile = Tile(d['H'], {k[2:]: d[k] for k in d.files if k.startswith('m_')}, float(d['x0']), float(d['z0']), float(d['cell']))
        parts += gather(tile, protos, w, E, rng)
    S = {k: np.concatenate([p[k] for p in parts]) for k in parts[0]}
    os.makedirs(a.out, exist_ok=True)
    names = [p['name'] for p in protos]
    np.savez(os.path.join(a.out, 'placed.npz'), **S, models=np.array(names))
    # the site's list: lift over the land the scene draws
    x, z = S['P'][:, 0], -S['P'][:, 2]
    lift = S['P'][:, 1] - C.height(x, z)
    rec = frames.instance_records(S['proto'], S['P'], S['R'], S['scale'], lift)
    rec.astype('<f4').tofile(os.path.join(a.out, 'instances.bin'))
    # the contact map, from stones on the ground
    on = S['on']
    pc = np.array([p['c'] for p in protos])
    cell = E['contactCellM']
    if not a.no_contact:
        Cm, Lm = embed.contact_map(C, x[on], z[on], S['D'][on], (pc[S['proto']] * S['scale'])[on], a.box, cell, E)
        chans = [Cm, Lm]
        if a.plants:
            # a shrub traps blown sand: a low mound wider than its crown, and a tail down the wind
            Pl = np.load(a.plants)
            PP = R['plants']
            k = (Pl['x'] >= x0) & (Pl['x'] <= x0 + size) & (Pl['z'] >= z0) & (Pl['z'] <= z0 + size)
            Em = dict(E, collar=PP['moundReach'], tail=PP['moundTail'])
            Mm, Ml = embed.contact_map(C, Pl['x'][k], Pl['z'][k], Pl['D'][k], Pl['D'][k] * PP['moundHeightOverCrown'], a.box, cell, Em)
            chans = [Cm, np.maximum(Lm, Ml), Mm]
        chan_names = ['collar', 'lee'] + (['mound'] if a.plants else [])
        # a wash's keystones: the flood scoured a hollow in front of each and left a tail of sand behind it
        mk = [np.load(os.path.join(w, 'marks.npz')) for w in a.work if os.path.exists(os.path.join(w, 'marks.npz'))]
        if mk:
            W = R['wash']['keystone']
            n = chans[0].shape[0]
            Sc = np.zeros((n, n), np.float32)
            Tl = np.zeros((n, n), np.float32)
            dummy = np.zeros((n, n), np.float32)
            for m in mk:
                k = (m['x'] >= x0) & (m['x'] <= x0 + size) & (m['z'] >= z0) & (m['z'] <= z0 + size)
                args = (x0, z0, cell, m['x'][k].astype(np.float64), m['z'][k].astype(np.float64),
                        (0.5 * m['D'][k]).astype(np.float64), m['height'][k].astype(np.float64))
                embed._contact(dummy, Sc, *args, -m['dx'][k].astype(np.float64), -m['dz'][k].astype(np.float64), 0.0, float(W['scourHeights']))
                embed._contact(dummy, Tl, *args, m['dx'][k].astype(np.float64), m['dz'][k].astype(np.float64), 0.0, float(W['tailHeights']))
            chans[1] = np.maximum(chans[1], Tl)
            chans.append(Sc)
            chan_names.append('scour')
        np.save(os.path.join(a.out, 'contact.npy'), np.stack(chans, 0))
    sizes = S['D']
    info = dict(models=names, count=int(sizes.size), settled=int(S['settled'].sum()), onGround=int(on.sum()),
                record='eleven little-endian float32: model, x, y, lift, front xyz, up xyz, scale (src/tatooine/land/instances.js); x east, y north, z up, region coordinates',
                bySize={f'{lo}-{hi} m': int(((sizes >= lo) & (sizes < hi)).sum()) for lo, hi in
                        ((0.005, 0.01), (0.01, 0.02), (0.02, 0.05), (0.05, 0.1), (0.1, 0.25), (0.25, 0.5), (0.5, 1), (1, 2), (2, 8))},
                box=a.box)
    json.dump(info, open(os.path.join(a.out, 'instances.json'), 'w'), indent=1)
    if not a.no_contact:
        json.dump(dict(box=a.box, cellM=cell, rows='south first', channels=chan_names,
                       collar='fine sand and dust at the feet of stones on the ground, 0..1',
                       lee='the sand tail on the side away from the wind (stones and shrubs), 0..1',
                       mound='the sand a shrub has trapped round its foot, 0..1 (when plants are given)',
                       scour='the hollow a flood scoured in front of a keystone, upstream, 0..1 (washes); its sand tail downstream is in lee',
                       origin='x0, z0 of the box: the south-west sample, region coordinates (x east, z north)'),
                  open(os.path.join(a.out, 'contact.json'), 'w'), indent=1)
    print(json.dumps({k: v for k, v in info.items() if k != 'record'}))


if __name__ == '__main__':
    main()
