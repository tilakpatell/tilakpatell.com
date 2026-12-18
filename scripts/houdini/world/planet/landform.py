"""Tatooine's ground at any cell size, from the 2 km map and a map of areas, by a recipe per area.

    python landform.py window --lat LAT --lon LON --size-km S --cell M --out DIR [--map planet/map/v002]
                              [--tile-folder DIR]
    python landform.py facetile --face F --ti I --tj J --out DIR      one tile of the 250 m planet, the cube's own grid
    python landform.py sheet --out DIR [--map planet/map/v002]

One engine makes the whole planet at 250 m (map v003), the horizon at 125 m and a place at 4 m or 1 m. Every
number is the recipe's (recipes/tatooine/planet.json, "areas"); this file holds none of its own.

The areas. Map v002's provinces and the named areas in the recipe's places give each sample one of seven areas:
erg, jundland, mesas, chott, flats, ranges and canyons, chosen on a grid of about 1 km fixed to the cube's face,
blurred by about 6 km and read where wanted. They fall in three families: bedded rock (jundland, mesas, canyons:
one carving whose numbers are the areas' weighted mean, so one area fades into the next with no ghost), the
ranges, and the soft ground (erg, chott, flats). A family's edge is where its weight, plus a ragged noise, passes
one half: there the rock or the range rises from the plain beside it.

The levels, and why windows agree. Drainage is not local, so everything that drains is made on tiles fixed to the
cube's own grid, each with an apron, and read by blending the tiles round a point under linear tents: a sample's
value depends on where it is, never on the window that asks. Two levels:
  L1  about 250 m (a face of 32768 cells), tiles of 64 km with 16 km aprons, standing on the 2 km map;
  L2  about 31 m (262144 cells), tiles of 4 km with 1.5 km aprons, standing on L1 read at its samples.
A window (any cell, on any chart) reads the finest level coarser than it and adds only what needs no drainage:
the detail octaves the level could not hold, the walls redrawn from the level's runs at the window's own cell
(cliffs stay cliffs), gullies, salt crust, wadis drawn from the level's lines, then talus and the ground masks,
every field read at a place pushed by octaves of noise (warp_dirs: outlines get spurs and alcoves, not arcs),
every one on the window widened by a margin and cut back, so overlapping windows of one chart agree sample for
sample. The dunes too are a function of position (dunefield.erg_relief_at: dunes v001's published tori read
anywhere; erg_relief's procedural stand-in only when none are published).

COARSE CONTEXT. The rule by which anything reads a level (and by which map v003 can publish one):
  grid      per cube face (cube.py: six faces, equi-angular s, t in -1..1), a level of faceN cells a side is
            cell-centred: sample (j, i) sits at s = -1 + (2i + 1)/faceN, t = -1 + (2j + 1)/faceN. A direction's
            continuous index on its own face is fx = (s + 1)/2 * faceN - 0.5, fy = (t + 1)/2 * faceN - 0.5, so
            sample centres fall on integers. The level's nominal cell is R * (pi/2) / faceN (R = 5232.5 km).
              L1  faceN 32768   (about 250.8 m)   tile 256 cells, apron 64, blend 16
              L2  faceN 262144  (about 31.35 m)   tile 128 cells, apron 48, blend 8
            (recipe areas.levels.tiles). A window below fineBelowM (100 m) reads L2, any other reads L1.
  tiles     tile (ti, tj) of a face owns the core i in [ti*T, (ti+1)*T), j in [tj*T, (tj+1)*T) and is made on the
            core plus its apron (P cells each side): its fill, routing, drained area, channels, floors and least runs
            (jump flooding) see that padded grid and nothing else. L1 tiles stand on the 2 km map (map v002, read
            by sample_map and grid_field, every face near a cube edge blended over MAP_EDGE_CELLS, since the map's
            faces disagree at their borders) and the area weights; an L2 tile on L1 read by this same rule at
            its samples. So a tile is a function of (face, ti, tj), the recipe's "areas" and "body", the seed and
            the map, never of who asks; it is cached by those (TILE_CACHE tiles a level, in memory).
  reading   at (fx, fy), every tile whose core widened by B cells contains the point contributes with weight
            tent_x * tent_y: tent_x rises linearly from 0 at ti*T - 0.5 - B to 1 at ti*T - 0.5 + B and falls back
            to 0 over the same band about (ti+1)*T - 0.5 (likewise in y); the values are divided by the weights'
            sum. Inside a tile the sample is read at row fy - (tj*T - P), column fx - (ti*T - P): hs, top, E, U, Ug,
            off, offg, offm, offgm and h as cubic B-splines (stored prefiltered: scipy.ndimage.spline_filter, order
            3, mode nearest; read by map_coordinates order 3, prefilter off), every other field bilinear; off, offg,
            offm and offgm are clipped at 0 after blending. A point is read on every face whose chart, run past the
            face's edge (s = atan(d.u / d.n) 4/pi, beyond 1 off the face), puts it within B of that face: a face-edge
            tile's tent falls to 0 a band B past the edge, over the next face, whose ground its apron already holds, so
            a level blends across a cube edge (and corner) as across any tile edge and never steps there.
  fields    hs soft ground (m), top the plateau, tilt the beds' tilt, relief, cfloor the chott's floor, E the
            ranges' envelope, U / Ug the runs (m of the column's W), off / offg the run above the wall's foot,
            offm / offgm the least run above any channel's floor (continuous, where off jumps between sources),
            fx..fz / gx..gz the way to the source and wx..wz to the nearest wadi line (m, 3D on the tangent
            plane), wla / la log10 of drained area (m2), fan the fans' fill, interdune, h the level's own picture.
  warp      a window reads every field at warp_dirs(dirs, cell): octaves of noise from areas.warp.fromM down to
            cellsAtLeast of its cells, a function of position and cell only.
  windows   finish() is local: every operator in it (detail, gullies' gradient, talus over its iterations, the
            masks' filters) reaches fewer cells than levels.marginCells (48), and a window is made on its grid
            widened by that margin and cut back, so windows on one chart and lattice agree sample for sample.

The recipes:
  bedded rock (jundland, mesas, canyons): the land lane's method (scripts/houdini/tatooine/layout.py): a column
      of beds, hard cliff formers over soft slope formers, the run W(z) a wall needs to climb to height z.
      Channels from a head area by least-cost routing (r.watershed's A*: a priority flood keyed by the unfilled
      ground, so water leaves a hollow over its spill and no channel ends in a pit), each going on downstream while
      in rock; floors the filled ground less a depth growing with the drained area, never rising downstream, never
      below the plain the channel leaves by and never above the ground; the plain beside the rock is a floor
      too. Every point stands where the column lets a wall climb from the floor of least run:
          U = W(floor + pediment) + stretch * max(d - half - retreat, 0)
      d the distance from the channel's smoothed and swung line (measured partly along and across the rock's two
      joint sets, so walls run straight and rims turn square corners), half its floor's half width and retreat how far
      its walls have gone back, both growing downstream with the drained area (canyons widen downstream; a
      mesa country's valleys open into wide floors and leave mesas and buttes between them), the retreat ragged
      along the wall. The plateau is stripped to the upper caprock (flat caprock tops), the surface is
      min(Winv(U - bite - gullies), plateau), the bite and the gullies (run taken out of U, read at the rim
      up-slope) gated by and never more than offm, so never below a floor and continuous; hard beds stand as
      cliffs over soft slopes and talus. The rock's edge is a smooth front (the distance into the rock from where
      its ragged weight passes one half), not the staircase of the plain's samples. L2 draws L1's channels again
      at its own cell (their lines, as deep as L1 had them) with the channels below L1's head (tributaries,
      alcoves, the badlands' gullies), none deeper than the L1 floor beside it: a canyon narrower than an L1 cell
      is never read between L1's samples, which made blocks.
  ranges: the same carving with a column of hard and soft bands at 30 to 60 degrees under an envelope that
      raises the 2 km map's swells by the Panamint's 1 to 3 km: dendritic V valleys, sharp ridges, triangular
      facets at the front, valley floors coming out at the plain.
  erg: linear draa along the sand-moving wind at L1, transverse dunes with slip faces on them at fine windows,
      both read by position on the land's chart (dunes.py's tori, Werner's model, will take their place).
  chott: the basin's floor (a low percentile of the map's salt-pan heights); everything within a ragged shore
      level of it becomes the pan, flat to centimetres; a damp margin above; salt-crust polygons close up.
  flats: the plain, fans (cones from where channels leave rock or range, at 2.8 degrees) and wadis: lines of
      the drainage, incised a metre or a few below the plain, widening downstream, braided close up.
Then loose material steeper than the repose slides (thermal talus) except on hard beds, and the ground is
written as the land lane's eleven masks (rock, talus, gravel, pavement, varnish, sand, silt, deposit, fresh,
salt, ledge).

A window is a square on the land lane's chart about its centre (azimuthal equidistant, x east, y north),
corner-aligned: n = size / cell + 1 samples, row 0 its south edge. --tile-folder writes it as the land lane's tile
folder (row 0 north, one .npy a field, meta.json), which the wear and placement lanes read.
"""
import argparse
import hashlib
import heapq
import json
import math
import sys
import time
from collections import OrderedDict
from pathlib import Path

import numpy as np
from numba import njit, prange
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import causes  # noqa: E402
import cube  # noqa: E402
import noise  # noqa: E402
import places  # noqa: E402
from backdrop import GROUND, SWATCH, Chart, bilinear, carry  # noqa: E402

T0 = time.time()
HERE = Path(__file__).resolve().parent
RECIPE = HERE.parent / "recipes" / "tatooine" / "planet.json"
MASTER = Path("C:/Users/tilak/tatooine-master")
AREAS = ["erg", "jundland", "mesas", "chott", "flats", "ranges", "canyons"]
ERG, JUND, MESA, CHOTT, FLATS, RANGES, CANY = range(7)
ROCK = (JUND, MESA, CANY)
QUIET = {"on": False}


def log(*a):
    if not QUIET["on"]:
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


MAP_EDGE_CELLS = 2.0   # the band (2 km map cells) over which the map's faces are blended at a cube edge


def grid_field(dirs, N, pad, fn, order=1):
    """A field made on a cube grid of N a face by fn(face, y0, y1, x0, x1) on a crop round dirs, read at dirs. The
    crop is `pad` cells wider than fn's filters reach, so a point's value does not depend on which window asks.
    Near a cube edge each face's field (held at its edge beyond it) is blended under face_reads' tents over
    MAP_EDGE_CELLS: map v002's faces disagree at their shared borders (up to 186 m, mgr-planet's W001 shell
    check), and read on the owning face alone that showed as a step along every cube edge."""
    out = np.zeros(dirs.shape[:-1], np.float64)
    ws = np.zeros(dirs.shape[:-1], np.float64)
    for face, k, fx, fy, wt in face_reads(dirs, N, MAP_EDGE_CELLS):
        x0, x1 = min(max(int(np.floor(fx.min())) - pad, 0), N - 2), min(int(np.ceil(fx.max())) + pad + 2, N)
        y0, y1 = min(max(int(np.floor(fy.min())) - pad, 0), N - 2), min(int(np.ceil(fy.max())) + pad + 2, N)
        v = fn(int(face), y0, y1, x0, x1)
        out[k] += wt * ndimage.map_coordinates(v, [fy - y0, fx - x0], order=order, mode="nearest")
        ws[k] += wt
    return out / np.maximum(ws, 1e-12)


def sample_map(H, M, d):
    """backdrop.sample_planet (the 2 km map's heights and masks 0..1, bilinear), blended across cube edges like
    grid_field."""
    N = H.shape[1]
    shape = d.shape[:-1]
    h = np.zeros(shape, np.float64)
    m = np.zeros(shape + (M.shape[-1],), np.float64)
    ws = np.zeros(shape, np.float64)
    for face, k, fx, fy, wt in face_reads(d, N, MAP_EDGE_CELLS):
        h[k] += wt * bilinear(H[face], fy, fx)
        m[k] += wt[:, None] * bilinear(M[face], fy, fx) / 255.0
        ws[k] += wt
    ws = np.maximum(ws, 1e-12)
    return (h / ws).astype(np.float32), (m / ws[..., None]).astype(np.float32)


def cubic_face(F, d):
    """A field of the cube (6, N, N) at directions d, by cubic splines (bilinear leaves facets whose creases the
    drainage would follow). 12 cells of pad: the spline's prefilter forgets the crop's edge by 0.27 a cell."""
    return grid_field(d, F.shape[1], 12, lambda f, y0, y1, x0, x1: np.asarray(F[f, y0:y1, x0:x1], np.float64), order=3)


def map_cell(mp, recipe):
    return recipe["body"]["radiusKm"] * 1000.0 * (np.pi / 2) / mp.H.shape[1]


def rock_smooth_at(dirs, mp, recipe):
    """The map's heights smoothed over layKm, over the bedded provinces only where there are any: the level the
    beds are laid to, so a plateau keeps its height up to its edge and the plain below it stays below."""
    cl = recipe["areas"]["column"]
    provs = recipe["areas"]["fromProvince"]["rockProvinces"]
    sig = cl["layKm"] * 1000.0 / map_cell(mp, recipe)
    pad = int(4 * sig + 0.5) + 3

    def fn(face, y0, y1, x0, x1):
        h = np.asarray(mp.H[face, y0:y1, x0:x1], np.float64)
        p = np.isin(np.asarray(mp.M[face, y0:y1, x0:x1, 7]), provs).astype(np.float64)
        g = ndimage.gaussian_filter(h, sig, mode="nearest")
        num = ndimage.gaussian_filter(h * p, sig, mode="nearest")
        den = ndimage.gaussian_filter(p, sig, mode="nearest")
        a = ss(0.02, 0.1, den)
        return a * num / np.maximum(den, 1e-6) + (1 - a) * g

    return grid_field(dirs, mp.H.shape[1], pad, fn)


def relief_at(dirs, mp, recipe):
    """The map's relief over reliefKm (max less min, eased), held to the ranges' reliefM."""
    rn = recipe["areas"]["ranges"]["numbers"]
    size = max(3, int(round(rn["reliefKm"] * 1000.0 / map_cell(mp, recipe))))
    sig = 2.0
    pad = size // 2 + int(4 * sig + 0.5) + 3

    def fn(face, y0, y1, x0, x1):
        h = np.asarray(mp.H[face, y0:y1, x0:x1], np.float64)
        r = ndimage.maximum_filter(h, size, mode="nearest") - ndimage.minimum_filter(h, size, mode="nearest")
        return ndimage.gaussian_filter(r, sig, mode="nearest")

    return np.clip(grid_field(dirs, mp.H.shape[1], pad, fn), *rn["reliefM"])


def chott_floor_at(dirs, mp, recipe):
    """The salt pans' floor: the floorPercentile of the map's salt-pan heights within floorKm, spread over
    floorSmoothKm by a normalised blur, on the map's own grid; -1e4 far from any pan."""
    P = recipe["areas"]["chott"]["numbers"]
    cellm = map_cell(mp, recipe)
    r = int(round(P["floorKm"] * 1000.0 / cellm / 2))
    sig = P["floorSmoothKm"] * 1000.0 / cellm
    pad = r + int(4 * sig + 0.5) + 3

    def fn(face, y0, y1, x0, x1):
        hh = np.asarray(mp.H[face, y0:y1, x0:x1], np.float64)
        pan = np.asarray(mp.M[face, y0:y1, x0:x1, 7]) == 5
        if not pan.any():
            return np.full(hh.shape, -1e4)
        v = ndimage.percentile_filter(np.where(pan, hh, 1e5), P["floorPercentile"], size=2 * r + 1, mode="nearest")
        ok = (v < 1e4).astype(np.float64)
        num = ndimage.gaussian_filter(np.where(ok > 0, v, 0.0), sig, mode="nearest")
        den = ndimage.gaussian_filter(ok, sig, mode="nearest")
        return np.where(den > 1e-3, num / np.maximum(den, 1e-9), -1e4)

    return grid_field(dirs, mp.H.shape[1], pad, fn)


_REGION_CTX = {}


def region_context(recipe, mp):
    """The region (land/region, 4 m, built by the land lane) as the levels' coarse context round it: on a grid of
    cellM metres in the region's chart, the region's heights averaged over lowpassM (the map's own cell) less the
    map's, inside the region; outside, each edge cell's difference carried out and faded to nothing over blendM
    (backdrop.carry). Added to the map's heights, the planet rises or falls to the region before it reaches it,
    so the region set in at its edge (publish_v003, 3 km) meets ground at its own level. Map v002 does not hold
    the region: at its north edge the region stands at 462 m and the map at -161 m. None if the recipe has no
    areas.levels.regionContext. Returns (centre, east, north, x0, n0, cell, grid) with grid[row, col] at chart
    (x0 + col cell, n0 + row cell), row 0 south."""
    rc = recipe["areas"]["levels"].get("regionContext")
    if not rc:
        return None
    key = ("h", json.dumps(rc, sort_keys=True), str(mp.dir))
    if key in _REGION_CTX:
        return _REGION_CTX[key]
    geo, blocks = region_blocks(recipe, rc, ["height"], rc["blendM"])
    c, e, n, gx0, gn0, G, P, dirs, inside = geo
    reg = ndimage.uniform_filter(blocks["height"], int(round(rc["lowpassM"] / G)), mode="nearest")
    mh = cubic_face(mp.H, dirs)
    delta = np.zeros(inside.shape)
    delta[inside] = (reg - mh[inside].reshape(reg.shape)).ravel()
    edge = inside & ~ndimage.binary_erosion(inside, border_value=1)
    carried, _ = carry(edge, np.where(edge, delta, 0.0), rc["blendM"] / G, front_scale(dirs, rc, recipe, 1))
    grid = np.where(inside, delta, carried)
    if rc.get("relief"):
        grid = drained_relief(grid, mh.reshape(grid.shape), inside, G, dirs, rc["relief"], recipe)
    _REGION_CTX[key] = out = (c, e, n, gx0, gn0, G, grid)
    log(f"region context: {rc['region']}, {grid.shape[1]} x {grid.shape[0]} at {G:.0f} m, region less map "
        f"{np.percentile(delta[inside], [5, 50, 95]).round(1)} m")
    return out


