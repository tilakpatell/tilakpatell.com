"""Every trace on one window of ground, as maps.

    out = evaluate(scene, x0, z1, cell, nx, nz)

The window's samples sit at x = x0 + i * cell (east) and z = z1 - j * cell
(north), row 0 north, the convention of every raster in the lane (PLAN.md).
Each trace is a function of the place in metres and the seed alone, so a
window of any size, cut anywhere, agrees with its neighbours: the near maps
(2 mm) and the far maps (5 mm) are the same ground sampled twice.

The scene (made by traces.py from the land, the town and the recipe):

    recipe   traces.json
    seed     int
    land     Land or None (None: Mos Eisley's street ground everywhere)
    ways     paths that are worn: {"kind": footpath|street|track, "line", "width", "age"}
    grooves  continuous marks: {"kind": crawler|tail|wheels, "line", "age", ...}
    prints   from ways.feet()
    blasts   ships' landing places: {"centre", "radius", "pads", ...}
    bays     docking bays: {"centre", "radius"}
    water    True where the land had water: mud, salt and rills are made

It returns float32 maps, (nz, nx):

    h        metres added to the clean ground (prints, ruts, cracks, rills, banks)
    flatten  0..1, how much of the clean ground's own fine relief is wiped
             out (a sole presses the ripples flat, traffic tramples them)
    rmul     multiplier on the clean roughness
    mul      multiplier on the clean colour (turned sand darker, trodden
             ground brighter)
    cr, cg, cb, ca   a colour laid over it, premultiplied: oil, soot, salt
    masks    {name: 0..1}: path, prints, turned, mud, salt, rill, blast,
             oil, soot, scorch. Placement reads `path` and `blast` to thin
             stones where traffic and exhaust moved them.
"""
import math

import numpy as np

import stamps
from field import blur, fbm, noise, smoothstep, voronoi_edge

MASKS = ("path", "prints", "turned", "mud", "salt", "rill", "blast", "oil", "soot", "scorch", "drift", "sweep")
GROUND_KEYS = ("depth", "rim", "crisp")


# ---------------------------------------------------------------- the land

class Land:
    """The land's 1 m heights and masks, sampled anywhere (bilinear)."""

    def __init__(self, folder, meta):
        w = meta["window"]
        self.x0, self.z0, self.size = w["x0"], w["z0"], w["size"]
        self.cell = meta["cell"]
        self.n = meta["samples"]
        self.folder = folder
        self._maps = {}

    def __getstate__(self):  # workers open the maps again themselves
        d = dict(self.__dict__)
        d["_maps"] = {}
        return d

    def map(self, name):
        if name not in self._maps:
            self._maps[name] = np.load(f"{self.folder}/{name}.npy", mmap_mode="r")
        return self._maps[name]

    def sample(self, name, X, Z):
        m = self.map(name)
        fx = (np.asarray(X) - self.x0) / self.cell
        fr = (self.z0 + self.size - np.asarray(Z)) / self.cell  # row 0 north
        fx = np.clip(fx, 0, self.n - 1.001)
        fr = np.clip(fr, 0, self.n - 1.001)
        i, j = np.floor(fx).astype(np.int64), np.floor(fr).astype(np.int64)
        tx, tr = fx - i, fr - j
        # read only the block of the map the samples need
        r0, r1, c0, c1 = j.min(), j.max() + 2, i.min(), i.max() + 2
        blk = np.asarray(m[r0:r1, c0:c1], np.float64)
        j -= r0
        i -= c0
        a = blk[j, i] * (1 - tx) + blk[j, i + 1] * tx
        b = blk[j + 1, i] * (1 - tx) + blk[j + 1, i + 1] * tx
        return a * (1 - tr) + b * tr

    def downslope(self, X, Z):
        """Unit vector (east, north) water runs along, from the 1 m heights."""
        e = 1.0
        hx = self.sample("height", X + e, Z) - self.sample("height", X - e, Z)
        hz = self.sample("height", X, Z + e) - self.sample("height", X, Z - e)
        g = np.hypot(hx, hz) + 1e-9
        return -hx / g, -hz / g, g / (2 * e)


