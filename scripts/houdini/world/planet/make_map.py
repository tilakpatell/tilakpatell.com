"""The planet's map, made by causes: python make_map.py <recipe planet.json> <out dir> [--n 1024]

Order, each step a cause and every number from the recipe's "map":
  1. the old crust: broad swells and basins, the recipe's named basins and uplands where the places are,
     and the old mountain belts along great circles;
  2. the old sea: water filled the lowest share of the planet (seaPast); its floor took sediment and
     flattened, and its shores cut benches at the high stand and at a later, lower one;
  3. the wet past: rivers drained the land above the sea, and cut canyons by stream power;
  4. the rock beds: where the crust is bedded rock it weathered into steps (cuestas, mesas, escarpments);
  5. the drying: the seas went; what water was left gathered in the lowest closed basins and left salt
     pans (the present fill of every depression);
  6. the winds of a dry world with this length of day, two seasons from the axial tilt, steered by the land;
  7. the sand: the old sea floors and river beds feed it, the wind carries it until the wind's capacity
     falls, and there it stays: the dune seas, and their dune kind from how many winds blow (RDP/DP);
  8. the provinces: what the ground is, for every lane that needs to know (and its colour from orbit).

Writes, in <out dir>: one .npy a field, shape (6, N, N) (cube.py says the layout), and meta.json.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
import causes  # noqa: E402
import geo  # noqa: E402
import noise  # noqa: E402

T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def place_index(recipe):
    """Each place's centre (lat, lon) and area, as places.py resolves them."""
    import places
    built = places.build(recipe)
    return {p["id"]: p for p in built["places"]}


def ellipse_u(dirs, lat, lon, radii_km, rot_deg, R):
    """Normalised ellipse distance of every direction from an area's centre (1 on its edge), on the
    tangent plane at the centre (good to a few per cent within a few hundred kilometres)."""
    c = cube.dir_of_latlon(lat, lon)
    e, n = cube.east_north(c[None, :])
    e, n = e[0], n[0]
    cosang = np.clip(dirs @ c, -1, 1)
    ang = np.arccos(cosang)
    tx = dirs @ e
    tz = dirs @ n
    tl = np.maximum(np.hypot(tx, tz), 1e-12)
    x = ang * R * tx / tl / 1000.0
    z = ang * R * tz / tl / 1000.0
    a = math.radians(rot_deg)
    u = x * math.sin(a) + z * math.cos(a)
    v = x * math.cos(a) - z * math.sin(a)
    return np.sqrt((u / radii_km[0]) ** 2 + (v / radii_km[1]) ** 2).astype(np.float32)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def ss_np(e0, e1, x):
    return smoothstep(e0, e1, x)


