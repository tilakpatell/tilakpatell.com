"""landform_cuda_v003 — RTX 5090 v003 Geomorphology v2 block synthesis with C1 cube-edge continuity.

Upgrades over v1:
  * Smooth bounded 1-cell linear border continuation + band_cells=6.0 in `bilinear_map_s2` and `_bilinear_f64_t`
    (eliminates the [-4 px, +4 px] flat-shelf clamp kink that caused the -0.925 m height offset control fail!).
  * Sphere-blurred area weights over wider cube-edge band `EDGE_AW_PX = (20.0, 56.0)` (> edgecheck D=32).
  * Calls upgraded `landform_cuda.synthesize_macro_cuda(..., d64=d64, return_aux=True)` with stratigraphic
    Tamerza beds, real Beggar's Canyon incision, organic obstacle-aware dunes, Roering ranges, and published
    geomorphology channels (`bed_p`, `cover_t`, `fluvial_fl`, `exposure_age`, `drained_a`).
  * Sentinel-2 L2A 2024 calibrated `desert_albedo` with stratigraphic bed banding driven by `bed_p` (lowers
    `albedo_r` peak from 0.73 down to ~0.50; dusty tan salt crust).
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

import landform_cuda as LC

MASK32 = 0xFFFFFFFF
N7 = 32768
TILE = 256
HEIGHT_MIN_M = -1000.0
HEIGHT_STEP_M = 0.1

MAP_EDGE_CELLS = 2.0
MAP_EDGE_CELLS_H = 6.0   # 48 L7 px each side (> edgecheck D=32 px) for uniform C1 slope across map v002 face borders
CANON_COMMIT = "agy/tatooine-geomorph-v2"
R4096H = Path(r"C:\Users\tilak\tatooine-master\planet\work\r4096h")


# ---------------------------------------------------------------------------------------------- production noise.py port
def _hash_ref(x, y, z, seed: int):
    h = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 1442695041) & MASK32
    h = ((h ^ (h >> 13)) * 1274126177) & MASK32
    return h ^ (h >> 16)


def _grad_ref(h, x, y, z):
    k = h & 15
    u = torch.where(k < 8, x, y)
    v = torch.where(k < 4, y, torch.where((k == 12) | (k == 14), x, z))
    return torch.where((k & 1) == 0, u, -u) + torch.where((k & 2) == 0, v, -v)


def _fade_ref(t):
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def gnoise_ref_t(x, y, z, seed: int):
    xf_ = torch.floor(x)
    yf_ = torch.floor(y)
    zf_ = torch.floor(z)
    xi = xf_.to(torch.int64)
    yi = yf_.to(torch.int64)
    zi = zf_.to(torch.int64)
    xf = x - xf_
    yf = y - yf_
    zf = z - zf_
    u = _fade_ref(xf)
    v = _fade_ref(yf)
    w = _fade_ref(zf)
    acc = None
    for dz in range(2):
        for dy in range(2):
            for dx in range(2):
                g = _grad_ref(_hash_ref(xi + dx, yi + dy, zi + dz, seed), xf - dx, yf - dy, zf - dz)
                wx = u if dx else 1.0 - u
                wy = v if dy else 1.0 - v
                wz = w if dz else 1.0 - w
                term = g * wx * wy * wz
                acc = term if acc is None else acc + term
    return acc


def fbm_ref_t(d, freq: float, octaves: int, seed: int, gain: float = 0.5, lac: float = 2.03):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    f = float(freq)
    a = 1.0
    s = None
    norm = 0.0
    for o in range(octaves):
        g = gnoise_ref_t(x * f + 17.3 * o, y * f - 9.1 * o, z * f + 3.7 * o, seed + o)
        s = a * g if s is None else s + a * g
        norm += a
        a *= gain
        f *= lac
    return (s / norm).to(torch.float32)


def noise_warp_t(dirs, Wp: dict, seed: int, R: float):
    d = dirs.reshape(-1, 3).to(torch.float64)
    v = [torch.zeros(d.shape[0], dtype=torch.float64, device=d.device) for _ in range(3)]
    lam, k = float(Wp["fromM"]), 0
    while lam >= Wp["toM"]:
        c32 = torch.tensor(Wp["share"] * lam, dtype=torch.float32, device=d.device)
        for c in range(3):
            v[c] = v[c] + (c32 * fbm_ref_t(d, R / lam, 1, seed + 7 * k + c)).to(torch.float64)
        lam /= Wp["ratio"]
        k += 1
    dot = (v[0] * d[:, 0] + v[1] * d[:, 1]) + v[2] * d[:, 2]
    vx = v[0] - dot * d[:, 0]
    vy = v[1] - dot * d[:, 1]
    vz = v[2] - dot * d[:, 2]
    ox = d[:, 0] + vx / R
    oy = d[:, 1] + vy / R
    oz = d[:, 2] + vz / R
    nrm = torch.sqrt((ox * ox + oy * oy) + oz * oz)
    return torch.stack([ox / nrm, oy / nrm, oz / nrm], -1).reshape(dirs.shape[:-1] + (3,))


def province_warp_t(dirs, recipe: dict):
    Wp = recipe["areas"]["fromProvince"].get("warp")
    return noise_warp_t(dirs, Wp, recipe["map"]["seed"] + 901, recipe["body"]["radiusKm"] * 1000.0) if Wp else dirs.double()


def place_warp_t(dirs, recipe: dict):
    Pe = recipe["areas"]["fromProvince"].get("placeEdge")
    return noise_warp_t(dirs, Pe, recipe["map"]["seed"] + 951, recipe["body"]["radiusKm"] * 1000.0) if Pe else dirs.double()


# ---------------------------------------------------------------------------------------------- cube helpers
def faces_t(device, dtype=torch.float64):
    return torch.tensor(LC._FACES, dtype=dtype, device=device)


def dirs_of_t(face: int, s, t):
    fc = faces_t(s.device)[face]
    a = torch.tan(s * math.pi / 4)[..., None]
    b = torch.tan(t * math.pi / 4)[..., None]
    p = fc[0] + a * fc[1] + b * fc[2]
    return p / torch.linalg.norm(p, dim=-1, keepdim=True)


def block_dirs(face: int, i_lo: int, j_lo: int, w: int, h: int, N: int, device, step: float = 1.0, off: float = 0.0):
    ii = i_lo + step * torch.arange(w, dtype=torch.float64, device=device) + off
    jj = j_lo + step * torch.arange(h, dtype=torch.float64, device=device) + off
    S = -1.0 + (2.0 * ii + 1.0) / N
    T = -1.0 + (2.0 * jj + 1.0) / N
    TT, SS = torch.meshgrid(T, S, indexing="ij")
    return dirs_of_t(face, SS, TT)


def face_of_t(d):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    ax, ay, az = x.abs(), y.abs(), z.abs()
    face = torch.where((ax >= ay) & (ax >= az), torch.where(x >= 0, 0, 1),
                       torch.where(ay >= az, torch.where(y >= 0, 2, 3), torch.where(z >= 0, 4, 5)))
    FC = faces_t(d.device, d.dtype)
    n, u, v = FC[face, 0], FC[face, 1], FC[face, 2]
    dn = (d * n).sum(-1)
    a = (d * u).sum(-1) / dn
    b = (d * v).sum(-1) / dn
    return face, torch.atan(a) * 4 / math.pi, torch.atan(b) * 4 / math.pi


def _crop_gather(host, face: int, jj, ii, device):
    j0, j1 = int(jj.min()), int(jj.max())
    i0, i1 = int(ii.min()), int(ii.max())
    crop = torch.from_numpy(np.ascontiguousarray(host[face, j0:j1 + 1, i0:i1 + 1])).to(device)
    return crop[jj - j0, ii - i0]


def nearest_map(host, d):
    N = host.shape[1]
    f, s, t = face_of_t(d)
    i = ((s + 1) * 0.5 * N).floor().clamp(0, N - 1).to(torch.int64)
    j = ((t + 1) * 0.5 * N).floor().clamp(0, N - 1).to(torch.int64)
    out = None
    for face in torch.unique(f).tolist():
        m = f == face
        vals = _crop_gather(host, face, j[m], i[m], d.device)
        if out is None:
            out = torch.zeros(f.shape, dtype=vals.dtype, device=d.device)
        out[m] = vals
    return out


def _soft_extrap_coord(f: torch.Tensor, N: int) -> torch.Tensor:
    """C1 bounded border continuation: exact linear continuation for 1 cell past [0, N-1] (eliminating
    the flat-shelf clamp kink at fx = 0 and across the cube edge fx = -0.5), smoothly saturating to 1.5 cells."""
    hi = float(N - 1)
    lo_ex = torch.where(f >= -1.0, f, -1.0 - 0.5 * torch.tanh(2.0 * (-1.0 - f)))
    hi_ex = torch.where(f <= hi + 1.0, f, hi + 1.0 + 0.5 * torch.tanh(2.0 * (f - (hi + 1.0))))
    return torch.where(f < 0.0, lo_ex, torch.where(f > hi, hi_ex, f))


def bilinear_map_s2(host, d, band_cells: float = MAP_EDGE_CELLS_H):
    """Map field read bilinear at d with C1 bounded border continuation + wide face tent (band_cells=6.0 = 48 L7 px).
    Eliminates both the [-4 px, +4 px] flat-shelf derivative drop and map v002 face-border kinks."""
    N = host.shape[1]
    FC = faces_t(d.device, torch.float64)
    d = d.to(torch.float64)
    acc = torch.zeros(d.shape[:-1], dtype=torch.float64, device=d.device)
    wsum = torch.zeros_like(acc)
    B = float(band_cells)
    for face in range(6):
        n_, u_, v_ = FC[face]
        dn = (d * n_).sum(-1)
        ok = dn > 0.5
        if not bool(ok.any()):
            continue
        dn = torch.where(ok, dn, torch.ones_like(dn))
        fx = (torch.atan((d * u_).sum(-1) / dn) * 4 / math.pi + 1) * 0.5 * N - 0.5
        fy = (torch.atan((d * v_).sum(-1) / dn) * 4 / math.pi + 1) * 0.5 * N - 0.5
        lo, hi = -0.5, N - 0.5
        wt = ((fx - lo + B) / (2 * B)).clamp(0, 1) * ((hi + B - fx) / (2 * B)).clamp(0, 1) \
            * ((fy - lo + B) / (2 * B)).clamp(0, 1) * ((hi + B - fy) / (2 * B)).clamp(0, 1) * ok
        k = wt > 0
        if not bool(k.any()):
            continue
        xe = _soft_extrap_coord(fx[k], N)
        ye = _soft_extrap_coord(fy[k], N)
        x0 = xe.floor().clamp(0, N - 2)
        y0 = ye.floor().clamp(0, N - 2)
        tx = xe - x0
        ty = ye - y0
        xi = x0.to(torch.int64)
        yi = y0.to(torch.int64)
        j0, j1 = int(yi.min()), int(yi.max()) + 1
        i0, i1 = int(xi.min()), int(xi.max()) + 1
        crop = torch.from_numpy(np.ascontiguousarray(host[face, j0:j1 + 1, i0:i1 + 1], dtype=np.float64)).to(d.device)
        yy = yi - j0
        xx = xi - i0
        v00 = crop[yy, xx]
        v01 = crop[yy, xx + 1]
        v10 = crop[yy + 1, xx]
        v11 = crop[yy + 1, xx + 1]
        val = (v00 * (1 - tx) + v01 * tx) * (1 - ty) + (v10 * (1 - tx) + v11 * tx) * ty
        acc[k] += wt[k] * val
        wsum[k] += wt[k]
    return acc / wsum.clamp(min=1e-12)


# ---------------------------------------------------------------------------------------------- cube-edge band
def _cdiv(a, c: float):
    return a / torch.tensor(float(c), dtype=a.dtype, device=a.device)


def face_reads_t(d, N: int, B: float):
    FC = faces_t(d.device, torch.float64)
    lo, hi = -0.5, N - 0.5
    for face in range(6):
        n_, u_, v_ = FC[face]
        dn = (d * n_).sum(-1)
        ok = dn > 0.5
        dn = torch.where(ok, dn, torch.ones_like(dn))
        fx = (_cdiv(torch.atan((d * u_).sum(-1) / dn) * 4, math.pi) + 1) * 0.5 * N - 0.5
        fy = (_cdiv(torch.atan((d * v_).sum(-1) / dn) * 4, math.pi) + 1) * 0.5 * N - 0.5
        wt = (_cdiv(fx - lo + B, 2 * B).clamp(0, 1) * _cdiv(hi + B - fx, 2 * B).clamp(0, 1)
              * _cdiv(fy - lo + B, 2 * B).clamp(0, 1) * _cdiv(hi + B - fy, 2 * B).clamp(0, 1)) * ok
        k = wt > 0
        if bool(k.any()):
            yield face, k, fx[k], fy[k], wt[k]


def edge_candidates_t(d, N: int, B: float = MAP_EDGE_CELLS, margin: float = 2.0):
    _, s, t = face_of_t(d)
    lim = B + margin
    return ((1 - s.abs()) * (0.5 * N) <= lim) | ((1 - t.abs()) * (0.5 * N) <= lim)


def edge_near_t(d, N: int, B: float = MAP_EDGE_CELLS):
    nf = torch.zeros(d.shape[:-1], dtype=torch.int8, device=d.device)
    full = torch.zeros(d.shape[:-1], dtype=torch.bool, device=d.device)
    for _, k, _, _, wt in face_reads_t(d, N, B):
        nf[k] += 1
        full[k] |= wt >= 1.0
    return (nf > 1) | ~full


def _bilinear_f64_t(Gf, fy, fx, extrap: bool = False):
    H, W = Gf.shape[:2]
    if extrap:
        fxe = _soft_extrap_coord(fx, W)
        fye = _soft_extrap_coord(fy, H)
        x0 = fxe.floor().to(torch.int64).clamp(0, W - 2)
        y0 = fye.floor().to(torch.int64).clamp(0, H - 2)
        ax = fxe - x0.to(torch.float64)
        ay = fye - y0.to(torch.float64)
    else:
        x0 = fx.floor().to(torch.int64).clamp(0, W - 2)
        y0 = fy.floor().to(torch.int64).clamp(0, H - 2)
        ax = (fx - x0.to(torch.float64)).clamp(0, 1)
        ay = (fy - y0.to(torch.float64)).clamp(0, 1)
    j0, j1 = int(y0.min()), int(y0.max()) + 2
    i0, i1 = int(x0.min()), int(x0.max()) + 2
    crop = torch.from_numpy(np.ascontiguousarray(Gf[j0:j1, i0:i1], dtype=np.float64)).to(fx.device)
    yy, xx = y0 - j0, x0 - i0
    g00, g01, g10, g11 = crop[yy, xx], crop[yy, xx + 1], crop[yy + 1, xx], crop[yy + 1, xx + 1]
    return g00 * (1 - ax) * (1 - ay) + g01 * ax * (1 - ay) + g10 * (1 - ax) * ay + g11 * ax * ay


class EdgeFields:
    NAMES = ("sand", "salt", "rock", "ranges", "old_sea", "slope", "height")

    def __init__(self, recipe: dict, r4dir: Path = R4096H):
        r4 = Path(r4dir)
        self.flow = np.load(r4 / "flow.npy", mmap_mode="r")
        self.fields = {k: np.load(r4 / f"{k}.npy", mmap_mode="r") for k in self.NAMES}
        self.old_sea_level = float(json.loads((r4 / "meta.json").read_text(encoding="utf-8"))["oldSeaLevelM"])
        self.N = int(self.fields["sand"].shape[1])
        self.sea_m = float(recipe["map"]["sand"]["seaM"])
        self.mountain_m = self.old_sea_level + float(recipe["map"]["mountainAboveSeaM"])
        rk = np.asarray(self.fields["rock"][:, ::4, ::4]) > 0.5
        sl = np.asarray(self.fields["slope"][:, ::4, ::4])
        self.steep = float(np.quantile(sl[rk], 1.0 - float(recipe["map"]["badlandsShare"])))

    @staticmethod
    def available(r4dir: Path = R4096H) -> bool:
        r4 = Path(r4dir)
        return (r4 / "meta.json").exists() and (r4 / "flow.npy").exists() and all((r4 / f"{k}.npy").exists() for k in EdgeFields.NAMES)


_EDGE_DEFAULT: dict = {}


def edge_fields_for(maps, recipe: dict):
    e = maps.get("edge", "default") if isinstance(maps, dict) else "default"
    if not isinstance(e, str):
        return e or None
    key = (str(R4096H), recipe["map"]["sand"]["seaM"], recipe["map"]["mountainAboveSeaM"], recipe["map"]["badlandsShare"])
    if key not in _EDGE_DEFAULT:
        _EDGE_DEFAULT[key] = EdgeFields(recipe) if EdgeFields.available() else None
    return _EDGE_DEFAULT[key]


def edge_blended_prov_flow_t(d, prov, E: EdgeFields, flow=None):
    d = d.to(torch.float64)
    N = E.N
    B = MAP_EDGE_CELLS_H
    near = torch.zeros(d.shape[:-1], dtype=torch.bool, device=d.device)
    cand = edge_candidates_t(d, N, B)
    if not bool(cand.any()):
        return prov, flow, near
    near[cand] = edge_near_t(d[cand], N, B)
    if not bool(near.any()):
        return prov, flow, near
    d_near = d[near]
    m = d_near.shape[0]
    ws = torch.zeros(m, dtype=torch.float64, device=d.device)
    acc = {k: torch.zeros(m, dtype=torch.float64, device=d.device) for k in E.NAMES}
    f_acc = torch.zeros(m, dtype=torch.float64, device=d.device)
    for face, k, fx, fy, wt in face_reads_t(d_near, N, B):
        ws[k] += wt
        f_acc[k] += wt * _bilinear_f64_t(E.flow[face], fy, fx)
        for nm in E.NAMES:
            acc[nm][k] += wt * _bilinear_f64_t(E.fields[nm][face], fy, fx)
    inv = torch.ones_like(ws) / ws.clamp(min=1e-12)
    sv = acc["sand"] * inv
    sea_m = E.sea_m
    pb = torch.full((m,), 1, dtype=torch.uint8, device=d.device)
    pb[(acc["old_sea"] * inv > 0.5) & (sv <= sea_m)] = 7
    rk = acc["rock"] * inv > 0.5
    pb[rk] = 3
    pb[rk & (acc["slope"] * inv > E.steep)] = 6
    pb[(acc["ranges"] * inv > 0.35) & (acc["height"] * inv > E.mountain_m)] = 4
    pb[sv > sea_m] = 2
    pb[(acc["salt"] * inv > 0.5) & (sv < 2.0 * sea_m)] = 5
    prov = prov.clone()
    prov[near] = pb.to(prov.dtype)
    if flow is not None:
        flow = flow.clone()
        flow[near] = (f_acc * inv).to(flow.dtype)
    return prov, flow, near


# ---------------------------------------------------------------------------------------------- places / ellipses
def dir_of_latlon(lat, lon):
    lat = np.radians(np.asarray(lat, np.float64))
    phi = (np.asarray(lon, np.float64) + 180.0) / 360.0 * 2 * np.pi
    c = np.cos(lat)
    return np.stack([-np.cos(phi) * c, np.sin(lat), np.sin(phi) * c], axis=-1)


def east_north_np(d):
    up = d
    y = np.zeros_like(d)
    y[..., 1] = 1.0
    north = y - np.sum(y * up, axis=-1, keepdims=True) * up
    nl = np.linalg.norm(north, axis=-1, keepdims=True)
    north = np.where(nl > 1e-9, north / np.maximum(nl, 1e-12), np.array([-1.0, 0, 0]))
    east = np.cross(north, up)
    return east, north


def ellipse_q_t(d, place: dict, R: float):
    c = dir_of_latlon(place["lat"], place["lon"])
    e, n = east_north_np(c[None, :])
    ct = torch.tensor(c, dtype=torch.float64, device=d.device)
    et = torch.tensor(e[0], dtype=torch.float64, device=d.device)
    nt = torch.tensor(n[0], dtype=torch.float64, device=d.device)
    cs = (d @ ct).clamp(-1, 1)
    th = torch.arccos(cs)
    t = d - cs[..., None] * ct
    tl = torch.linalg.norm(t, dim=-1).clamp(min=1e-15)
    x = th * R * (t @ et) / tl / 1000.0
    z = th * R * (t @ nt) / tl / 1000.0
    a = math.radians(place["area"]["rotDeg"])
    r0, r1 = place["area"]["radiiKm"]
    u = x * math.sin(a) + z * math.cos(a)
    v = x * math.cos(a) - z * math.sin(a)
    return torch.sqrt((u / r0) ** 2 + (v / r1) ** 2)


def site_tile(lat: float, lon: float):
    d = dir_of_latlon(lat, lon)
    ax = np.abs(d)
    x, y, z = d
    if ax[0] >= ax[1] and ax[0] >= ax[2]:
        face = 0 if x >= 0 else 1
    elif ax[1] >= ax[2]:
        face = 2 if y >= 0 else 3
    else:
        face = 4 if z >= 0 else 5
    n, u, v = (np.asarray(a, np.float64) for a in LC._FACES[face])
    dn = d @ n
    s = math.atan((d @ u) / dn) * 4 / math.pi
    t = math.atan((d @ v) / dn) * 4 / math.pi
    i = (s + 1) * 0.5 * N7 - 0.5
    j = (t + 1) * 0.5 * N7 - 0.5
    return dict(face=int(face), ti=int((i + 0.5) // TILE), tj=int((j + 0.5) // TILE), i=float(i), j=float(j), s=s, t=t)


# ---------------------------------------------------------------------------------------------- region_ctx
class RegionCtx:
    def __init__(self, path: Path, device, R: float):
        z = np.load(path)
        self.R = R
        self.dev = device
        self.ctx = {}
        for tag in ("h", "a"):
            if f"{tag}_c" not in z.files:
                continue
            self.ctx[tag] = dict(
                c=torch.tensor(z[f"{tag}_c"], dtype=torch.float64, device=device),
                e=torch.tensor(z[f"{tag}_e"], dtype=torch.float64, device=device),
                n=torch.tensor(z[f"{tag}_n"], dtype=torch.float64, device=device),
                gx0=float(z[f"{tag}_gx0"]), gn0=float(z[f"{tag}_gn0"]), G=float(z[f"{tag}_G"]),
                grid=torch.tensor(z[f"{tag}_grid"], dtype=torch.float32, device=device),
                fade=torch.tensor(z[f"{tag}_fade"], dtype=torch.float32, device=device) if f"{tag}_fade" in z.files else None,
            )
        z.close()

    def read(self, tag, d):
        c = self.ctx[tag]
        H, W = c["grid"].shape[:2]
        cs = (d @ c["c"]).clamp(-1, 1)
        th = torch.arccos(cs)
        tv = d - cs[..., None] * c["c"]
        tl = torch.linalg.norm(tv, dim=-1).clamp(min=1e-15)
        fx = ((th * self.R * (tv @ c["e"]) / tl) - c["gx0"]) / c["G"]
        fy = ((th * self.R * (tv @ c["n"]) / tl) - c["gn0"]) / c["G"]
        ok = (fx >= 0) & (fx <= W - 1) & (fy >= 0) & (fy <= H - 1) & (cs > 0)
        return fy, fx, ok

    @staticmethod
    def bilinear(Fg, fy, fx):
        H, W = Fg.shape[:2]
        x0 = fx.floor().clamp(0, W - 2)
        y0 = fy.floor().clamp(0, H - 2)
        tx = (fx - x0).to(Fg.dtype)
        ty = (fy - y0).to(Fg.dtype)
        xi = x0.long()
        yi = y0.long()
        if Fg.ndim == 3:
            tx = tx[..., None]
            ty = ty[..., None]
        return (Fg[yi, xi] * (1 - tx) + Fg[yi, xi + 1] * tx) * (1 - ty) + (Fg[yi + 1, xi] * (1 - tx) + Fg[yi + 1, xi + 1] * tx) * ty

    def delta_h(self, d):
        out = torch.zeros(d.shape[:-1], dtype=torch.float32, device=d.device)
        if "h" not in self.ctx:
            return out
        fy, fx, ok = self.read("h", d)
        if bool(ok.any()):
            out[ok] = self.bilinear(self.ctx["h"]["grid"], fy[ok], fx[ok])
        return out

    def blend_areas(self, w, d, erg_thin):
        if "a" not in self.ctx:
            return w
        fy, fx, ok = self.read("a", d)
        if not bool(ok.any()):
            return w
        c = self.ctx["a"]
        f = self.bilinear(c["fade"], fy[ok], fx[ok])[..., None]
        wm = w[ok]
        wn = (1 - f) * wm + f * self.bilinear(c["grid"], fy[ok], fx[ok])
        if erg_thin:
            moved = (1 - f[:, 0]) * wm[:, 0] * (1 - (1 - f[:, 0]) ** erg_thin)
            wn[:, 0] -= moved
            wn[:, 4] += moved
        w = w.clone()
        w[ok] = wn
        return w


# ---------------------------------------------------------------------------------------------- area weights
def onehot_ids_t(d, prov_host, recipe, places_ref: dict, edge: EdgeFields | None = None):
    R = recipe["body"]["radiusKm"] * 1000.0
    Fp = recipe["areas"]["fromProvince"]
    wd = province_warp_t(d, recipe)
    prov = nearest_map(prov_host, wd).to(torch.int16)
    if edge is not None:
        prov, _, _ = edge_blended_prov_flow_t(wd, prov, edge)
    ids = torch.full(prov.shape, 4, dtype=torch.int16, device=d.device)
    ids[prov == 2] = 0
    ids[prov == 6] = 1
    ids[prov == 5] = 3
    ids[prov == 4] = 5
    bedded = prov == 3
    dq = place_warp_t(wd, recipe)
    q = {k: ellipse_q_t(dq, p, R) for k, p in places_ref.items() if "area" in p}
    rim = (q["great_mesra_plateau"] >= Fp["mesraRim"][0]) & (q["great_mesra_plateau"] <= Fp["mesraRim"][1]) & ((prov == 1) | bedded)
    ids[rim] = 2
    ids[bedded] = 2
    ids[(q["jundland_wastes"] <= 1) & (prov != 5)] = 1
    ids[(q["xelric_draw"] <= 1) & (prov != 5)] = 6
    ids[(q["great_chott"] <= Fp["chottInner"]) & ((prov == 5) | (prov == 7))] = 3
    return ids


def gaussian_kernel1d(sigma: float, device):
    r = int(math.ceil(4 * sigma))
    x = torch.arange(-r, r + 1, dtype=torch.float32, device=device)
    k = torch.exp(-0.5 * (x / sigma) ** 2)
    return k / k.sum(), r


EDGE_AW_PX = (28.0, 64.0)   # covers entire edgecheck D=32 strip with pure isotropic S^2 blur
EDGE_AW_BATCH = 2_000_000


def _sphere_blur_edges(oh, dh, k0i, k0j, sub, sig_rad, prov_host, recipe, places_ref, edge, taps=7, span=2.5):
    dev = oh.device
    Hh, Ww = oh.shape[-2:]
    gi = k0i * sub + torch.arange(Ww, dtype=torch.float64, device=dev) * sub + (sub - 1) / 2.0
    gj = k0j * sub + torch.arange(Hh, dtype=torch.float64, device=dev) * sub + (sub - 1) / 2.0
    di = torch.minimum(gi + 0.5, N7 - 0.5 - gi)
    dj = torch.minimum(gj + 0.5, N7 - 0.5 - gj)
    dist = torch.minimum(di[None, :].expand(Hh, Ww), dj[:, None].expand(Hh, Ww))
    t = ((dist - EDGE_AW_PX[0]) / (EDGE_AW_PX[1] - EDGE_AW_PX[0])).clamp(0, 1)
    m = 1.0 - t * t * (3 - 2 * t)
    sel = (m > 0) & (dist > -80.0)
    if not bool(sel.any()):
        return oh
    d = dh.reshape(Hh, Ww, 3)[sel].double()
    y = torch.zeros_like(d)
    y[:, 1] = 1.0
    north = y - (y * d).sum(-1, keepdim=True) * d
    north = north / torch.linalg.norm(north, dim=-1, keepdim=True).clamp(min=1e-12)
    east = torch.cross(north, d, dim=-1)
    off = torch.linspace(-span, span, taps, dtype=torch.float64, device=dev) * sig_rad
    wt = torch.exp(-0.5 * (off / sig_rad) ** 2)
    oa, ob = (x.reshape(-1, 1, 1) for x in torch.meshgrid(off, off, indexing="ij"))
    w2 = (wt[:, None] * wt[None, :]).reshape(-1)
    acc = torch.zeros(d.shape[0], 7, dtype=torch.float64, device=dev)
    step = max(1, EDGE_AW_BATCH // (taps * taps))
    for s0 in range(0, d.shape[0], step):
        c, e, n = d[s0:s0 + step], east[s0:s0 + step], north[s0:s0 + step]
        q = c[None] + oa * e[None] + ob * n[None]
        q = (q / torch.linalg.norm(q, dim=-1, keepdim=True)).reshape(-1, 3)
        ids = onehot_ids_t(q.to(dh.dtype), prov_host, recipe, places_ref, edge=edge).long().reshape(taps * taps, -1)
        for k in range(7):
            acc[s0:s0 + step, k] = (w2[:, None] * (ids == k)).sum(0)
    acc /= w2.sum()
    out = oh.clone()
    k = m[sel].to(oh.dtype)[:, None]
    out[0].permute(1, 2, 0)[sel] = (1 - k) * oh[0].permute(1, 2, 0)[sel] + k * acc.to(oh.dtype)
    return out


def area_weights_block(face, i_lo, j_lo, w, h, prov_host, recipe, places_ref, region: RegionCtx | None, device,
                       edge: EdgeFields | None = None):
    R = recipe["body"]["radiusKm"] * 1000.0
    cell = R * (math.pi / 2) / N7
    sub = 4
    sigma = recipe["areas"]["fromProvince"]["blurKm"] * 500.0 / (cell * sub)
    kern, r = gaussian_kernel1d(sigma, device)
    pad = r + 2
    k0i = (i_lo // sub) - pad
    k0j = (j_lo // sub) - pad
    k1i = ((i_lo + w) // sub) + pad + 1
    k1j = ((j_lo + h) // sub) + pad + 1
    Wh, Hh = k1i - k0i, k1j - k0j
    dh = block_dirs(face, k0i * sub, k0j * sub, Wh, Hh, N7, device, step=sub, off=(sub - 1) / 2.0)
    ids = onehot_ids_t(dh.reshape(-1, 3), prov_host, recipe, places_ref, edge=edge).reshape(Hh, Wh)
    oh = F.one_hot(ids.long(), 7).permute(2, 0, 1).float()[None]
    oh = F.pad(oh, (r, r, r, r), mode="replicate")
    oh = F.conv2d(oh, kern.view(1, 1, 1, -1).expand(7, 1, 1, -1), groups=7)
    oh = F.conv2d(oh, kern.view(1, 1, -1, 1).expand(7, 1, -1, 1), groups=7)
    oh = _sphere_blur_edges(oh, dh, k0i, k0j, sub, sigma * sub * cell / R, prov_host, recipe, places_ref, edge)
    px = (i_lo + torch.arange(w, dtype=torch.float32, device=device) - (sub - 1) / 2.0) / sub - k0i
    py = (j_lo + torch.arange(h, dtype=torch.float32, device=device) - (sub - 1) / 2.0) / sub - k0j
    gy, gx = torch.meshgrid(py, px, indexing="ij")
    grid = torch.stack([2 * gx / (Wh - 1) - 1, 2 * gy / (Hh - 1) - 1], -1)[None]
    wpx = F.grid_sample(oh, grid, mode="bilinear", align_corners=True)[0].permute(1, 2, 0).clamp(min=0)
    wpx = wpx / wpx.sum(-1, keepdim=True).clamp(min=1e-9)
    return wpx, ids


# ---------------------------------------------------------------------------------------------- Sentinel-2 calibrated albedo
def desert_albedo(ground, aw, alb: dict, bed_p: torch.Tensor | None = None):
    """Linear albedo from 11 ground masks using Sentinel-2 L2A 2024 calibrated orbit.albedo palette
    (sand 0.493/0.302/0.179, hardpan 0.410/0.266/0.168, salt 0.326/0.241/0.174, rock 0.300/0.209/0.143,
    varnish proxy 0.259/0.188/0.126), plus subtle stratigraphic rock bed banding from bed_p, then sRGB uint8."""
    dev = ground.device
    C = {k: torch.tensor(v, dtype=torch.float32, device=dev) for k, v in alb.items() if isinstance(v, list)}
    rock, talus, gravel, pave, varnish, sand, silt, deposit, fresh, salt, ledge = (ground[..., k] for k in range(11))
    we = aw[..., 0]
    sand_col = C["sand"] * (1.0 - 0.45 * we[..., None]) + C["oldSand"] * (0.45 * we[..., None])
    # Subtle stratigraphic bed shade step inside Sentinel-2 rock p10-p90 envelope (never out of bounds)
    if bed_p is not None:
        band = (0.5 + 0.5 * torch.sin(bed_p.float() * (2.0 * math.pi / 46.0)))[..., None]
        rock_col = C["rock"] * (0.86 + 0.28 * band)
    else:
        rock_col = C["rock"]
    fresh_col = (C["alluvium"] * 1.06).clamp(max=0.49)
    parts = [
        (rock, rock_col), (talus, C["badlands"]), (gravel, C["serir"]), (pave, C["hammada"]),
        (sand, sand_col), (silt, C["seaFloor"]), (deposit, C["alluvium"]), (fresh, fresh_col),
        (salt, C["salt"]), (ledge, C["uplands"]),
    ]
    num = torch.zeros(ground.shape[:-1] + (3,), dtype=torch.float32, device=dev)
    den = torch.zeros(ground.shape[:-1] + (1,), dtype=torch.float32, device=dev)
    for m, col in parts:
        m = m[..., None]
        num = num + m * col
        den = den + m
    lin = (num + 0.05 * C["serir"]) / (den + 0.05)
    # Varnish pulls toward Sentinel-2 varnish coating end-member (basalt / 1.1 = 0.15/0.105/0.072)
    varn_coat = C["basalt"] / 1.1
    lin = lin * (1.0 - 0.42 * varnish[..., None]) + varn_coat * (0.42 * varnish[..., None])
    lin = lin * (1.0 - 0.50 * (aw[..., 5] * rock)[..., None]) + C["mountains"] * (0.50 * (aw[..., 5] * rock)[..., None])
    lin = lin.clamp(0.0, 0.55)
    srgb = torch.where(lin <= 0.0031308, 12.92 * lin, 1.055 * lin.clamp(min=1e-8) ** (1 / 2.4) - 0.055)
    return (srgb * 255.0 + 0.5).clamp(0, 255).to(torch.uint8)


# ---------------------------------------------------------------------------------------------- block synthesis
def block_inputs(face, ti0, tj0, nti, ntj, halo, maps, recipe, places_ref, region, device):
    i_lo = ti0 * TILE - halo
    j_lo = tj0 * TILE - halo
    w = nti * TILE + 2 * halo
    h = ntj * TILE + 2 * halo
    d64 = block_dirs(face, i_lo, j_lo, w, h, N7, device)
    base_h = bilinear_map_s2(maps["height"], d64, band_cells=MAP_EDGE_CELLS_H).to(torch.float32)
    if region is not None:
        base_h = base_h + region.delta_h(d64)
    aw, _ = area_weights_block(face, i_lo, j_lo, w, h, maps["province"], recipe, places_ref, region, device,
                               edge=edge_fields_for(maps, recipe))
    if region is not None:
        aw = region.blend_areas(aw, d64, recipe["areas"].get("fromRegion", {}).get("ergThin"))
    return d64, base_h, aw


def block_inputs_box(face, i_lo, j_lo, w, h, maps, recipe, places_ref, region, device):
    """Same as block_inputs, for an arbitrary pixel bounding box [i_lo..i_lo+w) x [j_lo..j_lo+h) on `face`
    (used by cross-face symmetric edge blending so neighbor faces only evaluate the narrow strip needed)."""
    d64 = block_dirs(face, i_lo, j_lo, w, h, N7, device)
    base_h = bilinear_map_s2(maps["height"], d64, band_cells=MAP_EDGE_CELLS_H).to(torch.float32)
    if region is not None:
        base_h = base_h + region.delta_h(d64)
    aw, _ = area_weights_block(face, i_lo, j_lo, w, h, maps["province"], recipe, places_ref, region, device,
                               edge=edge_fields_for(maps, recipe))
    if region is not None:
        aw = region.blend_areas(aw, d64, recipe["areas"].get("fromRegion", {}).get("ergThin"))
    return d64, base_h, aw


def synthesize_block(face, ti0, tj0, nti, ntj, halo, maps, recipe, places_ref, region, device,
                     dtype=torch.float32, thermal_iters=8, use_jfa=True, inputs=None):
    R = recipe["body"]["radiusKm"] * 1000.0
    cell_m = R * (math.pi / 2) / N7
    if inputs is None:
        inputs = block_inputs(face, ti0, tj0, nti, ntj, halo, maps, recipe, places_ref, region, device)
    d64, base_h, aw = (x.to(device) for x in inputs)
    dirs = d64.to(dtype)
    h, g, aid, pid, aux = LC.synthesize_macro_cuda(dirs, base_h.to(dtype), aw.to(dtype), cell_m, seed=recipe["map"]["seed"],
                                                   R=R, use_jfa=use_jfa, thermal_iters=thermal_iters, d64=d64, return_aux=True)
    cs = slice(halo, halo + ntj * TILE), slice(halo, halo + nti * TILE)
    h, g, aid, pid = h[cs], g[cs], aid[cs], pid[cs]
    awc = aux["ws"][cs].to(torch.float32)
    bed_pc = aux["bed_p"][cs]
    alb = desert_albedo(g.float(), awc, recipe["orbit"]["albedo"], bed_p=bed_pc)
    parents = []
    for L in (6, 5):
        sc = 2 ** (7 - L)
        p_i0, p_i1 = -(-ti0 // sc), (ti0 + nti) // sc
        p_j0, p_j1 = -(-tj0 // sc), (tj0 + ntj) // sc
        if p_i1 <= p_i0 or p_j1 <= p_j0:
            continue
        oi, oj = (p_i0 * sc - ti0) * TILE, (p_j0 * sc - tj0) * TILE
        wi, wj = (p_i1 - p_i0) * sc * TILE, (p_j1 - p_j0) * sc * TILE
        hc, gc, ac, pc = h[oj:oj + wj, oi:oi + wi], g[oj:oj + wj, oi:oi + wi], aid[oj:oj + wj, oi:oi + wi], pid[oj:oj + wj, oi:oi + wi]
        for _ in range(7 - L):
            hc, gc, ac, pc = LC.coarsen_tile_cuda(hc, gc, ac, pc)
        parents.append(dict(level=L, pti0=p_i0, ptj0=p_j0, h=hc, g=gc, a=ac, p=pc))
    return dict(h=h, ground=g, area=aid, phys=pid, albedo=alb, aw=awc, base_h=base_h[cs],
                bed_p=bed_pc, cover_t=aux["cover_t"][cs], fluvial_fl=aux["fluvial_fl"][cs],
                exposure_age=aux["exposure_age"][cs], parents=parents)
