"""The tile tool: any square of Tatooine with the full stack, every layer from the lane that owns it.

    python tile.py make --lat LAT --lon LON [--size-km 4] [--cell 4] --out DIR [--chart auto|land|own]
    python tile.py make --x0 X0 --z0 Z0 [--chart-lat 33.6 --chart-lon 8.0] [--size-km 4] [--cell 4] --out DIR
        [--steps ground,wear,physics,placement,usd,check,preview] [--seed N] [--map planet/map/v002] [--cache DIR]
        [--lattice 500] [--halo 96] [--anchor-every 1000 | --anchors="x,z;x,z"]
    python tile.py check DIR          (exit 1, and check.json's failures, when any layer is missing or wrong)
    python tile.py preview DIR
    python tile.py demo [--root <master>/planet/work/tile-demo] [--jobs 4] [--only erg,chott] [--sheet-only]

The owner's order: every spot on the planet carries the full stack, and a frame with untextured land is refused.
One square, in the land lane's tile folder form (row 0 north, one .npy a field, meta.json), takes in order:

  ground     landform.py (this folder): make_window and tile_fields, written by write_tile: height.npy, the eleven
             masks (rock talus gravel pavement varnish sand silt deposit fresh salt ledge), flow, bed, wind, shelter,
             block; and dunes.npy (sand in the erg, for the physics lane's dune sand)
  wear       the wear lane's landwear.wear_tile, the local sand-moving wind as `toward`: weather_dust,
             weather_varnish, weather_streak, weather_drift (named as the wear lane's own primvars, since the land's
             own varnish.npy is the age mask the material reads)
  physics    the physics lane's tile_physics.physics_layer (the wear's drift as its sand_cover): ground_class.npy
             (uint8, codes in physics.json and meta.json: sand, dune_sand, gravel, hardpan, salt_crust, mud, rock)
             and physics.json (friction, restitution, rolling, sinkage, emission by class)
  placement  the placement lane's tile_layer.layer on the tile, its anchors the centres of a 1 km lattice fixed to the
             chart (or --anchors, a camera): placement/{rocks.npz, plants.npz, tile.json}, the lane's own form
  usd        the placement lane's own tile_usd.py: placement.usd (point instancers of its scanned stones, boulders,
             talus, outcrops and shrubs); then tile_usd.py (this folder): ground.usdc, the ground as one mesh with the
             masks, bed, the wear and the ground class as vertex primvars, and tile.usd, which sublayers both,
             references /World/Looks/land_mouth from the surfaces lane's binding layer and binds the mesh to it
  check      every layer present and sane, the land mesh bound to a textured material, instances where there is rock,
             the USD verified (tile_usd.py verify): check.json, and a non-zero exit when anything fails
  preview    preview.png: the ground's colours from the masks and the wear under a low sun, rocks and plants dotted

Seams. A raster made on a window is not local at its edges: landform's drainage (flow) and some masks reach past its
margin, the shelter scans 80 cells upwind, the wear's drift 64 m, the physics' slope one cell. So a tile is not one
window. The ground is made in windows of 1000 cells on a lattice of 500 cells of the tile's chart (4 km windows every
2 km at 4 m), each widened by a fixed halo of HALO cells (384 m at 4 m) and cut back, so no window's own edge reaches
what it gives; landform makes each window as it is (make_window, its levels and their context its own; only the
window's grid is laid on the chart). A tile is the windows' blend under bilinear tents (each window weighs 1 at its
centre and 0 at its edges; the weights sum to 1 everywhere), summed in one fixed order from integer positions. A
sample's value then depends only on the windows round it, never on where the tile sits or how big it is, so two tiles
of one chart agree at every shared sample, at any size or corner on the cell lattice (test_tile.py compares whole
overlaps). The wear and the physics are worked out per window on its haloed raster and blended the same way (the ground
class and the bed by the heaviest window's vote). Windows are kept in a cache (--cache, default
<master>/planet/work/tile-cache) keyed by the chart, cell, lattice, halo, seed, map, recipe and the engine's code, so
neighbours share them: a tile on its own costs nine windows, a block of tiles about four a tile.

The chart. Near the heartland (within FAR_M of lat 33.6, lon 8.0) a tile is a square of the land's own chart, the
lattice anchored at land/region v002's south-west corner, the tile's corner on the lattice; farther, a chart about the
tile's own centre (meta.json "chart" says which; such tiles meet their neighbours only when made in one chart, with
--chart-lat, --chart-lon, --x0, --z0). Wear and physics may use TAT_WEAR_DIR and TAT_PHYSICS_DIR.
Placement resolves from this source tree and verifies its locked inputs before use.
"""
import argparse
import hashlib
import importlib
import json
import math
import os
import shutil
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cube  # noqa: E402
import landform  # noqa: E402

MASTER = Path("C:/Users/tilak/tatooine-master")
TREES = Path("C:/Users/tilak/src/tilakpatell.com/.claude/worktrees")
LANES = dict(
    wear=Path(os.environ.get("TAT_WEAR_DIR", TREES / "tatooine-weathering/scripts/houdini/world/weathering")),
    physics=Path(os.environ.get("TAT_PHYSICS_DIR", TREES / "tatooine-physics/scripts/houdini/world/physics")),
)
PLACEMENT = HERE.parent / "placement"
PLACEMENT_LOCK_SHA256 = (
    "ed1c741d0bc2ab7e33f304c5ccc5f5bc037e20748d4a69f392bf3099fd61e897",
    "abbc620aa571c3b73dd1bdedd68b029dfbe7e0bb637fa4166cb6385c7b8cfd8e",
)
HOUDINI = Path(os.environ.get("TAT_HOUDINI", "C:/Program Files/Side Effects Software/Houdini 22.0.508"))
SURFACES = MASTER / "surfaces" / "binding_mouth-v3.usd"
CACHE = MASTER / "planet" / "work" / "tile-cache"
ANCHOR = (33.6, 8.0)
LAND_ORIGIN = (-42000.0, -23000.0)          # land/region v002's south-west corner: the land chart's lattice starts there
FAR_M = 200_000.0
LATTICE = 500                               # cells between window centres; a window is 2 LATTICE cells across
HALO = 96                                   # cells a window is widened by on every side and cut back after: the
                                            # shelter's reach (80 cells at 4 m), the wear's (64 m) and landform's margin
GROUND = list(landform.GROUND)
WEAR = ("dust", "varnish", "streak", "drift")
STEPS = ("ground", "wear", "physics", "placement", "usd", "check", "preview")
ROCKY = ("rock", "talus", "ledge")
ANCHOR_EVERY = 1000.0                       # the placement lane's anchors: the centres of a chart-fixed lattice of cells
# one spot an area, where landform's own sheet (landform.py sheet: centres, then feature_centre on the 250 m window)
# put its 4 m window: planet/work/landform-sheet-1/stats.json
DEMO = dict(jundland=(33.5851, 7.6387), erg=(33.8772, 8.1299), chott=(33.4414, 8.3057), flats=(32.9468, 8.2997),
            mesas=(37.2955, -11.3008), ranges=(12.9395, 57.4365), canyons=(39.5279, -17.2705))


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}] tile:", *a, flush=True)


# ------------------------------------------------------------------------------------------- lanes
def locked_placement_bytes(path, allowed):
    if path.resolve() != path:
        raise RuntimeError(f"placement source path differs from its pinned path: {path}")
    try:
        data = path.read_bytes()
    except OSError as exc:
        raise RuntimeError(f"cannot read pinned placement source: {path}") from exc
    digest = hashlib.sha256(data).hexdigest()
    if digest not in allowed:
        raise RuntimeError(f"placement source hash mismatch: {path} ({digest})")
    return data


