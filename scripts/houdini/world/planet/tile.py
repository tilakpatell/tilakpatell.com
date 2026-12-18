"""The tile tool: any square of Tatooine with the full stack, every layer from the lane that owns it.

    python tile.py make --lat LAT --lon LON [--size-km 4] [--cell 4] --out DIR [--chart auto|land|own]
    python tile.py make --x0 X0 --z0 Z0 [--chart-lat 33.6 --chart-lon 8.0] [--size-km 4] [--cell 4] --out DIR
        [--steps ground,wear,physics,placement,usd,check,preview] [--seed N] [--map planet/map/v002]
    python tile.py check DIR          (exit 1 and check.json's failures when any layer is missing or wrong)
    python tile.py preview DIR
    python tile.py demo [--root <master>/planet/work/tile-demo]

The owner's order: every spot on the planet carries the full stack, and a frame with untextured land is refused.
One window, in the land lane's tile folder form (row 0 north, one .npy a field, meta.json), takes in order:

  ground     landform.py (this folder): make_window and tile_fields on the tile's chart, written by write_tile:
             height.npy, the eleven masks (rock talus gravel pavement varnish sand silt deposit fresh salt ledge),
             flow, bed, wind, shelter, block; and dunes.npy (sand in the erg, for the physics lane's dune sand)
  wear       the wear lane's landwear.wear_tile on the same raster, the local sand-moving wind as `toward`:
             weather_dust, weather_varnish, weather_streak, weather_drift (.npy; named as the wear lane's own
             primvars, weather_<mask>, since the land's own varnish.npy is the age mask the material reads)
  physics    the physics lane's tile_physics.physics_layer: ground_class.npy (uint8, codes in physics.json and
             meta.json: sand, dune_sand, gravel, hardpan, salt_crust, mud, rock) and physics.json (friction,
             restitution, rolling, sinkage, emission by class)
  placement  the placement lane's tile_layer.layer: placement.npz (rocks_<k>, plants_<k>) and placement.json
  usd        tile_usd.py (Python with pxr): tile.usd, the ground as one mesh /World/Land/<name> in the land's chart
             (x east, y up over the datum, z = -north; flat, the stage's sphere.py bends it) with the masks, the
             wear and the ground class as vertex primvars, displayColor as a fallback, bound to
             /World/Looks/land_mouth (referenced from the surfaces lane's binding); placement.usd, the placement
             lane's own tile_usd.py (its point instancers of scanned stones, boulders, talus, outcrops and
             shrubs), sublayered into tile.usd
  check      every layer present and sane, every land mesh bound to a textured material, instances where there
             is rock: check.json, and a non-zero exit when anything fails
  preview    preview.png: the ground's colours from the masks and the wear under a low sun, rocks and plants dotted

The chart. Near the heartland (within FAR_M of lat 33.6, lon 8.0) a tile is a square of the land's own chart, its
corner on the chart's lattice of cells, so tiles of the chart meet sample for sample with each other and with
land/region; farther, a chart about the tile's own centre (meta.json "chart" says which). Lanes are imported from
their own folders (TAT_WEAR_DIR, TAT_PHYSICS_DIR, TAT_PLACEMENT_DIR override them), never copied.
"""
import argparse
import importlib
import json
import math
import os
import re
import subprocess
import sys
import time
from pathlib import Path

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
    placement=Path(os.environ.get("TAT_PLACEMENT_DIR", TREES / "tatooine-placement-fee6e0/scripts/houdini/world/placement")),
)
HOUDINI = Path(os.environ.get("TAT_HOUDINI", "C:/Program Files/Side Effects Software/Houdini 22.0.508"))
ANCHOR = (33.6, 8.0)
FAR_M = 200_000.0
GROUND = list(landform.GROUND)
WEAR = ("dust", "varnish", "streak", "drift")
STEPS = ("ground", "wear", "physics", "placement", "usd", "check", "preview")
DEMO = dict(jundland=(33.56, 7.60), erg=(33.88, 8.13))


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}] tile:", *a, flush=True)


