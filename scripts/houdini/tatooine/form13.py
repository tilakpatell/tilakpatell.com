"""The land's shapes of 1 to 3 m, each from its cause (land v3). walls.py calls these when the recipe's `form13` is on.

Version 2 had the shapes of the walls (tens of metres) and the surfaces had those under 0.5 m; between them the
land was smooth, or filled with noise (billowed lumps on the aprons, ridged noise for rills). Here every shape of
1 to 3 m comes from something that makes it in a real canyon:

  * ledges: the top laminae of each hard bed (0.3 to 1.4 m thick) stand back from the brink one above the other,
    each block between two lamina joints by its own amount, so the brink is a stair of square steps;
  * joint-bounded blocks: the laminae's own joints, two sets 1 to 3 m apart at the recipe's bearings, cut the
    tops and the faces into blocks (open grooves on the tops; slabs fallen from the faces between two joints);
  * gullies: a rill starts below every joint of the bed above that meets its brink (water off the cap runs down
    the joint), widening and deepening downhill; the noise-placed small gullies of v2 are gone;
  * fallen-block aprons: blocks fallen from the bed above, their size from its joints, tabular because they part
    along the laminae, sorted by the fall (small near the wall, large at the toe, the largest rolled past it),
    tilted and part buried;
  * bed steps: thin harder interbeds inside the soft marl and shale stand out as small risers with a bench over
    each, along the strata, broken where the interbed's own joints let a block go.

Every random choice is a hash of the thing's place in the region (a joint's index, a grid cell of the region),
never of a row number, so two windows agree where they meet. The same hash is in walls3d.py (numba).
"""
import math

import numpy as np
from numba import njit

DEFAULT = {
    'on': False,
    'laminaM': [0.3, 1.4],          # top laminae of a hard bed: thinnest, thickest (lognormal about 0.6 m)
    'stepLaminae': 3,               # how many of the top laminae step back at a brink
    'stepShare': 0.7,               # share of lamina blocks that stand back from the one under them
    'stepBackM': [0.5, 3.0],        # how far, per block
    'joints': [                     # the laminae's own joints: bearing (deg from north), mean spacing (m), lognormal spread
        {'bearing': 33.0, 'meanM': 1.7, 'spread': 0.45},
        {'bearing': 118.0, 'meanM': 2.4, 'spread': 0.5},
    ],
    'jointWanderM': 0.35,           # joints wander this far sideways, over ten spacings
    'grooveM': [0.15, 0.35],        # a lamina joint open on a top: half-width
    'grooveDeepM': [0.12, 0.5],     # and depth
    'faceSlabShare': 0.35,          # share of face blocks (between two joints and two partings) fallen out
    'faceSlabDeepM': [0.2, 0.9],
    'jointOpenM': 0.12,             # a joint open in a face: half-width, and how deep it goes in
    'jointOpenDeepM': 0.6,
    'rillDepthM': [0.15, 0.9],      # rills fed by the bed above's joints
    'rillHalfM': [0.5, 2.0],        # half-width, at the top and fully grown
    'rillGrowM': 25.0,              # over this distance down the slope
    'interbeds': {'gapM': [1.5, 6.0], 'thickM': [0.15, 0.6], 'riserDeg': 62.0, 'share': 0.65},
    'fallen': {'cellM': 2.5, 'density': 0.45, 'sizeSpread': 0.5, 'jointM': 2.0, 'sizeM': [0.5, 4.0], 'flat': [0.3, 0.65],
               'bury': [0.15, 0.45], 'tiltDeg': 14.0, 'runout': 0.3},
}

TWO_PI = 2 * math.pi


def ihash(i, j, k, s):
    """A uniform 0..1 for integer cells; numpy's twin of walls3d.ihash (the same bits)."""
    i, j, k = (np.asarray(v, np.int64) for v in (i, j, k))
    x = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ np.int64(s * 2654435761)
    x = x & 0xFFFFFFFF
    x = (((x >> 16) ^ x) * 0x45D9F3B) & 0xFFFFFFFF
    x = (((x >> 16) ^ x) * 0x45D9F3B) & 0xFFFFFFFF
    x = (x >> 16) ^ x
    return (x & 0xFFFFFF).astype(np.float64) / 16777215.0