def drained_relief(grid, mh, inside, G, dirs, Rf, recipe):
    """The height carry's ramp given drained relief (control B, recipe areas.levels.regionContext.relief; astra-orch
    19:30): the carried difference fades over 30 km as a smooth slope (round region v002's NE cap 510 m over 14 km,
    about 2 degrees, featureless). Where the carry slopes (outside the region, weight ss(minSlope, 2 minSlope) of
    its gradient), the parent (map + carry) is given interfluves (fbm at wavelengthM, amplitude ampK x slope x
    wavelengthM) and valleys cut by the area drained over them (valleyK x slope x valleyLenM, growing over
    ss(areaKm2) of log10 km2). Water leaves where it did: the grid's edge and the map's own basins (cells the
    plain parent's priority flood raises by more than basinM) are the outlets, and every other pit the relief
    makes is filled (causes.fill), so it makes no enclosed pits and keeps the real outfalls. Zero beyond the
    ramp's cells dilated by four, so the exterior is unchanged; zero inside the region, rising over edgeM from
    its edge, so the owner edge and the 3 km set-in stand as they were. Returns the new grid."""
    H, W = grid.shape
    gy, gx = np.gradient(grid, G)
    gD = np.clip(np.hypot(gx, gy), 0.0, Rf["maxSlope"])
    wz = ss(Rf["minSlope"], 2.0 * Rf["minSlope"], gD) * ss(0.0, Rf["edgeM"], ndimage.distance_transform_edt(~inside) * G)
    if float(wz.max()) <= 0.0:
        return grid
    R = recipe["body"]["radiusKm"] * 1000.0
    nz = noise.fbm(np.ascontiguousarray(dirs.reshape(-1, 3), np.float64), R / Rf["wavelengthM"], Rf["octaves"],
                   recipe["map"]["seed"] + 991).reshape(H, W)
    T0 = (mh + grid).astype(np.float64)
    nbr, dist, edge, area = graph(H, W, G)
    nat = causes.fill(T0.ravel(), nbr, 0.0, edge).reshape(H, W) - T0
    outlet = edge | (nat.ravel() > Rf["basinM"])
    T1 = T0 + wz * Rf["ampK"] * gD * Rf["wavelengthM"] * np.clip(nz / Rf["fbmP95"], -1.0, 1.0)
    hf1 = causes.fill(T1.ravel(), nbr, 1e-3, outlet)
    A, _, _ = causes.flow(hf1, nbr, dist, area, outlet)
    la = np.log10(np.maximum(A.reshape(H, W), 1.0) / 1e6)
    # routed on the stepped fill, filled at last with no step: a priority flood with eps 0 leaves every cell but
    # an outlet a neighbour at or below it, so no strict pit (eps lifts on a dead-flat plain made 2 mm ones)
    T2 = T1 - wz * Rf["valleyK"] * gD * Rf["valleyLenM"] * ss(Rf["areaKm2"][0], Rf["areaKm2"][1], la)
    hf2 = causes.fill(T2.ravel(), nbr, 0.0, outlet).reshape(H, W)
    near = ndimage.binary_dilation(wz > 0, iterations=4) & ~inside
    rel = np.where(near, hf2 - T0, 0.0)
    log(f"drained relief: {int((wz > 0).sum())} ramp cells, relief P5/P50/P95 "
        f"{np.percentile(rel[wz > 0], [5, 50, 95]).round(1)} m, outlets {int(outlet.sum())}")
    return grid + rel


def front_scale(dirs, rc, recipe, salt):
    """The fade's distance scale round the region (rc["front"]): exp(spread x fbm / fbmP95), clipped to [-1, 1], so a
    fade's front lies between blend / e^spread and blend x e^spread from the region's edge, never parallel to its
    straight sides (region v002 is a 56 x 80 km rectangle: faded by plain distance, every carried field, the
    heights' 30 km ramp, the kinds' 6 km and the ground's 8 km, ended in a ruled line round it). Exact at the edge
    (distance 0 there whatever the scale). None without rc["front"]."""
    F = rc.get("front")
    if not F:
        return None
    R = recipe["body"]["radiusKm"] * 1000.0
    f = noise.fbm(dirs.reshape(-1, 3).astype(np.float64), R / F["wavelengthM"], F["octaves"],
                  recipe["map"]["seed"] + 971 + 13 * salt)
    return np.exp(F["spread"] * np.clip(f.reshape(dirs.shape[:-1]) / F["fbmP95"], -1.0, 1.0))


def drift_scale(inside, X, Z, toward_deg, rdp, Wd, seed, reach_m):
    """The sand's own say in where a fade out of the region ends (areas.fromRegion.wind): a factor on the fade's
    distance scale (carry reads dist x scale; under 1 the fade runs farther) on the region grid (inside: the region's
    cells; X, Z: chart metres east and north; toward_deg, rdp: the sand-moving wind's bearing and RDP/DP, dunes'
    Fryberger numbers). Each cell looks along its own drift up to reach_m: shadow, the most of the region (its mask
    blurred over edgeM) met upwind, and bank, the most met downwind. lee = rdp x (shadow - bank): +1 downwind of the
    region (the erg's upwind margin behind bare ground: sand comes in as streamers and small dunes and builds over a
    fetch of tens of km, so the region's own ground runs on e^leeK farther), -1 upwind of it (the erg banked against
    the region, its margin close), 0 beside it, the shadow's sides lying along the wind. Where lee > 0 the scale is
    broken by noise stretched along the mean drift (alongM by acrossM): streamers and bare lanes along the wind, not
    a front parallel to the region's side. Clipped to [1/maxStretch, maxStretch]; 1 inside. A function of the
    region grid only, so the same for every window. Returns (scale, lee)."""
    G = float(X[0, 1] - X[0, 0])
    soft = ndimage.gaussian_filter(inside.astype(np.float64), Wd["edgeM"] / G, mode="constant")
    b = np.radians(toward_deg)
    sx, sz = np.sin(b) / G, np.cos(b) / G            # cells per metre along the drift, east and north
    H, W = inside.shape
    rr, cc = np.mgrid[0:H, 0:W].astype(np.float64)
    shadow, bank = np.zeros((H, W)), np.zeros((H, W))
    step = max(G, Wd["edgeM"] / 2)
    for s in np.arange(step, reach_m + step / 2, step):
        up = ndimage.map_coordinates(soft, [rr - s * sz, cc - s * sx], order=1, mode="constant")
        dn = ndimage.map_coordinates(soft, [rr + s * sz, cc + s * sx], order=1, mode="constant")
        np.maximum(shadow, up, out=shadow)
        np.maximum(bank, dn, out=bank)
    lee = np.where(inside, 0.0, rdp * (shadow - bank))
    # the streaks' axes: the drift's mean bearing outside the region, weighted by how steady it is
    wgt = np.where(inside, 0.0, rdp)
    bm = math.atan2(float((wgt * np.sin(b)).sum()), float((wgt * np.cos(b)).sum()))
    along = X * math.sin(bm) + Z * math.cos(bm)
    across = X * math.cos(bm) - Z * math.sin(bm)
    S = Wd["streak"]
    pts = np.stack([along / S["alongM"], across / S["acrossM"], np.full_like(X, 0.37)], -1).reshape(-1, 3)
    f = noise.fbm(np.ascontiguousarray(pts, np.float64), 1.0, S["octaves"], seed + 983).reshape(X.shape)
    streak = S["share"] * ss(0.0, 0.5, lee) * np.clip(f / S["fbmP95"], -1.0, 1.0)
    m = float(Wd["maxStretch"])
    out = np.clip(np.exp(-Wd["leeK"] * lee + streak), 1.0 / m, m)
    return np.where(inside, 1.0, out), lee


def region_drift(recipe, rc, geo):
    """drift_scale on a region grid (geo: region_blocks' first value) with the dunes' winds (dunefield inputs: the
    map's two seasons through Fryberger's drift), or None without rc["wind"] or the dune source."""
    Wd = rc.get("wind")
    src = dune_source(recipe) if Wd else None
    if src is None:
        return None
    c, e, n, gx0, gn0, G, P, dirs, inside = geo
    o = src[2].at_dirs(dirs)
    H, W = inside.shape
    X, Z = np.meshgrid(gx0 + np.arange(W) * G, gn0 + np.arange(H) * G)
    reach = rc["blendM"] * (math.exp(rc["front"]["spread"]) if rc.get("front") else 1.0) * Wd["maxStretch"]
    return drift_scale(inside, X, Z, o["toward"], o["rdp"], Wd, recipe["map"]["seed"], reach)[0]


def region_blocks(recipe, rc, names, blend_m):
    """Region rc["region"]'s fields `names` as means over blocks of rc["cellM"] ('name:std': the spread) (row 0
    south), and the grid they lie on, widened each side by the farthest the fade reaches (blend_m, stretched by
    rc["front"]'s e^spread) and three cells: (centre, east, north, x0, n0, cell, pad, dirs, inside), the grid's
    [row, col] at chart (x0 + col cell, n0 + row cell) of the region's chart (azimuthal equidistant). The grid
    must hold the whole fade: off it a read is 0, so a grid cut short of the fade's end left a step there (the
    ground's 8 km fade on a grid widened by the kinds' 6 km stopped at 7.5 km with weight 0.011 still to go)."""
    d = MASTER / rc["region"]
    meta = json.loads((d / "meta.json").read_text())
    w, t, ch = meta["window"], meta["tiles"], meta["chart"]
    G, rcell, core = float(rc["cellM"]), float(meta["cell"]), float(t["core"])
    per, b = int(round(core / G)), int(round(G / rcell))
    nx, nz = t["nx"], t["nz"]
    blocks = {}
    for name in names:
        reg = np.zeros((nz * per, nx * per))
        for i in range(nx):
            for k in range(nz):
                base, _, how = name.partition(":")
                a = np.load(d / "tiles" / f"t_{i}_{k}" / f"{base}.npy", mmap_mode="r")      # row 0 the tile's north edge
                a = np.asarray(a[:per * b, :per * b], np.float32).reshape(per, b, per, b)
                a = (a.std(axis=(1, 3)) if how == "std" else a.mean(axis=(1, 3)))[::-1]
                reg[k * per:(k + 1) * per, i * per:(i + 1) * per] = a
        blocks[name] = reg
    reach = float(blend_m) * (math.exp(rc["front"]["spread"]) if rc.get("front") else 1.0)
    if rc.get("wind"):
        reach *= float(rc["wind"]["maxStretch"])
    P = int(math.ceil(reach / G)) + 3
    H, W = nz * per + 2 * P, nx * per + 2 * P
    # block centres: a tile's samples run from its west and north edges, so a block of b samples is centred
    # (b - 1)/2 cells in from its west side and from its north side (248 m and 252 m from its west and south sides)
    gx0 = w["x0"] + (b - 1) / 2 * rcell - P * G
    gn0 = w["z0"] + G - (b - 1) / 2 * rcell - P * G
    R = recipe["body"]["radiusKm"] * 1000.0
    c = cube.dir_of_latlon(ch["anchorLatDeg"], ch["anchorLonDeg"])
    e, n = cube.east_north(c[None, :])
    e, n = e[0], n[0]
    X, Z = np.meshgrid(gx0 + np.arange(W) * G, gn0 + np.arange(H) * G)
    r = np.hypot(X, Z)
    th = r / R
    kk = np.where(r > 0, np.sin(th) / np.maximum(r, 1e-9), 1.0 / R)
    dirs = c * np.cos(th)[..., None] + (X * kk)[..., None] * e + (Z * kk)[..., None] * n
    inside = np.zeros((H, W), bool)
    inside[P:P + nz * per, P:P + nx * per] = True
    return (c, e, n, gx0, gn0, G, P, dirs, inside), blocks


def region_areas(recipe):
    """The region's areas carried out round it (recipe areas.fromRegion): the region's ground (its eleven masks,
    lowpassM means) read as the seven areas' weights (rock, ledge and talus are jundland; salt the chott; sand the
    erg where it stands in dunes (its height's spread over a block within ergReliefM), else the flats, a sand
    sheet; the rest the flats), each edge cell's weights carried out from the
    region and faded over blendM. So the kinds round the region go on from the region's own and fade into the
    map's, and the region's edge is no straight line between two kinds. Returns (centre, east, north, x0, n0, cell,
    grid (H, W, 7), fade (H, W): 1 inside, 0 beyond blendM) or None."""
    rc = recipe["areas"].get("fromRegion")
    if not rc:
        return None
    key = ("a", json.dumps(rc, sort_keys=True))
    if key in _REGION_CTX:
        return _REGION_CTX[key]
    names = ["rock", "ledge", "talus", "salt", "sand", "height:std"]
    geo, B = region_blocks(recipe, rc, names, max(rc["blendM"], rc.get("groundBlendM") or 0))
    c, e, n, gx0, gn0, G, P, dirs, inside = geo
    k = int(round(rc["lowpassM"] / G))
    B = {nm: (ndimage.uniform_filter(v, k, mode="nearest") if nm.endswith(":std") else
              np.clip(ndimage.uniform_filter(v, k, mode="nearest"), 0, 1)) for nm, v in B.items()}
    rock = np.clip(B["rock"] + B["ledge"] + B["talus"], 0, 1)
    salt = np.clip(B["salt"], 0, 1 - rock)
    sand = np.clip(B["sand"], 0, 1 - rock - salt)
    erg = sand * ss(*rc["ergReliefM"], B["height:std"])
    wr = np.zeros(B["rock"].shape + (len(AREAS),))
    wr[..., JUND], wr[..., CHOTT], wr[..., ERG] = rock, salt, erg
    wr[..., FLATS] = np.clip(1 - rock - salt - erg, 0, 1)
    wr /= np.maximum(wr.sum(-1, keepdims=True), 1e-9)
    grid, fade = _carry_shares(inside, wr, rc["blendM"] / G, scale=_scales(front_scale(dirs, rc, recipe, 2),
                                                                             region_drift(recipe, rc, geo)))
    _REGION_CTX[key] = out = (c, e, n, gx0, gn0, G, grid, fade)
    log(f"region areas: {rc['region']}, mean weights {dict(zip(AREAS, wr.reshape(-1, len(AREAS)).mean(0).round(2)))}")
    return out


def _scales(*s):
    """The product of the distance scales given (None: 1), or None if all are None."""
    s = [x for x in s if x is not None]
    if not s:
        return None
    out = s[0]
    for x in s[1:]:
        out = out * x
    return out


def _carry_shares(inside, v, blend_cells, normalise=True, scale=None):
    """Shares v (h, w, C) inside, each edge cell's carried out (backdrop.carry; renormalised to sum 1 when
    `normalise`); and the fade, 1 inside and falling to 0 blend_cells out (distance x scale: front_scale)."""
    H, W = inside.shape
    full = np.zeros((H, W, v.shape[-1]))
    full[inside] = v.reshape(-1, v.shape[-1])
    edge = inside & ~ndimage.binary_erosion(inside, border_value=1)
    carried, dist = carry(edge, np.where(edge[..., None], full, 0.0), blend_cells, scale)
    fade = np.where(inside, 1.0, ss(0.0, 1.0, 1.0 - dist / blend_cells))
    grid = np.where(inside[..., None], full, carried / np.maximum(fade, 1e-9)[..., None])
    return (grid / np.maximum(grid.sum(-1, keepdims=True), 1e-9) if normalise else grid), fade


def region_ground(recipe):
    """The region's ground (its eleven masks, lowpassM means, as shares) carried out round it and faded over
    areas.fromRegion.groundBlendM, for finish to blend its own ground into: so the region's dark varnished plateau
    or its sand sheet do not end in a straight line at its edge. Same tuple as region_areas, or None."""
    rc = recipe["areas"].get("fromRegion")
    if not rc or not rc.get("groundBlendM"):
        return None
    key = ("g", json.dumps(rc, sort_keys=True))
    if key in _REGION_CTX:
        return _REGION_CTX[key]
    geo, B = region_blocks(recipe, rc, list(GROUND), max(rc["blendM"], rc["groundBlendM"]))
    c, e, n, gx0, gn0, G, P, dirs, inside = geo
    k = int(round(rc["lowpassM"] / G))
    v = np.stack([np.clip(ndimage.uniform_filter(B[g], k, mode="nearest"), 0, 1) for g in GROUND], -1)
    grid, fade = _carry_shares(inside, v, rc["groundBlendM"] / G, normalise=False,
                               scale=_scales(front_scale(dirs, rc, recipe, 3), region_drift(recipe, rc, geo)))
    K = rc.get("groundKeep")
    away = ss(0.0, K["edgeM"], ndimage.distance_transform_edt(~inside) * G) if K else 1.0 - inside
    _REGION_CTX[key] = out = (c, e, n, gx0, gn0, G, grid, fade, away)
    log(f"region ground: mean shares {dict(zip(GROUND, v.reshape(-1, len(GROUND)).mean(0).round(2)))}")
    return out


def keep_texture(base, dv, wgt, K):
    """Control A (recipe areas.fromRegion.groundKeep; astra-orch 19:30): the carried ground `base` (n, 11) given
    back the planet's own texture dv (finish's ground less its plain version: age, streaks, wadis, fans, slopes)
    with weight wgt (n,) x K["share"] (the carry's fade times 0 inside the region rising to 1 K["edgeM"] out of it,
    so the owner edge stands as it was). The shares in K["fixed"] (geology and wet: rock, ledge, salt) stay as
    carried; the rest move, stay in [0, 1] and are scaled so their sum is the carried one (a share pushed past 1 gives
    its excess to the others by their size), conserved per cell wherever the carried sum fits under 1 a share."""
    out = base.copy()
    mv = np.array([g not in K["fixed"] for g in GROUND])
    if not len(base):
        return out
    b = base[:, mv]
    o = np.maximum(b + (K["share"] * wgt)[:, None] * dv[:, mv], 0.0)
    s0, s1 = b.sum(1), o.sum(1)
    o = np.where((s1 > 1e-9)[:, None], o * (s0 / np.maximum(s1, 1e-9))[:, None], b)
    for _ in range(8):                      # a share is at most 1: its excess goes to the others, by their size
        ex = np.maximum(o - 1.0, 0.0).sum(1)
        if float(ex.max()) <= 1e-12:
            break
        o = np.minimum(o, 1.0)
        room = np.where(o < 1.0, o, 0.0)
        rs = room.sum(1)
        o = o + np.where((rs > 1e-12)[:, None], room * (ex / np.maximum(rs, 1e-12))[:, None], 0.0)
    out[:, mv] = np.minimum(o, 1.0)
    return out


def ground_edge(f, d, recipe):
    """The region's ground fade f (0..1) at directions d made an edge (recipe areas.fromRegion.groundEdge): f plus
    share x fbm / fbmP95 (clipped to [-1, 1]) through smoothstep(0.5 - width, 0.5 + width). Mixed by f itself the
    region's dark varnished plateau ran out over the erg as a brown stain 10 to 30 km wide; a hamada meets sand at
    an edge, ragged at every scale, its pavement either showing or buried. f = 1 stays 1 and f = 0 stays 0 while
    share < 0.5 - width. A function of position only."""
    E = recipe["areas"].get("fromRegion", {}).get("groundEdge")
    if not E or not len(f):
        return f
    R = recipe["body"]["radiusKm"] * 1000.0
    n = noise.fbm(np.ascontiguousarray(d, np.float64), R / E["wavelengthM"], E["octaves"], recipe["map"]["seed"] + 977)
    return ss(0.5 - E["width"], 0.5 + E["width"], f + E["share"] * np.clip(n / E["fbmP95"], -1.0, 1.0))


