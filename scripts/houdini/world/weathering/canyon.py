"""The canyon's wear, as layers the stage can switch on.

    hython canyon.py [--parts bank,drift,walls] [--version v001] [--publish]
        [--master C:/Users/tilak/tatooine-master] [--kit rock_face_01 ...]

Run it with the PC's line (PLAN.md): OMP_NUM_THREADS=4 ... nice -n 10 hython.

Each part has a cause, and each is its own layer:

  bank    sand banked against the stones on the ground. The stones and the
          maps of where they touch are placement's (placement/contact/*.npy:
          collar, lee, mound). This part turns those maps into sand at its
          true depth (millimetres to centimetres), on the drawn ground
          (surfaces' patches, 5 mm), as a mesh of 5 cm whose rim goes under
          the ground: the sand meets the ground in a line and never floats.
  drift   sand in the lee of the land's own forms, from the region's wind
          (planet/wind.json, from 250 degrees, wandering 25 either side): the
          lee of every ledge, block and bank fills under a line that falls at
          13 degrees from its crest, never steeper than sand stands (32
          degrees), at most 0.6 m deep (land keeps every form over 1 m), thin
          in the active channel. A mesh of 0.25 m with the wash sand's own
          material.
  walls   on the land's wall meshes (land/mouth-v2/walls): desert varnish where
          the face is old and steep, dark streaks where water from a ledge
          ran down it, dust on every top. Primvars on the meshes and a
          weathered copy of the rock's clean material, with no displacement
          (the meshes are 0.2 m already).
  kit     the same three on scanned cliff pieces (walls/kit/<id>), in the
          piece's own frame (y up): a weathered piece that references the
          clean one, for the walls lane to lay instead of it.

Out: <master>/weathering/out/canyon/<version>/{bank,drift,walls}.usdc, looks.usda,
meta.json, masks; <master>/weathering/out/kit/<id>/<version>/piece.usda. The
pointers the stage reads are written only with --publish (new file, then
os.replace): out/mouth-v2/canyon_<part>.usda and out/canyon/current.json.
They live in out/mouth-v2/ and not in out/ itself, because the stage's
assemble.py takes every out/*.usd* into the live stage, which still stands on
land version 1 (NEWS 11:17 UTC: nothing new is laid out on version 1).

Frame: region metres, x east, z north; USD (x, y, z) = (east, up, -north).
Each mesh keeps its points near its own corner and a double translate puts
it in place. Every random choice is from the recipe seed and the place.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import causes as C  # noqa: E402

RECIPE = os.path.join(HERE, "..", "recipes", "tatooine", "weathering.json")
MASTER = "C:/Users/tilak/tatooine-master"


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}] canyon:", *a, flush=True)


# ================================================================ rasters

def bilinear(A, r, c):
    """A sampled at float rows r and columns c, clamped at the edges."""
    nr, nc = A.shape[-2:]
    r = np.clip(r, 0, nr - 1.000001)
    c = np.clip(c, 0, nc - 1.000001)
    r0 = np.floor(r).astype(np.int64)
    c0 = np.floor(c).astype(np.int64)
    fr = (r - r0).astype(np.float32)
    fc = (c - c0).astype(np.float32)
    a = np.asarray(A[..., r0, c0], np.float32)
    b = np.asarray(A[..., r0, c0 + 1], np.float32)
    d = np.asarray(A[..., r0 + 1, c0], np.float32)
    e = np.asarray(A[..., r0 + 1, c0 + 1], np.float32)
    return (a * (1 - fc) + b * fc) * (1 - fr) + (d * (1 - fc) + e * fc) * fr


class Land:
    """land/<tile>: height and masks, 1 m, row 0 north, corner-aligned."""

    def __init__(self, folder):
        self.folder = folder
        meta = json.load(open(os.path.join(folder, "meta.json")))
        w = meta["window"]
        self.x0, self.z0, self.size, self.cell = w["x0"], w["z0"], w["size"], meta["cell"]
        self.n = meta["samples"]
        self.maps = {}

    def get(self, name):
        if name not in self.maps:
            self.maps[name] = np.load(os.path.join(self.folder, f"{name}.npy"), mmap_mode="r")
        return self.maps[name]

    def sample(self, name, x, z):
        r = (self.z0 + self.size - z) / self.cell
        c = (x - self.x0) / self.cell
        return bilinear(self.get(name), r, c)


class Patch:
    """surfaces/ground-v2/<shot>: the drawn ground, 5 mm, row 0 north; eastM,
    northM its south-west corner."""

    def __init__(self, folder):
        j = json.load(open(os.path.join(folder, "ground.json")))
        self.name = j["shot"]
        self.x0, self.z0, self.size, self.cell = j["eastM"], j["northM"], j["sizeM"], j["cellM"]
        self.h = np.load(os.path.join(folder, "height.npy"), mmap_mode="r")

    def inside(self, x, z, margin=0.1):
        return ((x >= self.x0 + margin) & (x <= self.x0 + self.size - margin)
                & (z >= self.z0 + margin) & (z <= self.z0 + self.size - margin))

    def sample(self, x, z):
        r = (self.z0 + self.size - z) / self.cell
        c = (x - self.x0) / self.cell
        return bilinear(self.h, r, c)


def patches_of(master, rs):
    root = os.path.join(master, rs["patches"])
    out = []
    for name in sorted(os.listdir(root)):
        d = os.path.join(root, name)
        if os.path.exists(os.path.join(d, "ground.json")) and os.path.exists(os.path.join(d, "height.npy")):
            out.append(Patch(d))
    return out


def ground_height(land, patches, x, z, walls=None):
    """The ground things stand on: a patch where one reaches, the land's wall
    meshes where they are, the land beyond (NEWS 11:17 UTC). Also says where a
    patch was used."""
    h = land.sample("height", x, z)
    src = np.zeros(h.shape, np.int8)
    if walls is not None:
        wh = walls.sample(x, z)
        ok = np.isfinite(wh)
        h[ok] = wh[ok]
        src[ok] = 1
    for p in patches:
        m = p.inside(x, z)
        if m.any():
            h[m] = p.sample(x[m], z[m])
            src[m] = 2
    return h, src


class WallHeights:
    """The land's wall meshes as a height raster (the top of the points in each
    cell): they are 0.2 m, where the land's raster is 1 m."""

    def __init__(self, meshes, x0, z0, cell, shape):
        self.x0, self.z0, self.cell = x0, z0, cell
        H = np.full(shape, -np.inf, np.float32)
        for m in meshes:
            P = m["P"]
            c = np.round((P[:, 0] - x0) / cell).astype(np.int64)
            r = np.round((-P[:, 2] - z0) / cell).astype(np.int64)
            ok = (r >= 0) & (r < shape[0]) & (c >= 0) & (c < shape[1])
            np.maximum.at(H, (r[ok], c[ok]), P[ok, 1].astype(np.float32))
        self.H = np.where(np.isfinite(H), H, np.nan)

    def sample(self, x, z):
        r = np.round((z - self.z0) / self.cell).astype(np.int64)
        c = np.round((x - self.x0) / self.cell).astype(np.int64)
        ok = (r >= 0) & (r < self.H.shape[0]) & (c >= 0) & (c < self.H.shape[1])
        out = np.full(x.shape, np.nan, np.float32)
        out[ok] = self.H[r[ok], c[ok]]
        return out


def wind_vector(deg_toward):
    t = math.radians(deg_toward)
    return math.sin(t), math.cos(t)            # east, north