def lamina_lines(R13, seed, half):
    """Each set's joint lines across the whole region (positions across the set), from a fixed start: every window has the same ones."""
    out = []
    for s, J in enumerate(R13['joints']):
        rng = np.random.default_rng(seed + 17 * s)
        mean, spread = J['meanM'], J['spread']
        span = 1.5 * half + 50.0
        k = int(2 * span / (mean * 0.5)) + 8
        gaps = mean * np.exp(spread * rng.standard_normal(k) - spread ** 2 / 2)
        lines = -span + rng.uniform(0, mean) + np.cumsum(gaps)
        out.append(lines[lines < span])
    return out


def lamina_wander(X, Z, R13, seed, fbm):
    """How far each set's joints wander sideways here (m): a smooth field, read the same way by walls3d."""
    return np.stack([R13['jointWanderM'] * fbm(X, Z, 10 * J['meanM'], 2, seed + 5 + 17 * s) for s, J in enumerate(R13['joints'])]).astype(np.float32)


def lamina_ids(X, Z, R13, lines, wander):
    """Each point's lamina block (an index for each of the two sets) and its distance to the nearest lamina joint."""
    ids, near = [], np.full(X.shape, 1e9, np.float32)
    for s, J in enumerate(R13['joints']):
        t = math.radians(J['bearing'])
        u = X * math.cos(t) - Z * math.sin(t) + wander[s]
        ln = lines[s]
        i = np.searchsorted(ln, u).clip(1, len(ln) - 1)
        near = np.minimum(near, np.minimum(u - ln[i - 1], ln[i] - u).astype(np.float32))
        ids.append(i)
    return ids[0], ids[1], near


def lamina_column(R13, seed, T):
    """Thickness of the top laminae of a bed T metres thick, top first; returned as cumulative depths under the top."""
    rng = np.random.default_rng(seed)
    lo, hi = R13['laminaM']
    t = [float(np.clip(0.6 * math.exp(0.5 * rng.standard_normal()), lo, hi)) for _ in range(R13['stepLaminae'])]
    c = np.cumsum(t)
    c = c[c <= 0.5 * T + 1e-6]
    return c.astype(np.float32) if c.size else np.array([min(t[0], 0.5 * T)], np.float32)


def step_backs(i0, i1, K, R13, bseed):
    """How far behind the face's top each of the K top laminae ends, per lamina block (E[0], the top one, furthest)."""
    lo, hi = R13['stepBackM']
    sb = []
    for k in range(K):
        on = ihash(i0, i1, k, bseed) < R13['stepShare']
        sb.append(np.where(on, lo + (hi - lo) * ihash(i0, i1, k + 16, bseed) ** 1.3, 0.0).astype(np.float32))
    E = [None] * K
    acc = np.zeros(i0.shape, np.float32)
    for k in range(K - 1, -1, -1):
        acc = acc + sb[k]
        E[k] = acc.copy()
    return E


def stepped_lowering(rel, E, C):
    """How far under the bed's top the ground is at `rel` metres behind the face's top: the stair of the laminae."""
    lower = np.zeros(rel.shape, np.float32)
    for k in range(len(C)):
        lower = np.where(rel < E[k], C[k], lower)
    return lower


def interbed_steps(s, ang, i0, i1, R13, seed):
    """A soft slope (bed elevation `s`, standing at `ang` degrees) with its thin hard interbeds standing out:
    each a riser at the interbed's own angle with a gentler bench over it, level along the strata.
    Where an interbed's block (its joints) has gone, the slope there is plain. Returns the new elevation and the risers."""
    I = R13['interbeds']
    rng = np.random.default_rng(seed)
    g0, g1 = I['gapM']
    tops = [-600.0]
    while tops[-1] < 1200.0:
        tops.append(tops[-1] + float(np.clip(math.sqrt(g0 * g1) * math.exp(0.5 * rng.standard_normal()), g0, g1)))
    tops = np.array(tops)
    th = rng.uniform(*I['thickM'], tops.size)
    i = np.searchsorted(tops, s).clip(1, tops.size - 1)
    A, B, t = tops[i - 1], tops[i], th[i]
    p = np.clip((s - A) / (B - A), 0, 1)
    r = t / (B - A)
    qr = np.clip(r * math.tan(math.radians(ang)) / math.tan(math.radians(I['riserDeg'])), 1e-3, 0.9)
    f = np.where(p < 1 - qr, A + (1 - r) * (B - A) * p / (1 - qr), B - t * (1 - p) / qr)
    w = (ihash(i0, i1, i, seed + 3) < I['share']).astype(np.float32)
    riser = w * (p >= 1 - qr)
    return (s + w * (f - s)).astype(np.float32), riser.astype(np.float32)


