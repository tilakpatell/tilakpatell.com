"""Fallen rock: where the blocks a wall drops come to rest.

The cause first. A block breaks from a face (a steep cell of bare rock), its
size bounded by the joints of its bed (the land's `block` map, or an estimate
from the bed when there is none). It falls and rolls down the steepest way,
and stops where its energy line meets the ground: the line from where it fell
from, at the reach angle phi. Bigger blocks carry more momentum for the
friction they meet, so their phi is lower and they run farther: the apron is
sorted, fine at the top and coarse at the toe, with the largest blocks out on
the floor beyond it (Evans and Hungr, 1993: shadow angles of 22 to 30 degrees
for the outermost blocks; talus apices near the angle of repose).

No noise places a block: each lies where its path ended. Noise only turns
the path (the face is not smooth) and spreads phi a little (no two blocks
bounce alike).

Pure numpy: every block is stepped at once.
"""
import math

import numpy as np

from sizes import power_law


def smooth(a, sigma_cells):
    """A separable Gaussian blur (edges held), so paths see the slope and not
    every pit of a 1 m grid."""
    if sigma_cells <= 0:
        return a
    r = int(3 * sigma_cells + 0.5)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma_cells) ** 2)
    k /= k.sum()
    p = np.pad(a, r, mode='edge')
    t = sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * r + 1))
    return sum(k[i] * t[i:i + a.shape[0], :] for i in range(2 * r + 1))


def faces(tile, P):
    """The cells that drop rock: steep, bare, and in the area asked. Returns
    their x, z, height, and weight (face area times how bare).

    A cell is a face when it is steeper than `faceSlopeDeg`, or, when the
    land lists its beds, steeper by `overStandDeg` than the angle its bed
    stands at (`standsAtDeg`): a marl that stands at 31 degrees and is cut to
    45 is shedding its chips."""
    s = tile.grid_slope()
    rock = tile.m['rock']
    limit = np.full(s.shape, float(P['faceSlopeDeg']))
    beds = tile.meta.get('beds') if isinstance(tile.meta, dict) else None
    if beds and 'bed' in tile.m and isinstance(beds[0], dict) and 'standsAtDeg' in beds[0]:
        stands = np.full(int(max(b['index'] for b in beds)) + 1, float(P['faceSlopeDeg']))
        for b in beds:
            stands[b['index']] = min(P['faceSlopeDeg'], b['standsAtDeg'] + P.get('overStandDeg', 90.0))
        limit = stands[np.clip(tile.m['bed'].astype(int), 0, stands.size - 1)]
    w = np.where((s >= limit) & (rock >= P['faceRockMin']), rock / np.cos(np.radians(np.minimum(s, 85))), 0.0)
    r, c = np.nonzero(w)
    x = tile.x0 + c * tile.cell
    z = tile.z0 + r * tile.cell
    return x, z, tile.H[r, c], w[r, c], tile.m['bed'][r, c] if 'bed' in tile.m else np.zeros(r.size)


def joint_spacing(t, P):
    """Joint spacing in a bed of thickness t, metres: s = A t / (B + t), fitted
    on fifteen sandstone beds of the Moenkopi (doi 10.1016/j.jrmge.2022.11.003;
    0.31 m at 0.5 m, 1.03 m at 2 m)."""
    return P['jointA'] * t / (P['jointB'] + t)


def bed_blocks(beds, P):
    """For each bed by index: (hard, median b axis of its talus blocks). A hard
    bed's blocks have a median middle axis of `blockOverSpacing` times its joint
    spacing (about 1.4 over fifteen cliffs; doi 10.5194/esurf-9-1073-2021,
    which also finds them Weibull); a soft bed (shale, marl) breaks into chips."""
    out = {}
    for b in beds:
        # joints follow the mechanical layers, not the whole unit: a 48 m caprock is many layers
        t = min(b['topM'] - b['bottomM'], P.get('layerMaxM', 2.0))
        hard = b.get('hardness', 0.5) >= P.get('hardMin', 0.5)
        out[b['index']] = (hard, float(P['blockOverSpacing'] * joint_spacing(t, P)) if hard else 0.0)
    return out


def weibull(rng, n, median, k):
    """n sizes from a Weibull curve of shape k with the given median."""
    lam = median / math.log(2) ** (1.0 / k)
    return lam * (-np.log(1.0 - rng.random(n))) ** (1.0 / k)


