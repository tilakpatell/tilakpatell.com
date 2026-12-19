"""The planet from orbit, for judging the map beside a photograph of a real desert from orbit.

    python render_orbit.py <recipe planet.json> <map dir> <out.png> --shot <name> [--w 3840 --h 2160]

The shot (the recipe's orbit.shots) names where the eye is (latitude, longitude, height), where it looks,
the lens, and where the suns stand (Tatoo I's sub-solar point; Tatoo II a few degrees from it). Each
pixel: the ray meets the air and the ground; the ground's albedo comes from the map's provinces
(orbit.albedo, linear), with the sub-sample detail a 2 km map cannot hold; it is lit by both suns through
the air; the air adds its own light by single scattering, molecules and dust, with the same coefficients
as the site's sky (src/tatooine/sky/air.js). Tone: the lane's one camera, scripts/houdini/world/sky/camera.py.
Writes the PNG, a .jpg copy (quality 92) and a JSON of its settings beside it.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
from noise import gnoise  # noqa: E402

RGB_NM = np.array([680.0, 550.0, 440.0])


def planck_rgb(T):
    """A star's colour as linear sRGB, normalised to luminance 1: Planck's law through the CIE 1931 observer
    (Wyman, Sloan and Shirley's multi-lobe fit), as src/tatooine/sky/spectrum.js does."""
    lam = np.arange(380.0, 781.0, 5.0)

    def g(x, mu, s1, s2):
        s = np.where(x < mu, s1, s2)
        return np.exp(-0.5 * ((x - mu) / s) ** 2)
    xb = 1.056 * g(lam, 599.8, 37.9, 31.0) + 0.362 * g(lam, 442.0, 16.0, 26.7) - 0.065 * g(lam, 501.1, 20.4, 26.2)
    yb = 0.821 * g(lam, 568.8, 46.9, 40.5) + 0.286 * g(lam, 530.9, 16.3, 31.1)
    zb = 1.217 * g(lam, 437.0, 11.8, 36.0) + 0.681 * g(lam, 459.0, 26.0, 13.8)
    lm = lam * 1e-9
    B = 1.0 / (lm ** 5 * (np.exp(1.4388e-2 / (lm * T)) - 1))
    X, Y, Z = (B * xb).sum(), (B * yb).sum(), (B * zb).sum()
    M = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]])
    rgb = M @ np.array([X, Y, Z]) / Y
    return np.maximum(rgb, 0)


@njit(cache=True, inline="always")
def face_st(x, y, z):
    ax, ay, az = abs(x), abs(y), abs(z)
    if ax >= ay and ax >= az:
        if x >= 0:
            return 0, math.atan(-z / ax) * 4 / math.pi, math.atan(y / ax) * 4 / math.pi
        return 1, math.atan(z / ax) * 4 / math.pi, math.atan(y / ax) * 4 / math.pi
    if ay >= az:
        if y >= 0:
            return 2, math.atan(x / ay) * 4 / math.pi, math.atan(-z / ay) * 4 / math.pi
        return 3, math.atan(x / ay) * 4 / math.pi, math.atan(z / ay) * 4 / math.pi
    if z >= 0:
        return 4, math.atan(x / az) * 4 / math.pi, math.atan(y / az) * 4 / math.pi
    return 5, math.atan(-x / az) * 4 / math.pi, math.atan(y / az) * 4 / math.pi


@njit(cache=True, inline="always")
def bilin(F, f, s, t, N):
    fx = (s + 1) * 0.5 * N - 0.5
    fy = (t + 1) * 0.5 * N - 0.5
    i0 = int(math.floor(fx)); j0 = int(math.floor(fy))
    ax = fx - i0; ay = fy - j0
    i0c = min(max(i0, 0), N - 1); i1c = min(max(i0 + 1, 0), N - 1)
    j0c = min(max(j0, 0), N - 1); j1c = min(max(j0 + 1, 0), N - 1)
    return (F[f, j0c, i0c] * (1 - ax) * (1 - ay) + F[f, j0c, i1c] * ax * (1 - ay)
            + F[f, j1c, i0c] * (1 - ax) * ay + F[f, j1c, i1c] * ax * ay)