def region_read(ctx, dirs, recipe):
    """Fractional (fy, fx) on a region grid of dirs and the mask of those on it."""
    c, e, n, gx0, gn0, G = ctx[:6]
    H, W = ctx[6].shape[:2]
    R = recipe["body"]["radiusKm"] * 1000.0
    cs = np.clip(dirs @ c, -1, 1)
    th = np.arccos(cs)
    tv = dirs - cs[..., None] * c
    tl = np.maximum(np.linalg.norm(tv, axis=-1), 1e-15)
    fx = ((th * R * (tv @ e) / tl) - gx0) / G
    fy = ((th * R * (tv @ n) / tl) - gn0) / G
    ok = (fx >= 0) & (fx <= W - 1) & (fy >= 0) & (fy <= H - 1) & (cs > 0)
    return fy, fx, ok


def region_delta(dirs, recipe, mp):
    """region_context's difference at dirs (0 far from the region)."""
    ctx = region_context(recipe, mp)
    if ctx is None:
        return 0.0
    fy, fx, ok = region_read(ctx, dirs, recipe)
    out = np.zeros(dirs.shape[:-1])
    if ok.any():
        out[ok] = bilinear(ctx[6], fy[ok], fx[ok])
    return out


def parent_at(dirs, mp, recipe, areas=None):
    """The 2 km map at dirs: heights (cubic), masks, the beds' level, the relief (ranges) and the pans' floor; the
    heights (and the beds' level and the pans' floor with them) moved to the region round it (region_context)."""
    _, m = sample_map(mp.H, mp.M, dirs)
    shape = dirs.shape[:-1]
    live = lambda k: areas is None or float(areas[..., k].max()) > 1e-3  # noqa: E731
    dz = region_delta(dirs, recipe, mp)
    cf = chott_floor_at(dirs, mp, recipe) + dz if live(CHOTT) else np.full(shape, -1e4)
    return dict(height=cubic_face(mp.H, dirs) + dz, masks=m, wind_step=mp.wind_step, smooth=rock_smooth_at(dirs, mp, recipe) + dz,
                relief=relief_at(dirs, mp, recipe) if live(RANGES) else np.full(shape, 1000.0), chott_floor=cf)


# ------------------------------------------------------------------------------------------- the areas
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


def noise_warp(dirs, Wp, seed, R):
    """dirs pushed along the ground by octaves of noise: share x wavelength, from Wp's fromM down to toM, each ratio
    shorter (a function of position only)."""
    shape = dirs.shape
    d = dirs.reshape(-1, 3).astype(np.float64)
    v = np.zeros_like(d)
    lam, k = float(Wp["fromM"]), 0
    while lam >= Wp["toM"]:
        for c in range(3):
            v[:, c] += Wp["share"] * lam * noise.fbm(d, R / lam, 1, seed + 7 * k + c)
        lam /= Wp["ratio"]
        k += 1
    v -= np.sum(v * d, -1, keepdims=True) * d
    out = d + v / R
    return (out / np.linalg.norm(out, axis=-1, keepdims=True)).reshape(shape)


def province_warp(dirs, recipe):
    """The places onehot_at reads the map at (areas.fromProvince.warp). Map v002's province is 2 km cells in 2 x 2
    blocks, read nearest, so read in place its borders ran straight along the map's grid for tens of kilometres, and
    a tile edge (a multiple of the map's cell) could lie on one."""
    Wp = recipe["areas"]["fromProvince"].get("warp")
    return noise_warp(dirs, Wp, recipe["map"]["seed"] + 901, recipe["body"]["radiusKm"] * 1000.0) if Wp else dirs


def place_warp(dirs, recipe):
    """The places onehot_at measures the named areas' ellipses at (areas.fromProvince.placeEdge), pushed further and
    at longer wavelengths than the map's read: an ellipse tens of kilometres across drew an arc that read as a ruled
    line over a 64 km tile (the Jundland Wastes' rock against the flats), and the area weights' blur (blurKm) wipes
    out any wiggle much shorter than about 15 km."""
    Pe = recipe["areas"]["fromProvince"].get("placeEdge")
    return noise_warp(dirs, Pe, recipe["map"]["seed"] + 951, recipe["body"]["radiusKm"] * 1000.0) if Pe else dirs


def onehot_at(dirs, mp, recipe, cell):
    """Each sample's area (0..6) on a regular grid of `cell` metres, before blurring, read at province_warp's
    places."""
    F = recipe["areas"]["fromProvince"]
    R = recipe["body"]["radiusKm"] * 1000.0
    pl = {p["id"]: p for p in places.build(recipe)["places"] if "area" in p}
    dirs = province_warp(dirs, recipe)
    prov = mp.nearest(mp.M, dirs, 7)
    ids = np.full(prov.shape, FLATS, np.int8)
    ids[prov == 2] = ERG
    ids[prov == 6] = JUND
    ids[prov == 5] = CHOTT
    ids[prov == 4] = RANGES
    bedded = prov == 3
    dq = place_warp(dirs, recipe)
    q = {k: ellipse_q(dq, p, R) for k, p in pl.items()}
    rim = (q["great_mesra_plateau"] >= F["mesraRim"][0]) & (q["great_mesra_plateau"] <= F["mesraRim"][1]) & ((prov == 1) | bedded)
    ids[rim] = MESA
    ids[bedded] = MESA
    if mp.flow is not None:
        hi = bedded & (mp.nearest(mp.flow, dirs) >= mp.flow_cut(F["canyonFlowShare"]))
        r = int(round(F["canyonWidenKm"] * 1000.0 / cell))
        if r > 0:
            hi = ndimage.binary_dilation(hi, ndimage.generate_binary_structure(2, 1), iterations=r) & bedded
        ids[hi] = CANY
    # the canon's rock places are rock whatever map v002's province there (the Jundland's heart is its old sea floor,
    # Xelric Draw its sand sea), salt pans aside
    ids[(q["jundland_wastes"] <= 1) & (prov != 5)] = JUND
    ids[(q["xelric_draw"] <= 1) & (prov != 5)] = CANY
    ids[(q["great_chott"] <= F["chottInner"]) & ((prov == 5) | (prov == 7))] = CHOTT
    return ids


def areas_at(dirs, map_dir, recipe):
    """(H, W, 7) soft weights of the areas, summing to 1: the one-hot choice on a grid of about 1 km fixed to a cube
    face, blurred, and read bilinear at dirs. Each face's grid is read wherever its chart, run past its edge, puts a
    point within faceBlendCells of the face, under a tent across the edge (like sample_level's tiles), so a point's
    weights depend on where it is, never on the face under the window's centre. The helper crop reaches four
    sigmas past the points read (the blur's own reach), so a point's weights do not depend on the window."""
    mp = map_dir if isinstance(map_dir, Map) else Map(map_dir)
    F = recipe["areas"]["fromProvince"]
    R = recipe["body"]["radiusKm"] * 1000.0
    N = F["helperFaceN"]
    B = float(F.get("faceBlendCells", 8))
    shape = dirs.shape[:-1]
    cellh = R * (np.pi / 2) / N
    sigma = F["blurKm"] * 500.0 / cellh
    pad = int(math.ceil(4 * sigma)) + 3
    acc = np.zeros(shape + (len(AREAS),), np.float64)
    wsum = np.zeros(shape)
    for face in range(6):
        n_, u_, v_ = cube.FACES[face]
        dn = dirs @ n_
        ok = dn > 0.5
        dn = np.where(ok, dn, 1.0)
        fx = (np.arctan((dirs @ u_) / dn) * 4 / np.pi + 1) * 0.5 * N - 0.5
        fy = (np.arctan((dirs @ v_) / dn) * 4 / np.pi + 1) * 0.5 * N - 0.5
        lo, hi = -0.5, N - 0.5
        wt = (np.clip((fx - lo + B) / (2 * B), 0, 1) * np.clip((hi + B - fx) / (2 * B), 0, 1)
              * np.clip((fy - lo + B) / (2 * B), 0, 1) * np.clip((hi + B - fy) / (2 * B), 0, 1)) * ok
        k = wt > 0
        if not k.any():
            continue
        x, y = fx[k], fy[k]
        i0, i1 = int(np.floor(x.min())) - pad, int(np.ceil(x.max())) + pad
        j0, j1 = int(np.floor(y.min())) - pad, int(np.ceil(y.max())) + pad
        S, T = np.meshgrid(-1.0 + (2.0 * np.arange(i0, i1 + 1) + 1.0) / N, -1.0 + (2.0 * np.arange(j0, j1 + 1) + 1.0) / N)
        ids = onehot_at(cube.dirs_of(face, S, T), mp, recipe, cellh)
        oh = np.stack([ndimage.gaussian_filter((ids == a).astype(np.float32), sigma, mode="nearest") for a in range(len(AREAS))], -1)
        acc[k] += wt[k][:, None] * np.clip(bilinear(oh, y - j0, x - i0), 0, None)
        wsum[k] += wt[k]
    w = acc / np.maximum(wsum, 1e-12)[..., None]
    w = w / np.maximum(w.sum(-1, keepdims=True), 1e-9)
    ra = region_areas(recipe)
    if ra is not None:
        fy, fx, ok = region_read(ra, dirs, recipe)
        if ok.any():
            f = bilinear(ra[7], fy[ok], fx[ok])[..., None]
            wm = w[ok]
            w[ok] = (1 - f) * wm + f * bilinear(ra[6], fy[ok], fx[ok])
            q = recipe["areas"]["fromRegion"].get("ergThin")
            if q:
                # the map's erg thinned to a sand sheet across the fade, (1 - f)^q more: its dunes build with the
                # fetch from the region's bare ground, and none stands at the region's set-in line (3 km), where
                # any erg weight drew the dunes' relief cut along the region's straight side
                moved = (1 - f[:, 0]) * wm[:, ERG] * (1 - (1 - f[:, 0]) ** q)
                w[ok, ERG] -= moved
                w[ok, FLATS] += moved
    return w.astype(np.float32)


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


def axes(dirs):
    """Per sample, unit 3D vectors along the grid's +i and +j."""
    ai = np.gradient(dirs, axis=1)
    aj = np.gradient(dirs, axis=0)
    return ai / np.linalg.norm(ai, axis=-1, keepdims=True), aj / np.linalg.norm(aj, axis=-1, keepdims=True)


def cell_of(dirs, R):
    H, W = dirs.shape[:2]
    j, i = H // 2, W // 2
    a = np.linalg.norm(dirs[j, i + 1] - dirs[j, i - 1]) * 0.5
    b = np.linalg.norm(dirs[j + 1, i] - dirs[j - 1, i]) * 0.5
    return float(R * 0.5 * (a + b))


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


def _detail(dirs, cell, w, recipe, seed, lam_hi):
    A_ = recipe["areas"]
    lv = A_["levels"]
    R = recipe["body"]["radiusKm"] * 1000.0
    H, W = dirs.shape[:2]
    amp = sum(w[..., k] * A_[AREAS[k]]["numbers"]["detailM"] for k in range(len(AREAS)))
    d = dirs.reshape(-1, 3).astype(np.float64)
    return band_list(d, "fbm", ladder(8.0 * lv["mapCellM"], lv["hurst"]), 2.0 * cell, lam_hi, seed + 11, R).reshape(H, W) * amp


def detail_of(dirs, cell, w, recipe, seed, fine):
    """The level's band of detail: octaves from 8 map cells (or 2 coarse cells, for a fine level) down to 2 of its
    own cells, each scaled by the areas' detail."""
    return _detail(dirs, cell, w, recipe, seed, 2.0 * recipe["areas"]["levels"]["coarseCellM"] if fine else 1e12)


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
        if rc.get("esplanadeM", 0) > 0:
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
    key = (H, W, round(float(cell), 6))
    if key not in _GRAPH:
        if len(_GRAPH) > 6:
            _GRAPH.clear()
        j, i = np.divmod(np.arange(H * W), W)
        nbr = np.empty((H * W, 8), np.int64)
        dist = np.empty((H * W, 8), np.float32)
        for k, (di, dj) in enumerate([(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)]):
            ii, jj = i + di, j + dj
            ok = (ii >= 0) & (ii < W) & (jj >= 0) & (jj < H)
            nbr[:, k] = np.where(ok, jj * W + ii, -1)
            dist[:, k] = np.where(ok, cell * math.hypot(di, dj), 1e30)
        edge = (i == 0) | (j == 0) | (i == W - 1) | (j == H - 1)
        _GRAPH[key] = (nbr, dist, edge, np.full(H * W, cell * cell, np.float64))
    return _GRAPH[key]


@njit(cache=True)
def _fill_jitter(h, nbr, eps, outlet, W):
    """causes.fill (priority flood, Barnes et al. 2014) with each cell's step eps times a hash of its row and column
    in (0.1, 1.9): water on a flat (a filled hollow, a plain the parent left planar) then finds its way by a
    wandering path, not by the flood's straight fronts, which drew wadis as parallel grid lines."""
    n = h.shape[0]
    out = h.copy()
    done = np.zeros(n, dtype=np.bool_)
    heap = [(h[0], 0)]
    heap.pop()
    for c in range(n):
        if outlet[c]:
            heapq.heappush(heap, (h[c], c))
            done[c] = True
    while len(heap) > 0:
        z, c = heapq.heappop(heap)
        for k in range(8):
            m = nbr[c, k]
            if m < 0 or done[m]:
                continue
            done[m] = True
            j, i = m // W, m % W
            q = (i * 374761393 + j * 668265263 + 1442695041) & 0xFFFFFFFF
            q = ((q ^ (q >> 13)) * 1274126177) & 0xFFFFFFFF
            q = q ^ (q >> 16)
            step = eps * (0.1 + 1.8 * (q & 0xFFFF) / 65535.0)
            if out[m] <= z + step:
                out[m] = z + step
            heapq.heappush(heap, (out[m], m))
    return out


def drain(h, cell):
    """Depressions filled, drained area (m2) by steepest descent, receivers and the order from the top;
    water leaves at the grid's edge."""
    H, W = h.shape
    nbr, dist, edge, area = graph(H, W, cell)
    hf = _fill_jitter(h.ravel().astype(np.float32), nbr, np.float32(1e-3), edge, W)
    A, rec, _ = causes.flow(hf, nbr, dist, area, edge)
    order = np.argsort(-hf, kind="stable")
    return hf.reshape(H, W).astype(np.float64), A.reshape(H, W), rec, order


@njit(cache=True)
def _least_cost(h, nbr, outlet):
    """Least-cost routing (the A* search of r.watershed, Metz et al. 2011): a priority flood from the outlets keyed
    by each cell's own height, unfilled, every cell draining to the cell the flood reached it from. A hollow is
    left by the way the flood came in (its floor's network converges on its bottom, then leaves over its spill)
    with no filled flat, so no straight radial lines and no channel broken at a hollow. Returns the receivers and
    the order from upstream (the reverse of the flood's)."""
    n = h.shape[0]
    rec = np.full(n, -1, np.int64)
    seen = np.zeros(n, dtype=np.bool_)
    pops = np.empty(n, np.int64)
    heap = [(h[0], np.int64(0), np.int64(0))]
    heap.pop()
    cnt = np.int64(0)
    for c in range(n):
        if outlet[c]:
            heapq.heappush(heap, (h[c], cnt, np.int64(c)))
            cnt += 1
            seen[c] = True
    k = 0
    while len(heap) > 0:
        _, _, c = heapq.heappop(heap)
        pops[k] = c
        k += 1
        for j in range(8):
            m = nbr[c, j]
            if m < 0 or seen[m]:
                continue
            seen[m] = True
            rec[m] = c
            heapq.heappush(heap, (h[m], cnt, m))
            cnt += 1
    return rec, pops[:k][::-1].copy()


@njit(cache=True)
def _accumulate(rec, order, a):
    A = np.full(rec.shape[0], a)
    for q in order:
        r = rec[q]
        if r >= 0:
            A[r] += A[q]
    return A


@njit(cache=True)
def _onward(chan, rec, order, keep):
    """Channels carried on downstream: a channel's receiver is a channel while it lies where `keep`."""
    out = chan.copy()
    for q in order:
        r = rec[q]
        if out[q] and r >= 0 and keep[r]:
            out[r] = True
    return out


def route(h, cell):
    """drain's fields for the carvings: the filled heights (the floors' datum, as drain), and the drained area,
    receivers and order by least-cost routing on the unfilled ground (_least_cost): every channel goes on
    downstream to the grid's edge or out of the rock, so none ends in a pit."""
    H, W = h.shape
    nbr, _, edge, _ = graph(H, W, cell)
    hv = h.ravel().astype(np.float64)
    hf = _fill_jitter(hv.astype(np.float32), nbr, np.float32(1e-3), edge, W)
    rec, order = _least_cost(hv, nbr, edge)
    A = _accumulate(rec, order, float(cell) * float(cell))
    return hf.reshape(H, W).astype(np.float64), A.reshape(H, W), rec, order


@njit(cache=True)
def _down(floor, rec, order, chan):
    for q in order:
        if not chan[q]:
            continue
        r = rec[q]
        if r >= 0 and floor[r] > floor[q]:
            floor[r] = floor[q]


@njit(cache=True)
def _ease(rs, rec, order, chan, step):
    """A channel's retreat grows downstream by at most `step` a sample, so no sample's disc swallows its donors'
    (walls run along the channel, widening, not in arcs about its junctions)."""
    lim = np.full(rs.size, -1.0)
    for q in order:
        if not chan[q]:
            continue
        if lim[q] >= 0.0 and rs[q] > lim[q]:
            rs[q] = lim[q]
        r = rec[q]
        if r >= 0 and chan[r]:
            v = rs[q] + step
            if v > lim[r]:
                lim[r] = v


@njit(cache=True)
def _exit_level(order, rec, plain, pfloor):
    """For each sample, the plain's height where its water leaves the rock (-1e9 if it leaves by the edge)."""
    n = order.shape[0]
    out = np.full(n, -1e9)
    for k in range(n - 1, -1, -1):
        q = order[k]
        if plain[q]:
            out[q] = pfloor[q]
        else:
            r = rec[q]
            if r >= 0:
                out[q] = out[r]
    return out


@njit(cache=True)
def _lines(chan, A, rec, py, px, wy, wx, passes):
    """Channel samples moved off the D8 grid: each pulled toward the mean of its receiver and its main
    donor (a smooth line, not a staircase), then swung by (wy, wx)."""
    n = chan.size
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


def line_pos(chan, A, rec, dirs, cell, rc, seed, R, swing=1.0):
    H, W = chan.shape
    py, px = np.mgrid[0:H, 0:W].astype(np.float64)
    if not chan.any():
        return py, px
    d = dirs.reshape(-1, 3)
    lam = max(rc["swingCells"] * cell, rc["swingMinM"])
    amp = swing * max(rc["swingAmp"], rc["swingShare"] * lam / cell)
    wy = (amp * noise.fbm(d, R / lam, 2, seed)).reshape(H, W).astype(np.float64)
    wx = (amp * noise.fbm(d, R / lam, 2, seed + 1)).reshape(H, W).astype(np.float64)
    return _lines(chan, A, rec, py, px, wy, wx, rc["linePasses"])


# ------------------------------------------------------------------------------------- least runs
@njit(cache=True, inline="always")
def _wz(z, Wt, ctop, Wtot):
    k = math.floor(z / ctop)
    zz = (z - k * ctop) / 0.25
    i0 = int(zz)
    if i0 < 0:
        i0 = 0
    if i0 > Wt.shape[0] - 2:
        i0 = Wt.shape[0] - 2
    f = zz - i0
    return k * Wtot + Wt[i0] * (1.0 - f) + Wt[i0 + 1] * f


