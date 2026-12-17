"""Blown sand as grains: the streamers of saltating sand a camera sees, at one instant.

  python scripts/houdini/world/sky/streamers.py --recipe scripts/houdini/world/recipes/tatooine/sky.json \
      --master C:/Users/tilak/tatooine-master --camera renders/<a shot's folder>/settings.json \
      --out C:/Users/tilak/tatooine-master/weather/sand/walk.npz [--range 80] [--seed 1]

What it models (numbers and sources in the recipe's `blownSand`):
- The wind near the ground: the land's wind map (land/<tile>/wind.npy) gives the direction and the relative
  speed, scaled so its median is the recipe's gust at 1 m. Over the bed the profile is logarithmic,
  U(z) = u*/k ln((z + z0)/z0), with z0 from the surface (sand, or a gravel pavement).
- Streamers: transport runs in narrow ribbons, a few tenths of a metre across and metres long, carried
  downwind at a fraction of the wind (a frozen random field, stretched along the wind, thresholded to the
  recipe's cover, its edges meandering).
- Grains: each is launched from the bed with a rebound speed (lognormal, higher off pebbles), flies with
  gravity and drag (Dallavalle's drag on a sphere) through the wind profile, and lands. The ones in the air
  now are those launched in the last second that have not landed yet.
- Far grains are merged: beyond --merge-from (4 m), k = (r / 4 m)^2 grains become one point of width
  d sqrt(k), so the area they cover (what the camera sees) is kept and every point stays far smaller than a
  pixel at 4K. Merging from 1 m made each far point an opaque speck: the frame read as glitter, not as a veil.
- Nothing nearer than where the frame's bottom edge meets the ground is made.
- The seed is the moment: which streamers are where. A shot picks the moment a family of them crosses
  in front of its camera (sky/sand/README in the page: the seed scan).

Writes an npz: positions, velocities (world, metres and m/s, Y-up), widths (m), and an info JSON
with u*, counts, hop heights and the grain colour. shots.py --grains turns it into USD points.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from numba import njit, prange
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import spectra  # noqa: E402

G = 9.81
CHUNK = 20_000_000  # candidates at a time, to keep memory small
T_MAX = 1.5       # seconds: the longest hop kept
DT = 0.002        # seconds: the flight's step
FIELD_HALF_M = 130.0  # metres: the streamer field's half-size round the camera


@njit(cache=True, inline="always")
def _bilinear(a, row, col):
    n0, n1 = a.shape
    r = min(max(row, 0.0), n0 - 1.001)
    c = min(max(col, 0.0), n1 - 1.001)
    r0, c0 = int(r), int(c)
    fr, fc = r - r0, c - c0
    return ((1 - fr) * ((1 - fc) * a[r0, c0] + fc * a[r0, c0 + 1])
            + fr * ((1 - fc) * a[r0 + 1, c0] + fc * a[r0 + 1, c0 + 1]))


@njit(cache=True, inline="always")
def _drag(ur, d, rho_ratio, nu):
    """Acceleration per unit relative velocity: 3/4 (rho_a/rho_s) Cd |ur| / d, Dallavalle's Cd."""
    re = max(ur * d / nu, 1e-6)
    cd = (0.63 + 4.8 / math.sqrt(re)) ** 2
    return 0.75 * rho_ratio * cd * ur / d


@njit(cache=True)
def _fly(vh, vz, d, ustar, z0, tau, rho_ratio, nu, kappa):
    """Fly a grain for tau seconds from the bed, along the wind (h) and up (z).
    Returns (landed, along, up, v_along, v_up)."""
    x = 0.0
    z = 0.0
    u = vh
    w = vz
    t = 0.0
    while t < tau:
        # midpoint (RK2) step
        U = ustar / kappa * math.log((max(z, 0.0) + z0) / z0)
        rx, rz = U - u, -w
        k = _drag(math.sqrt(rx * rx + rz * rz), d, rho_ratio, nu)
        um = u + 0.5 * DT * k * rx
        wm = w + 0.5 * DT * (k * rz - G)
        zm = z + 0.5 * DT * w
        U = ustar / kappa * math.log((max(zm, 0.0) + z0) / z0)
        rx, rz = U - um, -wm
        k = _drag(math.sqrt(rx * rx + rz * rz), d, rho_ratio, nu)
        x += DT * um
        z += DT * wm
        u += DT * k * rx
        w += DT * (k * rz - G)
        t += DT
        if z < 0.0:
            return True, x, 0.0, u, w
    return False, x, z, u, w


