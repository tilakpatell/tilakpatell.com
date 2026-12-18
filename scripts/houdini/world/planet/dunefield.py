"""Tatooine's dunes anywhere on the planet, as a pure function of position: dunes.py's tori read on a few planar
charts that between them cover the sphere, blended where two meet so a seam reads as dunes crossing.

    python dunefield.py sheet --out DIR [--px 640]       the owner's sheet: a far erg and the Dune Sea, four heights
    python dunefield.py time                             read timings per million samples
Numbers: scripts/houdini/world/recipes/tatooine/dunes.json "dunefield". Checks: test_dunefield.py.

WHY
  dunes.dunes_at() reads the tori on one planar chart, the heartland's (azimuthal equidistant about the region's
  centre, lat 33.6, lon 8.0: backdrop.Chart, landform.land_xz). Far from its centre that chart stretches the
  ground across the radius by theta / sin(theta) (1.57 at 90 degrees, singular at the antipode) and its north
  leaves true north, so dunes far away would come out stretched and turned. Ergs lie all over the planet.

THE CHARTS (seven, every one azimuthal equidistant: x = theta R (t.a)/|t|, z = theta R (t.b)/|t|, where for a unit
direction d, cs = d.c, t = d - cs c, theta = atan2(|t|, cs), R the planet's radius; at |t| = 0, x = z = 0)
  0     heartland: c = dir_of_latlon(region centre), a = east, b = north there (cube.east_north): dunes v001's
        chart exactly. Its bearings are passed as dunes v001 passes them (the true bearing, unconverted) and its
        footprint unscaled, so inside landKm the dunes are dunes v001's, sample for sample. The price: its north
        leaves true north by up to 1.1 degrees at the Dune Sea (155 km), 3.7 at 500 km, 7.5 at 1,000 km and 16.3
        at 2,000 km (stretch 1.025 there), and v001's dunes turn with it. A smaller landKm, or the affine read
        below in the heartland too, would turn them right, and change dunes v001's heartland.
  1..6  face f - 1 of the cube (cube.FACES): c = the face's normal, a = its u, b = its v (u x v = n, so (a, b, c)
        is right-handed like the heartland's (east, north, up)). Over its own face theta <= 54.7 degrees: the
        chart stretches the ground across the radius by at most theta/sin(theta) = 1.17 (at a face's corners;
        1.11 at an edge's middle), never along it; the affine read below takes that out of the dunes (only the
        invisible hex lattice keeps it).

WHICH CHART (weights, every one a function of the direction alone)
  dist   = R atan2(|c0 x d|, c0.d)                     ground metres from the heartland's centre
  w_H    = 1 - ss(L - B/2, L + B/2, dist)              L = landKm, B = bandKm (ss: smoothstep)
  delta_f = R asin((d.n_f - max(d.n_g over the four faces g beside f)) / sqrt 2)
                                                       ground metres inside face f's edge (negative outside it)
  w_f    = ss(-B/2, B/2, delta_f)
  W_H    = w_H;  W_f = (1 - w_H) w_f / sum_g w_g       (sum_g w_g >= 1/2: the face of the largest axis has delta >= 0)
  The owner (the largest W) is the heartland inside landKm, else the face of the largest axis. A point reads
  every chart whose W > 0: one chart except within B/2 of the landKm circle or of a cube edge (two; three or
  four at a corner or where the circle crosses an edge).

PER CHART (the inputs are read once per point, on the sphere, and are the same for every chart)
  heartland: dunes.dunes_at(x, z, cell_m, toward, weights, supply, fields) exactly as dunes v001 reads it: the
        true bearing taken as the chart's, the footprint unscaled.
  face f: the same dunes_at, its hex read (dunes._hex_read) replaced by _hex_read_affine: for each corner v of
        the point p's hex triangle (in chart metres, as dunes._hex_read finds it), the offset is taken to ground
        metres first, (ge, gn) = Jinv (p - v), Jinv the inverse of the chart's Jacobian at p; then with
        a = toward (TRUE, clockwise from north) + the corner's jitter,
               U = ge sin a + gn cos a + ou periodM,   V = -ge cos a + gn sin a + ov periodM
        and the footprint (the mip level) is cell_m in ground metres. Everything else is dunes._hex_read's.
        So the dunes stand on the ground as on the torus, turned to the true bearing and never stretched,
        whatever the chart's stretch there: across a hex triangle (10 km at most) Jinv changes by under 0.3%.
        (Turning alone, toward_chart = atan2 of J (sin toward, cos toward) with cell_m scaled by sqrt(det J),
        leaves the ground stretched across the radius by up to 1.17 at a face's corner: crests 15% closer one
        way than the other. Charts.bearing gives that turn, for reports.)
  The Jacobian, ground (east, north) metres at d to chart metres, in closed form (a float32 shader must use it,
  not differences of chart metres in the thousands of kilometres):
        w = t/|t| (w = a where |t| = 0), r = cos(theta) w - sin(theta) c (the way out from the centre at d),
        q = c x w (across it), k = theta / sin(theta) (1 where |t| = 0), (E, N) = cube.east_north(d)
        J = [[ (E.r)(w.a) + k (E.q)(q.a),  (N.r)(w.a) + k (N.q)(q.a) ],
             [ (E.r)(w.b) + k (E.q)(q.b),  (N.r)(w.b) + k (N.q)(q.b) ]],  det J = k;  Jinv its 2 x 2 inverse
  (test_dunefield.py checks it against chart metres a few metres east and north.)

THE BLEND (where W_k > 0 for more than one chart; the same soft maximum dunes_at uses for its hex blend)
  h99  = sum over every kind of weights[kind] h99M[kind]            lam  = hexLean / max(h99, 1e-3)
  h99d = sum over the draa kinds of weights[kind] h99M[kind]        lamd = hexLean / max(h99d, 1e-3)
  m = max_k h_k;  E_k = W_k exp(lam (h_k - m));  h = m + ln(sum E) / lam
  md = max_k draa_k;  draa = md + ln(sum_k W_k exp(lamd (draa_k - md))) / lamd
  small, ripple, slip, crest, interdune = sum_k (E_k / sum E) c_k
  (one chart: W = 1 exactly and each output is that chart's, unchanged). The soft maximum leans to the higher
  read, so the two charts' dunes cross in the band and never average into a flattened strip, and it lies
  between the weighted mean and the max, so it is never higher than both.

THE INPUTS (PlanetInputs: dunes.MapInputs read at unit directions, any shape (..., 3))
  The 4096 grids (map v002 masks' sand cover; work r4096h sand and the two seasons' winds, east and north m/s
  at the sample) are read bilinearly (cell-centred, clamped at the face's last texel) on each face f whose
  margin m_f = (N/2) min(1 - |s_f|, 1 - |t_f|) texels (s_f, t_f the face's equi-angular coordinates run past its
  edge, d.n_f > 0) exceeds -inputBand: weight v_f = clamp(0.5 + m_f / (2 inputBand), 0, 1), normalised. More than
  inputBand texels inside a face that is the face's own read, MapInputs.at's exactly; across a cube edge the
  two faces' reads (each held at its edge texel past the edge) cross over 2 inputBand texels, so the winds,
  the sand and with them the bearing and the kinds never step at an edge (a step of a degree turns a dune
  field about its hex corners by metres). Then, as MapInputs.at: rdp, toward = rdp_dp_from_seasons(winds,
  thresholdMS, spread 25 degrees); erg = ss(ergFromM, ergToM, sand); weights = kind_weights(rdp, supply, erg).
  The supply is the map's sand cover, or the caller's cover when given (landform passes its own).

FOR LANDFORM (erg_relief_at: landform.erg_relief's contract, (relief metres (M,), interdune 0..1 (M,)))
  kind 'draa':  the blended draa at `cell` (L1, about 250 m: the mips give the mean): what the level holds.
  kind 'dunes': everything the level could not hold: the blended h at `cell` (small dunes, ripples and the
                draa at that footprint) less the blended draa at the L1 level's nominal cell (R (pi/2) /
                L1 faceN, 250.8 m), so the draa's sharp crests come back in fine windows and level + dunes is
                the field read at `cell`.
  Heights are metres over the bare ground (map v002's heights hold no sand), as dunes_at gives them: not
  centred on zero. The seed is not used (the tori carry their own).
"""
import argparse
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
import dunes  # noqa: E402
from dunes import _bspline, _h32  # noqa: E402

