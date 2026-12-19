"""Map v003, stage 2: the small joined sample, its check and its preview (the owner's P3: "Publish v003 schema and
small joined sample first, then global 250 m coverage").

    python publish_v003.py sample  [--out DIR] [--work DIR] [--stage generate|region|publish|all]
    python publish_v003.py check   [--dir DIR]
    python publish_v003.py preview [--dir DIR] [--work DIR]

Run every process under the lane's RAM cap, one at a time:
    python -I <M>/planet/work/tools/capped.py 700 -- python publish_v003.py sample --stage generate   (then region,
    then publish, then check). `--stage all` runs the three in one process, freeing each stage's arrays after it.

The schema is planet/map/v003-schema.md and its codec v003.py (frozen: every byte here is written and read by it).
This file never writes planet/map/current.json nor anything of map v002.

WHAT THE SAMPLE IS (<M>/planet/map/v003-sample/, the schema's layout):
  level 7   a 4 x 4 block of tiles round the heartland on face 0, ti 74..77, tj 110..113 (Mos Eisley, 33.6 N 8.0 E,
            is in tile (75, 112)); it holds region v002 (56 x 80 km) with 46 km and more on every side. Plus a pair
            straddling the face 4 / face 0 edge at 45 W, 9.6 N (mesas country): face 4 (127, 83) and face 0 (0, 83).
  level 6   where all four level-7 children exist: the block's 2 x 2.
  level 5   none: the block is aligned to 2, not 4, so that the region lies whole inside it (its 80 km north-south
            crosses the 4-aligned tile line j = 28,672); coverage.json says so.
  meta.json and coverage.json as the schema says; coverage.json lists every documented stand-in.

THE GROUND (landform.py's face_tile, one L1 tile = one level-7 tile, with a halo of HALO cells for the gradients):
height, the eleven ground fractions (backdrop.GROUND), bed, area (argmax of the seven weights), the weights, and the
level's drained area (aux la). Position-stable: a tile's halo is its neighbour's core, byte for byte.

REGION V002 SET IN (truth where it reaches). Its 4 m tiles (row 0 north, the heartland chart: azimuthal equidistant
about 33.6 N 8.0 E, x east, z north) are block-averaged to 16 m, then for every level-7 sample the exact mean over the
square of the sample's own cell (its true spacing on the sphere, about 252 m here) centred on its chart point, by a
summed-area table (the square is axis-aligned on the chart: the cube's grid turns about 4 degrees from it here). A
sample is inside when its whole square is. Inside, the sample takes the region's height and its eleven masks (they
are the v003 fractions m, n and v, flow aside) and its bed. Outside, the difference at the region's edge (region minus
generated, on the inside ring of samples) is carried out to each sample from its nearest edge sample, smoothed the
more the farther it goes and faded to nothing over BLEND_M (3 km) (backdrop.carry). The set-in is made once on a
fixed box of face-0 samples (the region, 3 km and two cells round it) and every tile takes it by position, so tiles
still join. The step at the edge is measured before and after (median, P95, max over 4-neighbour pairs across it).

THE CHANNELS (every sample filled; no NaN; nothing unset):
  h.bin   height (radial m over the 5,232.5 km datum).
  m, n, v the ground fractions; v alpha is flow = the level's drained area (10 ** la m2), log10 / 12 by the codec.
  w.png   wind 1 and 2, east and north (m/s): <M>/planet/work/r4096h/wind{1,2}_{east,north}.npy, bilinear on the face
          the point lies on (as dunes.MapInputs reads them).
  a.png   albedo, linear: the recipe's orbit.albedo kinds (made from the land's own texture sets by albedo.py) laid
          over each other by the ground fractions in the order landform's images() lays its swatches: under all,
          serir; then gravel serir, pavement hammada, talus (the column's rock and its marls, half each), rock (the
          bedded rock banded by bed as render_orbit does: x (1 - c + 2 c band), c = bedContrast, band = sin(2.399 bed)
          / 2 + 1/2; in the ranges, by their weight, mountains), ledge the same rock, deposit and fresh alluvium,
          silt alluvium (in the chott, by its weight, sea floor marl), sand (oldSand by ss(20, 150, sand depth m) as
          render_orbit's deep cores), salt; then varnish pulls toward the land's varnish colour (basalt / 1.1, albedo.py's
          own rule) by orbit.albedo.varnish x the varnish fraction. Alpha: the area id. Nothing tuned by eye.
  e.png   wear at 250 m, a documented derivation (the wear lane's landwear.wear_tile runs at 250 m but gives streak and
          drift 0 on every sample of a heartland tile: its drift reach is 64 m and its streaks need slopes steeper than
          37 degrees, both below a 250 m cell; its patches of 6 and 45 m alias). Its causes, taken as the share of a cell:
            flood   = ss(6.32, 7.4, la) x clip(deposit + fresh)   (its floodFlow 0.72..0.9 of tile.py's flow (la-2)/6)
            flat    = clip(1 - rock - talus / 2) x ss(0.82, 0.97, cos slope)   (its dustNy on the cell's own normal)
            shelter = ss(0.5, 5, lee degrees): the ground falling away along the sand-moving wind (dunes'
                      rdp_dp_from_seasons of the two winds, threshold 5 m/s, spread 25 degrees), the 250 m lee
            dust    = 0.65 x flat x (0.55 + 0.45 shelter) x (1 - flood) x (1 - fresh)   (0.65: the mean of its patch
                      factor clip(1.3 ss(0.2, 0.8, .)) over noise about one half)
            streak  = rock x (1 - fresh) x ss(0.2, 0.45, up), up = (log10(10 ** la - cell2) - 2) / 6: the area that
                      drains into the cell from above, as its 4 m flow
            drift   = 0.5 x supply x (1 - 0.8 flood) x flat x clip(talus + ledge + rock / 2 + shelter),
                      supply = clip(sand + 0.15 deposit + 0.3 silt, 0.08, 1)   (0.5: the mean of ss(0.2, 0.6, big))
          physics class (alpha): tat-physics' own physics_layer (tile_physics.py, materials.json surfaceMap: the
          largest mask wins, ties to the higher priority, nothing under 0.05 counts, sand by default; loose ground
          steeper than its repose + 10 degrees is rock) on the cell's eleven fractions and dunes = sand x the erg
          area's weight (tile.py's own rule for the physics lane's dune sand). The area enters through dunes.
  x.png   sand depth: <M>/planet/work/r4096h/sand.npy bilinear (the 2 km map's; the codec clips it at 255 m), each
          face's read under landform.face_reads' tents over landform.MAP_EDGE_CELLS near a cube edge (face_blend), as
          grid_field reads the heights: the field's faces disagree at their shared edges.
          Densities 0..1 of the placement lane's per-tile maxima (real placement is tile.py's at 4 m):
            stones   = the lane's cover_k over kRubble: (kFan + (kRubble - kFan) talus) / kRubble x clip(max(deposit,
                       gravel, pavement) + talus) x (1 - sand) x (1 - rock) x (1 - max(salt, silt)), kFan 0.05, kRubble 0.4
            boulders = clip(talus (0.4 + 0.6 s) + 0.3 ledge + 0.15 rock s) x (1 - sand) x (1 - salt), s = ss(3, 15, slope)
            plants   = the lane's plants.density over perM2 (1 + wetGain): (1 + 2 wet) / 3 x (1 - 0.9 pavement)
                       x (1 - rock (1 - 0.15 ledge)) x (1 - salt) x (1 - clip(sand / 0.6)) x clip((40 - slope) / 10),
                       wet = ss(6, 8, la): cells draining 1 to 100 km2, the wadis
  Levels 6 and 5: v003's coarsen rules on the decoded level-7 values (continuous: box mean of decoded values;
  categorical: the 2 x 2 mode, a tie to the lowest id).

CHECK: decodes every tile with v003's decoders (data PNGs with no colour chunks, RGBA), recomputes SHA-256 per file
into coverage.json, verifies the coarse levels against their children by the rules, no hole (every tile listed, every
categorical byte 1..7, every height finite and inside the codec), and the joins: for every pair of adjacent level-7
tiles (and across the face edge, the neighbour found by cube.index_of) the last row or column of one against the
first of the next, beside the differences of adjacent samples inside the tiles (P95 and max per channel).
"""
import argparse
import hashlib
import importlib.util
import json
import math
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from scipy import ndimage

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cube  # noqa: E402
import v003  # noqa: E402
from backdrop import GROUND, carry  # noqa: E402

T0 = time.time()
MASTER = Path(os.environ.get("TAT_MASTER", "C:/Users/tilak/tatooine-master"))
TREES = Path("C:/Users/tilak/src/tilakpatell.com/.claude/worktrees")
PHYSICS_DIR = Path(os.environ.get("TAT_PHYSICS_DIR", TREES / "tatooine-physics/scripts/houdini/world/physics"))
RECIPE = HERE.parent / "recipes" / "tatooine" / "planet.json"
OUT = MASTER / "planet" / "map" / "v003-sample"
WORK = MASTER / "planet" / "work" / "v003-sample"
R4096 = MASTER / "planet" / "work" / "r4096h"
REGION = MASTER / "land" / "region" / "v002"
MAPDIR = "planet/map/v002"
DUNES = MASTER / "planet" / "map" / "dunes"