@njit(cache=True)
def sphere_hit(ox, oy, oz, dx, dy, dz, r):
    b = ox * dx + oy * dy + oz * dz
    c = ox * ox + oy * oy + oz * oz - r * r
    disc = b * b - c
    if disc < 0:
        return -1.0, -1.0
    sq = math.sqrt(disc)
    return -b - sq, -b + sq


@njit(cache=True)
def optical(px, py, pz, lx, ly, lz, R, Rtop, Hr, Hd, steps):
    """Optical depth (molecular column, dust column) from a point toward a light, to the air's top;
    -1 when the planet is in the way."""
    t0, t1 = sphere_hit(px, py, pz, lx, ly, lz, R * 0.99999)
    if t0 > 0:
        return -1.0, -1.0
    a0, a1 = sphere_hit(px, py, pz, lx, ly, lz, Rtop)
    if a1 <= 0:
        return 0.0, 0.0
    dt = a1 / steps
    cr = 0.0; cd = 0.0
    for k in range(steps):
        t = (k + 0.5) * dt
        qx = px + lx * t; qy = py + ly * t; qz = pz + lz * t
        hgt = math.sqrt(qx * qx + qy * qy + qz * qz) - R
        cr += math.exp(-hgt / Hr) * dt
        cd += math.exp(-hgt / Hd) * dt
    return cr, cd