# ------------------------------------------------------------------------------------------- lanes
def lane(folder, name):
    """Import module `name` from another lane's folder without letting its module names (causes, tile, ...) and
    ours shadow each other: the lane's own modules are loaded fresh and kept under private names."""
    folder = Path(folder).resolve()
    own = {p.stem for p in folder.glob("*.py")}
    norm = os.path.normcase(str(folder))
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


def place(recipe, cell, size_m, lat=None, lon=None, x0=None, z0=None, chart="auto", chart_lat=None, chart_lon=None):
    """Where a tile lies: (chart lat, chart lon, x0, z0) with x0, z0 its south-west sample in that chart.
    By lat/lon: the land's chart when within FAR_M of its anchor (corner snapped to the cell), else its own."""
    R = radius(recipe)
    if x0 is not None:
        return (ANCHOR[0] if chart_lat is None else chart_lat), (ANCHOR[1] if chart_lon is None else chart_lon), float(x0), float(z0)
    land = landform.Chart(ANCHOR[0], ANCHOR[1], R)
    d = cube.dir_of_latlon(lat, lon)
    dist = math.acos(float(np.clip(d @ land.c, -1, 1))) * R
    if chart == "own" or (chart == "auto" and dist > FAR_M):
        return float(lat), float(lon), -0.5 * size_m, -0.5 * size_m
    cx, cz = (float(np.ravel(v)[0]) for v in landform.chart_xy(land, d[None, :]))
    snap = lambda v: round((v - 0.5 * size_m) / cell) * cell
    return ANCHOR[0], ANCHOR[1], float(snap(cx)), float(snap(cz))


def ground_window(chart_lat, chart_lon, x0, z0, size_m, cell, mp, recipe, seed):
    """landform.make_window, unchanged, with its window's grid laid on the tile's chart: make_window asks
    chart_grid for the window (a square about the window's centre); here that square is the chart's own,
    centred on the tile, so the samples sit at chart (x0 + i cell, z0 + j cell). The coarse context stays
    landform's own (it is read through its own chart)."""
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


# ------------------------------------------------------------------------------------------- the steps
def step_ground(folder, opts, recipe):
    size_m = opts["size_km"] * 1000.0
    cell = float(opts["cell"])
    seed = recipe["map"]["seed"] if opts.get("seed") is None else int(opts["seed"])
    clat, clon, x0, z0 = place(recipe, cell, size_m, opts.get("lat"), opts.get("lon"), opts.get("x0"), opts.get("z0"),
                               opts.get("chart", "auto"), opts.get("chart_lat"), opts.get("chart_lon"))
    mp = landform.Map(opts.get("map", "planet/map/v002"))
    res = ground_window(clat, clon, x0, z0, size_m, cell, mp, recipe, seed)
    f = landform.tile_fields(res, recipe, seed)
    erg = res["areas"][..., landform.AREAS.index("erg")]
    f["dunes"] = (f["sand"] * np.clip(erg, 0, 1)).astype(np.float32)
    st = landform.stats_of(res)
    name = Path(folder).name
    landform.write_tile(folder, f, x0, z0, cell, name, chart=chart_info(clat, clon, radius(recipe)), areas=st["areas"])
    meta = read_meta(folder)
    meta.update(by="tat-planet tile.py", centre=dict(latDeg=round(res["lat"], 6), lonDeg=round(res["lon"], 6)), seed=seed,
                map=str(mp.dir), datumRadiusM=radius(recipe))
    meta["layers"] = {"ground": dict(lane="tat-planet landform.py (make_window, tile_fields, write_tile)", relief=st["reliefM"],
                                     ground=st["ground"], slopeDeg=st["slopeDeg"])}
    write_meta(folder, meta)
    return dict(x0=x0, z0=z0, cell=cell, n=int(res["height"].shape[0]), lat=res["lat"], lon=res["lon"])


def toward_of(wind):
    """The bearing the mean sand-moving wind goes TO (degrees clockwise from north), from wind.npy (east, north)."""
    if wind is None:
        return None
    we, wn = float(np.mean(wind[0])), float(np.mean(wind[1]))
    if math.hypot(we, wn) < 1e-6:
        return None
    return (math.degrees(math.atan2(we, wn)) + 360.0) % 360.0