@njit(cache=True, inline="always")
def _cost(j, i, y, x, zt, half, rs, rag, erod, tp, py, px, ry, rx, cy, cx, k, cell, Wt, ctop, Wtot):
    """Sample (j, i)'s run from source (y, x): (U, run, W(floor + pediment), signed run). The source is the segment
    from its line position to its receiver's, its floor, half width and retreat taken along it: walls are offsets
    of the line, not discs (or squares) strung on its samples."""
    ay = py[y, x]
    ax = px[y, x]
    zs = zt[y, x]
    hs = half[y, x]
    rr = rs[y, x]
    yr = ry[y, x]
    if yr >= 0:
        xr = rx[y, x]
        vy = py[yr, xr] - ay
        vx = px[yr, xr] - ax
        vv = vy * vy + vx * vx
        if vv > 1e-12:
            t = ((j - ay) * vy + (i - ax) * vx) / vv
            if t < 0.0:
                t = 0.0
            elif t > 1.0:
                t = 1.0
            ay += t * vy
            ax += t * vx
            zs += t * (zt[yr, xr] - zs)
            hs += t * (half[yr, xr] - hs)
            rr += t * (rs[yr, xr] - rr)
    ey = j - ay
    ex = i - ax
    de = math.hypot(ey, ex)
    a = abs(ey * cy + ex * cx)
    b = abs(ex * cy - ey * cx)
    dq = a if a > b else b
    dd = cell * (de + k * (dq - de)) - hs
    if dd < 0.0:
        dd = 0.0
    ret = rr * rag[j, i]
    sg = (dd - ret) * erod[j, i]
    if dd < ret:
        zf = zs + tp[j, i] * dd
    else:
        zf = zs + tp[j, i] * ret
    wf = _wz(zf, Wt, ctop, Wtot)
    run = sg if sg > 0.0 else 0.0
    return wf + run, run, wf, sg


@njit(parallel=True, cache=True)
def _jfa(sy, sx, U, O, sy2, sx2, U2, O2, zt, half, rs, rag, erod, tp, py, px, ry, rx, jy, jx, jk, cell, step, Wt, ctop,
         Wtot):
    H, W = U.shape
    for j in prange(H):
        for i in range(W):
            bu = U[j, i]
            bo = O[j, i]
            by = sy[j, i]
            bx = sx[j, i]
            cy = jy[j, i]
            cx = jx[j, i]
            k = jk[j, i]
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
                    if y == by and x == bx:
                        continue
                    u, run, _, _ = _cost(j, i, y, x, zt, half, rs, rag, erod, tp, py, px, ry, rx, cy, cx, k, cell, Wt,
                                         ctop, Wtot)
                    if u < bu:
                        bu = u
                        bo = run
                        by = y
                        bx = x
            U2[j, i] = bu
            O2[j, i] = bo
            sy2[j, i] = by
            sx2[j, i] = bx


@njit(parallel=True, cache=True)
def _parts(sy, sx, zt, half, rs, rag, erod, tp, py, px, ry, rx, jy, jx, jk, cell, Wt, ctop, Wtot, WF, SG):
    """Each sample's least run from its chosen source in two parts, W(floor + pediment) and the signed run (negative
    inside the retreat), so U = WF + max(SG, 0) can be read between samples with its kink where it is."""
    H, W = sy.shape
    for j in prange(H):
        for i in range(W):
            y = sy[j, i]
            if y < 0:
                continue
            _, _, wf, sg = _cost(j, i, y, sx[j, i], zt, half, rs, rag, erod, tp, py, px, ry, rx, jy[j, i], jx[j, i],
                                 jk[j, i], cell, Wt, ctop, Wtot)
            WF[j, i] = wf
            SG[j, i] = sg


def _steps(H, W):
    step = 1
    while step * 2 < max(H, W):
        step *= 2
    out = []
    while step >= 1:
        out.append(step)
        step //= 2
    return out + [2, 1]


def least_run(src, zt, half, rs, rag, erod, tp, py, px, cell, colm, joint=None, seg=None, parts=False):
    """For each sample the least, over the sources, of W(floor + pediment) + stretch * max(d - half - retreat, 0)
    (jump flooding): the land lane's 'runs'. Returns U, the run above the foot (off) and the source's row and
    column. colm None: a flat column (W = 0), so U is the least run above any source's floor (offm). seg: each
    source's receiver (row, column; -1 for none), so a source is the segment to it. parts: also W(floor + pediment)
    and the signed run of each sample's source (_parts)."""
    H, W = src.shape
    sy = np.where(src, np.arange(H)[:, None], -1).astype(np.int64)
    sx = np.where(src, np.arange(W)[None, :], -1).astype(np.int64)
    flat = colm is None
    Wt, ctop, Wtot = (np.zeros(2), 1e9, 0.0) if flat else (colm.Wt, colm.top, colm.Wtot)
    U = np.where(src, 0.0 if flat else colm.W(np.where(src, zt, 0.0)), 1e12)
    O = np.zeros((H, W))
    sy2, sx2, U2, O2 = sy.copy(), sx.copy(), U.copy(), O.copy()
    jy, jx, jk = joint if joint is not None else (np.ones((H, W)), np.zeros((H, W)), np.zeros((H, W)))
    ry, rx = seg if seg is not None else (np.full((H, W), -1, np.int64), np.zeros((H, W), np.int64))
    f8 = [np.ascontiguousarray(a, np.float64) for a in (zt, half, rs, rag, erod, np.broadcast_to(tp, (H, W)), py, px)]
    i8 = [np.ascontiguousarray(a, np.int64) for a in (ry, rx)]
    jt = [np.ascontiguousarray(a, np.float64) for a in (jy, jx, jk)]
    for st in _steps(H, W):
        _jfa(sy, sx, U, O, sy2, sx2, U2, O2, *f8, *i8, *jt, float(cell), st, Wt, ctop, Wtot)
        sy, sy2, sx, sx2, U, U2, O, O2 = sy2, sy, sx2, sx, U2, U, O2, O
    if not parts:
        return U, O, sy, sx
    WF, SG = U.copy(), np.full((H, W), -1e6)
    _parts(sy, sx, *f8, *i8, *jt, float(cell), Wt, ctop, Wtot, WF, SG)
    return U, O, sy, sx, WF, SG


@njit(parallel=True, cache=True)
def _jfa_seg(sy, sx, D, sy2, sx2, D2, py, px, ry, rx, step):
    H, W = D.shape
    for j in prange(H):
        for i in range(W):
            bd = D[j, i]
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
                    ay, ax = py[y, x], px[y, x]
                    vy, vx = ry[y, x] - ay, rx[y, x] - ax
                    L2 = vy * vy + vx * vx
                    t = 0.0
                    if L2 > 1e-12:
                        t = ((j - ay) * vy + (i - ax) * vx) / L2
                        t = min(max(t, 0.0), 1.0)
                    dd = (j - ay - t * vy) ** 2 + (i - ax - t * vx) ** 2
                    if dd < bd:
                        bd = dd
                        by = y
                        bx = x
            D2[j, i] = bd
            sy2[j, i] = by
            sx2[j, i] = bx


def segment_vector(chan, py, px, rec, cell, ax3):
    """For each sample the way (m, 3D on the tangent plane) to the nearest point of the channel's line, the
    segments from each channel sample's moved place to its receiver's (not to the nearest sample, whose way jumps
    along the line), and that segment's upper sample (rows, columns)."""
    H, W = chan.shape
    r = rec.reshape(H, W)
    ok = chan & (r >= 0)
    ok &= chan.ravel()[np.maximum(r, 0)].reshape(H, W)
    ry = np.where(ok, py.ravel()[np.maximum(r, 0)].reshape(H, W), py)
    rx = np.where(ok, px.ravel()[np.maximum(r, 0)].reshape(H, W), px)
    sy = np.where(chan, np.arange(H)[:, None], -1).astype(np.int64)
    sx = np.where(chan, np.arange(W)[None, :], -1).astype(np.int64)
    jj, ii = np.mgrid[0:H, 0:W]
    D = np.where(chan, (jj - py) ** 2 + (ii - px) ** 2, 1e18)
    sy2, sx2, D2 = sy.copy(), sx.copy(), D.copy()
    args = [np.ascontiguousarray(a, np.float64) for a in (py, px, ry, rx)]
    for st in _steps(H, W):
        _jfa_seg(sy, sx, D, sy2, sx2, D2, *args, st)
        sy, sy2, sx, sx2, D, D2 = sy2, sy, sx2, sx, D2, D
    has = sy >= 0
    y, x = np.maximum(sy, 0), np.maximum(sx, 0)
    ay, ax_ = py[y, x], px[y, x]
    vy, vx = ry[y, x] - ay, rx[y, x] - ax_
    L2 = vy * vy + vx * vx
    t = np.clip(np.where(L2 > 1e-12, ((jj - ay) * vy + (ii - ax_) * vx) / np.maximum(L2, 1e-12), 0.0), 0, 1)
    fy = np.where(has, (ay + t * vy - jj) * cell, 1e6)
    fx = np.where(has, (ax_ + t * vx - ii) * cell, 0.0)
    return fx[..., None] * ax3[0] + fy[..., None] * ax3[1], sy, sx


def foot_vector(py, px, sy, sx, cell, ax3):
    """The way from each sample to its source's place, in metres, as a 3D vector on the tangent plane."""
    H, W = sy.shape
    jj, ii = np.mgrid[0:H, 0:W]
    ok = sy >= 0
    fy = np.where(ok, (py[np.maximum(sy, 0), np.maximum(sx, 0)] - jj) * cell, 1e6)
    fx = np.where(ok, (px[np.maximum(sy, 0), np.maximum(sx, 0)] - ii) * cell, 0.0)
    return fx[..., None] * ax3[0] + fy[..., None] * ax3[1]


# ------------------------------------------------------------------------------------- families and numbers
ROCK_KEYS = dict(a0="a0Km2", d0="d0M", cap="capM", dexp="depthExp", w0="widthM", wexp="widthExp", r0="retreatM",
                 rexp="retreatExp", rmax="retreatMaxM", run="runStretch", espread="erodSpread", ped="pedimentDeg")


def families(d, w, A_, seed, R, shape):
    """The three families' shares: rock and range weights, each made ragged by a noise and stepped at one half
    (rn, gn), the rest soft; the soft areas' own shares; and the rock's strip (how far its top is stripped to the
    caprock)."""
    F = A_["front"]
    rw = w[..., JUND] + w[..., MESA] + w[..., CANY]
    gw = w[..., RANGES]
    n1 = F["amp"] * noise.fbm(d, R / F["wavelengthM"], F["octaves"], seed + 301).reshape(shape)
    n2 = F["amp"] * noise.fbm(d, R / F["wavelengthM"], F["octaves"], seed + 303).reshape(shape)
    rq, gq = rw + n1, gw + n2
    b = F["band"]
    rn, gn = ss(0.5 - b, 0.5 + b, rq), ss(0.5 - b, 0.5 + b, gq)
    t = rn + gn
    k = np.where(t > 1, 1 / np.maximum(t, 1e-9), 1.0)
    rn, gn = rn * k, gn * k
    sw = np.stack([w[..., ERG], w[..., CHOTT], w[..., FLATS]], -1).astype(np.float64)
    s = sw.sum(-1, keepdims=True)
    sw = np.where(s > 1e-6, sw / np.maximum(s, 1e-9), np.array([0.0, 0.0, 1.0]))
    strip = sum(w[..., k] * A_[AREAS[k]]["numbers"]["strip"] for k in ROCK)
    strip = np.where(rw > 1e-6, strip / np.maximum(rw, 1e-9), 1.0)
    return dict(rw=rw, gw=gw, rq=rq, gq=gq, rn=rn, gn=gn, soft=1 - rn - gn, sw=sw, strip=strip)


GEOMETRIC = ("a0", "w0", "r0", "rmax")


def rock_params(w, A_):
    """The bedded rock's numbers at each sample: the rock areas' numbers weighted, the sizes (head area, widths,
    retreats) geometrically, so a mesa country's kilometres of retreat do not swamp a canyon land beside it."""
    rw = sum(w[..., k] for k in ROCK)
    ok = rw > 1e-6
    out = {}
    for key, name in ROCK_KEYS.items():
        vals = [A_[AREAS[k]]["numbers"][name] * (1e6 if key == "a0" else 1.0) for k in ROCK]
        if key in GEOMETRIC:
            v = np.exp(sum(w[..., k] * math.log(x) for k, x in zip(ROCK, vals)) / np.maximum(rw, 1e-9))
        else:
            v = sum(w[..., k] * x for k, x in zip(ROCK, vals)) / np.maximum(rw, 1e-9)
        out[key] = np.where(ok, v, vals[-1])
    return out


def range_params(shape, A_):
    P = A_["ranges"]["numbers"]
    return {key: np.full(shape, P[name] * (1e6 if key == "a0" else 1.0)) for key, name in ROCK_KEYS.items()}


def front_of(q, cell, ax3):
    """The signed distance (m) into a family from where its ragged weight q passes one half, (q - 1/2) / |grad q|,
    and the unit way up q: a smooth front, not the staircase of the samples on either side of it."""
    gy, gx = np.gradient(q, cell)
    gm = np.maximum(np.hypot(gx, gy), 1e-9)
    sd = np.clip((q - 0.5) / gm, -1e6, 1e6)
    return sd, (gx / gm)[..., None] * ax3[0] + (gy / gm)[..., None] * ax3[1]


