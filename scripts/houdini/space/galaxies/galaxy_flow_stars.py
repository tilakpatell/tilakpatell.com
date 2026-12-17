"""The stars of a galaxy whose gas is a flow (galaxy_flow.py), laid down as the face-on layers the game marches.

The flow is solved in the frame turning with the spiral, and its snapshots (every 5 Myr over the last 100 Myr or
so) say where the gas was squeezed and when. Stars are born there, at a Schmidt rate (Sigma^1.5) where the gas is
denser than its own ring's mean (the arm's shock), and then carried on their orbits: in the turning frame a star
at radius r moves round by (Omega(r) - Omega_p) times its age, and spreads at 5 km/s (an association's own motions).
So the stars of 10 to 30 Myr have left the lane downstream, and those of 30 to 100 Myr make the arm broad and blue,
as in M51's photographs. Each layer's size is a size in light-years, from the galaxy's real radius:

  young (under 30 Myr, blue light) and mid (30 to 100 Myr): half the light diffuse, half in associations
  knots   associations of the last 10 Myr: thousands, a power law of brightness (dN/dL ~ L^-2 over a thousandfold),
          each as wide as 25 light-years times the cube root of its brightness (25 to 250 ly: M51's)
  hii     each knot's ionising light over its Stromgren sphere (40 to 400 ly), lit as the gas round it is dense
  dust    the gas column times its metals, cleared round the HII regions; the densest lanes at tau 3
  old     the old disc: an exponential whose own arms (the stars' answer to the potential) reach 0.45 of it, and no
          rim: it fades to nothing at the map's edge
  thick   the thick disc

Pure numpy. layers_from_flow(m, flow_dir, n, radius_ly) returns the layers galaxy_maps.layers returns.
"""

from __future__ import annotations

import json
import math
import os

import numpy as np

from galaxy_maps import EXTENT, blur, coords, splat

KM_S_MYR_LY = 3.3356  # a kilometre a second for a million years, in light-years
V0_C = 220.0 / 299792.458
SHARES = {"spiral": (0.28, 0.2, 0.05), "barred": (0.24, 0.2, 0.045), "lenticular": (0.02, 0.08, 0.004)}


def myr_per_unit(radius_ly):
    """The simulation's unit of time (the radius crossed at 220 km/s), in Myr."""
    return radius_ly / V0_C / 1e6


def sample(img, x, y, extent=EXTENT):
    """img (rows by y, row 0 at y = -extent) read at disc points (x, y), bilinear, zero outside."""
    n = img.shape[0]
    gx = (x + extent) / (2 * extent) * n - 0.5
    gy = (y + extent) / (2 * extent) * n - 0.5
    i0 = np.floor(gx).astype(np.int64)
    j0 = np.floor(gy).astype(np.int64)
    fx, fy = gx - i0, gy - j0
    out = np.zeros(np.shape(x))
    for di, wx in ((0, 1 - fx), (1, fx)):
        for dj, wy in ((0, 1 - fy), (1, fy)):
            i, j = i0 + di, j0 + dj
            ok = (i >= 0) & (i < n) & (j >= 0) & (j < n)
            out += np.where(ok, img[np.clip(j, 0, n - 1), np.clip(i, 0, n - 1)], 0.0) * wx * wy
    return out


def regrid(img, n, extent=EXTENT):
    x, y = coords(n, extent)
    return sample(img, x, y, extent)


def carried(img, turn, n, extent=EXTENT):
    """img moved round the centre by turn(r) radians (counter-clockwise), on an n x n grid."""
    x, y = coords(n, extent)
    r = np.hypot(x, y)
    a = -turn(r)
    c, s = np.cos(a), np.sin(a)
    return sample(img, c * x - s * y, s * x + c * y, extent)


def ring_mean(img, extent=EXTENT, rings=128):
    n = img.shape[0]
    x, y = coords(n, extent)
    ring = np.minimum((np.hypot(x, y) / (extent * math.sqrt(2)) * rings).astype(np.int64), rings - 1)
    mean = np.bincount(ring.ravel(), weights=img.ravel(), minlength=rings) / np.maximum(np.bincount(ring.ravel(), minlength=rings), 1)
    return mean[ring]


def star_birth(sigma):
    """Where stars are born: Sigma^1.5 where the gas is squeezed above its ring's mean, rising from 1.2 to 2 times."""
    squeeze = sigma / np.maximum(ring_mean(sigma), 1e-12)
    return sigma ** 1.5 * np.clip((squeeze - 1.2) / 0.8, 0.0, 1.0)


def light_of_age(myr):
    """V-band light per unit mass formed, and the share of it that is blue, by age (a starburst's fading)."""
    return np.minimum(1.0, (np.maximum(myr, 3.0) / 3.0) ** -0.8), np.exp(-np.asarray(myr) / 80.0)