@njit(cache=True, parallel=True)
def _grains(n, offset, seed, r0, r_min, cam, fwd_az, half_fov, rng_max, land, land_geo, patch, patch_geo, wind_e, wind_n, wind_scale,
            sandy, mask, mask_geo, prm):
    """n candidate grains; returns per candidate: kept flag, position, velocity, width."""
    out = np.zeros((n, 8), np.float32)
    keep = np.zeros(n, np.bool_)
    (d_med, d_sig, rho_ratio, nu, kappa, z0_sand, z0_grav, vz_sand, vz_grav, vz_sig,
     ang, ang_sd, yaw_sd, ustar_t, c_frac) = prm
    rb = max(r_min, r0)
    a1 = max(0.0, 0.5 * (r0 * r0 - r_min * r_min))
    a2 = r0 * r0 * math.log(rng_max / rb)
    x0, zs, step = land_geo[0], land_geo[1], land_geo[2]
    m_o, m_da, m_db, m_ex, m_ez = mask_geo
    for i in prange(n):
        np.random.seed(seed * 1000003 + offset + i)
        # distance: density r for r < r0, r0^2 / r beyond (k = (r/r0)^2 merges the far ones)
        u = np.random.random() * (a1 + a2)
        if u < a1:
            r = math.sqrt(r_min * r_min + 2.0 * u)
        else:
            r = rb * math.exp((u - a1) / (r0 * r0))
        az = fwd_az + (2.0 * np.random.random() - 1.0) * half_fov
        east = cam[0] + r * math.sin(az)
        north = cam[1] + r * math.cos(az)
        col = (east - x0) / step
        row = (zs - north) / step
        we = _bilinear(wind_e, row, col)
        wn = _bilinear(wind_n, row, col)
        sp = math.sqrt(we * we + wn * wn) + 1e-6
        ex, nx = we / sp, wn / sp
        u1 = sp * wind_scale
        is_sand = _bilinear(sandy, row, col) > 0.3
        z0 = z0_sand if is_sand else z0_grav
        ustar = kappa * u1 / math.log((1.0 + z0) / z0)
        if ustar < ustar_t:
            continue
        # launched tau seconds ago; the streamer field then stood upwind by c tau
        tau = np.random.random() * T_MAX
        c = c_frac * u1
        qe = east + c * tau * ex - m_o[0]
        qn = north + c * tau * nx - m_o[1]
        mv = _bilinear(mask, (qe * m_ez[0] + qn * m_ez[1]) / m_db, (qe * m_ex[0] + qn * m_ex[1]) / m_da)
        if np.random.random() >= mv:
            continue
        d = d_med * math.exp(d_sig * np.random.standard_normal())
        vz = (vz_sand if is_sand else vz_grav) * math.exp(vz_sig * np.random.standard_normal())
        a = ang + ang_sd * np.random.standard_normal()
        vh = vz / math.tan(max(a, 0.15))
        landed, along, up, va, vu = _fly(vh, vz, d, ustar, z0, tau, rho_ratio, nu, kappa)
        if landed:
            continue
        yaw = yaw_sd * np.random.standard_normal()
        dx = math.cos(yaw) * ex - math.sin(yaw) * nx
        dn = math.sin(yaw) * ex + math.cos(yaw) * nx
        pe = east + along * dx
        pn = north + along * dn
        pr = (patch_geo[1] - pn) / patch_geo[2]
        pc = (pe - patch_geo[0]) / patch_geo[2]
        if 0.0 <= pr <= patch.shape[0] - 1.0 and 0.0 <= pc <= patch.shape[1] - 1.0:
            ground = _bilinear(patch, pr, pc)
        else:
            ground = _bilinear(land, (zs - pn) / step, (pe - x0) / step)
        k = max(1.0, (r / r0) ** 2)
        out[i, 0] = pe
        out[i, 1] = ground + up
        out[i, 2] = -pn
        out[i, 3] = va * dx
        out[i, 4] = vu
        out[i, 5] = -va * dn
        out[i, 6] = d * math.sqrt(k)
        out[i, 7] = up
        keep[i] = True
    return keep, out