@njit(cache=True, parallel=True)
def render(W, H, cam, fwd, right, upv, tanh, tanv, R, Rtop, Hr, Hd, beta_r, beta_ds, beta_da, g,
           suns_dir, suns_rgb, ALB, HGT, N, detail_amp, exag, ambient, WE, WN, THIN, streak_amp, streak_freq, streak_step):
    img = np.zeros((H, W, 3), dtype=np.float32)
    nsun = suns_dir.shape[0]
    for py in prange(H):
        for px in range(W):
            u = (2 * (px + 0.5) / W - 1) * tanh
            v = (1 - 2 * (py + 0.5) / H) * tanv
            dx = fwd[0] + u * right[0] + v * upv[0]
            dy = fwd[1] + u * right[1] + v * upv[1]
            dz = fwd[2] + u * right[2] + v * upv[2]
            l = math.sqrt(dx * dx + dy * dy + dz * dz)
            dx /= l; dy /= l; dz /= l
            a0, a1 = sphere_hit(cam[0], cam[1], cam[2], dx, dy, dz, Rtop)
            if a1 <= 0:
                continue
            ta = max(a0, 0.0)
            g0, g1 = sphere_hit(cam[0], cam[1], cam[2], dx, dy, dz, R)
            hit_ground = g0 > 0
            tb = g0 if hit_ground else a1
            # the air along the ray: single scattering of each sun
            steps = 24
            dt = (tb - ta) / steps
            sr = np.zeros(3); sm = np.zeros(3)
            tr = 0.0; td = 0.0  # columns from the eye
            col = np.zeros(3)
            for k in range(steps):
                t = ta + (k + 0.5) * dt
                qx = cam[0] + dx * t; qy = cam[1] + dy * t; qz = cam[2] + dz * t
                hgt = math.sqrt(qx * qx + qy * qy + qz * qz) - R
                rr = math.exp(-hgt / Hr) * dt
                rd = math.exp(-hgt / Hd) * dt
                tr += rr * 0.5; td += rd * 0.5
                for s in range(nsun):
                    lx = suns_dir[s, 0]; ly = suns_dir[s, 1]; lz = suns_dir[s, 2]
                    cr, cd = optical(qx, qy, qz, lx, ly, lz, R, Rtop, Hr, Hd, 8)
                    if cr < 0:
                        continue
                    mu = dx * lx + dy * ly + dz * lz
                    pr = 3.0 / (16 * math.pi) * (1 + mu * mu)
                    gg = g * g
                    pm = 3.0 / (8 * math.pi) * (1 - gg) * (1 + mu * mu) / ((2 + gg) * (1 + gg - 2 * g * mu) ** 1.5)
                    for c in range(3):
                        ext = beta_r[c] * (tr + cr) + (beta_ds[c] + beta_da[c]) * (td + cd)
                        tt = math.exp(-ext)
                        col[c] += suns_rgb[s, c] * tt * (beta_r[c] * pr * rr + beta_ds[c] * pm * rd)
                tr += rr * 0.5; td += rd * 0.5
            if hit_ground:
                gx = cam[0] + dx * tb; gy = cam[1] + dy * tb; gz = cam[2] + dz * tb
                nl = math.sqrt(gx * gx + gy * gy + gz * gz)
                ux = gx / nl; uy = gy / nl; uz = gz / nl
                f, s0, t0 = face_st(ux, uy, uz)
                alb0 = bilin(ALB[0], f, s0, t0, N)
                alb1 = bilin(ALB[1], f, s0, t0, N)
                alb2 = bilin(ALB[2], f, s0, t0, N)
                # the ground's slope, from the heights a cell either side (along s and along t)
                e = 1.0 / N
                h0 = bilin(HGT, f, s0, t0, N)
                hs = bilin(HGT, f, min(s0 + e, 1.0), t0, N)
                ht = bilin(HGT, f, s0, min(t0 + e, 1.0), N)
                # tangent directions of +s and +t at this point, by a small step of the direction
                cell = R * (math.pi / 2) / N
                # the face's u and v axes
                nn, uu, vv = FACE_AXES[f, 0], FACE_AXES[f, 1], FACE_AXES[f, 2]
                gsu = (hs - h0) / cell * exag
                gtv = (ht - h0) / cell * exag
                nx = ux - gsu * uu[0] - gtv * vv[0]
                ny = uy - gsu * uu[1] - gtv * vv[1]
                nz = uz - gsu * uu[2] - gtv * vv[2]
                ln = math.sqrt(nx * nx + ny * ny + nz * nz)
                nx /= ln; ny /= ln; nz /= ln
                # sub-cell detail: what a 2 km sample averages, laid back as noise in albedo
                dd = 1.0 + detail_amp * noise_at(ux, uy, uz)
                # streaks along the wind: noise averaged along it, so its marks run with the wind
                we = bilin(WE, f, s0, t0, N); wn = bilin(WN, f, s0, t0, N)
                nlx = -uy * ux; nly = 1.0 - uy * uy; nlz = -uy * uz
                lnn = math.sqrt(nlx * nlx + nly * nly + nlz * nlz) + 1e-9
                nlx /= lnn; nly /= lnn; nlz /= lnn
                elx = nly * uz - nlz * uy; ely = nlz * ux - nlx * uz; elz = nlx * uy - nly * ux
                wx = we * elx + wn * nlx; wy = we * ely + wn * nly; wz = we * elz + wn * nlz
                wl = math.sqrt(wx * wx + wy * wy + wz * wz)
                if wl > 0.5:
                    wx /= wl; wy /= wl; wz /= wl
                    acc = 0.0
                    for q in range(8):
                        off = (q - 3.5) * streak_step
                        acc += gnoise((ux + wx * off) * streak_freq, (uy + wy * off) * streak_freq, (uz + wz * off) * streak_freq, 979)
                    thin = bilin(THIN, f, s0, t0, N)
                    dd *= 1.0 + streak_amp * (0.35 + 0.65 * thin) * acc / 8.0 * 2.0
                irr = np.zeros(3)
                for s in range(nsun):
                    lx = suns_dir[s, 0]; ly = suns_dir[s, 1]; lz = suns_dir[s, 2]
                    cosi = nx * lx + ny * ly + nz * lz
                    cosu = ux * lx + uy * ly + uz * lz
                    if cosi <= 0 or cosu <= -0.02:
                        continue
                    cr, cd = optical(gx, gy, gz, lx, ly, lz, R, Rtop, Hr, Hd, 12)
                    if cr < 0:
                        continue
                    for c in range(3):
                        tt = math.exp(-(beta_r[c] * cr + (beta_ds[c] + beta_da[c]) * cd))
                        irr[c] += suns_rgb[s, c] * tt * cosi
                for c in range(3):
                    # the sky's light on the ground, a share of the sun's (the air's diffuse light)
                    ground = (ALBc(alb0, alb1, alb2, c) * dd) / math.pi * (irr[c] * (1 + ambient))
                    ext = beta_r[c] * tr + (beta_ds[c] + beta_da[c]) * td
                    col[c] += ground * math.exp(-ext)
            img[py, px, 0] = col[0]; img[py, px, 1] = col[1]; img[py, px, 2] = col[2]
    return img


