"""Footprint and track stamps: pure numpy, importable from hython and plain python.

Stamp frame: metres, origin at the contact centre, +Z forward (toe), +X right,
height delta in metres (negative = down). Arrays are [iz, ix]: row index grows
with +Z, column index grows with +X, so in an image the stamp is a map seen from
above (x right, +Z down the page). Pixel [0,0] has its centre at (x0M, z0M).

The sink depth and rim width come from sinkage.py (Bekker pressure-sinkage, Wong
2008), so a stamp always agrees with physics/sinkage.json.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sinkage  # noqa: E402  (same folder)

VERSION = "v001"
SMIN_K = 0.02
CHANNELS = ("height", "wet", "disturbed", "contact", "crack")

# which shape each reference load uses, and its pixel size in metres
KIND = {
    "person": "boot", "tusken": "wrap", "jawa": "wrap07", "bantha": "bantha",
    "dewback": "dewback", "sandcrawler": "tread",
    "landspeeder": "hover", "skiff": "hover", "khetanna": "hover",
}
PIXEL = {"boot": 0.002, "wrap": 0.002, "wrap07": 0.002, "bantha": 0.004,
         "dewback": 0.004, "tread": 0.01, "hover": 0.05}
TREAD_PERIOD = 0.6
TREAD_WIDTH = 3.0
TREAD_BAR = 0.12


# ---------------------------------------------------------------- helpers
def smoothstep(a, b, x):
    if b == a:
        return (np.asarray(x) >= b).astype(np.float64)
    t = np.clip((np.asarray(x, dtype=np.float64) - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smin(a, b, k=SMIN_K):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def ellipse(x, z, cx, cz, rx, rz):
    """Approximate signed distance (m) to an ellipse; exact on the axes."""
    return (np.hypot((x - cx) / rx, (z - cz) / rz) - 1.0) * min(rx, rz)


def segment_dist(x, z, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0.0, 1.0)
    return np.hypot(x - (ax + t * dx), z - (az + t * dz))


def hash01(ix, iz, seed):
    """Deterministic integer-lattice hash to [0,1)."""
    h = (np.asarray(ix, dtype=np.int64) * 374761393
         + np.asarray(iz, dtype=np.int64) * 668265263
         + int(seed) * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF) / float(0x1000000)


def value_noise(x, z, cell, seed=1):
    """Smooth value noise in [-1, 1] with lattice spacing `cell` metres."""
    gx, gz = np.asarray(x) / cell, np.asarray(z) / cell
    ix, iz = np.floor(gx).astype(np.int64), np.floor(gz).astype(np.int64)
    fx, fz = gx - ix, gz - iz
    ux, uz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    v = lambda a, b: hash01(ix + a, iz + b, seed) * 2.0 - 1.0  # noqa: E731
    return ((v(0, 0) * (1 - ux) + v(1, 0) * ux) * (1 - uz)
            + (v(0, 1) * (1 - ux) + v(1, 1) * ux) * uz)


def worley(x, z, cell, seed=1):
    """Nearest and second-nearest jittered-grid point distances (F1, F2) in metres."""
    x, z = np.asarray(x, dtype=np.float64), np.asarray(z, dtype=np.float64)
    ix, iz = np.floor(x / cell).astype(np.int64), np.floor(z / cell).astype(np.int64)
    f1 = np.full(x.shape, 1e9)
    f2 = np.full(x.shape, 1e9)
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            cx, cz = ix + dx, iz + dz
            px = (cx + hash01(cx, cz, seed)) * cell
            pz = (cz + hash01(cx, cz, seed + 7)) * cell
            d = np.hypot(x - px, z - pz)
            f2 = np.minimum(f2, np.maximum(f1, d))
            f1 = np.minimum(f1, d)
    return f1, f2


def hillshade(h, px, exag=3.0):
    """Light from the north-west (x left, -Z up the page), 45 deg up, height x exag. 0..1."""
    gz, gx = np.gradient(np.asarray(h, dtype=np.float64) * exag, px)
    n = np.sqrt(gx * gx + 1.0 + gz * gz)
    lx, ly, lz = -0.5, math.sqrt(0.5), -0.5
    return np.clip((-gx * lx + ly - gz * lz) / n, 0.0, 1.0)


def slump(h, px, repose_deg, periodic_z=False, iters=200):
    """Talus relaxation, 4-neighbours. Moves half the excess over tan(repose)*px,
    shared over the 4 directions. Volume-conserving by construction."""
    h = h.copy()
    thr = math.tan(math.radians(repose_deg)) * px
    for _ in range(iters):
        out = np.zeros_like(h)
        moves = []
        for axis in (0, 1):
            for sgn in (1, -1):
                hn = np.roll(h, sgn, axis=axis)          # neighbour at index - sgn
                flow = np.maximum(h - hn - thr, 0.0) * 0.5 / 4.0
                if not (axis == 0 and periodic_z):        # kill the wrapped pair
                    sl = [slice(None), slice(None)]
                    sl[axis] = slice(0, 1) if sgn == 1 else slice(-1, None)
                    flow[tuple(sl)] = 0.0
                out += flow
                moves.append((axis, sgn, flow))
        h -= out
        for axis, sgn, flow in moves:
            h += np.roll(flow, -sgn, axis=axis)           # lands on the neighbour
    return h


# ---------------------------------------------------------------- shapes
# each shape: f(X, Z) -> (sdf, depth_factor[, extra]); depth_factor multiplies depth.
def _boot_weight(z):
    zs = np.array([-0.14, -0.05, -0.03, 0.01, 0.03, 0.08, 0.10, 0.15])
    ws = np.array([1.0, 1.0, 0.6, 0.6, 0.85, 0.85, 0.7, 0.7])
    i = np.clip(np.searchsorted(zs, z, side="right") - 1, 0, len(zs) - 2)
    t = np.clip((z - zs[i]) / (zs[i + 1] - zs[i]), 0.0, 1.0)
    t = t * t * (3 - 2 * t)
    return ws[i] + (ws[i + 1] - ws[i]) * t


FOOT_K = 0.03


def shape_boot(X, Z, wrap=False, scale=1.0, lugs=True):
    """A RIGHT foot in the body frame: +Z toe, +X lateral (outer) side. `lugs` False drops the
    tread lugs / cloth ridges (the ground grains are bigger than they are)."""
    xs, zs = X / scale, Z / scale
    heel = ellipse(xs, zs, 0, -0.09, 0.040, 0.050)
    arch = ellipse(xs, zs, 0.012, -0.015, 0.030, 0.060)   # the lateral side carries the arch
    ball = ellipse(xs, zs, 0, 0.06, 0.050, 0.075)
    toe = ellipse(xs, zs, 0, 0.11, 0.040, 0.030)
    sdf = smin(smin(smin(heel, arch, FOOT_K), ball, FOOT_K), toe, FOOT_K) * scale
    f = _boot_weight(zs)
    mod = np.zeros_like(f)       # relative lug / ridge modulation; the caller fades it in on the floor plateau
    if lugs:
        if not wrap:
            sq = np.tanh(4.0 * np.sin(2 * math.pi * zs / 0.012))     # smoothed square wave
            tread = ((zs < -0.04) & (zs > -0.14)) | ((zs > 0.01) & (zs < 0.10))
            mod = 0.15 * sq * tread
        else:
            mod = (0.05 * value_noise(xs, zs, 0.01, seed=3)
                   + 0.04 * np.sin(2 * math.pi * (xs + zs) / 0.02))
    return sdf, f, mod


def components(mask):
    """Number of 4-connected components of a boolean mask (no scipy)."""
    todo = np.argwhere(mask)
    seen = np.zeros(mask.shape, bool)
    n = 0
    nz, nx = mask.shape
    for z0, x0 in todo:
        if seen[z0, x0]:
            continue
        n += 1
        stack = [(z0, x0)]
        seen[z0, x0] = True
        while stack:
            z, x = stack.pop()
            for zz, xx in ((z + 1, x), (z - 1, x), (z, x + 1), (z, x - 1)):
                if 0 <= zz < nz and 0 <= xx < nx and mask[zz, xx] and not seen[zz, xx]:
                    seen[zz, xx] = True
                    stack.append((zz, xx))
    return n


def shape_bantha(X, Z):
    sdf = np.hypot(X, Z) - 0.20
    mult = np.ones_like(X)
    for a in (-30.0, 0.0, 30.0):
        ar = math.radians(a)
        dot = np.hypot(X - 0.19 * math.sin(ar), Z - 0.19 * math.cos(ar)) - 0.035
        sdf = smin(sdf, dot)
        mult = mult * (1.0 + 0.15 * smoothstep(0.0, 0.01, -dot))
    return sdf, mult


def shape_dewback(X, Z):
    sdf = ellipse(X, Z, 0.0, -0.03, 0.08, 0.07)
    mult = np.ones_like(X)
    for a in (-25.0, 0.0, 25.0):
        ar = math.radians(a)
        ex, ez = 0.12 * math.sin(ar), -0.03 + 0.12 * math.cos(ar)
        cap = segment_dist(X, Z, 0.0, -0.03, ex, ez) - 0.0175
        sdf = smin(sdf, cap)
        cx, cz = ex + 0.0175 * math.sin(ar), ez + 0.0175 * math.cos(ar)
        claw = np.hypot(X - cx, Z - cz) - 0.01
        sdf = smin(sdf, claw)
        mult = mult * (1.0 + 0.3 * smoothstep(0.0, 0.006, -claw))
    return sdf, mult


def shape_tread(X, Z, px):
    sdf = np.abs(X) - TREAD_WIDTH / 2.0                  # long sides only
    zz = np.mod(Z + TREAD_PERIOD / 2.0, TREAD_PERIOD) - TREAD_PERIOD / 2.0
    bar = 1.0 - smoothstep(TREAD_BAR / 2 - px / 2, TREAD_BAR / 2 + px / 2, np.abs(zz))
    return sdf, 0.85 + 0.30 * bar


def _bbox(fn, half):
    s = 0.005
    g = np.arange(-half, half + s / 2, s)
    X, Z = np.meshgrid(g, g)
    sdf = fn(X, Z)[0]
    ins = sdf < 0
    xs, zs = X[ins], Z[ins]
    return xs.min() - s, xs.max() + s, zs.min() - s, zs.max() + s


def _canvas(lo, hi, px, margin, multiple=64):
    lo, hi = lo - margin, hi + margin
    n = int(math.ceil(round((hi - lo) / px, 6) / multiple)) * multiple
    start = lo - (n * px - (hi - lo)) / 2.0
    return n, start + px / 2.0                            # count, centre of pixel 0


# ---------------------------------------------------------------- the stamp
def make_stamp(load_name, load, mat_name, mat, max_sink, version=VERSION):
    """Return {'channels': {name: float32[nz,nx]}, 'meta': {...}} for one load on one material."""
    kind = KIND.get(load_name) or ("hover" if load.get("hover") else None)
    if kind is None:
        raise ValueError("no stamp shape for load %r" % load_name)
    px = PIXEL[kind]
    cell = sinkage.cell(load, mat, max_sink)
    p_kpa = cell["pKPa"]

    if kind == "hover":
        return _make_hover(load_name, load, px, p_kpa, version)

    z = cell["z"]
    holds = bool(cell.get("crustHolds"))
    rim_w = cell["rimWidthM"]
    margin = max(1.5 * rim_w, 0.05)
    periodic_z = kind == "tread"

    # lugs and cloth ridges only print where the sinkage is deeper than 3 grains
    lugs = z > 3.0 * (mat.get("d50mm") or 0.0) / 1000.0
    if kind == "boot":
        fn = lambda X, Z: shape_boot(X, Z, lugs=lugs)                        # noqa: E731
    elif kind == "wrap":
        fn = lambda X, Z: shape_boot(X, Z, wrap=True, lugs=lugs)             # noqa: E731
    elif kind == "wrap07":
        fn = lambda X, Z: shape_boot(X, Z, wrap=True, scale=0.7, lugs=lugs)  # noqa: E731
    elif kind == "bantha":
        fn = shape_bantha
    elif kind == "dewback":
        fn = shape_dewback
    else:
        fn = lambda X, Z: shape_tread(X, Z, px)                              # noqa: E731

    if kind == "tread":
        nx, x0 = _canvas(-TREAD_WIDTH / 2, TREAD_WIDTH / 2, px, margin)
        nz = int(round(TREAD_PERIOD / px))                  # exactly one period: seamless in Z
        z0 = -TREAD_PERIOD / 2.0 + px / 2.0
    else:
        bx0, bx1, bz0, bz1 = _bbox(fn, 0.4)
        nx, x0 = _canvas(bx0, bx1, px, margin)
        nz, z0 = _canvas(bz0, bz1, px, margin)
    X, Z = np.meshgrid(x0 + px * np.arange(nx), z0 + px * np.arange(nz))
    res = fn(X, Z)
    if len(res) == 3:               # boot / wrap: tread and cloth modulation only on the floor plateau
        sdf, mult, mod = res
        e_wall = max(0.15 * z, 1e-9)
        mult = mult * (1.0 + mod * smoothstep(e_wall, 2.0 * e_wall, -sdf))
    else:
        sdf, mult = res
    inside = sdf < 0
    n_comp = components(inside)
    if kind in ("boot", "wrap", "wrap07"):
        assert n_comp == 1, "%s/%s: foot outline has %d regions, expected 1" % (load_name, mat_name, n_comp)

    height = np.zeros((nz, nx))
    rim = np.zeros((nz, nx))
    crack = np.zeros((nz, nx))
    vp = vr = 0.0
    depth_e = 0.0
    if holds:
        height = -0.002 * inside
    elif z > 0:
        depth_e = max(0.15 * z, 1e-9)                       # a steep wall; slump lays it back to repose
        height = -z * mult * smoothstep(0.0, depth_e, -sdf)
        vp = float(-height.sum() * px * px)
        vr = mat.get("displace", 0.0) * vp
        w = rim_w / 2.0
        if mat_name == "mud":
            w *= 0.5
        if vr > 0 and w > 0:
            d = np.maximum(sdf, 0.0)
            f = np.where(sdf > 0, (d / w) * np.exp(1.0 - d / w), 0.0)
            if kind in ("boot", "wrap", "wrap07"):          # push-off: the toe end throws more forward
                # (the clamp is eased with smoothstep: a bare ramp has a kink along the whole line Z = 0
                # that shows as a straight crease across the stamp in the hillshade)
                f = f * (1.0 + 0.5 * smoothstep(0.0, 0.14, Z))
            # fade the long tail to zero before the canvas edge (no step where the stamp is
            # blitted); by distance from the print, so there is no square frame at the edge
            f = f * (1.0 - smoothstep(0.35 * margin, 0.95 * margin, sdf))
            if mat_name == "gravel":
                c = max(mat.get("d50mm") or 12.0, 1.0) / 1000.0
                f1, _ = worley(X, Z, c, seed=11)
                f = f * (0.5 + np.clip(1.0 - f1 / (0.7 * c), 0.0, 1.0))
            s = f.sum() * px * px
            if s > 0:
                rim = vr * f / s
        height = height + rim
        if mat.get("slump"):
            before = height.sum() * px * px
            height = slump(height, px, mat["reposeDeg"], periodic_z=periodic_z)
            err = abs(before - height.sum() * px * px)
            assert err < 1e-6, "slump lost volume: %g m3" % err
        if "crust" in mat:                                  # broken crust: plates and cracks
            spacing = 0.06 * math.sqrt(load["contactAreaM2"] / 0.02)
            f1, f2 = worley(X, Z, spacing, seed=5)
            edge = (f2 - f1) < 2.0 * px
            ring = (sdf > -0.5 * rim_w) & (sdf < 1.5 * rim_w)
            crack = (edge & ring).astype(np.float64)

    fall = max(2.0 * rim_w, 2.0 * px)
    outside = 1.0 - smoothstep(0.0, fall, sdf)
    disturbed = np.where(inside, 1.0, outside)
    wet = disturbed.copy() if mat_name == "mud" else np.zeros_like(disturbed)
    contact = inside.astype(np.float64)

    ch = {"height": height, "wet": wet, "disturbed": disturbed, "contact": contact, "crack": crack}
    ch = {k: v.astype(np.float32) for k, v in ch.items()}
    meta = {
        "load": load_name, "material": mat_name, "kind": kind, "pixelM": px,
        "sizePx": [nx, nz], "origin": "centre", "forward": "+Z", "right": "+X",
        "x0M": x0, "z0M": z0, "rowsAre": "+Z down the page (map from above, x right)",
        "zM": z, "rimPeakM": float(ch["height"].max()), "rimWidthM": rim_w,
        "volPrintM3": vp, "volRimM3": float(rim.sum() * px * px),
        "pKPa": p_kpa, "crustHolds": holds, "crustBroken": bool("crust" in mat and not holds and z > 0),
        "materialsVersion": version, "tileableZ": periodic_z,
        "layerLimited": bool(cell.get("layerLimited")), "contactComponents": int(n_comp),
        "lugs": bool(lugs), "side": "R (body frame: +X = the right side of the body)",
    }
    if periodic_z:
        meta["periodZM"] = TREAD_PERIOD
    return {"channels": ch, "meta": meta}


def _make_hover(load_name, load, px, p_kpa, version):
    fx, fy = load["footprintM"]                              # length (Z), width (X)
    rz, rx = fx / 2.0, fy / 2.0
    margin = 0.05
    nx, x0 = _canvas(-rx, rx, px, margin)
    nz, z0 = _canvas(-rz, rz, px, margin)
    X, Z = np.meshgrid(x0 + px * np.arange(nx), z0 + px * np.arange(nz))
    r = np.hypot(X / rx, Z / rz)
    mask = 1.0 - smoothstep(0.70, 1.0, r)                    # 30% soft edge
    zero = np.zeros((nz, nx), np.float32)
    ch = {"height": zero, "wet": zero.copy(), "disturbed": mask.astype(np.float32),
          "contact": zero.copy(), "crack": zero.copy(), "flatten": mask.astype(np.float32)}
    meta = {
        "load": load_name, "material": "any", "kind": "hover", "hover": True,
        "hoverHeightM": load.get("hoverHeightM"), "pixelM": px, "sizePx": [nx, nz],
        "origin": "centre", "forward": "+Z", "right": "+X", "x0M": x0, "z0M": z0,
        "rowsAre": "+Z down the page (map from above, x right)",
        "zM": 0.0, "rimPeakM": 0.0, "rimWidthM": 0.0, "volPrintM3": 0.0, "volRimM3": 0.0,
        "pKPa": p_kpa, "crustHolds": False, "materialsVersion": version, "tileableZ": False,
        "footprintM": [fx, fy],
    }
    return {"channels": ch, "meta": meta}