def knots(births, ages_myr, n, radius_ly, rng, count, extent=EXTENT):
    """Associations of the last 10 Myr: (x, y, light, ionising, size_ly) drawn from the birth maps."""
    young = [(b, a) for b, a in zip(births, ages_myr) if a < 10]
    if not young or count <= 0:
        return [np.zeros(0)] * 5
    weights = np.array([float(b.sum()) for b, _ in young])
    pick = rng.choice(len(young), count, p=weights / weights.sum())
    xs, ys, ages = [], [], []
    for k, (b, a) in enumerate(young):
        m = int(np.sum(pick == k))
        if not m:
            continue
        p = b.ravel() / b.sum()
        idx = rng.choice(p.size, m, p=p)
        j, i = np.divmod(idx, b.shape[0])
        cell = 2 * extent / b.shape[0]
        xs.append((i + rng.random(m)) * cell - extent)
        ys.append((j + rng.random(m)) * cell - extent)
        ages.append(np.full(m, a))
    x, y, age = (np.concatenate(v) for v in (xs, ys, ages))
    # brightness: dN/dL ~ L^-2 between 1 and 1000
    lum = 1.0 / (1.0 - rng.random(x.size) * 0.999)
    size = 25.0 * np.cbrt(lum)
    ion = lum * np.exp(-age / 5.0)
    return x, y, lum, ion, size


