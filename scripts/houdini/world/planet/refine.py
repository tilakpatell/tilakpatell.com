"""The planet's map at its final size, and the land lane's region set into it without a seam.

    python refine.py <recipe planet.json> <coarse map dir> <region dir> <out dir> [--n 4096]

1. Each field of the coarse map (made by make_map.py, which runs the causes) is brought up to N
   samples a face: bilinear for amounts, nearest for kinds.
2. The relief a sample of this size holds and the coarse one did not is added, by province: most on
   bedded rock and the ranges, least on sand, salt and the old sea floor (the recipe's refine.detailM).
3. The region (the land lane's Houdini region: height.exr and its masks, meta.json) is set in at the
   recipe's region.centre, x east and z true north (geo.py's map):
   - inside its square, the planet's height is the region's, averaged over each sample's footprint,
     lifted by one datum so it sits on the planet; its provinces, sand and salt are the region's;
   - the datum is the planet's median height in a ring round the square less the region's median
     along its own edge, so neither has to move far;
   - outside, the difference at the square's edge is carried out and faded over refine.blendKm, so
     the planet's land meets the region's edge at its own height.
Writes the fields as make_map.py does, and meta.json with the datum and the seam's numbers.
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
import noise  # noqa: E402

T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def up_bilinear(F, N):
    """(6, n, n) -> (6, N, N), cell centres aligned, clamped at the face edge."""
    n = F.shape[1]
    f = N / n
    # clamp the position first: clamping the index alone made texel 0 of every s- and t- edge 0.25 F0 + 0.75 F1
    c = np.clip((np.arange(N) + 0.5) / f - 0.5, 0, n - 1)
    i0 = np.floor(c).astype(np.int64)
    i1 = np.minimum(i0 + 1, n - 1)
    a = (c - i0).astype(np.float32)
    out = np.empty((6, N, N), np.float32)
    for k in range(6):
        rows = F[k][i0, :] * (1 - a)[:, None] + F[k][i1, :] * a[:, None]
        out[k] = rows[:, i0] * (1 - a)[None, :] + rows[:, i1] * a[None, :]
    return out


def up_nearest(F, N):
    n = F.shape[1]
    idx = np.minimum((np.arange(N) * n) // N, n - 1)
    return np.ascontiguousarray(F[:, idx][:, :, idx])


def read_exr(path):
    import OpenEXR
    import Imath
    f = OpenEXR.InputFile(str(path))
    dw = f.header()["dataWindow"]
    w, h = dw.max.x - dw.min.x + 1, dw.max.y - dw.min.y + 1
    ch = list(f.header()["channels"].keys())
    name = "Y" if "Y" in ch else ("R" if "R" in ch else ch[0])
    raw = f.channel(name, Imath.PixelType(Imath.PixelType.FLOAT))
    return np.frombuffer(raw, dtype=np.float32).reshape(h, w)


def read_png(path):
    from PIL import Image
    return np.asarray(Image.open(path))


class Region:
    """The land lane's region: heights and masks, row 0 the north edge, column 0 the west (its meta.json)."""

    def __init__(self, d):
        d = Path(d)
        self.meta = json.loads((d / "meta.json").read_text())
        self.size = self.meta["footprintKm"] * 1000.0
        self.h = read_exr(d / self.meta["height"]).astype(np.float32)
        self.n = self.h.shape[0]
        self.step = self.size / (self.n - 1)
        self.cls = read_png(d / self.meta["masks"]["class"])
        self.sand = read_png(d / self.meta["masks"]["sand"]).astype(np.float32)
        self.salt = read_png(d / self.meta["masks"]["salt"]).astype(np.float32)
        if self.sand.ndim == 3:
            self.sand = self.sand[..., 0]
        if self.salt.ndim == 3:
            self.salt = self.salt[..., 0]
        if self.cls.ndim == 3:
            self.cls = self.cls[..., 0]
        self.sand = self.sand * 0.25 if self.sand.max() > 1.5 else self.sand
        self.salt = self.salt / 255.0 if self.salt.max() > 1.5 else self.salt
        # box-filtered copies for footprints of 2^k samples
        self.levels = [self.h]
        while self.levels[-1].shape[0] > 16:
            a = self.levels[-1]
            m = (a.shape[0] - 1) // 2 * 2
            a = a[:m, :m]
            self.levels.append(a.reshape(m // 2, 2, m // 2, 2).mean(axis=(1, 3)))

    def rowcol(self, x, z, step):
        """Fractional row and column for region metres, on a grid of `step` metres."""
        half = self.size / 2
        return (half - z) / step, (x + half) / step

    def height(self, x, z, footprint):
        k = int(np.clip(math.floor(math.log2(max(footprint / self.step, 1))), 0, len(self.levels) - 1))
        L = self.levels[k]
        step = self.step * (2 ** k)
        r, c = self.rowcol(x, z, step)
        r = np.clip(r - (0.5 if k else 0), 0, L.shape[0] - 1.001)
        c = np.clip(c - (0.5 if k else 0), 0, L.shape[1] - 1.001)
        r0, c0 = np.floor(r).astype(int), np.floor(c).astype(int)
        ar, ac = r - r0, c - c0
        return (L[r0, c0] * (1 - ar) * (1 - ac) + L[r0, c0 + 1] * (1 - ar) * ac
                + L[r0 + 1, c0] * ar * (1 - ac) + L[r0 + 1, c0 + 1] * ar * ac)

    def nearest(self, A, x, z):
        r, c = self.rowcol(x, z, self.size / (A.shape[0] - 1))
        r = np.clip(np.round(r).astype(int), 0, A.shape[0] - 1)
        c = np.clip(np.round(c).astype(int), 0, A.shape[1] - 1)
        return A[r, c]

    def mean(self, A, x, z, footprint):
        """A's mean over each sample's footprint (block means), read at the nearest block."""
        k = max(int(round(footprint / self.step)), 1)
        m = (A.shape[0] - 1) // k * k
        B = A[:m, :m].astype(np.float32).reshape(m // k, k, m // k, k).mean(axis=(1, 3))
        r, c = self.rowcol(x, z, self.step * k)
        r = np.clip(np.floor(r).astype(int), 0, B.shape[0] - 1)
        c = np.clip(np.floor(c).astype(int), 0, B.shape[1] - 1)
        return B[r, c]

    def edge_heights(self):
        return np.concatenate([self.h[0], self.h[-1], self.h[:, 0], self.h[:, -1]])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("coarse")
    ap.add_argument("region")
    ap.add_argument("out")
    ap.add_argument("--n", type=int, default=4096)
    a = ap.parse_args()
    recipe = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    Rf = recipe["refine"]
    R = recipe["body"]["radiusKm"] * 1000.0
    N = a.n
    src = Path(a.coarse)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    cmeta = json.loads((src / "meta.json").read_text())
    kinds = {"province", "dune", "bed", "old_sea"}
    fields = {}
    for p in sorted(src.glob("*.npy")):
        F = np.load(p)
        fields[p.stem] = up_nearest(F, N) if p.stem in kinds else up_bilinear(F.astype(np.float32), N)
    log(f"up from {cmeta['faceSamples']} to {N} a face")

    # 2. the relief the finer sample holds, by province
    d = cube.grid_dirs(N, np.float32).reshape(-1, 3)
    prov = fields["province"].reshape(-1)
    amp = np.zeros(len(prov), np.float32)
    for k, v in Rf["detailM"].items():
        amp[prov == int(k)] = v
    det = noise.fbm(d, Rf["detailFreq"], 5, recipe["map"]["seed"] + 301)
    rid = noise.ridged(d, Rf["detailFreq"] * 0.7, 5, recipe["map"]["seed"] + 302)
    h = fields["height"].reshape(-1) + amp * (0.6 * det + 0.8 * (rid - 0.35))
    log("detail added")

    # 3. the region, set in
    reg = recipe["region"]
    Rg = Region(a.region)
    c = cube.dir_of_latlon(reg["centreLatDeg"], reg["centreLonDeg"])
    near = np.arccos(np.clip(d @ c.astype(np.float32), -1, 1)) * R < (Rg.size / 2 * 1.5 + Rf["blendKm"] * 1000.0)
    idx = np.nonzero(near)[0]
    e, nvec = cube.east_north(c[None, :])
    # region metres of each nearby sample (azimuthal equidistant, as geo.py)
    dn = d[idx].astype(np.float64)
    ang = np.arccos(np.clip(dn @ c, -1, 1))
    tx, tz = dn @ e[0], dn @ nvec[0]
    tl = np.maximum(np.hypot(tx, tz), 1e-15)
    x, z = ang * R * tx / tl, ang * R * tz / tl
    half = Rg.size / 2
    cheb = np.maximum(np.abs(x), np.abs(z))
    cell = R * (math.pi / 2) / N
    inside = cheb < half - 0.5 * cell
    ring = (cheb > half + Rf["ringKm"][0] * 1000) & (cheb < half + Rf["ringKm"][1] * 1000)
    datum = float(np.median(h[idx[ring]]) - np.median(Rg.edge_heights()))
    # one datum for the planet and the land lane's tiles (FINISH.md, "The sphere"): the whole planet is
    # moved by -datum, so the region's heights go in as they are, radial metres over the 5,232.5 km sphere
    h -= np.float32(datum)
    rh = Rg.height(x[inside], z[inside], cell)
    corr_in = rh - h[idx[inside]]
    h[idx[inside]] = rh
    # carry the edge's difference out: each outside sample takes the inverse-square mean of the
    # differences at the nearest inside samples, faded to nothing over blendKm
    from scipy.spatial import cKDTree
    tree = cKDTree(np.c_[x[inside], z[inside]])
    out_m = ~inside
    dd, jj = tree.query(np.c_[x[out_m], z[out_m]], k=min(8, int(inside.sum())))
    if dd.ndim == 1:
        dd, jj = dd[:, None], jj[:, None]
    w = 1.0 / np.maximum(dd, 1.0) ** 2
    corr = (corr_in[jj] * w).sum(1) / w.sum(1)
    gap = np.maximum(cheb[out_m] - half, 0)
    # a ragged fade, so what the region carries out ends in lobes and not along a square
    rag = 1 + Rf["blendRagged"] * noise.fbm(d[idx[out_m]], Rf["blendRaggedFreq"], 4, recipe["map"]["seed"] + 303)
    fade = np.clip(1 - gap * rag / (Rf["blendKm"] * 1000.0), 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    h[idx[out_m]] += (corr * fade).astype(np.float32)
    # the region's own kinds inside it
    cls_to_prov = {int(k): v for k, v in Rf["regionClassToProvince"].items()}
    rc = Rg.nearest(Rg.cls, x[inside], z[inside])
    pv = np.array([cls_to_prov.get(int(v), 1) for v in rc], np.uint8)
    fields["province"].reshape(-1)[idx[inside]] = pv
    sand = fields["sand"].reshape(-1)
    s_in = Rg.mean(Rg.sand, x[inside], z[inside], cell)
    s_corr = s_in - sand[idx[inside]]
    sand[idx[inside]] = s_in
    fields["salt"].reshape(-1)[idx[inside]] = Rg.mean(Rg.salt, x[inside], z[inside], cell)
    # the region's sand carried out as its height is: a sand sea at its edge goes on past it
    s_out = np.maximum(sand[idx[out_m]] + (s_corr[jj] * w).sum(1) / w.sum(1) * fade, 0)
    sand[idx[out_m]] = s_out
    sea_m = recipe["map"]["sand"]["seaM"]
    pr = fields["province"].reshape(-1)
    po = pr[idx[out_m]]
    po = np.where(s_out > sea_m, 2, np.where((po == 2) & (s_out <= sea_m), 1, po)).astype(np.uint8)
    pr[idx[out_m]] = po
    seam = {
        "datumM": 0.0,
        "planetShiftM": round(-datum, 2),
        "datumWhy": "the planet was moved by planetShiftM so its datum is the land lane's region datum: the region's heights go in unchanged (FINISH.md, The sphere)",
        "samplesInside": int(inside.sum()),
        "edgeDifferenceM": {"median": round(float(np.median(np.abs(corr_in))), 1), "p95": round(float(np.percentile(np.abs(corr_in), 95)), 1)},
    }
    log("region set in:", seam)
    fields["height"] = h.reshape(6, N, N)

    for k, v in fields.items():
        np.save(out / f"{k}.npy", v)
    meta = dict(cmeta)
    meta.update({
        "what": "Tatooine's planet map at its final size, the region set in (scripts/houdini/world/planet/refine.py)",
        "faceSamples": N, "medianCellKm": round(cell / 1000, 3), "from": str(src.as_posix()),
        "region": {"dir": str(Path(a.region).as_posix()), "centreLatDeg": reg["centreLatDeg"], "centreLonDeg": reg["centreLonDeg"],
                   "sizeM": Rg.size, **seam},
        "heightRangeM": [float(h.min()), float(h.max())],
        "oldSeaLevelM": cmeta["oldSeaLevelM"] - datum, "laterSeaLevelM": cmeta["laterSeaLevelM"] - datum,
        "sphere": {"radiusM": R, "anchorLatDeg": reg["centreLatDeg"], "anchorLonDeg": reg["centreLonDeg"],
                   "chart": "the region and every land tile: azimuthal equidistant about the anchor, x east, z true north, metres of arc (geo.py; src/lib/land/flight/sphere.js chartOf)",
                   "heights": "radial metres over the sphere of radiusM; the same datum as the land lane's region and tiles"},
        "seconds": round(time.time() - T0, 1),
    })
    from manifest import manifest
    meta["manifest"] = manifest(a.recipe, out, (a.coarse, a.region))
    (out / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    log("done")


if __name__ == "__main__":
    main()