def block_sizes(tile, bed, rng, P):
    """Each block's b axis, metres, by the bed it broke from. With the land's
    list of beds: a hard bed's from a Weibull curve about its median (a share
    `fragmentShare` broke on landing, into pieces by a power law under it); a
    soft bed's chips by a power law to `softMaxM`. Without one (the stand-in),
    a power law capped by a joint spacing hashed from the bed.

    The land's `block` map lies on the talus, not the face: it is what the
    land expects to find there, and the run is checked against it (see
    `against_land`), not forced to it. A count from a photograph overrules
    both."""
    n = bed.size
    beds = tile.meta.get('beds') if isinstance(tile.meta, dict) else None
    if beds and isinstance(beds[0], dict) and 'topM' in beds[0]:
        info = bed_blocks(beds, P)
        hard = np.array([info.get(int(b), (False, 0.0))[0] for b in bed])
        med = np.array([info.get(int(b), (False, 0.0))[1] for b in bed])
        D = power_law(rng, n, P['dmin'], P.get('softMaxM', 0.3), P['b'])
        w = weibull(rng, n, np.maximum(med, P['dmin']), P['weibullShape'])
        frag = rng.random(n) < P.get('fragmentShare', 0.0)
        pieces = P['dmin'] * (1 - rng.random(n) * (1 - (P['dmin'] / np.maximum(w, P['dmin'] * 1.01)) ** P['b'])) ** (-1 / P['b'])
        D = np.where(hard, np.where(frag, pieces, w), D)
        return np.clip(D, P['dmin'], P['dmax'])
    lo, hi = P['bedJointM']
    h = (np.sin(bed.astype(np.float64) * 12.9898 + 78.233) * 43758.5453) % 1.0
    return np.minimum(power_law(rng, n, P['dmin'], P['dmax'], P['b']), lo + (hi - lo) * h)

