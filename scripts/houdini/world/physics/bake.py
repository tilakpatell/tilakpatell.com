"""Bake footprint and track stamps into a height grid: the displacement-stamp path
for renders and Astra. numpy only (the CLI's EXR output needs OpenImageIO, so run
it with hython).

footsteps JSON: list of {"p":[x,y,z], "headingRad": rotation about +Y (0 = facing +Z),
"load", "material", "t", optional "weight", optional "side" ("R" default, "L" mirrors X),
optional "lengthM" (tread segments)}. Stamps are right feet in the body frame: +X is the body's
right, so with heading pi/2 (walking +X) the right is +Z and the left is -Z.

Grid: height_grid[iz, ix]; sample [iz, ix] is at world (ox + ix*px, oz + iz*px)
with origin_xz = (ox, oz) the centre of sample [0, 0].

CLI:
  bake.py --rect x0 z0 x1 z1 --px 0.005 --footsteps f.json --out disp.exr [--stamps ROOT]
"""
import argparse
import json
import math
import os

import numpy as np

LAYERS = ("wet", "disturbed", "contact", "crack", "flatten")
EXR_ORDER = ("height",) + LAYERS


def default_stamps_root():
    root = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
    return os.path.join(root, "physics", "stamps", "v001")


# ---------------------------------------------------------------- stamp loading
def load_stamp(stamps_root, load, material, _cache={}):
    key = (os.path.abspath(stamps_root), load, material)
    if key in _cache:
        return _cache[key]
    d = os.path.join(stamps_root, load, material)
    if not os.path.isdir(d):
        d = os.path.join(stamps_root, load, "any")
    if not os.path.isdir(d):
        raise FileNotFoundError("no stamp for load=%r material=%r under %s" % (load, material, stamps_root))
    with open(os.path.join(d, "meta.json")) as f:
        meta = json.load(f)
    z = np.load(os.path.join(d, "channels.npz"))
    ch = {k: z[k].astype(np.float64) for k in z.files}
    _cache[key] = (ch, meta)
    return ch, meta