def step_wear(folder, opts, recipe):
    meta = read_meta(folder)
    x0, z0, cell, n = frame_of(meta)
    h = load(folder, "height")
    masks = {k: v for k in ("rock", "fresh", "shelter", "flow", "varnish", "pavement", "sand", "deposit", "silt")
             if (v := load(folder, k)) is not None}
    toward = toward_of(load(folder, "wind"))
    lw = lane(LANES["wear"], "landwear")
    out = lw.wear_tile(h, masks, x0, z0, cell, toward=toward)
    files = []
    for k in WEAR:
        a = np.ascontiguousarray(np.asarray(out[k], np.float32))
        assert a.shape == h.shape, f"wear {k}: {a.shape} vs {h.shape}"
        p = Path(folder) / f"weather_{k}.npy"
        np.save(p, a)
        files.append(p)
    info = dict(lane=str(LANES["wear"] / "landwear.py") + " wear_tile", towardDeg=None if toward is None else round(toward, 1),
                files={k: f"weather_{k}.npy" for k in WEAR},
                stats={k: dict(mean=round(float(out[k].mean()), 4), share50=round(float((out[k] > 0.5).mean()), 4)) for k in WEAR})
    note(folder, "wear", info, files)
    return info


def step_physics(folder, opts, recipe):
    meta = read_meta(folder)
    x0, z0, cell, n = frame_of(meta)
    h = load(folder, "height")
    masks = {k: v for k in GROUND + ["dunes"] if (v := load(folder, k)) is not None}
    drift = load(folder, "weather_drift")
    if drift is not None:
        masks["sand_cover"] = drift
    tp = lane(LANES["physics"], "tile_physics")
    L = tp.physics_layer(h, cell, masks)
    cls = np.ascontiguousarray(L["material"].astype(np.uint8))
    np.save(Path(folder) / "ground_class.npy", cls)
    names = list(L["materials"])
    first = {i: np.flatnonzero(cls.ravel() == i)[:1] for i in range(len(names))}
    full = {k: [round(float(L[k].ravel()[first[i][0]]), 6) if first[i].size else None for i in range(len(names))]
            for k in ("friction", "restitution", "rolling", "sinkPersonM", "dust", "scatter", "splash")}
    counts = {m: int((cls == i).sum()) for i, m in enumerate(names)}
    phys = dict(lane=str(LANES["physics"] / "tile_physics.py") + " physics_layer", version=L["version"], cellM=cell,
                file="ground_class.npy", rows="row 0 north", codes={m: i for i, m in enumerate(names)}, materials=names,
                perClass=full, counts=counts, share={m: round(c / cls.size, 4) for m, c in counts.items()},
                perClassNote="each class's values as physics_layer gives them (null: the class is not on this tile)",
                masks=sorted(masks), materialsJson=str(Path(tp.SHARED) / "physics" / "materials.json"))
    (Path(folder) / "physics.json").write_text(json.dumps(phys, indent=1), encoding="utf-8")
    note(folder, "physics", dict(lane=phys["lane"], codes=phys["codes"], share=phys["share"], file="ground_class.npy", json="physics.json"),
         [Path(folder) / "ground_class.npy"])
    return phys