def _upsample(c, shape, k):
    """Bilinear from a grid of every k-th sample (and the last) to the window."""
    ny, nx = shape
    yi = np.arange(ny) / k
    xi = np.arange(nx) / k
    y0 = np.minimum(np.floor(yi).astype(int), c.shape[0] - 2) if c.shape[0] > 1 else np.zeros(ny, int)
    x0 = np.minimum(np.floor(xi).astype(int), c.shape[1] - 2) if c.shape[1] > 1 else np.zeros(nx, int)
    ty = np.clip(yi - y0, 0, 1)[:, None] if c.shape[0] > 1 else np.zeros((ny, 1))
    tx = np.clip(xi - x0, 0, 1)[None, :] if c.shape[1] > 1 else np.zeros((1, nx))
    y1 = np.minimum(y0 + 1, c.shape[0] - 1)
    x1 = np.minimum(x0 + 1, c.shape[1] - 1)
    a = c[y0][:, x0] * (1 - tx) + c[y0][:, x1] * tx
    b = c[y1][:, x0] * (1 - tx) + c[y1][:, x1] * tx
    return a * (1 - ty) + b * ty


class View:
    """The land over one window. Its maps are 1 m data, so they are read on
    a grid of every k-th sample (about 10 cm) and spread bilinearly: the
    same values, at a hundredth of the reads."""

    def __init__(self, land, X, Z, k=None):
        self.land, self.shape = land, X.shape
        cell = abs(float(X[0, 1] - X[0, 0])) if X.shape[1] > 1 else 0.01
        self.k = k or max(1, int(0.1 / cell))
        ys = np.unique(np.r_[np.arange(0, X.shape[0], self.k), X.shape[0] - 1])
        xs = np.unique(np.r_[np.arange(0, X.shape[1], self.k), X.shape[1] - 1])
        self.Xc, self.Zc = X[np.ix_(ys, xs)], Z[np.ix_(ys, xs)]
        self._c = {}

    def coarse(self, name):
        if name not in self._c:
            self._c[name] = self.land.sample(name, self.Xc, self.Zc)
        return self._c[name]

    def sample(self, name, X=None, Z=None):
        return _upsample(self.coarse(name), self.shape, self.k)

    def any(self, names, above=0.0):
        return sum(self.coarse(n) for n in names).max() > above

    def downslope(self, X=None, Z=None):
        e = 1.0
        L = self.land
        hx = L.sample("height", self.Xc + e, self.Zc) - L.sample("height", self.Xc - e, self.Zc)
        hz = L.sample("height", self.Xc, self.Zc + e) - L.sample("height", self.Xc, self.Zc - e)
        g = np.hypot(hx, hz) + 1e-9
        up = lambda a: _upsample(a, self.shape, self.k)  # noqa: E731
        return up(-hx / g), up(-hz / g), up(g / (2 * e))


def ground_mix(recipe, land, X, Z):
    """Per sample, the grounds' factors weighted by the land's masks."""
    grounds = recipe["grounds"]
    if land is None:
        g = grounds["street"]
        return {k: np.full(np.shape(X), g[k], np.float64) for k in GROUND_KEYS}
    out = {k: np.zeros(np.shape(X)) for k in GROUND_KEYS}
    total = np.zeros(np.shape(X))
    for name, g in grounds.items():
        if not isinstance(g, dict) or not g.get("masks"):
            continue
        w = sum(land.sample(m, X, Z) for m in g["masks"])
        w = np.clip(w, 0.0, None)
        for k in GROUND_KEYS:
            out[k] += w * g[k]
        total += w
    # ground no mask names (rare): loose sand
    rest = np.clip(1.0 - total, 0.0, None)
    for k in GROUND_KEYS:
        out[k] = (out[k] + rest * grounds["sand"][k]) / (total + rest)
    return out


# ---------------------------------------------------------------- lines

def _near_segments(line, x0, x1, z0, z1, reach):
    p = np.asarray(line, np.float64)
    a, b = p[:-1], p[1:]
    lo = np.minimum(a, b) - reach
    hi = np.maximum(a, b) + reach
    keep = (hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= z0) & (lo[:, 1] <= z1)
    seg_len = np.hypot(*(b - a).T)
    start = np.concatenate([[0.0], np.cumsum(seg_len)])[:-1]
    return a[keep], b[keep], start[keep]