FACE_AXES = cube.FACES.astype(np.float64)


@njit(cache=True, inline="always")
def ALBc(a0, a1, a2, c):
    return a0 if c == 0 else (a1 if c == 1 else a2)


@njit(cache=True)
def noise_at(x, y, z):
    # two octaves of the planet's own noise at 1 to 4 km
    s = gnoise(x * 2600.0, y * 2600.0, z * 2600.0, 977) * 0.6
    s += gnoise(x * 5300.0, y * 5300.0, z * 5300.0, 978) * 0.4
    return s


@njit(cache=True, parallel=True)
def streak_field(d, w, freq, step, nsteps, seed):
    """Noise averaged along the wind at each map sample: marks that run with the wind, as the
    Sahara's streaks behind every rise and its dune corridors do."""
    n = d.shape[0]
    out = np.zeros(n, dtype=np.float32)
    for k in prange(n):
        wl = math.sqrt(w[k, 0] ** 2 + w[k, 1] ** 2 + w[k, 2] ** 2)
        if wl < 0.3:
            out[k] = gnoise(d[k, 0] * freq, d[k, 1] * freq, d[k, 2] * freq, seed)
            continue
        acc = 0.0
        for q in range(nsteps):
            off = (q - (nsteps - 1) * 0.5) * step
            acc += gnoise((d[k, 0] + w[k, 0] / wl * off) * freq, (d[k, 1] + w[k, 1] / wl * off) * freq,
                          (d[k, 2] + w[k, 2] / wl * off) * freq, seed)
        out[k] = acc / nsteps * 2.2
    return out


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def albedo_map(mapdir, recipe):
    """The ground's linear albedo per map sample, mixed by cause, never by a hard class edge (the
    recipe's orbit.albedo). Each surface has a share from what made it, and each share's edge is
    ragged by noise at several scales, as a sand sheet thins over gravel or a caprock breaks into mesas:
      sand by its depth; rock by the bedded share and its slope; the ranges by their mask; salt by the
      pan; the old sea floor where the sea was and no sand lies; the rest reg. Rock is banded by bed,
      sand deep cores older and redder, wadis paler, high old surfaces varnished."""
    A = recipe["orbit"]["albedo"]
    L = lambda f: np.load(mapdir / f"{f}.npy")  # noqa: E731
    sand, salt, rock, ranges = L("sand"), L("salt"), L("rock"), L("ranges")
    bed, flow, h, slope = L("bed").astype(np.int32), L("flow"), L("height"), L("slope")
    N = sand.shape[1]
    d = cube.grid_dirs(N, np.float32).reshape(-1, 3)
    import noise as nz
    n1 = nz.fbm(d, 60.0, 5, 501).reshape(sand.shape)
    n2 = nz.fbm(d, 240.0, 4, 502).reshape(sand.shape)
    n3 = nz.fbm(d, 15.0, 4, 503).reshape(sand.shape)
    rag = 0.55 * n1 + 0.3 * n2 + 0.15 * n3  # about -0.5..0.5
    east, north = cube.east_north(d.astype(np.float64))
    w3 = (east * L("wind_east").reshape(-1, 1) + north * L("wind_north").reshape(-1, 1)).astype(np.float32)
    S = A["streaks"]
    km = recipe["body"]["radiusKm"]
    stk = streak_field(d, w3, km / S["sizeKm"], S["stepKm"] / km, 9, 611).reshape(sand.shape)
    stk2 = streak_field(d, w3, km / (S["sizeKm"] * 0.3), S["stepKm"] * 0.3 / km, 9, 612).reshape(sand.shape)
    c = lambda k: np.array(A[k], np.float32)  # noqa: E731
    # shares, each with a ragged edge
    f_sand = ss(-0.3, 1.3, (np.log1p(np.maximum(sand, 0)) - np.log1p(3.0)) / (np.log1p(60.0) - np.log1p(3.0)) + 0.7 * rag)
    f_rock = ss(0.25, 0.75, rock + 0.8 * rag) * (1 - 0.7 * f_sand)
    f_mtn = ss(0.2, 0.7, ranges + 0.6 * rag) * (1 - 0.5 * f_sand)
    # a pan's edge wanders with the basin's floor: ragged at every scale, never a drawn outline
    f_salt = ss(0.3, 0.7, salt + 0.35 * n2 + 0.45 * rag) * (1 - f_sand)
    f_sea = ss(0.0, 1.0, L("sea_depth") / A["seaFloorFullM"] + 0.8 * rag) * (1 - f_sand) * (1 - f_salt)
    # rock: banded by bed, light and dark sandstone and shale, and darker where it stands as caprock
    band = (np.sin(bed * 2.399) * 0.5 + 0.5).astype(np.float32)
    rock_c = c("rock")[None, None, None, :] * (1 - A["bedContrast"] + 2 * A["bedContrast"] * band)[..., None]
    rock_c = rock_c * (1 - 0.25 * ss(1.0, 6.0, slope))[..., None] + c("badlands") * (0.25 * ss(1.0, 6.0, slope))[..., None]
    deep = ss(20.0, 150.0, sand + 60 * n1)[..., None]
    sand_c = c("sand") * (1 - deep) + c("oldSand") * deep
    # inside an erg: dune corridors and their troughs along the wind
    sand_c = sand_c * (1 + 0.10 * n1 + A["ergStreak"] * stk2)[..., None]
    # reg: varnished hammada darker, gravel serir lighter, in patches at every scale
    # hammada (varnished rock pavement) on the high flats; serir (gravel) and alluvium on the plains below
    hm = ss(-0.3, 0.5, L("relief") / A["hammadaReliefM"] + 0.35 * n1 + 0.15 * n2)[..., None]
    reg_c = c("serir") * (1 - hm) + c("hammada") * hm
    reg_c = reg_c * (1 + 0.15 * rag + A["regStreak"] * stk * (1 - 0.6 * hm[..., 0]))[..., None]
    wadi = ss(A["wadiLog10"], A["wadiLog10"] + 2.5, flow + 0.6 * n2)[..., None] * 0.6
    reg_c = reg_c * (1 - wadi) + c("alluvium") * wadi
    rock_c = rock_c * (1 - wadi) + c("alluvium") * wadi
    hi = ss(np.quantile(h, 0.6), np.quantile(h, 0.6) + 1500, h)[..., None]
    reg_c = reg_c * (1 - A["varnish"] * hi)
    rock_c = rock_c * (1 - A["varnish"] * hi)
    sea_c = c("seaFloor") * (1 + 0.12 * n1 + 0.1 * n3)[..., None]
    f_bas = ss(0.3, 0.8, L("basalt") + 0.5 * rag) * (1 - 0.8 * f_sand)
    # the uplands: the old high ground, bare rock under desert varnish, dark. Its edge follows the
    # relief's own contours, so it is crisp and intricate, as a plateau's rim is (the canon look from
    # orbit: dark mauve highlands against pale sand basins)
    U = A["uplandsShape"]
    bare = sand < U["sandBelowM"]
    lvl = float(np.quantile(h[bare], 1 - U["share"])) if bare.any() else float(h.max())
    # the uplands are told by the height of the land round a sample, not the sample's own: a canyon a
    # sample or two wide cut into a plateau is still the plateau seen from orbit (one-sample pale threads
    # across the dark uplands, 17 December)
    from scipy.ndimage import uniform_filter
    h_up = np.stack([uniform_filter(h[f], U.get("acrossSamples", 5), mode="nearest") for f in range(h.shape[0])])
    f_up = ss(-1.0, 1.0, (h_up - lvl) / U["edgeM"] + U["edgeNoise"] * rag) * (1 - f_sand)
    up_c = c("uplands")[None, None, None, :] * (1 + U["bandContrast"] * (band - 0.5) + 0.15 * n1)[..., None]
    alb = reg_c
    for f, col in ((f_bas, c("basalt") * (1 + 0.25 * n1)[..., None]), (f_sea, sea_c), (f_rock, rock_c), (f_mtn, c("mountains") * (1 + 0.2 * n1)[..., None]), (f_up, up_c), (f_sand, sand_c), (f_salt, c("salt") * (1 + 0.05 * n1)[..., None])):
        alb = alb * (1 - f[..., None]) + col * f[..., None]
    # mottling: the pale basins are not one colour. Older, redder sand and lag gravel lie in drifts and
    # streaks along the wind, at the scale of tens to hundreds of km (the canon's orange-brown streaks)
    Mo = A["mottleShape"]
    mf = ss(Mo["from"], Mo["to"], 0.6 * n1 + 0.4 * n3 + Mo["streak"] * stk)[..., None] * Mo["amount"] * (1 - f_up[..., None]) * (1 - f_salt[..., None])
    alb = alb * (1 - mf) + c("mottle") * mf
    # thin cloud: a few per cent of the sky in wisps drawn out along the wind, low enough over the
    # ground at this scale to be laid on it (no shadow, no parallax from orbit)
    C = A["clouds"]
    # clustered: a broad field says where the weather is, fine detail breaks it into flecks and wisps
    cl = (nz.fbm(d, C["clusterFreq"], 3, 622) + C["detail"] * nz.fbm(nz.warp(d, C["freq"] * 0.5, C["warp"], 623), C["freq"], C["octaves"], 621)).reshape(sand.shape) + C["streak"] * stk2
    lvlc = float(np.quantile(cl, 1 - C["cover"]))
    f_cl = (C["opacity"] * ss(lvlc - C["soft"], lvlc + C["soft"], cl))[..., None]
    alb = alb * (1 - f_cl) + C["albedo"] * f_cl
    alb = np.clip(alb, 0.02, 0.9).astype(np.float32)
    thin = (1 - ss(10.0, 60.0, sand)).astype(np.float32)  # where streaks show: thin sand over other ground
    return np.ascontiguousarray(np.moveaxis(alb, -1, 0)), thin


