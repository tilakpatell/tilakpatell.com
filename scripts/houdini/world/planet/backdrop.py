"""The planet round the heartland, for the stage's horizon: the published map's ground on the land's chart.

    python backdrop.py <recipe planet.json> <planet/map/vNNN> <land/region/vNNN> <out dir>
        [--inner-cell 125] [--outer-cell 1000] [--outer-km 640] [--blend-m 30000] [--ground-blend-m 6000]

The stage's frame is the land lane's chart (FINISH.md, 'The sphere'): azimuthal equidistant about the
anchor, x east, z = -north, metres of arc, y the radial height over the 5,232.5 km datum. The stage's
sphere.py bends every big mesh onto the sphere for the wide shots, so the backdrop is written flat in the
chart, exactly as land/region is, and is bent there with everything else.

Two grids, both square in the chart and centred on the anchor:
  inner  the largest square inside the 125 m window (near/), at --inner-cell. The heartland's window
         (land/region) is a hole in it: one ring of cells runs under the region's edge, tucked under the
         region's lowest ground there, and the vertices on the region's edge take the region's own height.
         Outside, the difference along the edge is carried out, smoothed more the farther it goes, and faded
         over --blend-m for heights (the heartland was made on its own, so the step can be hundreds of metres:
         spread over 30 km it is a grade of a few per cent) and --ground-blend-m for the ground (masks),
         so the two meet with no step. Toward its own edge the inner grid fades from the
         125 m ground to the 2 km map over 8 km, so it meets the outer grid exactly.
  outer  out to --outer-km at --outer-cell from the 2 km map (bilinear on the cube faces), the inner square
         a hole in it with the same one-ring overlap.
The ground is written as the land lane's own masks (rock, talus, gravel, pavement, varnish, sand, silt,
deposit, fresh, salt, ledge: land/region's primvars), so the surfaces lane's land material reads the
backdrop as it reads the region. They are made from the map's masks (rock, sand cover, salt, gravel,
dunes) with the slope and the drainage of the grid itself.

Writes inner.npz and outer.npz (heights, masks as uint8, the hole) and meta.json; backdrop_usd.py writes
the USD from them.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402

T0 = time.time()
GROUND = ["rock", "talus", "gravel", "pavement", "varnish", "sand", "silt", "deposit", "fresh", "salt", "ledge"]


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


class Chart:
    """The land's chart about the anchor: (x east, n north) metres of arc to unit directions, as sphere.py."""

    def __init__(self, lat, lon, R):
        self.R = R
        self.c = cube.dir_of_latlon(lat, lon)
        e, n = cube.east_north(self.c[None, :])
        self.e, self.n = e[0], n[0]

    def dirs(self, x, n):
        x = np.asarray(x, np.float64)
        n = np.asarray(n, np.float64)
        d = np.hypot(x, n)
        th = d / self.R
        k = np.where(d > 0, np.sin(th) / np.maximum(d, 1e-9), 1.0 / self.R)
        return (self.c * np.cos(th)[..., None] + (x * k)[..., None] * self.e + (n * k)[..., None] * self.n)


def bilinear(G, fy, fx):
    """G (H, W[, C]) at fractional rows fy, columns fx (clamped)."""
    H, W = G.shape[:2]
    x0 = np.clip(np.floor(fx).astype(np.int64), 0, W - 2)
    y0 = np.clip(np.floor(fy).astype(np.int64), 0, H - 2)
    ax = np.clip(fx - x0, 0, 1).astype(np.float32)
    ay = np.clip(fy - y0, 0, 1).astype(np.float32)
    if G.ndim == 3:
        ax, ay = ax[..., None], ay[..., None]
    g = lambda a, b: np.asarray(G[a, b], np.float32)
    return g(y0, x0) * (1 - ax) * (1 - ay) + g(y0, x0 + 1) * ax * (1 - ay) + g(y0 + 1, x0) * (1 - ax) * ay + g(y0 + 1, x0 + 1) * ax * ay


