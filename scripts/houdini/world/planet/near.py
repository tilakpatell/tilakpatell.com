"""The ground round the region at about 125 m: a window of the planet's cube face 0 at N = 65,536 samples a
face, made from the refined planet map by causes, with the land lane's region set in without a seam.

    python near.py <recipe planet.json> <refined map dir> <region dir> <out dir>

1. The window: near.tilesHalf tiles of near.tile samples each way from the tile under the region's centre,
   on face 0 at near.faceN (cell-centred, as cube.py). Every field of the refined map is read there,
   bilinear for amounts, nearest for kinds.
2. The relief a 2 km sample could not hold, by cause:
   - the wet past: a seed relief by province (near.seedM), then stream-power incision (causes.py) over
     near.incise.passes, draining to the window's edge and to the closed basins (they fill as flats);
   - the beds: where the map says bedded rock, the land is stepped into beds near.beds.thicknessM thick,
     cliffs a near.beds.cliffShare of each, so the incised valleys leave mesas, buttes and escarpments;
   - the dunes: Werner's slab model (1995) on a grid turned to the sand-moving wind (wind.json, toward
     near.dunes.towardDeg), at near.dunes.cellM, started from the map's depth of sand. Crests form across
     the wind with their steep faces downwind; thin sand makes barchans, thick sand ridges. The dunes'
     relief is added to the map's own height (its local mean kept), so the coarse map is not moved.
3. The region: inside its square the height is the region's (box-filtered to the window's sample), lifted
   by the refined map's datum; outside, the difference at the square's edge is carried out and faded over
   near.blendM, and the new relief fades in over the same margin, so both meet at the same height.
Writes (n, n) fields in the window, row 0 its south edge (t increasing north), column 0 its west edge, and
meta.json with the window's place on the face, the seam's numbers and the masks' units.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import causes  # noqa: E402
import cube  # noqa: E402
import noise  # noqa: E402
from refine import Region  # noqa: E402

T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def grid_nbr(n):
    """(n*n, 8) neighbours of a plain grid in cube.py's order (+s, -s, +t, -t, diagonals), -1 past the edge."""
    j, i = np.divmod(np.arange(n * n), n)
    out = np.empty((n * n, 8), np.int64)
    for k, (di, dj) in enumerate([(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)]):
        ii, jj = i + di, j + dj
        ok = (ii >= 0) & (ii < n) & (jj >= 0) & (jj < n)
        out[:, k] = np.where(ok, jj * n + ii, -1)
    return out


def sample_face(F, face, s, t, nearest=False):
    """Field F (6, N, N) read at face coordinates (s, t) of one face."""
    N = F.shape[1]
    x = (s + 1) * 0.5 * N - 0.5
    y = (t + 1) * 0.5 * N - 0.5
    if nearest:
        return F[face][np.clip(np.round(y).astype(np.int64), 0, N - 1), np.clip(np.round(x).astype(np.int64), 0, N - 1)]
    x0 = np.clip(np.floor(x).astype(np.int64), 0, N - 2)
    y0 = np.clip(np.floor(y).astype(np.int64), 0, N - 2)
    ax = np.clip(x - x0, 0, 1).astype(np.float32)
    ay = np.clip(y - y0, 0, 1).astype(np.float32)
    G = F[face]
    return (G[y0, x0] * (1 - ax) * (1 - ay) + G[y0, x0 + 1] * ax * (1 - ay)
            + G[y0 + 1, x0] * (1 - ax) * ay + G[y0 + 1, x0 + 1] * ax * ay).astype(np.float32)


@njit(cache=True)
def _shadow(h, i, j, slope, kmax):
    C = h.shape[1]
    for k in range(1, kmax + 1):
        if h[i, (j - k) % C] - h[i, j] >= k * slope:
            return True
    return False


