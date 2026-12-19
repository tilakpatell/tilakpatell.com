"""The planet's map, made by coupled geomorphology causes: python make_map.py <recipe planet.json> <out dir> [--n 1024]

Upgraded order (spec s5.2: stratigraphic beds FIRST, periodic terrace hack DELETED, relief smoothing STRIPPED):
  1. old crust: broad swells and basins, named basins/uplands, tectonic mountain belts, volcanic fields;
  2. dipping stratigraphic column FIRST: bed-normal coordinate p = z cos(dip) + q(x,y) on gentle plateau dip (1-2 deg)
     and steep range dip (40-60 deg), with 10-30x K(p) and weathering contrasts (Forte 2016);
  3. coupled fluvial + tectonic + hillslope evolution:
     uplift U(x,y) -> Priority-Flood+eps (playas) -> stochastic D8 -> Ac = Ac0*Kr^-1.5 ->
     Braun-Willett implicit SPL with K(p) -> capacity-limited sediment routing (fans) ->
     weathering exp(-T/h*) -> stratigraphic rock failure W(p) -> Jacobi talus relaxation (32-36 deg);
  4. drying: salt pans in closed basins (Priority-Flood+eps);
  5. winds: two dry-world seasons steered by climate-smoothed terrain slope (smooth_km kept ONLY for wind/climate);
  6. aeolian sand transport with topographic shear (1+tau'), 15-deg lee shadows and yardang bedrock abrasion;
  7. provinces + outputs B (bedrock), T (cover), fl (fluvial share), age (exposure clock), A (drained area), p (bed coord).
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
    """Normalised ellipse distance of every direction from an area's centre (1 on its edge)."""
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
    p = dirs - np.outer(dirs @ nrm, nrm)
    p /= np.maximum(np.linalg.norm(p, axis=1, keepdims=True), 1e-12)
    span = math.acos(np.clip(a @ b, -1, 1))
    ta = np.arccos(np.clip(p @ a, -1, 1))
    tb = np.arccos(np.clip(p @ b, -1, 1))
    inside = (ta <= span + 1e-9) & (tb <= span + 1e-9)
    da = np.arccos(np.clip(dirs @ a, -1, 1))
    db = np.arccos(np.clip(dirs @ b, -1, 1))
    return np.where(inside, off, np.minimum(da, db)).astype(np.float32)