def sample_planet(H, M, d):
    """The 2 km map (H (6, N, N), M (6, N, N, 8)) at unit directions d (..., 3): heights and masks (0..1)."""
    f, s, t = cube.face_of(d)
    N = H.shape[1]
    fx = (s + 1) * 0.5 * N - 0.5
    fy = (t + 1) * 0.5 * N - 0.5
    h = np.zeros(f.shape, np.float32)
    m = np.zeros(f.shape + (M.shape[-1],), np.float32)
    for face in np.unique(f):
        k = f == face
        h[k] = bilinear(H[face], fy[k], fx[k])
        m[k] = bilinear(M[face], fy[k], fx[k]) / 255.0
    return h, m


class Region:
    """land/region vNNN through its heights.json: the 8 km tiles at 4 m (row 0 north)."""

    def __init__(self, d):
        self.d = Path(d)
        meta = json.loads((self.d / "meta.json").read_text())
        w = meta["window"]
        self.x0, self.n0, self.sx, self.sn = w["x0"], w["z0"], w["sizeX"], w["sizeZ"]
        self.cell = meta["cell"]
        self.core = meta["tiles"]["core"]
        self.nx, self.nn = meta["tiles"]["nx"], meta["tiles"]["nz"]
        self.samples = meta["tiles"]["samples"]

    def inside(self, x, n, pad=0.0):
        return (x >= self.x0 - pad) & (x <= self.x0 + self.sx + pad) & (n >= self.n0 - pad) & (n <= self.n0 + self.sn + pad)

    def sample(self, x, n, fields, filt=None):
        """Fields of the tiles at chart points inside the window; filt maps (name, array) to a filtered array."""
        out = {k: np.full(x.shape, np.nan, np.float32) for k in fields}
        ti = np.clip(((x - self.x0) // self.core).astype(np.int64), 0, self.nx - 1)
        tk = np.clip(((n - self.n0) // self.core).astype(np.int64), 0, self.nn - 1)
        for i in range(self.nx):
            for k in range(self.nn):
                sel = (ti == i) & (tk == k)
                if not sel.any():
                    continue
                tx0 = self.x0 + i * self.core
                tn1 = self.n0 + (k + 1) * self.core
                fx = (x[sel] - tx0) / self.cell
                fy = (tn1 - n[sel]) / self.cell
                for name in fields:
                    base = name.split(":")[0]
                    a = np.load(self.d / "tiles" / f"t_{i}_{k}" / f"{base}.npy", mmap_mode="r")
                    if filt is not None:
                        a = filt(name, a)
                    out[name][sel] = bilinear(a, fy, fx)
        return out


@njit(cache=True)
def d8_area(h, cell):
    """Drained area (m2) by steepest descent on a grid; flats and pits keep their own."""
    H, W = h.shape
    order = np.argsort(-h.ravel())
    A = np.full(H * W, cell * cell, np.float64)
    for q in order:
        j, i = q // W, q % W
        best, bq = 0.0, -1
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                if dj == 0 and di == 0:
                    continue
                jj, ii = j + dj, i + di
                if jj < 0 or ii < 0 or jj >= H or ii >= W:
                    continue
                g = (h[j, i] - h[jj, ii]) / (cell * math.sqrt(dj * dj + di * di))
                if g > best:
                    best, bq = g, jj * W + ii
        if bq >= 0:
            A[bq] += A[q]
    return A.reshape(H, W)


def ground(h, m, cell):
    """The land lane's masks (GROUND) from the map's masks m (..., 8: rock, sand cover, salt, gravel, dunes,
    wind e, wind n, province; 0..1) and the grid's own slope and drainage. Slopes on a coarse grid are
    gentler than the 4 m land's, so the cut-offs scale with the cell (about 25 degrees of ground at 4 m)."""
    gy, gx = np.gradient(h.astype(np.float64), cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy))).astype(np.float32)
    k = (125.0 / cell) ** 0.35
    rockm, cover, salt, grav, dunes = (np.clip(m[..., c], 0, 1) for c in range(5))
    sand = np.clip(np.maximum(cover, dunes), 0, 1)
    steep = ss(9 * k, 22 * k, slope)
    rock = np.clip(steep * (1 - sand) * (1 - salt) * (0.55 + 0.45 * rockm), 0, 1)
    talus = ss(4 * k, 12 * k, slope) * (1 - rock) * (1 - sand) * (1 - salt) * np.clip(0.3 + rockm, 0, 1)
    free = (1 - sand) * (1 - salt) * (1 - rock)
    gravel = np.clip(free * np.clip(grav + 0.45 * rockm + 0.25, 0, 1), 0, 1)
    pavement = np.clip(free * (1 - talus) * np.clip(0.75 * grav + 0.6 * rockm, 0, 1), 0, 1)
    varnish = np.clip(0.8 * pavement + 0.4 * rock, 0, 1)
    A = d8_area(h.astype(np.float64), cell)
    chan = ss(math.log10(2e6), math.log10(5e7), np.log10(A)).astype(np.float32)
    flat = 1 - ss(1.5 * k, 5 * k, slope)
    fresh = np.clip(chan * (1 - salt) * (1 - 0.6 * sand), 0, 1)
    deposit = np.clip(chan * flat * free * 0.8, 0, 1)
    around = ndimage.gaussian_filter(salt, 3000.0 / cell)
    silt = np.clip((around - salt) * 3 + 0.5 * deposit * flat, 0, 1) * (1 - sand)
    ledge = np.zeros_like(h, np.float32)
    out = dict(rock=rock, talus=talus, gravel=gravel, pavement=pavement, varnish=varnish, sand=sand * (1 - rock),
               silt=silt, deposit=deposit, fresh=fresh, salt=salt, ledge=ledge)
    return np.stack([out[g].astype(np.float32) for g in GROUND], -1), slope


def carry(mask_edge, delta, blend_cells, scale=None):
    """Each cell takes the delta of its nearest edge cell, smoothed more the farther it lies (so a change
    along the edge does not run out as a streak), faded to nothing over blend_cells. scale (same shape, > 0):
    the fade reads dist x scale, so its front lies at blend_cells / scale, not parallel to a straight edge
    (landform.front_scale). Returns (carried, dist x scale)."""
    dist, (jj, ii) = ndimage.distance_transform_edt(~mask_edge, return_indices=True)
    if scale is not None:
        dist = dist * scale
    C = delta[jj, ii]
    w = ss(0.0, 1.0, 1.0 - dist / blend_cells)
    out = C.copy()
    lo, s = np.zeros_like(dist), 1.0
    while s < blend_cells / 2:
        s2 = s * 2
        b = int(2 * s2) | 1                 # three box passes: close to a gaussian of sigma s2, at any size
        size = (b, b) + ((1,) if C.ndim == 3 else ())
        blurred = C
        for _ in range(3):
            blurred = ndimage.uniform_filter(blurred, size, mode="nearest")
        t = np.clip((dist - 2 * s) / (2 * s2 - 2 * s), 0, 1)
        out = out * (1 - (t[..., None] if C.ndim == 3 else t)) + blurred * (t[..., None] if C.ndim == 3 else t)
        s = s2
    return out * (w[..., None] if C.ndim == 3 else w), dist


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("map")
    ap.add_argument("region")
    ap.add_argument("out")
    ap.add_argument("--inner-cell", type=float, default=125.0)
    ap.add_argument("--outer-cell", type=float, default=1000.0)
    ap.add_argument("--outer-km", type=float, default=640.0)
    ap.add_argument("--blend-m", type=float, default=30000.0)
    ap.add_argument("--ground-blend-m", type=float, default=6000.0)
    ap.add_argument("--edge-blend-m", type=float, default=8000.0)
    a = ap.parse_args()
    recipe = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    R = recipe["body"]["radiusKm"] * 1000.0
    reg = recipe["region"]
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    src = Path(a.map)
    pm = json.loads((src / "meta.json").read_text())
    nm = pm["near"]
    chart = Chart(reg["centreLatDeg"], reg["centreLonDeg"], R)
    H = np.load(src / "planet" / "height.npy", mmap_mode="r")
    M = np.load(src / "planet" / "masks.npy", mmap_mode="r")
    NH = np.load(src / "near" / "height.npy")
    NM = np.load(src / "near" / "masks.npy")
    NF, i0, j0, nn = nm["faceSamples"], nm["i0"], nm["j0"], nm["size"]
    Rg = Region(a.region)
    log(f"map {pm['version']}, near {nn} x {nn} at {nm['cellM']} m; region {Rg.sx / 1000:.0f} x {Rg.sn / 1000:.0f} km at {Rg.cell} m")

    def near_frac(d):
        f, s, t = cube.face_of(d)
        return f, (t + 1) * 0.5 * NF - 0.5 - j0, (s + 1) * 0.5 * NF - 0.5 - i0

    # 1. the inner square: the largest, in whole outer cells, that the 125 m window holds ------------------
    oc, ic = a.outer_cell, a.inner_cell
    L = oc
    while True:
        e = np.linspace(-(L + oc), L + oc, 801)
        ring = np.concatenate([np.stack([e, np.full_like(e, -(L + oc))], 1), np.stack([e, np.full_like(e, L + oc)], 1),
                               np.stack([np.full_like(e, -(L + oc)), e], 1), np.stack([np.full_like(e, L + oc), e], 1)])
        f, fy, fx = near_frac(chart.dirs(ring[:, 0], ring[:, 1]))
        if not ((f == 0).all() and (fy >= 2).all() and (fx >= 2).all() and (fy <= nn - 3).all() and (fx <= nn - 3).all()):
            break
        L += oc
    log(f"inner square +-{L / 1000:.0f} km at {ic} m")
    xs = np.arange(-L, L + ic / 2, ic)
    X, N = np.meshgrid(xs, xs)              # row r: north = xs[r] (row 0 south), column: east
    d = chart.dirs(X, N)
    f, fy, fx = near_frac(d)
    h = bilinear(NH, fy, fx)
    m = bilinear(NM, fy, fx) / 255.0
    ph, pmk = sample_planet(H, M, d)
    # toward the square's edge, from the 125 m ground to the 2 km map
    edge_d = np.minimum(L - np.abs(X), L - np.abs(N))
    we = ss(0.0, 1.0, edge_d / a.edge_blend_m).astype(np.float32)
    h = h * we + ph * (1 - we)
    m = m * we[..., None] + pmk * (1 - we[..., None])
    log("inner ground read")

    # 2. the region's hole, its edge and the ring under it ------------------------------------------------
    on_x = (np.isclose(X, Rg.x0) | np.isclose(X, Rg.x0 + Rg.sx)) & (N >= Rg.n0 - 1e-6) & (N <= Rg.n0 + Rg.sn + 1e-6)
    on_n = (np.isclose(N, Rg.n0) | np.isclose(N, Rg.n0 + Rg.sn)) & (X >= Rg.x0 - 1e-6) & (X <= Rg.x0 + Rg.sx + 1e-6)
    edge = on_x | on_n
    inside = Rg.inside(X, N) & ~edge
    deep = Rg.inside(X, N, pad=-ic * 1.01)
    under = inside & ~deep                  # one ring of vertices under the region's edge
    assert edge.sum() > 0, "the region's edge must lie on the inner grid (its window on whole cells)"
    foot = int(round(ic / Rg.cell))
    sel = edge | under
    rx, rn = X[sel], N[sel]
    exact = Rg.sample(rx, rn, ["height"])["height"]
    low = Rg.sample(rx, rn, ["height:min"], filt=lambda nm_, arr: ndimage.minimum_filter(np.asarray(arr), 2 * foot + 1))["height:min"]
    sm = Rg.sample(rx, rn, ["height:mean"] + [g + ":mean" for g in GROUND if g != "ledge"],
                   filt=lambda nm_, arr: ndimage.uniform_filter(np.asarray(arr, np.float32), foot + 1))
    log(f"region read on {sel.sum():,} vertices")
    E = np.zeros(X.shape, np.float32)
    E[sel] = exact
    LO = np.zeros(X.shape, np.float32)
    LO[sel] = low
    SM = np.zeros(X.shape, np.float32)
    SM[sel] = sm["height:mean"]
    RG = np.zeros(X.shape + (len(GROUND),), np.float32)
    for c, g in enumerate(GROUND):
        if g != "ledge":
            RG[sel, c] = sm[g + ":mean"]
    # the difference along the edge, smoothed along it, carried outward and faded
    dh = np.where(edge, SM - h, 0).astype(np.float32)
    dh = np.where(edge, ndimage.gaussian_filter(dh, 3) / np.maximum(ndimage.gaussian_filter(edge.astype(np.float32), 3), 1e-6), 0)
    outside = ~Rg.inside(X, N)
    blend_cells = a.blend_m / ic
    cdh, dist = carry(edge, dh, blend_cells)
    step = (SM - h)[edge]
    h = np.where(outside, h + cdh, h)
    # the ground from the heights as they now stand, then its own difference along the edge carried out
    gm, slope = ground(h, m, ic)
    dg = np.where(edge[..., None], RG - gm, 0).astype(np.float32)
    for c in range(dg.shape[-1]):
        dg[..., c] = np.where(edge, ndimage.gaussian_filter(dg[..., c], 3) / np.maximum(ndimage.gaussian_filter(edge.astype(np.float32), 3), 1e-6), 0)
    log(f"step along the region's edge before the seam: median {np.median(np.abs(step)):.1f} m, p95 {np.percentile(np.abs(step), 95):.1f} m, max {np.abs(step).max():.1f} m")
    cdg, _ = carry(edge, dg, a.ground_blend_m / ic)
    gm = np.where(outside[..., None], np.clip(gm + cdg, 0, 1), gm)
    h = np.where(edge, E, h)
    h = np.where(under, LO - 1.0, h)
    gm = np.where((edge | under)[..., None], np.clip(RG, 0, 1), gm)
    hole_v = deep                           # vertices not written: a quad with any corner among them is dropped
    # the step left between the edge (the region's own height) and the first ring outside
    ring1 = (dist > 0.5) & (dist < 1.5) & outside
    jj, ii = np.nonzero(ring1)
    nb = []
    for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        j2, i2 = np.clip(jj + dj, 0, X.shape[0] - 1), np.clip(ii + di, 0, X.shape[1] - 1)
        k = edge[j2, i2]
        nb.append(np.abs(h[jj[k], ii[k]] - h[j2[k], i2[k]]))
    nb = np.concatenate(nb)
    gy, gx = np.gradient(h, ic)
    elsewhere = np.abs(gx[outside & (dist > blend_cells)]) * ic
    log(f"step edge to first ring: median {np.median(nb):.1f} m, p95 {np.percentile(nb, 95):.1f} m; neighbours elsewhere median {np.median(elsewhere):.1f} m, p95 {np.percentile(elsewhere, 95):.1f} m")
    np.savez(out / "inner.npz", x0=-L, cell=ic, n=len(xs), height=h.astype(np.float32),
             ground=np.clip(np.round(gm * 255), 0, 255).astype(np.uint8), hole=hole_v)
    inner_meta = dict(halfM=L, cellM=ic, samples=len(xs), regionEdgeStepM=dict(median=float(np.median(np.abs(step))), p95=float(np.percentile(np.abs(step), 95))),
                      seamStepM=dict(median=float(np.median(nb)), p95=float(np.percentile(nb, 95)), max=float(nb.max())),
                      neighbourStepElsewhereM=dict(median=float(np.median(elsewhere)), p95=float(np.percentile(elsewhere, 95))),
                      heightRangeM=[float(h[~deep].min()), float(h[~deep].max())])
    IH = h
    log("inner written")
    del d, m, pmk, gm, cdg, dg, RG

    # 3. the outer square ----------------------------------------------------------------------------------
    Lo = math.ceil(a.outer_km * 1000 / oc) * oc
    xo = np.arange(-Lo, Lo + oc / 2, oc)
    XO, NO = np.meshgrid(xo, xo)
    do = chart.dirs(XO, NO)
    oh, om = sample_planet(H, M, do)
    og, _ = ground(oh, om, oc)
    onb = (np.abs(XO) <= L + 1e-6) & (np.abs(NO) <= L + 1e-6) & ((np.isclose(np.abs(XO), L) & (np.abs(NO) <= L + 1e-6)) | (np.isclose(np.abs(NO), L) & (np.abs(XO) <= L + 1e-6)))
    odeep = (np.abs(XO) < L - oc * 1.01) & (np.abs(NO) < L - oc * 1.01)
    ounder = (np.abs(XO) < L - 1e-6) & (np.abs(NO) < L - 1e-6) & ~odeep
    # the inner grid's own heights where the two meet; under the inner square, its lowest ground less 2 m
    r = int(round(oc / ic))
    ji = np.clip(np.round((NO + L) / ic).astype(np.int64), 0, len(xs) - 1)
    ii_ = np.clip(np.round((XO + L) / ic).astype(np.int64), 0, len(xs) - 1)
    oh = np.where(onb, IH[ji, ii_], oh)
    ilow = ndimage.minimum_filter(IH, 2 * r + 1)
    oh = np.where(ounder, ilow[ji, ii_] - 2.0, oh)
    np.savez(out / "outer.npz", x0=-Lo, cell=oc, n=len(xo), height=oh.astype(np.float32),
             ground=np.clip(np.round(og * 255), 0, 255).astype(np.uint8), hole=odeep)
    log(f"outer square +-{Lo / 1000:.0f} km at {oc} m written; heights {float(oh[~odeep].min()):.0f}..{float(oh[~odeep].max()):.0f} m")
    meta = dict(what="the planet round the heartland in the land's chart (backdrop.py)", map=pm["version"], region=str(a.region),
                radiusM=R, anchorLatLon=[reg["centreLatDeg"], reg["centreLonDeg"]],
                chart="azimuthal equidistant, metres of arc, x east, z = -north, y radial height over the datum; flat here, bent by the stage's sphere.py",
                regionWindow=dict(x0=Rg.x0, z0=Rg.n0, sizeX=Rg.sx, sizeZ=Rg.sn), blendM=a.blend_m, groundBlendM=a.ground_blend_m, edgeBlendM=a.edge_blend_m,
                inner=inner_meta, outer=dict(halfM=Lo, cellM=oc, samples=len(xo)), ground=GROUND)
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    preview(out / "inner.npz", out / "inner.png")
    preview(out / "outer.npz", out / "outer.png")
    log("done")


# rough colours of each ground (sRGB), for the look-down previews only: the stage's own material decides the render
SWATCH = dict(rock=(150, 112, 80), talus=(140, 108, 80), gravel=(160, 128, 96), pavement=(118, 90, 64), varnish=(0, 0, 0),
              sand=(198, 160, 116), silt=(192, 172, 142), deposit=(176, 146, 110), fresh=(200, 176, 140), salt=(226, 221, 211), ledge=(0, 0, 0))


def preview(npz, png, width=1400):
    from PIL import Image
    z = np.load(npz)
    h, g, hole = z["height"], z["ground"].astype(np.float32) / 255, z["hole"]
    k = max(1, h.shape[0] // width)
    h, g, hole = h[::k, ::k], g[::k, ::k], hole[::k, ::k]
    cell = float(z["cell"]) * k
    base = np.full(h.shape + (3,), 150.0, np.float32)
    order = ["gravel", "pavement", "talus", "rock", "deposit", "fresh", "silt", "sand", "salt"]
    for name in order:
        w = g[..., GROUND.index(name)][..., None]
        base = base * (1 - w) + np.array(SWATCH[name], np.float32) * w
    base *= (1 - 0.3 * g[..., GROUND.index("varnish")])[..., None]
    gy, gx = np.gradient(h.astype(np.float64), cell)
    nrm = np.stack([-gx, -gy, np.ones_like(gx)], -1)          # rows run north: +gy is north
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    sun = np.array([math.cos(math.radians(30)) * math.sin(math.radians(110)), math.cos(math.radians(30)) * math.cos(math.radians(110)), math.sin(math.radians(30))])
    shade = np.clip(nrm @ sun, 0, 1) / sun[2]
    img = np.clip(base * (0.35 + 0.65 * shade)[..., None], 0, 255)
    img[hole] = (40, 40, 60)
    Image.fromarray(img[::-1].astype(np.uint8)).save(png)


if __name__ == "__main__":
    main()
