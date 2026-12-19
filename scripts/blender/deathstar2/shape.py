# The second Death Star's shape: where its plating is finished and where the
# skeleton shows, the dish, the trench. Pure numpy, seeded: maps.py paints from
# it and build.py builds from it, so the maps and the mesh agree cell for cell.
#
# Frame: glTF's (y up). The hull a sphere of radius R about the origin, its
# poles on y. lat is up from the equator, lon round from +z toward +x
# (dir = (cos lat sin lon, sin lat, cos lat cos lon)). The superlaser's dish
# faces DISH_DIR, the direction galaxy/stationFx.js's DISH.deathstar2 has
# always used, so the war's beam still leaves from it. Equirect UV: u = 0.5 +
# lon / 2pi, v = 0.5 - lat / pi (v down the image, north at the top).
#
# The plating is a grid of CELL-degree cells (NLAT rows from the south pole,
# NLON columns from lon -180). masks() says, per cell:
#   hull    the outer skin is finished here
#   sub     the sub-skin (the terrace under the skin's broken edge) is built
#   gap     neither: the girders and decks show
#   dish    the superlaser's bowl takes the cell
# The unfinished side is a ragged bite on the right of the dish as the films
# show it (lon ~35 to ~205 degrees): its edge stepped course by course, the
# finished plating running into it in horizontal fingers, islands of plate out
# in the open, pits bitten into the finished side, and the equatorial band
# carried across it whole.
import math
import numpy as np

R = 10.0
CELL = 0.75
NLAT = int(180 / CELL)
NLON = int(360 / CELL)
_d = np.array([-0.006, 0.6, 0.8])
DISH_DIR = _d / np.linalg.norm(_d)
DISH_RHO = 0.235  # the bowl's angular radius (radians): 2.33 units across its rim plane on a hull of 10
DISH_LIP = math.radians(1.1)  # the raised rim round it
TRENCH_HALF = math.radians(0.45)  # the equatorial trench's half-width (0.157 units wide)
TRENCH_DEPTH = 0.13
SKIN = 0.10  # the finished plating's thickness
SUB = (SKIN, SKIN + 0.06)  # the sub-skin's top and bottom, down from R
GIRDER = (0.17, 0.27)  # the outer lattice's top and bottom, down from R
FRAME = (0.12, 0.80)  # the main frames' top and bottom, down from R
CORE_WALL = 7.0  # the decks' inner end, the lit wall that closes them
DECK_STEP = 0.22  # one storey
SHAFT_DIR = None  # set below: the reactor shaft's way in
SHAFT_R = 0.55
REACTOR_R = 1.35


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def dir_of(lat, lon):
    """lat, lon in radians (arrays) -> unit vectors (..., 3)."""
    cl = np.cos(lat)
    return np.stack([cl * np.sin(lon), np.sin(lat), cl * np.cos(lon)], axis=-1)


def latlon(v):
    v = unit(v)
    return np.arcsin(np.clip(v[..., 1], -1, 1)), np.arctan2(v[..., 0], v[..., 2])


SHAFT_DIR = dir_of(math.radians(-12.0), math.radians(96.0))


def dish_frame():
    """Two unit vectors across the dish (e1 east-ish, e2 north-ish) and its axis."""
    d = DISH_DIR
    e1 = unit(np.cross([0.0, 1.0, 0.0], d))
    e2 = np.cross(d, e1)
    return e1, e2, d


def cell_centres():
    lat = np.radians(-90 + CELL * (np.arange(NLAT) + 0.5))
    lon = np.radians(-180 + CELL * (np.arange(NLON) + 0.5))
    return lat, lon


def _interp(x, xs, ys):
    return np.interp(x, xs, ys)


def _courses(rng, n, lo, hi, spread, clip):
    """Runs of lo..hi cells, each with its own offset (degrees): the fingers."""
    out = np.zeros(n)
    i = 0
    while i < n:
        k = int(rng.integers(lo, hi + 1))
        out[i:i + k] = np.clip(rng.normal(0, spread), -clip, clip)
        i += k
    return out


def _dilate(m, steps):
    """Chessboard dilation of a boolean grid (lon wraps)."""
    out = m.copy()
    for _ in range(steps):
        g = out.copy()
        g[1:, :] |= out[:-1, :]
        g[:-1, :] |= out[1:, :]
        g |= np.roll(out, 1, axis=1) | np.roll(out, -1, axis=1)
        out = g
    return out


def distance_cells(m, limit=40):
    """Cells to the nearest True cell (chessboard, capped at limit)."""
    d = np.full(m.shape, limit, dtype=np.int32)
    cur = m.copy()
    d[cur] = 0
    for k in range(1, limit):
        nxt = _dilate(cur, 1)
        d[nxt & ~cur] = k
        cur = nxt
        if cur.all():
            break
    return d