def placement_source(snapshot=None):
    lock = PLACEMENT / "source_lock.py"
    data = locked_placement_bytes(lock, PLACEMENT_LOCK_SHA256)
    context = {"__file__": str(lock), "__name__": "_placement_source_lock"}
    exec(compile(data, str(lock), "exec"), context)
    source = context["verify_source"]()
    source["lockSha256"] = hashlib.sha256(data).hexdigest()
    if snapshot is not None:
        for name, digest in source["checkoutFiles"].items():
            content = locked_placement_bytes(PLACEMENT.parent / name, (digest,))
            target = snapshot / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
        (snapshot / "placement" / lock.name).write_bytes(data)
    return source


@contextmanager
def fresh_placement_layer(snapshot):
    """Use only fresh local imports from the verified source snapshot."""
    folder = snapshot / "placement"
    names = {path.stem for path in folder.glob("*.py")}
    saved = {name: sys.modules.pop(name) for name in names & sys.modules.keys()}
    old_path = sys.path[:]
    sys.path.insert(0, str(folder))
    try:
        layer = importlib.import_module("tile_layer")
        for name in names & sys.modules.keys():
            if Path(sys.modules[name].__file__).resolve() != folder / f"{name}.py":
                raise RuntimeError(f"placement import resolved outside verified snapshot: {name}")
        yield layer
    finally:
        sys.path[:] = old_path
        for name in names:
            sys.modules.pop(name, None)
        sys.modules.update(saved)

def lane(folder, name):
    """Import module `name` from another lane's folder without letting its module names (causes, tile, ...) and
    ours shadow each other: the lane's own modules are loaded fresh and kept under private names."""
    folder = Path(folder).resolve()
    own = {p.stem for p in folder.glob("*.py")}
    norm = os.path.normcase(str(folder))
    key = f"_lane_{folder.name}_{name}"
    if key in sys.modules:
        return sys.modules[key]
    saved = {k: sys.modules.pop(k) for k in list(sys.modules) if k in own}
    sys.path.insert(0, str(folder))
    try:
        mod = importlib.import_module(name)
    finally:
        sys.path[:] = [p for p in sys.path if os.path.normcase(os.path.abspath(p or ".")) != norm]
        for k in list(sys.modules):
            if k in own:
                sys.modules[f"_lane_{folder.name}_{k}"] = sys.modules.pop(k)
        sys.modules.update(saved)
    return mod


def code_hash(*files):
    h = hashlib.sha1()
    for f in files:
        h.update(Path(f).read_bytes())
    return h.hexdigest()[:10]


def engine_files():
    """landform.py and every module of this folder loaded with it: the code a window's ground comes from. Taken
    once, as this module is imported (so a process's windows all carry the key of the code it runs, whatever is
    imported later or edited on disk meanwhile)."""
    out = []
    for m in list(sys.modules.values()):
        f = getattr(m, "__file__", None)
        if f and Path(f).resolve().parent == HERE and not Path(f).stem.startswith(("tile", "test_")):
            out.append(Path(f).resolve())
    return sorted(set(out))


ENGINE = engine_files()
ENGINE_HASH = code_hash(*ENGINE)


# ------------------------------------------------------------------------------------------- the chart
class OffsetChart:
    """A chart's square about (cx, cz): dirs(x, n) is the chart's own dirs(cx + x, cz + n), so landform's
    centred window grid falls on the chart's lattice."""

    def __init__(self, chart, cx, cz):
        self.base, self.cx, self.cz = chart, float(cx), float(cz)
        self.R = chart.R

    def dirs(self, x, n):
        return self.base.dirs(np.asarray(x, np.float64) + self.cx, np.asarray(n, np.float64) + self.cz)


def radius(recipe):
    return recipe["body"]["radiusKm"] * 1000.0


def chart_info(lat, lon, R):
    return {"kind": "azimuthal equidistant (the exponential map)", "anchorLatDeg": float(lat), "anchorLonDeg": float(lon),
            "radiusM": float(R), "units": "metres of arc", "x": "east", "z": "true north (Astra chartOf: -z north)",
            "heights": "radial, metres above the datum sphere of radius radiusM"}


def place(recipe, cell, size_m, lat=None, lon=None, x0=None, z0=None, chart="auto", chart_lat=None, chart_lon=None, lattice=LATTICE):
    """Where a tile lies: (chart lat, chart lon, lattice origin x, z, x0, z0), x0, z0 its south-west sample.
    By lat/lon: the land's chart when within FAR_M of its anchor (the corner on the window lattice nearest a square
    centred on the point), else a chart of its own about the point. By x0, z0: as given, on the cell lattice."""
    R = radius(recipe)
    L = lattice * cell
    if x0 is not None:
        clat = ANCHOR[0] if chart_lat is None else chart_lat
        clon = ANCHOR[1] if chart_lon is None else chart_lon
        ox, oz = LAND_ORIGIN if (clat, clon) == ANCHOR else (0.0, 0.0)
        snap = lambda v, o: o + round((v - o) / cell) * cell
        return clat, clon, ox, oz, float(snap(x0, ox)), float(snap(z0, oz))
    land = landform.Chart(ANCHOR[0], ANCHOR[1], R)
    d = cube.dir_of_latlon(lat, lon)
    dist = math.acos(float(np.clip(d @ land.c, -1, 1))) * R
    if chart == "own" or (chart == "auto" and dist > FAR_M):
        c0 = round(-0.5 * size_m / cell) * cell
        return float(lat), float(lon), 0.0, 0.0, float(c0), float(c0)
    cx, cz = (float(np.ravel(v)[0]) for v in landform.chart_xy(land, d[None, :]))
    ox, oz = LAND_ORIGIN
    snap = lambda v, o: o + round((v - 0.5 * size_m - o) / L) * L
    return ANCHOR[0], ANCHOR[1], ox, oz, float(snap(cx, ox)), float(snap(cz, oz))