def line_frame(line, X, Z, reach):
    """Distance to a polyline, signed (+ left of travel), and the distance
    along it, for samples within `reach`. Outside: inf."""
    x0, x1 = float(X.min()), float(X.max())
    z0, z1 = float(Z.min()), float(Z.max())
    A, B, S = _near_segments(line, x0, x1, z0, z1, reach)
    best = np.full(X.shape, np.inf, np.float32)
    lat = np.full(X.shape, np.inf, np.float32)
    along = np.zeros(X.shape, np.float32)
    if len(A) == 0:
        return best, lat, along
    # in float32 about the tile's corner: millimetres hold, and it is twice as fast
    ox, oz = x0, z0
    Xl = (X - ox).astype(np.float32)
    Zl = (Z - oz).astype(np.float32)
    for a, b, s0 in zip(A, B, S):
        d = b - a
        L2 = float(d @ d)
        if L2 <= 0:
            continue
        ax, az = np.float32(a[0] - ox), np.float32(a[1] - oz)
        px = Xl - ax
        pz = Zl - az
        t = np.clip((px * np.float32(d[0]) + pz * np.float32(d[1])) * np.float32(1.0 / L2), 0.0, 1.0)
        px -= t * np.float32(d[0])
        pz -= t * np.float32(d[1])
        dist = np.hypot(px, pz)
        closer = dist < best
        if not closer.any():
            continue
        cross = np.float32(d[0]) * pz - np.float32(d[1]) * px
        np.copyto(best, dist, where=closer)
        np.copyto(lat, np.where(cross < 0, -dist, dist), where=closer)
        np.copyto(along, np.float32(s0) + t * np.float32(math.sqrt(L2)), where=closer)
    return best, lat, along


# ---------------------------------------------------------------- the pieces

def _rills(st, r, land, X, Z, seed):
    q = r["rills"]
    flow = land.sample("flow", X, Z)
    dx, dz, slope = land.downslope(X, Z)
    loose = sum(land.sample(m, X, Z) for m in ("silt", "deposit", "gravel", "sand"))
    gate = smoothstep(q["flow_min"], q["flow_min"] + 0.15, flow) * smoothstep(q["slope_min"], 2 * q["slope_min"], slope)
    gate *= np.clip(loose, 0, 1) * smoothstep(-0.1, 0.35, fbm(X, Z, 9.0, seed + 401, 3))
    if gate.max() <= 0:
        return
    # across the fall line, with the lines wandering as real rills do
    c = X * -dz + Z * dx + 0.6 * fbm(X, Z, 3.0, seed + 402, 3)
    t = c / q["spacing"]
    d = np.abs(t - np.round(t)) * q["spacing"]
    width = q["width"][0] + (q["width"][1] - q["width"][0]) * smoothstep(-0.4, 0.8, noise(X, Z, 5.0, seed + 403))
    depth = q["depth"][0] + (q["depth"][1] - q["depth"][0]) * smoothstep(q["flow_min"], 1.0, flow)
    u = 1.0 - smoothstep(0.0, 0.5 * width, d)
    cut = depth * u ** 1.5 * gate
    st["h"] -= cut
    st["flatten"] = np.maximum(st["flatten"], 0.6 * u * gate)  # water smoothed the floor
    st["mul"] *= 1.0 - 0.06 * u * gate  # finer, damper-looking silt in the bed
    st["masks"]["rill"] = np.maximum(st["masks"]["rill"], u * gate)


def _mud(st, r, land, X, Z, seed):
    q = r["mud"]
    flow = land.sample("flow", X, Z)
    w = sum(land.sample(m, X, Z) for m in q["masks"])
    w = np.clip(w, 0, 1) * smoothstep(q["flow_min"], q["flow_min"] + 0.1, flow)
    w *= smoothstep(-0.2, 0.3, fbm(X, Z, 6.0, seed + 501, 3))
    if w.max() <= 0:
        return
    thick = q["thickness"] * (1.0 + 2.5 * smoothstep(-0.5, 0.8, noise(X, Z, 4.0, seed + 502)))
    k = q["spacing_per_thickness"]
    # two generations: big plates where the mud lay deep, split again as it dried
    big, _ = voronoi_edge(X, Z, k * 0.065, seed + 503)  # about 0.2 m plates where it lay deep
    small, _ = voronoi_edge(X, Z, k * 0.02, seed + 504)  # split again as it dried
    deep = smoothstep(0.012, 0.03, thick)
    cw = q["crack_width"][0] + (q["crack_width"][1] - q["crack_width"][0]) * smoothstep(0.012, 0.04, thick)
    rag = 0.0015 * noise(X, Z, 0.006, seed + 505)
    crack_big = 1.0 - smoothstep(0.5 * cw, 0.5 * cw + 0.0015, big + rag)
    crack_small = 1.0 - smoothstep(0.25 * cw, 0.25 * cw + 0.001, small + rag)
    crack = np.maximum(crack_big, crack_small * (1.0 - 0.5 * deep))
    edge = np.minimum(big, small + 0.01 * deep)
    curl = q["curl"] * (1.0 - smoothstep(0.0, 0.25 * k * 0.065, edge)) * (1.0 - crack)
    st["h"] += w * (curl - thick * crack)
    st["flatten"] = np.maximum(st["flatten"], w)  # the crust hides the sand's own relief
    st["rmul"] *= 1.0 - 0.15 * w * (1.0 - crack)
    st["mul"] *= 1.0 + 0.05 * w * (1.0 - crack) - 0.25 * w * crack
    st["masks"]["mud"] = np.maximum(st["masks"]["mud"], w)