def joint_rills(near_up, which_up, dout, R13, seed, hash01):
    """Rills below each joint of the bed above: at the foot point a place falls from, how far that point is from a joint
    of the bed above and which joint. V-shaped, wider and deeper downhill."""
    d0, d1 = R13['rillDepthM']
    w0, w1 = R13['rillHalfM']
    grow = np.clip(dout / R13['rillGrowM'], 0, 1)
    depth = (d0 + (d1 - d0) * hash01(which_up, seed) ** 1.5) * (0.25 + 0.75 * grow)
    half = w0 + (w1 - w0) * grow
    return (depth * np.clip(1 - near_up / half, 0, 1) ** 1.3).astype(np.float32)


def fallen_blocks(x0, z0, n, cell, ap_u, ap_size, ap_run, R13, seed):
    """Blocks fallen from the walls: one candidate in each cell of a grid laid across the region, kept by the apron's
    share of blocks there (more toward the toe), sized from the bed's blocks (ap_size) with a lognormal spread,
    tabular (they part along the laminae), turned, tilted and part buried.
    Returns an array of [east, north, length, width, height, yaw, tilt_x, tilt_z, bury, u] (bed metres not yet set)."""
    F = R13['fallen']
    c = F['cellM']
    gx0, gx1 = int(math.floor(x0 / c)), int(math.floor((x0 + (n - 1) * cell) / c))
    gz0, gz1 = int(math.floor(z0 / c)), int(math.floor((z0 + (n - 1) * cell) / c))
    GI, GK = np.meshgrid(np.arange(gx0, gx1 + 1, dtype=np.int64), np.arange(gz0, gz1 + 1, dtype=np.int64))
    GI, GK = GI.ravel(), GK.ravel()
    cx = (GI + ihash(GI, GK, 1, seed)) * c
    cz = (GK + ihash(GI, GK, 2, seed)) * c
    col = np.round((cx - x0) / cell).astype(np.int64)
    row = np.round((cz - z0) / cell).astype(np.int64)
    ok = (col >= 0) & (col < n) & (row >= 0) & (row < n)
    GI, GK, cx, cz, col, row = GI[ok], GK[ok], cx[ok], cz[ok], col[ok], row[ok]
    u = ap_u[row, col]
    run = ap_run[row, col]
    # a falling block breaks again along the laminae's joints: never larger, as a rule, than they let it be
    size = np.minimum(ap_size[row, col], F['jointM'])
    p = np.where(u >= 0, F['density'] * (0.15 + 0.85 * np.clip(u, 0, 1) ** 1.5), 0.0)
    p = np.where(run > 0, F['density'] * 0.6 * np.exp(-(run - 1) / 0.1), p)
    keep = ihash(GI, GK, 3, seed) < p
    h1, h2 = ihash(GI, GK, 4, seed), ihash(GI, GK, 5, seed)
    gauss = np.sqrt(-2 * np.log(np.maximum(h1, 1e-9))) * np.cos(TWO_PI * h2)
    L = size * np.exp(F['sizeSpread'] * gauss) * np.where(run > 0, 1.25, 1.0)        # the largest roll on past the toe
    lo, hi = F['sizeM']
    keep &= L >= lo
    L = np.minimum(L, hi)
    W = L * (0.45 + 0.4 * ihash(GI, GK, 6, seed))
    f0, f1 = F['flat']
    H = np.minimum(L * (f0 + (f1 - f0) * ihash(GI, GK, 7, seed)), W)
    yaw = TWO_PI * ihash(GI, GK, 8, seed)
    tmax = math.radians(F['tiltDeg'])
    tx = tmax * (2 * ihash(GI, GK, 9, seed) - 1)
    tz = tmax * (2 * ihash(GI, GK, 10, seed) - 1)
    b0, b1 = F['bury']
    uu = np.where(run > 0, 1.0, np.clip(u, 0, 1))
    bury = (b0 + (b1 - b0) * ihash(GI, GK, 11, seed)) * (1.3 - 0.6 * uu)          # rubble from above has buried those near the wall more
    out = np.stack([cx, cz, L, W, H, yaw, tx, tz, bury, uu], 1)
    return out[keep].astype(np.float64)