def _field(rng, shape, sigma):
    f = gaussian_filter(rng.standard_normal(shape).astype(np.float32), sigma, mode="wrap")
    return (f - f.mean()) / (f.std() + 1e-9)


def _keep_top(f, cover, edge):
    """1 where the field is in its top `cover`, 0 below, a smooth edge `edge` standard deviations wide."""
    q = np.quantile(f, 1.0 - cover)
    m = np.clip((f - (q - edge / 2)) / edge, 0, 1)
    return m * m * (3 - 2 * m)


def streamer_mask(extent_a, extent_b, spec, seed):
    """Where sand is moving: thin ribbons along the wind, a spacing apart, meandering, inside gust patches.
    Rows run across the wind, columns along it."""
    da, db = spec["alongM"] / 12.0, spec["acrossM"] / 4.0
    na, nb = int(extent_a / da) + 1, int(extent_b / db) + 1
    rng = np.random.default_rng(seed)
    # ribbons: noise whose features across the wind are a spacing apart, kept at its crests
    f = _field(rng, (nb, na), (spec["spacingM"] / 4.0 / db, spec["alongM"] / 2.0 / da))
    # meander: shift each column across by a slow wave along the wind, about half a spacing
    wav = gaussian_filter(rng.standard_normal(na).astype(np.float32), spec["alongM"] / da, mode="wrap")
    wav = wav / (wav.std() + 1e-9) * (spec["spacingM"] * 0.5 / db)
    idx = (np.arange(nb)[:, None] + np.round(wav[None, :]).astype(np.int64)) % nb
    ribbons = _keep_top(np.take_along_axis(f, idx, axis=0), spec["cover"], 0.3)
    fam = spec["family"]
    patches = _keep_top(_field(rng, (nb, na), (fam["acrossM"] / 2.0 / db, fam["alongM"] / 2.0 / da)), fam["cover"], 0.6)
    return (ribbons * patches).astype(np.float32), da, db

def shot_camera(stage_recipe, shot, master, tile):
    """A shot's camera from the scene's recipe (eye and look over the land, focal length), stood on a land
    version's heights, in the form render.camera_info gives (USD's frame, Y up, z = -north)."""
    with open(stage_recipe, encoding="utf-8") as f:
        s = json.load(f)["shots"][shot]
    land_dir = os.path.join(master, "land", tile)
    with open(os.path.join(land_dir, "heights.json"), encoding="utf-8") as f:
        t = json.load(f)["tiles"][0]
    h = np.load(os.path.join(land_dir, t["file"]), mmap_mode="r")
    step = t["size"] / (t["samples"] - 1)

    def ground(e, n):
        c, r = (e - t["x0"]) / step, (t["z0"] + t["size"] - n) / step
        r0, c0 = int(r), int(c)
        fr, fc = r - r0, c - c0
        return float((1 - fr) * ((1 - fc) * h[r0, c0] + fc * h[r0, c0 + 1]) + fr * ((1 - fc) * h[r0 + 1, c0] + fc * h[r0 + 1, c0 + 1]))

    (ex, en, eu), (lx, ln, lu) = s["eye"], s["look"]
    eye = np.array([ex, ground(ex, en) + eu, -en])
    fwd = np.array([lx, ground(lx, ln) + lu, -ln]) - eye
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0.0, 1.0, 0.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    return {"position": eye.tolist(), "right": right.tolist(), "up": up.tolist(), "back": (-fwd).tolist(),
            "focalMm": float(s["focal"]), "apertureMm": [36.0, 20.25], "res": [960, 540], "shot": shot, "tile": tile}