def carve(hf, A, rec, order, cell, dirs, ax3, colm, tilt, P, chan, plain_src, exitmask, pfloor, a0lev, seed, R, rc,
          floor_min=None, swing=1.0, front=None, A_depth=None, lines=False, jointed=False, ground=None):
    """Channels, their floors and the least run to them, with the plain samples (plain_src) as floors too, or the
    plain beside a smooth front (front: front_of's distance and way): U there is W(plain + tilt) + stretch * the
    distance into the rock. A floor is the filled ground less depth(A), never rising downstream, never below the
    plain its water leaves by (exitmask, pfloor) nor below floor_min. Returns U, off and the way to the source
    (foot). A_depth: the drained area the depth and widths grow by (default A; L2 passes L1's beside its lines).
    lines: also the way to the nearest channel line and its drained area (line, lla), which L2 draws again.
    Also offm: the least run above any source's floor (no column), continuous where off jumps between sources.
    ground: the unfilled ground (L2 passes L1's); a floor is cut from it where the fill stands higher, since a
    fill's level is set by a spill that may lie past one tile's apron and not its neighbour's (their floors
    parted by up to 10 m and drew the tile's edge across a mesa)."""
    H, W = A.shape
    Ar = np.maximum(A if A_depth is None else A_depth, 1.0) / P["a0"]
    depth = np.minimum(P["d0"] * Ar ** P["dexp"], P["cap"]) * ss(rc["headTaper"][0], rc["headTaper"][1], A / a0lev)
    if ground is not None:
        hf = np.minimum(hf, ground)
    floor = np.where(chan, hf - depth, np.inf)
    fmin = _exit_level(order, rec, exitmask.ravel(), pfloor.ravel().astype(np.float64)).reshape(H, W)
    floor = np.where(chan, np.maximum(floor, fmin), floor)
    if floor_min is not None:
        floor = np.where(chan, np.maximum(floor, floor_min), floor)
    # a channel's floor never stands above the ground it runs on (no raised lines), and never rises downstream:
    # last, or a floor raised to floor_min or lowered to the ground stood as a hump in its channel (716 of 5,522
    # links rose at Xelric Draw), and the canyon beaded about each, a rim pushed out wherever its floor sank
    floor = np.where(chan, np.minimum(floor, hf), floor)
    fl = floor.ravel().copy()
    _down(fl, rec, order, chan.ravel())
    floor = fl.reshape(H, W)
    src = chan | plain_src
    zt = np.where(chan, floor, pfloor) + tilt
    Arc = np.maximum(Ar, 1.0)
    half = np.where(chan, 0.5 * P["w0"] * Arc ** P["wexp"], 0.0)
    rs = np.where(chan, np.minimum(P["r0"] * Arc ** P["rexp"], P["rmax"]), 0.0).ravel()
    _ease(rs, rec, order, chan.ravel(), rc["retreatEase"] * cell)
    rs = rs.reshape(H, W)
    dd = dirs.reshape(-1, 3)
    # creased (billowed) noise: the walls hold back along its creases as sharp spurs, not round lobes
    rag = 10 ** (rc["retreatSpread"] * (2.5 * np.abs(noise.fbm(dd, R / rc["retreatWavelengthM"], 4, seed + 3, 0.6)) - 0.6)
                 + rc["retreatSpreadBig"] * noise.fbm(dd, R / rc["retreatBigWavelengthM"], 3, seed + 4))
    rag = np.clip(rag, *rc["retreatRange"])
    erod = stretch_of(dd, P, rc, seed, R, (H, W))
    tp = np.tan(np.radians(P["ped"]))
    py, px = line_pos(chan, A, rec, dirs, cell, rc, seed + 7, R, swing)
    jt = joints(dirs, ax3, rc, seed, R) if jointed else None
    rr = rec.reshape(H, W)
    cr = chan & (rr >= 0) & chan.ravel()[np.maximum(rr, 0)].reshape(H, W)
    seg = (np.where(cr, rr // W, -1), np.where(cr, rr % W, 0))
    U, O, sy, sx, wf, sg = least_run(src, zt, half, rs, rag.reshape(H, W), erod, tp, py, px, cell, colm, jt, seg, True)
    offm = least_run(src, zt, half, rs, rag.reshape(H, W), erod, tp, py, px, cell, None, jt, seg)[0]
    foot = foot_vector(py, px, sy, sx, cell, ax3)
    out = dict(chan=chan, floor=floor)
    if lines:
        if chan.any():
            lv, ly, lx = segment_vector(chan, py, px, rec, cell, ax3)
            Ad = Ar * P["a0"]
            out.update(line=lv, lla=np.where(ly >= 0, np.log10(np.maximum(Ad[np.maximum(ly, 0), np.maximum(lx, 0)], 1.0)), 0.0))
        else:
            out.update(line=np.full((H, W, 3), 1e6), lla=np.zeros((H, W)))
    if front is not None:
        sd, g3 = front
        run = erod * np.maximum(sd, 0.0)
        # the wall rises from the plain at its foot, a smooth floor: read at each sample, the plain's finest octaves
        # moved the rim tens of metres (a soft bed needs a long run for each metre) and dashed it two cells apart
        pf = ndimage.gaussian_filter(pfloor.astype(np.float64), rc["frontFloorM"] / cell, mode="nearest")
        Uf = colm.W(pf + tilt) + run
        better = Uf < U
        U, O = np.where(better, Uf, U), np.where(better, run, O)
        wf, sg = np.where(better, colm.W(pf + tilt), wf), np.where(better, erod * sd, sg)
        foot = np.where(better[..., None], -np.maximum(sd, 0.0)[..., None] * g3, foot)
        offm = np.minimum(offm, run)
    out.update(U=U, off=O, foot=foot, offm=offm, wf=wf, sg=sg)
    return out


def joints(dirs, ax3, rc, seed, R):
    """The rock's two joint sets, at right angles, as the way a wall's distance is measured: d = de + share (dq - de),
    de the straight distance and dq the larger of its parts along and across the joints, so a wall runs along a joint
    and a rim turns its corners square (Canyonlands' Needles and grabens, the joint-bounded fins of Arches). The way
    is a slowly turning field of position (a 3D noise vector laid in the ground's plane), read in the grid's own
    axes; the share fades where that vector is short. Returns (j, i components, share) or None."""
    J = rc.get("joints")
    if not J or J["share"] <= 0:
        return None
    d = dirs.reshape(-1, 3)
    v = np.stack([noise.fbm(d, R / J["wavelengthM"], 2, seed + 171 + 13 * k) for k in range(3)], -1).reshape(dirs.shape)
    v = v - (v * dirs).sum(-1, keepdims=True) * dirs
    cx, cy = (v * ax3[0]).sum(-1), (v * ax3[1]).sum(-1)
    n = np.hypot(cx, cy)
    share = J["share"] * ss(J["fade"][0], J["fade"][1], n)
    n = np.maximum(n, 1e-9)
    return cy / n, cx / n, share


def surface(U, top, tilt, colm):
    """The ground the column stands at for runs U, capped by the plateau."""
    return np.minimum(colm.Winv(U) - tilt, top)


def bite_cut(bite, offm):
    """The run the rim's bite takes off (or, negative, puts on), gated by offm (the least run above any floor, which
    is continuous) and never more than it, so never below a floor. Gated by off (the run above the chosen source's
    foot), which jumps wherever the least run changes to a source of another floor, the bite and the gullies stepped
    along those edges: straight-sided steps and octagons drawn through a level's cells."""
    return np.minimum(ss(0, 60, offm) * bite, offm)


def gully_cut(U, soft, top, tilt, colm, dirs, ax3, stretch, cell, spacings, rc, seed, R):
    """V gullies down the walls, as run taken out of U: a gully is a notch in plan, which takes a soft rim back as an
    alcove and runs down the wall. The noise is read at the rim up-slope, found from U itself ((W(rim) - U) / stretch
    up the runs' gradient), so a gully holds the whole way down a wall and is continuous wherever U is; cut where the
    bed is soft. spacings: (index in the recipe's ladder, metres), so a gully has the same noise at every level.
    The caller keeps the cut above the floor (offm)."""
    cut = np.zeros(U.shape)
    if not spacings:
        return cut
    gy, gx = np.gradient(U, cell)
    g3 = gx[..., None] * ax3[0] + gy[..., None] * ax3[1]
    g3 /= np.maximum(np.linalg.norm(g3, axis=-1, keepdims=True), 1e-12)
    upw = np.clip(colm.W(top + tilt) - U, 0, None) / stretch
    f = dirs + (upw / R)[..., None] * g3
    f = (f / np.linalg.norm(f, axis=-1, keepdims=True)).reshape(-1, 3)
    for k, sp in spacings:
        g = noise.ridged(f, R / (2 * sp), 1, seed + 31 * k).reshape(U.shape)
        cut += rc["gullyDepthShare"] * sp * g * g
    return cut * soft


def carved(U, offm, bite, top, tilt, colm, dirs, ax3, stretch, cell, spacings, rc, seed, R, all_beds=False):
    """The ground from runs U with the rim's bite and the gullies taken out, never below a floor (offm). all_beds:
    gullies on every bed (the ranges), not the soft ones only."""
    U1 = U - bite_cut(bite, offm)
    softr = 1.0 if all_beds else 1 - ss(rc["gullySoftBelow"] - 0.05, rc["gullySoftBelow"] + 0.05,
                                         colm.hard(surface(U1, top, tilt, colm) + tilt))
    U2 = U1 - np.minimum(gully_cut(U1, softr, top, tilt, colm, dirs, ax3, stretch, cell, spacings, rc, seed, R),
                         np.maximum(offm - (U - U1), 0.0))
    return surface(U2, top, tilt, colm)


def stretch_of(d, P, rc, seed, R, shape):
    """The run's stretch at each sample (rock that is not even), as carve makes it: a function of position."""
    return P["run"] * 10 ** (P["espread"] * noise.fbm(d, R / rc["erodWavelengthM"], 3, seed).reshape(shape))


def gully_spacings(cell, rc, nums):
    lo = max(nums["gullyCells"] * cell, nums["gullyMinM"])
    return [(k, sp) for k, sp in enumerate(rc["gullySpacingsM"]) if sp >= lo]


# ------------------------------------------------------------------------------------- the sand
def land_xz(d, recipe):
    """Chart metres (x east, z north) of directions on the land lane's chart about the region's centre: the frame
    the dunes are laid in, the same for every window."""
    rg = recipe["region"]
    ch = Chart(rg["centreLatDeg"], rg["centreLonDeg"], recipe["body"]["radiusKm"] * 1000.0)
    return chart_xy(ch, d)


_DUNES = {}


def dune_source(recipe):
    """The planet's dunes (dunefield.py: dunes v001's published tori read anywhere by position) when the recipe's
    areas.erg.dunefield asks for them and the fields are published: (module, fields, inputs), else None (then
    erg_relief's procedural stand-in). Loaded once; kindsKept kinds of tori live at a time (56 MB each)."""
    df = recipe["areas"]["erg"].get("dunefield")
    if not df:
        return None
    key = int(df.get("kindsKept", 2))
    if key not in _DUNES:
        import dunefield as DF
        F = DF.published(keep=key)
        _DUNES[key] = None if F is None else (DF, F, DF.PlanetInputs())
        if F is None:
            log("dunefield: no published dune fields; erg_relief's stand-in")
    return _DUNES[key]


def erg_relief(d, cell, cover, recipe, seed, kind):
    """The erg's relief at directions d (M, 3), a function of position alone (until dunes.py's published tori are
    read here): 'draa', linear megadunes along the sand-moving wind, crests sharp, flanks concave, their spacing
    and height from the recipe; 'dunes', transverse dunes across it, a long stoss slope and a slip face at the
    repose downwind, riding full on the draa's flanks and a quarter in its troughs. Returns metres and the share
    of each sample low between dunes (interdune)."""
    P = recipe["areas"]["erg"]["numbers"]
    R = recipe["body"]["radiusKm"] * 1000.0
    x, z = land_xz(d, recipe)
    b = math.radians(P["towardDeg"])
    u = x * math.sin(b) + z * math.cos(b)
    v = x * math.cos(b) - z * math.sin(b)
    fill = ss(0.05, 0.3, cover)
    D = P["draa"]
    lam = D["spacingM"]
    vw = v + 0.35 * lam * noise.fbm(d, R / (3 * lam), 3, seed + 701) + 0.12 * lam * noise.fbm(d, R / (0.7 * lam), 2, seed + 703)
    t = vw / lam - np.floor(vw / lam)
    ridge = (1 - np.abs(2 * t - 1)) ** 1.6
    draa = ridge * (0.65 + 0.35 * noise.fbm(d, R / (4 * lam), 2, seed + 705))
    if kind == "draa":
        crest = D["crestM"][0] + (D["crestM"][1] - D["crestM"][0]) * ss(0.3, 1.0, cover)
        return (draa - 0.33) * crest * fill, ss(0.3, 1, cover) * (ridge < P["interdune"]["belowCrestShare"])
    S = P["dunes"]
    lam = S["spacingM"]
    crest = (S["crestM"][0] + (S["crestM"][1] - S["crestM"][0]) * ss(0.3, 1.0, cover)) * (0.55 + 0.45 * noise.fbm(d, R / (5 * lam), 2, seed + 711))
    crest = crest * (0.25 + 0.75 * ss(0.15, 0.6, draa))
    uw = u + 0.45 * lam * noise.fbm(d, R / (2.5 * lam), 3, seed + 713) + 0.1 * lam * noise.fbm(d, R / (0.6 * lam), 2, seed + 715)
    t = uw / lam - np.floor(uw / lam)
    lee = np.clip(crest / math.tan(math.radians(S["reposeDeg"])) / lam, 0.06, 0.35)
    y = np.where(t < 1 - lee, t / (1 - lee), (1 - t) / lee)
    y = ss(0.0, 1.0, y) * 0.3 + 0.7 * y
    return (y - 0.45) * crest * fill, ss(0.3, 1, cover) * (y < P["interdune"]["belowCrestShare"])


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


# ------------------------------------------------------------------------------------- the soft ground
def soft_heights(dirs, cell, lam_lo, base, w, cfloor, masks, recipe, seed, mode):
    """The soft areas' grounds at this grid (chott, erg, flats) blended by their own shares. mode: 'L1' (draa),
    'L2' (nothing new on the sand) or 'win' (dunes at fine cells, crust)."""
    A_ = recipe["areas"]
    R = recipe["body"]["radiusKm"] * 1000.0
    lv = A_["levels"]
    H, W = base.shape
    d = dirs.reshape(-1, 3).astype(np.float64)
    hk = {}
    info = dict(pan=np.zeros((H, W)), margin=np.zeros((H, W)), interdune=np.zeros((H, W)))
    sw = np.stack([w[..., ERG], w[..., CHOTT], w[..., FLATS]], -1).astype(np.float64)
    s = sw.sum(-1, keepdims=True)
    sw = np.where(s > 1e-6, sw / np.maximum(s, 1e-9), np.array([0.0, 0.0, 1.0]))
    cover = np.clip(np.maximum(masks[..., 1], masks[..., 4]), 0, 1).astype(np.float64)

    ok = cfloor > -1e3
    if float(w[..., CHOTT].max()) > 1e-3 and ok.any():
        P = A_["chott"]["numbers"]
        fl = np.where(ok, cfloor, base)
        g = base - fl
        rag = band_list(d, "fbm", P["rag"], lam_lo, 1e12, seed + 87, R).reshape(H, W)
        L = np.maximum(P["shoreM"] - rag, 0.1)
        e = np.maximum(g - L, 0)
        hc = fl + P["floorNoiseM"] * noise.fbm(d, R / 200.0, 3, seed + 81).reshape(H, W) + e + L * ss(0, 3 * P["shoreM"], e)
        pan = ((g < L) & ok).astype(np.float64)
        if mode == "win":
            for k, (below, size, r0, r1) in enumerate(P["crust"]):
                if cell <= below:
                    f21 = crust(d, R, float(size), seed + 83 + k).reshape(H, W)
                    rh = r0 + (r1 - r0) * (0.5 + 0.5 * noise.fbm(d, R / (8.0 * size), 2, seed + 85 + k).reshape(H, W))
                    hc = hc + rh * (1 - ss(0.0, 0.12, f21)) * pan
        hk[CHOTT] = np.where(ok, hc, base)
        wc = ss(0.25, 0.5, w[..., CHOTT])
        info["pan"] = pan * wc
        info["margin"] = (1 - ss(0, P["marginM"], e)) * (1 - pan) * ss(0.05, 0.3, w[..., CHOTT]) * ok

    if float(w[..., ERG].max()) > 1e-3 and mode != "L2":
        P = A_["erg"]["numbers"]
        kind = "draa" if mode == "L1" else "dunes"
        if kind == "draa" or cell <= P["dunes"]["spacingM"] / P["dunes"]["cellsAtLeast"]:
            src = dune_source(recipe)
            if src is not None:
                DF, F, I = src
                rel, inter = DF.erg_relief_at(d, I.l1_cell() if kind == "draa" else cell, cover.ravel(), None, seed, kind, F, I)
            else:
                rel, inter = erg_relief(d, cell, cover.ravel(), recipe, seed, kind)
            hk[ERG] = base + rel.reshape(H, W)
            info["interdune"] = inter.reshape(H, W) * ss(0.05, 0.3, w[..., ERG])
        elif mode == "win":
            # too coarse for the small dunes: the draa's corridors still lie on the ground (dark lag and gravel
            # between the ridges, what shows a sand sea's grain from orbit); their heights are the level's
            src = dune_source(recipe)
            if src is not None:
                DF, F, I = src
                _, inter = DF.erg_relief_at(d, cell, cover.ravel(), None, seed, "draa", F, I)
                info["interdune"] = inter.reshape(H, W) * ss(0.05, 0.3, w[..., ERG])
    h = sw[..., 0] * hk.get(ERG, base) + sw[..., 1] * hk.get(CHOTT, base) + sw[..., 2] * base
    return h, info


def buried(w, masks, Wd):
    """The share of a wadi the erg's sand buries, 0..1: no wash line runs across a living sand sea (the Grand Erg
    Oriental's wadis end at its edge, under the dunes), where the erg's weight and the sand's cover are both high."""
    b = Wd.get("buriedBy")
    if not b:
        return 0.0
    cover = np.clip(np.maximum(masks[..., 1], masks[..., 4]), 0, 1)
    return ss(*b["ergWeight"], w[..., ERG]) * ss(*b["sandCover"], cover)


def wadi_shape(A, Wd):
    a = np.maximum(A, 1.0) / 1e6
    wk, we, wlo, whi = Wd["widthM"]
    dk, de, dlo, dhi = Wd["depthM"]
    return np.clip(wk * a ** we, wlo, whi), np.clip(dk * a ** de, dlo, dhi)


def wadi_cut(dist, A, cell, Wd):
    """A wadi's cut at distance dist (m) from its line: a flat bed with short steep banks, a metre or a few below
    the plain; narrower than 1.5 cells it is spread over 1.5 cells and made shallower to keep its section."""
    width, depth = wadi_shape(A, Wd)
    hw = 0.5 * np.maximum(width, 1.5 * cell)
    depth = depth * np.minimum(1.0, width / (1.5 * cell))
    prof = 1 - ss(Wd["bankShare"], 1.0, dist / hw)
    return depth * prof, prof, width


def fan_fill(h, hard, soft, cell, A, rec, hf, Fp):
    """Fans: a cone from each channel's mouth where it leaves rock or range for the plain, at Fp's slope, its apex
    standing above the mouth so the cone reaches out to its length; only on soft ground."""
    H, W = h.shape
    rf = rec.copy()
    rf[rf < 0] = np.arange(rf.size)[rf < 0]
    hv = hard.ravel()
    apex = (A.ravel() >= Fp["headKm2"] * 1e6) & (hv >= 0.5) & (hv[rf] < 0.5)
    q = np.nonzero(apex)[0]
    if not q.size:
        return np.zeros((H, W))
    q = q[np.argsort(-A.ravel()[q], kind="stable")][: Fp["most"]]
    ay, ax = np.divmod(q, W)
    tanf = math.tan(math.radians(Fp["slopeDeg"]))
    al = np.minimum(Fp["lengthM"] * (A.ravel()[q] / 1e6) ** Fp["lengthExp"], Fp["maxLengthM"])
    ah = h.ravel()[rf[q]] + np.minimum(al * tanf * Fp["apexShare"], Fp["maxFillM"])
    fh = cones(H, W, cell, ay.astype(np.int64), ax.astype(np.int64), ah.astype(np.float64), al.astype(np.float64), tanf)
    return np.clip(fh - h, 0, Fp["maxFillM"]) * soft


# ------------------------------------------------------------------------------------- one level
def _range_envelope(d, base, relief, fam, P, seed, R, shape):
    mg = ss(0.5, 0.95, fam["gq"])
    crest = (1 - P["crestShare"]) + P["crestShare"] * noise.ridged(d, R / P["crestWavelengthM"], 3, seed + 93).reshape(shape)
    E = base + relief * P["raise"] * mg * crest
    rough = relief * P["roughShare"] * mg * noise.fbm(d, R / P["roughWavelengthM"], 4, seed + 95).reshape(shape)
    return E, rough, base - relief * P["drop"] * mg


def range_tilt(d, A_, seed, R, shape):
    P = A_["ranges"]["numbers"]
    return P["tiltM"] * noise.fbm(d, R / P["tiltWavelengthM"], 2, seed + 97).reshape(shape)


def level(dirs, cell, parent, areas, recipe, seed, up=None, up_cell=None, band_cell=None):
    """One level on one grid (an L1 or L2 tile, or a synthetic window): the drainage, the carvings, fans and wadis.
    parent: the 2 km map at dirs (L1: height, masks, smooth, relief, chott_floor); up: the coarser level's fields at
    dirs (L2). band_cell: the level's nominal cell, which splits the detail octaves between levels (a tile's
    own cell, which varies over the face, would let an octave fall in two levels or none). Returns the level's
    fields (see TILE_FIELDS) and its own picture 'h'."""
    A_ = recipe["areas"]
    R = recipe["body"]["radiusKm"] * 1000.0
    lv, rc = A_["levels"], A_["rock"]
    col, colg = Column(A_["column"]), Column(A_["ranges"]["numbers"]["column"])
    H, W = dirs.shape[:2]
    d = dirs.reshape(-1, 3).astype(np.float64)
    w = areas.astype(np.float64)
    fine = up is not None
    bc = cell if band_cell is None else band_cell
    lam_lo, lam_hi = 2.0 * bc, (2.0 * up_cell if fine else 1e12)
    fam = families(d, w, A_, seed, R, (H, W))
    detail = _detail(dirs, bc, w, recipe, seed, lam_hi)
    rough = band_list(d, "fbm", [(lam, rc["routeM"] * a) for lam, a in ladder(rc["routeWavelengthM"], rc["routeHurst"])],
                      lam_lo, 1e12, seed + 5, R).reshape(H, W).astype(np.float64)
    ax3 = axes(dirs)
    m = parent["masks"]
    cl = A_["column"]
    if not fine:
        base = parent["height"].astype(np.float64) + detail
        tilt = col.top - parent["smooth"] + cl["tiltM"] * noise.fbm(d, R / cl["tiltWavelengthM"], 2, seed + 17).reshape(H, W)
        cap = col.top - tilt + cl["stripM"] * noise.fbm(d, R / cl["stripWavelengthM"], 3, seed + 19).reshape(H, W)
        top = fam["strip"] * cap + (1 - fam["strip"]) * base
        relief, cfloor = parent["relief"], parent["chott_floor"]
    else:
        base = up["hs"] + detail
        top = up["top"] + (1 - fam["strip"]) * detail
        tilt, relief, cfloor = up["tilt"], up["relief"], up["cfloor"]
    tiltg = range_tilt(d, A_, seed, R, (H, W))
    h_soft, sinfo = soft_heights(dirs, cell, lam_lo, base, w, cfloor, m, recipe, seed, "L2" if fine else "L1")
    rock_live = float(fam["rw"].max()) > 1e-3
    rng_live = float(fam["gw"].max()) > 1e-3
    bite = band_list(d, "billow", rc["bite"], lam_lo, 1e12, seed + 21, R).reshape(H, W).astype(np.float64)
    PG = A_["ranges"]["numbers"]
    h_rock = h_rng = h_soft
    E = base
    roughG = 0.0
    if fine:
        if rock_live:
            h_rock = surface(up["U"], top, tilt, col)
        if rng_live:
            E = up["E"]
            h_rng = surface(up["Ug"], E, tiltg, colg)
            _, roughG, _ = _range_envelope(d, base, relief, fam, PG, seed, R, (H, W))
        comp = fam["rn"] * h_rock + fam["gn"] * (h_rng + roughG) + fam["soft"] * h_soft
    else:
        if rng_live:
            E, roughG, _ = _range_envelope(d, base, relief, fam, PG, seed, R, (H, W))
        comp = fam["rn"] * top + fam["gn"] * (E + roughG) + fam["soft"] * h_soft
    out = dict(top=top, tilt=tilt, relief=relief, cfloor=cfloor, E=E)
    zero3 = np.zeros((H, W, 3))

    if rock_live or rng_live:
        hfr, Aa, rec, order = route(comp + rough, cell)
        hf = hfr - rough
    # bedded rock ---------------------------------------------------------------------------------------
    if rock_live:
        P = rock_params(w, A_)
        a0l = np.maximum(P["a0"], rc["headCells"] * cell * cell)
        rockish = fam["rq"] >= 0.5
        chan = (Aa >= a0l) & rockish
        if fine:
            # L1's channels drawn again at this cell: its lines are channels here too, as deep as L1 had them (its
            # drained area beside them, its floor below), with this level's own channels and its own front; L1's
            # runs stand only where their source lies beyond this tile's apron
            # L1's floor here, never above L1's ground (off read between L1's samples, where it jumps from one source
            # to another, can fall short and put that floor on the plateau: raised channels, closed hollows)
            floor_min = np.minimum(col.Winv(up["U"] - up["off"]) - tilt, surface(up["U"], top, tilt, col))
            foot_up = np.stack([up["fx"], up["fy"], up["fz"]], -1)
            dl = np.linalg.norm(np.stack([up["lx"], up["ly"], up["lz"]], -1), axis=-1)
            on_line = (dl < rc["lineCells"] * cell) & (up["lla"] > 0) & rockish
            # the drained area a channel's depth, width and retreat grow by is L1's beside its lines and never more
            # than L1's head elsewhere: this level's own area stops at its tile's apron, so two tiles gave one channel
            # retreats 126 m apart and stood a butte on one side of their blend band only (north seam 25 m P95)
            a0_up = np.maximum(P["a0"], rc["headCells"] * up_cell ** 2)
            A_depth = np.where(dl < up_cell, 10 ** up["lla"], np.minimum(Aa, a0_up))
            # a line drawn from L1 goes on down this level's own routing to an outlet: no chain of it ends in a pit
            chan = _onward((chan | on_line).ravel(), rec, order, rockish.ravel()).reshape(H, W)
            r = carve(hf, Aa, rec, order, cell, dirs, ax3, col, tilt, P, chan, np.zeros_like(chan), ~rockish,
                      h_soft, a0l, seed + 40, R, rc, floor_min, A_depth=A_depth, front=front_of(fam["rq"], cell, ax3),
                      jointed=True, ground=comp)
            reach = lv["tiles"]["L2"]["apron"] * cell
            far = up["U"] + col.Wtot * (1 - ss(0.5 * reach, 0.9 * reach, np.linalg.norm(foot_up, axis=-1)))
            better = r["U"] <= far
            U = np.where(better, r["U"], far)
            off = np.where(better, r["off"], up["off"])
            offm = np.minimum(r["offm"], up["offm"])
            foot = np.where(better[..., None], r["foot"], foot_up)
            wf, sg = np.where(better, r["wf"], far), np.where(better, r["sg"], 0.0)
        else:
            r = carve(hf, Aa, rec, order, cell, dirs, ax3, col, tilt, P, chan, np.zeros_like(chan), ~rockish, h_soft, a0l,
                      seed + 40, R, rc, front=front_of(fam["rq"], cell, ax3), lines=True, jointed=True)
            U, off, foot, offm, wf, sg = r["U"], r["off"], r["foot"], r["offm"], r["wf"], r["sg"]
            out.update(lx=r["line"][..., 0], ly=r["line"][..., 1], lz=r["line"][..., 2], lla=r["lla"])
        h_rock = carved(U, offm, bite, top, tilt, col, dirs, ax3, stretch_of(d, P, rc, seed + 40, R, (H, W)), cell,
                        gully_spacings(cell, rc, A_["mesas"]["numbers"]), rc, seed + 60, R)
    else:
        U, off, foot, offm = col.W(h_soft + tilt), np.zeros((H, W)), zero3, np.zeros((H, W))
        wf, sg = U, np.zeros((H, W))
    for k in ("lx", "ly", "lz"):
        out.setdefault(k, np.full((H, W), 1e6 if k == "ly" else 0.0))
    out.setdefault("lla", np.zeros((H, W)))
    # the signed run is kept only a few cells below zero: its kink at zero is what a window draws again
    sg = np.maximum(sg, -rc["kink"]["floorCells"] * cell)
    out.update(U=U, off=off, offm=offm, wf=wf, sg=sg, fx=foot[..., 0], fy=foot[..., 1], fz=foot[..., 2])
    # ranges --------------------------------------------------------------------------------------------
    if rng_live:
        Pg = range_params((H, W), A_)
        a0g = np.maximum(Pg["a0"], rc["headCells"] * cell * cell)
        rangy = fam["gq"] >= 0.5
        chan = (Aa >= a0g) & rangy
        if fine:
            floor_min = np.minimum(colg.Winv(up["Ug"] - up["offg"]) - tiltg, surface(up["Ug"], E, tiltg, colg))
            r = carve(hf, Aa, rec, order, cell, dirs, ax3, colg, tiltg, Pg, chan, np.zeros_like(chan), ~rangy, h_soft, a0g,
                      seed + 45, R, rc, floor_min, PG["swing"], ground=comp)
            foot_up = np.stack([up["gx"], up["gy"], up["gz"]], -1)
            better = r["U"] < up["Ug"]
            Ug = np.where(better, r["U"], up["Ug"])
            offg = np.where(better, r["off"], up["offg"])
            offgm = np.minimum(r["offm"], up["offgm"])
            footg = np.where(better[..., None], r["foot"], foot_up)
        else:
            _, _, fmin = _range_envelope(d, base, relief, fam, PG, seed, R, (H, W))
            r = carve(hf, Aa, rec, order, cell, dirs, ax3, colg, tiltg, Pg, chan, np.zeros_like(chan), ~rangy, h_soft, a0g,
                      seed + 45, R, rc, fmin, PG["swing"], front=front_of(fam["gq"], cell, ax3))
            Ug, offg, footg, offgm = r["U"], r["off"], r["foot"], r["offm"]
        h_rng = carved(Ug, offgm, bite * PG["biteShare"], E, tiltg, colg, dirs, ax3, stretch_of(d, Pg, rc, seed + 45, R, (H, W)),
                       cell, gully_spacings(cell, rc, PG), rc, seed + 65, R, all_beds=True)
    else:
        Ug, offg, footg, offgm = colg.W(h_soft + tiltg), np.zeros((H, W)), zero3, np.zeros((H, W))
    out.update(Ug=Ug, offg=offg, offgm=offgm, gx=footg[..., 0], gy=footg[..., 1], gz=footg[..., 2])

    # compose, fans, wadis ------------------------------------------------------------------------------
    rn, gn, soft = fam["rn"], fam["gn"], fam["soft"]
    h = rn * h_rock + gn * h_rng + soft * h_soft
    hfr, A2, rec2, _ = drain(h + rough, cell)
    FL = A_["flats"]["numbers"]
    fill = fan_fill(h, rn + gn, soft, cell, A2, rec2, hfr - rough, FL["fan"]["L2" if fine else "L1"])
    if fill.max() > 0:
        h = h + fill
        hfr, A2, rec2, _ = drain(h + rough, cell)
    hs = h_soft + fill
    Wd = FL["wadi"]
    floorish = soft + rn * (1 - ss(0.5, 5, off)) + gn * (1 - ss(0.5, 5, offg))
    chan = (A2 >= Wd["headKm2"]["L2" if fine else "L1"] * 1e6) & (floorish > 0.5) & (sinfo["pan"] < 0.5)
    if chan.any():
        py, px = line_pos(chan, A2, rec2, dirs, cell, rc, seed + 97, R)
        wdisp, sy, sx = segment_vector(chan, py, px, rec2, cell, ax3)
        Aline = A2[np.maximum(sy, 0), np.maximum(sx, 0)]
        if fine:
            near = np.linalg.norm(np.stack([up["wx"], up["wy"], up["wz"]], -1), axis=-1) < up_cell
            Aline = np.where(near, np.maximum(Aline, 10 ** up["wla"]), Aline)
    else:
        wdisp = np.full((H, W, 3), 1e6)
        Aline = np.ones((H, W))
    cut, prof, _ = wadi_cut(np.linalg.norm(wdisp, axis=-1), Aline, cell, Wd)
    hpic = h - cut * np.clip(floorish, 0, 1) * (1 - sinfo["pan"]) * (1 - buried(w, m, Wd))
    out.update(hs=hs, wx=wdisp[..., 0], wy=wdisp[..., 1], wz=wdisp[..., 2], wla=np.log10(np.maximum(Aline, 1.0)),
               la=np.log10(np.maximum(A2, 1.0)), fan=fill, interdune=sinfo["interdune"], h=hpic)
    return out


# ------------------------------------------------------------------------------------- the tiles
TILE_FIELDS = ["hs", "top", "tilt", "relief", "cfloor", "E", "U", "off", "offm", "wf", "sg", "lx", "ly", "lz", "lla",
               "fx", "fy", "fz", "Ug", "offg", "offgm", "gx", "gy", "gz",
               "wx", "wy", "wz", "wla", "la", "fan", "interdune", "h"]
CUBIC = {"hs", "top", "E", "U", "Ug", "h", "off", "offg", "offm", "offgm", "wf", "sg"}
_TILES = OrderedDict()
# tiles kept in memory per level (about 21 MB an L1 tile, 7 MB an L2): LANDFORM_TILE_CACHE="L1,L2" overrides, for
# a process under a tight memory cap (CHAIN §7)
TILE_CACHE = dict(zip(("L1", "L2"), (int(v) for v in __import__("os").environ.get("LANDFORM_TILE_CACHE", "12,48").split(","))))


def clear_tiles():
    _TILES.clear()


def _rkey(recipe, seed, mp):
    return hashlib.sha1((json.dumps(recipe["areas"], sort_keys=True) + json.dumps(recipe["body"]) + str(seed) + str(mp.dir)).encode()).hexdigest()[:12]


def level_cell(recipe, name):
    """A level's nominal cell: the face's quarter circle over its cells (its true cell varies over the face)."""
    return recipe["body"]["radiusKm"] * 1000.0 * (np.pi / 2) / recipe["areas"]["levels"]["tiles"][name]["faceN"]


def make_tile(name, face, ti, tj, mp, recipe, seed):
    """One tile of a level on the cube's own grid: its core and apron, made from the 2 km map (L1) or from L1 read
    at its samples (L2)."""
    sp = recipe["areas"]["levels"]["tiles"][name]
    N, T, P = sp["faceN"], sp["tile"], sp["apron"]
    R = recipe["body"]["radiusKm"] * 1000.0
    idx = np.arange(ti * T - P, (ti + 1) * T + P)
    jdx = np.arange(tj * T - P, (tj + 1) * T + P)
    S, Tt = np.meshgrid(-1.0 + (2.0 * idx + 1.0) / N, -1.0 + (2.0 * jdx + 1.0) / N)
    dirs = cube.dirs_of(face, S, Tt)
    cell = cell_of(dirs, R)
    nominal = level_cell(recipe, name)
    areas = areas_at(dirs, mp, recipe)
    if name == "L1":
        F = level(dirs, cell, parent_at(dirs, mp, recipe, areas), areas, recipe, seed, band_cell=nominal)
    else:
        up, upcell = sample_level(dirs, "L1", mp, recipe, seed)
        _, m = sample_map(mp.H, mp.M, dirs)
        F = level(dirs, cell, dict(masks=m, wind_step=mp.wind_step), areas, recipe, seed, up=up, up_cell=upcell,
                  band_cell=nominal)
    out = dict(cell=cell)
    for k in TILE_FIELDS:
        a = np.asarray(F[k], np.float64)
        out[k] = ndimage.spline_filter(a, 3, mode="nearest") if k in CUBIC else a.astype(np.float32)
    return out


def get_tile(name, face, ti, tj, mp, recipe, seed, rkey):
    key = (name, int(face), int(ti), int(tj), rkey)
    if key in _TILES:
        _TILES.move_to_end(key)
        return _TILES[key]
    t = time.time()
    tile = make_tile(name, face, ti, tj, mp, recipe, seed)
    log(f"tile {name} face {face} ({ti}, {tj}) in {time.time() - t:.1f} s")
    _TILES[key] = tile
    while sum(1 for k in _TILES if k[0] == name) > TILE_CACHE[name]:
        _TILES.pop(next(k for k in _TILES if k[0] == name))
    return tile


def sample_level(dirs, name, mp, recipe, seed, fields=None):
    """A level's fields at any directions: the tiles round each point blended under linear tents (each tile weighs
    1 over its core and falls to 0 across a band about its edge, the weights summing to 1). Returns the fields and
    the level's nominal cell (see COARSE CONTEXT)."""
    sp = recipe["areas"]["levels"]["tiles"][name]
    N, T, P, B = sp["faceN"], sp["tile"], sp["apron"], sp["blend"]
    keys = fields or TILE_FIELDS
    rkey = _rkey(recipe, seed, mp)
    shape = dirs.shape[:-1]
    out = {k: np.zeros(shape) for k in keys}
    wsum = np.zeros(shape)
    nt = N // T
    for face in range(6):
        # the point on this face's chart, run past the face's edge where it lies just beyond it: a face-edge tile's
        # tent falls to 0 a band B past the edge, over the next face, so levels blend across a cube edge as across
        # any tile edge (the tiles' aprons already hold that ground)
        n, u, v = cube.FACES[face]
        dn = dirs @ n
        ok = dn > 0.5
        dn = np.where(ok, dn, 1.0)
        fx = (np.arctan((dirs @ u) / dn) * 4 / np.pi + 1) * 0.5 * N - 0.5
        fy = (np.arctan((dirs @ v) / dn) * 4 / np.pi + 1) * 0.5 * N - 0.5
        k = ok & (fx > -0.5 - B) & (fx < N - 0.5 + B) & (fy > -0.5 - B) & (fy < N - 0.5 + B)
        if not k.any():
            continue
        ti0, ti1 = max(int(np.floor((fx[k].min() - B + 0.5) / T)), 0), min(int(np.floor((fx[k].max() + B + 0.5) / T)), nt - 1)
        tj0, tj1 = max(int(np.floor((fy[k].min() - B + 0.5) / T)), 0), min(int(np.floor((fy[k].max() + B + 0.5) / T)), nt - 1)
        for ti in range(ti0, ti1 + 1):
            for tj in range(tj0, tj1 + 1):
                lo_x, hi_x = ti * T - 0.5, (ti + 1) * T - 0.5
                lo_y, hi_y = tj * T - 0.5, (tj + 1) * T - 0.5
                sel = k & (fx > lo_x - B) & (fx < hi_x + B) & (fy > lo_y - B) & (fy < hi_y + B)
                if not sel.any():
                    continue
                tile = get_tile(name, face, ti, tj, mp, recipe, seed, rkey)
                x, y = fx[sel], fy[sel]
                wt = (np.clip((x - lo_x + B) / (2 * B), 0, 1) * np.clip((hi_x + B - x) / (2 * B), 0, 1)
                      * np.clip((y - lo_y + B) / (2 * B), 0, 1) * np.clip((hi_y + B - y) / (2 * B), 0, 1))
                c = [y - (tj * T - P), x - (ti * T - P)]
                for key in keys:
                    v = ndimage.map_coordinates(tile[key], c, order=3 if key in CUBIC else 1, mode="nearest", prefilter=False)
                    out[key][sel] += wt * v
                wsum[sel] += wt
    ws = np.maximum(wsum, 1e-12)
    for key in keys:
        out[key] /= ws
        if key in ("off", "offg", "offm", "offgm"):
            out[key] = np.maximum(out[key], 0.0)
    return out, level_cell(recipe, name)


# ------------------------------------------------------------------------------------- a window
def kinked(lev, rc):
    """The runs U at a window's own cell with each wall's foot where it is: the level's U is a least run, a kink at
    every wall's foot (where the retreat ends) narrower than its cell, and read between samples that kink moved with
    the samples' phase: narrow canyons beaded and rims dashed one or two level cells apart. Its parts, W(floor +
    pediment) and the signed run, are each smooth, and max(signed run, 0) puts the kink back. Where the parts are
    mixed between two sources (their sum far from U, at the line where the least run changes source), U as read."""
    if "wf" not in lev:
        return lev["U"]
    Ur = lev["wf"] + np.maximum(lev["sg"], 0.0)
    t = rc["kink"]["trustM"]
    k = 1.0 - ss(t[0], t[1], np.abs(Ur - lev["U"]))
    return k * Ur + (1.0 - k) * lev["U"]


def finish(dirs, cell, lev, lev_cell, areas, masks, recipe, seed, wind_fn=None):
    """The ground at the window's own cell from a level's fields: the detail the level could not hold, the walls
    redrawn from its runs, gullies, the chott's shore and crust, dunes, wadis from its lines, then talus and the
    masks. No drainage: every step is local, so a window widened by a margin and cut back agrees with its
    neighbours."""
    A_ = recipe["areas"]
    R = recipe["body"]["radiusKm"] * 1000.0
    lv, rc = A_["levels"], A_["rock"]
    col, colg = Column(A_["column"]), Column(A_["ranges"]["numbers"]["column"])
    PG = A_["ranges"]["numbers"]
    H, W = dirs.shape[:2]
    d = dirs.reshape(-1, 3).astype(np.float64)
    w = areas.astype(np.float64)
    fam = families(d, w, A_, seed, R, (H, W))
    lam_lo = 2.0 * cell
    lam_hi = 2.0 * lev_cell if lev_cell > 1.01 * cell else lam_lo
    detail = _detail(dirs, cell, w, recipe, seed, lam_hi)
    base = lev["hs"] + detail
    top = lev["top"] + (1 - fam["strip"]) * detail
    tilt = lev["tilt"]
    tiltg = range_tilt(d, A_, seed, R, (H, W))
    ax3 = axes(dirs)
    h_soft, sinfo = soft_heights(dirs, cell, lam_lo, base, w, lev["cfloor"], masks, recipe, seed, "win")
    bite = band_list(d, "billow", rc["bite"], lam_lo, 1e12, seed + 21, R).reshape(H, W).astype(np.float64)
    rn, gn, soft = fam["rn"], fam["gn"], fam["soft"]
    h_rock = h_rng = h_soft
    hard = np.zeros((H, W))
    offc, offgc = lev["offm"], lev["offgm"]
    if float(fam["rw"].max()) > 1e-3:
        h_rock = carved(kinked(lev, rc), offc, bite, top, tilt, col, dirs, ax3, stretch_of(d, rock_params(w, A_), rc, seed + 40, R, (H, W)),
                        cell, gully_spacings(cell, rc, A_["mesas"]["numbers"]), rc, seed + 60, R)
        hard = hard + rn * col.hard(h_rock + tilt)
    if float(fam["gw"].max()) > 1e-3:
        h_rng = carved(lev["Ug"], offgc, bite * PG["biteShare"], lev["E"], tiltg, colg, dirs, ax3,
                       stretch_of(d, range_params((H, W), A_), rc, seed + 45, R, (H, W)), cell, gully_spacings(cell, rc, PG), rc,
                       seed + 65, R, all_beds=True)
        hard = hard + gn * colg.hard(h_rng + tiltg)
    h = rn * h_rock + gn * h_rng + soft * h_soft
    # wadis
    Wd = A_["flats"]["numbers"]["wadi"]
    floorish = (np.clip(soft + rn * (1 - ss(0.5, 5, offc)) + gn * (1 - ss(0.5, 5, offgc)), 0, 1) * (1 - sinfo["pan"])
                * (1 - buried(w, masks, Wd)))
    dist = np.linalg.norm(np.stack([lev["wx"], lev["wy"], lev["wz"]], -1), axis=-1)
    Aline = 10 ** lev["wla"]
    cut, prof, width = wadi_cut(dist, Aline, cell, Wd)
    thread = np.zeros((H, W))
    if cell < lv["fineBelowM"]:
        th = noise.ridged(d, R / Wd["braidWavelengthM"], 2, seed + 95).reshape(H, W) ** 3
        cut = cut + Wd["braidM"] * th * prof
        thread = th * prof * floorish
    fanshare = ss(0.5, 3.0, lev["fan"])
    h = h - cut * floorish * (1 - 0.6 * fanshare)
    # talus
    T = A_["talus"]
    h = thermal(h.astype(np.float64), hard, cell, math.tan(math.radians(T["reposeDeg"])), T["standsHardness"], T["iterations"])
    info = dict(pan=sinfo["pan"], margin=sinfo["margin"], interdune=sinfo["interdune"], fan=fanshare,
                wadi=prof * floorish * np.minimum(1, width / np.maximum(width, 1.5 * cell)), thread=thread, hard=hard,
                wall=((offc > 0.5) & (h < top - 2)).astype(np.float64) * rn,
                floorzone=rn * (offc <= 0.5) + gn * (offgc <= 0.5), la=lev["la"])
    ground, slope = ground_masks(h, cell, w, fam, masks, info, A_, d, seed, R, cell < lv["fineBelowM"], wind_fn)
    rg = region_ground(recipe)
    if rg is not None:
        fy, fx, ok = region_read(rg, d, recipe)
        if ok.any():
            gf = ground.reshape(-1, len(GROUND))
            f = ground_edge(bilinear(rg[7], fy[ok], fx[ok]), d.reshape(-1, 3)[ok.ravel()], recipe)[:, None]
            base = (1 - f) * gf[ok] + f * bilinear(rg[6], fy[ok], fx[ok])
            K = A_["fromRegion"].get("groundKeep")
            if K:
                # the texture of the ground the carry says (the map's sand cover, dunes and gravel moved to the
                # carried shares): the planet's own ground under the region's NE cap is the erg, sand 1, so its
                # texture there is none; the gravel plain the carry paints gets the flats' age, streaks and washes
                wk = np.zeros(H * W)
                wk[ok] = f[:, 0] * bilinear(rg[8], fy[ok], fx[ok])
                cs = np.zeros((H * W, len(GROUND)))
                cs[ok] = bilinear(rg[6], fy[ok], fx[ok])
                wk2, cs = wk.reshape(H, W), cs.reshape(H, W, len(GROUND))
                mk = np.array(masks, np.float64)
                mk[..., 1] = (1 - wk2) * mk[..., 1] + wk2 * cs[..., GROUND.index("sand")]
                mk[..., 4] = (1 - wk2) * mk[..., 4]
                mk[..., 3] = (1 - wk2) * mk[..., 3] + wk2 * np.clip(cs[..., GROUND.index("gravel")], 0, 1)
                fine = cell < lv["fineBelowM"]
                pinfo = dict(info, fan=np.zeros((H, W)), wadi=np.zeros((H, W)), thread=np.zeros((H, W)),
                             interdune=np.zeros((H, W)), wall=np.zeros((H, W)), la=np.full((H, W), -9.0))
                tex, _ = ground_masks(h, cell, w, fam, mk, info, A_, d, seed, R, fine, wind_fn)
                plain, _ = ground_masks(h, cell, w, fam, mk, pinfo, A_, d, seed, R, fine, wind_fn, plain=True)
                dv = (tex - plain).reshape(-1, len(GROUND))[ok]
                base = keep_texture(base, dv, wk[ok], K)
            gf[ok] = np.clip(base, 0, 1)
            ground = gf.reshape(ground.shape)
    bed = np.where(rn > 0.5, col.bed(h + tilt), 0).astype(np.uint8)
    aux = dict(top=top, tilt=tilt, chott_floor=lev["cfloor"], la=lev["la"], rn=rn, gn=gn)
    return dict(height=h.astype(np.float32), ground=ground, bed=bed, area=np.argmax(w, -1).astype(np.uint8), aux=aux,
                slope=slope, cell=float(cell))


def generate(dirs, cell_m, parent, areas, recipe, seed, coarse=None):
    """One grid on its own, no tiles: level() then finish() on the same grid, for synthetic tests and quick looks
    (its edges see only the grid). parent: dict(height, masks[, smooth, relief, chott_floor]) at dirs; missing
    fields are made from the grid. coarse: a level's fields at dirs (then only finish runs)."""
    A_ = recipe["areas"]
    cell = float(cell_m)
    w = areas.astype(np.float64)
    if coarse is not None:
        return finish(dirs, cell, coarse, A_["levels"]["coarseCellM"], areas, parent["masks"], recipe, seed)
    p = dict(parent)
    h = np.asarray(p["height"], np.float64)
    if "smooth" not in p:
        p["smooth"] = ndimage.gaussian_filter(h, A_["column"]["layKm"] * 1000.0 / cell, mode="nearest")
    if "relief" not in p:
        rn = A_["ranges"]["numbers"]
        size = max(3, int(rn["reliefKm"] * 1000.0 / cell))
        p["relief"] = np.clip(ndimage.maximum_filter(h, size, mode="nearest") - ndimage.minimum_filter(h, size, mode="nearest"), *rn["reliefM"])
    if "chott_floor" not in p:
        P = A_["chott"]["numbers"]
        inside = w[..., CHOTT] > 0.5
        if not inside.any():
            inside = w[..., CHOTT] > 0.1
        p["chott_floor"] = np.full(h.shape, float(np.percentile(h[inside], P["floorPercentile"])) if inside.any() else -1e4)
    F = level(dirs, cell, p, areas, recipe, seed)
    res = finish(dirs, cell, F, cell, areas, p["masks"], recipe, seed)
    res["drained"] = drain(res["height"].astype(np.float64), cell)[1]
    return res


def warp_dirs(dirs, cell, recipe, seed):
    """Directions pushed along the ground by octaves of noise, each a fixed share of its wavelength (from the
    recipe's longest down to a few of the window's cells): every field a window reads is read at the pushed place,
    so an outline drawn from distances (a wall, a shore, a front) is wiggled at every scale into spurs and alcoves
    instead of arcs. A function of position and of the window's cell only."""
    Wp = recipe["areas"]["warp"]
    R = recipe["body"]["radiusKm"] * 1000.0
    shape = dirs.shape
    d = dirs.reshape(-1, 3).astype(np.float64)
    v = np.zeros_like(d)
    lam, k = float(Wp["fromM"]), 0
    while lam >= Wp["cellsAtLeast"] * cell:
        a = Wp["share"] * lam
        for c in range(3):
            v[:, c] += a * noise.fbm(d, R / lam, 1, seed + 401 + 7 * k + c)
        lam /= Wp["ratio"]
        k += 1
    v -= np.sum(v * d, -1, keepdims=True) * d
    out = d + v / R
    return (out / np.linalg.norm(out, axis=-1, keepdims=True)).reshape(shape)


def map_wind(mp):
    """The map's sand-moving wind at any directions, (east, north) m/s, one function per map (wind_lattice caches by
    it): map v002's masks 5 and 6, (byte - 128) * windStepMS."""
    if not hasattr(mp, "_wind_fn"):
        def fn(dv):
            _, m = sample_map(mp.H, mp.M, dv)
            return (m[..., 5] * 255.0 - 128.0) * mp.wind_step, (m[..., 6] * 255.0 - 128.0) * mp.wind_step
        mp._wind_fn = fn
    return mp._wind_fn


def window_at(dirs, cell, mp, recipe, seed):
    """The ground at any grid of directions at `cell` metres: the level coarser than it, then finish, every field
    read at the warped place (warp_dirs)."""
    lv = recipe["areas"]["levels"]
    name = "L2" if cell < lv["fineBelowM"] else "L1"
    wd = warp_dirs(dirs, cell, recipe, seed)
    lev, lev_cell = sample_level(wd, name, mp, recipe, seed)
    areas = areas_at(wd, mp, recipe)
    _, masks = sample_map(mp.H, mp.M, dirs)
    res = finish(wd, cell, lev, lev_cell, areas, masks, recipe, seed, map_wind(mp))
    res.update(areas=areas, masks=masks, level=name, level_cell=lev_cell)
    return res


def face_reads(dirs, N, B):
    """For each cube face whose chart, run past its edge, puts points within B cells of the face: (face, k, fx, fy,
    wt), k the points' mask, fx, fy their continuous index on the face's N-lattice (cell centres on integers) and wt
    a tent that is 1 inside the face and falls to 0 a band B past its edge. A field made per face and summed under
    these weights (then divided by their sum) depends on position alone, with no step at a cube edge."""
    for face in range(6):
        n_, u_, v_ = cube.FACES[face]
        dn = dirs @ n_
        ok = dn > 0.5
        dn = np.where(ok, dn, 1.0)
        fx = (np.arctan((dirs @ u_) / dn) * 4 / np.pi + 1) * 0.5 * N - 0.5
        fy = (np.arctan((dirs @ v_) / dn) * 4 / np.pi + 1) * 0.5 * N - 0.5
        lo, hi = -0.5, N - 0.5
        wt = (np.clip((fx - lo + B) / (2 * B), 0, 1) * np.clip((hi + B - fx) / (2 * B), 0, 1)
              * np.clip((fy - lo + B) / (2 * B), 0, 1) * np.clip((hi + B - fy) / (2 * B), 0, 1)) * ok
        k = wt > 0
        if k.any():
            yield face, k, fx[k], fy[k], wt[k]


_WIND_T = {}


def wind_lattice(face, Nl, wind_fn):
    """The sand-moving wind's way (unit 3D tangent) at every vertex of a face's Nl-lattice, one vertex past each
    edge: (Nl + 2, Nl + 2, 3), index [j + 1, i + 1]. wind_fn(dirs) gives (east, north) m/s; None: due east."""
    key = (face, Nl, id(wind_fn) if wind_fn is not None else None)
    if key not in _WIND_T:
        c = -1.0 + (2.0 * np.arange(-1, Nl + 1) + 1.0) / Nl
        S, T = np.meshgrid(c, c)
        dv = cube.dirs_of(face, S, T)
        e, n = cube.east_north(dv)
        if wind_fn is None:
            we, wn = np.ones(S.shape), np.zeros(S.shape)
        else:
            we, wn = wind_fn(dv)
        t = we[..., None] * e + wn[..., None] * n
        t = np.where(np.linalg.norm(t, axis=-1, keepdims=True) > 1e-6, t, e)
        _WIND_T.clear() if len(_WIND_T) > 24 else None
        _WIND_T[key] = t / np.linalg.norm(t, axis=-1, keepdims=True)
    return _WIND_T[key]


@njit(cache=True, parallel=True)
def _aniso(d, T4, w4, lams, amps, seeds, shrink):
    """Per point: the sum of single noise octaves read at the point squeezed along each of its four lattice
    vertices' wind (so features run long along it), blended by the vertices' weights at constant variance."""
    n = d.shape[0]
    out = np.zeros(n, np.float32)
    for k in prange(n):
        acc = 0.0
        ww = 0.0
        for v in range(4):
            wv = w4[k, v]
            if wv <= 0.0:
                continue
            tx, ty, tz = T4[k, v, 0], T4[k, v, 1], T4[k, v, 2]
            dt = d[k, 0] * tx + d[k, 1] * ty + d[k, 2] * tz
            x = d[k, 0] - shrink * dt * tx
            y = d[k, 1] - shrink * dt * ty
            z = d[k, 2] - shrink * dt * tz
            sv = 0.0
            for o in range(lams.shape[0]):
                f = lams[o]
                sv += amps[o] * noise.gnoise(x * f + 17.3 * o, y * f - 9.1 * o, z * f + 3.7 * o, seeds[o])
            acc += wv * sv
            ww += wv * wv
        out[k] = acc / np.sqrt(max(ww, 1e-12))
    return out


def streak_field(d, cell, wind_fn, Sp, seed, R):
    """Sand streaks along the wind, a function of position: octaves from Sp['topM'] down to 2 cells (Hurst
    Sp['hurst']), each read squeezed Sp['stretch'] times along the wind of the four nearest vertices of a lattice
    fixed to the cube (latticeFaceN a face), bilinear between them, blended across cube edges. About -1..1."""
    items = [(lam, a) for lam, a in ladder(Sp["topM"], Sp["hurst"], Sp["minM"]) if lam >= 2.0 * cell]
    out = np.zeros(d.shape[0], np.float64)
    if not items:
        return out
    lams = np.array([R / lam for lam, _ in items], np.float64)
    amps = np.array([a for _, a in items], np.float64)
    seeds = np.array([seed + 7 * k + int(lam) % 9973 for k, (lam, _) in enumerate(items)], np.int64)
    shrink = 1.0 - 1.0 / Sp["stretch"]
    Nl = int(Sp["latticeFaceN"])
    wsum = np.zeros(d.shape[0])
    for face, k, fx, fy, wt in face_reads(d, Nl, float(Sp["faceBlendCells"])):
        Tl = wind_lattice(face, Nl, wind_fn)
        i0 = np.clip(np.floor(fx).astype(np.int64), -1, Nl - 1)
        j0 = np.clip(np.floor(fy).astype(np.int64), -1, Nl - 1)
        ax, ay = np.clip(fx - i0, 0, 1), np.clip(fy - j0, 0, 1)
        T4 = np.stack([Tl[j0 + 1, i0 + 1], Tl[j0 + 1, i0 + 2], Tl[j0 + 2, i0 + 1], Tl[j0 + 2, i0 + 2]], 1)
        w4 = np.stack([(1 - ax) * (1 - ay), ax * (1 - ay), (1 - ax) * ay, ax * ay], 1)
        out[k] += wt * _aniso(np.ascontiguousarray(d[k]), np.ascontiguousarray(T4), np.ascontiguousarray(w4), lams, amps, seeds, shrink)
        wsum[k] += wt
    return out / np.maximum(wsum, 1e-12) / max(float(np.sqrt(np.sum(amps ** 2))), 1e-9) * 2.0


def surface_age(d, cell, Ap, seed, R):
    """How long the ground has lain undisturbed, 0 (fresh wash) to 1 (old varnished pavement), before the wadis
    and fans are taken off: octaves from Ap['topM'] down to 2 cells, so a far view is the mean of a near one."""
    v = band_list(d, "fbm", ladder(Ap["topM"], Ap["hurst"], Ap["minM"]), 2.0 * cell, 1e12, seed, R)
    return np.clip(Ap["mid"] + Ap["gain"] * v, 0, 1)


def ground_masks(h, cell, w, fam, m, info, A_, d, seed, R, fine, wind_fn=None, plain=False):
    """The ground's eleven shares and the slope. plain: the ground with no texture of its own (flat, the streaks'
    noise 0, the age at its mid; the caller zeroes the features in info), control A's reference."""
    G = A_["ground"]
    rcn = A_["rock"]
    gy, gx = np.gradient(h, cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    if plain:
        slope = np.zeros_like(slope)
    lc = np.array(G["rockDegAt"], np.float64)
    thr = float(np.interp(math.log(cell), np.log(lc[:, 0]), lc[:, 1]))
    hard, rn, gn, soft = info["hard"], fam["rn"], fam["gn"], fam["soft"]
    ishard = ss(0.45, 0.6, hard / np.maximum(rn + gn, 1e-6)) * ss(0.3, 0.6, rn + gn)
    salt = np.clip(info["pan"], 0, 1)
    cover, dn = np.clip(m[..., 1], 0, 1), np.clip(m[..., 4], 0, 1)
    fz = np.clip(info["floorzone"] / np.maximum(rn + gn, 1e-6), 0, 1)
    sand_soft = np.clip(np.maximum(np.maximum(cover, 0.9 * dn), w[..., ERG] * ss(0.2, 0.6, cover)), 0, 1)
    sand_rock = cover * (rcn["sandOnRock"] + (rcn["sandOnFloor"] - rcn["sandOnRock"]) * fz)
    Sf = G["surface"]
    Sp = Sf["streak"]
    src = np.clip(cover + Sp["fromErg"] * w[..., ERG] + Sp["fromDunes"] * dn, 0, 1)
    sk = np.zeros(h.shape) if plain else streak_field(d, cell, wind_fn, Sp, seed + 131, R).reshape(h.shape)
    streak = Sp["max"] * ss(Sp["on"][0], Sp["on"][1], sk + Sp["supplyGain"] * (src - Sp["supplyMid"])) * (1 - ss(6, 14, slope))
    sand_soft = np.maximum(sand_soft, streak)
    sand_rock = np.maximum(sand_rock, Sp["onFloors"] * streak * fz)
    sand_rng = cover * rcn["sandOnRock"] * (1 - ss(5, 15, slope))
    sand = (soft * sand_soft + rn * sand_rock + gn * sand_rng) * (1 - salt) * (1 - 0.6 * info["interdune"])
    hl = G["hardRockLessDeg"]
    rock = np.maximum(ss(thr - 4, thr + 4, slope), ishard * ss(thr - hl - 4, thr - hl + 2, slope))
    rock = np.maximum(rock, gn * ss(thr - 8, thr, slope))
    rock = np.clip(np.maximum(rock, 0.5 * info["wall"] * ishard), 0, 1) * (1 - sand) * (1 - salt)
    ledge = np.clip(ishard * (1 - ss(thr - 6, thr, slope)) * info["wall"], 0, 1)
    nt = G["talusReachCells"][1] if cell <= 10 else (2 if cell <= 100 else G["talusReachCells"][0])
    dil = ndimage.maximum_filter(rock, 2 * nt + 1)
    rh = ndimage.uniform_filter(h * rock, 2 * nt + 1) / np.maximum(ndimage.uniform_filter(rock, 2 * nt + 1), 1e-6)
    talus = np.clip(dil - rock, 0, 1) * (h <= rh)
    talus = np.clip(talus + 0.5 * ss(0.6 * thr, thr, slope) * (1 - rock) * (rn + gn), 0, 1) * (1 - sand) * (1 - salt)
    a = G["channelKm2"]["fine" if fine else "coarse"] * 1e6
    la = info["la"]
    chanf = ss(math.log10(a), math.log10(a) + 1, la) * np.clip(20.0 * (10 ** la / 1e6) ** 0.4 / cell, 0.15, 1)
    flat = 1 - ss(2, 8, slope)
    deposit = np.clip(np.maximum(np.maximum(chanf * flat * (soft + fz * (rn + gn)), info["fan"]), info["wadi"]), 0, 1) * (1 - salt) * (1 - rock)
    fresh = np.clip(info["thread"] + 0.5 * info["wadi"] * ss(math.log10(a) + 1, math.log10(a) + 2, la), 0, 1) * (1 - salt) * (1 - 0.6 * sand) * (1 - rock)
    silt = np.clip(info["margin"] + 0.4 * deposit * flat, 0, 1) * (1 - sand) * (1 - salt)
    free = (1 - rock) * (1 - sand) * (1 - salt)
    pg = np.clip(m[..., 3], 0, 1)
    floorz = info["floorzone"]
    gravel = np.clip(free * np.clip(0.3 + 0.4 * pg + 0.3 * (w[..., FLATS] + floorz) - 0.3 * deposit, 0, 1)
                     + info["interdune"] * A_["erg"]["numbers"]["interdune"]["gravel"], 0, 1)
    pavement = np.clip(free * flat * (1 - chanf) * (1 - info["wadi"]) * (1 - talus) * np.clip(0.2 + 0.4 * pg + 0.3 * w[..., FLATS] + 0.3 * floorz, 0, 1)
                       + info["interdune"] * A_["erg"]["numbers"]["interdune"]["pavement"], 0, 1)
    young = np.clip(np.maximum(np.maximum(info["wadi"], deposit), 0.7 * info["fan"]), 0, 1)
    age = (np.full(h.shape, float(Sf["age"]["mid"])) if plain else surface_age(d, cell, Sf["age"], seed + 137, R).reshape(h.shape)) \
        * (1 - Sf["age"]["youngTakes"] * young)
    pavement = pavement * (Sf["age"]["pavementAt"][0] + (Sf["age"]["pavementAt"][1] - Sf["age"]["pavementAt"][0]) * age)
    gravel = np.clip(gravel + Sf["age"]["gravelYoung"] * free * (1 - age), 0, 1)
    fresh = np.clip(fresh + Sf["age"]["freshYoung"] * free * flat * (1 - age) ** 2, 0, 1)
    varnish = np.clip(pavement * (Sf["age"]["varnishAt"][0] + (Sf["age"]["varnishAt"][1] - Sf["age"]["varnishAt"][0]) * age)
                      + 0.5 * rock * (1 - fresh) * (0.5 + 0.5 * age), 0, 1)
    out = dict(rock=rock, talus=talus, gravel=gravel, pavement=pavement, varnish=varnish, sand=sand * (1 - rock), silt=silt,
               deposit=deposit, fresh=fresh, salt=salt, ledge=ledge)
    return np.stack([np.clip(out[g], 0, 1).astype(np.float32) for g in GROUND], -1), slope.astype(np.float32)


# ------------------------------------------------------------------------------------- windows
def load_recipe(path=None):
    return json.loads(Path(path or RECIPE).read_text(encoding="utf-8"))


def make_window(lat, lon, size_km, cell, mp, recipe, seed=None, chart=None, at=(0.0, 0.0)):
    """A window about (lat, lon) on its chart (chart_grid), made on the grid widened by the margin and cut back.
    chart, at: put it instead on a given chart (backdrop.Chart), centred at x, z = at (metres east and north);
    windows on one chart whose centres are whole cells apart share their samples."""
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"] if seed is None else seed
    m = recipe["areas"]["levels"]["marginCells"]
    if chart is None:
        chart, dirs, x0 = chart_grid(lat, lon, size_km * 1000.0, cell, R)
        n, z0 = dirs.shape[0], x0
    else:
        n = int(round(size_km * 1000.0 / cell)) + 1
        x0, z0 = at[0] - 0.5 * (n - 1) * cell, at[1] - 0.5 * (n - 1) * cell
    X, Nn = np.meshgrid(x0 + (np.arange(n + 2 * m) - m) * cell, z0 + (np.arange(n + 2 * m) - m) * cell)
    log(f"window {n} x {n} at {cell} m, {size_km} km, at {lat:.3f} {lon:.3f}")
    res = window_at(chart.dirs(X, Nn), cell, mp, recipe, seed)
    c = slice(m, m + n)
    for k in ("height", "ground", "bed", "area", "slope", "areas", "masks"):
        res[k] = res[k][c, c]
    res["aux"] = {k: (v[c, c] if isinstance(v, np.ndarray) and v.ndim >= 2 else v) for k, v in res["aux"].items()}
    res["drained"] = drain(res["height"].astype(np.float64), cell)[1]
    res.update(chart=chart, x0=x0, z0=z0, parent=dict(masks=res["masks"], wind_step=mp.wind_step), lat=lat, lon=lon, radiusM=R)
    return res


def face_tile(face, ti, tj, mp, recipe, seed=None, halo=0):
    """One tile of the 250 m planet on the cube's own grid (L1's core cells, plus `halo` cells each side: the P0b
    blocks are tile 256 with halo 64), finished at the level's nominal cell. Every number a tile's finish picks
    (its octaves, talus, slopes) comes from that one nominal cell, never from the tile's own spacing, and the tile
    is made on its grid widened by the margin and cut back, so overlapping tiles and halos agree node for node."""
    seed = recipe["map"]["seed"] if seed is None else seed
    sp = recipe["areas"]["levels"]["tiles"]["L1"]
    N, T = sp["faceN"], sp["tile"]
    m = recipe["areas"]["levels"]["marginCells"] + int(halo)
    idx = np.arange(ti * T - m, (ti + 1) * T + m)
    jdx = np.arange(tj * T - m, (tj + 1) * T + m)
    S, Tt = np.meshgrid(-1.0 + (2.0 * idx + 1.0) / N, -1.0 + (2.0 * jdx + 1.0) / N)
    dirs = cube.dirs_of(face, S, Tt)
    res = window_at(dirs, level_cell(recipe, "L1"), mp, recipe, seed)
    c = slice(m - int(halo), m + T + int(halo))
    for k in ("height", "ground", "bed", "area", "slope", "areas", "masks"):
        res[k] = res[k][c, c]
    res["aux"] = {k: (v[c, c] if isinstance(v, np.ndarray) and v.ndim >= 2 else v) for k, v in res["aux"].items()}
    res["dirs"] = dirs[c, c]
    res["index"] = dict(face=int(face), i0=int(ti * T - halo), j0=int(tj * T - halo), faceN=int(N))
    return res


def write_block(res, out, recipe):
    """A face tile's native arrays (row 0 = its first j, column 0 its first i, as cube.py's [face, j, i]) in one
    block.npz, and block.json: the index, the fields' units and every field's SHA-256, for exact readback."""
    out.mkdir(parents=True, exist_ok=True)
    arr = dict(height=res["height"], ground=res["ground"], bed=res["bed"], area=res["area"], areas=res["areas"].astype(np.float32),
               slope=res["slope"].astype(np.float32), **{f"aux_{k}": np.asarray(v, np.float32) for k, v in res["aux"].items()
                                                        if isinstance(v, np.ndarray) and v.ndim >= 2})
    np.savez(out / "block.npz", **arr)
    meta = dict(index=res["index"], cell=float(res["cell"]), ground=GROUND, areas=AREAS, level=res["level"],
                units=dict(height="radial m over the datum (R 5232.5 km)", slope="degrees", ground="fractions 0-1 in GROUND order",
                           areas="weights 0-1 in AREAS order", bed="column bed index (0 off rock)", area="argmax of areas"),
                sha256={k: hashlib.sha256(np.ascontiguousarray(v).tobytes()).hexdigest() for k, v in arr.items()},
                shapes={k: list(v.shape) for k, v in arr.items()}, dtypes={k: str(v.dtype) for k, v in arr.items()})
    (out / "block.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")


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
                        bed=res["bed"], area=res["area"], cell=res["cell"], x0=res.get("x0", 0.0), z0=res.get("z0", res.get("x0", 0.0)), lat=res.get("lat", 0.0),
                        lon=res.get("lon", 0.0), ground_names=np.array(GROUND), area_names=np.array(AREAS))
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
    """The full stack of a tile from a window: heights, the eleven masks, flow, bed, shelter, wind, block. Flow is
    the level's drained area (log10 m2 from 2 to 8, as 0..1), the same in every window."""
    h, g, cell = res["height"].astype(np.float64), res["ground"], res["cell"]
    f = {"height": res["height"]}
    for i, name in enumerate(GROUND):
        f[name] = g[..., i]
    la = res["aux"]["la"] if "la" in res["aux"] else np.log10(np.maximum(res["drained"], 1))
    f["flow"] = np.clip((la - 2.0) / 6.0, 0, 1).astype(np.float32)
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
        dd = res["chart"].dirs(*np.meshgrid(res["x0"] + np.arange(h.shape[1]) * cell, res.get("z0", res["x0"]) + np.arange(h.shape[0]) * cell)).reshape(-1, 3)
        r1 = 0.5 + 0.5 * noise.fbm(dd, R / 6.0, 2, seed + 201).reshape(h.shape)
        r2 = 0.5 + 0.5 * noise.fbm(dd, R / 23.0, 2, seed + 203).reshape(h.shape)
        tal = g[..., GROUND.index("talus")]
        block = np.where(tal * r1 > 0.45, 0.5 + 3.5 * r2, 0).astype(np.float32)
    f["block"] = block
    return f


SLOPE_EDGES = [0, 5, 10, 20, 30, 45, 90]


def measure(h, cell, ground, slope=None, drained=None):
    """Relief, the slope histogram, drainage density (km of channel draining over 1 km2 at cells of 100 m or more,
    0.05 km2 finer, a km2 of ground) and the masks' mean shares."""
    h = np.asarray(h, np.float64)
    if slope is None:
        gy, gx = np.gradient(h, cell)
        slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    if drained is None:
        drained = drain(h, cell)[1]
    p5, p95 = (float(v) for v in np.percentile(h, [5, 95]))
    hist, _ = np.histogram(slope, bins=SLOPE_EDGES)
    thr = 1e6 if cell >= 100 else 0.05e6
    km = (drained >= thr).sum() * cell / 1000.0
    area_km2 = h.size * (cell / 1000.0) ** 2
    return dict(reliefM=dict(p5=round(p5, 1), p95=round(p95, 1), range=round(p95 - p5, 1)),
                slopeDeg={f"{a}-{b}": round(float(v) / h.size, 4) for a, b, v in zip(SLOPE_EDGES[:-1], SLOPE_EDGES[1:], hist)},
                drainageDensityKmPerKm2=round(km / area_km2, 3),
                ground={name: round(float(ground[..., i].mean()), 4) for i, name in enumerate(GROUND)})


def stats_of(res):
    h, cell = res["height"], res["cell"]
    st = dict(cellM=cell, sizeKm=round((h.shape[0] - 1) * cell / 1000, 2), lat=round(res["lat"], 4), lon=round(res["lon"], 4))
    st.update(measure(h, cell, res["ground"], res["slope"], res["drained"]))
    st["areas"] = {a: round(float(res["areas"][..., k].mean()), 4) for k, a in enumerate(AREAS)}
    return st


def region_reference(recipe, name):
    """The land lane's heartland (land/region vNNN, 4 m) measured on the recipe's box for an area: what the 4 m
    windows are held to."""
    ref = recipe["areas"]["reference"]
    box = ref["boxes"].get(name)
    if box is None:
        return None
    D = MASTER / ref["region"]
    meta = json.loads((D / "meta.json").read_text())
    X0, Z0, core = meta["window"]["x0"], meta["window"]["z0"], meta["tiles"]["core"]
    cell = meta["cell"]
    x0, z0 = box
    n = int(ref["sizeM"] / cell)
    xs = x0 + np.arange(n) * cell
    zs = z0 + np.arange(n) * cell
    ti = ((xs - X0) // core).astype(int)
    tk = ((zs - Z0) // core).astype(int)
    names = GROUND + ["height"]
    o = {k: np.zeros((n, n), np.float32) for k in names}
    for a in np.unique(ti):
        for b in np.unique(tk):
            ci, rj = np.nonzero(ti == a)[0], np.nonzero(tk == b)[0]
            lx = np.round((xs[ci] - (X0 + core * a)) / cell).astype(int)
            row = int(round(core / cell)) - np.round((zs[rj] - (Z0 + core * b)) / cell).astype(int)
            for k in names:
                arr = np.load(D / "tiles" / f"t_{a}_{b}" / f"{k}.npy", mmap_mode="r")
                o[k][np.ix_(rj, ci)] = np.asarray(arr)[np.ix_(row, lx)]
    g = np.stack([o[k] for k in GROUND], -1)
    st = dict(box=dict(x0=x0, z0=z0, sizeM=ref["sizeM"]), cellM=cell)
    st.update(measure(o["height"], cell, g))
    return st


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
    """Where in a 250 m window a 4 km window best shows area k's landform: the nearest sample to the centre that is
    well inside the area and shows it (walls for rock and ranges, the pan's edge for a chott, fans and wadis for
    flats, sand for an erg)."""
    g, w = res["ground"], res["areas"][..., k]
    gi = {n: g[..., i] for i, n in enumerate(GROUND)}
    if k in ROCK or k == RANGES:
        score = ndimage.uniform_filter(gi["rock"] + gi["ledge"] + gi["talus"], 9) > 0.15
    elif k == CHOTT:
        salt = gi["salt"] > 0.5
        dist = ndimage.distance_transform_edt(salt) * res["cell"]
        score = salt & (dist > 600) & (dist < 1500)
    elif k == FLATS:
        score = ndimage.uniform_filter(gi["deposit"], 5) > 0.15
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
    lat, lon = cube.latlon_of_dirs(res["chart"].dirs(x, res.get("z0", res["x0"]) + j * res["cell"]))
    return float(lat), float(lon)


def sheet(out, map_dir, recipe, only=None):
    """Every area at 250 m (120 km) and at 4 m (4 km, where the 250 m window shows its landform), each window's
    numbers beside the heartland's own on the area's reference box (stats.json), and the timings: a 4 m window
    and a 250 m face tile from cold tiles."""
    from PIL import Image, ImageDraw
    out.mkdir(parents=True, exist_ok=True)
    mp = Map(map_dir)
    cs = centres(mp, recipe)
    log("centres:", {k: tuple(round(x, 3) for x in v) for k, v in cs.items()})
    stats = {}
    refs = {}
    tile = 480
    lab = 22
    rows = [a for a in AREAS if only is None or a in only]
    img = Image.new("RGB", (4 * tile, len(rows) * (tile + lab)), (20, 20, 24))
    dr = ImageDraw.Draw(img)
    for r, a in enumerate(rows):
        k = AREAS.index(a)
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
                lat, lon = feature_centre(res, k, 4.0)
        for rname in recipe["areas"]["reference"]["forArea"].get(a, []):
            if rname not in refs:
                refs[rname] = region_reference(recipe, rname)
        stats[f"{a}-4m"]["region"] = {rname: refs[rname] for rname in recipe["areas"]["reference"]["forArea"].get(a, [])}
    img.save(out / "sheet.png")
    timing = {}
    if only is None or "jundland" in only:
        clear_tiles()
        t = time.time()
        make_window(cs["jundland"][0], cs["jundland"][1], 4.0, 4.0, mp, recipe)
        timing["window4kmAt4mColdS"] = round(time.time() - t, 1)
        t = time.time()
        make_window(cs["jundland"][0] + 0.01, cs["jundland"][1], 4.0, 4.0, mp, recipe)
        timing["window4kmAt4mWarmS"] = round(time.time() - t, 1)
        clear_tiles()
        f, s_, t_ = cube.face_of(cube.dir_of_latlon(cs["jundland"][0], cs["jundland"][1]))
        sp = recipe["areas"]["levels"]["tiles"]["L1"]
        ti, tj = int((s_ + 1) * 0.5 * sp["faceN"]) // sp["tile"], int((t_ + 1) * 0.5 * sp["faceN"]) // sp["tile"]
        t = time.time()
        face_tile(int(f), ti, tj, mp, recipe)
        timing["faceTile250mColdS"] = round(time.time() - t, 1)
        timing["faceTileKm"] = round(sp["tile"] * 250.8 / 1000, 1)
    (out / "stats.json").write_text(json.dumps(dict(centres=cs, windows=stats, timing=timing, seconds=round(time.time() - T0, 1)), indent=1),
                                    encoding="utf-8")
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
    ft = sub.add_parser("facetile")
    ft.add_argument("--face", type=int, required=True)
    ft.add_argument("--ti", type=int, required=True)
    ft.add_argument("--tj", type=int, required=True)
    ft.add_argument("--out", required=True)
    ft.add_argument("--map", default="planet/map/v002")
    ft.add_argument("--recipe", default=str(RECIPE))
    ft.add_argument("--halo", type=int, default=0, help="cells of halo each side (P0b blocks: 64)")
    ft.add_argument("--npz", action="store_true", help="write block.npz (native arrays, row 0 = j0) instead of images")
    s = sub.add_parser("sheet")
    s.add_argument("--out", required=True)
    s.add_argument("--map", default="planet/map/v002")
    s.add_argument("--recipe", default=str(RECIPE))
    s.add_argument("--only", help="comma-separated areas")
    a = ap.parse_args()
    recipe = load_recipe(a.recipe)
    if a.cmd == "sheet":
        sheet(Path(a.out), a.map, recipe, a.only.split(",") if a.only else None)
        return
    mp = Map(a.map)
    if a.cmd == "facetile":
        t = time.time()
        res = face_tile(a.face, a.ti, a.tj, mp, recipe, halo=a.halo)
        if a.npz:
            write_block(res, Path(a.out), recipe)
        else:
            res.update(lat=0.0, lon=0.0, x0=0.0)
            write_window(res, Path(a.out))
        log(f"face tile in {time.time() - t:.1f} s")
        return
    res = make_window(a.lat, a.lon, a.size_km, a.cell, mp, recipe)
    write_window(res, Path(a.out))
    st = stats_of(res)
    (Path(a.out) / "stats.json").write_text(json.dumps(st, indent=1), encoding="utf-8")
    if a.tile_folder:
        seed = recipe["map"]["seed"]
        f = tile_fields(res, recipe, seed)
        chart = dict(lat=a.lat, lon=a.lon, radiusM=res["radiusM"], map="azimuthal equidistant about the window centre, x east, z north")
        write_tile(a.tile_folder, f, res["x0"], res["z0"], res["cell"], Path(a.tile_folder).name, chart=chart, areas=st["areas"])
        log(f"tile folder written: {a.tile_folder}")
    log("done")


if __name__ == "__main__":
    main()