def masks(seed=1983):
    rng = np.random.default_rng(seed)
    lat, lon = cell_centres()
    LAT = np.degrees(lat)[:, None] * np.ones((1, NLON))
    LON = np.degrees(lon)[None, :] * np.ones((NLAT, 1))
    L = np.mod(LON, 360.0)  # 0..360, the bite is contiguous in it

    # the bite's edges: left (toward the dish), right (round the back), top, bottom
    lat_k = [-90, -72, -58, -44, -30, -16, -4, 6, 18, 32, 46, 58, 70, 90]
    left_k = [70, 62, 38, 26, 30, 40, 50, 47, 52, 58, 64, 74, 92, 92]
    right_k = [170, 172, 186, 198, 204, 202, 196, 192, 186, 180, 172, 160, 150, 150]
    # each course of plating (1 to 4 rows) stops at its own longitude: the
    # fingers, stepped and sharp, never a noise
    left = _interp(LAT, lat_k, left_k) + _courses(rng, NLAT, 1, 4, 9.0, 24.0)[:, None]
    right = _interp(LAT, lat_k, right_k) + _courses(rng, NLAT, 1, 4, 6.0, 14.0)[:, None]
    lon_k = [0, 40, 70, 100, 130, 160, 190, 220, 360]
    top_k = [62, 62, 60, 64, 61, 57, 54, 55, 55]
    bot_k = [-70, -70, -66, -62, -66, -70, -64, -66, -66]
    top = _interp(L, lon_k, top_k) + _courses(rng, NLON, 2, 7, 3.5, 8.0)[None, :]
    bot = _interp(L, lon_k, bot_k) + _courses(rng, NLON, 2, 7, 3.5, 8.0)[None, :]
    gap = (L > left) & (L < right) & (LAT < top) & (LAT > bot)
    # the equatorial band carried across the bite whole
    gap &= np.abs(LAT) > 1.6

    edge_d = distance_cells(~gap)
    hull = ~gap
    # strips of plating laid out in the open, along the courses, most near the edge
    islands = np.zeros_like(gap)
    tries = 0
    while islands.sum() < 0.06 * gap.sum() and tries < 6000:
        tries += 1
        i = int(rng.integers(0, NLAT))
        j = int(rng.integers(0, NLON))
        if not gap[i, j] or rng.random() > math.exp(-edge_d[i, j] / 7.0):
            continue
        h = int(rng.integers(1, 4))
        w = int(rng.integers(3, 17))
        islands[i:min(NLAT, i + h), np.arange(j, j + w) % NLON] = True
    islands &= gap
    hull |= islands
    # bites taken out of the finished side's edge, a course wide
    near = (~gap) & (distance_cells(gap) <= 3)
    pits = np.zeros_like(gap)
    for _ in range(160):
        i = int(rng.integers(0, NLAT))
        j = int(rng.integers(0, NLON))
        if not near[i, j]:
            continue
        h = int(rng.integers(1, 3))
        w = int(rng.integers(2, 9))
        pits[i:min(NLAT, i + h), np.arange(j - w, j + 1) % NLON] = True
    pits &= np.abs(LAT) > 1.6
    hull &= ~pits

    # the sub-skin: a terrace under the skin's broken edge, its courses its own
    open_ = ~hull
    to_hull = distance_cells(hull, 12)
    reach = 1 + np.abs(_courses(rng, NLAT, 1, 4, 3.5, 7.0))[:, None].astype(int)
    sub = open_ & (to_hull <= reach)
    sub_strips = np.zeros_like(gap)
    for _ in range(260):
        i = int(rng.integers(0, NLAT))
        j = int(rng.integers(0, NLON))
        if not open_[i, j]:
            continue
        sub_strips[i:min(NLAT, i + int(rng.integers(1, 3))), np.arange(j, j + int(rng.integers(2, 9))) % NLON] = True
    sub |= sub_strips & open_

    # the dish's bowl and lip take their cells out of everything
    v = dir_of(np.radians(LAT), np.radians(LON))
    ang = np.arccos(np.clip(v @ DISH_DIR, -1, 1))
    dish = ang < DISH_RHO + DISH_LIP + math.radians(CELL * 0.75)
    hull &= ~dish
    sub &= ~dish
    gap = ~hull & ~dish
    return {
        'hull': hull,
        'sub': sub & gap,
        'gap': gap,
        'dish': dish,
        'bite': (L > left) & (L < right) & (LAT < top) & (LAT > bot),
        'lat': LAT,
        'lon': LON,
    }


def coarsen(m, k):
    """A k-times coarser grid: a cell is set where most of its k x k cells are."""
    a = m.reshape(NLAT // k, k, NLON // k, k).mean(axis=(1, 3))
    return a >= 0.5


if __name__ == '__main__':
    import time
    t = time.time()
    m = masks()
    print({k: int(v.sum()) for k, v in m.items() if v.dtype == bool}, f'{time.time() - t:.2f}s')
