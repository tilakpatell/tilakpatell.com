"""Tatooine's ground at any cell size, from a coarser parent and a map of areas, by a recipe per area.

    python landform.py window --lat LAT --lon LON --size-km S --cell M --out DIR [--map planet/map/v002]
                              [--tile-folder DIR]
    python landform.py sheet --out DIR [--map planet/map/v002]

One engine makes the whole planet at 250 m (map v003), the horizon at 125 m and a place at 4 m or 1 m. Every
number is the recipe's (recipes/tatooine/planet.json, "areas"); this file holds none of its own.

The areas. Map v002's provinces and the named areas in the recipe's places give each sample one of seven
areas: erg, jundland, mesas, chott, flats, ranges and canyons. The choice is made on a grid of about 1 km
fixed to the cube's face, blurred by about 6 km, and read where it is wanted, so neighbouring windows agree
and one recipe fades into the next.

The levels. A level stands on its parent: the 2 km map for a coarse level, the 250 m level made over a wider
square round the window for a fine one. Each adds detail only at the wavelengths its parent could not hold,
from eight parent cells (16 km over the 2 km map, or two coarse cells over the 250 m level) down to two of
its own cells. The detail is noise read at the sample's place on the sphere, octave by octave, so windows
that overlap give the same detail where they overlap, and a finer level adds to a coarser one.

The recipes, one per area:
  rock (jundland, mesas, canyons)  the land lane's method (scripts/houdini/tatooine/layout.py): a column of
      beds, hard cliff formers over soft slope formers; channels from drainage (D8) with a head area; floors
      the filled ground less a depth growing with the drained area, never rising downstream; and every point
      as high as the column lets a wall climb in its run from the floor of least run. The run is stretched
      by uneven rock, less half the channel's width and less the distance the walls have retreated. Hard
      beds stand as cliffs, soft ones as slopes, so walls step bed by bed and mesas and buttes stand where
      the runs from several channels meet. Mesas retreat far (wide floors), canyons hardly at all (narrow
      deep slots). Soft beds carry V gullies. A fine level reads the coarse level's least run, sharpens the
      walls at its own cell and cuts its own small heads, never below the coarse floor.
  erg      Werner's slab model (1995) on a grid turned to the sand-moving wind: draa at coarse cells,
           and dunes on the draa at fine cells, their slip faces downwind.
  chott    the basin's floor at a low percentile of the parent's height: everything within a metre and a
           half of it becomes the pan, flat to centimetres, so the shore is the ground's contour; a damp
           margin round it; salt crust polygons at a few metres.
  flats    gentle relief, fans as cones where channels leave steep ground, shallow wadis, braided close up.
  ranges   ridged noise scaled by the parent's relief, cut by stream-power incision.
Then loose material steeper than the repose slides (thermal talus) except on hard beds, and the ground is
written as the land lane's eleven masks (rock, talus, gravel, pavement, varnish, sand, silt, deposit, fresh,
salt, ledge), from slope, beds, drainage and the area.

A window is a square on the land lane's chart about its centre (azimuthal equidistant, x east, y north),
corner-aligned: n = size / cell + 1 samples, row 0 its south edge. --tile-folder writes it as the land
lane's tile folder (row 0 north, one .npy a field, meta.json), which the wear and placement lanes read.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import causes  # noqa: E402
import cube  # noqa: E402
import noise  # noqa: E402
import places  # noqa: E402
from backdrop import GROUND, SWATCH, Chart, bilinear, sample_planet  # noqa: E402
from near import werner  # noqa: E402

T0 = time.time()
HERE = Path(__file__).resolve().parent
RECIPE = HERE.parent / "recipes" / "tatooine" / "planet.json"
MASTER = Path("C:/Users/tilak/tatooine-master")
AREAS = ["erg", "jundland", "mesas", "chott", "flats", "ranges", "canyons"]
ERG, JUND, MESA, CHOTT, FLATS, RANGES, CANY = range(7)
ROCK = (JUND, MESA, CANY)


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------- the map
class Map:
    """Map v002 (or later): the 2 km heights and masks, and the 2 km drainage it was made from."""

    def __init__(self, map_dir):
        d = Path(map_dir)
        if not d.is_absolute() and not d.exists():
            d = MASTER / d
        self.dir = d
        self.H = np.load(d / "planet" / "height.npy", mmap_mode="r")
        self.M = np.load(d / "planet" / "masks.npy", mmap_mode="r")
        meta = json.loads((d / "meta.json").read_text())
        self.wind_step = meta["masks"]["windStepMS"]
        fp = d.parent.parent / "work" / "r4096h" / "flow.npy"
        if not fp.exists():
            fp = MASTER / "planet" / "work" / "r4096h" / "flow.npy"
        self.flow = np.load(fp, mmap_mode="r") if fp.exists() else None
        self._cut = {}

    def nearest(self, F, d, ch=None):
        N = F.shape[1]
        f, s, t = cube.face_of(d)
        i = np.clip(np.floor((s + 1) * 0.5 * N).astype(np.int64), 0, N - 1)
        j = np.clip(np.floor((t + 1) * 0.5 * N).astype(np.int64), 0, N - 1)
        return F[f, j, i] if ch is None else F[f, j, i, ch]

    def flow_cut(self, share):
        """The log flow above which a bedded sample is in the top `share` of all bedded samples."""
        if share not in self._cut:
            P = np.asarray(self.M[:, ::4, ::4, 7])
            F = np.asarray(self.flow[:, ::4, ::4])
            self._cut[share] = float(np.percentile(F[P == 3], 100 * (1 - share)))
        return self._cut[share]


def cubic_face(F, d):
    """A field of the cube (6, N, N) at directions d, by cubic splines on a crop round them: bilinear
    leaves facets whose creases the drainage would follow."""
    f, s, t = cube.face_of(d)
    N = F.shape[1]
    fx = (s + 1) * 0.5 * N - 0.5
    fy = (t + 1) * 0.5 * N - 0.5
    out = np.zeros(f.shape, np.float64)
    for face in np.unique(f):
        k = f == face
        x0, x1 = max(int(fx[k].min()) - 4, 0), min(int(fx[k].max()) + 6, N)
        y0, y1 = max(int(fy[k].min()) - 4, 0), min(int(fy[k].max()) + 6, N)
        crop = np.asarray(F[face, y0:y1, x0:x1], np.float64)
        out[k] = ndimage.map_coordinates(crop, [fy[k] - y0, fx[k] - x0], order=3, mode="nearest")
    return out


def chott_floor_at(dirs, mp, recipe):
    """The salt pans' floor: the floorPercentile of the map's salt-pan heights within floorKm, on the map's
    own grid (so every window agrees), smoothed over floorSmoothKm and read at dirs."""
    P = recipe["areas"]["chott"]["numbers"]
    f, s, t = cube.face_of(dirs)
    N = mp.H.shape[1]
    cellm = recipe["body"]["radiusKm"] * 1000.0 * (np.pi / 2) / N
    r = int(round(P["floorKm"] * 1000.0 / cellm / 2))
    sig = P["floorSmoothKm"] * 1000.0 / cellm
    pad = r + int(3 * sig) + 2
    out = np.zeros(f.shape)
    for face in np.unique(f):
        k = f == face
        fx = (s[k] + 1) * 0.5 * N - 0.5
        fy = (t[k] + 1) * 0.5 * N - 0.5
        x0, x1 = max(int(fx.min()) - pad, 0), min(int(fx.max()) + pad + 2, N)
        y0, y1 = max(int(fy.min()) - pad, 0), min(int(fy.max()) + pad + 2, N)
        hh = np.asarray(mp.H[face, y0:y1, x0:x1], np.float64)
        pan = np.asarray(mp.M[face, y0:y1, x0:x1, 7]) == 5
        if not pan.any():
            out[k] = -1e4
            continue
        v = ndimage.percentile_filter(np.where(pan, hh, 1e5), P["floorPercentile"], size=2 * r + 1, mode="nearest")
        ok = v < 1e4
        if not ok.any():
            v = np.where(pan, hh, 1e5)
            ok = pan
        _, (iy, ix) = ndimage.distance_transform_edt(~ok, return_indices=True)
        v = ndimage.gaussian_filter(v[iy, ix], sig, mode="nearest")
        out[k] = ndimage.map_coordinates(v, [fy - y0, fx - x0], order=1, mode="nearest")
    return out


def parent_at(dirs, mp, recipe=None):
    _, m = sample_planet(mp.H, mp.M, dirs)
    out = dict(height=cubic_face(mp.H, dirs).astype(np.float32), masks=m, wind_step=mp.wind_step)
    if recipe is not None:
        out["chott_floor"] = chott_floor_at(dirs, mp, recipe)
    return out


def ellipse_q(d, place, R):
    """How far out of a named area each direction lies: 1 on its edge (geo.in_ellipse, for arrays)."""
    c = cube.dir_of_latlon(place["lat"], place["lon"])
    e, n = cube.east_north(c[None, :])
    cs = np.clip(d @ c, -1, 1)
    th = np.arccos(cs)
    t = d - cs[..., None] * c
    tl = np.maximum(np.linalg.norm(t, axis=-1), 1e-15)
    x = th * R * (t @ e[0]) / tl / 1000.0
    z = th * R * (t @ n[0]) / tl / 1000.0
    a = math.radians(place["area"]["rotDeg"])
    r0, r1 = place["area"]["radiiKm"]
    u = x * math.sin(a) + z * math.cos(a)
    v = x * math.cos(a) - z * math.sin(a)
    return np.sqrt((u / r0) ** 2 + (v / r1) ** 2)


def onehot_at(dirs, mp, recipe, cell):
    """Each sample's area (0..6) on a regular grid of `cell` metres, before blurring."""
    F = recipe["areas"]["fromProvince"]
    R = recipe["body"]["radiusKm"] * 1000.0
    pl = {p["id"]: p for p in places.build(recipe)["places"] if "area" in p}
    prov = mp.nearest(mp.M, dirs, 7)
    ids = np.full(prov.shape, FLATS, np.int8)
    ids[prov == 2] = ERG
    ids[prov == 6] = JUND
    ids[prov == 5] = CHOTT
    ids[prov == 4] = RANGES
    bedded = prov == 3
    q = {k: ellipse_q(dirs, p, R) for k, p in pl.items()}
    rim = (q["great_mesra_plateau"] >= F["mesraRim"][0]) & (q["great_mesra_plateau"] <= F["mesraRim"][1]) & ((prov == 1) | bedded)
    ids[rim] = MESA
    ids[bedded] = MESA
    if mp.flow is not None:
        hi = bedded & (mp.nearest(mp.flow, dirs) >= mp.flow_cut(F["canyonFlowShare"]))
        r = int(round(F["canyonWidenKm"] * 1000.0 / cell))
        if r > 0:
            hi = ndimage.binary_dilation(hi, ndimage.generate_binary_structure(2, 1), iterations=r) & bedded
        ids[hi] = CANY
    ids[bedded & (q["jundland_wastes"] <= 1)] = JUND
    ids[bedded & (q["xelric_draw"] <= 1)] = CANY
    ids[(q["great_chott"] <= F["chottInner"]) & ((prov == 5) | (prov == 7))] = CHOTT
    return ids