def step_placement(folder, opts, recipe):
    meta = read_meta(folder)
    x0, z0, cell, n = frame_of(meta)
    tl = lane(LANES["placement"], "tile_layer")
    H = load(folder, "height")[::-1]                                     # the placement lane's arrays are south first
    masks = {k: v[::-1] for k in tl.RR.LAND_MASKS if (v := load(folder, k)) is not None}
    rocks, plants, pm = tl.layer(H, masks, x0, z0, cell)
    arrays = {f"rocks_{k}": np.asarray(v) for k, v in rocks.items()}
    arrays.update({f"plants_{k}": np.asarray(v) for k, v in plants.items()})
    np.savez(Path(folder) / "placement.npz", **arrays)
    pm = dict(pm, lane=str(LANES["placement"] / "tile_layer.py") + " layer", tile=str(Path(folder).resolve()), protos=tl.PROTOS,
              file="placement.npz", keys="rocks_<k>, plants_<k> as the lane's rocks.npz and plants.npz",
              protoNames=[p["name"] for p in json.load(open(os.path.join(tl.PROTOS, "protos.json")))["protos"]])
    if rocks["x"].size:
        pm["rockD"] = dict(min=round(float(rocks["D"].min()), 3), p50=round(float(np.median(rocks["D"])), 3), max=round(float(rocks["D"].max()), 3))
    (Path(folder) / "placement.json").write_text(json.dumps(pm, indent=1, default=float), encoding="utf-8")
    note(folder, "placement", dict(lane=pm["lane"], rocks=pm["rocks"], plants=pm["plants"], file="placement.npz", json="placement.json"))
    return pm


def pxr_python():
    """Houdini's own Python with pxr (no licence needed), as the planet's upy wrapper runs it."""
    exe = os.environ.get("TAT_PXR_PYTHON", str(HOUDINI / "python313" / "python.exe"))
    env = dict(os.environ)
    if "TAT_PXR_PYTHON" not in os.environ:
        env["PATH"] = str(HOUDINI / "bin") + os.pathsep + env.get("PATH", "")
        env["PYTHONPATH"] = str(HOUDINI / "houdini" / "python3.13libs")
    return exe, env


def run_pxr(*args):
    exe, env = pxr_python()
    r = subprocess.run([exe, str(HERE / "tile_usd.py"), *map(str, args)], env=env, capture_output=True, text=True)
    sys.stdout.write(r.stdout)
    if r.returncode != 0:
        sys.stderr.write(r.stderr)
        raise RuntimeError(f"tile_usd.py {args[0]} failed ({r.returncode})")
    return r.stdout


def step_usd(folder, opts, recipe):
    run_pxr("build", folder, "--placement-lane", LANES["placement"])
    return read_meta(folder)["layers"].get("usd")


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
    need = dict(ground=["height"] + GROUND + ["flow", "shelter", "wind"], wear=[f"weather_{k}" for k in WEAR], physics=["ground_class"])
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
            if k in GROUND or k.startswith("weather_"):
                lo, hi = float(a.min()), float(a.max())
                if lo < -1e-4 or hi > 1 + 1e-4:
                    fails.append(f"{layer}: {k} outside 0..1 ({lo:.3f}..{hi:.3f})")
    for f in ("physics.json", "placement.npz", "placement.json", "tile.usd", "placement.usd"):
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
    phys = json.loads((folder / "physics.json").read_text())
    cls = load(folder, "ground_class")
    if cls.dtype != np.uint8 or cls.max() >= len(phys["materials"]):
        fails.append("physics: ground_class codes outside physics.json's materials")
    info["physics"] = phys["share"]
    z = np.load(folder / "placement.npz")
    nr, npl = int(z["rocks_x"].size), int(z["plants_x"].size)
    rocky = sum(load(folder, k).astype(np.float64) for k in ("rock", "talus", "gravel"))
    rocky_share = float((rocky > 0.2).mean())
    info["placement"] = dict(rocks=nr, plants=npl, rockyShare=round(rocky_share, 4))
    if rocky_share > 0.001 and nr == 0:
        fails.append(f"placement: no rocks though {rocky_share:.1%} of the ground is rock, talus or gravel")
    for k in z.files:
        if z[k].dtype.kind == "f" and not np.isfinite(z[k]).all():
            fails.append(f"placement: {k} has NaN")
    if nr:
        xs, zs = z["rocks_x"], z["rocks_z"]
        size = (n - 1) * cell
        out = ((xs < x0 - cell) | (xs > x0 + size + cell) | (zs < z0 - cell) | (zs > z0 + size + cell)).mean()
        if out > 0:
            fails.append(f"placement: {out:.2%} of rocks lie outside the tile")
    return fails, info