def gust_at_1m(wind_json, place, z0):
    """The gust at 1 m from the planet lane's wind (speeds at 10 m), down the log profile over the bed."""
    with open(wind_json, encoding="utf-8") as f:
        w = json.load(f)
    p = w.get("places", {}).get(place, {})
    gust10 = w["region"]["speed"]["gusts"]
    return gust10 * math.log(1.0 / z0) / math.log(10.0 / z0), float(p.get("from", w["region"]["from"])), gust10


def thin(g_out, max_points, seed, cam=None, near_m=8.0):
    """Keep at most max_points, each kept one standing for the dropped ones beside it: widths grow by
    1/sqrt(share kept), so the area the grains cover, and so what the camera sees, holds. Grains nearer the
    camera than near_m are all kept as they are (merged near grains read as glitter); the far ones give way."""
    if max_points <= 0 or len(g_out) <= max_points:
        return g_out, 1.0
    near = np.zeros(len(g_out), bool)
    if cam is not None:
        r = np.hypot(g_out[:, 0] - cam[0], g_out[:, 2] - cam[2])
        # a low camera sees millions within a few metres: the near ring shrinks to hold 60% of the points
        near_m = min(near_m, float(np.quantile(r, 0.6 * max_points / len(r))))
        near = r < near_m
    room = max(max_points - int(near.sum()), max_points // 4)
    share = min(1.0, room / max(int((~near).sum()), 1))
    keep = near | (np.random.default_rng(seed + 11).random(len(g_out)) < share)
    g = g_out[keep].copy()
    g[~near[keep], 6] /= math.sqrt(share)
    return g, share


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recipe", required=True)
    ap.add_argument("--master", required=True)
    ap.add_argument("--camera", default=None, help="a shot's settings.json (its camera) or a camera JSON")
    ap.add_argument("--shot", default=None, help="instead of --camera: a shot of the scene's recipe, stood on --tile")
    ap.add_argument("--stage-recipe", default=os.path.join(HERE, "..", "recipes", "tatooine", "stage.json"))
    ap.add_argument("--wind", default=None, help="planet/wind.json: the gust at 1 m comes from its gusts at 10 m, not the recipe")
    ap.add_argument("--place", default="canyon_mouth", help="the place in wind.json")
    ap.add_argument("--max-points", type=int, default=600_000, help="the most points written (the card: 575k under a 1/250 s shutter is proven)")
    ap.add_argument("--tile", default="mouth")
    ap.add_argument("--range", type=float, default=80.0)
    ap.add_argument("--seed", type=int, default=1, help="the moment: which streamers are where")
    ap.add_argument("--ground-patch", default=None, help="a shot's ground patch folder (surfaces/ground/<shot>): where it reaches, the grains bounce off it, as it renders")
    ap.add_argument("--bed-offset", type=float, default=0.0, help="metres from the height raster up to the bed grains bounce off: a pavement's pebble crests, measured from a render's depth")
    ap.add_argument("--merge-from", type=float, default=4.0, help="metres: nearer than this every grain is its own point")
    ap.add_argument("--density", type=float, default=None, help="grains in the air per m2 in a streamer; the recipe's by default")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    t0 = time.time()
    with open(a.recipe, encoding="utf-8") as f:
        recipe = json.load(f)
    bs = dict(recipe["blownSand"])
    wind_from = None
    if a.wind:
        bs["gustAt1mMs"], wind_from, gust10 = gust_at_1m(a.wind, a.place, bs["roughnessM"]["gravel"])
    if a.shot:
        cam = shot_camera(a.stage_recipe, a.shot, a.master, a.tile)
    else:
        with open(a.camera, encoding="utf-8") as f:
            cam = json.load(f)
        cam = cam.get("camera", cam)
    land_dir = os.path.join(a.master, "land", a.tile)
    with open(os.path.join(land_dir, "heights.json"), encoding="utf-8") as f:
        tile = json.load(f)["tiles"][0]
    step = tile["size"] / (tile["samples"] - 1)
    land = np.load(os.path.join(land_dir, "height.npy"))
    # the ground the camera sees near the shot: the surfaces lane's patch, read at 5 cm (it is 5 mm)
    patch, patch_geo, patch_info = np.zeros((2, 2), np.float32), np.array([0.0, -1e9, 1.0]), None
    if a.ground_patch:
        with open(os.path.join(a.ground_patch, "ground.json"), encoding="utf-8") as f:
            patch_info = json.load(f)
        every = max(1, int(round(0.05 / patch_info["cellM"])))
        patch = np.ascontiguousarray(np.load(os.path.join(a.ground_patch, "height.npy"), mmap_mode="r")[::every, ::every], np.float32)
        half_p = patch_info["sizeM"] / 2
        patch_geo = np.array([patch_info["eastM"] - half_p, patch_info["northM"] + half_p, patch_info["cellM"] * every])
    wind = np.load(os.path.join(land_dir, "wind.npy"))
    sandy = np.load(os.path.join(land_dir, "sand.npy"))
    wind_med = float(np.median(np.hypot(wind[0, ::8, ::8], wind[1, ::8, ::8])))
    wind_scale = bs["gustAt1mMs"] / wind_med

    pos = np.array(cam["position"])
    fwd = -np.array(cam["back"])
    fwd_az = math.atan2(fwd[0], -fwd[2])
    half_fov = math.atan(cam["apertureMm"][0] / 2 / cam["focalMm"]) + math.radians(5)
    cam_en = np.array([pos[0], -pos[2]])

    # the streamer field, in coordinates along and across the mean wind over the view
    col = int((pos[0] - tile["x0"]) / step)
    row = int((tile["z0"] + tile["size"] + pos[2]) / step)
    rr = int(a.range / step) + 2
    we = float(wind[0, max(row - rr, 0):row + rr, max(col - rr, 0):col + rr].mean())
    wn = float(wind[1, max(row - rr, 0):row + rr, max(col - rr, 0):col + rr].mean())
    ex = np.array([we, wn]) / math.hypot(we, wn)
    ez = np.array([-ex[1], ex[0]])
    margin = 0.5 * bs["gustAt1mMs"] * 1.5 * T_MAX + 10.0
    # a fixed extent, so a seed is the same moment of the same field whatever the range
    half = max(FIELD_HALF_M, a.range + margin)
    origin = cam_en - ex * half - ez * half
    mask, da, db = streamer_mask(2 * half, 2 * half, bs["streamers"], a.seed)

    g = bs["grain"]
    air = bs["air"]
    lau = bs["launch"]
    prm = np.array([
        g["medianDiameterMm"] / 1000.0, g["sigmaLn"], air["densityKgM3"] / g["densityKgM3"], air["kinematicViscosityM2s"],
        air["karman"], bs["roughnessM"]["sand"], bs["roughnessM"]["gravel"],
        lau["verticalMedianMs"]["sand"], lau["verticalMedianMs"]["gravel"], lau["verticalSigmaLn"],
        math.radians(lau["angleDeg"]), math.radians(lau["angleSpreadDeg"]), math.radians(lau["yawSpreadDeg"]),
        bs["thresholdFrictionMs"], bs["streamers"]["speedOfWind"]], np.float64)

    # how many candidates: grains in the air per m2 where a streamer runs, over the view's ground
    # (merged with distance), times the share a launch in the last T_MAX seconds is still flying
    probe = np.random.default_rng(a.seed + 7)
    vz = lau["verticalMedianMs"]["gravel"] * np.exp(lau["verticalSigmaLn"] * probe.standard_normal(4000))
    flight = 2 * vz / G * 0.9
    still_flying = float(np.clip(flight, 0, T_MAX).mean() / T_MAX)
    density = a.density if a.density is not None else bs["grainsInAirPerM2"]
    # nothing nearer than where the frame's bottom edge meets the ground is seen
    pitch = math.asin(max(-1.0, min(1.0, fwd[1])))
    bottom = pitch - math.atan(cam["apertureMm"][1] / 2 / cam["focalMm"])
    ground_here = float(land[row, col])
    r_min = 0.3 if bottom >= 0 else max(0.3, 0.85 * (pos[1] - ground_here) / math.tan(-bottom))
    r0 = a.merge_from
    rb = max(r_min, r0)
    area = 2 * half_fov * (max(0.0, 0.5 * (r0 ** 2 - r_min ** 2)) + r0 ** 2 * math.log(a.range / rb))
    n = int(density * area / still_flying)
    parts = []
    for off in range(0, n, CHUNK):
        keep, out = _grains(min(CHUNK, n - off), off, a.seed, r0, r_min, cam_en, fwd_az, half_fov, a.range, land,
                            np.array([tile["x0"], tile["z0"] + tile["size"], step]), patch, patch_geo, wind[0], wind[1], wind_scale, sandy, mask,
                            (origin, da, db, ex, ez), prm)
        parts.append(out[keep])
    g_out = np.concatenate(parts)
    g_out[:, 1] += a.bed_offset
    drawn = len(g_out)
    g_out, share = thin(g_out, a.max_points, a.seed, cam=pos, near_m=2 * a.merge_from)
    # the grain's colour: the recipe's sand reflectance under daylight, as the ground's
    tab = recipe["air"]["groundAlbedo"]
    nm = np.array(sorted(float(k) for k in tab if not k.startswith("_")))
    refl = np.array([tab[str(int(v))] for v in nm])
    colour = spectra.reflectance_to_rec709(refl, nm).tolist()
    ustar_gravel = air["karman"] * bs["gustAt1mMs"] / math.log((1 + bs["roughnessM"]["gravel"]) / bs["roughnessM"]["gravel"])
    info = {
        "camera": cam["position"], "range": a.range, "candidates": n, "points": int(len(g_out)),
        "windScale": wind_scale, "windMedianMapMs": wind_med, "gustAt1mMs": bs["gustAt1mMs"],
        "windTowardDeg": round(math.degrees(math.atan2(ex[0], ex[1])) % 360, 1),
        "ustarGravelMs": round(ustar_gravel, 3), "grainsInAirPerM2": density,
        "hopHeightM": {p: round(float(np.percentile(g_out[:, 7], p)), 3) for p in (50, 90, 99)} if len(g_out) else None,
        "speedMs": {p: round(float(np.percentile(np.linalg.norm(g_out[:, 3:6], axis=1), p)), 2) for p in (50, 90)} if len(g_out) else None,
        "colourRec709": colour, "seconds": round(time.time() - t0, 1), "seed": a.seed,
        "merge": f"k = max(1, (r / {r0:g} m)^2) grains per point, width d sqrt(k)", "nearestM": round(r_min, 2), "bedOffsetM": a.bed_offset, "groundPatch": a.ground_patch,
        "tile": a.tile, "shot": a.shot, "pointsBeforeThinning": drawn, "thinnedTo": round(share, 4),
        "wind": None if not a.wind else {"file": a.wind, "place": a.place, "fromDeg": wind_from, "gust10mMs": gust10,
                                         "landMapTowardDeg": round(math.degrees(math.atan2(ex[0], ex[1])) % 360, 1),
                                         "fromVsMapDeg": round(((math.degrees(math.atan2(ex[0], ex[1])) + 180 - wind_from + 180) % 360) - 180, 1)},
    }
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    np.savez_compressed(a.out, positions=g_out[:, 0:3], velocities=g_out[:, 3:6], widths=g_out[:, 6], info=json.dumps(info))
    print(json.dumps(info, indent=1))


if __name__ == "__main__":
    main()