T0 = time.time()
HERE = Path(__file__).resolve().parent
MASTER = Path("C:/Users/tilak/tatooine-master")
PLANET_RECIPE = HERE.parent / "recipes" / "tatooine" / "planet.json"
MAP = MASTER / "planet" / "map" / "v002"
WORK = MASTER / "planet" / "work" / "r4096h"
DUNES = MASTER / "planet" / "map" / "dunes"
KEYS = ("h", "draa", "small", "ripple", "slip", "crest", "interdune")
DEFAULTS = {"landKm": 2000.0, "bandKm": 6.0, "inputBandTexels": 1.0}


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def ss(e0, e1, x):
    t = np.clip((np.asarray(x, np.float64) - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def dot3(d, v):
    """Row-wise dot products, written out (a matrix product may sum in a different order for a different batch:
    a sample's value must never depend on its neighbours in the call)."""
    return d[..., 0] * v[..., 0] + d[..., 1] * v[..., 1] + d[..., 2] * v[..., 2]


def settings(recipe_dunes=None):
    """The dunefield block of dunes.json, with the defaults for what it leaves out."""
    R = recipe_dunes if recipe_dunes is not None else dunes.load_recipe()
    out = dict(DEFAULTS)
    out.update({k: v for k, v in R.get("dunefield", {}).items() if k in DEFAULTS})
    return out


class _Kinds:
    """dunes.Fields.kinds loaded on first use and kept `keep` at a time (a kind with its mips is 56 MB)."""

    def __init__(self, folder, meta, keep):
        self.folder, self.meta, self.keep, self.live = folder, meta, keep, {}

    def __contains__(self, name):
        return name in self.meta["kinds"]

    def __iter__(self):
        return iter(self.meta["kinds"])

    def __getitem__(self, name):
        if name in self.live:
            self.live[name] = self.live.pop(name)  # most recent last
            return self.live[name]
        km = self.meta["kinds"][name]
        # dunes.Fields.__init__'s numbers for one kind, exactly
        q = np.load(self.folder / f"{name}.npy")
        mq = np.load(self.folder / f"{name}_masks.npy")
        h = q.astype(np.float64) * km["heightStepM"]
        bare = (h <= km.get("bandM", 0.0)).astype(np.float64)
        lev0 = np.stack([h, np.tan(np.radians(mq[..., 0] * 0.25)), mq[..., 1] / 255.0, mq[..., 2] / 255.0, bare], -1)
        del q, mq, h, bare
        levels = [lev0]
        while levels[-1].shape[0] > 1:
            a = levels[-1]
            levels.append(0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]))
        sizes = np.array([l.shape[0] for l in levels], np.int64)
        offs = np.concatenate([[0], np.cumsum(sizes ** 2)[:-1]]).astype(np.int64)
        while len(self.live) >= self.keep:
            self.live.pop(next(iter(self.live)))
        buf = np.concatenate([l.reshape(-1, l.shape[-1]) for l in levels]).astype(np.float64)
        del levels, lev0
        self.live[name] = (km, buf, offs, sizes)
        return self.live[name]