def _salt(st, r, land, X, Z, seed):
    q = r["salt"]
    w = np.clip(sum(land.sample(m, X, Z) for m in q["masks"]), 0, 1)
    if w.max() <= 0.01:
        return
    e, cid = voronoi_edge(X, Z, q["polygon"], seed + 601)
    ridge = q["ridge"] * (1.0 - smoothstep(0.0, 0.03, e)) * (0.6 + 0.4 * cid)
    st["h"] += w * (q["crust"] + ridge)
    a = w * (0.55 + 0.35 * (1.0 - smoothstep(0.0, 0.03, e)))
    for ch, v in zip(("cr", "cg", "cb"), (0.82, 0.8, 0.76)):
        st[ch] = st[ch] * (1 - a) + v * a
    st["ca"] = st["ca"] * (1 - a) + a
    st["flatten"] = np.maximum(st["flatten"], w)
    st["masks"]["salt"] = np.maximum(st["masks"]["salt"], w)


def _blast(st, b, X, Z, seed):
    cx, cz = b["centre"]
    R = b["radius"]
    dx, dz = X - cx, Z - cz
    r = np.hypot(dx, dz)
    if r.min() > R * 1.3:
        return
    ang = np.arctan2(dz, dx)
    streak = fbm(np.cos(ang) * 40.0, np.sin(ang) * 40.0 + r * 0.15, 1.5, seed + 701, 3)  # radial streaks
    edge = R * (1.0 + 0.08 * noise(X, Z, 3.0, seed + 702))
    scour = 1.0 - smoothstep(0.75 * edge, edge, r)
    bank = np.where(r < edge, np.exp(-((r - edge) / (0.05 * R)) ** 2), np.exp(-((r - edge) / (0.12 * R)) ** 2))  # steep inside
    # the exhaust combs the floor into radial grooves, deeper outward, and heaps a bank
    grooves = smoothstep(0.1, 0.6, fbm(np.cos(ang) * 160.0, np.sin(ang) * 160.0 + r * 0.05, 1.0, seed + 703, 3))
    st["h"] += scour * (-0.3 * b["bank"] - 0.015 * grooves * smoothstep(0.2 * R, 0.8 * R, r)) \
        + b["bank"] * bank * (0.8 + 0.4 * streak)
    st["flatten"] = np.maximum(st["flatten"], scour * (0.75 + 0.25 * streak))
    st["mul"] *= 1.0 + 0.04 * scour  # the fines blown off, the coarse pale grains left
    sc = (1.0 - smoothstep(0.0, 0.25 * R, r)) * 0.5
    for ch, v in zip(("cr", "cg", "cb"), (0.09, 0.08, 0.07)):
        st[ch] = st[ch] * (1 - sc) + v * sc
    st["ca"] = st["ca"] * (1 - sc) + sc
    st["masks"]["blast"] = np.maximum(st["masks"]["blast"], np.maximum(scour, bank))
    st["masks"]["scorch"] = np.maximum(st["masks"]["scorch"], sc)
    # the gear's pads, pressed in where the ship's weight stood
    for px, pz in b.get("pads", []):
        d = np.maximum(np.abs(dx - px), np.abs(dz - pz)) - 0.5 * b["pad_size"]
        ins = 1.0 - smoothstep(-0.03, 0.0, d)
        rim = np.exp(-np.maximum(d, 0) / 0.05) * (d > -0.01)
        st["h"] += -b["pad_depth"] * ins + 0.35 * b["pad_depth"] * rim
        st["flatten"] = np.maximum(st["flatten"], ins)


def _bay(st, b, r, X, Z, seed):
    cx, cz = b["centre"]
    R = b["radius"]
    dx, dz = X - cx, Z - cz
    rr = np.hypot(dx, dz)
    if rr.min() > R:
        return
    q = r["bays"]
    floor = 1.0 - smoothstep(R - 0.5, R, rr)
    # oil: blobs where ships stood and leaked, darker and glossier
    oil = smoothstep(0.35, 0.65, fbm(X, Z, 0.9, seed + 801, 4)) * (1.0 - smoothstep(0.0, 0.7 * R, rr)) * floor
    soot = np.exp(-((rr - q["soot"]["radius"] * R) / (0.12 * R)) ** 2) * floor * (0.6 + 0.4 * fbm(X, Z, 1.5, seed + 802, 3))
    blast_in, blast_out = q["blast"]["inner"] * R, q["blast"]["outer"] * R
    ring = smoothstep(blast_in, blast_out, rr) * (1.0 - smoothstep(blast_out, blast_out + 0.6, rr))
    st["h"] += -q["blast"]["sink"] * (1.0 - smoothstep(blast_in, blast_out, rr)) * floor + 0.03 * ring * floor
    for name, a, col in (("soot", soot * 0.8, q["soot"]["albedo"]), ("oil", oil * 0.85, q["oil"]["albedo"])):
        for ch, v in zip(("cr", "cg", "cb"), col):
            st[ch] = st[ch] * (1 - a) + v * a
        st["ca"] = st["ca"] * (1 - a) + a
        st["masks"][name] = np.maximum(st["masks"][name], a)
    st["rmul"] *= 1.0 - (1.0 - q["oil"]["roughness"]) * oil
    st["flatten"] = np.maximum(st["flatten"], floor * 0.6)