def _prefilter(ch, meta, grid_px, _cache={}):
    """Area-average the stamp down to about the grid pixel size (keeps volume, avoids aliasing)."""
    px_s = meta["pixelM"]
    k = int(round(grid_px / px_s))
    nz, nx = ch["height"].shape
    if k <= 1:
        return ch, px_s, meta["x0M"], meta["z0M"]
    if meta.get("tileableZ") and nz % k:
        return ch, px_s, meta["x0M"], meta["z0M"]
    out = {}
    pz, pxn = (-nz) % k, (-nx) % k
    for name, a in ch.items():
        a = np.pad(a, ((0, pz), (0, pxn)))
        out[name] = a.reshape(a.shape[0] // k, k, a.shape[1] // k, k).mean(axis=(1, 3))
    shift = (k - 1) / 2.0 * px_s
    return out, px_s * k, meta["x0M"] + shift, meta["z0M"] + shift


def _bilinear(a, fx, fz, wrapz):
    nzs, nxs = a.shape
    x0 = np.floor(fx).astype(np.int64)
    z0 = np.floor(fz).astype(np.int64)
    tx, tz = fx - x0, fz - z0

    def g(zi, xi):
        if wrapz:
            zi = zi % nzs
            zok = 1.0
        else:
            zok = ((zi >= 0) & (zi < nzs)).astype(np.float64)
            zi = np.clip(zi, 0, nzs - 1)
        xok = ((xi >= 0) & (xi < nxs)).astype(np.float64)
        xi = np.clip(xi, 0, nxs - 1)
        return a[zi, xi] * xok * zok

    return ((g(z0, x0) * (1 - tx) + g(z0, x0 + 1) * tx) * (1 - tz)
            + (g(z0 + 1, x0) * (1 - tx) + g(z0 + 1, x0 + 1) * tx) * tz)


# ---------------------------------------------------------------- the bake
def apply_stamps(height_grid, origin_xz, px, footsteps, stamps_root):
    """Add every footstep's stamp to the grid.

    Returns {'height': height_grid + delta, 'heightDelta': delta, 'wet', 'disturbed',
    'contact', 'crack', 'flatten'} as float64 arrays; the masks are max-combined.
    """
    base = np.asarray(height_grid, dtype=np.float64)
    nz, nx = base.shape
    ox, oz = origin_xz
    delta = np.zeros_like(base)
    layers = {k: np.zeros_like(base) for k in LAYERS}
    for fs in sorted(footsteps, key=lambda f: f.get("t", 0.0)):
        ch0, meta = load_stamp(stamps_root, fs["load"], fs.get("material", "sand"))
        ch, pxs, sx0, sz0 = _prefilter(ch0, meta, px)
        nzs, nxs = ch["height"].shape
        wrapz = bool(meta.get("tileableZ"))
        wgt = float(fs.get("weight", 1.0))
        px_, py_, pz_ = fs["p"]
        th = float(fs.get("headingRad", 0.0))
        c, s = math.cos(th), math.sin(th)
        u0, u1 = sx0 - pxs / 2, sx0 + (nxs - 0.5) * pxs
        if wrapz:
            half = float(fs.get("lengthM", meta.get("periodZM", 0.6))) / 2.0
            w0, w1 = -half, half
        else:
            half = None
            w0, w1 = sz0 - pxs / 2, sz0 + (nzs - 0.5) * pxs
        # stamp +X is the body's right: world right = (-cos, sin) in (x, z) for heading th,
        # so walking +X (th = pi/2) the right foot lands on the +Z side. 'L' mirrors X.
        sgn = -1.0 if str(fs.get("side", "R")).upper().startswith("L") else 1.0
        xs = [px_ - sgn * u * c + w * s for u in (u0, u1) for w in (w0, w1)]
        zs = [pz_ + sgn * u * s + w * c for u in (u0, u1) for w in (w0, w1)]
        i0 = max(int(math.floor((min(xs) - ox) / px)) - 1, 0)
        i1 = min(int(math.ceil((max(xs) - ox) / px)) + 1, nx - 1)
        j0 = max(int(math.floor((min(zs) - oz) / px)) - 1, 0)
        j1 = min(int(math.ceil((max(zs) - oz) / px)) + 1, nz - 1)
        if i1 < i0 or j1 < j0:
            continue
        gx = ox + px * np.arange(i0, i1 + 1)
        gz = oz + px * np.arange(j0, j1 + 1)
        GX, GZ = np.meshgrid(gx, gz)
        dx, dz = GX - px_, GZ - pz_
        u = sgn * (-dx * c + dz * s)                         # stamp X (right; mirrored for L)
        w = dx * s + dz * c                                  # forward
        fx = (u - sx0) / pxs
        fz = (w - sz0) / pxs
        valid = 1.0
        if wrapz:
            valid = (np.abs(w) <= half).astype(np.float64)
        sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        delta[sl] += wgt * valid * _bilinear(ch["height"], fx, fz, wrapz)
        for name in LAYERS:
            if name in ch:
                v = wgt * valid * _bilinear(ch[name], fx, fz, wrapz)
                layers[name][sl] = np.maximum(layers[name][sl], v)
    out = {"height": base + delta, "heightDelta": delta}
    out.update(layers)
    return out


# ---------------------------------------------------------------- Houdini heightfield volumes
def volume_grid_info(res, p00, p10, p01):
    """Describe how a heightfield volume's voxels lie in world XZ, from three corner
    positions (indexToPos of (0,0,0), (1,0,0), (0,1,0)); nothing is assumed about which
    index runs along which axis or in which direction.

    Voxels come flat with index i fastest (reshape (nj, ni) gives A[j, i])."""
    ni, nj = int(res[0]), int(res[1])
    si = (p10[0] - p00[0], p10[2] - p00[2])          # world (x, z) step of one i
    sj = (p01[0] - p00[0], p01[2] - p00[2])
    i_is_z = abs(si[1]) > abs(si[0])
    if i_is_z:
        sz, sx, nz, nx = si[1], sj[0], ni, nj
    else:
        sz, sx, nz, nx = sj[1], si[0], nj, ni
    px = round(abs(sx), 5)                           # undo float32 noise in the positions
    ox = round(p00[0] if sx > 0 else p00[0] + sx * (nx - 1), 5)
    oz = round(p00[2] if sz > 0 else p00[2] + sz * (nz - 1), 5)
    return {"ni": ni, "nj": nj, "iIsZ": i_is_z, "flipZ": sz < 0, "flipX": sx < 0,
            "px": px, "origin": (ox, oz), "pxZ": abs(sz)}


def volume_to_grid(buf, info):
    """Flat float32 voxel bytes -> float64 grid[iz, ix] with +Z and +X increasing."""
    a = np.frombuffer(buf, dtype=np.float32).reshape(info["nj"], info["ni"]).astype(np.float64)
    g = a.T if info["iIsZ"] else a
    if info["flipZ"]:
        g = g[::-1, :]
    if info["flipX"]:
        g = g[:, ::-1]
    return np.ascontiguousarray(g)


def grid_to_volume(g, info):
    """Inverse of volume_to_grid: grid[iz, ix] -> flat float32 bytes."""
    if info["flipX"]:
        g = g[:, ::-1]
    if info["flipZ"]:
        g = g[::-1, :]
    a = g.T if info["iIsZ"] else g
    return np.ascontiguousarray(a, dtype=np.float32).tobytes()


# ---------------------------------------------------------------- EXR io (needs OpenImageIO)
def write_exr(path, channels, order=EXR_ORDER):
    import OpenImageIO as oiio
    names = [k for k in order if k in channels]
    arr = np.stack([np.asarray(channels[k], dtype=np.float32) for k in names], axis=-1)
    h, w, n = arr.shape
    spec = oiio.ImageSpec(w, h, n, oiio.FLOAT)
    spec.channelnames = tuple(names)
    spec.attribute("compression", "zip")
    out = oiio.ImageOutput.create(path)
    out.open(path, spec)
    out.write_image(np.ascontiguousarray(arr))
    out.close()


def read_exr(path):
    import OpenImageIO as oiio
    inp = oiio.ImageInput.open(path)
    spec = inp.spec()
    arr = inp.read_image("float")
    inp.close()
    return {n: np.asarray(arr[..., i], dtype=np.float64) for i, n in enumerate(spec.channelnames)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--rect", nargs=4, type=float, required=True, metavar=("X0", "Z0", "X1", "Z1"))
    ap.add_argument("--px", type=float, required=True)
    ap.add_argument("--footsteps", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--stamps", default=default_stamps_root())
    a = ap.parse_args()
    x0, z0, x1, z1 = a.rect
    nx = int(round((x1 - x0) / a.px))
    nz = int(round((z1 - z0) / a.px))
    with open(a.footsteps) as f:
        steps = json.load(f)
    res = apply_stamps(np.zeros((nz, nx)), (x0 + a.px / 2, z0 + a.px / 2), a.px, steps, a.stamps)
    chans = {"height": res["heightDelta"]}
    chans.update({k: res[k] for k in LAYERS})
    write_exr(a.out, chans)
    meta = {"rect": a.rect, "px": a.px, "sizePx": [nx, nz], "footsteps": len(steps),
            "origin": "centre of pixel [0,0] = (x0+px/2, z0+px/2)",
            "rowsAre": "+Z down the page (map from above, x right)",
            "channels": [k for k in EXR_ORDER if k in chans], "stamps": os.path.abspath(a.stamps)}
    with open(os.path.splitext(a.out)[0] + ".json", "w") as f:
        json.dump(meta, f, indent=1)
    print("wrote", a.out, "%dx%d" % (nx, nz), "footsteps", len(steps))


if __name__ == "__main__":
    main()