class LazyFields(dunes.Fields):
    """dunes.Fields with its kinds loaded as they are read (same numbers, less memory)."""

    def __init__(self, folder, keep=4):
        self.dir = Path(folder)
        self.meta = json.loads((self.dir / "meta.json").read_text(encoding="utf-8"))
        self.kinds = _Kinds(self.dir, self.meta, keep)


def published(keep=4):
    """The published dune fields (planet/map/dunes/current.json), or None."""
    cur = DUNES / "current.json"
    if not cur.exists():
        return None
    return LazyFields(DUNES / json.loads(cur.read_text())["path"], keep)


# ------------------------------------------------------------------------------------------- the inputs
class PlanetInputs(dunes.MapInputs):
    """dunes.MapInputs at unit directions anywhere on the planet (any shape (..., 3)), blended across cube edges."""

    def __init__(self, mapdir=MAP, workdir=WORK, recipe_planet=PLANET_RECIPE, Wt=None, input_band=None):
        if Wt is None:
            Wt = dunes.load_recipe()["weights"]
        super().__init__(mapdir, workdir, recipe_planet, Wt)
        self.planet = json.loads(Path(recipe_planet).read_text(encoding="utf-8"))
        self.band = float(settings()["inputBandTexels"] if input_band is None else input_band)
        self.N = self.M.shape[1]

    def l1_cell(self):
        return self.R * (np.pi / 2) / self.planet["areas"]["levels"]["tiles"]["L1"]["faceN"]

    def _face_read(self, face, s, t):
        """The raw channels on one face at its (s, t) (run past the edge if need be): MapInputs.at's reads."""
        N = self.N
        fx = (s + 1) * 0.5 * N - 0.5
        fy = (t + 1) * 0.5 * N - 0.5
        out = {"supply": self._bil(self.M[..., 1], face, fy, fx) / 255.0,
               "sand": self._bil(self.F["sand"], face, fy, fx)}
        for a, b in (("w1e", "wind1_east"), ("w1n", "wind1_north"), ("w2e", "wind2_east"), ("w2n", "wind2_north")):
            out[a] = self._bil(self.F[b], face, fy, fx)
        return out

    def at_dirs(self, d):
        d = np.asarray(d, np.float64)
        shape = d.shape[:-1]
        d = d.reshape(-1, 3)
        n = d.shape[0]
        raw = {k: np.zeros(n) for k in ("supply", "sand", "w1e", "w1n", "w2e", "w2n")}
        f0, s0, t0 = self.cube.face_of(d)
        if self.band <= 0:
            reads = [(f, f0 == f, s0[f0 == f], t0[f0 == f], None) for f in np.unique(f0)]
        else:
            reads, wsum = [], np.zeros(n)
            for f in range(6):
                nf, uf, vf = cube.FACES[f]
                dn = np.sum(d * nf, axis=-1)  # as cube.face_of, so a point inside one face reads MapInputs.at's numbers
                ok = dn > 1e-9
                s = np.arctan(np.sum(d * uf, axis=-1) / np.where(ok, dn, 1.0)) * 4 / np.pi
                t = np.arctan(np.sum(d * vf, axis=-1) / np.where(ok, dn, 1.0)) * 4 / np.pi
                m = 0.5 * self.N * np.minimum(1 - np.abs(s), 1 - np.abs(t))
                v = np.where(ok, np.clip(0.5 + m / (2 * self.band), 0, 1), 0.0)
                k = v > 0
                if k.any():
                    reads.append((f, k, s[k], t[k], v[k]))
                    wsum[k] += v[k]
        for f, k, s, t, v in reads:
            r = self._face_read(f, s, t)
            if v is None:
                for c in raw:
                    raw[c][k] = r[c]
                continue
            single = v >= 1.0 - 1e-15
            kk = np.flatnonzero(k)
            for c in raw:
                # a point wholly inside one face takes that face's read as it is (MapInputs.at's numbers)
                raw[c][kk] += np.where(single & (wsum[kk] == v), r[c], r[c] * v / wsum[kk])
        out = {c: raw[c].reshape(shape) for c in raw}
        r, tw, dp = dunes.rdp_dp_from_seasons(out["w1e"], out["w1n"], out["w2e"], out["w2n"], self.Wt["thresholdMS"],
                                              spread_deg=self.spread, soft_ms=self.Wt.get("thresholdSoftMS", 0.0))
        out["rdp"], out["toward"] = r, tw
        out["erg"] = dunes.erg_of(out["sand"], self.Wt)
        out["weights"] = dunes.kind_weights(r, out["supply"], out["erg"], self.Wt)
        return out