def _path(st, way, r, ground, X, Z, seed):
    q = r["paths"][way["kind"]]
    half = 0.5 * (way.get("width") or q["width"])
    reach = half + q["edge"] + 0.5
    dist, lat, along = line_frame(way["line"], X, Z, reach)
    if not np.isfinite(dist).any():
        return
    dist = np.where(np.isfinite(dist), dist, 1e9)
    d = dist + 0.4 * q["edge"] * noise(X, Z, 1.3, seed + 901)
    if way["kind"] == "street":
        # wall to wall, trodden hardest down the middle
        w = (1.0 - smoothstep(0.0, half, d)) ** 0.7
    else:
        w = 1.0 - smoothstep(half, half + q["edge"], d)
    w *= 1.0 - 0.5 * float(way.get("age", 0.0))
    st["h"] -= q["sink"] * w * (0.5 + 0.5 * ground["depth"])
    churn = q.get("churn", 0.0) * float(way.get("busy", 1.0))
    if churn > 0 and w.max() > 0.05:
        # a busy street is churned: yesterday's prints, half filled and overlapping, at two sizes
        e1, _ = voronoi_edge(X, Z, 0.3, seed + 911)
        e2, _ = voronoi_edge(X + 0.11, Z, 0.17, seed + 912)
        bowls = 0.65 * smoothstep(0.0, 0.1, e1) + 0.35 * smoothstep(0.0, 0.055, e2)
        gate = smoothstep(-0.3, 0.4, fbm(X, Z, 2.5, seed + 913, 3))
        st["h"] -= churn * bowls * w * gate
        st["mul"] *= 1.0 + (r["colour"]["disturbed"] - 1.0) * 0.5 * w * gate
    st["flatten"] = np.maximum(st["flatten"], q["flatten"] * w)
    st["mul"] *= 1.0 + (q["albedo"] - 1.0) * w
    st["rmul"] *= 1.0 - 0.12 * w
    st["masks"]["path"] = np.maximum(st["masks"]["path"], w * q["pebbles_out"])