def fall(tile, rng, n, P, near=None):
    """Drop n blocks from the tile's faces and run each out. Returns a dict of
    arrays: x, z (where it stopped), D (size, m), src (x, z, h of the fall),
    run (horizontal path, m), phi (reach angle, degrees).

    near: (x0, z0, x1, z1), only the faces in it drop (to spend the blocks
    where they are looked at; a face outside drops as much, unseen)."""
    fx, fz, fh, fw, fbed = faces(tile, P)
    if near is not None:
        k = (fx >= near[0]) & (fx <= near[2]) & (fz >= near[1]) & (fz <= near[3])
        fx, fz, fh, fw, fbed = fx[k], fz[k], fh[k], fw[k], fbed[k]
    if fx.size == 0:
        raise ValueError('no faces drop rock in this tile')
    pick = rng.choice(fx.size, n, p=fw / fw.sum())
    D = block_sizes(tile, fbed[pick], rng, P)
    x = fx[pick] + rng.uniform(-0.5, 0.5, n) * tile.cell
    z = fz[pick] + rng.uniform(-0.5, 0.5, n) * tile.cell
    h0 = fh[pick] + P['fallFromAboveM'] * rng.random(n)

    # reach angle: lower for bigger blocks, with a spread
    tan_phi = math.tan(math.radians(P['phiDeg'])) * (D / P['phiRefM']) ** (-P['phiSizeExp'])
    tan_phi *= np.exp(rng.normal(0.0, P['phiSpread'], n))
    Hs = smooth(tile.H, P['pathSmoothM'] / tile.cell)
    step = P['stepM']
    dx = np.zeros(n)
    dz = np.zeros(n)
    run = np.zeros(n)
    alive = np.ones(n, bool)
    repose = math.tan(math.radians(P['reposeDeg']))
    # the top of the apron on each path: where it first meets ground gentler than a face
    face = math.tan(math.radians(P['faceSlopeDeg']))
    top_h = np.full(n, np.nan)
    top_x = np.zeros(n)
    top_z = np.zeros(n)
    shadow = math.tan(math.radians(P.get('shadowMinDeg', 22.0)))
    # landing from a fall on ground gentler than a face spends most of the drop: the block keeps
    # a share of the height it fell (restitution), bigger blocks a little more, so benches catch the small ones
    keep = P.get('impactKeep', 1.0) * np.exp(rng.normal(0.0, P.get('impactSpread', 0.0), n)) * \
        (D / P['phiRefM']) ** P.get('impactSizeExp', 0.0)
    keep = np.clip(keep, 0.0, 1.0)
    run0 = np.zeros(n)
    was_steep = np.ones(n, bool)
    for it in range(int(P['maxRunM'] / step)):
        if not alive.any():
            break
        i = np.nonzero(alive)[0]
        r, c = tile.rc(x[i], z[i])
        r = np.clip(r, 1, tile.n - 2)
        c = np.clip(c, 1, tile.n - 2)
        ri, ci = r.astype(int), c.astype(int)
        gx = (Hs[ri, ci + 1] - Hs[ri, ci - 1]) / (2 * tile.cell)
        gz = (Hs[ri + 1, ci] - Hs[ri - 1, ci]) / (2 * tile.cell)
        g = np.hypot(gx, gz)
        # downhill, with the momentum it has, and a kick from the rough face
        ux = np.where(g > 1e-6, -gx / np.maximum(g, 1e-6), dx[i])
        uz = np.where(g > 1e-6, -gz / np.maximum(g, 1e-6), dz[i])
        m = P['momentum']
        nx = m * dx[i] + (1 - m) * ux + rng.normal(0, P['wander'], i.size)
        nz = m * dz[i] + (1 - m) * uz + rng.normal(0, P['wander'], i.size)
        l = np.hypot(nx, nz)
        l[l < 1e-9] = 1.0
        nx /= l
        nz /= l
        if it == 0:
            nx, nz = ux, uz
        dx[i], dz[i] = nx, nz
        x[i] += nx * step
        z[i] += nz * step
        run[i] += step
        h = tile.height(x[i], z[i])
        landed = was_steep[i] & (g < face)
        li = i[landed]
        h0[li] = h[landed] + keep[li] * (h0[li] - h[landed])
        run0[li] = run[li]
        was_steep[i] = g >= face
        first = np.isnan(top_h[i]) & (g < face)
        top_h[i[first]] = h[first]
        top_x[i[first]] = x[i[first]]
        top_z[i[first]] = z[i[first]]
        above = (h0[i] - h) - tan_phi[i] * (run[i] - run0[i])       # height of the energy line over the ground
        steep = g > repose
        stop = (above <= 0) & ~steep
        # a block that has climbed (energy line under the ground) on a steep slope rolls back: it stops at the foot
        stop |= (above < -2.0)
        # no block lies below a line falling shadowMinDeg from the top of the apron (Wieczorek and others,
        # USGS 99-578: 22 degrees at the least); measured from the apron's top, not the cliff's
        below = ~np.isnan(top_h[i]) & ((top_h[i] - h) < shadow * np.hypot(x[i] - top_x[i], z[i] - top_z[i]))
        stop |= below & ~steep
        alive[i[stop]] = False
        # off the tile: stop it at the edge
        out = (x[i] < tile.x0 + 2) | (x[i] > tile.x0 + (tile.n - 3) * tile.cell) | \
              (z[i] < tile.z0 + 2) | (z[i] > tile.z0 + (tile.n - 3) * tile.cell)
        alive[i[out]] = False
    phi = np.degrees(np.arctan(tan_phi))
    return dict(x=x, z=z, D=D, sx=fx[pick], sz=fz[pick], sh=h0, run=run, phi=phi, moving=alive, bed=fbed[pick],
                top_h=top_h, top_x=top_x, top_z=top_z)


def against_land(tile, x, z, D, cell=10.0, q=0.9):
    """The run against the land's `block` map: in each cell of `cell` metres
    that holds blocks, the size the land expects there beside the q-th
    percentile of the blocks that came to rest in it. Returns (land, ours)
    arrays over the cells, empty if the land has no map."""
    if 'block' not in tile.m:
        return np.zeros(0), np.zeros(0)
    k = np.floor((x - tile.x0) / cell).astype(np.int64) * 100000 + np.floor((z - tile.z0) / cell).astype(np.int64)
    land, ours = [], []
    for key in np.unique(k):
        s = k == key
        if s.sum() < 20:
            continue
        bl = tile.mask('block', x[s], z[s])
        if np.median(bl) <= 0:
            continue
        land.append(float(np.median(bl)))
        ours.append(float(np.quantile(D[s], q)))
    return np.array(land), np.array(ours)