@njit(cache=True)
def _slide_down(h, i, j, repose):
    R, C = h.shape
    while True:
        best = 0
        bi = i
        bj = j
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ni = (i + di) % R
            nj = (j + dj) % C
            d = h[i, j] - h[ni, nj]
            if d > repose and d > best:
                best = d
                bi = ni
                bj = nj
        if best == 0:
            return
        h[i, j] -= 1
        h[bi, bj] += 1
        i = bi
        j = bj


@njit(cache=True)
def _slide_up(h, i, j, repose):
    R, C = h.shape
    while True:
        best = 0
        bi = i
        bj = j
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ni = (i + di) % R
            nj = (j + dj) % C
            d = h[ni, nj] - h[i, j]
            if d > repose and d > best:
                best = d
                bi = ni
                bj = nj
        if best == 0:
            return
        h[bi, bj] -= 1
        h[i, j] += 1
        i = bi
        j = bj


@njit(cache=True)
def werner(h, events, L, ps, pns, slope, repose, kmax, seed):
    """Werner (1995): slabs picked at random, blown L cells downwind (+j) until they settle (always in a
    wind shadow, ps on sand, pns on bare ground), sliding down past the angle of repose. Periodic."""
    np.random.seed(seed)
    R, C = h.shape
    moved = 0
    for e in range(events):
        i = np.random.randint(R)
        j = np.random.randint(C)
        if h[i, j] == 0 or _shadow(h, i, j, slope, kmax):
            continue
        h[i, j] -= 1
        _slide_up(h, i, j, repose)
        jj = j
        for hop in range(4 * C):
            jj = (jj + L) % C
            if _shadow(h, i, jj, slope, kmax):
                break
            p = ps if h[i, jj] > 0 else pns
            if np.random.random() < p:
                break
        h[i, jj] += 1
        _slide_down(h, i, jj, repose)
        moved += 1
    return moved


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("map")
    ap.add_argument("region")
    ap.add_argument("out")
    a = ap.parse_args()
    recipe = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    Nr = recipe["near"]
    R = recipe["body"]["radiusKm"] * 1000.0
    seed = recipe["map"]["seed"]
    src = Path(a.map)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    pmeta = json.loads((src / "meta.json").read_text())

    # 1. the window ---------------------------------------------------------------------------
    NF, tile = Nr["faceN"], Nr["tile"]
    reg = recipe["region"]
    c = cube.dir_of_latlon(reg["centreLatDeg"], reg["centreLonDeg"])
    face, sc, tc = (np.asarray(v).item() for v in cube.face_of(c))
    assert face == 0, "the window is written for face 0"
    ic, jc = int((sc + 1) * 0.5 * NF), int((tc + 1) * 0.5 * NF)
    i0 = (ic // tile - Nr["tilesHalf"]) * tile
    j0 = (jc // tile - Nr["tilesHalf"]) * tile
    n = 2 * Nr["tilesHalf"] * tile
    cs = cube.centres(NF)
    S, T = np.meshgrid(cs[i0:i0 + n], cs[j0:j0 + n])
    d = cube.dirs_of(face, S, T).reshape(-1, 3)
    cell = R * (math.pi / 2) / NF
    log(f"window {n} x {n} on face {face} at i0 {i0}, j0 {j0} of {NF}: about {cell:.1f} m a sample, {n * cell / 1000:.0f} km a side")
    F = {}
    for k in ("height", "sand", "salt", "rock", "flow", "wind_east", "wind_north"):
        F[k] = sample_face(np.load(src / f"{k}.npy", mmap_mode="r"), face, S, T).reshape(-1)
    for k in ("province", "dune", "old_sea", "bed"):
        F[k] = sample_face(np.load(src / f"{k}.npy", mmap_mode="r"), face, S, T, nearest=True).reshape(-1)
    base = F["height"].copy()
    log("planet map read")

    nbr = grid_nbr(n)
    dist = np.empty(nbr.shape, np.float32)
    for k in range(8):
        m = np.where(nbr[:, k] >= 0, nbr[:, k], np.arange(n * n))
        dist[:, k] = np.arccos(np.clip(np.sum(d * d[m], axis=1), -1, 1)) * R
    dist[nbr < 0] = 1e30
    dxa = np.where(dist[:, 0] < 1e29, dist[:, 0], dist[:, 1])
    dya = np.where(dist[:, 2] < 1e29, dist[:, 2], dist[:, 3])
    area = (dxa.astype(np.float64) * dya)

    # 2a. the wet past ------------------------------------------------------------------------
    prov = F["province"]
    seed_amp = np.zeros(n * n, np.float32)
    for k, v in Nr["seedM"].items():
        seed_amp[prov == int(k)] = v
    seed_amp = causes.smooth(seed_amp, nbr, 6)
    wd = noise.warp(d, Nr["seedFreq"] * 0.25, 0.15 / Nr["seedFreq"], seed + 501)
    rel = seed_amp * (0.7 * noise.fbm(wd, Nr["seedFreq"], 5, seed + 503, 0.55) + 0.6 * (noise.ridged(wd, Nr["seedFreq"] * 0.6, 5, seed + 505, 0.55) - 0.3))
    h = (base + rel).astype(np.float32)
    I = Nr["incise"]
    edge = np.zeros(n * n, np.bool_)
    jj, ii = np.divmod(np.arange(n * n), n)
    edge[(ii == 0) | (jj == 0) | (ii == n - 1) | (jj == n - 1)] = True
    floor_rock = (h - I["maxCutM"]).astype(np.float32)
    for it in range(I["passes"]):
        hf = causes.fill(h, nbr, np.float32(1e-3), edge)
        A, rec, slope = causes.flow(hf, nbr, dist, area, edge)
        drec = np.where(rec >= 0, np.take_along_axis(dist, np.argmax(nbr == rec[:, None], axis=1)[:, None], 1)[:, 0], 1.0)
        h = causes.incise_step(h, hf, A, rec, drec.astype(np.float32), I["K"], I["m"], I["n"], I["dt"], floor_rock)
        log(f"incision pass {it + 1}: deepest cut {float((base + rel - h).max()):.0f} m")
    hf = causes.fill(h, nbr, np.float32(1e-3), edge)
    A, rec, _ = causes.flow(hf, nbr, dist, area, edge)
    # closed basins stay closed: their floors are the flats the map's pans and old sea say they are
    lake = (hf - h) > I["lakeM"]
    h = np.where(lake, hf - I["lakeM"], h).astype(np.float32)

    # 2b. the beds ----------------------------------------------------------------------------
    B = Nr["beds"]
    bedded = np.clip((F["rock"] - 0.3) / 0.4, 0, 1) * (1 - F["old_sea"])
    tw = h + B["tiltM"] * noise.fbm(d, Nr["seedFreq"] * 0.05, 3, seed + 511)
    Tk = B["thicknessM"]
    kk = np.floor(tw / Tk)
    stepped = (kk + ss(1 - B["cliffShare"], 1.0, tw / Tk - kk)) * Tk - (tw - h)
    h = (h * (1 - bedded) + stepped * bedded).astype(np.float32)
    log(f"beds: {Tk} m, {(bedded > 0.5).mean() * 100:.0f}% of the window bedded")

    # 2c. the dunes ---------------------------------------------------------------------------
    D = Nr["dunes"]
    e_, n_ = cube.east_north(c[None, :])
    di_ = (cube.dirs_of(face, np.array([sc + 1.0 / NF]), np.array([tc])) - cube.dirs_of(face, np.array([sc - 1.0 / NF]), np.array([tc])))[0]
    bear_i = math.degrees(math.atan2(float(di_ @ e_[0]), float(di_ @ n_[0])))  # compass bearing of +i
    # window metres, x along +i, y along +j (to within the face's stretch, a few parts in a thousand)
    X = (ii - n / 2 + 0.5) * cell
    Y = (jj - n / 2 + 0.5) * cell
    # unit downwind in (x along +i, y along +j); +j is +i turned 90 degrees anticlockwise (north of east)
    th = math.radians(D["towardDeg"] - bear_i)
    wx, wy = math.cos(th), -math.sin(th)
    cw = D["cellM"]
    m = int(math.ceil(n * cell * math.sqrt(2) / cw / 16) * 16)
    # the Werner grid: rows across the wind, columns downwind
    gr, gc = np.meshgrid(np.arange(m), np.arange(m), indexing="ij")
    u = (gc - m / 2 + 0.5) * cw  # downwind
    v = (gr - m / 2 + 0.5) * cw  # across (to the left of the wind)
    gx = u * wx - v * wy
    gy = u * wy + v * wx
    pi_ = np.round(gx / cell + n / 2 - 0.5).astype(np.int64)
    pj_ = np.round(gy / cell + n / 2 - 0.5).astype(np.int64)
    inwin = (pi_ >= 0) & (pi_ < n) & (pj_ >= 0) & (pj_ < n)
    sand_w = np.where(inwin, F["sand"][np.clip(pj_, 0, n - 1) * n + np.clip(pi_, 0, n - 1)], 0.0)
    rng = np.random.default_rng(seed + 521)
    slabs = np.floor(sand_w / D["slabM"] + rng.random(sand_w.shape)).astype(np.int32)
    slope = cw * math.tan(math.radians(D["shadowDeg"])) / D["slabM"]
    repose = int(cw * math.tan(math.radians(D["reposeDeg"])) / D["slabM"])
    kmax = int(min(m, D["shadowReachCells"]))
    total = int(D["eventsPerCell"] * m * m)
    log(f"dunes: Werner grid {m} x {m} at {cw} m, slabs {D['slabM']} m, mean {slabs.mean():.1f} slabs; shadow {slope:.1f} slabs a cell, repose {repose}; {total:,} events; wind toward {D['towardDeg']} (+i bears {bear_i:.1f})")
    werner(slabs[:64, :64].copy(), 1000, D["hopCells"], D["ps"], D["pns"], slope, repose, kmax, seed)
    t1 = time.time()
    done = 0
    chunk = max(total // 10, 1)
    while done < total:
        werner(slabs, min(chunk, total - done), D["hopCells"], D["ps"], D["pns"], slope, repose, kmax, seed + 1 + done // chunk)
        done += chunk
        log(f"  {done / total * 100:3.0f}%  ({time.time() - t1:.0f} s)")
    thick = slabs.astype(np.float32) * D["slabM"]
    # wavelength of the crests, along the wind: the first peak of the autocorrelation
    sel = thick[m // 4: 3 * m // 4]
    fz = np.fft.rfft(sel - sel.mean(axis=1, keepdims=True), axis=1)
    ac = np.fft.irfft((fz * np.conj(fz)).mean(axis=0))
    k1 = int(np.argmax(ac[3: m // 4])) + 3
    log(f"dunes done: crest spacing about {k1 * cw / 1000:.2f} km, highest {thick.max():.0f} m of sand")
    # back to the window: bilinear in the Werner grid (periodic)
    fu = (X * wx + Y * wy) / cw + m / 2 - 0.5
    fv = (-X * wy + Y * wx) / cw + m / 2 - 0.5
    u0 = np.floor(fu).astype(np.int64)
    v0 = np.floor(fv).astype(np.int64)
    au = (fu - u0).astype(np.float32)
    av = (fv - v0).astype(np.float32)
    def at(r, cc):
        return thick[np.mod(r, m), np.mod(cc, m)]
    dune_t = (at(v0, u0) * (1 - au) * (1 - av) + at(v0, u0 + 1) * au * (1 - av)
              + at(v0 + 1, u0) * (1 - au) * av + at(v0 + 1, u0 + 1) * au * av).astype(np.float32)
    dune_rel = dune_t - causes.smooth(dune_t, nbr, int(D["meanCells"]))
    sand_cover = ss(D["coverFromM"], D["coverToM"], dune_t)
    h = (h + dune_rel * ss(0.5, 3.0, F["sand"])).astype(np.float32)

    # 3. the region ---------------------------------------------------------------------------
    Rg = Region(a.region)
    datum = pmeta["region"]["datumM"]
    en, nn = cube.east_north(c[None, :])
    ang = np.arccos(np.clip(d @ c, -1, 1))
    tx, tz = d @ en[0], d @ nn[0]
    tl = np.maximum(np.hypot(tx, tz), 1e-15)
    x, z = ang * R * tx / tl, ang * R * tz / tl
    half = Rg.size / 2
    cheb = np.maximum(np.abs(x), np.abs(z))
    inside = cheb < half
    rh = (Rg.height(x[inside], z[inside], cell) + datum).astype(np.float32)
    from scipy.spatial import cKDTree
    rim = inside & (cheb > half - 2 * cell)
    corr_rim = rh[rim[inside]] - base[rim]
    tree = cKDTree(np.c_[x[rim], z[rim]])
    o = ~inside
    dd, jx = tree.query(np.c_[x[o], z[o]], k=8)
    w = 1.0 / np.maximum(dd, 1.0) ** 2
    corr = (corr_rim[jx] * w).sum(1) / w.sum(1)
    gap = cheb[o] - half
    fade = ss(0.0, Nr["blendM"], gap)
    newrel = h[o] - base[o]
    h_out = base[o] + corr * (1 - fade) + newrel * fade
    h[o] = h_out
    h[inside] = rh
    # and at the window's own edge the new relief fades out again, so the window meets the planet's
    # 2 km map (drawn beyond it) at the map's height
    wedge = ss(0.0, Nr["edgeFadeM"], np.minimum(np.minimum(ii, n - 1 - ii), np.minimum(jj, n - 1 - jj)) * cell)
    h = (base + (h - base) * wedge).astype(np.float32)
    dune_rel = dune_rel * wedge
    # the seam: the outermost ring of the region against the first ring outside
    ring_in = inside & (cheb > half - cell)
    ring_out = o & (cheb < half + cell)
    t_in = cKDTree(np.c_[x[ring_in], z[ring_in]])
    dq, jq = t_in.query(np.c_[x[ring_out], z[ring_out]])
    step = np.abs(h[ring_out] - h[ring_in][jq])
    # the slope's own step between two neighbours, for comparison: the median over the window
    g_all = np.abs(h[nbr[:, 0].clip(0)] - h)
    seam = {"datumM": datum, "regionSamples": int(inside.sum()), "blendM": Nr["blendM"],
            "stepAcrossEdgeM": {"median": round(float(np.median(step)), 2), "p95": round(float(np.percentile(step, 95)), 2), "max": round(float(step.max()), 2)},
            "stepBetweenNeighboursElsewhereM": {"median": round(float(np.median(g_all)), 2), "p95": round(float(np.percentile(g_all, 95)), 2)}}
    log("region set in:", seam)

    # 4. the masks ----------------------------------------------------------------------------
    hf = causes.fill(h, nbr, np.float32(1e-3), edge)
    A, rec, _ = causes.flow(hf, nbr, dist, area, edge)
    gx = (h[nbr[:, 0].clip(0)] - h[nbr[:, 1].clip(0)]) / (dist[:, 0] + np.where(dist[:, 1] < 1e29, dist[:, 1], dist[:, 0]))
    gy = (h[nbr[:, 2].clip(0)] - h[nbr[:, 3].clip(0)]) / (dist[:, 2] + np.where(dist[:, 3] < 1e29, dist[:, 3], dist[:, 2]))
    slope_deg = np.degrees(np.arctan(np.hypot(gx, gy))).astype(np.float32)
    salt = F["salt"].copy()
    salt[inside] = Rg.mean(Rg.salt, x[inside], z[inside], cell)
    sand_m = np.where(F["sand"] > 0.5, dune_t, F["sand"]).astype(np.float32)
    sand_m[inside] = Rg.mean(Rg.sand, x[inside], z[inside], cell)
    cover = np.clip(np.where(inside, ss(0.0, 1.0, sand_m), sand_cover * ss(0.5, 3.0, F["sand"])), 0, 1)
    pr = prov.copy()
    cls_to_prov = {int(k): v for k, v in recipe["refine"]["regionClassToProvince"].items()}
    rc = Rg.nearest(Rg.cls, x[inside], z[inside])
    pr[inside] = np.array([cls_to_prov.get(int(v), 1) for v in rc], np.uint8)
    rock = np.clip(np.maximum(bedded * (1 - cover), ss(25, 40, slope_deg)), 0, 1) * (1 - salt)
    rock[inside] = np.clip(Rg.mean(Rg.cls == 3, x[inside], z[inside], cell) + Rg.mean(Rg.cls == 4, x[inside], z[inside], cell), 0, 1)
    gravel = np.clip(1 - rock - cover - salt, 0, 1) * np.isin(pr, (1, 6, 7)).astype(np.float32)
    dunes = np.where(cover > 0.2, np.clip(dune_rel, -200, 200), 0).astype(np.float32)
    dunes[inside] = 0
    wind_e, wind_n = F["wind_east"].copy(), F["wind_north"].copy()
    wr = recipe["near"]["regionWind"]
    b = math.radians(wr["towardDeg"])
    fade_w = ss(0, Nr["blendM"] * 3, np.maximum(cheb - half, 0))
    wind_e = (wind_e * fade_w + wr["speedMS"] * math.sin(b) * (1 - fade_w)).astype(np.float32)
    wind_n = (wind_n * fade_w + wr["speedMS"] * math.cos(b) * (1 - fade_w)).astype(np.float32)
    fields = {"height": h, "sand": sand_m, "sand_cover": cover.astype(np.float32), "salt": salt.astype(np.float32),
              "rock": rock.astype(np.float32), "gravel": gravel.astype(np.float32), "dunes": dunes,
              "wind_east": wind_e, "wind_north": wind_n, "flow": np.log10(np.maximum(A, 1)).astype(np.float32),
              "slope": slope_deg, "province": pr.astype(np.uint8)}
    for k, v in fields.items():
        np.save(out / f"{k}.npy", v.reshape(n, n))
    meta = {
        "what": "the ground round the region at about 125 m, a window of cube face 0 (scripts/houdini/world/planet/near.py)",
        "recipe": str(Path(a.recipe).as_posix()), "from": str(src.as_posix()), "region": str(Path(a.region).as_posix()),
        "face": face, "faceSamples": NF, "i0": i0, "j0": j0, "size": n, "tile": tile, "cellM": round(cell, 2), "radiusM": R,
        "layout": "each field (n, n): [j - j0, i - i0] of face 0 at faceSamples (cube.py: cell-centred, s = -1 + (2i + 1)/N); row 0 is the window's t-low (south) edge, column 0 its s-low (west) edge",
        "units": {"height": "metres over the planet's datum (the refined map's)", "sand": "metres of sand", "sand_cover": "0..1", "salt": "0..1",
                  "rock": "0..1 bare rock", "gravel": "0..1 reg and gravel", "dunes": "metres of dune relief over its local mean", "wind_east": "m/s", "wind_north": "m/s",
                  "flow": "log10 drained area, m2", "slope": "degrees", "province": "as the planet map's meta"},
        "province": pmeta["province"],
        "dunes": {"model": "Werner 1995 slab model", "gridM": D["cellM"], "towardDeg": D["towardDeg"], "crestSpacingKm": round(k1 * cw / 1000, 2), "maxSandM": float(thick.max())},
        "seam": seam,
        "heightRangeM": [float(h.min()), float(h.max())],
        "seconds": round(time.time() - T0, 1),
    }
    from manifest import manifest
    meta["manifest"] = manifest(a.recipe, out, (a.map, a.region))
    (out / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    log("done")


if __name__ == "__main__":
    main()