def old_disc(m, cfg, n, extent=EXTENT):
    x, y = coords(n, extent)
    r = np.hypot(x, y)
    rd = m["disc_scale"]
    # no rim: fades over the last tenth of the map, where the exponential is already a fiftieth of its middle
    fade = np.clip((extent - r) / (0.15 * extent), 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    rise = np.clip((r - cfg["r_scale"]) / (0.6 * cfg["r_scale"]), 0, 1)
    fall = np.clip((cfg["r_out"] - r) / 0.15, 0, 1)
    shape = rise * rise * (3 - 2 * rise) * fall * fall * (3 - 2 * fall)
    psi = cfg["m"] * (np.arctan2(y, x) - cfg["phase"]) + cfg["m"] * np.log(np.maximum(r, 1e-3)) / cfg["tanp"]
    arms = 1 + m.get("arm_contrast", 0.45) * shape * np.cos(psi)
    return np.exp(-r / rd) * arms * fade, 0.12 * np.exp(-r / (1.25 * rd)) * fade


def layers_from_flow(m, flow_dir, n, radius_ly, *, knot_count=8000, seed=0, extent=EXTENT):
    """The face-on layers (galaxy_maps.layers' keys) of a member whose gas is the flow in flow_dir."""
    with open(os.path.join(flow_dir, "flow.json"), encoding="utf-8") as fh:
        cfg = json.load(fh)["config"]
    f = np.load(os.path.join(flow_dir, "flow.npz"))
    sig = f["sigma"].astype(np.float64)
    times = f["times"]
    last = f["last"].astype(np.float64)
    T = float(times[-1])
    unit = myr_per_unit(radius_ly)
    ages = (T - times) * unit
    step = float(np.median(np.diff(times))) * unit if times.size > 1 else 5.0
    px_ly = 2 * extent * radius_ly / n
    rng = np.random.default_rng(int(m.get("seed", 0)) * 101 + seed)
    omega_p = cfg["omega"]
    rc = cfg["rc"]

    def drift(age_units):
        return lambda r: (1.0 / np.sqrt(r * r + rc * rc) - omega_p) * age_units

    old, thick = old_disc(m, cfg, n, extent)
    births = [star_birth(s) for s in sig]
    young = np.zeros((n, n))
    mid = np.zeros((n, n))
    moved_births = []
    for b, a in zip(births, ages):
        moved = carried(b, drift(a / unit), n, extent)
        moved_births.append(moved)
        # an association's own motions spread it at 5 km/s, from a birth cloud's 50 light-years
        spread_px = math.hypot(50.0, 5.0 * KM_S_MYR_LY * a) / px_ly
        light, blue = light_of_age(a)
        smooth = blur(moved, max(spread_px, 0.6)) * step
        young += smooth * light * blue
        mid += smooth * light * (1 - blue)
    kx, ky, klum, kion, ksize = knots(moved_births, ages, n, radius_ly, rng, knot_count, extent)
    knot_young = splat(kx, ky, klum, np.maximum(ksize / px_ly / 2, 0.6), n, extent) if kx.size else np.zeros((n, n))
    gas = regrid(np.maximum(last[..., 0], 0), n, extent) if last.shape[0] != n else np.maximum(last[..., 0], 0)
    hii = np.zeros((n, n))
    if kx.size:
        rs = 40.0 * np.cbrt(np.maximum(kion, 1e-6) / max(float(np.median(kion)), 1e-12))
        sources = splat(kx, ky, kion, np.clip(rs, 40.0, 400.0) / px_ly / 2, n, extent)
        lit = (gas / max(float(np.mean(gas[gas > gas.max() * 1e-4])), 1e-30)) ** 0.7
        hii = sources * lit
    # half the young light diffuse, half in the knots
    if young.sum() > 0 and knot_young.sum() > 0:
        young = 0.5 * young / young.sum() + 0.5 * knot_young / knot_young.sum()
    x, y = coords(n, extent)
    r = np.hypot(x, y)
    clear = np.clip(hii / max(float(np.percentile(hii, 99.5)), 1e-30), 0, 1) if hii.any() else 0.0
    dust = gas * np.exp(-r / 0.7) * (1 - 0.75 * clear)
    out = {"old": old, "thick": thick, "young": young, "mid": mid, "hii": hii, "dust": dust, "gas": gas}
    disc_light = float(np.sum(old))
    for name, share in zip(("young", "mid", "hii"), SHARES[m["kind"]]):
        total = float(np.sum(out[name]))
        out[name] = out[name] * (share * disc_light / total) if total > 0 else out[name]
    top = float(np.percentile(dust[dust > 0], 99.5)) if dust.any() else 1.0
    out["dust"] = dust * (m.get("tau", 3.0) / top)
    stats = {"knots": int(kx.size), "knot_ly": [float(ksize.min()), float(ksize.max())] if kx.size else None,
             "px_ly": px_ly, "ages_myr": [float(ages.min()), float(ages.max())], "unit_myr": unit}
    return out, stats


# the members' sizes, as bakedGalaxyScale.js REFERENCE has them: the site's catalogue's major axis (arcminutes) at
# a measured distance (Mpc: McQuinn et al. 2016 for M51 and M104, Anand et al. 2021 for NGC 1300, the EHT 2019 for M87);
# the radius is the distance times the tangent of half the axis
REFERENCE = {"spiral": (13.71, 8.58, "M51"), "barred": (5.96, 18.99, "NGC 1300"), "lenticular": (8.45, 9.55, "M104"),
             "elliptical": (7.11, 16.8, "M87")}
MLY_PER_MPC = 3.26156


def radius_ly(kind):
    arcmin, mpc, _ = REFERENCE[kind]
    return mpc * MLY_PER_MPC * 1e6 * math.tan(math.radians(arcmin / 60.0) / 2)


def main(argv=None):
    """Lay the layers of a member from its flow and draw it face on and at 60 degrees beside nothing (offline)."""
    import argparse
    from pathlib import Path

    from PIL import Image

    from galaxy_bake import spheroid_numbers
    from galaxy_family import member
    from galaxy_preview import render, to_srgb8

    ap = argparse.ArgumentParser()
    ap.add_argument("--flow", required=True)
    ap.add_argument("--member", default="spiral:1")
    ap.add_argument("--n", type=int, default=2048)
    ap.add_argument("--preview", type=int, default=1024)
    ap.add_argument("--knots", type=int, default=8000)
    ap.add_argument("--out", default="C:/houdini-space/galaxies/wip")
    a = ap.parse_args(argv)
    kind, seed = a.member.split(":")
    m = member(kind, int(seed))
    rly = radius_ly(kind)
    maps, stats = layers_from_flow(m, a.flow, a.n, rly, knot_count=a.knots)
    disc_light = float(np.sum(maps["old"]) + np.sum(maps["thick"])) * (2 * EXTENT / a.n) ** 2
    m["bulge"] = spheroid_numbers(m, disc_light)
    np.savez_compressed(Path(a.flow) / "layers.npz", **{k: v.astype(np.float32) for k, v in maps.items()})
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for view in (0, 60):
        img = render(maps, m, view, size=a.preview, steps=128)
        path = out / f"flow-{kind}-{seed}-{view}.jpg"
        Image.fromarray(to_srgb8(img, 1.2)).save(path, quality=92)
        path.with_suffix(".txt").write_text(
            f"offline (numpy march of layers laid from the gas flow), {kind} {seed} at {view} degrees; "
            f"radius {rly:,.0f} ly ({REFERENCE[kind][2]}), {2 * EXTENT * rly / a.preview:,.0f} ly a pixel; "
            f"{stats['knots']} associations of {stats['knot_ly'][0]:.0f} to {stats['knot_ly'][1]:.0f} ly. Not a game frame.\n"
            if stats["knot_ly"] else "offline\n")
    print(json.dumps(stats))


if __name__ == "__main__":
    main()