# ------------------------------------------------------------------------------------------- the affine read
@njit(parallel=True, cache=True)
def _hex_read_affine(x, z, cellm, toward, jinv, buf, offs, sizes, nlev, cell, hexm, jitter, salt, lam, gain, out):
    """dunes._hex_read with each corner's offset taken to ground metres by jinv (n, 4: [[0, 1], [2, 3]]) before it
    is turned to toward (the true bearing): the module docstring's face read. jinv = identity is _hex_read."""
    n = x.shape[0]
    C = buf.shape[1]
    period = cell * sizes[0]
    s3 = math.sqrt(3.0)
    hs = _h32(salt)
    for p in prange(n):
        lev = math.log2(max(cellm[p], 1e-12) / cell)
        if lev < 0.0:
            lev = 0.0
        if lev > nlev - 1:
            lev = nlev - 1.0
        l0 = int(math.floor(lev))
        tl = lev - l0
        if l0 >= nlev - 1:
            l0 = nlev - 1
            tl = 0.0
        sx = x[p] / hexm - z[p] / (hexm * s3)
        sz = 2.0 * z[p] / (hexm * s3)
        bi = math.floor(sx)
        bj = math.floor(sz)
        fx = sx - bi
        fz = sz - bj
        vi = np.empty(3, np.int64)
        vj = np.empty(3, np.int64)
        b = np.empty(3)
        bi = int(bi)
        bj = int(bj)
        if fx + fz < 1.0:
            vi[0], vj[0], b[0] = bi, bj, 1.0 - fx - fz
            vi[1], vj[1], b[1] = bi + 1, bj, fx
            vi[2], vj[2], b[2] = bi, bj + 1, fz
        else:
            vi[0], vj[0], b[0] = bi + 1, bj + 1, fx + fz - 1.0
            vi[1], vj[1], b[1] = bi, bj + 1, 1.0 - fx
            vi[2], vj[2], b[2] = bi + 1, bj, 1.0 - fz
        th = math.radians(toward[p])
        smp = np.zeros((3, C))
        tmp = np.zeros(C)
        wsum = 0.0
        for k in range(3):
            seed = _h32((vi[k] & 0xFFFFFFFF) ^ _h32((vj[k] & 0xFFFFFFFF) ^ hs))
            ou = _h32(seed ^ 0x68BC21EB) / 4294967296.0
            ov = _h32(seed ^ 0x02E5BE93) / 4294967296.0
            jt = (_h32(seed ^ 0x1B873593) / 4294967296.0 - 0.5) * 2.0 * jitter
            vx = (vi[k] + 0.5 * vj[k]) * hexm
            vz = vj[k] * s3 * 0.5 * hexm
            a = th + jt
            sa = math.sin(a)
            ca = math.cos(a)
            dx = x[p] - vx
            dz = z[p] - vz
            ge = jinv[p, 0] * dx + jinv[p, 1] * dz
            gn = jinv[p, 2] * dx + jinv[p, 3] * dz
            U = ge * sa + gn * ca + ou * period
            V = -ge * ca + gn * sa + ov * period
            _bspline(buf, offs[l0], sizes[l0], U, V, cell * 2.0 ** l0, C, tmp)
            for c in range(C):
                smp[k, c] = tmp[c]
            if tl > 0.0:
                _bspline(buf, offs[l0 + 1], sizes[l0 + 1], U, V, cell * 2.0 ** (l0 + 1), C, tmp)
                for c in range(C):
                    smp[k, c] = smp[k, c] * (1.0 - tl) + tmp[c] * tl
            b[k] = max(b[k], 0.0) ** gain
            wsum += b[k]
        m = max(smp[0, 0], max(smp[1, 0], smp[2, 0]))
        E = np.empty(3)
        es = 0.0
        for k in range(3):
            E[k] = b[k] / wsum * math.exp(lam * (smp[k, 0] - m))
            es += E[k]
        out[p, 0] = m + math.log(es) / lam
        for c in range(1, C):
            acc = 0.0
            for k in range(3):
                acc += E[k] / es * smp[k, c]
            out[p, c] = acc