def _groove(st, g, r, ground, X, Z, seed, age_rule):
    """Continuous marks: a sandcrawler's four treads, a dewback's tail, a
    droid's wheels. Each lane: a flat-floored rut, walls at the ground's
    angle, a berm outside, and for treads a grouser bar every shoe."""
    if g["kind"] == "crawler":
        m = r["machines"]["sandcrawler"]
        lanes = [(o, m["tread"]) for o in m["lanes"]]
        depth0, rim0, grouser, pitch = m["depth"], m["rim"], m["grouser"], m["pitch"]
    elif g["kind"] == "wheels":
        m = r["machines"]["r2_d2"]
        lanes = [tuple(t) for t in m["treads"]]
        depth0, rim0, grouser, pitch = m["depth"], m["rim"], 0.0, 1.0
    else:  # tail
        w = r["walkers"]["dewback"]
        lanes = [(0.0, w["tail"])]
        depth0, rim0, grouser, pitch = w["tail_depth"], 0.3 * w["tail_depth"], 0.0, 1.0
    a = float(g.get("age", 0.0))
    fill = age_rule["fill"][0] + (age_rule["fill"][1] - age_rule["fill"][0]) * a
    keep = 1.0 - (age_rule["rim_loss"][0] + (age_rule["rim_loss"][1] - age_rule["rim_loss"][0]) * a)
    soften = age_rule["soften"][0] + (age_rule["soften"][1] - age_rule["soften"][0]) * a
    reach = max(abs(o) + 0.5 * wd for o, wd in lanes) + 0.6
    dist, lat, along = line_frame(g["line"], X, Z, reach)
    ok = np.isfinite(dist)
    if not ok.any():
        return
    lat = np.where(ok, lat, 1e9)
    if g["kind"] == "tail":  # the tail swings from side to side with the stride
        lat = lat - 0.22 * np.sin(2 * math.pi * along / r["walkers"]["dewback"]["stride"] + 1.3)
    depth = depth0 * ground["depth"]
    crisp = ground["crisp"]
    run = np.maximum(depth * ((1.0 - crisp) / stamps.REPOSE + crisp * 0.3), 0.003) + soften
    rag = 0.004 * noise(X, Z, 0.02, seed + 951)
    for o, wd in lanes:
        if np.abs(lat - o).min() > 0.5 * wd + 0.25 * wd + 0.5:
            continue  # this lane does not reach the window
        e = np.abs(lat - o) - 0.5 * wd + rag  # < 0 inside
        ins = smoothstep(0.0, run, -e)
        floor = depth * (1.0 - fill)
        bars = 0.0
        if grouser > 0:
            ph = (along / pitch) % 1.0
            bars = grouser * ground["crisp"] * (1.0 - smoothstep(0.0, 0.12, np.abs(ph - 0.5))) * (1.0 - a)
        cut = np.minimum(depth, floor) - bars * 0.5
        berm = rim0 * ground["rim"] * keep * np.exp(1.0 - np.maximum(e, 0) / (0.25 * wd + run)) \
            * (np.maximum(e, 0) / (0.25 * wd + run)) * (e > 0)
        st["h"] = st["h"] * (1 - ins) + (st["h"] - np.maximum(cut, 0.0)) * ins + berm
        st["flatten"] = np.maximum(st["flatten"], ins * (1.0 - a))
        st["mul"] *= 1.0 + (r["colour"]["disturbed"] - 1.0) * np.clip(ins + berm / max(rim0, 1e-6), 0, 1) * (1.0 - a)
        st["masks"]["turned"] = np.maximum(st["masks"]["turned"], ins * (1.0 - a))


def _sweep_weight(sw, m, X, Z):
    """Where a hovering speeder's downwash went: 1 under the craft, 0 beyond."""
    hw = 0.5 * m["width"] * m["sweep"]
    dist, lat, along = line_frame(sw["line"], X, Z, hw + 0.8)
    ok = np.isfinite(dist)
    if not ok.any():
        return None, None, None, hw
    lat = np.where(ok, lat, 1e9)
    return 1.0 - smoothstep(hw - 0.45, hw, np.abs(lat)), lat, along, hw


def _sweep(st, sw, r, X, Z, seed):
    """A landspeeder's pass: no ruts (it hovers, 0.5 m up) but its downwash
    blows the loose top off a band a little wider than the craft, smooths
    ripples and older prints (done in _prints), leaves fine streaks along
    the way and two low windrows of blown sand at the band's sides."""
    m = r["machines"]["landspeeder"]
    w, lat, along, hw = _sweep_weight(sw, m, X, Z)
    if w is None:
        return
    a = float(sw.get("age", 0.0))
    fresh = 1.0 - a
    streak = m["streak"] * noise(along / 2.5, lat / 0.05, 1.0, seed + 961) * w * fresh
    e = np.abs(lat) - hw - 0.2
    berm = m["berm"] * (0.4 + 0.6 * fresh) * np.exp(-(e / 0.22) ** 2) * (1.0 + 0.5 * noise(X, Z, 0.4, seed + 962))
    st["h"] += streak + berm * (np.abs(lat) < 1e8)
    st["flatten"] = np.maximum(st["flatten"], m["smooth"] * w * fresh)
    st["mul"] *= 1.0 + (r["colour"]["compacted"] - 1.0) * 0.5 * w * fresh
    st["masks"]["sweep"] = np.maximum(st["masks"]["sweep"], w * fresh)