def streak_noise(X, Z, toward_deg, along, across, seed, octaves=2):
    """Noise stretched along the wind: streamers, a few centimetres wide."""
    wx, wz = wind_vector(toward_deg)
    u = X * wx + Z * wz
    v = X * wz - Z * wx
    P = np.stack([u.ravel() / along, v.ravel() / across, np.zeros(u.size)], 1)
    return C.value_noise(P, 1.0, seed, octaves).reshape(X.shape).astype(np.float32)


def place_noise(X, Z, scale, seed, octaves=2):
    P = np.stack([X.ravel(), Z.ravel(), np.zeros(X.size)], 1)
    return C.value_noise(P, scale, seed, octaves).reshape(X.shape).astype(np.float32)


def dilate(mask, steps=1):
    m = mask.copy()
    for _ in range(steps):
        n = m.copy()
        n[1:] |= m[:-1]
        n[:-1] |= m[1:]
        n[:, 1:] |= m[:, :-1]
        n[:, :-1] |= m[:, 1:]
        m = n
    return m


def clustered(mask, least):
    """Only cells with at least `least` of their 8 neighbours set: no lone specks."""
    if not least:
        return mask
    P = np.pad(mask, 1).astype(np.int8)
    n = sum(P[1 + dr: 1 + dr + mask.shape[0], 1 + dc: 1 + dc + mask.shape[1]]
            for dr in (-1, 0, 1) for dc in (-1, 0, 1) if dr or dc)
    return mask & (n >= least)


def shifted(A, dr, dc):
    """B[r, c] = A[r - dr, c - dc], bilinear, the edges held."""
    ir, ic = math.floor(dr), math.floor(dc)
    fr, fc = dr - ir, dc - ic
    nr, nc = A.shape
    pad = max(abs(ir) + 2, abs(ic) + 2)
    P = np.pad(A, pad, mode="edge")

    def take(i, j):
        return P[pad - i: pad - i + nr, pad - j: pad - j + nc]
    return ((1 - fr) * ((1 - fc) * take(ir, ic) + fc * take(ir, ic + 1))
            + fr * ((1 - fc) * take(ir + 1, ic) + fc * take(ir + 1, ic + 1)))


def feather(D, keep, cells, power=0.8):
    """Taper a body's depth from its core to zero over `cells` cells outside its edge.
    Returns the new depth and the mask of every cell that keeps any sand."""
    core = keep.copy()
    a = core.astype(np.float32)
    layer = core
    for i in range(1, cells + 1):
        layer = dilate(layer) & ~core
        a[layer] = (1.0 - i / (cells + 1.0)) ** power
    return (D * a).astype(np.float32), a > 0


# ================================================================ grid meshes

def grid_mesh(X, Z, T, keep, ring, Tn=None):
    """A mesh over a grid (rows south first): vertices where keep or ring, quads
    whose four corners are kept and at least one is not ring. Points in the USD
    frame relative to the grid's south-west corner."""
    use = keep | ring
    q = use[:-1, :-1] & use[:-1, 1:] & use[1:, :-1] & use[1:, 1:]
    q &= keep[:-1, :-1] | keep[:-1, 1:] | keep[1:, :-1] | keep[1:, 1:]
    vid = np.full(use.shape, -1, np.int64)
    used = np.zeros(use.shape, bool)
    used[:-1, :-1] |= q
    used[:-1, 1:] |= q
    used[1:, :-1] |= q
    used[1:, 1:] |= q
    vid[used] = np.arange(int(used.sum()))
    r, c = np.nonzero(q)
    faces = np.stack([vid[r, c], vid[r, c + 1], vid[r + 1, c + 1], vid[r + 1, c]], 1)
    x0, z0 = float(X[0, 0]), float(Z[0, 0])
    P = np.stack([X[used] - x0, T[used], -(Z[used] - z0)], 1).astype(np.float32)
    # normals from the slopes of the sand's own surface (Tn: the rim not sunk),
    # so the rim that goes under the ground does not shade the sand dark
    Tn = T if Tn is None else Tn
    dz = Z[1, 0] - Z[0, 0]
    dx = X[0, 1] - X[0, 0]
    gx = np.gradient(Tn, dx, axis=1)
    gz = np.gradient(Tn, dz, axis=0)
    N = np.stack([-gx[used], np.ones(int(used.sum())), gz[used]], 1)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    return dict(P=P, N=N.astype(np.float32), faces=faces, used=used, origin=(x0, z0))


# ================================================================ bank