def areas_at(dirs, map_dir, recipe):
    """(H, W, 7) soft weights of the areas, summing to 1: the one-hot choice on a grid of about 1 km fixed
    to the cube face under the window's centre, blurred, and read bilinear at dirs."""
    mp = map_dir if isinstance(map_dir, Map) else Map(map_dir)
    F = recipe["areas"]["fromProvince"]
    R = recipe["body"]["radiusKm"] * 1000.0
    N = F["helperFaceN"]
    H, W = dirs.shape[:2]
    face = int(np.asarray(cube.face_of(dirs[H // 2, W // 2])[0]))
    n_, u_, v_ = cube.FACES[face]
    dn = dirs @ n_
    s = np.arctan((dirs @ u_) / dn) * 4 / np.pi
    t = np.arctan((dirs @ v_) / dn) * 4 / np.pi
    cellh = R * (np.pi / 2) / N
    sigma = F["blurKm"] * 500.0 / cellh
    pad = int(math.ceil(3 * sigma)) + 3
    fx = (s + 1) * 0.5 * N - 0.5
    fy = (t + 1) * 0.5 * N - 0.5
    i0, i1 = int(np.floor(fx.min())) - pad, int(np.ceil(fx.max())) + pad
    j0, j1 = int(np.floor(fy.min())) - pad, int(np.ceil(fy.max())) + pad
    S, T = np.meshgrid(-1.0 + (2.0 * np.arange(i0, i1 + 1) + 1.0) / N, -1.0 + (2.0 * np.arange(j0, j1 + 1) + 1.0) / N)
    ids = onehot_at(cube.dirs_of(face, S, T), mp, recipe, cellh)
    oh = np.stack([ndimage.gaussian_filter((ids == k).astype(np.float32), sigma, mode="nearest") for k in range(len(AREAS))], -1)
    w = np.clip(bilinear(oh, fy - j0, fx - i0), 0, None)
    return (w / np.maximum(w.sum(-1, keepdims=True), 1e-9)).astype(np.float32)


# ------------------------------------------------------------------------------------- the frames
def chart_grid(lat, lon, size_m, cell, R):
    """A corner-aligned square on the chart about (lat, lon): n = size / cell + 1, row 0 south."""
    n = int(round(size_m / cell)) + 1
    xs = -0.5 * (n - 1) * cell + np.arange(n) * cell
    X, Nn = np.meshgrid(xs, xs)
    chart = Chart(lat, lon, R)
    return chart, chart.dirs(X, Nn), float(xs[0])


def chart_xy(chart, d):
    cs = np.clip(d @ chart.c, -1, 1)
    th = np.arccos(cs)
    t = d - cs[..., None] * chart.c
    tl = np.maximum(np.linalg.norm(t, axis=-1), 1e-15)
    return th * chart.R * (t @ chart.e) / tl, th * chart.R * (t @ chart.n) / tl


def frame(dirs):
    """Unit 3D vectors along the grid's +i (columns) and +j (rows) at its centre, and east and north there."""
    H, W = dirs.shape[:2]
    j, i = H // 2, W // 2
    ai = dirs[j, min(i + 1, W - 1)] - dirs[j, max(i - 1, 0)]
    aj = dirs[min(j + 1, H - 1), i] - dirs[max(j - 1, 0), i]
    e, n = cube.east_north(dirs[j, i][None, :])
    return ai / np.linalg.norm(ai), aj / np.linalg.norm(aj), e[0], n[0]


# ------------------------------------------------------------------------------------- the detail
def band_list(d, kind, items, lam_lo, lam_hi, seed, R):
    """Sum of single octaves (wavelength m, amplitude) whose wavelength lies in [lam_lo, lam_hi)."""
    out = np.zeros(d.shape[0], np.float32)
    for k, (lam, amp) in enumerate(items):
        if not (lam_lo <= lam < lam_hi):
            continue
        s = seed + 7 * k + int(lam) % 9973
        if kind == "ridged":
            v = noise.ridged(d, R / lam, 1, s) - 0.4
        elif kind == "billow":
            v = np.abs(noise.fbm(d, R / lam, 1, s)) - 0.25
        else:
            v = noise.fbm(d, R / lam, 1, s)
        out += np.float32(amp) * v
    return out


def ladder(lam_top, hurst, lam_min=0.5):
    items, lam = [], float(lam_top)
    while lam >= lam_min:
        items.append((lam, (lam / lam_top) ** hurst))
        lam /= 2.0
    return items


# ------------------------------------------------------------------------------------- the column
class Column:
    """The land lane's column of beds, repeated downward: W(z) the run a wall needs to climb to z from the
    column's foot, its inverse, and the hardness and bed at any height."""

    def __init__(self, rc):
        beds = rc["beds"]
        self.top = float(sum(b[0] for b in beds))
        e = np.arange(0.0, self.top + 0.125, 0.25)
        cot = np.empty(e.size)
        hard = np.empty(e.size)
        idx = np.empty(e.size, np.int64)
        z = 0.0
        tops = []
        for k, (t, slope, kh, _) in enumerate(beds):
            m = (e >= z) & (e < z + t)
            u = (e[m] - z) / t
            # a bed's slope eases toward its foot, as debris gathers there
            cot[m] = 1 / math.tan(math.radians(slope)) * (1 if kh > 0.5 else 1.25 - 0.5 * u)
            hard[m] = kh
            idx[m] = k
            z += t
            tops.append(z)
        cot[-1], hard[-1], idx[-1] = cot[0], hard[0], idx[0]
        W = np.concatenate([[0.0], np.cumsum(cot[:-1] * 0.25)])
        cap1 = tops[rc["esplanadeAfterBed"] - 1]
        at = np.searchsorted(e, cap1)
        W[at:] += rc["esplanadeM"] * np.clip((e[at:] - cap1) / 2.0, 0, 1)
        self.e, self.Wt, self.hard_t, self.idx_t = e, W, hard, idx
        self.Wtot = float(W[-1])
        self.beds = beds

    def W(self, z):
        k = np.floor(z / self.top)
        return k * self.Wtot + np.interp(z - k * self.top, self.e, self.Wt)

    def Winv(self, w):
        k = np.floor(w / self.Wtot)
        return k * self.top + np.interp(w - k * self.Wtot, self.Wt, self.e)

    def hard(self, z):
        k = np.floor(z / self.top)
        return np.interp(z - k * self.top, self.e, self.hard_t)

    def bed(self, z):
        k = np.floor(z / self.top)
        i = np.clip(np.round((z - k * self.top) / 0.25).astype(np.int64), 0, self.e.size - 1)
        return self.idx_t[i] + 1


# ------------------------------------------------------------------------------------- the drainage
_GRAPH = {}


def graph(H, W, cell):
    key = (H, W, cell)
    if key not in _GRAPH:
        j, i = np.divmod(np.arange(H * W), W)
        nbr = np.empty((H * W, 8), np.int64)
        dist = np.empty((H * W, 8), np.float32)
        for k, (di, dj) in enumerate([(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)]):
            ii, jj = i + di, j + dj
            ok = (ii >= 0) & (ii < W) & (jj >= 0) & (jj < H)
            nbr[:, k] = np.where(ok, jj * W + ii, -1)
            dist[:, k] = np.where(ok, cell * math.hypot(di, dj), 1e30)
        edge = (i == 0) | (j == 0) | (i == W - 1) | (j == H - 1)
        _GRAPH.clear()
        _GRAPH[key] = (nbr, dist, edge, np.full(H * W, cell * cell, np.float64))
    return _GRAPH[key]


def drain(h, cell):
    """Depressions filled, drained area (m2) by steepest descent, receivers and the order from the top;
    water leaves at the window's edge."""
    H, W = h.shape
    nbr, dist, edge, area = graph(H, W, cell)
    hf = causes.fill(h.ravel().astype(np.float32), nbr, np.float32(1e-3), edge)
    A, rec, _ = causes.flow(hf, nbr, dist, area, edge)
    order = np.argsort(-hf, kind="stable")
    return hf.reshape(H, W), A.reshape(H, W), rec, order


@njit(cache=True)
def _down(floor, rec, order, chan):
    for q in order:
        if not chan[q]:
            continue
        r = rec[q]
        if r >= 0 and floor[r] > floor[q]:
            floor[r] = floor[q]


@njit(parallel=True, cache=True)
def _jfa(sy, sx, U, sy2, sx2, U2, Wb, half, erod, retreat, py, px, cell, step):
    H, W = U.shape
    for j in prange(H):
        for i in range(W):
            bu = U[j, i]
            by = sy[j, i]
            bx = sx[j, i]
            for dj in (-step, 0, step):
                jj = j + dj
                if jj < 0 or jj >= H:
                    continue
                for di in (-step, 0, step):
                    ii = i + di
                    if ii < 0 or ii >= W:
                        continue
                    y = sy[jj, ii]
                    if y < 0:
                        continue
                    x = sx[jj, ii]
                    run = erod[j, i] * cell * math.hypot(j - py[y, x], i - px[y, x]) - half[y, x] - retreat[j, i]
                    if run < 0.0:
                        run = 0.0
                    u = Wb[y, x] + run
                    if u < bu:
                        bu = u
                        by = y
                        bx = x
            U2[j, i] = bu
            sy2[j, i] = by
            sx2[j, i] = bx


@njit(cache=True)
def _lines(chan, A, rec, py, px, wy, wx, passes):
    """Channel samples moved off the D8 grid: each pulled toward the mean of its receiver and its main
    donor (a smooth line, not a staircase), then swung by (wy, wx)."""
    n = chan.size
    W = chan.shape[1]
    donor = np.full(n, -1, np.int64)
    best = np.zeros(n)
    cf = chan.ravel()
    Af = A.ravel()
    for q in range(n):
        r = rec[q]
        if cf[q] and r >= 0 and cf[r] and Af[q] > best[r]:
            best[r] = Af[q]
            donor[r] = q
    y = py.ravel().copy()
    x = px.ravel().copy()
    for it in range(passes):
        y2 = y.copy()
        x2 = x.copy()
        for q in range(n):
            if not cf[q]:
                continue
            r = rec[q]
            dq = donor[q]
            if r >= 0 and cf[r] and dq >= 0:
                y2[q] = 0.5 * y[q] + 0.25 * (y[r] + y[dq])
                x2[q] = 0.5 * x[q] + 0.25 * (x[r] + x[dq])
        y = y2
        x = x2
    for q in range(n):
        if cf[q]:
            y[q] += wy.ravel()[q]
            x[q] += wx.ravel()[q]
    return y.reshape(chan.shape), x.reshape(chan.shape)


def line_pos(chan, A, rec, dirs, cell, rc, seed, R):
    H, W = chan.shape
    py, px = np.mgrid[0:H, 0:W].astype(np.float64)
    d = dirs.reshape(-1, 3)
    lam = max(rc["swingCells"] * cell, rc["swingMinM"])
    amp = max(rc["swingAmp"], rc["swingShare"] * lam / cell)
    wy = (amp * noise.fbm(d, R / lam, 2, seed)).reshape(H, W).astype(np.float64)
    wx = (amp * noise.fbm(d, R / lam, 2, seed + 1)).reshape(H, W).astype(np.float64)
    return _lines(chan, A, rec, py, px, wy, wx, rc["linePasses"])


def least_run(Wb, chan, half, erod, retreat, cell, pos=None):
    """For each sample the least of W(floor) + run over the channel samples (jump flooding): the land lane's
    'runs'. pos: the channel samples' own places (rows, columns), off the grid. Returns U and the source's
    row and column."""
    H, W = Wb.shape
    if pos is None:
        pos = np.mgrid[0:H, 0:W].astype(np.float64)
    sy = np.where(chan, np.arange(H)[:, None], -1).astype(np.int64)
    sx = np.where(chan, np.arange(W)[None, :], -1).astype(np.int64)
    U = np.where(chan, Wb, 1e12)
    sy2, sx2, U2 = sy.copy(), sx.copy(), U.copy()
    step = 1
    while step * 2 < max(H, W):
        step *= 2
    steps = []
    while step >= 1:
        steps.append(step)
        step //= 2
    for st in steps + [2, 1]:
        _jfa(sy, sx, U, sy2, sx2, U2, Wb, half, erod, retreat, pos[0], pos[1], float(cell), st)
        sy, sy2, sx, sx2, U, U2 = sy2, sy, sx2, sx, U2, U
    return U, sy, sx


def carve(hf, A, rec, order, cell, dirs, col, tilt, rc, nums, seed, R, top_level, floor_min=None, lake=None):
    """Channels, their floors and the least run to them (rock areas). None when no channel heads here.
    No channel is cut where the ground was filled more than lakeM: a closed basin fills, it is not cut."""
    a0 = max(nums["a0Km2"] * 1e6, rc["headCells"] * cell * cell)
    chan = A >= a0
    if lake is not None:
        chan &= lake < rc["lakeM"]
    if chan.sum() < 2:
        return None
    depth = np.minimum(nums["d0M"] * (A / a0) ** rc["depthExp"], nums["capM"]) * ss(rc["headTaper"][0], rc["headTaper"][1], A / a0)
    floor = np.where(chan, hf - depth, np.inf)
    if floor_min is not None:
        floor = np.where(chan, np.maximum(floor, floor_min), floor)
    fl = floor.ravel().copy()
    _down(fl, rec, order, chan.ravel())
    floor = fl.reshape(A.shape)
    half = (0.5 * rc["widthM"] * (np.maximum(A, a0) / a0) ** rc["widthExp"]).astype(np.float64)
    erod = nums["runStretch"] * (10 ** (nums["erodSpread"] * noise.fbm(dirs.reshape(-1, 3), R / rc["erodWavelengthM"], 3, seed))).reshape(A.shape).astype(np.float64)
    retreat = np.zeros(A.shape)
    if top_level:
        rag = 10 ** (rc["retreatSpread"] * noise.fbm(dirs.reshape(-1, 3), R / rc["retreatWavelengthM"], 4, seed + 3, 0.6))
        retreat = nums["retreatOfHead"] * math.sqrt(a0) * rag.reshape(A.shape).astype(np.float64)
    Wb = np.where(chan, col.W(np.where(chan, floor, 0) + tilt), 1e12)
    py, px = line_pos(chan, A, rec, dirs, cell, rc, seed + 7, R)
    U, sy, sx = least_run(Wb, chan, half, erod, retreat, cell, (py, px))
    if top_level:
        U = ndimage.gaussian_filter(U, rc["smoothCells"], mode="nearest")
    return dict(U=U, W=Wb[sy, sx], d=cell * np.hypot(np.arange(A.shape[0])[:, None] - py[sy, sx], np.arange(A.shape[1])[None, :] - px[sy, sx]),
                foot=dirs[sy, sx], chan=chan)


def surface(U, Wsrc, top, tilt, col, bite):
    off = U - Wsrc
    U2 = np.maximum(U - ss(0, 60, off) * bite, Wsrc)
    return np.minimum(col.Winv(U2) - tilt, top), off


def gullies(h, hard, off, Wsrc, top, tilt, col, foot, spacings, rc, seed, R):
    """V gullies straight down the soft beds' walls: the noise is read at each wall's foot, so a gully holds
    the whole way up."""
    floor_h = col.Winv(Wsrc) - tilt
    soft = 1 - ss(rc["gullySoftBelow"] - 0.05, rc["gullySoftBelow"] + 0.05, hard)
    wall = (h < top - 1).astype(np.float32)
    f = foot.reshape(-1, 3)
    for k, sp in enumerate(spacings):
        g = noise.ridged(f, R / (2 * sp), 1, seed + 31 * k).reshape(h.shape)
        depth = rc["gullyDepthShare"] * sp * soft * wall * ss(0, sp, off)
        h = h - np.minimum(depth * g * g, 0.5 * np.maximum(h - floor_h, 0))
    return h


# ------------------------------------------------------------------------------------- the sand
def dunes(cover, cell, cw, D, P, wind, seed, sandM):
    """Werner's slab model on a periodic grid of cw metres turned to the wind (columns downwind), started
    from the cover, read back onto the window: the relief over its local mean, about +-1 at its 99th
    percentile."""
    H, W = cover.shape
    wx, wy = wind
    m = int(math.ceil(max(H, W) * cell * math.sqrt(2) / cw / 16) * 16)
    gr, gc = np.meshgrid(np.arange(m), np.arange(m), indexing="ij")
    u = (gc - m / 2 + 0.5) * cw
    v = (gr - m / 2 + 0.5) * cw
    pi_ = np.round((u * wx - v * wy) / cell + (W - 1) / 2).astype(np.int64)
    pj_ = np.round((u * wy + v * wx) / cell + (H - 1) / 2).astype(np.int64)
    inwin = (pi_ >= 0) & (pi_ < W) & (pj_ >= 0) & (pj_ < H)
    sand = np.where(inwin, cover[np.clip(pj_, 0, H - 1), np.clip(pi_, 0, W - 1)], 0.0)
    rng = np.random.default_rng(seed)
    slabs = np.floor(sandM * sand / D["slabM"] + rng.random(sand.shape)).astype(np.int32)
    slope = cw * math.tan(math.radians(P["shadowDeg"])) / D["slabM"]
    repose = max(1, int(cw * math.tan(math.radians(D.get("reposeDeg", P["reposeDeg"]))) / D["slabM"]))
    kmax = int(min(m, P["shadowReachCells"]))
    werner(slabs, int(D["eventsPerCell"] * m * m), D["hopCells"], P["ps"], P["pns"], slope, repose, kmax, seed)
    thick = slabs.astype(np.float32) * D["slabM"]
    jj, ii = np.mgrid[0:H, 0:W]
    X = (ii - (W - 1) / 2) * cell
    Y = (jj - (H - 1) / 2) * cell
    fu = (X * wx + Y * wy) / cw + m / 2 - 0.5
    fv = (-X * wy + Y * wx) / cw + m / 2 - 0.5
    u0 = np.floor(fu).astype(np.int64)
    v0 = np.floor(fv).astype(np.int64)
    au = (fu - u0).astype(np.float32)
    av = (fv - v0).astype(np.float32)
    at = lambda r, c: thick[np.mod(r, m), np.mod(c, m)]
    t = (at(v0, u0) * (1 - au) * (1 - av) + at(v0, u0 + 1) * au * (1 - av) + at(v0 + 1, u0) * (1 - au) * av + at(v0 + 1, u0 + 1) * au * av)
    size = max(3, int(round(D["meanM"] / cell)) | 1)
    rel = t - ndimage.uniform_filter(ndimage.uniform_filter(t, size, mode="reflect"), size, mode="reflect")
    sel = np.abs(rel[cover > 0.3])
    p = np.percentile(sel, 99) if sel.size > 100 else np.abs(rel).max()
    return (rel / max(p, 1e-6)).astype(np.float32)


# ------------------------------------------------------------------------------------- small kernels
@njit(cache=True)
def thermal(h, hard, cell, tan_r, stands, iters):
    """Material steeper than the repose slides to its steepest lower neighbour; hard beds stand."""
    H, W = h.shape
    for it in range(iters):
        for j in range(H):
            for i in range(W):
                if hard[j, i] > stands:
                    continue
                best = 0.0
                bj = j
                bi = i
                for dj in (-1, 0, 1):
                    for di in (-1, 0, 1):
                        if dj == 0 and di == 0:
                            continue
                        jj = j + dj
                        ii = i + di
                        if jj < 0 or ii < 0 or jj >= H or ii >= W:
                            continue
                        ex = h[j, i] - h[jj, ii] - tan_r * cell * math.sqrt(dj * dj + di * di)
                        if ex > best:
                            best = ex
                            bj = jj
                            bi = ii
                if best > 0.0:
                    m = 0.45 * best
                    h[j, i] -= m
                    h[bj, bi] += m
    return h


@njit(parallel=True, cache=True)
def crust(d, R, size, seed):
    """F2 - F1 of cellular noise at world points (size metres a cell): 0 on the polygons' ridges."""
    n = d.shape[0]
    out = np.empty(n, np.float32)
    for k in prange(n):
        x = d[k, 0] * R / size
        y = d[k, 1] * R / size
        z = d[k, 2] * R / size
        xi = int(np.floor(x))
        yi = int(np.floor(y))
        zi = int(np.floor(z))
        f1 = 1e9
        f2 = 1e9
        for dz in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    hh = noise._hash(xi + dx, yi + dy, zi + dz, seed)
                    px = xi + dx + (hh & 1023) / 1023.0
                    py = yi + dy + ((hh >> 10) & 1023) / 1023.0
                    pz = zi + dz + ((hh >> 20) & 1023) / 1023.0
                    q = math.sqrt((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2)
                    if q < f1:
                        f2 = f1
                        f1 = q
                    elif q < f2:
                        f2 = q
        out[k] = f2 - f1
    return out


@njit(parallel=True, cache=True)
def cones(H, W, cell, ay, ax, ah, al, tanf):
    out = np.full((H, W), -1e9, np.float32)
    for j in prange(H):
        for a in range(ay.shape[0]):
            dy = (j - ay[a]) * cell
            if abs(dy) > al[a]:
                continue
            r = int(math.sqrt(al[a] * al[a] - dy * dy) / cell)
            for i in range(max(0, ax[a] - r), min(W, ax[a] + r + 1)):
                q = math.sqrt(dy * dy + ((i - ax[a]) * cell) ** 2)
                v = ah[a] - tanf * q
                if v > out[j, i]:
                    out[j, i] = v
    return out


@njit(parallel=True, cache=True)
def shelter_of(h, cell, ui, uj, reach, full_deg):
    """0 open to 1 still: the highest ground upwind, as an angle over the sample, full at full_deg."""
    H, W = h.shape
    out = np.zeros((H, W), np.float32)
    tf = math.tan(math.radians(full_deg))
    for j in prange(H):
        for i in range(W):
            best = 0.0
            for k in range(1, reach + 1):
                ii = int(round(i + ui * k))
                jj = int(round(j + uj * k))
                if ii < 0 or jj < 0 or ii >= W or jj >= H:
                    break
                g = (h[jj, ii] - h[j, i]) / (k * cell)
                if g > best:
                    best = g
            out[j, i] = min(best / tf, 1.0)
    return out


# ------------------------------------------------------------------------------------- the engine
def resample(coarse, dirs):
    x, n = chart_xy(coarse["chart"], dirs)
    fx = (x - coarse["x0"]) / coarse["cell"]
    fy = (n - coarse["x0"]) / coarse["cell"]
    out = {}
    for k, v in coarse["aux"].items():
        if isinstance(v, np.ndarray) and v.ndim == 2 and v.shape == coarse["aux"]["height"].shape:
            out[k] = ndimage.map_coordinates(v.astype(np.float64), [fy, fx], order=3, mode="nearest")
        else:
            out[k] = v
    return out


def detail_of(dirs, cell, w, recipe, seed, fine):
    """The level's band of detail: octaves from 8 map cells (or 2 coarse cells, for a fine level) down to
    2 of its own cells, each scaled by the areas' detail."""
    A_ = recipe["areas"]
    lv = A_["levels"]
    R = recipe["body"]["radiusKm"] * 1000.0
    H, W = dirs.shape[:2]
    amp = sum(w[..., k] * A_[AREAS[k]]["numbers"]["detailM"] for k in range(len(AREAS)))
    lam_hi = 2.0 * lv["coarseCellM"] if fine else 1e12
    d = dirs.reshape(-1, 3).astype(np.float64)
    return band_list(d, "fbm", ladder(8.0 * lv["mapCellM"], lv["hurst"]), 2.0 * cell, lam_hi, seed + 11, R).reshape(H, W) * amp


def generate(dirs, cell_m, parent, areas, recipe, seed, coarse=None):
    """The ground at dirs (H, W, 3), a regular grid of cell_m metres. parent: dict(height, masks) at dirs
    (masks as backdrop.sample_planet: rock, sand cover, salt, gravel, dunes, wind e, wind n, province;
    0..1). areas: (H, W, 7) weights. coarse: for a fine level, the 250 m level as returned by generate,
    with its grid ('chart', 'x0', 'cell'). Returns height, ground (H, W, 11), bed, area and aux."""
    A_ = recipe["areas"]
    R = recipe["body"]["radiusKm"] * 1000.0
    lv, rc = A_["levels"], A_["rock"]
    col = Column(A_["column"])
    H, W = dirs.shape[:2]
    d = dirs.reshape(-1, 3).astype(np.float64)
    cell = float(cell_m)
    w = areas.astype(np.float64)
    live = [k for k in range(len(AREAS)) if w[..., k].max() > 1e-3]
    m = parent["masks"]
    cover = np.clip(np.maximum(m[..., 1], m[..., 4]), 0, 1).astype(np.float64)
    fine = coarse is not None
    lam_hi = 2.0 * lv["coarseCellM"] if fine else 1e12
    lam_lo = 2.0 * cell
    detail = detail_of(dirs, cell, w, recipe, seed, fine)
    bite = band_list(d, "billow", rc["bite"], lam_lo, lam_hi, seed + 21, R).reshape(H, W).astype(np.float64)
    rough = band_list(d, "fbm", [(lam, rc["routeM"] * a) for lam, a in ladder(rc["routeWavelengthM"], rc["routeHurst"])],
                      lam_lo, 1e12, seed + 5, R).reshape(H, W).astype(np.float64)
    ai, aj, east, north = frame(dirs)
    if fine:
        C = resample(coarse, dirs)
        base = C["height"] + detail
        top = C["top"] + detail
        tilt, relief = C["tilt"], C["relief"]
    else:
        base = parent["height"].astype(np.float64) + detail
        top = base.copy()
        cl = A_["column"]
        tilt = (col.top - ndimage.gaussian_filter(top, cl["layKm"] * 1000.0 / cell, mode="nearest")
                + cl["tiltM"] * noise.fbm(d, R / cl["tiltWavelengthM"], 2, seed + 17).reshape(H, W))
        rn = A_["ranges"]["numbers"]
        size = max(3, int(rn["reliefKm"] * 1000.0 / cell))
        ph = parent["height"].astype(np.float64)
        relief = np.clip(ndimage.maximum_filter(ph, size, mode="nearest") - ndimage.minimum_filter(ph, size, mode="nearest"), *rn["reliefM"])
    hk = {}
    hardk = {}
    offk = {}
    aux = dict(top=top, tilt=tilt, relief=relief)
    info = dict(pan=np.zeros((H, W)), margin=np.zeros((H, W)), interdune=np.zeros((H, W)), fan=np.zeros((H, W)),
                wadi=np.zeros((H, W)), thread=np.zeros((H, W)))

    # rock: jundland, mesas, canyons --------------------------------------------------------------------
    rock_live = [k for k in ROCK if k in live]
    if rock_live:
        runs = {}
        if not fine:
            hf, Aa, rec, order = drain(top + rough, cell)
            hf = hf - rough
            for k in rock_live:
                runs[k] = carve(hf, Aa, rec, order, cell, dirs, col, tilt, rc, A_[AREAS[k]]["numbers"], seed + 40 + k, R, True, lake=hf - top)
        else:
            for k in rock_live:
                if f"U{k}" in C:
                    U = C[f"U{k}"]
                    gy, gx = np.gradient(U, cell)
                    g3 = gx[..., None] * ai + gy[..., None] * aj
                    g3 /= np.maximum(np.linalg.norm(g3, axis=-1, keepdims=True), 1e-12)
                    foot = dirs - (C[f"D{k}"] / R)[..., None] * g3
                    foot /= np.linalg.norm(foot, axis=-1, keepdims=True)
                    runs[k] = dict(U=U, W=C[f"W{k}"], d=C[f"D{k}"], foot=foot)
                else:
                    runs[k] = None
        for k in rock_live:
            r = runs[k]
            if r is None:
                hk[k], offk[k] = top.copy(), np.zeros((H, W))
                continue
            hk[k], offk[k] = surface(r["U"], r["W"], top, tilt, col, bite)
            if not fine:
                aux[f"U{k}"], aux[f"W{k}"], aux[f"D{k}"] = r["U"], r["W"], r["d"]
        if fine:
            pre = sum(w[..., k] * (hk[k] if k in hk else base) for k in range(len(AREAS)))
            hf, Aa, rec, order = drain(pre + rough, cell)
            hf = hf - rough
            for k in rock_live:
                if runs[k] is None:
                    continue
                floor_c = col.Winv(runs[k]["W"]) - tilt
                r2 = carve(hf, Aa, rec, order, cell, dirs, col, tilt, rc, A_[AREAS[k]]["numbers"], seed + 50 + k, R, False, floor_min=floor_c, lake=hf - pre)
                if r2 is not None:
                    h2, _ = surface(r2["U"], r2["W"], hk[k], tilt, col, 0.0)
                    hk[k] = np.minimum(hk[k], h2)
        for k in rock_live:
            r = runs[k]
            hardk[k] = col.hard(hk[k] + tilt)
            if r is None:
                continue
            nm = A_[AREAS[k]]["numbers"]
            sp = [x for x in [max(cell * nm["gullyCells"], nm["gullyMinM"])] if x <= rc["gullyMaxSpacingM"]]
            hk[k] = gullies(hk[k], hardk[k], offk[k], r["W"], top, tilt, col, r["foot"], sp, rc, seed + 60 + k, R)
        log(f"rock: {', '.join(AREAS[k] for k in rock_live)}")

    # erg ------------------------------------------------------------------------------------------
    if ERG in live and (w[..., ERG] > 0.05).mean() > 0.01:
        P = A_["erg"]["numbers"]
        b = math.radians(P["towardDeg"])
        w3 = math.sin(b) * east + math.cos(b) * north
        wind = np.array([w3 @ ai, w3 @ aj])
        wind /= np.linalg.norm(wind)
        if fine:
            D = P["dunes"]
            rel = dunes(cover, cell, max(2 * cell, D["minCellM"]), D, P, wind, seed + 71, P["draa"]["sandM"] * D["slabM"] / P["draa"]["slabM"])
            hk[ERG] = base + 0.5 * rel * (D["crestM"][0] + (D["crestM"][1] - D["crestM"][0]) * ss(0.3, 1.0, cover)) * ss(0.05, 0.3, cover)
            info["interdune"] = ss(0.3, 1, cover) * (rel < -0.5 + P["interdune"]["belowCrestShare"])
        elif cell >= P["draa"]["fromCellM"]:
            D = P["draa"]
            rel = dunes(cover, cell, cell, D, P, wind, seed + 73, D["sandM"])
            crest = D["crestM"][0] + (D["crestM"][1] - D["crestM"][0]) * ss(0.3, 1.0, cover)
            hk[ERG] = top + 0.5 * rel * crest * ss(0.05, 0.3, cover)
            info["interdune"] = ss(0.3, 1, cover) * (rel < -0.5 + P["interdune"]["belowCrestShare"])
        log("erg: Werner done")

    # chott ----------------------------------------------------------------------------------------
    if CHOTT in live:
        P = A_["chott"]["numbers"]
        if "chott_floor" in parent and (parent["chott_floor"] > -1e3).all():
            floor = parent["chott_floor"].astype(np.float64)
        else:
            inside = w[..., CHOTT] > 0.5
            if not inside.any():
                inside = w[..., CHOTT] > 0.1
            floor = float(np.percentile(parent["height"][inside], P["floorPercentile"])) if inside.any() else float(top.min())
        aux["chott_floor"] = floor
        g = base - floor
        e = np.maximum(g - P["shoreM"], 0)
        hc = floor + P["floorNoiseM"] * noise.fbm(d, R / 200.0, 3, seed + 81).reshape(H, W) + e + P["shoreM"] * ss(0, 3 * P["shoreM"], e)
        if cell <= P["crust"]["belowCellM"]:
            cr = P["crust"]
            f21 = crust(d, R, 0.5 * (cr["cellM"][0] + cr["cellM"][1]), seed + 83).reshape(H, W)
            rh = cr["ridgeM"][0] + (cr["ridgeM"][1] - cr["ridgeM"][0]) * (0.5 + 0.5 * noise.fbm(d, R / 30.0, 2, seed + 85).reshape(H, W))
            hc = hc + rh * (1 - ss(0.0, 0.12, f21)) * (g < P["shoreM"])
        hk[CHOTT] = hc
        pan = (g < P["shoreM"]).astype(np.float64)
        info["pan"] = pan * ss(0.3, 0.6, w[..., CHOTT])
        mk = A_["ground"]["chottMarginKm"]
        if pan.any():
            dist = ndimage.distance_transform_edt(pan < 0.5) * cell
            info["margin"] = (1 - ss(mk[0] * 1000, mk[1] * 1000, dist)) * (pan < 0.5) * ss(0.05, 0.3, w[..., CHOTT])

    # ranges ---------------------------------------------------------------------------------------
    if RANGES in live:
        P = A_["ranges"]["numbers"]
        lad = ladder(P["ridgeWavelengthM"], lv["hurst"])
        norm = sum(a for lam, a in lad if lam >= 2.0 * lv["coarseCellM"])
        ridge = band_list(d, "ridged", lad, lam_lo, lam_hi, seed + 91, R).reshape(H, W) / norm
        hr = (base if fine else top) + P["ridgeShare"] * relief * ridge
        if not fine:
            I = P["incise"]
            nbr, dist, edge, area = graph(H, W, cell)
            hflat = hr.ravel().astype(np.float32)
            floor_rock = (hflat - I["maxCutM"]).astype(np.float32)
            for _ in range(I["passes"]):
                hfi = causes.fill(hflat, nbr, np.float32(1e-3), edge)
                Ai, reci, _ = causes.flow(hfi, nbr, dist, area, edge)
                drec = np.where(reci >= 0, np.take_along_axis(dist, np.argmax(nbr == reci[:, None], axis=1)[:, None], 1)[:, 0], 1.0)
                hflat = causes.incise_step(hflat, hfi, Ai, reci, drec.astype(np.float32), I["K"], I["m"], I["n"], I["dt"], floor_rock)
            hr = hflat.reshape(H, W).astype(np.float64)
        hk[RANGES] = hr
        hardk[RANGES] = np.full((H, W), 0.3)

    # blend, then fans and wadis -------------------------------------------------------------------
    h = sum(w[..., k] * (hk[k] if k in hk else base) for k in range(len(AREAS)))
    P = A_["flats"]["numbers"]
    hf, Aa, rec, order = drain(h + rough, cell)
    hf = hf - rough
    if not fine:
        F = P["fan"]
        G = np.hypot(*np.gradient(ndimage.gaussian_filter(h, max(1.0, 1000.0 / cell / 2)), cell))
        ts = math.tan(math.radians(F["steepDeg"]))
        rf = rec.copy()
        rf[rf < 0] = np.arange(rf.size)[rf < 0]
        apex = (Aa.ravel() >= F["headKm2"] * 1e6) & (G.ravel() > ts) & (G.ravel()[rf] <= ts)
        q = np.nonzero(apex)[0]
        q = q[np.argsort(-Aa.ravel()[q])][: F["most"]]
        if q.size:
            ay, ax = np.divmod(q, W)
            al = np.minimum(F["lengthM"] * (Aa.ravel()[q] / 1e6) ** F["lengthExp"], F["maxLengthM"])
            fh = cones(H, W, cell, ay.astype(np.int64), ax.astype(np.int64), hf.ravel()[q].astype(np.float64), al.astype(np.float64), math.tan(math.radians(F["slopeDeg"])))
            fill = np.clip(fh - h, 0, F["maxFillM"]) * (w[..., FLATS] + w[..., RANGES] + 0.5 * w[..., MESA])
            h = h + fill
            info["fan"] = ss(0.5, 3.0, fill)
            hf, Aa, rec, order = drain(h + rough, cell)
    Wd = P["wadi"]
    head = Wd["headKm2"]["fine" if cell < lv["fineBelowM"] else "coarse"] * 1e6
    chan = Aa >= head
    if chan.any() and FLATS in live:
        py, px = line_pos(chan, Aa, rec, dirs, cell, rc, seed + 97, R)
        zero = np.zeros((H, W))
        _, iy, ix = least_run(zero, chan, zero, np.ones((H, W)), zero, cell, (py, px))
        dist = np.hypot(np.arange(H)[:, None] - py[iy, ix], np.arange(W)[None, :] - px[iy, ix])
        Aat = Aa[iy, ix]
        depth = np.clip(Wd["depthM"][0] * (Aat / head) ** 0.25, *Wd["depthM"])
        width = np.clip(Wd["widthM"][0] * (Aat / head) ** 0.4, *Wd["widthM"])
        prof = 1 - ss(0.5, 1.0, dist * cell / (0.5 * np.maximum(width, 1.5 * cell)))
        cut = depth * prof
        if cell < lv["fineBelowM"]:
            th = noise.ridged(d, R / Wd["braidWavelengthM"], 2, seed + 95).reshape(H, W) ** 3
            cut = cut + Wd["braidM"] * th * prof
            info["thread"] = th * prof * w[..., FLATS]
        h = h - cut * w[..., FLATS]
        info["wadi"] = prof * w[..., FLATS] * np.minimum(1, width / np.maximum(width, 1.5 * cell))

    # talus ----------------------------------------------------------------------------------------
    hard = sum(w[..., k] * hardk.get(k, np.zeros((H, W))) for k in range(len(AREAS)))
    T = A_["talus"]
    h = thermal(h.astype(np.float64), hard, cell, math.tan(math.radians(T["reposeDeg"])), T["standsHardness"], T["iterations"])
    hf, Aa, rec, order = drain(h + rough, cell)

    # ground ---------------------------------------------------------------------------------------
    rockw = sum(w[..., k] for k in ROCK)
    off = sum(w[..., k] * offk.get(k, np.zeros((H, W))) for k in ROCK) / np.maximum(rockw, 1e-6)
    info["wall"] = ((off > 0.5) & (h < top - 2)).astype(np.float64) * rockw
    info["floorzone"] = (off <= 0.5) * rockw
    info["hard"] = hard
    info["rockw"] = rockw
    ground, slope = ground_masks(h, cell, w, m, info, Aa, A_, d, seed, R, fine)
    bed = np.where(rockw > 0.5, col.bed(h + tilt), 0).astype(np.uint8)
    aux["height"] = h
    return dict(height=h.astype(np.float32), ground=ground, bed=bed, area=np.argmax(w, -1).astype(np.uint8),
                aux=aux, slope=slope, drained=Aa, cell=cell)


def ground_masks(h, cell, w, m, info, Aa, A_, d, seed, R, fine):
    G = A_["ground"]
    gy, gx = np.gradient(h, cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    lc = np.array(G["rockDegAt"], np.float64)
    thr = float(np.interp(math.log(cell), np.log(lc[:, 0]), lc[:, 1]))
    hard, rockw = info["hard"], info["rockw"]
    ishard = ss(0.45, 0.6, hard) * ss(0.3, 0.6, rockw)
    salt = np.clip(info["pan"], 0, 1)
    cover, dn = np.clip(m[..., 1], 0, 1), np.clip(m[..., 4], 0, 1)
    sand = np.clip(np.maximum(np.maximum(cover, 0.9 * dn), w[..., ERG] * ss(0.2, 0.6, cover)), 0, 1) * (1 - salt)
    sand = sand * (1 - 0.6 * info["interdune"]) * (1 - (1 - A_["rock"]["sandOnRock"]) * np.clip(rockw - info["floorzone"], 0, 1))
    sand = sand * (1 - 0.8 * w[..., RANGES] * ss(5, 15, slope))
    hl = G["hardRockLessDeg"]
    rock = np.maximum(ss(thr - 4, thr + 4, slope), ishard * ss(thr - hl - 4, thr - hl + 2, slope))
    rock = np.clip(np.maximum(rock, 0.5 * info["wall"] * ishard), 0, 1) * (1 - sand) * (1 - salt)
    ledge = np.clip(ishard * (1 - ss(thr - 6, thr, slope)) * info["wall"], 0, 1)
    nt = G["talusReachCells"][1] if cell <= 10 else (2 if cell <= 100 else G["talusReachCells"][0])
    dil = ndimage.maximum_filter(rock, 2 * nt + 1)
    rh = ndimage.uniform_filter(h * rock, 2 * nt + 1) / np.maximum(ndimage.uniform_filter(rock, 2 * nt + 1), 1e-6)
    talus = np.clip(dil - rock, 0, 1) * (h <= rh)
    talus = np.clip(talus + 0.5 * ss(0.6 * thr, thr, slope) * (1 - rock) * rockw, 0, 1) * (1 - sand) * (1 - salt)
    a = G["channelKm2"]["fine" if fine else "coarse"] * 1e6
    la = np.log10(np.maximum(Aa, 1))
    chanf = ss(math.log10(a), math.log10(a) + 1, la) * np.clip(20.0 * (np.maximum(Aa, 1) / 1e6) ** 0.4 / cell, 0.15, 1)
    flat = 1 - ss(2, 8, slope)
    deposit = np.clip(np.maximum(np.maximum(chanf * flat, info["fan"]), info["wadi"]), 0, 1) * (1 - salt) * (1 - rock)
    fresh = np.clip(info["thread"] + 0.5 * chanf * ss(math.log10(a) + 1, math.log10(a) + 2, la), 0, 1) * (1 - salt) * (1 - 0.6 * sand) * (1 - rock)
    silt = np.clip(info["margin"] + 0.4 * deposit * flat, 0, 1) * (1 - sand) * (1 - salt)
    free = (1 - rock) * (1 - sand) * (1 - salt)
    pg = np.clip(m[..., 3], 0, 1)
    gravel = np.clip(free * np.clip(0.3 + 0.4 * pg + 0.3 * (w[..., FLATS] + info["floorzone"]) - 0.3 * deposit, 0, 1)
                     + info["interdune"] * A_["erg"]["numbers"]["interdune"]["gravel"], 0, 1)
    pavement = np.clip(free * flat * (1 - chanf) * (1 - talus) * np.clip(0.2 + 0.4 * pg + 0.3 * w[..., FLATS] + 0.3 * info["floorzone"], 0, 1)
                       + info["interdune"] * A_["erg"]["numbers"]["interdune"]["pavement"], 0, 1)
    vn = 0.5 + 0.5 * noise.fbm(d, R / max(40 * cell, 200.0), 2, seed + 99).reshape(h.shape)
    varnish = np.clip(pavement * (0.6 + 0.3 * vn) + 0.5 * rock * (1 - fresh), 0, 1)
    out = dict(rock=rock, talus=talus, gravel=gravel, pavement=pavement, varnish=varnish, sand=sand * (1 - rock), silt=silt,
               deposit=deposit, fresh=fresh, salt=salt, ledge=ledge)
    return np.stack([np.clip(out[g], 0, 1).astype(np.float32) for g in GROUND], -1), slope.astype(np.float32)


# ------------------------------------------------------------------------------------- windows
def load_recipe(path=None):
    return json.loads(Path(path or RECIPE).read_text(encoding="utf-8"))


def make_window(lat, lon, size_km, cell, mp, recipe, seed=None):
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"] if seed is None else seed
    lv = recipe["areas"]["levels"]
    coarse = None
    if cell < lv["fineBelowM"]:
        cc = lv["coarseCellM"]
        csize = max(size_km * 1000.0 + 4000.0, lv["contextKm"] * 1000.0)
        cch, cd, cx0 = chart_grid(lat, lon, math.ceil(csize / cc) * cc, cc, R)
        log(f"coarse context {cd.shape[0]} x {cd.shape[1]} at {cc} m")
        cres = generate(cd, cc, parent_at(cd, mp, recipe), areas_at(cd, mp, recipe), recipe, seed)
        coarse = dict(chart=cch, x0=cx0, cell=cc, aux=cres["aux"])
    chart, dirs, x0 = chart_grid(lat, lon, size_km * 1000.0, cell, R)
    log(f"window {dirs.shape[0]} x {dirs.shape[1]} at {cell} m, {size_km} km, at {lat:.3f} {lon:.3f}")
    parent = parent_at(dirs, mp, recipe)
    areas = areas_at(dirs, mp, recipe)
    res = generate(dirs, cell, parent, areas, recipe, seed, coarse=coarse)
    res.update(chart=chart, x0=x0, areas=areas, parent=parent, lat=lat, lon=lon, radiusM=R)
    return res


def shade(h, cell, el=25.0, az=135.0):
    gy, gx = np.gradient(h.astype(np.float64), cell)
    nrm = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    e, a = math.radians(el), math.radians(az)
    sun = np.array([math.cos(e) * math.sin(a), math.cos(e) * math.cos(a), math.sin(e)])
    return np.clip(nrm @ sun, 0, 1)


def images(res, out, width=1000):
    """preview.png: the ground's colours under a low sun (25 degrees, from the south-east); relief.png: the
    hillshade alone."""
    from PIL import Image
    h, g = res["height"], res["ground"]
    k = max(1, int(math.ceil(h.shape[0] / width)))
    h, g = h[::k, ::k], g[::k, ::k]
    cell = res["cell"] * k
    base = np.full(h.shape + (3,), 150.0, np.float32)
    for name in ["gravel", "pavement", "talus", "rock", "deposit", "fresh", "silt", "sand", "salt"]:
        wv = g[..., GROUND.index(name)][..., None]
        base = base * (1 - wv) + np.array(SWATCH[name], np.float32) * wv
    base *= (1 - 0.3 * g[..., GROUND.index("varnish")])[..., None]
    s = shade(h, cell)
    flat = math.sin(math.radians(25))
    lum = np.clip(s / flat, 0, 2.2) / 2.2
    img = np.clip(base * (0.25 + 1.6 * lum)[..., None], 0, 255)
    Image.fromarray(img[::-1].astype(np.uint8)).save(out / "preview.png")
    Image.fromarray(np.clip(255 * s, 0, 255)[::-1].astype(np.uint8)).save(out / "relief.png")


def write_window(res, out):
    out.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out / "window.npz", height=res["height"], ground=np.clip(np.round(res["ground"] * 255), 0, 255).astype(np.uint8),
                        bed=res["bed"], area=res["area"], cell=res["cell"], x0=res["x0"], lat=res["lat"], lon=res["lon"],
                        ground_names=np.array(GROUND), area_names=np.array(AREAS))
    images(res, out)


def write_tile(folder, fields, x0, z0, cell, tile_name, chart=None, areas=None):
    """The land lane's tile folder (land/region/vNNN/tiles/t_i_k): float32 (n, n) .npy a field, row 0
    north, and meta.json. fields: name -> (n, n) array with row 0 SOUTH (as the windows are), or
    (2, n, n) for wind; they are flipped here."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    files = {}
    n = None
    for k, v in fields.items():
        v = np.asarray(v, np.float32)
        v = v[:, ::-1] if v.ndim == 3 else v[::-1]
        n = v.shape[-1]
        np.save(folder / f"{k}.npy", np.ascontiguousarray(v))
        files[k] = f"{k}.npy"
    meta = dict(tile=tile_name, cell=float(cell), samples=int(n), window=dict(x0=float(x0), z0=float(z0), size=float((n - 1) * cell)),
                rows="row 0 north", files=files)
    if chart is not None:
        meta["chart"] = chart
    if areas is not None:
        meta["areas"] = areas
    (folder / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    return meta


def tile_fields(res, recipe, seed):
    """The full stack of a tile from a window: heights, the eleven masks, flow, bed, shelter, wind, block."""
    h, g, cell = res["height"].astype(np.float64), res["ground"], res["cell"]
    f = {"height": res["height"]}
    for i, name in enumerate(GROUND):
        f[name] = g[..., i]
    la = np.log10(np.maximum(res["drained"], 1))
    f["flow"] = (la - la.min()) / max(la.max() - la.min(), 1e-6)
    f["bed"] = res["bed"].astype(np.float32)
    m, step = res["parent"]["masks"], res["parent"]["wind_step"]
    we = (m[..., 5] * 255 - 128) * step
    wn = (m[..., 6] * 255 - 128) * step
    f["wind"] = np.stack([we, wn])
    ve, vn = float(we.mean()), float(wn.mean())
    sp = math.hypot(ve, vn)
    if sp > 1e-6:
        reach = int(max(8, min(80, 400.0 / cell)))
        f["shelter"] = shelter_of(h, cell, -ve / sp, -vn / sp, reach, 20.0)
    else:
        f["shelter"] = np.zeros_like(h, np.float32)
    block = np.zeros_like(h, np.float32)
    if cell <= 10:
        R = res["radiusM"]
        dd = res["chart"].dirs(*np.meshgrid(res["x0"] + np.arange(h.shape[1]) * cell, res["x0"] + np.arange(h.shape[0]) * cell)).reshape(-1, 3)
        r1 = 0.5 + 0.5 * noise.fbm(dd, R / 6.0, 2, seed + 201).reshape(h.shape)
        r2 = 0.5 + 0.5 * noise.fbm(dd, R / 23.0, 2, seed + 203).reshape(h.shape)
        tal = g[..., GROUND.index("talus")]
        block = np.where(tal * r1 > 0.45, 0.5 + 3.5 * r2, 0).astype(np.float32)
    f["block"] = block
    return f


def stats_of(res):
    h, cell, g = res["height"], res["cell"], res["ground"]
    p5, p95 = (float(v) for v in np.percentile(h, [5, 95]))
    edges = [0, 5, 10, 20, 30, 45, 90]
    hist, _ = np.histogram(res["slope"], bins=edges)
    thr = 1e6 if cell >= 100 else 0.05e6
    km = (res["drained"] >= thr).sum() * cell / 1000.0
    area_km2 = h.size * (cell / 1000.0) ** 2
    return dict(cellM=cell, sizeKm=round((h.shape[0] - 1) * cell / 1000, 2), lat=round(res["lat"], 4), lon=round(res["lon"], 4),
                reliefM=dict(p5=round(p5, 1), p95=round(p95, 1), range=round(p95 - p5, 1)),
                slopeDeg={f"{a}-{b}": round(float(v) / h.size, 4) for a, b, v in zip(edges[:-1], edges[1:], hist)},
                drainageDensityKmPerKm2=round(km / area_km2, 3),
                ground={name: round(float(g[..., i].mean()), 4) for i, name in enumerate(GROUND)},
                areas={a: round(float(res["areas"][..., k].mean()), 4) for k, a in enumerate(AREAS)})


def centres(mp, recipe, lat0=33.6, lon0=8.0, N=1024):
    """For each area, the point nearest (lat0, lon0) whose surroundings (3 samples of a cube grid of about
    8 km, so some 25 km) are over 90% that area; else the most nearly so."""
    R = recipe["body"]["radiusKm"] * 1000.0
    cell = R * (np.pi / 2) / N
    dirs = cube.grid_dirs(N, np.float64)
    ids = np.stack([onehot_at(dirs[f], mp, recipe, cell) for f in range(6)])
    near = dirs.reshape(-1, 3) @ cube.dir_of_latlon(lat0, lon0)
    out = {}
    for k, a in enumerate(AREAS):
        frac = np.stack([ndimage.uniform_filter((ids[f] == k).astype(np.float32), 3) for f in range(6)]).reshape(-1)
        ok = (ids.reshape(-1) == k) & (frac > 0.9)
        q = int(np.argmax(np.where(ok, near, -2))) if ok.any() else int(np.argmax(frac + 1e-3 * near))
        lat, lon = cube.latlon_of_dirs(dirs.reshape(-1, 3)[q])
        out[a] = (float(lat), float(lon), float(frac[q]))
    return out


def feature_centre(res, k, size_km):
    """Where in a 250 m window a 4 km window best shows area k's landform: the nearest sample to the centre
    that is well inside the area and shows it (walls for rock and ranges, the pan's edge for a chott, fans
    and wadis for flats, sand for an erg)."""
    g, w = res["ground"], res["areas"][..., k]
    gi = {n: g[..., i] for i, n in enumerate(GROUND)}
    if k in ROCK or k == RANGES:
        score = ndimage.uniform_filter(gi["rock"] + gi["ledge"], 9) > 0.15
    elif k == CHOTT:
        salt = gi["salt"] > 0.5
        dist = ndimage.distance_transform_edt(salt) * res["cell"]
        score = salt & (dist > 600) & (dist < 1500)
    elif k == FLATS:
        score = ndimage.uniform_filter(gi["deposit"], 5) > 0.3
    else:
        score = gi["sand"] > 0.5
    n = w.shape[0]
    margin = int(size_km * 1000 / res["cell"]) + 2
    inner = np.zeros_like(score)
    inner[margin:n - margin, margin:n - margin] = True
    ok = score & (w > 0.9) & inner
    if not ok.any():
        return res["lat"], res["lon"]
    jj, ii = np.mgrid[0:n, 0:n]
    j, i = np.unravel_index(np.argmin(np.where(ok, np.hypot(jj - n / 2, ii - n / 2), np.inf)), ok.shape)
    x = res["x0"] + i * res["cell"]
    lat, lon = cube.latlon_of_dirs(res["chart"].dirs(x, res["x0"] + j * res["cell"]))
    return float(lat), float(lon)


def sheet(out, map_dir, recipe):
    from PIL import Image, ImageDraw
    out.mkdir(parents=True, exist_ok=True)
    mp = Map(map_dir)
    cs = centres(mp, recipe)
    log("centres:", {k: tuple(round(x, 3) for x in v) for k, v in cs.items()})
    stats = {}
    tile = 480
    lab = 22
    img = Image.new("RGB", (4 * tile, len(AREAS) * (tile + lab)), (20, 20, 24))
    dr = ImageDraw.Draw(img)
    for r, a in enumerate(AREAS):
        lat, lon, frac = cs[a]
        for c, (cell, size) in enumerate(((250.0, 120.0), (4.0, 4.0))):
            name = f"{a}-{int(cell)}m"
            t = time.time()
            res = make_window(lat, lon, size, cell, mp, recipe)
            wd = out / name
            write_window(res, wd)
            st = stats_of(res)
            st["seconds"] = round(time.time() - t, 1)
            st["centreAreaShare25km"] = round(frac, 3)
            stats[name] = st
            log(f"{name}: relief {st['reliefM']['range']} m, {st['seconds']} s")
            for q, png in enumerate(("preview.png", "relief.png")):
                im = Image.open(wd / png).convert("RGB").resize((tile, tile), Image.LANCZOS)
                x, y = (2 * c + q) * tile, r * (tile + lab)
                img.paste(im, (x, y + lab))
                dr.text((x + 4, y + 4), f"{a}  {int(cell)} m  {size:g} km  {png[:-4]}  {lat:.3f} {lon:.3f}", fill=(230, 230, 230))
            if c == 0:
                lat, lon = feature_centre(res, r, 4.0)
    img.save(out / "sheet.png")
    (out / "stats.json").write_text(json.dumps(dict(centres=cs, windows=stats, seconds=round(time.time() - T0, 1)), indent=1), encoding="utf-8")
    log("sheet written")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    w = sub.add_parser("window")
    w.add_argument("--lat", type=float, required=True)
    w.add_argument("--lon", type=float, required=True)
    w.add_argument("--size-km", type=float, required=True)
    w.add_argument("--cell", type=float, required=True)
    w.add_argument("--out", required=True)
    w.add_argument("--map", default="planet/map/v002")
    w.add_argument("--recipe", default=str(RECIPE))
    w.add_argument("--tile-folder")
    s = sub.add_parser("sheet")
    s.add_argument("--out", required=True)
    s.add_argument("--map", default="planet/map/v002")
    s.add_argument("--recipe", default=str(RECIPE))
    a = ap.parse_args()
    recipe = load_recipe(a.recipe)
    if a.cmd == "sheet":
        sheet(Path(a.out), a.map, recipe)
        return
    mp = Map(a.map)
    res = make_window(a.lat, a.lon, a.size_km, a.cell, mp, recipe)
    write_window(res, Path(a.out))
    st = stats_of(res)
    (Path(a.out) / "stats.json").write_text(json.dumps(st, indent=1), encoding="utf-8")
    if a.tile_folder:
        seed = recipe["map"]["seed"]
        f = tile_fields(res, recipe, seed)
        chart = dict(lat=a.lat, lon=a.lon, radiusM=res["radiusM"], map="azimuthal equidistant about the window centre, x east, z north")
        write_tile(a.tile_folder, f, res["x0"], res["x0"], res["cell"], Path(a.tile_folder).name, chart=chart, areas=st["areas"])
        log(f"tile folder written: {a.tile_folder}")
    log("done")


if __name__ == "__main__":
    main()