class Blend:
    """The windows a tile is blended from, and the cache that keeps them. Positions are in cells of the lattice's
    origin (integers), so every tile computes the same weights for the same sample."""

    def __init__(self, clat, clon, ox, oz, cell, seed, map_dir, recipe, cache=CACHE, lattice=LATTICE, halo=HALO):
        self.clat, self.clon, self.ox, self.oz, self.cell, self.seed = float(clat), float(clon), float(ox), float(oz), float(cell), int(seed)
        self.recipe = recipe
        self.mp = landform.Map(map_dir)
        self.L, self.H = int(lattice), int(halo)
        eng = ENGINE_HASH
        rec = hashlib.sha1(json.dumps(recipe, sort_keys=True).encode()).hexdigest()[:10]
        mkey = hashlib.sha1(str(Path(self.mp.dir).resolve()).lower().encode() + (Path(self.mp.dir) / "meta.json").read_bytes()).hexdigest()[:8]
        self.key = f"c{self.clat:.4f}_{self.clon:.4f}_o{int(ox)}_{int(oz)}_m{cell:g}_l{self.L}_h{self.H}_s{self.seed}_map{mkey}_r{rec}_e{eng}"
        self.dir = Path(cache) / self.key
        self.dir.mkdir(parents=True, exist_ok=True)

    def tile_cells(self, x0, z0):
        I0 = (x0 - self.ox) / self.cell
        K0 = (z0 - self.oz) / self.cell
        if abs(I0 - round(I0)) > 1e-6 or abs(K0 - round(K0)) > 1e-6:
            raise ValueError(f"the tile's corner ({x0}, {z0}) is not on the {self.cell} m lattice from ({self.ox}, {self.oz})")
        return int(round(I0)), int(round(K0))

    def windows(self, x0, z0, n):
        I0, K0 = self.tile_cells(x0, z0)
        L = self.L
        out = []
        for i in range(I0 // L - 1, (I0 + n - 1) // L + 2):
            if min(abs(p - i * L) for p in (I0, I0 + n - 1, min(max(i * L, I0), I0 + n - 1))) >= L:
                continue
            for k in range(K0 // L - 1, (K0 + n - 1) // L + 2):
                if min(abs(q - k * L) for q in (K0, K0 + n - 1, min(max(k * L, K0), K0 + n - 1))) >= L:
                    continue
                out.append((i, k))
        return sorted(out)

    def corner(self, i, k):
        """A window's south-west sample with its halo, chart metres: its rasters are 2 (L + H) + 1 samples a side."""
        return self.ox + ((i - 1) * self.L - self.H) * self.cell, self.oz + ((k - 1) * self.L - self.H) * self.cell

    # -- the window's own products, each cached on its own
    def _save(self, path, arrays):
        """Write once: the first writer wins and everyone reads the file, so concurrent tiles see one window."""
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(f"{path.stem}.{os.getpid()}.tmp.npz")
        np.savez_compressed(tmp, **arrays)
        try:
            os.link(tmp, path)
        except FileExistsError:
            pass
        except OSError:
            if not path.exists():
                os.replace(tmp, path)
        if tmp.exists():
            tmp.unlink()
        return dict(np.load(path))

    def ground(self, i, k):
        p = self.dir / f"w_{i}_{k}.npz"
        if p.exists():
            return dict(np.load(p))
        t = time.time()
        wx0, wz0 = self.corner(i, k)
        res = ground_window(self.clat, self.clon, wx0, wz0, 2 * (self.L + self.H) * self.cell, self.cell, self.mp, self.recipe, self.seed)
        f = landform.tile_fields(res, self.recipe, self.seed)
        erg = res["areas"][..., landform.AREAS.index("erg")]
        f["dunes"] = f["sand"] * np.clip(erg, 0, 1)
        f["areas"] = np.moveaxis(res["areas"], -1, 0)
        out = {}
        for name, v in f.items():                      # rows north first, as the tile folder
            v = np.asarray(v, np.float32)
            out[name] = np.ascontiguousarray(v[:, ::-1] if v.ndim == 3 else v[::-1])
        log(f"window {i},{k} made in {time.time() - t:.1f} s")
        return self._save(p, out)

    def wear(self, i, k, lw, tag):
        p = self.dir / f"wear-{tag}" / f"w_{i}_{k}.npz"
        if p.exists():
            return dict(np.load(p))
        g = self.ground(i, k)
        masks = {m: g[m] for m in ("rock", "fresh", "shelter", "flow", "varnish", "pavement", "sand", "deposit", "silt")}
        toward = toward_of(g["wind"])
        wx0, wz0 = self.corner(i, k)
        out = lw.wear_tile(g["height"], masks, wx0, wz0, self.cell, toward=toward)
        out = {m: np.ascontiguousarray(np.asarray(out[m], np.float32)) for m in WEAR}
        out["toward"] = np.float32(np.nan if toward is None else toward)
        return self._save(p, out)

    def physics(self, i, k, tp, tag, wtag, lw):
        p = self.dir / f"physics-{tag}-{wtag}" / f"w_{i}_{k}.npz"
        if p.exists():
            return dict(np.load(p))
        g = self.ground(i, k)
        masks = {m: g[m] for m in GROUND + ["dunes"]}
        masks["sand_cover"] = self.wear(i, k, lw, wtag)["drift"]
        L = tp.physics_layer(g["height"], self.cell, masks)
        out = dict(material=np.ascontiguousarray(L["material"].astype(np.uint8)))
        for key in TABLES:                               # each class's value, NaN where the class is absent here
            v = np.full(len(L["materials"]), np.nan, np.float32)
            flat, mat = L[key].ravel(), L["material"].ravel()
            for c in range(len(L["materials"])):
                hit = np.flatnonzero(mat == c)
                if hit.size:
                    v[c] = flat[hit[0]]
            out[f"table_{key}"] = v
        return self._save(p, out)

    def blend(self, x0, z0, n, get, names, pick=(), vote=None, classes=0):
        """The tile's fields: sum over windows (in one fixed order) of tent weight x the window's value; `pick`
        names take the heaviest window's value, `vote` the class with the most weight."""
        I0, K0 = self.tile_cells(x0, z0)
        L = self.L
        acc, best_w, best_v, score = {}, None, {}, None
        cols = I0 + np.arange(n)
        qs = K0 + (n - 1 - np.arange(n))                 # row r (north first) is at lattice row q
        for i, k in self.windows(x0, z0, n):
            tx = np.maximum(0.0, 1.0 - np.abs(cols - i * L) / L)
            tz = np.maximum(0.0, 1.0 - np.abs(qs - k * L) / L)
            cs, rs = np.flatnonzero(tx > 0), np.flatnonzero(tz > 0)
            if cs.size == 0 or rs.size == 0:
                continue
            c0, c1, r0, r1 = cs[0], cs[-1] + 1, rs[0], rs[-1] + 1
            a0 = c0 + I0 - (i - 1) * L + self.H           # window column of tile column c0 (past the halo)
            b0 = (k + 1) * L - qs[r0] + self.H            # window row of tile row r0
            w = tz[r0:r1, None] * tx[None, c0:c1]
            prod = get(i, k)
            win = lambda v: v[..., b0:b0 + (r1 - r0), a0:a0 + (c1 - c0)]
            for name in names:
                v = win(prod[name])
                if name not in acc:
                    acc[name] = np.zeros(v.shape[:-2] + (n, n), np.float64)
                acc[name][..., r0:r1, c0:c1] += w * v
            if pick:
                if best_w is None:
                    best_w = np.full((n, n), -1.0)
                    best_v = {name: np.zeros((n, n), np.float32) for name in pick}
                cur = best_w[r0:r1, c0:c1]
                take = w > cur
                cur[take] = w[take]
                for name in pick:
                    bv = best_v[name][r0:r1, c0:c1]
                    bv[take] = win(prod[name])[take]
            if vote is not None:
                if score is None:
                    score = np.zeros((classes, n, n), np.float64)
                cl = win(prod[vote])
                for c in range(classes):
                    score[c, r0:r1, c0:c1] += np.where(cl == c, w, 0.0)
        out = {name: a.astype(np.float32) for name, a in acc.items()}
        out.update(best_v)
        if vote is not None:
            out[vote] = np.argmax(score, 0).astype(np.uint8)
        return out

    def info(self, x0, z0, n):
        return dict(origin=[self.ox, self.oz], latticeCells=self.L, latticeM=self.L * self.cell, windowM=2 * self.L * self.cell,
                    haloCells=self.H, haloM=self.H * self.cell, windows=[list(w) for w in self.windows(x0, z0, n)], cache=str(self.dir), key=self.key,
                    weights="bilinear tents: 1 at a window's centre, 0 at its edges, summing to 1",
                    engine=[p.name for p in ENGINE])


TABLES = ("friction", "restitution", "rolling", "sinkPersonM", "dust", "scatter", "splash")


def ground_window(chart_lat, chart_lon, x0, z0, size_m, cell, mp, recipe, seed):
    """landform.make_window, unchanged, with its grid laid on the tile's chart: make_window asks chart_grid for the
    window (a square about the window's centre); here that square is the chart's own, centred on the window, so the
    samples sit at chart (x0 + i cell, z0 + j cell). Everything else (the levels, their context, the margin) is
    landform's own: no other call is touched."""
    R = radius(recipe)
    half = 0.5 * size_m
    oc = OffsetChart(landform.Chart(chart_lat, chart_lon, R), x0 + half, z0 + half)
    lat, lon = (float(v) for v in cube.latlon_of_dirs(oc.dirs(0.0, 0.0)))
    orig = landform.chart_grid

    def grid(la, lo, size, c, RR):
        if abs(c - cell) < 1e-9 and abs(size - size_m) < 1e-6:
            n = int(round(size / c)) + 1
            xs = -0.5 * (n - 1) * c + np.arange(n) * c
            X, N = np.meshgrid(xs, xs)
            return oc, oc.dirs(X, N), float(xs[0])
        return orig(la, lo, size, c, RR)

    landform.chart_grid = grid
    try:
        res = landform.make_window(lat, lon, size_m / 1000.0, cell, mp, recipe, seed)
    finally:
        landform.chart_grid = orig
    return res


# ------------------------------------------------------------------------------------------- the folder
def read_meta(folder):
    return json.loads((Path(folder) / "meta.json").read_text(encoding="utf-8"))


def write_meta(folder, meta):
    p = Path(folder) / "meta.json"
    tmp = p.with_suffix(".json.new")
    tmp.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    os.replace(tmp, p)


def load(folder, name, default=None):
    p = Path(folder) / f"{name}.npy"
    if not p.exists():
        return default
    return np.load(p)


def frame_of(meta):
    w = meta["window"]
    return float(w["x0"]), float(w["z0"]), float(meta["cell"]), int(meta["samples"])


def note(folder, step, info, files=()):
    meta = read_meta(folder)
    meta.setdefault("layers", {})[step] = info
    for f in files:
        meta["files"][Path(f).stem] = Path(f).name
    write_meta(folder, meta)


def blend_of(folder, recipe, opts=None):
    meta = read_meta(folder)
    b = meta["blend"]
    cache = Path(b["cache"]).parent if opts is None or not opts.get("cache") else Path(opts["cache"])
    bl = Blend(meta["chart"]["anchorLatDeg"], meta["chart"]["anchorLonDeg"], b["origin"][0], b["origin"][1], meta["cell"], meta["seed"],
               meta["map"], recipe, cache, b["latticeCells"], b["haloCells"])
    if bl.key != b["key"]:
        log(f"note: the engine or recipe changed since the ground was made ({b['key']} -> {bl.key}); windows are remade")
    return meta, bl


def stats(h, g, cell):
    gr, gc = np.gradient(h.astype(np.float64), cell)
    slope = np.degrees(np.arctan(np.hypot(gr, gc)))
    edges = [0, 5, 10, 20, 30, 45, 90]
    hist, _ = np.histogram(slope, bins=edges)
    p5, p95 = (float(v) for v in np.percentile(h, [5, 95]))
    return dict(relief=dict(p5=round(p5, 1), p95=round(p95, 1), range=round(p95 - p5, 1)),
                slopeDeg={f"{a}-{b}": round(float(v) / h.size, 4) for a, b, v in zip(edges[:-1], edges[1:], hist)},
                ground={k: round(float(g[k].mean()), 4) for k in GROUND})


# ------------------------------------------------------------------------------------------- the steps
def step_ground(folder, opts, recipe):
    size_m = opts["size_km"] * 1000.0
    cell = float(opts["cell"])
    seed = recipe["map"]["seed"] if opts.get("seed") is None else int(opts["seed"])
    clat, clon, ox, oz, x0, z0 = place(recipe, cell, size_m, opts.get("lat"), opts.get("lon"), opts.get("x0"), opts.get("z0"),
                                       opts.get("chart", "auto"), opts.get("chart_lat"), opts.get("chart_lon"), opts.get("lattice") or LATTICE)
    n = int(round(size_m / cell)) + 1
    bl = Blend(clat, clon, ox, oz, cell, seed, opts.get("map", "planet/map/v002"), recipe, opts.get("cache") or CACHE,
               opts.get("lattice") or LATTICE, HALO if opts.get("halo") is None else opts["halo"])
    wins = bl.windows(x0, z0, n)
    log(f"{Path(folder).name}: chart {clat:.4f} {clon:.4f}, corner {x0:.0f} {z0:.0f}, {n} x {n} at {cell:g} m, {len(wins)} windows")
    names = ["height"] + GROUND + ["flow", "wind", "shelter", "block", "dunes", "areas"]
    f = bl.blend(x0, z0, n, bl.ground, names, pick=("bed",))
    areas = f.pop("areas")
    name = Path(folder).name
    south = {k: (v[:, ::-1] if v.ndim == 3 else v[::-1]) for k, v in f.items()}
    area_share = {a: round(float(areas[j].mean()), 4) for j, a in enumerate(landform.AREAS)}
    Path(folder).mkdir(parents=True, exist_ok=True)
    for stale in ("check.json", "preview.png"):
        if (Path(folder) / stale).exists():
            (Path(folder) / stale).unlink()
    landform.write_tile(folder, south, x0, z0, cell, name, chart=chart_info(clat, clon, radius(recipe)), areas=area_share)
    centre = cube.latlon_of_dirs(landform.Chart(clat, clon, radius(recipe)).dirs(x0 + 0.5 * size_m, z0 + 0.5 * size_m))
    meta = read_meta(folder)
    st = stats(f["height"], f, cell)
    meta.update(by="tat-planet tile.py", centre=dict(latDeg=round(float(centre[0]), 6), lonDeg=round(float(centre[1]), 6)), seed=seed,
                map=str(bl.mp.dir), datumRadiusM=radius(recipe), blend=bl.info(x0, z0, n))
    meta["layers"] = {"ground": dict(lane="tat-planet landform.py (make_window, tile_fields, write_tile), blended from its windows",
                                     relief=st["relief"], ground=st["ground"], slopeDeg=st["slopeDeg"], areas=area_share)}
    write_meta(folder, meta)
    return dict(x0=x0, z0=z0, cell=cell, n=n, windows=len(wins))


def toward_of(wind):
    """The bearing the mean sand-moving wind goes TO (degrees clockwise from north), from wind (east, north)."""
    if wind is None:
        return None
    we, wn = float(np.mean(wind[0])), float(np.mean(wind[1]))
    if math.hypot(we, wn) < 1e-6:
        return None
    return (math.degrees(math.atan2(we, wn)) + 360.0) % 360.0


def step_wear(folder, opts, recipe):
    meta, bl = blend_of(folder, recipe, opts)
    x0, z0, cell, n = frame_of(meta)
    lw = lane(LANES["wear"], "landwear")
    tag = code_hash(LANES["wear"] / "landwear.py", LANES["wear"] / "canyon.py", LANES["wear"] / "causes.py")
    out = bl.blend(x0, z0, n, lambda i, k: bl.wear(i, k, lw, tag), list(WEAR))
    files = []
    for k in WEAR:
        p = Path(folder) / f"weather_{k}.npy"
        np.save(p, np.ascontiguousarray(out[k]))
        files.append(p)
    towards = [float(bl.wear(i, k, lw, tag)["toward"]) for i, k in bl.windows(x0, z0, n)]
    info = dict(lane=str(LANES["wear"] / "landwear.py") + " wear_tile, per window, blended", code=tag,
                towardDeg=[None if math.isnan(t) else round(t, 1) for t in towards], files={k: f"weather_{k}.npy" for k in WEAR},
                stats={k: dict(mean=round(float(out[k].mean()), 4), share50=round(float((out[k] > 0.5).mean()), 4)) for k in WEAR})
    note(folder, "wear", info, files)
    return info


def step_physics(folder, opts, recipe):
    meta, bl = blend_of(folder, recipe, opts)
    x0, z0, cell, n = frame_of(meta)
    tp = lane(LANES["physics"], "tile_physics")
    lw = lane(LANES["wear"], "landwear")
    tag = code_hash(LANES["physics"] / "tile_physics.py", Path(tp.SHARED) / "physics" / "materials.json")
    wtag = code_hash(LANES["wear"] / "landwear.py", LANES["wear"] / "canyon.py", LANES["wear"] / "causes.py")
    names = list(tp.MATERIALS)
    get = lambda i, k: bl.physics(i, k, tp, tag, wtag, lw)
    cls = bl.blend(x0, z0, n, get, [], vote="material", classes=len(names))["material"]
    np.save(Path(folder) / "ground_class.npy", np.ascontiguousarray(cls))
    tables = {key: [None] * len(names) for key in TABLES}
    for i, k in bl.windows(x0, z0, n):
        p = get(i, k)
        for key in TABLES:
            for c, v in enumerate(p[f"table_{key}"]):
                if tables[key][c] is None and np.isfinite(v):
                    tables[key][c] = round(float(v), 6)
    counts = {m: int((cls == i).sum()) for i, m in enumerate(names)}
    phys = dict(lane=str(LANES["physics"] / "tile_physics.py") + " physics_layer, per window, the class by the windows' vote", code=tag,
                version=None, cellM=cell, file="ground_class.npy", rows="row 0 north", codes={m: i for i, m in enumerate(names)}, materials=names,
                perClass=tables, counts=counts, share={m: round(c / cls.size, 4) for m, c in counts.items()},
                perClassNote="each class's values as physics_layer gives them (null: the class is in none of the tile's windows)",
                masks=GROUND + ["dunes", "sand_cover (the wear's drift)"], materialsJson=str(Path(tp.SHARED) / "physics" / "materials.json"))
    try:
        phys["version"] = json.loads((Path(tp.SHARED) / "physics" / "materials.json").read_text(encoding="utf-8")).get("version")
    except (OSError, ValueError):
        pass
    (Path(folder) / "physics.json").write_text(json.dumps(phys, indent=1), encoding="utf-8")
    note(folder, "physics", dict(lane=phys["lane"], codes=phys["codes"], share=phys["share"], file="ground_class.npy", json="physics.json"),
         [Path(folder) / "ground_class.npy"])
    return phys


def anchors_of(meta, opts):
    """Where the placement lane lays its finest stones (it resolves down to 0.7 mm a metre from the nearest anchor, 8 cm
    at least). Given ones (a camera, a place) win; else the centres of a lattice of ANCHOR_EVERY metres fixed to the
    chart (from the blend's origin), every one within half a step of the tile, so the detail is the same whatever tile
    asks, and no point is farther than ANCHOR_EVERY / sqrt 2 from one."""
    if opts.get("anchors"):
        return [tuple(map(float, a)) for a in opts["anchors"]]
    every = float(opts.get("anchor_every") or ANCHOR_EVERY)
    x0, z0, cell, n = frame_of(meta)
    size = (n - 1) * cell
    ox, oz = meta.get("blend", {}).get("origin", (0.0, 0.0))
    ks = lambda v0, o: np.arange(math.floor((v0 - o) / every) - 1, math.ceil((v0 + size - o) / every) + 1)
    xs = [ox + (k + 0.5) * every for k in ks(x0, ox)]
    zs = [oz + (k + 0.5) * every for k in ks(z0, oz)]
    h = 0.5 * every
    return [(x, z) for x in xs for z in zs if x0 - h <= x <= x0 + size + h and z0 - h <= z <= z0 + size + h]


def step_placement(folder, opts, recipe):
    meta = read_meta(folder)
    x0, z0, cell, n = frame_of(meta)
    H = load(folder, "height")[::-1]                                     # the placement lane's arrays are south first
    A = anchors_of(meta, opts)
    with TemporaryDirectory(prefix="tile-placement-source-") as scratch:
        snapshot = Path(scratch)
        source = placement_source(snapshot)
        with fresh_placement_layer(snapshot) as layer:
            masks = {k: v[::-1] for k in layer.RR.LAND_MASKS if (v := load(folder, k)) is not None}
            rocks, plants, pm = layer.layer(H, masks, x0, z0, cell, anchors=A)
            protos_dir = layer.PROTOS
    out = Path(folder) / "placement"
    out.mkdir(exist_ok=True)
    np.savez(out / "rocks.npz", **rocks)
    np.savez(out / "plants.npz", **plants)
    pm.update(tile=str(Path(folder).resolve()), protos=protos_dir)                  # tile_layer.py main's own tile.json
    (out / "tile.json").write_text(json.dumps(pm, indent=1, default=float), encoding="utf-8")
    info = dict(sourceSha256=source["sha256"], lane=str(PLACEMENT / "tile_layer.py") + " layer", rocks=pm["rocks"], plants=pm["plants"], seed=pm["seed"],
                anchors=len(A), anchorEveryM=None if opts.get("anchors") else float(opts.get("anchor_every") or ANCHOR_EVERY),
                folder="placement", files=["placement/rocks.npz", "placement/plants.npz", "placement/tile.json"], protos=protos_dir)
    if rocks["x"].size:
        info["rockD"] = dict(min=round(float(rocks["D"].min()), 3), p50=round(float(np.median(rocks["D"])), 3), max=round(float(rocks["D"].max()), 3))
        protos = json.load(open(os.path.join(protos_dir, "protos.json")))["protos"]
        pr = np.asarray(rocks["proto"]).astype(int)
        info["rocksByProto"] = {p["name"]: int((pr == j).sum()) for j, p in enumerate(protos) if (pr == j).any()}
    note(folder, "placement", info)
    return info


def pxr_python():
    """Houdini's own Python with pxr (no licence needed), as the planet's upy wrapper runs it."""
    exe = os.environ.get("TAT_PXR_PYTHON", str(HOUDINI / "python313" / "python.exe"))
    env = dict(os.environ)
    if "TAT_PXR_PYTHON" not in os.environ:
        env["PATH"] = str(HOUDINI / "bin") + os.pathsep + env.get("PATH", "")
        env["PYTHONPATH"] = str(HOUDINI / "houdini" / "python3.13libs")
    return exe, env


def run_pxr(script, *args):
    exe, env = pxr_python()
    r = subprocess.run([exe, str(script), *map(str, args)], env=env, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stdout[-3000:] + r.stderr[-3000:])
        raise RuntimeError(f"{Path(script).name} {args[0]} failed ({r.returncode}): {r.stderr.strip().splitlines()[-1:]}")
    return r.stdout


# The child checks the exact snapshot and selected receipt before importing any writer code.
PLACEMENT_USD_CHILD = """
import hashlib
import json
import runpy
import sys
from pathlib import Path

script = Path(sys.argv[1])
expected = json.loads(sys.argv[2])
lock = script.with_name("source_lock.py")
if lock.resolve() != lock:
    raise RuntimeError(f"placement source lock path differs from its pinned path: {lock}")
data = lock.read_bytes()
lock_digest = hashlib.sha256(data).hexdigest()
if lock_digest != expected["lockSha256"]:
    raise RuntimeError(f"placement source lock hash mismatch: {lock}")
context = {"__file__": str(lock), "__name__": "_placement_source_lock"}
exec(compile(data, str(lock), "exec"), context)
if dict(context["verify_source"](), lockSha256=lock_digest) != expected:
    raise RuntimeError("placement child source differs from the selected receipt")
sys.path.insert(0, str(script.parent))
sys.pycache_prefix = str(script.parent.parent / "empty-pycache")
writer = runpy.run_path(str(script), run_name="_verified_placement_writer")
for name in ("region_usd", "usdlib"):
    if Path(sys.modules[name].__file__).resolve() != script.with_name(f"{name}.py"):
        raise RuntimeError(f"placement writer import resolved outside verified snapshot: {name}")
writer["main"](*sys.argv[3:])
"""


def run_placement_usd(snapshot, source, layer, out):
    script = snapshot / "placement" / "tile_usd.py"
    expected = json.dumps(source)
    exe, env = pxr_python()
    result = subprocess.run(
        [exe, "-B", "-P", "-c", PLACEMENT_USD_CHILD, str(script), expected, str(layer), str(out)],
        env=env, capture_output=True, text=True,
    )
    if result.returncode:
        raise RuntimeError(f"placement tile_usd.py failed ({result.returncode}): {result.stderr.strip()}")
    return json.loads(result.stdout.strip().splitlines()[-1])


class TileUsdRollbackError(RuntimeError):
    pass


def publish_tile_usd(folder, staged, backup):
    """Install a complete staged generation, restoring previous files on a failed replacement."""
    names = ("placement.usd", "ground.usdc", "tile.usd", "meta.json")
    for name in names:
        candidate = staged / name
        target = folder / name
        if not candidate.is_file() or candidate.stat().st_size == 0:
            raise RuntimeError(f"USD writer failed to stage {name}")
        if target.is_symlink() or (target.exists() and not target.is_file()):
            raise RuntimeError(f"cannot replace USD output: {target}")
        if target.exists():
            os.link(target, backup / name)

    installed = []
    try:
        for name in names:
            os.replace(staged / name, folder / name)
            installed.append(name)
    except BaseException as exc:
        failures = []
        for name in reversed(installed):
            try:
                previous = backup / name
                if previous.exists():
                    os.replace(previous, folder / name)
                else:
                    (folder / name).unlink()
            except OSError as rollback:
                failures.append(str(rollback))
        if failures:
            raise TileUsdRollbackError(f"USD rollback incomplete; prior files retained in {backup}: {failures}") from exc
        raise


def step_usd(folder, opts, recipe):
    folder = Path(folder).resolve()
    with TemporaryDirectory(prefix="tile-placement-source-") as scratch:
        snapshot = Path(scratch)
        source = placement_source(snapshot)
        lock = folder.with_name(f".{folder.name}.usd-lock")
        lock.mkdir()
        preserve_backup = False
        try:
            staged = lock / "candidate" / folder.name
            staged.mkdir(parents=True)
            backup = lock / "previous"
            backup.mkdir()
            shutil.copy2(folder / "meta.json", staged / "meta.json")
            placement_info = read_meta(staged).get("layers", {}).get("placement", {})
            if placement_info.get("sourceSha256") != source["sha256"]:
                raise RuntimeError("placement arrays must be rebuilt with the selected source before USD publication")
            shutil.copytree(folder / "placement", staged / "placement")
            for raster in folder.glob("*.npy"):
                shutil.copy2(raster, staged / raster.name)
            t = time.time()
            counts = run_placement_usd(snapshot, source, staged / "placement", staged / "placement.usd")
            tp = round(time.time() - t, 1)
            info = json.loads(run_pxr(HERE / "tile_usd.py", "build", staged, "--surfaces", SURFACES).strip().splitlines()[-1])
            info.update(placementLane=str(PLACEMENT / "tile_usd.py"), sourceSha256=source["sha256"],
                        placementCounts=counts, placementSeconds=tp)
            note(staged, "usd", info)
            try:
                publish_tile_usd(folder, staged, backup)
            except TileUsdRollbackError:
                preserve_backup = True
                raise
            return info
        finally:
            if not preserve_backup:
                shutil.rmtree(lock)

# ------------------------------------------------------------------------------------------- the check
COVER = ["rock", "talus", "gravel", "pavement", "sand", "silt", "deposit", "fresh", "salt"]


def check_arrays(folder):
    """The rasters: every layer's files there, the grid's shape, no NaN, masks in 0..1 that cover the ground."""
    fails, info = [], {}
    folder = Path(folder)
    if not (folder / "meta.json").exists():
        return ["ground: no meta.json"], info
    meta = read_meta(folder)
    x0, z0, cell, n = frame_of(meta)
    need = dict(ground=["height"] + GROUND + ["flow", "bed", "shelter", "wind", "dunes"], wear=[f"weather_{k}" for k in WEAR],
                physics=["ground_class"])
    for layer, names in need.items():
        for k in names:
            a = load(folder, k)
            if a is None:
                fails.append(f"{layer}: {k}.npy missing")
                continue
            if a.shape[-2:] != (n, n):
                fails.append(f"{layer}: {k}.npy is {a.shape}, not ({n}, {n})")
                continue
            if a.dtype.kind == "f" and not np.isfinite(a).all():
                fails.append(f"{layer}: {k}.npy has {int((~np.isfinite(a)).sum())} NaN or inf")
                continue
            if k in GROUND or k.startswith("weather_") or k == "dunes":
                lo, hi = float(a.min()), float(a.max())
                if lo < -1e-4 or hi > 1 + 1e-4:
                    fails.append(f"{layer}: {k} outside 0..1 ({lo:.3f}..{hi:.3f})")
    for f in ("physics.json", "placement/rocks.npz", "placement/plants.npz", "placement/tile.json", "placement.usd", "ground.usdc", "tile.usd"):
        if not (folder / f).exists():
            fails.append(f"{f} missing")
    if fails:
        return fails, info
    S = sum(load(folder, k).astype(np.float64) for k in COVER)
    bare = float((S < 0.1).mean())
    info["masks"] = dict(coverSumMin=round(float(S.min()), 3), coverSumP50=round(float(np.median(S)), 3), coverSumMax=round(float(S.max()), 3),
                         bareShare=round(bare, 6), means={k: round(float(load(folder, k).mean()), 4) for k in GROUND})
    if bare > 0.0:
        fails.append(f"masks: {bare:.4%} of the ground has no cover mask over 0.1 (the material would show bare)")
    if S.max() > 6.0:
        fails.append(f"masks: cover masks sum to {S.max():.2f} somewhere")
    info["wear"] = {k: round(float(load(folder, f"weather_{k}").mean()), 4) for k in WEAR}
    phys = json.loads((folder / "physics.json").read_text())
    cls = load(folder, "ground_class")
    if cls.dtype != np.uint8 or cls.max() >= len(phys["materials"]):
        fails.append("physics: ground_class codes outside physics.json's materials")
    info["physics"] = {m: round(float((cls == i).mean()), 4) for i, m in enumerate(phys["materials"])}
    R = np.load(folder / "placement" / "rocks.npz")
    PL = np.load(folder / "placement" / "plants.npz")
    nr, npl = int(R["x"].size), int(PL["x"].size)
    rocky = sum(load(folder, k).astype(np.float64) for k in ROCKY)
    rocky_share = float((rocky > 0.2).mean())
    info["placement"] = dict(rocks=nr, plants=npl, rockyShare=round(rocky_share, 4))
    if rocky_share > 0.001 and nr == 0:
        fails.append(f"placement: no rocks though {rocky_share:.2%} of the ground is rock, talus or ledge")
    for z, what in ((R, "rocks"), (PL, "plants")):
        for k in z.files:
            if z[k].dtype.kind == "f" and not np.isfinite(z[k]).all():
                fails.append(f"placement: {what} {k} has NaN")
        if z["x"].size:
            xs, zs = z["x"], z["z"]
            size = (n - 1) * cell
            out = ((xs < x0 - cell) | (xs > x0 + size + cell) | (zs < z0 - cell) | (zs > z0 + size + cell)).mean()
            if out > 0:
                fails.append(f"placement: {out:.2%} of {what} lie outside the tile")
    return fails, info


def check(folder):
    t = time.time()
    folder = Path(folder)
    fails, info = check_arrays(folder)
    usd = None
    if (folder / "tile.usd").exists() and (folder / "meta.json").exists():
        try:
            usd = json.loads(run_pxr(HERE / "tile_usd.py", "verify", folder).strip().splitlines()[-1])
            fails += usd.pop("failures", [])
            nr = info.get("placement", {}).get("rocks", 0)
            inst = sum(v["instances"] for p, v in usd.get("instancers", {}).items() if "/plants" not in p)
            if nr and inst == 0:
                fails.append(f"usd: {nr} rocks placed but no rock instance in the stage")
        except (RuntimeError, ValueError, IndexError) as e:
            fails.append(f"usd: verify did not run ({e})")
    meta = read_meta(folder) if (folder / "meta.json").exists() else {}
    for layer in ("ground", "wear", "physics", "placement", "usd"):
        if layer not in meta.get("layers", {}):
            fails.append(f"{layer}: not recorded in meta.json's layers")
    out = dict(passed=not fails, failures=fails, checked=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), arrays=info, usd=usd,
               seconds=round(time.time() - t, 1))
    (folder / "check.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    log(f"check {folder.name}:", "PASSED" if out["passed"] else "FAILED", *(f"\n  - {f}" for f in fails))
    return out


# ------------------------------------------------------------------------------------------- the preview
def preview(folder, width=1400):
    """preview.png: the masks' colours (landform's swatches), the wear over them (dust paler, drift sand, the wear's
    varnish darker), under a sun 25 degrees up from the south-east; rocks and plants darken (brown, olive) each pixel
    by the share of it they cover."""
    from PIL import Image
    from backdrop import SWATCH
    folder = Path(folder)
    meta = read_meta(folder)
    x0, z0, cell, n = frame_of(meta)
    k = max(1, int(math.ceil(n / width)))
    h = load(folder, "height")[::k, ::k].astype(np.float64)
    g = {name: load(folder, name)[::k, ::k].astype(np.float32) for name in GROUND}
    base = np.full(h.shape + (3,), 150.0, np.float32)
    for name in ["gravel", "pavement", "talus", "rock", "deposit", "fresh", "silt", "sand", "salt"]:
        w = g[name][..., None]
        base = base * (1 - w) + np.array(SWATCH[name], np.float32) * w
    base *= (1 - 0.3 * g["varnish"])[..., None]
    wear = {name: load(folder, f"weather_{name}") for name in WEAR}
    if all(v is not None for v in wear.values()):
        wear = {name: v[::k, ::k][..., None].astype(np.float32) for name, v in wear.items()}
        base = base * (1 - 0.35 * wear["dust"]) + np.array((214, 190, 160), np.float32) * 0.35 * wear["dust"]
        base = base * (1 - 0.8 * wear["drift"]) + np.array(SWATCH["sand"], np.float32) * 0.8 * wear["drift"]
        base *= 1 - 0.35 * wear["varnish"] - 0.15 * wear["streak"]
    s = landform.shade(h[::-1], cell * k)[::-1]                          # shade wants rows south first
    lum = np.clip(s / math.sin(math.radians(25)), 0, 2.2) / 2.2
    rgb = base * (0.25 + 1.6 * lum)[..., None]
    px = cell * k
    top = z0 + (n - 1) * cell
    H_, W_ = h.shape
    for pre, col in (("plants", (86, 92, 44)), ("rocks", (58, 40, 28))):
        p = folder / "placement" / f"{pre}.npz"
        if not p.exists():
            continue
        z = np.load(p)
        if z["x"].size == 0:
            continue
        c = np.clip(np.round((z["x"] - x0) / px).astype(np.int64), 0, W_ - 1)
        r = np.clip(np.round((top - z["z"]) / px).astype(np.int64), 0, H_ - 1)
        cov = np.bincount(r * W_ + c, weights=np.pi * 0.25 * z["D"] ** 2 / px ** 2, minlength=H_ * W_).reshape(H_, W_)
        cov = np.clip(cov, 0, 1)[..., None]                               # the share of each pixel they cover
        rgb = rgb * (1 - cov) + np.array(col, np.float32) * cov
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(folder / "preview.png")
    return folder / "preview.png"


# ------------------------------------------------------------------------------------------- the tool
def make(folder, opts, steps=STEPS):
    if "placement" in steps or "usd" in steps:
        placement_source()
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    recipe = landform.load_recipe(opts.get("recipe"))
    times = {}
    fns = dict(ground=step_ground, wear=step_wear, physics=step_physics, placement=step_placement, usd=step_usd)
    result = None
    for s in steps:
        t = time.time()
        log(f"{folder.name}: {s}")
        if s in fns:
            fns[s](folder, opts, recipe)
        elif s == "preview":
            preview(folder)
        elif s == "check":
            result = check(folder)
        times[s] = round(time.time() - t, 1)
        log(f"{folder.name}: {s} {times[s]} s")
        if (folder / "meta.json").exists() and s != "check":
            meta = read_meta(folder)
            meta.setdefault("seconds", {})[s] = times[s]
            write_meta(folder, meta)
    if result is not None:
        result["stepSeconds"] = times
        (folder / "check.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
    return times, result


def summary(folder):
    """What a made tile holds, for the demo's record and sheet."""
    folder = Path(folder)
    meta = read_meta(folder)
    ck = json.loads((folder / "check.json").read_text()) if (folder / "check.json").exists() else {}
    L = meta.get("layers", {})
    return dict(centre=meta.get("centre"), chart=[meta["chart"]["anchorLatDeg"], meta["chart"]["anchorLonDeg"]], corner=[meta["window"]["x0"], meta["window"]["z0"]],
                layers=sorted(L), files=sorted(p.name for p in folder.iterdir() if p.is_file()),
                areas={a: v for a, v in meta.get("areas", {}).items() if v > 0.005}, relief=L.get("ground", {}).get("relief"),
                ground={k: v for k, v in L.get("ground", {}).get("ground", {}).items() if v > 0.01},
                wear=L.get("wear", {}).get("stats"), groundClass={k: v for k, v in L.get("physics", {}).get("share", {}).items() if v > 0},
                rocks=L.get("placement", {}).get("rocks"), plants=L.get("placement", {}).get("plants"),
                instances=L.get("usd", {}).get("placementCounts"), passed=ck.get("passed"), failures=ck.get("failures"),
                seconds=meta.get("seconds"), windows=len(meta.get("blend", {}).get("windows", [])))


def sheet(root, names):
    from PIL import Image, ImageDraw
    root = Path(root)
    tile, lab = 560, 92
    cols = 4
    rows = int(math.ceil(len(names) / cols))
    img = Image.new("RGB", (cols * tile, rows * (tile + lab)), (18, 18, 22))
    dr = ImageDraw.Draw(img)
    for j, name in enumerate(names):
        d = root / name
        x, y = (j % cols) * tile, (j // cols) * (tile + lab)
        if (d / "preview.png").exists():
            img.paste(Image.open(d / "preview.png").convert("RGB").resize((tile, tile), Image.LANCZOS), (x, y + lab))
        try:
            s = summary(d)
        except (OSError, KeyError, ValueError):
            dr.text((x + 6, y + 6), f"{name}: not made", fill=(240, 120, 110))
            continue
        cls = ", ".join(f"{k} {v:.0%}" for k, v in sorted(s["groundClass"].items(), key=lambda kv: -kv[1]) if v >= 0.005)
        area = max(s["areas"], key=s["areas"].get) if s["areas"] else "?"
        lines = [f"{name}   {s['centre']['latDeg']:.3f} {s['centre']['lonDeg']:.3f}   {'PASS' if s['passed'] else 'FAIL'}",
                 f"area {area} {s['areas'].get(area, 0):.0%}   relief {s['relief']['range'] if s['relief'] else '?'} m   chart {s['chart'][0]:.2f} {s['chart'][1]:.2f}",
                 f"rocks {s['rocks']}   plants {s['plants']}",
                 f"ground: {cls}"[:92]]
        for q, t in enumerate(lines):
            dr.text((x + 6, y + 6 + 20 * q), t, fill=(230, 230, 230) if q else ((150, 230, 150) if s["passed"] else (240, 120, 110)))
    img.save(root / "sheet.png")
    return root / "sheet.png"


def demo(root, jobs=4, only=None, cache=None, make_them=True):
    """One 4 km tile at 4 m an area, as separate processes (`jobs` at a time), then demo.json and sheet.png."""
    root = Path(root)
    root.mkdir(parents=True, exist_ok=True)
    names = [n for n in DEMO if not only or n in only]
    procs, logs, t0 = {}, {}, time.time()
    todo = list(names) if make_them else []
    while todo or procs:
        while todo and len(procs) < jobs:
            name = todo.pop(0)
            lat, lon = DEMO[name]
            (root / name).mkdir(parents=True, exist_ok=True)
            logs[name] = open(root / name / "make.log", "w", encoding="utf-8")
            cmd = [sys.executable, "-I", str(Path(__file__).resolve()), "make", "--lat", str(lat), "--lon", str(lon), "--size-km", "4", "--cell", "4",
                   "--out", str(root / name)] + (["--cache", str(cache)] if cache else [])
            env = dict(os.environ, NUMBA_NUM_THREADS=str(max(2, (os.cpu_count() or 8) // jobs)))
            procs[name] = subprocess.Popen(cmd, stdout=logs[name], stderr=subprocess.STDOUT, env=env)
            log(f"demo: {name} started")
        for name, p in list(procs.items()):
            if p.poll() is not None:
                logs[name].close()
                log(f"demo: {name} done ({p.returncode}) at {time.time() - t0:.0f} s")
                del procs[name]
        time.sleep(2)
    out = {}
    for name in names:
        try:
            s = summary(root / name)
            s["lat"], s["lon"] = DEMO[name]
            s["areaShare"] = s["areas"].get(name, 0.0)
            out[name] = s
        except (OSError, KeyError, ValueError) as e:
            out[name] = dict(passed=False, failures=[f"not made: {e}"])
    (root / "demo.json").write_text(json.dumps(out, indent=1, default=float), encoding="utf-8")
    sheet(root, names)
    log("demo:", {k: v.get("passed") for k, v in out.items()}, f"in {time.time() - t0:.0f} s")
    return all(v.get("passed") for v in out.values())


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("make")
    m.add_argument("--lat", type=float)
    m.add_argument("--lon", type=float)
    m.add_argument("--x0", type=float, help="the south-west sample, chart metres east")
    m.add_argument("--z0", type=float, help="the south-west sample, chart metres north")
    m.add_argument("--chart", choices=("auto", "land", "own"), default="auto")
    m.add_argument("--chart-lat", type=float)
    m.add_argument("--chart-lon", type=float)
    m.add_argument("--size-km", type=float, default=4.0)
    m.add_argument("--cell", type=float, default=4.0)
    m.add_argument("--seed", type=int)
    m.add_argument("--map", default="planet/map/v002")
    m.add_argument("--recipe")
    m.add_argument("--cache", help=f"where windows are kept (default {CACHE})")
    m.add_argument("--lattice", type=int, help=f"cells between window centres (default {LATTICE})")
    m.add_argument("--halo", type=int, help=f"cells a window is widened by and cut back (default {HALO})")
    m.add_argument("--anchor-every", type=float, help=f"metres between the placement's anchors (default {ANCHOR_EVERY:g})")
    m.add_argument("--anchors", help='the placement\'s anchors, chart metres: "x,z;x,z" (use --anchors=... when x is negative)')
    m.add_argument("--steps", default=",".join(STEPS))
    m.add_argument("--out", required=True)
    for c in ("check", "preview"):
        sub.add_parser(c).add_argument("dir")
    d = sub.add_parser("demo")
    d.add_argument("--root", default=str(MASTER / "planet" / "work" / "tile-demo"))
    d.add_argument("--jobs", type=int, default=4)
    d.add_argument("--only", help="comma-separated areas")
    d.add_argument("--cache")
    d.add_argument("--sheet-only", action="store_true")
    a = ap.parse_args(argv)
    if a.cmd == "check":
        return 0 if check(a.dir)["passed"] else 1
    if a.cmd == "preview":
        log("wrote", preview(a.dir))
        return 0
    if a.cmd == "demo":
        only = [s.strip() for s in a.only.split(",")] if a.only else None
        return 0 if demo(a.root, a.jobs, only, a.cache, make_them=not a.sheet_only) else 1
    steps = [s.strip() for s in a.steps.split(",") if s.strip()]
    bad = [s for s in steps if s not in STEPS]
    if bad:
        ap.error(f"unknown steps {bad}; choose from {STEPS}")
    if "ground" in steps and (a.lat is None or a.lon is None) and (a.x0 is None or a.z0 is None):
        ap.error("give --lat and --lon, or --x0 and --z0")
    opts = dict(lat=a.lat, lon=a.lon, x0=a.x0, z0=a.z0, chart=a.chart, chart_lat=a.chart_lat, chart_lon=a.chart_lon,
                size_km=a.size_km, cell=a.cell, seed=a.seed, map=a.map, recipe=a.recipe, cache=a.cache, lattice=a.lattice, halo=a.halo,
                anchor_every=a.anchor_every, anchors=[s.split(",") for s in a.anchors.split(";") if s] if a.anchors else None)
    times, res = make(a.out, opts, steps)
    log("seconds", json.dumps(times))
    return 0 if res is None or res["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