class ChartFields:
    """dunes.Fields as dunes_at sees it, its hex read the affine one, for one batch of points (jinv (n, 4)
    in the batch's order): dunes_at's combine is used unchanged."""

    def __init__(self, fields, jinv):
        self.fields = fields
        self.meta = fields.meta
        self.kinds = fields.kinds
        self.jinv = np.ascontiguousarray(jinv, np.float64)

    def level(self, name, cell_m):
        return self.fields.level(name, cell_m)

    def read(self, name, x, z, cell_m, toward):
        km, buf, offs, sizes = self.kinds[name]
        R = self.meta["readback"]
        out = np.zeros((x.size, buf.shape[1]))
        _hex_read_affine(np.ascontiguousarray(x, np.float64).ravel(), np.ascontiguousarray(z, np.float64).ravel(),
                         np.ascontiguousarray(cell_m, np.float64).ravel(), np.ascontiguousarray(toward, np.float64).ravel(),
                         self.jinv, buf, offs, sizes, len(sizes), float(km["cellM"]), float(km["hexM"]),
                         math.radians(km["jitterDeg"]), int(km["salt"]),
                         float(R["hexLean"]) / max(km["h99M"], 1e-9), float(R["hexGain"]), out)
        return out.reshape(x.shape + (buf.shape[1],))