def look(cam, target, roll_up):
    fwd = target - cam
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, roll_up)
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    return fwd, right, up


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("map")
    ap.add_argument("out")
    ap.add_argument("--shot", required=True)
    ap.add_argument("--w", type=int, default=3840)
    ap.add_argument("--h", type=int, default=2160)
    a = ap.parse_args()
    t0 = time.time()
    recipe = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    O = recipe["orbit"]
    shot = O["shots"][a.shot]
    R = recipe["body"]["radiusKm"] * 1000.0
    # the air's scale heights, and so its top, go as 1/g (the recipe's are at 1 g)
    g = recipe["body"]["gravityG"]
    air = {**O["air"], **{k: O["air"][k] / g for k in ("topM", "rayleighScaleM", "dustScaleM")}}
    Rtop = R + air["topM"]
    mapdir = Path(a.map)
    meta = json.loads((mapdir / "meta.json").read_text())
    N = meta["faceSamples"]
    HGT = np.load(mapdir / "height.npy").astype(np.float32)
    ALB, THIN = albedo_map(mapdir, recipe)
    WE = np.load(mapdir / "wind_east.npy").astype(np.float32)
    WN = np.load(mapdir / "wind_north.npy").astype(np.float32)
    st = O["streaks"]

    # the eye: over (lat, lon) at a height, looking at a point on the ground (lat, lon)
    eye_dir = cube.dir_of_latlon(*shot["eye"][:2])
    cam = eye_dir * (R + shot["eye"][2] * 1000.0)
    target = cube.dir_of_latlon(*shot["at"]) * R
    _, north = cube.east_north(eye_dir[None, :])
    # far off, north up; in a low orbit, the sky up
    fwd, right, up = look(cam, target, north[0] if shot["eye"][2] > 5000 else eye_dir)
    tanh = math.tan(math.radians(shot["hfovDeg"]) / 2)
    tanv = tanh * a.h / a.w

    # the suns: Tatoo I over its sub-solar point, Tatoo II a few degrees from it (the recipe's suns)
    s1 = cube.dir_of_latlon(*shot["subSolar"])
    e1, n1 = cube.east_north(s1[None, :])
    sep = math.radians(shot["sunSeparationDeg"])
    s2 = s1 * math.cos(sep) + e1[0] * math.sin(sep)
    suns = recipe["suns"]
    lux = np.array([sn["illuminanceLux"] for sn in suns])
    rgb = np.array([planck_rgb(sn["temperatureK"]) * lx for sn, lx in zip(suns, lux)])
    suns_dir = np.array([s1, s2])

    lam = RGB_NM
    beta_r = air["rayleigh550"] * (550 / lam) ** 4.08
    beta_ds = air["aod"] * (1 - air["absorption"]) / air["dustScaleM"] * (550 / lam) ** 0.3
    beta_da = air["aod"] * air["absorption"] / air["dustScaleM"] * (550 / lam) ** 2.6

    img = render(a.w, a.h, cam, fwd, right, up, tanh, tanv, R, Rtop, air["rayleighScaleM"], air["dustScaleM"],
                 beta_r, beta_ds, beta_da, air["g"], suns_dir, rgb, ALB, HGT, N, O["detailAmp"], O["reliefExag"], O["ambient"],
                 WE, WN, THIN, st["amp"], R / (st["sizeKm"] * 1000.0), st["stepKm"] * 1000.0 / R)
    # the lane's one camera (sky/camera.py, tat-weather's): Daylight white balance, an incident meter
    # for a level card in both suns' light above the air, its photographic tone, sRGB. img is cd/m2
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sky"))
    import camera  # noqa: E402
    srgb, cam_info = camera.develop(img.astype(np.float32), float(lux.sum()), white_K=O.get("whiteBalanceK", 5500), ev_comp=O.get("evComp", 0.0))
    out = Path(a.out)
    Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(out)
    Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(out.with_suffix(".jpg"), quality=92)
    info = {"shot": a.shot, **shot, "size": [a.w, a.h], "map": str(mapdir.as_posix()), "mapFaceSamples": N, "camera": cam_info,
            "air": air, "suns": [{"name": sn["name"], "lux": float(lx), "rgb": [round(float(c), 4) for c in r]} for sn, lx, r in zip(suns, lux, rgb / lux[:, None])],
            "seconds": round(time.time() - t0, 1)}
    out.with_suffix(".json").write_text(json.dumps(info, indent=1), encoding="utf-8")
    print(out, f"{time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