def bank(master, rs, land, patches, toward, seed):
    """Sand banked against stones, from placement's contact maps."""
    b = rs["bank"]
    pieces = []
    for name in ("ground", "wall", "walk-wash"):
        jp = os.path.join(master, rs["contact"], f"{name}.json")
        if not os.path.exists(jp):
            continue
        j = json.load(open(jp))
        a = np.load(os.path.join(master, rs["contact"], f"{name}.npy"), mmap_mode="r")
        x0, z0, size = j["box"]
        cell = j["cellM"]
        n = a.shape[1]
        ch = {k: np.asarray(a[i], np.float32) for i, k in enumerate(j["channels"])}
        xs = x0 + np.arange(n) * cell
        zs = z0 + np.arange(n) * cell
        X, Z = np.meshgrid(xs, zs)
        g, src = ground_height(land, patches, X, Z)
        covered = src == 2
        if not covered.any():
            log(f"bank {name}: no drawn ground under it, left out")
            continue
        fray = streak_noise(X, Z, toward, b["frayAlongM"], b["frayAcrossM"], seed + 11)
        lee = ch.get("lee", 0) * np.clip(1 + b["frayAmount"] * fray, 0, 1.6)
        lee = np.clip(lee, 0, 1)
        depth = b["collarM"] * ch.get("collar", 0) ** b["collarPow"] + b["leeM"] * lee ** b["leePow"]
        if "mound" in ch and b.get("useMound", True):
            depth = depth + b["moundM"] * ch["mound"] ** 1.2
        depth = np.where(covered, depth, 0).astype(np.float32)
        # sand slides to its own slope: one 3 x 3 mean, so a one-cell tail is no ridge
        Pd = np.pad(depth, 1, mode="edge")
        depth = sum(Pd[1 + dr: 1 + dr + n, 1 + dc: 1 + dc + n] for dr in (-1, 0, 1) for dc in (-1, 0, 1)) / 9.0
        keep = clustered(depth >= b["minM"], b.get("clusterMin", 0))
        ring = dilate(keep) & ~keep & covered
        depth = np.where(keep, depth, 0).astype(np.float32)
        T = np.where(keep, g + depth, g - b["sinkM"]).astype(np.float32)
        m = grid_mesh(X, Z, T, keep, ring, Tn=g + depth)
        m["depth"] = depth[m["used"]]
        m["name"] = name.replace("-", "_")
        share = float(covered.mean())
        vol = float(depth.sum() * cell * cell)
        # where to look: the 3 m square with the most sand
        k = int(round(3.0 / cell))
        # at least 4 m inside the drawn ground, so a look never sees a patch's edge
        kk = int(round(8.0 / cell))
        cc = np.cumsum(np.cumsum(np.pad(covered.astype(np.float32), ((1, 0), (1, 0))), 0), 1)
        full = np.zeros_like(covered)
        full[kk // 2: kk // 2 + n - kk + 1, kk // 2: kk // 2 + n - kk + 1] = (
            cc[kk:, kk:] - cc[:-kk, kk:] - cc[kk:, :-kk] + cc[:-kk, :-kk]) >= kk * kk - 0.5
        stones = np.where(full, b["collarM"] * ch.get("collar", 0) + b["leeM"] * lee, 0)
        cs = np.cumsum(np.cumsum(np.pad(stones, ((1, 0), (1, 0))), 0), 1)
        win = cs[k:, k:] - cs[:-k, k:] - cs[k:, :-k] + cs[:-k, :-k]
        ri, ci = np.unravel_index(int(np.argmax(win)), win.shape)
        look = [float(x0 + (ci + k / 2) * cell), float(z0 + (ri + k / 2) * cell),
                float(g[min(ri + k // 2, n - 1), min(ci + k // 2, n - 1)])]
        m["stats"] = dict(box=[x0, z0, size], cellM=cell, onDrawnGround=round(share, 3),
                          sandCells=int(keep.sum()), volumeM3=round(vol, 3),
                          maxDepthM=round(float(depth.max()), 4), faces=int(len(m["faces"])), look=look)
        log(f"bank {name}: {m['stats']}")
        if len(m["faces"]):
            pieces.append(m)
    return pieces


# ================================================================ drift

def envelope(g, toward, cell, reach, slope):
    """S(p) = max over d in [0, reach] of g(p - d w) - d slope: the line that
    falls from every crest downwind. Doubling: exact for a linear fall."""
    wx, wz = wind_vector(toward)
    S = g.copy()
    step = 1
    while step * cell <= reach:
        s = step * cell
        up = shifted(S, s * wz / cell, s * wx / cell)
        np.maximum(S, up - s * slope, out=S)
        step *= 2
    return S


def repose(g, T, cell, slope, rounds=8):
    """No sand face steeper than repose: T <= neighbour + distance x slope, T >= g."""
    for _ in range(rounds):
        P = np.pad(T, 1, mode="edge")
        lim = T.copy()
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                if dr == 0 and dc == 0:
                    continue
                d = cell * math.hypot(dr, dc)
                nb = P[1 + dr: 1 + dr + T.shape[0], 1 + dc: 1 + dc + T.shape[1]]
                np.minimum(lim, nb + d * slope, out=lim)
        T = np.maximum(lim, g)
    return T


def drift(master, rs, land, patches, walls, toward, seed):
    d = rs["drift"]
    x0, z0, W, H = d["window"]
    cell = d["cellM"]
    nx, nz = int(round(W / cell)) + 1, int(round(H / cell)) + 1
    xs = x0 + np.arange(nx) * cell
    zs = z0 + np.arange(nz) * cell
    X, Z = np.meshgrid(xs, zs)
    g, src = ground_height(land, patches, X, Z, walls)
    log(f"drift: {nz} x {nx} at {cell} m, patch share {float((src == 2).mean()):.3f}, wall share {float((src == 1).mean()):.3f}")
    slope = math.tan(math.radians(d["leeSlopeDeg"]))
    D = np.zeros_like(g)
    for off, w in zip((-d["spreadDeg"], 0.0, d["spreadDeg"]), d["weights"]):
        S = envelope(g, toward + off, cell, d["reachM"], slope)
        D += w * (S - g)
    sand = land.sample("sand", X, Z)
    dep = land.sample("deposit", X, Z)
    silt = land.sample("silt", X, Z)
    flow = land.sample("flow", X, Z)
    # the sand that reaches a lee is the sand lying upwind of it: the land's blown
    # sand, and a little of the fine part of the deposits, carried downwind
    local = np.clip(sand + 0.15 * dep + 0.3 * silt, 0, 1).astype(np.float32)
    supply = local.copy()
    wx, wz = wind_vector(toward)
    for dist, keep_ in ((4.0, 0.9), (10.0, 0.75), (20.0, 0.55), (32.0, 0.4)):
        np.maximum(supply, keep_ * shifted(local, dist * wz / cell, dist * wx / cell), out=supply)
    supply = np.clip(supply, d["supplyFloor"], 1)
    flood = C.smoothstep(d["floodFlow"][0], d["floodFlow"][1], flow)
    # drifts come in bodies, not in a band: where the supply ran out along a foot
    # the lee is bare (patch scale from the recipe), and each body is lumpy
    bodies = C.smoothstep(-0.25, 0.35, streak_noise(X, Z, toward, d["bodyM"] * 1.6, d["bodyM"] * 0.6, seed + 29, 3))
    lump = (0.7 + 0.3 * place_noise(X, Z, 3.0, seed + 23, 2)) * bodies
    D = np.maximum(D - d["minObstacleM"], 0)
    D = d["maxM"] * np.tanh(D / d["maxM"]) * supply * (1 - 0.8 * flood) * lump
    # slip face: carry the body downwind a little, a few times, reposing between, so
    # its lee face stands steep at repose while its windward edge stays a gentle ramp
    rp = math.tan(math.radians(d["reposeDeg"]))
    sr, sc = wz * d["slipShiftM"] / cell, wx * d["slipShiftM"] / cell
    for _ in range(int(d.get("slipPasses", 0))):
        D = shifted(D, sr, sc)
        D = np.maximum(repose(g, g + D, cell, rp) - g, 0).astype(np.float32)
    T = repose(g, g + D, cell, rp)
    D = (T - g).astype(np.float32)
    keep = clustered(D >= d["minM"], 3)
    D, keep = feather(D, keep, int(round(d.get("featherM", 0.0) / cell)))
    ring = dilate(keep) & ~keep
    T = np.where(keep, g + D, g - d["sinkM"]).astype(np.float32)
    m = grid_mesh(X, Z, T, keep, ring, Tn=g + np.where(keep, D, 0))
    m["depth"] = np.where(keep, D, 0)[m["used"]]
    m["name"] = "drift"
    k = int(round(20.0 / cell))
    Dk = np.where(keep, D, 0)
    cs = np.cumsum(np.cumsum(np.pad(Dk, ((1, 0), (1, 0))), 0), 1)
    win = cs[k:, k:] - cs[:-k, k:] - cs[k:, :-k] + cs[:-k, :-k]
    ri, ci = np.unravel_index(int(np.argmax(win)), win.shape)
    look = [float(x0 + (ci + k / 2) * cell), float(z0 + (ri + k / 2) * cell), float(g[ri + k // 2, ci + k // 2])]
    m["stats"] = dict(window=d["window"], cellM=cell, sandCells=int(keep.sum()), share=round(float(keep.mean()), 4),
                      volumeM3=round(float(Dk.sum() * cell * cell), 1), meanDepthM=round(float(Dk[keep].mean()), 3) if keep.any() else 0,
                      p95DepthM=round(float(np.percentile(Dk[keep], 95)), 3) if keep.any() else 0,
                      faces=int(len(m["faces"])), look=look)
    log(f"drift: {m['stats']}")
    m["raster"] = dict(depth=Dk.astype(np.float32), x0=x0, z0=z0, cell=cell)
    return m


# ================================================================ walls

def read_mesh(prim):
    from pxr import UsdGeom
    mesh = UsdGeom.Mesh(prim)
    xf = np.array(UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(0), float)
    P = np.array(mesh.GetPointsAttr().Get(), float)
    P = P @ xf[:3, :3] + xf[3, :3]
    counts = np.array(mesh.GetFaceVertexCountsAttr().Get(), np.int64)
    idx = np.array(mesh.GetFaceVertexIndicesAttr().Get(), np.int64)
    pv = {}
    api = UsdGeom.PrimvarsAPI(prim)
    for name in ("varnish", "fresh", "shelter", "ledge", "rock"):
        p = api.GetPrimvar(name)
        if p and p.HasValue() and p.GetInterpolation() == "vertex":
            pv[name] = np.array(p.Get(), np.float32)
    return dict(path=str(prim.GetPath()), P=P, counts=counts, idx=idx, pv=pv)


def triangles(counts, idx):
    starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
    tris = []
    for k in range(3, int(counts.max()) + 1):
        sel = starts[counts >= k]
        if len(sel) == 0:
            continue
        tris.append(np.stack([idx[sel], idx[sel + k - 2], idx[sel + k - 1]], 1))
    return np.concatenate(tris)


def wear_on_mesh(P, counts, idx, pv, rw, seed, outward=(0.0, 1.0, 0.0), catch=None, top_inflow=0.0):
    """Varnish, streaks and dust on one mesh, per point. P in metres, y up."""
    n = len(P)
    tri = triangles(counts, idx)
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    fn = np.cross(b - a, c - a)                   # twice the area, outward for a right-handed mesh
    N = np.zeros((n, 3))
    for k in range(3):
        np.add.at(N, tri[:, k], fn)
    area = np.linalg.norm(N, axis=1) / 6.0
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    if float(np.mean(N, 0) @ np.asarray(outward)) < 0:     # a mesh wound the other way
        N = -N
    ny = N[:, 1]
    # water: each point gives to its lowest neighbour, from the top down
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    y = P[:, 1]
    order = np.lexsort((y[e[:, 1]], e[:, 0]))
    e = e[order]
    first = np.unique(e[:, 0], return_index=True)[1]
    low = np.full(n, -1, np.int64)
    low[e[first, 0]] = e[first, 1]
    low[(low >= 0) & (y[np.maximum(low, 0)] >= y)] = -1
    acc = area * np.clip(ny, 0, 1) + 0.15 * area      # rain on the open top, a little blown on the face
    if top_inflow:
        acc[y > y.max() - 0.3] += top_inflow          # water off the cliff above a piece
    for i in np.argsort(-y, kind="stable"):
        j = low[i]
        if j >= 0:
            acc[j] += acc[i]
    c0, c1 = catch or rw["streakCatchM2"]
    streak = C.smoothstep(math.log(c0), math.log(c1), np.log(np.maximum(acc, 1e-6)))
    steep = 1 - C.smoothstep(rw["streakNyMax"] - 0.15, rw["streakNyMax"] + 0.1, ny)
    streak *= steep
    fresh = pv.get("fresh", np.zeros(n, np.float32))
    shelter = pv.get("shelter", np.full(n, 0.3, np.float32))
    age = pv.get("varnish", np.full(n, 0.7, np.float32))
    lump = 0.5 + 0.5 * C.value_noise(P, 4.0, seed + 31, 2)
    varnish = np.clip(age * (1 - fresh) * (1 - C.smoothstep(0.45, 0.8, ny)) * (0.4 + 0.6 * lump), 0, 1)
    varnish = np.clip(varnish * (0.45 + 0.55 * streak) + 0.35 * streak * (1 - fresh), 0, 1)
    dust = C.smoothstep(rw["dustNy"][0], rw["dustNy"][1], ny) * (1 - fresh) * (0.6 + 0.4 * np.clip(shelter, 0, 1))
    if "rock" in pv:                               # tops of rock and ledges; loose ground has its own material
        dust *= 0.3 + 0.7 * np.clip(pv["rock"] + pv.get("ledge", 0), 0, 1)
    return dict(varnish=varnish.astype(np.float32), streak=streak.astype(np.float32), dust=dust.astype(np.float32),
                acc=acc, N=N)


def walls(master, rs, seed):
    from pxr import Usd
    rw = rs["walls"]
    folder = os.path.join(master, rs["land"], "walls")
    out = []
    for f in sorted(os.listdir(folder)):
        if not f.endswith(".usd"):
            continue
        st = Usd.Stage.Open(os.path.join(folder, f))
        for prim in st.Traverse():
            if prim.GetTypeName() != "Mesh":
                continue
            m = read_mesh(prim)
            w = wear_on_mesh(m["P"], m["counts"], m["idx"], m["pv"], rw, seed)
            m.update(w)
            i = int(np.argmax(w["streak"] * (w["N"][:, 1] < 0.3)))
            m["stats"] = dict(points=len(m["P"]), varnishMean=round(float(w["varnish"].mean()), 3),
                              streakShare=round(float((w["streak"] > 0.5).mean()), 4),
                              dustShare=round(float((w["dust"] > 0.5).mean()), 4),
                              look=[float(m["P"][i, 0]), float(-m["P"][i, 2]), float(m["P"][i, 1])],
                              lookNormal=[float(w["N"][i, 0]), float(-w["N"][i, 2]), float(w["N"][i, 1])])
            log(f"walls {m['path']}: {m['stats']}")
            out.append(m)
    return out


# ================================================================ USD

def _attr(spec, name, tname, value, interp=None, variability=None):
    from pxr import Sdf
    kw = {}
    if variability is not None:
        kw["variability"] = variability
    a = Sdf.AttributeSpec(spec, name, tname, **kw)
    a.default = value
    if interp:
        a.SetInfo("interpolation", interp)
    return a


def _prim(lay, path, typ=None, spec="def"):
    from pxr import Sdf
    p = Sdf.CreatePrimInLayer(lay, path)
    p.specifier = Sdf.SpecifierDef if spec == "def" else Sdf.SpecifierOver
    if typ:
        p.typeName = typ
    return p


def _shader(lay, mat, name, kind, out_type, **inputs):
    """A MaterialX shader node; inputs are (type, value or Sdf.Path)."""
    from pxr import Sdf
    p = mat.AppendChild(name)
    s = _prim(lay, p, "Shader")
    _attr(s, "info:id", Sdf.ValueTypeNames.Token, kind, variability=Sdf.VariabilityUniform)
    Sdf.AttributeSpec(s, "outputs:out", out_type)
    for k, (t, v) in inputs.items():
        a = Sdf.AttributeSpec(s, f"inputs:{k}", t)
        if isinstance(v, Sdf.Path):
            a.connectionPathList.Prepend(v)
        else:
            a.default = v
    return p.AppendProperty("outputs:out")


def copy_material(src_layer, src_path, lay, dst_path, keep_displacement):
    """A copy of a clean material, its connections moved with it."""
    from pxr import Sdf
    Sdf.CopySpec(src_layer, src_path, lay, dst_path)
    spec = lay.GetPrimAtPath(dst_path)
    for child in list(spec.nameChildren):
        for attr in child.attributes:
            items = list(attr.connectionPathList.GetAddedOrExplicitItems())
            if items and any(str(it).startswith(str(src_path) + "/") for it in items):
                attr.connectionPathList.ClearEdits()
                for it in items:
                    attr.connectionPathList.Prepend(it.ReplacePrefix(src_path, dst_path))
    for attr in spec.attributes:
        items = list(attr.connectionPathList.GetAddedOrExplicitItems())
        if items:
            attr.connectionPathList.ClearEdits()
            for it in items:
                attr.connectionPathList.Prepend(it.ReplacePrefix(src_path, dst_path))
    if not keep_displacement:
        for prop in list(spec.properties):
            if prop.name.startswith("outputs:") and "displacement" in prop.name:
                spec.RemoveProperty(prop)
        if lay.GetPrimAtPath(dst_path.AppendChild("displacement")):
            edit = Sdf.BatchNamespaceEdit()
            edit.Add(dst_path.AppendChild("displacement"), Sdf.Path.emptyPath)
            lay.Apply(edit)
    return spec


def wear_nodes(lay, mat, base_src, rough_src, height_src, rw, prefix="wx_", P_world=True, gains=(0.9, 0.9, 1.5)):
    """Varnish, streak filaments and dust mixed over a clean colour and roughness,
    from the primvars weather_varnish, weather_streak, weather_dust. Returns the
    new base colour and roughness outputs."""
    from pxr import Sdf
    F, C3, V3, S = Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Color3f, Sdf.ValueTypeNames.Vector3f, Sdf.ValueTypeNames.String
    from pxr import Gf

    def nd(name, kind, t, **inp):
        return _shader(lay, mat, prefix + name, kind, t, **inp)
    gv = nd("varnish", "ND_geompropvalue_float", F, geomprop=(S, "weather_varnish"), default=(F, 0.0))
    gs = nd("streak", "ND_geompropvalue_float", F, geomprop=(S, "weather_streak"), default=(F, 0.0))
    gd = nd("dust", "ND_geompropvalue_float", F, geomprop=(S, "weather_dust"), default=(F, 0.0))
    P = nd("P", "ND_position_vector3", V3, space=(S, "world" if P_world else "object"))
    # filaments: water runs down in threads a few centimetres wide
    Ps = nd("Ps", "ND_multiply_vector3", V3, in1=(V3, P), in2=(V3, Gf.Vec3f(1 / 0.035, 1 / 0.9, 1 / 0.035)))
    fil = nd("fil", "ND_fractal3d_float", F, position=(V3, Ps), amplitude=(F, 1.0), octaves=(Sdf.ValueTypeNames.Int, 3),
             lacunarity=(F, 2.0), diminish=(F, 0.5))
    fil01 = nd("fil01", "ND_clamp_float", F, **{"in": (F, nd("filb", "ND_add_float", F, in1=(F, nd("fila", "ND_multiply_float", F, in1=(F, fil), in2=(F, 1.1))), in2=(F, 0.55)))},
               low=(F, 0.0), high=(F, 1.0))
    sfil = nd("sfil", "ND_multiply_float", F, in1=(F, gs), in2=(F, fil01))
    vm = nd("vm", "ND_clamp_float", F, **{"in": (F, nd("vsum", "ND_add_float", F, in1=(F, nd("v1", "ND_multiply_float", F, in1=(F, gv), in2=(F, gains[0]))),
                                                         in2=(F, nd("v2", "ND_multiply_float", F, in1=(F, sfil), in2=(F, gains[1])))))},
            low=(F, 0.0), high=(F, 1.0))
    tint = Gf.Vec3f(*rw["varnishTint"])
    dark = nd("dark", "ND_multiply_color3", C3, in1=(C3, base_src), in2=(C3, tint))
    base_v = nd("base_v", "ND_mix_color3", C3, fg=(C3, dark), bg=(C3, base_src), mix=(F, vm))
    # dust: first in the low places of the rock's own relief, then everywhere on a top
    Pd = nd("Pd", "ND_multiply_vector3FA", V3, in1=(V3, P), in2=(F, 1 / 0.06))
    dn = nd("dn", "ND_fractal3d_float", F, position=(V3, Pd), amplitude=(F, 1.0), octaves=(Sdf.ValueTypeNames.Int, 3),
            lacunarity=(F, 2.0), diminish=(F, 0.5))
    dsum = nd("dsum", "ND_add_float", F, in1=(F, nd("d1", "ND_multiply_float", F, in1=(F, gd), in2=(F, gains[2]))),
              in2=(F, nd("d2", "ND_multiply_float", F, in1=(F, dn), in2=(F, 0.45))))
    if height_src is not None:
        dsum = nd("dsum2", "ND_subtract_float", F, in1=(F, dsum), in2=(F, nd("dh", "ND_multiply_float", F, in1=(F, height_src), in2=(F, 25.0))))
    dsum = nd("dsum3", "ND_subtract_float", F, in1=(F, dsum), in2=(F, 0.45))
    dm = nd("dm", "ND_clamp_float", F, **{"in": (F, dsum)}, low=(F, 0.0), high=(F, 1.0))
    dcol = nd("dcol", "ND_mix_color3", C3, fg=(C3, Gf.Vec3f(*rw["dustColour"])), bg=(C3, base_src), mix=(F, 0.8))
    base = nd("base", "ND_mix_color3", C3, fg=(C3, dcol), bg=(C3, base_v), mix=(F, dm))
    rough = None
    if rough_src is not None:
        r1 = nd("rough_v", "ND_mix_float", F, fg=(F, rw["varnishRough"]), bg=(F, rough_src), mix=(F, nd("vm6", "ND_multiply_float", F, in1=(F, vm), in2=(F, 0.6))))
        rough = nd("rough", "ND_mix_float", F, fg=(F, rw["dustRough"]), bg=(F, r1), mix=(F, dm))
    return base, rough


def write_mesh(lay, path, m, material, displace=None):
    from pxr import Sdf, Vt, Gf
    sp = _prim(lay, path, "Mesh")
    sp.SetInfo("apiSchemas", Sdf.TokenListOp.Create(prependedItems=["MaterialBindingAPI"]))
    _attr(sp, "xformOp:translate", Sdf.ValueTypeNames.Double3, Gf.Vec3d(m["origin"][0], 0.0, -m["origin"][1]))
    _attr(sp, "xformOpOrder", Sdf.ValueTypeNames.TokenArray, Vt.TokenArray(["xformOp:translate"]), variability=Sdf.VariabilityUniform)
    _attr(sp, "points", Sdf.ValueTypeNames.Point3fArray, Vt.Vec3fArray.FromNumpy(m["P"]))
    _attr(sp, "normals", Sdf.ValueTypeNames.Normal3fArray, Vt.Vec3fArray.FromNumpy(m["N"]), interp="vertex")
    _attr(sp, "faceVertexCounts", Sdf.ValueTypeNames.IntArray, Vt.IntArray.FromNumpy(np.full(len(m["faces"]), 4, np.int32)))
    _attr(sp, "faceVertexIndices", Sdf.ValueTypeNames.IntArray, Vt.IntArray.FromNumpy(m["faces"].ravel().astype(np.int32)))
    _attr(sp, "subdivisionScheme", Sdf.ValueTypeNames.Token, "none", variability=Sdf.VariabilityUniform)
    lo, hi = m["P"].min(0), m["P"].max(0)
    _attr(sp, "extent", Sdf.ValueTypeNames.Float3Array, Vt.Vec3fArray([Gf.Vec3f(*map(float, lo)), Gf.Vec3f(*map(float, hi))]))
    _attr(sp, "primvars:weather_sand_depth", Sdf.ValueTypeNames.FloatArray, Vt.FloatArray.FromNumpy(m["depth"].astype(np.float32)), interp="vertex")
    r = Sdf.RelationshipSpec(sp, "material:binding")
    r.targetPathList.Prepend(material)
    if displace is None:
        _attr(sp, "primvars:karma:object:truedisplace", Sdf.ValueTypeNames.Int, 0, interp="constant")
    else:
        _attr(sp, "primvars:karma:object:truedisplace", Sdf.ValueTypeNames.Int, 1, interp="constant")
        _attr(sp, "primvars:karma:object:dicingquality", Sdf.ValueTypeNames.Float, 1.0, interp="constant")
        _attr(sp, "primvars:karma:object:displacebound", Sdf.ValueTypeNames.Float, float(displace), interp="constant")
    return sp


def new_layer(path):
    from pxr import Sdf
    if os.path.exists(path):
        os.remove(path)
    lay = Sdf.Layer.CreateNew(path)
    lay.defaultPrim = "World"
    lay.pseudoRoot.SetInfo("metersPerUnit", 1.0)
    lay.pseudoRoot.SetInfo("upAxis", "Y")
    _prim(lay, "/World", "Xform")
    _prim(lay, "/World/Looks", "Scope")
    return lay


def sand_material(lay, mat, master, theta, tile, displace, bump_step, pale, seed):
    """The wash sand's own maps (surfaces/wash_sand_rippled: albedo sRGB, data raw:
    red height in metres, green roughness), laid as surfaces lays them on its
    patches (surfaces/ground.py: one tiling turned to the wind, theta, and bent by
    a warp of about 0.35 m over 6 to 25 m, so a 4 m tile never repeats in rows),
    here in MaterialX from the world position. The plain material in
    surfaces.usda is hex-tiled, and its hexagons showed on the first drift frame.
    displace: the height as displacement (meshes of 0.25 m and coarser); else
    bump_step: the height read three times, that far apart, turns the normal (PLAN:
    no displacement on meshes finer than 0.25 m)."""
    from pxr import Sdf, Gf
    F, V2, V3, C3, S = (Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Float2, Sdf.ValueTypeNames.Vector3f,
                        Sdf.ValueTypeNames.Color3f, Sdf.ValueTypeNames.String)
    folder = os.path.join(master, "surfaces", "wash_sand_rippled").replace("\\", "/")
    _prim(lay, mat, "Material")

    def nd(name, kind, t, **inp):
        return _shader(lay, mat, name, kind, t, **inp)

    def out(node, name, t):
        p = mat.AppendChild(node)
        Sdf.AttributeSpec(lay.GetPrimAtPath(p), f"outputs:{name}", t)
        return p.AppendProperty(f"outputs:{name}")
    P = nd("P", "ND_position_vector3", V3, space=(S, "world"))
    sep = nd("Psep", "ND_separate3_vector3", V3, **{"in": (V3, P)})
    sep = sep.GetPrimPath().name
    px, pz = out(sep, "outx", F), out(sep, "outz", F)
    east = px
    north = nd("north", "ND_multiply_float", F, in1=(F, pz), in2=(F, -1.0))
    # the warp: two smooth fields of the place, metres
    Pw = nd("Pw", "ND_multiply_vector3FA", V3, in1=(V3, P), in2=(F, 1.0 / 12.0))
    warps = []
    for k, off in enumerate((Gf.Vec3f(seed * 0.37 % 97, 0, 11.3), Gf.Vec3f(41.7, 0, seed * 0.11 % 89))):
        po = nd(f"Pw{k}", "ND_add_vector3", V3, in1=(V3, Pw), in2=(V3, off))
        n = nd(f"warp{k}", "ND_fractal3d_float", F, position=(V3, po), amplitude=(F, 0.35), octaves=(Sdf.ValueTypeNames.Int, 2),
               lacunarity=(F, 2.0), diminish=(F, 0.5))
        warps.append(n)
    ew = nd("ew", "ND_add_float", F, in1=(F, east), in2=(F, warps[0]))
    nw = nd("nw", "ND_add_float", F, in1=(F, north), in2=(F, warps[1]))
    ca, sa = math.cos(theta), math.sin(theta)

    def lin(name, a, b, c=0.0):
        x = nd(name + "_a", "ND_multiply_float", F, in1=(F, ew), in2=(F, a / tile))
        y = nd(name + "_b", "ND_multiply_float", F, in1=(F, nw), in2=(F, b / tile))
        s = nd(name, "ND_add_float", F, in1=(F, x), in2=(F, y))
        return nd(name + "_c", "ND_add_float", F, in1=(F, s), in2=(F, c)) if c else s
    s = lin("s", ca, sa)
    t = lin("t", -sa, ca, 1.0)
    st = nd("st", "ND_combine2_vector2", V2, in1=(F, s), in2=(F, t))

    def image(name, file, cs, texcoord, t=C3):
        p = mat.AppendChild(name)
        sp = _prim(lay, p, "Shader")
        _attr(sp, "info:id", Sdf.ValueTypeNames.Token, "ND_image_color3", variability=Sdf.VariabilityUniform)
        a = Sdf.AttributeSpec(sp, "inputs:file", Sdf.ValueTypeNames.Asset)
        a.default = Sdf.AssetPath(f"{folder}/{file}")
        a.SetInfo("colorSpace", cs)
        Sdf.AttributeSpec(sp, "inputs:texcoord", V2).connectionPathList.Prepend(texcoord)
        for k in ("uaddressmode", "vaddressmode"):
            _attr(sp, f"inputs:{k}", S, "periodic")
        Sdf.AttributeSpec(sp, "outputs:out", t)
        return p.AppendProperty("outputs:out")

    def red_green(name, data):
        p = mat.AppendChild(name)
        sp = _prim(lay, p, "Shader")
        _attr(sp, "info:id", Sdf.ValueTypeNames.Token, "ND_separate3_color3", variability=Sdf.VariabilityUniform)
        Sdf.AttributeSpec(sp, "inputs:in", C3).connectionPathList.Prepend(data)
        Sdf.AttributeSpec(sp, "outputs:outr", F)
        Sdf.AttributeSpec(sp, "outputs:outg", F)
        return p.AppendProperty("outputs:outr"), p.AppendProperty("outputs:outg")
    albedo = image("albedo", "albedo.png", "srgb_texture", st)
    data = image("data", "data.exr", "raw", st)
    h0, rough = red_green("dsep", data)
    base = nd("pale", "ND_multiply_color3FA", C3, in1=(C3, albedo), in2=(F, pale)) if pale != 1.0 else albedo
    inputs = dict(base=(F, 1.0), base_color=(C3, base), specular=(F, 1.0), specular_IOR=(F, 1.55), specular_roughness=(F, rough))
    if bump_step:
        e = bump_step
        hs = []
        for name, (ds, dt) in (("bs", (e / tile, 0.0)), ("bt", (0.0, e / tile))):
            sto = nd(f"st_{name}", "ND_add_vector2", V2, in1=(V2, st), in2=(V2, Gf.Vec2f(ds, dt)))
            hn, _ = red_green(f"sep_{name}", image(f"data_{name}", "data.exr", "raw", sto))
            d = nd(f"dh_{name}", "ND_subtract_float", F, in1=(F, hn), in2=(F, h0))
            hs.append(nd(f"g_{name}", "ND_multiply_float", F, in1=(F, d), in2=(F, 1.0 / e)))
        gs, gt = hs
        # slope along the tile's axes to slope east and north, then the normal's tilt (USD z = -north)
        de = nd("de", "ND_subtract_float", F, in1=(F, nd("de1", "ND_multiply_float", F, in1=(F, gs), in2=(F, ca))),
                in2=(F, nd("de2", "ND_multiply_float", F, in1=(F, gt), in2=(F, sa))))
        dn = nd("dn", "ND_add_float", F, in1=(F, nd("dn1", "ND_multiply_float", F, in1=(F, gs), in2=(F, sa))),
                in2=(F, nd("dn2", "ND_multiply_float", F, in1=(F, gt), in2=(F, ca))))
        mde = nd("mde", "ND_multiply_float", F, in1=(F, de), in2=(F, -1.0))
        tilt = nd("tilt", "ND_combine3_vector3", V3, in1=(F, mde), in2=(F, 0.0), in3=(F, dn))
        ng = nd("ng", "ND_normal_vector3", V3, space=(S, "world"))
        nn = nd("nn", "ND_normalize_vector3", V3, **{"in": (V3, nd("nsum", "ND_add_vector3", V3, in1=(V3, ng), in2=(V3, tilt)))})
        inputs["normal"] = (V3, nn)
    surf = nd("surface", "ND_standard_surface_surfaceshader", Sdf.ValueTypeNames.Token, **inputs)
    m = lay.GetPrimAtPath(mat)
    Sdf.AttributeSpec(m, "outputs:mtlx:surface", Sdf.ValueTypeNames.Token).connectionPathList.Prepend(surf)
    if displace:
        dis = nd("displacement", "ND_displacement_float", Sdf.ValueTypeNames.Token, displacement=(F, h0), scale=(F, 1.0))
        Sdf.AttributeSpec(m, "outputs:mtlx:displacement", Sdf.ValueTypeNames.Token).connectionPathList.Prepend(dis)
    return mat


def sand_looks(lay, master, rs, toward, seed):
    """The bank sand (no displacement, the relief as shading) and the drift sand
    (displaced, its ripples the sand's own): one material each, the wash sand's maps."""
    from pxr import Sdf
    src = Sdf.Layer.FindOrOpen(os.path.join(master, "surfaces", "surfaces.usda"))
    tat = src.GetPrimAtPath("/World/Looks/wash_sand_rippled").customData.get("tat", {})
    bound = float(tat.get("displacementBoundM", 0.05))
    tile = float(tat.get("tileM", 4.0))
    wx, wz = wind_vector(toward)
    theta = math.atan2(wz, wx)            # as surfaces turns it: the angle of the wind's way from east
    bank_m = sand_material(lay, Sdf.Path("/World/Looks/weathering_bank_sand"), master, theta, tile, False,
                           rs["bank"]["bumpStepM"], rs["bank"]["paleness"], seed)
    drift_m = sand_material(lay, Sdf.Path("/World/Looks/weathering_drift_sand"), master, theta, tile, True, 0, 1.0, seed + 1)
    return bank_m, drift_m, bound



def walls_look(lay, master, rs):
    from pxr import Sdf
    src = Sdf.Layer.FindOrOpen(os.path.join(master, "surfaces", "surfaces.usda"))
    sp = Sdf.Path("/World/Looks/limestone_cap")
    mp = Sdf.Path("/World/Looks/weathering_walls_mouth")
    copy_material(src, sp, lay, mp, keep_displacement=False)
    surf = mp.AppendChild("surface")
    base_src = mp.AppendChild("albedo").AppendProperty("outputs:out")
    rough_src = mp.AppendChild("dsep").AppendProperty("outputs:outg")
    h_src = mp.AppendChild("dsep").AppendProperty("outputs:outr")
    base, rough = wear_nodes(lay, mp, base_src, rough_src, h_src, rs["walls"])
    for inp, s in (("inputs:base_color", base), ("inputs:specular_roughness", rough)):
        a = lay.GetAttributeAtPath(surf.AppendProperty(inp))
        a.connectionPathList.ClearEdits()
        a.connectionPathList.Prepend(s)
    return mp


# ================================================================ kit

def kit_piece(master, rs, kit_id, version, seed, model=False):
    """A weathered copy of a scanned cliff piece (or, model=True, of a model in
    models/<id>/): references the clean one, adds the three primvars and the wear
    nodes to each of its materials."""
    from pxr import Usd, Sdf, Vt
    kdir = os.path.join(master, "models" if model else os.path.join("walls", "kit"), kit_id)
    cur = json.load(open(os.path.join(kdir, "current.json")))
    kv = cur["version"]
    src = os.path.join(kdir, cur.get("path") or (f"{kv}/{kit_id}.usd" if model else f"{kv}/piece.usda"))
    st = Usd.Stage.Open(src)
    root = st.GetDefaultPrim().GetPath()
    rk = dict(rs["walls"]["kit"], **(rs["walls"].get("models", {}) if model else {}))
    meshes = []
    for prim in Usd.PrimRange(st.GetDefaultPrim()):
        if prim.GetTypeName() == "Mesh":
            mm = read_mesh(prim)
            # a taller piece gathers more water before it runs dark: the thresholds grow with its height
            tall = max(1.0, float(np.ptp(mm["P"][:, 1])) / rk["heightM"])
            mm["w"] = wear_on_mesh(mm["P"], mm["counts"], mm["idx"], {}, rs["walls"], seed, outward=(0.0, 1.0, 0.0) if model else (0.0, 0.0, 1.0),
                                   catch=[c * tall for c in rk["streakCatchM2"]], top_inflow=rk["topInflowM2"])
            meshes.append(mm)
    m = meshes[0]
    # stats over every mesh of the piece, not only the first (a palace has many)
    w = {k: np.concatenate([mm["w"][k] for mm in meshes]) for k in ("varnish", "streak", "dust")}
    out = os.path.join(master, "weathering", "out", "models" if model else "kit", kit_id, version)
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, "piece.usda")
    if os.path.exists(path):
        os.remove(path)
    lay = Sdf.Layer.CreateNew(path)
    lay.defaultPrim = root.name
    lay.pseudoRoot.SetInfo("metersPerUnit", 1.0)
    lay.pseudoRoot.SetInfo("upAxis", "Y")
    pc = _prim(lay, root)
    pc.referenceList.Prepend(Sdf.Reference(os.path.relpath(src, out).replace("\\", "/")))
    for mm in meshes:
        for anc in Sdf.Path(mm["path"]).GetPrefixes():
            if not lay.GetPrimAtPath(anc):
                _prim(lay, anc, spec="over")
        sp_ = lay.GetPrimAtPath(mm["path"])
        for k in ("varnish", "streak", "dust"):
            _attr(sp_, f"primvars:weather_{k}", Sdf.ValueTypeNames.FloatArray, Vt.FloatArray.FromNumpy(mm["w"][k]), interp="vertex")
    for mprim in Usd.PrimRange(st.GetDefaultPrim()):
        if mprim.GetTypeName() != "Material" or not mprim.GetChild("surface"):
            continue
        surf = mprim.GetChild("surface")
        bc = surf.GetAttribute("inputs:base_color").GetConnections()
        if not bc:
            continue
        mp = mprim.GetPath()
        for anc in mp.GetPrefixes():
            if not lay.GetPrimAtPath(anc):
                _prim(lay, anc, spec="over")
        rc = surf.GetAttribute("inputs:specular_roughness").GetConnections()
        base, rough = wear_nodes(lay, mp, bc[0], rc[0] if rc else None, None, rs["walls"], P_world=False,
                                 gains=tuple(rk["gains"]))
        sp = _prim(lay, mp.AppendChild("surface"), spec="over")
        for inp, s in (("inputs:base_color", base), ("inputs:specular_roughness", rough)):
            if s is None:
                continue
            t = Sdf.ValueTypeNames.Color3f if "color" in inp else Sdf.ValueTypeNames.Float
            a = Sdf.AttributeSpec(sp, inp, t)
            a.connectionPathList.ClearEditsAndMakeExplicit()
            a.connectionPathList.Prepend(s)
    lay.customLayerData = {"tat": {"what": f"{kit_id} {kv} weathered: varnish, streaks under its ledges, dust on its tops (weathering/canyon.py)",
                                    "clean": os.path.relpath(src, out).replace("\\", "/"),
                                    "frame": "the piece's own: y up; laid upright with a turn about y only"}}
    lay.Save()
    stats = dict(id=kit_id, clean=kv, points=int(sum(len(mm["P"]) for mm in meshes)), meshes=len(meshes),
                 varnishMean=round(float(w["varnish"].mean()), 3),
                 streakShare=round(float((w["streak"] > 0.5).mean()), 4), dustShare=round(float((w["dust"] > 0.5).mean()), 4))
    json.dump(stats, open(os.path.join(out, "meta.json"), "w"), indent=1)
    log(f"kit {kit_id}: {stats} -> {path}")
    return path, stats


# ================================================================ main

def publish(master, version, parts):
    """The pointers: new file, then os.replace (PLAN: publish)."""
    pdir = os.path.join(master, "weathering", "out", "mouth-v2")
    os.makedirs(pdir, exist_ok=True)
    for part in parts:
        p = os.path.join(pdir, f"canyon_{part}.usda")
        rel = f"../canyon/{version}/{part}.usdc"
        text = (f'#usda 1.0\n(\n    doc = "weathering: canyon {part}, {version} (weathering/canyon.py), on land mouth-v2"\n'
                f'    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n    subLayers = [\n        @{rel}@\n    ]\n)\n')
        with open(p + ".new", "w", newline="\n") as f:
            f.write(text)
        for _ in range(60):
            try:
                os.replace(p + ".new", p)
                break
            except PermissionError:
                time.sleep(1)
    cj = os.path.join(master, "weathering", "out", "canyon", "current.json")
    with open(cj + ".new", "w") as f:
        json.dump({"version": version, "land": "mouth-v2", "parts": parts}, f)
    os.replace(cj + ".new", cj)
    log(f"published {version}: {pdir}")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--parts", default="bank,drift,walls")
    ap.add_argument("--version", default="v001")
    ap.add_argument("--master", default=MASTER)
    ap.add_argument("--publish", action="store_true")
    ap.add_argument("--kit", nargs="*", default=[])
    ap.add_argument("--models", nargs="*", default=[], help="ids in models/: the same wear as the kit pieces, at the models gains")
    a = ap.parse_args(argv)
    t0 = time.time()
    R = json.load(open(RECIPE))
    rs = R["canyon"]
    seed = int(R["seed"])
    wind = json.load(open(R["wind"]["file"]))
    toward = float(wind["places"]["canyon_mouth"].get("toward", (wind["places"]["canyon_mouth"]["from"] + 180) % 360))
    parts = [p for p in a.parts.split(",") if p and p != "none"]
    out = os.path.join(a.master, "weathering", "out", "canyon", a.version)
    if os.path.exists(os.path.join(out, "meta.json")) and parts:
        raise SystemExit(f"{out} is published already: never change a version, take the next")
    os.makedirs(out, exist_ok=True)
    land = Land(os.path.join(a.master, rs["land"]))
    patches = patches_of(a.master, rs)
    log(f"land {rs['land']}, patches {[p.name for p in patches]}, wind toward {toward}")
    meta = dict(version=a.version, land=rs["land"], patches=rs["patches"], windToward=toward, parts={}, recipe=rs,
                made=time.strftime("%Y-%m-%dT%H:%M:%S"))

    from pxr import Sdf, Vt
    wall_meshes = None
    if "walls" in parts or "drift" in parts:
        wall_meshes = walls(a.master, rs, seed)
    if "bank" in parts:
        lay = new_layer(os.path.join(out, "bank.usdc"))
        bank_m, _, _ = sand_looks(lay, a.master, rs, toward, seed)
        _prim(lay, "/World/Weathering", "Xform")
        _prim(lay, "/World/Weathering/mouth", "Xform")
        st = {}
        for m in bank(a.master, rs, land, patches, toward, seed):
            write_mesh(lay, f"/World/Weathering/mouth/bank_{m['name']}", m, bank_m)
            st[m["name"]] = m["stats"]
        lay.Save()
        meta["parts"]["bank"] = st
    if "drift" in parts:
        d = rs["drift"]
        x0, z0, W, H = d["window"]
        shape = (int(round(H / d["cellM"])) + 1, int(round(W / d["cellM"])) + 1)
        wh = WallHeights(wall_meshes, x0, z0, d["cellM"], shape)
        m = drift(a.master, rs, land, patches, wh, toward, seed)
        lay = new_layer(os.path.join(out, "drift.usdc"))
        _, drift_m, bound = sand_looks(lay, a.master, rs, toward, seed)
        _prim(lay, "/World/Weathering", "Xform")
        _prim(lay, "/World/Weathering/mouth", "Xform")
        write_mesh(lay, "/World/Weathering/mouth/drift", m, drift_m, displace=round(bound * 1.1, 4))
        lay.Save()
        np.save(os.path.join(out, "drift_depth.npy"), m["raster"]["depth"])
        meta["parts"]["drift"] = dict(m["stats"], raster=dict(file="drift_depth.npy", x0=x0, z0=z0, cellM=d["cellM"],
                                                                rows="south first", units="metres of sand over the ground"))
    if "walls" in parts:
        lay = new_layer(os.path.join(out, "walls.usdc"))
        mp = walls_look(lay, a.master, rs)
        st = {}
        for m in wall_meshes:
            for anc in Sdf.Path(m["path"]).GetPrefixes()[:-1]:
                if not lay.GetPrimAtPath(anc):
                    _prim(lay, anc, spec="over")
            sp = _prim(lay, m["path"], spec="over")
            sp.SetInfo("apiSchemas", Sdf.TokenListOp.Create(prependedItems=["MaterialBindingAPI"]))
            for k in ("varnish", "streak", "dust"):
                _attr(sp, f"primvars:weather_{k}", Sdf.ValueTypeNames.FloatArray, Vt.FloatArray.FromNumpy(m[k]), interp="vertex")
            r = Sdf.RelationshipSpec(sp, "material:binding")
            r.targetPathList.ClearEditsAndMakeExplicit()
            r.targetPathList.Prepend(mp)
            _attr(sp, "primvars:karma:object:truedisplace", Sdf.ValueTypeNames.Int, 0, interp="constant")
            st[m["path"].rsplit("/", 1)[-1]] = m["stats"]
        lay.Save()
        meta["parts"]["walls"] = st
    for k, model in [(k, False) for k in a.kit] + [(k, True) for k in a.models]:
        sect = "models" if model else "kit"
        if os.path.exists(os.path.join(a.master, "weathering", "out", sect, k, a.version, "meta.json")):
            log(f"kit {k}: {a.version} is published already, left as it is")
            continue
        try:
            _, s = kit_piece(a.master, rs, k, a.version, seed, model=model)
        except Exception as e:  # noqa: BLE001 - one piece that does not read must not stop the others
            log(f"kit {k}: not weathered: {e}")
            continue
        meta.setdefault(sect, {})[k] = s
        if a.publish:
            # the name the walls lane references, as walls/kit/<id>/piece.usd is laid out
            kd = os.path.join(a.master, "weathering", "out", sect, k)
            text = (f'#usda 1.0\n(\n    defaultPrim = "piece"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n'
                    f'def "piece" (\n    prepend references = @./{a.version}/piece.usda@\n)\n{{\n}}\n')
            if model:       # as models/<id>/<id>.usd is laid out: a sublayer of the version
                text = (f'#usda 1.0\n(\n    doc = "{k} weathered: points at {a.version}"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                        f'    subLayers = [@./{a.version}/piece.usda@]\n)\n')
            for name, body in ((f"{k}.usd" if model else "piece.usd", text), ("current.json", json.dumps({"version": a.version, "path": f"{a.version}/piece.usda"}))):
                with open(os.path.join(kd, name + ".new"), "w", newline="\n") as f:
                    f.write(body)
                os.replace(os.path.join(kd, name + ".new"), os.path.join(kd, name))
    meta["seconds"] = round(time.time() - t0, 1)
    if parts:
        with open(os.path.join(out, "meta.json"), "w") as f:
            json.dump(meta, f, indent=1)
    if a.publish and parts:
        publish(a.master, a.version, parts)
    log(f"done in {meta['seconds']} s -> {out}")


if __name__ == "__main__":
    main()