def rotation(yaw, tx, tz):
    """The block's axes in (east, up, north): yaw about up, then tilts about its own long and short axes."""
    cy, sy = math.cos(yaw), math.sin(yaw)
    Ry = np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])
    cx_, sx_ = math.cos(tx), math.sin(tx)
    Rx = np.array([[1, 0, 0], [0, cx_, -sx_], [0, sx_, cx_]])
    cz_, sz_ = math.cos(tz), math.sin(tz)
    Rz = np.array([[cz_, -sz_, 0], [sz_, cz_, 0], [0, 0, 1]])
    return Ry @ Rx @ Rz


def place_blocks(blocks, hs, x0, z0, cell):
    """Set each block on the land (bed elevation hs): its centre's height and its rotation. Returns [N, 15]:
    east, y, north, half length, half height, half width, R (row-major 3x3, columns the block's axes)."""
    n = hs.shape[0]
    out = np.zeros((blocks.shape[0], 15))
    for q, (cx, cz, L, W, H, yaw, tx, tz, bury, _) in enumerate(blocks):
        r = min(max(int(round((cz - z0) / cell)), 0), n - 1)
        c = min(max(int(round((cx - x0) / cell)), 0), n - 1)
        R = rotation(yaw, tx, tz)
        y = hs[r, c] + H * (0.5 - bury)
        out[q, :6] = (cx, y, cz, L / 2, H / 2, W / 2)
        out[q, 6:] = R.ravel()
    return out


@njit(cache=True)
def raster_blocks(hs, placed, x0, z0, cell):
    """The top of every block on the 1 m grid (a block is a box; its top face a plane). Returns the new land and how far
    each cell's block stands over the land it lies on."""
    n0, n1 = hs.shape
    out = hs.copy()
    over = np.zeros(hs.shape, np.float32)
    for q in range(placed.shape[0]):
        cx, y, cz, hl, hh, hw = placed[q, 0], placed[q, 1], placed[q, 2], placed[q, 3], placed[q, 4], placed[q, 5]
        # the box's axes (columns of R) in (east, up, north)
        ax, ay, az = placed[q, 6], placed[q, 9], placed[q, 12]
        bx, by, bz = placed[q, 7], placed[q, 10], placed[q, 13]
        nx, ny, nz = placed[q, 8], placed[q, 11], placed[q, 14]
        # the top face: centre + hh * the up axis (b); its normal is b
        tx_, ty_, tz_ = cx + hh * bx, y + hh * by, cz + hh * bz
        rad = math.sqrt(hl * hl + hw * hw) + cell
        c0, c1 = int(math.floor((cx - rad - x0) / cell)), int(math.ceil((cx + rad - x0) / cell))
        r0, r1 = int(math.floor((cz - rad - z0) / cell)), int(math.ceil((cz + rad - z0) / cell))
        for r in range(max(r0, 0), min(r1, n0 - 1) + 1):
            for c in range(max(c0, 0), min(c1, n1 - 1) + 1):
                px, pz = x0 + c * cell - cx, z0 + r * cell - cz
                la = px * ax + pz * az
                lw = px * nx + pz * nz
                if abs(la) > hl or abs(lw) > hw:
                    continue
                top = ty_ - (bx * (x0 + c * cell - tx_) + bz * (z0 + r * cell - tz_)) / max(by, 0.3)
                if top > out[r, c]:
                    over[r, c] = max(over[r, c], top - hs[r, c])
                    out[r, c] = top
    return out, over