def check(folder):
    t = time.time()
    folder = Path(folder)
    fails, info = check_arrays(folder)
    usd = None
    if (folder / "tile.usd").exists():
        try:
            usd = json.loads(run_pxr("verify", folder).strip().splitlines()[-1])
            fails += usd.pop("failures", [])
        except (RuntimeError, ValueError, IndexError) as e:
            fails.append(f"usd: verify did not run ({e})")
    meta = read_meta(folder) if (folder / "meta.json").exists() else {}
    for layer in ("ground", "wear", "physics", "placement", "usd"):
        if layer not in meta.get("layers", {}):
            fails.append(f"{layer}: not recorded in meta.json's layers")
    out = dict(passed=not fails, failures=fails, checked=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), arrays=info, usd=usd,
               seconds=round(time.time() - t, 1))
    (folder / "check.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    log("check", "PASSED" if out["passed"] else "FAILED", *(f"\n  - {f}" for f in fails))
    return out


# ------------------------------------------------------------------------------------------- the preview
def preview(folder, width=1400):
    """preview.png: the masks' colours (landform's swatches), the wear over them (dust paler, drift sand, the wear's
    varnish darker), under a sun 25 degrees up from the south-east; rocks dark dots by size, plants olive."""
    from PIL import Image, ImageDraw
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
    img = Image.fromarray(np.clip(base * (0.25 + 1.6 * lum)[..., None], 0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(img)
    px = cell * k
    top = z0 + (n - 1) * cell
    if (folder / "placement.npz").exists():
        z = np.load(folder / "placement.npz")
        for pre, col, dmin in (("rocks", (52, 34, 22), 0.5), ("plants", (96, 102, 48), 0.0)):
            if z[f"{pre}_x"].size == 0:
                continue
            X, Z, D = z[f"{pre}_x"], z[f"{pre}_z"], z[f"{pre}_D"]
            sel = D >= dmin
            for x, zz, d in zip(X[sel], Z[sel], D[sel]):
                c, r = (x - x0) / px, (top - zz) / px
                rad = max(0.5, 0.5 * d / px)
                dr.ellipse([c - rad, r - rad, c + rad, r + rad], fill=col)
    img.save(folder / "preview.png")
    return folder / "preview.png"


# ------------------------------------------------------------------------------------------- the tool
def make(folder, opts, steps=STEPS):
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


def demo(root):
    root = Path(root)
    out = {}
    ok = True
    for name, (lat, lon) in DEMO.items():
        times, res = make(root / name, dict(lat=lat, lon=lon, size_km=4.0, cell=4.0))
        out[name] = dict(lat=lat, lon=lon, seconds=times, passed=res["passed"], failures=res["failures"])
        ok &= res["passed"]
    (root / "demo.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    return ok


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
    m.add_argument("--steps", default=",".join(STEPS))
    m.add_argument("--out", required=True)
    for c in ("check", "preview"):
        sub.add_parser(c).add_argument("dir")
    d = sub.add_parser("demo")
    d.add_argument("--root", default=str(MASTER / "planet" / "work" / "tile-demo"))
    a = ap.parse_args(argv)
    if a.cmd == "check":
        return 0 if check(a.dir)["passed"] else 1
    if a.cmd == "preview":
        log("wrote", preview(a.dir))
        return 0
    if a.cmd == "demo":
        return 0 if demo(a.root) else 1
    steps = [s.strip() for s in a.steps.split(",") if s.strip()]
    bad = [s for s in steps if s not in STEPS]
    if bad:
        ap.error(f"unknown steps {bad}; choose from {STEPS}")
    if "ground" in steps and (a.lat is None or a.lon is None) and (a.x0 is None or a.z0 is None):
        ap.error("give --lat and --lon, or --x0 and --z0")
    opts = dict(lat=a.lat, lon=a.lon, x0=a.x0, z0=a.z0, chart=a.chart, chart_lat=a.chart_lat, chart_lon=a.chart_lon,
                size_km=a.size_km, cell=a.cell, seed=a.seed, map=a.map, recipe=a.recipe)
    times, res = make(a.out, opts, steps)
    log("seconds", json.dumps(times))
    return 0 if res is None or res["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