def _drifts(st, houses, r, X, Z, seed):
    """Sand banked at the foot of the walls: a low fillet along every wall,
    a ramp a little off the wall that faces the wind (the wind's eddy keeps
    a narrow gap there), a longer tail in the lee; little in front of a
    door, which is walked and swept. Each wall gives its own bank, worked
    out only near it; where two meet, the higher wins, so corners join
    without a step."""
    d = r["drifts"]
    to = math.radians(d["wind_from"] + 180.0)
    wv = np.array([math.sin(to), math.cos(to)])  # where the wind blows to (east, north)
    x0, x1 = float(X[0, 0]), float(X[0, -1])
    z1, z0 = float(Z[0, 0]), float(Z[-1, 0])
    cell = float(X[0, 1] - X[0, 0]) if X.shape[1] > 1 else 0.01
    drift = np.zeros(X.shape)
    for hs in houses:
        P = np.asarray(hs["poly"], float)
        n = len(P)
        area = 0.5 * sum(P[i, 0] * P[(i + 1) % n, 1] - P[(i + 1) % n, 0] * P[i, 1] for i in range(n))
        sgn = 1.0 if area > 0 else -1.0  # counter-clockwise: outward normal is (dz, -dx)
        for i in range(n):
            a, b = P[i], P[(i + 1) % n]
            dv = b - a
            L = math.hypot(*dv)
            if L <= 0.05:
                continue
            u = dv / L
            nrm = sgn * np.array([u[1], -u[0]])
            f = -float(nrm @ wv)  # 1: the wall faces into the wind
            ww, lee = max(f, 0.0), max(-f, 0.0)
            H = d["fillet"][0] + d["windward"][0] * ww + d["lee"][0] * lee
            R = d["fillet"][1] + d["windward"][1] * ww + d["lee"][1] * lee
            reach = R * 1.3 + 0.05
            if min(a[0], b[0]) - reach > x1 or max(a[0], b[0]) + reach < x0 or \
               min(a[1], b[1]) - reach > z1 or max(a[1], b[1]) + reach < z0:
                continue
            c0 = max(0, int((min(a[0], b[0]) - reach - x0) / cell))
            c1 = min(X.shape[1], int((max(a[0], b[0]) + reach - x0) / cell) + 2)
            r0 = max(0, int((z1 - max(a[1], b[1]) - reach) / cell))
            r1 = min(X.shape[0], int((z1 - min(a[1], b[1]) + reach) / cell) + 2)
            if c1 <= c0 or r1 <= r0:
                continue
            px = X[r0:r1, c0:c1] - a[0]
            pz = Z[r0:r1, c0:c1] - a[1]
            along = px * u[0] + pz * u[1]
            out = px * nrm[0] + pz * nrm[1]  # metres out from the wall's face
            t = np.clip(along, 0.0, L)
            dist = np.hypot(px - t * u[0], pz - t * u[1])
            # not behind the wall; past its ends the bank wraps round the corner
            side = np.maximum(smoothstep(-0.25, -0.02, out),
                              np.maximum(smoothstep(0.0, 0.15, -along), smoothstep(0.0, 0.15, along - L)))
            # the bank swells and thins along the wall, slowly: metres, not decimetres
            ek = (int(abs(a[0] * 131.0) + abs(a[1] * 977.0) + abs(b[0] * 31.0)) & 0xFFFF)
            vary = 1.0 + d["vary"] * noise(along / 2.8, out * 0.0 + ek, 1.0, seed + 971)
            reachv = R * (1.0 + 0.5 * d["vary"] * noise(along / 1.7, out * 0.0 + ek, 1.0, seed + 972))
            Hv = H * vary
            for dr in hs.get("doors", []):
                if dr[0] == i:
                    Hv = Hv * (1.0 - (1.0 - d["door_keep"]) * (1.0 - smoothstep(0.5 * dr[2], 0.5 * dr[2] + 0.6, np.abs(along - dr[1]))))
            q = np.clip(dist / reachv, 0.0, 1.0)
            gap = 1.0 - ww * (1.0 - smoothstep(0.0, d["gap"], dist))
            h = Hv * (1.0 - q) ** 1.6 * gap * side
            drift[r0:r1, c0:c1] = np.maximum(drift[r0:r1, c0:c1], h)
    if drift.max() <= 0:
        return
    s = smoothstep(0.0, 0.02, drift)
    st["h"] += drift
    st["flatten"] = np.maximum(st["flatten"], d["flatten"] * s)
    st["mul"] *= 1.0 + (d["colour"] - 1.0) * s
    st["masks"]["drift"] = np.maximum(st["masks"]["drift"], s)