TILE = v003.TILE
L7 = 7
N7 = TILE * 2 ** L7
HALO = 2
BLEND_M = 450.0
BLOCK = dict(face=0, ti=(74, 78), tj=(110, 114))
PAIR = [(4, 127, 83), (0, 0, 83)]
L1_CACHE = 9                                   # landform's L1 tiles kept in memory (a face tile reads 3 x 3)
ERG, JUND, MESA, CHOTT, FLATS, RANGES, CANY = range(7)
GI = {g: k for k, g in enumerate(GROUND)}
NAREA, NPHYS = len(v003.AREAS), len(v003.PHYSICS)
WEAR_DUST_PATCH = 0.65
WEAR_DRIFT_PATCH = 0.5
PLACE = dict(kFan=0.05, kRubble=0.4, wetGain=2.0, pavementCut=0.9, ledgeShare=0.15, sandMoving=0.6, maxSlopeDeg=40.0)

STAND_INS = [
    dict(channel="e.png wear_dust, wear_streak, wear_drift",
         why="a 250 m derivation from slope, the lee along the sand-moving wind, the ground shares and the drained area "
             "(docstring), not the wear lane's landwear.wear_tile: run at 250 m on tile 0/112_75 it gives streak 0 and "
             "drift 0 on every sample (drift reach 64 m and streaks on slopes over 37 degrees are below the cell)"),
    dict(channel="x.png sand_depth",
         why="the 2 km map's sand depth (planet/work/r4096h/sand.npy) read bilinearly, not a 250 m sand budget; the "
             "codec stores 0..255 m, so deeper erg cores are clipped at 255 m (count in checks). The field's faces "
             "disagree across every cube edge (up to 2 km on face 1/2); face_blend ramps that over 2 map cells each "
             "side, it does not reconcile it"),
    dict(channel="x.png stones, boulders, plants",
         why="densities by a 250 m rule after the placement lane's cover_k and plants.density (docstring); the lane's "
             "own placement runs on tiles at 4 m"),
    dict(channel="v.png flow inside region v002",
         why="the landform level's drained area: the region's own flow.npy is log drained area scaled 0..1 per tile, "
             "not an area"),
    dict(channel="a.png albedo bed banding inside region v002",
         why="the region's bed index (the land lane's column) bands the rock colour inside the region, landform's "
             "column index outside; both only vary the rock's shade by bed"),
    dict(channel="place windows",
         why="not set in: a 2 km place window is 8 level-7 samples and region v002 already holds them at 4 m; levels "
             "8 to 10 (where a hand-made source is finer) are not in the sample"),
]


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def ss(e0, e1, x):
    t = np.clip((np.asarray(x, np.float64) - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def load_recipe(path=None):
    return json.loads(Path(path or RECIPE).read_text(encoding="utf-8"))


def radius(recipe):
    return recipe["body"]["radiusKm"] * 1000.0


def sample_tiles():
    f = BLOCK["face"]
    blk = [(f, ti, tj) for tj in range(*BLOCK["tj"]) for ti in range(*BLOCK["ti"])]
    return blk, list(PAIR)


def tile_dirs(face, i0, j0, n):
    idx = np.arange(i0, i0 + n)
    jdx = np.arange(j0, j0 + n)
    S, Tt = np.meshgrid(-1.0 + (2.0 * idx + 1.0) / N7, -1.0 + (2.0 * jdx + 1.0) / N7)
    return cube.dirs_of(face, S, Tt)


def physics_lane():
    p = PHYSICS_DIR / "tile_physics.py"
    spec = importlib.util.spec_from_file_location("_lane_physics_tile_physics", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    if list(mod.MATERIALS) != list(v003.PHYSICS):
        raise v003.Invalid(f"tat-physics MATERIALS {mod.MATERIALS} differ from v003's {v003.PHYSICS}")
    return mod


# ------------------------------------------------------------------------------------------- geometry
def tangent_gradient(h, dirs, R):
    """The height's gradient on the sphere's tangent plane (3-D, m per m) and each sample's spacing (m), from the
    samples' own directions: g . e_i = dh/di and g . e_j = dh/dj, e_i, e_j the steps to the next samples."""
    P = np.asarray(dirs, np.float64) * R
    ei = np.gradient(P, axis=1)
    ej = np.gradient(P, axis=0)
    hi = np.gradient(np.asarray(h, np.float64), axis=1)
    hj = np.gradient(np.asarray(h, np.float64), axis=0)
    a11 = np.sum(ei * ei, -1)
    a12 = np.sum(ei * ej, -1)
    a22 = np.sum(ej * ej, -1)
    det = a11 * a22 - a12 * a12
    ci = (a22 * hi - a12 * hj) / det
    cj = (a11 * hj - a12 * hi) / det
    g = ci[..., None] * ei + cj[..., None] * ej
    return g, 0.5 * (np.sqrt(a11) + np.sqrt(a22))


def bilinear64(G, fy, fx):
    H, W = G.shape[:2]
    x0 = np.clip(np.floor(fx).astype(np.int64), 0, W - 2)
    y0 = np.clip(np.floor(fy).astype(np.int64), 0, H - 2)
    ax = np.clip(fx - x0, 0, 1)
    ay = np.clip(fy - y0, 0, 1)
    g = lambda a, b: np.asarray(G[a, b], np.float64)  # noqa: E731
    return g(y0, x0) * (1 - ax) * (1 - ay) + g(y0, x0 + 1) * ax * (1 - ay) + g(y0 + 1, x0) * (1 - ax) * ay + g(y0 + 1, x0 + 1) * ax * ay


def face_blend(F, dirs):
    """A (6, N, N) field at directions, bilinear on every face whose chart, run past its edge, reaches the point within
    landform.MAP_EDGE_CELLS cells, summed under face_reads' tents (grid_field's rule): continuous across cube edges
    where the field's faces disagree. Where a single face reads the point with a full weight (farther than
    MAP_EDGE_CELLS cells from every edge) it is face_bilinear itself, bit for bit."""
    import landform
    d = np.asarray(dirs, np.float64)
    out = np.zeros(d.shape[:-1], np.float64)
    ws = np.zeros(d.shape[:-1], np.float64)
    nf = np.zeros(d.shape[:-1], np.int8)
    full = np.zeros(d.shape[:-1], bool)
    for face, k, fx, fy, wt in landform.face_reads(d, F.shape[1], landform.MAP_EDGE_CELLS):
        out[k] += wt * bilinear64(F[face], fy, fx)
        ws[k] += wt
        nf[k] += 1
        full[k] |= wt >= 1.0
    blend = (nf > 1) | ~full
    return np.where(blend, out / np.maximum(ws, 1e-12), face_bilinear(F, d))


def face_bilinear(F, dirs):
    """A (6, N, N) field at directions, bilinear on the face each point lies on (dunes.MapInputs' rule)."""
    f, s, t = cube.face_of(np.asarray(dirs, np.float64))
    N = F.shape[1]
    fx = (s + 1) * 0.5 * N - 0.5
    fy = (t + 1) * 0.5 * N - 0.5
    out = np.zeros(f.shape, np.float64)
    for face in np.unique(f):
        k = f == face
        out[k] = bilinear64(F[face], fy[k], fx[k])
    return out


# ------------------------------------------------------------------------------------------- region v002
class RegionBox:
    """Region v002 at any chart points as the mean over a square of side c: its 4 m tiles block-averaged to 16 m,
    then the square's exact mean by a summed-area table (bilinear in the table is exact for blocks)."""
    B = 4                                                    # 4 m samples a 16 m block

    def __init__(self, d=REGION):
        self.d = Path(d)
        m = json.loads((self.d / "meta.json").read_text())
        w, t = m["window"], m["tiles"]
        self.x0, self.n0, self.sx, self.sn = w["x0"], w["z0"], w["sizeX"], w["sizeZ"]
        self.cell, self.core, self.nx, self.nz, self.samples = m["cell"], t["core"], t["nx"], t["nz"], t["samples"]
        self.per = int(round(self.core / self.cell)) // self.B   # blocks a tile side (500)
        self.blk = self.cell * self.B                            # 16 m
        self.ntop = self.n0 + self.sn
        self.chart = m["chart"]

    def mosaic(self, name, nearest=False):
        p, b = self.per, self.B
        out = np.zeros((self.nz * p, self.nx * p), np.float32)
        for i in range(self.nx):
            for k in range(self.nz):
                a = np.load(self.d / "tiles" / f"t_{i}_{k}" / f"{name}.npy", mmap_mode="r")
                a = np.asarray(a[:p * b, :p * b], np.float32)
                v = a[b // 2::b, b // 2::b] if nearest else a.reshape(p, b, p, b).mean(axis=(1, 3))
                r = (self.nz - 1 - k) * p
                out[r:r + p, i * p:(i + 1) * p] = v
        return out

    def coords(self, x, n):
        """Block coordinates: u along x from the mosaic's west edge, v down from its north edge (block k covers k..k+1)."""
        return (x - (self.x0 - self.cell / 2)) / self.blk, ((self.ntop + self.cell / 2) - n) / self.blk

    def box_means(self, x, n, c, names):
        u, v = self.coords(x, n)
        hw = 0.5 * c / self.blk
        u0, u1, v0, v1 = u - hw, u + hw, v - hw, v + hw
        H, W = self.nz * self.per, self.nx * self.per
        inside = (u0 >= 0) & (u1 <= W) & (v0 >= 0) & (v1 <= H)
        out = {}
        for name in names:
            mos = self.mosaic(name)
            S = np.zeros((H + 1, W + 1), np.float64)
            S[1:, 1:] = mos
            del mos
            np.cumsum(S, 0, out=S)
            np.cumsum(S, 1, out=S)
            uc0, uc1 = np.clip(u0, 0, W), np.clip(u1, 0, W)
            vc0, vc1 = np.clip(v0, 0, H), np.clip(v1, 0, H)
            I = lambda vv, uu: bilinear64(S, vv, uu)  # noqa: E731,E741
            area = np.maximum((uc1 - uc0) * (vc1 - vc0), 1e-12)
            out[name] = (I(vc1, uc1) - I(vc0, uc1) - I(vc1, uc0) + I(vc0, uc0)) / area
            del S
            log(f"region {name}: box means at {int(inside.sum())} samples")
        bed = self.mosaic("bed", nearest=True)
        bi = np.clip(np.floor(v).astype(np.int64), 0, H - 1)
        bj = np.clip(np.floor(u).astype(np.int64), 0, W - 1)
        out["bed"] = bed[bi, bj].astype(np.float64)
        return inside, out


def chart_xy(c, e, nvec, d, R):
    """The land's chart (azimuthal equidistant about c, x east, n north, metres of arc) of directions d."""
    cs = np.clip(d @ c, -1, 1)
    th = np.arccos(cs)
    t = d - cs[..., None] * c
    tl = np.maximum(np.linalg.norm(t, axis=-1), 1e-15)
    return th * R * (t @ e) / tl, th * R * (t @ nvec) / tl


def heart_chart(R, lat=33.6, lon=8.0):
    c = cube.dir_of_latlon(lat, lon)
    e, n = cube.east_north(c[None, :])
    return c, e[0], n[0]


def region_bbox(rb, recipe, pad_m=BLEND_M):
    """The fixed box of face-0 level-7 samples the set-in is made on: the region, pad_m and two cells round it."""
    R = radius(recipe)
    c, e, n = heart_chart(R, rb.chart["anchorLatDeg"], rb.chart["anchorLonDeg"])
    pad = pad_m + 2 * 260.0
    xs = np.linspace(rb.x0 - pad, rb.x0 + rb.sx + pad, 401)
    ns = np.linspace(rb.n0 - pad, rb.n0 + rb.sn + pad, 401)
    X = np.concatenate([xs, xs, np.full_like(ns, xs[0]), np.full_like(ns, xs[-1])])
    Z = np.concatenate([np.full_like(xs, ns[0]), np.full_like(xs, ns[-1]), ns, ns])
    th = np.hypot(X, Z) / R
    k = np.where(th > 0, np.sin(th) / np.maximum(np.hypot(X, Z), 1e-9), 1.0 / R)
    d = c * np.cos(th)[:, None] + (X * k)[:, None] * e + (Z * k)[:, None] * n
    f, s, t = cube.face_of(d)
    if not np.all(f == BLOCK["face"]):
        raise ValueError("region box leaves face 0")
    fx = (s + 1) * 0.5 * N7 - 0.5
    fy = (t + 1) * 0.5 * N7 - 0.5
    return int(np.floor(fx.min())) - 1, int(np.ceil(fx.max())) + 2, int(np.floor(fy.min())) - 1, int(np.ceil(fy.max())) + 2


def set_in(gen, reg, inside, blend_cells):
    """Region values inside, the generated land outside with the edge's difference carried out and faded over
    blend_cells (backdrop.carry). gen, reg: (H, W, C). Returns (pub, source: 0 generated, 1 blend, 2 region, dist)."""
    inside = np.asarray(inside, bool)
    edge = inside & ~ndimage.binary_erosion(inside, border_value=1)
    delta = np.where(edge[..., None], reg - gen, 0.0)
    carried, dist = carry(edge, delta, blend_cells)
    pub = np.where(inside[..., None], reg, gen + carried)
    w = ss(0.0, 1.0, 1.0 - dist / blend_cells)
    source = np.where(inside, 2, np.where(w > 0, 1, 0)).astype(np.uint8)
    return pub, source, dist


def edge_steps(a, inside):
    """|a| differences over 4-neighbour pairs that cross the edge of `inside`."""
    out = []
    for ax in (0, 1):
        n = a.shape[ax]
        a0, a1 = np.take(a, range(n - 1), ax), np.take(a, range(1, n), ax)
        i0, i1 = np.take(inside, range(n - 1), ax), np.take(inside, range(1, n), ax)
        out.append(np.abs(a1 - a0)[i0 != i1])
    return np.concatenate(out)


def inner_steps(a, both=None):
    """|a| differences over 4-neighbour pairs (where `both` is given: pairs with both samples in it)."""
    out = []
    for ax in (0, 1):
        n = a.shape[ax]
        d = np.abs(np.take(a, range(1, n), ax) - np.take(a, range(n - 1), ax))
        if both is not None:
            d = d[np.take(both, range(n - 1), ax) & np.take(both, range(1, n), ax)]
        out.append(d.ravel())
    return np.concatenate(out)


def stats(x):
    x = np.asarray(x, np.float64)
    if x.size == 0:
        return dict(n=0)
    return dict(n=int(x.size), median=round(float(np.median(x)), 3), p95=round(float(np.percentile(x, 95)), 3),
                max=round(float(x.max()), 3))


# ------------------------------------------------------------------------------------------- channels
def albedo_of(gr, areas, bed, depth, K):
    """Linear albedo (..., 3) from the eleven ground fractions, the area weights, the bed and the sand depth (m)."""
    c = lambda k: np.array(K[k], np.float64)  # noqa: E731
    g = lambda n: np.clip(gr[..., GI[n]], 0, 1)[..., None]  # noqa: E731
    band = (np.sin(np.asarray(bed, np.float64) * 2.399) * 0.5 + 0.5)[..., None]
    bc = K["bedContrast"]
    wr = np.clip(areas[..., RANGES], 0, 1)[..., None]
    rock_c = c("rock") * (1 - bc + 2 * bc * band) * (1 - wr) + c("mountains") * wr
    talus_c = 0.5 * (rock_c + c("badlands"))
    deep = ss(20.0, 150.0, depth)[..., None]
    sand_c = c("sand") * (1 - deep) + c("oldSand") * deep
    wc = np.clip(areas[..., CHOTT], 0, 1)[..., None]
    silt_c = c("alluvium") * (1 - wc) + c("seaFloor") * wc
    alb = np.broadcast_to(c("serir"), gr.shape[:-1] + (3,)).astype(np.float64)
    for name, col in (("gravel", c("serir")), ("pavement", c("hammada")), ("talus", talus_c), ("rock", rock_c),
                      ("ledge", rock_c), ("deposit", c("alluvium")), ("fresh", c("alluvium")), ("silt", silt_c),
                      ("sand", sand_c), ("salt", c("salt"))):
        w = g(name)
        alb = alb * (1 - w) + col * w
    v = K["varnish"] * g("varnish")
    return alb * (1 - v) + (c("basalt") / 1.1) * v


def wear_of(G, slope, lee, la, cellm):
    flood = ss(6.32, 7.4, la) * np.clip(G["deposit"] + G["fresh"], 0, 1)
    flat = np.clip(1 - G["rock"] - 0.5 * G["talus"], 0, 1) * ss(0.82, 0.97, np.cos(np.radians(slope)))
    shelter = ss(0.5, 5.0, lee)
    dust = np.clip(WEAR_DUST_PATCH * flat * (0.55 + 0.45 * shelter) * (1 - flood) * (1 - G["fresh"]), 0, 1)
    up = np.clip((np.log10(np.maximum(10.0 ** la - cellm ** 2, 1.0)) - 2.0) / 6.0, 0, 1)
    streak = np.clip(G["rock"] * (1 - G["fresh"]) * ss(0.2, 0.45, up), 0, 1)
    supply = np.clip(G["sand"] + 0.15 * G["deposit"] + 0.3 * G["silt"], 0.08, 1)
    obstacle = np.clip(G["talus"] + G["ledge"] + 0.5 * G["rock"] + shelter, 0, 1)
    drift = np.clip(WEAR_DRIFT_PATCH * supply * (1 - 0.8 * flood) * flat * obstacle, 0, 1)
    return dust, streak, drift


def placement_of(G, slope, la):
    P = PLACE
    k = (P["kFan"] + (P["kRubble"] - P["kFan"]) * G["talus"]) / P["kRubble"]
    k = k * np.clip(np.maximum(np.maximum(G["deposit"], G["gravel"]), G["pavement"]) + G["talus"], 0, 1)
    stones = np.clip(k * (1 - G["sand"]) * (1 - G["rock"]) * (1 - np.maximum(G["salt"], G["silt"])), 0, 1)
    s = ss(3.0, 15.0, slope)
    boulders = np.clip(G["talus"] * (0.4 + 0.6 * s) + 0.3 * G["ledge"] + 0.15 * G["rock"] * s, 0, 1) * (1 - G["sand"]) * (1 - G["salt"])
    wet = ss(6.0, 8.0, la)
    plants = ((1 + P["wetGain"] * wet) / (1 + P["wetGain"]) * (1 - P["pavementCut"] * G["pavement"])
              * (1 - G["rock"] * (1 - P["ledgeShare"] * G["ledge"])) * (1 - G["salt"])
              * (1 - np.clip(G["sand"] / P["sandMoving"], 0, 1)) * np.clip((P["maxSlopeDeg"] - slope) / 10.0, 0, 1))
    return stones, np.clip(boulders, 0, 1), np.clip(plants, 0, 1)


class Inputs:
    """The planet-wide inputs every tile reads: the recipe's albedo kinds, the 2 km map's winds and sand, the dunes'
    wind threshold, tat-physics' layer."""

    def __init__(self, recipe):
        import dunes
        self.dunes = dunes
        self.recipe = recipe
        self.R = radius(recipe)
        self.K = recipe["orbit"]["albedo"]
        self.wind = {k: np.load(R4096 / f"{k}.npy", mmap_mode="r") for k in ("wind1_east", "wind1_north", "wind2_east", "wind2_north")}
        self.sand = np.load(R4096 / "sand.npy", mmap_mode="r")
        dj = json.loads((HERE.parent / "recipes" / "tatooine" / "dunes.json").read_text(encoding="utf-8"))
        self.threshold = float(dj["weights"]["thresholdMS"])
        self.tp = physics_lane()


def derive(t, I):
    """Every v003 channel on a tile's haloed grid from its (set-in) ground. t: height, ground (H, W, 11), areas
    (H, W, 7), bed, area, la, dirs. Returns name -> (H, W) array, the categorical ones as ints."""
    h = np.asarray(t["height"], np.float64)
    gr = np.clip(np.asarray(t["ground"], np.float64), 0, 1)
    areas = np.asarray(t["areas"], np.float64)
    la = np.asarray(t["la"], np.float64)
    d = np.asarray(t["dirs"], np.float64)
    grad, cellm = tangent_gradient(h, d, I.R)
    slope = np.degrees(np.arctan(np.linalg.norm(grad, axis=-1)))
    w = [face_bilinear(I.wind[k], d) for k in ("wind1_east", "wind1_north", "wind2_east", "wind2_north")]
    _, toward, _ = I.dunes.rdp_dp_from_seasons(*w, I.threshold, spread_deg=25.0)
    east, north = cube.east_north(d)
    tw = np.radians(toward)[..., None]
    wv = np.sin(tw) * east + np.cos(tw) * north
    lee = np.degrees(np.arctan(np.maximum(-np.sum(grad * wv, -1), 0.0)))
    depth = face_blend(I.sand, d)
    G = {g: gr[..., k] for k, g in enumerate(GROUND)}
    dust, streak, drift = wear_of(G, slope, lee, la, cellm)
    masks = dict(G)
    masks["dunes"] = G["sand"] * np.clip(areas[..., ERG], 0, 1)
    phys = I.tp.physics_layer(h, float(np.median(cellm)), masks)["material"].astype(np.int16)
    stones, boulders, plants = placement_of(G, slope, la)
    alb = albedo_of(gr, areas, t["bed"], depth, I.K)
    ch = dict(height=h, flow=10.0 ** la, wind1_east=w[0], wind1_north=w[1], wind2_east=w[2], wind2_north=w[3],
              albedo_r=alb[..., 0], albedo_g=alb[..., 1], albedo_b=alb[..., 2], area=np.asarray(t["area"], np.int16),
              wear_dust=dust, wear_streak=streak, wear_drift=drift, physics=phys, sand_depth=depth, stones=stones,
              boulders=boulders, plants=plants)
    ch.update(G)
    # Published geomorphology sidecar channels (p.bin + g.png: bed_p, cover_t, fluvial_fl, exposure_age, drained_a)
    if "bed_p" in t:
        ch["bed_p"] = np.asarray(t["bed_p"], np.float64)
        ch["cover_t"] = np.asarray(t["cover_t"], np.float64)
        ch["fluvial_fl"] = np.asarray(t["fluvial_fl"], np.float64)
        ch["exposure_age"] = np.asarray(t["exposure_age"], np.float64)
        ch["drained_a"] = np.asarray(t.get("drained_a", 10.0 ** la), np.float64)
    return ch


# ------------------------------------------------------------------------------------------- codec
ENC = dict(height=v003.encode_height, flow=v003.encode_flow, sand_depth=v003.encode_sand,
           bed_p=v003.encode_bed_p, cover_t=v003.encode_cover_t, exposure_age=v003.encode_age,
           drained_a=v003.encode_flow,
           area=lambda x: v003.encode_class(x, NAREA), physics=lambda x: v003.encode_class(x, NPHYS))
DEC = dict(height=v003.decode_height, flow=v003.decode_flow, sand_depth=v003.decode_sand,
           bed_p=v003.decode_bed_p, cover_t=v003.decode_cover_t, exposure_age=v003.decode_age,
           drained_a=v003.decode_flow,
           area=lambda v: v003.decode_class(v, NAREA), physics=lambda v: v003.decode_class(v, NPHYS))
for _k in ("wind1_east", "wind1_north", "wind2_east", "wind2_north"):
    ENC[_k], DEC[_k] = v003.encode_wind, v003.decode_wind
for _k in ("albedo_r", "albedo_g", "albedo_b"):
    ENC[_k], DEC[_k] = v003.encode_albedo, v003.decode_albedo
CHANNELS = [c for cs in v003.FILES.values() for c in cs]
GEOMORPH_CHANNELS = [c for cs in v003.GEOMORPH_FILES.values() for c in cs]
QUANTUM = dict(height=v003.HEIGHT_STEP_M, bed_p=v003.BED_P_STEP_M, cover_t=v003.COVER_T_STEP_M,
               sand_depth=v003.SAND_STEP_M, **{k: v003.WIND_STEP_MS for k in ("wind1_east", "wind1_north", "wind2_east", "wind2_north")})


def enc(name, x):
    return ENC.get(name, v003.encode_unit)(x)


def dec(name, v):
    return DEC.get(name, v003.decode_unit)(v)


def encode_tile(ch):
    """name -> (256, 256) values (classes as ints 0..n-1) to kind -> encoded array. A missing class or a non-finite
    value fails here, before anything is written. Encodes optional geomorph files (p.bin, g.png) when present."""
    out = {}
    specs = list(v003.FILES.items())
    if all(c in ch for c in GEOMORPH_CHANNELS):
        specs += list(v003.GEOMORPH_FILES.items())
    for kind, names in specs:
        for n in names:
            x = np.asarray(ch[n])
            if x.shape != (TILE, TILE):
                raise v003.Invalid(f"{n}: shape {x.shape}")
            if n in v003.CATEGORICAL:
                if np.any(x < 0):
                    raise v003.Invalid(f"{n}: a missing class")
            elif not np.all(np.isfinite(x)):
                raise v003.Invalid(f"{n}: not finite")
        if kind in ("h.bin", "p.bin"):
            out[kind] = enc(names[0], ch[names[0]])
        else:
            out[kind] = np.stack([enc(n, ch[n]) for n in names], -1)
    return out


def write_tile(root, L, face, tj, ti, coded):
    """Writes a tile's files (core eight + optional geomorph p.bin/g.png); returns kind -> SHA-256."""
    sha = {}
    for kind, a in coded.items():
        p = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        p.parent.mkdir(parents=True, exist_ok=True)
        if kind in ("h.bin", "p.bin"):
            p.write_bytes(np.ascontiguousarray(a, "<u2").tobytes())
        else:
            v003.write_png(p, a)
        sha[kind] = sha256(p)
    return sha


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def read_raw(root, L, face, tj, ti):
    out = {}
    for kind in v003.FILES:
        p = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        if kind == "h.bin":
            b = p.read_bytes()
            if len(b) != TILE * TILE * 2:
                raise v003.Invalid(f"{p}: {len(b)} bytes")
            out[kind] = np.frombuffer(b, "<u2").reshape(TILE, TILE)
        else:
            out[kind] = v003.read_png(p)
    for kind in v003.GEOMORPH_FILES:
        p = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        if not p.exists():
            continue
        if kind == "p.bin":
            b = p.read_bytes()
            if len(b) != TILE * TILE * 2:
                raise v003.Invalid(f"{p}: {len(b)} bytes")
            out[kind] = np.frombuffer(b, "<u2").reshape(TILE, TILE)
        else:
            out[kind] = v003.read_png(p)
    return out


def decode_raw(raw):
    ch = {}
    specs = list(v003.FILES.items()) + [(k, ns) for k, ns in v003.GEOMORPH_FILES.items() if k in raw]
    for kind, names in specs:
        a = raw[kind]
        if kind in ("h.bin", "p.bin"):
            ch[names[0]] = dec(names[0], a)
        else:
            for k, n in enumerate(names):
                ch[n] = dec(n, a[..., k])
    return ch


def coarsen(kids_raw):
    """v003's coarsen: kids_raw[a][b] the raw tiles of children (2tj + a, 2ti + b). Continuous channels: the box mean
    of the decoded values; categorical: the 2 x 2 mode of the bytes. Returns kind -> encoded array."""
    specs = list(v003.FILES.items())
    if all(all(k in kids_raw[a][b] for k in v003.GEOMORPH_FILES) for a in (0, 1) for b in (0, 1)):
        specs += list(v003.GEOMORPH_FILES.items())
    big = {}
    for kind, names in specs:
        for k, n in enumerate(names):
            rows = []
            for a in (0, 1):
                cols = []
                for b in (0, 1):
                    r = kids_raw[a][b][kind]
                    cols.append(r if kind in ("h.bin", "p.bin") else r[..., k])
                rows.append(np.concatenate(cols, 1))
            big[n] = np.concatenate(rows, 0)
    ch = {}
    for n, v in big.items():
        if n in v003.CATEGORICAL:
            ch[n] = v003.coarsen_class(v, len(v003.CATEGORICAL[n])).astype(np.int16) - 1
        else:
            ch[n] = v003.coarsen_mean(dec(n, v))
    return encode_tile(ch)


# ------------------------------------------------------------------------------------------- stages
def gen_path(work, face, ti, tj):
    return Path(work) / "gen" / f"{face}_{tj}_{ti}.npz"


def gen_record(res, face):
    """What a tile keeps of landform.face_tile's result (the dtypes the sample saves): height, ground, areas, bed,
    area, la, geomorph channels (bed_p, cover_t, fluvial_fl, exposure_age, drained_a) and the haloed grid's first index."""
    rec = dict(height=res["height"].astype(np.float32), ground=res["ground"].astype(np.float32),
               areas=res["areas"].astype(np.float32), bed=res["bed"].astype(np.uint8), area=res["area"].astype(np.uint8),
               la=np.asarray(res["aux"]["la"], np.float32), i0=res["index"]["i0"], j0=res["index"]["j0"], face=face)
    for k in ("bed_p", "cover_t", "fluvial_fl", "exposure_age", "drained_a"):
        if k in res["aux"]:
            rec[k] = np.asarray(res["aux"][k], np.float32)
    return rec


def as_tile(z, face):
    """A gen_record (or its .npz) as the tile derive() takes: the fields, the index and the grid's directions."""
    t = {k: z[k] for k in ("height", "ground", "areas", "bed", "area", "la")}
    for k in ("bed_p", "cover_t", "fluvial_fl", "exposure_age", "drained_a"):
        if k in z:
            t[k] = z[k]
    t["i0"], t["j0"], t["face"] = int(z["i0"]), int(z["j0"]), int(z["face"])
    n = t["height"].shape[0]
    t["dirs"] = tile_dirs(face, t["i0"], t["j0"], n)
    return t


def stage_generate(work, recipe, only=None):
    """landform's face tiles, one at a time (halo HALO), each saved to work/gen/<face>_<tj>_<ti>.npz."""
    import landform
    landform.QUIET["on"] = True
    landform.TILE_CACHE["L1"] = L1_CACHE
    mp = landform.Map(MAPDIR)
    blk, pair = sample_tiles()
    times = {}
    tp = Path(work) / "times-generate.json"
    if tp.exists():
        times = json.loads(tp.read_text())
    for face, ti, tj in (only or blk + pair):
        p = gen_path(work, face, ti, tj)
        p.parent.mkdir(parents=True, exist_ok=True)
        t = time.time()
        res = landform.face_tile(face, ti, tj, mp, recipe, halo=HALO)
        np.savez(p, **gen_record(res, face))
        del res
        times[f"{face}/{tj}_{ti}"] = round(time.time() - t, 2)
        log(f"generated tile {face}/{tj}_{ti} in {times[f'{face}/{tj}_{ti}']} s")
    landform.clear_tiles()
    tp.write_text(json.dumps(times, indent=1), encoding="utf-8")
    return times


def stage_region(work, recipe):
    """Region v002's box means at every sample of the set-in box: work/region.npz."""
    rb = RegionBox()
    i_lo, i_hi, j_lo, j_hi = region_bbox(rb, recipe)
    log(f"region box: face 0, i {i_lo}..{i_hi}, j {j_lo}..{j_hi}")
    R = radius(recipe)
    # one ring more for the spacing, cut after
    S, Tt = np.meshgrid(-1.0 + (2.0 * np.arange(i_lo - 1, i_hi + 1) + 1.0) / N7, -1.0 + (2.0 * np.arange(j_lo - 1, j_hi + 1) + 1.0) / N7)
    d = cube.dirs_of(BLOCK["face"], S, Tt)
    _, cellm = tangent_gradient(np.zeros(d.shape[:2]), d, R)
    d, cellm = d[1:-1, 1:-1], cellm[1:-1, 1:-1]
    c, e, n = heart_chart(R, rb.chart["anchorLatDeg"], rb.chart["anchorLonDeg"])
    x, z = chart_xy(c, e, n, d, R)
    t = time.time()
    inside, vals = rb.box_means(x, z, cellm, ["height"] + GROUND)
    reg = np.stack([vals["height"]] + [vals[g] for g in GROUND], -1).astype(np.float64)
    np.savez(Path(work) / "region.npz", i0=i_lo, j0=j_lo, inside=inside, reg=reg, bed=vals["bed"], cell=cellm, x=x, z=z)
    log(f"region set-in values: {int(inside.sum())} samples inside, {time.time() - t:.0f} s")
    return dict(box=[i_lo, i_hi, j_lo, j_hi], inside=int(inside.sum()), seconds=round(time.time() - t, 1))


def load_gen(work, face, ti, tj):
    return as_tile(np.load(gen_path(work, face, ti, tj)), face)


def box_tiles(i_lo, i_hi, j_lo, j_hi, face=0):
    """The level-7 tiles (face, ti, tj) whose cores meet the sample box [i_lo, i_hi) x [j_lo, j_hi)."""
    return [(face, ti, tj) for tj in range(j_lo // TILE, (j_hi - 1) // TILE + 1)
            for ti in range(i_lo // TILE, (i_hi - 1) // TILE + 1)]


def region_patch(work, recipe, tiles=None):
    """The set-in on the fixed box: the generated land there (the cores of `tiles`, by default the block's), the
    region's values, the carried difference; and the step at the region's edge before and after."""
    z = np.load(Path(work) / "region.npz")
    i0, j0, inside, reg, rbed, cellm = int(z["i0"]), int(z["j0"]), z["inside"], z["reg"], z["bed"], z["cell"]
    H, W = inside.shape
    gen = np.full((H, W, 1 + len(GROUND)), np.nan)
    blk = tiles if tiles is not None else sample_tiles()[0]
    for face, ti, tj in blk:
        t = np.load(gen_path(work, face, ti, tj))
        core = np.concatenate([t["height"][..., None], t["ground"]], -1)[HALO:-HALO, HALO:-HALO]
        gi0, gj0 = ti * TILE, tj * TILE
        a0, a1 = max(gi0, i0), min(gi0 + TILE, i0 + W)
        b0, b1 = max(gj0, j0), min(gj0 + TILE, j0 + H)
        if a0 < a1 and b0 < b1:
            gen[b0 - j0:b1 - j0, a0 - i0:a1 - i0] = core[b0 - gj0:b1 - gj0, a0 - gi0:a1 - gi0]
    if np.isnan(gen).any():
        raise ValueError("the set-in box is not inside the block")
    cell = float(np.median(cellm))
    blend_cells = BLEND_M / cell
    pub, source, dist = set_in(gen, reg, inside, blend_cells)
    pub[..., 1:] = np.clip(pub[..., 1:], 0, 1)
    before = np.where(inside, reg[..., 0], gen[..., 0])
    after = pub[..., 0]
    band = (source == 1)
    gy, gx = np.gradient(after, cell)
    grade = np.degrees(np.arctan(np.hypot(gx, gy)))
    gyb, gxb = np.gradient(gen[..., 0], cell)
    gradeg = np.degrees(np.arctan(np.hypot(gxb, gyb)))
    sand_b = np.where(inside, reg[..., 1 + GI["sand"]], gen[..., 1 + GI["sand"]])
    rep = dict(cellM=round(cell, 2), blendCells=round(blend_cells, 2), box=dict(i0=i0, j0=j0, width=W, height=H),
               samples=dict(region=int((source == 2).sum()), blend=int(band.sum()), generated=int((source == 0).sum())),
               heightStepM=dict(before=stats(edge_steps(before, inside)), after=stats(edge_steps(after, inside)),
                                adjacentInsideRegion=stats(inner_steps(after, inside)),
                                adjacentInBlend=stats(inner_steps(after, band)),
                                adjacentGenerated=stats(inner_steps(gen[..., 0], ~inside))),
               sandStep=dict(before=stats(edge_steps(sand_b, inside)), after=stats(edge_steps(pub[..., 1 + GI["sand"]], inside))),
               gradeDegInBlend=dict(after=stats(grade[band]), generatedThere=stats(gradeg[band])),
               regionMinusGeneratedM=stats(np.abs(reg[..., 0] - gen[..., 0])[inside]))
    return dict(i0=i0, j0=j0, pub=pub, source=source, inside=inside, bed=rbed, report=rep)


def apply_patch(t, patch):
    """Writes the set-in into a tile's haloed fields by position; returns the source map of the haloed grid."""
    n = t["height"].shape[0]
    src = np.zeros((n, n), np.uint8)
    if t["face"] != BLOCK["face"]:
        return src
    H, W = patch["source"].shape
    i0, j0 = patch["i0"], patch["j0"]
    a0, a1 = max(t["i0"], i0), min(t["i0"] + n, i0 + W)
    b0, b1 = max(t["j0"], j0), min(t["j0"] + n, j0 + H)
    if a0 >= a1 or b0 >= b1:
        return src
    ts = (slice(b0 - t["j0"], b1 - t["j0"]), slice(a0 - t["i0"], a1 - t["i0"]))
    ps = (slice(b0 - j0, b1 - j0), slice(a0 - i0, a1 - i0))
    pub, s, ins = patch["pub"][ps], patch["source"][ps], patch["inside"][ps]
    h = t["height"].astype(np.float64)
    g = t["ground"].astype(np.float64)
    bed = t["bed"].astype(np.float64)
    h[ts] = np.where(s > 0, pub[..., 0], h[ts])
    g[ts] = np.where((s > 0)[..., None], pub[..., 1:], g[ts])
    bed[ts] = np.where(ins, patch["bed"][ps], bed[ts])
    t["height"], t["ground"], t["bed"] = h, g, bed
    src[ts] = s
    return src


def publish_tile(t, patch, I):
    """One level-7 tile from its generated fields (as_tile): the set-in by position (patch may be None), every
    channel derived on the haloed grid, cut to the core and encoded. Returns (kind -> encoded array, the tile's
    source record, samples deeper than the codec's sand depth)."""
    src = apply_patch(t, patch) if patch is not None else np.zeros(t["height"].shape, np.uint8)
    ch = derive(t, I)
    c = (slice(HALO, -HALO), slice(HALO, -HALO))
    ch = {k: v[c] for k, v in ch.items()}
    clipped = int((ch["sand_depth"] > 255.5 * v003.SAND_STEP_M).sum())
    coded = encode_tile(ch)
    s = src[c]
    rec = dict(source=[k for k, v in (("generated", (s < 2).sum()), ("region v002", (s >= 1).sum())) if v > 0],
               samples={"generated": int((s == 0).sum()), "region v002 blend": int((s == 1).sum()), "region v002": int((s == 2).sum())})
    return coded, rec, clipped


def git_info():
    def run(*a):
        try:
            return subprocess.run(["git", *a], cwd=HERE, capture_output=True, text=True, timeout=30).stdout.strip()
        except Exception:  # noqa: BLE001
            return ""
    files = ["landform.py", "dunes.py", "backdrop.py", "v003.py", "publish_v003.py", "../recipes/tatooine/planet.json"]
    dirty = [ln.split(maxsplit=1)[1] for ln in run("status", "--porcelain", "--", *files).splitlines() if ln.strip()]
    return dict(commit=run("rev-parse", "HEAD"), dirtyAtRun=dirty,
                sha256={f: sha256(HERE / f) for f in files if (HERE / f).exists()})


def stage_publish(out, work, recipe):
    out, work = Path(out), Path(work)
    I = Inputs(recipe)
    patch = region_patch(work, recipe)
    log(f"set-in: step at the region's edge {patch['report']['heightStepM']}")
    tmp = out.parent / f".{out.name}.partial"
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True)
    blk, pair = sample_tiles()
    tiles, times = {}, {}
    gtimes = json.loads((work / "times-generate.json").read_text()) if (work / "times-generate.json").exists() else {}
    clipped = 0
    for face, ti, tj in blk + pair:
        t0 = time.time()
        t = load_gen(work, face, ti, tj)
        coded, rec, n_clip = publish_tile(t, patch, I)
        clipped += n_clip
        sha = write_tile(tmp, L7, face, tj, ti, coded)
        name = f"{L7}/{face}/{tj}_{ti}"
        tiles[name] = dict(level=L7, face=face, tj=tj, ti=ti, **rec, sha256=sha)
        times[name] = dict(generateS=gtimes.get(f"{face}/{tj}_{ti}"), publishS=round(time.time() - t0, 2))
        log(f"tile {name}: {times[name]}")
        del t, coded
    # coarser levels where every child exists
    levels = {L7: {}}
    for name, v in tiles.items():
        levels[L7].setdefault(str(v["face"]), 0)
        levels[L7][str(v["face"])] += 1
    have = {(v["face"], v["tj"], v["ti"]) for v in tiles.values()}
    for L in (6, 5):
        levels[L] = {}
        parents = sorted({(f, tj // 2, ti // 2) for f, tj, ti in have})
        new = set()
        for f, tj, ti in parents:
            kids = [(f, 2 * tj + a, 2 * ti + b) for a in (0, 1) for b in (0, 1)]
            if not all(k in have for k in kids):
                continue
            t0 = time.time()
            raw = [[read_raw(tmp, L + 1, f, 2 * tj + a, 2 * ti + b) for b in (0, 1)] for a in (0, 1)]
            sha = write_tile(tmp, L, f, tj, ti, coarsen(raw))
            name = f"{L}/{f}/{tj}_{ti}"
            kn = [f"{L + 1}/{f}/{2 * tj + a}_{2 * ti + b}" for a in (0, 1) for b in (0, 1)]
            srcs = sorted({s for k in kn for s in tiles[k]["source"]})
            tiles[name] = dict(level=L, face=f, tj=tj, ti=ti, source=srcs, children=kn, sha256=sha)
            times[name] = dict(publishS=round(time.time() - t0, 2))
            levels[L][str(f)] = levels[L].get(str(f), 0) + 1
            new.add((f, tj, ti))
        have = new
    gi = git_info()
    write_meta(tmp, recipe, gi, patch["report"])
    cov = dict(
        what="map v003's small joined sample: which tiles exist per level and face, what made each, every stand-in, "
             "the checks (publish_v003.py check writes them)",
        version="v003-sample", schema="planet/map/v003-schema.md", codec="scripts/houdini/world/planet/v003.py",
        complete=False,
        pointer="planet/map/current.json is not changed by a sample: it moves to v003 only when every level 0..7 tile "
                "of every face exists and no tile holds a NaN or an unset sample",
        levels={str(L): dict(faceSamples=TILE * 2 ** L, tilesPerFace=levels[L], tiles=sum(levels[L].values())) for L in levels},
        levelNotes={"7": "a 4 x 4 block on face 0 (ti 74..77, tj 110..113) round the heartland with region v002 set in, and the "
                         "face 4 / face 0 pair at 45 W 9.6 N: 4/83_127 and 0/83_0",
                    "6": "written where all four level-7 children exist: the block's 2 x 2 (the face-edge pair has no full set)",
                    "5": "none: the block is aligned to 2, not 4, so that region v002 lies whole inside it (its 80 km "
                         "north-south crosses the 4-aligned line j = 28,672); no level-5 tile has its four level-6 children"},
        sources=dict(generated="landform.py face_tile (L1 at 250 m) on map v002, the recipe's areas",
                     **{"region v002": "land/region/v002 heights and masks, box means of its 4 m samples over each 250 m "
                                       "cell, blended over 3 km into the generated land (samples counts: inside, blend)"}),
        standIns=STAND_INS + ([dict(channel="x.png sand_depth clipped", why=f"{clipped} level-7 samples deeper than 255 m")] if clipped else []),
        sandDepthClippedSamples=clipped,
        regionSetIn=patch["report"],
        tiles=tiles)
    (tmp / "coverage.json").write_text(json.dumps(cov, indent=1), encoding="utf-8")
    if out.exists():
        shutil.rmtree(out)
    os.replace(tmp, out)
    (work / "times-publish.json").write_text(json.dumps(times, indent=1), encoding="utf-8")
    log(f"published {out}: {sum(1 for _ in tiles)} tiles")
    return dict(times=times, region=patch["report"], clipped=clipped)


def write_meta(root, recipe, gi, rep):
    dv = json.loads((DUNES / "current.json").read_text()) if (DUNES / "current.json").exists() else {}
    K = recipe["orbit"]["albedo"]
    meta = dict(
        what="Tatooine's planet map v003, the small joined sample (scripts/houdini/world/planet/publish_v003.py): the "
             "schema's layout, levels 7 and 6 round the heartland with region v002 set in, and a pair across a cube edge",
        version="v003-sample", written=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), by="tat-planet",
        radiusM=radius(recipe), tile=TILE, faceSamples={str(L): TILE * 2 ** L for L in range(0, 11)},
        levelsInSample=[7, 6], names="tiles/<L>/<face>/<tj>_<ti>.<kind>",
        cube="cube.py / src/astra/planet/cubeface.js: faces 0-5, cell-centred, s = -1 + (2i + 1)/N, row 0 at t = -1",
        heightMinM=v003.HEIGHT_MIN_M, heightStepM=v003.HEIGHT_STEP_M, windStepMS=v003.WIND_STEP_MS, sandStepM=v003.SAND_STEP_M,
        flowLog10Max=v003.FLOW_LOG10_MAX, files=v003.FILES, areas=v003.AREAS, physics=v003.PHYSICS,
        categorical="stored as id + 1, byte 0 missing (never written), 2 x 2 mode to coarsen, tie to the lowest id; never interpolated",
        albedo=dict(source="the recipe's orbit.albedo kinds, made from the land's own texture sets by albedo.py (surfaces.json "
                           "rockColumn.palette and .beds, the varnish colour), mixed by the ground fractions (publish_v003.py)",
                    kinds={k: K[k] for k in ("sand", "oldSand", "serir", "hammada", "alluvium", "rock", "badlands", "mountains",
                                              "salt", "seaFloor", "basalt")},
                    bedContrast=K["bedContrast"], varnish=K["varnish"], fromLand=K.get("fromLand", {}).get("surfaces")),
        wind="planet/work/r4096h wind1_*, wind2_* (the two seasonal sand-moving winds dunes_at reads), bilinear on the point's face",
        dunes=dict(version=dv.get("version"), path=f"planet/map/dunes/{dv.get('path', '')}"),
        region=dict(version="v002", path="land/region/v002", blendM=BLEND_M, edgeStep=rep["heightStepM"]),
        places=dict(setIn=None, note="no place window set in at level 7 (each is 8 samples; region v002 holds them at 4 m)"),
        map=MAPDIR, recipe=dict(file="scripts/houdini/world/recipes/tatooine/planet.json", **gi),
        sample=dict(block=dict(face=BLOCK["face"], ti=list(range(*BLOCK["ti"])), tj=list(range(*BLOCK["tj"]))),
                    pair=[dict(face=f, ti=ti, tj=tj) for f, ti, tj in PAIR], mosEisley=dict(lat=33.6, lon=8.0, face=0, ti=75, tj=112)),
    )
    (Path(root) / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")


# ------------------------------------------------------------------------------------------- check
def neighbours_across(face, tj, ti, side):
    """The tile and its first row/column across `side` (+i, -i, +j, -j) of a level-7 tile, by cube.index_of on the
    edge samples: returns (face2, tj2, ti2, rows2, cols2) giving, for each edge sample k, the neighbour's sample."""
    c = cube.centres(N7)
    k = np.arange(TILE)
    if side in ("+i", "-i"):
        i = np.full(TILE, ti * TILE + (TILE - 1 if side == "+i" else 0))
        j = tj * TILE + k
        ds, dt = (2.0 / N7 if side == "+i" else -2.0 / N7), 0.0
    else:
        j = np.full(TILE, tj * TILE + (TILE - 1 if side == "+j" else 0))
        i = ti * TILE + k
        ds, dt = 0.0, (2.0 / N7 if side == "+j" else -2.0 / N7)
    d = cube.dirs_of(face, c[i] + ds, c[j] + dt)
    g = cube.index_of(d, N7)
    f2, r = np.divmod(g, N7 * N7)
    j2, i2 = np.divmod(r, N7)
    if len(np.unique(f2)) != 1 or len(np.unique(j2 // TILE)) != 1 or len(np.unique(i2 // TILE)) != 1:
        raise ValueError("an edge's neighbours span tiles")
    return int(f2[0]), int(j2[0] // TILE), int(i2[0] // TILE), j2 % TILE, i2 % TILE, (j - tj * TILE, i - ti * TILE)


def find_joins(tiles, sides=("+i", "+j")):
    """The pairs of level-7 tiles in `tiles` (keys (face, tj, ti)) that meet across each tile's `sides`:
    (A, B, (rows, cols) of A's edge, (rows, cols) of B's first samples across it, side). With all four sides a
    pair is listed once (the cube edges 1-j / 3-i and 3-j / 5-j are no tile's +i or +j)."""
    joins, seen = [], set()
    for (f, tj, ti) in list(tiles):
        for side in sides:
            f2, tj2, ti2, r2, c2, (r1, c1) = neighbours_across(f, tj, ti, side)
            if (f2, tj2, ti2) not in tiles:
                continue
            key = frozenset([(f, tj, ti), (f2, tj2, ti2)])
            if key in seen:
                continue
            seen.add(key)
            joins.append(((f, tj, ti), (f2, tj2, ti2), (r1, c1), (r2, c2), side))
    return joins


def join_stats(decoded, joins, fails):
    """Per channel and group (within a face, across a face edge): the differences across the joins against the
    differences of adjacent samples inside the joined tiles along the same axis (each tile's own axis across its
    edge). Continuous: P95 at most 1.5 x the inside P95 and max at most the inside max, plus a quantum;
    categorical: the share that changes at most twice the inside share + 0.02. A failure is appended to fails."""
    jr = {}
    groups = {"joins": [j for j in joins if j[0][0] == j[1][0]], "faceEdge": [j for j in joins if j[0][0] != j[1][0]]}
    for name in CHANNELS:
        cat = name in v003.CATEGORICAL
        val = (lambda x: np.log10(x) / v003.FLOW_LOG10_MAX) if name == "flow" else (lambda x: x)
        dif = (lambda x, y: (x != y).astype(float)) if cat else (lambda x, y: np.abs(x - y))
        q = QUANTUM.get(name, 1 / 255.0)
        res = {}
        for label, js in groups.items():
            if not js:
                continue
            across, ref, seen = [], [], set()
            for A, B, (r1, c1), (r2, c2), side in js:
                across.append(dif(val(np.asarray(decoded[A][name], np.float64))[r1, c1], val(np.asarray(decoded[B][name], np.float64))[r2, c2]))
                axA = 1 if side in ("+i", "-i") else 0
                axB = 1 if np.all(np.asarray(c2) == np.asarray(c2)[0]) else 0
                for T, ax in ((A, axA), (B, axB)):     # the reference: adjacent samples along the axis across the edge
                    if (T, ax) in seen:
                        continue
                    seen.add((T, ax))
                    t = val(np.asarray(decoded[T][name], np.float64))
                    ref.append((dif(t[:, 1:], t[:, :-1]) if ax == 1 else dif(t[1:, :], t[:-1, :])).ravel())
            x, r = np.concatenate(across), np.concatenate(ref)
            if cat:
                ok = x.mean() <= 2 * r.mean() + 0.02
                res[label] = dict(n=int(x.size), changeShare=round(float(x.mean()), 4), insideChangeShare=round(float(r.mean()), 4), pass_=bool(ok))
            else:
                p95, mx, rp95, rmx = (float(np.percentile(x, 95)), float(x.max()), float(np.percentile(r, 95)), float(r.max()))
                ok = p95 <= 1.5 * rp95 + q and mx <= rmx + q
                res[label] = dict(n=int(x.size), p95=round(p95, 4), max=round(mx, 4), insideP95=round(rp95, 4), insideMax=round(rmx, 4), pass_=bool(ok))
            res[label]["pass"] = res[label].pop("pass_")
            if not res[label]["pass"]:
                fails.append(f"join {label} {name}: {res[label]}")
        jr[name] = res
    return jr


def check(root):
    root = Path(root)
    cov = json.loads((root / "coverage.json").read_text())
    fails, shaok = [], 0
    decoded = {}
    for name, v in cov["tiles"].items():
        L, f, tj, ti = v["level"], v["face"], v["tj"], v["ti"]
        for kind in v003.FILES:
            p = root / v003.tile_name(L, f, tj, ti, kind)
            if not p.exists():
                fails.append(f"{name}: {kind} missing")
                continue
            s = sha256(p)
            if v["sha256"].get(kind) != s:
                fails.append(f"{name}: {kind} SHA-256 differs from the record")
            v["sha256"][kind] = s
            shaok += 1
        try:
            raw = read_raw(root, L, f, tj, ti)
            ch = decode_raw(raw)
        except v003.Invalid as e:
            fails.append(f"{name}: {e}")
            continue
        h = raw["h.bin"]
        if np.any(h == 0) or np.any(h == 65535):
            fails.append(f"{name}: a height at the codec's end (unset?)")
        for n, a in ch.items():
            if not np.all(np.isfinite(a)):
                fails.append(f"{name}: {n} not finite")
        if L == L7:
            decoded[(f, tj, ti)] = ch
        if "children" in v:
            kids = [[read_raw(root, L + 1, f, 2 * tj + a, 2 * ti + b) for b in (0, 1)] for a in (0, 1)]
            again = coarsen(kids)
            for kind, a in again.items():
                if not np.array_equal(np.asarray(a), np.asarray(raw[kind])):
                    fails.append(f"{name}: {kind} is not its children coarsened by the rules")
    # holes: the block and the pair all there, the block's level 6
    blk, pair = sample_tiles()
    for f, ti, tj in blk + pair:
        if (f, tj, ti) not in decoded:
            fails.append(f"hole: {L7}/{f}/{tj}_{ti}")
    # joins
    joins = find_joins(decoded)
    jr = join_stats(decoded, joins, fails)
    # albedo per area
    alb = {}
    import colorsys
    for k, a in enumerate(v003.AREAS):
        rgb, n = [], 0
        for ch in decoded.values():
            m = ch["area"] == k
            if m.any():
                rgb.append(np.stack([ch["albedo_r"][m], ch["albedo_g"][m], ch["albedo_b"][m]], -1))
        if not rgb:
            continue
        x = np.concatenate(rgb)
        mean = x.mean(0)
        rb_ = x[:, 0] / np.maximum(x[:, 2], 1e-6)
        sat = 1 - x.min(1) / np.maximum(x.max(1), 1e-6)
        alb[a] = dict(samples=int(len(x)), meanLinear=[round(float(v), 4) for v in mean],
                      rOverB=round(float(mean[0] / mean[2]), 2), saturation=round(colorsys.rgb_to_hsv(*mean)[1], 3),
                      rOverBMedian=round(float(np.median(rb_)), 2), saturationMedian=round(float(np.median(sat)), 3),
                      rOverBP5=round(float(np.percentile(rb_, 5)), 2), hueDeg=round(float(hue_deg(mean[None])[0]), 1))
    allx = np.concatenate([np.stack([c["albedo_r"], c["albedo_g"], c["albedo_b"]], -1).reshape(-1, 3) for c in decoded.values()])
    m = allx.mean(0)
    alb["all"] = dict(samples=int(len(allx)), meanLinear=[round(float(v), 4) for v in m], rOverB=round(float(m[0] / m[2]), 2),
                      saturation=round(colorsys.rgb_to_hsv(*m)[1], 3), heartlandGrade=dict(rOverB=2.3, saturation=0.54))
    # no pink: sand off the salt keeps R/B over 1.6, and no sample's hue leans toward magenta (sand is about 30 degrees)
    sd = np.concatenate([np.stack([c["albedo_r"], c["albedo_b"]], -1)[(c["sand"] > 0.6) & (c["salt"] < 0.1)] for c in decoded.values()])
    mx = np.concatenate([np.stack([c["albedo_r"], c["albedo_b"]], -1)[(c["sand"] > 0.6) & (c["salt"] >= 0.1)] for c in decoded.values()])
    rbs = sd[:, 0] / np.maximum(sd[:, 1], 1e-6)
    hue = hue_deg(allx)
    alb["noPink"] = dict(sandSamples=int(len(rbs)), sandROverBMin=round(float(rbs.min()), 2), sandROverBMedian=round(float(np.median(rbs)), 2),
                         sandOnSaltSamples=int(len(mx)), sandOnSaltROverBMin=round(float((mx[:, 0] / np.maximum(mx[:, 1], 1e-6)).min()), 2) if len(mx) else None,
                         hueDegP1=round(float(np.percentile(hue, 1)), 1), hueDegMedian=round(float(np.median(hue)), 1), hueDegP99=round(float(np.percentile(hue, 99)), 1))
    if rbs.min() <= 1.6:
        fails.append(f"pink: sand off the salt with R/B {rbs.min():.2f}")
    if np.percentile(hue, 1) < 15 or np.percentile(hue, 99) > 75:
        fails.append(f"pink: hue P1 {np.percentile(hue, 1):.1f}, P99 {np.percentile(hue, 99):.1f} degrees")
    phys = {}
    for k, p in enumerate(v003.PHYSICS):
        phys[p] = round(float(np.mean([np.mean(c["physics"] == k) for c in decoded.values()])), 4)
    cov["checks"] = dict(when=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), files=shaok, tiles=len(cov["tiles"]),
                         joinPairs=dict(within=sum(1 for j in joins if j[0][0] == j[1][0]), faceEdge=sum(1 for j in joins if j[0][0] != j[1][0])),
                         joins=jr, albedoByArea=alb, physicsShare=phys, fails=fails, passes=not fails)
    (root / "coverage.json").write_text(json.dumps(cov, indent=1), encoding="utf-8")
    return cov["checks"]


def hue_deg(rgb):
    """HSV hue (degrees) of linear RGB rows."""
    rgb = np.asarray(rgb, np.float64)
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    mx, mn = rgb.max(1), rgb.min(1)
    c = np.maximum(mx - mn, 1e-12)
    h = np.where(mx == r, ((g - b) / c) % 6, np.where(mx == g, (b - r) / c + 2, (r - g) / c + 4))
    return 60.0 * h


# ------------------------------------------------------------------------------------------- preview
def shade(h, cell, el=25.0, az=135.0):
    gy, gx = np.gradient(np.asarray(h, np.float64), cell)
    nrm = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    e, a = math.radians(el), math.radians(az)
    sun = np.array([math.cos(e) * math.sin(a), math.cos(e) * math.cos(a), math.sin(e)])
    return np.clip(nrm @ sun, 0, 1)


def picture(h, alb, cell):
    s = shade(h, cell)
    lum = np.clip(s / math.sin(math.radians(25)), 0, 2.2) / 2.2
    lin = alb * (0.3 + 1.7 * lum)[..., None] * 1.15
    return (np.clip(v003.linear_to_srgb(lin), 0, 1) * 255).astype(np.uint8)[::-1]


def preview(root, work, recipe=None):
    from PIL import Image
    root, work = Path(root), Path(work)
    work.mkdir(parents=True, exist_ok=True)
    recipe = recipe or load_recipe()
    R = radius(recipe)
    cell = R * (np.pi / 2) / N7
    nb_i, nb_j = BLOCK["ti"][1] - BLOCK["ti"][0], BLOCK["tj"][1] - BLOCK["tj"][0]
    H = np.zeros((nb_j * TILE, nb_i * TILE))
    A = np.zeros((nb_j * TILE, nb_i * TILE, 3))
    f = BLOCK["face"]
    for a, tj in enumerate(range(*BLOCK["tj"])):
        for b, ti in enumerate(range(*BLOCK["ti"])):
            ch = decode_raw(read_raw(root, L7, f, tj, ti))
            H[a * TILE:(a + 1) * TILE, b * TILE:(b + 1) * TILE] = ch["height"]
            A[a * TILE:(a + 1) * TILE, b * TILE:(b + 1) * TILE] = np.stack([ch["albedo_r"], ch["albedo_g"], ch["albedo_b"]], -1)
    img = picture(H, A, cell)
    Image.fromarray(img).save(work / "preview.png")
    # the region's outline, for orientation
    d = tile_dirs(f, BLOCK["ti"][0] * TILE, BLOCK["tj"][0] * TILE, nb_i * TILE)
    rb = RegionBox()
    c, e, n = heart_chart(R)
    x, z = chart_xy(c, e, n, d, R)
    ins = (x >= rb.x0) & (x <= rb.x0 + rb.sx) & (z >= rb.n0) & (z <= rb.n0 + rb.sn)
    ring = (ins & ~ndimage.binary_erosion(ins))[::-1]
    im2 = img.copy()
    im2[ring] = (0.5 * im2[ring] + 0.5 * np.array([40, 90, 200])).astype(np.uint8)
    Image.fromarray(im2).save(work / "preview-region.png")
    # the face-edge pair: face 4 to the west, face 0 to the east
    pics = []
    for face, ti, tj in PAIR:
        ch = decode_raw(read_raw(root, L7, face, tj, ti))
        pics.append((ch["height"], np.stack([ch["albedo_r"], ch["albedo_g"], ch["albedo_b"]], -1)))
    Hp = np.concatenate([p[0] for p in pics], 1)
    Ap = np.concatenate([p[1] for p in pics], 1)
    Image.fromarray(picture(Hp, Ap, cell)).save(work / "preview-edge.png")
    log(f"previews: {work / 'preview.png'}, preview-region.png, preview-edge.png")


# ------------------------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    s = sp.add_parser("sample")
    s.add_argument("--out", default=str(OUT))
    s.add_argument("--work", default=str(WORK))
    s.add_argument("--stage", default="all", choices=("generate", "region", "publish", "all"))
    c = sp.add_parser("check")
    c.add_argument("--dir", default=str(OUT))
    p = sp.add_parser("preview")
    p.add_argument("--dir", default=str(OUT))
    p.add_argument("--work", default=str(WORK))
    a = ap.parse_args()
    if a.cmd == "check":
        res = check(a.dir)
        print(json.dumps(dict(passes=res["passes"], fails=res["fails"][:20], joinPairs=res["joinPairs"],
                              height=res["joins"]["height"], albedo=res["albedoByArea"]), indent=1))
        sys.exit(0 if res["passes"] else 1)
    if a.cmd == "preview":
        preview(a.dir, a.work)
        return
    recipe = load_recipe()
    work = Path(a.work)
    work.mkdir(parents=True, exist_ok=True)
    if a.stage in ("generate", "all"):
        stage_generate(work, recipe)
    if a.stage in ("region", "all"):
        r = stage_region(work, recipe)
        (work / "region.json").write_text(json.dumps(r, indent=1), encoding="utf-8")
    if a.stage in ("publish", "all"):
        r = stage_publish(a.out, work, recipe)
        (work / "report-publish.json").write_text(json.dumps(r, indent=1, default=str), encoding="utf-8")
        preview(a.out, work, recipe)


if __name__ == "__main__":
    main()