def _column_from_recipe(M):
    """Build stratigraphic Column from recipe map.beds.column or canonical TAMERZA_BEDS."""
    Bd = M.get("beds", {})
    raw = Bd.get("column")
    if raw:
        beds = [tuple(b) for b in raw]
    else:
        beds = causes.TAMERZA_BEDS
    return causes.Column(beds, dip_deg=float(Bd.get("plateauDipDeg", 1.5)), dip_az_deg=float(Bd.get("dipAzDeg", 100.0)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("out")
    ap.add_argument("--n", type=int, default=1024)
    ap.add_argument("--steps", type=int, default=None, help="override coupled SPL+talus evolution steps")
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
    rev = causes.reverse_slots(nbr)
    e = causes.tangents(df, nbr)
    dist = np.empty(nbr.shape, dtype=np.float32)
    for k in range(8):
        m = np.where(nbr[:, k] >= 0, nbr[:, k], np.arange(len(nbr)))
        dist[:, k] = np.arccos(np.clip(np.sum(d * d[m], axis=1), -1, 1)) * R
    dist[nbr < 0] = 1e30
    area = (0.5 * (dist[:, 0] + dist[:, 1]) * 0.5 * (dist[:, 2] + dist[:, 3])).astype(np.float64)
    cell_km = float(np.median(dist[:, 0])) / 1000.0
    log(f"cells: median {cell_km:.2f} km; area sum / sphere = {area.sum() / (4 * math.pi * R * R):.4f}")
    places = place_index(recipe)

    # 1. the old crust (NO smooth/smooth_km applied to relief) --------------------------------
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
        u = u * (1 + s.get("ragged", 0.25) * noise.fbm(wd, 40.0, 4, seed + 17 + len(s["place"])))
        prof = 1 - smoothstep(s.get("inner", 0.55), s.get("outer", 1.25), u)
        h += s["deltaM"] * prof
        if s.get("sandM"):
            ergs.append((s["sandM"], (1 - smoothstep(s.get("sandInner", 0.9), 1.0, u)).astype(np.float32)))
        if "sandMaxM" in s:
            caps.append((s["sandMaxM"], (1 - smoothstep(s.get("capInner", 0.8), 1.1, u)).astype(np.float32)))
        if s.get("salt"):
            pans_at.append((1 - smoothstep(s.get("saltInner", 0.6), 0.85, u)).astype(np.float32))
        if s["deltaM"] > 0:
            up_mask = np.maximum(up_mask, prof)
    V = M["volcanic"]
    rng = np.random.default_rng(seed + 61)
    basalt = np.zeros(len(d), dtype=np.float32)
    for idx_v in range(V["count"]):
        vz = rng.uniform(-1, 1)
        va = rng.uniform(0, 2 * np.pi)
        vc = np.array([math.sqrt(1 - vz * vz) * math.cos(va), vz, math.sqrt(1 - vz * vz) * math.sin(va)])
        rad = rng.uniform(*V["radiusKm"]) * 1000.0 / R
        ang = np.arccos(np.clip(df @ vc.astype(np.float32), -1, 1))
        u = ang / rad * (1 + 0.45 * noise.fbm(wd, 25.0, 4, seed + 67 + idx_v))
        shield = np.clip(1 - u, 0, 1)
        h += V["heightM"] * shield ** 1.5 + V["coneM"] * np.exp(-(u / V["coneWidth"]) ** 2)
        basalt = np.maximum(basalt, ss_np(0.0, 0.25, 1 - u))
    Dz = M["dissect"]
    lo_q, hi_q = np.quantile(h, Dz["highFrom"]), np.quantile(h, Dz["highTo"])
    upl = np.clip(up_mask + belt_mask + smoothstep(lo_q, hi_q, h), 0, 1)
    octs = max(1, int(math.log2(R / 1000.0 / Dz["freq"] / (2 * cell_km))) + 1)
    dz = noise.fbm(wd, Dz["freq"], octs, seed + 41, Dz["gain"]) \
        + Dz["ridgedShare"] * (noise.ridged(wd, Dz["freq"] * 1.5, octs, seed + 43, Dz["gain"]) - 0.3)
    h += (Dz["lowlandM"] + (Dz["uplandM"] - Dz["lowlandM"]) * upl) * dz
    h /= recipe["body"]["gravityG"]
    log(f"crust: {h.min():.0f} .. {h.max():.0f} m; basalt {(basalt > 0.5).mean() * 100:.2f}%")

    # Old sea datum (sedimentation without relief box-blurring)
    S = M["sea"]
    L0 = float(np.quantile(h, S["pastShare"]))
    L1 = float(np.quantile(h, S["laterShare"]))
    sea = h < L0
    depth = np.where(sea, L0 - h, 0.0)
    sea_depth = depth.astype(np.float32)
    h = np.where(sea, L0 - depth * S["floorKeep"], h)
    for lev, wM in ((L0, S["benchM"]), (L1, S["benchM"] * 0.7)):
        band = np.exp(-((h - lev) / wM) ** 2)
        h = h + band * (lev + 0.15 * wM - h) * S["benchPull"]
    log(f"old sea: level {L0:.0f} m (later {L1:.0f} m), {sea.mean() * 100:.1f}% of the planet")

    # 2. dipping stratigraphic column FIRST (before rivers; periodic terrace hack DELETED) ----
    Bd = M["beds"]
    col = _column_from_recipe(M)
    e_c, cot_c, Kt_c, Wmt_c, colt_c, Wt_c, P_c, Wtot_c, dz_c, cd_c = col.arrays()
    high = smoothstep(np.quantile(h, Bd["aboveShare"]) - 100.0, np.quantile(h, Bd["aboveShare"]) + 100.0, h)
    bedded = np.clip(up_mask * Bd["inUplands"] + high * Bd["elsewhere"] * (1.0 - belt_mask), 0.0, 1.0)
    bedded *= (~sea)
    # Dipping column shift Q(x,y): gentle 1-2 deg dip on plateaus, steep 40-60 deg dip in ranges
    dip_plat = math.radians(float(Bd.get("plateauDipDeg", 1.5)))
    dip_rng = math.radians(float(Bd.get("rangeDipDeg", 50.0)))
    # Project sphere coords along slow tectonic strike for smooth continuous Q across cube edges
    dip_axis = np.array([math.cos(math.radians(float(Bd.get("dipAzDeg", 100.0)))), 0.18,
                         math.sin(math.radians(float(Bd.get("dipAzDeg", 100.0))))], dtype=np.float64)
    dip_axis /= np.linalg.norm(dip_axis)
    proj_m = (d @ dip_axis) * R
    tilt_warp = float(Bd.get("tiltM", 150.0)) * noise.fbm(wd, 3.0, 3, seed + 23).astype(np.float64)
    # Effective dip factor: continuous blend from plateau dip to range dip
    eff_sin = np.sin(dip_plat) * (1.0 - belt_mask) + np.sin(dip_rng) * belt_mask
    Q_bed = (-proj_m * eff_sin * 0.015 + tilt_warp).astype(np.float64)

    # 3. coupled uplift + Braun-Willett implicit SPL(K(p)) + sediment + failure + talus + weather
    W = M["rivers"]
    n_steps = int(args.steps if args.steps is not None else W.get("steps", W.get("passes", 60)))
    K0 = float(W.get("K0", W.get("K", 2.0e-5)))
    m_exp = float(W.get("m", 0.5))
    dt = float(W.get("dt", 500.0))
    Ac0 = float(W.get("Ac0", 300.0))
    kc = float(W.get("kc", 0.015))
    smax = float(W.get("smax", 0.08))
    w0 = float(W.get("w0", 4e-5))
    hstar = float(W.get("hstar", 0.5))
    fail_rate = float(W.get("failRate", 0.35))
    jit = float(W.get("jit", 0.35))
    talus_passes = int(W.get("talusPasses", 4))
    uplift_rate = float(W.get("upliftMPerYr", 1.5e-4))

    B_rock = h.astype(np.float64).copy()
    T_cov = np.zeros(len(d), dtype=np.float64)
    fl_share = np.zeros(len(d), dtype=np.float64)
    age_yr = np.zeros(len(d), dtype=np.float64)
    U_field = uplift_rate * (0.35 * up_mask + 1.2 * belt_mask).astype(np.float64)
    U_field[sea] = 0.0
    tanR = np.tan(np.radians(rng.uniform(32.0, 36.0, len(d)))).astype(np.float64)
    floor_rock = np.where(sea, B_rock, B_rock - float(W.get("maxCutM", 600.0))).astype(np.float64)
    A = area.copy()
    dist64 = dist.astype(np.float64)

    log(f"coupled evolution: {n_steps} steps, K0={K0:.2e}, dt={dt:.1f} yr, beds P={P_c:.1f} m")
    for step_i in range(n_steps):
        B_rock += U_field * dt
        age_yr += dt
        h_cur = B_rock + T_cov
        hf = causes.fill(h_cur.astype(np.float32), nbr, np.float32(1e-3), sea).astype(np.float64)
        lake = np.maximum(hf - h_cur, 0.0)
        T_cov += lake
        fl_share = np.where(lake > 1e-3, 1.0, fl_share)
        rec, _ = causes.receivers(hf.astype(np.float32), nbr, dist, sea, jit)
        order = np.argsort(-hf, kind="stable")
        A = causes.accumulate(order, rec, area)
        drec = np.where(rec >= 0, np.take_along_axis(dist64, np.argmax(nbr == rec[:, None], axis=1)[:, None], 1)[:, 0], 1.0)
        Kr, p_coord = causes.lith_fields_graph(B_rock, Q_bed, e_c, Kt_c, P_c, dz_c, cd_c)
        # Channel-head threshold Ac = Ac0 * Kr^-1.5 (Montgomery & Dietrich 1988)
        Ac = Ac0 * np.maximum(Kr, 1e-3) ** -1.5
        gate = np.clip((A - Ac) / np.maximum(Ac, 1.0), 0.0, 1.0)
        K_eff = np.where(T_cov > 0.5, K0 * 6.0, K0 * Kr) * gate
        hn = causes.spl_implicit_graph(hf, order, rec, drec, A, K_eff, m_exp, dt, floor_rock)
        E = np.maximum(hf - hn, 0.0)
        dep = causes.route_sediment_graph(hn, E, order, rec, drec, A, kc, smax, area, sea)
        fromT = np.minimum(E, T_cov)
        T_cov -= fromT
        B_rock -= (E - fromT)
        tn = T_cov + dep
        fl_share = np.where(tn > 1e-9, (T_cov * fl_share + dep) / np.maximum(tn, 1e-9), fl_share)
        T_cov = tn
        # Weathering -> regolith
        wv = causes.weather_graph(B_rock, T_cov, Q_bed, e_c, Wmt_c, P_c, dz_c, cd_c, w0, hstar, dt)
        B_rock -= wv
        fl_share = np.where(T_cov + wv > 1e-9, T_cov * fl_share / np.maximum(T_cov + wv, 1e-9), fl_share)
        T_cov += wv * 1.2
        # Stratigraphic rock failure -> talus + age reset
        flr = causes.rock_failure_graph(B_rock, T_cov, Q_bed, nbr, dist64, e_c, Wt_c, P_c, Wtot_c, dz_c, cd_c, fail_rate, age_yr)
        B_rock -= flr
        fl_share = np.where(T_cov + flr > 1e-9, T_cov * fl_share / np.maximum(T_cov + flr, 1e-9), fl_share)
        T_cov += flr * 1.3
        # Jacobi talus relaxation
        for _ in range(talus_passes):
            T_cov, fl_share = causes.talus_relax_graph(B_rock, T_cov, fl_share, tanR, nbr, rev, dist64, 0.5, sea)
        T_cov[sea] = 0.0

    # Final drainage & bed coordinate
    h = (B_rock + T_cov).astype(np.float32)
    hf = causes.fill(h, nbr, np.float32(1e-3), sea)
    A, rec, slope = causes.flow(hf, nbr, dist, area, sea)
    _, p_coord = causes.lith_fields_graph(B_rock, Q_bed, e_c, Kt_c, P_c, dz_c, cd_c)
    bed_index = np.mod(np.floor(p_coord / max(P_c / len(col.beds), 1.0)), 64).astype(np.uint8)
    log(f"coupled rivers+beds: largest basin {A.max() / 1e6:,.0f} km2, mean T {T_cov.mean():.2f} m")

    # 4. the drying: salt pans in the lowest closed basins ------------------------------------
    P = M["pans"]
    hf = causes.fill(h, nbr, np.float32(0.0), np.zeros(len(h), np.bool_))
    D = (hf - h).astype(np.float32)
    Dmax = causes.dilate_max(D, nbr, max(1, int(P["reachKm"] / cell_km)))
    pan = (D > P["minDepthM"]) & (D > Dmax - P["panDepthM"]) & (Dmax > P["basinDepthM"])
    level = hf - Dmax + P["panDepthM"] * 0.2
    h = np.where(pan, np.minimum(h, level) - P["belowM"], h).astype(np.float32)
    B_rock = np.minimum(B_rock, h.astype(np.float64))
    T_cov = np.maximum(h.astype(np.float64) - B_rock, 0.0)
    salt = causes.smooth(pan.astype(np.float32), nbr, 2)
    log(f"pans: {pan.mean() * 100:.2f}% of the planet")

    # 5. the winds (smooth_km used ONLY for climate/wind steering, NOT relief) ----------------
    Wi = M["wind"]
    hs_wind = causes.smooth_km(h, N, cell_km, Wi["smoothKm"], nbr)
    g = causes.grad(hs_wind, nbr, dist, e)
    seasons = []
    for shift in (Wi["seasonShiftDeg"], -Wi["seasonShiftDeg"]):
        belts = {k: v for k, v in Wi["belts"].items() if not k.endswith("Why")}
        w = causes.winds(d, east, north, lat - shift, g, belts, Wi["steer"])
        wu = Wi["waveMS"] * noise.fbm(df, Wi["waveFreq"], 3, seed + 41 + int(shift * 10))
        wv = Wi["waveMS"] * noise.fbm(df, Wi["waveFreq"], 3, seed + 43 + int(shift * 10))
        w = (w + east * wu[:, None] + north * wv[:, None]).astype(np.float32)
        seasons.append(w)
    log("winds: two seasons")

    # 6. the sand (topographic shear 1+tau', 15-deg lee shadow, yardang abrasion) -------------
    Sd = M["sand"]
    lowness = np.clip((causes.smooth_km(h, N, cell_km, Sd["basinKm"], nbr) - h) / Sd["basinM"], 0, 1)
    supply = (sea * Sd["fromSeaFloor"] + (np.log10(np.maximum(A, 1)) > Sd["riverLog10"]) * Sd["fromRivers"]).astype(np.float32)
    supply = causes.smooth(supply, nbr, 2) * (1 - salt)
    wts = [causes.route_weights(w, e, nbr, Sd["spread"]) for w in seasons]
    speed = [np.linalg.norm(w, axis=1) for w in seasons]
    cap = [(Sd["capacity"] * np.maximum(s - Sd["thresholdMS"], 0) ** 3 * (1 - Sd["trap"] * lowness)).astype(np.float32) for s in speed]
    tan_sh = np.float32(math.tan(math.radians(15.0)))
    tau_sh = [causes.sphere_wind_shear_shadow(h, w, nbr, dist, e, tan_sh) for w in seasons]
    erod_yardang = (np.clip(0.5 + 0.5 * noise.fbm(wd, 65.0, 3, seed + 91), 0.1, 1.5) * (1.0 - belt_mask)).astype(np.float32)
    cab = float(Sd.get("yardangCab", 0.002))
    B_sand = supply.copy()
    Q_sand = np.zeros_like(B_sand)
    hops = int(Sd["travelKm"] / cell_km)
    for it in range(hops):
        sidx = (it // Sd["hopsASeason"]) % 2
        tm, sh = tau_sh[sidx]
        Q_sand = causes.sand_step(B_sand, Q_sand, cap[sidx], wts[sidx], nbr, rev, np.float32(Sd["rate"]),
                                  tm, sh, B_rock, erod_yardang, cab)
    B_sand += Q_sand
    h = (B_rock + T_cov).astype(np.float32)
    sand_m = (B_sand / max(supply.mean(), 1e-9) * Sd["meanDepthM"]).astype(np.float32)
    face = np.arange(len(sand_m)) // (N * N)
    seam = np.any((nbr >= 0) & (nbr // (N * N) != face[:, None]), axis=1)
    si = np.nonzero(seam)[0]
    nb = nbr[si]
    vals = np.where(nb >= 0, sand_m[np.maximum(nb, 0)], np.nan)
    med = np.nanmedian(vals, axis=1).astype(np.float32)
    sand_m[si] = np.minimum(sand_m[si], med)
    sheet = causes.smooth_km(sand_m, N, cell_km, Sd["sheetKm"], nbr)
    sand_m = np.maximum(sand_m, Sd["sheetShare"] * sheet).astype(np.float32)
    for cap_m, prof in caps:
        sand_m = (sand_m * (1 - prof) + np.minimum(sand_m, cap_m) * prof).astype(np.float32)
    for prof in pans_at:
        salt = np.maximum(salt, prof).astype(np.float32)
        sand_m = (sand_m * (1 - prof)).astype(np.float32)
    for sm, prof in ergs:
        sand_m = np.maximum(sand_m, sm * prof * (1 - salt)).astype(np.float32)
    dp = sum(np.maximum(s - Sd["thresholdMS"], 0) ** 3 for s in speed)
    res = sum(w * (np.maximum(s - Sd["thresholdMS"], 0) ** 2 / np.maximum(s, 1e-6))[:, None] for w, s in zip(seasons, speed))
    rdp = np.linalg.norm(res, axis=1)
    ratio = np.where(dp > 0, rdp / np.maximum(dp, 1e-9), 1).astype(np.float32)
    log(f"sand: {hops} hops; covered (> {Sd['seaM']} m): {(sand_m > Sd['seaM']).mean() * 100:.1f}%")

    # 7. the provinces + write out B, T, fl, age, A, p ----------------------------------------
    slope_deg = np.degrees(np.arctan(np.linalg.norm(causes.grad(h, nbr, dist, e), axis=1)))
    prov = np.full(len(d), 1, np.uint8)
    prov[sea & (sand_m <= Sd["seaM"])] = 7
    prov[(bedded > 0.5)] = 3
    bmask = bedded > 0.5
    steep = float(np.quantile(slope_deg[bmask], 1 - M["badlandsShare"])) if bmask.any() else np.inf
    prov[bmask & (slope_deg > steep)] = 6
    prov[(belt_mask > 0.35) & (h > L0 + M["mountainAboveSeaM"])] = 4
    prov[sand_m > Sd["seaM"]] = 2
    prov[(salt > 0.5) & (sand_m < 2 * Sd["seaM"])] = 5
    names = {1: "reg", 2: "sand sea", 3: "bedded rock", 4: "mountains", 5: "salt pan", 6: "escarpment and badlands", 7: "old sea floor"}

    dune = np.zeros(len(d), np.uint8)
    ds = sand_m > Sd["seaM"]
    thin = sand_m < Sd["barchanBelowM"]
    dune[ds & (ratio > 0.8) & thin] = 1
    dune[ds & (ratio > 0.8) & ~thin] = 2
    dune[ds & (ratio <= 0.8) & (ratio > 0.3)] = 3
    dune[ds & (ratio <= 0.3)] = 4

    relief = (h - causes.smooth_km(h, N, cell_km, M["reliefKm"], nbr)).astype(np.float32)
    shape = (6, N, N)
    wind_mean = 0.5 * (seasons[0] + seasons[1])
    fields = {
        "height": h, "B": B_rock.astype(np.float32), "T": T_cov.astype(np.float32),
        "fl": fl_share.astype(np.float32), "age": age_yr.astype(np.float32),
        "A": A.astype(np.float32), "p": p_coord.astype(np.float32),
        "sand": sand_m, "salt": salt, "flow": np.log10(np.maximum(A, 1)).astype(np.float32),
        "province": prov, "dune": dune, "rdp_dp": ratio, "bed": bed_index, "slope": slope_deg.astype(np.float32),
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
        "what": "Tatooine's planet map, made by coupled geomorphology causes (scripts/houdini/world/planet/make_map.py)",
        "recipe": str(Path(args.recipe).as_posix()),
        "faceSamples": N, "radiusM": R, "medianCellKm": round(cell_km, 3),
        "layout": "each field (6, N, N): [face, j, i]; cell-centred",
        "province": names,
        "dune": {0: "none", 1: "barchan", 2: "transverse", 3: "linear", 4: "star"},
        "oldSeaLevelM": L0, "laterSeaLevelM": L1,
        "heightRangeM": [float(h.min()), float(h.max())],
        "shares": {names[k]: round(float((prov == k).mean()), 4) for k in names},
        "geomorphFields": ["B", "T", "fl", "age", "A", "p"],
        "seconds": round(time.time() - T0, 1),
    }
    from manifest import manifest
    meta["manifest"] = manifest(args.recipe, out, ())
    (out / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    log("shares:", meta["shares"])
    log("done")


if __name__ == "__main__":
    main()