def _prints(st, prints, r, land, X, Z, cell, seed, sweeps=()):
    walkers = r["walkers"]
    x0, x1 = float(X[0, 0]), float(X[0, -1])
    z1, z0 = float(Z[0, 0]), float(Z[-1, 0])
    order = sorted(range(len(prints)), key=lambda i: -prints[i]["age"])  # oldest first
    for i in order:
        p = prints[i]
        w = walkers[p["kind"]]
        R = stamps.reach(p["kind"], w)
        if p["x"] + R < x0 or p["x"] - R > x1 or p["z"] + R < z0 or p["z"] - R > z1:
            continue
        c0 = max(0, int(math.floor((p["x"] - R - x0) / cell)))
        c1 = min(X.shape[1], int(math.ceil((p["x"] + R - x0) / cell)) + 1)
        r0 = max(0, int(math.floor((z1 - p["z"] - R) / cell)))
        r1 = min(X.shape[0], int(math.ceil((z1 - p["z"] + R) / cell)) + 1)
        if c1 <= c0 or r1 <= r0:
            continue
        g = ground_mix(r, land, np.array([p["x"]]), np.array([p["z"]]))
        g = {k: float(v[0]) for k, v in g.items()}
        if g["depth"] <= 0.02:
            continue  # rock: no print
        sx, sz = X[r0:r1, c0:c1], Z[r0:r1, c0:c1]
        key = int(abs(p["x"] * 1000) + abs(p["z"] * 7919)) & 0x7FFFFFFF
        s = stamps.stamp(p["kind"], w, g, p["age"], sx, sz, p["x"], p["z"], p["heading"], p["side"],
                         key, seed + key % 9973, r["age"], hind=p.get("hind", False))
        h = st["h"][r0:r1, c0:c1]
        ins = s["inside"]
        base = float((h * ins).sum() / max(ins.sum(), 1e-9)) if ins.sum() > 0 else float(h.mean())
        new = h * (1 - ins) + (base - s["pit"]) * ins + s["rim"]
        keep, swept = 1.0, False
        for sw, wfield in sweeps:  # a speeder that passed after this print blew most of it away
            if sw.get("age", 0.0) < p["age"] and wfield is not None:
                keep = keep * (1.0 - r["machines"]["landspeeder"]["settle"] * wfield[r0:r1, c0:c1])
                swept = True
        if swept:
            ins = ins * keep
            s = dict(s, turned=s["turned"] * keep)
        st["h"][r0:r1, c0:c1] = h + (new - h) * keep
        fresh = 1.0 - 0.8 * p["age"]
        st["flatten"][r0:r1, c0:c1] = np.maximum(st["flatten"][r0:r1, c0:c1], ins * fresh)
        st["mul"][r0:r1, c0:c1] *= 1.0 + (r["colour"]["disturbed"] - 1.0) * s["turned"]
        st["masks"]["prints"][r0:r1, c0:c1] = np.maximum(st["masks"]["prints"][r0:r1, c0:c1], ins)
        st["masks"]["turned"][r0:r1, c0:c1] = np.maximum(st["masks"]["turned"][r0:r1, c0:c1], s["turned"])


# ---------------------------------------------------------------- one window

def evaluate(scene, x0, z1, cell, nx, nz):
    r = scene["recipe"]
    seed = scene["seed"]
    land = scene.get("land")
    xs = x0 + np.arange(nx) * cell
    zs = z1 - np.arange(nz) * cell
    X, Z = np.meshgrid(xs, zs)
    shape = (nz, nx)
    st = {k: np.zeros(shape) for k in ("h", "flatten", "cr", "cg", "cb", "ca")}
    st["rmul"] = np.ones(shape)
    st["mul"] = np.ones(shape)
    st["masks"] = {m: np.zeros(shape) for m in MASKS}
    view = View(land, X, Z) if land is not None else None
    ground = ground_mix(r, view, X, Z)

    if scene.get("water") and view is not None:
        if view.any(["flow"], r["rills"]["flow_min"]) and view.any(["silt", "deposit", "gravel", "sand"], 0.05):
            _rills(st, r, view, X, Z, seed)
        if view.any(["flow"], r["mud"]["flow_min"]) and view.any(r["mud"]["masks"], 0.05):
            _mud(st, r, view, X, Z, seed)
        if view.any(r["salt"]["masks"], 0.01):
            _salt(st, r, view, X, Z, seed)
    for b in scene.get("blasts", []):
        _blast(st, b, X, Z, seed)
    for b in scene.get("bays", []):
        _bay(st, b, r, X, Z, seed)
    for way in sorted(scene.get("ways", []), key=lambda w: -w.get("age", 0.0)):
        _path(st, way, r, ground, X, Z, seed)
    if scene.get("houses"):
        _drifts(st, scene["houses"], r, X, Z, seed)
    for g in sorted(scene.get("grooves", []), key=lambda w: -w.get("age", 0.0)):
        _groove(st, g, r, ground, X, Z, seed, r["age"])
    sweeps = []
    for sw in scene.get("sweeps", []):
        _sweep(st, sw, r, X, Z, seed)
        sweeps.append((sw, _sweep_weight(sw, r["machines"]["landspeeder"], X, Z)[0]))
    _prints(st, scene.get("prints", []), r, land, X, Z, cell, seed, sweeps)

    out = {k: st[k].astype(np.float32) for k in ("h", "flatten", "rmul", "mul", "cr", "cg", "cb", "ca")}
    out["masks"] = {k: v.astype(np.float32) for k, v in st["masks"].items()}
    return out