def great_circle_distance(dirs, a, b):
    """Angular distance (radians) from each direction to the arc from a to b (unit vectors)."""
    nrm = np.cross(a, b)
    nrm /= np.linalg.norm(nrm)
    off = np.abs(np.arcsin(np.clip(dirs @ nrm, -1, 1)))
    # beyond the arc's ends, the distance to the nearer end
    p = dirs - np.outer(dirs @ nrm, nrm)
    p /= np.maximum(np.linalg.norm(p, axis=1, keepdims=True), 1e-12)
    span = math.acos(np.clip(a @ b, -1, 1))
    ta = np.arccos(np.clip(p @ a, -1, 1))
    tb = np.arccos(np.clip(p @ b, -1, 1))
    inside = (ta <= span + 1e-9) & (tb <= span + 1e-9)
    da = np.arccos(np.clip(dirs @ a, -1, 1))
    db = np.arccos(np.clip(dirs @ b, -1, 1))
    return np.where(inside, off, np.minimum(da, db)).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("out")
    ap.add_argument("--n", type=int, default=1024)
    args = ap.parse_args()

    recipe = json.loads(Path(args.recipe).read_text(encoding="utf-8"))
    M = recipe["map"]
    R = recipe["body"]["radiusKm"] * 1000.0
    N = args.n
    seed = M["seed"]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    log(f"grid N={N}: {6 * N * N:,} samples")
    d = cube.grid_dirs(N, np.float64).reshape(-1, 3)
    df = d.astype(np.float32)
    lat, lon = cube.latlon_of_dirs(d)
    east, north = cube.east_north(d)
    nbr = cube.neighbours(N)
    e = causes.tangents(df, nbr)
    dist = np.empty(nbr.shape, dtype=np.float32)
    for k in range(8):
        m = np.where(nbr[:, k] >= 0, nbr[:, k], np.arange(len(nbr)))
        dist[:, k] = np.arccos(np.clip(np.sum(d * d[m], axis=1), -1, 1)) * R
    dist[nbr < 0] = 1e30
    area = (0.5 * (dist[:, 0] + dist[:, 1]) * 0.5 * (dist[:, 2] + dist[:, 3])).astype(np.float64)
    cell_km = float(np.median(dist[:, 0])) / 1000
    log(f"cells: median {cell_km:.2f} km; area sum / sphere = {area.sum() / (4 * math.pi * R * R):.4f}")
    places = place_index(recipe)

    # 1. the old crust ------------------------------------------------------------------------
    C = M["crust"]
    wd = noise.warp(df, C["warpFreq"], C["warpAmount"], seed)
    h = C["swellM"] * noise.fbm(wd, C["swellFreq"], 6, seed)
    h += C["roughM"] * noise.fbm(wd, C["roughFreq"], 7, seed + 7)
    belt_mask = np.zeros(len(d), dtype=np.float32)
    for b in M["belts"]:
        a = cube.dir_of_latlon(*b["from"])
        z = cube.dir_of_latlon(*b["to"])
        gd = great_circle_distance(df, a, z) * R / 1000.0
        width = b["widthKm"] * (1 + 0.35 * noise.fbm(wd, 6.0, 3, seed + 11))
        core = np.exp(-(gd / width) ** 2)
        belt_mask = np.maximum(belt_mask, core)
        crest = noise.ridged(wd, b["ridgeFreq"], 6, seed + 13)
        h += core * (b["heightM"] * (0.35 + 0.65 * crest))
    shapes = M["shapes"]
    up_mask = np.zeros(len(d), dtype=np.float32)
    ergs, caps, pans_at = [], [], []
    for s in shapes:
        p = places[s["place"]]
        radii = s.get("radiiKm", p["area"]["radiiKm"])
        rot = s.get("rotDeg", p["area"]["rotDeg"])
        u = ellipse_u(df, p["lat"], p["lon"], radii, rot, R)
        # a ragged edge: the ellipse is where the cause is, not the shape it leaves
        u = u * (1 + s.get("ragged", 0.25) * noise.fbm(wd, 40.0, 4, seed + 17 + len(s["place"])))
        prof = 1 - smoothstep(s.get("inner", 0.55), s.get("outer", 1.25), u)
        h += s["deltaM"] * prof
        if s.get("sandM"):
            # an erg the sources put here: its floor of sand is held to at least sandM inside the stated
            # edge, and the winds add the rest and shape it
            ergs.append((s["sandM"], (1 - smoothstep(s.get("sandInner", 0.9), 1.0, u)).astype(np.float32)))
        if "sandMaxM" in s:
            # ground the sources say is not a sand sea (a plateau, a salt flat): sand no deeper than
            # sandMaxM inside the stated edge, the wind's sand fading back in over the margin
            caps.append((s["sandMaxM"], (1 - smoothstep(s.get("capInner", 0.8), 1.1, u)).astype(np.float32)))
        if s.get("salt"):
            pans_at.append((1 - smoothstep(s.get("saltInner", 0.6), 0.85, u)).astype(np.float32))
        if s["deltaM"] > 0:
            up_mask = np.maximum(up_mask, prof)
    # volcanic fields: hot spots that broke through the old crust, low shields of dark basalt
    V = M["volcanic"]
    rng = np.random.default_rng(seed + 61)
    basalt = np.zeros(len(d), dtype=np.float32)
    for _ in range(V["count"]):
        vz = rng.uniform(-1, 1)
        va = rng.uniform(0, 2 * np.pi)
        vc = np.array([math.sqrt(1 - vz * vz) * math.cos(va), vz, math.sqrt(1 - vz * vz) * math.sin(va)])
        rad = rng.uniform(*V["radiusKm"]) * 1000.0 / R
        ang = np.arccos(np.clip(df @ vc.astype(np.float32), -1, 1))
        u = ang / rad * (1 + 0.45 * noise.fbm(wd, 25.0, 4, seed + 67 + _))
        shield = np.clip(1 - u, 0, 1)
        h += V["heightM"] * shield ** 1.5 + V["coneM"] * np.exp(-(u / V["coneWidth"]) ** 2)
        basalt = np.maximum(basalt, ss_np(0.0, 0.25, 1 - u))
    # dissection: the relief every scale holds, from about R/freq down to two samples, falling by
    # `gain` an octave (a Hurst exponent near 0.7, as measured landscapes); strongest on uplands, ranges
    # and high ground, weakest on low plains. The rivers cut into it next.
    Dz = M["dissect"]
    lo_q, hi_q = np.quantile(h, Dz["highFrom"]), np.quantile(h, Dz["highTo"])
    upl = np.clip(up_mask + belt_mask + smoothstep(lo_q, hi_q, h), 0, 1)
    octs = max(1, int(math.log2(R / 1000.0 / Dz["freq"] / (2 * cell_km))) + 1)
    dz = noise.fbm(wd, Dz["freq"], octs, seed + 41, Dz["gain"]) \
        + Dz["ridgedShare"] * (noise.ridged(wd, Dz["freq"] * 1.5, octs, seed + 43, Dz["gain"]) - 0.3)
    h += (Dz["lowlandM"] + (Dz["uplandM"] - Dz["lowlandM"]) * upl) * dz
    log(f"dissection: {octs} octaves, std {np.std(dz):.3f}")
    # gravity: the relief a crust of a given strength can hold goes as 1/g (the recipe's heights are at 1 g)
    h /= recipe["body"]["gravityG"]
    log(f"crust: {h.min():.0f} .. {h.max():.0f} m; basalt {(basalt > 0.5).mean() * 100:.2f}%")

    # 2. the old sea --------------------------------------------------------------------------
    S = M["sea"]
    L0 = float(np.quantile(h, S["pastShare"]))
    L1 = float(np.quantile(h, S["laterShare"]))
    sea = h < L0
    depth = np.where(sea, L0 - h, 0)
    sea_depth = depth.astype(np.float32)
    floor = L0 - depth * S["floorKeep"]
    floor_s = causes.smooth_km(floor.astype(np.float32), N, cell_km, S["sedimentKm"], nbr)
    h = np.where(sea, floor_s, h)
    for lev, wM in ((L0, S["benchM"]), (L1, S["benchM"] * 0.7)):
        band = np.exp(-((h - lev) / wM) ** 2)
        h = h + band * (lev + 0.15 * wM - h) * S["benchPull"]
    h = h.astype(np.float32)
    log(f"old sea: level {L0:.0f} m (later {L1:.0f} m), {sea.mean() * 100:.1f}% of the planet")

    # 3. the wet past: rivers and canyons above the old sea -----------------------------------
    W = M["rivers"]
    floor_rock = np.where(sea, h, h - W["maxCutM"]).astype(np.float32)
    for it in range(W["passes"]):
        hf = causes.fill(h, nbr, np.float32(1e-3), sea)
        A, rec, slope = causes.flow(hf, nbr, dist, area, sea)
        drec = np.where(rec >= 0, np.take_along_axis(dist, np.argmax(nbr == rec[:, None], axis=1)[:, None], 1)[:, 0], 1.0)
        h = causes.incise_step(h, hf, A, rec, drec.astype(np.float32), W["K"], W["m"], W["n"], W["dt"], floor_rock)
    hf = causes.fill(h, nbr, np.float32(1e-3), sea)
    A, rec, slope = causes.flow(hf, nbr, dist, area, sea)
    log(f"rivers: {W['passes']} passes; largest basin {A.max() / 1e6:,.0f} km2")

    # 4. the rock beds weather into steps -----------------------------------------------------
    Bd = M["beds"]
    high = smoothstep(np.quantile(h, Bd["aboveShare"]) - 100, np.quantile(h, Bd["aboveShare"]) + 100, h)
    bedded = np.clip(up_mask * Bd["inUplands"] + high * Bd["elsewhere"] * (1 - belt_mask), 0, 1)
    bedded *= (~sea)
    tw = h + Bd["tiltM"] * noise.fbm(wd, 3.0, 3, seed + 23)
    T = Bd["thicknessM"]
    k = np.floor(tw / T)
    frac = tw / T - k
    stepped = (k + smoothstep(1 - Bd["cliffShare"], 1.0, frac)) * T - (tw - h)
    h = (h * (1 - bedded) + stepped * bedded).astype(np.float32)
    bed_index = np.mod(np.floor(tw / T), 64).astype(np.uint8)

    # fine relief: what a sample of this size holds of the land below it
    h += M["detailM"] * noise.fbm(wd, M["detailFreq"], 5, seed + 29) * (0.4 + 0.6 * (~sea))
    h = h.astype(np.float32)

    # 5. the drying: salt pans in the lowest closed basins ------------------------------------
    P = M["pans"]
    hf = causes.fill(h, nbr, np.float32(0.0), np.zeros(len(h), np.bool_))
    D = (hf - h).astype(np.float32)
    Dmax = causes.dilate_max(D, nbr, max(1, int(P["reachKm"] / cell_km)))
    # what water was left lies in each closed basin's lowest few metres: the pan is the floor within
    # panDepthM of the basin's deepest point, flat, a little below its rim of mud
    pan = (D > P["minDepthM"]) & (D > Dmax - P["panDepthM"]) & (Dmax > P["basinDepthM"])
    level = hf - Dmax + P["panDepthM"] * 0.2
    h = np.where(pan, np.minimum(h, level) - P["belowM"], h).astype(np.float32)
    salt = causes.smooth(pan.astype(np.float32), nbr, 2)
    log(f"pans: {pan.mean() * 100:.2f}% of the planet")

    # 6. the winds ----------------------------------------------------------------------------
    Wi = M["wind"]
    hs = causes.smooth_km(h, N, cell_km, Wi["smoothKm"], nbr)
    g = causes.grad(hs, nbr, dist, e)
    seasons = []
    for shift in (Wi["seasonShiftDeg"], -Wi["seasonShiftDeg"]):
        belts = {k: v for k, v in Wi["belts"].items() if not k.endswith("Why")}
        # the belts follow the sun: north in the northern summer
        w = causes.winds(d, east, north, lat - shift, g, belts, Wi["steer"])
        # stationary waves: the lows and highs that land and old basins hold in place
        wu = Wi["waveMS"] * noise.fbm(df, Wi["waveFreq"], 3, seed + 41 + int(shift * 10))
        wv = Wi["waveMS"] * noise.fbm(df, Wi["waveFreq"], 3, seed + 43 + int(shift * 10))
        w = (w + east * wu[:, None] + north * wv[:, None]).astype(np.float32)
        seasons.append(w)
    log("winds: two seasons")

    # 7. the sand -----------------------------------------------------------------------------
    Sd = M["sand"]
    lowness = np.clip((causes.smooth_km(h, N, cell_km, Sd["basinKm"], nbr) - h) / Sd["basinM"], 0, 1)
    supply = (sea * Sd["fromSeaFloor"] + (np.log10(np.maximum(A, 1)) > Sd["riverLog10"]) * Sd["fromRivers"]).astype(np.float32)
    supply = causes.smooth(supply, nbr, 2) * (1 - salt)
    rev = causes.reverse_slots(nbr)
    wts = [causes.route_weights(w, e, nbr, Sd["spread"]) for w in seasons]
    speed = [np.linalg.norm(w, axis=1) for w in seasons]
    cap = [(Sd["capacity"] * np.maximum(s - Sd["thresholdMS"], 0) ** 3 * (1 - Sd["trap"] * lowness)).astype(np.float32) for s in speed]
    B = supply.copy()
    Q = np.zeros_like(B)
    hops = int(Sd["travelKm"] / cell_km)
    for it in range(hops):
        sidx = (it // Sd["hopsASeason"]) % 2
        Q = causes.sand_step(B, Q, cap[sidx], wts[sidx], nbr, rev, np.float32(Sd["rate"]))
    B += Q
    sand_m = (B / max(supply.mean(), 1e-9) * Sd["meanDepthM"]).astype(np.float32)
    # a known fault: the hop-by-hop routing converges slightly along the cube's seams (the edge cells'
    # inflow spreads to 1.3 where the interior's stays under 1.1), and over a thousand hops that piles
    # sand into ridges one cell wide. Until the transport is rewritten, a seam cell's sand is held to
    # its neighbours' median
    face = np.arange(len(sand_m)) // (N * N)
    seam = np.any((nbr >= 0) & (nbr // (N * N) != face[:, None]), axis=1)
    si = np.nonzero(seam)[0]
    nb = nbr[si]
    vals = np.where(nb >= 0, sand_m[np.maximum(nb, 0)], np.nan)
    med = np.nanmedian(vals, axis=1).astype(np.float32)
    piled = sand_m[si] > med
    sand_m[si] = np.minimum(sand_m[si], med)
    log(f"seams: {piled.mean() * 100:.0f}% of {len(si):,} seam cells held to their neighbours' median")
    # an erg's edge: sand sheets and streaks thin out over tens of kilometres beyond it
    sheet = causes.smooth_km(sand_m, N, cell_km, Sd["sheetKm"], nbr)
    sand_m = np.maximum(sand_m, Sd["sheetShare"] * sheet).astype(np.float32)
    for cap_m, prof in caps:
        sand_m = (sand_m * (1 - prof) + np.minimum(sand_m, cap_m) * prof).astype(np.float32)
    for prof in pans_at:
        # a salt flat the sources name: its floor is the pan, whatever depth the causes gave its basin
        salt = np.maximum(salt, prof).astype(np.float32)
        sand_m = (sand_m * (1 - prof)).astype(np.float32)
    for sm, prof in ergs:
        sand_m = np.maximum(sand_m, sm * prof * (1 - salt)).astype(np.float32)
    # dune kind from the sand-moving winds' directional variability (Fryberger's RDP/DP)
    dp = sum(np.maximum(s - Sd["thresholdMS"], 0) ** 3 for s in speed)
    res = sum(w * (np.maximum(s - Sd["thresholdMS"], 0) ** 2 / np.maximum(s, 1e-6))[:, None] for w, s in zip(seasons, speed))
    rdp = np.linalg.norm(res, axis=1)
    ratio = np.where(dp > 0, rdp / np.maximum(dp, 1e-9), 1).astype(np.float32)
    log(f"sand: {hops} hops; covered (> {Sd['seaM']} m): {(sand_m > Sd['seaM']).mean() * 100:.1f}%")

    # 8. the provinces ------------------------------------------------------------------------
    slope_deg = np.degrees(np.arctan(np.linalg.norm(causes.grad(h, nbr, dist, e), axis=1)))
    prov = np.full(len(d), 1, np.uint8)  # 1 reg: gravel plain
    prov[sea & (sand_m <= Sd["seaM"])] = 7  # old sea floor: silt flats and hardpan
    prov[(bedded > 0.5)] = 3  # bedded rock: plateaus, mesas, cuestas
    # escarpments and badlands: the steepest share of the bedded rock (a slope in degrees means
    # something different at every sample size, a share does not)
    bmask = bedded > 0.5
    steep = float(np.quantile(slope_deg[bmask], 1 - M["badlandsShare"])) if bmask.any() else np.inf
    prov[bmask & (slope_deg > steep)] = 6
    prov[(belt_mask > 0.35) & (h > L0 + M["mountainAboveSeaM"])] = 4  # the old ranges
    prov[sand_m > Sd["seaM"]] = 2  # sand sea
    prov[(salt > 0.5) & (sand_m < 2 * Sd["seaM"])] = 5  # salt pan, unless the sand has buried it
    names = {1: "reg", 2: "sand sea", 3: "bedded rock", 4: "mountains", 5: "salt pan", 6: "escarpment and badlands", 7: "old sea floor"}

    dune = np.zeros(len(d), np.uint8)  # 0 none, 1 barchan, 2 transverse, 3 linear, 4 star
    ds = sand_m > Sd["seaM"]
    thin = sand_m < Sd["barchanBelowM"]
    dune[ds & (ratio > 0.8) & thin] = 1
    dune[ds & (ratio > 0.8) & ~thin] = 2
    dune[ds & (ratio <= 0.8) & (ratio > 0.3)] = 3
    dune[ds & (ratio <= 0.3)] = 4

    # relief: how high a sample stands over the land round it (150 km), for what weathers on high flats
    relief = (h - causes.smooth_km(h, N, cell_km, M["reliefKm"], nbr)).astype(np.float32)
    shape = (6, N, N)
    wind_mean = 0.5 * (seasons[0] + seasons[1])
    fields = {
        "height": h, "sand": sand_m, "salt": salt, "flow": np.log10(np.maximum(A, 1)).astype(np.float32),
        "province": prov, "dune": dune, "rdp_dp": ratio, "bed": bed_index, "slope": slope_deg.astype(np.float32),
        # each season's wind, and the resultant drift (Fryberger's RDP as a vector: which way the sand goes)
        **{f"wind{k + 1}_{ax}": np.sum(w * v, axis=1).astype(np.float32) for k, w in enumerate(seasons) for ax, v in (("east", east), ("north", north))},
        "drift_east": np.sum(res * east, axis=1).astype(np.float32),
        "drift_north": np.sum(res * north, axis=1).astype(np.float32),
        "wind_east": np.sum(wind_mean * east, axis=1).astype(np.float32),
        "wind_north": np.sum(wind_mean * north, axis=1).astype(np.float32),
        "old_sea": sea.astype(np.uint8),
        "rock": bedded.astype(np.float32), "ranges": belt_mask.astype(np.float32), "basalt": basalt, "sea_depth": sea_depth, "relief": relief,
    }
    for k, v in fields.items():
        np.save(out / f"{k}.npy", v.reshape(shape))
    meta = {
        "what": "Tatooine's planet map, made by causes (scripts/houdini/world/planet/make_map.py)",
        "recipe": str(Path(args.recipe).as_posix()),
        "faceSamples": N, "radiusM": R, "medianCellKm": round(cell_km, 3),
        "layout": "each field (6, N, N): [face, j, i]; faces and (s, t) as src/astra/planet/cubeface.js; cell-centred, s = -1 + (2i + 1)/N, t = -1 + (2j + 1)/N; row 0 is t = -1",
        "latlon": "the site's (src/lib/land/flight/sphere.js): +Y north, longitude 0 at +X, 90 E at -Z",
        "units": {"height": "metres over the planet's datum", "sand": "metres of sand", "salt": "0..1", "flow": "log10 drained area, m2", "slope": "degrees", "wind_east": "m/s", "wind_north": "m/s", "rdp_dp": "resultant over total drift potential, 0..1", "wind1_east, wind1_north, wind2_east, wind2_north": "each season's wind, m/s", "drift_east, drift_north": "the resultant drift, (m/s)^3: the way the sand goes", "bed": "rock bed index, mod 64"},
        "province": names,
        "dune": {0: "none", 1: "barchan", 2: "transverse", 3: "linear", 4: "star"},
        "oldSeaLevelM": L0, "laterSeaLevelM": L1,
        "heightRangeM": [float(h.min()), float(h.max())],
        "shares": {names[k]: round(float((prov == k).mean()), 4) for k in names},
        "seconds": round(time.time() - T0, 1),
    }
    from manifest import manifest
    meta["manifest"] = manifest(args.recipe, out, ())
    (out / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    log("shares:", meta["shares"])
    log("done")


if __name__ == "__main__":
    main()