# ------------------------------------------------------------------------------------------- the charts
class Charts:
    """The heartland's chart and the six faces' (module docstring): weights, positions, bearings, footprints."""

    def __init__(self, R, centre, land_km=2000.0, band_km=6.0):
        self.R = float(R)
        c = np.asarray(centre, np.float64)
        e, n = cube.east_north(c[None, :])
        self.frames = [(c, e[0], n[0])] + [(cube.FACES[f][0], cube.FACES[f][1], cube.FACES[f][2]) for f in range(6)]
        self.L = land_km * 1000.0
        self.B = band_km * 1000.0

    @classmethod
    def of(cls, inputs, recipe_dunes=None):
        S = settings(recipe_dunes)
        return cls(inputs.R, inputs.c, S["landKm"], S["bandKm"])

    def heart_dist(self, d):
        c = self.frames[0][0]
        x = np.cross(c, d)
        return self.R * np.arctan2(np.sqrt(dot3(x, x)), dot3(d, c))

    def weights(self, d):
        """(..., 7) chart weights: [heartland, face 0 .. face 5], summing to 1."""
        wH = 1 - ss(self.L - self.B / 2, self.L + self.B / 2, self.heart_dist(d))
        wf = []
        for f in range(6):
            a = dot3(d, cube.FACES[f][0])
            other = [g for g in range(3) if g != f // 2]
            mx = np.maximum(np.abs(d[..., other[0]]), np.abs(d[..., other[1]]))
            delta = self.R * np.arcsin(np.clip((a - mx) / math.sqrt(2.0), -1, 1))
            wf.append(ss(-self.B / 2, self.B / 2, delta))
        wf = np.stack(wf, -1)
        wf = wf / wf.sum(-1, keepdims=True)
        return np.concatenate([wH[..., None], (1 - wH)[..., None] * wf], -1)

    def xy(self, k, d):
        """Chart k's metres (x, z) of directions d."""
        c, a, b = self.frames[k]
        cs = dot3(d, c)
        t = d - cs[..., None] * c
        tl = np.sqrt(dot3(t, t))
        th = np.arctan2(tl, cs)
        g = np.where(tl > 0, th * self.R / np.where(tl > 0, tl, 1.0), 0.0)
        return g * dot3(t, a), g * dot3(t, b)

    def jacobian(self, k, d):
        """Chart k's Jacobian at d, ground metres (east, north) to chart metres: (J (..., 2, 2), det)."""
        c, a, b = self.frames[k]
        cs = dot3(d, c)
        t = d - cs[..., None] * c
        tl = np.sqrt(dot3(t, t))
        th = np.arctan2(tl, cs)
        small = tl < 1e-12
        w = np.where(small[..., None], a, t / np.where(small, 1.0, tl)[..., None])
        r = np.cos(th)[..., None] * w - np.sin(th)[..., None] * c
        q = np.cross(c, w)
        kk = np.where(small, 1.0, th / np.where(small, 1.0, tl))
        E, N = cube.east_north(d)
        J = np.empty(d.shape[:-1] + (2, 2))
        for col, g in enumerate((E, N)):
            gr = dot3(g, r)
            gq = dot3(g, q) * kk
            J[..., 0, col] = gr * dot3(w, a) + gq * dot3(q, a)
            J[..., 1, col] = gr * dot3(w, b) + gq * dot3(q, b)
        return J, kk

    def jinv(self, k, d):
        """(..., 4) the inverse Jacobian, chart metres to ground (east, north) metres: [[0, 1], [2, 3]]."""
        J, det = self.jacobian(k, d)
        a, b, c, e = J[..., 0, 0], J[..., 0, 1], J[..., 1, 0], J[..., 1, 1]
        dt = a * e - b * c
        return np.stack([e / dt, -b / dt, -c / dt, a / dt], -1)

    def bearing(self, k, d, toward_deg):
        """The true bearing (clockwise from north) as chart k's bearing (clockwise from its +z), and the footprint's
        scale sqrt(det J). The heartland's is dunes v001's: unconverted, unscaled."""
        if k == 0:
            return np.asarray(toward_deg, np.float64), np.ones(d.shape[:-1])
        J, det = self.jacobian(k, d)
        b = np.radians(toward_deg)
        ge, gn = np.sin(b), np.cos(b)
        jx = J[..., 0, 0] * ge + J[..., 0, 1] * gn
        jz = J[..., 1, 0] * ge + J[..., 1, 1] * gn
        return np.degrees(np.arctan2(jx, jz)) % 360.0, np.sqrt(det)


# ------------------------------------------------------------------------------------------- the read
def inputs_for(d, inputs, cover=None):
    """The inputs at d, with the caller's cover as the supply (and the kinds' weights again) when given."""
    I = inputs.at_dirs(d)
    if cover is not None:
        I = dict(I)
        I["supply"] = np.broadcast_to(np.asarray(cover, np.float64), I["sand"].shape).copy()
        I["weights"] = dunes.kind_weights(I["rdp"], I["supply"], I["erg"], inputs.Wt)
    return I


CHUNK = 1 << 17


def field_at(d, cell_m, fields, inputs, recipe_dunes=None, cover=None, I=None, charts=None, draa_only=False):
    """dunes_at's dict (h, draa, small, ripple, slip, crest, interdune) at unit directions d (..., 3), a pure
    function of position: each chart whose weight is over 0 read at its own position (the faces' by the affine
    read), blended by the soft maximum (module docstring). cell_m: the read's footprint in ground metres (scalar or
    per point). I: the inputs at d (inputs_for), when the caller has them. draa_only: read the draa kinds alone
    (h = draa). Read in batches of CHUNK points (a point's value never depends on its batch)."""
    d = np.asarray(d, np.float64)
    shape = d.shape[:-1]
    d = d.reshape(-1, 3)
    n = d.shape[0]
    charts = charts or Charts.of(inputs, recipe_dunes)
    cm = np.broadcast_to(np.asarray(cell_m, np.float64), shape).reshape(-1)
    flat = None
    if I is not None:
        flat = {k: (np.broadcast_to(np.asarray(v, np.float64), shape).reshape(-1) if k != "weights" else
                    {kk: np.broadcast_to(np.asarray(vv, np.float64), shape).reshape(-1) for kk, vv in v.items()})
                for k, v in I.items() if k in ("supply", "toward", "weights")}
    out = {key: np.empty(n) for key in KEYS}
    for a in range(0, n, CHUNK):
        b = min(n, a + CHUNK)
        if flat is None:
            Ic = inputs_for(d[a:b], inputs, cover if cover is None or np.ndim(cover) == 0 else np.asarray(cover).reshape(-1)[a:b])
        else:
            Ic = {k: (v[a:b] if k != "weights" else {kk: vv[a:b] for kk, vv in v.items()}) for k, v in flat.items()}
        D = _field_chunk(d[a:b], cm[a:b], fields, Ic, charts, draa_only, draa_override(d[a:b], cm[a:b], Ic, inputs.R, recipe_dunes))
        for key in KEYS:
            out[key][a:b] = D[key]
    return {key: v.reshape(shape) for key, v in out.items()}


_DRAA_S = {}


def draa_override(d, cm, I, R, recipe_dunes=None):
    """The draa from draa.py (phasor noise on the sphere) when dunes.json draa.method is 'phasor', else None (the
    tori's own draa). One read a point, the same for every chart (it needs none)."""
    key = id(recipe_dunes)
    if key not in _DRAA_S:
        import draa as DR
        try:
            S = DR.settings(recipe_dunes)
        except KeyError:
            S = None
        _DRAA_S[key] = S if S and S.get("method") == "phasor" else None
    S = _DRAA_S[key]
    if S is None:
        return None
    import draa as DR
    return DR.field(d, cm, I["toward"], I["weights"], I["supply"], R, S)


def _field_chunk(d, cm, fields, I, charts, draa_only, draa=None):
    n = d.shape[0]
    Wc = charts.weights(d)
    Wk = {k: np.asarray(v, np.float64).reshape(-1) for k, v in I["weights"].items()}
    if draa_only:
        Wk = {k: (v if k in dunes.DRAA else np.zeros(n)) for k, v in Wk.items()}
    sup = np.asarray(I["supply"], np.float64).reshape(-1)
    tw = np.asarray(I["toward"], np.float64).reshape(-1)
    active = [k for k in range(Wc.shape[1]) if np.any(Wc[:, k] > 0)]
    reads = {}
    for k in active:
        idx = np.flatnonzero(Wc[:, k] > 0)
        x, z = charts.xy(k, d[idx])
        F = fields if k == 0 else ChartFields(fields, charts.jinv(k, d[idx]))
        D = dunes.dunes_at(x, z, cm[idx], tw[idx], {kk: v[idx] for kk, v in Wk.items()}, sup[idx], F,
                           None if draa is None else {kk: v[idx] for kk, v in draa.items()})
        reads[k] = (idx, D)
    if len(active) == 1:
        return {key: reads[active[0]][1][key] for key in KEYS}
    # more than one chart somewhere: the soft maximum, chart by chart
    Ka = len(active)
    A = {key: np.zeros((Ka, n)) for key in KEYS}
    beta = np.zeros((Ka, n))
    for j, k in enumerate(active):
        idx, D = reads[k]
        beta[j, idx] = Wc[idx, k]
        for key in KEYS:
            A[key][j, idx] = D[key]
    R = fields.meta["readback"]
    KM = fields.meta["kinds"]
    h99 = sum(Wk[k] * KM[k]["h99M"] for k in dunes.SMALL + dunes.DRAA if k in KM)
    h99d = sum(Wk[k] * KM[k]["h99M"] for k in dunes.DRAA if k in KM)
    lam = R["hexLean"] / np.maximum(h99, 1e-3)
    lamd = R["hexLean"] / np.maximum(h99d, 1e-3)
    on = beta > 0

    def lse(H, lm):
        m = np.max(np.where(on, H, -np.inf), 0)
        E = np.where(on, beta * np.exp(lm * (np.where(on, H, m) - m)), 0.0)
        es = E.sum(0)
        return m + np.log(es) / lm, E, es

    out = {}
    out["h"], E, es = lse(A["h"], lam)
    out["draa"], _, _ = lse(A["draa"], lamd)
    for key in ("small", "ripple", "slip", "crest", "interdune"):
        out[key] = np.sum(E * A[key], 0) / es
    one = on.sum(0) == 1
    for key in KEYS:  # one chart: its own numbers, untouched by the blend's arithmetic
        out[key] = np.where(one, np.sum(np.where(on, A[key], 0.0), 0), out[key])
    return out


def erg_relief_at(d, cell, cover, recipe_dunes, seed, kind, fields, inputs):
    """landform.erg_relief's contract on the whole planet: (relief metres (M,), interdune share (M,)) at
    directions d (M, 3). kind 'draa': the draa at `cell` (the L1 level's ground); 'dunes': the field at `cell`
    less the draa at the L1 nominal cell (what the level could not hold). cover: the map's sand cover 0..1 at
    the points (the supply), or None for the inputs' own. seed: unused (the tori carry their own)."""
    if kind not in ("draa", "dunes"):
        raise ValueError(kind)
    d = np.asarray(d, np.float64).reshape(-1, 3)
    n = d.shape[0]
    charts = Charts.of(inputs, recipe_dunes)
    cm = np.broadcast_to(np.asarray(cell, np.float64), (n,))
    cov = None if cover is None else np.broadcast_to(np.asarray(cover, np.float64), (n,))
    rel, inter = np.empty(n), np.empty(n)
    for a in range(0, n, CHUNK):
        b = min(n, a + CHUNK)
        I = inputs_for(d[a:b], inputs, None if cov is None else cov[a:b])
        if kind == "draa":
            D = field_at(d[a:b], cm[a:b], fields, inputs, I=I, charts=charts, draa_only=True)
            rel[a:b], inter[a:b] = D["draa"], D["interdune"]
            continue
        D = field_at(d[a:b], cm[a:b], fields, inputs, I=I, charts=charts)
        L1 = field_at(d[a:b], inputs.l1_cell(), fields, inputs, I=I, charts=charts, draa_only=True)
        rel[a:b], inter[a:b] = D["h"] - L1["draa"], D["interdune"]
    return rel, inter


# ------------------------------------------------------------------------------------------- windows and the sheet
def window(lat, lon, width_m, px, R):
    """A square on a local chart about (lat, lon) (x east, z north, row 0 south): its directions and cell."""
    from backdrop import Chart
    ch = Chart(lat, lon, R)
    c = (np.arange(px) + 0.5) / px * width_m - width_m / 2
    X, Z = np.meshgrid(c, c)
    return ch.dirs(X, Z), width_m / px


def chart_of(charts, d):
    W = charts.weights(np.asarray(d, np.float64).reshape(-1, 3))
    names = ["heartland"] + [f"face {f}" for f in range(6)]
    return [names[k] for k in np.argmax(W, -1)]


def site_info(lat, lon, inputs, charts):
    d = cube.dir_of_latlon(lat, lon)[None, :]
    I = inputs.at_dirs(d)
    f = int(np.argmax(charts.weights(d)[0]))
    k = f
    c = charts.frames[k][0]
    th = float(np.degrees(np.arctan2(np.linalg.norm(np.cross(c, d[0])), d[0] @ c)))
    t, sc = charts.bearing(k, d, I["toward"])
    return {"lat": lat, "lon": lon, "chart": chart_of(charts, d)[0], "thetaDeg": round(th, 2),
            "stretchAcross": round(sc[0] ** 2, 4), "heartKm": round(float(charts.heart_dist(d)[0]) / 1000, 1),
            "supply": round(float(I["supply"][0]), 3), "sandM": round(float(I["sand"][0]), 1),
            "rdpDp": round(float(I["rdp"][0]), 3), "towardDeg": round(float(I["toward"][0]), 1),
            "towardChartDeg": round(float(np.ravel(t)[0]), 1),
            "weights": {kk: round(float(v[0]), 3) for kk, v in I["weights"].items()}}


SEAMS = {"cube edge, faces 2 and 5": (35.896, 46.367), "landKm circle": (13.309, 17.057)}
VIEWS = [(400000.0, "400 km"), (10000.0, "10 km"), (1000.0, "1 km"), (100.0, "100 m")]
SITES = {"Dune Sea": (35.28912, 8.38646), "far erg": (39.719, 145.884)}  # the Dune Sea's middle (heartland (28.8, 154.3) km); an erg on face 2, 8,857 km away


def cmd_sheet(a):
    from PIL import Image
    F = published()
    inputs = PlanetInputs(input_band=settings()["inputBandTexels"])
    charts = Charts.of(inputs)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    stats = {"what": "dunefield.py sheet: dunes.py's tori read on the planet's charts at four heights, low sun",
             "fields": str(F.dir.as_posix()), "settings": settings(), "sites": {}, "views": {}}
    rows = []
    for name, (lat, lon) in SITES.items():
        info = site_info(lat, lon, inputs, charts)
        stats["sites"][name] = info
        sun = (info["towardDeg"] + 180 + 40) % 360
        tiles = []
        for width, lab in VIEWS:
            t0 = time.time()
            d, cell = window(lat, lon, width, a.px, inputs.R)
            D = field_at(d, cell, F, inputs, charts=charts)
            dt = time.time() - t0
            st = dunes.slope_stats(D, cell)
            st["seconds"] = round(dt, 1)
            st["interdune"] = round(float(D["interdune"].mean()), 3)
            st["charts"] = sorted(set(chart_of(charts, d[:: max(1, a.px // 16), :: max(1, a.px // 16)])))
            stats["views"][f"{name} {lab}"] = st
            tiles.append(dunes.label(Image.fromarray(dunes.picture(D, cell, sun, 12.0)),
                                     f"{name} {lat:.2f},{lon:.2f}  {lab}  sun from {sun:.0f}, 12 deg"))
            log(f"{name} {lab}: {st}")
        row = Image.new("RGB", (a.px * len(tiles) + 6 * (len(tiles) - 1), a.px), (255, 255, 255))
        for k, t in enumerate(tiles):
            row.paste(t, (k * (a.px + 6), 0))
        rows.append(row)
    sheet = Image.new("RGB", (rows[0].width, a.px * len(rows) + 6 * (len(rows) - 1)), (255, 255, 255))
    for k, r in enumerate(rows):
        sheet.paste(r, (0, k * (a.px + 6)))
    sheet.save(out / "sheet.png")
    # the seams, for judging: across a cube edge and across the landKm circle, 20 km and 3 km
    tiles = []
    for name, (lat, lon) in SEAMS.items():
        for width in (20000.0, 3000.0):
            d, cell = window(lat, lon, width, a.px, inputs.R)
            D = field_at(d, cell, F, inputs, charts=charts)
            W = charts.weights(d)
            st = dunes.slope_stats(D, cell)
            st["twoCharts"] = round(float(((W > 0).sum(-1) >= 2).mean()), 3)
            stats["views"][f"seam {name} {width / 1000:g} km"] = st
            sun = (float(inputs.at_dirs(d[a.px // 2, a.px // 2][None])["toward"][0]) + 220) % 360
            tiles.append(dunes.label(Image.fromarray(dunes.picture(D, cell, sun, 12.0)), f"seam: {name}  {width / 1000:g} km"))
    row = Image.new("RGB", (a.px * len(tiles) + 6 * (len(tiles) - 1), a.px), (255, 255, 255))
    for k, t in enumerate(tiles):
        row.paste(t, (k * (a.px + 6), 0))
    row.save(out / "seams.png")
    (out / "stats.json").write_text(json.dumps(stats, indent=1), encoding="utf-8")
    log(f"sheet written to {out}")


def cmd_time(a):
    F = published()
    inputs = PlanetInputs(input_band=settings()["inputBandTexels"])
    charts = Charts.of(inputs)
    rows = {}
    for name, (lat, lon) in SITES.items():
        for cell, px in ((2.0, 1000), (250.8, 1000)):
            d, c = window(lat, lon, cell * px, px, inputs.R)
            d = d.reshape(-1, 3)
            t0 = time.time()
            for k in range(0, d.shape[0], CHUNK):
                inputs.at_dirs(d[k:k + CHUNK])
            t1 = time.time()
            field_at(d, c, F, inputs, charts=charts)
            t2 = time.time()
            erg_relief_at(d, c, None, None, 0, "draa" if cell > 100 else "dunes", F, inputs)
            t3 = time.time()
            n = px * px / 1e6
            rows[f"{name} {cell} m"] = {"inputsS": round((t1 - t0) / n, 2), "fieldWithInputsS": round((t2 - t1) / n, 2),
                                        "ergReliefS": round((t3 - t2) / n, 2), "ergKind": "draa" if cell > 100 else "dunes"}
            log(name, cell, rows[f"{name} {cell} m"])
    print(json.dumps(rows, indent=1))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sheet")
    s.add_argument("--out", default=str(MASTER / "planet" / "work" / "dunefield-sheet-1"))
    s.add_argument("--px", type=int, default=640)
    sub.add_parser("time")
    a = ap.parse_args()
    {"sheet": cmd_sheet, "time": cmd_time}[a.cmd](a)


if __name__ == "__main__":
    os.environ.setdefault("NUMBA_NUM_THREADS", "4")
    main()
